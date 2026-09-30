"use client";

import { useActionState } from "react";
import { Droplet } from "lucide-react";
import { createBloodRequest } from "@/app/actions/community";
import { BLOOD_GROUPS } from "@/lib/types";
import { DateParts } from "../DateParts";
import { FormMessage } from "../FormMessage";
import { PhoneInput } from "../PhoneInput";
import { useFieldValues } from "../useFieldValues";

/** A family asks the committee to help find blood */
export function BloodRequestForm({ phone }: { phone: { country: string; local: string } }) {
  const [state, action, pending] = useActionState(createBloodRequest, undefined);
  const { key, v } = useFieldValues(state);
  const y = new Date().getFullYear();
  return (
    <form key={key} action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="patient_name">Patient&apos;s name</label>
        <input id="patient_name" name="patient_name" required minLength={2} maxLength={80} className="input" defaultValue={v("patient_name")} />
      </div>
      <fieldset>
        <legend className="label">Blood group needed</legend>
        <div className="grid grid-cols-4 gap-2">
          {BLOOD_GROUPS.map((g) => (
            <label key={g} className="cursor-pointer">
              <input type="radio" name="blood_group" value={g} required defaultChecked={v("blood_group") === g} className="peer sr-only" />
              <span className="flex items-center justify-center rounded-2xl border border-slate-200 bg-surface py-2.5 font-bold text-slate-700 transition peer-checked:border-heart-600 peer-checked:bg-heart-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-heart-600">
                {g}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <div>
          <label className="label" htmlFor="hospital">Hospital</label>
          <input id="hospital" name="hospital" required minLength={2} maxLength={150} className="input" defaultValue={v("hospital")}
            placeholder="e.g. DM Wayanad, Meppadi" />
        </div>
        <div>
          <label className="label" htmlFor="units">Units</label>
          <select id="units" name="units" className="input" defaultValue={v("units", "1")}>
            {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((n) => <option key={n}>{n}</option>)}
          </select>
        </div>
      </div>
      <DateParts prefix="need" label="Needed on" years={[String(y), String(y + 1)]} required
        day={v("need_day")} month={v("need_month")} year={v("need_year")} />
      <PhoneInput id="contact_phone" name="contact_phone" label="Phone number the committee can call" required
        defaultCountry={v("contact_phone_country", phone.country)} defaultValue={v("contact_phone", phone.local)} />
      <div>
        <label className="label" htmlFor="note">Anything else (optional)</label>
        <textarea id="note" name="note" rows={3} maxLength={500} className="input" defaultValue={v("note")}
          placeholder="e.g. Surgery on Friday morning, ward 3" />
      </div>
      <FormMessage state={state} />
      <button disabled={pending} className="btn w-full bg-heart-600 text-white hover:bg-heart-700">
        <Droplet className="size-5" /> {pending ? "Sending…" : "Send to committee"}
      </button>
    </form>
  );
}
