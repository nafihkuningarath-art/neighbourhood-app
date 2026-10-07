"use client";

import { useActionState } from "react";
import { saveHousehold } from "@/app/actions/family";
import { splitMobile } from "@/lib/countries";
import { WARDS, type Household } from "@/lib/types";
import { FormMessage } from "./FormMessage";
import { PhoneInput } from "./PhoneInput";
import { useFieldValues } from "./useFieldValues";

/** House name, number (optional), area/ward (from the list), address, extra contact */
export function HouseFields({ v, household }: { v: (name: string, fallback?: string | null) => string; household?: Household | null }) {
  const savedExtra = splitMobile(household?.extra_contact);
  const savedWard = household?.local_area && (WARDS as readonly string[]).includes(household.local_area) ? household.local_area : "";
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="house_name">House name</label>
          <input id="house_name" name="house_name" required minLength={2} maxLength={80} className="input"
            defaultValue={v("house_name", household?.house_name)} placeholder="e.g. Rose Villa" />
        </div>
        <div>
          <label className="label" htmlFor="house_number">House number (optional)</label>
          <input id="house_number" name="house_number" maxLength={20} className="input"
            defaultValue={v("house_number", household?.house_number)} placeholder="e.g. 12 or VMA/4/231" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="local_area">Area / ward</label>
        <select id="local_area" name="local_area" required className="input" defaultValue={v("local_area", savedWard)}>
          <option value="" disabled>Choose…</option>
          {WARDS.map((w) => <option key={w}>{w}</option>)}
        </select>
        {household?.local_area && !savedWard && (
          <p className="mt-1 text-xs text-accent-700">Saved before as &quot;{household.local_area}&quot;. Please choose from the list.</p>
        )}
      </div>
      <div>
        <label className="label" htmlFor="family_size">How many people live in your family?</label>
        <input id="family_size" name="family_size" type="number" inputMode="numeric" required min={1} max={20} step={1}
          className="input" defaultValue={v("family_size", household?.family_size?.toString())} placeholder="e.g. 5" />
        <p className="mt-1 text-xs text-slate-500">Count everyone at home: yourself, spouse, children, parents. You can change it later.</p>
      </div>
      <div>
        <label className="label" htmlFor="address">Address / landmark (optional)</label>
        <textarea id="address" name="address" rows={2} maxLength={200} className="input"
          defaultValue={v("address", household?.address)} placeholder="Street, landmark" />
      </div>
      <PhoneInput id="extra_contact" name="extra_contact" label="Another contact number (optional)"
        defaultCountry={v("extra_contact_country", savedExtra.country)} defaultValue={v("extra_contact", savedExtra.local)} />
    </div>
  );
}

type Props = { household?: Household | null; context?: "admin"; ownerId?: string };

export function HouseholdForm({ household, context, ownerId }: Props) {
  const [state, action, pending] = useActionState(saveHousehold, undefined);
  const { key, v } = useFieldValues(state);
  return (
    <form key={key} action={action} className="space-y-4">
      {household && <input type="hidden" name="household_id" value={household.id} />}
      {context && <input type="hidden" name="context" value={context} />}
      {ownerId && <input type="hidden" name="owner_id" value={ownerId} />}
      <HouseFields v={v} household={household} />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full sm:w-auto">
        {pending ? "Saving…" : household ? "Save changes" : "Save house"}
      </button>
    </form>
  );
}
