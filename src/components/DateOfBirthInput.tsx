import { DateParts } from "./DateParts";

type Props = { day?: string; month?: string; year?: string };

/** Date of birth as 3 dropdowns (Day / Month / Year), so it is always dd/mm/yyyy on every phone */
export function DateOfBirthInput({ day = "", month = "", year = "" }: Props) {
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => String(thisYear - i));
  return <DateParts prefix="dob" label="Date of birth" years={years} day={day} month={month} year={year} />;
}

/** "2016-05-10" -> { day: "10", month: "5", year: "2016" } */
export function splitDob(iso: string | null | undefined) {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return { day: "", month: "", year: "" };
  return { day: String(Number(m[3])), month: String(Number(m[2])), year: m[1] };
}
