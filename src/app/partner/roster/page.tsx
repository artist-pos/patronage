import { redirect } from "next/navigation";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActingOrg } from "@/lib/partner-org";
import { canKeepRoster, orgCategory } from "@/lib/org-categories";
import { RosterManager, type RosterEntry } from "./RosterManager";
import { InviteUpload } from "./InviteUpload";
import { InviteCopyEditor } from "./InviteCopyEditor";
import { OrgJoinLink } from "./OrgJoinLink";
import { CohortManager, type CohortView } from "./CohortManager";
import { COHORT_MATCH_MIN_MEMBERS, getCohortSummaries } from "@/lib/cohorts";
import { opportunityUrl } from "@/lib/digest";
import { defaultInviteCopy } from "@/lib/email";
import { getLocalBoards } from "@/lib/regions";
import type { Metadata } from "next";

// The invitation upload can call a language model for messy files, which takes longer
// than a page render.
export const maxDuration = 60;

export const metadata: Metadata = {
  title: "Your artists",
  robots: { index: false, follow: false },
};

/**
 * An organisation's artists.
 *
 * Its own space rather than a settings tab, on the same logic as the artist
 * studio: this is the organisation's public-facing content, not a configuration
 * toggle. Settings is where you configure things.
 *
 * Two halves, and they are different jobs. The roster is the consented list that
 * renders on the public page. The invitation tool is acquisition, and any
 * organisation may use it, including a regional arts body that keeps no roster
 * at all.
 */
export default async function PartnerRosterPage() {
  const { supabase, user, orgId } = await getActingOrg();
  if (!user || !orgId) redirect("/auth/login?next=/partner/roster");
  // Membership was checked by getActingOrg(); the invitation settings are
  // private columns, so they are read with the service role.
  const { data: profileRow } = await createAdminClient()
    .from("profiles")
    .select(`id, role, org_category, full_name, username, region_id, regions(name),
            org_invite_subject, org_invite_headline, org_invite_subhead,
            org_invite_message, org_invite_reply_to`)
    .eq("id", orgId)
    .single();

  const profile = profileRow as {
    id: string;
    role: string;
    org_category: string | null;
    full_name: string | null;
    username: string;
    region_id: string | null;
    regions: { name: string } | null;
    org_invite_subject: string | null;
    org_invite_headline: string | null;
    org_invite_subhead: string | null;
    org_invite_message: string | null;
    org_invite_reply_to: string | null;
  } | null;

  if (!profile || (profile.role !== "partner" && profile.role !== "admin")) {
    redirect("/");
  }

  const category = orgCategory(profile.org_category);
  const keepsRoster = canKeepRoster(profile.org_category);
  const isAlumni = category?.hasAlumni ?? false;

  const admin = createAdminClient();

  // The roster, if one has been opened, and the invitation funnel. Independent
  // reads, so they go together.
  const showRegion = profile.org_category === "regional_arts_org" && !!profile.region_id;
  const [{ data: rosterRow }, { data: inviteRows }, { data: regionRows }, allBoards, { count: linkJoins }] = await Promise.all([
    admin
      .from("collectives")
      .select("id, name, relationship, is_public")
      .eq("org_profile_id", profile.id)
      .limit(1)
      .maybeSingle(),
    admin
      .from("artist_invitations")
      .select("status")
      .eq("org_profile_id", profile.id),
    // Everyone working in the region. Already public on the region's page, so
    // this is a convenience view, not a disclosure.
    showRegion
      ? admin
          .from("profiles")
          .select("id, username, full_name, city, local_board_id")
          .eq("region_id", profile.region_id)
          .eq("is_active", true)
          .eq("is_minor", false)
          .in("role", ["artist", "owner"])
          .order("full_name", { ascending: true })
          .limit(300)
      : Promise.resolve({ data: [] }),
    showRegion ? getLocalBoards() : Promise.resolve([]),
    // Profiles made through the open onboarding link (/{username}/join).
    admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("invited_by_org_id", profile.id)
      .eq("signup_source", "org_link"),
  ]);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
  const joinUrl = `${siteUrl}/${profile.username}/join`;
  const cohorts: CohortView[] = (await getCohortSummaries(profile.id)).map((c) => ({
    id: c.id,
    name: c.name,
    year: c.year,
    url: `${siteUrl}/c/${c.code}`,
    isActive: c.is_active,
    memberCount: c.memberCount,
    minMembers: COHORT_MATCH_MIN_MEMBERS,
    matches: c.matches
      ? c.matches.map((o) => ({
          title: o.title,
          organiser: o.organiser,
          deadline: o.deadline
            ? new Date(o.deadline + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "short" })
            : null,
          url: opportunityUrl(o, siteUrl, "cohort"),
        }))
      : null,
  }));
  const regionArtists = (regionRows ?? []) as Array<{
    id: string;
    username: string;
    full_name: string | null;
    city: string | null;
    local_board_id: string | null;
  }>;

  // Sub-areas of the region (Auckland's local boards), when it has any and at
  // least one artist has named theirs. Grouped so a board's arts broker can
  // find their own people; anyone who has not chosen sits under "Not set".
  const regionBoards = allBoards.filter((b) => b.region_id === profile.region_id);
  const groups: Array<{ key: string; title: string | null; artists: typeof regionArtists }> = [];
  if (regionBoards.length > 0 && regionArtists.some((a) => a.local_board_id)) {
    for (const b of regionBoards) {
      const inBoard = regionArtists.filter((a) => a.local_board_id === b.id);
      if (inBoard.length > 0) groups.push({ key: b.id, title: b.name, artists: inBoard });
    }
    const unset = regionArtists.filter(
      (a) => !a.local_board_id || !regionBoards.some((b) => b.id === a.local_board_id)
    );
    if (unset.length > 0) groups.push({ key: "none", title: "Local board not set", artists: unset });
  } else {
    groups.push({ key: "all", title: null, artists: regionArtists });
  }

  // Artists who have named this organisation as theirs (189). Their choice, not
  // a claim this organisation gets to make, so it is shown only here and never
  // on anyone's public page.
  const { data: namedByRows } = await admin
    .from("profiles")
    .select("id, username, full_name, city")
    .eq("arts_org_id", profile.id)
    .eq("is_active", true)
    .order("full_name", { ascending: true })
    .limit(200);

  const namedBy = (namedByRows ?? []) as Array<{
    id: string;
    username: string;
    full_name: string | null;
    city: string | null;
  }>;

  const roster = rosterRow as {
    id: string;
    name: string;
    relationship: string;
    is_public: boolean;
  } | null;

  const { data: memberRows } = roster
    ? await admin
        .from("collective_members")
        .select(
          "id, user_id, status, start_year, end_year, profiles!collective_members_user_id_fkey(username, full_name, avatar_url, city)"
        )
        .eq("collective_id", roster.id)
        .order("start_year", { ascending: false, nullsFirst: false })
    : { data: [] };

  const entries: RosterEntry[] = (
    (memberRows ?? []) as unknown as Array<{
      id: string;
      user_id: string;
      status: string;
      start_year: number | null;
      end_year: number | null;
      profiles: {
        username: string;
        full_name: string | null;
        avatar_url: string | null;
        city: string | null;
      } | null;
    }>
  ).map((m) => ({
    membershipId: m.id,
    artistId: m.user_id,
    username: m.profiles?.username ?? "",
    fullName: m.profiles?.full_name ?? null,
    avatarUrl: m.profiles?.avatar_url ?? null,
    city: m.profiles?.city ?? null,
    accepted: m.status === "accepted",
    startYear: m.start_year,
    endYear: m.end_year,
  }));

  const invites = (inviteRows ?? []) as Array<{ status: string }>;
  const funnel = {
    invited: invites.filter((i) => i.status !== "existing").length,
    opened: invites.filter((i) => i.status === "opened" || i.status === "joined").length,
    joined: invites.filter((i) => i.status === "joined").length,
    alreadyHere: invites.filter((i) => i.status === "existing").length,
  };

  const orgName = profile.full_name ?? profile.username;
  const H = "mb-2.5 text-[12px] font-medium uppercase tracking-[0.12em]";
  const SUB = "mb-3 border-b border-foreground pb-2 text-[17px] font-normal leading-6";

  return (
    <div className="mx-auto grid max-w-[1600px] grid-cols-1 items-start gap-12 px-6 pb-[72px] pt-8 sm:px-12 lg:grid-cols-[minmax(0,1fr)_380px]">
      <main className="min-w-0">
        <p className="text-[13px] text-[color:var(--ink3)]">{orgName}</p>
        <h1 className="mb-6 mt-1 text-[32px] font-normal leading-[38px] tracking-[-0.01em]">Your artists</h1>

        {keepsRoster ? (
          <RosterManager entries={roster ? entries : []} isAlumni={isAlumni} rosterNoun={category?.rosterNoun ?? "artist"} />
        ) : (
          <p className="max-w-2xl text-[14px] text-[color:var(--ink3)]">
            Invite the artists you work with onto Patronage. Your organisation does not claim them: they get a profile, and appear on their region&apos;s page because of where they work.
          </p>
        )}

        {showRegion && regionArtists.length > 0 && (
          <section className="mt-11">
            <h2 className={SUB}>
              {regionArtists.length} artist{regionArtists.length === 1 ? "" : "s"} already in {profile.regions?.name ?? "your region"}
            </h2>
            {groups.map((g) => (
              <div key={g.key} className="mb-4">
                {g.title && <h3 className="mb-1.5 text-[12px] text-[color:var(--ink3)]">{g.title} · {g.artists.length}</h3>}
                <ul className="flex flex-wrap gap-x-5 gap-y-2">
                  {g.artists.map((a) => (
                    <li key={a.id}>
                      <Link href={`/${a.username}`} className="text-[14px] hover:text-[color:var(--brand)]">{a.full_name ?? a.username}</Link>
                      {a.city && <span className="ml-2 text-[13px] text-[color:var(--ink3)]">{a.city}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {namedBy.length > 0 && (
          <section className="mt-11">
            <h2 className={SUB}>Artists who name you as their arts organisation · only you see this</h2>
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {namedBy.map((a) => (
                <li key={a.id}>
                  <Link href={`/${a.username}`} className="text-[14px] hover:text-[color:var(--brand)]">{a.full_name ?? a.username}</Link>
                  {a.city && <span className="ml-2 text-[13px] text-[color:var(--ink3)]">{a.city}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <aside className="space-y-3">
        <div className="border border-border bg-white px-5 py-4">
          <h2 className={H}>Invite in bulk</h2>
          <p className="mb-3 text-[13px] text-[color:var(--ink3)]">CSV · email column required. Invitations come from {orgName}, not Patronage.</p>
          <InviteCopyEditor
            initial={{
              subject: profile.org_invite_subject ?? "",
              headline: profile.org_invite_headline ?? "",
              subhead: profile.org_invite_subhead ?? "",
              message: profile.org_invite_message ?? "",
              replyTo: profile.org_invite_reply_to ?? "",
            }}
            defaults={defaultInviteCopy({ orgName, regionName: profile.regions?.name ?? null })}
          />
          <div className="mt-3">
            <InviteUpload orgName={orgName} regionName={profile.regions?.name ?? null} />
          </div>
          {funnel.invited > 0 && (
            <>
              <div className="mt-4 grid grid-cols-2 gap-px border border-border bg-border">
                <Stat label="Invited" value={funnel.invited} />
                <Stat label="Opened the link" value={funnel.opened} />
                <Stat label="Created a profile" value={funnel.joined} />
                <Stat label="Already here" value={funnel.alreadyHere} />
              </div>
              <p className="mt-2 text-[13px] text-[color:var(--ink3)]">Only your team sees these.</p>
            </>
          )}
        </div>

        <div className="border border-border bg-white px-5 py-4">
          <h2 className={H}>Cohorts</h2>
          <CohortManager cohorts={cohorts} />
        </div>

        <div className="border border-border bg-white px-5 py-4">
          <h2 className={H}>Join link</h2>
          <OrgJoinLink url={joinUrl} />
          {(linkJoins ?? 0) > 0 && (
            <p className="mt-2 text-[13px] text-[color:var(--ink3)]">
              {linkJoins} artist{linkJoins === 1 ? " has" : "s have"} joined through your link.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-white px-3 py-2.5">
      <b className="block text-[22px] font-normal leading-7">{value}</b>
      <p className="text-[13px] text-[color:var(--ink3)]">{label}</p>
    </div>
  );
}
