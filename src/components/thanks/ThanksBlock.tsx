import { getOwnThanks, getPublicThanks, type ThanksTarget } from "@/lib/thanks";
import { ThanksSection } from "@/components/thanks/ThanksSection";

/** Loads and shows the Thanks on a work or thread. The artist also gets the editor. */
export async function ThanksBlock({
  target,
  isOwner,
  highlightId,
  className,
  inline,
}: {
  target: ThanksTarget;
  isOwner: boolean;
  highlightId?: string | null;
  className?: string;
  /** One line of names: see ThanksSection. */
  inline?: boolean;
}) {
  const [items, own] = await Promise.all([getPublicThanks(target), isOwner ? getOwnThanks(target) : Promise.resolve(null)]);
  return <ThanksSection target={target} items={items} own={own} highlightId={highlightId} className={className} inline={inline} />;
}
