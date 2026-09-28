"use client";

import { useRef, useState } from "react";
import { COUNTRIES, DEFAULT_COUNTRY, countryByIso, type Country } from "@/lib/countries";

type Props = {
  id: string;
  name: string; // the number is sent as "<name>", the country as "<name>_country"
  label: string;
  defaultCountry?: string;
  defaultValue?: string; // local digits, without the country code
  required?: boolean;
  autoComplete?: string;
  hint?: string;
};

/** Keeps digits only and drops the leading 0; a pasted "+971 50…" / "00971 50…" loses the country code */
function cleanDigits(raw: string, c: Country) {
  let d = raw.replace(/\D/g, "");
  const plus = raw.trim().startsWith("+") || d.startsWith("00");
  d = d.replace(/^00/, "");
  if (plus && d.startsWith(c.dial) && d.length > c.max) d = d.slice(c.dial.length);
  return d.replace(/^0/, "").slice(0, c.max);
}

/** Country code dropdown + mobile number box */
export function PhoneInput({ id, name, label, defaultCountry, defaultValue, required, autoComplete, hint }: Props) {
  const [iso, setIso] = useState(countryByIso(defaultCountry) ? defaultCountry! : DEFAULT_COUNTRY);
  const country = countryByIso(iso)!;
  const numberRef = useRef<HTMLInputElement>(null);

  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="flex gap-2">
        <label htmlFor={`${id}_country`} className="sr-only">Country code</label>
        <select id={`${id}_country`} name={`${name}_country`} value={iso} className="input w-36 shrink-0 px-2.5 sm:w-48"
          onChange={(e) => {
            const next = countryByIso(e.target.value)!;
            setIso(next.iso);
            if (numberRef.current) numberRef.current.value = numberRef.current.value.slice(0, next.max);
          }}>
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.iso}>{c.flag} {c.name} +{c.dial}</option>
          ))}
        </select>
        <input ref={numberRef} id={id} name={name} type="tel" inputMode="numeric" autoComplete={autoComplete}
          required={required} maxLength={country.max} className="input min-w-0 flex-1" defaultValue={defaultValue}
          placeholder={country.min === country.max ? `${country.max} digits` : `${country.min}–${country.max} digits`}
          onPaste={(e) => {
            e.preventDefault();
            e.currentTarget.value = cleanDigits(e.clipboardData.getData("text"), country);
          }}
          onInput={(e) => {
            const cleaned = cleanDigits(e.currentTarget.value, country);
            if (cleaned !== e.currentTarget.value) e.currentTarget.value = cleaned;
          }} />
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
