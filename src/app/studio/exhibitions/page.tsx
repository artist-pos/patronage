import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { RoomsManager } from "../rooms/RoomsManager";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Online Exhibitions — Studio" };

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

export default async function StudioExhibitionsPage() {
  const { supabase, user } = await getServerUser();
  if (!user) redirect("/auth/login");

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .single();

  const [roomsResult, artworksResult] = await Promise.all([
    supabase
      .from("private_rooms")
      .select("id, title, slug, description, show_prices, is_active, created_at")
      .eq("artist_profile_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("artworks")
      .select("id, url, caption, title")
      .eq("profile_id", user.id)
      .eq("is_available", true)
      .order("position", { ascending: true }),
  ]);

  const rooms = roomsResult.data ?? [];

  const roomIds = rooms.map((r) => r.id);
  const countMap: Record<string, number> = {};
  if (roomIds.length > 0) {
    const { data: counts } = await supabase
      .from("private_room_artworks")
      .select("room_id")
      .in("room_id", roomIds);
    for (const row of counts ?? []) {
      countMap[row.room_id] = (countMap[row.room_id] ?? 0) + 1;
    }
  }

  const initialRooms = rooms.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    description: r.description ?? null,
    show_prices: r.show_prices ?? true,
    is_active: r.is_active ?? true,
    created_at: r.created_at,
    artwork_count: countMap[r.id] ?? 0,
  }));

  const availableArtworks = (artworksResult.data ?? []).map((a) => ({
    id: a.id,
    url: a.url,
    caption: a.caption,
    title: a.title,
  }));

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="space-y-1">
        <p className="text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">Selling</p>
        <h1 className="text-[32px] font-normal leading-[38px] tracking-[-0.01em]">Shows</h1>
        <p className="text-[14px] text-[color:var(--ink3)]">
          {initialRooms.length === 0
            ? "Make one to share a chosen set of works by link."
            : "Private links to a chosen set of your works, for collectors and galleries."}
        </p>
      </div>
      <RoomsManager
        initialRooms={initialRooms}
        availableArtworks={availableArtworks}
        username={profileRow?.username ?? ""}
        siteUrl={SITE_URL}
      />
    </div>
  );
}
