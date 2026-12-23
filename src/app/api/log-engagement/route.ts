import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const VALID_TYPES = new Set([
  "view", "play", "enquiry", "share",
  "scan", "commerce_click", "email_capture",
  "follow_click", "profile_click", "work_click",
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// public: engagement beacons from campaign pages, signed out. Validated and
// limited per IP; written server-side (migration 244 closed browser inserts).
export async function POST(request: NextRequest) {
  try {
    const { work_id, event_type, campaign_id } = await request.json();

    if (!event_type) {
      return NextResponse.json({ error: "Missing event_type" }, { status: 400 });
    }

    if (!VALID_TYPES.has(event_type)) {
      return NextResponse.json({ error: "Invalid event_type" }, { status: 400 });
    }
    if ((work_id != null && !UUID.test(String(work_id))) || (campaign_id != null && !UUID.test(String(campaign_id)))) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const ip = await getClientIp();
    if (!(await checkRateLimit(`engagement:${ip}`, 300, 3600))) {
      return NextResponse.json({ ok: true });
    }

    await createAdminClient().from("engagement_logs").insert({
      work_id: work_id ?? null,
      event_type,
      campaign_id: campaign_id ?? null,
    });

    return NextResponse.json({ ok: true });
  } catch {
    // Fire-and-forget: always return 200 so the client doesn't retry
    return NextResponse.json({ ok: true });
  }
}
