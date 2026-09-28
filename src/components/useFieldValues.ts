import type { FormState } from "@/lib/types";

/** Value to show in a field: what they typed before an error, else the saved value */
export function useFieldValues(state: FormState) {
  const key = state?.values?.__t ?? "init";
  const v = (name: string, fallback?: string | null) => state?.values?.[name] ?? fallback ?? "";
  return { key, v };
}
