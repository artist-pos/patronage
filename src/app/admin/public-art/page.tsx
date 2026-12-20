export const dynamic = "force-dynamic";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkPath } from "@/lib/public-art";
import { acceptSuggestion, closeSuggestion } from "./actions";

export const metadata = { title: "Public art suggestions" };

type Row = {
  id: string; kind: string; artwork_id: string | null; title: string | null; artist: string | null; type_slug: string | null; year: number | null;
  materials: string | null; lat: number | null; lng: number | null; address: string | null; details: string | null; source_url: string | null;
  photo_path: string | null; photo_licence_given: boolean; submitter_name: string | null; submitter_email: string | null; wants_patron: boolean;
  status: string; created_at: string; reviewed_at: string | null;
};
type Work = {
  id: string; title: string | null; title_display: string; type_slug: string; year_start: number | null; materials: string | null; lat: number | null; lng: number | null;
  public_artwork_artists: { name_as_credited: string; position: number }[];
};

const KIND: Record<string, string> = { new: "New work", correction: "Edit", "own-work": "Artist’s own work" };

export default async function PublicArtSuggestionsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error: flash } = await searchParams;
  const db = createAdminClient();
  const [{ data: open, error }, { data: recent }] = await Promise.all([
    db.from("public_art_suggestions").select("*").eq("status", "new").order("created_at", { ascending: true }).limit(100),
    db.from("public_art_suggestions").select("id, kind, title, status, reviewed_at, artwork_id").neq("status", "new").order("reviewed_at", { ascending: false }).limit(20),
  ]);
  const rows = (open ?? []) as Row[];
  const workIds = [...new Set(rows.map((r) => r.artwork_id).filter((x): x is string => !!x))];
  const { data: workRows } = workIds.length
    ? await db.from("public_artworks").select("id, title, title_display, type_slug, year_start, materials, lat, lng, public_artwork_artists(name_as_credited, position)").in("id", workIds)
    : { data: [] };
  const works = new Map(((workRows ?? []) as unknown as Work[]).map((w) => [w.id, w]));
  const paths = new Map(await Promise.all(workIds.map(async (id) => [id, await getWorkPath({ id })] as const)));
  const photos = new Map(
    await Promise.all(
      rows.filter((r) => r.photo_path).map(async (r) => {
        const { data } = await db.storage.from("public-art-suggestions").createSignedUrl(r.photo_path!, 3600);
        return [r.id, data?.signedUrl ?? null] as const;
      }),
    ),
  );

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Public art suggestions</h1>
      {flash && <p className="border border-[color:var(--urgent)] bg-[color:var(--urgent-bg)] px-3 py-2 text-sm">{flash}</p>}
      {error ? (
        <p className="text-sm text-muted-foreground">Couldn&rsquo;t load suggestions. Run migrations 240 to 242 in the Supabase SQL Editor first.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing waiting.</p>
      ) : (
        <div className="divide-y divide-border border border-border">
          {rows.map((r) => {
            const w = r.artwork_id ? works.get(r.artwork_id) : null;
            const current = w
              ? {
                  title: w.title ?? "", artist: [...w.public_artwork_artists].sort((a, b) => a.position - b.position).map((a) => a.name_as_credited).join(", "),
                  type: w.type_slug, year: w.year_start?.toString() ?? "", materials: w.materials ?? "",
                  location: w.lat != null ? `${w.lat.toFixed(5)}, ${w.lng!.toFixed(5)}` : "",
                }
              : null;
            const suggested: [string, string, string | null][] = [
              ["title", "Title", r.title],
              ["artist", "Artist", r.artist],
              ["type", "Type", r.type_slug],
              ["year", "Year", r.year?.toString() ?? null],
              ["materials", "Materials", r.materials],
              ["location", "Location", r.lat != null ? `${r.lat.toFixed(5)}, ${r.lng!.toFixed(5)}` : null],
            ];
            const photoUrl = photos.get(r.id);
            return (
              <div key={r.id} className="grid gap-5 p-4 md:grid-cols-[minmax(0,1fr)_220px]">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="pill pill-subdued">{KIND[r.kind] ?? r.kind}</span>
                    {w ? (
                      <Link href={paths.get(w.id) ?? "#"} target="_blank" className="text-sm font-medium underline underline-offset-2">{w.title_display}</Link>
                    ) : (
                      <span className="text-sm font-medium">{r.title ?? "Untitled"}</span>
                    )}
                    <span className="font-mono text-[11px] text-muted-foreground">{new Date(r.created_at).toLocaleString("en-NZ")}</span>
                  </div>

                  <form action={acceptSuggestion} className="space-y-3">
                    <input type="hidden" name="id" value={r.id} />
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-[11px] uppercase tracking-widest text-muted-foreground">
                          <th className="w-8 py-1" />
                          <th className="w-24 py-1">Field</th>
                          {current && <th className="py-1">Now</th>}
                          <th className="py-1">Suggested</th>
                        </tr>
                      </thead>
                      <tbody>
                        {suggested.filter(([, , v]) => v != null && v !== "").map(([key, label, v]) => (
                          <tr key={key} className="border-t border-border align-top">
                            <td className="py-1.5">{current && <input type="checkbox" name="apply" value={key} defaultChecked aria-label={`Apply ${label}`} />}</td>
                            <td className="py-1.5 text-muted-foreground">{label}</td>
                            {current && <td className="py-1.5 text-muted-foreground">{current[key as keyof typeof current] || "—"}</td>}
                            <td className="py-1.5">
                              {v}
                              {key === "location" && r.lat != null && (
                                <a href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=18/${r.lat}/${r.lng}`} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs underline underline-offset-2">map</a>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {r.address && <p className="text-sm"><span className="text-muted-foreground">Address:</span> {r.address}</p>}
                    {r.details && <p className="whitespace-pre-wrap text-sm"><span className="text-muted-foreground">Note:</span> {r.details}</p>}
                    {r.source_url && <a href={r.source_url} target="_blank" rel="noopener noreferrer nofollow" className="block break-all text-xs underline underline-offset-2">{r.source_url}</a>}
                    <p className="text-xs text-muted-foreground">
                      {[r.submitter_name, r.submitter_email].filter(Boolean).join(" · ") || "Anonymous"}
                      {r.wants_patron && <span className="ml-2 font-medium text-foreground">Wants to join as a patron</span>}
                    </p>
                    {!r.artwork_id && r.lat == null && <p className="text-xs text-[color:var(--urgent)]">No pin: find the spot from the address before accepting.</p>}
                    <div className="flex flex-wrap items-center gap-3">
                      {photoUrl && r.photo_licence_given && (
                        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="photo" value="1" defaultChecked /> Publish the photo</label>
                      )}
                      <button type="submit" className="btn btn-brand btn-sm">Accept</button>
                    </div>
                  </form>
                  <div className="flex gap-2">
                    <form action={closeSuggestion}><input type="hidden" name="id" value={r.id} /><button type="submit" className="btn btn-outline btn-sm">Dismiss</button></form>
                    <form action={closeSuggestion}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="duplicate" /><button type="submit" className="btn btn-ghost btn-sm">Duplicate</button></form>
                  </div>
                </div>
                <div>
                  {photoUrl ? (
                    <a href={photoUrl} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrl} alt="Suggested photo" className="w-full border border-border" />
                    </a>
                  ) : (
                    <p className="text-xs text-muted-foreground">No photo</p>
                  )}
                  {photoUrl && <p className="mt-1 text-xs text-muted-foreground">Credit: {r.submitter_name ?? "none"}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(recent ?? []).length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-widest text-stone-400">Recently reviewed</h2>
          <div className="divide-y divide-border border border-border text-sm">
            {(recent ?? []).map((r) => (
              <div key={r.id} className="flex justify-between gap-3 px-4 py-2">
                <span>{KIND[r.kind] ?? r.kind}{r.title ? ` · ${r.title}` : ""}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{r.status} · {r.reviewed_at ? new Date(r.reviewed_at).toLocaleDateString("en-NZ") : ""}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
