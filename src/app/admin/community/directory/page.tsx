import type { Metadata } from "next";
import Link from "next/link";
import { Droplet, HandHeart, Phone } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { ageFrom, showMobile } from "@/lib/format";
import { BLOOD_GROUPS } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { rowsToShow, ShowMore } from "@/components/ShowMore";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Blood & volunteers" };

type Row = {
  id: string; full_name: string; mobile: string | null; date_of_birth: string | null; blood_group: string | null;
  is_volunteer: boolean; volunteer_skills: string | null;
  households: { id: string; house_name: string; family_code: string | null; owner: { mobile: string } | null } | null;
};

export default async function Directory({ searchParams }: PageProps<"/admin/community/directory">) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const blood = (BLOOD_GROUPS as readonly string[]).includes(String(sp.blood)) ? String(sp.blood) : "";
  const volunteers = sp.vol === "1";

  const show = rowsToShow(sp.show);
  let q = supabase.from("members")
    .select("id, full_name, mobile, date_of_birth, blood_group, is_volunteer, volunteer_skills, households(id, house_name, family_code, owner:profiles(mobile))", { count: "exact" })
    .order("full_name").limit(show);
  if (volunteers) q = q.eq("is_volunteer", true);
  else if (blood) q = q.eq("blood_group", blood);
  else q = q.not("blood_group", "is", null);
  const { data: rows, count } = await q.returns<Row[]>();

  const chip = (href: string, label: string, on: boolean) => (
    <Link prefetch={false} key={href} href={href}
      className={`badge whitespace-nowrap px-3 py-1.5 text-sm ${on ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700"}`}>{label}</Link>
  );
  const base = "/admin/community/directory";

  return (
    <>
      <PageHeader title="Blood & volunteers" back="/admin/community"
        subtitle="Find a blood donor or a helper quickly. Only admins can see this." />
      <nav className="mb-4 flex flex-wrap gap-2">
        {chip(base, "All blood groups", !blood && !volunteers)}
        {BLOOD_GROUPS.map((b) => chip(`${base}?blood=${encodeURIComponent(b)}`, b, blood === b && !volunteers))}
        {chip(`${base}?vol=1`, "🙋 Volunteers", volunteers)}
      </nav>
      <p className="mb-3 text-sm text-slate-500">{count ?? rows?.length ?? 0} people</p>
      {!rows?.length ? (
        <p className="card text-sm text-slate-500">
          No one found. Families can add blood group and &quot;volunteer&quot; when they edit a family member.
        </p>
      ) : (
        <ul className="list-card stagger">
          {rows.map((m) => {
            const phone = m.mobile ?? m.households?.owner?.mobile ?? null;
            const age = ageFrom(m.date_of_birth);
            return (
              <li key={m.id} className="px-4 py-3">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {m.full_name}
                      {m.blood_group && <span className="ml-2 badge bg-red-50 text-heart-600"><Droplet className="size-3" /> {m.blood_group}</span>}
                      {m.is_volunteer && <span className="ml-1 badge bg-brand-50 text-brand-800"><HandHeart className="size-3" /> Volunteer</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {age !== null ? `${age} yrs · ` : ""}
                      {m.households ? <Link prefetch={false} href={`/admin/households/${m.households.id}`} className="text-brand-700">{m.households.house_name}</Link> : "—"}
                      {m.households?.family_code ? ` (${m.households.family_code})` : ""}
                      {phone ? ` · ${showMobile(phone)}` : ""}
                    </p>
                    {m.volunteer_skills && <p className="text-xs text-slate-600">Can help with: {m.volunteer_skills}</p>}
                  </div>
                </div>
                {phone && (
                  <div className="mt-2 flex gap-2">
                    <a href={`tel:+${phone}`} className="btn-secondary btn-sm"><Phone className="size-4" /> Call</a>
                    <WhatsAppButton mobile={phone} text={`Hello ${m.full_name}, this is the ${APP_NAME} committee.`} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ShowMore path={base} query={{ ...(volunteers ? { vol: "1" } : {}), ...(blood ? { blood } : {}) }} shown={show} total={count ?? 0} />
    </>
  );
}
