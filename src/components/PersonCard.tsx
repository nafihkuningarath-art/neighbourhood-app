import { Phone, UserRound } from "lucide-react";
import { ageFrom, showMobile, showWork } from "@/lib/format";
import { HEALTH_LABEL, MARITAL_LABEL, type Member } from "@/lib/types";

/** One person, as the committee sees them: photo, PJ code, age, work. */
export function PersonCard({ m, photoUrl, children }: {
  m: Member; photoUrl?: string; children?: React.ReactNode;
}) {
  const age = ageFrom(m.date_of_birth);
  const work = showWork(m);
  return (
    <div className="flex items-start gap-3">
      {photoUrl ? (
        <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt={m.full_name} loading="lazy" decoding="async" className="h-20 w-16 rounded-2xl object-cover ring-1 ring-slate-200" />
        </a>
      ) : (
        <span aria-hidden className="flex h-20 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-300 ring-1 ring-slate-200"><UserRound className="size-9" /></span>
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
        {(m.marital_status || m.health_status) && (
          <p className="text-slate-600">
            {[m.marital_status ? MARITAL_LABEL[m.marital_status] : null, m.health_status ? HEALTH_LABEL[m.health_status] : null].filter(Boolean).join(" · ")}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
