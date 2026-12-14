import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { WorksTabsClient } from "@/components/studio/WorksTabsClient";
import { loadStudioWorks } from "../works/load-works";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "For sale — Studio" };

interface PageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function StudioForSalePage({ searchParams }: PageProps) {
  const { supabase, user } = await getServerUser();
  if (!user) redirect("/auth/login");

  const params = await searchParams;
  const data = await loadStudioWorks(supabase, user);

  return <WorksTabsClient mode="sale" initialFilter={params.tab === "sold" ? "sold" : "for-sale"} initialView="table" {...data} />;
}