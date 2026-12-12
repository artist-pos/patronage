"use client";

import { cn } from "@/lib/utils";

interface Props extends Omit<React.ComponentProps<"button">, "onChange"> {
  on?: boolean;
  /** Optional count, shown faded after the label. */
  count?: number;
}

/** Filter chip. Pressed chips fill with ink. */
export function Chip({ on = false, count, className, children, ...rest }: Props) {
  return (
    <button type="button" aria-pressed={on} className={cn("ui-chip", className)} {...rest}>
      {children}
      {typeof count === "number" && <i>{count}</i>}
    </button>
  );
}
