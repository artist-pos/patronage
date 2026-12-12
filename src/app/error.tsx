"use client";

import { useEffect } from "react";
import posthog from "posthog-js";
import { DeadEnd } from "@/components/layout/DeadEnd";

// Segment error boundary — Header/Footer (in the root layout) stay mounted,
// only the page content is replaced. Without this, any uncaught client
// exception left the visitor on a dead "Application error" screen with no
// way back in — confirmed happening mid-onboarding via a PostHog session
// replay. capture_exceptions in PostHogProvider only catches errors that
// reach window.onerror; an error a boundary swallows needs reporting here.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    posthog.captureException(error);
  }, [error]);

  return (
    <DeadEnd
      label="Something went wrong"
      title="This page hit a snag."
      body="Nothing you entered was lost. Try again, or head back to the homepage."
      actions={[
        { label: "Try again", onClick: reset },
        { label: "Go home", href: "/" },
      ]}
    />
  );
}