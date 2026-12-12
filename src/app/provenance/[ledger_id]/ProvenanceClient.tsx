"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

const ClaimModal = dynamic(
  () => import("./ClaimModal").then(m => ({ default: m.ClaimModal })),
  { ssr: false }
);

const CertificatePdfModal = dynamic(
  () => import("@/components/provenance/CertificatePdfModal").then(m => ({ default: m.CertificatePdfModal })),
  { ssr: false }
);

interface Props {
  ledgerId: string;
  artworkId: string;
  artworkTitle: string;
  isLoggedIn: boolean;
  isArtist: boolean;
  isCurrentOwner: boolean;
  artworkIsAvailable: boolean;
  artistUsername: string;
}

export function ProvenanceClient({
  ledgerId,
  artworkId,
  artworkTitle,
  isArtist,
  isCurrentOwner,
  artworkIsAvailable,
  artistUsername,
}: Props) {
  const [showClaim, setShowClaim] = useState(false);
  const [showCert, setShowCert] = useState(false);

  const certificateUrl = `/api/provenance/certificate?artworkId=${artworkId}`;

  const SECONDARY =
    "inline-flex h-10 items-center border border-[#D6D3D1] bg-white px-3.5 text-[14px] text-[color:var(--ink2)] transition-colors hover:border-foreground hover:text-foreground";

  return (
    <>
      {/* ── Conditional actions, as one row of board buttons ── */}
      <div className="flex flex-wrap gap-2">
        {isArtist ? (
          <>
            <a href={`/dashboard?tab=provenance`} className="btn btn-primary h-10 px-4">Transfer ownership</a>
            <button type="button" onClick={() => setShowCert(true)} className={SECONDARY}>View certificate</button>
          </>
        ) : isCurrentOwner ? (
          <>
            <button type="button" onClick={() => setShowCert(true)} className={SECONDARY}>View certificate</button>
            <span className="inline-flex h-10 cursor-not-allowed items-center border border-border bg-white px-3.5 text-[14px] text-[color:var(--fg-subtle)]">
              Resell this work · coming soon
            </span>
          </>
        ) : artworkIsAvailable ? (
          <>
            <button type="button" onClick={() => setShowClaim(true)} className={SECONDARY}>I own this work</button>
            <a href={`/${artistUsername}`} className={SECONDARY}>Interested in this work?</a>
          </>
        ) : (
          <a href={`/${artistUsername}`} className={SECONDARY}>Visit artist profile</a>
        )}
      </div>
      {showClaim && (
        <ClaimModal
          artworkId={artworkId}
          artworkTitle={artworkTitle}
          onClose={() => setShowClaim(false)}
        />
      )}

      {showCert && (
        <CertificatePdfModal
          pdfUrl={certificateUrl}
          filename={`provenance-${ledgerId}.pdf`}
          onClose={() => setShowCert(false)}
        />
      )}
    </>
  );
}
