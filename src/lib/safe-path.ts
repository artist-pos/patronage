/**
 * True for a same-site path such as "/studio?tab=works", safe to redirect to.
 *
 * Rejects "//evil.com" and "/\evil.com" (browsers read both as another site),
 * and anything with control characters or a scheme.
 */
export function isSafePath(p: string | null | undefined): p is string {
  return (
    typeof p === "string" &&
    p.length > 0 &&
    p.length <= 2048 &&
    p.startsWith("/") &&
    p[1] !== "/" &&
    p[1] !== "\\" &&
    !/[\u0000-\u001f\u007f]/.test(p)
  );
}
