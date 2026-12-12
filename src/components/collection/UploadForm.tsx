"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createCollectionEntry } from "@/app/dashboard/collection/actions";
import { ArtistTypeahead, type ArtistSelection } from "./ArtistTypeahead";
import { BOX, BOX_H2, BOX_H2_NOTE, BTN2, DROP, DROP_IC, DROP_U, FL, FLD, FLD_AREA, UPLOAD_PATH, chipCls } from "./board-styles";
import type { CollectionSourceType } from "@/types/database";

// Tesseract is ~3 MB and never needs to render server-side.
const OcrScanInput = dynamic(
  () => import("./OcrScanInput").then((m) => m.OcrScanInput),
  { ssr: false },
);

const SOURCE_OPTIONS: { value: CollectionSourceType; label: string }[] = [
  { value: "directly_from_artist", label: "Directly from artist" },
  { value: "gallery",              label: "Gallery" },
  { value: "auction",              label: "Auction" },
  { value: "gift",                 label: "Gift" },
  { value: "inheritance",          label: "Inheritance" },
  { value: "other",                label: "Other" },
];

interface FormState {
  title: string;
  artist: ArtistSelection;
  // Optional contact email for an unregistered artist — feeds the stub so
  // we can email a claim invite. Hidden once the holder picks a real
  // Patronage profile from the typeahead.
  artistEmail: string;
  medium: string;
  year: string;
  dimensions: string;
  edition: string;
  caption: string;
  description: string;
  imageFile: File | null;
  dateAcquiredText: string;
  sourceType: CollectionSourceType | "";
  sourceName: string;
  pricePaidAmount: string;
  pricePaidCurrency: string;
  locationText: string;
  certificateStatement: string;
}

const initialState: FormState = {
  title: "",
  artist: { text: "", profileId: null },
  artistEmail: "",
  medium: "",
  year: "",
  dimensions: "",
  edition: "",
  caption: "",
  description: "",
  imageFile: null,
  dateAcquiredText: "",
  sourceType: "",
  sourceName: "",
  pricePaidAmount: "",
  pricePaidCurrency: "NZD",
  locationText: "",
  certificateStatement: "",
};

export function UploadForm({ cancelHref = "/dashboard/collection" }: { cancelHref?: string }) {
  const router = useRouter();
  const [state, setState] = useState<FormState>(initialState);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setState((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!state.imageFile) {
      setError("Add a photo of the work.");
      return;
    }

    setSubmitting(true);
    const yearNum = state.year ? Number.parseInt(state.year, 10) : null;
    const priceNum = state.pricePaidAmount
      ? Number.parseFloat(state.pricePaidAmount)
      : null;

    const result = await createCollectionEntry({
      title: state.title,
      attributedArtistText: state.artist.text,
      attributedArtistId: state.artist.profileId,
      attributedArtistEmail: state.artist.profileId ? null : state.artistEmail,
      medium: state.medium,
      year: Number.isFinite(yearNum) ? yearNum : null,
      dimensions: state.dimensions,
      edition: state.edition,
      caption: state.caption,
      description: state.description,
      imageFile: state.imageFile,
      dateAcquiredText: state.dateAcquiredText,
      sourceType: state.sourceType || null,
      sourceName: state.sourceName,
      pricePaidAmount: Number.isFinite(priceNum) ? priceNum : null,
      pricePaidCurrency: state.pricePaidCurrency,
      locationText: state.locationText,
      certificateStatement: state.certificateStatement,
    });

    if (result.error) {
      setError(result.error);
      setSubmitting(false);
      return;
    }

    router.push(`/dashboard/collection/${result.membershipId}`);
  }

  const preview = previewUrl;

  return (
    <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 items-start gap-8 lg:grid-cols-[420px_minmax(0,1fr)] lg:gap-12">
      <div className="space-y-2.5">
        <label
          className={`${DROP} relative h-[320px] flex-col justify-center text-center sm:h-[420px] ${preview ? "border-solid bg-[#F0EEEA] p-6" : ""}`}
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="block max-h-full max-w-full" />
          ) : (
            <>
              <span className={DROP_IC}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={UPLOAD_PATH} /></svg>
              </span>
              <span className="text-sm">
                <span className={DROP_U}>Add a photo of the work</span>
                <span className="mt-1 block text-xs text-[color:var(--ink3)]">JPG, PNG or HEIC</span>
              </span>
            </>
          )}
          <input
            type="file"
            accept="image/*"
            required
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              update("imageFile", file);
              setPreviewUrl(file ? URL.createObjectURL(file) : null);
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label="Photo of the work"
          />
        </label>
        {preview && (
          <p className="text-xs text-[color:var(--ink3)]">
            {state.imageFile?.name} · <span className="text-foreground">Click the image to replace it</span>
          </p>
        )}

        <OcrScanInput
          onParsed={(parsed) => {
            // Only fill empty fields so we don't clobber user edits.
            setState((prev) => ({
              ...prev,
              title: prev.title || parsed.title || "",
              artist: prev.artist.text
                ? prev.artist
                : { text: parsed.artist ?? "", profileId: null },
              medium: prev.medium || parsed.medium || "",
              year: prev.year || (parsed.year ? String(parsed.year) : ""),
              dimensions: prev.dimensions || parsed.dimensions || "",
              edition: prev.edition || parsed.edition || "",
            }));
          }}
        />
      </div>

      <div className="space-y-3">
        <div className={BOX}>
          <h2 className={BOX_H2}>The work</h2>
          <Field label="Title">
            <Input value={state.title} onChange={(v) => update("title", v)} placeholder="e.g. View from the harbour" required />
          </Field>
          <Field label="Artist">
            <ArtistTypeahead value={state.artist} onChange={(v) => update("artist", v)} />
          </Field>
          {!state.artist.profileId && state.artist.text.trim() && (
            <Field label="Artist email (optional)">
              <Input
                value={state.artistEmail}
                onChange={(v) => update("artistEmail", v)}
                placeholder="If you have it, we email them to confirm this record"
              />
            </Field>
          )}
          <div className="mb-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Medium" inline>
              <Input value={state.medium} onChange={(v) => update("medium", v)} placeholder="Oil on canvas" />
            </Field>
            <Field label="Year" inline>
              <Input value={state.year} onChange={(v) => update("year", v.replace(/\D/g, ""))} placeholder="1998" inputMode="numeric" />
            </Field>
            <Field label="Dimensions" inline>
              <Input value={state.dimensions} onChange={(v) => update("dimensions", v)} placeholder="600 × 900 mm" />
            </Field>
          </div>
          <Field label="Edition">
            <Input value={state.edition} onChange={(v) => update("edition", v)} placeholder="1/10 or AP or Unique" />
          </Field>
          <Field label="Caption">
            <Input value={state.caption} onChange={(v) => update("caption", v)} placeholder="One-line description" />
          </Field>
          <Field label="Description" last>
            <Textarea value={state.description} onChange={(v) => update("description", v)} rows={2} />
          </Field>
        </div>

        <div className={BOX}>
          <h2 className={BOX_H2}>
            <span className="inline-flex items-center gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" /><path d="M5.5 7V4.8a2.5 2.5 0 0 1 5 0V7" /></svg>
              Acquisition
            </span>
            <span className={BOX_H2_NOTE}>Private. Never published.</span>
          </h2>
          <div className="mb-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Date acquired" inline>
              <Input value={state.dateAcquiredText} onChange={(v) => update("dateAcquiredText", v)} placeholder="March 2019, c. 2015, Gift from the artist 2021" />
            </Field>
            <Field label="Source name" inline>
              <Input value={state.sourceName} onChange={(v) => update("sourceName", v)} placeholder="Bartley + Co Art Gallery" />
            </Field>
          </div>
          <div className="mb-3.5">
            <span className={FL}>How you acquired it</span>
            <div className="flex flex-wrap gap-1.5">
              {SOURCE_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={state.sourceType === o.value}
                  onClick={() => update("sourceType", state.sourceType === o.value ? "" : o.value)}
                  className={chipCls(state.sourceType === o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className={FL}>Price paid</span>
              <div className="flex">
                <select
                  aria-label="Currency"
                  value={state.pricePaidCurrency}
                  onChange={(e) => update("pricePaidCurrency", e.target.value)}
                  className={`${FLD} w-[76px] shrink-0 border-r-0`}
                >
                  {["NZD", "AUD", "USD", "EUR", "GBP"].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input
                  aria-label="Price paid"
                  type="text"
                  value={state.pricePaidAmount}
                  onChange={(e) => update("pricePaidAmount", e.target.value.replace(/[^\d.]/g, ""))}
                  placeholder="3500"
                  inputMode="decimal"
                  className={FLD}
                />
              </div>
            </div>
            <Field label="Location" inline>
              <Input value={state.locationText} onChange={(v) => update("locationText", v)} placeholder="Living room, Auckland" />
            </Field>
          </div>
        </div>

        <div className={BOX}>
          <h2 className={BOX_H2}>
            Certificate statement
            <span className={BOX_H2_NOTE}>Optional</span>
          </h2>
          <Textarea
            value={state.certificateStatement}
            onChange={(v) => update("certificateStatement", v)}
            rows={2}
            placeholder="I acquired this work directly from the artist after seeing it at her 2019 exhibition…"
          />
        </div>

        {error && (
          <p className="border-l-2 border-[#B42318] bg-[#FDF3F2] px-3.5 py-2.5 text-sm text-[#B42318]">{error}</p>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button type="submit" disabled={submitting} className="btn btn-primary disabled:opacity-60">
            {submitting ? "Adding…" : "Add to collection"}
          </button>
          <Link href={cancelHref} className={BTN2}>Cancel</Link>
        </div>
      </div>
    </form>
  );
}

// ── Layout helpers ────────────────────────────────────────────────────────────

function Field({
  label,
  inline,
  last,
  children,
}: {
  label: string;
  inline?: boolean;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${inline || last ? "" : "mb-3.5"}`}>
      <span className={FL}>{label}</span>
      {children}
    </label>
  );
}

function Input(props: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  inputMode?: "numeric" | "decimal" | "text";
}) {
  return (
    <input
      type="text"
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      placeholder={props.placeholder}
      required={props.required}
      inputMode={props.inputMode}
      className={FLD}
    />
  );
}

function Textarea(props: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <textarea
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      placeholder={props.placeholder}
      rows={props.rows ?? 2}
      className={FLD_AREA}
      onInput={e => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }}
    />
  );
}
