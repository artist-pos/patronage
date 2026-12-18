"use client";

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
  /** Called with a labelled link to the uploaded file. */
  onUploaded: (link: ApplicationLink) => void;
  className?: string;
}

/**
 * Uploads a PDF or Word document for a listing (guidelines, an entry form).
 * The caller adds the result to the application links, so each document
 * becomes a labelled button on the public listing. Needs a signed-in user:
 * storage RLS refuses anonymous uploads.
 */
export function DocumentUploadButton({ folder, onUploaded, className }: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setError(null);
    if (!DOC_TYPES.includes(file.type)) return setError("Use a PDF or Word document.");
    if (file.size > DOC_MAX_MB * 1024 * 1024) return setError(`Keep documents under ${DOC_MAX_MB} MB.`);
    setUploading(true);
    const supabase = createClient();
    const path = `${folder}/${new Date().getTime()}-${file.name.replace(/[^a-z0-9.]/gi, "_")}`;
    const { error: upErr } = await supabase.storage
      .from("opportunity-images")
      .upload(path, file, { contentType: file.type, upsert: true });
    setUploading(false);
    if (upErr) return setError("That upload didn’t work. Try again, or use a PDF.");
    const { data: { publicUrl } } = supabase.storage.from("opportunity-images").getPublicUrl(path);
    const label = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Document";
    onUploaded({ label, url: publicUrl });
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className={
          className ??
          "inline-flex min-h-10 items-center gap-2 border border-dashed border-[#A8A29E] bg-white px-4 text-sm text-[#57534E] transition-colors hover:border-foreground hover:text-foreground disabled:opacity-50"
        }
      >
        <FileText className="h-4 w-4" />
        {uploading ? "Uploading…" : "Upload a document"}
      </button>
      {error && <p className="mt-1.5 text-[13px] text-[#C8321E]">{error}</p>}
      <input
        ref={fileRef}
        type="file"
        accept={DOC_TYPES.join(",")}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** Application links with blank rows dropped, plus a new document link. */
export function withDocumentLink(links: ApplicationLink[], doc: ApplicationLink): ApplicationLink[] {
  return [...links.filter((l) => l.url.trim() || l.label.trim()), doc];
}
