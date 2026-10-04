import { IdCard, Phone } from "lucide-react";
import { ageFrom, showMobile, showWork } from "@/lib/format";
import { ID_LABEL, type Member } from "@/lib/types";

/**
 * One person, as the committee sees them: photo, PJ code, age, ID proof, work.
 * idUrl: link to the ID photo — pass it ONLY on admin/owner pages.
 */
export function PersonCard({ m, photoUrl, idUrl, children }: {
  m: Member; photoUrl?: string; idUrl?: string; children?: React.ReactNode;
}) {
  const age = ageFrom(m.date_of_birth);
  const needsId = age !== null && age >= 5;
  const work = showWork(m);
  return (
    <div className="flex items-start gap-3">
      {photoUrl ? (
        <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt={m.full_name} className="size-16 rounded-2xl object-cover ring-1 ring-slate-200" />
        </a>
      ) : (
        <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-accent-50 text-center text-[10px] font-semibold text-accent-700 ring-1 ring-accent-200">No photo</span>
      )}
      <div className="min-w-0 flex-1 text-sm">
        <p className="flex flex-wrap items-center gap-1.5 text-base font-semibold">
          {m.full_name} <span className="badge bg-brand-50 font-mono text-brand-800">{m.person_code}</span>
        </p>
        <p className="text-slate-600">
          {[m.relation, m.gender, age !== null ? `${age} yrs` : "age missing", m.blood_group].filter(Boolean).join(" · ")}
        </p>
        {m.mobile && <a href={`tel:+${m.mobile}`} className="inline-flex items-center gap-1 text-brand-700"><Phone className="size-3.5" /> {showMobile(m.mobile)}</a>}
        {work && <p className="text-slate-600">{work}</p>}
        {needsId && (
          m.id_type ? (
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-slate-700">
              <span className="inline-flex items-center gap-1"><IdCard className="size-4 text-brand-700" /> {ID_LABEL[m.id_type]} ••{m.id_last4}</span>
              {idUrl ? <a href={idUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">View ID photo</a>
                : !m.id_path && <span className="badge bg-accent-50 text-accent-700">ID photo missing</span>}
            </p>
          ) : <span className="badge mt-1 bg-accent-50 text-accent-700">ID proof missing</span>
        )}
        {children}
      </div>
    </div>
  );
}
