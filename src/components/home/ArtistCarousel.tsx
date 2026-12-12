"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export interface CarouselArtist {
  id: string;
  username: string;
  name: string;
  place: string | null;
  disc: string | null;
  line: string | null;
  img: string | null;
  avatar: string | null;
  open: boolean;
  spotlight: boolean;
}

const SLIDE_MS = 7000;

export function ArtistCarousel({ artists, heading }: { artists: CarouselArtist[]; heading: string }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const n = artists.length;

  useEffect(() => {
    if (!playing || n < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setI((v) => (v + 1) % n), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, playing, n]);

  if (n === 0) return null;
  const cur = artists[i];
  const upNext = [1, 2, 3].map((k) => artists[(i + k) % n]).filter((a, k, all) => a.id !== cur.id && all.findIndex((b) => b.id === a.id) === k);
  const go = (k: number) => setI(((k % n) + n) % n);
  const meta = [cur.place, cur.disc].filter(Boolean).join(" · ");

  return (
    <section className="bg-white">
      <div className="mx-auto max-w-[1600px] px-6 py-20 sm:px-12 lg:py-24">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="t-section-label mb-3">Artists on Patronage</p>
            <h2 className="t-display text-[36px] sm:text-[52px] sm:leading-[58px]">{heading}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="ui-sq" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying((p) => !p)}>
              {playing ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M7 4v16l13-8z" /></svg>
              )}
            </button>
            <button type="button" className="ui-sq" aria-label="Previous artist" onClick={() => go(i - 1)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="m15 18-6-6 6-6" /></svg>
            </button>
            <button type="button" className="ui-sq" aria-label="Next artist" onClick={() => go(i + 1)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="m9 18 6-6-6-6" /></svg>
            </button>
            <Link href="/artists" className="ml-4 text-[13px] text-foreground hover:underline underline-offset-4">All artists</Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] lg:gap-20">
          <div>
            <Link key={cur.id} href={`/${cur.username}`} className="block animate-[fade_.5s_ease]" aria-roledescription="slide" aria-label={`${i + 1} of ${n}`}>
              <div className="relative bg-[color:var(--hover)]">
                {cur.img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cur.img} alt={`Work by ${cur.name}`} className="block h-[300px] w-full object-cover sm:h-[440px]" />
                ) : (
                  <div className="h-[300px] sm:h-[440px]" />
                )}
                {cur.spotlight && <span className="absolute left-4 top-4 bg-white px-2.5 py-1 text-[12px]">Spotlight</span>}
              </div>
              <div className="flex items-start gap-[18px] pt-5">
                {cur.avatar && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cur.avatar} alt="" className="h-16 w-16 shrink-0 object-cover" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[24px] leading-[30px]">{cur.name}</div>
                  {meta && <div className="text-[13px] text-[color:var(--ink3)]">{meta}</div>}
                  {cur.line && <p className="mt-2 line-clamp-2 max-w-[520px] text-[color:var(--ink2)]">{cur.line}</p>}
                </div>
                <span className="btn btn-outline hidden shrink-0 sm:inline-flex">View profile</span>
              </div>
            </Link>
            <div className="mt-[22px] flex items-center gap-4">
              <div className={`seg6 ${playing ? "" : "paused"}`}>
                {artists.map((a, k) => (
                  <button key={a.id} type="button" className={k === i ? "on" : k < i ? "done" : ""} aria-label={`Show ${a.name}`} onClick={() => go(k)}>
                    <i key={k === i ? `on-${i}` : "off"} />
                  </button>
                ))}
              </div>
              <span className="text-[12px] tabular-nums text-[color:var(--ink3)]">{i + 1} of {n}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="text-[13px] text-[color:var(--ink3)]">Up next</div>
            {upNext.map((a) => (
              <button key={a.id} type="button" className="nx" onClick={() => go(artists.indexOf(a))}>
                {a.img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.img} alt="" />
                ) : (
                  <span className="block h-[120px] w-[120px] bg-[color:var(--hover)]" />
                )}
                <span className="min-w-0">
                  <span className="block text-[18px] leading-6">{a.name}</span>
                  {a.place && <span className="block text-[13px] text-[color:var(--ink3)]">{a.place}</span>}
                  {a.disc && <span className="block text-[13px] text-[color:var(--ink3)]">{a.disc}</span>}
                  {a.open && <span className="mt-1.5 block text-[13px] text-[color:var(--brand)]">Open for commissions</span>}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
