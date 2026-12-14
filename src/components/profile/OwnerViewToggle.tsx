"use client";

import { useState } from "react";
import Link from "next/link";

/**
 * Owner bar on an organisation's own page (R11 Partner owner board). "View as a
 * visitor" hides everything marked owner-only, without leaving the page.
 */
export function OwnerViewToggle({ children }: { children: React.ReactNode }) {
  const [visitor, setVisitor] = useState(false);
  return (
    <div data-visitor={visitor} className="group/owner">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-[#F2F1EF] px-6 py-2.5 text-[14px] sm:px-12">
        <span>Your organisation’s page.</span>
        <span className="text-[#A8A29E]">{visitor ? "This is what visitors see." : "Grey panels and dashed prompts are only shown to you."}</span>
        <span className="ml-auto flex gap-2">
          <button type="button" onClick={() => setVisitor((v) => !v)} className="btn btn-outline h-8 text-[13px]">
            {visitor ? "Back to your view" : "View as a visitor"}
          </button>
          <Link href="/profile/edit" className="btn btn-primary h-8 text-[13px]">Edit page</Link>
        </span>
      </div>
      {children}
    </div>
  );
}
