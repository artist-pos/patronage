import { DeadEnd } from "@/components/layout/DeadEnd";

export default function NotFound() {
  return (
    <DeadEnd
      label="Page not found"
      title="We couldn’t find that page"
      body="The link may be out of date or the page may have moved. Try one of these instead."
      actions={[
        { label: "Back to home", href: "/" },
        { label: "Opportunities", href: "/opportunities" },
        { label: "Artists", href: "/artists" },
      ]}
    />
  );
}