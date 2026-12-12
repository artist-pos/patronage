import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { SaveButton } from "@/components/opportunities/SaveButton";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { HUB_CONTENT, HUB_TYPE_LABEL } from "@/lib/hub-content";
import { cleanSearchTerm, searchOpportunityRows, searchPartners } from "@/lib/search";
import type { Opportunity } from "@/types/database";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false },
};

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

interface HubMatch {
  label: string;
  description: string;
  url: string;
}

function matchHubs(q: string): HubMatch[] {
  const lower = q.toLowerCase();
  const words = lower.split(/\s+/);

  const TYPE_KEYWORDS: Record<string, string[]> = {
    grants: ["grant", "grants", "funding", "fund"],
    residencies: ["residency", "residencies", "studio", "retreat"],
    "open-calls": ["open call", "open calls", "submission", "submit"],
    prizes: ["prize", "prizes", "award", "awards"],
    jobs: ["job", "jobs", "employment", "work", "career", "position"],
  };
  const COUNTRY_KEYWORDS: Record<string, string[]> = {
    "new-zealand": ["nz", "new zealand", "aotearoa", "kiwi"],
    australia: ["aus", "australia", "australian"],
  };

  const matchedTypes = Object.entries(TYPE_KEYWORDS)
    .filter(([, kws]) => kws.some((kw) => words.some((w) => w.includes(kw)) || lower.includes(kw)))
    .map(([slug]) => slug);

  const matchedCountries = Object.entries(COUNTRY_KEYWORDS)
    .filter(([, kws]) => kws.some((kw) => lower.includes(kw)))
    .map(([slug]) => slug);

  const results: HubMatch[] = [];

  for (const type of matchedTypes) {
    for (const country of matchedCountries) {
      const key = `${type}/${country}`;
      if (HUB_CONTENT[key]) {
        results.push({
          label: HUB_CONTENT[key].title,
          description: HUB_CONTENT[key].intro,
          url: `/opportunities/${key}`,
        });
      }
    }
    if (matchedCountries.length === 0) {
      results.push({
        label: `${HUB_TYPE_LABEL[type] ?? type}`,
        description: `Browse all ${(HUB_TYPE_LABEL[type] ?? type).toLowerCase()} on Patronage`,
        url: `/opportunities?type=${encodeURIComponent(Object.keys(HUB_CONTENT).find((k) => k.startsWith(type)) ?? type)}`,
      });
    }
  }

  return results;
}

const COUNTRY_LABEL: Record<string, string> = { NZ: "New Zealand", AUS: "Australia", Global: "International" };

function closesLabel(deadline: string | null): { label: string; text: string; urgent: boolean } {
  if (!deadline) return { label: "Closes", text: "Rolling", urgent: false };
  const d = new Date(deadline);
  const days = Math.ceil((d.getTime() - Date.now()) / 86_400_000);
  const text = d.toLocaleDateString("en-NZ", { day: "numeric", month: "long" });
  if (days < 0) return { label: "Closed", text, urgent: false };
  if (days <= 7) return { label: "Closes", text: `${text} · ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"}`}`, urgent: true };
  return { label: "Closes", text, urgent: false };
}

function QueryField({ q }: { q: string }) {
  return (
    <form action="/search" method="get" className="flex items-center gap-3.5 border-b border-foreground pb-3">
      <Search className="h-6 w-6 shrink-0 text-[color:var(--ink3)]" strokeWidth={1.5} aria-hidden />
      <input
        name="q"
        defaultValue={q}
        placeholder="Search opportunities, artists and organisations"
        aria-label="Search"
        className="min-w-0 flex-1 bg-transparent text-[30px] leading-[40px] tracking-[-0.02em] outline-none placeholder:text-[color:var(--fg-subtle)] sm:text-[44px] sm:leading-[52px]"
      />
      {q && <Link href="/search" className="text-[13px] text-[color:var(--ink3)] hover:text-foreground">Clear</Link>}
    </form>
  );
}

function SectionHead({ title, n, link }: { title: string; n?: number; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-foreground pb-2.5">
      <h2 className="text-[20px] font-normal leading-[26px]">
        {title} {n != null && <span className="text-[15px] text-[color:var(--ink3)]">{n}</span>}
      </h2>
      {link && (
        <Link href={link.href} className="border-b border-[color:var(--fg-subtle)] text-[13px] text-[color:var(--fg-muted)] hover:border-foreground hover:text-foreground">
          {link.label}
        </Link>
      )}
    </div>
  );
}

function PersonRow({ href, name, sub, img, contain }: { href: string; name: string; sub: string; img: string | null; contain?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-3.5 border-b border-border py-3.5 hover:bg-[color:var(--hover)]">
      <span className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden ${img ? "bg-[color:var(--well)]" : "border border-border bg-white text-[18px]"}`}>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" className={`h-full w-full ${contain ? "object-contain" : "object-cover"}`} />
        ) : (
          name.charAt(0).toUpperCase()
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[16px] leading-[21px]">{name}</span>
        <span className="block truncate text-[13px] text-[color:var(--ink3)]">{sub}</span>
      </span>
    </Link>
  );
}

export default async function SearchPage({ searchParams }: PageProps) {
  const { q: raw = "" } = await searchParams;
  const q = raw.trim();

  if (q.length < 2) {
    return (
      <main className="mx-auto max-w-[1240px] px-4 pb-24 pt-11 sm:px-6 lg:px-12">
        <h1 className="sr-only">Search</h1>
        <QueryField q={q} />
        <p className="max-w-[640px] pt-14 text-[20px] leading-[30px] text-[color:var(--ink2)]">
          Type at least two letters to search opportunities, artists and resources.
        </p>
      </main>
    );
  }

  const supabase = await createClient();
  const { user } = await getServerUser();
  const term = cleanSearchTerm(q);
  const p = `%${term}%`;

  const [opps, partners, artistsRes] = await Promise.all([
    searchOpportunityRows<Opportunity>(
      supabase,
      q,
      12,
      "id, slug, title, organiser, type, country, city, deadline, featured_image_url, caption, funding_range, sub_categories"
    ),
    searchPartners(supabase, q, 6),
    supabase
      .from("profiles")
      .select("id, username, full_name, avatar_url, medium, country")
      .in("role", ["artist", "owner"])
      .eq("is_minor", false)
      .eq("is_active", true)
      .or(`full_name.ilike.${p},username.ilike.${p}`)
      .limit(6),
  ]);

  const savedIds = new Set<string>();
  if (user && opps.length > 0) {
    const { data } = await supabase
      .from("user_saved_opportunities")
      .select("opportunity_id")
      .eq("user_id", user.id)
      .in("opportunity_id", opps.map((o) => o.id));
    for (const r of data ?? []) savedIds.add((r as { opportunity_id: string }).opportunity_id);
  }

  const artists = artistsRes.data ?? [];
  const hubs = matchHubs(q);
  const hasResults = hubs.length > 0 || opps.length > 0 || artists.length > 0 || partners.length > 0;

  return (
    <main className="mx-auto max-w-[1240px] px-4 pb-24 pt-11 sm:px-6 lg:px-12">
      <h1 className="sr-only">Search results for {q}</h1>
      <QueryField q={q} />

      {!hasResults && (
        <div className="pt-14">
          <p className="max-w-[640px] text-[20px] leading-[30px] text-[color:var(--ink2)]">Nothing matches &ldquo;{q}&rdquo;.</p>
          <div className="mt-[22px] flex flex-wrap gap-2.5">
            <Link href="/opportunities" className="btn btn-outline">Browse opportunities</Link>
            <Link href="/artists" className="btn btn-outline">Browse artists</Link>
            <Link href="/resources" className="btn btn-outline">Resources</Link>
          </div>
        </div>
      )}

      {hubs.length > 0 && (
        <section className="mt-11">
          <SectionHead title="Pages" />
          <div className="grid grid-cols-1 border-l border-border sm:grid-cols-2 lg:grid-cols-3">
            {[...hubs, { label: "Resources for artists", description: "Grant writing, budgeting, artist statements, and funding body guides.", url: "/resources" }].map((hub) => (
              <Link key={hub.url} href={hub.url} className="block border-b border-r border-border px-5 pb-5 pt-[18px] hover:bg-[color:var(--hover)]">
                <span className="block text-[18px] leading-6">{hub.label}</span>
                <span className="mt-1.5 line-clamp-2 block text-[14px] leading-[21px] text-[color:var(--ink3)]">{hub.description}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {opps.length > 0 && (
        <section className="mt-11">
          <SectionHead
            title="Opportunities"
            n={opps.length}
            link={{ href: `/opportunities?search=${encodeURIComponent(q)}`, label: `All opportunities matching “${q}”` }}
          />
          {opps.map((o) => {
            const c = closesLabel(o.deadline);
            const place = [o.city, COUNTRY_LABEL[o.country ?? ""] ?? o.country].filter(Boolean).join(", ");
            return (
              <div key={o.id} className="relative grid grid-cols-[56px_minmax(0,1fr)_40px] items-center gap-4 border-b border-border py-4 hover:bg-[color:var(--hover)] md:grid-cols-[72px_minmax(0,1fr)_200px_150px_40px] md:gap-5">
                <Link href={`/opportunities/${o.slug ?? o.id}`} aria-label={o.title} className="absolute inset-0" />
                <span className={`flex h-14 w-14 items-center justify-center overflow-hidden md:h-[72px] md:w-[72px] ${o.featured_image_url ? "bg-[color:var(--well)]" : "border border-border bg-white text-[13px] font-medium tracking-[0.04em]"}`}>
                  {o.featured_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={o.featured_image_url} alt="" loading="lazy" className="block max-h-full max-w-full object-contain" />
                  ) : (
                    (o.organiser ?? o.title).slice(0, 2).toUpperCase()
                  )}
                </span>
                <div className="min-w-0">
                  <div className="text-[17px] leading-[23px]">{o.title}</div>
                  <div className="mt-0.5 text-[14px] text-[color:var(--fg-muted)]">{[o.organiser, place].filter(Boolean).join(" · ")}</div>
                  {o.caption && <div className="mt-1.5 truncate text-[14px] leading-5 text-[color:var(--ink3)]">{o.caption}</div>}
                  <div className="mt-2 inline-flex gap-1.5">
                    {o.type && <span className="border border-border px-[7px] text-[12px] leading-5 text-[color:var(--fg-muted)]">{o.type}</span>}
                    <span className="border border-border px-[7px] text-[12px] leading-5 text-[color:var(--fg-muted)] md:hidden">{c.label} {c.text}</span>
                  </div>
                </div>
                <div className="hidden md:block">
                  <div className="mb-[3px] text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)]">Funding</div>
                  <div className="text-[15px] leading-5">{o.funding_range || "Not stated"}</div>
                </div>
                <div className="hidden md:block">
                  <div className="mb-[3px] text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)]">{c.label}</div>
                  <div className={`text-[15px] leading-5 ${c.urgent ? "text-[#B42318]" : ""}`}>{c.text}</div>
                </div>
                <div className="relative z-[1]">
                  <SaveButton opportunityId={o.id} initialSaved={savedIds.has(o.id)} isAuthenticated={!!user} />
                </div>
              </div>
            );
          })}
        </section>
      )}

      {partners.length > 0 && (
        <section className="mt-11">
          <SectionHead title="Organisations" n={partners.length} />
          <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-7 lg:grid-cols-3">
            {partners.map((partner) => (
              <PersonRow
                key={partner.id}
                href={`/${partner.username}`}
                name={partner.name}
                sub={`@${partner.username}${partner.country ? ` · ${partner.country}` : ""}`}
                img={partner.avatar_url}
                contain
              />
            ))}
          </div>
        </section>
      )}

      {artists.length > 0 && (
        <section className="mt-11">
          <SectionHead title="Artists" n={artists.length} />
          <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-7 lg:grid-cols-3">
            {artists.map((artist) => (
              <PersonRow
                key={artist.id}
                href={`/${artist.username}`}
                name={artist.full_name ?? artist.username}
                sub={`@${artist.username}${artist.country ? ` · ${artist.country}` : ""}`}
                img={artist.avatar_url}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
