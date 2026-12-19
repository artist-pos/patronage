import type { NextConfig } from "next";

const supabaseHostname = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : "";

const securityHeaders = [
  { key: "X-Frame-Options",           value: "DENY" },
  { key: "X-Content-Type-Options",    value: "nosniff" },
  { key: "Referrer-Policy",           value: "strict-origin-when-cross-origin" },
  { key: "X-XSS-Protection",          value: "1; mode=block" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

// /embed/* routes are the embeddable iframe surface. Drop X-Frame-Options
// (so any host can frame the page) and use CSP frame-ancestors as a modern
// equivalent. Other security headers stay.
const embedHeaders = [
  { key: "X-Content-Type-Options",    value: "nosniff" },
  { key: "Referrer-Policy",           value: "strict-origin-when-cross-origin" },
  { key: "X-XSS-Protection",          value: "1; mode=block" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Content-Security-Policy",   value: "frame-ancestors *" },
];

const nextConfig: NextConfig = {
  experimental: {
    // Transforms `import { X } from 'lucide-react'` to direct module paths at
    // build time — avoids loading all 1,500+ icons on every cold start.
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  images: {
    // All user-uploaded images are already compressed to WebP by our own
    // pipeline on upload. External scraped images are served as-is — modern
    // browsers handle JPEG/PNG/WebP natively. Disabling Vercel's optimizer
    // eliminates redundant transforms and the associated budget spend.
    unoptimized: true,
  },
  async redirects() {
    return [
      // Legacy/marketing URLs still hit by crawlers and cached links. Redirect
      // to the closest current page instead of falling through to the
      // [username] catch-all (which would render a misleading profile 404).
      { source: "/core-features", destination: "/", permanent: true },
      { source: "/market-opportunity", destination: "/opportunities", permanent: true },
      // /support was renamed /patrons; keeps old links and in-flight Stripe return URLs working.
      { source: "/support", destination: "/patrons", permanent: true },
      { source: "/support/:path*", destination: "/patrons/:path*", permanent: true },
      // The v2 previews became the real pages (Sept 2026); shared preview links land on them.
      { source: "/home-v2", destination: "/", permanent: true },
      { source: "/artists-v2", destination: "/artists", permanent: true },
      { source: "/partners-v2", destination: "/partners", permanent: true },
      { source: "/opportunities-v2", destination: "/opportunities", permanent: true },
      { source: "/feed-v2", destination: "/feed", permanent: true },
      // Explore’s old in-page works tab; For sale now lives at /works (query carried over).
      {
        source: "/feed",
        has: [{ type: "query", key: "tab", value: "works" }],
        destination: "/works",
        permanent: true,
      },
      // Unified workspace (Oct 2026 — Phase 12 UX overhaul)
      { source: "/partner/dashboard", destination: "/studio", permanent: true },
      { source: "/settings", destination: "/studio/account", permanent: true },
      // Studio renames (Oct 2026 — Phase 1 UX overhaul)
      { source: "/studio/campaigns", destination: "/studio/qr-codes", permanent: true },
      { source: "/studio/campaigns/:path*", destination: "/studio/qr-codes/:path*", permanent: true },
      { source: "/studio/rooms", destination: "/studio/exhibitions", permanent: true },
      { source: "/studio/artworks/:path*", destination: "/studio/works/:path*", permanent: true },
    ];
  },
  async headers() {
    return [
      // Negative-lookahead matcher so /embed routes don't inherit
      // X-Frame-Options: DENY from the catch-all.
      {
        source: "/((?!embed/|culture-mode/).*)",
        headers: securityHeaders,
      },
      {
        source: "/embed/:path*",
        headers: embedHeaders,
      },
      // The Culture Mode prototype (public/culture-mode, framed by /partners/apple):
      // only our own pages may frame it, and it stays out of search.
      {
        source: "/culture-mode/:path*",
        headers: [
          ...securityHeaders.filter((h) => h.key !== "X-Frame-Options"),
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      // Token-gated pilot pages and their admin screens stay out of search.
      {
        source: "/partners/rabobank/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/admin/rabobank/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
