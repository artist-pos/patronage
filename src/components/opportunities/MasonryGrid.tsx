"use client";

import { Fragment } from "react";
import { OpportunityCard } from "./OpportunityCard";
import { OpportunitySignupModalTrigger } from "./OpportunitySignupModalTrigger";
import { OpportunityGate, type LockedSummary } from "./OpportunityGate";
import { PostSelectToggle } from "./AdminPostTray";
import type { Opportunity, OpportunityWithMatch } from "@/types/database";

interface Props {
  opportunities: (Opportunity | OpportunityWithMatch)[];
  view?: "gallery" | "list";
  priorityOffset?: number;
  isAuthenticated?: boolean;
  /** Opportunities withheld from a signed-out visitor. When set, the gate replaces the signup popup. */
  lockedCount?: number;
  lockedSummary?: LockedSummary;
  /** Admin only: adds a tick to each card for picking listings for a social post. */
  selectable?: boolean;
}

// Roughly the 5th row of a 3-column grid — deep enough to be a deliberate
// "you're clearly browsing" signal, not a knee-jerk reaction to the first
// couple of cards.
const SIGNUP_MODAL_TRIGGER_AFTER = 15;

export function MasonryGrid({ opportunities, view = "gallery", priorityOffset = 0, isAuthenticated = false, lockedCount = 0, lockedSummary, selectable = false }: Props) {
  if (view === "list") {
    return (
      <div className="border-t border-black">
        {opportunities.map((opp, i) => (
          <div key={opp.id} className="relative">
            {selectable && <PostSelectToggle id={opp.id} />}
            <OpportunityCard opp={opp} view="list" priority={i < 6} isAuthenticated={isAuthenticated} />
          </div>
        ))}
        {lockedCount > 0 && <OpportunityGate lockedCount={lockedCount} summary={lockedSummary} />}
      </div>
    );
  }

  const showSignupModalTrigger = !isAuthenticated && lockedCount === 0 && opportunities.length > SIGNUP_MODAL_TRIGGER_AFTER;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {opportunities.map((opp, i) => (
        <Fragment key={opp.id}>
          <div className="relative">
            {selectable && <PostSelectToggle id={opp.id} />}
            <OpportunityCard opp={opp} view="gallery" priority={i + priorityOffset < 3} isAuthenticated={isAuthenticated} />
          </div>
          {showSignupModalTrigger && i === SIGNUP_MODAL_TRIGGER_AFTER - 1 && <OpportunitySignupModalTrigger />}
        </Fragment>
      ))}
      {lockedCount > 0 && <OpportunityGate lockedCount={lockedCount} summary={lockedSummary} />}
    </div>
  );
}
