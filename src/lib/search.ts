/** Does any of the values contain the search words? Also matches phone digits. */
export function matches(q: string, values: (string | null | undefined)[]) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const digits = needle.replace(/\D/g, "");
  return values.some((v) => {
    if (!v) return false;
    const hay = v.toLowerCase();
    if (hay.includes(needle)) return true;
    return digits.length >= 4 && hay.replace(/\D/g, "").includes(digits);
  });
}
