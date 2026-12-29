import "server-only";

const PAGE = 1000; // the database never returns more than 1000 rows in one go

/** Reads every row, 1000 at a time. The query must have a fixed order (e.g. by id). */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>, max = 20000): Promise<T[]> {
  const out: T[] = [];
  while (out.length < max) {
    const { data, error } = await page(out.length, Math.min(out.length + PAGE, max) - 1);
    if (error) break;
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}
