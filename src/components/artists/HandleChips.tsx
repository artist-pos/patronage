import type { ProfileWithImage } from "@/types/database";

// Bare signups: handles only, never fake directory entries.
export function HandleChips({ artists }: { artists: Pick<ProfileWithImage, "id" | "username">[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {artists.map((artist) => (
        <a
          key={artist.id}
          href={`/${artist.username}`}
          className="inline-flex h-8 items-center border border-border-mid bg-white px-3 text-[13px] text-ink2 transition-colors hover:border-foreground hover:text-foreground"
        >
          @{artist.username}
        </a>
      ))}
    </div>
  );
}
