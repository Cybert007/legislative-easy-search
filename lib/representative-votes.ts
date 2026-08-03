import "server-only";

import type { RepresentativeContact } from "@/lib/representatives";
import type { Chamber, VotePosition } from "@/lib/types";

const CONGRESS_BASE = "https://api.congress.gov/v3";
const CACHE_SECONDS = 60 * 60 * 6;
const HISTORY_LIMIT = 24;
const MAX_VOTES_TO_INSPECT = 160;
const DETAIL_BATCH_SIZE = 16;

export type RepresentativeVoteRecord = {
  id: string;
  chamber: Chamber;
  congress: number;
  session: number;
  rollNumber: number;
  date: string;
  billNumber: string;
  title: string;
  topic: string;
  question: string;
  result: string;
  position: VotePosition;
  yes: number;
  no: number;
  notVoting: number;
  sourceUrl: string;
  billUrl?: string;
};

export type RepresentativeVoteHistory = {
  representativeId: string;
  representativeName: string;
  chamber: Chamber;
  years: 1 | 3 | 5;
  votes: RepresentativeVoteRecord[];
  limit: number;
  isLimited: boolean;
  updatedAt: string;
};

export type RepresentativeVoteSubject = Pick<
  RepresentativeContact,
  "id" | "role" | "name" | "lastName" | "state"
>;

type CongressSession = { congress: number; session: number; year: number };

type HouseVoteReference = {
  congress: number;
  sessionNumber: number;
  rollCallNumber: number;
  startDate: string;
  sourceDataURL: string;
  legislationNumber?: string;
  legislationType?: string;
  legislationUrl?: string;
};

type SenateVoteReference = {
  congress: number;
  session: number;
  year: number;
  rollNumber: number;
  date: string;
  issue: string;
  question: string;
  result: string;
  title: string;
};

export async function getRepresentativeVoteHistory(
  representative: RepresentativeVoteSubject,
  requestedYears: number,
): Promise<RepresentativeVoteHistory> {
  const years = requestedYears === 1 || requestedYears === 5 ? requestedYears : 3;
  const since = new Date();
  since.setUTCFullYear(since.getUTCFullYear() - years);
  since.setUTCHours(0, 0, 0, 0);

  const chamber: Chamber = representative.role === "U.S. Senator" ? "Senate" : "House";
  const votes = chamber === "Senate"
    ? await getSenateHistory(representative, since)
    : await getHouseHistory(representative, since);

  return {
    representativeId: representative.id,
    representativeName: representative.name,
    chamber,
    years,
    votes: votes.slice(0, HISTORY_LIMIT),
    limit: HISTORY_LIMIT,
    isLimited: votes.length >= HISTORY_LIMIT,
    updatedAt: new Date().toISOString(),
  };
}

async function getHouseHistory(representative: RepresentativeVoteSubject, since: Date) {
  const sessions = sessionsSince(since);
  const sessionVotes = await Promise.all(sessions.map(loadHouseVoteList));
  const references = sessionVotes
    .flat()
    .filter((vote) => Boolean(vote.legislationNumber && vote.legislationType))
    .filter((vote) => new Date(vote.startDate) >= since)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  const records: RepresentativeVoteRecord[] = [];
  for (let index = 0; index < references.length && index < MAX_VOTES_TO_INSPECT && records.length < HISTORY_LIMIT; index += DETAIL_BATCH_SIZE) {
    const batch = references.slice(index, index + DETAIL_BATCH_SIZE);
    const settled = await Promise.allSettled(batch.map(async (reference) => {
      const xml = await fetchOfficialText(reference.sourceDataURL);
      return parseHouseVote(xml, reference, representative);
    }));
    records.push(...settled
      .filter((result): result is PromiseFulfilledResult<RepresentativeVoteRecord | null> => result.status === "fulfilled")
      .map((result) => result.value)
      .filter((record): record is RepresentativeVoteRecord => Boolean(record)));
  }

  return records.sort((a, b) => b.date.localeCompare(a.date));
}

async function loadHouseVoteList(session: CongressSession) {
  const votes: HouseVoteReference[] = [];
  let offset = 0;
  let count = 1;

  while (offset < count && offset < 1_000) {
    const response = await congressJson(`/house-vote/${session.congress}/${session.session}?limit=250&offset=${offset}`) as {
      houseRollCallVotes?: HouseVoteReference[];
      pagination?: { count?: number };
    };
    const page = response.houseRollCallVotes ?? [];
    votes.push(...page);
    count = response.pagination?.count ?? votes.length;
    if (page.length === 0) break;
    offset += page.length;
  }

  return votes;
}

function parseHouseVote(
  xml: string,
  reference: HouseVoteReference,
  representative: RepresentativeVoteSubject,
): RepresentativeVoteRecord | null {
  const question = tagValue(xml, "vote-question");
  const title = tagValue(xml, "vote-desc") || formatLegislation(reference.legislationType, reference.legislationNumber);
  if (!isHouseFinalDecision(question, title)) return null;

  const memberBlock = allTagBlocks(xml, "recorded-vote").find((block) => {
    const legislator = block.match(/<legislator\b([^>]*)>/i)?.[1] ?? "";
    return attribute(legislator, "name-id").toUpperCase() === representative.id.toUpperCase();
  });
  if (!memberBlock) return null;

  const billNumber = tagValue(xml, "legis-num") || formatLegislation(reference.legislationType, reference.legislationNumber);
  const date = parseHouseDate(tagValue(xml, "action-date"), reference.startDate);
  const rollNumber = Number(tagValue(xml, "rollcall-num")) || reference.rollCallNumber;
  const year = date.slice(0, 4);
  const totals = allTagBlocks(xml, "totals-by-vote")[0] ?? "";

  return {
    id: `house-${reference.congress}-${reference.sessionNumber}-${rollNumber}`,
    chamber: "House",
    congress: reference.congress,
    session: reference.sessionNumber,
    rollNumber,
    date,
    billNumber,
    title,
    topic: categorizeVote(`${billNumber} ${title}`),
    question,
    result: tagValue(xml, "vote-result") || "Recorded",
    position: normalizePosition(tagValue(memberBlock, "vote")),
    yes: Number(tagValue(totals, "yea-total")) || 0,
    no: Number(tagValue(totals, "nay-total")) || 0,
    notVoting: Number(tagValue(totals, "not-voting-total")) || 0,
    sourceUrl: `https://clerk.house.gov/Votes/${year}${String(rollNumber).padStart(3, "0")}`,
    billUrl: reference.legislationUrl,
  };
}

function isHouseFinalDecision(question: string, title: string) {
  const normalized = `${question} ${title}`.toLowerCase();
  if (/motion to recommit|previous question|motion to table|providing for consideration|motion to adjourn/.test(normalized)) return false;
  return /^on passage$/i.test(question.trim())
    || /motion to suspend the rules and pass/i.test(question)
    || /agreeing to the conference report/i.test(question)
    || /motion to concur/i.test(question)
    || /on agreeing to the (?:joint |concurrent )?resolution/i.test(question);
}

async function getSenateHistory(representative: RepresentativeVoteSubject, since: Date) {
  const sessions = sessionsSince(since);
  const menus = await Promise.all(sessions.map(loadSenateVoteMenu));
  const references = menus
    .flat()
    .filter((vote) => new Date(`${vote.date}T00:00:00Z`) >= since)
    .filter((vote) => isSenateFinalDecision(vote.question, vote.title))
    .sort((a, b) => b.date.localeCompare(a.date));

  const records: RepresentativeVoteRecord[] = [];
  for (let index = 0; index < references.length && index < MAX_VOTES_TO_INSPECT && records.length < HISTORY_LIMIT; index += DETAIL_BATCH_SIZE) {
    const batch = references.slice(index, index + DETAIL_BATCH_SIZE);
    const settled = await Promise.allSettled(batch.map(async (reference) => {
      const sourceUrl = senateVoteUrl(reference);
      const xml = await fetchOfficialText(sourceUrl);
      return parseSenateVote(xml, reference, representative, sourceUrl);
    }));
    records.push(...settled
      .filter((result): result is PromiseFulfilledResult<RepresentativeVoteRecord | null> => result.status === "fulfilled")
      .map((result) => result.value)
      .filter((record): record is RepresentativeVoteRecord => Boolean(record)));
  }

  return records.sort((a, b) => b.date.localeCompare(a.date));
}

async function loadSenateVoteMenu(session: CongressSession) {
  const url = `https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_${session.congress}_${session.session}.xml`;
  const xml = await fetchOfficialText(url);
  return allTagBlocks(xml, "vote").map((block) => ({
    congress: session.congress,
    session: session.session,
    year: session.year,
    rollNumber: Number(tagValue(block, "vote_number")),
    date: parseSenateMenuDate(tagValue(block, "vote_date"), session.year),
    issue: tagValue(block, "issue"),
    question: tagValue(block, "question"),
    result: tagValue(block, "result"),
    title: tagValue(block, "title"),
  })).filter((vote) => vote.rollNumber > 0 && Boolean(vote.date));
}

function parseSenateVote(
  xml: string,
  reference: SenateVoteReference,
  representative: RepresentativeVoteSubject,
  sourceUrl: string,
): RepresentativeVoteRecord | null {
  const targetLastName = normalizeName(representative.lastName);
  const memberBlock = allTagBlocks(xml, "member").find((block) => (
    tagValue(block, "state").toUpperCase() === representative.state.toUpperCase()
      && normalizeName(tagValue(block, "last_name")) === targetLastName
  ));
  if (!memberBlock) return null;

  const documentType = tagValue(xml, "document_type");
  const documentNumber = tagValue(xml, "document_number");
  const billNumber = tagValue(xml, "document_name") || tagValue(xml, "vote_title") || reference.issue;
  const title = tagValue(xml, "document_title") || tagValue(xml, "vote_document_text") || reference.title;

  return {
    id: `senate-${reference.congress}-${reference.session}-${reference.rollNumber}`,
    chamber: "Senate",
    congress: reference.congress,
    session: reference.session,
    rollNumber: reference.rollNumber,
    date: reference.date,
    billNumber,
    title,
    topic: categorizeVote(`${billNumber} ${title}`),
    question: tagValue(xml, "question") || reference.question,
    result: tagValue(xml, "vote_result") || reference.result,
    position: normalizePosition(tagValue(memberBlock, "vote_cast")),
    yes: Number(tagValue(xml, "yeas")) || 0,
    no: Number(tagValue(xml, "nays")) || 0,
    notVoting: Number(tagValue(xml, "absent")) || 0,
    sourceUrl: sourceUrl.replace(/\.xml$/i, ".htm"),
    billUrl: congressBillUrl(reference.congress, documentType, documentNumber),
  };
}

function isSenateFinalDecision(question: string, title: string) {
  const normalized = `${question} ${title}`.toLowerCase();
  if (/cloture|motion to proceed|motion to discharge|motion to table|on the nomination/.test(normalized)) return false;
  return /^on passage\b/i.test(question.trim())
    || /^on the (?:bill|joint resolution|resolution|concurrent resolution|conference report)\b/i.test(question.trim())
    || /agreeing to the conference report/i.test(question);
}

function sessionsSince(since: Date): CongressSession[] {
  const currentYear = new Date().getUTCFullYear();
  const sessions: CongressSession[] = [];
  for (let year = since.getUTCFullYear(); year <= currentYear; year += 1) {
    sessions.push({
      year,
      congress: Math.floor((year - 1789) / 2) + 1,
      session: year % 2 === 1 ? 1 : 2,
    });
  }
  return sessions;
}

async function congressJson(path: string) {
  const key = process.env.CONGRESS_API_KEY?.trim();
  if (!key) throw new Error("CONGRESS_API_KEY is not configured.");
  const separator = path.includes("?") ? "&" : "?";
  const response = await fetch(`${CONGRESS_BASE}${path}${separator}format=json&api_key=${encodeURIComponent(key)}`, {
    next: { revalidate: CACHE_SECONDS },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Congress.gov vote list failed (${response.status}).`);
  return response.json();
}

async function fetchOfficialText(url: string) {
  const response = await fetch(url, {
    next: { revalidate: CACHE_SECONDS },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Official vote record failed (${response.status}).`);
  return response.text();
}

function senateVoteUrl(reference: SenateVoteReference) {
  const roll = String(reference.rollNumber).padStart(5, "0");
  return `https://www.senate.gov/legislative/LIS/roll_call_votes/vote${reference.congress}${reference.session}/vote_${reference.congress}_${reference.session}_${roll}.xml`;
}

function congressBillUrl(congress: number, rawType: string, number: string) {
  if (!number) return undefined;
  const type = rawType.toLowerCase().replace(/[^a-z]/g, "");
  const slugs: Record<string, string> = {
    hr: "house-bill",
    s: "senate-bill",
    hjres: "house-joint-resolution",
    sjres: "senate-joint-resolution",
    hres: "house-resolution",
    sres: "senate-resolution",
    hconres: "house-concurrent-resolution",
    sconres: "senate-concurrent-resolution",
  };
  return slugs[type] ? `https://www.congress.gov/bill/${congress}th-congress/${slugs[type]}/${number}` : undefined;
}

function formatLegislation(type?: string, number?: string) {
  if (!type || !number) return "Recorded vote";
  const labels: Record<string, string> = {
    HR: "H.R.", S: "S.", HJRES: "H.J.Res.", SJRES: "S.J.Res.",
    HRES: "H.Res.", SRES: "S.Res.", HCONRES: "H.Con.Res.", SCONRES: "S.Con.Res.",
  };
  return `${labels[type.toUpperCase()] ?? type} ${number}`;
}

function categorizeVote(text: string) {
  const categories: Array<[string, RegExp]> = [
    ["Veterans", /veteran|department of veterans affairs|military famil/i],
    ["Healthcare", /health|medical|medicare|medicaid|prescription|hospital/i],
    ["Childcare & families", /child care|childcare|family|parental|dependent care/i],
    ["Education", /education|school|student|teacher|college|university/i],
    ["Taxes & economy", /tax|revenue|budget|appropriat|small business|economic|debt/i],
    ["Technology & AI", /artificial intelligence|\bai\b|technology|cyber|data privacy|semiconductor/i],
    ["Immigration", /immigration|border|alien|citizenship|asylum/i],
    ["Defense", /defense|armed forces|military|national security|war powers/i],
    ["Environment & energy", /climate|environment|energy|oil|gas|electric|water|conservation/i],
    ["Government", /federal|government|agency|congress|election|ethics/i],
  ];
  return categories.find(([, pattern]) => pattern.test(text))?.[0] ?? "Other";
}

function parseHouseDate(value: string, fallback: string) {
  const parsed = Date.parse(value);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return fallback.slice(0, 10);
}

function parseSenateMenuDate(value: string, year: number) {
  const match = value.trim().match(/^(\d{1,2})-([A-Za-z]{3})$/);
  if (!match) return "";
  const months: Record<string, string> = {
    Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
    Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
  };
  const month = months[`${match[2][0].toUpperCase()}${match[2].slice(1).toLowerCase()}`];
  return month ? `${year}-${month}-${match[1].padStart(2, "0")}` : "";
}

function normalizePosition(value: string): VotePosition {
  const normalized = value.trim().toLowerCase();
  if (normalized === "yea" || normalized === "aye" || normalized === "yes") return "Yes";
  if (normalized === "nay" || normalized === "no") return "No";
  if (normalized === "present") return "Present";
  return "Not voting";
}

function normalizeName(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/gi, "").toLowerCase();
}

function decodeXml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function tagValue(xml: string, tag: string) {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeXml(match[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()) : "";
}

function allTagBlocks(xml: string, tag: string) {
  return Array.from(xml.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi")), (match) => match[1]);
}

function attribute(value: string, name: string) {
  const match = value.match(new RegExp(`${name}=["']([^"']*)["']`, "i"));
  return match ? decodeXml(match[1]) : "";
}
