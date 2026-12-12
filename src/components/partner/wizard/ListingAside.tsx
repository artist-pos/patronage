"use client";

import type { Opportunity } from "@/types/database";

export type BasicsSection = "bas" | "when" | "money" | "desc" | "apply" | "img" | "who";

const COUNTRY_LABEL: Record<string, string> = {
  NZ: "New Zealand",
  AUS: "Australia",
  Global: "Global",
  UK: "United Kingdom",
  US: "United States",
  EU: "Europe",
};

export function countryLabel(c: string | null | undefined) {
  return c ? COUNTRY_LABEL[c] ?? c : "";
}

export function formatDay(d: string | null | undefined) {
  if (!d) return "";
  return new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });
}

export function hasDescription(opp: Opportunity) {
  return !!(opp.full_description?.trim() || opp.description?.trim());
}

export function requiredReady(opp: Opportunity) {
  return !!(opp.title?.trim() && opp.organiser?.trim() && hasDescription(opp) && opp.country);
}

function Tick() {
  return (
    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2.4" aria-hidden="true">
      <path d="M2 6l3 3 5-6" />
    </svg>
  );
}

function Item({ l, h, ok, required, onGo }: { l: string; h: string; ok: boolean; required: boolean; onGo: () => void }) {
  return (
    <button
      type="button"
      onClick={onGo}
      className="grid w-full grid-cols-[14px_minmax(0,1fr)_auto] items-start gap-2.5 border-t border-[#F0EEEA] py-2 text-left first-of-type:border-t-0"
    >
      <span
        className={`mt-0.5 flex h-3.5 w-3.5 items-center justify-center ${
          ok ? "bg-[color:var(--brand)]" : required ? "" : "ml-px mt-[3px] h-[11px] w-[11px] rounded-full border border-[#A8A29E]"
        }`}
      >
        {ok ? <Tick /> : required ? <span className="h-[9px] w-[9px] rounded-full bg-[#C8321E]" /> : null}
      </span>
      <span>
        <span className="block text-sm leading-[19px]">{l}</span>
        <span className="mt-px block text-[12.5px] leading-[17px] text-[#78716C]">{h}</span>
      </span>
      <span className="text-[12.5px] leading-[19px] underline underline-offset-[3px]">{ok ? "" : "Add"}</span>
    </button>
  );
}

export function ListingChecklist({ opp, isPipeline, onGo }: { opp: Opportunity; isPipeline: boolean; onGo: (s: BasicsSection) => void }) {
  const ready = requiredReady(opp);
  const req: [BasicsSection, string, string, boolean][] = [
    ["bas", "Title", "The name artists will search for", !!opp.title?.trim()],
    ["bas", "Organising body", "Who runs it; links to your page", !!opp.organiser?.trim()],
    ["desc", "Description", "Eligibility, what’s involved, how it’s judged", hasDescription(opp)],
    ["bas", "Country", "Where artists can apply from", !!opp.country],
  ];
  const hasLink = (opp.application_links ?? []).some((l) => l.url.trim()) || !!opp.url;
  const email = (opp as unknown as { contact_email?: string | null }).contact_email;
  const rec: [BasicsSection, string, string, boolean][] = [
    ["when", "Closing date", "Artists plan around it", !!opp.deadline],
    isPipeline
      ? ["apply", "Contact email", "For questions about the call", !!email]
      : ["apply", "How to apply", "A link to apply, or an email", hasLink || !!email],
    ["img", "Featured image", "A poster or logo, shown whole", !!opp.featured_image_url],
    ["desc", "Short summary", "One line for the list", !!opp.caption?.trim()],
    ["money", "Money", "Prize, fee or artist payment", !!(opp.funding_range || opp.entry_fee || opp.artist_payment_type)],
    ["who", "Who it’s for", "Disciplines and career stage", !!((opp.sub_categories ?? []).length || (opp.career_stage ?? []).length)],
  ];
  return (
    <div className={`border bg-white px-[18px] pb-2.5 pt-4 ${ready ? "border-[color:var(--brand)]" : "border-[#E7E5E4]"}`} role="region" aria-label="Needed to publish">
      <div className={`mb-1.5 text-[11px] uppercase leading-[14px] tracking-[0.08em] ${ready ? "text-[#78716C]" : "text-[#A9281A]"}`}>
        {ready ? "Ready to send to us" : "Needed to publish"}
      </div>
      {req.map(([k, l, h, ok]) => <Item key={l} l={l} h={h} ok={ok} required onGo={() => onGo(k)} />)}
      <div className="mb-1.5 mt-3.5 text-[11px] uppercase leading-[14px] tracking-[0.08em] text-[#78716C]">Helps artists apply</div>
      {rec.map(([k, l, h, ok]) => <Item key={l} l={l} h={h} ok={ok} required={false} onGo={() => onGo(k)} />)}
    </div>
  );
}

export function ListingCardPreview({ opp }: { opp: Opportunity }) {
  const place = [countryLabel(opp.country), opp.city].filter(Boolean).join(" · ");
  const discs = (opp.sub_categories ?? []).slice(0, 4);
  return (
    <div className="border border-[#E7E5E4] bg-white">
      <div className="flex h-[180px] items-center justify-center border-b border-[#E7E5E4] bg-[#F5F5F4]">
        {opp.featured_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={opp.featured_image_url} alt="" className="block max-h-[150px] max-w-[80%] object-contain" />
        ) : (
          <span className="text-[13px] text-[color:var(--fg-subtle)]">No image yet</span>
        )}
      </div>
      <div className="px-4 py-3.5">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">{opp.type}</span>
          <span className="text-[13px] text-[color:var(--ink3)]">{place}</span>
        </div>
        <div className={`mt-1.5 text-[17px] leading-[23px] ${opp.title ? "" : "text-[color:var(--fg-subtle)]"}`}>
          {opp.title || "Untitled opportunity"}
        </div>
        {opp.organiser && <div className="text-sm text-[color:var(--ink3)]">{opp.organiser}</div>}
        {opp.caption && <div className="mt-2 text-sm leading-5 text-[#57534E]">{opp.caption}</div>}
        {(opp.deadline || opp.funding_range) && (
          <div className="mt-3 flex flex-wrap gap-3 border-t border-[#EFEEEC] pt-2.5 text-[13px] text-[#57534E]">
            {opp.deadline && <span>Closes {new Date(opp.deadline.slice(0, 10) + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric" })}</span>}
            {opp.funding_range && <span>{opp.funding_range}</span>}
          </div>
        )}
        {discs.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {discs.map((d) => <span key={d} className="bg-[#F0EEEA] px-2 py-0.5 text-xs">{d}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}
