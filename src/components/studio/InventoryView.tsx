import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatPrice } from "@/lib/format-price";

interface Row {
  id: string;
  url: string | null;
  thumb_url: string | null;
  title: string | null;
  caption: string | null;
  year: number | null;
  medium: string | null;
  dimensions: string | null;
  ledger_id: string | null;
  location_text: string | null;
  is_available: boolean;
  hide_price: boolean;
  is_poa: boolean;
  price_cents: number | null;
  price_currency: "NZD" | "AUD" | null;
  current_owner_id: string;
}

interface Props {
  supabase: SupabaseClient;
  userId: string;
  /** Selected location, or "" for all. */
  loc: string;
}

const NOT_SET = "Not set";

/** Every work the artist has made, as a stock list: record number, where it is, status and price. */
export async function InventoryView({ supabase, userId, loc }: Props) {
  const { data } = await supabase
    .from("artworks")
    .select("id, url, thumb_url, title, caption, year, medium, dimensions, ledger_id, location_text, is_available, hide_price, is_poa, price_cents, price_currency, current_owner_id")
    .eq("creator_id", userId)
    .neq("source", "holder_uploaded")
    .is("parent_artwork_id", null)
    .order("position", { ascending: true });
  const all = (data ?? []) as Row[];

  const status = (r: Row) => (r.current_owner_id !== userId ? "Sold" : r.is_available ? "For sale" : "In studio");
  const place = (r: Row) => r.location_text?.trim() || NOT_SET;

  const locCounts = new Map<string, number>();
  for (const r of all) locCounts.set(place(r), (locCounts.get(place(r)) ?? 0) + 1);
  const locs = [...locCounts.entries()].sort((a, b) => (a[0] === NOT_SET ? 1 : b[0] === NOT_SET ? -1 : b[1] - a[1]));
  const rows = loc ? all.filter((r) => place(r) === loc) : all;

  const stats = [
    { l: "Works", v: all.length },
    { l: "In studio", v: all.filter((r) => status(r) === "In studio").length },
    { l: "For sale", v: all.filter((r) => status(r) === "For sale").length },
    { l: "Sold", v: all.filter((r) => status(r) === "Sold").length },
  ];

  const price = (r: Row) => (r.hide_price ? "Hidden" : formatPrice(r.price_cents, r.price_currency ?? "NZD", r.is_poa) ?? "—");
  const name = (r: Row) => r.title?.trim() || r.caption?.trim() || "Untitled";
  const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const csv = [
    ["No.", "Title", "Year", "Medium", "Size", "Location", "Status", "Price"],
    ...rows.map((r) => [r.ledger_id ?? "", name(r), r.year ? String(r.year) : "", r.medium ?? "", r.dimensions ?? "", place(r), status(r), price(r)]),
  ].map((l) => l.map(csvCell).join(",")).join("\n");

  const chip = (value: string, label: string, n: number) => {
    const on = loc === value;
    return (
      <Link
        key={label}
        href={value ? `/studio/works?view=inventory&loc=${encodeURIComponent(value)}` : "/studio/works?view=inventory"}
        scroll={false}
        aria-current={on ? "true" : undefined}
        className={`inline-flex h-8 items-center gap-1.5 border px-3 text-[13px] ${on ? "border-foreground bg-foreground text-background" : "border-[#D6D3D1] bg-white hover:border-foreground"}`}
      >
        {label} <i className="not-italic opacity-60">{n}</i>
      </Link>
    );
  };

  return (
    <div>
      <p className="mb-4 text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">Inventory · only you see this view and these figures</p>

      <div className="mb-6 grid grid-cols-2 border-y border-border sm:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.l} className={`py-3.5 pr-4 ${i > 0 ? "sm:border-l sm:border-border sm:pl-4" : ""}`}>
            <b className="block text-[26px] font-normal leading-8">{s.v}</b>
            <span className="text-[13px] text-[color:var(--ink3)]">{s.l}</span>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12px] text-[color:var(--ink3)]">Location</span>
          {chip("", "All", all.length)}
          {locs.map(([l, n]) => chip(l, l, n))}
        </div>
        {rows.length > 0 && (
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
            download="patronage-inventory.csv"
            className="inline-flex h-8 items-center border border-[#D6D3D1] bg-white px-3 text-[13px] text-[color:var(--ink2)] hover:border-foreground hover:text-foreground"
          >
            Export CSV
          </a>
        )}
      </div>

      {all.length === 0 ? (
        <div className="flex items-center justify-between gap-6 border border-dashed border-[#C9C4BE] px-5 py-4 text-[14px]">
          <span>Nothing in your inventory yet.</span>
          <Link href="/studio/works/new" className="btn btn-primary">Add a work</Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)]">
                <th className="w-[52px] py-2" />
                <th className="py-2 pr-4 font-normal">No.</th>
                <th className="py-2 pr-4 font-normal">Title</th>
                <th className="py-2 pr-4 font-normal">Year</th>
                <th className="py-2 pr-4 font-normal">Medium · size</th>
                <th className="py-2 pr-4 font-normal">Location</th>
                <th className="py-2 pr-4 font-normal">Status</th>
                <th className="py-2 text-right font-normal">Price</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = status(r);
                return (
                  <tr key={r.id} className="border-b border-[#EFEEEC] align-middle">
                    <td className="py-2 pr-3">
                      <Link href={`/studio/works/${r.id}`} className="block h-10 w-10 overflow-hidden bg-[#F0EEEA]">
                        {(r.thumb_url || r.url) && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.thumb_url || r.url || ""} alt="" className="h-full w-full object-cover" />
                        )}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4 text-[12px] tabular-nums text-[color:var(--ink3)]">{r.ledger_id ?? "—"}</td>
                    <td className="py-2 pr-4">
                      <Link href={`/studio/works/${r.id}`} className="hover:underline">{name(r)}</Link>
                    </td>
                    <td className="py-2 pr-4 text-[color:var(--ink3)]">{r.year ?? "—"}</td>
                    <td className="py-2 pr-4 text-[13px] text-[color:var(--ink2)]">{[r.medium, r.dimensions].filter(Boolean).join(" · ") || "—"}</td>
                    <td className={`py-2 pr-4 text-[13px] ${place(r) === NOT_SET ? "text-[#A8A29E]" : ""}`}>{place(r)}</td>
                    <td className="py-2 pr-4">
                      <span className={`inline-flex h-[22px] items-center border px-2 text-[12px] ${st === "Sold" ? "border-[color:var(--brand)] text-[color:var(--brand)]" : st === "For sale" ? "border-foreground" : "border-[#D6D3D1] text-[#44403C]"}`}>{st}</span>
                    </td>
                    <td className="py-2 text-right tabular-nums">{price(r)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
