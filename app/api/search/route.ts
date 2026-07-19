import { NextRequest, NextResponse } from "next/server";
import { getAllBills } from "@/lib/data-access";
import { liveDataConfigured, searchLiveBills } from "@/lib/live-data";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!query) {
    return NextResponse.json({ error: "Enter a topic or question to search." }, { status: 400 });
  }

  if (!liveDataConfigured()) {
    if (process.env.NODE_ENV === "development") {
      return NextResponse.json({
        bills: getAllBills(),
        source: "mock",
        notice: "Live API keys are not configured in this local environment.",
      });
    }
    return NextResponse.json({ error: "Live government data is not configured." }, { status: 503 });
  }

  try {
    const result = await searchLiveBills(query);
    return NextResponse.json({ ...result, source: "live" }, {
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" },
    });
  } catch (error) {
    console.error("Live legislative search failed", error);
    return NextResponse.json({
      error: "The official records service could not complete this search. Please try again shortly.",
    }, { status: 502 });
  }
}
