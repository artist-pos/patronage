import Link from "next/link";

// Shared layout for claim links (board: ClaimR11).

export const CLAIM_PRIMARY = "btn btn-primary h-12 px-6";
export const CLAIM_SECONDARY =
  "inline-flex h-12 items-center justify-center border border-[#D6D3D1] bg-white px-6 text-sm text-[color:var(--ink2)] transition-colors hover:border-foreground hover:text-foreground";
export const CLAIM_LAB = "text-[11px] uppercase leading-[14px] tracking-[0.14em] text-[color:var(--fg-subtle)]";

export function ClaimNotice({
  label,
  children,
  link,
}: {
  label: string;
  children: React.ReactNode;
  link?: { href: string; label: string };
}) {
  return (
    <div className="mx-auto my-[120px] max-w-[420px] px-6 text-center">
      <div className={CLAIM_LAB}>{label}</div>
      <div className="mt-3 text-[15px] leading-6 text-[color:var(--ink2)]">{children}</div>
      {link && (
        <Link href={link.href} className="mt-4 inline-block border-b border-[color:var(--fg-subtle)] text-sm hover:border-foreground">
          {link.label}
        </Link>
      )}
    </div>
  );
}

export function ClaimQuestions() {
  return (
    <div className="mt-[18px] text-[13px] text-[color:var(--ink3)]">
      Questions?{" "}
      <a href="mailto:hello@patronage.nz" className="border-b border-[color:var(--fg-subtle)] text-foreground">
        hello@patronage.nz
      </a>
    </div>
  );
}

export function ClaimShell({
  eyebrow,
  title,
  intro,
  aside,
  asideWidth = 480,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: React.ReactNode;
  aside: React.ReactNode;
  asideWidth?: 420 | 480;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-12 sm:px-6 sm:pt-16 lg:px-12">
      <div
        className={`grid grid-cols-1 items-start gap-10 lg:gap-16 ${
          asideWidth === 420 ? "lg:grid-cols-[minmax(0,1fr)_420px]" : "lg:grid-cols-[minmax(0,1fr)_480px]"
        }`}
      >
        <div>
          <div className={`${CLAIM_LAB} text-foreground`}>{eyebrow}</div>
          <h1 className="mt-2.5 text-[32px] font-normal leading-[38px] tracking-[-0.02em] sm:text-[40px] sm:leading-[46px]">{title}</h1>
          <div className="mt-3 max-w-[620px] leading-6 text-[color:var(--ink2)]">{intro}</div>
          {children}
        </div>
        <div>{aside}</div>
      </div>
    </div>
  );
}
