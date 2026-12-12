import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Toaster } from "sonner";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { VerifyEmailBanner } from "@/components/auth/VerifyEmailBanner";
import { Footer } from "@/components/layout/Footer";
import { MobileTabBarServer } from "@/components/layout/MobileTabBarServer";
import { PostHogProvider } from "@/components/PostHogProvider";
import { OnboardingGate } from "@/components/onboarding/OnboardingGate";
import { ViewAsBar } from "@/components/layout/ViewAsBar";
import { getEffectiveRole } from "@/lib/view-as";
import { headers } from "next/headers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const TITLE = "Patronage | Professional Infrastructure for Artists";
const DESCRIPTION =
  "A free e-portfolio and opportunity directory for NZ and Australian artists. Manage your CV, portfolio, and discover grants, jobs, and residencies in one place.";

export const metadata: Metadata = {
  // iOS Safari wraps anything that looks like a phone number, date or address
  // in a link before React hydrates, which trips hydration error #418 (217 of
  // ~250 PostHog hits were Mobile Safari). Opportunity cards are full of dates.
  formatDetection: { telephone: false, date: false, email: false, address: false },
  title: {
    default: TITLE,
    template: "%s | Patronage",
  },
  description: DESCRIPTION,
  keywords: [
    "art grants NZ",
    "art grants New Zealand",
    "art grants Australia",
    "arts funding New Zealand",
    "arts funding Australia",
    "artist grants",
    "residencies New Zealand",
    "open calls artists",
    "arts council grants",
    "Creative NZ grants",
    "Australia Council grants",
    "artist portfolio",
    "artist CV",
    "artist directory New Zealand",
  ],
  verification: { google: "b1uNttMPg-mggBe-7YRYuCrdH_qyy0fWGTdCQX3fY30" },
  metadataBase: new URL("https://patronage.nz"),
  manifest: "/manifest.json",
  // Apple standalone (Add to Home Screen). Renders:
  //   <meta name="apple-mobile-web-app-capable" content="yes">
  //   <meta name="apple-mobile-web-app-status-bar-style" content="default">
  //   <meta name="apple-mobile-web-app-title" content="Patronage">
  appleWebApp: {
    capable: true,
    title: "Patronage",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    siteName: "Patronage",
    type: "website",
    locale: "en_NZ",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  // Required for env(safe-area-inset-*) to resolve on iPhone — without it the
  // mobile tab bar's safe-area padding computes to 0 and icons sit in the
  // curved corner / home-indicator zone.
  viewportFit: "cover",
};

const siteSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://patronage.nz/#organization",
      name: "Patronage",
      url: "https://patronage.nz",
      logo: {
        "@type": "ImageObject",
        url: "https://patronage.nz/Favicon_Bleed_512.png",
      },
      description:
        "Free professional infrastructure for NZ and Australian artists: portfolio, CV, and opportunity directory.",
      sameAs: ["https://www.instagram.com/patronage.nz/"],
    },
    {
      "@type": "WebSite",
      "@id": "https://patronage.nz/#website",
      name: "Patronage",
      url: "https://patronage.nz",
      publisher: { "@id": "https://patronage.nz/#organization" },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate:
            "https://patronage.nz/opportunities?q={search_term_string}",
        },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default async function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  // Token-gated pilot pages render bare: no session lookup, Header, PostHog,
  // Vercel Analytics or Speed Insights. See proxy.ts.
  if ((await headers()).get("x-rabobank-bare") === "1") {
    return (
      <html lang="en-NZ">
        <body className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-screen`}>
          <main>{children}</main>
        </body>
      </html>
    );
  }

  const { actualRole, isViewingAs, viewAsRole } = await getEffectiveRole();

  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteSchema) }}
        />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-screen flex flex-col`}>
        <PostHogProvider>
          {(actualRole === "owner" || actualRole === "admin") && <ViewAsBar currentViewAs={isViewingAs ? viewAsRole : null} />}
          <Header />
          <VerifyEmailBanner />
          <main className="flex-1">{children}</main>
          <Footer />
          <MobileTabBarServer />
          {modal}
          <OnboardingGate />
          <Toaster
            position="bottom-center"
            toastOptions={{
              // Redesign toast: ink bar, white text, square; Undo as an underlined action.
              classNames: {
                toast: "!rounded-none !border-0 !bg-foreground !text-white !shadow-none !text-sm",
                description: "!text-white/70",
                actionButton: "!rounded-none !bg-transparent !text-white !underline !underline-offset-[3px]",
                cancelButton: "!rounded-none !bg-transparent !text-white/70",
              },
            }}
          />
        </PostHogProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
