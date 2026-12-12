"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setSpaceAppreciation } from "@/app/partners/here-together/space/actions";
import { setHomePinboard } from "@/app/home-actions";
import { SpaceNoteCard } from "@/components/space/SpaceNoteCard";
import type { SpaceNote } from "@/lib/space-board";

interface Props {
  notes: SpaceNote[];
  appreciatedIds: string[];
  total: number;
  isAdmin: boolean;
}

export function HomePinboard({ notes, appreciatedIds, total, isAdmin }: Props) {
  const [state, setState] = useState(notes);
  const [mine, setMine] = useState(() => new Set(appreciatedIds));
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [, start] = useTransition();
  const [hidden, setHidden] = useState(false);

  const setCount = (id: string, count: number) =>
    setState((s) => s.map((x) => (x.id === id ? { ...x, appreciation_count: count } : x)));

  const toggle = (id: string) => {
    const n = state.find((x) => x.id === id);
    if (!n || pending.has(id)) return;
    const on = !mine.has(id);
    const before = n.appreciation_count;
    setMine((m) => { const c = new Set(m); if (on) c.add(id); else c.delete(id); return c; });
    setCount(id, Math.max(0, before + (on ? 1 : -1)));
    setPending((p) => new Set(p).add(id));
    start(async () => {
      const res = await setSpaceAppreciation(id, on);
      if (res.error) {
        setMine((m) => { const c = new Set(m); if (on) c.delete(id); else c.add(id); return c; });
        setCount(id, before);
      } else if (typeof res.count === "number") setCount(id, res.count);
      setPending((p) => { const c = new Set(p); c.delete(id); return c; });
    });
  };
  if (hidden) return null;

  return (
    <section className="pb">
      <div className="mx-auto max-w-[1600px] px-6 pb-24 pt-[88px] sm:px-12">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-16">
          <div>
            <p className="mb-4 flex items-baseline gap-3">
              <span className="text-[44px] leading-none tracking-[-0.03em] text-[#ED2100] sm:text-[56px]">Here Together</span>
              {isAdmin && (
                <button
                  type="button"
                  className="text-[11px] normal-case tracking-normal text-[color:var(--ink3)] underline underline-offset-2 hover:text-foreground"
                  onClick={() => start(async () => { const r = await setHomePinboard(false); if (!r.error) setHidden(true); })}
                >
                  Hide from home
                </button>
              )}
            </p>
            <p className="text-[15px] text-[color:var(--fg-muted)]">We’ve been offered a space in Auckland CBD.</p>
            <h2 className="t-display mt-1.5 text-[36px] sm:text-[52px] sm:leading-[58px]">What do you want out of a creative space?</h2>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Link href="/partners/here-together/space" className="btn btn-primary !border-[#ED2100] !bg-[#ED2100]">Leave a note</Link>
              <Link href="/partners/here-together/space" className="text-[14px] underline decoration-[color:var(--fg-subtle)] underline-offset-4 hover:decoration-foreground">
                See the whole board ({total})
              </Link>
            </div>
          </div>
          {/* The live board's own note card, so home matches /partners/here-together/space exactly. */}
          <div className="columns-1 gap-4 pt-2 sm:columns-2 xl:columns-3">
            {state.map((n) => (
              <SpaceNoteCard
                key={n.id}
                note={n}
                appreciated={mine.has(n.id)}
                pending={pending.has(n.id)}
                onAppreciate={() => toggle(n.id)}
                isAdmin={false}
                onToggleHidden={() => {}}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
