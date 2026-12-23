import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";

const FROM = process.env.RESEND_FROM ?? "Patronage <noreply@patronage.nz>";
const TO = process.env.SECURITY_ALERT_EMAIL ?? "hello@patronage.nz";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

/** Actions an admin should hear about one by one. Anything else is counted. */
const ALERT_EACH = new Set(["profile.role_changed", "profile.privileged_changed", "profile.created_privileged"]);

type Row = {
  id: number;
  at: string;
  actor_id: string | null;
  actor_kind: string;
  action: string;
  target_table: string | null;
  target_id: string | null;
  detail: Record<string, unknown>;
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Emails the security contact about new entries in security_audit_log
 * (written by the migration 244 triggers), then stamps them alerted_at so
 * each entry is reported once. Runs every 15 minutes from vercel.json.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("security_audit_log")
    .select("id, at, actor_id, actor_kind, action, target_table, target_id, detail")
    .is("alerted_at", null)
    .order("at", { ascending: true })
    .limit(500);

  // Before migration 244 runs the table doesn't exist: nothing to report yet.
  if (error) return NextResponse.json({ ok: false, reason: error.code ?? "query_failed" });
  const rows = (data ?? []) as Row[];
  if (rows.length === 0) return NextResponse.json({ ok: true, alerted: 0 });

  const each = rows.filter((r) => ALERT_EACH.has(r.action));
  const counted = new Map<string, number>();
  for (const r of rows) if (!ALERT_EACH.has(r.action)) counted.set(r.action, (counted.get(r.action) ?? 0) + 1);

  if (each.length > 0 || counted.size > 0) {
    const lines = each.map((r) => {
      const when = new Date(r.at).toLocaleString("en-NZ", { timeZone: "Pacific/Auckland" });
      return `<tr><td>${esc(when)}</td><td>${esc(r.action)}</td><td>${esc(r.actor_kind)}${r.actor_id ? ` ${esc(r.actor_id)}` : ""}</td><td>${esc(r.target_table ?? "")} ${esc(r.target_id ?? "")}</td><td><code>${esc(JSON.stringify(r.detail))}</code></td></tr>`;
    });
    const summary = [...counted.entries()].map(([a, n]) => `<li>${esc(a)}: ${n}</li>`).join("");
    const html = `
      <p>New entries in the security audit log on ${esc(SITE_URL)}.</p>
      ${each.length ? `<p><strong>${each.length} change${each.length === 1 ? "" : "s"} to roles or account permissions.</strong> If you didn't make ${each.length === 1 ? "this" : "these"}, treat it as an incident.</p>
      <table cellpadding="6" border="1" style="border-collapse:collapse;font-size:12px"><tr><th>When</th><th>What</th><th>Who</th><th>Target</th><th>Detail</th></tr>${lines.join("")}</table>` : ""}
      ${summary ? `<p>Also logged:</p><ul>${summary}</ul>` : ""}
    `;

    if (each.length > 0) {
      const apiKey = process.env.RESEND_API_KEY;
      if (!apiKey) return NextResponse.json({ error: "RESEND_API_KEY not configured" }, { status: 500 });
      const { error: sendError } = await new Resend(apiKey).emails.send({
        from: FROM,
        to: TO,
        subject: `Security: ${each.length} permission change${each.length === 1 ? "" : "s"} on Patronage`,
        html,
      });
      // Leave the rows unstamped so the next run tries again.
      if (sendError) return NextResponse.json({ error: "send_failed" }, { status: 502 });
    }
  }

  const ids = rows.map((r) => r.id);
  await admin.from("security_audit_log").update({ alerted_at: new Date().toISOString() }).in("id", ids);
  return NextResponse.json({ ok: true, alerted: each.length, counted: rows.length - each.length });
}
