import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { findRedirect, getCountry, getTypeLabels, getWorkPage } from "@/lib/public-art";
import { artistLine, distanceText, isGone, nzNumber, statusText, walkMinutes, yearText } from "@/lib/public-art-format";
import { WorkHeroMap } from "@/components/public-art/WorkHeroMap";
import { PaShareButton } from "@/components/public-art/PaShareButton";

export const revalidate = 3600;

interface Props { params: Promise<{ country: string; place: string; work: string }> }

const ROLE_LABEL: Record<string, string> = { owner: "Owned by", commissioner: "Commissioned by" };
const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz").replace(/^https?:\/\//, "");

async function load(params: Props["params"]) {
  const { country, place, work } = await params;
  const c = await getCountry(country);
  if (!c) return null;
  const data = await getWorkPage(c.code, place, work);
  return data ? { c, data, country, place, work } : { c, data: null, country, place, work };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load(params);
  if (!r?.data) return {};
  const w = r.data.work;
  const by = artistLine(r.data.credits.map((x) => x.name));
  return { title: `${w.title}${by ? ` by ${by}` : ""}, ${r.data.place.name}` };
}

export default async function WorkPage({ params }: Props) {
  const r = await load(params);
  if (!r) notFound();
  if (!r.data) {
    const to = await findRedirect(`/public-art/${r.country}/${r.place}/${r.work}`);
    if (to) redirect(to);
    notFound();
  }
  const { c, data } = r;
  const labels = await getTypeLabels(c.code);
  const w = data.work;
  const base = `/public-art/${c.slug}`;
  const placeHref = `${base}/${data.place.slug}`;
  const year = yearText(w.yearStart, w.yearEnd, w.circa);
  const status = statusText(w.status, w.statusRecorded);
  const where = [data.area?.name, data.place.name].filter(Boolean).join(", ");
  const suggest = `/public-art/suggest?work=${w.code}`;
  const directions = w.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${w.lat},${w.lng}` : null;

  const facts: [string, React.ReactNode][] = [];
  if (w.materials) facts.push(["Materials", w.materials]);
  if (w.dimensions) facts.push(["Size", w.dimensions.replace(/mm$/, " mm")]);
  if (year) facts.push(["Year", year]);
  facts.push(["Place", where]);
  for (const o of data.organisations.filter((o) => !o.endsOn && ROLE_LABEL[o.role])) {
    facts.push([ROLE_LABEL[o.role].replace(" by", ""), o.username ? <Link href={`/${o.username}`} className="underline underline-offset-[3px]">{o.name}</Link> : o.name]);
  }
  if (w.lat != null && w.precision !== "area") {
    facts.push(["Location", w.precision === "exact" ? `${w.lat.toFixed(5)}, ${w.lng!.toFixed(5)}` : "Approximate: near the town centre"]);
  }

  const kicker = [labels[w.type]?.label, year].filter(Boolean).join(" · ");
  const photo = data.media[0];

  return (
    <main className="mx-auto max-w-[1600px] px-4 pb-32 pt-5 md:px-12 md:pb-16">
      <nav className="text-[13px] text-[#737373]">
        <Link href={base} className="underline underline-offset-[3px]">Public art</Link> / <Link href={base} className="underline underline-offset-[3px]">{c.name}</Link> /{" "}
        <Link href={placeHref} className="underline underline-offset-[3px]">{data.place.name}</Link>
      </nav>

      <div className="mt-3.5 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14">
        <div>
          <div className="relative h-[300px] overflow-hidden bg-[#F2F1EF] md:h-[560px]">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.url} alt={photo.alt ?? w.title} className="h-full w-full object-contain" />
            ) : w.lat != null && w.lng != null ? (
              <WorkHeroMap id={w.id} lat={w.lat} lng={w.lng} nearby={data.nearby.map((n) => ({ id: n.id, lat: n.lat!, lng: n.lng!, gone: isGone(n.status) }))} />
            ) : null}
            {!photo && <span className="absolute bottom-3.5 left-4 z-[400] border border-[#E7E5E4] bg-white px-2.5 py-1.5 text-[12.5px] leading-[17px] text-[#44403C]">{where}</span>}
            <Link href={`${placeHref}#a${w.code}`} className="btn btn-outline absolute right-4 top-4 z-[400] bg-white">Open in the map</Link>
          </div>
          <div className="mt-3 flex items-center gap-3.5 text-[13px] text-[#737373]">
            {photo ? (
              <span>Photo: {photo.photographer ?? "Unknown"}{photo.licence ? ` · ${photo.licence}` : ""}</span>
            ) : (
              <span>No photo yet</span>
            )}
            <Link href={`${suggest}&photo=1`} className="text-foreground underline underline-offset-[3px]">{photo ? "Add another" : "Add one you took"}</Link>
          </div>
        </div>

        <aside>
          {kicker && <span className="t-section-label">{kicker}</span>}
          <div className="mt-2 flex items-start justify-between gap-4">
            <h1 className="t-display">{w.title}</h1>
            <PaShareButton url={`/a/${w.code}`} title={w.title} className="mt-1 hidden h-9 w-9 shrink-0 items-center justify-center border border-[#D6D3D1] bg-white text-[#44403C] hover:border-foreground hover:text-foreground md:flex" />
          </div>
          {data.credits.length > 0 && (
            <div className="mt-2 text-[17px] leading-6">
              {data.credits.map((cr, i) => (
                <span key={cr.artistId + cr.role}>
                  {i > 0 && (i === data.credits.length - 1 ? " and " : ", ")}
                  {cr.profileUsername ? <Link href={`/${cr.profileUsername}`} className="underline underline-offset-[3px]">{cr.name}</Link> : cr.name}
                </span>
              ))}
            </div>
          )}
          <div className="mt-0.5 text-[13px] text-[#737373]">{[where, status].filter(Boolean).join(" · ")}</div>

          {directions && (
            <div className="mt-5 hidden gap-2 md:flex">
              <a href={directions} target="_blank" rel="noopener noreferrer" className="btn btn-brand h-11 flex-1">Directions <ArrowRight className="h-3.5 w-3.5" /></a>
            </div>
          )}

          <dl className="mt-[22px] grid grid-cols-[110px_minmax(0,1fr)] border-t border-foreground">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="border-b border-[#E7E5E4] py-[9px] text-[11px] uppercase tracking-[0.1em] text-[#737373]">{k}</dt>
                <dd className="border-b border-[#E7E5E4] py-[9px] text-sm leading-5">{v}</dd>
              </div>
            ))}
          </dl>

          {data.sources.length > 0 && (
            <div className="mt-[26px]">
              <span className="t-section-label">Sources</span>
              <div className="mt-2.5 border-t border-foreground">
                {data.sources.map((s, i) => (
                  <div key={s.name + i} className="flex items-center justify-between gap-2.5 border-b border-[#E7E5E4] py-2 text-sm">
                    {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline hover:underline-offset-[3px]">{s.name}</a> : <span>{s.name}</span>}
                    <span className={`pill ${s.open ? "pill-brand" : "pill-subdued"}`}>{s.licence}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3.5 flex justify-between text-[13px] text-[#737373]">
            <span>{SITE}/a/{w.code}</span>
            <Link href={suggest} className="text-foreground underline underline-offset-[3px]">Suggest an edit</Link>
          </div>
        </aside>
      </div>

      {data.events.length > 0 && (
        <section className="mt-14">
          <h2 className="t-heading">History</h2>
          <div className="mt-3.5 border-t border-foreground">
            {data.events.map((e, i) => (
              <div key={i} className="grid grid-cols-[120px_minmax(0,1fr)] border-b border-[#E7E5E4] py-3 text-sm">
                <span className="text-[#737373]">{e.on ? (e.precision === "day" ? new Date(e.on).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" }) : e.on.slice(0, 4)) : ""}</span>
                <span>{e.summary}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.nearby.length > 0 && (
        <section className="mt-14">
          <div className="flex items-baseline justify-between">
            <h2 className="t-heading">Nearby</h2>
            <Link href={placeHref} className="text-[13px] underline underline-offset-[3px]">All {nzNumber(data.place.workCount)} in {data.place.name}</Link>
          </div>
          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.nearby.map((n) => (
              <Link key={n.id} href={`${base}/${n.placeSlug}/${n.slug}`} className="flex flex-col gap-[3px] border border-[#E7E5E4] bg-white p-4 hover:border-foreground">
                <span className="t-section-label">{[labels[n.type]?.label, yearText(n.yearStart, n.yearEnd, n.circa)].filter(Boolean).join(" · ")}</span>
                <span className="mt-1 text-[17px] leading-[22px]">{n.title}</span>
                <span className="text-[13px] text-[#737373]">{artistLine(n.artists)}</span>
                <span className="mt-2 text-[13px] text-[#1C5B58]">{distanceText(n.metres)} · {walkMinutes(n.metres)} min walk</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {data.byArtist.map((g) => (
        <section key={g.artist} className="mt-14">
          <h2 className="t-heading">More by {g.artist}</h2>
          <div className="mt-3.5 border-t border-foreground">
            {g.works.map((x) => (
              <Link key={x.id} href={`${base}/${x.placeSlug}/${x.slug}`} className="group grid min-h-[52px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-[#E7E5E4] py-2 md:grid-cols-[minmax(0,1fr)_200px_80px_120px]">
                <span className="text-[17px] leading-[22px] group-hover:underline group-hover:underline-offset-[3px]">{x.title}</span>
                <span className="hidden text-[13px] text-[#737373] md:block">{x.placeName}</span>
                <span className="text-[13px] text-[#737373]">{yearText(x.yearStart, x.yearEnd, x.circa)}</span>
                <span className="hidden text-[13px] text-[#737373] md:block">{labels[x.type]?.label}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <div className="mt-10 flex flex-wrap gap-5 text-[13px] text-[#737373]">
        <Link href={suggest} className="text-foreground underline underline-offset-[3px]">Suggest an edit</Link>
        <Link href="/public-art/suggest" className="text-foreground underline underline-offset-[3px]">Suggest another work</Link>
        <span className="ml-auto">Map © OpenStreetMap contributors</span>
      </div>

      {/* Phones: the actions stay in reach. */}
      <div className="fixed inset-x-0 bottom-0 z-[700] flex gap-2 border-t border-[#E7E5E4] bg-[#FAFAF9] px-4 pb-5 pt-3 md:hidden">
        {directions && <a href={directions} target="_blank" rel="noopener noreferrer" className="btn btn-brand h-12 flex-1">Directions <ArrowRight className="h-3.5 w-3.5" /></a>}
        <PaShareButton url={`/a/${w.code}`} title={w.title} className="flex h-12 w-12 items-center justify-center border border-[#D6D3D1] bg-white text-[#44403C]" />
      </div>
    </main>
  );
}
