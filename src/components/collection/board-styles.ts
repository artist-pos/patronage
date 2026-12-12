// Shared class strings for the collection board forms (detail, add, transfer).

export const FLD =
  "w-full h-10 border border-[#D6D3D1] bg-white px-2.5 text-sm text-foreground placeholder:text-[color:var(--fg-subtle)] focus:outline-none focus:border-foreground";
export const FLD_AREA =
  "w-full min-h-[64px] border border-[#D6D3D1] bg-white px-2.5 py-2 text-sm text-foreground placeholder:text-[color:var(--fg-subtle)] focus:outline-none focus:border-foreground resize-none overflow-hidden";
export const FL = "block text-xs text-[color:var(--ink3)] mb-1";
export const BOX = "border border-[#E7E5E4] bg-white px-5 py-[18px]";
export const BOX_H2 =
  "mb-3.5 flex items-baseline justify-between gap-2 text-xs font-medium uppercase tracking-[0.12em]";
export const BOX_H2_NOTE = "text-xs font-normal normal-case tracking-normal text-[color:var(--ink3)]";
export const BTN2 =
  "inline-flex h-9 items-center justify-center gap-2 border border-[#D6D3D1] bg-white px-3 text-sm text-[color:var(--ink2)] transition-colors hover:border-foreground hover:text-foreground disabled:opacity-60";

export function chipCls(on: boolean) {
  return `inline-flex h-[34px] items-center border px-3 text-[13px] transition-colors ${
    on
      ? "border-foreground bg-foreground text-white"
      : "border-[#D6D3D1] bg-white text-[color:var(--ink2)] hover:border-foreground"
  }`;
}

export const DROP =
  "flex cursor-pointer items-center gap-3.5 border border-dashed border-[#A8A29E] bg-[color:var(--well)] p-4 transition-colors hover:border-solid hover:border-[color:var(--brand)] hover:bg-[#EEF4F3]";
export const DROP_IC =
  "flex h-10 w-10 flex-none items-center justify-center border border-[#E7E5E4] bg-white text-[color:var(--brand)]";
export const DROP_U = "text-[color:var(--brand)] underline underline-offset-[3px]";

export const UPLOAD_PATH = "M12 16V4M7 9l5-5 5 5M4 20h16";
