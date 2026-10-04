import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ageFrom, showMobile, showWork } from "@/lib/format";
import type { Member } from "@/lib/types";

export function MemberList({ members, hrefBase, photos = {} }: { members: Member[]; hrefBase: string; photos?: Record<string, string> }) {
  if (members.length === 0) return <p className="card text-sm text-slate-500">No family members added yet.</p>;
  return (
    <ul className="list-card stagger">
      {members.map((m) => {
        const age = ageFrom(m.date_of_birth);
        const bits = [m.relation, m.gender, age !== null ? `${age} yrs` : null].filter(Boolean).join(" · ");
        const url = m.photo_path ? photos[m.photo_path] : undefined;
        const missing = [!m.photo_path && "Photo", age !== null && age >= 5 && !m.id_path && "ID", age === null && "Birth date"]
          .filter(Boolean) as string[];
        return (
          <li key={m.id}>
            <Link href={`${hrefBase}/${m.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50">
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt="" className="size-11 shrink-0 rounded-full object-cover ring-1 ring-slate-200" />
              ) : (
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800">
                  {m.full_name.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 font-medium">
                  <span className="truncate">{m.full_name}</span>
                  <span className="badge bg-brand-50 px-1.5 font-mono text-[10px] text-brand-800">{m.person_code}</span>
                  {m.blood_group && <span className="badge bg-red-50 px-1.5 text-red-700">{m.blood_group}</span>}
                  {m.is_volunteer && <span className="badge bg-leaf-500/15 px-1.5 text-brand-800">Volunteer</span>}
                </p>
                <p className="truncate text-sm text-slate-500">{bits}</p>
                {(showWork(m) || m.mobile) && (
                  <p className="truncate text-xs text-slate-400">
                    {[showWork(m), m.mobile ? showMobile(m.mobile) : null].filter(Boolean).join(" · ")}
                  </p>
                )}
                {missing.length > 0 && (
                  <p className="mt-1 text-xs font-semibold text-accent-700">Add: {missing.join(", ")}</p>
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
