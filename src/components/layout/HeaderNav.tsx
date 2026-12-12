"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Single source of truth for the primary nav destinations. NavBar's mobile
// drawer imports this too. Gallery is Explore's "For sale" view at /works.
export const NAV_LINKS = [
  { href: "/feed", label: "Explore" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/artists", label: "Artists" },
  { href: "/works", label: "Gallery" },
];

/** Partners shows to signed-out visitors and to partner accounts only. */
export function navLinksFor(role: string | null | undefined, isLoggedIn: boolean) {
  const showPartners = !isLoggedIn || role === "partner";
  return [...NAV_LINKS, ...(showPartners ? [{ href: "/partners", label: "Partners" }] : [])];
}

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * Desktop primary nav (R11 Nav board): 15px sans, warm grey, left-aligned
 * after the logo. The active route goes ink with a 2px ink underline that
 * sits on the header's bottom rule.
 *
 * Studio lives in the account menu (NavBar), not here.
 */
export function HeaderNav({ role, isLoggedIn = false }: { role?: string | null; isLoggedIn?: boolean }) {
  const pathname = usePathname();
  const links = navLinksFor(role, isLoggedIn);

  return (
    <nav aria-label="Primary" className="hidden h-full shrink-0 items-stretch gap-5 sm:flex lg:gap-[26px]">
      {links.map((l) => {
        const active = isActivePath(pathname, l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px flex items-center whitespace-nowrap border-b-2 text-[14px] transition-colors lg:text-[15px] ${
              active
                ? "border-foreground text-foreground"
                : "border-transparent text-[#57534E] hover:text-foreground"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
