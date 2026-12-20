import { redirect } from "next/navigation";

// One country so far.
export default function PublicArtIndex() {
  redirect("/public-art/new-zealand");
}
