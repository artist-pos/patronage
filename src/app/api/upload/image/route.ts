import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processImage } from "@/lib/image-processing";
import { canActForProfile } from "@/lib/auth/guards";
import { checkRateLimit } from "@/lib/rate-limit";

const MAX_BYTES = 25 * 1024 * 1024;

/**
 * Where uploads may go. The route writes with the service role, so it must
 * decide the bucket and the path itself rather than trust the form.
 * - "owned": the path must start with a profile the caller may act for
 *   (their own, or an organisation they belong to). Overwriting is allowed
 *   only inside that folder.
 * - "server": the caller's path is ignored; the server picks a fresh one.
 */
const BUCKETS: Record<string, "owned" | "server"> = {
  portfolio: "owned",
  "activation-images": "server",
  "opportunity-images": "server",
};

const SAFE_PATH = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,250}$/;

function cleanPath(p: string | null): string | null {
  if (!p || !SAFE_PATH.test(p) || p.includes("..") || p.includes("//")) return null;
  return p;
}

function bounded(raw: FormDataEntryValue | null, min: number, max: number, fallback: number | undefined) {
  if (raw == null) return fallback;
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "That image is too large (25 MB at most)." }, { status: 413 });
  }
  if (!(await checkRateLimit(`upload:${user.id}`, 120, 3600))) {
    return NextResponse.json({ error: "Too many uploads. Try again in a while." }, { status: 429 });
  }

  const form = await req.formData();
  const file = form.get("file") as File | null;
  const bucket = String(form.get("bucket") ?? "");
  const mode = BUCKETS[bucket];
  if (!file || !mode) {
    return NextResponse.json({ error: "Missing file, or that place isn't allowed." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "That image is too large (25 MB at most)." }, { status: 413 });
  }

  let path: string | null;
  let thumbPath: string | null;
  let upsert = form.get("upsert") === "true";

  if (mode === "server") {
    const id = randomUUID();
    path = `${user.id}/${id}.webp`;
    thumbPath = `${user.id}/${id}-thumb.webp`;
    upsert = false;
  } else {
    path = cleanPath(form.get("path") as string | null);
    thumbPath = cleanPath(form.get("thumbPath") as string | null);
    if (!path) return NextResponse.json({ error: "Invalid path." }, { status: 400 });
    const owner = path.split("/")[0];
    if (thumbPath && thumbPath.split("/")[0] !== owner) {
      return NextResponse.json({ error: "Invalid path." }, { status: 400 });
    }
    if (!(await canActForProfile(user.id, owner))) {
      return NextResponse.json({ error: "You can only upload to your own profile." }, { status: 403 });
    }
  }

  const maxWidth = bounded(form.get("maxWidth"), 64, 4000, undefined);
  const quality = bounded(form.get("quality"), 30, 95, 90) ?? 90;
  const thumb = form.get("thumb") === "true";
  const thumbWidth = bounded(form.get("thumbWidth"), 64, 2000, 800) ?? 800;
  const thumbQuality = bounded(form.get("thumbQuality"), 30, 95, 80) ?? 80;

  const buffer = Buffer.from(await file.arrayBuffer());

  let full, thumbProcessed;
  try {
    [full, thumbProcessed] = await Promise.all([
      processImage(buffer, { maxWidth, quality }),
      thumb ? processImage(buffer, { maxWidth: thumbWidth, quality: thumbQuality }) : Promise.resolve(null),
    ]);
  } catch {
    return NextResponse.json({ error: "That file couldn't be read as an image." }, { status: 415 });
  }

  const admin = createAdminClient();

  // Upload paths are timestamped, so an object at a given path never changes
  // content. Supabase defaults to max-age=3600, which makes the browser
  // re-validate every feed tile an hour after it was first seen — a year is the
  // honest lifetime. Callers that pass `upsert` overwrite in place, so those
  // keep the short default.
  const cacheControl = upsert ? "3600" : "31536000";

  const uploadPromises: Promise<{ error: { message: string } | null }>[] = [
    admin.storage.from(bucket).upload(path, full.data, { contentType: "image/webp", cacheControl, upsert }).then(r => r),
  ];
  if (thumbProcessed && thumbPath) {
    uploadPromises.push(
      admin.storage.from(bucket).upload(thumbPath, thumbProcessed.data, { contentType: "image/webp", cacheControl, upsert }).then(r => r)
    );
  }

  const [fullResult, thumbResult] = await Promise.all(uploadPromises);
  if (fullResult.error) {
    console.error("[upload/image]", fullResult.error.message);
    return NextResponse.json({ error: "Upload failed. Try again." }, { status: 500 });
  }

  const url = admin.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const thumbUrl =
    thumbResult && !thumbResult.error && thumbPath
      ? admin.storage.from(bucket).getPublicUrl(thumbPath).data.publicUrl
      : undefined;

  return NextResponse.json({ url, thumbUrl, width: full.width, height: full.height });
}
