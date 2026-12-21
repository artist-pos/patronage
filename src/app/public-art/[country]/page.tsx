import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getCountry, getCountryPage, getTypeLabels } from "@/lib/public-art";
import { nzNumber } from "@/lib/public-art-format";
import { CountryMap, PlaceSearch, type CountryPlace } from "@/components/public-art/CountryMap";

export const revalidate = 3600;

interface Props { params: Promise<{ country: string }> }

const TITLES: Record<string, string> = { NZ: "Aotearoa New Zealand" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country } = await params;
  const c = await getCountry(country);
  return c ? { title: `Public art in ${TITLES[c.code] ?? c.name}` } : {};
}

export default async function CountryPage({ params }: Props) {
  const { country } = await params;
  const c = await getCountry(country);
  if (!c) notFound();
  const [data, labels] = await Promise.all([getCountryPage(c.code), getTypeLabels(c.code)]);

  const regionName = new Map(data.regions.map((r) => [r.area.id, r.area.name]));
  const toPlace = (p: (typeof data.places)[number]): CountryPlace => ({
    slug: p.slug, name: p.name, count: p.workCount, lat: p.lat, lng: p.lng, region: regionName.get(p.path[0] ?? p.id) ?? "",
  });

  return (
    <main className="mx-auto max-w-[1600px] px-4 pb-16 pt-5 md:px-12">
      <div className="text-[13px] text-[#737373]">Public art / {c.name}</div>

      <div className="mt-4 flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-14">
        <div className="h-[420px] w-full shrink-0 border border-[#E7E5E4] lg:h-[760px] lg:w-[560px]">
          <CountryMap country={c.slug} places={data.mainPlaces.map(toPlace)} />
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="t-display">Public art in {TITLES[c.code] ?? c.name}</h1>
          <p className="mt-2 text-[15px] leading-[22px] text-[#737373]">
            {nzNumber(data.total)} works in {nzNumber(data.places.length)} places, from {data.sources} sources
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <PlaceSearch country={c.slug} places={data.places.map(toPlace)} />
            <Link href={`/public-art/${c.slug}/${data.mainPlaces[0]?.slug ?? ""}`} className="btn btn-brand h-11 px-[18px]">
              Open the map <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <section className="mt-9">
            <span className="t-section-label">Regions</span>
            <div className="mt-3 grid grid-cols-1 border-t border-foreground sm:grid-cols-2 sm:gap-x-8">
              {data.regions.map(({ area, places: ps }) => (
                <Link
                  key={area.id}
                  href={`/public-art/${c.slug}/region/${area.slug}`}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline border-b border-[#E7E5E4] pb-[11px] pt-2.5"
                >
                  <span className="text-[15px] leading-5 group-hover:underline group-hover:underline-offset-[3px]">{area.name}</span>
                  <span className="text-sm text-[#44403C]">{nzNumber(area.workCount)}</span>
                  <small className="col-span-2 truncate text-[12.5px] leading-[17px] text-[#78716C]">
                    {ps.slice(0, 3).map((p) => `${p.name} ${nzNumber(p.workCount)}`).join(" · ")}
                    {ps.length > 3 ? ` · ${ps.length - 3} more` : ""}
                  </small>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>

      <section className="mt-14">
        <h2 className="t-heading">Places with the most works</h2>
        <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {data.mainPlaces.slice(0, 12).map((p) => (
            <Link key={p.id} href={`/public-art/${c.slug}/${p.slug}`} className="flex min-h-24 flex-col gap-0.5 border border-[#E7E5E4] bg-white px-3.5 pb-3 pt-3.5 hover:border-foreground">
              <span className="text-base leading-[21px]">{p.name}</span>
              <span className="text-[13px] text-[#737373]">{regionName.get(p.path[0] ?? p.id)}</span>
              <span className="mt-auto text-xl leading-6">{nzNumber(p.workCount)} <span className="text-[13px] text-[#737373]">works</span></span>
            </Link>
          ))}
        </div>
      </section>

      {data.types.length > 0 && <section className="mt-14">
        <h2 className="t-heading">By type</h2>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {data.types.map((t) => (
            <span key={t.type} className="inline-flex h-8 items-center gap-1.5 border border-[#D6D3D1] bg-white px-3 text-sm">
              {labels[t.type]?.plural ?? t.type} <i className="not-italic text-[#78716C]">{nzNumber(t.works)}</i>
            </span>
          ))}
        </div>
      </section>}

      <section className="mt-14 flex flex-col items-start justify-between gap-4 border border-[#E7E5E4] bg-[#F5F4F1] px-7 py-6 sm:flex-row sm:items-center">
        <span className="text-xl leading-[26px]">Know a work that isn&rsquo;t here?</span>
        <Link href="/public-art/suggest" className="btn btn-brand h-11 px-[18px]">Suggest a work</Link>
      </section>

      <p className="mt-7 text-[13px] text-[#737373]">Map © OpenStreetMap contributors · Each work credits its sources</p>
    </main>
  );
}
