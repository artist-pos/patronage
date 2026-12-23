import { NextRequest, NextResponse } from "next/server";
import { getExploreCard } from "@/lib/public-art";

/** One region's map and places for the public art card on /feed. The same for every visitor. */
// public: public art map data, public fields only
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("region") ?? "";
  // Checked against the real regions first, so made-up names never reach the cache.
  const all = await getExploreCard(null);
  if (!all?.regions.some((r) => r.slug === slug)) return NextResponse.json({ error: "Unknown region" }, { status: 404 });
  const card = await getExploreCard(slug);
  if (!card) return NextResponse.json({ error: "Unknown region" }, { status: 404 });
  return NextResponse.json(card, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
}
