"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { acceptThanks, declineThanks, setThanksAnonymousByToken } from "@/app/thanks/actions";

interface Props {
  token: string;
  artistName: string;
  /** The work or project they were thanked on. */
  workTitle: string;
  message: string | null;
  /** Their name as the artist wrote it. */
  recipientName: string;
  /** They chose to be Anonymous on the work. Theirs alone to choose. */
  anonymous?: boolean;
  /** How the artist filed them; starts sign-up on that account type. */
  kind?: "artist" | "patron" | "partner" | null;
  signedIn: boolean;
  /** Already linked to the viewer's own profile. */
  isMine: boolean;
  /** The page with the token, to come back to after joining or signing in. */
  returnPath: string;
}

/**
 * Shown to someone who followed an emailed thanks. The work is visible
 * whatever they choose; accepting only adds it to their own history.
 */
export function ThanksLanding({ token, artistName, workTitle, message, recipientName, anonymous = false, kind = null, signedIn, isMine, returnPath }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<"open" | "accepted" | "later">(isMine ? "accepted" : "open");
  const [error, setError] = useState<string | null>(null);
  const [anon, setAnon] = useState(anonymous);

  // How they appear on the work: their call, with or without an account.
  const choose = (v: boolean) => {
    if (v === anon) return;
    setAnon(v);
    start(async () => {
      const res = await setThanksAnonymousByToken(token, v);
      if (res.error) { setAnon(!v); setError(res.error); return; }
      router.refresh();
    });
  };
  const next = encodeURIComponent(returnPath);

  if (state === "later") return null;

  return (
    <div className="mb-8 border border-[color:var(--brand)] bg-[color:var(--brand-sub)] px-5 py-5">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--brand)]">You&rsquo;ve been thanked</p>
      <p className="mt-1.5 text-[20px] leading-[27px]">Someone has recognised your contribution.</p>
      <p className="mt-1 text-[15px] leading-[22px] text-[color:var(--ink2)]">
        {artistName} has acknowledged you on <em className="not-italic font-medium text-foreground">{workTitle}</em>.
      </p>
      {message && (
        <>
          <p className="mt-3 max-w-[720px] border-l-2 border-[color:var(--brand)] pl-3 text-[16px] leading-[24px] text-[color:var(--ink2)]">&ldquo;{message}&rdquo;</p>
          <p className="mt-1 pl-3.5 text-[13px] text-[color:var(--ink3)]">Thanks from {artistName}</p>
        </>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-[color:var(--ink3)]">On the work</span>
        <div className="inline-flex border border-[#D6D3D1] bg-white" role="radiogroup" aria-label="How you appear on the work">
          {([false, true] as const).map((v) => (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={anon === v}
              disabled={pending}
              onClick={() => choose(v)}
              className={`h-8 px-3 text-[13px] ${anon === v ? "bg-foreground text-white" : "text-[#57534E] hover:text-foreground"}`}
            >
              {v ? "Anonymous" : recipientName}
            </button>
          ))}
        </div>
      </div>

      {state === "accepted" ? (
        <p className="mt-4 text-[14px]">
          It&rsquo;s in your Thanks. <Link href="/studio/thanks" className="underline underline-offset-[3px]">See your Thanks</Link>
        </p>
      ) : (
        <>
          <p className="mt-3 max-w-[720px] text-[14px] leading-[21px] text-[color:var(--ink2)]">
            You can add this acknowledgement to your Patronage profile, or simply leave it here.
          </p>
          {error && <p className="mt-2 text-[13px] text-[color:var(--red)]">{error}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {signedIn ? (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await acceptThanks({ token });
                    if (res.error) { setError(res.error); return; }
                    setState("accepted");
                    router.refresh();
                  })
                }
                className="btn btn-primary disabled:opacity-50"
              >
                {pending ? "Accepting…" : "Accept Thanks"}
              </button>
            ) : (
              <>
                <Link href={`/auth/signup?next=${next}${kind ? `&role=${kind}` : ""}`} className="btn btn-primary">Accept Thanks</Link>
                <Link href={`/auth/login?next=${next}`} className="btn btn-outline">I have an account</Link>
              </>
            )}
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => { await declineThanks(token); setState("later"); })}
              className="btn btn-outline"
            >
              Maybe next time
            </button>
          </div>
        </>
      )}
    </div>
  );
}
