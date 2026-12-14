import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getUpdateById } from "@/lib/feed";
import { PostViewer } from "@/components/projects/PostViewer";
interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const update = await getUpdateById(id);
  if (!update) return { title: "Update not found" };
  const name = update.artist_full_name ?? update.artist_username;
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
  const url = `${base}/updates/${id}`;

  const title = `${name} — Studio Update`;
  const shareTitle = `${title} | Patronage`;
  const rawCaption = update.caption?.trim();
  const description = rawCaption
    ? rawCaption.length > 155
      ? rawCaption.slice(0, 152) + "…"
      : rawCaption
    : `Studio update from ${name} on Patronage.`;

  // The update's own image is the preview. Where an update has none (text,
  // audio, embed), the root opengraph-image card is inherited rather than
  // shipping a link with no picture at all.
  const ogImages = update.image_url
    ? [{ url: update.image_url, alt: rawCaption ?? `Studio update by ${name}` }]
    : [];

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: shareTitle,
      description,
      url,
      type: "article",
      siteName: "Patronage",
      locale: "en_NZ",
      ...(ogImages.length > 0 && { images: ogImages }),
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      ...(update.image_url && { images: [update.image_url] }),
    },
  };
}

export default async function UpdatePage({ params }: Props) {
  const { id } = await params;
  const update = await getUpdateById(id);
  if (!update) notFound();
  return (
    <div className="mx-auto max-w-[1600px] px-6 pb-16 pt-5 sm:px-12">
      <PostViewer update={update} />
    </div>
  );
}