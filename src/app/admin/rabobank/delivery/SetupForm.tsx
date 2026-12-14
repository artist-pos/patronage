"use client";

import { useActionState } from "react";
import { saveDeliverySetup, type SetupState } from "./actions";

const input = "w-full rounded-lg border border-input bg-white px-3 py-2 text-sm";
const label = "block text-sm font-medium";

export function SetupForm({ values }: { values: { artist_username: string; owner_name: string; owner_email: string; city: string } }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(saveDeliverySetup, null);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <label className={label} htmlFor="artist_username">Artist&rsquo;s username</label>
        <input id="artist_username" name="artist_username" defaultValue={values.artist_username} className={input} required />
      </div>
      <div className="space-y-1.5">
        <label className={label} htmlFor="owner_name">Collection name</label>
        <input id="owner_name" name="owner_name" defaultValue={values.owner_name} maxLength={120} className={input} required />
        <p className="text-xs text-stone-500">The patron account the work goes to, shown on the work and on their page.</p>
      </div>
      <div className="space-y-1.5">
        <label className={label} htmlFor="city">Location</label>
        <input id="city" name="city" defaultValue={values.city} maxLength={80} className={input} />
      </div>
      <div className="space-y-1.5">
        <label className={label} htmlFor="owner_email">Account email</label>
        <input id="owner_email" name="owner_email" type="email" defaultValue={values.owner_email} className={input} required />
        <p className="text-xs text-stone-500">
          An address you control, so you manage the account in trust. Change it to theirs later to hand it over.
        </p>
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">Saved.</p>}
      <button disabled={pending} className="rounded-lg bg-black px-4 py-2 text-sm text-white hover:opacity-85 disabled:opacity-50">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
