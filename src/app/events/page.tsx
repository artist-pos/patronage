import Link from "next/link";
import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getUpcomingEvents } from "@/lib/feed";
import { getCitiesWithRegions, getRegions } from "@/lib/regions";
import { eventDateParts, eventLine, nzToday } from "@/lib/events";
import { getProfileById } from "@/lib/profiles";
import { getArtistProjects } from "@/lib/projects";
import { CreateUpdateModal } from "@/components/feed/CreateUpdateModal";
import { AddEventPrompt } from "@/components/feed/AddEventPrompt";
import { SaveToBoard } from "@/components/boards/SaveToBoard";
import { SaveButton } from "@/components/opportunities/SaveButton";
import type { JoinCity } from "@/components/auth/JoinModal";

export const metadata: Metadata = {
  title: "Events",
  description: "Openings, talks, open studios and festivals, from artists and the organisations listing on Patronage.",
};

const WHO = [
  { v: "", l: "All" },
  { v: "artists", l: "From artists" },
  { v: "organisations", l: "From organisations" },
] as const;

const WHEN = [
  { v: "", l: "Any time", days: 183 },
  { v: "week", l: "This week", days: 7 },
  { v: "month", l: "This month", days: 31 },
] as const;

interface Props {
  searchParams: Promise<{ who?: string; when?: string; region?: string; day?: string; cal?: string; saved?: string }>;
}

/** Explore's Events tab: what's on in the next six months, by month, with a calendar. */
export default async function EventsPage({ searchParams }: Props) {
  const params = await searchParams;
  const who = WHO.find((w) => w.v === params.who)?.v ?? "";
  const when = WHEN.find((w) => w.v === params.when) ?? WHEN[0];

  const { supabase, user } = await getServerUser();
  const profile = user ? await getProfileById(user.id) : null;
  const viewerRegion = profile?.region_id ?? null;

  const [all, regions, projects, cities, savedUpdates, savedOpps] = await Promise.all([
    getUpcomingEvents(viewerRegion, 200, 183),
    getRegions(),
    profile && !profile.is_minor ? getArtistProjects(profile.id) : Promise.resolve([]),
    user ? Promise.resolve([]) : getCitiesWithRegions(),
    // What the viewer has saved: artist events to their boards, listings to their saved calls.
    user
      ? supabase
          .from("board_items")
          .select("item_id, boards!inner(owner_id)")
          .eq("item_type", "update")
          .eq("boards.owner_id", user.id)
          .then(({ data }) => new Set((data ?? []).map((r) => r.item_id as string)))
      : Promise.resolve(new Set<string>()),
    user
      ? supabase
          .from("user_saved_opportunities")
          .select("opportunity_id")
          .eq("user_id", user.id)
          .then(({ data }) => new Set((data ?? []).map((r) => `opp-${r.opportunity_id as string}`)))
      : Promise.resolve(new Set<string>()),
  ]);
  const region = regions.find((r) => r.slug === params.region) ?? null;
  const isSaved = (id: string) => savedUpdates.has(id) || savedOpps.has(id);
  const savedOnly = !!user && params.saved === "1";
  const day = params.day && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? params.day : null;
  const today = nzToday();

  // The window ends `days` from today, NZ time.
  const end = new Date(`${today}T12:00:00`);
  end.setDate(end.getDate() + when.days);
  const endKey = end.toISOString().slice(0, 10);

  // Who, where and saved narrow everything, the calendar included. A picked
  // day, or else the time window, then narrows the list.
  const pool = all
    .filter((e) => (who === "artists" ? e.label === null : who === "organisations" ? e.label !== null : true))
    .filter((e) => (region ? e.regionId === region.id : true))
    .filter((e) => (savedOnly ? isSaved(e.id) : true))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));
  const events = pool.filter((e) => (day ? e.date === day : e.date <= endKey));

  const months = new Map<string, typeof events>();
  for (const e of events) {
    const key = new Date(`${e.date}T12:00:00`).toLocaleDateString("en-NZ", { month: "long", year: "numeric" });
    months.set(key, [...(months.get(key) ?? []), e]);
  }

  // The calendar month: ?cal=YYYY-MM, else the picked day's month, else this month.
  const calKey = params.cal && /^\d{4}-\d{2}$/.test(params.cal) ? params.cal : (day ?? today).slice(0, 7);
  const [cy, cm] = calKey.split("-").map(Number);
  const firstDow = (new Date(Date.UTC(cy, cm - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const daysIn = new Date(Date.UTC(cy, cm, 0)).getUTCDate();
  const shift = (n: number) => new Date(Date.UTC(cy, cm - 1 + n, 1)).toISOString().slice(0, 7);
  const busy = new Set(pool.map((e) => e.date));
  const calLabel = new Date(Date.UTC(cy, cm - 1, 15)).toLocaleDateString("en-NZ", { month: "long", year: "numeric", timeZone: "UTC" });

  // Each filter link keeps the others. A time window and a picked day replace each other.
  const href = (next: { who?: string; when?: string; region?: string; day?: string; cal?: string; saved?: string }) => {
    const p = new URLSearchParams();
    const w = next.who ?? who;
    const d = next.day ?? (next.when !== undefined ? "" : day ?? "");
    const t = next.when ?? when.v;
    const r = next.region ?? region?.slug ?? "";
    const c = next.cal ?? params.cal ?? "";
    const s = next.saved ?? (savedOnly ? "1" : "");
    if (w) p.set("who", w);
    if (t && !d) p.set("when", t);
    if (d) p.set("day", d);
    if (r) p.set("region", r);
    if (c) p.set("cal", c);
    if (s) p.set("saved", s);
    const qs = p.toString();
    return qs ? `/events?${qs}` : "/events";
  };
  const anyFilter = !!(who || when.v || region || day || savedOnly);

  // Anyone can add an event: people with a profile post it as a studio update;
  // everyone else joins or leaves a tip (same as the Explore Events card).
  const joinCities: JoinCity[] = cities.map((c) => ({
    id: c.id,
    name: c.name,
    name_maori: c.name_maori,
    aliases: c.aliases,
    is_major: c.is_major,
    region_id: c.region_id,
    region: c.region ? { id: c.region.id, name: c.region.name } : null,
  }));
  const addEvent =
    profile && !profile.is_minor ? (
      <CreateUpdateModal
        profileId={profile.id}
        label="Add an event"
        className="btn btn-outline w-full justify-center"
        projects={projects.map((p) => ({ id: p.id, title: p.title }))}
        regions={regions.map((r) => ({ id: r.id, name: r.name }))}
        defaultRegionId={viewerRegion}
        canPostEvent
        startWithEvent
      />
    ) : (
      <AddEventPrompt label="Add an event" className="btn btn-outline w-full justify-center" cities={joinCities} canJoin={!user} />
    );

  const tab = (to: string, label: string, on: boolean) => (
    <Link
      href={to}
      className={`relative flex h-12 shrink-0 items-center whitespace-nowrap text-[14px] font-medium ${
        on ? "text-foreground after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:bg-foreground" : "text-[color:var(--fg-muted)] hover:text-foreground"
      }`}
    >
      {label}
    </Link>
  );
  const chip = (to: string, label: string, on: boolean) => (
    <Link
      key={label}
      href={to}
      scroll={false}
      aria-current={on ? "true" : undefined}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 border px-3 text-[13px] ${
        on ? "border-foreground bg-foreground text-background" : "border-[#D6D3D1] bg-white hover:border-foreground"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div>
      <div className="border-b border-border">
        <div className="mx-auto max-w-[1600px] px-4 pt-7 sm:px-6 sm:pt-8 lg:px-12">
          <h1 className="text-[36px] font-normal leading-[42px] tracking-[-0.025em] sm:text-[44px] sm:leading-[50px]">Explore</h1>
          <p className="mt-2 max-w-[600px] text-[16px] leading-[25px] text-[color:var(--ink2)]">
            Openings, talks, open studios and festivals, from artists and the organisations listing on Patronage.
          </p>
          <div className="mt-4 flex items-stretch gap-6 overflow-x-auto scrollbar-hide">
            {tab("/feed", "Studio updates", false)}
            {tab("/works", "For sale", false)}
            {tab("/events", "Events", true)}
          </div>
        </div>
      </div>

      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-3 px-4 pt-6 sm:px-6 lg:px-12">
        <div className="flex flex-wrap gap-1.5">
          {WHO.map((w) => chip(href({ who: w.v }), w.l, who === w.v))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {WHEN.map((w) => chip(href({ when: w.v }), w.l, !day && when.v === w.v))}
          {day &&
            chip(
              href({ day: "" }),
              `${new Date(`${day}T12:00:00`).toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short" })} ✕`,
              true,
            )}
        </div>
        <details className="relative">
          <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-2 border border-[#D6D3D1] bg-white px-3 text-[13px] hover:border-foreground">
            {region ? region.name : "Everywhere"} <span aria-hidden>⌄</span>
          </summary>
          <div className="absolute left-0 z-20 mt-1 max-h-[320px] w-[220px] overflow-y-auto border border-foreground bg-white py-1">
            <Link href={href({ region: "" })} scroll={false} className="block px-3 py-1.5 text-[13px] hover:bg-[#F5F4F1]">Everywhere</Link>
            {regions.map((r) => (
              <Link
                key={r.id}
                href={href({ region: r.slug })}
                scroll={false}
                className={`block px-3 py-1.5 text-[13px] hover:bg-[#F5F4F1] ${region?.id === r.id ? "font-medium" : ""}`}
              >
                {r.name}
              </Link>
            ))}
          </div>
        </details>
        {user && chip(href({ saved: savedOnly ? "" : "1" }), "Saved", savedOnly)}
        <span className="ml-auto flex items-center gap-3 text-[13px] text-[color:var(--ink3)]">
          {anyFilter && (
            <Link href="/events" scroll={false} className="border-b border-[#A8A29E] text-foreground hover:border-foreground">Clear</Link>
          )}
          {events.length} event{events.length === 1 ? "" : "s"}
        </span>
      </div>

      <main className="mx-auto grid max-w-[1600px] gap-10 px-4 pb-20 pt-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_264px] lg:px-12">
        <div className="min-w-0">
          {events.length === 0 ? (
            <div className="border border-dashed border-[#C9C4BE] px-6 py-14 text-center">
              <p className="text-[20px]">{savedOnly ? "Nothing saved for these filters." : "Nothing on for these filters."}</p>
              {anyFilter && <Link href="/events" className="btn btn-outline mt-4">Clear filters</Link>}
            </div>
          ) : (
            [...months.entries()].map(([month, list]) => (
              <section key={month} className="mb-12">
                <h2 className="mb-4 border-b border-foreground pb-2 text-[12px] font-medium uppercase tracking-[0.12em]">{month}</h2>
                <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((e) => {
                    const p = eventDateParts(e.date);
                    return (
                      <div key={e.id} className="relative">
                        <Link href={e.href} className="group block">
                          <div className="relative flex h-[190px] items-center justify-center overflow-hidden bg-[#F0EEEA]">
                            {e.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={e.image} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <span className="text-center">
                                <b className="block text-[40px] font-light leading-none">{p.day}</b>
                                <span className="text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">{p.month}</span>
                              </span>
                            )}
                            {e.image && (
                              <span className="absolute left-2 top-2 bg-white px-2 py-1 text-center leading-tight">
                                <b className="block text-[11px] font-medium uppercase tracking-[0.1em]">{p.month}</b>
                                <span className="text-[18px]">{p.day}</span>
                              </span>
                            )}
                          </div>
                          <div className="pt-3">
                            <p className="text-[12px] uppercase tracking-[0.1em] text-[color:var(--ink3)]">{eventLine(e.date, e.time)}</p>
                            <p className="mt-1.5 text-[18px] leading-6 group-hover:underline">{e.title}</p>
                            {e.venue && <p className="text-[14px] text-[#57534E]">{e.venue}</p>}
                            {e.host && <p className="text-[13px] text-[color:var(--ink3)]">{e.host}</p>}
                            <p className="mt-2 text-[12px] text-[color:var(--ink3)]">{e.label ?? "Event"}</p>
                          </div>
                        </Link>
                        <span className="absolute right-2 top-2 bg-white">
                          {e.id.startsWith("opp-") ? (
                            <SaveButton opportunityId={e.id.slice(4)} initialSaved={isSaved(e.id)} isAuthenticated={!!user} />
                          ) : (
                            <SaveToBoard itemType="update" itemId={e.id} isAuthenticated={!!user} />
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <section aria-label="Calendar" className="border border-border bg-white p-4">
            <div className="flex items-center justify-between">
              <Link href={href({ cal: shift(-1) })} scroll={false} aria-label="Previous month" className="px-2 text-[16px] text-[color:var(--ink3)] hover:text-foreground">‹</Link>
              <p className="text-[14px] font-medium">{calLabel}</p>
              <Link href={href({ cal: shift(1) })} scroll={false} aria-label="Next month" className="px-2 text-[16px] text-[color:var(--ink3)] hover:text-foreground">›</Link>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-0.5 text-center text-[12px]">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <span key={i} className="h-6 leading-6 text-[#A8A29E]">{d}</span>
              ))}
              {Array.from({ length: firstDow }, (_, i) => <span key={`b${i}`} />)}
              {Array.from({ length: daysIn }, (_, i) => {
                const d = `${calKey}-${String(i + 1).padStart(2, "0")}`;
                const on = d === day;
                const cls = `block h-8 leading-8 ${
                  on ? "bg-foreground text-white" : busy.has(d) ? "bg-[#E7E5E4] font-medium text-foreground hover:bg-[#D6D3D1]" : d < today ? "text-[#D6D3D1]" : "text-[#8A8580]"
                }`;
                return busy.has(d) ? (
                  <Link key={d} href={href({ day: on ? "" : d })} scroll={false} aria-current={on ? "date" : undefined} className={cls}>
                    {i + 1}
                  </Link>
                ) : (
                  <span key={d} className={cls}>{i + 1}</span>
                );
              })}
            </div>
          </section>
          {addEvent}
        </aside>
      </main>
    </div>
  );
}
