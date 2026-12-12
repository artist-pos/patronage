import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UploadForm } from "@/components/collection/UploadForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Add to collection",
};

export default async function UploadPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?redirect=/dashboard/collection/upload");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role === "partner") redirect("/studio");

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-10">
      <div className="text-xs text-[color:var(--ink3)]">
        <Link href="/dashboard/collection" className="hover:text-foreground">← Collection</Link>
      </div>
      <h1 className="mt-2.5 text-[28px] font-normal leading-[34px] tracking-[-0.01em]">Add to collection</h1>

      <UploadForm />
    </div>
  );
}
