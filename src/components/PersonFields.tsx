"use client";

import { useState } from "react";
import { Briefcase, IdCard } from "lucide-react";
import {
  ADULT_AGE, BLOOD_GROUPS, GENDERS, ID_AGE, ID_LABEL, ID_TYPES, RELATIONS, WORK_LABEL, WORK_STATUSES,
  type Member, type WorkStatus,
} from "@/lib/types";
import { CityPicker } from "./CityPicker";
import { PhotoPicker } from "./PhotoPicker";
import { splitDob } from "./DateOfBirthInput";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function ageFromParts(d: string, m: string, y: string) {
  if (!d || !m || !y) return null;
  const now = new Date();
  let age = now.getFullYear() - Number(y);
  if (now.getMonth() + 1 < Number(m) || (now.getMonth() + 1 === Number(m) && now.getDate() < Number(d))) age--;
  return age;
}

type Props = {
  v: (name: string, fallback?: string | null) => string; // value to show (typed before an error, else saved)
  member?: Member | null;
  relationLabel?: string;
  photoUrl?: string | null;   // saved face photo link
  idSaved?: boolean;          // an ID photo is already saved
  cities?: string[];          // (not used any more: the city search has its own list)
  extras?: React.ReactNode;   // anything else to show at the end (mobile, volunteer...)
};

/**
 * One person's details: relation, gender, date of birth, blood group, photo (everyone),
 * and for 18+: ID proof (type + last 4 + photo) and work (not working / India / abroad + city).
 */
export function PersonFields({ v, member, relationLabel = "Relation", photoUrl, idSaved, extras }: Props) {
  const saved = splitDob(member?.date_of_birth);
  const [day, setDay] = useState(v("dob_day", saved.day));
  const [month, setMonth] = useState(v("dob_month", saved.month));
  const [year, setYear] = useState(v("dob_year", saved.year));
  const [work, setWork] = useState<WorkStatus | "">((v("work_status", member?.work_status) as WorkStatus) || "");
  const age = ageFromParts(day, month, year);
  const adult = age !== null && age >= ADULT_AGE;
  const needsId = age !== null && age >= ID_AGE;
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => String(thisYear - i));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label" htmlFor="relation">{relationLabel}</label>
          <select id="relation" name="relation" required className="input" defaultValue={v("relation", member?.relation)}>
            <option value="" disabled>Choose…</option>
            {RELATIONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="gender">Gender</label>
          <select id="gender" name="gender" required className="input" defaultValue={v("gender", member?.gender)}>
            <option value="" disabled>Choose…</option>
            {GENDERS.map((g) => <option key={g}>{g}</option>)}
          </select>
        </div>
      </div>

      <fieldset>
        <legend className="label">Date of birth</legend>
        <div className="grid grid-cols-[1fr_1.3fr_1.3fr] gap-2">
          <select name="dob_day" aria-label="Day" className="input" required value={day} onChange={(e) => setDay(e.target.value)}>
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => <option key={d}>{d}</option>)}
          </select>
          <select name="dob_month" aria-label="Month" className="input" required value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">Month</option>
            {MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
          </select>
          <select name="dob_year" aria-label="Year" className="input" required value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">Year</option>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
        </div>
        {age !== null && (
          <p className="mt-1 text-xs text-slate-500">
            {age} years old · {adult ? "photo, ID proof and work place needed" : needsId ? "photo and ID proof needed" : "only a photo is needed"}
          </p>
        )}
      </fieldset>

      <PhotoPicker name="photo_file" kind="face" label="Photo (face clearly visible)" savedUrl={photoUrl}
        required hint="A clear, recent photo or selfie. No sunglasses, not blurry." />

      <div>
        <label className="label" htmlFor="blood_group">Blood group (optional)</label>
        <select id="blood_group" name="blood_group" className="input" defaultValue={v("blood_group", member?.blood_group)}>
          <option value="">Don&apos;t know / skip</option>
          {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
        </select>
      </div>

      {needsId && (
        <fieldset className="animate-rise space-y-3 rounded-2xl border border-slate-200 p-4">
          <legend className="flex items-center gap-2 px-1 font-semibold"><IdCard className="size-5 text-brand-700" /> ID proof</legend>
          <div className={`grid gap-2 ${adult ? "grid-cols-3" : "grid-cols-2"}`}>
            {ID_TYPES.filter((t) => adult || t !== "licence").map((t) => (
              <label key={t} className="cursor-pointer">
                <input type="radio" name="id_type" value={t} required defaultChecked={v("id_type", member?.id_type) === t} className="peer sr-only" />
                <span className="flex h-full items-center justify-center rounded-2xl border border-slate-200 bg-surface px-2 py-2.5 text-center text-xs font-semibold text-slate-700 transition peer-checked:border-brand-700 peer-checked:bg-brand-700 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600">
                  {ID_LABEL[t]}
                </span>
              </label>
            ))}
          </div>
          <div>
            <label className="label" htmlFor="id_last4">Last 4 digits of the ID number</label>
            <input id="id_last4" name="id_last4" required inputMode="text" autoComplete="off" maxLength={4} minLength={4} pattern="[0-9A-Za-z]{4}"
              className="input w-36 text-center font-mono text-lg tracking-[0.4em] uppercase" placeholder="1234" defaultValue={v("id_last4", member?.id_last4)} />
            <p className="mt-1 text-xs text-slate-500">Only the last 4. We never keep the full number.</p>
          </div>
          <PhotoPicker name="id_file" kind="id" label="Photo of the ID (front side)" saved={idSaved} required
            hint="For Aadhaar, use the MASKED Aadhaar (only last 4 digits shown) — download it free from myaadhaar.uidai.gov.in. Only committee admins can see this photo." />
        </fieldset>
      )}

      {adult && (
        <fieldset className="animate-rise space-y-3 rounded-2xl border border-slate-200 p-4">
          <legend className="flex items-center gap-2 px-1 font-semibold"><Briefcase className="size-5 text-brand-700" /> Work</legend>
          <div className="grid grid-cols-3 gap-2">
            {WORK_STATUSES.map((w) => (
              <label key={w} className="cursor-pointer">
                <input type="radio" name="work_status" value={w} required checked={work === w} onChange={() => setWork(w)} className="peer sr-only" />
                <span className="flex h-full items-center justify-center rounded-2xl border border-slate-200 bg-surface px-2 py-2.5 text-center text-xs font-semibold text-slate-700 transition peer-checked:border-brand-700 peer-checked:bg-brand-700 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600">
                  {WORK_LABEL[w]}
                </span>
              </label>
            ))}
          </div>
          {(work === "abroad" || work === "local") && (
            <div key={work} className="animate-rise">
              <CityPicker scope={work}
                city={member?.work_status === work ? member.work_city : v("work_city") || null}
                country={member?.work_status === "abroad" ? member.work_country : v("work_country") || null} />
            </div>
          )}
          {work && work !== "not_working" && (
            <div>
              <label className="label" htmlFor="occupation">Job (optional)</label>
              <input id="occupation" name="occupation" maxLength={80} className="input" placeholder="e.g. Driver, Nurse, Engineer"
                defaultValue={v("occupation", member?.occupation)} />
            </div>
          )}
        </fieldset>
      )}

      {!adult && age !== null && (
        <div>
          <label className="label" htmlFor="occupation">Studies (optional)</label>
          <input id="occupation" name="occupation" maxLength={80} className="input" placeholder="e.g. Class 5, GHSS Vellamunda"
            defaultValue={v("occupation", member?.occupation)} />
        </div>
      )}

      {extras}
    </div>
  );
}
