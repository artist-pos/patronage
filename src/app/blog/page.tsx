import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { BlogMasonry } from "@/components/blog/BlogMasonry";
import { stripBodyHtml } from "@/lib/blog-text";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Insights, news, and stories from the Patronage team, connecting artists with opportunity in Aotearoa and beyond.",
  alternates: { canonical: "https://patronage.nz/blog" },
};

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString("en-NZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Excerpt + read time are derived from the body (no dedicated columns).
// Category comes from blog_posts.category (migration 169), falling back to
// the derived label (featured artist → Feature, otherwise Essay) when unset.

function readTime(text: string): string {
  const mins = Math.max(1, Math.round(text.split(" ").length / 200));
  return `${mins} min read`;
}

export default async function BlogPage() {
  const supabase = await createClient();
  const { data: posts } = await supabase
    .from("blog_posts")
    .select("id, title, slug, image_url, body, category, published_at, created_at, featured_profile_id")
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false });

  const shaped = (posts ?? []).map((post) => {
    const category: string =
      post.category ??
      (post.featured_profile_id || /^feature\b/i.test(post.title) ? "feature" : "essay");
    const text = stripBodyHtml(post.body);
    return {
      post,
      category,
      text,
      excerpt: text.length > 220 ? text.slice(0, 217) + "…" : text,
      author: category === "feature" ? "Patronage Editorial" : "Blake Aitken",
      when: formatDate(post.published_at ?? post.created_at),
    };
  });
  const [lead, ...rest] = shaped;

  const byline = (s: (typeof shaped)[number]) => (
    <div className="mt-4 flex items-center gap-2 text-[13px] text-[color:var(--ink3)]">
      <i className="block h-[18px] w-[18px] shrink-0 bg-[color:var(--ink2)]" aria-hidden />
      <b className="font-normal text-foreground">{s.author}</b>
      <span>· {readTime(s.text)} · {s.when}</span>
    </div>
  );
  const cat = "text-[11px] uppercase leading-[14px] tracking-[0.14em] text-[color:var(--brand)]";

  return (
    <div className="mx-auto max-w-[1280px] px-5 pb-[120px] pt-12 sm:px-12 sm:pt-16">
      <h1 className="text-[40px] font-normal leading-[44px] tracking-[-0.025em] sm:text-[56px] sm:leading-[60px]">Blog</h1>
      <p className="mt-2.5 text-[17px] leading-[26px] text-[color:var(--fg-muted)]">
        Insights, news, and stories from the Patronage team.
      </p>

      {!lead ? (
        <p className="mt-10 text-[color:var(--ink3)]">No posts yet. Check back soon.</p>
      ) : (
        <>
          <Link
            href={`/blog/${lead.post.slug}`}
            className="group mt-9 grid grid-cols-1 items-center gap-8 border-b border-foreground pb-11 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-12"
          >
            <div className="flex max-h-[560px] items-center justify-center overflow-hidden bg-[color:var(--well)] md:h-[560px]">
              {lead.post.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={lead.post.image_url} alt="" className="block max-h-full max-w-full" />
              ) : (
                <div className="aspect-video w-full" />
              )}
            </div>
            <div>
              <span className={cat}>{lead.category}</span>
              <h2 className="mt-3.5 text-[32px] font-normal leading-[38px] tracking-[-0.02em] group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 sm:text-[44px] sm:leading-[50px]">
                {lead.post.title}
              </h2>
              {lead.excerpt && <p className="mt-[18px] line-clamp-4 text-[18px] leading-[28px] text-[color:var(--ink2)]">{lead.excerpt}</p>}
              {byline(lead)}
            </div>
          </Link>

          {rest.length > 0 && (
            <div className="mt-10">
              <BlogMasonry>
                {rest.map((s) => (
                  <Link key={s.post.id} href={`/blog/${s.post.slug}`} className="group block">
                    {/* Covers render at the image's own aspect ratio — never cropped */}
                    {s.post.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.post.image_url} alt="" className="block h-auto w-full" loading="lazy" />
                    ) : (
                      <div className="aspect-video w-full bg-[color:var(--well)]" />
                    )}
                    <span className={`mt-4 block ${cat}`}>{s.category}</span>
                    <h2 className="mt-2.5 text-[20px] font-normal leading-[26px] tracking-[-0.01em] group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                      {s.post.title}
                    </h2>
                    {s.excerpt && <p className="mt-2 line-clamp-2 text-[14.5px] leading-[22px] text-[color:var(--fg-muted)]">{s.excerpt}</p>}
                    {byline(s)}
                  </Link>
                ))}
              </BlogMasonry>
            </div>
          )}
        </>
      )}
    </div>
  );
}
