import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getProfileById } from "@/lib/profiles";
import { getUnreadCount } from "@/lib/messages";
import { getUnreadNotificationCount } from "@/lib/notifications";
import { NavBar } from "./NavBar";
import { HeaderNav } from "./HeaderNav";
import { SearchCommand } from "@/components/search/SearchCommand";

// public: signing out only ends the caller's own session.
async function signOut() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function Header() {
  // Request-deduped auth — Header, MobileTabBarServer, and the page share one
  // auth.getUser() network round-trip per request instead of 3-4.
  const { user } = await getServerUser();

  const [profile, unreadCount, unreadNotifications] = await Promise.all([
    user ? getProfileById(user.id) : Promise.resolve(null),
    user ? getUnreadCount() : Promise.resolve(0),
    user ? getUnreadNotificationCount(user.id) : Promise.resolve(0),
  ]);

  return (
    <header className="border-b border-border sticky top-0 z-40 bg-background/95 backdrop-blur-lg">
      <div className="relative max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 h-[52px] sm:h-[60px] flex items-stretch gap-3 sm:gap-6 lg:gap-9">

        {/* ── Logo ── */}
        <Link href="/" className="flex items-center gap-2 shrink-0 text-[16px] font-medium tracking-[-0.01em]">
          <Image src="/Favicon_Bleed_512.png" alt="Patronage" width={22} height={22} />
          <span className="hidden sm:inline">Patronage</span>
        </Link>

        {/* ── Primary nav (desktop, left-aligned mono, role-aware) ── */}
        <HeaderNav role={profile?.role ?? null} isLoggedIn={!!user} />

        {/* ── Search — in the row, pushed right beside the account links. With
               five primary destinations a dead-centre search collides with
               the nav at common laptop widths. ── */}
        <div className="flex min-w-0 flex-1 items-center justify-end">
          <div className="flex w-full items-center sm:max-w-[200px] lg:max-w-[280px] xl:max-w-[340px]">
            <SearchCommand />
          </div>
        </div>

        {/* ── Account + mobile hamburger ── */}
        <div className="flex shrink-0 items-center">
          <NavBar
            isLoggedIn={!!user}
            username={profile?.username ?? null}
            userId={user?.id ?? null}
            unreadCount={unreadCount}
            unreadNotifications={unreadNotifications}
            signOut={signOut}
            role={profile?.role ?? null}
          />
        </div>

      </div>
    </header>
  );
}
