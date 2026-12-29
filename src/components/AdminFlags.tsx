import { AlertTriangle, Users } from "lucide-react";
import { Suspense } from "react";
import { faceTwinsFor, type FaceTwin } from "@/lib/face-prints";

/** The look-alike check compares with every registered face, so it loads by itself and never holds up the page */
export function FaceTwinsCheck({ householdId }: { householdId: string }) {
  return (
    <Suspense fallback={<p className="text-xs text-slate-500">Checking for look-alike faces…</p>}>
      <FaceTwinsLoader householdId={householdId} />
    </Suspense>
  );
}

async function FaceTwinsLoader({ householdId }: { householdId: string }) {
  return <FaceTwinsNotice twins={await faceTwinsFor(householdId)} />;
}

/** Warning only: two members may be the same person. The admin decides. */
function FaceTwinsNotice({ twins }: { twins: FaceTwin[] }) {
  if (!twins.length) return null;
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="note">
      <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 shrink-0" /> Face looks the same as someone already registered</p>
      <p className="mt-1 text-xs">It could be the same person registered twice — or relatives, or twins. Please check before approving.</p>
      <ul className="mt-3 space-y-3">
        {twins.map((t) => (
          <li key={t.key} className="grid grid-cols-2 gap-3">
            {[{ n: t.mine.name, s: "This request", p: t.mine.photo }, { n: t.other.name, s: t.other.house, p: t.other.photo }].map((x, i) => (
              <div key={i} className="text-center">
                {x.p
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={x.p} alt="" loading="lazy" className="mx-auto h-28 w-24 rounded-[50%] object-cover ring-1 ring-amber-300" />
                  : <div className="mx-auto h-28 w-24 rounded-[50%] bg-amber-100" />}
                <p className="mt-1 font-medium">{x.n}</p>
                <p className="text-xs text-amber-800">{x.s}</p>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Number changed from 5 to 3" — shown when the family size was edited after the first time */
export function SizeChangedNote({ first, now }: { first: number | null | undefined; now: number | null | undefined }) {
  if (!first || !now || first === now) return null;
  return (
    <p className={`flex items-center gap-2 rounded-2xl p-3 text-sm ${now < first ? "bg-amber-50 text-amber-900 border border-amber-300" : "bg-slate-50 text-slate-700"}`}>
      <Users className="size-4 shrink-0" />
      <span>Family size was changed from <b>{first}</b> to <b>{now}</b>.{now < first ? " They lowered the number. Please check that nobody is left out." : ""}</span>
    </p>
  );
}
