import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ageFrom, showMobile } from "@/lib/format";
import type { Member } from "@/lib/types";

export function MemberList({ members, hrefBase }: { members: Member[]; hrefBase: string }) {
  if (members.length === 0) return <p className="card text-sm text-slate-500">No family members added yet.</p>;
  return (
    <ul className="list-card stagger">
      {members.map((m) => {
        const age = ageFrom(m.date_of_birth);
        const bits = [m.relation, m.gender, age !== null ? `${age} yrs` : null].filter(Boolean).join(" · ");
        return (
          <li key={m.id}>
            <Link href={`${hrefBase}/${m.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800">
                {m.full_name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-medium">
                  {m.full_name}
                  {m.blood_group && <span className="badge bg-red-50 px-1.5 text-red-700">{m.blood_group}</span>}
                  {m.is_volunteer && <span className="badge bg-leaf-500/15 px-1.5 text-brand-800">Volunteer</span>}
                </p>
                <p className="truncate text-sm text-slate-500">{bits}</p>
                {(m.occupation || m.mobile) && (
                  <p className="truncate text-xs text-slate-400">
                    {[m.occupation, m.mobile ? showMobile(m.mobile) : null].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              <ChevronRight className="size-5 shrink-0 text-slate-400" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
