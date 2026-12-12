import Link from "next/link";

// After-paying screen (board: SuccessR11). Text on the left, the work or the
// artist on the right.

export const SUCCESS_PRIMARY = "btn btn-primary h-12 px-6";
export const SUCCESS_SECONDARY =
  "inline-flex h-12 items-center justify-center border border-[#D6D3D1] bg-white px-6 text-sm text-[color:var(--ink2)] transition-colors hover:border-foreground hover:text-foreground";

interface Props {
  status: string;
  confirming: boolean;
  title: string;
  byline?: string | null;
  waitText: string;
  imageUrl?: string | null;
  imageAlt?: string;
  actions: { href: string; label: string }[];
  children?: React.ReactNode;
}

export function SuccessLayout({ status, confirming, title, byline, waitText, imageUrl, imageAlt = "", actions, children }: Props) {
  return (
    <div className="mx-auto max-w-[1344px] px-4 pb-20 pt-12 sm:px-6 sm:pt-16 lg:px-12">
      <div className={`grid grid-cols-1 items-start gap-10 ${imageUrl ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16" : ""}`}>
        <div className="max-w-[600px]">
          <div
            className={`flex items-center gap-2 text-xs uppercase tracking-[0.12em] ${
              confirming ? "text-[#B45309]" : "text-[#047857]"
            }`}
          >
            <i className={`block h-2 w-2 ${confirming ? "bg-[#B45309]" : "bg-[#047857]"}`} />
            {status}
          </div>
          <h1 className="mt-3 text-[34px] font-normal leading-[40px] tracking-[-0.03em] sm:text-[44px] sm:leading-[50px]">{title}</h1>
          {byline && <div className="mt-2.5 text-base text-[#57534E]">{byline}</div>}
          {confirming && (
            <div className="mt-6 border border-[#E9C98B] bg-[#FBF4E4] px-4 py-3.5 text-sm leading-[21px] text-[#78480E]">{waitText}</div>
          )}
          {children}
          {actions.length > 0 && (
            <div className="mt-[26px] flex flex-wrap gap-2.5">
              {actions.map((a, i) => (
                <Link key={a.href} href={a.href} className={i === 0 ? SUCCESS_PRIMARY : SUCCESS_SECONDARY}>
                  {a.label}
                </Link>
              ))}
            </div>
          )}
        </div>
        {imageUrl && (
          <div className="flex h-[320px] items-center justify-center bg-[#F0EEEA] p-6 sm:h-[520px] sm:p-10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt={imageAlt} className="block max-h-full max-w-full" />
          </div>
        )}
      </div>
    </div>
  );
}
