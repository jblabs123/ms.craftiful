import { PAGE_SIZE } from '@craftiful/shared';
import type { Paged } from '@craftiful/shared';
import { dbError } from './errors.ts';

type Result = { data: unknown[] | null; error: { message: string; code?: string } | null; count?: number | null };
/** A Supabase list query that was selected with `count: 'exact'`. */
type ListQuery = PromiseLike<Result> & { range(from: number, to: number): PromiseLike<Result> };

/** The page asked for in the URL, or null. Owner apps built before paging send no page and expect a plain list. */
export function pageParam(raw: unknown): number | null {
  if (raw === undefined) return null;
  const n = Math.trunc(Number(raw));
  return n >= 1 && n <= 1_000_000 ? n : 1;
}

/**
 * Loads one page. If it no longer exists (rows were removed or a filter changed), the last page is returned instead.
 * @param build makes a fresh query each time, because a Supabase query can only be run once
 */
export async function loadPage<Row, T>(build: () => unknown, page: number, map: (row: Row) => T): Promise<Paged<T>> {
  const run = async (p: number) => {
    const { data, error, count } = await (build() as ListQuery).range((p - 1) * PAGE_SIZE, p * PAGE_SIZE - 1);
    // PGRST103: the page starts after the last row.
    if (error && !(error.code === 'PGRST103' && p > 1)) throw dbError(error);
    return { page: p, rows: (data ?? []) as Row[], total: count ?? 0 };
  };
  let result = await run(page);
  if (result.rows.length === 0 && page > 1) {
    result = await run(1);
    const last = Math.min(page, Math.ceil(result.total / PAGE_SIZE));
    if (last > 1) result = await run(last);
  }
  return { items: result.rows.map(map), total: result.total, page: result.page, page_size: PAGE_SIZE };
}
