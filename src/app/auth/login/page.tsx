import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";
import { ExpiredLinkNotice } from "@/components/auth/ExpiredLinkNotice";
import { getCachedHomeGallery } from "@/lib/home-data";

export const metadata = { title: "Sign In" };

interface Props {
  searchParams: Promise<{ next?: string; error?: string; message?: string; role?: string }>;
}

export default async function LoginPage({ searchParams }: Props) {
  const { next, error, message, role } = await searchParams;
  const signupHref = `/auth/signup${
    next || role
      ? `?${[
          next ? `next=${encodeURIComponent(next)}` : "",
          role ? `role=${encodeURIComponent(role)}` : "",
        ]
          .filter(Boolean)
          .join("&")}`
      : ""
  }`;
  // A real work for sale on Patronage fills the right-hand pane.
  const gallery = await getCachedHomeGallery().catch(() => []);
  const works = gallery.flatMap((a) => a.works.slice(0, 2).map((w) => ({ ...w, artist: a.name })));
  const wk = works.length ? works[Math.floor(Math.random() * works.length)] : null;
  const NOTE = "mb-[22px] border border-foreground bg-[#F2F1EF] px-3 py-2.5 text-[13px] leading-[19px] text-[color:var(--ink2)]";

  return (
    <div className="grid min-h-[calc(100vh-60px)] grid-cols-1 lg:grid-cols-2">
      <div className="flex items-center justify-center px-6 py-16 sm:px-12">
        <div className="w-full max-w-[400px]">
          <h1 className="mb-1.5 text-[36px] font-normal leading-[42px] tracking-[-0.02em]">Sign in</h1>
          <p className="mb-7 text-[color:var(--ink2)]">
            New here?{" "}
            <Link href={signupHref} className="underline underline-offset-[3px]">
              Create an account
            </Link>
          </p>
          {message === "partner-required" && <p className={NOTE}>You need a partner account to list opportunities.</p>}
          {message === "confirm-sent" && <p className={NOTE}>Confirmation email sent. Check your inbox (and spam) for the link.</p>}
          {message === "already-confirmed" && <p className={NOTE}>Your email is already confirmed. Sign in below.</p>}
          {error === "callback" && (
            <div className="mb-[22px] text-[14px] leading-5 text-[#B42318]">
              <p>That link didn&rsquo;t work. It may have expired or been opened on a different device.</p>
              <Link href="/auth/confirm?status=expired" className="underline underline-offset-[3px]">
                Resend confirmation email
              </Link>
            </div>
          )}
          <ExpiredLinkNotice />
          <AuthForm mode="login" next={next ?? "/profile/edit"} />
        </div>
      </div>
      {wk && (
        <div className="hidden flex-col items-center justify-center border-l border-border bg-[color:var(--well)] p-14 lg:flex">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wk.img} alt={`${wk.title} by ${wk.artist}`} className="block max-h-[560px] max-w-full" />
          <div className="mt-[18px] text-center text-[13px] text-[color:var(--fg-muted)]">
            <i>{wk.title}</i> · {wk.artist} ·{" "}
            <Link href={wk.href} className="underline underline-offset-[3px]">See the work</Link>
          </div>
        </div>
      )}
    </div>
  );
}
