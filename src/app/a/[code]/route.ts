import { NextResponse, type NextRequest } from "next/server";
import { getWorkPath } from "@/lib/public-art";

/** Short links for plaques and print: /a/<short code> → the work's current address. */
// public: plaque short link: redirects to a public work page
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const n = /^\d{1,12}$/.test(code) ? Number(code) : NaN;
  const path = Number.isFinite(n) ? await getWorkPath({ code: n }) : null;
  if (!path) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(new URL(path, req.url), 308);
}
