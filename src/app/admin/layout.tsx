import Link from "next/link";
import { getAdminMfaState, isAdminViewer } from "@/lib/auth/guards";
import { AdminTwoStep } from "@/components/admin/AdminTwoStep";

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/artists", label: "Artists" },
  { href: "/admin/opportunities", label: "Opportunities" },
  { href: "/admin/opportunities/queue", label: "Queue" },
  { href: "/admin/submissions", label: "Submissions" },
  { href: "/admin/upload", label: "CSV Upload" },
  { href: "/admin/digest", label: "Digest" },
  { href: "/admin/impact", label: "Impact" },
  { href: "/admin/followups", label: "Follow-ups" },
  { href: "/admin/outcome-tips", label: "Outcome tips" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/pipeline-report", label: "Open Call Report" },
  { href: "/admin/blog", label: "Blog" },
  { href: "/admin/outreach", label: "Outreach" },
  { href: "/admin/crm", label: "CRM" },
  { href: "/admin/claim-tokens", label: "Claim Tokens" },
  { href: "/admin/orphaned-users", label: "Orphaned Users" },
  { href: "/admin/social", label: "Social" },
  { href: "/admin/rabobank", label: "Rabobank pilot" },
  { href: "/admin/public-art", label: "Public art" },
  { href: "/admin/security", label: "Security" },
  { href: "/dashboard?view=partner", label: "Open Calls" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The role first, then two-step verification: an admin whose session hasn't
  // passed it sees the code screen in place of any admin page.
  const admin = await isAdminViewer({ allowWithoutMfa: true });

  if (!admin) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-8rem)] px-6">
        <div className="space-y-2 text-center">
          <p className="text-sm font-semibold">Access denied.</p>
          <p className="text-xs text-muted-foreground">
            This area requires an admin account.
          </p>
          <Link href="/" className="text-xs underline underline-offset-2">
            Go home
          </Link>
        </div>
      </div>
    );
  }

  const mfa = await getAdminMfaState();
  if (mfa !== "ok") return <AdminTwoStep mode={mfa === "needs_verify" ? "verify" : "enrol"} />;

  return (
    <div className="max-w-[1600px] mx-auto px-6 py-12 space-y-8">
      <div className="border-b border-border pb-4">
        <p className="text-xs text-muted-foreground uppercase tracking-widest mb-3">
          Admin
        </p>
        <nav className="flex gap-6 text-sm">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
      {children}
    </div>
  );
}
