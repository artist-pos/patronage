import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getConversations } from "@/lib/messages";
import { InboxList } from "@/components/messages/InboxList";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const conversations = await getConversations();

  return (
    <div className="mx-auto max-w-[1600px] px-4 pb-14 sm:px-6 lg:px-12">
      <div className="flex items-baseline gap-3.5 pb-2 pt-6">
        <h1 className="text-[32px] font-normal leading-[38px] tracking-[-0.025em] sm:text-[40px] sm:leading-[44px]">Messages</h1>
        <span className="text-[13px] text-[color:var(--ink3)]">
          {conversations.length} conversation{conversations.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="border border-border bg-white lg:h-[calc(100svh-220px)] lg:min-h-[560px] lg:overflow-auto lg:border-r-0">
          <InboxList conversations={conversations} />
        </aside>
        <div className="hidden items-center justify-center border border-border bg-[color:var(--background)] text-[14px] text-[color:var(--ink3)] lg:flex">
          {conversations.length > 0 ? "Choose a conversation." : null}
        </div>
      </div>
    </div>
  );
}
