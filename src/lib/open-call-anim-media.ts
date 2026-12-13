import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

// Real work for the open call animation on the Partners pages: the illustrative
// applicant (Blake) choosing works from his profile, and his studio thread in
// the report step. Same for every visitor, so cached.
export interface OpenCallAnimMedia {
  works: { src: string; alt: string }[];
  thread: { src: string; title: string; date: string }[];
}

const EMPTY: OpenCallAnimMedia = { works: [], thread: [] };

// The image band on /partners: recent work from artists on Patronage, one
// work per artist, credited. Photography carries the page.
export interface GalleryWork {
  src: string;
  title: string;
  artist: string;
  username: string;
}

export const getPartnersGallery = unstable_cache(
  async (): Promise<GalleryWork[]> => {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("artworks")
      .select("url, thumb_url, title, profile:profiles!profile_id!inner(username, full_name, is_minor, is_active)")
      .eq("profile.is_minor", false)
      .eq("profile.is_active", true)
      .eq("hide_from_archive", false)
      .not("url", "is", null)
      .order("created_at", { ascending: false })
      .limit(120);

    type Row = {
      url: string;
      thumb_url: string | null;
      title: string | null;
      profile: { username: string; full_name: string | null } | null;
    };
    const seen = new Set<string>();
    const out: GalleryWork[] = [];
    for (const w of (data ?? []) as unknown as Row[]) {
      if (!w.profile || seen.has(w.profile.username)) continue;
      seen.add(w.profile.username);
      out.push({
        src: w.thumb_url || w.url,
        title: w.title ?? "Untitled",
        artist: w.profile.full_name ?? w.profile.username,
        username: w.profile.username,
      });
      if (out.length === 10) break;
    }
    return out;
  },
  ["partners-gallery"],
  { revalidate: 3600, tags: ["partners-gallery"] }
);

export const getOpenCallAnimMedia = unstable_cache(
  async (): Promise<OpenCallAnimMedia> => {
    const supabase = createPublicClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", "blakeaitken")
      .maybeSingle();
    if (!profile) return EMPTY;

    const [worksRes, updatesRes] = await Promise.all([
      supabase
        .from("artworks")
        .select("url, thumb_url, title")
        .eq("profile_id", profile.id)
        .eq("is_available", false)
        .eq("hide_from_archive", false)
        .order("position", { ascending: true })
        .limit(6),
      supabase
        .from("project_updates")
        .select("image_url, thumb_url, title, caption, created_at")
        .eq("artist_id", profile.id)
        .eq("content_type", "image")
        .not("image_url", "is", null)
        .order("created_at", { ascending: false })
        .limit(3),
    ]);

    const works = (worksRes.data ?? []).map((w) => ({
      src: (w.thumb_url as string | null) || (w.url as string),
      alt: (w.title as string | null) ?? "Work by Blake Aitken",
    }));

    const thread = (updatesRes.data ?? [])
      .reverse()
      .map((u) => ({
        src: (u.thumb_url as string | null) || (u.image_url as string),
        title: (u.title as string | null) || (u.caption as string | null)?.split("\n")[0]?.slice(0, 48) || "Update",
        date: new Date(u.created_at as string).toLocaleDateString("en-NZ", { day: "numeric", month: "short" }),
      }));

    return { works, thread };
  },
  ["open-call-anim-media"],
  { revalidate: 3600, tags: ["open-call-anim-media"] }
);
