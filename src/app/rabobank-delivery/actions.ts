"use server";

import { revalidatePath } from "next/cache";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  cleanItems,
  cleanWork,
  getDeliveryForArtist,
  submitDelivery,
  updateSubmittedDelivery,
  type DeliveryItem,
  type DeliveryWork,
} from "@/lib/rabobank/delivery";
import { saveThanks, type ThanksEntry } from "@/app/thanks/actions";

async function mine() {
  const { user } = await getServerUser();
  if (!user) return { error: "Sign in again to keep going." } as const;
  const d = await getDeliveryForArtist(user.id);
  if (!d) return { error: "There's no delivery set up for this account." } as const;
  return { d } as const;
}

/** Saves the draft. Called as the artist works, so nothing is lost. */
export async function saveDraft(work: Partial<DeliveryWork>, items: DeliveryItem[], threadTitle: string): Promise<{ error?: string; savedAt?: string }> {
  const r = await mine();
  if ("error" in r) return { error: r.error };
  if (r.d.status === "submitted") return { error: "This has already been submitted." };
  const w = cleanWork(work);
  const savedAt = new Date().toISOString();
  const { error } = await createAdminClient()
    .from("rabobank_delivery")
    .update({
      thread_title: typeof threadTitle === "string" ? threadTitle.trim().slice(0, 120) : "",
      work_title: w.title || null,
      work_year: w.year || null,
      work_medium: w.medium || null,
      work_dimensions: w.dimensions || null,
      work_description: w.description || null,
      work_completed_on: w.completed_on || null,
      work_image_url: w.image_url || null,
      work_thumb_url: w.thumb_url,
      work_width: w.width,
      work_height: w.height,
      items: cleanItems(items),
      updated_at: savedAt,
    })
    .eq("id", r.d.id)
    .eq("status", "draft");
  return error ? { error: error.message } : { savedAt };
}

/** Saves, then makes the work, the thread and the transfer. No approval step. */
export async function submit(
  work: Partial<DeliveryWork>,
  items: DeliveryItem[],
  threadTitle: string,
  thanks: ThanksEntry[] = [],
): Promise<{ error?: string; ledgerId?: string; thanksError?: string }> {
  const saved = await saveDraft(work, items, threadTitle);
  if (saved.error) return { error: saved.error };
  const r = await mine();
  if ("error" in r) return { error: r.error };
  const res = await submitDelivery(r.d);
  if (res.error) return { error: res.error };
  // Thanks go on the process thread, once it exists. The delivery stands
  // either way; a failure here is reported, not undone.
  let thanksError: string | undefined;
  if (thanks.length > 0) {
    const after = await getDeliveryForArtist(r.d.artist_profile_id);
    if (after?.project_id) {
      const t = await saveThanks({ projectId: after.project_id }, thanks);
      thanksError = t.error;
    }
  }
  revalidatePath("/rabobank-delivery");
  revalidatePath("/admin/rabobank/delivery");
  revalidatePath("/feed");
  return { ledgerId: res.ledgerId, thanksError };
}

/** After submit: the artist's changes go onto the live work and thread. */
export async function saveChanges(
  work: Partial<DeliveryWork>,
  items: DeliveryItem[],
  threadTitle: string,
  thanks: ThanksEntry[],
): Promise<{ error?: string; thanksError?: string }> {
  const r = await mine();
  if ("error" in r) return { error: r.error };
  if (r.d.status !== "submitted" || !r.d.project_id) return { error: "This hasn't been submitted yet." };
  const title = typeof threadTitle === "string" ? threadTitle.trim().slice(0, 120) : "";
  const res = await updateSubmittedDelivery(r.d, cleanWork(work), cleanItems(items), title);
  if (res.error) return { error: res.error };
  const t = await saveThanks({ projectId: r.d.project_id }, thanks);
  // The work, thread and feed all show what changed.
  revalidatePath("/", "layout");
  return { thanksError: t.error };
}
