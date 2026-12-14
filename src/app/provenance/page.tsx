import type { Metadata } from "next";
import { ProvenanceLookup } from "./ProvenanceLookup";

export const metadata: Metadata = {
  title: "Check a record",
  description: "Check a Patronage record by scanning the QR code on its certificate or entering the record ID.",
  alternates: { canonical: "/provenance" },
};

const LAB = "text-[11px] uppercase leading-[14px] tracking-[0.14em]";

/** R11 Verify board: look a record up on the left, where its ID sits on a certificate on the right. */
export default function ProvenanceLandingPage() {
  return (
    <main className="mx-auto grid max-w-[1120px] items-start gap-12 px-6 pb-[72px] pt-14 sm:px-12 lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-[72px]">
      <div>
        <p className={LAB}>Patronage records</p>
        <h1 className="mt-2.5 text-[40px] font-normal leading-[44px] tracking-[-0.02em] sm:text-[48px] sm:leading-[52px]">Check a record</h1>
        <p className="mt-2.5 max-w-[520px] text-[17px] leading-[26px] text-[#44403C]">
          Scan the QR code on a certificate, or enter the record ID printed on it.
        </p>
        <div className="mt-7">
          <ProvenanceLookup />
        </div>
        <p className="mt-9 max-w-[520px] text-[12px] leading-[18px] text-[#A8A29E]">
          A Patronage certificate records a work’s creation and every later change of owner. Patronage does not independently authenticate artworks or artists.
        </p>
      </div>

      <div className="hidden sm:block">
        <p className={`${LAB} mb-2.5 text-[#A8A29E]`}>Where to find the ID</p>
        <div aria-hidden className="border border-border bg-white px-10 py-9 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
          <div className="flex items-start justify-between gap-4">
            <span className="flex flex-none items-center gap-2 font-medium">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/Favicon_Bleed_512.png" alt="" width={18} height={18} />
              Patronage
            </span>
            <span className={`${LAB} text-right`}>Certificate of authenticity</span>
          </div>
          <div className="mt-[22px] h-[220px] bg-[#F0EEEA]" />
          <div className="mt-[18px] h-[22px] w-3/4 bg-[#E7E5E4]" />
          <div className="mt-2 h-3.5 w-1/3 bg-[#EFEDEA]" />
          <dl className="mt-3.5 grid grid-cols-[110px_1fr] border-t border-foreground text-[13px]">
            {["Medium", "Dimensions", "Recorded"].map((k) => (
              <div key={k} className="contents">
                <dt className="border-b border-border py-[7px] text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)]">{k}</dt>
                <dd className="border-b border-border py-[7px]"><span className="block h-3 w-2/3 bg-[#EFEDEA]" /></dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex items-end justify-between">
            <div className="-m-2 bg-[color:var(--brand-sub)] p-2 outline outline-1 outline-[color:var(--brand)]">
              <p className={`${LAB} text-[#A8A29E]`}>Record</p>
              <p className="mt-1 text-[15px] tracking-[0.06em]">PTRN-YYYY-XXXX-XXXX</p>
              <p className="mt-1.5 text-[11px] text-[color:var(--ink3)]">patronage.nz/provenance</p>
            </div>
            <span className="grid h-[84px] w-[84px] grid-cols-3 grid-rows-3 gap-1 p-1">
              {[1, 0, 1, 0, 1, 0, 1, 1, 0].map((on, i) => <i key={i} className={on ? "bg-foreground" : ""} />)}
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
