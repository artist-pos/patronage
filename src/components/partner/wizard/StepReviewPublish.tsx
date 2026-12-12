"use client";

import type { Opportunity } from "@/types/database";
import type { LocalCriterion } from "./RubricBuilder";
import { ListingCardPreview, ListingChecklist, type BasicsSection } from "./ListingAside";

interface Props {
  opp: Opportunity;
  criteria: LocalCriterion[];
  isPipeline: boolean;
  submitError?: string | null;
  onGo: (section: BasicsSection) => void;
}

export function StepReviewPublish({ opp, criteria, isPipeline, submitError, onGo }: Props) {
  const questionCount = opp.pipeline_config?.questions?.length ?? 0;

  return (
    <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14">
      <div>
        <h2 className="text-[32px] font-normal leading-[38px] tracking-[-0.02em]">Send it to us</h2>
        <p className="mb-[22px] mt-1.5 text-sm text-[color:var(--ink3)]">
          Nothing goes public until we’ve checked it, usually within two working days.
        </p>

        <ListingChecklist opp={opp} isPipeline={isPipeline} onGo={onGo} />

        {isPipeline && (
          <div className="mt-4 text-sm text-[color:var(--ink3)]">
            {questionCount} application question{questionCount !== 1 ? "s" : ""}
            {criteria.length > 0 && ` · ${criteria.length} scoring ${criteria.length !== 1 ? "questions" : "question"}`}
          </div>
        )}

        {isPipeline && !opp.pipeline_paid_at && (
          <div className="mt-7 border border-foreground bg-white p-[18px]">
            <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">Publishing fee</div>
            <div className="text-[15px] leading-6 text-[color:var(--ink2)]">
              Your own questions · review as a list, a board or one by one · score with your team · results held until you send them · final files from chosen artists · 6 and 12-month follow-ups
            </div>
            <div className="mt-3.5 flex items-baseline justify-between border-t border-[#EFEEEC] pt-3">
              <span className="text-[13px] text-[color:var(--ink3)]">One-off publishing fee</span>
              <span className="text-xl">NZD 200</span>
            </div>
            <p className="mt-1.5 text-[13px] leading-[19px] text-[color:var(--ink3)]">
              We check every open call before it goes live and confirm any fee with you then. Your first one is on us.
            </p>
          </div>
        )}

        {submitError && (
          <p className="mt-4 border-l-2 border-[#B42318] bg-[#FDF3F2] px-3.5 py-2.5 text-sm text-[#B42318]">{submitError}</p>
        )}
      </div>

      <div>
        <div className="mb-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">On Opportunities</div>
        <ListingCardPreview opp={opp} />
      </div>
    </div>
  );
}
