"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markApplied } from "@/app/dashboard/actions";

/** Marks a saved opportunity as applied, so it moves to the Applied tab. */
export function MarkAppliedButton({ opportunityId }: { opportunityId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await markApplied(opportunityId);
            if (res.error) setError(res.error);
            else router.refresh();
          })
        }
        className="text-[13px] text-[#57534E] hover:text-foreground disabled:opacity-50"
      >
        {pending ? "Saving…" : "Mark applied"}
      </button>
      {error && <span className="text-[12px] text-[color:var(--red)]">{error}</span>}
    </span>
  );
}
