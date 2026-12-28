import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Paged } from '@craftiful/shared';
import { errorMessage } from '../api';

/** Loads one page of a list. The page number lives in the URL, so Back from an order returns to the same page. */
export function usePaged<T>(fetchPage: (page: number) => Promise<Paged<T>>) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const [data, setData] = useState<Paged<T> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const load = useCallback(() => {
    // Only the newest request counts; an older, slower one must not replace it.
    const id = ++latest.current;
    setLoading(true);
    fetchPage(page)
      .then((d) => {
        if (id !== latest.current) return;
        setData(d);
        setError(null);
      })
      .catch((e) => id === latest.current && setError(errorMessage(e)))
      .finally(() => id === latest.current && setLoading(false));
  }, [fetchPage, page]);
  useEffect(load, [load]);

  const goTo = (next: number) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (next > 1) p.set('page', String(next));
      else p.delete('page');
      return p;
    });
    window.scrollTo({ top: 0 });
  };

  return { data, error, loading, load, goTo };
}

/** Filters kept in the URL. Changing one starts again at the first page. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const setFilter = (next: Record<string, string>) =>
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
      p.delete('page');
      return p;
    });
  return { get: (key: string) => params.get(key) ?? '', setFilter };
}

export function UnreadFilter({ unread, count, onChange }: { unread: boolean; count: number; onChange: (unread: boolean) => void }) {
  return (
    <div className="status-filter">
      <button className={unread ? '' : 'active'} aria-pressed={!unread} onClick={() => onChange(false)}>
        All
      </button>
      <button className={unread ? 'active' : ''} aria-pressed={unread} onClick={() => onChange(true)}>
        Unread <span className="count">{count}</span>
      </button>
    </div>
  );
}

export function SearchForm({ value, placeholder, onSearch }: { value: string; placeholder: string; onSearch: (q: string) => void }) {
  const [q, setQ] = useState(value);
  useEffect(() => setQ(value), [value]);
  return (
    <form
      className="row search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(q.trim());
      }}
    >
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      <button className="btn secondary">Search</button>
      {value && (
        <button type="button" className="btn ghost" onClick={() => onSearch('')}>
          Clear
        </button>
      )}
    </form>
  );
}

/** First, last and the pages around the current one; null is a gap. */
function pageNumbers(page: number, last: number): (number | null)[] {
  const shown = [...new Set([1, page - 1, page, page + 1, last])].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  return shown.flatMap((n, i) => {
    const gap = i > 0 ? n - shown[i - 1] : 1;
    if (gap === 2) return [n - 1, n];
    return gap > 2 ? [null, n] : [n];
  });
}

export function Pagination({ data, noun, onPage }: { data: Paged<unknown>; noun: string; onPage: (page: number) => void }) {
  const { page, page_size, total, items } = data;
  const last = Math.max(1, Math.ceil(total / page_size));
  if (total === 0) return null;
  const first = (page - 1) * page_size + 1;
  return (
    <div className="pagination">
      <span className="muted">
        Showing {first}–{first + items.length - 1} of {total} {noun}
      </span>
      {last > 1 && (
        <nav aria-label="Pages">
          <button disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Previous
          </button>
          {pageNumbers(page, last).map((n, i) =>
            n === null ? (
              <span key={`gap-${i}`}>…</span>
            ) : (
              <button key={n} className={n === page ? 'active' : ''} aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)}>
                {n}
              </button>
            ),
          )}
          <button disabled={page >= last} onClick={() => onPage(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
