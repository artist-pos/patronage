"use client";

import { useEffect } from "react";

// The page's inline script sends phones to the demo on a full page load. This
// covers arriving by a client-side link, where that script doesn't run.
export function OpenDemoOnPhones({ href }: { href: string }) {
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) window.location.replace(href);
  }, [href]);
  return null;
}
