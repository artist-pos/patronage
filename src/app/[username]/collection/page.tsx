import { notFound } from "next/navigation";
import Link from "next/link";
import { getProfile } from "@/lib/profiles";
import { getPublicCollection } from "@/lib/collection";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { isCollectionHiddenFromVisitors, isMaskedSupporter } from "@/lib/patron-privacy";
import { JustifiedGrid } from "@/components/collection/JustifiedGrid";
import { CopyEmbedButton } from "@/components/collection/CopyEmbedButton";
import { DEFAULT_EMBED_CONFIG } from "@/types/database";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const profile = await getProfile(username);
  if (!profile) return { title: "Collection" };
  // Metadata is shared by every viewer (and link previews), so it follows the
  // visitor rules: never the real name or a description of a hidden collection.
  if (isMaskedSupporter(profile)) {
    return {
      title: "Private supporter | Collection",
      description: "This patron supports artists on Patronage privately.",
      robots: { index: false },
    };
  }
  const displayName = profile.full_name ?? profile.username;
  if (isCollectionHiddenFromVisitors(profile)) {
    return {
      title: `${displayName} | Collection`,
      description: `${displayName}'s collection on Patronage is private.`,
      robots: { index: false },
    };
  }
  return {
    title: `${displayName} | Collection`,
    description: `Works in ${displayName}'s collection on Patronage.`,
    alternates: { canonical: `/${username}/collection` },
  };
}

export default async function PublicCollectionPage({ params }: Props) {
  const { username } = await params;
  const profile = await getProfile(username);
  if (!profile) notFound();

  const { user } = await getServerUser();
  const isOwner = !!user && user.id === profile.id;

  // Visitors get the same masking as the profile page: a private supporter
  // shows no name, and a private (or private-supporter) collection shows no
  // works. The owner always sees everything.
  const masked = !isOwner && isMaskedSupporter(profile);
  const hidden = !isOwner && isCollectionHiddenFromVisitors(profile);

  const entries = hidden ? [] : await getPublicCollection(profile.id);

  // Header copy: organisations get "[Name] Collection" (Te Papa Collection,
  // KRBA Collection); individuals get "Collection of [Name]" (Collection of
  // Andrew Barnes). Same rule as the embed; org_type drives both.
  const displayName = profile.full_name ?? profile.username;
  const headerLabel = masked
    ? "Private supporter"
    : profile.organisation_type
      ? `${displayName} Collection`
      : `Collection of ${displayName}`;
  const cityLine = !masked && (isOwner || profile.show_location) && profile.city
    ? profile.city
    : null;
  const showDonationCta =
    !masked
    && profile.organisation_type === "charity"
    && profile.donation_enabled
    && profile.donation_url;

  return (
    <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-12">
      <header className="mb-10 space-y-2">
        <p className="text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">Collection</p>
        <h1 className="text-[36px] font-normal leading-[42px] tracking-[-0.02em]">{headerLabel}</h1>
        {cityLine && (
          <p className="text-sm text-muted-foreground">Currently in {cityLine}</p>
        )}
        <div className="flex items-center gap-4">
          <p className="text-sm text-muted-foreground">
            <Link href={`/${profile.username}`} className="underline underline-offset-2">
              View profile
            </Link>
          </p>
          {!hidden && <CopyEmbedButton username={profile.username} />}
          {isOwner && (
            <Link href="/dashboard/collection" className="btn btn-outline h-9">Manage collection</Link>
          )}
        </div>
        {showDonationCta && (
          <a
            href={profile.donation_url ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary mt-2"
          >
            Support {displayName}
          </a>
        )}
      </header>

      {entries.length === 0 ? (
        <div className="border border-dashed border-stone-200 rounded-xl px-8 py-16 text-center">
          <p className="text-sm text-muted-foreground">
            {hidden ? "This collection is private." : "Nothing public here yet."}
          </p>
        </div>
      ) : (
        <JustifiedGrid
          entries={entries}
          config={DEFAULT_EMBED_CONFIG}
          siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz"}
        />
      )}
    </main>
  );
}
