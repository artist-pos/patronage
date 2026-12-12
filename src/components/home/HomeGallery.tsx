"use client";

import Link from "next/link";
import { useState } from "react";
import type { HomeGalleryArtist } from "@/lib/home-data";
import { PinIcon } from "@/components/ui/PinIcon";

export interface CommissionArtist {
  id: string;
  username: string;
  name: string;
  img: string | null;
  what: string | null;
  terms: string | null;
}

export function HomeGallery({ artists, commission }: { artists: HomeGalleryArtist[]; commission: CommissionArtist[] }) {
  const [tab, setTab] = useState<"buy" | "com">(artists.length ? "buy" : "com");
  const [i, setI] = useState(0);
  const n = artists.length;
  const a = artists[i];
  const lead = a?.works[0];
  const rest = a?.works.slice(1, 5) ?? [];

  return (
    <section className="mx-auto max-w-[1600px] px-6 pb-[88px] pt-24 sm:px-12">
      <div className="mb-[22px] flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="t-section-label mb-3">Gallery</p>
          <h2 className="t-display text-[36px] sm:text-[52px] sm:leading-[58px]">Buy straight from the studio.</h2>
        </div>
        <Link href="/works" className="text-[14px] underline decoration-[color:var(--fg-subtle)] underline-offset-4 hover:decoration-foreground">
          All available work →
        </Link>
      </div>

      <div className="ui-tabs mb-8 border-b border-[color:var(--border)]" role="tablist">
        {n > 0 && (
          <button type="button" role="tab" aria-selected={tab === "buy"} data-active={tab === "buy"} onClick={() => setTab("buy")}>Buy</button>
        )}
        {commission.length > 0 && (
          <button type="button" role="tab" aria-selected={tab === "com"} data-active={tab === "com"} onClick={() => setTab("com")}>Commission</button>
        )}
      </div>

      {tab === "buy" && a && lead && (
        <div key={a.id} className="animate-[fade_.5s_ease]">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
            <div>
              <Link href={lead.href} className="gw h-[360px] p-6 sm:h-[560px] sm:p-11">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={lead.img} alt={lead.title} />
              </Link>
              <div className="flex flex-wrap items-end justify-between gap-6 pt-[18px]">
                <div className="min-w-0">
                  <div className="text-[20px] leading-[26px]">{lead.title}</div>
                  {lead.meta && <div className="text-[13px] text-[color:var(--ink3)]">{lead.meta}</div>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {lead.price && <span className="mr-3.5 text-[20px]">{lead.price}</span>}
                  <Link href={lead.href} className="btn btn-primary">{lead.cta}</Link>
                  <Link href={lead.href} className="ui-sq" aria-label="Save">
                    <PinIcon />
                  </Link>
                </div>
              </div>
            </div>

            <div className="flex flex-col">
              <p className="t-section-label">Artist · {i + 1} of {n}</p>
              <Link href={`/${a.username}`} className="mt-1.5 text-[40px] leading-[44px] tracking-[-0.03em] hover:underline sm:text-[56px] sm:leading-[60px]">
                {a.name}
              </Link>
              <div className="mt-1.5 text-[13px] text-[color:var(--ink3)]">{[a.place, a.disc].filter(Boolean).join(" · ")}</div>
              {a.open && <div className="mt-1.5 text-[13px] text-[color:var(--brand)]">Open for commissions</div>}
              {rest.length > 0 && (
                <>
                  <p className="t-section-label mb-3 mt-9">{rest.length} more available</p>
                  <div className="grid grid-cols-2 gap-x-3.5 gap-y-[18px]">
                    {rest.map((w) => (
                      <Link key={w.id} href={w.href} className="gt">
                        <span className="gw h-[150px] p-3.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={w.img} alt={w.title} />
                        </span>
                        <span className="gtt mt-2 block truncate text-[14px] leading-[19px]">{w.title}</span>
                        {w.price && <span className="block text-[13px] text-[color:var(--ink3)]">{w.price}</span>}
                      </Link>
                    ))}
                  </div>
                </>
              )}
              <div className="mt-auto flex gap-2 pt-7">
                <Link href={`/${a.username}`} className="btn btn-outline">View profile</Link>
                {a.open && <Link href={`/${a.username}`} className="btn btn-outline">Commission</Link>}
                <span className="flex-1" />
                {n > 1 && (
                  <>
                    <button type="button" className="ui-sq" aria-label="Previous artist" onClick={() => setI((i - 1 + n) % n)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="m15 18-6-6 6-6" /></svg>
                    </button>
                    <button type="button" className="ui-sq" aria-label="Next artist" onClick={() => setI((i + 1) % n)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="m9 18 6-6-6-6" /></svg>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
          {n > 1 && (
            <div className="gix mt-10 hidden md:grid">
              {artists.map((x, k) => (
                <button key={x.id} type="button" className={k === i ? "on" : ""} onClick={() => setI(k)}>
                  {x.works[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={x.works[0].img} alt="" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] leading-5">{x.name}</span>
                    <span className="block text-[12px] text-[color:var(--fg-subtle)]">{x.works.length} available</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "com" && (
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <div className="mb-3 text-[22px] leading-7">Commission something new.</div>
            <ol>
              {[
                "Enquire from their profile or a work",
                "Agree a price in messages, as an offer you accept",
                "Follow it being made, update by update",
                "Pay, and it joins your collection with its record",
              ].map((s, k) => (
                <li key={s} className="grid grid-cols-[28px_1fr] border-t border-[color:var(--border)] py-2.5 last:border-b">
                  <span className="text-[13px] text-[color:var(--ink3)]">{k + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {commission.slice(0, 3).map((c) => (
              <Link key={c.id} href={`/${c.username}`} className="block border border-[color:var(--border)] bg-white">
                {c.img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.img} alt="" className="block h-[200px] w-full object-cover" />
                ) : (
                  <span className="block h-[200px] bg-[color:var(--hover)]" />
                )}
                <div className="p-3.5">
                  <div className="text-[16px]">{c.name}</div>
                  {c.what && <div className="text-[13px] text-[color:var(--ink3)]">{c.what}</div>}
                  {c.terms && <div className="mt-2 line-clamp-2 text-[13px] text-[color:var(--brand)]">{c.terms}</div>}
                  <span className="btn btn-outline mt-3 w-full">Enquire</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-12 grid grid-cols-2 gap-8 border-t border-[color:var(--border)] pt-7 md:grid-cols-4">
        <div>
          <div className="text-[28px] leading-8 tracking-[-0.02em]">90%</div>
          <div className="mt-2 font-medium">Goes to the artist</div>
          <div className="mt-1 text-[13px] text-[color:var(--ink3)]">Patronage keeps 10%.</div>
        </div>
        <div>
          <div className="flex h-8 items-center">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="1.5" aria-hidden><path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z" /><path d="m9 12 2 2 4-4" /></svg>
          </div>
          <div className="mt-2 font-medium">A record with every sale</div>
          <div className="mt-1 text-[13px] text-[color:var(--ink3)]">Certificate and provenance included.</div>
        </div>
        <div>
          <div className="flex h-8 items-center">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="1.5" aria-hidden><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
          </div>
          <div className="mt-2 font-medium">Ask before you buy</div>
          <div className="mt-1 text-[13px] text-[color:var(--ink3)]">Message the artist directly.</div>
        </div>
        <div>
          <div className="flex h-8 items-center">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="1.5" aria-hidden><rect x="3" y="6" width="18" height="13" /><path d="M3 10h18" /></svg>
          </div>
          <div className="mt-2 font-medium">Paid securely</div>
          <div className="mt-1 text-[13px] text-[color:var(--ink3)]">Checkout by Stripe.</div>
        </div>
      </div>
    </section>
  );
}
