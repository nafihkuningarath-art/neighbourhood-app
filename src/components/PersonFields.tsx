"use client";

import { useState } from "react";
import { Briefcase } from "lucide-react";
import {
  ADULT_AGE, BLOOD_GROUPS, GENDERS, HEALTH_LABEL, HEALTH_STATUSES, MARITAL_LABEL, MARITAL_STATUSES, RELATIONS, WORK_LABEL, WORK_STATUSES,
  type Member, type WorkStatus,
} from "@/lib/types";
import { CityPicker } from "./CityPicker";
import { PhotoPicker } from "./PhotoPicker";
import { splitDob } from "./DateOfBirthInput";

/** Choosing a relation fills in the gender (it can still be changed) */
const GENDER_OF: Record<string, "Male" | "Female"> = {
  Husband: "Male", Son: "Male", Father: "Male", Brother: "Male", Grandfather: "Male", Grandson: "Male", "Son-in-law": "Male",
  Wife: "Female", Daughter: "Female", Mother: "Female", Sister: "Female", Grandmother: "Female", Granddaughter: "Female", "Daughter-in-law": "Female",
};

/** the last name from a full name like "Abdul Rahman" (for people saved before first/last names existed) */
export function splitName(full: string | null | undefined) {
  const parts = (full ?? "").trim().split(/\s+/);
  return parts.length < 2 ? { first: parts[0] ?? "", last: "" } : { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}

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
  photoRequired?: boolean;    // true only for the person who registers; family members' photos are optional
  cities?: string[];          // (not used any more: the city search has its own list)
  extras?: React.ReactNode;   // anything else to show at the end (mobile, volunteer...)
  showNames?: boolean;        // first + last name fields (registration asks them on the first step instead)
};

/** First name + last name, exactly as on the passport / registered name */
export function NameFields({ v, member }: { v: Props["v"]; member?: Member | null }) {
  const split = splitName(member?.full_name);
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="first_name">First name</label>
          <input id="first_name" name="first_name" required minLength={2} maxLength={60} autoComplete="given-name" autoCapitalize="words"
            pattern="[\p{L}\p{M} .'’\-]+" title="Letters only, as on the passport / registered name" className="input"
            defaultValue={v("first_name", member?.first_name ?? split.first)} placeholder="e.g. Abdul" />
        </div>
        <div>
          <label className="label" htmlFor="last_name">Last name</label>
          <input id="last_name" name="last_name" required minLength={1} maxLength={60} autoComplete="family-name" autoCapitalize="words"
            pattern="[\p{L}\p{M} .'’\-]+" title="Letters only, as on the passport / registered name" className="input"
            defaultValue={v("last_name", member?.last_name ?? split.last)} placeholder="e.g. Rahman" />
        </div>
      </div>
      <p className="mt-1 text-xs text-slate-500">Exactly as on the passport / registered name. No short names or nicknames.</p>
    </div>
  );
}

/**
 * One person's details: relation, gender, date of birth, blood group, face photo (everyone),
 * and for 18+: work (not working / India / abroad + city). No ID documents are asked for.
 */
export function PersonFields({ v, member, relationLabel = "Relation", photoUrl, photoRequired = false, extras, showNames = true }: Props) {
  const saved = splitDob(member?.date_of_birth);
  const [day, setDay] = useState(v("dob_day", saved.day));
  const [month, setMonth] = useState(v("dob_month", saved.month));
  const [year, setYear] = useState(v("dob_year", saved.year));
  const [work, setWork] = useState<WorkStatus | "">((v("work_status", member?.work_status) as WorkStatus) || "");
  const [gender, setGender] = useState(v("gender", member?.gender));

  const age = ageFromParts(day, month, year);
  const adult = age !== null && age >= ADULT_AGE;
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => String(thisYear - i));

  return (
    <div className="space-y-4">
      {showNames && <NameFields v={v} member={member} />}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label" htmlFor="relation">{relationLabel}</label>
          <select id="relation" name="relation" required className="input" defaultValue={v("relation", member?.relation)}
            onChange={(e) => { const g = GENDER_OF[e.target.value]; if (g) setGender(g); }}>
            <option value="" disabled>Choose…</option>
            {RELATIONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="gender">Gender</label>
          <select id="gender" name="gender" required className="input" value={gender} onChange={(e) => setGender(e.target.value)}>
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
            {age} years old{adult ? " · work place can be added below" : ""}
          </p>
        )}
      </fieldset>

      <PhotoPicker name="photo_file" label={photoRequired ? "Photo (face inside the oval)" : "Photo (optional)"} savedUrl={photoUrl}
        required={photoRequired}
        hint={photoRequired
          ? "Take a selfie: fit the face in the oval until it turns green. Gallery photos are checked for a clear face too."
          : "Optional. Add a photo only if this person is happy to. Take a selfie or choose from the gallery."} />

      <div>
        <label className="label" htmlFor="blood_group">Blood group (optional)</label>
        <select id="blood_group" name="blood_group" className="input" defaultValue={v("blood_group", member?.blood_group)}>
          <option value="">Don&apos;t know / skip</option>
          {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label" htmlFor="marital_status">Marital status (optional)</label>
          <select id="marital_status" name="marital_status" className="input" defaultValue={v("marital_status", member?.marital_status)}>
            <option value="">Skip</option>
            {MARITAL_STATUSES.map((s) => <option key={s} value={s}>{MARITAL_LABEL[s]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="health_status">Health status (optional)</label>
          <select id="health_status" name="health_status" className="input" defaultValue={v("health_status", member?.health_status)}>
            <option value="">Skip</option>
            {HEALTH_STATUSES.map((s) => <option key={s} value={s}>{HEALTH_LABEL[s]}</option>)}
          </select>
        </div>
      </div>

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
