import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { fetchAll } from "@/lib/fetch-all";
import { ageFrom } from "@/lib/format";
import { BLOOD_GROUPS, STATUS_LABEL, type ComplaintStatus, type Member } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Reports" };

type Bar = { label: string; value: number };

/** Simple horizontal bars: one colour, the number written at the end, biggest first unless order matters */
function BarChart({ title, bars, note, color = "bg-brand-600" }: { title: string; bars: Bar[]; note?: string; color?: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const total = bars.reduce((n, b) => n + b.value, 0);
  return (
    <section className="card">
      <h2 className="font-semibold">{title}</h2>
      {note && <p className="text-xs text-slate-500">{note}</p>}
      {total === 0 ? <p className="mt-3 text-sm text-slate-500">No data yet.</p> : (
        <ul className="mt-3 space-y-2">
          {bars.map((b) => (
            <li key={b.label} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2 text-sm">
              <span className="truncate text-slate-700">{b.label}</span>
              <span className="h-3 overflow-hidden rounded-full bg-slate-100">
                <span className={`block h-full rounded-full ${color}`} style={{ width: `${(b.value / max) * 100}%` }} />
              </span>
              <span className="text-right font-semibold tabular-nums">{b.value}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function tally<T>(rows: T[], key: (r: T) => string | null | undefined) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export default async function Reports() {
  const { supabase } = await requireAdmin();
  type P = Pick<Member, "date_of_birth" | "gender" | "blood_group" | "is_volunteer">;
  const [people, houses, complaints] = await Promise.all([
    fetchAll<P>((a, b) => supabase.from("members").select("date_of_birth, gender, blood_group, is_volunteer").order("id").range(a, b)),
    fetchAll<{ local_area: string | null; members: { count: number }[] }>((a, b) => supabase.from("households").select("local_area, members(count)").order("id").range(a, b)),
    fetchAll<{ category: string; status: string }>((a, b) => supabase.from("complaints").select("category, status").order("id").range(a, b)),
  ]);

  const ageBands: [string, number, number][] = [
    ["0–5", 0, 5], ["6–17", 6, 17], ["18–29", 18, 29], ["30–44", 30, 44], ["45–59", 45, 59], ["60–74", 60, 74], ["75+", 75, 200],
  ];
  const ages = people.map((p) => ageFrom(p.date_of_birth));
  const ageBars: Bar[] = ageBands.map(([label, lo, hi]) => ({ label, value: ages.filter((a) => a !== null && a >= lo && a <= hi).length }));
  const noDob = ages.filter((a) => a === null).length;

  const g = tally(people, (p) => p.gender);
  const genderBars: Bar[] = ["Male", "Female", "Other"].map((label) => ({ label, value: g.get(label) ?? 0 }));

  const bg = tally(people, (p) => p.blood_group);
  const bloodBars: Bar[] = BLOOD_GROUPS.map((label) => ({ label, value: bg.get(label) ?? 0 }));
  const noBlood = people.filter((p) => !p.blood_group).length;

  const areas = tally(houses ?? [], (h) => h.local_area?.trim() || "Area not given");
  const areaBars: Bar[] = [...areas].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 12);

  const sizes = tally(houses ?? [], (h) => {
    const n = (h.members as unknown as { count: number }[])?.[0]?.count ?? 0;
    return n >= 7 ? "7+ people" : `${n} ${n === 1 ? "person" : "people"}`;
  });
  const sizeBars: Bar[] = ["0 people", "1 person", "2 people", "3 people", "4 people", "5 people", "6 people", "7+ people"]
    .map((label) => ({ label, value: sizes.get(label) ?? 0 }));

  const cat = tally(complaints ?? [], (c) => c.category);
  const catBars: Bar[] = [...cat].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const st = tally(complaints ?? [], (c) => c.status);
  const statusBars: Bar[] = (Object.keys(STATUS_LABEL) as ComplaintStatus[]).map((s) => ({ label: STATUS_LABEL[s], value: st.get(s) ?? 0 }));

  const volunteers = people.filter((p) => p.is_volunteer).length;

  return (
    <>
      <PageHeader title="Reports" back="/admin/community" subtitle="Live numbers from the register" />
      <div className="mb-4 grid grid-cols-3 gap-3 text-center">
        {[["Houses", houses?.length ?? 0], ["People", people.length], ["Volunteers", volunteers]].map(([l, v]) => (
          <div key={l} className="card p-3"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-slate-600">{l}</p></div>
        ))}
      </div>
      <div className="stagger grid gap-4 lg:grid-cols-2">
        <BarChart title="People by age" bars={ageBars} note={noDob ? `${noDob} people have no birth date` : undefined} />
        <BarChart title="People by gender" bars={genderBars} />
        <BarChart title="Blood groups" bars={bloodBars} color="bg-heart-600" note={noBlood ? `${noBlood} people have no blood group` : undefined} />
        <BarChart title="Family size" bars={sizeBars} note="Number of people in each house" />
        <BarChart title="Houses by area" bars={areaBars} />
        <BarChart title="Requests by type" bars={catBars} color="bg-accent-500" />
        <BarChart title="Requests by status" bars={statusBars} color="bg-accent-500" />
      </div>
    </>
  );
}
