import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getActingOrg } from "@/lib/partner-org";
import { loadOrgMembers } from "@/lib/partner-members";
import { OrgSideNav } from "@/components/partner/OrgSideNav";
import { MembersManager } from "./MembersManager";

export const metadata: Metadata = {
  title: "Members",
  robots: { index: false, follow: false },
};

/**
 * Who can manage this organisation. Every member is a full owner, alongside the
 * organisation's own login.
 */
export default async function PartnerMembersPage() {
  const { supabase, user, orgId } = await getActingOrg();
  if (!user || !orgId) redirect("/auth/login?next=/partner/members");

  const loaded = await loadOrgMembers(orgId, user.id);
  if (!loaded) redirect("/dashboard");
  const { orgName, members } = loaded;
  const { data: org } = await supabase.from("profiles").select("username, avatar_url").eq("id", orgId).single();

  return (
    <div className="mx-auto grid max-w-[1600px] grid-cols-1 items-start gap-10 px-6 pb-[72px] pt-8 sm:px-12 lg:grid-cols-[220px_minmax(0,1fr)]">
      <OrgSideNav
        orgName={orgName}
        orgUsername={org?.username ?? ""}
        orgImg={org?.avatar_url ?? null}
        settingsHref={orgId === user.id ? "/settings" : `/settings?org=${orgId}`}
        active="members"
      />
      <main className="min-w-0 max-w-[760px]">
        <h1 className="text-[32px] font-normal leading-[38px] tracking-[-0.01em]">Members</h1>
        <p className="mb-[30px] mt-1.5 text-[14px] text-[color:var(--ink3)]">People who manage {orgName} with you.</p>
        <MembersManager orgId={orgId} orgName={orgName} members={members} />
      </main>
    </div>
  );
}