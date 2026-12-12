import Link from "next/link";
import { cookies } from "next/headers";
import { SIGNUP_CONTEXT_COOKIE, decodeSignupContext } from "@/lib/signup-context";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata = { title: "Create Account" };

const VALID_ROLES = ["artist", "patron", "partner"] as const;
type Role = (typeof VALID_ROLES)[number];

const ROLE_LABELS: Record<Role, string> = {
  artist:  "an artist",
  patron:  "a supporter",
  partner: "a partner organisation",
};

const ROLES = [
  {
    value: "artist" as const,
    label: "I'm an artist",
    description: "Build your profile, find opportunities, share your practice.",
  },
  {
    value: "patron" as const,
    label: "I support artists",
    description: "Follow artists, discover new work, and support what they make.",
  },
  {
    value: "partner" as const,
    label: "I represent an organisation",
    description: "List opportunities and reach artists directly.",
  },
];

interface Props {
  searchParams: Promise<{ next?: string; role?: string; invited_by?: string; email?: string }>;
}

export default async function SignupPage({ searchParams }: Props) {
  const { next, role: roleParam, invited_by: invitedBy, email: invitedEmail } = await searchParams;
  // A role in the URL wins. Failing that, a role the person already declared
  // on the way here — an organisation invitation, an org type they picked —
  // stands in for the picker. Passive signals (reading an opportunity) are
  // deliberately not in the cookie's explicitRole, so they still get asked.
  const ctx = decodeSignupContext((await cookies()).get(SIGNUP_CONTEXT_COOKIE)?.value);
  const declared = ctx?.explicitRole;
  const role = VALID_ROLES.includes(roleParam as Role)
    ? (roleParam as Role)
    : VALID_ROLES.includes(declared as Role)
      ? (declared as Role)
      : null;

  // Where to land after auth if no role is set. When a role IS set, the callback
  // routes through /onboarding/role using the top-level role param instead.
  const resolvedNext = next ?? "/onboarding/role";

  // No role selected — show role picker
  if (!role) {
    return (
      <div className="flex min-h-[calc(100vh-60px)] items-center justify-center px-6 py-16">
        <div className="w-full max-w-[460px] space-y-8">
          <div className="space-y-2">
            <p className="text-[13px] text-[color:var(--ink3)]">Join Patronage · free</p>
            <h1 className="text-[36px] font-normal leading-[42px] tracking-[-0.02em]">Who are you joining as?</h1>
            
          </div>

          <div className="flex flex-col gap-2">
            {ROLES.map(({ value, label, description }) => (
              <Link
                key={value}
                href={`/auth/signup?role=${value}${next ? `&next=${encodeURIComponent(next)}` : ""}`}
                className="block border border-border bg-white px-[18px] py-4 text-left transition-colors hover:border-foreground"
              >
                <p className="text-[17px]">{label}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-[color:var(--ink3)]">{description}</p>
              </Link>
            ))}
          </div>

          <p className="text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              href={next ? `/auth/login?next=${encodeURIComponent(next)}` : "/auth/login"}
              className="underline underline-offset-2"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    );
  }

  // Role selected — show signup form
  return (
    <div className="flex min-h-[calc(100vh-60px)] items-center justify-center px-6">
      <div className="w-full max-w-[400px] space-y-8 py-12">
        <div className="space-y-1.5">
          {/* The invitation's whole value is that a trusted organisation made
              the ask. Saying so again here keeps the warmth of the email
              instead of dropping the reader into a generic signup form. */}
          {invitedBy && (
            <p className="text-xs uppercase tracking-[0.1em] text-[color:var(--fg-subtle)]">
              Invited by {invitedBy}
            </p>
          )}
          <h1 className="text-[36px] font-normal leading-[42px] tracking-[-0.02em]">Nearly there</h1>
          
          <p className="text-xs text-muted-foreground">
            Joining as {ROLE_LABELS[role]} ·{" "}
            <Link href="/auth/signup" className="underline underline-offset-2 hover:text-foreground transition-colors">
              Change
            </Link>
          </p>
        </div>
        <AuthForm
          mode="signup"
          next={resolvedNext}
          role={role}
          compact={role === "artist"}
          initialEmail={invitedEmail}
          loginHref={next ? `/auth/login?next=${encodeURIComponent(next)}` : "/auth/login"}
        />
      </div>
    </div>
  );
}
