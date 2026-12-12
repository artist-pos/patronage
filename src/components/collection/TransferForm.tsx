"use client";

import { useMemo, useState, useTransition } from "react";
import { initiateResale } from "@/app/dashboard/collection/[id]/transfer/actions";
import Link from "next/link";
import { calculateResaleFees, formatCents } from "@/lib/commerce-fee";
import { BOX, BOX_H2, BTN2, FL, FLD } from "./board-styles";

interface Props {
  membershipId: string;
  workTitle: string;
  artistName: string;
  cancelHref: string;
}

export function TransferForm({ membershipId, workTitle, artistName, cancelHref }: Props) {
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [salePriceText, setSalePriceText] = useState("");
  const [currency] = useState("NZD");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const fees = useMemo(() => {
    const value = parseFloat(salePriceText);
    if (!Number.isFinite(value) || value <= 0) return null;
    return calculateResaleFees(Math.round(value * 100));
  }, [salePriceText]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const salePriceMajor = parseFloat(salePriceText);
    if (!Number.isFinite(salePriceMajor) || salePriceMajor <= 0) {
      setError("Enter a sale price greater than zero.");
      return;
    }
    if (!confirm(
      `Send ${buyerEmail} a Stripe checkout link for ${workTitle}? They'll be charged ${
        fees ? formatCents(fees.buyerPaidTotalCents) : "—"
      }.`,
    )) {
      return;
    }
    startTransition(async () => {
      const result = await initiateResale({
        membershipId,
        buyerEmail,
        buyerName,
        salePriceMajor,
        currency,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.checkoutUrl) {
        // Forward the seller to the hosted Stripe Checkout. They share the
        // resulting URL with the buyer (or initiate the payment themselves
        // when buyer is in person).
        window.location.href = result.checkoutUrl;
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className={BOX}>
        <h2 className={BOX_H2}>Buyer</h2>
        <label className="mb-3.5 block">
          <span className={FL}>Buyer email</span>
          <input
            type="email"
            value={buyerEmail}
            onChange={(e) => setBuyerEmail(e.target.value)}
            required
            placeholder="buyer@example.com"
            className={FLD}
          />
        </label>
        <label className="block">
          <span className={FL}>Buyer name (optional)</span>
          <input type="text" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className={FLD} />
        </label>
      </div>

      <div className={BOX}>
        <h2 className={BOX_H2}>Sale price</h2>
        <label className="block">
          <span className={FL}>Sale price · {currency}</span>
          <input
            type="text"
            value={salePriceText}
            onChange={(e) => setSalePriceText(e.target.value.replace(/[^\d.]/g, ""))}
            placeholder="3500"
            inputMode="decimal"
            className={FLD}
          />
        </label>

        {fees && (
          <>
            <dl className="mt-[18px] grid grid-cols-[1fr_auto] gap-y-2 text-sm leading-5">
              <dt>Sale price</dt><dd className="text-right">{formatCents(fees.salePriceCents)}</dd>
              <dt className="text-[color:var(--ink3)]">Patronage commission (10%)</dt>
              <dd className="text-right text-[color:var(--ink3)]">− {formatCents(fees.patronageCommissionCents)}</dd>
              <dt className="text-[color:var(--ink3)]">Artist royalty (5%), held for {artistName}</dt>
              <dd className="text-right text-[color:var(--ink3)]">− {formatCents(fees.artistRoyaltyCents)}</dd>
              <dt className="border-t border-foreground pt-2.5 text-base">You receive</dt>
              <dd className="border-t border-foreground pt-2.5 text-right text-base">{formatCents(fees.sellerReceivesCents)}</dd>
            </dl>
            <dl className="mt-[18px] grid grid-cols-[1fr_auto] gap-y-2 border-t border-[#E7E5E4] pt-3 text-sm leading-5">
              <dt className="text-[color:var(--ink3)]">Processing fee (2.9% + 30c), added for the buyer</dt>
              <dd className="text-right text-[color:var(--ink3)]">{formatCents(fees.stripeFeeCents)}</dd>
              <dt>Buyer pays</dt><dd className="text-right">{formatCents(fees.buyerPaidTotalCents)}</dd>
            </dl>
          </>
        )}
      </div>

      {error && (
        <p className="border-l-2 border-[#B42318] bg-[#FDF3F2] px-3.5 py-2.5 text-sm text-[#B42318]">{error}</p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <Link href={cancelHref} className={BTN2}>Cancel</Link>
        <button type="submit" disabled={isPending} className="btn btn-primary disabled:opacity-60">
          {isPending ? "Creating Stripe link…" : "Continue to Stripe"}
        </button>
      </div>
    </form>
  );
}