import Link from "next/link";
import type { Metadata } from "next";
import { FeedCard } from "@/components/feed/FeedCard";
import { getCachedHomeData, getCachedVerifiedHandles, getCachedHomeGallery, getCachedHomePinboardOn, placeLabel } from "@/lib/home-data";
import { ArtistCarousel, type CarouselArtist } from "@/components/home/ArtistCarousel";
import { HomePinboard } from "@/components/home/HomePinboard";
import { HowItWorks, type StageOpp } from "@/components/home/HowItWorks";
import { HomeGallery, type CommissionArtist } from "@/components/home/HomeGallery";
import { getSpaceNotes, getAppreciatedNoteIds, readDeviceId, voterKey, type SpaceNote } from "@/lib/space-board";
import { RotatingHandle } from "@/components/home/RotatingHandle";
import { RollingHeadline } from "@/components/home/RollingHeadline";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { OppRow, DISCIPLINES } from "@/components/home/HomeParts";
import type { ProjectUpdateWithArtist } from "@/types/database";

export const metadata: Metadata = {
  // Absolute: the brand already leads, so the layout template must not add it again.
  title: { absolute: "Patronage | Art Grants & Opportunities for NZ & Australian Artists" },
  description:
    "Patronage connects New Zealand and Australian artists with grants, residencies, commissions, and open calls. Live opportunities updated weekly.",
  alternates: { canonical: "https://patronage.nz" },
  openGraph: {
    title: "Patronage | Art Grants & Opportunities for NZ & Australian Artists",
    description:
      "Patronage connects New Zealand and Australian artists with grants, residencies, commissions, and open calls. Live opportunities updated weekly.",
    url: "https://patronage.nz",
    type: "website",
  },
};

// Buttons on this page: the system's primary (emerald, blinks to ink on hover)
// and secondary tiers, one height so rows line up.
const BTN = "btn w-full !min-h-[44px] px-5 text-[14px]";
const BTN_PRIMARY = `${BTN} btn-primary`;
// Hero: the primary button sits at its natural width beside quiet text links.
const BTN_PRIMARY_AUTO = BTN_PRIMARY.replace("w-full", "w-auto");
const TEXT_LINK =
  "inline-flex h-11 items-center gap-1.5 text-[14px] font-medium text-foreground underline decoration-[color:var(--fg-subtle)] underline-offset-4 transition-colors hover:decoration-foreground";

// Hero photo and the theme tuned to it: a light, soft macro, so the frosted
// panels read as paler glass edged by a soft shadow.
// Hero photo: Xinyi Zhang's "lived and loved before sunrise", a pale soft
// macro, so the frosted panels read as paler glass edged by a soft shadow.
// The photo is near-white, so the credit is grey rather than white.
const PHOTO = {
  src: "/images/hero-blur-2.webp",
  width: 2000,
  height: 2000,
  base: "bg-[#F3F1EC]",
  glass:
    "border border-white/60 bg-white/55 shadow-[0_8px_40px_rgba(0,0,0,0.14)] backdrop-blur-2xl backdrop-saturate-150",
  muted: "text-[color:var(--fg-muted)]",
  statN: "text-foreground",
  statL: "text-[color:var(--fg-muted)]",
  credit: "text-[color:var(--fg-muted)] hover:text-foreground",
  label: "text-[color:var(--red)]",
} as const;
const PHOTO_CREDIT = {
  title: "lived and loved before sunrise",
  artist: "心怡 Xinyi Zhang",
  href: "/ceciliazhang0329/works/lived-and-loved-before-sunrise-2024",
};

// The headline rolls through what each audience comes here to find; the body
// splits into the offer line and the profile-link caption around {url}.
const HERO = {
  prefix: "Find",
  rotate: ["an opportunity.", "an artist.", "your audience."],
  body: "Grants, residencies, commissions and open calls for artists in Aotearoa and beyond. Your profile holds your bio, CV and work, ready to send with any application. {url}",
  profileLead: "Build your profile once. Use it across applications.",
} as const;

const GALLERY_LAST = new Set(["mrblack"]);

export default async function Home() {
  const photo = PHOTO;
  const hero = HERO;

  const today = new Date().toISOString().split("T")[0];
  const [{ user, supabase }, data, verifiedHandles, galleryRaw, pinboardOn] = await Promise.all([
    getServerUser(),
    getCachedHomeData(today),
    getCachedVerifiedHandles(),
    getCachedHomeGallery(),
    getCachedHomePinboardOn(),
  ]);
  // These artists stay in For sale but never lead it.
  const gallery = [
    ...galleryRaw.filter((a) => !GALLERY_LAST.has(a.username)),
    ...galleryRaw.filter((a) => GALLERY_LAST.has(a.username)),
  ];
  const role = user
    ? ((await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()).data?.role as string | undefined)
    : undefined;
  const isAdmin = role === "admin" || role === "owner";
  // Copy before the {url} token is split into sentences, each on its own line;
  // the token becomes the profile URL, always the last line.
  const bodyParts = hero.body.split("{url}");
  const sentences = bodyParts[0].trim().split(/(?<=\.)\s+/);
  const { opportunities, oppCount, artistCount, partnerCount, carousel, spotlightArtist, updates } = data;

  // Carousel: the admin-set spotlight first, then named artists with an image.
  // Real names only — bare handles read as bot signups to a first-time visitor.
  const carouselPool = [...(spotlightArtist ? [spotlightArtist] : []), ...carousel].filter(
    (a, i, all) => a.full_name?.trim() && all.findIndex((b) => b.id === a.id) === i
  );
  const carouselArtists: CarouselArtist[] = carouselPool.slice(0, 6).map((a) => {
    const p = a as typeof a & { city?: string | null; open_for_commissions?: boolean | null };
    const med = (a.medium as unknown as string[] | string | null) ?? null;
    return {
      id: a.id,
      username: a.username,
      name: a.full_name!.trim(),
      place: placeLabel(p.city, a.country as string | null),
      disc: Array.isArray(med) ? med.slice(0, 2).join(", ") || null : med,
      line: a.bio?.split(/(?<=[.!?])\s/)[0] ?? null,
      img: a.featured_image_url ?? a.avatar_url ?? null,
      avatar: a.avatar_url ?? null,
      open: !!p.open_for_commissions,
      spotlight: a.id === spotlightArtist?.id,
    };
  });

  // How it works: the stage shows a real artist with available work.
  const stageSrc = gallery.find((g) => g.works.length >= 3 && g.banner) ?? gallery[0] ?? null;
  const stageArtist = stageSrc
    ? { name: stageSrc.name, username: stageSrc.username, place: stageSrc.place, disc: stageSrc.disc, banner: stageSrc.banner, avatar: stageSrc.avatar, open: stageSrc.open, works: stageSrc.works }
    : null;
  const dayMs = 86_400_000;
  const stageOpps: StageOpp[] = opportunities.slice(0, 6).map((o) => {
    const days = o.deadline ? Math.ceil((new Date(o.deadline).getTime() - Date.now()) / dayMs) : null;
    return {
      id: o.id,
      title: o.title,
      org: o.organiser ?? "",
      amount: (o as { funding_range?: string | null }).funding_range ?? null,
      left: days == null ? "Ongoing" : days <= 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`,
      urgent: days != null && days <= 1,
      img: o.featured_image_url ?? null,
    };
  });

  // Gallery, Commission tab: artists open for commissions, with their terms.
  const commissionArtists: CommissionArtist[] = carouselPool
    .filter((a) => (a as { open_for_commissions?: boolean | null }).open_for_commissions)
    .slice(0, 3)
    .map((a) => ({
      id: a.id,
      username: a.username,
      name: a.full_name!.trim(),
      img: a.featured_image_url ?? a.avatar_url ?? null,
      what: Array.isArray(a.medium) ? (a.medium as string[]).slice(0, 2).join(", ") || null : null,
      terms: null,
    }));

  // Here Together: the six newest notes, never sorted by count.
  let pinNotes: SpaceNote[] = [];
  let pinMine: string[] = [];
  let pinTotal = 0;
  if (pinboardOn) {
    const notes = (await getSpaceNotes(supabase, false)).filter((n) => !n.hidden);
    pinTotal = notes.length;
    const six = notes.slice(0, 6);
    pinMine = await getAppreciatedNoteIds(voterKey(user?.id ?? null, await readDeviceId()), six.map((n) => n.id));
    pinNotes = six;
  }

  const visibleUpdates = (user ? updates : updates.filter((u) => !u.admin_hidden)).slice(0, 10);
  const cols: ProjectUpdateWithArtist[][] = [[], [], [], [], []];
  visibleUpdates.forEach((u, i) => cols[i % 5].push(u));
  const colCls = [
    "flex min-w-0 flex-1 flex-col gap-2",
    "flex min-w-0 flex-1 flex-col gap-2",
    "hidden min-w-0 flex-1 flex-col gap-2 sm:flex",
    "hidden min-w-0 flex-1 flex-col gap-2 lg:flex",
    "hidden min-w-0 flex-1 flex-col gap-2 xl:flex",
  ];

  const stats: [string, string][] = [
    [`${oppCount}+`, "opportunities"],
    [`${artistCount}`, "artists"],
    ...(partnerCount > 0 ? ([[`${partnerCount}`, "organisations"]] as [string, string][]) : []),
    ["Free", "to join"],
  ];

  return (
    <div>
      {/* Smooth in-page scrolling for "Find out more", and a lighter (75%) frosted
          header so the hero photo reads through it. Scoped to this page: the
          style unmounts when you navigate away. */}
      <style>{`html{scroll-behavior:smooth}@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}body>header,header.sticky{background-color:rgb(250 250 249 / 0.75)!important;border-bottom-color:rgb(255 255 255 / 0.35)!important}`}</style>
      {/* ══ HERO — the idea left, the proof right ══ */}
      <section className={`relative isolate -mt-[53px] sm:-mt-[61px] overflow-hidden lg:flex lg:min-h-[100svh] lg:flex-col lg:justify-center ${photo.base}`}>
        {/* Decorative photo; the frosted panels sit over it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.src}
          alt=""
          aria-hidden="true"
          width={photo.width}
          height={photo.height}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-center"
        />
        <div className="relative mx-auto grid w-full max-w-[1600px] grid-cols-1 gap-12 px-6 pb-[110px] pt-[101px] sm:px-12 lg:grid-cols-[5fr_4fr] lg:gap-20 lg:pb-[86px] lg:pt-[85px]">
        <div className="flex flex-col justify-between">
          {/* The hero's frame, now frosted glass. Stats sit outside it, on the photo. */}
          <div className={`max-w-[580px] p-6 sm:p-9 ${photo.glass}`}>
            <div className="mb-6 flex h-6 items-center">
              <p className="t-section-label">A more connected arts ecosystem</p>
            </div>
            <h1 className="t-display max-w-[640px] text-[40px] sm:text-[52px]">
              <RollingHeadline prefix={hero.prefix} phrases={[...hero.rotate]} />
            </h1>
            {/* What's on offer, then the link itself shown as an object: a
                field holding the URL, with the profile sentence as its caption.
                The URL is one truncated line, so any handle length is stable. */}
              <div className="mt-6 max-w-[520px]">
                <p className="t-body text-[color:var(--fg-muted)]">{sentences[0]}</p>
                {hero.profileLead && (
                  <p className="mt-5 text-[15px] font-medium tracking-[-0.01em] text-foreground">{hero.profileLead}</p>
                )}
                <div className={`${hero.profileLead ? "mt-2.5" : "mt-5"} border border-foreground/10 bg-white/70 px-4 py-3`}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden className="shrink-0 text-[color:var(--fg-muted)]">
                      <path
                        d="M6.5 9.5a3 3 0 0 0 4.24 0l2.12-2.12a3 3 0 0 0-4.24-4.24l-.7.7M9.5 6.5a3 3 0 0 0-4.24 0L3.14 8.62a3 3 0 0 0 4.24 4.24l.7-.7"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <p className="min-w-0 truncate text-[13px] text-foreground sm:text-[14px]">
                      patronage.nz/
                      <RotatingHandle handles={verifiedHandles} />
                    </p>
                  </div>
                  {sentences[1] && (
                    <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--fg-muted)]">{sentences.slice(1).join(" ")}</p>
                  )}
                </div>
              </div>

            {/* One button, two quiet links. "Find out more" scrolls to How it
                works in place. */}
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/opportunities" className={BTN_PRIMARY_AUTO}>
                Browse opportunities
              </Link>
              {/* Signed-in visitors already have an account and skip the
                  explainer sections, so neither link applies to them. */}
              {!user && (
                <>
                  <Link href="/auth/signup?role=artist" className={TEXT_LINK}>
                    Build your profile
                  </Link>
                  <a
                    href="#how-it-works"
                    className={`${TEXT_LINK} !font-normal !text-[color:var(--fg-muted)] hover:!text-foreground`}
                  >
                    Find out more <span aria-hidden>↓</span>
                  </a>
                </>
              )}
            </div>

            {/* Other audiences, straight to signup. The question sits on its own
                line so the two links read as separate choices, not a sentence. */}
            {!user && (
            <div className="mt-7">
              <p className="text-[13px] text-[color:var(--fg-muted)]">Not an artist?</p>
              <div className="mt-1.5 flex flex-wrap gap-x-7 gap-y-1 text-[14px] font-medium">
                <Link
                  href="/partners"
                  className="underline decoration-[color:var(--fg-subtle)] underline-offset-4 transition-colors hover:decoration-foreground"
                >
                  I’m a partner organisation
                </Link>
                <Link
                  href="/patrons"
                  className="underline decoration-[color:var(--fg-subtle)] underline-offset-4 transition-colors hover:decoration-foreground"
                >
                  I support artists
                </Link>
              </div>
            </div>
            )}
          </div>

          <dl className="mt-16 grid lg:mt-10 grid-cols-2 gap-x-6 gap-y-6 sm:flex sm:gap-x-12">
            {stats.map(([n, label]) => (
              <div key={label}>
                <dt className={`text-[30px] leading-none tracking-[-0.025em] ${photo.statN}`}>{n}</dt>
                <dd className={`mt-2 text-[13px] ${photo.statL}`}>{label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-col gap-3 self-start">
        <div className={`p-5 sm:p-6 ${photo.glass}`}>
          {/* Same urgency cues as the live homepage: red marker, red label,
              red countdowns on every row, and the green "browse all" bar. */}
          <div className="mb-6 flex h-6 items-center justify-between">
            <span className={`flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] ${photo.label}`}>
              <span className="h-1.5 w-1.5 shrink-0 bg-[color:var(--red)]" />
              Closing soon
            </span>
            <Link
              href="/opportunities"
              className="text-[13px] text-[color:var(--fg-muted)] transition-colors hover:text-foreground"
            >
              All {oppCount}+
            </Link>
          </div>
          <div className="border-t border-foreground/15">
            <div className="flex flex-col pt-2">
              {opportunities.slice(0, 6).map((opp) => (
                <OppRow key={opp.id} opp={opp} variant="glass" />
              ))}
            </div>
            <Link
              href="/opportunities"
              className="btn btn-primary mt-3 w-full !justify-between !px-5 !py-3.5 text-left"
            >
              <span>
                <span className="block text-[14px] font-medium">Browse all opportunities</span>
                <span className="block text-[12px] text-white/70">{oppCount}+ active · updated weekly</span>
              </span>
              <span aria-hidden className="text-lg">→</span>
            </Link>
          </div>
        </div>

        {/* The work behind the hero, credited as a work, not a caption. */}
        <div className={`flex items-center gap-4 px-5 py-4 sm:px-6 ${photo.glass}`}>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] italic leading-snug text-foreground">{PHOTO_CREDIT.title}</p>
            <p className="text-[12px] text-[color:var(--fg-muted)]">{PHOTO_CREDIT.artist}</p>
          </div>
          <Link
            href={PHOTO_CREDIT.href}
            className="shrink-0 border !border-stone-500 px-3 py-2 text-[13px] font-medium text-stone-500 transition-colors hover:!border-stone-800 hover:text-stone-800"
          >
            View the work
          </Link>
        </div>
        </div>
        </div>
      </section>

      {/* ══ DISCIPLINES — marquee. A feed-surface strip between the page tone and the white artists section: the tone change is the separator. ══ */}
      <div className="relative z-10 -mt-[54px] flex h-[54px] items-center overflow-hidden border-t border-white/35 bg-[rgb(250_250_249/0.75)] backdrop-blur-lg">
        <div className="flex w-max animate-[scroll-left_55s_linear_infinite] items-center motion-reduce:animate-none">
          {[0, 1].map((dup) => (
            <span key={dup} className="flex items-center" aria-hidden={dup === 1}>
              {DISCIPLINES.map((d) => (
                <span key={`${dup}-${d}`} className="flex items-center">
                  <span className="whitespace-nowrap px-4 text-[12px] text-[color:var(--fg-muted)]">{d}</span>
                  <span className="px-1 text-border">·</span>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* ══ ARTISTS — carousel: one artist large, three up next ══ */}
      <ArtistCarousel
        artists={carouselArtists}
        heading={user ? `A community of ${artistCount} artists.` : `Join a community of ${artistCount} artists.`}
      />

      {/* ══ HERE TOGETHER — the pinboard question, admin can take it off home ══ */}
      {pinboardOn && pinNotes.length > 0 && <HomePinboard notes={pinNotes} appreciatedIds={pinMine} total={pinTotal} isAdmin={isAdmin} />}

      {/* Explainers are for newcomers; signed-in visitors skip them. */}
      {!user && <HowItWorks artist={stageArtist} opps={stageOpps} oppCount={oppCount} />}

      {/* ══ STUDIO FEED — the feed surface itself ══ */}
      {visibleUpdates.length > 0 && (
        <section className="bg-feed-bg">
          <div className="mx-auto max-w-[1600px]">
            <div className="flex items-end justify-between gap-6 px-6 pb-8 pt-20 sm:px-12 lg:pt-28">
              <div>
                <p className="t-section-label mb-3">Studio feed</p>
                <h2 className="t-display text-[36px] sm:text-[44px]">From the studio.</h2>
              </div>
              <Link
                href="/feed"
                className="shrink-0 text-[13px] text-[color:var(--fg-muted)] transition-colors hover:text-foreground"
              >
                Explore the feed
              </Link>
            </div>
            <div className="relative max-h-[460px] overflow-hidden px-6 sm:px-12">
              <div className="flex items-start gap-2">
                {cols.map((col, i) => (
                  <div key={i} className={colCls[i]}>
                    {col.map((u) => (
                      <FeedCard key={u.id} u={u} />
                    ))}
                  </div>
                ))}
              </div>
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
                style={{ background: "linear-gradient(to bottom, rgba(239,238,236,0), var(--feed-bg))" }}
              />
            </div>
            <div className="h-16" />
          </div>
        </section>
      )}

      {/* ══ GALLERY — buy straight from the studio ══ */}
      {(gallery.length > 0 || commissionArtists.length > 0) && <HomeGallery artists={gallery} commission={commissionArtists} />}

      {!user && (
        <>
      {/* ══ CLOSE — the dark emerald role section (R11 Landing board). ══ */}
      <section className="bg-[#0F2E2C] text-[#E7EFEE]">
        <div className="mx-auto max-w-[1600px] px-6 pb-[104px] pt-24 sm:px-12">
          <h2 className="text-[38px] leading-[1.1] tracking-[-0.025em] text-white sm:text-[52px] sm:leading-[58px]">Start with one opportunity.</h2>
          <p className="mb-[52px] mt-3.5 max-w-[560px] text-[17px] leading-[26px] text-[#B7CBC9]">
            Patronage is free for artists. Three kinds of account, one record of the work between them.
          </p>
          <div className="grid grid-cols-1 gap-12 md:grid-cols-3">
            {[
              {
                h: "For artists",
                items: [
                  "A profile that is portfolio, CV and storefront",
                  `${oppCount}+ open opportunities, matched to your discipline`,
                  "One link to send with any application",
                  "Sell work, take commissions, accept support",
                ],
                cta: { text: "Build your profile", href: "/auth/signup?role=artist", primary: true },
              },
              {
                h: "For organisations",
                items: [
                  "List an opportunity free",
                  "Find artists by discipline and region",
                  "Show your roster and the artists you’ve selected",
                  "Followers hear when you post a new call",
                ],
                cta: { text: "For organisations", href: "/partners", primary: false },
              },
              {
                h: "For supporters",
                items: [
                  "Follow artists and see work as it’s made",
                  "Buy work with its provenance attached",
                  "Support a practice, one-off or monthly",
                  "Keep your collection public or private",
                ],
                cta: { text: "Support an artist", href: "/patrons", primary: false },
              },
            ].map((col) => (
              <div key={col.h}>
                <h3 className="mb-3 text-[22px] leading-7 text-white">{col.h}</h3>
                <ul className="mb-6">
                  {col.items.map((it) => (
                    <li key={it} className="border-t border-[#2B4A48] py-2 text-[14px] leading-[21px] text-[#D4E0DF]">
                      {it}
                    </li>
                  ))}
                </ul>
                <Link
                  href={col.cta.href}
                  className={`inline-flex h-9 items-center gap-1.5 border px-3.5 text-[14px] transition-colors ${
                    col.cta.primary
                      ? "border-white bg-white font-medium text-[#0F2E2C] hover:border-[#D4E0DF] hover:bg-[#D4E0DF]"
                      : "border-[#4F6E6C] text-white hover:border-white"
                  }`}
                >
                  {col.cta.text} <span aria-hidden>→</span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>        </>
      )}
    </div>
  );
}
