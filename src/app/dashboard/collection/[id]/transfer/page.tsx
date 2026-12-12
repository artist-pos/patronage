import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCollectionEntry } from "@/lib/collection";
import { TransferForm } from "@/components/collection/TransferForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Transfer this work",
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TransferPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login?redirect=/dashboard/collection/${id}/transfer`);

  const entry = await getCollectionEntry(id, user.id);
  if (!entry) notFound();

  const artistName = entry.attributedArtist?.full_name ?? "Unknown artist";

  const a = entry.artwork;
  const ledgerId = (a as { ledger_id?: string | null }).ledger_id ?? null;
  const meta = [a.year ? `${artistName}, ${a.year}` : artistName, a.medium, a.dimensions].filter(Boolean).join(" · ");

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-10">
      <div className="text-xs text-[color:var(--ink3)]">
        <Link href={`/dashboard/collection/${id}`} className="hover:text-foreground">
          ← {a.title ?? "This work"}
        </Link>
      </div>
      <h1 className="mt-2.5 text-[28px] font-normal leading-[34px] tracking-[-0.01em]">Transfer this work</h1>

      <div className="mt-5 grid grid-cols-1 items-start gap-8 lg:grid-cols-[420px_minmax(0,640px)] lg:gap-12">
        <div>
          <div className="flex h-[260px] items-center justify-center bg-[#F0EEEA] p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.url} alt={`${a.title ?? "Untitled"} by ${artistName}`} className="block max-h-full max-w-full" />
          </div>
          <div className="mt-3 text-base">{a.title ?? "Untitled"}</div>
          <div className="text-xs text-[color:var(--ink3)]">{meta}</div>
          {ledgerId && <div className="text-xs text-[color:var(--ink3)]">{ledgerId}</div>}
        </div>

        <TransferForm
          membershipId={entry.membership.id}
          workTitle={a.title ?? "Untitled"}
          artistName={artistName}
          cancelHref={`/dashboard/collection/${id}`}
        />
      </div>
    </div>
  );
}