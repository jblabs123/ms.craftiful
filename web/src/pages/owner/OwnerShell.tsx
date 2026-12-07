import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import type { Notification, OwnerSummary, ServerEvents } from '@craftiful/shared';
import { api, connectSocket, ownerToken, type AppSocket } from '../../api';

type Listener<K extends keyof ServerEvents> = ServerEvents[K];

interface OwnerContextValue {
  summary: OwnerSummary | null;
  refreshSummary: () => void;
  /** Subscribe to a live event; returns an unsubscribe function. */
  on: <K extends keyof ServerEvents>(event: K, fn: Listener<K>) => () => void;
}

const OwnerContext = createContext<OwnerContextValue | null>(null);

export function useOwner() {
  const ctx = useContext(OwnerContext);
  if (!ctx) throw new Error('useOwner must be used inside OwnerShell');
  return ctx;
}

/** Re-runs `fn` when any of the given live events arrive. */
export function useLive(events: (keyof ServerEvents)[], fn: () => void) {
  const { on } = useOwner();
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const offs = events.map((e) => on(e, (() => ref.current()) as never));
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, events.join(',')]);
}

export function OwnerShell() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<OwnerSummary | null>(null);
  const [toast, setToast] = useState<Notification | null>(null);
  // Listeners live here (not on the socket) because child effects run before this component's effect.
  const listeners = useRef(new Map<keyof ServerEvents, Set<(...args: unknown[]) => void>>());
  const token = ownerToken.get();

  const refreshSummary = useCallback(() => {
    api.ownerSummary().then(setSummary).catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    refreshSummary();
    const socket: AppSocket = connectSocket();
    const dispatch = (event: keyof ServerEvents, ...args: unknown[]) => {
      listeners.current.get(event)?.forEach((fn) => fn(...args));
    };
    socket.on('connect', () => socket.emit('join:owner', token));
    socket.on('order:updated', (p) => {
      refreshSummary();
      dispatch('order:updated', p);
    });
    socket.on('message:new', (p) => {
      refreshSummary();
      dispatch('message:new', p);
    });
    socket.on('notification:new', (n) => {
      refreshSummary();
      dispatch('notification:new', n);
      setToast(n);
      setTimeout(() => setToast((t) => (t?.id === n.id ? null : t)), 6000);
    });
    return () => {
      socket.disconnect();
    };
  }, [token, refreshSummary]);

  const on = useCallback<OwnerContextValue['on']>((event, fn) => {
    const map = listeners.current;
    if (!map.has(event)) map.set(event, new Set());
    const set = map.get(event)!;
    const f = fn as unknown as (...args: unknown[]) => void;
    set.add(f);
    return () => {
      set.delete(f);
    };
  }, []);

  if (!token) return <Navigate to="/" replace />;

  const logout = () => {
    ownerToken.clear();
    navigate('/');
  };

  const tabs: { to: string; label: string; count?: number }[] = [
    { to: '/owner', label: 'Home' },
    { to: '/owner/shop', label: 'Shop' },
    { to: '/owner/orders', label: 'Orders', count: summary?.waiting_on_owner },
    { to: '/owner/notifications', label: 'Notifications', count: summary?.unread_notifications },
    { to: '/owner/messages', label: 'Messages', count: summary?.unread_messages },
  ];

  return (
    <OwnerContext.Provider value={{ summary, refreshSummary, on }}>
      <header className="site-header owner-header">
        <Link to="/owner" className="brand">
          <img src="/logo.png" alt="" width={44} height={44} />
          Owner dashboard
        </Link>
        <button className="btn ghost small" onClick={logout}>
          Log out
        </button>
      </header>
      <nav className="owner-tabs">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/owner'} className={({ isActive }) => (isActive ? 'active' : '')}>
            {t.label}
            {!!t.count && <span className="badge">{t.count}</span>}
          </NavLink>
        ))}
      </nav>
      <main className="page owner-page">
        <Outlet />
      </main>
      {toast && (
        <button
          className="toast"
          onClick={() => {
            setToast(null);
            if (toast.order_id) navigate(`/owner/orders/${toast.order_id}`);
          }}
        >
          <strong>{toast.title}</strong>
          <span>{toast.body}</span>
        </button>
      )}
    </OwnerContext.Provider>
  );
}
