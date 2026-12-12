import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getMessages, getConversations } from "@/lib/messages";
import { InboxList } from "@/components/messages/InboxList";
import { markConversationRead } from "@/app/messages/actions";
import { ChatWindow } from "@/components/messages/ChatWindow";
import { TransferWorkButton } from "@/components/messages/TransferWorkButton";
import type { Artwork } from "@/types/database";

interface Props {
  params: Promise<{ conversationId: string }>;
}

export default async function ChatPage({ params }: Props) {
  const { conversationId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  // Verify the user is a participant (RLS will return null if not)
  const { data: conv } = await supabase
    .from("conversations")
    .select("id, participant_a, participant_b, source_work_id")
    .eq("id", conversationId)
    .maybeSingle();

  if (!conv) notFound();

  const otherId =
    conv.participant_a === user.id ? conv.participant_b : conv.participant_a;

  const [otherProfile, viewerProfile, messages, conversations] = await Promise.all([
    supabase
      .from("profiles")
      .select("username, full_name, avatar_url, role")
      .eq("id", otherId)
      .maybeSingle()
      .then((r) => r.data),
    supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle()
      .then((r) => r.data),
    getMessages(conversationId),
    getConversations(),
  ]);

  // Mark existing messages as read on load
  await markConversationRead(conversationId);

  const otherName = otherProfile?.full_name ?? otherProfile?.username ?? "Unknown";

  const viewerIsArtist =
    viewerProfile?.role === "artist" || viewerProfile?.role === "owner";

  // If viewer is artist, fetch their available works for transfer
  let artistAvailableWorks: Artwork[] = [];
  if (viewerIsArtist) {
    const { data } = await supabase
      .from("artworks")
      .select("*")
      .eq("creator_id", user.id)
      .eq("is_available", true)
      .order("position", { ascending: true });
    artistAvailableWorks = (data ?? []) as Artwork[];
  }

  // Fetch source artwork if this thread was started via an enquiry
  let sourceWork: { id: string; url: string; caption: string | null; price_cents: number | null; is_poa: boolean; price_currency: string | null } | null = null;
  if (conv.source_work_id) {
    const { data: sw } = await supabase
      .from("artworks")
      .select("id, url, caption, price_cents, is_poa, price_currency")
      .eq("id", conv.source_work_id)
      .maybeSingle();
    sourceWork = sw ?? null;
  }

  // Build workMap for any transfer_request or transfer_accepted messages
  const workIds = messages
    .filter((m) => m.work_id)
    .map((m) => m.work_id as string);

  let workMap: Record<string, Artwork> = {};
  if (workIds.length > 0) {
    const { data: works } = await supabase
      .from("artworks")
      .select("*")
      .in("id", workIds);
    for (const w of works ?? []) {
      workMap[w.id] = w as Artwork;
    }
  }

  return (
    <div className="mx-auto max-w-[1600px] px-4 pb-6 sm:px-6 lg:px-12">
      <div className="flex items-baseline gap-3.5 pb-2 pt-6 max-lg:hidden">
        <h1 className="text-[40px] font-normal leading-[44px] tracking-[-0.025em]">Messages</h1>
        <span className="text-[13px] text-[color:var(--ink3)]">
          {conversations.length} conversation{conversations.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div className="grid grid-cols-1 lg:mt-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="hidden border border-border bg-white lg:block lg:h-[calc(100svh-220px)] lg:min-h-[560px] lg:overflow-auto lg:border-r-0">
          <InboxList conversations={conversations} activeId={conversationId} />
        </aside>
        <main className="flex h-[calc(100svh-120px)] min-w-0 flex-col border border-border bg-[color:var(--background)] lg:h-[calc(100svh-220px)] lg:min-h-[560px]">
          <div className="flex shrink-0 items-center gap-3 border-b border-border bg-white px-4 py-3.5 sm:px-5">
            <Link href="/messages" className="text-[13px] text-[color:var(--ink3)] hover:text-foreground lg:hidden" aria-label="All messages">
              ←
            </Link>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden bg-[color:var(--well)] text-[13px] uppercase text-[color:var(--fg-muted)]">
              {otherProfile?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={otherProfile.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                otherName.slice(0, 1)
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] leading-5">{otherName}</span>
              {otherProfile?.username && (
                <Link href={`/${otherProfile.username}`} className="block text-[12px] leading-4 text-[color:var(--ink3)] hover:text-foreground">
                  View profile
                </Link>
              )}
            </span>
            {viewerIsArtist && artistAvailableWorks.length > 0 && (
              <TransferWorkButton
                conversationId={conversationId}
                artistAvailableWorks={artistAvailableWorks}
              />
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-4 pt-4 sm:px-5">
            <ChatWindow
              conversationId={conversationId}
              currentUserId={user.id}
              initialMessages={messages}
              otherName={otherName}
              workMap={workMap}
              sourceWork={sourceWork}
              otherUserId={otherId}
            />
          </div>
        </main>
      </div>
    </div>
  );
}