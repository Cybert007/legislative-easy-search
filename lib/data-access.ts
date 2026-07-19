import billsJson from "@/data/bills.json";
import type { Bill, BillSearchFilters } from "@/lib/types";

const bills = billsJson as Bill[];

function normalizedTokens(value: string) {
  const ignored = new Set([
    "a", "about", "and", "are", "bills", "congress", "did", "for", "have",
    "how", "in", "last", "legislation", "of", "on", "past", "policies",
    "recent", "the", "what", "years",
  ]);
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !ignored.has(token));
}

export function getAllBills(): Bill[] {
  return bills;
}

export function getBillById(id: string): Bill | undefined {
  return bills.find((bill) => bill.id === id);
}

export function searchBills(
  query: string,
  filters: BillSearchFilters = {},
): Bill[] {
  const tokens = normalizedTokens(query);
  const now = new Date("2026-07-18T00:00:00Z");

  return bills
    .map((bill) => {
      const searchable = [
        bill.number,
        bill.title,
        bill.shortTitle,
        bill.summary,
        ...bill.topics,
      ].join(" ").toLowerCase();
      const score = tokens.length === 0
        ? 1
        : tokens.reduce((total, token) => total + (searchable.includes(token) ? 1 : 0), 0);
      return { bill, score };
    })
    .filter(({ bill, score }) => {
      if (tokens.length > 0 && score === 0) return false;
      if (filters.status && filters.status !== "all" && bill.status !== filters.status) return false;
      if (filters.chamber && filters.chamber !== "all") {
        const available = filters.chamber === "House" ? bill.houseVote : bill.senateVote;
        if (!available) return false;
      }
      if (filters.party && filters.party !== "all") {
        if (!bill.memberVotes.some((vote) => vote.party === filters.party)) return false;
      }
      if (filters.state && filters.state !== "all") {
        if (!bill.memberVotes.some((vote) => vote.state === filters.state)) return false;
      }
      if (filters.position && filters.position !== "all") {
        if (!bill.memberVotes.some((vote) => vote.position === filters.position)) return false;
      }
      if (filters.dateRange && filters.dateRange !== "all") {
        const years = Number.parseInt(filters.dateRange, 10);
        const cutoff = new Date(now);
        cutoff.setUTCFullYear(now.getUTCFullYear() - years);
        if (new Date(bill.lastActionDate) < cutoff) return false;
      }
      return true;
    })
    .sort((a, b) => b.score - a.score || b.bill.lastActionDate.localeCompare(a.bill.lastActionDate))
    .map(({ bill }) => bill);
}

export function filterBills(billsToFilter: Bill[], filters: BillSearchFilters = {}): Bill[] {
  const now = new Date();
  return billsToFilter.filter((bill) => {
    if (filters.status && filters.status !== "all" && bill.status !== filters.status) return false;
    if (filters.chamber && filters.chamber !== "all") {
      const available = filters.chamber === "House" ? bill.houseVote : bill.senateVote;
      if (!available) return false;
    }
    if (filters.party && filters.party !== "all" && !bill.memberVotes.some((vote) => vote.party === filters.party)) return false;
    if (filters.state && filters.state !== "all" && !bill.memberVotes.some((vote) => vote.state === filters.state)) return false;
    if (filters.position && filters.position !== "all" && !bill.memberVotes.some((vote) => vote.position === filters.position)) return false;
    if (filters.dateRange && filters.dateRange !== "all") {
      const years = Number.parseInt(filters.dateRange, 10);
      const cutoff = new Date(now);
      cutoff.setUTCFullYear(now.getUTCFullYear() - years);
      if (new Date(bill.lastActionDate) < cutoff) return false;
    }
    return true;
  });
}

// Live-data connection points:
// 1. Replace getAllBills/getBillById with Congress.gov bill, summary and action fetches.
// 2. Normalize House Clerk and Senate roll-call XML into ChamberVote/MemberVote.
// 3. Resolve official bill text and public-law links through GovInfo.
// The UI imports only these functions, so source changes remain isolated here.
