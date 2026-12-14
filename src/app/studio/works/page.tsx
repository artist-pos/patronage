import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { WorksTabsClient } from "@/components/studio/WorksTabsClient";
import { loadStudioWorks } from "./load-works";
import { InventoryView } from "@/components/studio/InventoryView";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Portfolio — Studio" };

interface PageProps {
  searchParams: Promise<{ wf?: string; view?: string; loc?: string }>;
}

export default async function StudioWorksPage({ searchParams }: PageProps) {
  const { supabase, user } = await getServerUser();
  if (!user) redirect("/auth/login");

  const params = await searchParams;
  // For sale and Sold have their own page now.
  if (params.wf === "for-sale") redirect("/studio/for-sale");
  if (params.wf === "sold") redirect("/studio/for-sale?tab=sold");

  if (params.view === "inventory") {
    return (
      <div>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] text-[color:var(--ink3)]">Your work</p>
            <h1 className="text-[28px] font-normal leading-[34px] tracking-[-0.01em]">Portfolio</h1>
          </div>
          <div className="inline-flex shrink-0 border border-[#D6D3D1] bg-white">
            <Link href="/studio/works" className="flex h-[30px] items-center px-3 text-[13px] text-[#57534E]">Grid</Link>
            <Link href="/studio/works?view=list" className="flex h-[30px] items-center px-3 text-[13px] text-[#57534E]">List</Link>
            <span aria-current="page" className="flex h-[30px] items-center bg-foreground px-3 text-[13px] text-white">Inventory</span>
          </div>
        </div>
        <InventoryView supabase={supabase} userId={user.id} loc={params.loc ?? ""} />
      </div>
    );
  }

  const data = await loadStudioWorks(supabase, user);
  const tab = params.wf === "featured" || params.wf === "series" || params.wf === "hidden" ? params.wf : "all";

  return <WorksTabsClient mode="portfolio" initialFilter={tab} initialView={params.view === "list" ? "list" : "grid"} {...data} />;
}