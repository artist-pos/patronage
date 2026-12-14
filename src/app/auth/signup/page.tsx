import Link from "next/link";
import { cookies } from "next/headers";
import { SIGNUP_CONTEXT_COOKIE, decodeSignupContext } from "@/lib/signup-context";
import { AuthForm } from "@/components/auth/AuthForm";
import { RolePicker } from "@/components/auth/RolePicker";
import { SIGNUP_ROLES, isSignupRole, type SignupRole } from "@/lib/signup-roles";

export const metadata = { title: "Create Account" };

interface Props {
  searchParams: Promise<{ next?: string; role?: string; invited_by?: string; email?: string; pick?: string }>;
}

export default async function SignupPage({ searchParams }: Props) {
  const { next, role: roleParam, invited_by: invitedBy, email: invitedEmail, pick } = await searchParams;
  // A role in the URL wins. Failing that, a role the person already declared
  // on the way here (an organisation invitation, an org type they picked)
  // arrives selected, with a Change link back to the picker (?pick=1).
  const ctx = decodeSignupContext((await cookies()).get(SIGNUP_CONTEXT_COOKIE)?.value);
  const declared = ctx?.explicitRole;
  const role: SignupRole | null = isSignupRole(roleParam)
    ? roleParam
    : !pick && isSignupRole(declared)
      ? declared
      : null;

  // Where to land after auth if no role is set. When a role IS set, the callback
  // routes through /onboarding/role using the top-level role param instead.
  const resolvedNext = next ?? "/onboarding/role";

  // Keep everything else in the URL when switching role.
  const hrefFor = (r: SignupRole) => {
    const p = new URLSearchParams({ role: r });
    if (next) p.set("next", next);
    if (invitedBy) p.set("invited_by", invitedBy);
    if (invitedEmail) p.set("email", invitedEmail);
    return `/auth/signup?${p.toString()}`;
  };
  const hrefs = Object.fromEntries(SIGNUP_ROLES.map((r) => [r.value, hrefFor(r.value)])) as Record<SignupRole, string>;
  const changeParams = new URLSearchParams({ pick: "1" });
  if (next) changeParams.set("next", next);
  if (invitedBy) changeParams.set("invited_by", invitedBy);
  if (invitedEmail) changeParams.set("email", invitedEmail);
  const changeHref = `/auth/signup?${changeParams.toString()}`;
  const roleLabel = SIGNUP_ROLES.find((r) => r.value === role)?.label ?? role;
  const loginHref = next ? `/auth/login?next=${encodeURIComponent(next)}` : "/auth/login";

  return (
    <div className="flex min-h-[calc(100vh-60px)] items-center justify-center px-6 py-16">
      <div className="w-full max-w-[460px]">
        {/* The invitation's whole value is that a trusted organisation made
            the ask. Saying so again here keeps the warmth of the email. */}
        <p className="text-[13px] text-[color:var(--ink3)]">
          {invitedBy ? `Invited by ${invitedBy}` : "Join Patronage · free"}
        </p>
        <h1 className="mt-2 text-[36px] font-normal leading-[42px] tracking-[-0.02em]">
          {role ? "Create your account" : "How will you use Patronage?"}
        </h1>

        {role ? (
          <p className="mt-2 text-[14px] text-[color:var(--ink3)]">
            {roleLabel} ·{" "}
            <Link href={changeHref} className="border-b border-[#A8A29E] text-foreground hover:border-foreground">Change</Link>
          </p>
        ) : (
          <>
            <p className="mt-2 text-[15px] text-[color:var(--ink3)]">Choose your role to get started.</p>
            <div className="mt-7">
              <RolePicker selected={role} hrefs={hrefs} />
            </div>
          </>
        )}

        {role && (
          <div className="mt-7">
            <AuthForm
              key={role}
              mode="signup"
              next={resolvedNext}
              role={role}
              compact={role === "artist"}
              initialEmail={invitedEmail}
              loginHref={loginHref}
            />
          </div>
        )}

        {!role && (
          <p className="mt-8 text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href={loginHref} className="underline underline-offset-2">
              Sign in
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
