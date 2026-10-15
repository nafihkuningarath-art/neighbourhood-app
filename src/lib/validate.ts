import { countryByIso } from "./countries";
import { ADULT_AGE, BLOOD_GROUPS, GENDERS, HEALTH_STATUSES, MARITAL_STATUSES, RELATIONS, WARDS, WORK_STATUSES, type WorkStatus } from "./types";
import { APP_NAME } from "@/lib/config";

export const MOBILE_ERROR = "Please enter a correct mobile number for the selected country.";

/**
 * Country + local number -> digits with country code, e.g.
 * IN + "98765 43210" / "09876543210" -> 919876543210, AE + "050 123 4567" -> 971501234567.
 * Returns null if the digit count (or India's 6-9 start) is wrong for that country.
 */
export function parseMobile(countryIso: string, local: string): string | null {
  const c = countryByIso(countryIso);
  if (!c) return null;
  let d = local.replace(/\s/g, "");
  if (d.startsWith("0")) d = d.slice(1);
  if (!/^[1-9][0-9]*$/.test(d) || d.length < c.min || d.length > c.max) return null;
  if (c.start && !c.start.test(d)) return null;
  return c.dial + d;
}

/** Reads a PhoneInput: fields "<key>_country" and "<key>". null = empty, false = wrong number */
export function readMobile(fd: FormData, key: string): string | null | false {
  const local = text(fd, key, 30);
  if (!local) return null;
  return parseMobile(String(fd.get(`${key}_country`) ?? ""), local) ?? false;
}

/** Login is by mobile number; behind the scenes Supabase needs an email. */
export function mobileToLoginEmail(mobile: string) {
  const domain = process.env.AUTH_EMAIL_DOMAIN?.trim();
  if (!domain)
    throw new Error("AUTH_EMAIL_DOMAIN is not set. Set it to a subdomain of a domain the committee owns (see .env.example).");
  return `${mobile}@${domain}`;
}

export function text(fd: FormData, key: string, max = 200): string {
  const v = String(fd.get(key) ?? "").trim().replace(/\s+/g, " ");
  return v.slice(0, max);
}

export function optionalText(fd: FormData, key: string, max = 200): string | null {
  const v = text(fd, key, max);
  return v === "" ? null : v;
}

export function checkPassword(pw: string): string | null {
  if (pw.length < 8) return "Password must be at least 8 characters.";
  if (pw.length > 72) return "Password is too long.";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "Password must have at least one letter and one number.";
  return null;
}

/**
 * Date of birth from the Day / Month / Year dropdowns -> "YYYY-MM-DD".
 * null = left empty, false = incomplete or impossible (31 Feb, in the future, before 1900).
 */
export function readDob(fd: FormData): string | null | false {
  const d = text(fd, "dob_day", 2), m = text(fd, "dob_month", 2), y = text(fd, "dob_year", 4);
  if (!d && !m && !y) return null;
  if (!/^\d{1,2}$/.test(d) || !/^\d{1,2}$/.test(m) || !/^\d{4}$/.test(y)) return false;
  const day = Number(d), month = Number(m), year = Number(y);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return false;
  const iso = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const today = new Date().toISOString().slice(0, 10);
  if (year < 1900 || iso > today) return false;
  return iso;
}

/** A day/month/year (+ optional time) picked from dropdowns, with a name prefix, e.g. "ev_day" */
export function readDateParts(fd: FormData, prefix: string): string | null | false {
  const d = text(fd, `${prefix}_day`, 2), m = text(fd, `${prefix}_month`, 2), y = text(fd, `${prefix}_year`, 4);
  if (!d && !m && !y) return null;
  if (!/^\d{1,2}$/.test(d) || !/^\d{1,2}$/.test(m) || !/^\d{4}$/.test(y)) return false;
  const day = Number(d), month = Number(m), year = Number(y);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return false;
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** "18:30" from the time dropdown -> ok; returns null if missing/invalid */
export function readTime(fd: FormData, key: string): string | null {
  const t = text(fd, key, 5);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : null;
}

export type MemberInput = {
  full_name: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  gender: string | null;
  relation: string;
  mobile: string | null;
  occupation: string | null;
  notes: string | null;
  blood_group: string | null;
  marital_status: string | null;
  health_status: string | null;
  is_volunteer: boolean;
  volunteer_skills: string | null;
  work_status: WorkStatus | null;
  work_country: string | null;
  work_city: string | null;
};

/** Age in full years on today's date ("YYYY-MM-DD") */
export function ageOn(dob: string, today = new Date()) {
  const [y, m, d] = dob.split("-").map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age;
}

/** Tidy a city name: "  sohar " -> "Sohar" */
export function cleanCity(v: string) {
  return v.trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()).slice(0, 60);
}

/**
 * A person's details. Date of birth is needed to know who is 18+ (18+ also gives work details).
 * No ID documents are collected (Aadhaar / passport / licence) — only a face photo.
 */
/** First / last name as on the passport / registered name: letters, spaces, dots, apostrophes and hyphens only */
const NAME_RE = /^[\p{L}][\p{L}\p{M} .'’-]*$/u;
export function readName(fd: FormData): { first_name: string; last_name: string; full_name: string } | { error: string } {
  const first_name = text(fd, "first_name", 60).replace(/\s*\.\s*/g, ". ").trim();
  const last_name = text(fd, "last_name", 60).replace(/\s*\.\s*/g, ". ").trim();
  if (first_name.length < 2 || !NAME_RE.test(first_name)) return { error: "Please write the first name as on the passport / registered name (letters only)." };
  if (last_name.length < 1 || !NAME_RE.test(last_name)) return { error: "Please write the last name as on the passport / registered name (letters only)." };
  return { first_name, last_name, full_name: `${first_name} ${last_name}`.slice(0, 100) };
}

export function readMember(fd: FormData): { data?: MemberInput; error?: string; adult?: boolean } {
  const name = readName(fd);
  if ("error" in name) return { error: name.error };
  const { full_name, first_name, last_name } = name;

  const relation = text(fd, "relation", 40);
  if (!(RELATIONS as readonly string[]).includes(relation)) return { error: "Please choose a relation." };

  const gender = optionalText(fd, "gender", 10);
  if (!gender || !(GENDERS as readonly string[]).includes(gender)) return { error: "Please choose a gender." };

  const date_of_birth = readDob(fd);
  if (!date_of_birth) return { error: "Please choose the date of birth: day, month and year." };
  const age = ageOn(date_of_birth);
  const adult = age >= ADULT_AGE;

  const mobile = readMobile(fd, "mobile");
  if (mobile === false) return { error: MOBILE_ERROR };

  const blood_group = optionalText(fd, "blood_group", 3);
  if (blood_group && !(BLOOD_GROUPS as readonly string[]).includes(blood_group))
    return { error: "Please choose a blood group from the list." };
  const marital_status = optionalText(fd, "marital_status", 12);
  if (marital_status && !(MARITAL_STATUSES as readonly string[]).includes(marital_status))
    return { error: "Please choose the marital status from the list." };
  const health_status = optionalText(fd, "health_status", 20);
  if (health_status && !(HEALTH_STATUSES as readonly string[]).includes(health_status))
    return { error: "Please choose the health status from the list." };
  const is_volunteer = fd.get("is_volunteer") === "on";

  // Work (18+)
  let work_status: WorkStatus | null = null, work_country: string | null = null, work_city: string | null = null;
  if (adult) {
    const w = optionalText(fd, "work_status", 12);
    if (!w || !(WORK_STATUSES as readonly string[]).includes(w)) return { error: "Please say if this person is working (not working / in India / abroad)." };
    work_status = w as WorkStatus;
    if (work_status === "local") {
      work_city = cleanCity(text(fd, "work_city", 60));
      if (work_city.length < 2) return { error: "Please type the town / city where this person works and pick it from the list." };
    }
    if (work_status === "abroad") {
      const c = text(fd, "work_country", 2);
      if (!countryByIso(c) || c === "IN") return { error: "Please choose the country where this person works." };
      const city = cleanCity(text(fd, "work_city", 60));
      if (city.length < 2) return { error: "Please type the city where this person works and pick it from the list, e.g. Sohar, Oman." };
      work_country = c; work_city = city;
    }
  }

  return {
    adult,
    data: {
      blood_group,
      marital_status,
      health_status,
      is_volunteer,
      volunteer_skills: is_volunteer ? optionalText(fd, "volunteer_skills", 120) : null,
      full_name,
      first_name,
      last_name,
      relation,
      gender,
      date_of_birth,
      mobile,
      occupation: optionalText(fd, "occupation", 80),
      notes: optionalText(fd, "notes", 300),
      work_status, work_country, work_city,
    },
  };
}

export type HouseholdInput = {
  house_name: string;
  house_number: string | null;
  address: string | null;
  local_area: string;
  extra_contact: string | null;
  family_size: number;
};

export function readHousehold(fd: FormData): { data?: HouseholdInput; error?: string } {
  const house_name = text(fd, "house_name", 80);
  const house_number = text(fd, "house_number", 20);
  const local_area = text(fd, "local_area", 40);
  if (house_name.length < 2) return { error: "Please enter the house name." };
  if (!(WARDS as readonly string[]).includes(local_area)) return { error: "Please choose your area / ward from the list." };
  const family_size = Number(String(fd.get("family_size") ?? "").trim());
  if (!Number.isInteger(family_size) || family_size < 1 || family_size > 20)
    return { error: "Please tell us how many people live in your family (a number from 1 to 20)." };

  const extra_contact = readMobile(fd, "extra_contact");
  if (extra_contact === false) return { error: MOBILE_ERROR };
  return {
    data: {
      house_name,
      house_number: house_number ? house_number.toUpperCase() : null,
      address: optionalText(fd, "address", 200),
      local_area,
      extra_contact,
      family_size,
    },
  };
}

/** Friendly message when a phone number is already used somewhere in the app (null = some other error) */
export function mobileTakenMessage(e: { code?: string; message: string } | null) {
  if (!e) return null;
  if (e.message.includes("MOBILE_TAKEN") || (e.code === "23505" && e.message.includes("mobile")))
    return `This mobile number is already added in ${APP_NAME}. Each number can be used only once.`;
  return null;
}

/** The same full name can be registered only once (the database refuses a second one) */
export function nameTakenText() {
  return `A person with this exact name is already registered in ${APP_NAME}. If this is you, please log in. If you are a different person with the same name, please contact the committee.`;
}
export function nameTakenMessage(e: { code?: string; message: string } | null) {
  return e && e.code === "23505" && e.message.includes("members_full_name_unique") ? nameTakenText() : null;
}

/** Only allow redirects to our own pages */
export function safePath(p: string | null | undefined, fallback: string) {
  if (!p || !p.startsWith("/") || p.startsWith("//")) return fallback;
  if (!/^\/(home|admin)(\/[A-Za-z0-9\-/]*)?$/.test(p)) return fallback;
  return p;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SECRET_FIELDS = new Set(["password", "confirm", "current", "admin_code", "passcode"]);

/** Return an error AND what the person typed, so the form doesn't get wiped */
export function fail(fd: FormData, error: string) {
  const values: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !SECRET_FIELDS.has(k) && !k.startsWith("$")) values[k] = v;
  values.__t = String(Date.now()); // makes the form redraw with these values
  return { error, values };
}
