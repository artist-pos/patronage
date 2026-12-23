"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const EVENT_NAME = /^[a-z][a-z0-9_]{1,63}$/;

// public: analytics from signed-out pages. Bounded by shape, size and a
// per-IP limit; written server-side since the table no longer takes inserts
// from the browser roles (migration 244).
export async function trackEvent(
  eventType: string,
  payload: Record<string, string>
) {
  if (typeof eventType !== "string" || !EVENT_NAME.test(eventType)) return;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;

  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(payload).slice(0, 20)) {
    if (!/^[a-zA-Z0-9_]{1,40}$/.test(k)) continue;
    if (v == null) continue;
    clean[k] = String(v).slice(0, 300);
  }

  let ip = "unknown";
  try {
    ip = await getClientIp();
  } catch {
    // Called outside a request (cron, webhook): no visitor to limit.
  }
  if (ip !== "unknown" && !(await checkRateLimit(`event:${ip}`, 600, 3600))) return;

  await createAdminClient().from("analytics_events").insert({ event_type: eventType, payload: clean });
}
