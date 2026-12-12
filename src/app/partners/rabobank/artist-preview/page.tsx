// TEMPORARY local design preview with a sample invite, no database: do not commit.
import { notFound } from "next/navigation";
import { Landing } from "../artists/[token]/Landing";
import { EMPTY_PROFILE } from "@/lib/rabobank/artist-profile";
import { rowToQuote } from "@/lib/rabobank/quote";
import type { ArtistInvite } from "@/lib/rabobank/invites";

const invite: ArtistInvite = {
  id: "preview", token: "preview-token-preview-token-preview-token-x", first_name: "Aroha", full_name: "Aroha Test",
  email: null, instagram_handle: "aroha.paints", channel: "instagram",
  why_paragraph: "Sample paragraph: why I'd love you to respond to this commission, written for this artist.",
  featured_image_url: "http://localhost:3000/images/hero-blur-2.webp", featured_title: "Sample title", featured_caption: "Oil on linen, 2025", featured_source_url: "https://example.com/work-one",
  featured_image_2_url: "http://localhost:3000/rabobank-pilot/room.webp", featured_title_2: "Second sample", featured_caption_2: "Acrylic on board, 2024", featured_source_url_2: null, site_url: "https://example.com",
  artist_id: null, invited_at: null, opened_at: null, opened_source: null, opens_email: 0, opens_instagram: 0, opens_other: 0,
  last_activity_at: null, part_one_submitted_at: null, part_two_submitted_at: null, declined_at: null, decline_suggestion: null,
  admin_notes: null, created_at: new Date().toISOString(),
};

export default function ArtistPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
      <Landing
        token={invite.token}
        invite={invite}
        deadlineAt="2026-11-06T10:59:00.000Z"
        open={{ partOneOpen: true, partTwoOpen: true }}
        quote={{ draft: rowToQuote(null), status: "none", unsubmitted: false, savedAt: null }}
        profile={{ draft: { ...EMPTY_PROFILE, name: "Aroha Test" }, works: [], state: null, exists: false }}
        takes={[
          "Sample thought one: the table matters as much as the wall, because people sit facing this work for an hour at a time.",
          "Sample thought two: something that rewards a second look across a long meeting will do more than something that announces itself.",
          "Sample thought three: the region is in the room already, in the people. The work does not need to show kiwifruit to belong here.",
        ]}
        hasDirection
        preview
      />
  );
}
