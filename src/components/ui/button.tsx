import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

/*
 * Three tiers of button, from the R11 Components board:
 * - default (primary): emerald; ink wipes in from the left on hover and the
 *   icon nudges 2px. One per view, so the movement points at the main thing.
 * - outline / secondary: line border; border and text firm up to ink.
 * - ghost (quiet): rests faded, comes up to full ink on a light well.
 * Every tier drops 1px when pressed. Square corners throughout.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-none text-sm leading-none border transition-[color,border-color,background-color] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--brand)] aria-invalid:border-destructive motion-reduce:transition-none",
  {
    variants: {
      variant: {
        default:
          "relative isolate overflow-hidden border-brand bg-brand font-medium text-white before:absolute before:inset-0 before:-z-10 before:origin-left before:scale-x-0 before:bg-foreground before:transition-transform before:duration-[280ms] before:ease-[cubic-bezier(.2,.7,.2,1)] before:content-[''] hover:border-foreground hover:before:scale-x-100 focus-visible:before:scale-x-100 [&>svg]:transition-transform [&>svg]:duration-[280ms] hover:[&>svg]:translate-x-0.5 motion-reduce:before:transition-none",
        destructive:
          "border-alarm bg-white text-alarm hover:bg-alarm hover:text-white",
        outline:
          "border-border-mid bg-white text-ink2 hover:border-foreground hover:text-foreground",
        secondary:
          "border-border-mid bg-white text-ink2 hover:border-foreground hover:text-foreground",
        ghost:
          "border-transparent bg-transparent text-[#8A8580] hover:bg-hover hover:text-foreground",
        link: "border-transparent text-foreground underline decoration-[#C9C5C0] underline-offset-4 hover:decoration-foreground",
      },
      size: {
        default: "h-9 px-3.5",
        xs: "h-6 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 px-2 text-[13px]",
        lg: "h-11 px-5 text-[15px]",
        icon: "size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
