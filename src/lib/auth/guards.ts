import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The one place that decides who may call what. Every exported server action
 * and route handler either calls one of these before it reads or writes, or
 * carries a `// public:` comment saying why it is open. `npm run check:guards`
 * (run in CI) fails the build otherwise.
 *
 * Roles come from the profile row, read with the service role so the answer
 * never depends on what the caller's own session can see. Since migration 244
 * a user cannot change their own role, so the column can be trusted.
 */

export const ADMIN_ROLES = ["admin", "owner"] as const;

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "owner";
}

export class AuthError extends Error {
  constructor(message = "Not authorised.") {
    super(message);
    this.name = "AuthError";
  }
}

/** The signed-in user and their role, once per request. */
export const getViewer = cache(async (): Promise<{ user: User | null; role: string | null }> => {
  const { user } = await getServerUser();
  if (!user) return { user: null, role: null };
  const { data } = await createAdminClient().from("profiles").select("role").eq("id", user.id).maybeSingle();
  return { user, role: (data?.role as string | undefined) ?? null };
});

export type AdminMfaState = "ok" | "needs_verify" | "needs_enrol";

/**
 * Two-step verification for admins.
 * - An admin with a verified authenticator must have used it this session.
 * - With ADMIN_REQUIRE_MFA=true, an admin without one must enrol first.
 */
export const getAdminMfaState = cache(async (): Promise<AdminMfaState> => {
  const { supabase } = await getServerUser();
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.currentLevel === "aal2") return "ok";
  if (data?.nextLevel === "aal2") return "needs_verify";
  return process.env.ADMIN_REQUIRE_MFA === "true" ? "needs_enrol" : "ok";
});

/** True for an admin whose session meets the two-step rule. */
export async function isAdminViewer(opts: { allowWithoutMfa?: boolean } = {}): Promise<boolean> {
  const { user, role } = await getViewer();
  if (!user || !isAdminRole(role)) return false;
  if (opts.allowWithoutMfa) return true;
  return (await getAdminMfaState()) === "ok";
}

export async function requireUser(): Promise<User> {
  const { user } = await getServerUser();
  if (!user) throw new AuthError("You need to be signed in.");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const { user, role } = await getViewer();
  if (!user || !isAdminRole(role)) throw new AuthError();
  if ((await getAdminMfaState()) !== "ok") throw new AuthError("Confirm your two-step code first.");
  return user;
}

/** For actions that return `{ error }` rather than throw. */
export async function adminError(): Promise<string | null> {
  try {
    await requireAdmin();
    return null;
  } catch (e) {
    return e instanceof AuthError ? e.message : "Not authorised.";
  }
}

/**
 * Whether the user may act for this profile: it is their own, they belong to
 * the organisation (partner_members), or they are an admin.
 */
export async function canActForProfile(userId: string, profileId: string): Promise<boolean> {
  if (userId === profileId) return true;
  const [{ data: member }, { role }] = await Promise.all([
    createAdminClient().from("partner_members").select("id").eq("partner_id", profileId).eq("user_id", userId).maybeSingle(),
    getViewer(),
  ]);
  return !!member || isAdminRole(role);
}
