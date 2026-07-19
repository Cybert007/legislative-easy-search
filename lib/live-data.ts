import "server-only";

import type {
  Bill,
  BillStatus,
  Chamber,
  ChamberVote,
  MemberVote,
  Party,
  PartyVote,
  TimelineStep,
  VotePosition,
} from "@/lib/types";

const CONGRESS_BASE = "https://api.congress.gov/v3";
const GOVINFO_SEARCH = "https://api.govinfo.gov/search";
const DEFAULT_RESULT_COUNT = 6;
const FILTERED_CANDIDATE_COUNT = 30;
const ENRICHMENT_BATCH_SIZE = 6;
const VOTE_PREFLIGHT_BATCH_SIZE = 10;
const CACHE_SECONDS = 60 * 60 * 6;

type SearchIntent = {
  topic: string;
  start: string;
  end: string;
  dateLabel: string;
  votesOnly: boolean;
  chamber?: Chamber;
  statuses: BillStatus[];
  party?: Party;
  position?: VotePosition;
  bipartisanOnly: boolean;
  sort: "relevance" | "latest-action" | "latest-vote";
};

export type LiveSearchResult = {
  bills: Bill[];
  interpretation: string[];
};

type BillReference = {
  congress: number;
  type: string;
  number: string;
  govInfoPackageId?: string;
  govInfoDate?: string;
  govInfoTitle?: string;
};

type CongressAction = {
  actionDate: string;
  text: string;
  type?: string;
  recordedVotes?: Array<{
    chamber: Chamber;
    congress: number;
    date: string;
    rollNumber: number;
    sessionNumber: number;
    url: string;
  }>;
};

type RecordedVoteReference = NonNullable<CongressAction["recordedVotes"]>[number] & {
  actionText: string;
};

export function liveDataConfigured() {
  return Boolean(getCongressKey() && getGovInfoKey());
}

export async function searchLiveBills(question: string): Promise<LiveSearchResult> {
  const intent = parseSearchIntent(question);
  const requiresBackfill = intent.votesOnly
    || intent.statuses.length > 0
    || Boolean(intent.chamber || intent.party || intent.position || intent.bipartisanOnly);
  const references = await searchGovInfo(intent, requiresBackfill ? FILTERED_CANDIDATE_COUNT : 12);
  const matchingBills: Bill[] = [];

  if (intent.votesOnly) {
    for (let index = 0; index < references.length && matchingBills.length < DEFAULT_RESULT_COUNT; index += VOTE_PREFLIGHT_BATCH_SIZE) {
      const batch = references.slice(index, index + VOTE_PREFLIGHT_BATCH_SIZE);
      const actionResults = await Promise.allSettled(batch.map(async (reference) => ({
        reference,
        actions: await getBillActions(reference),
      })));
      const candidates = actionResults
        .filter((result): result is PromiseFulfilledResult<{ reference: BillReference; actions: CongressAction[] }> => result.status === "fulfilled")
        .map((result) => result.value)
        .filter(({ actions }) => {
          const votes = findFinalPassageVotes(actions);
          return intent.chamber ? Boolean(votes[intent.chamber]) : Boolean(votes.House || votes.Senate);
        });
      const enriched = await Promise.allSettled(candidates.map(({ reference, actions }) => getLiveBill(reference, actions)));
      matchingBills.push(...enriched
        .filter((result): result is PromiseFulfilledResult<Bill> => result.status === "fulfilled")
        .map((result) => result.value)
        .filter((bill) => matchesSearchIntent(bill, intent)));
    }
    return {
      bills: sortForIntent(matchingBills, intent).slice(0, DEFAULT_RESULT_COUNT),
      interpretation: describeIntent(intent),
    };
  }

  for (let index = 0; index < references.length && matchingBills.length < DEFAULT_RESULT_COUNT; index += ENRICHMENT_BATCH_SIZE) {
    const batch = references.slice(index, index + ENRICHMENT_BATCH_SIZE);
    const settled = await Promise.allSettled(batch.map((reference) => getLiveBill(reference)));
    matchingBills.push(...settled
      .filter((result): result is PromiseFulfilledResult<Bill> => result.status === "fulfilled")
      .map((result) => result.value)
      .filter((bill) => matchesSearchIntent(bill, intent)));
  }

  return {
    bills: sortForIntent(matchingBills, intent).slice(0, DEFAULT_RESULT_COUNT),
    interpretation: describeIntent(intent),
  };
}

export async function getLiveBillById(id: string): Promise<Bill | null> {
  const match = id.match(/^(\d+)-(hr|s|hjres|sjres)-(\d+)$/i);
  if (!match) return null;
  return getLiveBill({
    congress: Number(match[1]),
    type: match[2].toLowerCase(),
    number: match[3],
  });
}

async function searchGovInfo(intent: SearchIntent, candidateLimit: number): Promise<BillReference[]> {
  const key = getGovInfoKey();
  if (!key) throw new Error("GOVINFO_API_KEY is not configured.");

  const safeTopic = intent.topic.replace(/[():"]/g, " ").replace(/\s+/g, " ").trim();
  const queryParts = ["collection:(BILLS)"];
  if (safeTopic) queryParts.push(`(${topicSearchExpression(safeTopic)})`);
  if (intent.votesOnly) {
    if (!intent.statuses.some((status) => status === "failed_house" || status === "failed_senate")) {
      queryParts.push("(billversion:eh OR billversion:es OR billversion:enr OR billversion:eah OR billversion:eas)");
    }
  } else if (intent.statuses.includes("became_law")) {
    queryParts.push("(billversion:enr OR billversion:renr)");
  } else if (intent.statuses.some((status) => status === "passed_house" || status === "passed_senate")) {
    queryParts.push("(billversion:eh OR billversion:es OR billversion:enr)");
  }
  queryParts.push(`publishdate:range(${intent.start},${intent.end})`);
  const query = queryParts.join(" AND ");

  const response = await fetch(`${GOVINFO_SEARCH}?api_key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      pageSize: "100",
      offsetMark: "*",
      resultLevel: "package",
      sorts: [{
        field: intent.sort === "relevance" ? "score" : "publishdate",
        sortOrder: "DESC",
      }],
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`GovInfo search failed (${response.status}).`);
  }

  const data = await response.json() as {
    results?: Array<{ packageId?: string; dateIssued?: string; title?: string }>;
  };
  const seen = new Set<string>();
  const references: BillReference[] = [];

  for (const result of data.results ?? []) {
    if (!result.packageId) continue;
    const parsed = parseGovInfoPackageId(result.packageId);
    if (!parsed) continue;
    const keyForBill = `${parsed.congress}-${parsed.type}-${parsed.number}`;
    if (seen.has(keyForBill)) continue;
    seen.add(keyForBill);
    references.push({
      ...parsed,
      govInfoPackageId: result.packageId,
      govInfoDate: result.dateIssued,
      govInfoTitle: result.title,
    });
    if (references.length >= candidateLimit) break;
  }

  return references;
}

async function getBillActions(reference: BillReference): Promise<CongressAction[]> {
  const response = await congressJson(`/bill/${reference.congress}/${reference.type}/${reference.number}/actions?limit=250`);
  return (response.actions ?? []) as CongressAction[];
}

async function getLiveBill(reference: BillReference, preloadedActions?: CongressAction[]): Promise<Bill> {
  const canUseSearchMetadata = Boolean(reference.govInfoTitle && reference.govInfoDate);
  const [detailResponse, summaryResponse, actionsResponse] = await Promise.all([
    canUseSearchMetadata
      ? Promise.resolve(null)
      : congressJson(`/bill/${reference.congress}/${reference.type}/${reference.number}`),
    congressJson(`/bill/${reference.congress}/${reference.type}/${reference.number}/summaries?limit=250`),
    preloadedActions
      ? Promise.resolve(null)
      : congressJson(`/bill/${reference.congress}/${reference.type}/${reference.number}/actions?limit=250`),
  ]);

  const actions = preloadedActions ?? (actionsResponse?.actions ?? []) as CongressAction[];
  const sortedActions = actions.slice().sort((a, b) => b.actionDate.localeCompare(a.actionDate));
  const introducedAction = actions
    .slice()
    .sort((a, b) => a.actionDate.localeCompare(b.actionDate))
    .find((action) => /introduced|read twice and referred/i.test(action.text));
  const liveDetail = detailResponse?.bill as {
    congress: number;
    introducedDate: string;
    latestAction?: { actionDate: string; text: string };
    legislationUrl?: string;
    number: string;
    originChamber?: string;
    policyArea?: { name?: string };
    title: string;
    type: string;
  } | undefined;
  const detail = liveDetail ?? {
    congress: reference.congress,
    introducedDate: introducedAction?.actionDate ?? reference.govInfoDate ?? sortedActions.at(-1)?.actionDate ?? "",
    latestAction: sortedActions[0] ? { actionDate: sortedActions[0].actionDate, text: sortedActions[0].text } : undefined,
    legislationUrl: undefined,
    number: reference.number,
    originChamber: undefined,
    policyArea: undefined,
    title: reference.govInfoTitle ?? formatBillNumber(reference.type, reference.number),
    type: reference.type,
  };
  const summaries = (summaryResponse.summaries ?? []) as Array<{
    text?: string;
    updateDate?: string;
  }>;
  const latestSummary = summaries
    .slice()
    .sort((a, b) => (b.updateDate ?? "").localeCompare(a.updateDate ?? ""))[0];

  const voteReferences = findFinalPassageVotes(actions);
  const [houseVote, senateVote] = await Promise.all([
    voteReferences.House ? getVote(voteReferences.House) : Promise.resolve(null),
    voteReferences.Senate ? getVote(voteReferences.Senate) : Promise.resolve(null),
  ]);
  const memberVotes = [
    ...(houseVote?.memberVotes ?? []),
    ...(senateVote?.memberVotes ?? []),
  ];
  const status = inferStatus(actions, houseVote?.vote ?? null, senateVote?.vote ?? null);
  const id = `${detail.congress}-${reference.type}-${detail.number}`;
  const congressUrl = detail.legislationUrl
    ?? `https://www.congress.gov/bill/${detail.congress}th-congress/${billTypeSlug(reference.type)}/${detail.number}`;

  const sources = [
    { label: "Congress.gov bill record", url: congressUrl },
    ...(reference.govInfoPackageId
      ? [{ label: "Official bill text on GovInfo", url: `https://www.govinfo.gov/app/details/${reference.govInfoPackageId}` }]
      : []),
    ...(houseVote?.vote.sourceUrl
      ? [{ label: "House Clerk roll call", url: houseVote.vote.sourceUrl }]
      : []),
    ...(senateVote?.vote.sourceUrl
      ? [{ label: "Senate roll call", url: senateVote.vote.sourceUrl.replace(/\.xml$/i, ".htm") }]
      : []),
  ];

  return {
    id,
    number: formatBillNumber(detail.type, detail.number),
    congress: detail.congress,
    title: detail.title || reference.govInfoTitle || formatBillNumber(detail.type, detail.number),
    shortTitle: detail.title || reference.govInfoTitle || formatBillNumber(detail.type, detail.number),
    topics: [detail.policyArea?.name].filter((value): value is string => Boolean(value)),
    summary: summarizeOfficialText(latestSummary?.text, detail.title),
    introducedDate: detail.introducedDate,
    lastActionDate: detail.latestAction?.actionDate ?? reference.govInfoDate ?? detail.introducedDate,
    status,
    statusLabel: statusLabel(status),
    timeline: buildTimeline(detail.introducedDate, actions, status),
    houseVote: houseVote?.vote ?? null,
    senateVote: senateVote?.vote ?? null,
    memberVotes,
    sources,
  };
}

async function congressJson(path: string) {
  const key = getCongressKey();
  if (!key) throw new Error("CONGRESS_API_KEY is not configured.");
  const separator = path.includes("?") ? "&" : "?";
  const response = await fetch(`${CONGRESS_BASE}${path}${separator}format=json&api_key=${encodeURIComponent(key)}`, {
    next: { revalidate: CACHE_SECONDS },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Congress.gov request failed (${response.status}).`);
  }
  return response.json();
}

function findFinalPassageVotes(actions: CongressAction[]) {
  const found: Partial<Record<Chamber, RecordedVoteReference>> = {};
  const seenUrls = new Set<string>();

  for (const action of actions) {
    for (const recordedVote of action.recordedVotes ?? []) {
      if (seenUrls.has(recordedVote.url)) continue;
      seenUrls.add(recordedVote.url);
      if (!isFinalPassageAction(action.text, recordedVote.chamber)) continue;
      if (!found[recordedVote.chamber]) {
        found[recordedVote.chamber] = { ...recordedVote, actionText: action.text };
      }
    }
  }
  return found;
}

function isFinalPassageAction(text: string, chamber: Chamber) {
  const normalized = text.toLowerCase();
  if (/cloture|motion to proceed|motion to table|previous question|recommit/.test(normalized)) return false;
  if (/on passage/.test(normalized)) return true;
  if (chamber === "House") {
    return /passed\/agreed to in house|suspend the rules and pass|conference report/.test(normalized);
  }
  return /passed senate|passed\/agreed to in senate|conference report/.test(normalized);
}

async function getVote(reference: RecordedVoteReference): Promise<{
  vote: ChamberVote;
  memberVotes: MemberVote[];
}> {
  return reference.chamber === "House"
    ? getHouseVote(reference)
    : getSenateVote(reference);
}

async function getHouseVote(reference: RecordedVoteReference) {
  try {
    const [detailResponse, membersResponse] = await Promise.all([
      congressJson(`/house-vote/${reference.congress}/${reference.sessionNumber}/${reference.rollNumber}`),
      congressJson(`/house-vote/${reference.congress}/${reference.sessionNumber}/${reference.rollNumber}/members?limit=500`),
    ]);
    const detail = detailResponse.houseRollCallVote as {
      result: string;
      rollCallNumber: number;
      sourceDataURL: string;
      startDate: string;
      votePartyTotal?: Array<{
        nayTotal: number;
        notVotingTotal: number;
        presentTotal: number;
        voteParty: string;
        yeaTotal: number;
      }>;
      voteQuestion: string;
    };
    const rawMembers = (membersResponse.houseRollCallVoteMemberVotes?.results ?? []) as Array<{
      bioguideID: string;
      firstName: string;
      lastName: string;
      voteCast: string;
      voteParty: string;
      voteState: string;
    }>;
    const memberVotes = rawMembers.map((member) => ({
      id: member.bioguideID,
      name: `${member.firstName} ${member.lastName}`.trim(),
      party: normalizeParty(member.voteParty),
      state: member.voteState,
      chamber: "House" as const,
      district: null,
      position: normalizePosition(member.voteCast),
    }));
    const parties = (detail.votePartyTotal ?? []).map((party) => ({
      party: normalizeParty(party.voteParty),
      yes: party.yeaTotal,
      no: party.nayTotal,
      present: party.presentTotal,
      notVoting: party.notVotingTotal,
    }));
    const totals = totalParties(parties);

    return {
      vote: {
        chamber: "House" as const,
        date: detail.startDate.slice(0, 10),
        question: detail.voteQuestion,
        result: normalizeResult(detail.result, reference.actionText),
        ...totals,
        parties,
        sourceUrl: detail.sourceDataURL || reference.url,
        rollNumber: detail.rollCallNumber,
      },
      memberVotes,
    };
  } catch {
    return getHouseVoteFromXml(reference);
  }
}

async function getHouseVoteFromXml(reference: RecordedVoteReference) {
  const xml = await fetchText(reference.url);
  const memberVotes = allTagBlocks(xml, "recorded-vote").map((block, index) => {
    const legislatorTag = block.match(/<legislator\b([^>]*)>([\s\S]*?)<\/legislator>/i);
    const attributes = legislatorTag?.[1] ?? "";
    return {
      id: attribute(attributes, "name-id") || `house-${reference.rollNumber}-${index}`,
      name: decodeXml(legislatorTag?.[2] ?? "Unknown"),
      party: normalizeParty(attribute(attributes, "party")),
      state: attribute(attributes, "state"),
      chamber: "House" as const,
      district: null,
      position: normalizePosition(tagValue(block, "vote")),
    };
  });
  const parties = partyTotalsFromMembers(memberVotes);
  const totals = totalParties(parties);
  return {
    vote: {
      chamber: "House" as const,
      date: toIsoDate(tagValue(xml, "action-date"), reference.date),
      question: tagValue(xml, "vote-question") || "On passage",
      result: normalizeResult(tagValue(xml, "vote-result"), reference.actionText),
      ...totals,
      parties,
      sourceUrl: reference.url,
      rollNumber: reference.rollNumber,
    },
    memberVotes,
  };
}

async function getSenateVote(reference: RecordedVoteReference) {
  const xml = await fetchText(reference.url);
  const memberVotes = allTagBlocks(xml, "member").map((block, index) => ({
    id: tagValue(block, "lis_member_id") || `senate-${reference.rollNumber}-${index}`,
    name: `${tagValue(block, "first_name")} ${tagValue(block, "last_name")}`.trim(),
    party: normalizeParty(tagValue(block, "party")),
    state: tagValue(block, "state"),
    chamber: "Senate" as const,
    district: null,
    position: normalizePosition(tagValue(block, "vote_cast")),
  }));
  const parties = partyTotalsFromMembers(memberVotes);
  const totals = totalParties(parties);
  return {
    vote: {
      chamber: "Senate" as const,
      date: toIsoDate(tagValue(xml, "vote_date"), reference.date),
      question: tagValue(xml, "question") || "On passage",
      result: normalizeResult(tagValue(xml, "vote_result"), reference.actionText),
      ...totals,
      parties,
      sourceUrl: reference.url,
      rollNumber: reference.rollNumber,
    },
    memberVotes,
  };
}

async function fetchText(url: string) {
  const response = await fetch(url, {
    next: { revalidate: CACHE_SECONDS },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Official roll-call request failed (${response.status}).`);
  return response.text();
}

function inferStatus(actions: CongressAction[], houseVote: ChamberVote | null, senateVote: ChamberVote | null): BillStatus {
  const actionText = actions.map((action) => action.text).join(" ");
  if (/became (public|private) law|signed by president|approved by the president|public law no\./i.test(actionText)) {
    return "became_law";
  }
  if (senateVote?.result === "Failed") return "failed_senate";
  if (houseVote?.result === "Failed") return "failed_house";
  if (senateVote?.result === "Passed" || /passed(?:\/agreed to)? in senate|passed senate/i.test(actionText)) {
    return "passed_senate";
  }
  if (houseVote?.result === "Passed" || /passed(?:\/agreed to)? in house|passed house/i.test(actionText)) {
    return "passed_house";
  }
  return "introduced";
}

function buildTimeline(introducedDate: string, actions: CongressAction[], status: BillStatus): TimelineStep[] {
  const houseAction = findAction(actions, /passed(?:\/agreed to)? in house|on passage passed|suspend the rules and pass/i, "House");
  const senateAction = findAction(actions, /passed(?:\/agreed to)? in senate|passed senate/i, "Senate");
  const lawAction = findAction(actions, /became (public|private) law|signed by president|approved by the president|public law no\./i);

  return [
    { label: "Introduced", date: formatTimelineDate(introducedDate), state: "complete" },
    timelineChamberStep("House", houseAction, status === "failed_house"),
    timelineChamberStep("Senate", senateAction, status === "failed_senate"),
    lawAction
      ? { label: "Became law", date: formatTimelineDate(lawAction.actionDate), state: "complete" }
      : { label: "President", date: "No final action", state: "pending" },
  ];
}

function timelineChamberStep(chamber: Chamber, action: CongressAction | undefined, failed: boolean): TimelineStep {
  if (failed) {
    return { label: `${chamber} vote`, date: action ? formatTimelineDate(action.actionDate) : "Did not pass", state: "failed" };
  }
  if (action) {
    return { label: `Passed ${chamber}`, date: formatTimelineDate(action.actionDate), state: "complete" };
  }
  return { label: chamber, date: "No final action", state: "pending" };
}

function findAction(actions: CongressAction[], pattern: RegExp, chamber?: Chamber) {
  return actions.find((action) => pattern.test(action.text)
    && (!chamber || action.recordedVotes?.some((vote) => vote.chamber === chamber) || action.text.includes(chamber)));
}

function parseSearchIntent(question: string): SearchIntent {
  const normalized = question.toLowerCase();
  const party: Party | undefined = /\b(?:democrat|democrats|democratic)\b/.test(normalized)
    ? "Democratic"
    : /\b(?:republican|republicans|gop)\b/.test(normalized)
      ? "Republican"
      : /\b(?:independent|independents)\b/.test(normalized)
        ? "Independent"
        : undefined;
  const position: VotePosition | undefined = /\bvoted?\s+(?:yes|yea|for|in favor)\b/.test(normalized)
    ? "Yes"
    : /\bvoted?\s+(?:no|nay|against)\b/.test(normalized)
      ? "No"
      : undefined;
  const bipartisanOnly = /\bbipartisan\b|\bboth parties\b/.test(normalized);
  const votesOnly = /\bvote(?:d|s)?\b|\broll[ -]?call\b/.test(normalized)
    || Boolean(party || position || bipartisanOnly);
  const mentionsHouse = /\bhouse\b|\brepresentatives?\b/.test(normalized);
  const mentionsSenate = /\bsenate\b|\bsenators?\b/.test(normalized);
  const chamber = votesOnly && mentionsHouse !== mentionsSenate
    ? (mentionsHouse ? "House" : "Senate")
    : undefined;
  const statuses: BillStatus[] = [];
  if (/\bbecame law\b|\bsigned into law\b|\benacted\b/.test(normalized)) {
    statuses.push("became_law");
  } else if (/\bfailed\b|\brejected\b|\bdid not pass\b/.test(normalized)) {
    statuses.push("failed_house", "failed_senate");
  } else if (/\bintroduced only\b|\bnewly introduced\b/.test(normalized)) {
    statuses.push("introduced");
  } else if (/\bpassed\b/.test(normalized)) {
    statuses.push("passed_house", "passed_senate", "became_law");
  }
  const { start, end, label: dateLabel } = extractDateRange(question);
  const wantsLatest = /\bmost recent\b|\blatest\b|\bnewest\b|\brecent\b/.test(normalized);

  return {
    topic: extractTopic(question),
    start,
    end,
    dateLabel,
    votesOnly,
    chamber,
    statuses,
    party,
    position,
    bipartisanOnly,
    sort: wantsLatest ? (votesOnly ? "latest-vote" : "latest-action") : "relevance",
  };
}

function extractTopic(question: string) {
  const ignored = new Set([
    "a", "about", "and", "are", "bill", "bills", "congress", "did", "do", "federal",
    "for", "give", "gop", "had", "has", "have", "having", "how", "in", "introduced",
    "issue", "issues", "last", "latest", "law", "laws", "legislation", "list", "me", "most",
    "newest", "no", "of", "on", "only", "passed", "past", "policies", "policy", "received",
    "recent", "recorded", "rejected", "republican", "republicans", "democrat", "democrats",
    "democratic", "independent", "independents", "results", "roll", "call", "show", "signed",
    "that", "the", "this", "to", "vote", "voted", "votes", "what", "when", "where", "which",
    "with", "year", "years", "yes", "bipartisan", "both", "parties", "house", "senate",
  ]);
  const tokens = question
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !ignored.has(token) && !/^\d+$/.test(token));
  return tokens.join(" ");
}

function extractDateRange(question: string) {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const yearsMatch = question.match(/(?:past|last)\s+(\d+)\s+years?/i);
  const monthsMatch = question.match(/(?:past|last)\s+(\d+)\s+months?/i);
  const daysMatch = question.match(/(?:past|last)\s+(\d+)\s+days?/i);
  const explicitYear = question.match(/\b(20\d{2})\b/);
  const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (yearsMatch) startDate.setUTCFullYear(startDate.getUTCFullYear() - Number(yearsMatch[1]));
  else if (monthsMatch) startDate.setUTCMonth(startDate.getUTCMonth() - Number(monthsMatch[1]));
  else if (daysMatch) startDate.setUTCDate(startDate.getUTCDate() - Number(daysMatch[1]));
  else startDate.setUTCFullYear(startDate.getUTCFullYear() - 5);
  if (/\b(?:past|last)\s+year\b/i.test(question)) {
    startDate.setTime(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate()));
  }
  if (/\bthis year\b/i.test(question)) return { start: `${now.getUTCFullYear()}-01-01`, end, label: "This year" };
  if (explicitYear) return { start: `${explicitYear[1]}-01-01`, end: `${explicitYear[1]}-12-31`, label: explicitYear[1] };
  const label = yearsMatch
    ? `Past ${yearsMatch[1]} ${Number(yearsMatch[1]) === 1 ? "year" : "years"}`
    : monthsMatch
      ? `Past ${monthsMatch[1]} ${Number(monthsMatch[1]) === 1 ? "month" : "months"}`
      : daysMatch
        ? `Past ${daysMatch[1]} ${Number(daysMatch[1]) === 1 ? "day" : "days"}`
        : /\b(?:past|last)\s+year\b/i.test(question)
          ? "Past year"
          : "Past 5 years";
  return { start: startDate.toISOString().slice(0, 10), end, label };
}

function topicSearchExpression(topic: string) {
  const concepts: Array<{ pattern: RegExp; terms: string }> = [
    { pattern: /\bartificial intelligence\b|\bai\b/i, terms: '("artificial intelligence" OR "machine learning" OR AI)' },
    { pattern: /\bchild\s*care\b|\bchildcare\b/i, terms: '("child care" OR childcare OR "dependent care")' },
    { pattern: /\bhealth\s*care\b|\bhealthcare\b/i, terms: '("health care" OR healthcare OR medical)' },
    { pattern: /\bveterans?\b/i, terms: '(veteran OR veterans OR "Department of Veterans Affairs")' },
    { pattern: /\bsocial security\b/i, terms: '("Social Security" OR OASDI)' },
  ];
  let remaining = topic;
  const groups: string[] = [];
  for (const concept of concepts) {
    if (!concept.pattern.test(remaining)) continue;
    groups.push(concept.terms);
    remaining = remaining.replace(concept.pattern, " ");
  }
  groups.push(...remaining.split(/\s+/).filter(Boolean));
  return groups.join(" AND ");
}

function matchesSearchIntent(bill: Bill, intent: SearchIntent) {
  const availableVotes = [bill.houseVote, bill.senateVote].filter((vote): vote is ChamberVote => Boolean(vote));
  if (intent.votesOnly) {
    if (intent.chamber && !availableVotes.some((vote) => vote.chamber === intent.chamber)) return false;
    if (!intent.chamber && availableVotes.length === 0) return false;
  }
  if (intent.statuses.length > 0 && !intent.statuses.includes(bill.status)) return false;
  if (intent.party || intent.position) {
    const hasMatchingMember = bill.memberVotes.some((vote) => {
      if (intent.party && vote.party !== intent.party) return false;
      if (intent.position && vote.position !== intent.position) return false;
      if (intent.chamber && vote.chamber !== intent.chamber) return false;
      return true;
    });
    if (!hasMatchingMember) return false;
  }
  if (intent.bipartisanOnly) {
    const hasBipartisanYesVote = availableVotes.some((vote) => {
      const democratic = vote.parties.find((party) => party.party === "Democratic");
      const republican = vote.parties.find((party) => party.party === "Republican");
      return Boolean(democratic?.yes && republican?.yes);
    });
    if (!hasBipartisanYesVote) return false;
  }
  return true;
}

function latestVoteDate(bill: Bill) {
  return [bill.houseVote?.date, bill.senateVote?.date].filter((date): date is string => Boolean(date)).sort().at(-1) ?? "";
}

function sortForIntent(bills: Bill[], intent: SearchIntent) {
  if (intent.sort === "latest-vote") {
    return bills.sort((a, b) => latestVoteDate(b).localeCompare(latestVoteDate(a)) || b.lastActionDate.localeCompare(a.lastActionDate));
  }
  if (intent.sort === "latest-action") {
    return bills.sort((a, b) => b.lastActionDate.localeCompare(a.lastActionDate));
  }
  return bills;
}

function describeIntent(intent: SearchIntent) {
  const labels = [intent.topic ? `Topic: ${intent.topic}` : "All federal topics", intent.dateLabel];
  if (intent.votesOnly) labels.push(intent.chamber ? `${intent.chamber} final-passage votes only` : "Recorded final-passage votes only");
  if (intent.statuses.length === 1 && intent.statuses[0] === "became_law") labels.push("Became law");
  else if (intent.statuses.some((status) => status.startsWith("failed"))) labels.push("Failed measures");
  else if (intent.statuses.includes("passed_house")) labels.push("Passed a chamber");
  if (intent.party) labels.push(`${intent.party} members${intent.position ? ` voting ${intent.position}` : ""}`);
  if (intent.bipartisanOnly) labels.push("Bipartisan yes votes");
  if (intent.sort !== "relevance") labels.push(intent.sort === "latest-vote" ? "Newest vote first" : "Latest action first");
  return labels;
}

function parseGovInfoPackageId(packageId: string): BillReference | null {
  const match = packageId.match(/^BILLS-(\d+)(hjres|sjres|hr|s)(\d+)[a-z]+$/i);
  if (!match) return null;
  return { congress: Number(match[1]), type: match[2].toLowerCase(), number: match[3] };
}

function summarizeOfficialText(html: string | undefined, title: string) {
  if (!html) return `Congress.gov has not yet published a plain-language summary for ${title}.`;
  const text = decodeXml(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const withoutHeading = text.replace(new RegExp(`^${escapeRegExp(title)}\\s*`, "i"), "");
  if (withoutHeading.length <= 460) return withoutHeading;
  const clipped = withoutHeading.slice(0, 460);
  const sentenceEnd = Math.max(clipped.lastIndexOf("."), clipped.lastIndexOf(";"));
  return `${clipped.slice(0, sentenceEnd > 220 ? sentenceEnd + 1 : clipped.lastIndexOf(" "))}…`;
}

function normalizeParty(value: string): Party {
  const normalized = value.trim().toLowerCase();
  if (normalized === "d" || normalized.startsWith("democrat")) return "Democratic";
  if (normalized === "r" || normalized.startsWith("republican")) return "Republican";
  if (normalized === "i" || normalized.startsWith("independent")) return "Independent";
  return "Other";
}

function normalizePosition(value: string): VotePosition {
  const normalized = value.trim().toLowerCase();
  if (normalized === "yea" || normalized === "aye" || normalized === "yes") return "Yes";
  if (normalized === "nay" || normalized === "no") return "No";
  if (normalized === "present") return "Present";
  return "Not voting";
}

function normalizeResult(result: string, actionText: string): "Passed" | "Failed" {
  return /failed|rejected|not agreed|not sustained/i.test(`${result} ${actionText}`) ? "Failed" : "Passed";
}

function partyTotalsFromMembers(members: MemberVote[]): PartyVote[] {
  const order: Party[] = ["Democratic", "Republican", "Independent", "Other"];
  return order
    .map((party) => {
      const partyMembers = members.filter((member) => member.party === party);
      return {
        party,
        yes: partyMembers.filter((member) => member.position === "Yes").length,
        no: partyMembers.filter((member) => member.position === "No").length,
        present: partyMembers.filter((member) => member.position === "Present").length,
        notVoting: partyMembers.filter((member) => member.position === "Not voting").length,
      };
    })
    .filter((party) => party.yes + party.no + (party.present ?? 0) + party.notVoting > 0);
}

function totalParties(parties: PartyVote[]) {
  return parties.reduce((total, party) => ({
    yes: total.yes + party.yes,
    no: total.no + party.no,
    present: total.present + (party.present ?? 0),
    notVoting: total.notVoting + party.notVoting,
  }), { yes: 0, no: 0, present: 0, notVoting: 0 });
}

function allTagBlocks(xml: string, tag: string) {
  return Array.from(xml.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi")), (match) => match[1]);
}

function tagValue(xml: string, tag: string) {
  const match = xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return decodeXml(match?.[1]?.replace(/<[^>]+>/g, " ").trim() ?? "");
}

function attribute(attributes: string, name: string) {
  return decodeXml(attributes.match(new RegExp(`${name}=["']([^"']*)["']`, "i"))?.[1] ?? "");
}

function decodeXml(value: string) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)));
}

function toIsoDate(value: string, fallback: string) {
  const parsed = new Date(value || fallback);
  return Number.isNaN(parsed.getTime()) ? fallback.slice(0, 10) : parsed.toISOString().slice(0, 10);
}

function formatTimelineDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

function statusLabel(status: BillStatus) {
  const labels: Record<BillStatus, string> = {
    introduced: "Introduced",
    became_law: "Became law",
    passed_house: "Passed House",
    passed_senate: "Passed Senate",
    failed_house: "Failed in House",
    failed_senate: "Failed in Senate",
  };
  return labels[status];
}

function formatBillNumber(type: string, number: string) {
  const labels: Record<string, string> = {
    hr: "H.R.", s: "S.", hjres: "H.J.Res.", sjres: "S.J.Res.",
  };
  return `${labels[type.toLowerCase()] ?? type.toUpperCase()} ${number}`;
}

function billTypeSlug(type: string) {
  const slugs: Record<string, string> = {
    hr: "house-bill", s: "senate-bill", hjres: "house-joint-resolution", sjres: "senate-joint-resolution",
  };
  return slugs[type] ?? type;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getCongressKey() {
  return process.env.CONGRESS_API_KEY || process.env.GOVINFO_API_KEY;
}

function getGovInfoKey() {
  return process.env.GOVINFO_API_KEY || process.env.CONGRESS_API_KEY;
}
