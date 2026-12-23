import { getServerUser } from "@/lib/supabase/get-server-user";
import { AdminTwoStep } from "@/components/admin/AdminTwoStep";

export const metadata = { title: "Security" };

/**
 * Two-step verification for this admin account. The admin layout already
 * holds back every admin page until a session with a verified authenticator
 * has confirmed a code; this is where an admin without one sets it up before
 * ADMIN_REQUIRE_MFA makes it compulsory.
 */
export default async function AdminSecurityPage() {
  const { supabase } = await getServerUser();
  const { data } = await supabase.auth.mfa.listFactors();
  const verified = (data?.totp ?? []).filter((f) => f.status === "verified");

  if (verified.length === 0) return <AdminTwoStep mode="enrol" />;

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xs font-medium uppercase tracking-widest text-stone-400">Two-step verification</h1>
      <ul className="space-y-2 text-sm">
        {verified.map((f) => (
          <li key={f.id} className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
            <span>{f.friendly_name ?? "Authenticator app"}</span>
            <span className="text-xs text-muted-foreground">
              Added {new Date(f.created_at).toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric" })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
