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
  members: { full_name: string; mobile: string | null }[];
};

export default async function Households({ searchParams }: PageProps<"/admin/households">) {
  const { supabase } = await requireAdmin();
  const q = String((await searchParams).q ?? "");
  const { data } = await supabase
    .from("households")
    .select("*, owner:profiles(full_name, mobile), members(full_name, mobile)")
    .order("house_name")
    .returns<Row[]>();

  const rows = (data ?? []).filter((h) =>
    matches(q, [h.house_name, h.house_number, h.family_code, h.address, h.local_area, h.extra_contact,
      h.owner?.full_name, h.owner?.mobile, ...h.members.flatMap((m) => [m.full_name, m.mobile])]),
  );

  return (
    <>
      <PageHeader title="Houses" subtitle={`${rows.length} of ${data?.length ?? 0} houses`}
        action={<Link href="/admin/download" className="btn-secondary btn-sm"><Download className="size-4" /> Excel</Link>} />
      <SearchBox q={q} placeholder="Search name, house no., PC- code, phone…" />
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
                    {h.owner?.full_name} · {showMobile(h.owner?.mobile)} · {h.members.length} members
                  </p>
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
