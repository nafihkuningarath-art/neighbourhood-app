"use client";

import { useActionState } from "react";
import { saveMember } from "@/app/actions/family";
import { splitMobile } from "@/lib/countries";
import type { Member } from "@/lib/types";
import { FormMessage } from "./FormMessage";
import { PersonFields } from "./PersonFields";
import { PhoneInput } from "./PhoneInput";
import { useFieldValues } from "./useFieldValues";

type Props = {
  member?: Member | null;
  householdId?: string;
  context?: "admin";
  photoUrl?: string | null;
  cities?: string[];
};

export function MemberForm({ member, householdId, context, photoUrl, cities }: Props) {
  const [state, action, pending] = useActionState(saveMember, undefined);
  const { key, v } = useFieldValues(state);
  const savedMobile = splitMobile(member?.mobile);
  return (
    <form key={key} action={action} className="space-y-4">
      {member && <input type="hidden" name="member_id" value={member.id} />}
      {householdId && <input type="hidden" name="household_id" value={householdId} />}
      {context && <input type="hidden" name="context" value={context} />}
      {member && <p className="badge bg-brand-50 font-mono text-brand-800">{member.person_code}</p>}
      <div>
        <label className="label" htmlFor="full_name">Full name</label>
        <input id="full_name" name="full_name" required minLength={2} maxLength={100} className="input"
          defaultValue={v("full_name", member?.full_name)} />
      </div>
      <PersonFields v={v} member={member} photoUrl={photoUrl} idSaved={!!member?.id_path} cities={cities}
        extras={
          <>
            <PhoneInput id="mobile" name="mobile" label="Mobile (optional)"
              hint="A number can be added only once in PJ Care."
              defaultCountry={v("mobile_country", savedMobile.country)} defaultValue={v("mobile", savedMobile.local)} />
            <fieldset className="rounded-2xl border border-slate-200 p-3.5">
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" name="is_volunteer" className="mt-0.5 size-5 shrink-0 accent-brand-700"
                  defaultChecked={state?.values ? state.values.is_volunteer === "on" : !!member?.is_volunteer} />
                <span><b>Happy to volunteer</b> for community work (blood donation, events, emergencies)</span>
              </label>
              <input name="volunteer_skills" maxLength={120} className="input mt-3" placeholder="Skills, e.g. driving, first aid, cooking (optional)"
                defaultValue={v("volunteer_skills", member?.volunteer_skills)} />
            </fieldset>
            <div>
              <label className="label" htmlFor="notes">Notes (optional)</label>
              <textarea id="notes" name="notes" rows={2} maxLength={300} className="input" defaultValue={v("notes", member?.notes)} />
            </div>
          </>
        } />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full sm:w-auto">
        {pending ? "Saving…" : member ? "Save changes" : "Add member"}
      </button>
    </form>
  );
}
