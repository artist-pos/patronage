import Link from "next/link";
import { formatCents } from "@/lib/commerce-fee";
import { PaymentsSection } from "@/components/studio/PaymentsSection";

export interface EarningsViewProps {
  userId: string;
  stripeConnectStatus: string | null;
  gstRegistered: boolean;
  gstNumber: string | null;
  primarySales: { id: string; artwork_id: string; buyer_name?: string | null; sale_price_cents: number; patronage_commission_cents: number; currency: string; status: string; artist_payout_status: string | null; paid_at: string | null; created_at: string }[];
  royaltyHolds: { id: string; artwork_id: string; amount_cents: number; currency: string; status: string; created_at: string }[];
  supportPayments: { id: string; amount_cents: number; patronage_commission_cents: number; currency: string; tier_type: string; status: string; supporter_name: string | null; supporter_email: string | null; started_at: string | null; created_at: string }[];
  artworkTitles: Record<string, string>;
  /** PTRN record numbers, keyed by artwork id. */
  artworkLedgerIds?: Record<string, string>;
  view?: "overview" | "ledger";
  totalEarningsCents: number;
  pendingPayoutCents: number;
  recurringMonthlyNetCents: number;
  recurringCount: number;
}

/** The Earnings and payouts board. Data comes from the page (or the dev preview). */
export function EarningsView(props: EarningsViewProps) {
  const {
    userId, stripeConnectStatus, gstRegistered, gstNumber, primarySales, royaltyHolds, supportPayments,
    artworkTitles, totalEarningsCents, pendingPayoutCents, recurringMonthlyNetCents, recurringCount,
    artworkLedgerIds = {}, view = "overview",
  } = props;
  const connectEnabled = stripeConnectStatus === "enabled";
  const artworkLabel = (id: string) => artworkTitles[id] ?? "Untitled";
  const connectPending = !connectEnabled && stripeConnectStatus != null;

  const SH = "mb-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]";
  const TH = "hidden gap-4 border-b border-border pb-2 text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)] sm:grid";
  const ROW = "grid grid-cols-1 gap-1 border-b border-[#EFEEEC] py-3 text-[14px] sm:gap-4";
  const tone = (kind: "ok" | "wait" | "off") =>
    kind === "ok" ? "text-[color:var(--brand)]" : kind === "wait" ? "text-[#a45a06]" : "text-[color:var(--fg-subtle)]";

  const empty = (title: string, body: string, href: string, label: string) => (
    <div className="flex flex-wrap items-center justify-between gap-4 border border-border bg-white p-[18px] text-[14px] text-[color:var(--ink3)]">
      <span>
        <span className="block text-[15px] text-foreground">{title}</span>
        {body}
      </span>
      <Link href={href} className="inline-flex h-9 items-center border border-[#D6D3D1] bg-white px-3 text-[14px] text-[color:var(--ink2)] hover:border-foreground hover:text-foreground">
        {label}
      </Link>
    </div>
  );

  return (
    <div>
      <div className="mb-6">
        <p className="text-[13px] text-[color:var(--ink3)]">Selling</p>
        <h2 className="mt-0.5 text-[28px] font-normal leading-[34px] tracking-[-0.01em]">Earnings and payouts</h2>
      </div>

      <nav aria-label="Earnings" className="-mt-2 mb-6 flex gap-6 border-b border-border">
        {([["overview", "Overview", "/studio/earnings"], ["ledger", "Ledger", "/studio/earnings?view=ledger"]] as const).map(([v, l, href]) => (
          <Link
            key={v}
            href={href}
            aria-current={view === v ? "page" : undefined}
            className={`-mb-px flex h-11 items-center border-b-2 text-[14px] ${view === v ? "border-foreground text-foreground" : "border-transparent text-[color:var(--ink3)] hover:text-foreground"}`}
          >
            {l}
          </Link>
        ))}
      </nav>

      {view === "ledger" ? (
        <LedgerTable
          primarySales={primarySales}
          royaltyHolds={royaltyHolds}
          supportPayments={supportPayments}
          artworkLabel={artworkLabel}
          artworkLedgerIds={artworkLedgerIds}
        />
      ) : (

      <div className="grid grid-cols-1 items-start gap-12 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {!connectEnabled && (
            <div className={`mb-3.5 border px-[26px] py-6 ${connectPending ? "border-[#a45a06] bg-[#FBF4EA]" : "border-foreground bg-white"}`}>
              <div className="grid grid-cols-1 items-end gap-x-7 gap-y-3.5 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">
                    {connectPending ? (
                      <><span className="mr-2 inline-block h-2 w-2 bg-[#a45a06] align-[1px]" />Nearly there</>
                    ) : (
                      "Before anyone can pay you"
                    )}
                  </p>
                  <p className="my-1.5 text-[26px] leading-8 tracking-[-0.02em] sm:text-[30px] sm:leading-9">
                    {connectPending ? "Finish setting up payouts" : "Connect your Stripe"}
                  </p>
                  <p className="max-w-[560px] text-[14px] leading-5 text-[color:var(--ink3)]">
                    {connectPending
                      ? "Your Stripe account is set up but not fully verified yet. Complete onboarding to turn on automatic payouts."
                      : "Connect your Stripe account once and all payouts (work sales, support, resale royalties) deposit automatically. Your banking details are held by Stripe, not Patronage."}
                  </p>
                </div>
                <Link href="/studio/connect" className="btn btn-primary h-10 shrink-0 px-4">
                  {connectPending ? "Complete Stripe onboarding" : "Connect Stripe"}
                </Link>
              </div>
            </div>
          )}

          <div className="mt-[22px] grid grid-cols-1 border-y border-border sm:grid-cols-3">
            {[
              { l: "Total earned (NZD)", v: formatCents(totalEarningsCents, "NZD"), n: "Only you see this" },
              { l: "Pending payout", v: pendingPayoutCents > 0 ? formatCents(pendingPayoutCents, "NZD") : "—", n: "Awaiting transfer" },
              ...(recurringMonthlyNetCents > 0
                ? [{ l: "Monthly support", v: formatCents(recurringMonthlyNetCents, "NZD"), n: `${recurringCount} active supporter${recurringCount !== 1 ? "s" : ""}` }]
                : []),
            ].map((f, i) => (
              <div key={f.l} className={`py-[18px] pr-5 ${i > 0 ? "border-t border-border sm:border-l sm:border-t-0 sm:pl-5" : ""}`}>
                <p className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">{f.l}</p>
                <b className="block text-[30px] font-normal leading-9 tracking-[-0.02em]">{f.v}</b>
                <p className="mt-0.5 text-[13px] text-[color:var(--ink3)]">{f.n}</p>
              </div>
            ))}
          </div>

          <section className="mt-[34px]">
            <h3 className={SH}>Sales</h3>
            {primarySales.length === 0 ? (
              empty("No sales yet", "When a collector buys one of your works, it appears here with its payout.", "/studio/works/new?mode=list", "List a work for sale")
            ) : (
              <div>
                <div className={`${TH} grid-cols-[1fr_auto_auto_auto]`}>
                  <span>Work</span><span className="text-right">Sale price</span><span className="text-right">Your take (90%)</span><span className="text-right">Payout</span>
                </div>
                {primarySales.map((r) => {
                  const net = r.sale_price_cents - r.patronage_commission_cents;
                  const [label, kind] =
                    r.status === "reverted" ? ["Reverted", "off"] as const
                    : r.artist_payout_status === "paid" ? ["Paid", "ok"] as const
                    : r.status === "paid" ? ["Pending", "wait"] as const
                    : ["—", "off"] as const;
                  return (
                    <div key={r.id} className={`${ROW} sm:grid-cols-[1fr_auto_auto_auto]`}>
                      <div>
                        <p>{artworkLabel(r.artwork_id)}</p>
                        <p className="text-[13px] text-[color:var(--ink3)]">{r.paid_at?.slice(0, 10) ?? r.created_at.slice(0, 10)}</p>
                      </div>
                      <div className="tabular-nums text-[color:var(--ink3)] sm:text-right">{formatCents(r.sale_price_cents, r.currency)}</div>
                      <div className="tabular-nums sm:text-right">{r.status === "reverted" ? "—" : formatCents(net, r.currency)}</div>
                      <div className={`text-[13px] sm:text-right ${tone(kind)}`}>{label}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {royaltyHolds.length > 0 && (
            <section className="mt-[34px]">
              <h3 className={SH}>Resale royalties</h3>
              <div className={`${TH} grid-cols-[1fr_auto_auto]`}>
                <span>Work</span><span className="text-right">Royalty (5%)</span><span className="text-right">Status</span>
              </div>
              {royaltyHolds.map((r) => {
                const [label, kind] =
                  r.status === "paid" ? ["Paid", "ok"] as const
                  : r.status === "refunded_to_seller" ? ["Expired", "off"] as const
                  : ["Held", "wait"] as const;
                return (
                  <div key={r.id} className={`${ROW} sm:grid-cols-[1fr_auto_auto]`}>
                    <div>
                      <p>{artworkLabel(r.artwork_id)}</p>
                      <p className="text-[13px] text-[color:var(--ink3)]">Resale · {r.created_at.slice(0, 10)}</p>
                    </div>
                    <div className="tabular-nums sm:text-right">{formatCents(r.amount_cents, r.currency)}</div>
                    <div className={`text-[13px] sm:text-right ${tone(kind)}`}>{label}</div>
                  </div>
                );
              })}
            </section>
          )}

          <section className="mt-[34px]">
            <h3 className={SH}>Support</h3>
            {supportPayments.length === 0 ? (
              empty("No support payments yet", "Set up support tiers so patrons can back your practice. One-off and monthly payments appear here.", "/studio/support", "Set up support tiers")
            ) : (
              <div>
                <div className={`${TH} grid-cols-[1fr_auto_auto_auto]`}>
                  <span>Supporter</span><span className="text-right">Type</span><span className="text-right">Net (90%)</span><span className="text-right">Status</span>
                </div>
                {supportPayments.map((r) => {
                  const [label, kind] =
                    r.status === "active" ? ["Active", "ok"] as const
                    : r.status === "one_off_paid" ? ["Paid", "ok"] as const
                    : r.status === "canceled" ? ["Cancelled", "off"] as const
                    : [r.status, "off"] as const;
                  return (
                    <div key={r.id} className={`${ROW} sm:grid-cols-[1fr_auto_auto_auto]`}>
                      <div>
                        <p>{r.supporter_name ?? r.supporter_email}</p>
                        <p className="text-[13px] text-[color:var(--ink3)]">{r.started_at?.slice(0, 10) ?? r.created_at.slice(0, 10)}</p>
                      </div>
                      <div className="text-[13px] text-[color:var(--ink3)] sm:text-right">{r.tier_type === "one_off" ? "One-off" : "Monthly"}</div>
                      <div className="tabular-nums sm:text-right">{formatCents(r.amount_cents - r.patronage_commission_cents, r.currency)}</div>
                      <div className={`text-[13px] sm:text-right ${tone(kind)}`}>{label}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside>
          {connectEnabled && (
            <div className="mb-[34px] border-t border-foreground pt-3.5">
              <h3 className={SH}>Your Stripe</h3>
              <p className="text-[15px]"><span className="mr-2 inline-block h-2 w-2 bg-[color:var(--brand)] align-[1px]" />Stripe connected</p>
              <p className="mb-3 mt-1 text-[13px] leading-[19px] text-[color:var(--ink3)]">Payouts deposit automatically after each sale.</p>
              <Link href="/studio/connect" className="inline-flex h-[34px] items-center border border-[#D6D3D1] bg-white px-3 text-[14px] text-[color:var(--ink2)] hover:border-foreground hover:text-foreground">
                Manage Stripe
              </Link>
            </div>
          )}
          <div className="mb-[34px] border-t border-foreground pt-3.5">
            <h3 className={SH}>How splits work</h3>
            {[
              ["Work sales", "90% to you", "10% to Patronage"],
              ["Support and subscriptions", "90% to you", "10% to Patronage"],
              ["Resales of your work", "5% royalty to you", null],
            ].map(([a, b, c], i, all) => (
              <div key={a} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3.5 gap-y-0.5 py-3 text-[14px] ${i < all.length - 1 ? "border-b border-[#EFEEEC]" : ""}`}>
                <span>{a}</span><span>{b}</span>
                {c && <span className="col-span-2 text-[12px] text-[color:var(--ink3)]">{c}</span>}
              </div>
            ))}
          </div>
          <div className="mb-[34px] border-t border-foreground pt-3.5">
            <PaymentsSection
              profileId={userId}
              initialGstRegistered={gstRegistered}
              initialGstNumber={gstNumber}
            />
          </div>
          <div className="border-t border-border pt-3.5">
            <h3 className={SH}>Support tiers</h3>
            <Link href="/studio/support" className="text-[14px] underline underline-offset-[3px]">Edit support tiers</Link>
          </div>
        </aside>
      </div>
      )}
    </div>
  );
}

interface LedgerRow {
  key: string;
  date: string;
  type: string;
  item: string;
  from: string;
  gross: number | null;
  fee: number | null;
  net: number;
  currency: string;
  payout: string;
}

/** Every sale, royalty and support payment in one dated list, for the artist's accounts. */
function LedgerTable({
  primarySales, royaltyHolds, supportPayments, artworkLabel, artworkLedgerIds,
}: Pick<EarningsViewProps, "primarySales" | "royaltyHolds" | "supportPayments"> & {
  artworkLabel: (id: string) => string;
  artworkLedgerIds: Record<string, string>;
}) {
  const item = (id: string) => [artworkLabel(id), artworkLedgerIds[id]].filter(Boolean).join(" · ");
  const rows: LedgerRow[] = [
    ...primarySales
      .filter((r) => r.status !== "pending")
      .map((r) => ({
        key: `s${r.id}`,
        date: (r.paid_at ?? r.created_at).slice(0, 10),
        type: r.status === "reverted" ? "Sale · reverted" : "Sale",
        item: item(r.artwork_id),
        from: r.buyer_name ?? "A collector",
        gross: r.sale_price_cents,
        fee: r.patronage_commission_cents,
        net: r.status === "reverted" ? 0 : r.sale_price_cents - r.patronage_commission_cents,
        currency: r.currency,
        payout: r.status === "reverted" ? "—" : r.artist_payout_status === "paid" ? "Paid" : "Pending",
      })),
    ...royaltyHolds.map((r) => ({
      key: `r${r.id}`,
      date: r.created_at.slice(0, 10),
      type: "Resale royalty",
      item: item(r.artwork_id),
      from: "A collector",
      gross: null,
      fee: null,
      net: r.amount_cents,
      currency: r.currency,
      payout: r.status === "paid" ? "Paid" : r.status === "refunded_to_seller" ? "Expired" : "Held",
    })),
    ...supportPayments
      .filter((r) => r.status === "active" || r.status === "one_off_paid" || r.status === "past_due" || r.status === "canceled")
      .map((r) => ({
        key: `p${r.id}`,
        date: (r.started_at ?? r.created_at).slice(0, 10),
        type: r.tier_type === "one_off" ? "Support · one-off" : "Support · monthly",
        item: "Support",
        from: r.supporter_name ?? "A private supporter",
        gross: r.amount_cents,
        fee: r.patronage_commission_cents,
        net: r.amount_cents - r.patronage_commission_cents,
        currency: r.currency,
        payout: r.status === "canceled" ? "Cancelled" : "Paid",
      })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const dollars = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2));
  const csv = [
    ["Date", "Type", "Item", "From", "Currency", "Gross", "Patronage fee", "Net to you", "Payout"],
    ...rows.map((r) => [r.date, r.type, r.item, r.from, r.currency, dollars(r.gross), r.fee == null ? "" : `-${dollars(r.fee)}`, dollars(r.net), r.payout]),
  ].map((line) => line.map(csvCell).join(",")).join("\n");
  const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric" });

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">Ledger · only you</h3>
        {rows.length > 0 && (
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
            download="patronage-ledger.csv"
            className="inline-flex h-9 items-center border border-[#D6D3D1] bg-white px-3 text-[14px] text-[color:var(--ink2)] hover:border-foreground hover:text-foreground"
          >
            Export CSV for your accountant
          </a>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="border border-border bg-white p-[18px] text-[14px] text-[color:var(--ink3)]">No transactions yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)]">
                <th className="py-2 pr-4 font-normal">Date</th>
                <th className="py-2 pr-4 font-normal">Type</th>
                <th className="py-2 pr-4 font-normal">Item</th>
                <th className="py-2 pr-4 font-normal">From</th>
                <th className="py-2 pr-4 text-right font-normal">Gross</th>
                <th className="py-2 pr-4 text-right font-normal">Patronage fee</th>
                <th className="py-2 pr-4 text-right font-normal">Net to you</th>
                <th className="py-2 font-normal">Payout</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-b border-[#EFEEEC]">
                  <td className="whitespace-nowrap py-3 pr-4 text-[color:var(--ink3)]">{fmtDate(r.date)}</td>
                  <td className="py-3 pr-4">{r.type}</td>
                  <td className="py-3 pr-4">{r.item}</td>
                  <td className="py-3 pr-4 text-[color:var(--ink2)]">{r.from}</td>
                  <td className="py-3 pr-4 text-right tabular-nums text-[color:var(--ink3)]">{r.gross == null ? "—" : formatCents(r.gross, r.currency)}</td>
                  <td className="py-3 pr-4 text-right tabular-nums text-[color:var(--ink3)]">{r.fee == null ? "—" : `−${formatCents(r.fee, r.currency)}`}</td>
                  <td className="py-3 pr-4 text-right tabular-nums">{formatCents(r.net, r.currency)}</td>
                  <td className={`py-3 text-[13px] ${r.payout === "Paid" ? "text-[color:var(--brand)]" : r.payout === "Pending" || r.payout === "Held" ? "text-[#a45a06]" : "text-[color:var(--ink3)]"}`}>{r.payout}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
