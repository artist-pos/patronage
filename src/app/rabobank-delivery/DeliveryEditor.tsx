"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/upload-image";
import { saveChanges, saveDraft, submit } from "./actions";
import type { DeliveryItem, DeliveryWork } from "@/lib/rabobank/delivery";
import { ThanksEditor, thanksDraftProblem, toThanksEntries, type ThanksDraft } from "@/components/thanks/ThanksEditor";
import type { ThanksKind } from "@/lib/thanks-kinds";

const WRAP = "mx-auto max-w-[1600px] px-6 sm:px-12";
const FIELD = "w-full border border-border bg-white px-3 py-2 text-[14px] outline-none transition-colors focus:border-foreground";
const LABEL = "mb-1.5 block text-[13px] font-medium";
const VIDEO_MAX = 200 * 1024 * 1024;

interface Pending { id: string; name: string; error?: string }

/** Shrinks big photos before upload so they stay under the request limit. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 3_500_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    return blob ?? file;
  } catch {
    return file;
  }
}


export function DeliveryEditor({
  profileId,
  ownerName,
  initialWork,
  initialItems,
  initialThreadTitle,
  deliveryId,
  defaultThanks,
  mode = "draft",
  initialThanks,
}: {
  profileId: string;
  ownerName: string;
  initialWork: DeliveryWork;
  initialItems: DeliveryItem[];
  initialThreadTitle: string;
  deliveryId: string;
  defaultThanks: { profile_id: string; name: string; username: string; kind: ThanksKind | null }[];
  /** "edit": reopened after submit. Changes go onto the live work and thread when saved. */
  mode?: "draft" | "edit";
  /** In edit mode, the thanks already on the thread. */
  initialThanks?: ThanksDraft[];
}) {
  const editing = mode === "edit";
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [work, setWork] = useState<DeliveryWork>(initialWork);
  const [items, setItems] = useState<DeliveryItem[]>(initialItems);
  const [threadTitle, setThreadTitle] = useState(initialThreadTitle);
  // Thanks on the process thread. Kept on this device until submit (the draft
  // table has no place for them); starts with whoever the page suggests.
  const thanksKey = `rabobank-delivery-thanks:${deliveryId}`;
  const [thanks, setThanks] = useState<ThanksDraft[]>(() => initialThanks ?? defaultThanks.map((t) => ({ ...t, key: t.profile_id, email: null, message: null })));
  useEffect(() => {
    if (editing) return;
    try {
      const saved = localStorage.getItem(thanksKey);
      if (saved) setThanks(JSON.parse(saved) as ThanksDraft[]);
    } catch {}
  }, [thanksKey, editing]);
  const setAndKeepThanks = (next: ThanksDraft[]) => {
    setThanks(next);
    if (editing) return;
    try { localStorage.setItem(thanksKey, JSON.stringify(next)); } catch {}
  };
  const [pending, setPending] = useState<Pending[]>([]);
  const [workUploading, setWorkUploading] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const processInput = useRef<HTMLInputElement>(null);
  const workInput = useRef<HTMLInputElement>(null);
  const first = useRef(true);

  // Autosave, a moment after the last change.
  useEffect(() => {
    if (editing) return;
    if (first.current) { first.current = false; return; }
    setSaveState("saving");
    const t = setTimeout(async () => {
      const res = await saveDraft(work, items, threadTitle);
      setSaveState(res.error ? "error" : "saved");
      if (res.error) setError(res.error);
    }, 1200);
    return () => clearTimeout(t);
  }, [work, items, threadTitle, editing]);

  // Oldest first; undated at the end, in the order they were added.
  const sorted = useMemo(
    () => items.map((it, i) => ({ it, i })).sort((a, b) => (a.it.date || "9999").localeCompare(b.it.date || "9999") || a.i - b.i).map((x) => x.it),
    [items],
  );

  const uploadOne = useCallback(
    async (file: File, n: number): Promise<DeliveryItem> => {
      const ts = `${Date.now()}-${n}`;
      if (file.type.startsWith("video/")) {
        if (file.size > VIDEO_MAX) throw new Error("over 200MB");
        const ext = file.name.split(".").pop()?.toLowerCase() || "mp4";
        const path = `${profileId}/${ts}.${ext}`;
        const { error: upErr } = await supabase.storage.from("video").upload(path, file, { contentType: file.type || "video/mp4" });
        if (upErr) throw new Error(upErr.message);
        const url = supabase.storage.from("video").getPublicUrl(path).data.publicUrl;
        return { id: crypto.randomUUID(), kind: "video", url, thumb_url: null, width: null, height: null, caption: "", date: "" };
      }
      const r = await uploadImage(await shrink(file), {
        bucket: "portfolio",
        path: `${profileId}/updates/${ts}.webp`,
        maxWidth: 1600,
        quality: 90,
        thumb: true,
        thumbPath: `${profileId}/updates/${ts}-thumb.webp`,
        thumbWidth: 800,
      });
      return { id: crypto.randomUUID(), kind: "image", url: r.url, thumb_url: r.thumbUrl ?? null, width: r.width, height: r.height, caption: "", date: "" };
    },
    [profileId, supabase],
  );

  async function addProcessFiles(list: FileList | File[] | null) {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/"));
    if (!files.length) return;
    setError(null);
    const batch = files.map((f) => ({ file: f, p: { id: crypto.randomUUID(), name: f.name } }));
    setPending((prev) => [...prev, ...batch.map((b) => b.p)]);
    // Three at a time: quick, without choking a phone connection.
    let next = 0;
    const worker = async () => {
      while (next < batch.length) {
        const k = next++;
        const { file, p } = batch[k];
        try {
          const item = await uploadOne(file, k);
          setItems((prev) => [...prev, item]);
          setPending((prev) => prev.filter((x) => x.id !== p.id));
        } catch (e) {
          setPending((prev) => prev.map((x) => (x.id === p.id ? { ...x, error: e instanceof Error ? e.message : "upload failed" } : x)));
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (processInput.current) processInput.current.value = "";
  }

  async function setWorkImage(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    setWorkUploading(true);
    setError(null);
    try {
      const ts = Date.now();
      const r = await uploadImage(await shrink(file), {
        bucket: "portfolio",
        path: `${profileId}/${ts}.webp`,
        maxWidth: 2400,
        quality: 90,
        thumb: true,
        thumbPath: `${profileId}/${ts}-thumb.webp`,
        thumbWidth: 800,
      });
      setWork((w) => ({ ...w, image_url: r.url, thumb_url: r.thumbUrl ?? null, width: r.width, height: r.height }));
    } catch (e) {
      setError(`The photo didn't upload: ${e instanceof Error ? e.message : "try again"}.`);
    } finally {
      setWorkUploading(false);
      if (workInput.current) workInput.current.value = "";
    }
  }

  const patchItem = (id: string, patch: Partial<DeliveryItem>) => setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removeItem = (id: string) => setItems((prev) => prev.filter((x) => x.id !== id));

  const missing = [
    !threadTitle.trim() && "a title for the process thread",
    !work.image_url && "a photo of the finished work",
    !work.title.trim() && "the title",
    !work.medium.trim() && "the medium",
    !work.dimensions.trim() && "the size",
    !work.completed_on && "the date it was finished",
    items.length === 0 && "at least one process photo or video",
    items.some((i) => !i.date) && "a date on every process item",
    thanksDraftProblem(thanks) && "a name for everyone thanked by email",
  ].filter(Boolean) as string[];
  const busy = pending.some((p) => !p.error) || workUploading;

  async function onSaveChanges() {
    if (missing.length || busy) return;
    setSubmitting(true);
    setError(null);
    const res = await saveChanges(work, items, threadTitle, toThanksEntries(thanks));
    if (res.error) {
      setError(res.error);
      setSubmitting(false);
      return;
    }
    if (res.thanksError) window.alert(`Saved. The thanks didn\u2019t save (${res.thanksError}); change them with Edit on the thread.`);
    router.push("/rabobank-delivery");
    router.refresh();
  }

  async function onSubmit() {
    if (missing.length || busy) return;
    if (!window.confirm(`Submit "${work.title}"? It goes on your page with the process thread, and into ${ownerName}'s collection.`)) return;
    setSubmitting(true);
    setError(null);
    const res = await submit(work, items, threadTitle, toThanksEntries(thanks));
    if (res.error) {
      setError(res.error);
      setSubmitting(false);
      return;
    }
    if (res.thanksError) window.alert(`Delivered. The thanks didn\u2019t save (${res.thanksError}); add them with Edit on the thread.`);
    try { localStorage.removeItem(thanksKey); } catch {}
    // The QR for the back of the work goes straight to their downloads.
    const a = document.createElement("a");
    a.href = "/rabobank-delivery/qr";
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    router.refresh();
  }

  return (
    <div className="pb-28">
      <div className={`${WRAP} pt-16`}>
        <p className="t-section-label mb-4">Commission for {ownerName}</p>
        <h1 className="t-display max-w-[760px] text-[40px] sm:text-[52px]">{editing ? "Edit the delivery." : "Deliver the work."}</h1>
        {!editing && (
          <>
            <p className="t-body mt-4 max-w-[620px] text-[color:var(--fg-muted)]">
              Add the process, then the finished work. When you submit, the work goes on your page with its process thread, moves into {ownerName}&rsquo;s collection, and you get the QR code for the back.
            </p>
            <p className="mt-3 text-[13px] text-[color:var(--fg-subtle)]" aria-live="polite">
              {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : saveState === "error" ? "Not saved" : "Saves as you go"}
            </p>
          </>
        )}
      </div>

      {/* ── 01 Process ── */}
      <section className={`${WRAP} mt-16`}>
        <div className="border-t border-border pt-8">
          <p className="t-section-label mb-2">01</p>
          <h2 className="t-heading text-[26px]">From sketch to final artwork</h2>
          <p className="t-body-sm mt-2 max-w-[620px] text-[color:var(--fg-muted)]">
            Every sketch, study, work-in-progress photo and video, all at once. Give each a caption and the date it actually happened, and they&rsquo;ll show in that order.
          </p>

          <div className="mt-6 max-w-[620px]">
            <label className={LABEL} htmlFor="thread-title">Thread title</label>
            <input
              id="thread-title"
              value={threadTitle}
              onChange={(e) => setThreadTitle(e.target.value)}
              maxLength={120}
              placeholder="e.g. Painting the Te Puke event space"
              required
              aria-required="true"
              className={FIELD}
            />
          </div>

          <div className="mt-6 max-w-[620px]">
            <p className={LABEL}>Thanks</p>
            <ThanksEditor draft={thanks} onChange={setAndKeepThanks} />
          </div>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); addProcessFiles(e.dataTransfer.files); }}
            className={`mt-6 flex flex-col items-center justify-center gap-3 border border-dashed px-6 py-12 text-center transition-colors ${dragOver ? "border-foreground bg-white" : "border-[color:var(--fg-subtle)] bg-feed-bg"}`}
          >
            <p className="text-[15px]">Drop photos and videos here</p>
            <button type="button" onClick={() => processInput.current?.click()} className="btn btn-outline">
              Choose files
            </button>
            <p className="text-[12px] text-[color:var(--fg-muted)]">Photos, and videos up to 200MB each</p>
            <input ref={processInput} type="file" multiple accept="image/*,video/*" className="sr-only" tabIndex={-1} onChange={(e) => addProcessFiles(e.target.files)} />
          </div>

          {pending.length > 0 && (
            <ul className="mt-4 space-y-1 text-[13px]">
              {pending.map((p) => (
                <li key={p.id} className={p.error ? "text-[color:var(--red)]" : "text-[color:var(--fg-muted)]"}>
                  {p.error ? `${p.name} didn't upload (${p.error}).` : `Uploading ${p.name}…`}
                  {p.error && (
                    <button type="button" className="ml-2 underline underline-offset-4" onClick={() => setPending((prev) => prev.filter((x) => x.id !== p.id))}>
                      Dismiss
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {sorted.length > 0 && (
            <ol className="mt-8 divide-y divide-border border-y border-border">
              {sorted.map((it, n) => (
                <li key={it.id} className="grid grid-cols-[72px_minmax(0,1fr)] gap-4 py-5 sm:grid-cols-[120px_minmax(0,1fr)_180px] sm:gap-6">
                  <div className="relative h-[72px] w-[72px] overflow-hidden bg-feed-bg sm:h-[120px] sm:w-[120px]">
                    {it.kind === "video" ? (
                      <video src={`${it.url}#t=0.5`} preload="metadata" muted className="h-full w-full object-cover" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.thumb_url ?? it.url} alt="" className="h-full w-full object-cover" />
                    )}
                    <span className="absolute left-1 top-1 bg-white/85 px-1.5 text-[11px] tabular-nums">{n + 1}</span>
                    {it.kind === "video" && <span className="absolute bottom-1 left-1 bg-black/70 px-1.5 text-[11px] text-white">Video</span>}
                  </div>
                  <div className="min-w-0">
                    <label className="sr-only" htmlFor={`cap-${it.id}`}>Caption</label>
                    <textarea
                      id={`cap-${it.id}`}
                      value={it.caption}
                      onChange={(e) => patchItem(it.id, { caption: e.target.value })}
                      rows={3}
                      maxLength={2000}
                      placeholder="What's happening here?"
                      className={`${FIELD} resize-y`}
                    />
                  </div>
                  <div className="col-start-2 flex items-center justify-between gap-3 sm:col-start-3 sm:flex-col sm:items-stretch sm:justify-start">
                    <div>
                      <label className="mb-1 block text-[12px] text-[color:var(--fg-muted)]" htmlFor={`date-${it.id}`}>Date</label>
                      <input
                        id={`date-${it.id}`}
                        type="date"
                        value={it.date}
                        onChange={(e) => patchItem(it.id, { date: e.target.value })}
                        className={`${FIELD} ${it.date ? "" : "border-[color:var(--red)]"}`}
                      />
                    </div>
                    <button type="button" onClick={() => removeItem(it.id)} className="self-end text-[13px] text-[color:var(--fg-muted)] underline-offset-4 hover:text-foreground hover:underline sm:self-start">
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      {/* ── 02 The finished work ── */}
      <section className={`${WRAP} mt-20`}>
        <div className="border-t border-border pt-8">
          <p className="t-section-label mb-2">02</p>
          <h2 className="t-heading text-[26px]">The finished work</h2>
          <p className="t-body-sm mt-2 max-w-[620px] text-[color:var(--fg-muted)]">
            One photo of the finished piece. It becomes the work on your page and closes the process thread, so you only upload it here.
          </p>

          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              {work.image_url ? (
                <div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={work.image_url} alt="The finished work" className="w-full border border-border bg-white object-contain" />
                  <button type="button" onClick={() => workInput.current?.click()} className="mt-3 text-[13px] text-[color:var(--fg-muted)] underline underline-offset-4 hover:text-foreground">
                    {workUploading ? "Uploading…" : "Replace photo"}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => workInput.current?.click()}
                  className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 border border-dashed border-[color:var(--fg-subtle)] bg-feed-bg text-[15px] transition-colors hover:border-foreground"
                >
                  {workUploading ? "Uploading…" : "Add the photo of the finished work"}
                  <span className="text-[12px] text-[color:var(--fg-muted)]">Straight on, well lit, the whole piece</span>
                </button>
              )}
              <input ref={workInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => setWorkImage(e.target.files?.[0])} />
            </div>

            <div className="grid content-start gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={LABEL} htmlFor="w-title">Title</label>
                <input id="w-title" value={work.title} onChange={(e) => setWork({ ...work, title: e.target.value })} maxLength={200} placeholder="e.g. Harvest at Te Puke" required aria-required="true" className={FIELD} />
              </div>
              <div>
                <label className={LABEL} htmlFor="w-medium">Medium</label>
                <input id="w-medium" value={work.medium} onChange={(e) => setWork({ ...work, medium: e.target.value })} maxLength={200} placeholder="Acrylic on canvas" className={FIELD} />
              </div>
              <div>
                <label className={LABEL} htmlFor="w-size">Size</label>
                <input id="w-size" value={work.dimensions} onChange={(e) => setWork({ ...work, dimensions: e.target.value })} maxLength={100} placeholder="1800 × 900 mm" className={FIELD} />
              </div>
              <div>
                <label className={LABEL} htmlFor="w-year">Year</label>
                <input id="w-year" value={work.year} onChange={(e) => setWork({ ...work, year: e.target.value })} maxLength={20} inputMode="numeric" placeholder="2026" className={FIELD} />
              </div>
              <div>
                <label className={LABEL} htmlFor="w-done">Date finished</label>
                <input id="w-done" type="date" value={work.completed_on} onChange={(e) => setWork({ ...work, completed_on: e.target.value })} className={FIELD} />
              </div>
              <div className="sm:col-span-2">
                <label className={LABEL} htmlFor="w-desc">About the work</label>
                <textarea
                  id="w-desc"
                  value={work.description}
                  onChange={(e) => setWork({ ...work, description: e.target.value })}
                  rows={8}
                  maxLength={5000}
                  placeholder="What it's about, how it was made, what it means for the place it hangs."
                  className={`${FIELD} resize-y`}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 03 Submit ── */}
      <section className={`${WRAP} mt-20`}>
        <div className="border-t border-border pt-8">
          <p className="t-section-label mb-2">03</p>
          <h2 className="t-heading text-[26px]">{editing ? "Save" : "Submit"}</h2>
          <p className={`t-body-sm mt-2 max-w-[620px] text-[color:var(--fg-muted)] ${editing ? "hidden" : ""}`}>
            The work goes on your page, the {items.length} process {items.length === 1 ? "item becomes" : "items become"} its thread, and it moves into {ownerName}&rsquo;s collection with its provenance record. You&rsquo;ll get the QR code for the back straight away.
          </p>
          {missing.length > 0 && <p className="mt-4 text-[14px]">Still needed: {missing.join(", ")}.</p>}
          {error && <p className="mt-4 text-[14px] text-[color:var(--red)]">{error}</p>}
          <button
            type="button"
            onClick={editing ? onSaveChanges : onSubmit}
            disabled={missing.length > 0 || busy || submitting}
            className="btn btn-primary mt-6 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {editing ? (submitting ? "Saving…" : "Save changes") : submitting ? "Submitting…" : "Submit and get the QR code"}
          </button>
          {editing && (
            <Link href="/rabobank-delivery" className="btn btn-outline ml-3 mt-6 inline-flex">Cancel</Link>
          )}
        </div>
      </section>
    </div>
  );
}
