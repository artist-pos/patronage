"use client";

import dynamic from "next/dynamic";

const PaMap = dynamic(() => import("./PaMap"), { ssr: false, loading: () => <div className="h-full w-full bg-[#F2F1EF]" /> });

/** A still map centred on the work, with the works around it. */
export function WorkHeroMap({ id, lat, lng, nearby }: { id: string; lat: number; lng: number; nearby: { id: string; lat: number; lng: number; gone: boolean }[] }) {
  return <PaMap pins={[...nearby, { id, lat, lng }]} selectedId={id} center={[lat, lng]} zoom={17} still className="h-full w-full" />;
}
