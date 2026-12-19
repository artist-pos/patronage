import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/onboarding/role", "/onboarding", "/profile/edit", "/admin"];

/**
 * Supabase session refresh + route guards.
 *
 * Session refresh — REQUIRED for the cookie-based SSR auth setup.
 * Server Components cannot write cookies, so they can't persist a refreshed
 * access token. Without refreshing here, once the access token expires (~1h)
 * every authenticated request has multiple server clients (Header, page, libs)
 * concurrently trying to refresh with the same refresh token. Supabase rotates
 * refresh tokens on use, so all-but-one fail and retry, and nothing can persist
 * the new token — producing multi-second to multi-minute hangs, dead RSC
 * navigations (links that "don't work" until a full page load), and slow
 * authenticated pages (/admin, partner submit, etc.).
 *
 * Running getUser() here refreshes the token exactly once per request and
 * writes the new cookies onto the response, so downstream Server Components see
 * a fresh, valid session and never race on a refresh.
 *
 * Official pattern: https://supabase.com/docs/guides/auth/server-side/nextjs
 */
export async function proxy(request: NextRequest) {
  // Since 2026-12-15 PerplexityBot has loaded /events about 3 times a second
  // without stopping. Turn it away here, before the Supabase auth call and the
  // page render. It may still crawl every other page (robots.ts invites it in
  // for AI search). The Vercel firewall would do this more cheaply, but on our
  // plan its rate limit costs extra.
  if (
    request.nextUrl.pathname === "/events" &&
    request.headers.get("user-agent")?.includes("PerplexityBot")
  ) {
    return new NextResponse(null, {
      status: 429,
      headers: { "Retry-After": "86400", "Cache-Control": "no-store" },
    });
  }

  // Rabobank pilot pages are token-gated and must stay free of sessions,
  // analytics and indexing. They never touch Supabase auth here, and the root
  // layout reads x-rabobank-bare to render without Header, PostHog or Vercel
  // scripts. The admin screens live under /admin/rabobank and are not affected.
  // The exceptions are the admin previews (the survey, and each artist's invite):
  // they render bare too, but have to check who's signed in, so they go through
  // the normal session refresh.
  const bare = request.nextUrl.pathname.startsWith("/partners/rabobank");
  const bareWithSession =
    request.nextUrl.pathname === "/partners/rabobank/preview" ||
    request.nextUrl.pathname.startsWith("/partners/rabobank/preview/");
  const next = () => {
    if (!bare) return NextResponse.next({ request });
    const headers = new Headers(request.headers);
    headers.set("x-rabobank-bare", "1");
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  };
  if (bare && !bareWithSession) return next();

  let supabaseResponse = next();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = next();
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: do not run code between createServerClient and getUser — it
  // refreshes the session and must be the first thing that touches auth.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  // Redirect unauthenticated users away from protected routes
  if (PROTECTED.some((p) => pathname.startsWith(p)) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/auth/login";
    loginUrl.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(loginUrl);
    // Carry any refreshed session cookies onto the redirect response
    supabaseResponse.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  // Redirect authenticated users away from auth pages
  if (pathname.startsWith("/auth/login") || pathname.startsWith("/auth/signup")) {
    if (user) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = "/";
      homeUrl.search = "";
      const redirect = NextResponse.redirect(homeUrl);
      supabaseResponse.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Run on all paths except:
     * - static assets (_next/static, _next/image, favicon, fonts, images)
     * - the Stripe webhook + cron routes (authenticated by signature/secret,
     *   never by user cookies — no session to refresh, and we must not touch
     *   the raw webhook request)
     * - the Culture Mode prototype's static files (public/culture-mode)
     */
    "/((?!_next/static|_next/image|favicon.ico|api/stripe/webhook|api/cron|culture-mode/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?|ttf|txt|xml)$).*)",
  ],
};
