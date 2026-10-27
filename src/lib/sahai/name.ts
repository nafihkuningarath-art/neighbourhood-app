/** "NAFIH KUNINGARATH" -> "Nafih" (for greeting) */
export function firstName(full: string | null | undefined): string {
  const f = (full ?? "").trim().split(/\s+/)[0] ?? "";
  return f ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : "";
}
