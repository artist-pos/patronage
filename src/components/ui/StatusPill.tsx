import { cn } from "@/lib/utils";

/**
 * Status in four tones, so status reads before the word does:
 * - plain: neutral facts (Not for sale, New)
 * - live: emerald, it's out there (Available, Listed, Open)
 * - needs: amber, needs you (On hold, Draft · 2 of 4 steps)
 * - final: ink fill, settled (Sold, Selected)
 */
export type PillTone = "plain" | "live" | "needs" | "final";

interface Props {
  tone?: PillTone;
  className?: string;
  children: React.ReactNode;
}

export function StatusPill({ tone = "plain", className, children }: Props) {
  return (
    <span className={cn("ui-pill", className)} data-tone={tone}>
      {children}
    </span>
  );
}
