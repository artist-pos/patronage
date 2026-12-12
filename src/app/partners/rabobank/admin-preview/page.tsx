// TEMPORARY local design preview with sample data — do not commit.
import { notFound } from "next/navigation";
import RabobankAdminLayout from "../../../admin/rabobank/layout";
import { Dashboard } from "../../../admin/rabobank/Dashboard";

const iso = (daysFromNow: number, h = 0) => new Date(Date.now() + daysFromNow * 864e5 + h * 36e5).toISOString();

const sample = {
  settings: {
    survey_open_at: iso(-4),
    survey_close_at: iso(9),
    shortlist_open_at: iso(14),
    shortlist_close_at: iso(24),
    collect_first_name: "optional" as const,
    survey_intro: null,
    shortlist_intro: null,
    comment_summary: null,
    show_raw_comments_to_client: false,
    names_deleted_at: null,
    artist_deadline_at: iso(13),
    selection_closed_at: null,
    framer_quote_1800x900: 650,
    framer_quote_1600x800: 590,
    staff_see_quotes: false,
  },
  tokens: [
    { id: "t1", type: "survey", label: "Te Puke team", created_at: iso(-5), expires_at: null, revoked: false },
    { id: "t2", type: "client", label: "Mark", created_at: iso(-3), expires_at: null, revoked: false },
    { id: "t3", type: "survey", label: "Test link", created_at: iso(-6), expires_at: null, revoked: true },
  ],
  rows: [
    { id: "r1", first_name: "Aroha", created_at: iso(-1), completion_seconds: 312, art_relation: "Art matters to me — I seek it out", art_relation_note: null,
      story_together: "A grower came in after the 2010 Psa outbreak expecting to lose the orchard. We sat at the table for three hours and worked out a plan.",
      story_place: "The Kaituna River mouth at dawn.", story_cooperation: "When the cyclone hit, packhouses shared staff so nobody's fruit was left.",
      room_uses: ["Client meetings and presentations", "Community or grower events", "Staff gatherings and team events"],
      room_wants: ["Gives people something to talk about", "Makes the room feel distinctly Te Puke", "Reflects the people, work and relationships that shape this region"],
      feels_wrong: "Anything with a giant kiwifruit on it.", memorable_artwork: null, local_artist: null },
    { id: "r2", first_name: null, created_at: iso(-2), completion_seconds: 188, art_relation: "I don’t really notice it", art_relation_note: "Never really thought about it",
      story_together: null, story_place: "Papamoa Hills.", story_cooperation: null, room_uses: ["Staff gatherings and team events", "Training and workshops"],
      room_wants: ["Makes the room feel welcoming", "Makes the room feel distinctly Te Puke"],
      feels_wrong: "Corporate logos.", memorable_artwork: null, local_artist: "A potter at the Saturday market" },
    { id: "r3", first_name: "Sam", created_at: iso(-2, -5), completion_seconds: 455, art_relation: "I enjoy it, but don’t know much about it", art_relation_note: null,
      story_together: null, story_place: null, story_cooperation: null, room_uses: ["I haven’t seen the space in use"],
      room_wants: ["Offers a fresh perspective on something familiar", "Gives people something to talk about", "Makes the room feel distinctly Te Puke"],
      feels_wrong: null, memorable_artwork: "A huge tapestry at Te Papa.", local_artist: null },
  ],
};

export default function AdminPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto max-w-[1600px] px-6 py-12">
      <RabobankAdminLayout>
        <Dashboard {...sample} />
      </RabobankAdminLayout>
    </div>
  );
}
