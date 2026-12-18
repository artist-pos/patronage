"use client";

import { useRef, useState, useEffect } from "react";
import { X, Plus, GripVertical } from "lucide-react";
import {
  DndContext,
  closestCenter,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Label } from "@/components/ui/label";
import { DescriptionToolbar } from "@/components/opportunities/DescriptionToolbar";
import { ApplicationLinksEditor } from "@/components/opportunities/ApplicationLinksEditor";
import { DocumentUploadButton, withDocumentLink } from "@/components/opportunities/DocumentUploadButton";
import { OrganiserField } from "@/components/opportunities/OrganiserField";
import type { ApplicationLink, Opportunity, PipelineQuestion, PipelineConfig, RecurrencePattern } from "@/types/database";
import { OPPORTUNITY_SOURCES } from "@/lib/opportunity-sources";
import { ARTIST_PAYMENT_OPTIONS, CAPTION_MAX, CURRENCIES } from "@/lib/opportunity-fields";
import { CURRENT_TOOL_OPTIONS } from "@/lib/claim-outreach";
import {
  FORM_TYPES,
  DISCIPLINES,
  TAG_SUGGESTIONS,
  COUNTRIES,
  CAREER_STAGE_TAGS,
  GRANT_SUBTYPES,
  CONTRACT_TYPES,
  ARTIST_DOC_OPTIONS,
  RECURRENCE_OPTIONS,
  INTERVAL_MONTHS,
  addMonths,
  getFundingFieldMeta,
  showField,
} from "@/lib/opportunity-constants";

// ── Form data interface ────────────────────────────────────────────────────────

export interface OpportunityFormData {
  title: string;
  organiser: string;
  /** Partner account the organiser text links to (migration 195). */
  organiserProfileId: string | null;
  /** True once the link was changed in this session, so saves that never touch it don't write the column. */
  organiserLinkTouched: boolean;
  caption: string;
  fullDescription: string;
  url: string;
  /** Third-party board this listing came from — registry key, null-ish "" = none. */
  source: string;
  sourceUrl: string;
  applicationLinks: ApplicationLink[];
  /** Public enquiries / apply-by-email address (opportunities.contact_email). */
  contactEmail: string;
  /** Admin only: who we email about claiming an aggregated listing, and how they take applications today. */
  claimEmail: string;
  claimContactName: string;
  claimCurrentTool: string;
  type: string;
  country: string;
  city: string;
  opensAt: string;
  deadline: string;
  /** Optional opening night / launch / talk; shows in Explore > Events. */
  eventDate: string;
  eventTime: string;
  eventVenue: string;
  eventLabel: string;
  fundingRange: string;
  featuredImageUrl: string;
  secondaryImageUrl: string;
  // Tags by group
  selectedDisciplines: string[];
  selectedCareerStages: string[];
  selectedTags: string[];       // freeform tags: eligibility, focus, themes
  tagsInput: string;            // typeahead input buffer (not persisted)
  disciplinesInput: string;     // typeahead input buffer (not persisted)
  // Type-conditional fields
  entryFee: string;
  entryFeeCurrency: string; // ISO 4217, default "NZD"
  grantType: string;
  recipientsCount: string;
  // Transparency
  artistPaymentType: string;
  travelSupport: boolean | null;
  travelSupportDetails: string;
  // Routing (create mode)
  routingType: "external" | "pipeline";
  isFeatured: boolean;
  showBadges: boolean;
  // Pipeline step 2
  questions: PipelineQuestion[];
  artistDocs: PipelineConfig["artist_documents"];
  termsPdfUrl: string | null;
  // Submitter contact (create mode)
  submitterEmail: string;
  // Admin-only: recurring schedule
  isRecurring: boolean;
  recurrencePattern: RecurrencePattern | "";
  recurrenceOpenDay: string;
  recurrenceCloseDay: string;
  recurrenceEndDate: string;
}

export function defaultFormData(partialOrganiser = ""): OpportunityFormData {
  return {
    title: "",
    organiser: partialOrganiser,
    organiserProfileId: null,
    organiserLinkTouched: false,
    caption: "",
    fullDescription: "",
    url: "",
    source: "",
    sourceUrl: "",
    applicationLinks: [],
    contactEmail: "",
    claimEmail: "",
    claimContactName: "",
    claimCurrentTool: "",
    type: "Grant",
    country: "NZ",
    city: "",
    opensAt: "",
    deadline: "",
    eventDate: "",
    eventTime: "",
    eventVenue: "",
    eventLabel: "",
    fundingRange: "",
    featuredImageUrl: "",
    secondaryImageUrl: "",
    selectedDisciplines: [],
    selectedCareerStages: [],
    selectedTags: [],
    tagsInput: "",
    disciplinesInput: "",
    entryFee: "",
    entryFeeCurrency: "NZD",
    grantType: "",
    recipientsCount: "",
    artistPaymentType: "",
    travelSupport: null,
    travelSupportDetails: "",
    routingType: "external",
    isFeatured: false,
    showBadges: true,
    questions: [],   // smart defaults applied on step 2 entry
    artistDocs: ["cv", "bio"],
    termsPdfUrl: null,
    submitterEmail: "",
    isRecurring: false,
    recurrencePattern: "",
    recurrenceOpenDay: "",
    recurrenceCloseDay: "",
    recurrenceEndDate: "",
  };
}

/** Initialise OpportunityFormData from an existing Opportunity (for admin edit) */
export function oppToFormData(opp: Opportunity): OpportunityFormData {
  const cats = opp.sub_categories ?? [];
  const disciplineSet = new Set(DISCIPLINES);
  const careerSet = new Set(CAREER_STAGE_TAGS);

  // Disciplines come from sub_categories
  const selectedDisciplines = cats.filter((t) => disciplineSet.has(t));

  // Career stages: prefer new column, fall back to sub_categories for old data
  const selectedCareerStages = (opp.career_stage ?? []).length > 0
    ? (opp.career_stage ?? [])
    : cats.filter((t) => careerSet.has(t));

  // Freeform tags: prefer new column, fall back to remaining sub_categories tags (old eligibility/focus)
  const knownTags = new Set([...selectedDisciplines, ...selectedCareerStages]);
  const selectedTags = (opp.tags ?? []).length > 0
    ? (opp.tags ?? [])
    : cats.filter((t) => !knownTags.has(t));

  const pc = opp.pipeline_config as PipelineConfig | null;

  return {
    title: opp.title ?? "",
    organiser: opp.organiser ?? "",
    organiserProfileId: opp.organiser_profile_id ?? null,
    organiserLinkTouched: false,
    caption: opp.caption ?? "",
    fullDescription: opp.full_description ?? "",
    url: opp.url ?? "",
    source: opp.source ?? "",
    sourceUrl: opp.source_url ?? "",
    applicationLinks: opp.application_links?.length
      ? opp.application_links
      : opp.url
      ? [{ label: "Apply on Official Site", url: opp.url }]
      : [],
    contactEmail: opp.contact_email ?? "",
    claimEmail: opp.claim_email ?? "",
    claimContactName: opp.claim_contact_name ?? "",
    claimCurrentTool: opp.claim_current_tool ?? "",
    type: opp.type ?? "Grant",
    country: opp.country ?? "NZ",
    city: opp.city ?? "",
    opensAt: opp.opens_at ?? "",
    deadline: opp.deadline ?? "",
    eventDate: opp.event_date ?? "",
    eventTime: opp.event_time?.slice(0, 5) ?? "",
    eventVenue: opp.event_venue ?? "",
    eventLabel: opp.event_label ?? "",
    fundingRange: opp.funding_range ?? "",
    featuredImageUrl: opp.featured_image_url ?? "",
    secondaryImageUrl: opp.secondary_image_url ?? "",
    selectedDisciplines,
    selectedCareerStages,
    selectedTags,
    tagsInput: "",
    disciplinesInput: "",
    entryFee: opp.entry_fee_local != null ? String(opp.entry_fee_local) : (opp.entry_fee != null ? String(opp.entry_fee) : ""),
    entryFeeCurrency: opp.entry_fee_currency ?? "NZD",
    grantType: opp.grant_type ?? "",
    recipientsCount: opp.recipients_count != null ? String(opp.recipients_count) : "",
    artistPaymentType: opp.artist_payment_type ?? "",
    travelSupport: opp.travel_support ?? null,
    travelSupportDetails: opp.travel_support_details ?? "",
    routingType: (opp.routing_type as "external" | "pipeline") ?? "external",
    isFeatured: opp.is_featured ?? false,
    showBadges: opp.show_badges_in_submission ?? true,
    questions: pc?.questions?.length
      ? pc.questions
      : [
          { id: crypto.randomUUID(), label: "Tell us about your practice", type: "long_text", required: true },
          { id: crypto.randomUUID(), label: "Why are you applying for this opportunity?", type: "long_text", required: true },
        ],
    artistDocs: pc?.artist_documents ?? ["cv", "bio"],
    termsPdfUrl: pc?.terms_pdf_url ?? null,
    submitterEmail: "",
    isRecurring: opp.is_recurring ?? false,
    recurrencePattern: opp.recurrence_pattern ?? "",
    recurrenceOpenDay: opp.recurrence_open_day != null ? String(opp.recurrence_open_day) : "",
    recurrenceCloseDay: opp.recurrence_close_day != null ? String(opp.recurrence_close_day) : "",
    recurrenceEndDate: opp.recurrence_end_date ?? "",
  };
}

// ── Sub-components ─────────────────────────────────────────────────────────────

const FIELD = "w-full border border-black bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-black";

export function TagButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-xs px-2.5 py-1 border leading-none transition-colors ${
        active ? "border-black bg-black text-white" : "border-black bg-background hover:bg-muted"
      }`}
    >
      {label}
    </button>
  );
}

// ── Typeahead chip input ───────────────────────────────────────────────────────

function TagTypeahead({
  placeholder,
  suggestions,
  selected,
  onChange,
}: {
  placeholder: string;
  suggestions: string[];
  selected: string[];
  onChange: (tags: string[]) => void;
}) {
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);

  const filtered = input.trim().length > 0
    ? suggestions.filter(
        (s) => s.toLowerCase().includes(input.toLowerCase()) && !selected.includes(s)
      )
    : suggestions.filter((s) => !selected.includes(s)).slice(0, 8);

  const trimmed = input.trim();
  const exactMatch = suggestions.some((s) => s.toLowerCase() === trimmed.toLowerCase());
  const showAdd = trimmed.length > 0 && !selected.includes(trimmed) && !exactMatch;

  function addTag(tag: string) {
    const t = tag.trim();
    if (t && !selected.includes(t)) onChange([...selected, t]);
    setInput("");
    setOpen(false);
  }

  function removeTag(tag: string) {
    onChange(selected.filter((t) => t !== tag));
  }

  return (
    <div className="space-y-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => removeTag(tag)}
              className="text-xs px-2.5 py-1 border border-black bg-black text-white leading-none flex items-center gap-1.5 hover:bg-stone-800 transition-colors"
            >
              {tag} <X className="w-2.5 h-2.5" />
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <input
          type="text"
          value={input}
          onChange={(e) => { setInput(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (trimmed) addTag(trimmed); }
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder={placeholder}
          className={FIELD}
        />
        {open && (filtered.length > 0 || showAdd) && (
          <div className="absolute z-20 left-0 right-0 top-full mt-px border border-black bg-background shadow-md max-h-48 overflow-y-auto">
            {filtered.map((s) => (
              <button
                key={s}
                type="button"
                onMouseDown={() => addTag(s)}
                className="w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors"
              >
                {s}
              </button>
            ))}
            {showAdd && (
              <button
                type="button"
                onMouseDown={() => addTag(trimmed)}
                className="w-full text-left px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors border-t border-black/10"
              >
                Add &ldquo;{trimmed}&rdquo;
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── AI opportunity parser ─────────────────────────────────────────────────────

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
  email?: string;
  contact_name?: string | null;
  application_url?: string;
  /** Suggested from where the apply link points (lib/application-tool). */
  application_tool?: string | null;
  /** Set by /api/parse-opportunity from the domain, not by the model. */
  source?: string | null;
  source_url?: string | null;
  type_specific?: {
    duration?: string;
    stipend?: string;
    accommodation?: boolean;
    prize_value?: string;
    budget?: string;
    artist_fee?: string;
    salary?: string;
    contract_type?: string;
  };
}

function mapParsedToFormData(parsed: ParsedOpportunity): Partial<OpportunityFormData> {
  const updates: Partial<OpportunityFormData> = {};
  if (parsed.title) updates.title = parsed.title;
  if (parsed.organisation) updates.organiser = parsed.organisation;
  if (parsed.caption) updates.caption = parsed.caption.slice(0, CAPTION_MAX);
  if (parsed.full_description) updates.fullDescription = parsed.full_description;
  if (parsed.type && FORM_TYPES.some((t) => t.value === parsed.type)) updates.type = parsed.type;
  if (parsed.country && ["NZ", "AUS", "Global"].includes(parsed.country)) updates.country = parsed.country;
  if (parsed.opens_at) updates.opensAt = parsed.opens_at;
  if (parsed.deadline) updates.deadline = parsed.deadline;
  if (parsed.event_date) {
    updates.eventDate = parsed.event_date;
    if (parsed.event_time) updates.eventTime = parsed.event_time.slice(0, 5);
    if (parsed.event_venue) updates.eventVenue = parsed.event_venue;
    if (parsed.event_label) updates.eventLabel = parsed.event_label;
  }
  if (parsed.city) updates.city = parsed.city;
  if (parsed.funding_range) updates.fundingRange = parsed.funding_range;
  if (parsed.entry_fee != null) updates.entryFee = String(parsed.entry_fee);
  if (parsed.disciplines?.length) {
    updates.selectedDisciplines = parsed.disciplines.filter((d) => DISCIPLINES.includes(d));
  }
  if (parsed.career_stage?.length) updates.selectedCareerStages = parsed.career_stage;
  if (parsed.tags?.length) updates.selectedTags = parsed.tags;
  // The address printed on the organiser's page is the listing's contact, and the
  // natural first guess for claim outreach. (It used to land in the submitter field.)
  if (parsed.email) {
    updates.contactEmail = parsed.email;
    updates.claimEmail = parsed.email;
  }
  if (parsed.contact_name) updates.claimContactName = parsed.contact_name;
  if (parsed.application_tool) updates.claimCurrentTool = parsed.application_tool;
  if (parsed.application_url) {
    updates.url = parsed.application_url;
    updates.applicationLinks = [{ label: "Apply on Official Site", url: parsed.application_url }];
  }
  // Attribution: only ever set here, never cleared — a re-parse that fails to
  // recognise the domain shouldn't wipe a source the admin picked by hand.
  if (parsed.source) updates.source = parsed.source;
  if (parsed.source_url) updates.sourceUrl = parsed.source_url;
  const ts = parsed.type_specific;
  if (ts) {
    if (ts.duration) updates.grantType = ts.duration;
    if (ts.accommodation != null) updates.travelSupport = ts.accommodation;
  }
  return updates;
}

function OpportunityParser({
  onParsed,
}: {
  onParsed: (updates: Partial<OpportunityFormData>, source: string) => void;
}) {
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
      const updates = mapParsedToFormData(data as ParsedOpportunity);
      const sourceLabel = inputType === "url" ? "URL" : inputType === "text" ? "text" : "PDF";
      onParsed(updates, sourceLabel);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse. Try pasting the text directly.");
    } finally {
      setParsing(false);
    }
  }

  return (
    <>
      <style>{`
        @keyframes parser-shimmer {
          0%   { background-position: -200% 0; }
          100% { background-position:  200% 0; }
        }
        .parser-loading {
          background: linear-gradient(
            90deg,
            #f0efe8 25%,
            #fafaf9 50%,
            #f0efe8 75%
          );
          background-size: 200% 100%;
          animation: parser-shimmer 1.5s ease-in-out infinite;
        }
      `}</style>

      {parsing ? (
        <div className="parser-loading border border-black/20 flex items-center justify-center" style={{ minHeight: "120px" }}>
          <span className="text-sm text-muted-foreground">Extracting details…</span>
        </div>
      ) : (
        <div className="border border-black/30 bg-blue-50/20 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Autofill from URL, text, or PDF
            </p>
          </div>

          {/* Mode tabs */}
          <div className="flex gap-1.5">
            {(["url", "text", "file"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`text-xs px-3 py-1 border leading-none transition-colors ${
                  mode === m ? "bg-black text-white border-black" : "border-black/40 hover:border-black"
                }`}
              >
                {m === "url" ? "URL" : m === "text" ? "Text" : "PDF"}
              </button>
            ))}
          </div>

          {mode === "url" && (
            <div className="flex gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); if (urlInput.trim()) parse("url", urlInput.trim()); }
                }}
                placeholder="Paste opportunity URL…"
                className={`${FIELD} flex-1`}
              />
              <button
                type="button"
                onClick={() => urlInput.trim() && parse("url", urlInput.trim())}
                disabled={!urlInput.trim()}
                className="border border-black px-3 py-2 text-xs hover:bg-muted transition-colors disabled:opacity-40 whitespace-nowrap"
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
                placeholder="Paste the opportunity description, eligibility criteria, funding details…"
                className={`${FIELD} resize-none`}
              />
              <button
                type="button"
                onClick={() => textInput.trim() && parse("text", textInput.trim())}
                disabled={!textInput.trim()}
                className="border border-black px-3 py-2 text-xs hover:bg-muted transition-colors disabled:opacity-40"
              >
                Autofill
              </button>
            </div>
          )}

          {mode === "file" && (
            <div>
              <div
                onClick={() => fileRef.current?.click()}
                onDrop={(e) => {
                  e.preventDefault();
                  setFileDragOver(false);
                  const f = e.dataTransfer.files[0];
                  if (f?.type === "application/pdf") parse("file", f);
                }}
                onDragOver={(e) => { e.preventDefault(); setFileDragOver(true); }}
                onDragLeave={() => setFileDragOver(false)}
                className={`border border-dashed border-black/40 p-6 text-center cursor-pointer text-xs text-muted-foreground transition-colors ${
                  fileDragOver ? "bg-muted" : "hover:bg-muted/40"
                }`}
              >
                Drop a PDF here, or click to browse
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) parse("file", f); }}
              />
            </div>
          )}

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      )}
    </>
  );
}

// ── Smart pipeline defaults ────────────────────────────────────────────────────

export function getDefaultPipelineSetup(type: string): {
  questions: PipelineQuestion[];
  artistDocs: PipelineConfig["artist_documents"];
} {
  const q = (label: string, qType: PipelineQuestion["type"], required: boolean): PipelineQuestion => ({
    id: crypto.randomUUID(), label, type: qType, required,
  });

  switch (type) {
    case "Grant":
      return {
        questions: [
          q("Describe the project you're seeking funding for", "long_text", true),
          q("How will the funding be used?", "long_text", true),
          q("Upload a project budget or supporting documents", "file_upload", false),
        ],
        artistDocs: ["cv", "bio", "portfolio"],
      };
    case "Residency":
      return {
        questions: [
          q("What work do you plan to develop during the residency?", "long_text", true),
          q("Why is this residency important to your practice right now?", "long_text", true),
        ],
        artistDocs: ["cv", "bio", "portfolio"],
      };
    case "Commission":
    case "Public Art":
      return {
        questions: [
          q("Describe your proposed response to this brief", "long_text", true),
          q("Relevant experience for this type of commission", "long_text", true),
          q("Upload supporting images of past work", "file_upload", true),
        ],
        artistDocs: ["cv", "bio", "portfolio"],
      };
    case "Prize":
      return {
        questions: [
          q("Artist statement for submitted work(s)", "long_text", true),
          q("Upload work image(s)", "file_upload", true),
        ],
        artistDocs: ["cv", "bio"],
      };
    case "Open Call":
      return {
        questions: [
          q("Describe the work or proposal you're submitting", "long_text", true),
          q("Upload work images", "file_upload", true),
        ],
        artistDocs: ["cv", "bio", "portfolio"],
      };
    case "Job / Employment":
      return {
        questions: [
          q("Why are you interested in this role?", "long_text", true),
          q("Relevant experience and skills", "long_text", true),
        ],
        artistDocs: ["cv", "bio"],
      };
    default:
      return {
        questions: [
          q("Tell us about your practice", "long_text", true),
          q("Why are you applying for this opportunity?", "long_text", true),
        ],
        artistDocs: ["cv", "bio"],
      };
  }
}

function SortableQuestionCard({
  q,
  idx,
  onUpdate,
  onDelete,
}: {
  q: PipelineQuestion;
  idx: number;
  onUpdate: (updated: PipelineQuestion) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: q.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="border border-black p-3 space-y-2 bg-background">
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="mt-1 text-muted-foreground cursor-grab active:cursor-grabbing"
          aria-label="Drag to reorder"
        >
          <GripVertical className="w-4 h-4" />
        </button>
        <input
          type="text"
          value={q.label}
          onChange={(e) => onUpdate({ ...q, label: e.target.value })}
          placeholder={`Question ${idx + 1}`}
          className="flex-1 border-0 border-b border-black/20 bg-transparent text-sm py-0.5 focus:outline-none focus:border-black"
        />
        <button
          type="button"
          onClick={onDelete}
          className="text-muted-foreground hover:text-foreground mt-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 ml-6">
        {(["short_text", "long_text", "file_upload", "checkbox"] as const).map((val) => (
          <button
            key={val}
            type="button"
            onClick={() => onUpdate({ ...q, type: val })}
            className={`text-xs px-2 py-0.5 border leading-none transition-colors ${
              q.type === val ? "border-black bg-black text-white" : "border-black/30 hover:border-black"
            }`}
          >
            {val === "short_text" ? "Short text" : val === "long_text" ? "Long text" : val === "file_upload" ? "File upload" : "Checkbox"}
          </button>
        ))}
      </div>
      {q.type === "file_upload" && (
        <input
          type="text"
          value={q.file_label ?? ""}
          onChange={(e) => onUpdate({ ...q, file_label: e.target.value || undefined })}
          placeholder="What file are you requesting? e.g. Portfolio PDF"
          className="ml-6 w-full border border-black/20 bg-background px-2 py-1 text-xs focus:outline-none focus:border-black"
        />
      )}
      {q.type === "checkbox" && (
        <p className="ml-6 text-xs text-muted-foreground">
          The label above is the statement the artist confirms by ticking.
        </p>
      )}
      {q.type !== "checkbox" && (
        <div className="flex items-center gap-2 ml-6">
          <input
            type="checkbox"
            id={`req-${q.id}`}
            checked={q.required}
            onChange={(e) => onUpdate({ ...q, required: e.target.checked })}
          />
          <label htmlFor={`req-${q.id}`} className="text-xs text-muted-foreground cursor-pointer">
            Required
          </label>
        </div>
      )}
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-t-2 border-black pt-6 pb-2 space-y-0 mt-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-5">{label}</p>
      {children}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-black/20 pt-4 pb-4 space-y-1.5">
      <Label className="text-xs font-semibold uppercase tracking-widest">{label}</Label>
      {children}
    </div>
  );
}

// ── Cycle preview helper ───────────────────────────────────────────────────────

function nextCyclePreview(
  pattern: RecurrencePattern | "",
  openDay: string,
  closeDay: string,
  currentOpensAt: string,
  currentDeadline: string,
): string | null {
  if (!pattern || pattern === "custom") return null;
  const months = INTERVAL_MONTHS[pattern];
  if (!months) return null;

  const fmt = (d: Date) => d.toLocaleDateString("en-NZ", { day: "numeric", month: "long" });

  if (currentDeadline) {
    const base = new Date(currentDeadline + "T00:00:00");
    const nextDeadline = addMonths(base, months);
    if (currentOpensAt) {
      const nextOpen = addMonths(new Date(currentOpensAt + "T00:00:00"), months);
      return `Next round opens ${fmt(nextOpen)}, closes ${fmt(nextDeadline)}`;
    }
    return `Next deadline ${fmt(nextDeadline)}`;
  }

  const od = parseInt(openDay, 10);
  const cd = parseInt(closeDay, 10);
  if (od >= 1 && cd >= 1) {
    const today = new Date();
    let nextOpen = new Date(today.getFullYear(), today.getMonth(), od);
    if (nextOpen <= today) nextOpen = new Date(today.getFullYear(), today.getMonth() + 1, od);
    let nextClose = new Date(nextOpen.getFullYear(), nextOpen.getMonth(), cd);
    if (nextClose < nextOpen) nextClose = new Date(nextClose.getFullYear(), nextClose.getMonth() + 1, cd);
    return `Next round opens ${fmt(nextOpen)}, closes ${fmt(nextClose)}`;
  }

  return null;
}

// ── Pipeline preview modal ─────────────────────────────────────────────────────

const DOC_LABELS: Record<string, string> = {
  cv: "Artist CV (PDF)",
  bio: "Artist statement",
  portfolio: "Portfolio images",
  available_works: "Available works",
};

function PipelinePreviewModal({
  questions,
  artistDocs,
  termsPdfUrl,
  onClose,
}: {
  questions: PipelineQuestion[];
  artistDocs: PipelineConfig["artist_documents"];
  termsPdfUrl: string | null;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-background border border-black w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 flex items-center justify-between px-6 py-4 border-b border-black bg-background z-10">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-widest">Artist view: Application form</h2>
            <p className="text-xs text-muted-foreground mt-0.5">This is how the form appears to applicants. Read-only preview.</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground ml-4">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-6 space-y-6">
          {artistDocs.length > 0 && (
            <div className="border border-black/10 bg-muted/30 p-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Included from your profile</p>
              <ul className="space-y-1">
                {artistDocs.map((doc) => (
                  <li key={doc} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="text-green-600 font-bold">✓</span>
                    {DOC_LABELS[doc] ?? doc}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {questions.map((q, i) => (
            <div key={q.id} className="space-y-1.5">
              {q.type === "checkbox" ? (
                <label className="flex items-start gap-2 cursor-not-allowed opacity-60">
                  <input type="checkbox" disabled className="mt-0.5 shrink-0" />
                  <span className="text-sm">{q.label || `Confirmation ${i + 1}`}{q.required && <span className="text-destructive ml-0.5">*</span>}</span>
                </label>
              ) : (
                <>
                  <p className="text-sm font-medium">
                    {q.label || `Question ${i + 1}`}
                    {q.required && <span className="text-destructive ml-0.5">*</span>}
                  </p>
                  {q.type === "short_text" && (
                    <input
                      type="text"
                      disabled
                      placeholder="Your answer…"
                      className="w-full border border-black/20 bg-background px-3 py-2 text-sm text-muted-foreground cursor-not-allowed"
                    />
                  )}
                  {q.type === "long_text" && (
                    <textarea
                      disabled
                      rows={4}
                      placeholder="Your answer…"
                      className="w-full border border-black/20 bg-background px-3 py-2 text-sm text-muted-foreground cursor-not-allowed resize-none"
                    />
                  )}
                  {q.type === "file_upload" && (
                    <div className="border border-dashed border-black/30 p-4 text-center text-xs text-muted-foreground">
                      {q.file_label ? `Upload: ${q.file_label}` : "Upload file"}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}

          {termsPdfUrl && (
            <div className="border-t border-black/10 pt-4">
              <a
                href={termsPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs underline underline-offset-2 text-muted-foreground"
              >
                Download terms & conditions (PDF)
              </a>
            </div>
          )}

          <p className="text-xs text-muted-foreground pt-2 border-t border-black/10">
            Artists apply using their Patronage profile: portfolio, bio, and CV already on file.
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

interface OpportunityFormProps {
  value: OpportunityFormData;
  onChange: (updates: Partial<OpportunityFormData>) => void;
  /** "create" = partner submission form (routing choice, featured, submitter email, preview)
   *  "admin"  = admin edit modal (artist payment, travel support 3-state, recurring) */
  mode: "create" | "admin";
  /** Current step — only relevant in create mode with pipeline routing */
  step?: 1 | 2;
  /** Image upload — parent handles uploading to storage, returns public URL */
  onImgUpload: (file: File) => Promise<string | null>;
  /** Terms PDF upload — only needed in create/pipeline mode */
  onTermsUpload?: (file: File) => Promise<string | null>;
  /** Auto-save callback — if provided, debounces saves 10s after last change */
  onAutoSave?: (data: OpportunityFormData) => Promise<void>;
  /** Show the "@" partner picker on the organiser field. Defaults to admin mode only. */
  canLinkOrganiser?: boolean;
}

export function OpportunityForm({
  value,
  onChange,
  mode,
  step = 1,
  onImgUpload,
  onTermsUpload,
  onAutoSave,
  canLinkOrganiser = mode === "admin",
}: OpportunityFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const secondaryFileInputRef = useRef<HTMLInputElement>(null);
  const termsFileRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [imgUploading, setImgUploading] = useState(false);
  const [secondaryImgUploading, setSecondaryImgUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [secondaryDragOver, setSecondaryDragOver] = useState(false);
  const [termsUploading, setTermsUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [autofillSource, setAutofillSource] = useState<string | null>(null);

  // ── Auto-save ──────────────────────────────────────────────────────────────
  const hasMountedRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<Date | null>(null);

  useEffect(() => {
    if (!onAutoSave) return;
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(async () => {
      setDraftSaving(true);
      try {
        await onAutoSave(value);
        setDraftSavedAt(new Date());
      } catch { /* silently ignore auto-save errors */ } finally {
        setDraftSaving(false);
      }
    }, 10000);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const set = (updates: Partial<OpportunityFormData>) => onChange(updates);

  // Keep the legacy single `url` populated from the first link so cards, SEO,
  // and schema.org keep working when an opportunity has multiple apply buttons.
  function setLinks(links: ApplicationLink[]) {
    set({
      applicationLinks: links,
      url: links.find((l) => l.url.trim())?.url.trim() ?? "",
    });
  }

  function toggleTag(tag: string, field: "selectedDisciplines" | "selectedCareerStages") {
    const current = value[field] as string[];
    set({ [field]: current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag] });
  }

  function toggleDoc(val: PipelineConfig["artist_documents"][number]) {
    const prev = value.artistDocs as string[];
    set({
      artistDocs: (prev.includes(val)
        ? prev.filter((d) => d !== val)
        : [...prev, val]) as PipelineConfig["artist_documents"],
    });
  }

  function updateQuestion(updated: PipelineQuestion) {
    set({ questions: value.questions.map((q) => (q.id === updated.id ? updated : q)) });
  }

  function deleteQuestion(id: string) {
    set({ questions: value.questions.filter((q) => q.id !== id) });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIdx = value.questions.findIndex((q) => q.id === active.id);
      const newIdx = value.questions.findIndex((q) => q.id === over.id);
      set({ questions: arrayMove(value.questions, oldIdx, newIdx) });
    }
  }

  async function handleImageFile(file: File) {
    setImgUploading(true);
    try {
      const url = await onImgUpload(file);
      if (url) set({ featuredImageUrl: url });
    } finally {
      setImgUploading(false);
    }
  }

  async function handleSecondaryImageFile(file: File) {
    setSecondaryImgUploading(true);
    try {
      const url = await onImgUpload(file);
      if (url) set({ secondaryImageUrl: url });
    } finally {
      setSecondaryImgUploading(false);
    }
  }

  async function handleTermsFile(file: File) {
    if (!onTermsUpload) return;
    setTermsUploading(true);
    try {
      const url = await onTermsUpload(file);
      if (url) set({ termsPdfUrl: url });
    } finally {
      setTermsUploading(false);
    }
  }

  const fundingMeta = getFundingFieldMeta(value.type);

  // ── Step 1 ────────────────────────────────────────────────────────────────

  const step1 = (
    <>
      {/* ── Auto-save indicator ───────────────────────────────────────── */}
      {onAutoSave && (
        <div className="h-5 flex items-center">
          {draftSaving && (
            <p className="text-xs text-muted-foreground">Saving draft…</p>
          )}
          {!draftSaving && draftSavedAt && (
            <p className="text-xs text-muted-foreground">
              Draft saved at {draftSavedAt.toLocaleTimeString("en-NZ", { hour: "2-digit", minute: "2-digit" })}
            </p>
          )}
        </div>
      )}

      {/* ── AI Parser (create + admin mode) ─────────────────────────── */}
      {(mode === "create" || mode === "admin") && (
        <div className="border-t-2 border-black pt-6 mt-8">
          {autofillSource ? (
            <div className="flex items-center justify-between bg-blue-50 border border-blue-200 px-4 py-2.5 text-sm">
              <span className="text-blue-800">
                Autofilled from {autofillSource}. Review and edit below.
              </span>
              <button
                type="button"
                onClick={() => setAutofillSource(null)}
                className="text-xs text-blue-600 underline underline-offset-2 hover:text-blue-800 ml-4 shrink-0"
              >
                Try another
              </button>
            </div>
          ) : (
            <OpportunityParser
              onParsed={(updates, source) => {
                set(updates);
                setAutofillSource(source);
              }}
            />
          )}
        </div>
      )}

      {/* ── Section 1: Opportunity Type ──────────────────────────────── */}
      <Section label="Opportunity Type">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {FORM_TYPES.map(({ label, value: val, desc }) => (
            <button
              key={val}
              type="button"
              onClick={() => set({ type: val })}
              className={`text-left p-3 border transition-colors ${
                value.type === val
                  ? "border-black bg-black text-white"
                  : "border-black bg-background hover:bg-muted"
              }`}
            >
              <p className="text-sm font-semibold">{label}</p>
              <p className={`text-xs mt-0.5 leading-snug ${
                value.type === val ? "text-white/70" : "text-muted-foreground"
              }`}>{desc}</p>
            </button>
          ))}
        </div>
      </Section>

      {/* ── Section 2: Basic Information ──────────────────────────────── */}
      <Section label="Basic Information">
        <Field label="Title *">
          <input
            type="text"
            value={value.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="e.g. Creative Communities Scheme 2026"
            required
            className={FIELD}
          />
        </Field>

        <Field label="Organisation / Funder *">
          <OrganiserField
            allowLink={canLinkOrganiser}
            allowCreate={mode === "admin"}
            value={value.organiser}
            linkedProfileId={value.organiserProfileId}
            onChange={(organiser, organiserProfileId) =>
              set({
                organiser,
                organiserProfileId,
                organiserLinkTouched:
                  value.organiserLinkTouched || organiserProfileId !== value.organiserProfileId,
              })
            }
            className={FIELD}
          />
        </Field>

        <Field label={`Caption (shown on card, max ${CAPTION_MAX} characters)`}>
          <textarea
            value={value.caption}
            onChange={(e) => set({ caption: e.target.value })}
            rows={2}
            maxLength={CAPTION_MAX}
            placeholder="One-sentence summary of the opportunity…"
            className={`${FIELD} resize-none overflow-hidden`}
            onInput={e => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }}
          />
          <p className="text-xs text-muted-foreground tabular-nums text-right">
            {value.caption.length}/{CAPTION_MAX}
          </p>
        </Field>

        <Field label="Country">
          <select
            value={value.country}
            onChange={(e) => set({ country: e.target.value })}
            className={FIELD}
          >
            {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
      </Section>

      {/* ── Section 3: Dates & Funding ────────────────────────────────── */}
      <Section label="Dates & Funding">
        <div className="grid grid-cols-1 sm:grid-cols-2">
          <Field label="Opening Date">
            <input
              type="date"
              value={value.opensAt}
              onChange={(e) => set({ opensAt: e.target.value })}
              className={FIELD}
            />
          </Field>
          <Field label="Deadline">
            <input
              type="date"
              value={value.deadline}
              onChange={(e) => set({ deadline: e.target.value })}
              className={FIELD}
            />
          </Field>
        </div>

        {/* Optional event: lists the opportunity in Explore > Events too. */}
        <div className="grid grid-cols-1 sm:grid-cols-2">
          <Field label="Opening night or event date (optional)">
            <input
              type="date"
              value={value.eventDate}
              onChange={(e) => set({ eventDate: e.target.value })}
              className={FIELD}
            />
          </Field>
          {value.eventDate && (
            <Field label="Event time">
              <input
                type="time"
                value={value.eventTime}
                onChange={(e) => set({ eventTime: e.target.value })}
                className={FIELD}
              />
            </Field>
          )}
        </div>
        {value.eventDate && (
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <Field label="What is it">
              <input
                type="text"
                value={value.eventLabel}
                onChange={(e) => set({ eventLabel: e.target.value })}
                maxLength={60}
                placeholder="Opening night"
                className={FIELD}
              />
            </Field>
            <Field label="Where">
              <input
                type="text"
                value={value.eventVenue}
                onChange={(e) => set({ eventVenue: e.target.value })}
                maxLength={200}
                placeholder="Venue, town"
                className={FIELD}
              />
            </Field>
          </div>
        )}

        {showField(value.type, "funding") && (
          <Field label={fundingMeta.label}>
            <input
              type="text"
              value={value.fundingRange}
              onChange={(e) => set({ fundingRange: e.target.value })}
              placeholder={fundingMeta.placeholder}
              className={FIELD}
            />
          </Field>
        )}

        {showField(value.type, "recipients") && (
          <Field label={value.type === "Prize" ? "Number of Winners" : "Number of Recipients"}>
            <input
              type="number"
              min={1}
              value={value.recipientsCount}
              onChange={(e) => set({ recipientsCount: e.target.value })}
              placeholder="e.g. 3"
              className={FIELD}
            />
          </Field>
        )}

        {showField(value.type, "entryFee") && (
          <Field label={value.entryFeeCurrency && value.entryFeeCurrency !== "NZD" ? `Entry Fee (${value.entryFeeCurrency})` : "Entry Fee"}>
            <div className="flex gap-2">
              <select
                value={value.entryFeeCurrency}
                onChange={(e) => set({ entryFeeCurrency: e.target.value })}
                style={{ width: "5.5rem", flexShrink: 0 }}
                className={FIELD}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                step="0.01"
                value={value.entryFee}
                onChange={(e) => set({ entryFee: e.target.value })}
                placeholder="0 for free, leave blank if unknown"
                className={FIELD}
                style={{ flex: 1, minWidth: 0 }}
              />
            </div>
            {value.entryFeeCurrency && value.entryFeeCurrency !== "NZD" ? (
              <p className="text-xs text-muted-foreground mt-1">Will be converted to NZD equivalent on save.</p>
            ) : (
              <p className="text-xs text-muted-foreground mt-1">Enter 0 if there is no entry fee.</p>
            )}
          </Field>
        )}

        {showField(value.type, "grantSubtype") && (
          <Field label="Grant Type">
            <select
              value={value.grantType}
              onChange={(e) => set({ grantType: e.target.value })}
              className={FIELD}
            >
              <option value="">– Select –</option>
              {GRANT_SUBTYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
        )}

        {showField(value.type, "duration") && (
          <Field label="Residency Duration">
            <input
              type="text"
              value={value.grantType}
              onChange={(e) => set({ grantType: e.target.value })}
              placeholder="e.g. 3 months"
              className={FIELD}
            />
          </Field>
        )}

        {showField(value.type, "contractType") && (
          <Field label="Contract Type">
            <select
              value={value.grantType}
              onChange={(e) => set({ grantType: e.target.value })}
              className={FIELD}
            >
              <option value="">– Select –</option>
              {CONTRACT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
        )}

        <Field label="Artist payment">
          <select
            value={value.artistPaymentType}
            onChange={(e) => set({ artistPaymentType: e.target.value })}
            className={FIELD}
          >
            <option value="">– None / N/A –</option>
            {ARTIST_PAYMENT_OPTIONS.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </Field>

        {showField(value.type, "accommodation") && (
          <Field label="Travel / Accommodation Support">
            <div className="flex gap-3">
              {([{ val: null, label: "Unknown" }, { val: true, label: "Yes" }, { val: false, label: "No" }] as const).map(({ val, label }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => set({ travelSupport: val })}
                  className={`text-xs px-3 py-1.5 border leading-none transition-colors ${
                    value.travelSupport === val
                      ? "border-black bg-black text-white"
                      : "border-black hover:bg-muted"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {value.travelSupport && (
              <input
                type="text"
                value={value.travelSupportDetails}
                onChange={(e) => set({ travelSupportDetails: e.target.value })}
                placeholder="e.g. flights + accommodation covered"
                className={`${FIELD} mt-2`}
              />
            )}
          </Field>
        )}
      </Section>

      {/* ── Recurring schedule ────────────────────────────────────────── */}
      <div className="space-y-4 border border-black/20 p-4 bg-muted/20 mt-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest">Recurring Opportunity</p>
            {mode === "create" && (
              <p className="text-xs text-muted-foreground mt-0.5">This opportunity opens on a repeating schedule</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => set({ isRecurring: !value.isRecurring })}
            className={`relative w-10 h-5 rounded-full transition-colors ${value.isRecurring ? "bg-black" : "bg-stone-300"}`}
            aria-pressed={value.isRecurring}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                value.isRecurring ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {value.isRecurring && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-widest">Frequency</label>
              <select
                value={value.recurrencePattern}
                onChange={(e) => set({ recurrencePattern: e.target.value as RecurrencePattern | "" })}
                className={FIELD}
              >
                <option value="">– Select frequency –</option>
                {RECURRENCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>

            {mode === "admin" && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-widest">
                    Opens on day
                    <span className="text-muted-foreground font-normal normal-case tracking-normal"> of month</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={value.recurrenceOpenDay}
                    onChange={(e) => set({ recurrenceOpenDay: e.target.value })}
                    placeholder="e.g. 1"
                    className={FIELD}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-widest">
                    Closes on day
                    <span className="text-muted-foreground font-normal normal-case tracking-normal"> of month</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={value.recurrenceCloseDay}
                    onChange={(e) => set({ recurrenceCloseDay: e.target.value })}
                    placeholder="e.g. 15"
                    className={FIELD}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-widest">
                Schedule ends
                <span className="text-muted-foreground font-normal normal-case tracking-normal"> (leave blank for indefinite)</span>
              </label>
              <input
                type="date"
                value={value.recurrenceEndDate}
                onChange={(e) => set({ recurrenceEndDate: e.target.value })}
                className={FIELD}
              />
            </div>

            {mode === "admin" && (() => {
              const preview = nextCyclePreview(
                value.recurrencePattern,
                value.recurrenceOpenDay,
                value.recurrenceCloseDay,
                value.opensAt,
                value.deadline,
              );
              return preview ? (
                <p className="text-xs text-muted-foreground bg-background border border-black/10 px-3 py-2">
                  {preview}
                </p>
              ) : null;
            })()}
          </div>
        )}
      </div>

      {/* ── Section 4: Location ───────────────────────────────────────── */}
      <Section label="Location">
        <Field label="City / Location">
          <input
            type="text"
            value={value.city}
            onChange={(e) => set({ city: e.target.value })}
            placeholder="e.g. Auckland, Wellington, or Remote"
            className={FIELD}
          />
        </Field>
      </Section>

      {/* ── Section 5: Tags ───────────────────────────────────────────── */}
      <Section label="Tags">
        <Field label="Disciplines">
          <p className="text-xs text-muted-foreground -mt-0.5 mb-2">
            Helps artists find opportunities relevant to their practice. Type to search or add custom.
          </p>
          <TagTypeahead
            placeholder="e.g. Photography, Sculpture, Sound…"
            suggestions={DISCIPLINES}
            selected={value.selectedDisciplines}
            onChange={(tags) => set({ selectedDisciplines: tags })}
          />
        </Field>

        <Field label="Career Stage">
          <p className="text-xs text-muted-foreground -mt-0.5 mb-2">Who is this open to? Leave blank if open to all career stages.</p>
          <div className="flex flex-wrap gap-2 pt-1">
            {CAREER_STAGE_TAGS.map((tag) => (
              <TagButton key={tag} label={tag}
                active={value.selectedCareerStages.includes(tag)}
                onClick={() => toggleTag(tag, "selectedCareerStages")} />
            ))}
          </div>
        </Field>

        <Field label="Tags">
          <p className="text-xs text-muted-foreground -mt-0.5 mb-2">
            Identity, eligibility, and thematic focus. E.g. Māori, LGBTQ+, Environmental, Site-specific.
          </p>
          <TagTypeahead
            placeholder="e.g. Māori, Pasifika, Environmental, Collaborative…"
            suggestions={TAG_SUGGESTIONS}
            selected={value.selectedTags}
            onChange={(tags) => set({ selectedTags: tags })}
          />
        </Field>
      </Section>

      {/* ── Section 6: Application links (free/external listings only) ─── */}
      {/* Each labelled link becomes its own button on the public listing. Pipeline
          applications route entirely through Patronage, so this doesn't apply. */}
      <Section label="Application">
        {value.routingType !== "pipeline" && (
          <Field label="Application links">
            <ApplicationLinksEditor
              links={value.applicationLinks}
              onChange={setLinks}
            />
          </Field>
        )}
        {/* Admin only: storage needs a signed-in user, and the public
            submission form (create mode) can be used signed out. */}
        {value.routingType !== "pipeline" && mode === "admin" && (
          <Field label="Documents (optional, PDF or Word)">
            <DocumentUploadButton
              folder="listings/docs"
              onUploaded={(doc) => setLinks(withDocumentLink(value.applicationLinks, doc))}
              className="inline-flex items-center gap-2 border border-dashed border-black/40 px-4 py-2 text-sm text-muted-foreground transition-colors hover:border-black hover:text-foreground disabled:opacity-50"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Guidelines or an entry form. Each one becomes a button on the listing, named in the links above.
            </p>
          </Field>
        )}
        <Field label="Contact email (optional)">
          <input
            type="email"
            value={value.contactEmail}
            onChange={(e) => set({ contactEmail: e.target.value })}
            placeholder="applications@organisation.nz"
            className={FIELD}
          />
          <p className="text-xs text-muted-foreground mt-1">
            Shown on the listing as an apply-by-email option when there is no application link.
          </p>
        </Field>
      </Section>

      {/* ── Claim outreach (admin only): required before an aggregated listing goes live ── */}
      {canLinkOrganiser && (
        <Section label="Claim outreach (not shown publicly)">
          <p className="-mt-3 mb-4 text-xs text-muted-foreground">
            Who we email about claiming this listing, and how they take applications today. Autofill suggests
            these from the page; check them, then save.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3">
            <Field label="Claim email">
              <input
                type="email"
                value={value.claimEmail}
                onChange={(e) => set({ claimEmail: e.target.value })}
                placeholder="hello@organisation.nz"
                className={FIELD}
              />
            </Field>
            <Field label="Contact name">
              <input
                type="text"
                value={value.claimContactName}
                onChange={(e) => set({ claimContactName: e.target.value })}
                placeholder="Name, or ‘team’"
                className={FIELD}
              />
            </Field>
            <Field label="Current application tool">
              <input
                type="text"
                list="claim-current-tools"
                value={value.claimCurrentTool}
                onChange={(e) => set({ claimCurrentTool: e.target.value })}
                placeholder="Google Form, email…"
                className={FIELD}
              />
              <datalist id="claim-current-tools">
                {CURRENT_TOOL_OPTIONS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </Field>
          </div>
        </Section>
      )}

      {/* ── Section 7: Description & Media ────────────────────────────── */}
      <Section label="Description & Media">
        <Field label={mode === "admin" ? "Description, shown on detail page" : "Full Description"}>
          <DescriptionToolbar
            textareaRef={descriptionRef}
            onChange={(v) => set({ fullDescription: v })}
          />
          <textarea
            ref={descriptionRef}
            value={value.fullDescription}
            onChange={(e) => set({ fullDescription: e.target.value })}
            rows={3}
            placeholder="Full details, eligibility criteria, how to apply…"
            className={`${FIELD} resize-none overflow-hidden rounded-t-none`}
            onInput={e => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }}
          />
          {mode === "create" && (
            <p className="text-xs text-muted-foreground mt-1">
              Revealed when visitors click &ldquo;Read more&rdquo;.
            </p>
          )}
        </Field>

        <Field label="Hero Image">
          {value.featuredImageUrl && (
            <div className="relative border border-black bg-[#E5E7EB] h-32 overflow-hidden flex items-center justify-center mb-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.featuredImageUrl} alt="" className="max-h-full max-w-full object-contain" />
              <button
                type="button"
                onClick={() => set({ featuredImageUrl: "" })}
                className="absolute top-1 right-1 bg-black text-white w-5 h-5 flex items-center justify-center text-xs"
                aria-label="Remove image"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files[0];
              if (file?.type.startsWith("image/")) handleImageFile(file);
            }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            className={`border border-black border-dashed p-6 text-center cursor-pointer text-xs text-muted-foreground transition-colors ${
              dragOver ? "bg-muted" : "hover:bg-muted/40"
            }`}
          >
            {imgUploading
              ? "Uploading…"
              : dragOver
              ? "Drop to upload"
              : value.featuredImageUrl
              ? "Drop a new image or click to replace"
              : "Drop an image here, or click to browse"}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageFile(f); }}
          />
        </Field>

        {(mode === "admin" || mode === "create") && (
          <Field label="Second Image (optional)">
            <p className="text-xs text-muted-foreground -mt-0.5 mb-2">
              Shown on the detail page hero as a second frame. Visitors click a right arrow to view it, then a left arrow to go back to the main image. Not shown on cards.
            </p>
            {value.secondaryImageUrl && (
              <div className="relative border border-black bg-[#E5E7EB] h-32 overflow-hidden flex items-center justify-center mb-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={value.secondaryImageUrl} alt="" className="max-h-full max-w-full object-contain" />
                <button
                  type="button"
                  onClick={() => set({ secondaryImageUrl: "" })}
                  className="absolute top-1 right-1 bg-black text-white w-5 h-5 flex items-center justify-center text-xs"
                  aria-label="Remove image"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            <div
              onClick={() => secondaryFileInputRef.current?.click()}
              onDrop={(e) => {
                e.preventDefault();
                setSecondaryDragOver(false);
                const file = e.dataTransfer.files[0];
                if (file?.type.startsWith("image/")) handleSecondaryImageFile(file);
              }}
              onDragOver={(e) => { e.preventDefault(); setSecondaryDragOver(true); }}
              onDragLeave={() => setSecondaryDragOver(false)}
              className={`border border-black border-dashed p-6 text-center cursor-pointer text-xs text-muted-foreground transition-colors ${
                secondaryDragOver ? "bg-muted" : "hover:bg-muted/40"
              }`}
            >
              {secondaryImgUploading
                ? "Uploading…"
                : secondaryDragOver
                ? "Drop to upload"
                : value.secondaryImageUrl
                ? "Drop a new image or click to replace"
                : "Drop an image here, or click to browse"}
            </div>
            <input
              ref={secondaryFileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleSecondaryImageFile(f); }}
            />
          </Field>
        )}

        {mode === "create" && (
          <Field label="Your Email (for correspondence)">
            <input
              type="email"
              value={value.submitterEmail}
              onChange={(e) => set({ submitterEmail: e.target.value })}
              placeholder="you@organisation.org"
              className={FIELD}
            />
          </Field>
        )}
      </Section>

      {/* ── Source attribution — every mode ───────────────────────────── */}
      <div className="space-y-4 border border-black/20 p-4 bg-muted/20 mt-8">
        <p className="text-xs font-semibold uppercase tracking-widest">Source</p>
        <p className="text-xs text-muted-foreground -mt-2">
          Filled in automatically when you autofill from a known board&apos;s URL.
          Attribution shows at the foot of the public listing.
        </p>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-widest">Sourced from</label>
            <select
              value={value.source}
              onChange={(e) => set({ source: e.target.value })}
              className={FIELD}
            >
              <option value="">– Not sourced –</option>
              {OPPORTUNITY_SOURCES.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-widest">Source page URL</label>
            <input
              type="url"
              value={value.sourceUrl}
              onChange={(e) => set({ sourceUrl: e.target.value })}
              placeholder="Listing page on the source site"
              className={FIELD}
            />
          </div>
        </div>
      </div>

    </>
  );

  // ── Step 2 (pipeline config, create mode only) ────────────────────────────

  const step2 = (
    <div className="space-y-0">
      {/* Info banner */}
      <div className="bg-blue-50 border border-blue-200 px-4 py-3 mt-2 mb-2 text-sm text-blue-800">
        Suggested questions for a <strong>{value.type}</strong>. Artists apply with their Patronage profile: CV, bio, and portfolio already attached.
      </div>

      <Section label="Application Questions">
        <p className="text-xs text-muted-foreground -mt-3 mb-5">
          Artists will answer these when they apply through Patronage. Drag to reorder.
        </p>
        <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={value.questions.map((q) => q.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {value.questions.map((q, idx) => (
                <SortableQuestionCard
                  key={q.id}
                  q={q}
                  idx={idx}
                  onUpdate={updateQuestion}
                  onDelete={() => deleteQuestion(q.id)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
        <div className="flex items-center gap-3 mt-3">
          <button
            type="button"
            onClick={() => set({
              questions: [...value.questions, { id: crypto.randomUUID(), label: "", type: "long_text", required: true }],
            })}
            className="flex items-center gap-1.5 text-xs border border-black px-3 py-1.5 hover:bg-muted transition-colors"
          >
            <Plus className="w-3 h-3" /> Add question
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="flex items-center gap-1.5 text-xs border border-black/40 px-3 py-1.5 hover:bg-muted transition-colors text-muted-foreground"
          >
            Preview as artist
          </button>
        </div>
        <div className="border-t border-black/10 pt-4 mt-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={value.showBadges}
              onChange={(e) => set({ showBadges: e.target.checked })}
            />
            <span className="text-xs">Include artist reputation badges in submission view</span>
          </label>
        </div>
      </Section>

      <Section label="Artist Documents">
        <p className="text-xs text-muted-foreground -mt-3 mb-5">
          These are pulled automatically from the artist&apos;s Patronage profile. Tick what you want included in each submission.
        </p>
        <div className="space-y-3">
          {ARTIST_DOC_OPTIONS.map(({ val, label, desc }) => (
            <label key={val} className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={(value.artistDocs as string[]).includes(val)}
                onChange={() => toggleDoc(val)}
                className="mt-0.5"
              />
              <div>
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
            </label>
          ))}
        </div>
      </Section>

      {/* Only rendered where onTermsUpload is actually wired (OpportunitySubmissionForm's
          create flow) — PartnerEditForm/AdminEditOpportunityModal don't pass it, which made
          this a dead button there. Existing pipeline listings manage T&Cs from the
          Application form tab (ManageFormSection/TermsUploader) instead. */}
      {onTermsUpload && (
        <Section label="Terms & Conditions (optional)">
          <p className="text-xs text-muted-foreground -mt-3 mb-5">
            Artists will be able to download this before applying.
          </p>
          <div
            onClick={() => termsFileRef.current?.click()}
            className="border border-dashed border-black p-4 text-center cursor-pointer hover:bg-muted/40 transition-colors text-xs text-muted-foreground"
          >
            {termsUploading
              ? "Uploading…"
              : value.termsPdfUrl
              ? "File uploaded. Click to replace."
              : "Click to upload PDF"}
          </div>
          <input
            ref={termsFileRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleTermsFile(f); }}
          />
          {value.termsPdfUrl && (
            <div className="flex items-center gap-3 mt-2">
              <a href={value.termsPdfUrl} target="_blank" rel="noopener noreferrer"
                className="text-xs underline underline-offset-2">
                Preview
              </a>
              <button
                type="button"
                onClick={() => set({ termsPdfUrl: null })}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Remove
              </button>
            </div>
          )}
        </Section>
      )}
    </div>
  );

  // ── Render ────────────────────────────────────────────────────────────────

  const previewModal = previewOpen ? (
    <PipelinePreviewModal
      questions={value.questions}
      artistDocs={value.artistDocs}
      termsPdfUrl={value.termsPdfUrl}
      onClose={() => setPreviewOpen(false)}
    />
  ) : null;

  // Admin mode: render all fields (no step management)
  if (mode === "admin") return <>{step1}{previewModal}</>;

  // Create mode: render step 1 or step 2
  return <>{step === 1 ? step1 : step2}{previewModal}</>;
}
