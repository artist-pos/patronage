"use client";

import { useRef, useState, useTransition } from "react";
import { appealDecline } from "@/app/dashboard/collection/appeal-actions";
import type { HolderAttributionClaim } from "@/types/database";

interface Props {
  claim: HolderAttributionClaim;
  artistName?: string;
}

/**
 * Renders the holder-facing banner for an attribution claim. Each status has
 * a distinct visual + CTA: pending shows progress, confirmed celebrates,
 * declined exposes the appeal flow, resolved/unknown sit quietly.
 */
export function ClaimStatusBanner({ claim, artistName }: Props) {
  if (claim.status === "pending") {
    return (
      <Banner tone="amber" title="Awaiting artist confirmation">
        {artistName ?? "The artist"} was asked on{" "}
        {new Date(claim.created_at).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" })}.
      </Banner>
    );
  }

  if (claim.status === "confirmed") {
    return (
      <Banner tone="ok" title="Confirmed by artist">
        {artistName ?? "The artist"} confirmed this record.
      </Banner>
    );
  }

  if (claim.status === "resolved_by_patronage") {
    return (
      <Banner tone="ok" title="Resolved by Patronage">
        Patronage has adjudicated a dispute on this record.
        {claim.decline_reason ? ` Note: ${claim.decline_reason}` : ""}
      </Banner>
    );
  }

  if (claim.status === "declined") {
    return <DeclinedSection claim={claim} />;
  }

  return null;
}

function DeclinedSection({ claim }: { claim: HolderAttributionClaim }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(!!claim.decline_appealed_at);
  const [isPending, startTransition] = useTransition();

  if (submitted) {
    return (
      <Banner tone="ok" title="Appeal submitted">
        Patronage will review your appeal and resolve the dispute. You&rsquo;ll
        get an email when there&rsquo;s an update.
      </Banner>
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const file = fileRef.current?.files?.[0];
    const form = new FormData();
    form.set("claimId", claim.id);
    form.set("message", message);
    if (file) form.set("evidence", file);
    startTransition(async () => {
      const result = await appealDecline(form);
      if (result.error) {
        setError(result.error);
        return;
      }
      setSubmitted(true);
      setShowForm(false);
    });
  }

  return (
    <Banner tone="red" title="The artist declined this record">
      <p>
        Your record has been removed from public surfaces but stays in your
        private vault. If you believe the decline is wrong (e.g.
        misattribution, estate mistake), you can appeal — Patronage will
        review.
      </p>
      {claim.decline_reason && (
        <p className="mt-1">Artist&rsquo;s note: {claim.decline_reason}</p>
      )}

      {!showForm ? (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="mt-2 border-b border-foreground text-xs text-foreground"
        >
          Appeal this decline
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <label className="block space-y-1">
            <span className="text-xs text-muted-foreground">
              Your appeal (what should Patronage consider?)
            </span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              maxLength={2000}
              required
              className="w-full border border-[#D6D3D1] bg-white px-2.5 py-2 text-sm focus:outline-none focus:border-foreground resize-none overflow-hidden"
              onInput={e => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-muted-foreground">
              Evidence (optional) — invoice, photo, gallery email, etc.
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              className="text-xs"
            />
          </label>
          {error && <p className="text-xs text-[#B42318]">{error}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isPending}
              className="btn btn-primary h-9 px-3 text-xs disabled:opacity-60"
            >
              {isPending ? "Submitting…" : "Submit appeal"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="h-9 border border-[#D6D3D1] bg-white px-3 text-xs hover:border-foreground"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </Banner>
  );
}

const TONE_STYLES: Record<"amber" | "ok" | "red", string> = {
  amber: "border-[#a45a06] bg-[#FBF4EA]",
  ok:    "border-foreground bg-[#F5F4F1]",
  red:   "border-[#B42318] bg-[#FDF3F2]",
};

function Banner({
  tone,
  title,
  children,
}: {
  tone: keyof typeof TONE_STYLES;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`border-l-2 px-3.5 py-3 text-sm leading-5 ${TONE_STYLES[tone]}`}>
      <p className="font-medium">{title}</p>
      <div className="text-xs leading-5 text-[color:var(--ink2)]">{children}</div>
    </div>
  );
}
