"use client";

import { useRef, useState } from "react";
import { FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DescriptionToolbar } from "@/components/opportunities/DescriptionToolbar";
import { ApplicationLinksEditor } from "@/components/opportunities/ApplicationLinksEditor";
import { OrganiserField } from "@/components/opportunities/OrganiserField";
import type { ApplicationLink, Opportunity, OppTypeEnum } from "@/types/database";
import { OPPORTUNITY_SOURCES } from "@/lib/opportunity-sources";
import { ListingCardPreview, ListingChecklist, countryLabel, formatDay, hasDescription, type BasicsSection } from "./ListingAside";
import { ARTIST_PAYMENT_OPTIONS, CAPTION_MAX, CURRENCIES } from "@/lib/opportunity-fields";
import { CAREER_STAGE_TAGS, CONTRACT_TYPES, COUNTRIES, DISCIPLINES, GRANT_SUBTYPES, OPP_TYPES, getFundingFieldMeta, showField } from "@/lib/opportunity-constants";

// ── AI Parser ─────────────────────────────────────────────────────────────────

const FIELD_CLS = "w-full min-h-10 border border-[#D6D3D1] bg-white px-3 text-[15px] placeholder:text-[color:var(--fg-subtle)] focus:border-foreground focus:outline-none";

interface ParsedOpportunity {
  title?: string;
  organisation?: string;
  caption?: string;
  type?: string;
  country?: string;
  opens_at?: string;
  deadline?: string;
  event_date?: string | null;
  event_time?: string | null;
  event_venue?: string | null;
  event_label?: string | null;
  city?: string;
  funding_range?: string;
  entry_fee?: number | null;
  disciplines?: string[];
  career_stage?: string[];
  tags?: string[];
  full_description?: string;
  application_url?: string;
  email?: string;
  /** Set by /api/parse-opportunity from the domain, not by the model. */
  source?: string | null;
  source_url?: string | null;
}

const OPP_TYPE_VALUES = [
  "Grant", "Residency", "Commission", "Open Call", "Prize",
  "Display", "Job / Employment", "Studio / Space", "Public Art",
] as const;

function mapParsedToPatch(parsed: ParsedOpportunity): Patch {
  const patch: Patch = {};
  if (parsed.title) patch.title = parsed.title;
  if (parsed.organisation) patch.organiser = parsed.organisation;
  if (parsed.caption) patch.caption = parsed.caption.slice(0, CAPTION_MAX);
  if (parsed.full_description) patch.full_description = parsed.full_description;
  if (parsed.type && (OPP_TYPE_VALUES as readonly string[]).includes(parsed.type))
    patch.type = parsed.type as OppTypeEnum;
  if (parsed.country && ["NZ", "AUS", "Global", "UK", "US", "EU"].includes(parsed.country))
    patch.country = parsed.country;
  if (parsed.opens_at) patch.opens_at = parsed.opens_at;
  if (parsed.deadline) patch.deadline = parsed.deadline;
  if (parsed.event_date) {
    patch.event_date = parsed.event_date;
    if (parsed.event_time) patch.event_time = parsed.event_time.slice(0, 5);
    if (parsed.event_venue) patch.event_venue = parsed.event_venue;
    if (parsed.event_label) patch.event_label = parsed.event_label;
  }
  if (parsed.city) patch.city = parsed.city;
  if (parsed.funding_range) patch.funding_range = parsed.funding_range;
  if (parsed.entry_fee != null) patch.entry_fee = parsed.entry_fee;
  if (parsed.disciplines?.length) patch.sub_categories = parsed.disciplines;
  if (parsed.career_stage?.length) patch.career_stage = parsed.career_stage;
  if (parsed.tags?.length) patch.tags = parsed.tags;
  if (parsed.application_url) {
    patch.url = parsed.application_url;
    patch.application_links = [{ label: "Apply on Official Site", url: parsed.application_url }];
  }
  if (parsed.email) patch.contact_email = parsed.email;
  // Attribution: only ever set, never cleared — a re-parse that fails to recognise
  // the domain shouldn't wipe a source picked by hand.
  if (parsed.source) patch.source = parsed.source;
  if (parsed.source_url) patch.source_url = parsed.source_url;
  return patch;
}

function OpportunityParser({ onParsed }: { onParsed: (patch: Patch, source: string) => void }) {
  const [mode, setMode] = useState<"url" | "text" | "file">("url");
  const [urlInput, setUrlInput] = useState("");
  const [textInput, setTextInput] = useState("");
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileDragOver, setFileDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function parse(inputType: "url" | "text" | "file", payload: string | File) {
    setParsing(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("type", inputType);
      if (inputType === "url") fd.append("url", payload as string);
      else if (inputType === "text") fd.append("text", payload as string);
      else fd.append("file", payload as File);
      const res = await fetch("/api/parse-opportunity", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Parse failed");
      onParsed(mapParsedToPatch(data as ParsedOpportunity), inputType === "url" ? "URL" : inputType === "text" ? "text" : "PDF");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t read that. Try pasting the text instead.");
    } finally {
      setParsing(false);
    }
  }

  if (parsing) {
    return (
      <div
        className="mb-[22px] border border-[#D6D3D1] flex items-center justify-center"
        style={{
          minHeight: "120px",
          background: "linear-gradient(90deg,#f0efe8 25%,#fafaf9 50%,#f0efe8 75%)",
          backgroundSize: "200% 100%",
          animation: "parser-shimmer 1.5s ease-in-out infinite",
        }}
      >
        <style>{`@keyframes parser-shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}`}</style>
        <span className="text-sm text-muted-foreground">Extracting details…</span>
      </div>
    );
  }

  return (
    <div className="mb-[22px] border border-[#D6D3D1] bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-[15px]">Autofill from a link, text or PDF</span>
      <div className="inline-flex border border-[#D6D3D1]">
        {(["url", "text", "file"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`h-[30px] px-3 text-[13px] transition-colors ${
              mode === m ? "bg-foreground text-white" : "bg-white text-[#57534E] hover:text-foreground"
            }`}
          >
            {m === "url" ? "Link" : m === "text" ? "Text" : "PDF"}
          </button>
        ))}
      </div>
      </div>
      {mode === "url" && (
        <div className="flex gap-2">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (urlInput.trim()) parse("url", urlInput.trim()); } }}
            placeholder="Paste the opportunity’s web address"
            className={`${FIELD_CLS} flex-1`}
          />
          <button
            type="button"
            onClick={() => urlInput.trim() && parse("url", urlInput.trim())}
            disabled={!urlInput.trim()}
            className="h-10 border border-[#D6D3D1] bg-white px-3 text-sm hover:border-foreground disabled:opacity-40 whitespace-nowrap"
          >
            Autofill
          </button>
        </div>
      )}
      {mode === "text" && (
        <div className="space-y-2">
          <textarea
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            rows={4}
            placeholder="Paste the description, eligibility, funding details…"
            className={`${FIELD_CLS} resize-none py-2.5`}
          />
          <button
            type="button"
            onClick={() => textInput.trim() && parse("text", textInput.trim())}
            disabled={!textInput.trim()}
            className="h-9 border border-[#D6D3D1] bg-white px-3 text-sm hover:border-foreground disabled:opacity-40"
          >
            Autofill
          </button>
        </div>
      )}
      {mode === "file" && (
        <div>
          <div
            onClick={() => fileRef.current?.click()}
            onDrop={(e) => { e.preventDefault(); setFileDragOver(false); const f = e.dataTransfer.files[0]; if (f?.type === "application/pdf") parse("file", f); }}
            onDragOver={(e) => { e.preventDefault(); setFileDragOver(true); }}
            onDragLeave={() => setFileDragOver(false)}
            className={`border border-dashed p-[22px] text-center cursor-pointer text-sm transition-colors ${fileDragOver ? "border-solid border-[color:var(--brand)] bg-[#EAF1F0]" : "border-[#A8A29E] bg-white text-[#57534E] hover:border-[color:var(--brand)]"}`}
          >
            Drop a PDF here, or choose one
          </div>
          <input ref={fileRef} type="file" accept="application/pdf" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) parse("file", f); }} />
        </div>
      )}
      {error && <p className="text-sm text-[#B42318]">{error}</p>}
    </div>
  );
}

export interface Patch {
  title?: string;
  organiser?: string;
  organiser_profile_id?: string | null;
  type?: OppTypeEnum;
  country?: string;
  city?: string | null;
  opens_at?: string | null;
  deadline?: string | null;
  event_date?: string | null;
  event_time?: string | null;
  event_venue?: string | null;
  event_label?: string | null;
  funding_range?: string | null;
  entry_fee?: number | null;
  entry_fee_currency?: string | null;
  entry_fee_local?: number | null;
  grant_type?: string | null;
  recipients_count?: number | null;
  caption?: string | null;
  full_description?: string | null;
  application_links?: ApplicationLink[] | null;
  featured_image_url?: string | null;
  secondary_image_url?: string | null;
  sub_categories?: string[] | null;
  career_stage?: string[] | null;
  tags?: string[] | null;
  url?: string | null;
  contact_email?: string | null;
  source?: string | null;
  source_url?: string | null;
  artist_payment_type?: string | null;
  travel_support?: boolean | null;
  travel_support_details?: string | null;
}

interface Props {
  opp: Opportunity;
  isFree: boolean;
  onChange: (patch: Patch) => void;
  /** Image upload needs auth (storage RLS); off for the anonymous wizard. */
  canUploadImage?: boolean;
  /** Admins: the organiser "@" search can create a new organisation. */
  canCreateOrg?: boolean;
  /** Which section is open; owned by the wizard so the Check step can jump back to one. */
  open: BasicsSection | null;
  onOpen: (s: BasicsSection | null) => void;
}

export function StepBasics({ opp, isFree, onChange, canUploadImage = true, canCreateOrg = false, open, onOpen }: Props) {
  const [imageUploading, setImageUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [secondaryImageUploading, setSecondaryImageUploading] = useState(false);
  const [secondaryDragOver, setSecondaryDragOver] = useState(false);
  const [autofillSource, setAutofillSource] = useState<string | null>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const secondaryImageRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const [docUploading, setDocUploading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const supabase = createClient();

  function handleLinksChange(links: ApplicationLink[]) {
    // Keep all rows (incl. blank ones being typed into) so "Add link" works;
    // empty rows are stripped at save time. The legacy single `url` mirrors the
    // first filled link so cards, SEO, and schema.org keep working.
    onChange({
      application_links: links,
      url: links.find((l) => l.url.trim())?.url.trim() || null,
    });
  }

  async function handleImageUpload(file: File) {
    setImageUploading(true);
    const path = `listings/${opp.id}/${Date.now()}-${file.name.replace(/[^a-z0-9.]/gi, "_")}`;
    const { error } = await supabase.storage
      .from("opportunity-images")
      .upload(path, file, { contentType: file.type, upsert: true });
    setImageUploading(false);
    if (error) return;
    const { data: { publicUrl } } = supabase.storage.from("opportunity-images").getPublicUrl(path);
    onChange({ featured_image_url: publicUrl });
  }

  async function handleSecondaryImageUpload(file: File) {
    setSecondaryImageUploading(true);
    const path = `listings/${opp.id}/secondary-${Date.now()}-${file.name.replace(/[^a-z0-9.]/gi, "_")}`;
    const { error } = await supabase.storage
      .from("opportunity-images")
      .upload(path, file, { contentType: file.type, upsert: true });
    setSecondaryImageUploading(false);
    if (error) return;
    const { data: { publicUrl } } = supabase.storage.from("opportunity-images").getPublicUrl(path);
    onChange({ secondary_image_url: publicUrl });
  }

  async function handleDocUpload(file: File) {
    setDocError(null);
    if (!DOC_TYPES.includes(file.type)) {
      setDocError("Use a PDF or Word document.");
      return;
    }
    if (file.size > DOC_MAX_MB * 1024 * 1024) {
      setDocError(`Keep documents under ${DOC_MAX_MB} MB.`);
      return;
    }
    setDocUploading(true);
    const path = `listings/${opp.id}/docs/${Date.now()}-${file.name.replace(/[^a-z0-9.]/gi, "_")}`;
    const { error } = await supabase.storage
      .from("opportunity-images")
      .upload(path, file, { contentType: file.type, upsert: true });
    setDocUploading(false);
    if (error) {
      setDocError("That upload didn’t work. Try again, or use a PDF.");
      return;
    }
    const { data: { publicUrl } } = supabase.storage.from("opportunity-images").getPublicUrl(path);
    const label = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Document";
    // Drop blank rows so the document doesn't sit behind an empty link.
    const current = (opp.application_links ?? []).filter((l) => l.url.trim() || l.label.trim());
    handleLinksChange([...current, { label, url: publicUrl }]);
  }

  function toggleDiscipline(d: string) {
    const curr = opp.sub_categories ?? [];
    onChange({ sub_categories: curr.includes(d) ? curr.filter((x) => x !== d) : [...curr, d] });
  }

  function toggleStage(s: string) {
    const curr = opp.career_stage ?? [];
    onChange({ career_stage: curr.includes(s) ? curr.filter((x) => x !== s) : [...curr, s] });
  }

  function removeTag(t: string) {
    onChange({ tags: (opp.tags ?? []).filter((x) => x !== t) });
  }

  const [tagInput, setTagInput] = useState("");

  function addTag(raw: string) {
    const t = raw.trim();
    if (!t) return;
    const curr = opp.tags ?? [];
    if (!curr.includes(t)) onChange({ tags: [...curr, t] });
    setTagInput("");
  }

  const type = opp.type ?? "Grant";
  const email = (opp as unknown as { contact_email?: string | null }).contact_email ?? "";
  const links = (opp.application_links ?? []).filter((l) => l.url.trim());
  const fundingMeta = getFundingFieldMeta(type);
  const need = {
    bas: !opp.title?.trim() || !opp.organiser?.trim() || !opp.country,
    desc: !hasDescription(opp),
  };
  const fee = opp.entry_fee_local ?? opp.entry_fee;

  const summary: Record<BasicsSection, string> = {
    bas: opp.title?.trim() || opp.organiser?.trim()
      ? [opp.organiser, type, countryLabel(opp.country)].filter(Boolean).join(" · ")
      : "Title, organising body and type",
    when: opp.city || opp.deadline || opp.opens_at
      ? [opp.city, opp.deadline ? `closes ${formatDay(opp.deadline)}` : null].filter(Boolean).join(" · ") || `opens ${formatDay(opp.opens_at)}`
      : "No dates yet",
    money: opp.funding_range || fee || opp.artist_payment_type
      ? [opp.funding_range, fee ? `${opp.entry_fee_currency ?? "NZD"} ${fee} entry` : null, opp.artist_payment_type].filter(Boolean).join(" · ")
      : "Nothing set · optional",
    desc: hasDescription(opp)
      ? opp.caption?.trim() ? "Summary and full description" : "Full description"
      : "No description yet",
    apply: isFree
      ? [links[0]?.label || (links.length ? "Application link" : null), email || null].filter(Boolean).join(" · ") || "No link yet"
      : ["On Patronage", email || null].filter(Boolean).join(" · "),
    img: opp.featured_image_url ? (opp.secondary_image_url ? "Featured and second image" : "Featured image") : "No image yet",
    who: (opp.sub_categories ?? []).length || (opp.career_stage ?? []).length || (opp.tags ?? []).length
      ? [
          (opp.sub_categories ?? []).join(", ") || null,
          (opp.career_stage ?? []).length ? (opp.career_stage ?? []).join(", ") : "all stages",
          (opp.tags ?? []).length ? `${(opp.tags ?? []).length} tag${(opp.tags ?? []).length === 1 ? "" : "s"}` : null,
        ].filter(Boolean).join(" · ")
      : "Everyone",
  };

  function go(section: BasicsSection) {
    onOpen(section);
    requestAnimationFrame(() => {
      document.getElementById(`lb-${section}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function acc(k: BasicsSection, title: string, children: React.ReactNode) {
    const on = open === k;
    const needed = k === "bas" ? need.bas : k === "desc" ? need.desc : false;
    return (
      <div id={`lb-${k}`} className="scroll-mt-24 border-t border-[#E7E5E4]">
        <button
          type="button"
          onClick={() => onOpen(on ? null : k)}
          aria-expanded={on}
          className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-4 text-left"
        >
          <span className="min-w-0">
            <span className="block text-base leading-[22px]">{title}</span>
            {!on && (
              <span className="mt-0.5 block truncate text-[13px] leading-[19px] text-[color:var(--ink3)]">{summary[k]}</span>
            )}
          </span>
          <span className="flex items-center gap-2 text-[#57534E]">
            {needed && <span role="img" aria-label="Still needed" className="h-2 w-2 bg-[#C8321E]" />}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className={`transition-transform ${on ? "rotate-180" : ""}`}>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </button>
        {on && <div className="pb-[26px] pt-0.5">{children}</div>}
      </div>
    );
  }

  const imageDrop = (
    which: "featured" | "secondary",
    url: string | null | undefined,
    uploading: boolean,
    over: boolean,
    setOver: (v: boolean) => void,
    ref: React.RefObject<HTMLInputElement | null>,
    upload: (f: File) => void,
    clear: () => void,
  ) => (
    <div>
      {url ? (
        <div className="relative flex h-[180px] items-center justify-center border border-[#D6D3D1] bg-[#F5F5F4]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="block max-h-[150px] max-w-[80%] object-contain" />
          <span className="absolute right-2 top-2 flex gap-1">
            <button type="button" onClick={() => ref.current?.click()} className="h-7 border border-[#D6D3D1] bg-white px-2 text-xs hover:border-foreground">Replace</button>
            <button type="button" onClick={clear} className="h-7 border border-[#D6D3D1] bg-white px-2 text-xs hover:border-foreground">Remove</button>
          </span>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => ref.current?.click()}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") ref.current?.click(); }}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const file = e.dataTransfer.files[0];
            if (file?.type.startsWith("image/")) upload(file);
          }}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          className={`cursor-pointer border border-dashed px-5 py-[22px] text-center text-sm transition-colors ${
            over ? "border-solid border-[color:var(--brand)] bg-[#EAF1F0]" : "border-[#A8A29E] bg-white text-[#57534E] hover:border-[color:var(--brand)]"
          }`}
        >
          {uploading ? "Uploading…" : over ? "Drop to upload" : "Drop an image, or choose one"}
        </div>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label={which === "featured" ? "Featured image" : "Second image"}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }}
      />
    </div>
  );

  return (
    <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
      <div>
        <h2 className="mb-[22px] text-[32px] font-normal leading-[38px] tracking-[-0.02em]">About your opportunity</h2>

        {autofillSource ? (
          <div className="mb-[22px] flex items-center justify-between border-l-2 border-[color:var(--brand)] bg-[#EAF1F0] px-3.5 py-2.5 text-sm">
            <span>Autofilled from {autofillSource}</span>
            <button
              type="button"
              onClick={() => setAutofillSource(null)}
              className="ml-4 shrink-0 text-sm underline underline-offset-[3px]"
            >
              Try another
            </button>
          </div>
        ) : (
          <OpportunityParser onParsed={(patch, source) => { onChange(patch); setAutofillSource(source); }} />
        )}

        <div className="border-b border-[#E7E5E4]">
          {acc("bas", "The basics", <>
            <Field label="Title" req>
              <input
                type="text"
                value={opp.title ?? ""}
                onChange={(e) => onChange({ title: e.target.value })}
                placeholder="e.g. Auckland Writers Residency 2026"
                className={LB_FLD}
              />
            </Field>
            <Field label="Organising body" req>
              <OrganiserField
                allowLink={canUploadImage}
                allowCreate={canCreateOrg}
                value={opp.organiser ?? ""}
                linkedProfileId={opp.organiser_profile_id ?? null}
                onChange={(organiser, organiserProfileId) =>
                  onChange({
                    organiser,
                    ...(organiserProfileId !== (opp.organiser_profile_id ?? null)
                      ? { organiser_profile_id: organiserProfileId }
                      : {}),
                  })
                }
                className={LB_FLD}
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Opportunity type" last>
                <select value={type} onChange={(e) => onChange({ type: e.target.value as OppTypeEnum })} className={LB_FLD}>
                  {OPP_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Country" last>
                <select value={opp.country ?? "NZ"} onChange={(e) => onChange({ country: e.target.value })} className={LB_FLD}>
                  {COUNTRIES.map((c) => <option key={c} value={c}>{countryLabel(c)}</option>)}
                </select>
              </Field>
            </div>
          </>)}

          {acc("when", "Where and when", <>
            <Field label="Town or city" opt>
              <input
                type="text"
                value={opp.city ?? ""}
                onChange={(e) => onChange({ city: e.target.value || null })}
                placeholder="e.g. Auckland, or Multiple Locations"
                className={LB_FLD}
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Opens on" opt>
                <input type="date" value={opp.opens_at?.slice(0, 10) ?? ""} onChange={(e) => onChange({ opens_at: e.target.value || null })} className={LB_FLD} />
              </Field>
              <Field label="Closes" opt>
                <input type="date" value={opp.deadline?.slice(0, 10) ?? ""} onChange={(e) => onChange({ deadline: e.target.value || null })} className={LB_FLD} />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Opening night or event date" opt last={!opp.event_date}>
                <input
                  type="date"
                  value={opp.event_date?.slice(0, 10) ?? ""}
                  onChange={(e) =>
                    onChange(
                      e.target.value
                        ? { event_date: e.target.value }
                        : { event_date: null, event_time: null, event_venue: null, event_label: null },
                    )
                  }
                  className={LB_FLD}
                />
              </Field>
              {opp.event_date && (
                <Field label="Time" opt>
                  <input type="time" value={opp.event_time?.slice(0, 5) ?? ""} onChange={(e) => onChange({ event_time: e.target.value || null })} className={LB_FLD} />
                </Field>
              )}
            </div>
            {opp.event_date && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="What is it" last>
                  <input type="text" maxLength={60} placeholder="Opening night" value={opp.event_label ?? ""} onChange={(e) => onChange({ event_label: e.target.value || null })} className={LB_FLD} />
                </Field>
                <Field label="Where" last>
                  <input type="text" maxLength={200} placeholder="Venue, town" value={opp.event_venue ?? ""} onChange={(e) => onChange({ event_venue: e.target.value || null })} className={LB_FLD} />
                </Field>
              </div>
            )}
            <p className="mt-1.5 text-[13px] leading-[19px] text-[color:var(--ink3)]">
              Adding a date also lists it under Events, with a time, what it is and where.
            </p>
          </>)}

          {acc("money", "Money", <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={fundingMeta.label.replace(/ \(optional\)$/, "")} opt>
                <input
                  type="text"
                  value={opp.funding_range ?? ""}
                  onChange={(e) => onChange({ funding_range: e.target.value || null })}
                  placeholder={fundingMeta.placeholder}
                  className={LB_FLD}
                />
              </Field>
              <Field label="Entry fee" opt>
                <EntryFeeInput
                  fee={fee ?? null}
                  currency={opp.entry_fee_currency ?? "NZD"}
                  onChange={onChange}
                />
              </Field>
            </div>
            {(showField(type, "recipients") || showField(type, "grantSubtype") || showField(type, "duration") || showField(type, "contractType")) && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {showField(type, "recipients") && (
                  <Field label={type === "Prize" ? "Number of winners" : "Number of recipients"} opt>
                    <input
                      type="number"
                      min={1}
                      value={opp.recipients_count ?? ""}
                      onChange={(e) => onChange({ recipients_count: e.target.value ? parseInt(e.target.value) : null })}
                      placeholder="e.g. 3"
                      className={LB_FLD}
                    />
                  </Field>
                )}
                {showField(type, "grantSubtype") && (
                  <Field label="Grant type" opt>
                    <select value={opp.grant_type ?? ""} onChange={(e) => onChange({ grant_type: e.target.value || null })} className={LB_FLD}>
                      <option value="">Choose</option>
                      {GRANT_SUBTYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                )}
                {showField(type, "duration") && (
                  <Field label="Duration" opt>
                    <input type="text" value={opp.grant_type ?? ""} onChange={(e) => onChange({ grant_type: e.target.value || null })} placeholder="e.g. 3 months" className={LB_FLD} />
                  </Field>
                )}
                {showField(type, "contractType") && (
                  <Field label="Contract type" opt>
                    <select value={opp.grant_type ?? ""} onChange={(e) => onChange({ grant_type: e.target.value || null })} className={LB_FLD}>
                      <option value="">Choose</option>
                      {CONTRACT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Artist payment" opt last={!showField(type, "accommodation")}>
                <select value={opp.artist_payment_type ?? ""} onChange={(e) => onChange({ artist_payment_type: e.target.value || null })} className={LB_FLD}>
                  <option value="">None</option>
                  {ARTIST_PAYMENT_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </Field>
            </div>
            {showField(type, "accommodation") && (
              <Field label="Travel or accommodation support" opt last>
                <div className="inline-flex border border-[#D6D3D1]">
                  {([{ val: null, label: "Unknown" }, { val: true, label: "Yes" }, { val: false, label: "No" }] as const).map(({ val, label }) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={(opp.travel_support ?? null) === val}
                      onClick={() => onChange({ travel_support: val })}
                      className={`h-[30px] px-3 text-[13px] ${(opp.travel_support ?? null) === val ? "bg-foreground text-white" : "bg-white text-[#57534E] hover:text-foreground"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {opp.travel_support && (
                  <input
                    type="text"
                    value={opp.travel_support_details ?? ""}
                    onChange={(e) => onChange({ travel_support_details: e.target.value || null })}
                    placeholder="e.g. flights and accommodation covered"
                    className={`${LB_FLD} mt-2`}
                  />
                )}
              </Field>
            )}
          </>)}

          {acc("desc", "Description", <>
            <Field label="Short summary · shown on cards" count={`${(opp.caption ?? "").length}/${CAPTION_MAX}`}>
              <input
                type="text"
                maxLength={CAPTION_MAX}
                value={opp.caption ?? ""}
                onChange={(e) => onChange({ caption: e.target.value || null })}
                placeholder={`One line, up to ${CAPTION_MAX} characters`}
                className={LB_FLD}
              />
            </Field>
            <Field label="Full description" req last>
              <DescriptionToolbar textareaRef={descriptionRef} onChange={(v) => onChange({ full_description: v || null })} />
              <textarea
                ref={descriptionRef}
                rows={8}
                value={opp.full_description ?? opp.description ?? ""}
                onChange={(e) => onChange({ full_description: e.target.value || null })}
                placeholder="Eligibility, what’s involved, context, contact details…"
                className="w-full resize-y border border-[#D6D3D1] bg-white px-3 py-2.5 text-[15px] leading-[23px] focus:border-foreground focus:outline-none"
              />
            </Field>
          </>)}

          {acc("apply", "How to apply", <>
            {isFree ? (
              <>
                <Field label="Application links" opt>
                  <ApplicationLinksEditor links={opp.application_links ?? []} onChange={handleLinksChange} />
                </Field>
                <Field label="Documents" opt optNote="optional, PDF or Word">
                  {!canUploadImage ? (
                    <p className="border border-dashed border-[#A8A29E] bg-white px-4 py-3 text-sm text-[#57534E]">
                      Add documents once you’ve signed in. Everything you’ve entered is kept.
                    </p>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => docRef.current?.click()}
                        disabled={docUploading}
                        className="inline-flex min-h-10 items-center gap-2 border border-dashed border-[#A8A29E] bg-white px-4 text-sm text-[#57534E] transition-colors hover:border-foreground hover:text-foreground disabled:opacity-50"
                      >
                        <FileText className="h-4 w-4" />
                        {docUploading ? "Uploading…" : "Upload a document"}
                      </button>
                      {docError && <p className="mt-1.5 text-[13px] text-[#C8321E]">{docError}</p>}
                      <p className="mt-1.5 text-[13px] leading-[19px] text-[color:var(--ink3)]">
                        Guidelines or an entry form. Each one becomes a button on the listing, named in the links above.
                      </p>
                      <input
                        ref={docRef}
                        type="file"
                        accept={DOC_ACCEPT}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleDocUpload(f);
                          e.target.value = "";
                        }}
                      />
                    </>
                  )}
                </Field>
              </>
            ) : (
              <p className="mb-[18px] text-[13px] leading-[19px] text-[color:var(--ink3)]">Artists apply on Patronage, using the questions in the next step.</p>
            )}
            <Field label="Contact email" opt>
              <input
                type="email"
                value={email}
                onChange={(e) => onChange({ contact_email: e.target.value || null })}
                placeholder="applications@example.com"
                className={LB_FLD}
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Sourced from" opt last>
                <select value={opp.source ?? ""} onChange={(e) => onChange({ source: e.target.value || null })} className={LB_FLD}>
                  <option value="">Not sourced</option>
                  {OPPORTUNITY_SOURCES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </Field>
              <Field label="Source page" opt last>
                <input
                  type="url"
                  value={opp.source_url ?? ""}
                  onChange={(e) => onChange({ source_url: e.target.value || null })}
                  placeholder="Listing page on the source site"
                  className={LB_FLD}
                />
              </Field>
            </div>
          </>)}

          {acc("img", "Images", <>
            {!canUploadImage ? (
              <p className="border border-dashed border-[#A8A29E] bg-white px-4 py-3 text-sm text-[#57534E]">
                Add images once you’ve signed in. Everything you’ve entered is kept.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[13px] text-[color:var(--ink2)]">Featured image</div>
                  {imageDrop("featured", opp.featured_image_url, imageUploading, dragOver, setDragOver, imageRef, handleImageUpload, () => onChange({ featured_image_url: null }))}
                  <p className="mt-1.5 text-[13px] leading-[19px] text-[color:var(--ink3)]">Logos are shown whole, never cropped.</p>
                </div>
                <div>
                  <div className="mb-1.5 text-[13px] text-[color:var(--ink2)]">
                    Second image <span className="text-[color:var(--fg-subtle)]">· optional</span>
                  </div>
                  {imageDrop("secondary", opp.secondary_image_url, secondaryImageUploading, secondaryDragOver, setSecondaryDragOver, secondaryImageRef, handleSecondaryImageUpload, () => onChange({ secondary_image_url: null }))}
                </div>
              </div>
            )}
          </>)}

          {acc("who", "Who it’s for", <>
            <Field label="Disciplines" opt>
              <div className="flex flex-wrap gap-1.5">
                {DISCIPLINES.map((d) => {
                  const on = (opp.sub_categories ?? []).includes(d);
                  return (
                    <button key={d} type="button" aria-pressed={on} onClick={() => toggleDiscipline(d)} className={chip(on)}>
                      {d}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Career stage" opt optNote="optional, leave blank for all">
              <div className="flex flex-wrap gap-1.5">
                {CAREER_STAGE_TAGS.map((st) => {
                  const on = (opp.career_stage ?? []).includes(st);
                  return (
                    <button key={st} type="button" aria-pressed={on} onClick={() => toggleStage(st)} className={chip(on)}>
                      {st}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Tags" opt last>
              <div className="flex min-h-10 flex-wrap items-center gap-1.5 border border-[#D6D3D1] bg-white px-2 py-1.5">
                {(opp.tags ?? []).map((t) => (
                  <span key={t} className="inline-flex h-7 items-center gap-1.5 border border-foreground bg-white px-2.5 text-[13px]">
                    {t}
                    <button type="button" onClick={() => removeTag(t)} className="text-[color:var(--ink3)] hover:text-foreground" aria-label={`Remove tag ${t}`}>
                      ×
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagInput); }
                  }}
                  onBlur={() => addTag(tagInput)}
                  placeholder="Type a tag and press Enter"
                  className="h-7 min-w-[180px] flex-1 bg-transparent px-1 text-sm placeholder:text-[color:var(--fg-subtle)] focus:outline-none"
                  aria-label="Add a tag"
                />
              </div>
            </Field>
          </>)}
        </div>
      </div>

      <aside className="space-y-6 lg:sticky lg:top-[88px]">
        <ListingChecklist opp={opp} isPipeline={!isFree} onGo={go} />
        <div>
          <div className="mb-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">On Opportunities</div>
          <ListingCardPreview opp={opp} />
        </div>
      </aside>
    </div>
  );
}

// ── Layout helpers ────────────────────────────────────────────────────────────

const DOC_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const DOC_ACCEPT = DOC_TYPES.join(",");
const DOC_MAX_MB = 20;

const LB_FLD_BASE =
  "min-h-10 border border-[#D6D3D1] bg-white px-3 text-[15px] placeholder:text-[color:var(--fg-subtle)] focus:border-foreground focus:outline-none";

const LB_FLD =
  "w-full min-h-10 border border-[#D6D3D1] bg-white px-3 text-[15px] placeholder:text-[color:var(--fg-subtle)] focus:border-foreground focus:outline-none";

// Fee is typed in the chosen currency. The server converts non-NZD amounts and
// keeps what was typed in entry_fee_local, so every change sends the typed
// amount as entry_fee and clears entry_fee_local; otherwise the field would keep
// showing the old local amount and the currency switch would convert an
// already-converted figure.
function EntryFeeInput({
  fee,
  currency,
  onChange,
}: {
  fee: number | null;
  currency: string;
  onChange: (patch: Patch) => void;
}) {
  // Text buffer so partial input ("12.", "0.0", "") types normally; a number
  // input with parseFloat would reset or reject those.
  const [text, setText] = useState(fee != null ? String(fee) : "");
  const [lastFee, setLastFee] = useState(fee);
  if (fee !== lastFee) {
    // Changed from outside (autofill, draft restore): show the new value.
    setLastFee(fee);
    const typed = text.trim() === "" ? null : Number(text);
    if (typed !== fee) setText(fee != null ? String(fee) : "");
  }

  function handleText(raw: string) {
    const v = raw.replace(",", ".");
    if (!/^\d*\.?\d{0,2}$/.test(v)) return;
    setText(v);
    const amount = v === "" || v === "." ? null : Number(v);
    setLastFee(amount);
    onChange({ entry_fee: amount, entry_fee_local: null, entry_fee_currency: currency });
  }

  return (
    <div className="flex">
      <select
        aria-label="Entry fee currency"
        value={currency}
        onChange={(e) => onChange({ entry_fee_currency: e.target.value, entry_fee: fee, entry_fee_local: null })}
        className={`${LB_FLD_BASE} w-[84px] shrink-0 border-r-0`}
      >
        {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
      </select>
      <input
        type="text"
        inputMode="decimal"
        aria-label="Entry fee amount"
        value={text}
        onChange={(e) => handleText(e.target.value)}
        placeholder="0.00"
        className={`${LB_FLD} min-w-0 flex-1`}
      />
    </div>
  );
}

function chip(on: boolean) {
  return `inline-flex h-8 items-center border px-3 text-[13px] transition-colors ${
    on ? "border-foreground bg-foreground text-white" : "border-[#D6D3D1] bg-white hover:border-foreground"
  }`;
}

function Field({
  label,
  req,
  opt,
  optNote,
  count,
  last,
  children,
}: {
  label: string;
  req?: boolean;
  opt?: boolean;
  optNote?: string;
  count?: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={last ? "" : "mb-[18px]"}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px] text-[color:var(--ink2)]">
        <span>
          {label}
          {req && <span className="text-[#C8321E]"> *</span>}
          {opt && <span className="text-[color:var(--fg-subtle)]"> · {optNote ?? "optional"}</span>}
        </span>
        {count && <span className="text-[color:var(--fg-subtle)]">{count}</span>}
      </div>
      {children}
    </div>
  );
}
