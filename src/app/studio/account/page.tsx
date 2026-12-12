import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getProfileById } from "@/lib/profiles";
import { DigestToggle } from "@/components/profile/DigestToggle";
import { ReminderToggle } from "@/components/profile/ReminderToggle";
import { ProfileViewsToggle } from "@/components/profile/ProfileViewsToggle";
import { OrgAlertsToggle } from "@/components/profile/OrgAlertsToggle";
import { TerminateAccountButton } from "@/components/profile/TerminateAccountButton";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Account — Studio" };

export default async function StudioAccountPage() {
  const { user } = await getServerUser();
  if (!user) redirect("/auth/login");

  const fullProfile = await getProfileById(user.id);
  if (!fullProfile) redirect("/auth/login");

  return (
    <div className="max-w-[720px]">
      <div className="mb-[22px]">
        <p className="text-[13px] text-[color:var(--ink3)]">You</p>
        <h2 className="mt-0.5 text-[28px] font-normal leading-[34px] tracking-[-0.01em]">Account</h2>
      </div>

      <section>
        <h3 className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">Email</h3>
        <div className="border-b border-border">
          <DigestToggle
            initial={fullProfile.weekly_digest ?? true}
            autoSync={fullProfile.weekly_digest === null}
          />
          <ReminderToggle initial={fullProfile.deadline_reminders ?? true} />
          <OrgAlertsToggle initial={fullProfile.opportunity_alerts ?? true} />
          <ProfileViewsToggle initial={fullProfile.profile_view_emails ?? true} />
        </div>
      </section>

      <section className="mt-12 border-t border-foreground pt-7">
        <h3 className="mb-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-[#B42318]">Close account</h3>
        <p className="mb-4 max-w-[560px] text-[14px] leading-5 text-[color:var(--ink3)]">
          Closing is permanent. Your profile, portfolio images and all your data are deleted straight away and can&rsquo;t be recovered.
        </p>
        <TerminateAccountButton />
      </section>
    </div>
  );
}