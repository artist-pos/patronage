"use client";

import { useEffect, useRef, useState } from "react";
import type { OpenCallAnimMedia } from "@/lib/open-call-anim-media";
import "./open-call-animation.css";

// One round of an open call, played once: the opportunity, applying from a
// profile, the board, review, staged results, delivery and the report. The
// stage is a fixed 1246×540 composition scaled to its container. It waits
// until it's on screen, and Restart replays it from the start.

const STAGE_W = 1246;
const STAGE_H = 540;

const STEPS = ["Opportunity", "Apply", "Applications", "Review", "Notify", "Deliver", "Report"];

const APPLICANTS: [string, string, string, string][] = [
  ["qdcK", "Blake Aitken", "Visual art, craft · Hamilton", "#0a0a0a"],
  ["qdcA", "Artist A", "Painting · Kirikiriroa", ""],
  ["qdcB", "Artist B", "Illustration · Tāmaki Makaurau", ""],
  ["qdcD", "Artist D", "Painting · Te Awamutu", ""],
  ["qdcE", "Artist E", "Design · Kirikiriroa", ""],
  ["qdcF", "Artist F", "Printmaking · Ōtautahi", ""],
];

const FILES = [
  "Final design · PDF",
  "Print-ready artwork for the box template · TIFF",
  "Signed agreement · PDF",
];

const THREAD_HEIGHTS = [350, 350, 280];

function Cursor({ id, className }: { id: string; className: string }) {
  return (
    <svg id={id} className={className} viewBox="0 0 18 18" aria-hidden="true">
      <path
        d="M2 1.5v13l3.6-3.3 2.4 5.3 2.3-1-2.4-5.2H13z"
        fill="#0a0a0a"
        stroke="#fff"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" style={{ flex: "none" }}>
      <path d="M14 3H6v18h12V7z" />
      <path d="M14 3v4h4" />
    </svg>
  );
}

function Stage({ media }: { media: OpenCallAnimMedia }) {
  const works = Array.from({ length: 6 }, (_, i) => media.works[i]);
  const thread = media.thread.slice(0, 3);
  return (
    <div className="qd">
      {/* 00 The opportunity, as an artist finds it */}
      <div id="qdop" className="qdop">
        <div className="im">
          <svg viewBox="0 0 200 240" aria-hidden="true">
            <rect x="40" y="30" width="120" height="190" fill="#fff" stroke="#A8A29E" />
            <rect x="52" y="44" width="96" height="70" fill="none" stroke="#D6D3D1" strokeDasharray="4 3" />
            <path d="M52 134h96M52 150h96M52 166h60" stroke="#D6D3D1" />
            <path d="M20 220h160" stroke="#A8A29E" />
          </svg>
        </div>
        <div style={{ position: "relative" }}>
          <span className="ty">Open call · Cambridge, Waikato</span>
          <h5>Peake Mews utility box</h5>
          <div className="org">
            <i />
            Bridge Housing Charitable Trust
          </div>
          <dl>
            <dt>Artist fee</dt>
            <dd>$3,000, all inclusive</dd>
            <dt>The surface</dt>
            <dd>An 11 m² utility box, with a template</dd>
            <dt>For</dt>
            <dd>The residents and children of Peake Mews</dd>
            <dt>Apply with</dt>
            <dd>Your profile, CV and three works</dd>
          </dl>
        </div>
        <div className="ab">
          Apply on Patronage<em id="qdab">Opening…</em>
        </div>
        <div className="sv">Save</div>
      </div>
      <Cursor id="qdoc" className="qdoc" />

      <div id="qdal" className="e" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        <div className="qdbar">
          <div className="qdtt">
            <span>
              <b>Peake Mews utility box</b>{" "}
              <span className="m">· Bridge Housing Charitable Trust · Open call</span>
            </span>
            <span className="ill">Illustrative applicants</span>
          </div>
          <div className="qdtabs">
            {["Applications", "Messages", "Files", "Reports"].map((t, i) => (
              <span key={t}>
                {t}
                <em id={`qdt${i}`}>
                  {t}
                  <i />
                </em>
              </span>
            ))}
          </div>
        </div>

        {["New", "Shortlisted", "Selected", "Not selected"].map((c, i) => (
          <div key={c} id={`qdk${i}`} className="e qdcol">
            {c}
          </div>
        ))}
        {APPLICANTS.map(([id, name, meta, border]) => (
          <div key={id} id={id} className="e qdcd" style={border ? { borderColor: border } : undefined}>
            {name}
            <small>{meta}</small>
            <u>Profile · CV · Work</u>
          </div>
        ))}

        {/* 01 Applying from a profile */}
        <div id="qdap" className="qdap">
          <div className="a" style={{ top: 30 }}>
            <span className="m" style={{ fontSize: 12 }}>
              Apply · Bridge Housing Charitable Trust
            </span>
            <h5>Peake Mews utility box</h5>
          </div>
          <div className="a" style={{ top: 78, fontSize: 13.5 }}>
            Blake Aitken{" "}
            <span style={{ color: "#78716C", fontSize: 12.5 }}>· Hamilton, NZ · Visual art, craft</span>
            <div style={{ color: "#78716C", fontSize: 12, marginTop: 2 }}>Profile and CV attached</div>
          </div>
          <div className="a" style={{ top: 128, fontSize: 12, color: "#57534E" }}>
            Choose works from your profile
          </div>
          {works.map((w, i) => (
            <div key={i} id={`qdw${i}`} className="qdwk" style={{ left: 40 + i * 196, top: 156 }}>
              {w && <img src={w.src} alt={w.alt} loading="lazy" />}
              {i < 3 && (
                <b id={`qdx${i}`}>
                  <span>{i + 1}</span>
                </b>
              )}
            </div>
          ))}
          <div id="qdsa" className="qdsbt" style={{ background: "#1F5B52", color: "#fff" }}>
            Submit application
          </div>
          <div id="qdsb" className="qdsbt" style={{ border: "1px solid #0a0a0a", background: "#fff" }}>
            Submitted ✓
          </div>
        </div>

        {/* 04–06 Results, files, report */}
        <div id="qdpn" className="qdpn">
          <div id="qdlm" className="qdly">
            <div className="k">Results, staged</div>
            <div id="qdm1" className="qdmsg">
              <div className="m">To Blake Aitken · Selected</div>
              Kia ora Blake, we&rsquo;d love you to paint the box at Peake Mews.
              <i />
              <i style={{ width: "65%" }} />
            </div>
            <div id="qdm2" className="qdmsg">
              <div className="m">To 5 artists · Not selected</div>
              Thank you for applying for the Peake Mews utility box.
              <i />
              <i style={{ width: "50%" }} />
            </div>
            <div className="qdft">Nothing reaches applicants until you press Send results.</div>
            <div id="qdb1" className="qdbt g">
              Send results
            </div>
            <div id="qdb2" className="qdbt o">
              Results sent ✓
            </div>
          </div>
          <div id="qdlf" className="qdly">
            <div className="k">From Blake Aitken</div>
            {FILES.map((f, i) => (
              <div key={f} id={`qdf${i}`} className="qdfl">
                <FileIcon />
                <span>{f}</span>
                <span className="m">Download</span>
              </div>
            ))}
          </div>
          <div id="qdlr" className="qdly">
            <div className="qdrp">
              <div>
                <div className="k">Studio thread</div>
                <div className="qdtv">
                  <div id="qdti">
                    {thread.map((p, i) => (
                      <div key={i} className="qdpo">
                        <img src={p.src} alt={p.title} loading="lazy" style={{ height: THREAD_HEIGHTS[i] }} />
                        <div>
                          {p.title}
                          <span>{p.date}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <div className="k">Follow-ups</div>
                <div id="qdu0" className="qdfu">
                  Six months
                </div>
                <div id="qdu1" className="qdfu">
                  Twelve months
                </div>
              </div>
            </div>
            <div className="qdbt o">Export</div>
          </div>
        </div>
        <Cursor id="qdcu" className="e qdcu" />
      </div>
    </div>
  );
}

interface Props {
  media: OpenCallAnimMedia;
}

export function OpenCallAnimation({ media }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [run, setRun] = useState(0);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / STAGE_W));
    ro.observe(el);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPlaying(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const restart = () => {
    setRun((r) => r + 1);
    setPlaying(true);
  };

  return (
    <div>
      {/* Mobile: the stage is too small to read, so the steps stand on their own. */}
      <ol className="grid grid-cols-1 border-t border-border sm:hidden">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-baseline gap-3 border-b border-border py-3">
            <span className="text-xs text-[color:var(--fg-subtle)]">{String(i).padStart(2, "0")}</span>
            <span className="text-[15px] tracking-[-0.01em]">{s}</span>
          </li>
        ))}
      </ol>

      <div className="hidden sm:block">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={restart}
            className="inline-flex h-9 items-center gap-1.5 border border-foreground px-3 text-[13px] font-medium transition-colors hover:bg-foreground/5"
          >
            <span aria-hidden>↻</span> Restart
          </button>
        </div>
        <div
          className="qdw"
          role="img"
          aria-label="One round of an open call on Patronage: the opportunity is listed, an artist applies from their profile, the panel shortlists and selects, results are sent, the artist delivers files, and the report brings in the artist's studio thread"
        >
          <div ref={boxRef} style={{ height: scale ? STAGE_H * scale : undefined, overflow: "hidden" }}>
            <div
              key={run}
              className={playing ? "qd-run" : "qd-wait"}
              style={{ width: STAGE_W, transform: `scale(${scale || 1})`, transformOrigin: "0 0", visibility: scale ? "visible" : "hidden" }}
            >
              <Stage media={media} />
            </div>
          </div>
        </div>
        <div key={`g${run}`} className={`qdg ${playing ? "qd-run" : "qd-wait"}`} aria-hidden="true">
          {STEPS.map((s, i) => {
            const id = i === 0 ? "qdgO" : `qdg${i - 1}`;
            const n = String(i).padStart(2, "0");
            return (
              <span key={s}>
                <small>{n}</small>
                {s}
                <em id={id}>
                  <small>{n}</small>
                  {s}
                </em>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
