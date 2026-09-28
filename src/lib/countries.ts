/**
 * Countries allowed for phone numbers, in dropdown order (India first = default).
 * min/max = digits AFTER the country code, without a leading 0.
 * If you change this list, also change public.is_valid_mobile() in supabase/setup.sql.
 */
export type Country = {
  iso: string; // unique id for the dropdown (USA and Canada share +1)
  name: string;
  flag: string;
  dial: string; // country code, digits only
  min: number;
  max: number;
  start?: RegExp; // what the local number must start with
};

export const COUNTRIES: readonly Country[] = [
  { iso: "IN", name: "India", flag: "🇮🇳", dial: "91", min: 10, max: 10, start: /^[6-9]/ },
  { iso: "AE", name: "UAE", flag: "🇦🇪", dial: "971", min: 9, max: 9 },
  { iso: "SA", name: "Saudi Arabia", flag: "🇸🇦", dial: "966", min: 9, max: 9 },
  { iso: "QA", name: "Qatar", flag: "🇶🇦", dial: "974", min: 8, max: 8 },
  { iso: "OM", name: "Oman", flag: "🇴🇲", dial: "968", min: 8, max: 8 },
  { iso: "KW", name: "Kuwait", flag: "🇰🇼", dial: "965", min: 8, max: 8 },
  { iso: "BH", name: "Bahrain", flag: "🇧🇭", dial: "973", min: 8, max: 8 },
  { iso: "GB", name: "United Kingdom", flag: "🇬🇧", dial: "44", min: 10, max: 10 },
  { iso: "US", name: "USA", flag: "🇺🇸", dial: "1", min: 10, max: 10 },
  { iso: "CA", name: "Canada", flag: "🇨🇦", dial: "1", min: 10, max: 10 },
  { iso: "AU", name: "Australia", flag: "🇦🇺", dial: "61", min: 9, max: 9 },
  { iso: "NZ", name: "New Zealand", flag: "🇳🇿", dial: "64", min: 8, max: 10 },
  { iso: "IE", name: "Ireland", flag: "🇮🇪", dial: "353", min: 9, max: 9 },
  { iso: "DE", name: "Germany", flag: "🇩🇪", dial: "49", min: 10, max: 11 },
  { iso: "SG", name: "Singapore", flag: "🇸🇬", dial: "65", min: 8, max: 8 },
  { iso: "MY", name: "Malaysia", flag: "🇲🇾", dial: "60", min: 9, max: 10 },
  { iso: "MV", name: "Maldives", flag: "🇲🇻", dial: "960", min: 7, max: 7 },
  { iso: "IT", name: "Italy", flag: "🇮🇹", dial: "39", min: 9, max: 10 },
  { iso: "CH", name: "Switzerland", flag: "🇨🇭", dial: "41", min: 9, max: 9 },
];

export const DEFAULT_COUNTRY = "IN";

export function countryByIso(iso: string | null | undefined): Country | undefined {
  return COUNTRIES.find((c) => c.iso === iso);
}

/** 971501234567 -> UAE. Longest matching country code wins; for +1 the first in the list (USA). */
export function countryForNumber(full: string): Country | undefined {
  let best: Country | undefined;
  for (const c of COUNTRIES)
    if (full.startsWith(c.dial) && (!best || c.dial.length > best.dial.length)) best = c;
  return best;
}

/** Saved number -> what to show in the form: 971501234567 -> { country: "AE", local: "501234567" } */
export function splitMobile(full: string | null | undefined): { country: string; local: string } {
  if (!full) return { country: DEFAULT_COUNTRY, local: "" };
  const c = countryForNumber(full);
  return c ? { country: c.iso, local: full.slice(c.dial.length) } : { country: DEFAULT_COUNTRY, local: full };
}
