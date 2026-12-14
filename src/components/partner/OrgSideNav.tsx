import Link from "next/link";

interface Props {
  orgName: string;
  orgUsername: string;
  orgImg: string | null;
  /** Settings link for this organisation (its own login, or ?org= for a member). */
  settingsHref: string;
  /** Other organisations this person can switch to. */
  otherOrgs?: Array<{ id: string; name: string }>;
  active: "dashboard" | "roster" | "members";
  /** Admin overview: no organisation to manage. */
  admin?: boolean;
}

/** R11 Org dashboard side navigation: the organisation, then its screens. */
export function OrgSideNav({ orgName, orgUsername, orgImg, settingsHref, otherOrgs = [], active, admin = false }: Props) {
  const item = (href: string, label: string, on: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={on ? "page" : undefined}
      className={`flex h-8 items-center px-2.5 text-[14px] ${on ? "bg-[#F0EEEA] text-foreground" : "text-[#57534E] hover:bg-[#F5F4F1] hover:text-foreground"}`}
    >
      {label}
    </Link>
  );
  const out = (href: string, label: string) => (
    <Link key={href} href={href} className="flex h-8 items-center justify-between px-2.5 text-[14px] text-[#57534E] hover:bg-[#F5F4F1] hover:text-foreground">
      <span>{label}</span>
      <span className="text-[12px] text-[color:var(--ink3)]">↗</span>
    </Link>
  );
  return (
    <nav aria-label="Organisation" className="lg:sticky lg:top-[84px]">
      <div className="mb-3 flex items-center gap-2.5 border-b border-border pb-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border border-border bg-white">
          {orgImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={orgImg} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-[12px]">{orgName.slice(0, 2).toUpperCase()}</span>
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[14px]">{orgName}</span>
          <span className="block text-[12px] text-[color:var(--ink3)]">{admin ? "Admin view" : "Organisation"}</span>
        </span>
      </div>
      {otherOrgs.length > 0 && (
        <p className="mb-3 text-[13px] text-[color:var(--ink3)]">
          Switch to{" "}
          {otherOrgs.map((o, i) => (
            <span key={o.id}>
              {i > 0 && " · "}
              <Link href={`/partner/switch?org=${o.id}`} className="border-b border-[#A8A29E] text-foreground">{o.name}</Link>
            </span>
          ))}
        </p>
      )}
      <h4 className="mb-1 text-[12px] font-normal text-[#A8A29E]">Organisation</h4>
      {item("/dashboard", "Dashboard", active === "dashboard")}
      {item("/partner/roster", "Your artists", active === "roster")}
      {!admin && item("/partner/members", "Members", active === "members")}
      {!admin && item(settingsHref, "Settings", false)}
      <h4 className="mb-1 mt-6 text-[12px] font-normal text-[#A8A29E]">On Patronage</h4>
      {!admin && out(`/${orgUsername}`, "Your page")}
      {out("/list-an-opportunity", "List an opportunity")}
      {out("/messages", "Messages")}
    </nav>
  );
}
