import type { Metadata } from "next";

// Not launched: no links point here, and search engines are asked not to index it until it is.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function PublicArtLayout({ children }: { children: React.ReactNode }) {
  return children;
}
