import { countryByIso } from "./countries";
import { BLOOD_GROUPS, GENDERS, RELATIONS } from "./types";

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
  date_of_birth: string | null;
  gender: string | null;
  relation: string;
  mobile: string | null;
  occupation: string | null;
  notes: string | null;
  blood_group: string | null;
  is_volunteer: boolean;
  volunteer_skills: string | null;
};

export function readMember(fd: FormData): { data?: MemberInput; error?: string } {
  const full_name = text(fd, "full_name", 100);
  if (full_name.length < 2) return { error: "Please enter the member's full name." };

  const relation = text(fd, "relation", 40);
  if (!(RELATIONS as readonly string[]).includes(relation)) return { error: "Please choose a relation." };

  const gender = optionalText(fd, "gender", 10);
  if (gender && !(GENDERS as readonly string[]).includes(gender)) return { error: "Please choose a gender." };

  const date_of_birth = readDob(fd);
  if (date_of_birth === false)
    return { error: "Please choose a correct date of birth: day, month and year (or leave all three empty)." };

  const mobile = readMobile(fd, "mobile");
  if (mobile === false) return { error: MOBILE_ERROR };

  const blood_group = optionalText(fd, "blood_group", 3);
  if (blood_group && !(BLOOD_GROUPS as readonly string[]).includes(blood_group))
    return { error: "Please choose a blood group from the list." };
  const is_volunteer = fd.get("is_volunteer") === "on";

  return {
    data: {
      blood_group,
      is_volunteer,
      volunteer_skills: is_volunteer ? optionalText(fd, "volunteer_skills", 120) : null,
      full_name,
      relation,
      gender,
      date_of_birth,
      mobile,
      occupation: optionalText(fd, "occupation", 80),
      notes: optionalText(fd, "notes", 300),
    },
  };
}

export type HouseholdInput = {
  house_name: string;
  house_number: string;
  address: string | null;
  local_area: string | null;
  extra_contact: string | null;
};

export function readHousehold(fd: FormData): { data?: HouseholdInput; error?: string } {
  const house_name = text(fd, "house_name", 80);
  const house_number = text(fd, "house_number", 20);
  if (house_name.length < 2) return { error: "Please enter the house name." };
  if (!house_number) return { error: "Please enter the house number." };

  const extra_contact = readMobile(fd, "extra_contact");
  if (extra_contact === false) return { error: MOBILE_ERROR };
  return {
    data: {
      house_name,
      house_number: house_number.toUpperCase(),
      address: optionalText(fd, "address", 200),
      local_area: optionalText(fd, "local_area", 80),
      extra_contact,
    },
  };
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
