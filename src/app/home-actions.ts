"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** app_settings key: whether the Here Together pinboard shows on the home page. */
export async function setHomePinboard(on: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["admin", "owner"].includes(profile.role)) return { error: "Not authorised" };

  const { error } = await createAdminClient()
    .from("app_settings")
    .upsert({ key: "home_pinboard", value: on, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) return { error: error.message };
  revalidateTag("home-data", "max");
  revalidatePath("/");
  return {};
}
