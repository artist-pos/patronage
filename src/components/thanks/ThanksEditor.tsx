"use client";

import { useEffect, useRef, useState } from "react";
import { Info, X } from "lucide-react";
import type { ThanksEntry } from "@/app/thanks/actions";
import { THANKS_KINDS } from "@/lib/thanks-kinds";

interface Found {
  id: string;
  username: string;
  full_name: string | null;
}

export type ThanksDraft = ThanksEntry & {
  key: string;
  username?: string | null;
};

const INPUT = "border border-[#D6D3D1] bg-white px-2.5 text-[13px] focus:border-foreground focus:outline-none";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What the server action takes. */
export const toThanksEntries = (draft: ThanksDraft[]): ThanksEntry[] =>
  draft.map(({ id, profile_id, name, email, message, kind }) => ({ id, profile_id, name, email, message, kind }));

/** Null when every row can be saved, else what to fix. */
export const thanksDraftProblem = (draft: ThanksDraft[]): string | null =>
  draft.some((d) => !d.profile_id && !d.name.trim()) ? "Add the name to show for each person thanked by email." : null;

/**
 * The Thanks rows and the add field, without Save: used on a work or thread
 * (ThanksSection adds Save and Cancel) and inside the post and work composers,
 * which save the thanks once the post exists.
 */
export function ThanksEditor({ draft, onChange }: { draft: ThanksDraft[]; onChange: (next: ThanksDraft[]) => void }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [info, setInfo] = useState(false);
  const lastMsg = useRef<HTMLInputElement | null>(null);
  const focusNew = useRef(false);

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

  function add(d: Omit<ThanksDraft, "key">) {
    focusNew.current = true;
    onChange([...draft, { ...d, key: `n${Date.now()}${draft.length}` }]);
    setQuery("");
    setFound([]);
  }

  const patch = (key: string, p: Partial<ThanksDraft>) => onChange(draft.map((d) => (d.key === key ? { ...d, ...p } : d)));

  return (
    <div>
      {draft.length > 0 && (
        <ul className="mb-3 space-y-3">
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
                    onClick={() => onChange(draft.filter((x) => x.key !== d.key))}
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
      )}

      <div className="relative">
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
    </div>
  );
}
