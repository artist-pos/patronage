"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { navLinksFor, isActivePath } from "./HeaderNav";

interface NavBarProps {
  isLoggedIn: boolean;
  username: string | null;
  userId: string | null;
  unreadCount: number;
  unreadNotifications: number;
  signOut: () => Promise<void>;
  role?: string | null;
}

// Redesign primary button, as a link (same tier as <Button>, sized for the header).
const JOIN_CLS =
  "relative isolate inline-flex h-9 items-center justify-center overflow-hidden border border-brand bg-brand px-4 text-[14px] font-medium text-white transition-colors before:absolute before:inset-0 before:-z-10 before:origin-left before:scale-x-0 before:bg-foreground before:transition-transform before:duration-[280ms] before:content-[''] hover:border-foreground hover:before:scale-x-100 active:translate-y-px";

export function NavBar({ isLoggedIn, username, userId, unreadCount, unreadNotifications, signOut, role }: NavBarProps) {
  const isArtist = role === "artist" || role === "owner";
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const workspaceLabel = isArtist ? "Studio" : "Dashboard";
  const links = navLinksFor(role, isLoggedIn);

  // Close drawer on navigation
  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
      {/* ── Desktop right column ──────────────────────── */}
      <div className="hidden shrink-0 items-center gap-4 whitespace-nowrap sm:flex">
        {isLoggedIn && userId && (
          <NotificationBell userId={userId} initialUnreadCount={unreadNotifications} />
        )}
        {isLoggedIn ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="flex max-w-[160px] cursor-pointer items-center gap-1.5 text-[14px] text-[#57534E] outline-none transition-colors hover:text-foreground lg:max-w-[220px]">
              <span className="truncate">{username ?? "My account"}</span>
              {unreadCount > 0 && <span aria-label="Unread messages" className="h-1.5 w-1.5 shrink-0 bg-brand" />}
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {username && (
                <DropdownMenuItem asChild>
                  <Link href={`/${username}`}>Profile</Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href="/studio">{workspaceLabel}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/boards">Boards</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/messages" className="flex items-center gap-2">
                  Messages
                  {unreadCount > 0 && <span className="h-1.5 w-1.5 bg-brand" />}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => signOut()}>Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="flex items-center gap-4">
            <Link href="/auth/login" className="text-[14px] text-foreground transition-colors hover:text-[#57534E] lg:text-[15px]">
              Sign in
            </Link>
            <Link href="/auth/signup" className={JOIN_CLS}>
              Join free
            </Link>
          </div>
        )}
      </div>

      {/* ── Mobile icons row (notifications + menu) ─────── */}
      <div className="flex items-center gap-1 sm:hidden">
        {isLoggedIn && userId && (
          <NotificationBell userId={userId} initialUnreadCount={unreadNotifications} />
        )}
        <button
          type="button"
          className="h-10 px-1 text-[15px] text-foreground"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="mobile-menu"
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>

      {/* ── Mobile drawer (R11 NavMobile): big ruled rows, actions pinned at the foot ── */}
      {open && (
        <>
          {/* Explicit height: the header's backdrop-filter makes it the containing
              block for fixed children, so inset-0 would stop at the header. */}
          <div className="fixed inset-x-0 top-[52px] z-40 h-[100dvh] bg-black/40 sm:hidden" onClick={() => setOpen(false)} />
          <div
            id="mobile-menu"
            className="fixed inset-x-0 top-[52px] z-50 flex max-h-[calc(100dvh-52px)] flex-col overflow-y-auto border-b border-border bg-background sm:hidden"
          >
            <nav aria-label="Primary">
              {links.map((l) => {
                const active = isActivePath(pathname, l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={active ? "page" : undefined}
                    className="flex items-center justify-between border-b border-border px-4 py-[15px] text-[19px] tracking-[-0.01em] text-foreground"
                  >
                    {l.label}
                    {active && <span aria-hidden className="h-1.5 w-1.5 bg-foreground" />}
                  </Link>
                );
              })}
            </nav>

            {isLoggedIn ? (
              <div className="flex flex-col">
                {username && (
                  <Link href={`/${username}`} className="border-b border-border px-4 py-3 text-[15px] text-[#57534E]">
                    Profile
                  </Link>
                )}
                <Link href="/studio" className="border-b border-border px-4 py-3 text-[15px] text-[#57534E]">
                  {workspaceLabel}
                </Link>
                <Link href="/boards" className="border-b border-border px-4 py-3 text-[15px] text-[#57534E]">
                  Boards
                </Link>
                <Link href="/messages" className="flex items-center gap-2 border-b border-border px-4 py-3 text-[15px] text-[#57534E]">
                  Messages
                  {unreadCount > 0 && <span className="h-1.5 w-1.5 bg-brand" />}
                </Link>
                <form action={signOut} className="px-4 py-3">
                  <button type="submit" className="text-[15px] text-[#57534E]">
                    Sign out
                  </button>
                </form>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 border-t border-border bg-background p-4">
                <Link
                  href="/auth/login"
                  className="flex h-11 items-center justify-center border border-border-mid bg-white text-[15px] text-foreground"
                >
                  Sign in
                </Link>
                <Link href="/auth/signup" className={`${JOIN_CLS} h-11 text-[15px]`}>
                  Join free
                </Link>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
