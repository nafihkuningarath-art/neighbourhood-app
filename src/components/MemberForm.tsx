"use client";

import { useActionState } from "react";
import { saveMember } from "@/app/actions/family";
import { splitMobile } from "@/lib/countries";
import { BLOOD_GROUPS, GENDERS, RELATIONS, type Member } from "@/lib/types";
import { DateOfBirthInput, splitDob } from "./DateOfBirthInput";
import { FormMessage } from "./FormMessage";
import { PhoneInput } from "./PhoneInput";
import { useFieldValues } from "./useFieldValues";

type Props = { member?: Member | null; householdId?: string; context?: "admin" };

export function MemberForm({ member, householdId, context }: Props) {
  const [state, action, pending] = useActionState(saveMember, undefined);
  const { key, v } = useFieldValues(state);
  const dob = splitDob(member?.date_of_birth);
  const savedMobile = splitMobile(member?.mobile);
  return (
    <form key={key} action={action} className="space-y-4">
      {member && <input type="hidden" name="member_id" value={member.id} />}
      {householdId && <input type="hidden" name="household_id" value={householdId} />}
      {context && <input type="hidden" name="context" value={context} />}
      <div>
        <label className="label" htmlFor="full_name">Full name</label>
        <input id="full_name" name="full_name" required minLength={2} maxLength={100} className="input"
          defaultValue={v("full_name", member?.full_name)} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label" htmlFor="relation">Relation</label>
          <select id="relation" name="relation" required className="input" defaultValue={v("relation", member?.relation)}>
            <option value="" disabled>Choose…</option>
            {RELATIONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="gender">Gender</label>
          <select id="gender" name="gender" className="input" defaultValue={v("gender", member?.gender)}>
            <option value="">Choose…</option>
            {GENDERS.map((g) => <option key={g}>{g}</option>)}
          </select>
        </div>
      </div>
      <DateOfBirthInput day={v("dob_day", dob.day)} month={v("dob_month", dob.month)} year={v("dob_year", dob.year)} />
      <div>
        <label className="label" htmlFor="blood_group">Blood group (optional)</label>
        <select id="blood_group" name="blood_group" className="input" defaultValue={v("blood_group", member?.blood_group)}>
          <option value="">Don&apos;t know / skip</option>
          {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
        </select>
        <p className="mt-1 text-xs text-slate-500">Helps the committee find blood donors quickly in an emergency.</p>
      </div>
      <PhoneInput id="mobile" name="mobile" label="Mobile (optional)"
        defaultCountry={v("mobile_country", savedMobile.country)} defaultValue={v("mobile", savedMobile.local)} />
      <div>
        <label className="label" htmlFor="occupation">Job / studies (optional)</label>
        <input id="occupation" name="occupation" maxLength={80} className="input"
          defaultValue={v("occupation", member?.occupation)} placeholder="e.g. Teacher, Student, Working in Dubai" />
      </div>
      <fieldset className="rounded-xl border border-slate-200 p-3.5">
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
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full sm:w-auto">
        {pending ? "Saving…" : member ? "Save changes" : "Add member"}
      </button>
    </form>
  );
}
