import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pgrstTerm } from "@/lib/pgrst";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const q = pgrstTerm(req.nextUrl.searchParams.get("q") ?? "");
  if (!q || q.length < 2) {
    return NextResponse.json({ artists: [] });
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, full_name, avatar_url")
    .eq("is_active", true)
    .in("role", ["artist", "owner"])
    .eq("is_minor", false)
    .or(`full_name.ilike.%${q}%,username.ilike.%${q}%`)
    .order("full_name")
    .limit(10);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ artists: data ?? [] });
}
