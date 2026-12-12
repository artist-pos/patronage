"use client";

import { useState } from "react";

interface Props {
  initial: boolean;
  title: string;
  onCopy: string;
  offCopy: string;
  onToast: string;
  offToast: string;
  save: (enabled: boolean) => Promise<{ error?: string }>;
}

/** A labelled on/off switch for one email preference. */
export function EmailPrefToggle({ initial, title, onCopy, offCopy, onToast, offToast, save }: Props) {
  const [enabled, setEnabled] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  async function toggle() {
    const next = !enabled;
    setEnabled(next);
    setSaving(true);
    const result = await save(next);
    setSaving(false);
    if (result?.error) {
      setEnabled(!next);
      setToast(result.error);
    } else {
      setToast(next ? onToast : offToast);
    }
    setTimeout(() => setToast(null), 5000);
  }

  return (
    <div className="flex items-start justify-between gap-6 border-t border-border py-4">
      <div className="min-w-0">
        <p className="text-[15px] leading-[22px]">{title}</p>
        <p className="mt-0.5 max-w-[560px] text-[13px] leading-[19px] text-[color:var(--ink3)]">{enabled ? onCopy : offCopy}</p>
        {toast && <p className="mt-1 text-[13px] text-[color:var(--brand)]">{toast}</p>}
      </div>
      <button
        type="button"
        role="checkbox"
        aria-checked={enabled}
        aria-label={title}
        onClick={toggle}
        disabled={saving}
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${enabled ? "border-foreground bg-foreground text-white" : "border-[#A8A29E] bg-white"}`}
      >
        {enabled && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
            <path d="M5 12l5 5L20 7" />
          </svg>
        )}
      </button>
    </div>
  );
}
