"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { claimArtistStub } from "@/app/claim/artist/[token]/actions";

interface Props {
  token: string;
}

export function ClaimArtistButton({ token }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleClaim() {
    setError(null);
    setNeedsReview(false);
    startTransition(async () => {
      const result = await claimArtistStub(token);
      if (result.needsAdminReview) {
        setNeedsReview(true);
        setError(result.error ?? null);
        return;
      }
      if (result.error) {
        setError(result.error);
        return;
      }
      router.push("/studio/pending-confirmations");
    });
  }

  if (needsReview) {
    return (
      <div className="space-y-2 border-l-2 border-[#a45a06] bg-[#FBF4EA] px-3.5 py-3 text-sm leading-5">
        <p className="font-medium">Email mismatch: manual review needed</p>
        <p>
          {error ??
            "Your email doesn't match the one on file. Contact Patronage and we'll verify it manually."}
        </p>
        <a
          href="mailto:hello@patronage.nz?subject=Artist%20claim%20review"
          className="inline-block border-b border-foreground text-foreground"
        >
          Email Patronage
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleClaim}
        disabled={isPending}
        className="btn btn-primary h-12 px-6 disabled:opacity-60"
      >
        {isPending ? "Claiming…" : "Yes, this is me. Claim these records"}
      </button>
      {error && <p className="text-sm text-[#B42318]">{error}</p>}
    </div>
  );
}
