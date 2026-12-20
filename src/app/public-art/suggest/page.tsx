import type { Metadata } from "next";
import Link from "next/link";
import { getSuggestTypes, getWorkForSuggest } from "@/lib/public-art";
import { SuggestWorkForm } from "@/components/public-art/SuggestWorkForm";

export const metadata: Metadata = { title: "Suggest a work" };

interface Props { searchParams: Promise<{ work?: string; photo?: string }> }

export default async function SuggestPage({ searchParams }: Props) {
  const { work: code, photo } = await searchParams;
  const work = code && /^\d{1,12}$/.test(code) ? await getWorkForSuggest(Number(code)) : null;
  const types = await getSuggestTypes(work?.countryCode ?? "NZ");
  return (
    <main className="mx-auto max-w-[1600px] px-4 pb-16 pt-5 md:px-12">
      <div className="text-[13px] text-[#737373]">
        <Link href="/public-art" className="underline underline-offset-[3px]">Public art</Link> / Suggest
      </div>
      <SuggestWorkForm work={work} types={types} photoFirst={photo === "1"} />
    </main>
  );
}
