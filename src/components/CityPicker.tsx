"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, MapPin, Search, X } from "lucide-react";
import { COUNTRIES, countryByIso } from "@/lib/countries";

/** City list (biggest first) per country, loaded once when needed */
type CityData = Record<string, string[]>;
let cache: Promise<CityData> | null = null;
function loadCities() {
  cache ??= fetch("/data/cities.json").then((r) => r.json() as Promise<CityData>).catch(() => ({}));
  return cache;
}

const plain = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

type Option = { city: string; iso: string };

/**
 * Type a few letters ("So") and pick "Sohar, Oman" from the list.
 * scope "abroad": cities in our 18 countries (not India). scope "local": cities in India.
 * Sends work_city (+ work_country for abroad). A place that isn't in the list can still be used.
 */
export function CityPicker({ scope, city: savedCity, country: savedCountry }: {
  scope: "abroad" | "local"; city?: string | null; country?: string | null;
}) {
  const [data, setData] = useState<CityData | null>(null);
  const [text, setText] = useState(savedCity ? (scope === "abroad" && savedCountry ? `${savedCity}, ${countryByIso(savedCountry)?.name ?? ""}` : savedCity) : "");
  const [picked, setPicked] = useState<Option | null>(savedCity ? { city: savedCity, iso: scope === "abroad" ? savedCountry ?? "" : "IN" } : null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [ownCountry, setOwnCountry] = useState("");
  const listId = useId();
  const needRef = useRef<HTMLInputElement>(null);

  useEffect(() => { loadCities().then(setData); }, []);

  const countries = useMemo(() => (scope === "abroad" ? COUNTRIES.filter((c) => c.iso !== "IN") : COUNTRIES.filter((c) => c.iso === "IN")), [scope]);
  const query = plain(text.split(",")[0].trim());

  const options = useMemo(() => {
    if (!data || query.length < 1 || picked) return [] as Option[];
    const starts: Option[] = [], has: Option[] = [];
    for (const c of countries)
      for (const city of data[c.iso] ?? []) {
        const p = plain(city);
        if (p.startsWith(query)) starts.push({ city, iso: c.iso });
        else if (query.length >= 3 && p.includes(query)) has.push({ city, iso: c.iso });
      }
    // Gulf countries first (most people from our area work there), then the rest
    const gulf = ["AE", "SA", "QA", "OM", "KW", "BH"];
    const rank = (o: Option) => (gulf.includes(o.iso) ? 0 : 1);
    starts.sort((a, b) => rank(a) - rank(b));
    return [...starts, ...has].slice(0, 8);
  }, [data, query, countries, picked]);

  const typedOwn = !picked && text.trim().length >= 2;
  const finalCity = picked ? picked.city : typedOwn ? text.trim() : "";
  const finalCountry = scope === "abroad" ? (picked ? picked.iso : ownCountry) : "";
  const valid = !!finalCity && (scope === "local" || !!finalCountry);

  useEffect(() => {
    needRef.current?.setCustomValidity(valid ? "" : scope === "abroad"
      ? (typedOwn ? "Please choose the country for this city." : "Please type the city and pick it from the list.")
      : "Please type the town / city and pick it from the list.");
  }, [valid, typedOwn, scope]);

  function choose(o: Option) {
    setPicked(o);
    setText(scope === "abroad" ? `${o.city}, ${countryByIso(o.iso)?.name ?? ""}` : o.city);
    setOpen(false);
  }

  return (
    <div className="relative">
      <label className="label" htmlFor={`${listId}-input`}>{scope === "abroad" ? "Work place: city, country" : "Work place: town / city"}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
        <input
          id={`${listId}-input`}
          role="combobox"
          aria-expanded={open && options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          className="input pr-10 pl-10"
          placeholder={scope === "abroad" ? "Type the city, e.g. So… → Sohar, Oman" : "Type the town, e.g. Kal… → Kalpetta"}
          value={text}
          onChange={(e) => { setText(e.target.value); setPicked(null); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!open || !options.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, options.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter") { e.preventDefault(); choose(options[active]); }
          }}
        />
        {text && (
          <button type="button" aria-label="Clear" onClick={() => { setText(""); setPicked(null); setOpen(true); }}
            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100">
            <X className="size-4" />
          </button>
        )}
      </div>

      {open && options.length > 0 && (
        <ul id={listId} role="listbox" className="mt-1 max-h-72 w-full overflow-auto rounded-2xl border border-slate-200 bg-surface py-1 shadow-lg animate-fade">
          {options.map((o, i) => {
            const c = countryByIso(o.iso);
            return (
              <li key={`${o.iso}-${o.city}`} role="option" aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); choose(o); }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-2 px-4 py-2.5 text-sm ${i === active ? "bg-brand-50" : ""}`}>
                <MapPin className="size-4 shrink-0 text-brand-700" />
                <span className="font-semibold">{o.city}</span>
                {scope === "abroad" && <span className="text-slate-500">{c?.flag} {c?.name}</span>}
              </li>
            );
          })}
        </ul>
      )}

      {picked && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="size-3.5" /> {picked.city}{scope === "abroad" ? `, ${countryByIso(picked.iso)?.name}` : ""}</p>}
      {typedOwn && !options.length && data && (
        <div className="mt-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
          {scope === "abroad" ? (
            <>
              <p className="mb-2">&quot;{text.trim()}&quot; is not in our list. Choose its country to use it:</p>
              <select className="input" value={ownCountry} onChange={(e) => setOwnCountry(e.target.value)} aria-label="Country">
                <option value="">Choose country…</option>
                {countries.map((c) => <option key={c.iso} value={c.iso}>{c.flag} {c.name}</option>)}
              </select>
            </>
          ) : <p>&quot;{text.trim()}&quot; is not in our list — it will be saved as you typed it.</p>}
        </div>
      )}

      <input type="hidden" name="work_city" value={finalCity} />
      {scope === "abroad" && <input type="hidden" name="work_country" value={finalCountry} />}
      {/* not read-only on purpose: phones skip read-only fields when checking a form */}
      <input ref={needRef} type="text" aria-hidden tabIndex={-1} value={valid ? "ok" : ""} onChange={() => {}}
        className="pointer-events-none absolute size-px opacity-0" />
    </div>
  );
}
