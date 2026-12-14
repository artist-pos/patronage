import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getUpdateById } from "@/lib/feed";
import { getProfileById } from "@/lib/profiles";
import { PostViewer } from "@/components/projects/PostViewer";
interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const update = await getUpdateById(id);
  if (!update) return { title: "Update not found" };
  const name = update.artist_full_name ?? update.artist_username;
  const author = await getProfileById(update.artist_id);
  if (author?.is_minor) return { title: `${name} — Studio Update`, robots: { index: false, follow: false } };
  const ogImages = update.image_url
    ? [{ url: update.image_url, alt: update.caption ?? name }]
    : [];
  return {
    title: `${name} — Studio Update`,
    description: update.caption ?? `Studio update from ${name} on Patronage.`,
    openGraph: { images: ogImages },
    // Collapse ?from=/?t= variants to one canonical URL (param-less).
    alternates: { canonical: `/projects/${id}` },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { id } = await params;
  const update = await getUpdateById(id);
  if (!update) notFound();

  const name = update.artist_full_name ?? update.artist_username;
  const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
  const pageUrl = `${SITE_URL}/projects/${id}`;
  const profileUrl = `${SITE_URL}/${update.artist_username}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": pageUrl,
        headline: update.caption ?? `Studio update by ${name}`,
        url: pageUrl,
        datePublished: update.created_at,
        author: {
          "@type": "Person",
          "@id": profileUrl,
          name,
          url: profileUrl,
        },
        isPartOf: { "@id": profileUrl },
        ...(update.image_url && { image: update.image_url }),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Artists", item: `${SITE_URL}/artists` },
          { "@type": "ListItem", position: 2, name, item: profileUrl },
          { "@type": "ListItem", position: 3, name: "Studio Update", item: pageUrl },
        ],
      },
    ],
  };

  return (
    <div className="mx-auto max-w-[1600px] px-6 pb-16 pt-5 sm:px-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PostViewer update={update} />
    </div>
  );
}