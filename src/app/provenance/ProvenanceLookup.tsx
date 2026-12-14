"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { lookupRecord, type RecordSummary } from "./actions";

const LEDGER_PATTERN = /PTRN-\d{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/i;
const SCANNER_DIV_ID = "provenance-qr-scanner";

type ScanState = "idle" | "starting" | "scanning" | "error";

/**
 * Record lookup (R11 Verify board): type the ID and the answer shows here —
 * the record, or a plain "no record". Scanning the QR, or a photo of the
 * printed ID, still opens the record directly.
 */
export function ProvenanceLookup() {
  const router = useRouter();
  const [ledgerInput, setLedgerInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [result, setResult] = useState<RecordSummary | null | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [scanError, setScanError] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scannerRef = useRef<any>(null);
  const ocrInputRef = useRef<HTMLInputElement>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const id = ledgerInput.trim().toUpperCase().match(LEDGER_PATTERN)?.[0];
    setResult(undefined);
    if (!id) {
      setInputError("That doesn’t look like a Patronage record ID.");
      return;
    }
    setInputError(null);
    startTransition(async () => setResult(await lookupRecord(id)));
  }

  async function startScan() {
    setScanState("starting");
    setScanError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode(SCANNER_DIV_ID);
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decoded: string) => {
          // The QR encodes a full record URL; take the ID from it.
          scanner.stop().catch(() => {});
          scannerRef.current = null;
          setScanState("idle");
          const match = decoded.match(LEDGER_PATTERN)?.[0]?.toUpperCase();
          if (match) router.push(`/provenance/${match}`);
          else setScanError("That QR code didn’t look like a Patronage certificate.");
        },
        () => {}, // per-frame errors are normal
      );
      setScanState("scanning");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setScanState("error");
      setScanError(
        msg.toLowerCase().includes("permission")
          ? "Camera access was denied. Allow camera access and try again."
          : "Couldn’t start the camera. Enter the record ID instead.",
      );
      scannerRef.current = null;
    }
  }

  async function stopScan() {
    if (scannerRef.current) {
      try { await scannerRef.current.stop(); } catch {}
      scannerRef.current = null;
    }
    setScanState("idle");
  }

  useEffect(() => () => {
    if (scannerRef.current) scannerRef.current.stop().catch(() => {});
  }, []);

  // A photo of the printed ID, read on the device (Tesseract, loaded on demand).
  async function handleOcrFile(file: File) {
    setOcrError(null);
    setOcrBusy(true);
    try {
      const { default: Tesseract } = await import("tesseract.js");
      const { data } = await Tesseract.recognize(file, "eng");
      const match = data.text.match(LEDGER_PATTERN)?.[0]?.toUpperCase();
      if (match) {
        setLedgerInput(match);
        setInputError(null);
        router.push(`/provenance/${match}`);
      } else {
        setOcrError("Couldn’t read a record ID from that photo. Try again or type it in.");
      }
    } catch (err) {
      console.error(err);
      setOcrError("Couldn’t read that photo. Type the ID instead.");
    } finally {
      setOcrBusy(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <label htmlFor="record-id" className="sr-only">Record ID</label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              id="record-id"
              type="text"
              value={ledgerInput}
              onChange={(e) => { setLedgerInput(e.target.value); setInputError(null); setResult(undefined); }}
              placeholder="PTRN-2026-XXXX-XXXX"
              spellCheck={false}
              autoCapitalize="characters"
              className={`h-12 w-full border bg-white px-3 pr-12 text-[16px] uppercase tracking-[0.06em] outline-none focus:border-foreground ${inputError ? "border-[color:var(--red)]" : "border-[#D6D3D1]"}`}
            />
            <button
              type="button"
              onClick={() => ocrInputRef.current?.click()}
              disabled={ocrBusy}
              aria-label="Read the printed ID from a photo"
              title="Read the printed ID from a photo"
              className="absolute bottom-1.5 right-1.5 top-1.5 flex items-center px-2.5 text-[color:var(--ink3)] hover:bg-[#EDEBE8] hover:text-foreground disabled:opacity-50"
            >
              <svg className={`h-5 w-5 ${ocrBusy ? "animate-pulse" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
                <path strokeLinejoin="round" d="M6.75 7.5l1.5-2.25h7.5l1.5 2.25H21v11.25H3V7.5h3.75z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </button>
            <input
              ref={ocrInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleOcrFile(f);
                e.target.value = "";
              }}
            />
          </div>
          <button type="submit" disabled={!ledgerInput.trim() || pending} className="btn btn-primary h-12 px-[22px] disabled:opacity-40">
            {pending ? "Looking…" : "Look up"}
          </button>
        </div>
      </form>
      <p className="mt-2 text-[13px] leading-5 text-[color:var(--ink3)]">Format: PTRN-YYYY-XXXX-XXXX</p>
      {inputError && <p className="mt-2 text-[14px] text-[color:var(--red)]">{inputError}</p>}
      {ocrError && <p className="mt-2 text-[14px] text-[color:var(--red)]">{ocrError}</p>}

      {result && (
        <Link href={`/provenance/${result.ledgerId}`} className="mt-6 grid grid-cols-[112px_minmax(0,1fr)] gap-4 border border-foreground bg-white p-3.5">
          <span className="flex h-28 items-center justify-center bg-[#F0EEEA] p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={result.imageUrl} alt="" className="max-h-full max-w-full" />
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] uppercase leading-[14px] tracking-[0.14em]">Record found</span>
            <span className="mt-1 block text-[17px] leading-[23px]">{result.title}</span>
            <span className="block text-[13px] leading-5 text-[color:var(--ink3)]">
              {result.artist}{result.year ? `, ${result.year}` : ""}{result.tier ? ` · ${result.tier}` : ""}
            </span>
            <span className="mt-1.5 inline-block border-b border-[#A8A29E] text-[14px]">Open the record →</span>
          </span>
        </Link>
      )}
      {result === null && (
        <div className="mt-6 border-l-2 border-[color:var(--amber)] bg-[color:var(--amber-tint)] px-3.5 py-3 text-[14px] leading-5">
          <b className="font-medium">No record with that ID</b>
          <br />
          <span className="text-[13px] text-[#44403C]">Check the letters against the certificate. O and 0 are easy to mix up.</span>
        </div>
      )}

      <div className="mt-7 border-t border-border pt-5">
        <div id={SCANNER_DIV_ID} className={`overflow-hidden bg-[#1c1917] ${scanState === "scanning" ? "mb-3 block min-h-[280px]" : "hidden"}`} />
        {scanState === "scanning" ? (
          <button type="button" onClick={stopScan} className="btn btn-outline">Stop camera</button>
        ) : (
          <button type="button" onClick={startScan} disabled={scanState === "starting"} className="btn btn-outline disabled:opacity-60">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
              <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" />
            </svg>
            {scanState === "starting" ? "Starting camera…" : "Scan the QR code"}
          </button>
        )}
        {scanError && <p className="mt-2 text-[14px] text-[color:var(--red)]">{scanError}</p>}
      </div>
    </div>
  );
}
