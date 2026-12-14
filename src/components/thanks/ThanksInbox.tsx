"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { acceptThanks, setMyThanks } from "@/app/thanks/actions";

export interface ReceivedThanks {
  id: string;
  giverName: string;
  giverUsername: string | null;
  workTitle: string;
  workHref: string | null;
  image: string | null;
  message: string | null;
  createdAt: string;
  /** Sent to this account's email, not linked yet. */
  pending: boolean;
  hidden: boolean;
  onProfile: boolean;
  anonymousByMe: boolean;
}

const date = (iso: string) => new Date(iso).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });
const LINK = "text-[13px] text-[#57534E] underline-offset-[3px] hover:text-foreground hover:underline disabled:opacity-50";

/** The Studio Thanks thread: received thanks, plus any waiting at this account's email. */
export function ThanksInbox({ received, pending }: { received: ReceivedThanks[]; pending: ReceivedThanks[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(received);
  const [waiting, setWaiting] = useState(pending);
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const change = (id: string, c: { hidden?: boolean; onProfile?: boolean; anonymous?: boolean }) => {
    const before = rows;
    setRows((list) => list.map((r) => (r.id === id ? { ...r, hidden: c.hidden ?? r.hidden, onProfile: c.onProfile ?? r.onProfile, anonymousByMe: c.anonymous ?? r.anonymousByMe } : r)));
    start(async () => {
      const res = await setMyThanks(id, c);
      if (res.error) { setRows(before); setError(res.error); }
    });
  };

  const accept = (id: string) =>
    start(async () => {
      const res = await acceptThanks({ id });
      if (res.error) { setError(res.error); return; }
      setWaiting((w) => w.filter((x) => x.id !== id));
      router.refresh();
    });

  const shown = rows.filter((r) => !r.hidden);
  const hidden = rows.filter((r) => r.hidden);

  const card = (t: ReceivedThanks, actions: React.ReactNode) => (
    <li key={t.id} className="grid grid-cols-[64px_minmax(0,1fr)] gap-4 border-b border-[#EFEEEC] py-5">
      {t.workHref ? (
        <Link href={t.workHref} className="block h-16 w-16 overflow-hidden bg-[#F0EEEA]">
          {t.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.image} alt="" className="h-full w-full object-cover" />
          )}
        </Link>
      ) : (
        <span className="block h-16 w-16 bg-[#F0EEEA]" />
      )}
      <div className="min-w-0">
        <p className="text-[15px] leading-[22px]">
          {t.giverUsername ? <Link href={`/${t.giverUsername}`} className="hover:underline">{t.giverName}</Link> : t.giverName}
          <span className="text-[color:var(--ink3)]"> thanked you on </span>
          {t.workHref ? <Link href={t.workHref} className="hover:underline">{t.workTitle}</Link> : t.workTitle}
        </p>
        {t.message && <p className="mt-1 text-[15px] leading-[23px] text-[color:var(--ink2)]">&ldquo;{t.message}&rdquo;</p>}
        <p className="mt-1 text-[12px] text-[color:var(--ink3)]">
          {date(t.createdAt)}
          {t.anonymousByMe && " · shown as Anonymous on the work"}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{actions}</div>
      </div>
    </li>
  );

  return (
    <div>
      {error && <p className="mb-3 text-[13px] text-[color:var(--red)]">{error}</p>}

      {waiting.length > 0 && (
        <section className="mb-10">
          <h2 className="border-b border-foreground pb-2 text-[11px] font-medium uppercase tracking-[0.12em]">Sent to your email</h2>
          <ul>
            {waiting.map((t) =>
              card(
                t,
                <button type="button" disabled={busy} onClick={() => accept(t.id)} className="btn btn-primary h-8 px-3 text-[13px]">
                  Accept Thanks
                </button>,
              ),
            )}
          </ul>
        </section>
      )}

      {shown.length === 0 && waiting.length === 0 ? (
        <p className="border border-dashed border-[#C9C4BE] px-5 py-6 text-[14px] text-[color:var(--ink3)]">
          No thanks yet. When an artist thanks you on a work or project, it appears here.
        </p>
      ) : (
        shown.length > 0 && (
          <ul>
            {shown.map((t) =>
              card(
                t,
                <>
                  <button type="button" disabled={busy} onClick={() => change(t.id, { onProfile: !t.onProfile })} className={LINK}>
                    {t.onProfile ? "Take off my profile" : "Show on my profile"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => change(t.id, { anonymous: !t.anonymousByMe })} className={LINK}>
                    {t.anonymousByMe ? "Show my name on the work" : "Be Anonymous on the work"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => change(t.id, { hidden: true })} className={LINK}>
                    Hide from my Thanks
                  </button>
                </>,
              ),
            )}
          </ul>
        )
      )}

      {hidden.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer list-none text-[13px] text-[color:var(--ink3)] hover:text-foreground">
            Hidden · {hidden.length}
          </summary>
          <ul className="mt-2">
            {hidden.map((t) =>
              card(
                t,
                <button type="button" disabled={busy} onClick={() => change(t.id, { hidden: false })} className={LINK}>
                  Show in my Thanks
                </button>,
              ),
            )}
          </ul>
        </details>
      )}
    </div>
  );
}
