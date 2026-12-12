import { DeadEnd } from "@/components/layout/DeadEnd";

export default function ProfileNotFound() {
  return (
    <DeadEnd
      label="Profile unavailable"
      title="This artist profile is no longer available"
      body="The page you’re looking for may have moved or the artist may have closed their account. Browse the directory to discover other artists."
      actions={[
        { label: "Browse artists", href: "/artists" },
        { label: "Back to home", href: "/" },
      ]}
    />
  );
}