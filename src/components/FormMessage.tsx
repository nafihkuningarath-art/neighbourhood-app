import { CircleAlert, CircleCheck } from "lucide-react";
import type { FormState } from "@/lib/types";

export function FormMessage({ state }: { state: FormState }) {
  if (state?.error)
    return (
      <p role="alert" className="flex animate-rise items-start gap-2 rounded-2xl bg-red-50 px-3.5 py-3 text-sm text-red-800">
        <CircleAlert className="mt-0.5 size-4 shrink-0" /> {state.error}
      </p>
    );
  if (state?.ok)
    return (
      <p role="status" className="flex animate-rise items-start gap-2 rounded-2xl bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
        <CircleCheck className="mt-0.5 size-4 shrink-0" /> <span className="break-words">{state.ok}</span>
      </p>
    );
  return null;
}
