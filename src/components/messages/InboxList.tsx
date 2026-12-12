import Link from "next/link";
import type { getConversations } from "@/lib/messages";

type Conversation = Awaited<ReturnType<typeof getConversations>>[number];

interface Props {
  conversations: Conversation[];
  activeId?: string;
}

function shortTime(iso: string): string {
  const d = new Date(iso);
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h`;
  if (mins < 10080) return d.toLocaleDateString("en-NZ", { weekday: "short" });
  return d.toLocaleDateString("en-NZ", { day: "numeric", month: "short" });
}

/** The inbox column of the Messages board: one row per conversation. */
export function InboxList({ conversations, activeId }: Props) {
  if (conversations.length === 0) {
    return (
      <p className="px-5 py-6 text-[14px] leading-[21px] text-[color:var(--ink3)]">
        No messages yet. Visit an artist profile to start a conversation.
      </p>
    );
  }
  return (
    <ul>
      {conversations.map((c) => {
        const name = c.other_full_name ?? c.other_username;
        const active = c.id === activeId;
        // The open conversation is marked read on load, after this list was fetched.
        const unread = c.unread_count > 0 && !active;
        return (
          <li key={c.id}>
            <Link
              href={`/messages/${c.id}`}
              aria-current={active ? "page" : undefined}
              className={`grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#EFEEEC] px-4 py-3.5 transition-colors ${
                active ? "bg-[#F0EEEA]" : "hover:bg-[color:var(--hover)]"
              }`}
            >
              <span className="flex h-10 w-10 items-center justify-center overflow-hidden bg-[color:var(--well)] text-[13px] uppercase text-[color:var(--fg-muted)]">
                {c.other_avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.other_avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  c.other_username.slice(0, 1)
                )}
              </span>
              <span className="min-w-0">
                <span className={`block truncate text-[15px] leading-5 ${unread ? "font-medium" : ""}`}>{name}</span>
                <span className="block truncate text-[13px] leading-[18px] text-[color:var(--ink3)]">
                  {c.source_work_caption ? (
                    <>
                      <span className="text-[color:var(--ink2)]">Enquiry:</span> {c.source_work_caption}
                    </>
                  ) : (
                    c.last_message ?? ""
                  )}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1.5 self-start pt-0.5 text-[12px] text-[color:var(--ink3)]">
                {c.last_message_at && shortTime(c.last_message_at)}
                {unread && <span className="h-2 w-2 rounded-full bg-[color:var(--brand)]" aria-label="Unread" />}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
