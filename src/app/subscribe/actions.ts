"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export type SubscribeState =
  | { status: "idle" }
  | { status: "success" }
  | { status: "error"; message: string };

export async function subscribeAction(
  _prev: SubscribeState,
  formData: FormData
): Promise<SubscribeState> {
  const email = (formData.get("email") as string)?.trim().toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Please enter a valid email address." };
  }

  // Someone with an account may well type their own address into the home page
  // form. Since 185 their profile flag is the subscription, so turning it on is
  // both the correct outcome and what stops a duplicate row reappearing in a
  // table that is meant to hold only addresses belonging to nobody.
  if (!(await checkRateLimit(`subscribe:${await getClientIp()}`, 8, 3600))) {
    return { status: "error", message: "Too many attempts. Try again later." };
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  if (existing) {
    // Only the account holder may turn their own digest back on: anyone could
    // type someone else's address here, and an unsubscribe has to stick. The
    // answer is the same either way, so the form says nothing about who has
    // an account.
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.id === (existing as { id: string }).id) {
      const { error: flagError } = await admin
        .from("profiles")
        .update({ weekly_digest: true })
        .eq("id", user.id);
      if (flagError) {
        return { status: "error", message: "Something went wrong. Please try again." };
      }
    }
    return { status: "success" };
  }

  // Written server-side (migration 244 closed direct inserts from the browser).
  const { error } = await admin.from("subscribers").insert({ email });

  if (error) {
    // Unique violation — already subscribed
    if (error.code === "23505") return { status: "success" };
    return { status: "error", message: "Something went wrong. Please try again." };
  }

  return { status: "success" };
}
