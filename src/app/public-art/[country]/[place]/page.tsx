import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCountry, getPlacePage, getTypeLabels } from "@/lib/public-art";
import { PlaceExplorer } from "@/components/public-art/PlaceExplorer";

export const revalidate = 3600;

interface Props { params: Promise<{ country: string; place: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country, place } = await params;
  const c = await getCountry(country);
  const p = c ? await getPlacePage(c.code, place) : null;
  return p ? { title: `Public art in ${p.place.name}` } : {};
}

export default async function PlacePage({ params }: Props) {
  const { country, place } = await params;
  const c = await getCountry(country);
  if (!c) notFound();
  const [data, labels] = await Promise.all([getPlacePage(c.code, place), getTypeLabels(c.code)]);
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
