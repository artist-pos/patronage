import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { isAdmin } from "@/lib/admin";
import { getDelivery, getDeliveryForArtist, workQrUrl } from "@/lib/rabobank/delivery";

/** The QR code for the back of the work: it opens the work's page, with its process thread. */
export async function GET(req: NextRequest) {
  const { user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  const d = id && (await isAdmin()) ? await getDelivery(id) : await getDeliveryForArtist(user.id);
  if (!d?.ledger_id) return NextResponse.json({ error: "Not submitted yet." }, { status: 404 });

  const png = await QRCode.toBuffer(workQrUrl(d.ledger_id), { type: "png", width: 1200, margin: 4, errorCorrectionLevel: "H" });
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="patronage-${d.ledger_id}-qr.png"`,
      "Cache-Control": "private, no-store",
    },
  });
}
