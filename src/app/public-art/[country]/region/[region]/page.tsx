import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCountry, getPlacePage, getTypeLabels } from "@/lib/public-art";
import { PlaceExplorer } from "@/components/public-art/PlaceExplorer";

export const revalidate = 3600;

interface Props { params: Promise<{ country: string; region: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country, region } = await params;
  const c = await getCountry(country);
  const p = c ? await getPlacePage(c.code, region, true) : null;
  return p ? { title: `Public art in ${p.place.name}` } : {};
}

/** Every work in a region. Its own path, because a region and its main city can share a name (Wellington, Auckland). */
export default async function RegionPage({ params }: Props) {
  const { country, region } = await params;
  const c = await getCountry(country);
  if (!c) notFound();
  const [data, labels] = await Promise.all([getPlacePage(c.code, region, true), getTypeLabels(c.code)]);
  if (!data) notFound();
  return (
    <PlaceExplorer
      country={c.slug}
      countryName={c.name}
      place={{ slug: data.place.slug, name: data.place.name }}
      places={data.places}
      works={data.works}
      suburbs={data.suburbs}
      labels={labels}
    />
  );
}
