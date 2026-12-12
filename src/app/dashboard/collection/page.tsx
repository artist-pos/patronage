import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCollection } from "@/lib/collection";
import { CollectionBoard } from "@/components/collection/CollectionBoard";
import { DEFAULT_EMBED_CONFIG } from "@/types/database";
import type { CollectionGroup, PatronEmbedConfig } from "@/types/database";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Collection",
};

export default async function CollectionPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?redirect=/dashboard/collection");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, username")
    .eq("id", user.id)
    .single();

  if (profile?.role === "partner") redirect("/studio");

  const username = profile?.username ?? "";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
  const embedConfig: PatronEmbedConfig = { ...DEFAULT_EMBED_CONFIG };

  const [entries, groupsResult] = await Promise.all([
    getCollection(user.id),
    supabase.from("collection_groups").select("*").eq("holder_id", user.id).order("position"),
  ]);

  const groups = (groupsResult.data ?? []) as CollectionGroup[];

  return (
    <div className="mx-auto max-w-[1600px] px-4 pb-16 pt-6 sm:px-6 lg:px-12">
      <CollectionBoard entries={entries} groups={groups} username={username} siteUrl={siteUrl} embedConfig={embedConfig} variant="page" />
    </div>
  );
}
