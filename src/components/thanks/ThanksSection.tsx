"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveThanks } from "@/app/thanks/actions";
import type { OwnThanks, PublicThanks, ThanksTarget } from "@/lib/thanks";
import { THANKS_KINDS } from "@/lib/thanks-kinds";
import { ThanksEditor, thanksDraftProblem, toThanksEntries, type ThanksDraft } from "./ThanksEditor";

interface Props {
  target: ThanksTarget;
  items: PublicThanks[];
  /** The artist's editable rows; null for everyone else. */
  own: OwnThanks[] | null;
  /** The thanks an emailed link points at, shown highlighted. */
  highlightId?: string | null;
  className?: string;
  /** One line of names, no groups or messages: the close of a thread on a work's page. */
  inline?: boolean;
}

const LABEL = "text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]";

/**
 * Thanks on a work or thread: everyone who helped bring it about, formally or
 * not. The artist adds people by @username or email, with an optional message.
 */
export function ThanksSection({ target, items, own, highlightId, className = "", inline = false }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ThanksDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const isOwner = own !== null;

  if (!isOwner && items.length === 0) return null;

  function open() {
    setDraft(
      (own ?? []).map((t) => ({
        key: t.id,
        id: t.id,
        profile_id: t.recipient_profile_id,
        name: t.recipient_name,
        email: null,
        message: t.message,
        kind: t.kind,
        username: t.username,
      })),
    );
    setError(null);
    setEditing(true);
  }

  async function save() {
    const problem = thanksDraftProblem(draft);
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError(null);
    const res = await saveThanks(target, toThanksEntries(draft));
    setSaving(false);
    if (res.error) { setError(res.error); return; }
    setEditing(false);
    if (res.emailed) {
      setToast(`Thanks emailed to ${res.emailed} ${res.emailed === 1 ? "person" : "people"}.`);
      setTimeout(() => setToast(null), 3000);
    }
    router.refresh();
  }

  if (!editing) {
    return (
      <section className={className} aria-label="Thanks">
        {items.length > 0 && inline && (
          <>
            <p className={LABEL}>Thanks</p>
            <p className="mt-2 text-[14px] leading-[21px]">
              {items.map((t, i) => (
                <span key={t.id} id={`thanks-${t.id}`}>
                  {i > 0 && ", "}
                  {t.recipient_username ? (
                    <Link
                      href={`/${t.recipient_username}`}
                      className={`border-b border-[#A8A29E] hover:border-foreground ${t.id === highlightId ? "bg-[color:var(--brand-sub)]" : ""}`}
                    >
                      {t.display_name}
                    </Link>
                  ) : (
                    <span className={`${t.is_anonymous ? "text-[color:var(--ink3)]" : ""} ${t.id === highlightId ? "bg-[color:var(--brand-sub)]" : ""}`}>{t.display_name}</span>
                  )}
                </span>
              ))}
            </p>
          </>
        )}
        {items.length > 0 && !inline && (
          <>
            <p className={LABEL}>Thanks</p>
            {groupThanks(items).map((g) => (
              <div key={g.key} className="mt-3">
                {g.title && <p className="mb-1 text-[12px] text-[color:var(--ink3)]">{g.title}</p>}
                <ul className="space-y-2.5">
                  {g.items.map((t) => (
                    <li
                      key={t.id}
                      id={`thanks-${t.id}`}
                      className={`text-[14px] leading-[21px] ${t.id === highlightId ? "-mx-3 border-l-2 border-[color:var(--brand)] bg-[color:var(--brand-sub)] px-3 py-2" : ""}`}
                    >
                      {t.recipient_username ? (
                        <Link href={`/${t.recipient_username}`} className="border-b border-[#A8A29E] hover:border-foreground">{t.display_name}</Link>
                      ) : (
                        <span className={t.is_anonymous ? "text-[color:var(--ink3)]" : ""}>{t.display_name}</span>
                      )}
                      {t.message && <span className="block text-[color:var(--ink2)]">{t.message}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
        {isOwner && (
          <button
            type="button"
            onClick={open}
            className="-ml-2 mt-1.5 h-7 px-2 text-[13px] text-[#8A8580] transition-colors hover:bg-[#EDEBE8] hover:text-foreground"
          >
            {items.length > 0 ? "Edit thanks" : "Thank someone who helped"}
          </button>
        )}
        {toast && <p role="status" className="mt-1 text-[13px] text-[color:var(--brand)]">{toast}</p>}
      </section>
    );
  }

  return (
    <section className={className} aria-label="Edit thanks">
      <p className={`${LABEL} mb-2`}>Thanks</p>
      <ThanksEditor draft={draft} onChange={setDraft} />

      {error && <p className="mt-2 text-[13px] text-[color:var(--red)]">{error}</p>}
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={save} disabled={saving} className="h-8 bg-foreground px-3 text-[13px] text-white disabled:opacity-40">
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => { setEditing(false); setError(null); }} className="text-[13px] text-[#8A8580] hover:text-foreground">Cancel</button>
      </div>
    </section>
  );
}
/**
 * Thanks in groups (Artists, Patrons, Partners) when the artist has filed
 * people that way. If nobody is filed, one plain list; anyone unfiled among
 * filed people comes last, under "Also".
 */
function groupThanks(items: PublicThanks[]): { key: string; title: string | null; items: PublicThanks[] }[] {
  if (!items.some((t) => t.kind)) return [{ key: "all", title: null, items }];
  const groups = THANKS_KINDS.map((k) => ({ key: k.value, title: k.group, items: items.filter((t) => t.kind === k.value) }));
  const rest = items.filter((t) => !t.kind);
  return [...groups, { key: "also", title: "Also", items: rest }].filter((g) => g.items.length > 0);
}
