"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info, X } from "lucide-react";
import { saveThanks, type ThanksEntry } from "@/app/thanks/actions";
import type { OwnThanks, PublicThanks, ThanksTarget } from "@/lib/thanks";
import { THANKS_KINDS } from "@/lib/thanks-kinds";

interface Props {
  target: ThanksTarget;
  items: PublicThanks[];
  /** The artist's editable rows; null for everyone else. */
  own: OwnThanks[] | null;
  /** The thanks an emailed link points at, shown highlighted. */
  highlightId?: string | null;
  className?: string;
}

interface Found {
  id: string;
  username: string;
  full_name: string | null;
}

type Draft = ThanksEntry & {
  key: string;
  username?: string | null;
};

const LABEL = "text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]";
const INPUT = "border border-[#D6D3D1] bg-white px-2.5 text-[13px] focus:border-foreground focus:outline-none";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Thanks on a work or thread: everyone who helped bring it about, formally or
 * not. The artist adds people by @username or email, with an optional message.
 */
export function ThanksSection({ target, items, own, highlightId, className = "" }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft[]>([]);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  const lastMsg = useRef<HTMLInputElement | null>(null);
  const focusNew = useRef(false);
  const isOwner = own !== null;

  const typed = query.trim();
  const handle = typed.replace(/^@/, "");
  const isEmail = EMAIL.test(typed);

  useEffect(() => {
    if (isEmail || handle.length < 2) return;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(handle)}`);
        const data = await res.json();
        const taken = new Set(draft.map((d) => d.profile_id).filter(Boolean));
        setFound(((data.artists ?? []) as Found[]).filter((a) => !taken.has(a.id)).slice(0, 6));
      } catch {
        setFound([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [handle, isEmail, draft]);

  useEffect(() => {
    if (focusNew.current) {
      focusNew.current = false;
      lastMsg.current?.focus();
    }
  }, [draft.length]);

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

  function add(d: Omit<Draft, "key">) {
    focusNew.current = true;
    setDraft((list) => [...list, { ...d, key: `n${Date.now()}${list.length}` }]);
    setQuery("");
    setFound([]);
  }

  const patch = (key: string, p: Partial<Draft>) => setDraft((list) => list.map((d) => (d.key === key ? { ...d, ...p } : d)));

  async function save() {
    const unnamed = draft.find((d) => !d.profile_id && !d.name.trim());
    if (unnamed) { setError("Add the name to show for each person thanked by email."); return; }
    setSaving(true);
    setError(null);
    const res = await saveThanks(
      target,
      draft.map(({ id, profile_id, name, email, message, kind }) => ({ id, profile_id, name, email, message, kind })),
    );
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
        {items.length > 0 && (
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

  // The editor: one line per person (name, how they're filed, remove), a
  // one-line message under it, and the add field. Nothing else.
  return (
    <section className={className} aria-label="Edit thanks">
      <p className={LABEL}>Thanks</p>

      <ul className="mt-2 space-y-3">
        {draft.map((d, i) => {
          const needsName = !d.id && !d.profile_id;
          return (
            <li key={d.key}>
              <div className="flex items-center gap-2">
                {needsName ? (
                  <input
                    value={d.name}
                    onChange={(e) => patch(d.key, { name: e.target.value })}
                    placeholder={d.email ? `Name for ${d.email}` : "Their name"}
                    aria-label="Name to show"
                    className={`${INPUT} h-8 min-w-0 flex-1`}
                  />
                ) : (
                  <span className="min-w-0 flex-1 truncate text-[14px]">{d.name}</span>
                )}
                <span className="flex shrink-0 items-center text-[12px]" role="radiogroup" aria-label={`Thank ${d.name || "them"} as`}>
                  {THANKS_KINDS.map((k, n) => (
                    <span key={k.value} className="flex items-center">
                      {n > 0 && <span className="px-1 text-[#D6D3D1]">·</span>}
                      <button
                        type="button"
                        role="radio"
                        aria-checked={d.kind === k.value}
                        onClick={() => patch(d.key, { kind: d.kind === k.value ? null : k.value })}
                        className={d.kind === k.value ? "text-foreground underline underline-offset-[3px]" : "text-[#A8A29E] hover:text-foreground"}
                      >
                        {k.label}
                      </button>
                    </span>
                  ))}
                  {i === 0 && (
                    <button
                      type="button"
                      onClick={() => setInfo((v) => !v)}
                      aria-expanded={info}
                      aria-label="What Artist, Patron and Partner mean"
                      className="ml-1.5 flex h-6 w-6 items-center justify-center text-[#A8A29E] hover:text-foreground"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setDraft((list) => list.filter((x) => x.key !== d.key))}
                  aria-label={`Remove ${d.name || "this person"}`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center text-[#A8A29E] hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {i === 0 && info && (
                <ul className="mt-1.5 space-y-0.5 text-[12px] leading-[17px] text-[color:var(--ink3)]">
                  {THANKS_KINDS.map((k) => (
                    <li key={k.value}><span className="text-foreground">{k.label}</span> · {k.line.toLowerCase()}</li>
                  ))}
                </ul>
              )}
              <input
                ref={i === draft.length - 1 ? lastMsg : undefined}
                value={d.message ?? ""}
                onChange={(e) => patch(d.key, { message: e.target.value })}
                maxLength={500}
                placeholder="Message (optional)"
                aria-label={`Message for ${d.name || "them"}`}
                className="mt-1 h-7 w-full border-0 border-b border-[#E7E5E4] bg-transparent px-0 text-[13px] focus:border-foreground focus:outline-none"
              />
            </li>
          );
        })}
      </ul>

      <div className="relative mt-3">
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); if (e.target.value.trim().length < 2) setFound([]); }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && typed) {
              e.preventDefault();
              if (isEmail) add({ profile_id: null, name: "", email: typed.toLowerCase(), message: null });
            }
          }}
          placeholder="@username or email"
          aria-label="Add someone by @username or email"
          className={`${INPUT} h-8 w-full`}
        />
        {typed.length >= 2 && (
          <div className="absolute left-0 right-0 top-full z-30 mt-px max-h-64 overflow-y-auto border border-foreground bg-white">
            {isEmail ? (
              <button
                type="button"
                onClick={() => add({ profile_id: null, name: "", email: typed.toLowerCase(), message: null })}
                className="block w-full px-3 py-2 text-left text-[13px] hover:bg-[#F5F4F1]"
              >
                Thank {typed}
              </button>
            ) : (
              <>
                {found.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => add({ profile_id: a.id, name: a.full_name ?? a.username, email: null, message: null, username: a.username })}
                    className="block w-full px-3 py-2 text-left text-[13px] hover:bg-[#F5F4F1]"
                  >
                    {a.full_name ?? a.username} <span className="text-[color:var(--ink3)]">@{a.username}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => add({ profile_id: null, name: handle, email: null, message: null })}
                  className="block w-full border-t border-[#EFEEEC] px-3 py-2 text-left text-[13px] hover:bg-[#F5F4F1]"
                >
                  Thank &ldquo;{handle}&rdquo; by name
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {error && <p className="mt-2 text-[13px] text-[color:var(--red)]">{error}</p>}
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={save} disabled={saving} className="h-8 bg-foreground px-3 text-[13px] text-white disabled:opacity-40">
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => { setEditing(false); setQuery(""); setFound([]); setError(null); }} className="text-[13px] text-[#8A8580] hover:text-foreground">Cancel</button>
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
