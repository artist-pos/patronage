"use client";

import Link from "next/link";

interface Step {
  number: number;
  label: string;
}

interface Props {
  steps: Step[];
  currentStep: number;
  oppId: string;
  type: string;
  saveStatus: "idle" | "saving" | "saved";
  onBack: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  isLastStep?: boolean;
  anonymous?: boolean;
}

export function WizardChrome({
  steps,
  currentStep,
  oppId,
  type: _type,
  saveStatus,
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  isLastStep,
  anonymous = false,
}: Props) {
  const saveLabel = anonymous
    ? "Saved on this device"
    : saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved" : "";
  const exitHref = anonymous ? "/partners" : "/dashboard";

  return (
    <>
      <div className="ams-comfort sticky top-0 z-30 border-b border-[#E7E5E4] bg-[color:var(--background)]">
        <div className="mx-auto flex min-h-16 max-w-[1600px] items-center justify-between gap-6 px-4 py-2 sm:px-6 lg:px-12">
          <Link href={exitHref} className="shrink-0 whitespace-nowrap text-[15px] hover:text-[color:var(--ink3)]">
            ← Leave
          </Link>

          <div className="flex flex-1 items-center justify-center overflow-x-auto">
            {steps.map((step, i) => {
              const done = step.number < currentStep;
              const active = step.number === currentStep;
              return (
                <div key={step.number} className="flex shrink-0 items-center">
                  {i > 0 && <span className="mx-1.5 h-px w-4 bg-[#D6D3D1] sm:w-7" />}
                  <span
                    className={`flex items-center gap-2 px-1 text-sm ${active ? "text-foreground" : "text-[color:var(--ink3)]"}`}
                    aria-current={active ? "step" : undefined}
                  >
                    <i
                      className={`flex h-[26px] w-[26px] flex-none items-center justify-center border text-[13px] not-italic ${
                        done
                          ? "border-[color:var(--brand)] bg-[color:var(--brand)] text-white"
                          : active
                          ? "border-foreground shadow-[inset_0_0_0_1px_#0a0a0a]"
                          : "border-[#D6D3D1]"
                      }`}
                    >
                      {done ? "✓" : i + 1}
                    </i>
                    <span className="hidden sm:inline">{step.label}</span>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {saveLabel && <span className="hidden text-[13px] text-[color:var(--ink3)] sm:block">{saveLabel}</span>}
            {!anonymous && (
              <Link
                href={`/opportunities/${oppId}`}
                target="_blank"
                className="hidden h-[34px] items-center border border-[#D6D3D1] bg-white px-3 text-sm text-[color:var(--ink2)] hover:border-foreground hover:text-foreground sm:inline-flex"
              >
                See it as an artist
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="ams-comfort fixed bottom-0 left-0 right-0 z-30 border-t border-[#E7E5E4] bg-[color:var(--background)]">
        <div className="mx-auto flex h-[72px] max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-12">
          {currentStep > steps[0].number ? (
            <button
              type="button"
              onClick={onBack}
              className="h-9 border border-[#D6D3D1] bg-white px-3 text-sm text-[color:var(--ink2)] hover:border-foreground hover:text-foreground"
            >
              ← Back
            </button>
          ) : (
            <Link href={exitHref} className="text-sm text-[color:var(--ink3)] hover:text-foreground">
              Cancel
            </Link>
          )}

          <span className="hidden text-[13px] text-[color:var(--ink3)] sm:block">
            {saveLabel || "Your work saves as you go"}
          </span>

          <button
            type="button"
            onClick={onNext}
            disabled={nextDisabled}
            className={isLastStep ? "btn btn-primary disabled:opacity-40" : "h-9 border border-foreground bg-white px-4 text-sm hover:bg-foreground hover:text-white disabled:opacity-40"}
          >
            {nextLabel ?? (isLastStep ? "Send to us to check" : "Next")}
          </button>
        </div>
      </div>
    </>
  );
}