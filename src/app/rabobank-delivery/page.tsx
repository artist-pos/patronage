import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDeliveryForArtist, workQrUrl } from "@/lib/rabobank/delivery";
import { DeliveryEditor } from "./DeliveryEditor";
import type { ThanksKind } from "@/lib/thanks-kinds";
import { getOwnThanks } from "@/lib/thanks";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Deliver the work", robots: { index: false, follow: false } };

const WRAP = "mx-auto max-w-[1600px] px-6 sm:px-12";

export default async function RabobankDeliveryPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  const { user } = await getServerUser();
  if (!user) redirect("/auth/login?next=/rabobank-delivery");

  const d = await getDeliveryForArtist(user.id);
  if (!d) {
    return (
      <div className={`${WRAP} py-24`}>
        <h1 className="t-display text-[36px]">Nothing to deliver here.</h1>
        <p className="t-body mt-3 max-w-[520px] text-[color:var(--fg-muted)]">
          This page is for the artist delivering a commissioned work. If that&rsquo;s you, check you&rsquo;re signed in to your own account.
        </p>
      </div>
    );
  }

  const admin = createAdminClient();
  const [{ data: owner }, { data: me }] = await Promise.all([
    admin.from("profiles").select("username, full_name").eq("id", d.owner_profile_id).maybeSingle(),
    admin.from("profiles").select("username").eq("id", user.id).maybeSingle(),
  ]);
  const ownerName = owner?.full_name ?? "the client";
  // Blake arranged the commission, so the thread thanks @blakeaitken unless the artist removes him.
  const { data: pat } = await admin.from("profiles").select("id, username, full_name, role").eq("username", "blakeaitken").maybeSingle();
  // Filed under their own account type, as Thanks does for anyone picked by @username.
  const kindOf = (role: string | null): ThanksKind | null =>
    role === "patron" ? "patron" : role === "partner" ? "partner" : role === "artist" || role === "owner" ? "artist" : null;
  const defaultThanks = pat && pat.id !== user.id
    ? [{ profile_id: pat.id as string, name: (pat.full_name ?? pat.username) as string, username: pat.username as string, kind: kindOf(pat.role as string | null) }]
    : [];

  if (d.status === "submitted" && d.ledger_id && d.project_id && edit === "1") {
    const own = await getOwnThanks({ projectId: d.project_id });
    return (
      <DeliveryEditor
        mode="edit"
        profileId={user.id}
        ownerName={ownerName}
        initialWork={d.work}
        initialItems={d.items}
        initialThreadTitle={d.thread_title}
        deliveryId={d.id}
        defaultThanks={[]}
        initialThanks={own.map((t) => ({
          key: t.id,
          id: t.id,
          profile_id: t.recipient_profile_id,
          name: t.recipient_name,
          email: null,
          message: t.message,
          kind: t.kind,
          username: t.username,
        }))}
      />
    );
  }

  if (d.status === "submitted" && d.ledger_id) {
    const [{ data: art }, { data: proj }] = await Promise.all([
      d.artwork_id ? admin.from("artworks").select("slug").eq("id", d.artwork_id).maybeSingle() : Promise.resolve({ data: null }),
      d.project_id ? admin.from("projects").select("slug").eq("id", d.project_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const link = "underline decoration-[color:var(--fg-subtle)] underline-offset-4 transition-colors hover:decoration-foreground";
    return (
      <div className={`${WRAP} py-20`}>
        <p className="t-section-label mb-4">Delivered</p>
        <h1 className="t-display max-w-[760px] text-[40px] sm:text-[52px]">{d.work.title} is in {ownerName}&rsquo;s collection.</h1>
        <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4 text-[15px]">
            <p className="text-[color:var(--fg-muted)]">Everything is live:</p>
            <ul className="space-y-2.5">
              {me?.username && d.artwork_id && <li><Link href={`/${me.username}/works/${art?.slug ?? d.artwork_id}`} className={link}>The work on your page</Link></li>}
              {d.project_id && <li><Link href={`/threads/${proj?.slug ?? d.project_id}`} className={link}>The process thread</Link></li>}
              <li><Link href={`/provenance/${d.ledger_id}`} className={link}>The provenance record</Link></li>
              {owner?.username && <li><Link href={`/${owner.username}`} className={link}>{ownerName}&rsquo;s collection</Link></li>}
            </ul>
            <Link href="/rabobank-delivery?edit=1" className="btn btn-outline mt-4 inline-flex">Edit</Link>
          </div>
          <div className="border border-border bg-white p-6">
            <p className="t-section-label mb-3">For the back of the work</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/rabobank-delivery/qr" alt="QR code linking to the work's page" width={240} height={240} className="h-60 w-60" />
            <p className="mt-3 break-all text-[12px] text-[color:var(--fg-muted)]">{workQrUrl(d.ledger_id)}</p>
            <a href="/rabobank-delivery/qr" download className="btn btn-primary mt-5 inline-flex">Download QR code</a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <DeliveryEditor
      profileId={user.id}
      ownerName={ownerName}
      initialWork={d.work}
      initialItems={d.items}
      initialThreadTitle={d.thread_title}
      deliveryId={d.id}
      defaultThanks={defaultThanks}
    />
  );
}
