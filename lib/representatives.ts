import "server-only";

const CENSUS_GEOCODER_URL = "https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress";
const HOUSE_MEMBERS_URL = "https://clerk.house.gov/xml/lists/MemberData.xml";
const SENATE_MEMBERS_URL = "https://www.senate.gov/general/contact_information/senators_cfm.xml";

export type RepresentativeContact = {
  id: string;
  role: "U.S. Representative" | "U.S. Delegate" | "Resident Commissioner" | "U.S. Senator";
  name: string;
  lastName: string;
  party: string;
  state: string;
  districtLabel: string;
  phone: string;
  officeAddress: string;
  officialWebsite?: string;
  contactUrl?: string;
  profileUrl?: string;
};

export type RepresentativeLookup = {
  matchedAddress: string;
  stateName: string;
  stateCode: string;
  district: string;
  representatives: RepresentativeContact[];
};

type CensusMatch = {
  matchedAddress?: string;
  addressComponents?: { state?: string; zip?: string };
  geographies?: Record<string, Array<Record<string, string>>>;
};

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
  return match ? decodeXml(match[1].replace(/<[^>]+>/g, "").trim()) : "";
}

function tagBlocks(xml: string, tag: string) {
  return [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${tag}>`, "gi"))].map((match) => match[0]);
}

function partyName(value: string) {
  const party = value.trim().toUpperCase();
  if (party === "D") return "Democratic";
  if (party === "R") return "Republican";
  if (party === "I") return "Independent";
  return value.trim() || "Not listed";
}

function houseBuildingName(code: string) {
  const buildings: Record<string, string> = {
    CHOB: "Cannon House Office Building",
    LHOB: "Longworth House Office Building",
    RHOB: "Rayburn House Office Building",
    FHOB: "Ford House Office Building",
  };
  return buildings[code] ?? code;
}

function houseRole(block: string): RepresentativeContact["role"] {
  const type = tagValue(block, "member-type").toLowerCase();
  if (type.includes("resident commissioner")) return "Resident Commissioner";
  if (type.includes("delegate")) return "U.S. Delegate";
  return "U.S. Representative";
}

function parseHouseMember(xml: string, stateCode: string, district: string) {
  const target = `${stateCode}${district.padStart(2, "0")}`.toUpperCase();
  const block = tagBlocks(xml, "member").find((member) => tagValue(member, "statedistrict").toUpperCase() === target);
  if (!block) return null;

  const bioguideId = tagValue(block, "bioguideID");
  const room = tagValue(block, "office-room");
  const building = houseBuildingName(tagValue(block, "office-building"));
  const zip = tagValue(block, "office-zip");
  const suffix = tagValue(block, "office-zip-suffix");
  const officeParts = [room && building ? `${room} ${building}` : building, `Washington, DC ${zip}${suffix ? `-${suffix}` : ""}`].filter(Boolean);
  const districtText = tagValue(block, "district");

  return {
    id: bioguideId || target,
    role: houseRole(block),
    name: tagValue(block, "official-name"),
    lastName: tagValue(block, "lastname") || tagValue(block, "sort-name").split(",")[0] || tagValue(block, "official-name").split(" ").at(-1) || "",
    party: partyName(tagValue(block, "party")),
    state: stateCode,
    districtLabel: districtText ? `${stateCode} · ${districtText} District` : `${stateCode}-${district}`,
    phone: tagValue(block, "phone"),
    officeAddress: officeParts.join(", "),
    profileUrl: bioguideId ? `https://clerk.house.gov/members/${bioguideId}` : "https://www.house.gov/representatives",
  } satisfies RepresentativeContact;
}

function parseSenators(xml: string, stateCode: string) {
  return tagBlocks(xml, "member")
    .filter((block) => tagValue(block, "state").toUpperCase() === stateCode.toUpperCase())
    .map((block) => {
      const website = tagValue(block, "website");
      const contactUrl = tagValue(block, "email");
      const bioguideId = tagValue(block, "bioguide_id");
      const fullName = [tagValue(block, "first_name"), tagValue(block, "last_name")].filter(Boolean).join(" ");
      return {
        id: bioguideId || `${stateCode}-${tagValue(block, "last_name")}`,
        role: "U.S. Senator",
        name: fullName || tagValue(block, "member_full"),
        lastName: tagValue(block, "last_name"),
        party: partyName(tagValue(block, "party")),
        state: stateCode,
        districtLabel: stateCode,
        phone: tagValue(block, "phone"),
        officeAddress: tagValue(block, "address"),
        officialWebsite: website || undefined,
        contactUrl: contactUrl && contactUrl !== website ? contactUrl : undefined,
      } satisfies RepresentativeContact;
    });
}

function censusDistrict(match: CensusMatch) {
  const geographies = match.geographies ?? {};
  const layer = Object.entries(geographies).find(([name]) => /congressional districts/i.test(name))?.[1]?.[0];
  if (!layer) return "";
  const code = Object.entries(layer).find(([key]) => /^CD\d+$/i.test(key))?.[1] ?? layer.BASENAME ?? "";
  const numeric = code.match(/\d+/)?.[0];
  return numeric ? String(Number(numeric)).padStart(2, "0") : "";
}

function censusStateName(match: CensusMatch) {
  const states = Object.entries(match.geographies ?? {}).find(([name]) => /^states$/i.test(name))?.[1]?.[0];
  return states?.BASENAME ?? match.addressComponents?.state ?? "";
}

async function fetchText(url: string, options?: RequestInit & { next?: { revalidate: number } }) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Official directory request failed (${response.status}).`);
  return response.text();
}

export async function findRepresentatives(address: string): Promise<RepresentativeLookup | null> {
  const censusUrl = new URL(CENSUS_GEOCODER_URL);
  censusUrl.searchParams.set("address", address);
  censusUrl.searchParams.set("benchmark", "Public_AR_Current");
  censusUrl.searchParams.set("vintage", "Current_Current");
  censusUrl.searchParams.set("format", "json");

  const censusResponse = await fetch(censusUrl, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!censusResponse.ok) throw new Error(`Census address lookup failed (${censusResponse.status}).`);

  const census = await censusResponse.json() as { result?: { addressMatches?: CensusMatch[] } };
  const match = census.result?.addressMatches?.[0];
  if (!match) return null;

  const stateCode = match.addressComponents?.state?.toUpperCase() ?? "";
  const district = censusDistrict(match);
  if (!stateCode || !district) return null;

  const [houseXml, senateXml] = await Promise.all([
    fetchText(HOUSE_MEMBERS_URL, { next: { revalidate: 21_600 } }),
    fetchText(SENATE_MEMBERS_URL, { next: { revalidate: 21_600 } }),
  ]);

  const houseMember = parseHouseMember(houseXml, stateCode, district);
  const senators = parseSenators(senateXml, stateCode);

  return {
    matchedAddress: match.matchedAddress ?? address,
    stateName: censusStateName(match),
    stateCode,
    district,
    representatives: [...(houseMember ? [houseMember] : []), ...senators],
  };
}
