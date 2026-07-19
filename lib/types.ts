export type Party = "Democratic" | "Republican" | "Independent" | "Other";
export type Chamber = "House" | "Senate";
export type VotePosition = "Yes" | "No" | "Present" | "Not voting";
export type BillStatus =
  | "introduced"
  | "became_law"
  | "passed_house"
  | "passed_senate"
  | "failed_house"
  | "failed_senate";

export interface PartyVote {
  party: Party;
  yes: number;
  no: number;
  present?: number;
  notVoting: number;
}

export interface ChamberVote {
  chamber: Chamber;
  date: string;
  question: string;
  result: "Passed" | "Failed";
  yes: number;
  no: number;
  present?: number;
  notVoting: number;
  parties: PartyVote[];
  sourceUrl?: string;
  rollNumber?: number;
}

export interface MemberVote {
  id: string;
  name: string;
  party: Party;
  state: string;
  chamber: Chamber;
  district: string | null;
  position: VotePosition;
}

export interface TimelineStep {
  label: string;
  date: string;
  state: "complete" | "current" | "failed" | "pending";
}

export interface SourceLink {
  label: string;
  url: string;
}

export interface Bill {
  id: string;
  number: string;
  congress: number;
  title: string;
  shortTitle: string;
  topics: string[];
  summary: string;
  introducedDate: string;
  lastActionDate: string;
  status: BillStatus;
  statusLabel: string;
  timeline: TimelineStep[];
  houseVote: ChamberVote | null;
  senateVote: ChamberVote | null;
  memberVotes: MemberVote[];
  sources: SourceLink[];
}

export interface BillSearchFilters {
  chamber?: "all" | Chamber;
  party?: "all" | Party;
  state?: "all" | string;
  position?: "all" | VotePosition;
  status?: "all" | BillStatus;
  dateRange?: "all" | "1y" | "3y" | "5y";
}
