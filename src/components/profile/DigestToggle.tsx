"use client";

import { useEffect, useState } from "react";
import { updateDigestSubscription } from "@/app/profile/privacy-actions";

interface Props {
  initial: boolean;
  /** When true, silently syncs the subscription on mount (used for artists whose db value is null) */
  autoSync?: boolean;
}

export function DigestToggle({ initial, autoSync }: Props) {
  const [subscribed, setSubscribed] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Silently subscribe on mount when the db value was null and we defaulted to true
  useEffect(() => {
    if (autoSync && initial) {
      updateDigestSubscription(true).catch(console.error);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggle() {
    const next = !subscribed;
    setSubscribed(next);
    setSaving(true);
    const result = await updateDigestSubscription(next);
    setSaving(false);
    if (result?.error) {
      setSubscribed(!next);
      setToast(result.error);
    } else {
      setToast(next ? "Subscribed to weekly digest." : "Unsubscribed from weekly digest.");
    }
    setTimeout(() => setToast(null), 5000);
  }

  return (
    <div className="flex items-start justify-between gap-6 border-t border-border py-4">
      <div className="min-w-0">
        <p className="text-[15px] leading-[22px]">Weekly digest</p>
        <p className="mt-0.5 max-w-[560px] text-[13px] leading-[19px] text-[color:var(--ink3)]">
          {subscribed
            ? "You are subscribed. We'll send new and closing-soon opportunities to your inbox each week."
            : "Subscribe to receive new and closing-soon opportunities in your inbox each week."}
        </p>
        {toast && (
          <p className="mt-1 text-[13px] text-[color:var(--brand)]">{toast}</p>
        )}
      </div>
      <button
        type="button"
        role="checkbox"
        aria-checked={subscribed}
        onClick={toggle}
        disabled={saving}
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${subscribed ? "border-foreground bg-foreground text-white" : "border-[#A8A29E] bg-white"}`}
      >
        {subscribed && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
            <path d="M5 12l5 5L20 7" />
          </svg>
        )}
      </button>
    </div>
  );
}
