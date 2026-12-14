import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import type { RejectionReason } from "@/lib/listing-rejection";

const FROM = process.env.RESEND_FROM ?? "Patronage <noreply@patronage.nz>";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

function getResend(): Resend {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set");
  return new Resend(key);
}

/**
 * Send a "you have a new message" email to the recipient of a DM.
 * Only fires on the first unread message from the sender (spam guard).
 * Uses admin client to bypass RLS and read auth.users emails.
 */
export async function notifyMessageRecipient(
  conversationId: string,
  senderId: string
): Promise<void> {
  const admin = createAdminClient();

  // Resolve recipient from conversation
  const { data: conv } = await admin
    .from("conversations")
    .select("participant_a, participant_b")
    .eq("id", conversationId)
    .single();

  if (!conv) return;

  const recipientId =
    conv.participant_a === senderId ? conv.participant_b : conv.participant_a;

  // Role-conditional: only notify if receiver is an artist, or patron initiated the thread
  const [{ data: receiverProfile }, { data: firstMsg }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", recipientId).single(),
    admin
      .from("messages")
      .select("sender_id")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true })
      .limit(1)
      .single(),
  ]);

  const patronInitiated = firstMsg?.sender_id !== senderId;
  if (receiverProfile?.role !== "artist" && !patronInitiated) return;

  // Spam guard: only notify on the first unread message from this sender
  const { count } = await admin
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("conversation_id", conversationId)
    .eq("sender_id", senderId)
    .eq("is_read", false);

  if (count !== 1) return;

  // Get recipient email
  const { data: { user: recipientUser } } = await admin.auth.admin.getUserById(recipientId);
  if (!recipientUser?.email) return;

  // Get sender display name
  const { data: senderProfile } = await admin
    .from("profiles")
    .select("full_name, username")
    .eq("id", senderId)
    .single();

  const senderName =
    senderProfile?.full_name ?? senderProfile?.username ?? "Someone";

  // Get message preview (the message we just inserted — most recent)
  const { data: msg } = await admin
    .from("messages")
    .select("content")
    .eq("conversation_id", conversationId)
    .eq("sender_id", senderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  const preview = msg?.content ?? "";

  await getResend().emails.send({
    from: FROM,
    to: recipientUser.email,
    subject: `New message from ${senderName} on Patronage`,
    html: buildMessageNotificationHtml({
      senderName,
      preview,
      messagesUrl: `${SITE_URL}/messages`,
    }),
  });
}

/**
 * Send application confirmation to artist.
 */
export async function sendApplicationConfirmation(
  artistEmail: string,
  artistName: string,
  opportunityTitle: string,
  partnerName: string,
  dashboardUrl: string
): Promise<void> {
  await getResend().emails.send({
    from: FROM,
    to: artistEmail,
    subject: `Application Received: ${opportunityTitle}`,
    html: buildApplicationConfirmationHtml({ artistName, opportunityTitle, partnerName, dashboardUrl }),
  });
}

/** Subject and body for the file request, for sending in a batch with the other outcomes. */
export function buildHighResRequestEmailContent(params: { artistName: string; opportunityTitle: string; dashboardUrl: string }): { subject: string; html: string } {
  return {
    subject: `Action Required: Upload your high-res file for ${params.opportunityTitle}`,
    html: buildHighResRequestHtml(params),
  };
}

/**
 * Notify artist that their high-res upload is needed (approved_pending_assets).
 */
export async function sendHighResRequest(
  artistEmail: string,
  artistName: string,
  opportunityTitle: string,
  dashboardUrl: string
): Promise<void> {
  await getResend().emails.send({
    from: FROM,
    to: artistEmail,
    subject: `Action Required: Upload your high-res file for ${opportunityTitle}`,
    html: buildHighResRequestHtml({ artistName, opportunityTitle, dashboardUrl }),
  });
}

/**
 * Forward a bug report submitted via the public /report-bug form to the support inbox.
 * Reply-To is set to the reporter so the team can respond directly.
 */
export async function sendBugReport(params: {
  email: string;
  area: string;
  message: string;
  pageUrl?: string;
  userId?: string;
}): Promise<void> {
  const to = process.env.BUG_REPORT_TO ?? "hello@patronage.nz";
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const rows = [
    ["From", params.email],
    ["Area", params.area],
    ["Page", params.pageUrl || "—"],
    ["User ID", params.userId || "—"],
  ]
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#888;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:4px 0">${esc(v)}</td></tr>`
    )
    .join("");

  await getResend().emails.send({
    from: FROM,
    to,
    replyTo: params.email,
    subject: `Bug report: ${params.area}`,
    html: `<div style="font-family:system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.5;color:#222">
      <h2 style="font-size:16px;margin:0 0 12px">New bug report</h2>
      <table style="border-collapse:collapse;margin-bottom:16px">${rows}</table>
      <div style="white-space:pre-wrap;padding:12px 16px;background:#f5f5f4;border-radius:8px">${esc(params.message)}</div>
    </div>`,
  });
}

/**
 * Notify a buyer that an artist has offered them an artwork via transfer request.
 */
export async function notifyTransferRequest(
  buyerId: string,
  artistName: string,
  workTitle: string,
  conversationId: string
): Promise<void> {
  const admin = createAdminClient();

  const { data: { user: buyerUser } } = await admin.auth.admin.getUserById(buyerId);
  if (!buyerUser?.email) return;

  await getResend().emails.send({
    from: FROM,
    to: buyerUser.email,
    subject: `${artistName} has offered you an artwork`,
    html: buildTransferRequestHtml({ artistName, workTitle, conversationUrl: `${SITE_URL}/messages/${conversationId}` }),
  });
}

/**
 * Notify an artist that their transfer offer was accepted.
 */
export async function notifyTransferAccepted(
  artistId: string,
  buyerName: string,
  workTitle: string
): Promise<void> {
  const admin = createAdminClient();

  const { data: { user: artistUser } } = await admin.auth.admin.getUserById(artistId);
  if (!artistUser?.email) return;

  await getResend().emails.send({
    from: FROM,
    to: artistUser.email,
    subject: `${buyerName} accepted your transfer of ${workTitle}`,
    html: buildTransferAcceptedHtml({ buyerName, workTitle, messagesUrl: `${SITE_URL}/messages` }),
  });
}

export interface ShippingAddress {
  recipientName: string;
  line1: string;
  line2?: string;
  city: string;
  postcode: string;
  country: string;
}

/**
 * Notify an artist that a buyer has submitted their shipping address.
 */
export async function notifyShippingAddress(
  artistId: string,
  buyerName: string,
  workTitle: string,
  address: ShippingAddress,
  conversationId: string,
): Promise<void> {
  const admin = createAdminClient();
  const { data: { user: artistUser } } = await admin.auth.admin.getUserById(artistId);
  if (!artistUser?.email) return;

  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const addrLines = [
    address.line1,
    address.line2,
    `${address.city} ${address.postcode}`.trim(),
    address.country,
  ].filter((s): s is string => !!s).map(esc).join("<br>");

  await getResend().emails.send({
    from: FROM,
    to: artistUser.email,
    subject: `Shipping address from ${buyerName} — ${workTitle}`,
    html: `
      <p>Hi,</p>
      <p><strong>${esc(buyerName)}</strong> has provided their shipping address for <strong>${esc(workTitle)}</strong>:</p>
      <p style="font-family:monospace;background:#f5f5f5;padding:12px;border-radius:4px;line-height:1.7">${addrLines}</p>
      <p><a href="${SITE_URL}/messages/${conversationId}">View conversation →</a></p>
      <p style="color:#888;font-size:12px">Patronage</p>
    `,
  });
}

/**
 * Invite a non-account patron to join Patronage and claim an artwork.
 */
export async function sendProvenanceInvite(
  toEmail: string,
  artistName: string,
  workTitle: string,
  claimUrl: string
): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: `${artistName} has added your artwork to Patronage`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">You've been added to the provenance record</p>

      <p style="margin:0 0 8px;font-size:15px;"><strong>${esc(artistName)}</strong> has recorded your artwork in their provenance history:</p>
      <blockquote style="margin:0 0 24px;padding:12px 16px;border-left:3px solid #000;background:#f9f9f9;font-size:14px;color:#333;">
        ${esc(workTitle)}
      </blockquote>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">Create a free Patronage account to confirm this work is in your collection and have it displayed on your profile.</p>

      <a href="${claimUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        Claim this artwork →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        If you don't recognise this, you can safely ignore this email.
        Patronage is a platform for NZ and Australian artists — <a href="${SITE_URL}" style="color:#888;">patronage.nz</a>.
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

/**
 * Sent to every buyer after a successful Stripe payment (primary sale or resale).
 * For shadow/guest accounts includes a claim CTA; for logged-in buyers links
 * straight to the certificate of authenticity.
 */
export async function sendPurchaseConfirmation({
  toEmail,
  buyerName,
  workTitle,
  artistName,
  workImageUrl,
  provenanceUrl,
  claimToken,
}: {
  toEmail: string;
  buyerName: string | null;
  workTitle: string;
  artistName: string;
  workImageUrl: string | null;
  provenanceUrl: string;
  claimToken: string | null;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const greeting = buyerName ? `Kia ora ${esc(buyerName)},` : "Kia ora,";
  const claimUrl = claimToken ? `${SITE_URL}/claim/${claimToken}` : null;

  const guestSection = claimUrl ? `
      <div style="margin:32px 0;border:1px solid #e5e5e5;padding:20px;">
        <p style="margin:0 0 8px;font-size:14px;font-weight:600;">Your work is already in your collection.</p>
        <p style="margin:0 0 16px;font-size:13px;color:#555;line-height:1.5;">
          Create a free Patronage account and your collection dashboard will show this work — certificate attached, ready to go. Nothing to set up.
        </p>
        <a href="${claimUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
          Claim your account →
        </a>
      </div>` : "";

  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: `You now own "${workTitle}" by ${artistName}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Certificate of authenticity</p>

      <p style="margin:0 0 24px;font-size:15px;">${greeting}</p>

      ${workImageUrl ? `<img src="${workImageUrl}" alt="${esc(workTitle)}" style="width:100%;max-height:280px;object-fit:contain;background:#f9f9f9;display:block;margin:0 0 24px;" />` : ""}

      <p style="margin:0 0 4px;font-size:15px;font-weight:600;">${esc(workTitle)}</p>
      <p style="margin:0 0 24px;font-size:13px;color:#555;">by ${esc(artistName)}</p>

      <p style="margin:0 0 16px;font-size:14px;color:#555;line-height:1.5;">
        Your certificate of authenticity is ready. It records the full ownership history of this work on the Patronage ledger.
      </p>

      <a href="${provenanceUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;margin-bottom:24px;">
        View certificate of authenticity →
      </a>

      ${guestSection}

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        Questions? <a href="mailto:hello@patronage.nz" style="color:#888;">hello@patronage.nz</a> ·
        <a href="${SITE_URL}" style="color:#888;">patronage.nz</a>
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

/**
 * Notify an existing patron that an artist has linked an artwork to their collection.
 */
export async function sendProvenanceNotification(
  patronId: string,
  artistName: string,
  workTitle: string
): Promise<void> {
  const admin = createAdminClient();
  const { data: { user } } = await admin.auth.admin.getUserById(patronId);
  if (!user?.email) return;

  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  await getResend().emails.send({
    from: FROM,
    to: user.email,
    subject: `${artistName} linked an artwork to your collection`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Collection verification request</p>

      <p style="margin:0 0 8px;font-size:15px;"><strong>${esc(artistName)}</strong> has linked the following artwork to your collection:</p>
      <blockquote style="margin:0 0 24px;padding:12px 16px;border-left:3px solid #000;background:#f9f9f9;font-size:14px;color:#333;">
        ${esc(workTitle)}
      </blockquote>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">Visit your dashboard to verify or decline this provenance link.</p>

      <a href="${SITE_URL}/dashboard" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        View in dashboard →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        You're receiving this because you have an account at <a href="${SITE_URL}" style="color:#888;">Patronage</a>.
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

/**
 * Notify hello@patronage.nz when a partner submits an opportunity.
 */
export async function notifyOpportunitySubmission(params: {
  title: string;
  organiser: string;
  type: string;
  submitterEmail: string | null;
  isFeatured: boolean;
  isPipeline: boolean;
  adminUrl: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const { title, organiser, type, submitterEmail, isFeatured, isPipeline, adminUrl } = params;

  const addOns: string[] = [];
  if (isFeatured) addOns.push("Featured placement ($75 NZD)");
  if (isPipeline) addOns.push("Open Call");
  const addOnHtml = addOns.length
    ? `<p style="margin:0 0 8px;font-size:14px;"><strong>Add-ons requested:</strong> ${addOns.map(esc).join(", ")}</p>`
    : "";

  const subjectFlag = isFeatured ? " ★ Featured requested" : "";

  await getResend().emails.send({
    from: FROM,
    to: "hello@patronage.nz",
    subject: `New opportunity submission: ${title}${subjectFlag}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">New opportunity submission — review within 2 business days</p>

      <p style="margin:0 0 8px;font-size:15px;"><strong>${esc(title)}</strong></p>
      <p style="margin:0 0 4px;font-size:14px;color:#555;">Organiser: ${esc(organiser)}</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">Type: ${esc(type)}</p>
      ${addOnHtml}
      ${submitterEmail ? `<p style="margin:0 0 24px;font-size:14px;color:#555;">Submitted by: ${esc(submitterEmail)}</p>` : ""}

      <a href="${adminUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        Review in admin →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        <a href="${SITE_URL}" style="color:#888;">patronage.nz</a>
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

function buildTransferRequestHtml({
  artistName,
  workTitle,
  conversationUrl,
}: {
  artistName: string;
  workTitle: string;
  conversationUrl: string;
}): string {
  const escapedTitle = workTitle
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const escapedArtist = artistName
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">You have received an artwork offer</p>

      <p style="margin:0 0 8px;font-size:15px;"><strong>${escapedArtist}</strong> has offered you:</p>
      <blockquote style="margin:0 0 24px;padding:12px 16px;border-left:3px solid #000;background:#f9f9f9;font-size:14px;color:#333;">
        ${escapedTitle}
      </blockquote>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">Open the conversation to accept or discuss the transfer.</p>

      <a href="${conversationUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        View offer →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        You're receiving this because you have an account at
        <a href="${SITE_URL}" style="color:#888;">Patronage</a>.
      </p>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildTransferAcceptedHtml({
  buyerName,
  workTitle,
  messagesUrl,
}: {
  buyerName: string;
  workTitle: string;
  messagesUrl: string;
}): string {
  const escapedTitle = workTitle
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const escapedBuyer = buyerName
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Transfer confirmed</p>

      <p style="margin:0 0 8px;font-size:15px;"><strong>${escapedBuyer}</strong> has accepted your transfer of:</p>
      <blockquote style="margin:0 0 24px;padding:12px 16px;border-left:3px solid #000;background:#f9f9f9;font-size:14px;color:#333;">
        ${escapedTitle}
      </blockquote>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">The work is now listed in their collection.</p>

      <a href="${messagesUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        View messages →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        You're receiving this because you have an account at
        <a href="${SITE_URL}" style="color:#888;">Patronage</a>.
      </p>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildApplicationConfirmationHtml({
  artistName,
  opportunityTitle,
  partnerName,
  dashboardUrl,
}: {
  artistName: string;
  opportunityTitle: string;
  partnerName: string;
  dashboardUrl: string;
}): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Application received</p>

      <p style="margin:0 0 8px;font-size:15px;">Hi <strong>${esc(artistName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">Your application has been received by <strong>${esc(partnerName)}</strong> for:</p>
      <blockquote style="margin:0 0 24px;padding:12px 16px;border-left:3px solid #000;background:#f9f9f9;font-size:14px;color:#333;">
        ${esc(opportunityTitle)}
      </blockquote>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">We&apos;ll let you know when the status of your application changes.</p>

      <a href="${dashboardUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        View in dashboard →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        You're receiving this because you applied via <a href="${SITE_URL}" style="color:#888;">Patronage</a>.
      </p>
    </td></tr>
  </table>
</body>
</html>`;
}

export function buildHighResRequestHtml({
  artistName,
  opportunityTitle,
  dashboardUrl,
}: {
  artistName: string;
  opportunityTitle: string;
  dashboardUrl: string;
}): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Action required</p>

      <p style="margin:0 0 8px;font-size:15px;">Congratulations <strong>${esc(artistName)}</strong>!</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">Your application for <strong>${esc(opportunityTitle)}</strong> has been approved. Please upload your high-resolution file to complete the process.</p>

      <a href="${dashboardUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        Upload high-res file →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        You're receiving this because you applied via <a href="${SITE_URL}" style="color:#888;">Patronage</a>.
      </p>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildMessageNotificationHtml({
  senderName,
  preview,
  messagesUrl,
}: {
  senderName: string;
  preview: string;
  messagesUrl: string;
}): string {
  const escaped = preview
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">You have a new message</p>

      <p style="margin:0 0 8px;font-size:15px;"><strong>${senderName}</strong> sent you a message:</p>
      <blockquote style="margin:0 0 24px;padding:12px 16px;border-left:3px solid #000;background:#f9f9f9;font-size:14px;color:#333;">
        ${escaped}
      </blockquote>

      <a href="${messagesUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        View message →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        You're receiving this because you have an account at
        <a href="${SITE_URL}" style="color:#888;">Patronage</a>.
      </p>
    </td></tr>
  </table>
</body>
</html>`;
}

// ── Pipeline application notifications ───────────────────────────────────────

export async function sendRejectionReply({
  partnerEmail,
  artistName,
  opportunityTitle,
  message,
}: {
  partnerEmail: string;
  artistName: string;
  opportunityTitle: string;
  message: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  await getResend().emails.send({
    from: FROM,
    to: partnerEmail,
    subject: `Re: ${opportunityTitle} — ${artistName}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Application reply from artist</p>
      <p style="margin:0 0 4px;font-size:14px;color:#555;"><strong>${esc(artistName)}</strong> replied to your feedback on <strong>${esc(opportunityTitle)}</strong>:</p>
      <blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #000;background:#f9f9f9;font-size:14px;color:#333;white-space:pre-wrap;">${esc(message)}</blockquote>
      <p style="color:#888;font-size:12px;margin:32px 0 0;"><a href="${SITE_URL}" style="color:#888;">Patronage</a></p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

export async function sendPaymentRequest({
  partnerEmail,
  artistEmail,
  artistName,
  opportunityTitle,
  params,
}: {
  partnerEmail: string;
  artistEmail: string;
  artistName: string;
  opportunityTitle: string;
  params: {
    accountHolder: string;
    bankAccount: string;
    gstRegistered: boolean;
    gstNumber: string | null;
    amount: number;
    description: string;
  };
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const gstRow = params.gstRegistered && params.gstNumber
    ? `<tr><td style="padding:6px 0;font-size:13px;color:#555;width:160px;">GST Number</td><td style="padding:6px 0;font-size:13px;">${esc(params.gstNumber)}</td></tr>`
    : params.gstRegistered
    ? `<tr><td style="padding:6px 0;font-size:13px;color:#555;width:160px;">GST registered</td><td style="padding:6px 0;font-size:13px;">Yes</td></tr>`
    : "";
  const body = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Payment request</p>
      <p style="margin:0 0 16px;font-size:15px;"><strong>${esc(artistName)}</strong> has submitted a payment request for <strong>${esc(opportunityTitle)}</strong>.</p>
      <table cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #e5e5e5;border-bottom:1px solid #e5e5e5;padding:16px 0;margin:0 0 24px;">
        <tr><td style="padding:6px 0;font-size:13px;color:#555;width:160px;">Account holder</td><td style="padding:6px 0;font-size:13px;">${esc(params.accountHolder)}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#555;">Bank account</td><td style="padding:6px 0;font-size:13px;font-family:monospace;">${esc(params.bankAccount)}</td></tr>
        ${gstRow}
        <tr><td style="padding:6px 0;font-size:13px;color:#555;">Amount</td><td style="padding:6px 0;font-size:15px;font-weight:600;">NZD ${params.amount.toFixed(2)}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#555;">Description</td><td style="padding:6px 0;font-size:13px;">${esc(params.description)}</td></tr>
      </table>
      <p style="color:#888;font-size:12px;margin:0;">Please process this payment directly. Once paid, mark it as complete in your <a href="${SITE_URL}/partner/dashboard" style="color:#888;">partner dashboard</a>.</p>
      <p style="color:#888;font-size:12px;margin:16px 0 0;"><a href="${SITE_URL}" style="color:#888;">Patronage</a></p>
    </td></tr>
  </table>
</body>
</html>`;
  const resend = getResend();
  await Promise.all([
    resend.emails.send({
      from: FROM,
      to: partnerEmail,
      subject: `Payment request from ${artistName} — ${opportunityTitle}`,
      html: body,
    }),
    resend.emails.send({
      from: FROM,
      to: artistEmail,
      subject: `Payment request sent — ${opportunityTitle}`,
      html: body.replace(
        "<p style=\"color:#888;font-size:12px;margin:0;\">Please process this payment directly. Once paid, mark it as complete in your <a href=\"" + SITE_URL + "/partner/dashboard\" style=\"color:#888;\">partner dashboard</a>.</p>",
        "<p style=\"color:#888;font-size:12px;margin:0;\">This is a copy of the payment request sent to the organiser. Keep it for your records.</p>"
      ),
    }),
  ]);
}

export async function sendPaymentConfirmed({
  artistEmail,
  artistName,
  opportunityTitle,
  amount,
}: {
  artistEmail: string;
  artistName: string;
  opportunityTitle: string;
  amount: number;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  await getResend().emails.send({
    from: FROM,
    to: artistEmail,
    subject: `Payment confirmed — ${opportunityTitle}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Payment confirmed</p>
      <p style="margin:0 0 8px;font-size:15px;">Hi <strong>${esc(artistName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">The organiser has marked your payment of <strong>NZD ${amount.toFixed(2)}</strong> for <strong>${esc(opportunityTitle)}</strong> as sent. Please allow a few days for it to appear in your account.</p>
      <a href="${SITE_URL}/studio/opportunities?of=applied" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View in dashboard →</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;"><a href="${SITE_URL}" style="color:#888;">Patronage</a></p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

// ── Campaign notifications ────────────────────────────────────────────────────

/**
 * Notify the admin (hello@patronage.nz) when an artist submits or publishes a campaign.
 */
export async function sendCampaignSubmittedToAdmin(params: {
  artistName: string;
  campaignTitle: string;
  reviewUrl: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const { artistName, campaignTitle, reviewUrl } = params;
  await getResend().emails.send({
    from: FROM,
    to: "hello@patronage.nz",
    subject: `${artistName} has submitted for ${campaignTitle}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · Campaign submission</p>
      <p style="margin:0 0 16px;font-size:15px;"><strong>${esc(artistName)}</strong> has submitted for <strong>${esc(campaignTitle)}</strong>.</p>
      <a href="${reviewUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">Review in admin →</a>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

/**
 * Notify an artist that their campaign storefront is now live.
 */
export async function sendCampaignLiveNotification(params: {
  artistEmail: string;
  artistName: string;
  campaignTitle: string;
  landingUrl: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const { artistEmail, artistName, campaignTitle, landingUrl } = params;
  await getResend().emails.send({
    from: FROM,
    to: artistEmail,
    subject: `Your storefront for ${campaignTitle} is now live`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · Storefront live</p>
      <p style="margin:0 0 8px;font-size:15px;">Hi <strong>${esc(artistName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">Your storefront for <strong>${esc(campaignTitle)}</strong> is now live. Share your QR code or landing page link with visitors.</p>
      <p style="margin:0 0 24px;font-size:13px;font-family:monospace;background:#f5f5f5;padding:10px 14px;word-break:break-all;">${landingUrl}</p>
      <a href="${landingUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View live storefront →</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">You're receiving this because you have an account at <a href="${SITE_URL}" style="color:#888;">Patronage</a>.</p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

/**
 * Notify an artist of a new enquiry from their QR landing page.
 */
export async function sendCampaignEnquiryNotification(params: {
  artistEmail: string;
  artistName: string;
  workTitle: string;
  visitorName: string;
  visitorEmail: string;
  message: string;
  campaignTitle: string;
  venueContactEmail?: string | null;
  venueContactName?: string | null;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const { artistEmail, artistName, workTitle, visitorName, visitorEmail, message, campaignTitle, venueContactEmail, venueContactName } = params;
  const resend = getResend();

  const bodyHtml = (recipientName: string) => `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · New enquiry via ${esc(campaignTitle)}</p>
      <p style="margin:0 0 8px;font-size:15px;">Hi <strong>${esc(recipientName)}</strong>,</p>
      <p style="margin:0 0 4px;font-size:14px;color:#555;"><strong>${esc(visitorName)}</strong> (${esc(visitorEmail)}) enquired about <strong>${esc(workTitle)}</strong>:</p>
      <blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #000;background:#f9f9f9;font-size:14px;color:#333;white-space:pre-wrap;">${esc(message)}</blockquote>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">Reply directly to this email to respond.</p>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">You're receiving this because you're listed as a contact for this campaign on <a href="${SITE_URL}" style="color:#888;">Patronage</a>.</p>
    </td></tr>
  </table>
</body>
</html>`;

  const sends: Promise<unknown>[] = [
    resend.emails.send({
      from: FROM,
      to: artistEmail,
      replyTo: visitorEmail,
      subject: `New enquiry about ${workTitle} from ${visitorName}`,
      html: bodyHtml(artistName),
    }),
  ];

  if (venueContactEmail) {
    sends.push(
      resend.emails.send({
        from: FROM,
        to: venueContactEmail,
        replyTo: visitorEmail,
        subject: `New enquiry about ${workTitle} from ${visitorName}`,
        html: bodyHtml(venueContactName ?? "there"),
      }),
    );
  }

  await Promise.all(sends);
}

export async function sendOwnershipClaimNotification({
  artistEmail,
  artistName,
  claimerName,
  claimerEmail,
  artworkTitle,
  dashboardUrl,
}: {
  artistEmail: string;
  artistName: string;
  claimerName: string;
  claimerEmail: string;
  artworkTitle: string;
  dashboardUrl: string;
}): Promise<void> {
  const resend = getResend();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  await resend.emails.send({
    from: FROM,
    to: artistEmail,
    subject: `${claimerName} is claiming ownership of "${artworkTitle}"`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px 64px;">
    <tr><td>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.7;">
        Kia ora ${esc(artistName)},<br><br>
        <strong>${esc(claimerName)}</strong> (${esc(claimerEmail)}) has submitted an ownership claim for
        <strong>${esc(artworkTitle)}</strong>.<br><br>
        Visit your provenance dashboard to approve or decline this claim.
      </p>
      <a href="${dashboardUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        Review claim →
      </a>
      <div style="border-top:1px solid #e8e8e8;margin-top:40px;padding-top:20px;">
        <p style="margin:0;font-size:11px;color:#aaa;">
          Patronage &middot; <a href="mailto:hello@patronage.nz" style="color:#aaa;text-decoration:none;">hello@patronage.nz</a> &middot; <a href="${SITE_URL}" style="color:#aaa;text-decoration:none;">patronage.nz</a>
        </p>
      </div>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

export async function sendClaimDeclinedNotification({
  claimerEmail,
  claimerName,
  artworkTitle,
  artistName,
}: {
  claimerEmail: string;
  claimerName: string;
  artworkTitle: string;
  artistName: string;
}): Promise<void> {
  const resend = getResend();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  await resend.emails.send({
    from: FROM,
    to: claimerEmail,
    subject: `Ownership claim update — ${artworkTitle}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px 64px;">
    <tr><td>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.7;">
        Kia ora ${esc(claimerName)},<br><br>
        ${esc(artistName)} was unable to verify your ownership claim for
        <strong>${esc(artworkTitle)}</strong>.<br><br>
        If you believe this is an error, please contact the artist directly.
      </p>
      <div style="border-top:1px solid #e8e8e8;margin-top:40px;padding-top:20px;">
        <p style="margin:0;font-size:11px;color:#aaa;">
          Patronage &middot; <a href="mailto:hello@patronage.nz" style="color:#aaa;text-decoration:none;">hello@patronage.nz</a> &middot; <a href="${SITE_URL}" style="color:#aaa;text-decoration:none;">patronage.nz</a>
        </p>
      </div>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

export async function sendCollectiveInvitation({
  email,
  collectiveName,
  inviterName,
  token,
}: {
  email: string;
  collectiveName: string;
  inviterName: string;
  token: string;
}): Promise<void> {
  const resend = getResend();
  const claimUrl = `${SITE_URL}/join?token=${token}`;

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: `${inviterName} invited you to join "${collectiveName}" on Patronage`,
    html: `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#fff;font-family:sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td style="padding:40px 24px;max-width:560px;margin:0 auto;">

      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · Group Invitation</p>

      <p style="margin:0 0 16px;font-size:15px;">
        <strong>${inviterName}</strong> has invited you to join
        <strong>${collectiveName}</strong> on Patronage — a platform for NZ and Australian artists.
      </p>

      <p style="margin:0 0 24px;font-size:14px;color:#555;">
        Click the link below to accept. If you don't have an account yet, you'll be able to create one first.
      </p>

      <a href="${claimUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        Accept invitation →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        This invitation expires in 30 days. If you weren't expecting this, you can ignore it.
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

export async function sendArtistAttributionEmail({
  toEmail,
  artistName,
  holderName,
  artworkTitle,
  claimToken,
}: {
  toEmail: string;
  artistName: string;
  holderName: string;
  artworkTitle: string;
  claimToken: string;
}): Promise<void> {
  const resend = getResend();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const claimUrl = `${SITE_URL}/claim/artist/${claimToken}`;

  await resend.emails.send({
    from: FROM,
    to: toEmail,
    subject: `${holderName} has attributed a work to you on Patronage`,
    html: `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#fff;font-family:sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td style="padding:40px 24px;max-width:560px;margin:0 auto;">

      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · Artist Attribution</p>

      <p style="margin:0 0 16px;font-size:15px;">
        Hi ${esc(artistName)},
      </p>

      <p style="margin:0 0 16px;font-size:15px;">
        <strong>${esc(holderName)}</strong> has added <em>${esc(artworkTitle)}</em> to their collection
        on Patronage and attributed it to you.
      </p>

      <p style="margin:0 0 24px;font-size:14px;color:#555;">
        You can claim this attribution and connect it to your Patronage profile — or simply ignore this
        if you'd prefer not to participate.
      </p>

      <a href="${claimUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        View &amp; claim →
      </a>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        Patronage connects NZ and Australian artists with collectors and opportunities.
        If you weren't expecting this email you can safely ignore it.
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

// ── Support notifications ─────────────────────────────────────────────────────

/**
 * Notify an artist when someone supports them (one-off or recurring).
 */
export async function sendNewSupportEmail(
  artistId: string,
  supporterName: string | null,
  tierTitle: string,
  amountCents: number,
  currency: string,
  isRecurring: boolean,
): Promise<void> {
  const admin = createAdminClient();
  const { data: { user } } = await admin.auth.admin.getUserById(artistId);
  if (!user?.email) return;

  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const amount = `${currency} ${(amountCents / 100).toLocaleString("en-NZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const from = supporterName ? esc(supporterName) : "Someone";
  const action = isRecurring ? `subscribed to <strong>${esc(tierTitle)}</strong>` : `supported you with <strong>${esc(tierTitle)}</strong>`;

  await getResend().emails.send({
    from: FROM,
    to: user.email,
    subject: `New supporter — ${supporterName ?? "Someone"} (${amount}${isRecurring ? "/month" : ""})`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · New supporter</p>
      <p style="margin:0 0 16px;font-size:15px;"><strong>${from}</strong> ${action} for <strong>${amount}${isRecurring ? "/month" : ""}</strong>.</p>
      <a href="${SITE_URL}/studio/earnings" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View earnings →</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;"><a href="${SITE_URL}" style="color:#888;">Patronage</a></p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

/**
 * Send a receipt to a supporter after a successful support payment.
 */
export async function sendSupportReceiptEmail(
  toEmail: string,
  artistName: string,
  artistUsername: string | null,
  tierTitle: string,
  amountCents: number,
  currency: string,
  isRecurring: boolean,
): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const amount = `${currency} ${(amountCents / 100).toLocaleString("en-NZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const profileUrl = artistUsername ? `${SITE_URL}/${artistUsername}` : SITE_URL;

  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: `Your support for ${artistName} is confirmed`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · Support confirmed</p>
      <p style="margin:0 0 8px;font-size:15px;">Thank you for supporting <strong>${esc(artistName)}</strong>.</p>
      <table cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #e5e5e5;border-bottom:1px solid #e5e5e5;padding:16px 0;margin:16px 0 24px;">
        <tr><td style="padding:6px 0;font-size:13px;color:#555;width:160px;">Tier</td><td style="padding:6px 0;font-size:13px;">${esc(tierTitle)}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#555;">Type</td><td style="padding:6px 0;font-size:13px;">${isRecurring ? "Monthly subscription" : "One-off contribution"}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#555;">Amount</td><td style="padding:6px 0;font-size:14px;font-weight:600;">${amount}${isRecurring ? "/month" : ""}</td></tr>
      </table>
      <a href="${profileUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View ${esc(artistName)}'s profile →</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        ${isRecurring ? "You can cancel your subscription at any time from your <a href=\"" + SITE_URL + "/dashboard?tab=subscriptions\" style=\"color:#888;\">dashboard</a>." : ""}
        Questions? <a href="mailto:hello@patronage.nz" style="color:#888;">hello@patronage.nz</a>
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

// ── Campaign sale notifications ───────────────────────────────────────────────

/**
 * Notify an artist that a sale was made via their campaign storefront.
 */
export async function sendCampaignSaleNotificationEmail(opts: {
  artistEmail: string;
  artistName: string;
  buyerName: string;
  workTitle: string;
  amountCents: number;
  currency: string;
  campaignTitle: string;
  isPrint: boolean;
  printSize?: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const amount = `${opts.currency} ${(opts.amountCents / 100).toLocaleString("en-NZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const item = opts.isPrint && opts.printSize
    ? `${esc(opts.workTitle)} (${esc(opts.printSize)} print)`
    : esc(opts.workTitle);

  await getResend().emails.send({
    from: FROM,
    to: opts.artistEmail,
    subject: `New sale — ${opts.buyerName} purchased ${opts.workTitle} (${amount})`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · New sale via ${esc(opts.campaignTitle)}</p>
      <p style="margin:0 0 16px;font-size:15px;"><strong>${esc(opts.buyerName)}</strong> purchased <strong>${item}</strong> for <strong>${amount}</strong>.</p>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">The buyer has been sent a certificate of authenticity. Check your earnings for payout details.</p>
      <a href="${SITE_URL}/studio/earnings" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View earnings →</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;"><a href="${SITE_URL}" style="color:#888;">Patronage</a></p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

/**
 * Send a purchase receipt to a buyer after a successful campaign sale.
 */
export async function sendCampaignPurchaseReceiptEmail(opts: {
  buyerEmail: string;
  buyerName: string;
  artistName: string;
  workTitle: string;
  amountCents: number;
  currency: string;
  campaignTitle: string;
  isPrint: boolean;
  printSize?: string;
  artistProfileUsername: string | null;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const amount = `${opts.currency} ${(opts.amountCents / 100).toLocaleString("en-NZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const item = opts.isPrint && opts.printSize
    ? `${esc(opts.workTitle)} (${esc(opts.printSize)} print)`
    : esc(opts.workTitle);
  const profileUrl = opts.artistProfileUsername ? `${SITE_URL}/${opts.artistProfileUsername}` : SITE_URL;
  const greeting = opts.buyerName ? `Kia ora ${esc(opts.buyerName)},` : "Kia ora,";

  await getResend().emails.send({
    from: FROM,
    to: opts.buyerEmail,
    subject: `Your purchase — ${opts.workTitle} by ${opts.artistName}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · Purchase confirmed</p>
      <p style="margin:0 0 16px;font-size:15px;">${greeting}</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">Thank you for your purchase via <strong>${esc(opts.campaignTitle)}</strong>.</p>
      <table cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #e5e5e5;border-bottom:1px solid #e5e5e5;padding:16px 0;margin:0 0 24px;">
        <tr><td style="padding:6px 0;font-size:13px;color:#555;width:160px;">Work</td><td style="padding:6px 0;font-size:13px;">${item}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#555;">Artist</td><td style="padding:6px 0;font-size:13px;">${esc(opts.artistName)}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#555;">Amount paid</td><td style="padding:6px 0;font-size:14px;font-weight:600;">${amount}</td></tr>
      </table>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">A certificate of authenticity has been sent separately.</p>
      <a href="${profileUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View ${esc(opts.artistName)}'s profile →</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        Questions? <a href="mailto:hello@patronage.nz" style="color:#888;">hello@patronage.nz</a> ·
        <a href="${SITE_URL}" style="color:#888;">Patronage</a>
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

export async function sendPrimaryArtistSaleNotificationEmail(opts: {
  artistEmail: string;
  artistName: string;
  buyerName: string | null;
  workTitle: string;
  salePriceCents: number;
  currency: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const amount = `${opts.currency} ${(opts.salePriceCents / 100).toLocaleString("en-NZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const buyer = opts.buyerName ? esc(opts.buyerName) : "Someone";

  await getResend().emails.send({
    from: FROM,
    to: opts.artistEmail,
    subject: `New sale — ${opts.workTitle} sold for ${amount}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · New sale</p>
      <p style="margin:0 0 16px;font-size:15px;"><strong>${buyer}</strong> purchased <strong>${esc(opts.workTitle)}</strong> for <strong>${amount}</strong>.</p>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">The buyer has been sent a certificate of authenticity. Your payout will be processed automatically once Stripe settles the payment.</p>
      <a href="${SITE_URL}/studio/earnings" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View earnings →</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;"><a href="${SITE_URL}" style="color:#888;">Patronage</a></p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

export async function sendSaleRevertedBuyer({
  toEmail,
  buyerName,
  workTitle,
  artistName,
  amountFormatted,
}: {
  toEmail: string;
  buyerName: string | null;
  workTitle: string;
  artistName: string;
  amountFormatted: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const greeting = buyerName ? `Kia ora ${esc(buyerName)},` : "Kia ora,";
  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: `Your purchase of "${workTitle}" has been cancelled`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 32px;">Patronage</h1>
      <p style="margin:0 0 16px;font-size:15px;">${greeting}</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
        Your purchase of <strong>${esc(workTitle)}</strong> by ${esc(artistName)} has been cancelled by the Patronage team.
        A full refund of <strong>${esc(amountFormatted)}</strong> has been issued to your original payment method.
        Please allow 5–10 business days for it to appear on your statement.
      </p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;line-height:1.6;">
        If you have questions, please reply to this email or contact us at
        <a href="mailto:hello@patronage.nz" style="color:#000;">hello@patronage.nz</a>.
      </p>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        <a href="${SITE_URL}" style="color:#888;">patronage.nz</a>
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

export async function sendSaleRevertedArtist({
  toEmail,
  artistName,
  workTitle,
}: {
  toEmail: string;
  artistName: string;
  workTitle: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: `Sale of "${workTitle}" has been cancelled`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 32px;">Patronage</h1>
      <p style="margin:0 0 16px;font-size:15px;">Kia ora ${esc(artistName)},</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
        The sale of <strong>${esc(workTitle)}</strong> has been cancelled by the Patronage team and the work has been returned to your available listings.
        The buyer has been fully refunded.
      </p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;line-height:1.6;">
        If you have questions, please contact us at
        <a href="mailto:hello@patronage.nz" style="color:#000;">hello@patronage.nz</a>.
      </p>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        <a href="${SITE_URL}" style="color:#888;">patronage.nz</a>
      </p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}


export async function sendNudgeEmail({
  reviewerEmail,
  opportunityTitle,
  opportunityId,
}: {
  reviewerEmail: string;
  opportunityTitle: string;
  opportunityId: string;
}): Promise<void> {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const url = `${SITE_URL}/partner/dashboard/${opportunityId}`;
  await getResend().emails.send({
    from: FROM,
    to: reviewerEmail,
    subject: `Reminder: applications awaiting your scores — ${esc(opportunityTitle)}`,
    html: `<html><body style="font-family:system-ui,sans-serif;background:#fff;color:#000;max-width:600px;margin:0 auto;padding:40px 24px;"><h1 style="font-size:20px;font-weight:600;margin:0 0 32px;">Patronage</h1><p style="margin:0 0 16px;">There are applications awaiting your scores for <strong>${esc(opportunityTitle)}</strong>.</p><a href="${url}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">Review applications &rarr;</a></body></html>`,
  });
}

export async function sendGenericEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  await getResend().emails.send({ from: FROM, to, subject, html });
}

/**
 * Send many outcome emails without tripping Resend's rate limit. Uses the batch
 * endpoint (up to 100 per call); if a batch is refused, falls back to one at a
 * time. Returns the addresses that were NOT sent, so the caller can retry them.
 */
export async function sendResultEmails(
  items: Array<{ key: string; to: string; subject: string; html: string }>,
): Promise<string[]> {
  const failed: string[] = [];
  const resend = getResend();
  for (let i = 0; i < items.length; i += 100) {
    const chunk = items.slice(i, i + 100);
    try {
      const { error } = await resend.batch.send(
        chunk.map((c) => ({ from: FROM, to: c.to, subject: c.subject, html: c.html })),
      );
      if (!error) continue;
      console.error("[results] batch refused, falling back to single sends:", error.message);
    } catch (err) {
      console.error("[results] batch failed, falling back to single sends:", err);
    }
    for (const c of chunk) {
      try {
        const { error } = await resend.emails.send({ from: FROM, to: c.to, subject: c.subject, html: c.html });
        if (error) failed.push(c.key);
      } catch {
        failed.push(c.key);
      }
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  return failed;
}

// ── Organisation-facing pipeline notices ─────────────────────────────────────

function partnerNoticeHtml({
  heading,
  body,
  ctaUrl,
  ctaLabel,
}: {
  heading: string;
  body: string;
  ctaUrl: string;
  ctaLabel: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">${heading}</p>
      ${body}
      <a href="${ctaUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">${ctaLabel} &rarr;</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;"><a href="${SITE_URL}" style="color:#888;">Patronage</a></p>
    </td></tr>
  </table>
</body>
</html>`;
}


/**
 * Someone was thanked by email. Not a referral: the acknowledgement itself,
 * with the work, so there's a real reason to look. No account needed to view.
 */
export async function sendThanksEmail({
  to,
  recipientName,
  artistName,
  workTitle,
  workDetail,
  kindLabel,
  imageUrl,
  message,
  link,
}: {
  to: string;
  /** As the artist wrote it. The email is private to them, so it is used even when the thanks is anonymous. */
  recipientName: string;
  artistName: string;
  workTitle: string;
  /** Year · medium · size for a work, or the update's caption for a project. */
  workDetail: string | null;
  kindLabel: "artwork" | "project";
  imageUrl: string | null;
  message: string | null;
  link: string;
}): Promise<void> {
  // The post itself, as a card: picture, title, then year/medium or the caption.
  const img = imageUrl && /^https:\/\//.test(imageUrl)
    ? `<a href="${link}" style="display:block;text-decoration:none;"><img src="${escHtml(imageUrl)}" alt="${escHtml(workTitle)}" width="550" style="display:block;width:100%;max-width:550px;height:auto;background:#f5f4f1;border:0;"></a>`
    : "";
  const first = recipientName.trim().split(/\s+/)[0] ?? "";
  const card = `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7e5e4;margin:0 0 24px;">
        <tr><td style="padding:0;">${img}</td></tr>
        <tr><td style="padding:14px 16px 16px;">
          <p style="font-size:17px;margin:0;color:#0a0a0a;">${escHtml(workTitle)}</p>
          <p style="font-size:13px;color:#737373;margin:2px 0 0;">${escHtml(artistName)}${workDetail && kindLabel === "artwork" ? ` &middot; ${escHtml(workDetail)}` : ""}</p>
          ${workDetail && kindLabel === "project" ? `<p style="font-size:14px;line-height:21px;color:#44403c;margin:10px 0 0;">${escHtml(workDetail)}</p>` : ""}
        </td></tr>
      </table>`;
  await getResend().emails.send({
    from: FROM,
    to,
    subject: `${artistName} has thanked you`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;margin:0 0 28px;">Patronage</p>
      <h1 style="font-size:28px;font-weight:400;line-height:34px;margin:0 0 6px;">${first ? `${escHtml(first)}, you&rsquo;ve` : "You&rsquo;ve"} been thanked.</h1>
      <p style="color:#737373;font-size:15px;margin:0 0 28px;"><strong style="color:#0a0a0a;font-weight:500;">${escHtml(artistName)}</strong> has acknowledged your contribution.</p>
      ${card}
      ${message ? `<p style="font-size:17px;line-height:26px;margin:0 0 8px;border-left:2px solid #1C5B58;padding-left:14px;">&ldquo;${escHtml(message)}&rdquo;</p>
      <p style="font-size:13px;color:#737373;margin:0 0 24px;padding-left:16px;">Thanks from ${escHtml(artistName)}</p>` : ""}
      <p style="font-size:14px;color:#44403c;margin:0 0 24px;">Your contribution is part of this ${kindLabel}&rsquo;s story.</p>
      <a href="${link}" style="display:inline-block;background:#1C5B58;color:#fff;padding:12px 20px;font-size:14px;text-decoration:none;">View ${kindLabel} and acknowledgement &rarr;</a>
      <p style="font-size:13px;color:#737373;margin:16px 0 0;">You don&rsquo;t need an account to view the original ${kindLabel}.</p>
      <p style="color:#a8a29e;font-size:12px;margin:36px 0 0;"><a href="${SITE_URL}" style="color:#a8a29e;">patronage.nz</a></p>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

/** Invite someone to review an opportunity. The link signs them straight in. */
export async function sendCollaboratorInvite({
  to,
  inviterName,
  opportunityTitle,
  role,
  link,
}: {
  to: string;
  inviterName: string;
  opportunityTitle: string;
  role: "viewer" | "editor";
  link: string;
}): Promise<void> {
  const what = role === "editor"
    ? "review and score the applications"
    : "view the applications";
  await getResend().emails.send({
    from: FROM,
    to,
    subject: `${inviterName} invited you to review ${opportunityTitle}`,
    html: partnerNoticeHtml({
      heading: "You're invited to review",
      body: `<p style="margin:0 0 12px;font-size:15px;"><strong>${escHtml(inviterName)}</strong> has asked you to ${what} for <strong>${escHtml(opportunityTitle)}</strong>.</p>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">You don't need to create an account or choose a password. Use the button below to go straight to the applications. If the link has expired, open it again and we'll send a fresh one.</p>`,
      ctaUrl: link,
      ctaLabel: "Start reviewing",
    }),
  });
}

/** Tell someone they have been added as an owner of a partner organisation. */
export async function sendOrgMemberInvite({
  to,
  inviterName,
  orgName,
  link,
}: {
  to: string;
  inviterName: string;
  orgName: string;
  link: string;
}): Promise<void> {
  await getResend().emails.send({
    from: FROM,
    to,
    subject: `${inviterName} added you to ${orgName} on Patronage`,
    html: partnerNoticeHtml({
      heading: `You're now an owner of ${orgName}`,
      body: `<p style="margin:0 0 12px;font-size:15px;"><strong>${escHtml(inviterName)}</strong> has added you to <strong>${escHtml(orgName)}</strong> on Patronage. You can manage the organisation's profile and settings, its listings and applications, and its artists.</p>
      <p style="margin:0 0 24px;font-size:14px;color:#555;">You don't need to choose a password. Use the button below to go straight in. If the link has expired, sign in with this email address and you'll find ${escHtml(orgName)} in your account.</p>`,
      ctaUrl: link,
      ctaLabel: "Open the organisation",
    }),
  });
}

/** One email a day telling the organiser how many applications have arrived. */
export async function sendPartnerApplicationSummary({
  partnerEmail,
  opportunityTitle,
  count,
  total,
  dashboardUrl,
}: {
  partnerEmail: string;
  opportunityTitle: string;
  count: number;
  total: number;
  dashboardUrl: string;
}): Promise<void> {
  await getResend().emails.send({
    from: FROM,
    to: partnerEmail,
    subject: `${count} new application${count === 1 ? "" : "s"} for ${opportunityTitle}`,
    html: partnerNoticeHtml({
      heading: "New applications",
      body: `<p style="margin:0 0 16px;font-size:15px;"><strong>${count}</strong> new application${count === 1 ? " has" : "s have"} arrived for <strong>${escHtml(opportunityTitle)}</strong> since yesterday. That makes <strong>${total}</strong> in all.</p>`,
      ctaUrl: dashboardUrl,
      ctaLabel: "Review applications",
    }),
  });
}

/** Tell the organiser whether their listing was approved or declined. */
export async function sendPartnerListingDecision({
  partnerEmail,
  opportunityTitle,
  approved,
  reasons = [],
  message,
  url,
}: {
  partnerEmail: string;
  opportunityTitle: string;
  approved: boolean;
  /** Preset reasons picked by the admin (see lib/listing-rejection). */
  reasons?: RejectionReason[];
  /** The admin's own words, shown after the reasons. */
  message?: string | null;
  url: string;
}): Promise<void> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
  const note = message?.trim();
  const reasonList = reasons.length
    ? `<ul style="margin:0 0 16px;padding-left:20px;font-size:14px;color:#555;">${reasons
        .map((r) => `<li style="margin:0 0 6px;">${escHtml(r.statement)}</li>`)
        .join("")}</ul>`
    : "";
  const noteBlock = note
    ? `<div style="margin:0 0 16px;padding:12px 16px;border-left:3px solid #ccc;background:#f9f9f9;font-size:14px;color:#555;white-space:pre-wrap;">${escHtml(note)}</div>`
    : "";
  const citesTerms = reasons.some((r) => r.terms);
  const termsLine = citesTerms
    ? `<p style="margin:0 0 16px;font-size:13px;color:#777;">This is covered by section 10 of our <a href="${siteUrl}/terms" style="color:#777;">Terms of Service</a> (Partner Listings &amp; Review).</p>`
    : "";
  // If none of the reasons can be fixed by editing, don't invite a resubmission.
  const canRevise = reasons.length === 0 || reasons.some((r) => r.fixable);
  const closing = canRevise
    ? ""
    : `<p style="margin:0 0 24px;font-size:14px;color:#555;">If you think we&apos;ve got this wrong, just reply to this email.</p>`;

  await getResend().emails.send({
    from: FROM,
    to: partnerEmail,
    subject: approved ? `${opportunityTitle} is now live` : `Update on your listing: ${opportunityTitle}`,
    html: partnerNoticeHtml({
      heading: approved ? "Listing approved" : "Listing not approved",
      body: approved
        ? `<p style="margin:0 0 24px;font-size:14px;color:#555;"><strong>${escHtml(opportunityTitle)}</strong> has been approved and is now live on Patronage.</p>`
        : `<p style="margin:0 0 16px;font-size:14px;color:#555;">We weren&apos;t able to publish <strong>${escHtml(opportunityTitle)}</strong> on Patronage${reasons.length ? ", for the following reason" + (reasons.length > 1 ? "s" : "") : " as submitted"}.</p>${reasonList}${noteBlock}${termsLine}${closing}`,
      ctaUrl: approved || canRevise ? url : `${siteUrl}/terms`,
      ctaLabel: approved ? "View your dashboard" : canRevise ? "Edit your listing" : "Read our terms",
    }),
  });
}

/** Ask the organiser to pay the open-call publishing fee. */
export async function sendPartnerFeeRequest({
  partnerEmail,
  opportunityTitle,
  url,
}: {
  partnerEmail: string;
  opportunityTitle: string;
  url: string;
}): Promise<void> {
  await getResend().emails.send({
    from: FROM,
    to: partnerEmail,
    subject: `Publishing fee for ${opportunityTitle}`,
    html: partnerNoticeHtml({
      heading: "Your listing is ready",
      body: `<p style="margin:0 0 24px;font-size:14px;color:#555;">We&apos;ve reviewed <strong>${escHtml(opportunityTitle)}</strong>. To publish it with the full application workflow, a one-off publishing fee of <strong>$200 NZD</strong> applies. It goes live as soon as the payment is confirmed.</p>`,
      ctaUrl: url,
      ctaLabel: "Pay the publishing fee",
    }),
  });
}

/** Confirm the open-call publishing fee was received. */
export async function sendPartnerPaymentReceived({
  partnerEmail,
  opportunityTitle,
  url,
}: {
  partnerEmail: string;
  opportunityTitle: string;
  url: string;
}): Promise<void> {
  await getResend().emails.send({
    from: FROM,
    to: partnerEmail,
    subject: `Payment received for ${opportunityTitle}`,
    html: partnerNoticeHtml({
      heading: "Payment received",
      body: `<p style="margin:0 0 24px;font-size:14px;color:#555;">Thanks. We&apos;ve received the publishing fee for <strong>${escHtml(opportunityTitle)}</strong>. It will go live once it has been reviewed, usually within two business days. We&apos;ll email you when it does.</p>`,
      ctaUrl: url,
      ctaLabel: "View your listing",
    }),
  });
}

// ── Email content builders (return HTML without sending, for notification queue) ─

/** Selection email for opportunities that do NOT use campaign pages. */
export function buildSelectedEmailContent({
  artistName,
  opportunityTitle,
  customMessage,
}: {
  artistName: string;
  opportunityTitle: string;
  customMessage?: string | null;
}): { subject: string; html: string } {
  const dashboardUrl = `${SITE_URL}/studio/opportunities?of=applied`;
  const message = customMessage?.trim()
    ? `<p style="margin:0 0 24px;font-size:14px;color:#333;white-space:pre-wrap;">${escHtml(customMessage.trim())}</p>`
    : "";
  return {
    subject: `You've been selected for ${opportunityTitle}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Application update</p>
      <p style="margin:0 0 8px;font-size:15px;">Congratulations <strong>${escHtml(artistName)}</strong>!</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">You&apos;ve been selected for <strong>${escHtml(opportunityTitle)}</strong>. The organiser will be in touch about next steps.</p>
      ${message}
      <a href="${dashboardUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View in dashboard &rarr;</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">You're receiving this because you applied via <a href="${SITE_URL}" style="color:#888;">Patronage</a>.</p>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

/** Selection email for opportunities that use campaign pages (QR code storefront). */
export function buildCampaignSelectedEmailContent({
  artistName,
  opportunityTitle,
  customMessage,
}: {
  artistName: string;
  opportunityTitle: string;
  customMessage?: string | null;
}): { subject: string; html: string } {
  const studioUrl = `${SITE_URL}/studio/qr-codes`;
  const message = customMessage?.trim()
    ? `<p style="margin:0 0 24px;font-size:14px;color:#333;white-space:pre-wrap;">${escHtml(customMessage.trim())}</p>`
    : "";
  return {
    subject: `You've been selected for ${opportunityTitle}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Patronage · Campaign selected</p>
      <p style="margin:0 0 8px;font-size:15px;">Congratulations <strong>${escHtml(artistName)}</strong>!</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">You&apos;ve been selected for <strong>${escHtml(opportunityTitle)}</strong>.</p>
      ${message}<p style="margin:0 0 24px;font-size:14px;color:#555;">Head to your Studio to create your campaign page: choose your hero artwork, add works, configure pricing, and get your QR code.</p>
      <a href="${studioUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">Create your campaign page &rarr;</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">You're receiving this because you have an account at <a href="${SITE_URL}" style="color:#888;">Patronage</a>.</p>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

export function buildShortlistEmailContent({ artistName, opportunityTitle, message }: { artistName: string; opportunityTitle: string; message?: string | null }): { subject: string; html: string } {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const dashboardUrl = `${SITE_URL}/studio/opportunities?of=applied`;
  const messageBlock = message?.trim()
    ? `<p style="margin:0 0 24px;font-size:14px;color:#333;white-space:pre-wrap;">${esc(message.trim())}</p>`
    : "";
  return {
    subject: `Update on your application for ${opportunityTitle}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Application update</p>
      <p style="margin:0 0 8px;font-size:15px;">Hi <strong>${esc(artistName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">Your application for <strong>${esc(opportunityTitle)}</strong> has been shortlisted. The organiser will be in touch about next steps.</p>
      ${messageBlock}
      <a href="${dashboardUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View in dashboard &rarr;</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">You're receiving this because you applied via <a href="${SITE_URL}" style="color:#888;">Patronage</a>.</p>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

export function buildRejectionEmailContent({ artistName, opportunityTitle, reason, message }: { artistName: string; opportunityTitle: string; reason?: string | null; message?: string | null }): { subject: string; html: string } {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const dashboardUrl = `${SITE_URL}/studio/opportunities?of=applied`;
  const feedbackBlock = reason
    ? `<div style="margin:0 0 24px;padding:12px 16px;border-left:3px solid #ccc;background:#f9f9f9;font-size:14px;color:#555;"><p style="margin:0 0 4px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:#888;">Feedback from the organiser</p><p style="margin:0;white-space:pre-wrap;">${esc(reason)}</p></div>`
    : "";
  const messageBlock = message?.trim()
    ? `<p style="margin:0 0 24px;font-size:14px;color:#333;white-space:pre-wrap;">${esc(message.trim())}</p>`
    : "";
  return {
    subject: `Your application for ${opportunityTitle}`,
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Application update</p>
      <p style="margin:0 0 8px;font-size:15px;">Hi <strong>${esc(artistName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">Thank you for applying for <strong>${esc(opportunityTitle)}</strong>. Unfortunately you weren&apos;t selected this time.</p>
      ${messageBlock}${feedbackBlock}
      <a href="${dashboardUrl}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">View in dashboard &rarr;</a>
      <p style="color:#888;font-size:12px;margin:32px 0 0;">You're receiving this because you applied via <a href="${SITE_URL}" style="color:#888;">Patronage</a>.</p>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

/**
 * The words an organisation may change in its artist invitation.
 *
 * Null on any field means "use the Patronage default". The defaults are
 * computed from the organisation's own name and region, so an organisation that
 * edits nothing still sends something specific to it.
 */
export interface OrgInviteCopy {
  subject?: string | null;
  headline?: string | null;
  subhead?: string | null;
  /** Optional extra paragraph in the organisation's own voice. Omitted if null. */
  message?: string | null;
  replyTo?: string | null;
}

/** Plain text into HTML. These fields are typed by a person into a form. */
function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Paragraph breaks survive; nothing else does. */
function escParagraphs(s: string): string {
  return escHtml(s.trim())
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, "<br />"))
    .join("</p><p style=\"margin:14px 0 0;color:#0a0a0a;font-size:15px;line-height:1.6;\">");
}

/**
 * The default wording, exposed so the editing form can pre-fill with exactly
 * what would otherwise be sent. One source of truth: change it here and every
 * organisation that has not written its own follows.
 */
export function defaultInviteCopy({
  orgName,
  regionName,
}: {
  orgName: string;
  regionName: string | null;
}): { subject: string; headline: string; subhead: string } {
  const directory = regionName
    ? `the ${regionName} artist directory`
    : "the artist directory";

  return {
    subject: `${orgName} has invited you to join ${directory} on Patronage`,
    headline: `${orgName} has invited you to join ${directory} on Patronage.`,
    subhead: "Create your free profile and get matched with opportunities in your region.",
  };
}

/**
 * An artist invitation sent on an organisation's behalf.
 *
 * The organisation is the sender in every way that matters to the reader: its
 * name is in the subject, the first line and the reply-to. Patronage is named
 * only as the place the profile lives. That is the whole point of the
 * mechanism, because the artist already knows and trusts their regional arts
 * body and does not know us.
 *
 * The frame is not editable. The link, the paragraph telling the artist their
 * profile is their own, and the line saying they can ignore this all stay,
 * whatever an organisation writes above them. They are what makes it safe for
 * an organisation to put its whole contact list through us.
 *
 * Batched by the caller. Resend allows 100 per batch call.
 */
export function buildArtistInviteEmail({
  orgName,
  regionName,
  firstName,
  token,
  copy,
}: {
  orgName: string;
  /** Named when we know it, so the ask is about their own place. */
  regionName: string | null;
  firstName: string | null;
  token: string;
  copy?: OrgInviteCopy;
}): { subject: string; html: string; replyTo?: string } {
  const joinUrl = `${SITE_URL}/invite/${token}`;
  const defaults = defaultInviteCopy({ orgName, regionName });
  const greeting = firstName ? `Kia ora ${firstName},` : "Kia ora,";

  const subject = copy?.subject?.trim() || defaults.subject;
  const headline = copy?.headline?.trim() || defaults.headline;
  const subhead = copy?.subhead?.trim() || defaults.subhead;
  const message = copy?.message?.trim() || null;

  return {
    subject,
    ...(copy?.replyTo?.trim() && { replyTo: copy.replyTo.trim() }),
    html: `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#FAFAF9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
    <tr><td align="center" style="padding:40px 20px;">
      <table width="552" cellpadding="0" cellspacing="0" role="presentation" style="max-width:552px;">

        <tr><td style="padding:0 0 28px;">
          <p style="margin:0;color:#6c6c6c;font-size:13px;line-height:1.5;">${escHtml(greeting)}</p>
        </td></tr>

        <tr><td style="padding:0 0 20px;">
          <p style="margin:0;color:#0a0a0a;font-size:19px;line-height:1.35;font-weight:600;">
            ${escHtml(headline)}
          </p>
        </td></tr>

        <tr><td style="padding:0 0 ${message ? "20px" : "28px"};">
          <p style="margin:0;color:#0a0a0a;font-size:15px;line-height:1.6;">
            ${escHtml(subhead)}
          </p>
        </td></tr>

        ${
          message
            ? `<tr><td style="padding:0 0 28px;">
          <p style="margin:0;color:#0a0a0a;font-size:15px;line-height:1.6;">${escParagraphs(message)}</p>
        </td></tr>`
            : ""
        }

        <tr><td style="padding:0 0 28px;">
          <a href="${joinUrl}" style="display:inline-block;background:#005a56;color:#ffffff;padding:13px 24px;font-size:15px;font-weight:500;text-decoration:none;">
            Create your profile &rarr;
          </a>
        </td></tr>

        <tr><td style="padding:0 0 8px;border-top:1px solid #e1e1e1;">
          <p style="margin:20px 0 0;color:#8f8f8f;font-size:12px;line-height:1.6;">
            Patronage is a free platform where artists in Aotearoa and Australia
            find grants, residencies, commissions and open calls. Your profile is
            yours: ${escHtml(orgName)} cannot edit it, and nothing is shared with
            them beyond what you choose to make public.
          </p>
        </td></tr>

        <tr><td>
          <p style="margin:16px 0 0;color:#8f8f8f;font-size:12px;line-height:1.6;">
            Not an artist, or not interested? You can ignore this email and you
            will not hear from us again.
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

/**
 * What each role can do, and what confirming the address switches on for it.
 *
 * The same email used to go to everyone with artist copy (applications,
 * weekly digest), which told a gallery or a patron about features they
 * cannot use. Keyed by `profiles.role`; "owner" is an artist who also holds
 * work, and anything unknown falls back to the patron copy.
 */
export interface VerificationCopy {
  subject: string;
  intro: string;
  /** What the person can do now. */
  canDo: string[];
  /** What confirming the address adds, or null when nothing is gated. */
  unlocks: string[] | null;
  cta: { label: string; path: string };
}

export function verificationCopy(role: string | null | undefined): VerificationCopy {
  switch (role) {
    case "artist":
    case "owner":
      return {
        subject: "Confirm your email to start applying",
        intro: "Your artist account is already set up. Here is what you can do on Patronage:",
        canDo: [
          "Browse grants, residencies and open calls across Aotearoa and Australia, and save the ones you want",
          "Build your profile: works, exhibitions, press and CV",
          "Post studio updates to the feed and show works that are available",
          "Be listed by a gallery, residency, society or school, if you accept their invitation",
        ],
        unlocks: [
          "Applying to opportunities through Patronage",
          "Your weekly digest of opportunities matched to your practice",
        ],
        cta: { label: "Confirm my email", path: "" },
      };
    case "partner":
      return {
        subject: "Confirm your email to get started on Patronage",
        intro: "Your organisation account is ready. Here is what you can do on Patronage:",
        canDo: [
          "List grants, residencies, open calls and jobs, and review the applications that come in",
          "Invite artists you work with, and keep a list of the artists you represent, host or teach (each one has to accept before they appear on your page)",
          "Message artists directly",
        ],
        unlocks: null,
        cta: { label: "Confirm my email", path: "" },
      };
    default:
      return {
        subject: "Confirm your email to get started on Patronage",
        intro: "Your patron account is ready. Here is what you can do on Patronage:",
        canDo: [
          "Discover and follow artists across Aotearoa and Australia",
          "Keep a collection: confirm works that artists add to it and see their provenance",
          "Support artists directly, and message them",
        ],
        unlocks: null,
        cta: { label: "Confirm my email", path: "" },
      };
  }
}

/**
 * Prove ownership of the signup address.
 *
 * Sent after the account already works, so this is not a gate anyone is
 * waiting behind. For artists it switches on applications and the weekly
 * digest; for other roles it just secures the account, so the copy leads with
 * what their role can do.
 */
export async function sendVerificationEmail({
  email,
  name,
  token,
  role,
}: {
  email: string;
  name: string;
  token: string;
  role?: string | null;
}): Promise<void> {
  const copy = verificationCopy(role);
  await getResend().emails.send({
    from: FROM,
    to: email,
    subject: copy.subject,
    html: buildVerificationHtml({ name, token, copy }),
  });
}

function buildVerificationHtml({
  name,
  token,
  copy,
}: {
  name: string;
  token: string;
  copy: VerificationCopy;
}): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const url = `${SITE_URL}/auth/verify/${token}`;
  const items = (xs: string[]) =>
    xs.map((x, i) => `<li style="margin-bottom:${i === xs.length - 1 ? 0 : 6}px;">${esc(x)}</li>`).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#000;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <tr><td>
      <h1 style="font-size:20px;font-weight:600;margin:0 0 4px;">Patronage</h1>
      <p style="color:#888;font-size:13px;margin:0 0 32px;">Confirm your email</p>

      <p style="margin:0 0 8px;font-size:15px;">Hi <strong>${esc(name)}</strong>,</p>
      <p style="margin:0 0 12px;font-size:14px;color:#555;">${esc(copy.intro)}</p>
      <ul style="margin:0 0 24px;padding-left:20px;font-size:14px;color:#555;">${items(copy.canDo)}</ul>

      ${
        copy.unlocks
          ? `<p style="margin:0 0 12px;font-size:14px;color:#555;">Confirming your address switches on the things that need it:</p>
      <ul style="margin:0 0 24px;padding-left:20px;font-size:14px;color:#555;">${items(copy.unlocks)}</ul>`
          : `<p style="margin:0 0 24px;font-size:14px;color:#555;">Confirming your address keeps your account secure and lets us reach you about it.</p>`
      }

      <a href="${url}" style="display:inline-block;background:#000;color:#fff;padding:10px 20px;font-size:14px;text-decoration:none;">
        ${esc(copy.cta.label)} &rarr;
      </a>

      <p style="margin:24px 0 0;font-size:12px;color:#888;">
        Or paste this into your browser:<br>
        <span style="word-break:break-all;">${url}</span>
      </p>

      <p style="color:#888;font-size:12px;margin:32px 0 0;">
        You&rsquo;re receiving this because an account was created at
        <a href="${SITE_URL}" style="color:#888;">Patronage</a> with this address.
        If that wasn&rsquo;t you, ignore this email and nothing further will happen.
      </p>
    </td></tr>
  </table>
</body>
</html>`;
}
