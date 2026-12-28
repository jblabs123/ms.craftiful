import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { Paged, ServerEvents } from '@craftiful/shared';
import { errorMessage } from './api';
import { useLiveLoad } from './owner';
import { Button, ErrorText, s } from './ui';

/** Loads one page of a list, again on focus and whenever one of the live events arrives. */
export function usePaged<T>(events: (keyof ServerEvents)[], fetchPage: (page: number) => Promise<Paged<T>>) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<T> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);

  const load = useCallback(() => {
    // Only the newest request counts; an older, slower one must not replace it.
    const id = ++latest.current;
    fetchPage(page)
      .then((d) => {
        if (id !== latest.current) return;
        setData(d);
        setError(null);
      })
      .catch((e) => id === latest.current && setError(errorMessage(e)))
      .finally(() => id === latest.current && setRefreshing(false));
  }, [fetchPage, page]);
  useLiveLoad(events, load);
  useEffect(load, [load]);

  const refresh = () => {
    setRefreshing(true);
    load();
  };
  return { data, error, refreshing, refresh, load, setPage };
}

export function PageFooter({ data, noun, error, onPage }: { data: Paged<unknown>; noun: string; error?: string | null; onPage: (page: number) => void }) {
  const { page, page_size, total } = data;
  const last = Math.max(1, Math.ceil(total / page_size));
  if (total === 0) return null;
  return (
    <View style={{ gap: 6, paddingVertical: 8 }}>
      <ErrorText>{error}</ErrorText>
      {last > 1 && (
        <View style={s.between}>
          <Button title="Previous" kind="ghost" small disabled={page <= 1} onPress={() => onPage(page - 1)} />
          <Text style={s.text}>
            Page {page} of {last}
          </Text>
          <Button title="Next" kind="ghost" small disabled={page >= last} onPress={() => onPage(page + 1)} />
        </View>
      )}
      <Text style={[s.muted, { textAlign: 'center' }]}>
        {total} {noun}
      </Text>
    </View>
  );
}
