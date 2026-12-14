import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getLatestUpdates, parseFeedKinds } from "@/lib/feed";
import { getFollowingFeedArtistIds } from "@/lib/following-ids";

// Larger than the page's INITIAL_COUNT of 10. The first ten are what the user
// waits on, so keep those tight; every page after that is fetched ahead of the
// scroll, where the ~250ms round-trip matters more than the payload (a page of
// 20 is ~28KB). Halving the number of round-trips halves the chances of
// stalling at the bottom of the feed.
const PAGE_SIZE = 20;

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const offset = parseInt(searchParams.get("offset") ?? "0", 10);
  const audience = searchParams.get("audience") ?? "everyone";

  try {
    // Auth is now needed for every audience, not just following/subscribed: the
    // admin_hidden filter (migration 177) applies to signed-out viewers only, so
    // page 2+ of the public feed must be filtered the same way page 1 was.
    const { supabase, user } = await getServerUser();
    let artistIds: string[] | undefined;

    // "subscribed" is the old Supporting feed, now part of Following.
    if (audience === "following" || audience === "subscribed") {
      artistIds = user ? await getFollowingFeedArtistIds(supabase, user.id) : [];
    }

    // Explore sidebar filters (227), the same ones page 1 was rendered with.
    const filters = {
      kinds: parseFeedKinds(searchParams.get("kind")),
      discipline: searchParams.get("discipline") ?? undefined,
      regionId: searchParams.get("region") ?? undefined,
    };
    const updates = await getLatestUpdates(PAGE_SIZE, offset, artistIds, !!user, filters);
    return NextResponse.json(
      { updates, hasMore: updates.length === PAGE_SIZE },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Failed to load updates" }, { status: 500 });
  }
}
