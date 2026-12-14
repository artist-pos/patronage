"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { setupDelivery } from "@/lib/rabobank/delivery";

export type SetupState = { ok?: boolean; error?: string } | null;

export async function saveDeliverySetup(_: SetupState, fd: FormData): Promise<SetupState> {
  if (!(await isAdmin())) return { error: "Not authorised." };
  const res = await setupDelivery({
    artistUsername: String(fd.get("artist_username") ?? ""),
    ownerName: String(fd.get("owner_name") ?? ""),
    ownerEmail: String(fd.get("owner_email") ?? ""),
    city: String(fd.get("city") ?? ""),
  });
  if (res.error) return { error: res.error };
  revalidatePath("/admin/rabobank/delivery");
  return { ok: true };
}
