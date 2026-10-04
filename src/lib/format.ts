import { countryByIso, countryForNumber } from "./countries";

/** 919876543210 -> +91 98765 43210, 971501234567 -> +971 501234567 */
export function showMobile(m: string | null | undefined) {
  if (!m) return "";
  const c = countryForNumber(m);
  if (!c) return `+${m}`;
  const local = m.slice(c.dial.length);
  if (c.iso === "IN" && local.length === 10) return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  return `+${c.dial} ${local}`;
}

const IST = "Asia/Kolkata";

/** Always dd/mm/yyyy, e.g. 28/09/2026 */
export function showDate(d: string | null | undefined) {
  if (!d) return "—";
  const plain = d.match(/^(\d{4})-(\d{2})-(\d{2})$/); // a date of birth: no time zone games
  if (plain) return `${plain[3]}/${plain[2]}/${plain[1]}`;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: IST })
    .format(new Date(d));
}

/** dd/mm/yyyy, h:mm am/pm in India time, e.g. 28/09/2026, 12:58 pm */
export function showDateTime(d: string | null | undefined) {
  if (!d) return "—";
  const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: IST })
    .format(new Date(d)).toLowerCase();
  return `${showDate(d)}, ${time}`;
}

/** e.g. "Sat, 10/10/2026 · 10:00 am" (India time) */
export function showEventTime(d: string) {
  const date = new Date(d);
  const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: IST }).format(date);
  const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: IST })
    .format(date).toLowerCase();
  return `${weekday}, ${showDate(d)} · ${time}`;
}

export function ageFrom(dob: string | null | undefined) {
  if (!dob) return null;
  const b = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

/** ISO time N hours ago (events stay listed for a few hours after they start) */
export function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

/** "Good morning / afternoon / evening" by India time */
export function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: IST }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Current time in milliseconds (kept here so pages stay simple) */
export function nowMs() {
  return Date.now();
}

/** "Working abroad · Sohar, Oman" / "Working in India · Kalpetta" / "Not working" / "" */
export function showWork(m: { work_status: string | null; work_country: string | null; work_city: string | null; occupation?: string | null }) {
  if (!m.work_status) return "";
  const job = m.occupation ? ` (${m.occupation})` : "";
  if (m.work_status === "not_working") return "Not working";
  if (m.work_status === "local") return `Working in India${m.work_city ? ` · ${m.work_city}` : ""}${job}`;
  const c = countryByIso(m.work_country);
  return `Working abroad · ${m.work_city ?? ""}${c ? `, ${c.name}` : ""}${job}`;
}
