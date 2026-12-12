"use client";

import { useRef, useState } from "react";
import { BTN2 } from "./board-styles";

export interface ParsedCertificate {
  title: string | null;
  artist: string | null;
  medium: string | null;
  year: number | null;
  dimensions: string | null;
  edition: string | null;
}

interface Props {
  onParsed: (parsed: ParsedCertificate) => void;
}

/**
 * Scan a paper certificate and pre-fill the upload form. The OCR is form
 * pre-fill only — the user reviews and edits every field before saving.
 * Tesseract is large (~3 MB) so it's loaded only when the user picks a file.
 */
export function OcrScanInput({ onParsed }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    setBusy(true);
    try {
      const { default: Tesseract } = await import("tesseract.js");
      const { data } = await Tesseract.recognize(file, "eng");
      onParsed(parseCertificateText(data.text));
    } catch (err) {
      console.error(err);
      setError("Couldn't read that image. Fill in the details by hand.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <label className={`${BTN2} w-full cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M7 12h10" /></svg>
        {busy ? "Reading…" : "Scan a label or invoice"}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
          }}
          disabled={busy}
          className="sr-only"
        />
      </label>
      {error && <p className="mt-1.5 text-xs text-[#B42318]">{error}</p>}
    </div>
  );
}

// Heuristic field extraction. Most NZ/AU paper certificates use a "Field:
// value" layout, one per line. We don't try to parse free-form prose — if the
// pattern doesn't match, the field stays null and the user fills it.
function parseCertificateText(raw: string): ParsedCertificate {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const find = (...labels: string[]): string | null => {
    for (const line of lines) {
      const match = line.match(/^([A-Za-z\s/&]+?)\s*[:\-–]\s*(.+)$/);
      if (!match) continue;
      const label = match[1].toLowerCase().trim();
      if (labels.some((l) => label.includes(l))) {
        return match[2].trim() || null;
      }
    }
    return null;
  };

  const yearText = find("year", "date created", "created");
  const yearMatch = yearText?.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  const year = yearMatch ? Number.parseInt(yearMatch[1], 10) : null;

  return {
    title: find("title", "work", "artwork"),
    artist: find("artist", "by", "creator"),
    medium: find("medium", "material"),
    year,
    dimensions: find("dimensions", "size"),
    edition: find("edition"),
  };
}
