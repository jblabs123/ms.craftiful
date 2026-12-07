import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { OwnerSummary, ServerEvents } from '@craftiful/shared';
import { api, connectSocket, tokenStore } from './api';

interface OwnerContextValue {
  summary: OwnerSummary | null;
  refreshSummary: () => void;
  on: <K extends keyof ServerEvents>(event: K, fn: ServerEvents[K]) => () => void;
}

const OwnerContext = createContext<OwnerContextValue | null>(null);

export function useOwner() {
  const ctx = useContext(OwnerContext);
  if (!ctx) throw new Error('useOwner must be used inside OwnerProvider');
  return ctx;
}

/** Live connection for the signed-in owner: summary counts + Socket.IO events. */
export function OwnerProvider({ children }: { children: ReactNode }) {
  const [summary, setSummary] = useState<OwnerSummary | null>(null);
  const listeners = useRef(new Map<keyof ServerEvents, Set<(...a: unknown[]) => void>>());

  const refreshSummary = useCallback(() => {
    api.ownerSummary().then(setSummary).catch(() => {});
  }, []);

  useEffect(() => {
    refreshSummary();
    const socket = connectSocket();
    const dispatch = (event: keyof ServerEvents, ...args: unknown[]) => {
      refreshSummary();
      listeners.current.get(event)?.forEach((fn) => fn(...args));
    };
    socket.on('connect', () => socket.emit('join:owner', tokenStore.get() ?? ''));
    socket.on('order:updated', (p) => dispatch('order:updated', p));
    socket.on('message:new', (p) => dispatch('message:new', p));
    socket.on('notification:new', (p) => dispatch('notification:new', p));
    return () => {
      socket.disconnect();
    };
  }, [refreshSummary]);

  const on = useCallback<OwnerContextValue['on']>((event, fn) => {
    const map = listeners.current;
    if (!map.has(event)) map.set(event, new Set());
    const set = map.get(event)!;
    const f = fn as unknown as (...a: unknown[]) => void;
    set.add(f);
    return () => {
      set.delete(f);
    };
  }, []);

  return <OwnerContext.Provider value={{ summary, refreshSummary, on }}>{children}</OwnerContext.Provider>;
}

/** Loads when the screen is focused and again whenever one of the live events arrives. */
export function useLiveLoad(events: (keyof ServerEvents)[], load: () => void) {
  const { on } = useOwner();
  const ref = useRef(load);
  ref.current = load;
  useFocusEffect(
    useCallback(() => {
      ref.current();
      const offs = events.map((e) => on(e, (() => ref.current()) as never));
      return () => offs.forEach((off) => off());
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [on, events.join(',')]),
  );
}
