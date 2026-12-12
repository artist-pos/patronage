/**
 * Save glyph: a sharp-cornered pushpin (pin to a board). The head fills once
 * saved. Icon-only everywhere: Save never carries the word.
 */
export function PinIcon({ filled = false, className = "h-4 w-4" }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="miter" aria-hidden>
      <path d="M5 1.5h6v1.5l-1 1v3.5l2.5 2.5H3.5L6 7.5V4L5 3z" fill={filled ? "currentColor" : "none"} />
      <path d="M8 10v4.5" strokeLinecap="square" />
    </svg>
  );
}
