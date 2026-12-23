"use server";
import { isSafePath } from "@/lib/safe-path";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { isSubmittedTooFast } from "@/lib/form-timing";
import {
  gmailVariantExists,
  hasDotTrickPattern,
  isTorExit,
  looksLikeGibberishName,
  recordBlocked,
} from "@/lib/bot-guard";
import { HONEYPOT_FIELD } from "@/lib/honeypot";

// Email/password auth runs server-side so the browser only ever talks to our
// own origin. Direct browser→supabase.co fetches fail for users behind content
// blockers, DNS filtering, and some in-app browsers (surfacing as Safari's
// generic "Load failed"). Google OAuth stays client-side — it's a full-page
// navigation, not a fetch, so it doesn't share this failure mode.

interface AuthResult {
  error?: string;
  /** Sign-in only — where the client should navigate on success. */
  redirectTo?: string;
  /** Sign-up only. False once Supabase email confirmation is switched off
   *  (190) and signUp returns a session: the account is usable at once and
   *  proves its address afterwards. True while the setting is still on, so
   *  the form keeps working either side of that change. */
  needsEmailConfirmation?: boolean;
}

// Server→Supabase fetch failures produce messages like "fetch failed" —
// translate them rather than leaking raw network errors to the form.
function friendlyAuthError(message: string): string {
  return /fetch failed|load failed|failed to fetch|network|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(message)
    ? "Couldn't reach the server. Check your connection and try again."
    : message;
}

// Only allow same-site relative paths as post-auth destinations, so a crafted
// ?next=https://evil.com link can't redirect users off-site after login.
function safeNext(next: string | undefined, fallback: string): string {
  return isSafePath(next) ? next : fallback;
}

// Prefer the request origin so email links point back at the deployment the
// user signed up on (previews included). Supabase validates redirect URLs
// against its allow-list, so a spoofed Origin header can't redirect elsewhere.
async function siteOrigin(): Promise<string> {
  const origin = (await headers()).get("origin");
  return origin ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
}

export async function signUpAction(input: {
  email: string;
  password: string;
  role?: string;
  next?: string;
  turnstileToken?: string;
  loadedAt?: number;
  name?: string;
  acceptedTerms?: boolean;
  /** Compact signup: the name is collected at the profile step instead. */
  deferName?: boolean;
  [HONEYPOT_FIELD]?: string;
}): Promise<AuthResult> {
  // Bots that blindly fill every field trip the honeypot — pretend success
  // so they don't retry with a cleaner payload. Same treatment for a
  // submission that arrived faster than a human could fill the form.
  if (input[HONEYPOT_FIELD]) {
    await recordBlocked("signup_blocked", { reason: "honeypot" });
    return { needsEmailConfirmation: false };
  }
  if (isSubmittedTooFast(input.loadedAt, { required: true })) {
    await recordBlocked("signup_blocked", { reason: "too_fast" });
    return { needsEmailConfirmation: false };
  }

  const email = input.email?.trim() ?? "";
  const password = input.password ?? "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }
  const name = (input.name ?? "").trim().slice(0, 120);
  if (!name && input.deferName !== true) {
    return { error: "Enter your name." };
  }
  if (input.acceptedTerms !== true) {
    return { error: "Agree to the terms and privacy policy to continue." };
  }

  // Patterns only scripts produce (random-string names, Gmail dot-trick
  // addresses). Pretend success so they don't retry with cleaner values.
  if (name && looksLikeGibberishName(name)) {
    await recordBlocked("signup_blocked", { reason: "gibberish_name" });
    return { needsEmailConfirmation: false };
  }
  if (hasDotTrickPattern(email)) {
    await recordBlocked("signup_blocked", { reason: "dot_trick_email" });
    return { needsEmailConfirmation: false };
  }

  const ip = await getClientIp();
  if (await isTorExit(ip)) {
    await recordBlocked("signup_blocked", { reason: "tor" });
    return { error: "Sign-ups from anonymising networks are blocked. Please try again without a VPN or Tor." };
  }
  if (!(await checkRateLimit(`signup:${ip}`, 8, 3600))) {
    await recordBlocked("signup_blocked", { reason: "rate_limited" });
    return { error: "Too many signup attempts from this network. Please try again later." };
  }
  if (!(await verifyTurnstile(input.turnstileToken, ip))) {
    await recordBlocked("signup_blocked", { reason: "turnstile_failed" });
    return { error: "Verification failed. Please try again." };
  }
  if (await gmailVariantExists(email)) {
    await recordBlocked("signup_blocked", { reason: "gmail_variant" });
    return { error: "An account with that email already exists. Try signing in instead." };
  }

  // Carry the post-auth destination and chosen role through the confirmation
  // email. Email signup uses /auth/confirm (token_hash flow) so the link
  // survives email prefetch/scanners and works across devices.
  const params = new URLSearchParams();
  if (input.role) params.set("role", input.role);
  if (input.next) params.set("next", input.next);
  const emailRedirectTo = `${await siteOrigin()}/auth/confirm?${params.toString()}`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo,
      // Read back by /onboarding/role to seed profiles.full_name, so the
      // profile step never has to ask for it again.
      data: name ? { full_name: name } : {},
    },
  });
  if (error) return { error: friendlyAuthError(error.message) };
  return { needsEmailConfirmation: !data.session };
}

export async function signInAction(input: {
  email: string;
  password: string;
  next?: string;
  [HONEYPOT_FIELD]?: string;
}): Promise<AuthResult> {
  const email = input.email?.trim() ?? "";
  const password = input.password ?? "";
  if (!email || !password) {
    return { error: "Enter your email and password." };
  }
  // A filled honeypot is a script: give it the ordinary failure, and don't spend a Supabase sign-in attempt on it.
  if (input[HONEYPOT_FIELD]) {
    await recordBlocked("form_blocked", { reason: "honeypot", form: "login" });
    return { error: "That email and password combination didn't work. Try again or reset your password." };
  }

  // Password guessing: per IP (one machine trying many accounts) and per
  // address (many machines trying one account). Supabase has its own limit;
  // this one stops attempts before they reach it.
  const ip = await getClientIp();
  const addressKey = email.toLowerCase().slice(0, 254);
  if (
    !(await checkRateLimit(`signin:ip:${ip}`, 30, 900)) ||
    !(await checkRateLimit(`signin:to:${addressKey}`, 10, 900))
  ) {
    await recordBlocked("form_blocked", { reason: "rate_limit", form: "login" });
    return { error: "Too many sign-in attempts. Wait 15 minutes, or reset your password." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const friendly = friendlyAuthError(error.message);
    return {
      // Bad credentials get the generic line; network failures keep theirs —
      // "wrong password" would mislead when the request never arrived.
      error: friendly !== error.message
        ? friendly
        : "That email and password combination didn't work. Try again or reset your password.",
    };
  }

  // No profile row, or one that never finished onboarding, means the role/
  // profile steps were never completed — route back there instead of past
  // them. A profile *existing* isn't "done": an artist can have a role but
  // no discipline/name yet (e.g. dropped off mid-flow, or force-created via
  // the orphaned-users admin tool).
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, disciplines, full_name, country, city_id, org_category")
      .eq("id", user.id)
      .maybeSingle();
    if (!profile) return { redirectTo: "/onboarding/role" };
    if (!profile.role) return { redirectTo: "/onboarding/role" };

    const isArtist = profile.role === "artist" || profile.role === "owner";
    const hasLocation = !!(profile.city_id || profile.country);

    if (isArtist && (!profile.disciplines?.length || !profile.full_name?.trim() || !hasLocation)) {
      return { redirectTo: "/onboarding/role" };
    }
    if (profile.role === "patron" && !hasLocation) {
      return { redirectTo: "/onboarding/patron" };
    }
    if (profile.role === "partner" && (!hasLocation || !profile.org_category)) {
      return { redirectTo: "/onboarding/partner" };
    }

    // A returning, fully onboarded artist gets more value from their matched
    // opportunities than from the studio management screen.
    if (isArtist) return { redirectTo: safeNext(input.next, "/opportunities?tab=for-you") };
    if (profile.role === "partner") return { redirectTo: safeNext(input.next, "/dashboard") };
  }

  return { redirectTo: safeNext(input.next, "/profile/edit") };
}
