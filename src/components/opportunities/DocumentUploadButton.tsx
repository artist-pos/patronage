"use client";
import { ownedUploadPath } from "@/lib/storage-path";

import { useRef, useState } from "react";
import { FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ApplicationLink } from "@/types/database";

const DOC_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const DOC_MAX_MB = 20;

interface Props {
  /** Storage folder inside opportunity-images, e.g. `listings/<id>/docs`. */
  folder: string;
  /** Called once per drop or pick, with a labelled link for each file that uploaded. */
  onUploaded: (links: ApplicationLink[]) => void;
}

/**
 * Drop zone for a listing's documents (guidelines, an entry form): drag files
 * on, or click to choose. The caller adds each result to the application
 * links, so every document becomes a labelled button on the public listing.
 * Needs a signed-in user: storage RLS refuses anonymous uploads.
 */
export function DocumentUploadButton({ folder, onUploaded }: Props) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(file: File): Promise<ApplicationLink | null> {
    if (!DOC_TYPES.includes(file.type)) {
      setError("Use a PDF or Word document.");
      return null;
    }
    if (file.size > DOC_MAX_MB * 1024 * 1024) {
      setError(`Keep documents under ${DOC_MAX_MB} MB.`);
      return null;
    }
    const supabase = createClient();
    const path = await ownedUploadPath(`${folder}/${new Date().getTime()}-${file.name.replace(/[^a-z0-9.]/gi, "_")}`);
    const { error: upErr } = await supabase.storage
      .from("opportunity-images")
      .upload(path, file, { contentType: file.type, upsert: true });
    if (upErr) {
      setError("That upload didn’t work. Try again, or use a PDF.");
      return null;
    }
    const { data: { publicUrl } } = supabase.storage.from("opportunity-images").getPublicUrl(path);
    const label = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Document";
    return { label, url: publicUrl };
  }

  // Reported together once all are up: the caller appends to the links it
  // holds, so one call per file would let each overwrite the last.
  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setUploading(true);
    const links: ApplicationLink[] = [];
    for (const file of Array.from(files)) {
      const link = await upload(file);
      if (link) links.push(link);
    }
    setUploading(false);
    if (links.length) onUploaded(links);
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); void handleFiles(e.dataTransfer.files); }}
        disabled={uploading}
        className={`flex w-full flex-col items-center justify-center gap-1.5 border bg-white px-4 py-6 text-center transition-colors disabled:opacity-60 ${
          dragOver ? "border-foreground bg-stone-50" : "border-[#A8A29E] hover:border-foreground"
        }`}
      >
        <FileText className="h-5 w-5 text-[#78716C]" aria-hidden />
        <span className="text-sm text-foreground">
          {uploading ? "Uploading…" : "Drop a document here, or click to choose"}
        </span>
        <span className="text-xs text-[#78716C]">PDF or Word, up to {DOC_MAX_MB} MB</span>
      </button>
      {error && <p className="mt-1.5 text-[13px] text-[#C8321E]">{error}</p>}
      <input
        ref={fileRef}
        type="file"
        multiple
        accept={DOC_TYPES.join(",")}
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** Application links with blank rows dropped, plus the new document links. */
export function withDocumentLink(links: ApplicationLink[], docs: ApplicationLink[]): ApplicationLink[] {
  return [...links.filter((l) => l.url.trim() || l.label.trim()), ...docs];
}
