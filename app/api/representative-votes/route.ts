import { NextRequest, NextResponse } from "next/server";
import {
  getRepresentativeVoteHistory,
  type RepresentativeVoteSubject,
} from "@/lib/representative-votes";

export const runtime = "nodejs";
export const maxDuration = 60;

const roles = new Set<RepresentativeVoteSubject["role"]>([
  "U.S. Representative",
  "U.S. Delegate",
  "Resident Commissioner",
  "U.S. Senator",
]);

export async function POST(request: NextRequest) {
  let representative: RepresentativeVoteSubject | null = null;
  let years = 3;

  try {
    const body = await request.json() as { representative?: Partial<RepresentativeVoteSubject>; years?: unknown };
    const candidate = body.representative;
    const parsedYears = Number(body.years);
    if (candidate
      && typeof candidate.id === "string"
      && typeof candidate.name === "string"
      && typeof candidate.lastName === "string"
      && typeof candidate.state === "string"
      && typeof candidate.role === "string"
      && roles.has(candidate.role as RepresentativeVoteSubject["role"])) {
      representative = {
        id: candidate.id.trim(),
        name: candidate.name.trim(),
        lastName: candidate.lastName.trim(),
        state: candidate.state.trim().toUpperCase(),
        role: candidate.role as RepresentativeVoteSubject["role"],
      };
    }
    years = parsedYears === 1 || parsedYears === 5 ? parsedYears : 3;
  } catch {
    return NextResponse.json({ error: "The voting-record request was not valid." }, { status: 400 });
  }

  if (!representative
    || !/^[A-Z0-9-]{2,20}$/i.test(representative.id)
    || representative.name.length < 2
    || representative.name.length > 100
    || representative.lastName.length < 1
    || representative.lastName.length > 60
    || !/^[A-Z]{2}$/.test(representative.state)) {
    return NextResponse.json({ error: "Choose a valid federal representative." }, { status: 400 });
  }

  try {
    const history = await getRepresentativeVoteHistory(representative, years);
    return NextResponse.json(history, {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  } catch (error) {
    console.error("Representative voting history failed", error);
    return NextResponse.json({
      error: "The official roll-call services could not complete this request. Please try again shortly.",
    }, { status: 502 });
  }
}
