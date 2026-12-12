"use client";

import { useState } from "react";

export interface StageArtist {
  name: string;
  username: string;
  place: string | null;
  disc: string | null;
  banner: string | null;
  avatar: string | null;
  open: boolean;
  works: { img: string; title: string; meta: string | null; price: string | null }[];
}

export interface StageOpp {
  id: string;
  title: string;
  org: string;
  amount: string | null;
  left: string;
  urgent: boolean;
  img: string | null;
}

const PIN = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#737373" strokeWidth="1.4" strokeLinejoin="miter" aria-label="Save">
    <path d="M4.5 1.5h7M8 10v4.5" />
    <path d="M6 1.5h4v4.5l2.5 4h-9L6 6z" />
  </svg>
);

export function HowItWorks({ artist, opps, oppCount }: { artist: StageArtist | null; opps: StageOpp[]; oppCount: number }) {
  const [step, setStep] = useState(0);
  const handle = artist ? `patronage.nz/${artist.username}` : "patronage.nz/yourname";
  const first = artist?.name.split(" ")[0] ?? "the artist";
  const w = artist?.works ?? [];
  const lead = w[0];

  const S: [string, string, string, string][] = [
    ["Build your profile", "Work, CV, exhibitions and press under one address. It is your portfolio, your résumé and, if you want one, your storefront.", handle, "Artist profile"],
    ["Document the work", "Post studio updates as you go. Group them into a project thread so a commission or a show can be followed from concept to complete.", "patronage.nz/projects/…", "Project thread with notes"],
    ["Find opportunities", `${oppCount} open now from more than fifty sources, checked weekly. Save them, get reminded before they close, and see what’s open in your disciplines.`, "patronage.nz/opportunities", "Opportunities, For you"],
    ["Send it with any application", "Paste your link into any application. Your work, CV and press, one click away.", "any organisation’s application form", "Your profile, sent with an application"],
    ["Apply here (coming soon)", "Your profile fills the application; you write the answers.", "patronage.nz/opportunities/…/apply", "Applying on Patronage, coming soon"],
    ["Take commissions", "Open your profile for commissions and say how you work. Enquiries arrive as messages, with the work they refer to.", "patronage.nz/messages", "Messages, commission enquiry"],
    ["Sell and be supported", "Buy, offer or enquire on available work. Every sale records provenance. Supporters can also back a practice directly.", lead ? `${handle}/works/…` : "patronage.nz/…/works/…", "Artwork page"],
  ];

  const img = (src: string | undefined | null, cls: string) =>
    src ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className={cls} />
    ) : (
      <span className={`block bg-[color:var(--hover)] ${cls}`} />
    );

  const metaLine = [artist?.place, artist?.disc].filter(Boolean).join(" · ");

  return (
    <section id="how-it-works" className="scroll-mt-16 bg-[#EFEEEC]">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 items-start gap-12 px-6 py-24 sm:px-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-[72px]">
        <div>
          <p className="t-section-label mb-3">How it works</p>
          <h2 className="t-display mb-3.5 text-[36px] sm:text-[52px] sm:leading-[58px]">One profile. Many opportunities.</h2>
          <p className="mb-6 max-w-[400px] text-[color:var(--fg-muted)]">
            Your profile holds the material you repeatedly need, so each application starts from what you’ve already built.
          </p>
          {S.map((s, k) => (
            <button key={s[0]} type="button" className={`step ${k === step ? "on" : ""}`} aria-pressed={k === step} onClick={() => setStep(k)}>
              <span className="t"><span className="n">{k + 1}</span>{s[0]}</span>
              <span className="d">{s[1]}</span>
            </button>
          ))}
        </div>

        <div className="hidden lg:sticky lg:top-24 lg:block">
          <div className="win h-[560px]">
            <div className="bar"><i /><i /><i /><span className="ml-2.5 truncate">{S[step][2]}</span></div>

            {step === 0 && (
              <div className="relative">
                {img(artist?.banner, "block h-[230px] w-full object-cover object-top")}
                <div className="absolute inset-x-0 top-0 h-[230px] bg-gradient-to-b from-transparent from-40% to-black/55" />
                <div className="absolute left-[22px] top-[150px] flex items-end gap-3.5 text-white">
                  {img(artist?.avatar, "h-16 w-16 border-2 border-white object-cover")}
                  <div>
                    <div className="text-[28px] leading-8">{artist?.name ?? "Your name"}</div>
                    <div className="text-[12px] opacity-85">{[metaLine, artist?.open ? "Open for commissions" : null].filter(Boolean).join(" · ")}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 border-b border-[#F0EFED] px-[22px] py-3">
                  <span className="ml-auto inline-flex h-7 items-center bg-[color:var(--brand)] px-3 text-[12px] text-white">Follow</span>
                  <span className="inline-flex h-7 items-center border border-[color:var(--border-mid)] px-3 text-[12px]">Message</span>
                  <span className="inline-flex h-7 items-center border border-[color:var(--border-mid)] px-3 text-[12px]">Support {first}</span>
                </div>
                <div className="flex h-[158px] gap-1.5 overflow-hidden px-[22px] py-3.5">
                  {w.slice(0, 5).map((x) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={x.img} src={x.img} alt="" className="h-[130px] w-auto" />
                  ))}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="grid h-[530px] grid-cols-[1.1fr_1fr]">
                {img(w[1]?.img ?? lead?.img, "h-[530px] w-full object-cover")}
                <div className="overflow-hidden px-[22px] py-5">
                  <div className="text-[13px] text-[color:var(--ink3)]">Project thread · Commission</div>
                  <div className="mb-3.5 mt-1 text-[19px] leading-[25px]">From first sketch to finished work</div>
                  <div className="flex flex-col gap-3.5 border-l border-[color:var(--border)] pl-3.5 text-[13px]">
                    <div><div className="text-[color:var(--ink3)]">Concept</div>Reference photos and first sketch agreed with the client.</div>
                    <div><div className="text-[color:var(--ink3)]">Update</div>Underpainting done, colour blocking next.</div>
                    <div><div className="text-[color:var(--brand)]">Update · this post</div>Good progress this week.</div>
                    <div><div className="text-[color:var(--ink3)]">Complete</div><span className="text-[color:var(--fg-subtle)]">Not yet posted</span></div>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="px-[22px] py-[18px]">
                <div className="mb-2.5 flex flex-wrap gap-2">
                  {["Grant", "Residency", "Open call", "Closing this month"].map((t) => (
                    <span key={t} className="tag">{t}</span>
                  ))}
                </div>
                {opps.slice(0, 6).map((o) => (
                  <div key={o.id} className="grid grid-cols-[44px_minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-[#F0EFED] py-2.5">
                    <span className="flex h-11 w-11 items-center justify-center bg-[#F0EFEC]">
                      {o.img && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={o.img} alt="" className="max-h-full max-w-full object-contain" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px]">{o.title}</span>
                      <span className="block truncate text-[13px] text-[color:var(--ink3)]">{[o.org, o.amount].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={`text-[13px] ${o.urgent ? "text-[color:var(--red)]" : "text-[color:var(--amber)]"}`}>{o.left}</span>
                    {PIN}
                  </div>
                ))}
              </div>
            )}

            {step === 3 && (
              <div className="grid h-[530px] grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <div className="border-r border-[#F0EFED] px-6 py-5 text-[13px]">
                  <div className="mb-4 mt-0.5 text-[18px]">Apply</div>
                  <div className="text-[12px] text-[color:var(--ink3)]">Name</div>
                  <div className="mb-3 mt-0.5 border border-[color:var(--border)] px-2.5 py-[7px]">{artist?.name ?? "Your name"}</div>
                  <div className="text-[12px] text-[color:var(--ink3)]">Website or portfolio</div>
                  <div className="mb-3 mt-0.5 flex justify-between border-2 border-[color:var(--brand)] px-2.5 py-1.5">
                    <span className="truncate">{handle}</span><span className="text-[color:var(--brand)]">✓ pasted</span>
                  </div>
                  <div className="text-[12px] text-[color:var(--ink3)]">CV</div>
                  <div className="mb-3 mt-0.5 border border-dashed border-[color:var(--border-mid)] px-2.5 py-[7px] text-[color:var(--fg-muted)]">See portfolio link</div>
                  <div className="text-[12px] text-[color:var(--ink3)]">Images of recent work</div>
                  <div className="mb-3 mt-0.5 border border-dashed border-[color:var(--border-mid)] px-2.5 py-[7px] text-[color:var(--fg-muted)]">See portfolio link</div>
                  <div className="text-[12px] text-[color:var(--ink3)]">Why this residency?</div>
                  <div className="mt-0.5 h-[62px] border border-[color:var(--border)]" />
                </div>
                <div className="bg-[color:var(--well)] p-5">
                  <div className="mb-2 text-[13px] text-[color:var(--ink3)]">What the reviewer opens</div>
                  <div className="border border-[color:var(--border)] bg-white">
                    {img(artist?.banner, "block h-[110px] w-full object-cover object-top")}
                    <div className="p-3">
                      <div className="text-[16px]">{artist?.name ?? "Your name"}</div>
                      <div className="text-[13px] text-[color:var(--ink3)]">{metaLine}</div>
                      <div className="my-2.5 flex gap-1">
                        {w.slice(0, 3).map((x) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={x.img} src={x.img} alt="" className="h-14 w-auto" />
                        ))}
                      </div>
                      <div className="text-[12px] leading-5 text-[color:var(--fg-muted)]">Bio · CV · Exhibitions · Press</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="px-[26px] py-5">
                <div className="-mt-1.5 mb-3.5 border border-[#E9D3B3] bg-[#FBF4EA] px-2.5 py-1.5 text-[12px] text-[#7A4A0B]">Coming soon</div>
                <div className="text-[13px] text-[color:var(--ink3)]">{opps[0]?.title ?? "A residency"} · Apply</div>
                <div className="mb-[18px] mt-3 flex text-[13px]">
                  <span className="flex-1 border-t-2 border-[color:var(--brand)] pt-1.5">1 Your profile ✓</span>
                  <span className="flex-1 border-t-2 border-[color:var(--brand)] pt-1.5 text-[color:var(--brand)]">2 Your work</span>
                  <span className="flex-1 border-t-2 border-[color:var(--border)] pt-1.5 text-[color:var(--fg-subtle)]">3 Application</span>
                </div>
                <div className="mb-1 text-[18px]">Choose up to six works</div>
                <div className="mb-3 text-[13px] text-[color:var(--ink3)]">From your profile. Nothing to upload again.</div>
                <div className="grid grid-cols-4 gap-2">
                  {w.slice(0, 8).map((x, k) => {
                    const pick = k === 0 ? 1 : k === 3 ? 2 : k === 4 ? 3 : 0;
                    return (
                      <div key={x.img} className="relative" style={{ outline: pick ? "2px solid var(--brand)" : "none", outlineOffset: -2 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={x.img} alt="" className="block h-24 w-full object-cover" />
                        <span className="absolute right-[5px] top-[5px] flex h-[18px] w-[18px] items-center justify-center border border-white text-[11px] text-white" style={{ background: pick ? "var(--brand)" : "rgba(0,0,0,.25)" }}>{pick || ""}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="grid h-[530px] grid-cols-[220px_1fr] text-[13px]">
                <div className="border-r border-[#F0EFED] p-3.5">
                  <div className="mb-2 text-[color:var(--ink3)]">Messages</div>
                  <div className="bg-[#F5F5F4] p-2.5">{artist?.name ?? "Artist"}<div className="text-[color:var(--ink3)]">Commission enquiry</div></div>
                </div>
                <div className="flex flex-col gap-3 px-5 py-4">
                  <div className="max-w-[80%] bg-[#F5F5F4] px-3 py-2.5"><div className="text-[color:var(--ink3)]">Commission enquiry · from the profile</div>Hi {first}, I’d love a large piece for our stairwell, in the palette of {lead?.title ?? "your recent work"}.</div>
                  <div className="max-w-[80%] self-end bg-[color:var(--brand-sub)] px-3 py-2.5">Thank you. Lead time is a few weeks; I’ll quote for that size.</div>
                  {lead && (
                    <div className="flex max-w-[82%] items-center gap-2.5 border border-[color:var(--border)] p-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={lead.img} alt="" className="h-10 w-16 object-cover" />
                      <div><div>{lead.title}</div><div className="text-[color:var(--ink3)]">Reference work</div></div>
                    </div>
                  )}
                  <div className="mt-auto border border-[color:var(--border)] p-2.5 text-[color:var(--fg-subtle)]">Write a reply…</div>
                </div>
              </div>
            )}

            {step === 6 && (
              <div className="grid h-[530px] grid-cols-[1.2fr_1fr]">
                <div className="flex items-center justify-center bg-[#F5F5F4]">
                  {lead && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={lead.img} alt="" className="max-h-[400px] max-w-[86%] shadow-[0_10px_30px_rgba(0,0,0,.15)]" />
                  )}
                </div>
                <div className="px-6 py-[26px] text-[13px]">
                  <div className="text-[color:var(--ink3)]">{artist?.name}</div>
                  <div className="text-[22px] leading-7">{lead?.title ?? "Untitled"}</div>
                  {lead?.meta && <div className="text-[color:var(--ink3)]">{lead.meta}</div>}
                  {lead?.price && <div className="mb-3 mt-[18px] text-[20px]">{lead.price}</div>}
                  <div className="flex flex-col gap-2">
                    <span className="flex h-[38px] items-center justify-center bg-[color:var(--brand)] text-white">Buy</span>
                    <span className="flex h-[38px] items-center justify-center border border-[color:var(--border-mid)]">Make an offer</span>
                    <span className="flex h-[38px] items-center justify-center border border-[color:var(--border-mid)]">Enquire</span>
                  </div>
                  <div className="mt-[18px] border-t border-[#F0EFED] pt-3">Provenance recorded on sale · transfers to your collection</div>
                  <div className="mt-3 border-t border-[#F0EFED] pt-3">Or support {first}’s practice directly, one-off or monthly.</div>
                </div>
              </div>
            )}
          </div>
          <div className="mt-3.5 flex justify-between text-[13px] text-[color:var(--ink3)]">
            <span>{S[step][3]}</span>
            <span>{step + 1} of 7</span>
          </div>
        </div>
      </div>
    </section>
  );
}
