const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Props = {
  prefix: string; // field names become <prefix>_day, <prefix>_month, <prefix>_year
  label: string;
  years: string[];
  day?: string;
  month?: string;
  year?: string;
  required?: boolean;
};

/** Day / Month / Year dropdowns, so dates are always dd/mm/yyyy on every phone */
export function DateParts({ prefix, label, years, day = "", month = "", year = "", required }: Props) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="grid grid-cols-[1fr_1.3fr_1.3fr] gap-2">
        <select name={`${prefix}_day`} aria-label="Day" className="input" defaultValue={day} required={required}>
          <option value="">Day</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select name={`${prefix}_month`} aria-label="Month" className="input" defaultValue={month} required={required}>
          <option value="">Month</option>
          {MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
        </select>
        <select name={`${prefix}_year`} aria-label="Year" className="input" defaultValue={year} required={required}>
          <option value="">Year</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
    </fieldset>
  );
}

/** Time in 15-minute steps, shown as 6:30 pm, sent as 18:30 */
export function TimeSelect({ name, label, value = "" }: { name: string; label: string; value?: string }) {
  const options: { v: string; t: string }[] = [];
  for (let h = 5; h <= 23; h++)
    for (const m of [0, 15, 30, 45]) {
      const v = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      const t = `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
      options.push({ v, t });
    }
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <select id={name} name={name} className="input" defaultValue={value} required>
        <option value="" disabled>Choose time…</option>
        {options.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
    </div>
  );
}
