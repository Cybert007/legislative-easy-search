import { NextRequest, NextResponse } from "next/server";
import { findRepresentatives } from "@/lib/representatives";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  let address = "";
  try {
    const body = await request.json() as { address?: unknown };
    address = typeof body.address === "string" ? body.address.trim() : "";
  } catch {
    return NextResponse.json({ error: "Enter a valid street address." }, { status: 400 });
  }

  if (address.length < 10 || address.length > 200) {
    return NextResponse.json({ error: "Enter your full street address, city, state, and ZIP code." }, { status: 400 });
  }

  try {
    const result = await findRepresentatives(address);
    if (!result) {
      return NextResponse.json({ error: "We could not match that address. Check the street, city, state, and ZIP code, then try again." }, { status: 404 });
    }
    if (result.representatives.length === 0) {
      return NextResponse.json({ error: "The address matched, but the current congressional directory did not return a representative." }, { status: 404 });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Official representative lookup failed", error);
    return NextResponse.json({ error: "The official lookup services are temporarily unavailable. Please try again shortly." }, { status: 502 });
  }
}
