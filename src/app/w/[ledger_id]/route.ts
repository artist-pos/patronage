import { NextRequest, NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * The address printed on a work (the QR code on the back): /w/<provenance
 * record ID>. It never changes, and sends people to wherever the work's page
 * is now, with its process thread, so a renamed account or a new owner never
 * breaks a printed code. Unknown IDs go to the provenance lookup.
 */
// public: record ID short link: redirects to a public work page
export async function GET(req: NextRequest, { params }: { params: Promise<{ ledger_id: string }> }) {
  const { ledger_id } = await params;
  const id = decodeURIComponent(ledger_id).trim().toUpperCase();
  const supabase = createPublicClient();

  const { data: art } = await supabase
    .from("artworks")
    .select("id, slug, profile:profiles!profile_id (username)")
    .eq("ledger_id", id)
    .maybeSingle();
  const username = (art as unknown as { profile: { username: string | null } | null } | null)?.profile?.username;

  const to = art && username ? `/${username}/works/${art.slug ?? art.id}` : `/provenance/${encodeURIComponent(id)}`;
  return NextResponse.redirect(new URL(to, req.nextUrl.origin), 307);
}
