"use client";

import { useRef, useState, useTransition } from "react";
import {
  uploadSourceDocument,
  deleteSourceDocument,
} from "@/app/dashboard/collection/actions";
import type {
  ArtworkSourceDocument,
  ArtworkSourceDocumentType,
} from "@/types/database";
import { DROP, DROP_IC, DROP_U, FLD, FL, UPLOAD_PATH } from "./board-styles";

const DOC_TYPE_OPTIONS: { value: ArtworkSourceDocumentType; label: string }[] = [
  { value: "certificate", label: "Existing certificate" },
  { value: "invoice",     label: "Invoice" },
  { value: "receipt",     label: "Gallery receipt" },
  { value: "other",       label: "Other" },
];

interface DocWithUrl extends ArtworkSourceDocument {
  signedUrl: string | null;
}

interface Props {
  artworkId: string;
  initialDocs: DocWithUrl[];
}

/**
 * Source documents are scans of the existing paper trail (gallery invoices,
 * certificates, receipts). They live in a private bucket and are never
 * surfaced publicly — only the uploader can read them via signed URL.
 */
export function SourceDocsUploader({ artworkId, initialDocs }: Props) {
  const [docs, setDocs] = useState(initialDocs);
  const [docType, setDocType] = useState<ArtworkSourceDocumentType>("certificate");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function handleUpload(file: File) {
    setError(null);
    const form = new FormData();
    form.set("artworkId", artworkId);
    form.set("documentType", docType);
    form.set("description", description);
    form.set("file", file);
    startTransition(async () => {
      const result = await uploadSourceDocument(form);
      if (result.error) {
        setError(result.error);
        return;
      }
      // The signed URL is server-rendered; reload to pick up the new row.
      window.location.reload();
    });
  }

  function handleDelete(docId: string) {
    if (!confirm("Delete this document?")) return;
    startTransition(async () => {
      const result = await deleteSourceDocument(docId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setDocs((prev) => prev.filter((d) => d.id !== docId));
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={FL}>Document type</span>
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value as ArtworkSourceDocumentType)}
            className={FLD}
          >
            {DOC_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={FL}>Description (optional)</span>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Original gallery certificate, 2003"
            className={FLD}
          />
        </label>
      </div>

      <label className={DROP}>
        <span className={DROP_IC}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={UPLOAD_PATH} /></svg>
        </span>
        <span className="text-sm">
          <span className={DROP_U}>{isPending ? "Uploading…" : "Add a file"}</span>
          <span className="block text-xs text-[color:var(--ink3)]">PDF or image</span>
        </span>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleUpload(file);
            if (fileRef.current) fileRef.current.value = "";
          }}
          disabled={isPending}
          className="sr-only"
        />
      </label>
      {error && <p className="text-xs text-[#B42318]">{error}</p>}

      {docs.length > 0 && (
        <ul className="border-t border-[#E7E5E4]">
          {docs.map((doc) => (
            <li key={doc.id} className="flex items-center gap-3 border-b border-[#E7E5E4] py-2.5">
              <span className="min-w-[84px] text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">
                {doc.document_type}
              </span>
              <span className="flex-1 truncate text-sm">
                {doc.description || doc.storage_path.split("/").pop()}
              </span>
              {doc.signedUrl ? (
                <a
                  href={doc.signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border-b border-[color:var(--fg-subtle)] text-xs text-foreground hover:border-foreground"
                >
                  View
                </a>
              ) : (
                <span className="text-xs text-[color:var(--fg-subtle)]">No preview</span>
              )}
              <button
                type="button"
                onClick={() => handleDelete(doc.id)}
                disabled={isPending}
                className="text-xs text-[color:var(--ink3)] transition-colors hover:text-[#B42318]"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
