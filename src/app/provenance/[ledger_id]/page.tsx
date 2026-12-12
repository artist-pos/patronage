import { notFound } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getLedgerByLedgerId, type OwnerInfo } from "@/lib/provenance";
import { listDocPhotos, listDocPhotosWithUrls } from "@/lib/artwork-documentation";
import { DocumentationGallery } from "./DocumentationGallery";
import { ProvenanceClient } from "./ProvenanceClient";
import { getTrustTier } from "@/lib/trust-tier";
import type { Metadata } from "next";

interface PageProps {
  params: Promise<{ ledger_id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { ledger_id } = await params;
  const data = await getLedgerByLedgerId(ledger_id);
  if (!data) return { title: "Provenance" };
  const title = data.artwork.title ?? data.artwork.caption ?? "Untitled";
  const artist = data.artist.full_name ?? data.artist.username;
  return {
    title: `${title} by ${artist} | Provenance`,
    description: `Provenance record for ${title} by ${artist}, recorded on Patronage. Ledger ID: ${ledger_id}`,
    alternates: { canonical: `/provenance/${ledger_id}` },
  };
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NZ", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default async function ProvenancePage({ params }: PageProps) {
  const { ledger_id } = await params;

  const [data, supabase] = await Promise.all([
    getLedgerByLedgerId(ledger_id),
    createClient(),
  ]);

  if (!data) notFound();

  const { artwork, entries, priorHistory, artist, owners } = data;

  // Edition provenance: fetch parent artwork info for the edition pill
  let parentArtworkInfo: { ledger_id: string; caption: string | null; title: string | null } | null = null;
  let editionNumber: number | null = null;
  if (artwork.parent_artwork_id) {
    const { data: parent } = await supabase
      .from("artworks")
      .select("ledger_id, caption, title")
      .eq("id", artwork.parent_artwork_id)
      .maybeSingle();
    parentArtworkInfo = parent ?? null;
    // Derive edition number from the ledger_id suffix e.g. PTRN-2026-AB12-CD34-0003 → 3
    const suffixMatch = artwork.ledger_id.match(/-(\d{4})$/);
    if (suffixMatch) editionNumber = parseInt(suffixMatch[1], 10);
  }

  const selectedOppIds = entries
    .filter(e => e.entry_type === "selected" && e.source_opportunity_id)
    .map(e => e.source_opportunity_id as string);

  // Run auth + non-auth-dependent fetches in parallel; sign URLs only if needed after
  const [{ data: { user } }, trustTier, docPhotosCount, oppTitlesResult] = await Promise.all([
    supabase.auth.getUser(),
    getTrustTier(artwork.id),
    listDocPhotos(artwork.id),
    selectedOppIds.length > 0
      ? supabase.from("opportunities").select("id, title, type").in("id", selectedOppIds)
      : Promise.resolve({ data: [] }),
  ]);

  const isArtist = user?.id === artwork.creator_id;
  const isCurrentOwner = user?.id === artwork.current_owner_id;
  const isLoggedIn = !!user;
  const canPrivateView = isArtist || isCurrentOwner;

  // Only generate signed URLs if the viewer can actually see the photos
  const docPhotos = canPrivateView ? await listDocPhotosWithUrls(artwork.id) : [];

  const oppTitles: Record<string, { title: string; type: string }> = {};
  for (const opp of (oppTitlesResult as { data: Array<{ id: string; title: string; type: string }> | null }).data ?? []) {
    oppTitles[opp.id] = { title: opp.title, type: opp.type };
  }

  const docPhotosExist = canPrivateView ? docPhotos.length > 0 : docPhotosCount.length > 0;

  const thumbUrl = artwork.url
    ? artwork.url
    : null;

  const workHref = `/${artist.username}/works/${artwork.id}`;


  // Trust banner copy — never say "Self-attested" or "Verified by Patronage"
  const TRUST_COPY: Record<string, { title: string; body: string }> = {
    recorded_by_artist: {
      title: "Recorded by artist",
      body: "This record was lodged by the artist on Patronage. It reflects what the artist submitted, not an independent authentication of the physical work.",
    },
    confirmed_by_artist: {
      title: "Confirmed by artist",
      body: "Uploaded by the current holder and subsequently confirmed by the artist.",
    },
    recorded_by_holder: {
      title: "Recorded by holder",
      body: "Uploaded by the current holder. The artist has not yet confirmed this record.",
    },
    resolved_by_patronage: {
      title: "Record resolved",
      body: "Patronage adjudicated a dispute about this record. See the resolution note for details.",
    },
    disputed: {
      title: "Disputed record",
      body: "The artist has declined this record.",
    },
  };

  const trustCopy = trustTier ? TRUST_COPY[trustTier] : null;

  // Privacy: hide a collector's real name unless the viewer is the artist or current owner.
  function renderOwner(info: OwnerInfo | null | undefined, fallbackName: string, ownerId?: string | null) {
    // The artist is never a private collector of their own work.
    if (ownerId && ownerId === artwork.creator_id) {
      return (
        <Link href={`/${artist.username}`} className="border-b border-[color:var(--fg-subtle)] hover:border-foreground">
          {artist.full_name ?? artist.username}
        </Link>
      );
    }
    if (!info) return <span>{fallbackName}</span>;
    const isPrivate = info.isShadow || !info.collectionPublic;
    if (!canPrivateView && isPrivate) return <span>Private collector</span>;
    if (info.username && !info.isShadow) {
      return (
        <Link href={`/${info.username}`} className="border-b border-[color:var(--fg-subtle)] hover:border-foreground">
          {info.name}
        </Link>
      );
    }
    return <span>{info.name}</span>;
  }

  // 'selected' must read "Selected for [title] ([type])", never "Exhibited".
  function entryLabel(entry: (typeof entries)[number]) {
    if (entry.entry_type === "created") return "Created & registered";
    if (entry.entry_type === "selected") {
      const o = entry.source_opportunity_id ? oppTitles[entry.source_opportunity_id] : null;
      return o ? `Selected for ${o.title} (${o.type})` : "Selected for an opportunity";
    }
    if (entry.entry_type === "transferred") {
      if (entry.transfer_method === "claim") return "Transferred via ownership claim";
      if (entry.transfer_method === "direct") return "Transferred directly";
      return "Transferred";
    }
    if (entry.entry_type === "resold") return "Resold";
    return entry.entry_type;
  }

  const PRIOR_LABEL: Record<string, string> = {
    exhibited: "Exhibited", sold: "Sold", gifted: "Gifted", commissioned: "Commissioned", published: "Published",
  };

  const displayTitle = artwork.title ?? artwork.caption ?? "Untitled";
  const artistName = artist.full_name ?? artist.username;
  const recordedAt = entries[0]?.transferred_at ?? null;
  const holder = owners[artwork.current_owner_id];
  const chainCount = priorHistory.length + entries.length;

  const facts: { k: string; v: React.ReactNode }[] = [
    { k: "Title", v: displayTitle },
    { k: "Artist", v: <Link href={`/${artist.username}`} className="border-b border-[color:var(--fg-subtle)] hover:border-foreground">{artistName}</Link> },
    ...(artwork.year ? [{ k: "Year", v: String(artwork.year) }] : []),
    ...(artwork.medium ? [{ k: "Medium", v: artwork.medium }] : []),
    ...(artwork.dimensions ? [{ k: "Dimensions", v: artwork.dimensions }] : []),
    ...(artwork.edition ? [{ k: "Edition", v: artwork.edition }] : []),
    { k: "Record", v: ledger_id },
    ...(recordedAt ? [{ k: "Recorded", v: formatDate(recordedAt) }] : []),
    ...(holder ? [{ k: "Held by", v: renderOwner(holder, holder.name, artwork.current_owner_id) }] : []),
  ];

  const sectionHead = (title: string, aside?: string) => (
    <h2 className="mb-4 flex items-baseline justify-between gap-4 border-b border-foreground pb-2.5 text-[20px] font-normal leading-[26px]">
      {title}
      {aside && <span className="text-[13px] text-[color:var(--ink3)]">{aside}</span>}
    </h2>
  );

  return (
    <main className="mx-auto max-w-[1600px] px-4 pb-16 pt-7 sm:px-6 lg:px-12">
      <div className="mx-auto max-w-[1180px]">
        <div className="flex items-baseline justify-between gap-4 border-b border-border pb-3.5">
          <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-[11px] uppercase tracking-[0.14em]">Patronage record</span>
            <span className="text-[13px] tabular-nums text-[color:var(--ink3)]">{ledger_id}</span>
          </span>
          <Link href={workHref} className="text-[13px] text-[color:var(--ink3)] hover:text-foreground">View artwork →</Link>
        </div>

        <div className="mt-8 grid grid-cols-1 items-start gap-8 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:grid-cols-[520px_minmax(0,1fr)] lg:gap-14">
          <div className="flex aspect-square items-center justify-center bg-[color:var(--well)] p-6 sm:p-8">
            {thumbUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbUrl} alt={`${displayTitle} by ${artistName}`} className="block max-h-full max-w-full object-contain" />
            )}
          </div>

          <div>
            <h1 className="text-[30px] font-normal leading-[36px] tracking-[-0.02em] sm:text-[36px] sm:leading-[40px]">{displayTitle}</h1>
            <p className="mt-1.5 text-[16px] text-[color:var(--ink2)]">
              {artistName}{artwork.year ? `, ${artwork.year}` : ""}
            </p>

            <dl className="mt-6 grid grid-cols-[120px_minmax(0,1fr)] border-t border-border text-[14px]">
              {facts.map((f) => (
                <div key={f.k} className="contents">
                  <dt className="border-b border-border py-2.5 text-[color:var(--ink3)]">{f.k}</dt>
                  <dd className={`border-b border-border py-2.5 ${f.k === "Record" ? "tabular-nums" : ""}`}>{f.v}</dd>
                </div>
              ))}
            </dl>

            {parentArtworkInfo && editionNumber && (
              <p className="mt-4 text-[14px] text-[color:var(--ink2)]">
                Edition {editionNumber} ·{" "}
                <Link href={`/provenance/${parentArtworkInfo.ledger_id}`} className="border-b border-[color:var(--fg-subtle)] hover:border-foreground">
                  View series provenance ({parentArtworkInfo.title ?? parentArtworkInfo.caption ?? "Parent work"})
                </Link>
              </p>
            )}

            {trustCopy && (
              <div className="mt-5 flex items-start gap-3 border border-border bg-white px-4 py-3.5">
                <ShieldCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[color:var(--brand)]" aria-hidden />
                <div>
                  <p className="text-[14px] leading-5">{trustCopy.title}</p>
                  <p className="mt-0.5 text-[13px] leading-[19px] text-[color:var(--ink3)]">{trustCopy.body}</p>
                </div>
              </div>
            )}

            <div className="mt-5">
              <ProvenanceClient
                ledgerId={ledger_id}
                artworkId={artwork.id}
                artworkTitle={displayTitle}
                isLoggedIn={isLoggedIn}
                isArtist={isArtist}
                isCurrentOwner={isCurrentOwner}
                artworkIsAvailable={artwork.current_owner_id === artwork.creator_id}
                artistUsername={artist.username}
              />
            </div>
          </div>
        </div>

        <section className="mt-14">
          {sectionHead("Chain of ownership", `${chainCount} entr${chainCount === 1 ? "y" : "ies"}`)}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)]">
                  <th className="w-10 py-2 font-normal" />
                  <th className="py-2 pr-4 font-normal">Date</th>
                  <th className="py-2 pr-4 font-normal">Entry</th>
                  <th className="py-2 pr-4 font-normal">Owner</th>
                  <th className="py-2 text-right font-normal">Price</th>
                </tr>
              </thead>
              <tbody>
                {priorHistory.map((entry, i) => (
                  <tr key={entry.id} className="border-t border-border align-top">
                    <td className="py-3 tabular-nums text-[color:var(--fg-subtle)]">{String(i + 1).padStart(2, "0")}</td>
                    <td className="whitespace-nowrap py-3 pr-4">{entry.date_text ?? (entry.year_int ? String(entry.year_int) : "")}</td>
                    <td className="py-3 pr-4">
                      {PRIOR_LABEL[entry.type] ?? "Other"}
                      {entry.description && <span className="block text-[13px] text-[color:var(--ink3)]">{entry.description}</span>}
                    </td>
                    <td className="py-3 pr-4 text-[color:var(--ink3)]">Before Patronage</td>
                    <td className="py-3 text-right" />
                  </tr>
                ))}
                {entries.map((entry, i) => {
                  const toOwner = owners[entry.to_owner_id];
                  const fromOwner = entry.from_owner_id ? owners[entry.from_owner_id] : null;
                  return (
                    <tr key={entry.id} className="border-t border-border align-top">
                      <td className="py-3 tabular-nums text-[color:var(--fg-subtle)]">{String(priorHistory.length + i + 1).padStart(2, "0")}</td>
                      <td className="whitespace-nowrap py-3 pr-4">{formatDate(entry.transferred_at)}</td>
                      <td className="py-3 pr-4">{entryLabel(entry)}</td>
                      <td className="py-3 pr-4">
                        {entry.entry_type === "created" ? (
                          <>Registered by {renderOwner(fromOwner ?? toOwner, toOwner?.name ?? "Unknown", entry.from_owner_id ?? entry.to_owner_id)}</>
                        ) : entry.entry_type === "transferred" || entry.entry_type === "resold" ? (
                          <>
                            {renderOwner(toOwner, toOwner?.name ?? "Unknown", entry.to_owner_id)}
                            {fromOwner && (
                              <span className="block text-[13px] text-[color:var(--ink3)]">from {renderOwner(fromOwner, fromOwner.name, entry.from_owner_id)}</span>
                            )}
                          </>
                        ) : (
                          renderOwner(toOwner, toOwner?.name ?? "Unknown", entry.to_owner_id)
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 text-right tabular-nums">
                        {entry.price != null ? `NZD ${entry.price.toLocaleString()}` : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {artwork.certificate_note && (
          <section className="mt-12">
            {sectionHead("Certificate note", "From the artist")}
            <p className="max-w-[760px] whitespace-pre-line text-[16px] leading-[26px] text-[color:var(--ink2)]">{artwork.certificate_note}</p>
          </section>
        )}

        {(docPhotosExist || canPrivateView) && docPhotosExist && (
          <section className="mt-12">
            {sectionHead("Documentation")}
            {canPrivateView ? (
              <DocumentationGallery
                photos={docPhotos.map((p) => ({ id: p.id, type: p.type, signedUrl: p.signedUrl, caption: p.caption }))}
              />
            ) : (
              <p className="text-[14px] text-[color:var(--ink2)]">
                Documentation photos are available for this work.{" "}
                {isLoggedIn ? (
                  <>Only the artist and the current owner can view them.</>
                ) : (
                  <>
                    <Link href="/auth/login" className="underline underline-offset-[3px]">Sign in</Link> to view if you&apos;re the current owner.
                  </>
                )}
              </p>
            )}
          </section>
        )}

        <footer className="mt-14 border-t border-border pt-4 text-[12px] leading-[18px] text-[color:var(--fg-subtle)]">
          Recorded on <Link href="/" className="hover:text-foreground">Patronage</Link> · <span className="tabular-nums">{ledger_id}</span>
          <br />
          This record reflects what has been lodged on Patronage. Patronage does not independently authenticate artworks or artists.
        </footer>
      </div>
    </main>
  );
}
