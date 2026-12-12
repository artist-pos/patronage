import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ClaimArtistButton } from "@/components/claim/ClaimArtistButton";
import type { Metadata } from "next";
import { CLAIM_LAB, CLAIM_PRIMARY, CLAIM_SECONDARY, ClaimNotice, ClaimQuestions, ClaimShell } from "@/components/claim/ClaimLayout";

interface Props {
  params: Promise<{ token: string }>;
}

export const metadata: Metadata = {
  title: "Claim your artist record",
};

export default async function ArtistClaimPage({ params }: Props) {
  const { token } = await params;
  const admin = createAdminClient();

  const { data: stub } = await admin
    .from("pending_artists")
    .select("id, name, email, claim_invite_email, claimed_by_profile_id")
    .eq("claim_token", token)
    .maybeSingle();

  if (!stub) notFound();

  // Pull the works currently attributed to this stub so the artist sees what
  // they'd be claiming before they confirm.
  const { data: artworks } = await admin
    .from("artworks")
    .select("id, title, url, year")
    .eq("attributed_pending_artist_id", stub.id);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const works = artworks ?? [];

  if (stub.claimed_by_profile_id) {
    return (
      <ClaimNotice label="Already claimed" link={{ href: "/", label: "Go to Patronage" }}>
        This claim has already been resolved.
      </ClaimNotice>
    );
  }

  return (
    <ClaimShell
      eyebrow="Claim invitation"
      title={`${stub.name}, are you on Patronage?`}
      intro={
        <p>
          A collector has registered {works.length} work{works.length === 1 ? "" : "s"} attributed to you. If this is
          you, claim your records to review and confirm or decline each one.
        </p>
      }
      asideWidth={420}
      aside={
        works.length > 0 ? (
          <div>
            <div className={`${CLAIM_LAB} mb-2.5`}>Works pending your review</div>
            <div className={works.length > 1 ? "grid grid-cols-2 gap-3" : ""}>
              {works.map((art) => (
                <div key={art.id}>
                  <div className={`flex items-center justify-center bg-[#F0EEEA] p-5 ${works.length > 1 ? "h-[180px]" : "h-[320px]"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={art.url} alt={art.title ?? ""} className="block max-h-full max-w-full" />
                  </div>
                  <div className="mt-2.5 truncate text-[15px]">{art.title ?? "Untitled"}</div>
                  <div className="text-[13px] text-[color:var(--ink3)]">
                    {[art.year, "registered by its holder"].filter(Boolean).join(" · ")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null
      }
    >
      {!user ? (
        <>
          <div className="mt-6 border-l-2 border-foreground py-1 pl-4">
            <div className="text-[15px]">Sign in or create an account first</div>
            <div className="mt-1 text-[13px] text-[color:var(--ink3)]">
              We need to verify your email matches the one this invitation was sent to.
            </div>
          </div>
          <div className="mt-[18px] flex flex-wrap gap-2">
            <Link href={`/auth/signup?next=/claim/artist/${token}`} className={CLAIM_PRIMARY}>Create account</Link>
            <Link href={`/auth/login?next=/claim/artist/${token}`} className={CLAIM_SECONDARY}>Sign in</Link>
          </div>
        </>
      ) : (
        <div className="mt-6">
          <ClaimArtistButton token={token} />
        </div>
      )}
      <ClaimQuestions />
    </ClaimShell>
  );
}