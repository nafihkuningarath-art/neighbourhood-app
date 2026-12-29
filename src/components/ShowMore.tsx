import Link from "next/link";

export const PAGE_ROWS = 60;

/** How many rows to show, from the link (?show=120). Always between 60 and 3000. */
export function rowsToShow(value: string | string[] | undefined) {
  const n = Number(value);
  return Number.isInteger(n) ? Math.min(3000, Math.max(PAGE_ROWS, n)) : PAGE_ROWS;
}

/** Button under a long list. Showing 60 rows at a time keeps the page quick on every phone. */
export function ShowMore({ path, query, shown, total }: { path: string; query: Record<string, string>; shown: number; total: number }) {
  if (total <= shown) return null;
  return (
    <Link href={{ pathname: path, query: { ...query, show: String(shown + PAGE_ROWS) } }} prefetch={false} scroll={false} className="btn-secondary mt-4 w-full">
      Show more ({total - shown} left)
    </Link>
  );
}
