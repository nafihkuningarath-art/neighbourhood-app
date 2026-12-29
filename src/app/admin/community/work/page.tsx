import type { Metadata } from "next";
import Link from "next/link";
import { Phone, Plane, Search, UserRound } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { COUNTRIES, countryByIso } from "@/lib/countries";
import { ageFrom, showMobile, showWork } from "@/lib/format";
import { knownCities, photoLinks } from "@/lib/people-files";
import { WARDS, type Member } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { rowsToShow, ShowMore } from "@/components/ShowMore";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Work & abroad" };

type Row = Member & { households: { id: string; house_name: string; local_area: string | null; owner: { mobile: string } | null } | null };
const ABROAD = COUNTRIES.filter((c) => c.iso !== "IN");

export default async function WorkDirectory({ searchParams }: PageProps<"/admin/community/work">) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const where = ["abroad", "local", "not_working"].includes(String(sp.where)) ? String(sp.where) : "abroad";
  const country = countryByIso(String(sp.country ?? "")) && sp.country !== "IN" ? String(sp.country) : "";
  const city = String(sp.city ?? "").trim().slice(0, 60);
  const ward = (WARDS as readonly string[]).includes(String(sp.ward)) ? String(sp.ward) : "";

  const show = rowsToShow(sp.show);
  let q = supabase.from("members")
    .select("*, households!inner(id, house_name, local_area, owner:profiles(mobile))")
    .eq("work_status", where).order("work_country").order("work_city").order("full_name").limit(show);
  // the same search, but only the place of every person (for the "Sohar, Oman: 12" counts)
  let all = supabase.from("members").select("work_status, work_country, work_city, households!inner(local_area)", { count: "exact" })
    .eq("work_status", where);
  if (where === "abroad" && country) { q = q.eq("work_country", country); all = all.eq("work_country", country); }
  if (where !== "not_working" && city) {
    const like = `%${city.replace(/[%_]/g, "")}%`;
    q = q.ilike("work_city", like); all = all.ilike("work_city", like);
  }
  if (ward) { q = q.eq("households.local_area", ward); all = all.eq("households.local_area", ward); }
  const [{ data: rows }, { data: everyone, count }, cities] = await Promise.all([
    q.returns<Row[]>(), all.returns<Pick<Member, "work_status" | "work_country" | "work_city">[]>(), knownCities(),
  ]);
  const photos = await photoLinks(rows ?? []);

  // Count by place, e.g. "Sohar, Oman: 12"
  const places = new Map<string, number>();
  for (const r of everyone ?? []) {
    const key = r.work_status === "abroad" ? `${r.work_city}, ${countryByIso(r.work_country)?.name ?? ""}` : r.work_city || "—";
    places.set(key, (places.get(key) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader title="Work & abroad" back="/admin/community" subtitle="Find who works where — e.g. everyone in Sohar, Oman." />
      <form className="card mb-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="where">Working</label>
          <select id="where" name="where" defaultValue={where} className="input">
            <option value="abroad">Abroad</option>
            <option value="local">In India</option>
            <option value="not_working">Not working</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="country">Country (abroad)</label>
          <select id="country" name="country" defaultValue={country} className="input">
            <option value="">All countries</option>
            {ABROAD.map((c) => <option key={c.iso} value={c.iso}>{c.flag} {c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="city">City</label>
          <input id="city" name="city" defaultValue={city} list="all-cities" className="input" placeholder="e.g. Sohar" />
          <datalist id="all-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="ward">Their area / ward</label>
          <select id="ward" name="ward" defaultValue={ward} className="input">
            <option value="">All areas</option>
            {WARDS.map((w) => <option key={w}>{w}</option>)}
          </select>
        </div>
        <button className="btn-primary sm:col-span-2"><Search className="size-5" /> Show</button>
      </form>

      {places.size > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {[...places.entries()].sort((a, b) => b[1] - a[1]).map(([p, n]) => (
            <span key={p} className="badge bg-brand-50 px-3 py-1 text-brand-800"><Plane className="size-3" /> {p}: {n}</span>
          ))}
        </div>
      )}
      <p className="mb-3 text-sm text-slate-500">{count ?? rows?.length ?? 0} people</p>
      {!rows?.length ? <p className="card text-sm text-slate-500">No one found.</p> : (
        <ul className="list-card stagger">
          {rows.map((m) => {
            const phone = m.mobile ?? m.households?.owner?.mobile ?? null;
            const age = ageFrom(m.date_of_birth);
            const url = m.photo_path ? photos[m.photo_path] : undefined;
            return (
              <li key={m.id} className="flex items-start gap-3 px-4 py-3">
                {url
                  ? <img src={url} alt="" loading="lazy" decoding="async" className="size-11 shrink-0 rounded-full object-cover" /> // eslint-disable-line @next/next/no-img-element
                  : <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-300 ring-1 ring-slate-200"><UserRound className="size-6" /></span>}
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{m.full_name} <span className="font-mono text-xs text-brand-700">{m.person_code}</span></p>
                  <p className="text-sm text-slate-600">{showWork(m)}</p>
                  <p className="text-xs text-slate-500">
                    {age !== null ? `${age} yrs · ` : ""}
                    {m.households ? <Link prefetch={false} href={`/admin/households/${m.households.id}`} className="text-brand-700">{m.households.house_name}</Link> : "—"}
                    {m.households?.local_area ? ` · ${m.households.local_area}` : ""}
                    {phone ? ` · ${showMobile(phone)}` : ""}
                  </p>
                  {phone && (
                    <div className="mt-2 flex gap-2">
                      <a href={`tel:+${phone}`} className="btn-secondary btn-sm"><Phone className="size-4" /> Call</a>
                      <WhatsAppButton mobile={phone} text={`Hello ${m.full_name}, this is the ${APP_NAME} committee.`} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ShowMore path="/admin/community/work" query={{ where, ...(country ? { country } : {}), ...(city ? { city } : {}), ...(ward ? { ward } : {}) }} shown={show} total={count ?? 0} />
    </>
  );
}
