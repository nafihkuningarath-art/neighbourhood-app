import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Download } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showMobile } from "@/lib/format";
import { matches } from "@/lib/search";
import type { Household } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { SearchBox } from "@/components/SearchBox";

export const metadata: Metadata = { title: "Houses" };

type Row = Household & {
  owner: { full_name: string; mobile: string } | null;
  members: { full_name: string; mobile: string | null; person_code: string }[];
};

export default async function Households({ searchParams }: PageProps<"/admin/households">) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const q = String(sp.q ?? "");
  const onlyIncomplete = sp.f === "incomplete";
  const { data } = await supabase
    .from("households")
    .select("*, owner:profiles(full_name, mobile), members(full_name, mobile, person_code)")
    .order("house_name")
    .returns<Row[]>();

  const isIncomplete = (h: Row) => !h.family_size || h.members.length < h.family_size;
  const incompleteCount = (data ?? []).filter(isIncomplete).length;
  const rows = (data ?? []).filter((h) => (!onlyIncomplete || isIncomplete(h)) &&
    matches(q, [h.house_name, h.house_number, h.family_code, h.address, h.local_area, h.extra_contact,
      h.owner?.full_name, h.owner?.mobile, ...h.members.flatMap((m) => [m.full_name, m.mobile, m.person_code])]),
  );

  return (
    <>
      <PageHeader title="Houses" subtitle={`${rows.length} of ${data?.length ?? 0} houses`}
        action={<Link href="/admin/download" className="btn-secondary btn-sm"><Download className="size-4" /> Excel</Link>} />
      <SearchBox q={q} placeholder="Search name, house no., PC- code, phone…" extra={onlyIncomplete ? { f: "incomplete" } : undefined} />
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {[{ key: "", label: "All houses" }, { key: "incomplete", label: `Incomplete families (${incompleteCount})` }].map((x) => (
          <Link key={x.key} href={{ pathname: "/admin/households", query: { ...(q ? { q } : {}), ...(x.key ? { f: x.key } : {}) } }}
            className={`badge shrink-0 px-3.5 py-1.5 text-sm ${(onlyIncomplete ? "incomplete" : "") === x.key ? "bg-brand-700 text-white" : "bg-surface text-slate-700 ring-1 ring-slate-200"}`}>
            {x.label}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="card text-sm text-slate-500">{q ? "No houses match your search." : "No houses registered yet."}</p>
      ) : (
        <ul className="list-card stagger">
          {rows.map((h) => (
            <li key={h.id}>
              <Link href={`/admin/households/${h.id}`} prefetch={false} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50">
                <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-brand-100 px-2 text-sm font-bold text-brand-800">
                  {h.house_number ?? "—"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{h.house_name}
                    {h.family_code && <span className="ml-2 text-xs font-semibold text-accent-700">{h.family_code}</span>}
                  </p>
                  <p className="truncate text-sm text-slate-500">
                    {h.owner?.full_name} · {showMobile(h.owner?.mobile)} · {h.members.length}{h.family_size ? `/${h.family_size}` : ""} members
                  </p>
                  {h.family_size && h.members.length < h.family_size && <span className="mt-1 badge bg-accent-50 text-accent-700">{h.family_size - h.members.length} to add</span>}
                  {!h.family_size && <span className="mt-1 badge bg-slate-100 text-slate-600">Family size not given</span>}
                </div>
                <ChevronRight className="size-5 shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
