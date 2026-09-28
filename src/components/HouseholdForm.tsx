"use client";

import { useActionState } from "react";
import { saveHousehold } from "@/app/actions/family";
import { splitMobile } from "@/lib/countries";
import type { Household } from "@/lib/types";
import { FormMessage } from "./FormMessage";
import { PhoneInput } from "./PhoneInput";
import { useFieldValues } from "./useFieldValues";

type Props = { household?: Household | null; context?: "admin"; ownerId?: string };

export function HouseholdForm({ household, context, ownerId }: Props) {
  const [state, action, pending] = useActionState(saveHousehold, undefined);
  const { key, v } = useFieldValues(state);
  const savedExtra = splitMobile(household?.extra_contact);
  return (
    <form key={key} action={action} className="space-y-4">
      {household && <input type="hidden" name="household_id" value={household.id} />}
      {context && <input type="hidden" name="context" value={context} />}
      {ownerId && <input type="hidden" name="owner_id" value={ownerId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="house_name">House name</label>
          <input id="house_name" name="house_name" required maxLength={80} className="input"
            defaultValue={v("house_name", household?.house_name)} placeholder="e.g. Rose Villa" />
        </div>
        <div>
          <label className="label" htmlFor="house_number">House number</label>
          <input id="house_number" name="house_number" required maxLength={20} className="input"
            defaultValue={v("house_number", household?.house_number)} placeholder="e.g. 12 or VMA/4/231" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="address">Address</label>
        <textarea id="address" name="address" rows={2} maxLength={200} className="input"
          defaultValue={v("address", household?.address)} placeholder="Street, landmark" />
      </div>
      <div>
        <label className="label" htmlFor="local_area">Area / ward</label>
        <input id="local_area" name="local_area" maxLength={80} className="input"
          defaultValue={v("local_area", household?.local_area)} placeholder="e.g. Vellamunda Town" />
      </div>
      <PhoneInput id="extra_contact" name="extra_contact" label="Another contact number (optional)"
        defaultCountry={v("extra_contact_country", savedExtra.country)} defaultValue={v("extra_contact", savedExtra.local)} />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full sm:w-auto">
        {pending ? "Saving…" : household ? "Save changes" : "Save house"}
      </button>
    </form>
  );
}
