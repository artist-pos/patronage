import Link from "next/link";

// Shared layout for not-found, unavailable and error screens (board: NotFoundR11).

export interface DeadEndAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

interface Props {
  label: string;
  title: string;
  body: string;
  actions: DeadEndAction[];
  children?: React.ReactNode;
}

const PRIMARY = "btn btn-primary h-[46px] px-5";
const SECONDARY =
  "inline-flex h-[46px] items-center border border-[#D6D3D1] bg-white px-5 text-sm text-[color:var(--ink2)] transition-colors hover:border-foreground hover:text-foreground";

export function DeadEnd({ label, title, body, actions, children }: Props) {
  return (
    <div className="mx-auto max-w-[1344px] px-4 py-16 sm:px-6 sm:py-24 lg:px-12">
      <div className="max-w-[880px]">
        <div className="text-xs uppercase tracking-[0.12em] text-[color:var(--ink3)]">{label}</div>
        <h1 className="mt-4 text-[36px] font-normal leading-[40px] tracking-[-0.03em] sm:text-[56px] sm:leading-[60px]">
          {title}
        </h1>
        <p className="mt-[18px] max-w-[560px] text-[17px] leading-[27px] text-[#57534E] sm:text-[18px] sm:leading-7">{body}</p>
        <div className="mt-[30px] flex flex-wrap gap-2.5">
          {actions.map((a, i) => {
            const cls = i === 0 ? PRIMARY : SECONDARY;
            return a.href ? (
              <Link key={a.label} href={a.href} className={cls}>{a.label}</Link>
            ) : (
              <button key={a.label} type="button" onClick={a.onClick} className={cls}>{a.label}</button>
            );
          })}
        </div>
        {children}
      </div>
    </div>
  );
}
