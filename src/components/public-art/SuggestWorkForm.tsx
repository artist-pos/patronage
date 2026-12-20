"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, ImagePlus, Info, Navigation, X } from "lucide-react";
import type { PaSuggestWork } from "@/lib/public-art";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { HoneypotField, HONEYPOT_FIELD } from "@/components/HoneypotField";
import { useFormLoadedAt } from "@/lib/use-form-loaded-at";
import { THANKS_KINDS } from "@/lib/thanks-kinds";

const LocationPicker = dynamic(() => import("./LocationPicker"), { ssr: false, loading: () => <div className="h-full w-full bg-[#F2F1EF]" /> });
const CAPTCHA_CONFIGURED = !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const PATRON = THANKS_KINDS.find((k) => k.value === "patron")!;

type Kind = "new" | "correction" | "own-work";

interface Props {
  work: PaSuggestWork | null;
  types: { slug: string; label: string }[];
  /** Arrived from "Add one you took": open with the photo field first in mind. */
  photoFirst: boolean;
}

const FIELD = "flex h-11 items-center border border-[#D6D3D1] bg-white px-3 focus-within:border-foreground";
const INPUT = "min-w-0 flex-1 bg-transparent text-[15px] outline-none";
const LABEL = "text-[13px] text-[#44403C]";
const OPT = "ml-1 text-[#A8A29E]";

/** Shrink a phone photo before upload: long edge 2400px, JPEG. Falls back to the original if the browser can't decode it. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.86));
    return blob ?? file;
  } catch {
    return file;
  }
}

export function SuggestWorkForm({ work, types, photoFirst }: Props) {
  const [kind, setKind] = useState<Kind>(work ? "correction" : "new");
  const startTitle = work?.titleRaw ?? "";
  const startArtist = work?.artists ?? "";
  const startType = work?.type ?? "sculpture";
  const startYear = work?.year != null ? String(work.year) : "";
  const startMaterials = work?.materials ?? "";
  const startPoint = work?.lat != null && work.lng != null ? { lat: work.lat, lng: work.lng } : null;

  const [title, setTitle] = useState(startTitle);
  const [artist, setArtist] = useState(startArtist);
  const [type, setType] = useState(startType);
  const [year, setYear] = useState(startYear);
  const [materials, setMaterials] = useState(startMaterials);
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(startPoint);
  const [address, setAddress] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [tookIt, setTookIt] = useState(true);
  const [name, setName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [details, setDetails] = useState("");
  const [email, setEmail] = useState("");
  const [patron, setPatron] = useState(false);
  const [info, setInfo] = useState(false);
  const [token, setToken] = useState("");
  const [resetSignal, setResetSignal] = useState(0);
  const [locating, setLocating] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const loadedAt = useFormLoadedAt();
  const fileRef = useRef<HTMLInputElement>(null);

  const editing = kind === "correction" || (kind === "own-work" && !!work);
  const heading = kind === "correction" ? (photoFirst ? "Add a photo" : "Suggest an edit") : kind === "own-work" ? "Add your own work" : "Suggest a work";
  const kinds: [Kind, string][] = work
    ? [["correction", "An edit"], ["own-work", "It’s my work"], ["new", "Another work"]]
    : [["new", "A work"], ["own-work", "My own work"]];

  function switchKind(k: Kind) {
    setKind(k);
    setError(null);
    if (k === "new") {
      setTitle(""); setArtist(""); setYear(""); setMaterials(""); setPoint(null); setType("sculpture");
    } else if (work) {
      setTitle(startTitle); setArtist(startArtist); setYear(startYear); setMaterials(startMaterials); setPoint(startPoint); setType(startType);
    }
  }

  function choosePhoto(f: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  function useMyLocation() {
    if (!navigator.geolocation) return setError("This browser can’t share your location. Tap the map instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocating(false); setPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
      () => { setLocating(false); setError("Couldn’t get your location. Tap the map instead."); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const changed = (now: string, was: string) => (editing ? (now.trim() !== was.trim() ? now.trim() : "") : now.trim());
    const moved = !editing || !startPoint || !point || point.lat !== startPoint.lat || point.lng !== startPoint.lng;
    const fields = {
      title: changed(title, startTitle),
      artist: changed(artist, startArtist),
      type: editing ? (type !== startType ? type : "") : type,
      year: changed(year, startYear),
      materials: changed(materials, startMaterials),
    };
    if (photo && !tookIt) return setError("Tick the box to say you took the photo, or remove it.");
    if (photo && !name.trim()) return setError("Add your name for the photo credit.");
    if (patron && !email.trim()) return setError("Add your email so we can set up your patron account.");
    if (!editing && !point && !address.trim()) return setError("Show us where it is: tap the map, use your location, or type an address.");
    if (editing && !photo && !moved && !details.trim() && !Object.values(fields).some(Boolean) && kind === "correction") {
      return setError("Nothing has changed yet. Edit a field, add a photo, or tell us more.");
    }

    setSending(true);
    const fd = new FormData();
    fd.set("kind", kind);
    if (work && kind !== "new") fd.set("work", String(work.code));
    for (const [k, v] of Object.entries(fields)) if (v) fd.set(k, v);
    if (point && moved) { fd.set("lat", point.lat.toFixed(6)); fd.set("lng", point.lng.toFixed(6)); }
    if (address.trim()) fd.set("address", address.trim());
    if (sourceUrl.trim()) fd.set("source_url", sourceUrl.trim());
    if (details.trim()) fd.set("details", details.trim());
    if (email.trim()) fd.set("email", email.trim());
    if (patron) fd.set("patron", "1");
    if (photo) {
      fd.set("photo", await shrink(photo), "photo.jpg");
      fd.set("photo_licence", tookIt ? "1" : "");
      fd.set("name", name.trim());
    }
    fd.set("turnstile", token);
    fd.set("loaded_at", String(loadedAt ?? ""));
    fd.set(HONEYPOT_FIELD, (new FormData(e.currentTarget).get(HONEYPOT_FIELD) as string) ?? "");

    try {
      const res = await fetch("/api/public-art/suggest", { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok || body.error) {
        setError(body.error ?? "Couldn’t send that just now. Please try again.");
        setToken("");
        setResetSignal((n) => n + 1);
      } else {
        setDone(true);
      }
    } catch {
      setError("Couldn’t send that just now. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="max-w-[640px] py-10">
        <h1 className="t-display">Thanks, we&rsquo;ve got it.</h1>
        <p className="mt-2 text-[15px] text-[#737373]">We check every suggestion before it goes on the map.</p>
        <div className="mt-6 flex gap-3">
          <Link href="/public-art" className="btn btn-brand h-11 px-[18px]">Back to the map</Link>
          <button type="button" className="btn btn-outline h-11 px-[18px]" onClick={() => window.location.assign("/public-art/suggest")}>Suggest another</button>
        </div>
      </div>
    );
  }

  const location = (
    <div className="flex flex-col gap-1.5">
      <span className={LABEL}>Location{editing && <span className={OPT}>move the pin if it’s wrong</span>}</span>
      <div className="relative h-[260px] overflow-hidden border border-[#E7E5E4] bg-[#F2F1EF] lg:h-[340px]">
        <LocationPicker value={point} onChange={setPoint} start={startPoint ? { ...startPoint, zoom: 17 } : { lat: -41, lng: 173.5, zoom: 5 }} className="h-full w-full" />
      </div>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <label className={`${FIELD} flex-1`}>
          <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} placeholder="Street address or place" aria-label="Street address or place" className={INPUT} />
        </label>
        <button type="button" onClick={useMyLocation} disabled={locating} className="btn btn-outline h-11 gap-2">
          <Navigation className="h-4 w-4" /> {locating ? "Finding you…" : "Use my location"}
        </button>
      </div>
      {point && <span className="text-[13px] text-[#737373]">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</span>}
    </div>
  );

  return (
    <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)] lg:gap-14">
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <h1 className="t-display">{heading}</h1>
        <span className="flex self-start border border-[#D6D3D1] text-sm" role="group" aria-label="What you’re sending">
          {kinds.map(([k, l]) => (
            <button key={k} type="button" onClick={() => switchKind(k)} aria-pressed={kind === k}
              className={`h-9 px-3.5 ${kind === k ? "bg-foreground text-white" : "bg-white text-[#44403C] hover:text-foreground"}`}>
              {l}
            </button>
          ))}
        </span>

        {work && kind !== "new" && (
          <div className="flex flex-col gap-1.5">
            <span className={LABEL}>Which work</span>
            <div className="flex h-11 items-center border border-[#E7E5E4] bg-[#F5F4F1] px-3 text-[15px]">{[work.title, work.artists, work.place].filter(Boolean).join(", ")}</div>
          </div>
        )}

        {/* Phones: location first, since people are often standing at the work. */}
        <div className="lg:hidden">{location}</div>

        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>Photo<span className={OPT}>optional</span></span>
          {preview ? (
            <div className="flex items-center gap-3.5 border border-[#E7E5E4] bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="" className="h-16 w-16 object-cover" />
              <span className="min-w-0 flex-1 truncate text-sm">{photo?.name}</span>
              <button type="button" onClick={() => choosePhoto(null)} aria-label="Remove photo" className="flex h-8 w-8 items-center justify-center text-[#737373] hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <label className="relative flex cursor-pointer items-center gap-3.5 border border-dashed border-[#A8A29E] bg-[#F5F4F1] p-4 text-sm hover:border-solid hover:border-[#1C5B58] hover:bg-[#EAF1F0] focus-within:border-solid focus-within:border-[#1C5B58]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#E7E5E4] bg-white text-[#1C5B58]"><ImagePlus className="h-[18px] w-[18px]" /></span>
              <span><span className="text-[#1C5B58] underline underline-offset-[3px]">Take or choose a photo</span><span className="hidden sm:inline"> or drop it here</span></span>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={(e) => choosePhoto(e.target.files?.[0] ?? null)} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
          )}
          {photo && (
            <label className="mt-1.5 flex items-start gap-2.5 text-sm leading-5 text-[#44403C]">
              <input type="checkbox" checked={tookIt} onChange={(e) => setTookIt(e.target.checked)} className="mt-px h-[18px] w-[18px] accent-[#1C5B58]" />
              I took this photo, and Patronage may show it with my name. I keep the copyright.
            </label>
          )}
        </div>
        {photo && tookIt && (
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Your name<span className={OPT}>shown as the photo credit</span></span>
            <span className={FIELD}><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" className={INPUT} /></span>
          </label>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Title</span>
            <span className={FIELD}><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Leave blank if untitled" className={INPUT} /></span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Artist</span>
            <span className={FIELD}><input value={artist} onChange={(e) => setArtist(e.target.value)} maxLength={200} placeholder="If known" className={INPUT} /></span>
          </label>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Type</span>
            <span className={FIELD}>
              <select value={type} onChange={(e) => setType(e.target.value)} className={`${INPUT} cursor-pointer`}>
                {types.map((t) => <option key={t.slug} value={t.slug}>{t.label}</option>)}
              </select>
            </span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Year<span className={OPT}>if known</span></span>
            <span className={FIELD}><input value={year} onChange={(e) => setYear(e.target.value.replace(/[^\d]/g, "").slice(0, 4))} inputMode="numeric" className={INPUT} /></span>
          </label>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Materials<span className={OPT}>if known</span></span>
          <span className={FIELD}><input value={materials} onChange={(e) => setMaterials(e.target.value)} maxLength={300} className={INPUT} /></span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Where did you find out about it?<span className={OPT}>a link, if there is one</span></span>
          <span className={FIELD}><input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} maxLength={500} placeholder="https://" className={INPUT} /></span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Anything else</span>
          <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} className="min-h-24 resize-y border border-[#D6D3D1] bg-white px-3 py-2.5 text-[15px] outline-none focus:border-foreground" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Your email<span className={OPT}>{patron ? "for your patron account" : "only to ask about this suggestion"}</span></span>
          <span className={FIELD}><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" className={INPUT} /></span>
        </label>
        <div className="-mt-1.5">
          <div className="flex items-center">
            <label className="flex items-start gap-2.5 text-sm leading-5 text-[#44403C]">
              <input type="checkbox" checked={patron} onChange={(e) => setPatron(e.target.checked)} className="mt-px h-[18px] w-[18px] accent-[#1C5B58]" />
              Sign me up as an arts patron
            </label>
            <button type="button" onClick={() => setInfo((v) => !v)} aria-expanded={info} aria-label="What an arts patron is"
              className="ml-1.5 flex h-6 w-6 items-center justify-center text-[#A8A29E] hover:text-foreground">
              <Info className="h-3.5 w-3.5" />
            </button>
          </div>
          {info && (
            <p className="ml-7 mt-1.5 max-w-[520px] text-xs leading-[17px] text-[#737373]">
              <b className="font-normal text-foreground">{PATRON.label}</b> · {PATRON.line.toLowerCase()}. {PATRON.examples.split(". ")[0]}.
            </p>
          )}
        </div>

        <HoneypotField />
        <TurnstileWidget onVerify={setToken} onExpire={() => setToken("")} resetSignal={resetSignal} />
        {error && <p className="text-sm text-[color:var(--urgent)]" role="alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={sending || (CAPTCHA_CONFIGURED && !token)} className="btn btn-brand h-12 px-[22px] disabled:opacity-40">
            {sending ? "Sending…" : <>Send suggestion <ArrowRight className="h-3.5 w-3.5" /></>}
          </button>
          <span className="text-[13px] text-[#737373]">Checked before it goes on the map</span>
        </div>
      </form>

      <div className="hidden self-start lg:sticky lg:top-5 lg:block">{location}</div>
    </div>
  );
}
