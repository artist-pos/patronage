import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCollection } from "@/lib/collection";
import { CollectionBoard } from "@/components/collection/CollectionBoard";
import { DEFAULT_EMBED_CONFIG } from "@/types/database";
import type { CollectionGroup, PatronEmbedConfig } from "@/types/database";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Collection — Studio",
};

export default async function StudioCollectionPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?redirect=/studio/collection");

  const [entries, profileResult, groupsResult] = await Promise.all([
    getCollection(user.id),
    supabase.from("profiles").select("username, role").eq("id", user.id).single(),
    supabase.from("collection_groups").select("*").eq("holder_id", user.id).order("position"),
  ]);

  // Non-artist roles manage collection via /dashboard/collection
  const role = profileResult.data?.role;
  if (role && !["artist", "owner", "admin"].includes(role)) {
    redirect("/dashboard/collection");
  }

  const username = profileResult.data?.username ?? "";
  const groups = (groupsResult.data ?? []) as CollectionGroup[];
  const embedConfig: PatronEmbedConfig = { ...DEFAULT_EMBED_CONFIG };
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

  return (
    <CollectionBoard entries={entries} groups={groups} username={username} siteUrl={siteUrl} embedConfig={embedConfig} variant="studio" />
  );
}
