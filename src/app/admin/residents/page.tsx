import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showMobile } from "@/lib/format";
import { matches } from "@/lib/search";
import type { Profile } from "@/lib/types";

type FamilyBit = { full_name: string; mobile: string | null; person_code: string };
type Row = Pick<Profile, "id" | "full_name" | "mobile" | "role" | "status" | "is_active"> & { households?: { family_code: string | null; members: FamilyBit[] } | { family_code: string | null; members: FamilyBit[] }[] | null };
const familyOf = (p: Row): FamilyBit[] => { const h = Array.isArray(p.households) ? p.households[0] : p.households; return h?.members ?? []; };
import { PageHeader, StatusBadge } from "@/components/PageHeader";
import { SearchBox } from "@/components/SearchBox";
import { rowsToShow, ShowMore } from "@/components/ShowMore";

export const metadata: Metadata = { title: "People" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "approved", label: "Approved" },
  { key: "pending", label: "Waiting" },
  { key: "off", label: "Turned off" },
  { key: "rejected", label: "Rejected" },
  { key: "admin", label: "Admins" },
];

export default async function Residents({ searchParams }: PageProps<"/admin/residents">) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const q = String(sp.q ?? "");
  const f = FILTERS.some((x) => x.key === sp.f) ? String(sp.f) : "all";
  const { data } = await supabase.from("profiles")
    // family names are only needed while searching
    .select(`id, full_name, mobile, role, status, is_active${q.trim() ? ", households(family_code, members(full_name, mobile, person_code))" : ""}`)
    .order("full_name").returns<Row[]>();

  const rows = (data ?? []).filter((p) => {
    if (f === "approved" && !(p.status === "approved" && p.is_active)) return false;
    if (f === "pending" && p.status !== "pending") return false;
    if (f === "rejected" && p.status !== "rejected") return false;
    if (f === "off" && !(p.status === "approved" && !p.is_active)) return false;
    if (f === "admin" && p.role !== "admin") return false;
    return matches(q, [p.full_name, p.mobile, ...familyOf(p).flatMap((m) => [m.full_name, m.mobile, m.person_code])]);
  });

  const show = rowsToShow(sp.show);

  return (
    <>
      <PageHeader title="People" subtitle="Everyone who has registered an account" />
      <SearchBox q={q} placeholder="Search any name (also family members), mobile or PC- code…" extra={f !== "all" ? { f } : undefined} />
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {FILTERS.map((x) => (
          <Link prefetch={false} key={x.key} href={{ pathname: "/admin/residents", query: { ...(q ? { q } : {}), ...(x.key !== "all" ? { f: x.key } : {}) } }}
            className={`badge shrink-0 px-3.5 py-1.5 text-sm ${f === x.key ? "bg-brand-700 text-white" : "bg-surface text-slate-700 ring-1 ring-slate-200"}`}>
            {x.label}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="card text-sm text-slate-500">No one found.</p>
      ) : (
        <ul className="list-card stagger">
          {rows.slice(0, show).map((p) => (
            <li key={p.id}>
              <Link prefetch={false} href={`/admin/residents/${p.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-medium">
                    {p.full_name}
                    {p.role === "admin" && <ShieldCheck className="size-4 text-brand-700" aria-label="Admin" />}
                  </p>
                  <p className="text-sm text-slate-500">{showMobile(p.mobile)}</p>
                  {q.trim() && !matches(q, [p.full_name, p.mobile]) && (
                    <p className="truncate text-xs font-medium text-brand-700">
                      Family member: {familyOf(p).filter((m) => matches(q, [m.full_name, m.mobile, m.person_code])).map((m) => m.full_name).join(", ")}
                    </p>
                  )}
                </div>
                <StatusBadge status={p.status} active={p.is_active} />
                <ChevronRight className="size-5 shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ShowMore path="/admin/residents" query={{ ...(q ? { q } : {}), ...(f !== "all" ? { f } : {}) }} shown={show} total={rows.length} />
    </>
  );
}
