"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

interface Props {
  /** "verify": an authenticator exists, confirm a code. "enrol": set one up. */
  mode: "verify" | "enrol";
}

/**
 * Two-step verification for admin accounts (TOTP, any authenticator app).
 * Renders in place of an admin page until the session is at aal2.
 */
export function AdminTwoStep({ mode }: Props) {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    (async () => {
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const verified = factors?.totp?.find((f) => f.status === "verified");
      if (verified) {
        if (!cancelled) setFactorId(verified.id);
        return;
      }
      if (mode !== "enrol") return;
      // Clear half-finished enrolments so a fresh one can start.
      for (const f of factors?.all ?? []) {
        if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error: enrolError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Patronage admin ${new Date().toISOString().slice(0, 10)}`,
      });
      if (cancelled) return;
      if (enrolError || !data) {
        setError("Couldn't start set-up. Reload the page to try again.");
        return;
      }
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId || busy) return;
    setBusy(true);
    setError(null);
    const { error: verifyError } = await createClient().auth.mfa.challengeAndVerify({
      factorId,
      code: code.replace(/\s+/g, ""),
    });
    setBusy(false);
    if (verifyError) {
      setError("That code didn't match. Check the time on your phone and try the newest code.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-sm flex-col justify-center gap-6 px-6">
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-widest text-stone-400">Admin</p>
        <h1 className="text-lg font-semibold">
          {qr ? "Set up two-step verification" : "Enter your two-step code"}
        </h1>
      </div>

      {qr && (
        <div className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code for your authenticator app" className="h-44 w-44 rounded-lg border border-border bg-white p-2" />
          {secret && (
            <p className="break-all font-mono text-xs text-muted-foreground">{secret}</p>
          )}
        </div>
      )}

      <form onSubmit={submit} className="space-y-3">
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="123 456"
          aria-label="Six-digit code"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-center font-mono text-lg tracking-widest focus:border-black focus:outline-none"
          autoFocus
        />
        <button
          type="submit"
          disabled={!factorId || busy || code.replace(/\s+/g, "").length !== 6}
          className="w-full rounded-lg bg-black px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          {busy ? "Checking…" : "Confirm"}
        </button>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </form>
    </div>
  );
}
