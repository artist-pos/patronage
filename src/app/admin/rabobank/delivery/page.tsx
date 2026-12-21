import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDeliveries, missingForSubmit } from "@/lib/rabobank/delivery";
import { formatNz } from "@/lib/rabobank/time";
import { SetupForm } from "./SetupForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rabobank delivery", robots: { index: false, follow: false } };

const sectionTitle = "text-xs font-medium uppercase tracking-widest text-stone-400";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

export default async function RabobankDeliveryAdmin() {
  const deliveries = await getDeliveries();
  const d = deliveries.at(-1) ?? null;
  const admin = createAdminClient();

  const ids = d ? [d.artist_profile_id, d.owner_profile_id] : [];
  const [{ data: people }, art, proj] = await Promise.all([
    ids.length ? admin.from("profiles").select("id, username, full_name, email, city").in("id", ids) : Promise.resolve({ data: [] as { id: string; username: string; full_name: string | null; email: string | null; city: string | null }[] }),
    d?.artwork_id ? admin.from("artworks").select("slug").eq("id", d.artwork_id).maybeSingle() : Promise.resolve({ data: null }),
    d?.project_id ? admin.from("projects").select("slug").eq("id", d.project_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const artist = people?.find((p) => p.id === d?.artist_profile_id) ?? null;
  const owner = people?.find((p) => p.id === d?.owner_profile_id) ?? null;
  const missing = d && d.status === "draft" ? missingForSubmit(d.work, d.items, d.thread_title) : [];
  const link = "text-sm underline underline-offset-4 hover:text-stone-600";

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-8">
        <header>
          <h1 className="text-2xl font-semibold">Delivery</h1>
          <p className="mt-0.5 text-sm text-stone-500">
            The artist uploads the finished work and its process. Submitting puts the work on their page with the process thread, and moves it into the client&rsquo;s collection.
          </p>
        </header>

        {!d ? (
          <p className="rounded-xl border border-dashed border-border px-5 py-8 text-center text-sm text-stone-500">Not set up yet. Fill in the form on the right.</p>
        ) : (
          <section className="space-y-4 rounded-xl border border-border bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className={sectionTitle}>{artist?.full_name ?? artist?.username} â†’ {owner?.full_name ?? owner?.username}</h2>
              <span className="text-sm text-stone-500">
                {d.status === "submitted" ? `Submitted ${formatNz(d.submitted_at, { weekday: undefined, month: "short" })}` : `Draft · saved ${formatNz(d.updated_at, { weekday: undefined, month: "short" })}`}
              </span>
            </div>

            {d.status === "draft" && (
              <>
                <div className="space-y-1.5 text-sm">
                  <p>Send {artist?.full_name?.split(" ")[0] ?? "the artist"} this link. They sign in as themselves:</p>
                  <p className="select-all rounded-lg border border-border bg-stone-50 px-3 py-2 font-mono text-xs">{SITE_URL}/rabobank-delivery</p>
                </div>
                <p className="text-sm text-stone-600">
                  {d.work.image_url ? "Finished work added" : "No finished work yet"} · {d.items.length} process {d.items.length === 1 ? "item" : "items"}
                </p>
                {missing.length > 0 && (
                  <p className="text-sm text-stone-500">Before they can submit: {missing.join(", ").toLowerCase()}.</p>
                )}
              </>
            )}

            {d.status === "submitted" && d.ledger_id && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {artist && d.artwork_id && <Link href={`/${artist.username}/works/${art.data?.slug ?? d.artwork_id}`} className={link}>The work</Link>}
                {d.project_id && <Link href={`/threads/${proj.data?.slug ?? d.project_id}`} className={link}>Process thread</Link>}
                <Link href={`/provenance/${d.ledger_id}`} className={link}>Provenance record</Link>
                {owner && <Link href={`/${owner.username}`} className={link}>{owner.full_name}&rsquo;s page</Link>}
                <a href={`/rabobank-delivery/qr?id=${d.id}`} download className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:border-stone-400">Download QR code</a>
              </div>
            )}
          </section>
        )}
      </div>

      <aside className="rounded-xl border border-border bg-white p-5 lg:sticky lg:top-6">
        <h2 className={`${sectionTitle} mb-4`}>{d ? "Setup" : "Set up"}</h2>
        {d?.status === "submitted" ? (
          <p className="text-sm text-stone-600">Submitted, so the setup is locked.</p>
        ) : (
          <SetupForm
            values={{
              artist_username: artist?.username ?? "bryce-brown",
              owner_name: owner?.full_name ?? "Rabobank",
              city: owner?.city ?? "Te Puke",
              owner_email: owner?.email ?? "",
            }}
          />
        )}
      </aside>
    </div>
  );
}
