// TEMPORARY local preview of the staff shortlist with live artists: do not commit.
import { notFound } from "next/navigation";
import { getArtistCards, getArtistResponses, DEFAULT_SHORTLIST_INTRO } from "@/lib/rabobank/shortlist";
import { StaffShortlist } from "../shortlist/[token]/StaffShortlist";

export const dynamic = "force-dynamic";

export default async function StaffPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const artists = await getArtistCards({ includeHidden: false });
  // A sample note on the first artist so the "From Blake" panel shows.
  const sample = artists.map((a, i) =>
    i === 0 && !a.curator_note
      ? { ...a, curator_note: "Sample note: what drew me to this artist, and what I think they could bring to the wall. Two or three sentences in my own words." }
      : a
  );
  const responses = await getArtistResponses(artists);
  return <StaffShortlist artists={sample} responses={responses} token="preview" nameMode="required" intro={DEFAULT_SHORTLIST_INTRO} closes="Friday 13 November, 5pm" />;
}
