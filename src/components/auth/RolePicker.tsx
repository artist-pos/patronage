"use client";

import Link from "next/link";

import { SIGNUP_ROLES, type SignupRole } from "@/lib/signup-roles";

export type { SignupRole };

interface Props {
  selected: SignupRole | null;
  /** Server pages: each option is a link. */
  hrefs?: Record<SignupRole, string>;
  /** Modals: each option is a button. */
  onPick?: (r: SignupRole) => void;
  autoFocus?: boolean;
}

/**
 * The one role picker every create-an-account surface shows, so joining looks
 * the same wherever it starts. A role already known (from a link or an
 * invitation) arrives selected but stays changeable.
 */
export function RolePicker({ selected, hrefs, onPick, autoFocus = false }: Props) {
  return (
    <div role="radiogroup" aria-label="Who are you joining as?" className="flex flex-col gap-2">
      {SIGNUP_ROLES.map((r, i) => {
        const on = selected === r.value;
        const cls = `flex items-start gap-3 border px-4 py-3.5 text-left transition-colors focus-visible:border-foreground focus-visible:outline-none ${
          on ? "border-foreground bg-white" : "border-border bg-white hover:border-foreground"
        }`;
        const body = (
          <>
            <span
              aria-hidden
              className={`mt-[5px] flex h-3.5 w-3.5 shrink-0 items-center justify-center border ${on ? "border-foreground bg-foreground" : "border-[#A8A29E]"}`}
            >
              {on && <span className="h-1.5 w-1.5 bg-white" />}
            </span>
            <span>
              <span className="block text-[15px] font-medium">{r.label}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-[color:var(--fg-muted)]">{r.hint}</span>
            </span>
          </>
        );
        return hrefs ? (
          <Link key={r.value} href={hrefs[r.value]} role="radio" aria-checked={on} replace scroll={false} className={cls}>
            {body}
          </Link>
        ) : (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={on}
            autoFocus={autoFocus && i === 0}
            onClick={() => onPick?.(r.value)}
            className={cls}
          >
            {body}
          </button>
        );
      })}
    </div>
  );
}
