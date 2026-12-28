import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { NOTIFICATION_LABELS, STATUS_LABELS, formatDateTime } from '@craftiful/shared';
import type { Notification } from '@craftiful/shared';
import { api } from '../../api';
import { ErrorText, Spinner } from '../../components/common';
import { Pagination, SearchForm, UnreadFilter, useFilters, usePaged } from '../../components/Pagination';
import { useLive, useOwner } from './OwnerShell';

export function OwnerNotifications() {
  const navigate = useNavigate();
  const { summary, refreshSummary } = useOwner();
  const { get, setFilter } = useFilters();
  const unread = get('unread') === '1';
  const { data, error, loading, load, goTo } = usePaged(useCallback((page: number) => api.notifications({ page, unread }), [unread]));
  useLive(['notification:new'], load);

  const open = async (n: Notification) => {
    if (!n.is_read) {
      await api.markNotificationsRead([n.id]).catch(() => {});
      refreshSummary();
    }
    if (n.order_id) navigate(`/owner/orders/${n.order_id}`);
    else load();
  };

  const markAll = async () => {
    await api.markNotificationsRead('all');
    refreshSummary();
    load();
  };

  return (
    <>
      <div className="row spread">
        <h1>Notifications</h1>
        <button className="btn ghost small" onClick={markAll} disabled={!summary?.unread_notifications && !data?.items.some((n) => !n.is_read)}>
          Mark all as read
        </button>
      </div>
      <UnreadFilter unread={unread} count={summary?.unread_notifications ?? 0} onChange={(u) => setFilter({ unread: u ? '1' : '' })} />
      <ErrorText>{error}</ErrorText>
      {!data ? (
        !error && <Spinner />
      ) : data.items.length === 0 ? (
        <p className="muted">{unread ? 'No unread notifications.' : 'No notifications yet.'}</p>
      ) : (
        <ul className="list" aria-busy={loading}>
          {data.items.map((n) => (
            <li key={n.id}>
              <button className={`list-item${n.is_read ? '' : ' unread'}`} onClick={() => open(n)}>
                <span className={`tag ${n.type}`}>{NOTIFICATION_LABELS[n.type]}</span>
                <span className="list-main">
                  <strong>{n.title}</strong>
                  {n.body && <span className="muted">{n.body}</span>}
                </span>
                <small className="muted">{formatDateTime(n.created_at)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination data={data} noun={data.total === 1 ? 'notification' : 'notifications'} onPage={goTo} />}
    </>
  );
}

export function OwnerMessages() {
  const navigate = useNavigate();
  const { summary } = useOwner();
  const { get, setFilter } = useFilters();
  const unread = get('unread') === '1';
  const search = get('q');
  const { data, error, loading, load, goTo } = usePaged(
    useCallback((page: number) => api.conversations({ page, unread, q: search }), [unread, search]),
  );
  useLive(['message:new'], load);

  return (
    <>
      <h1>Messages</h1>
      <UnreadFilter unread={unread} count={summary?.unread_messages ?? 0} onChange={(u) => setFilter({ unread: u ? '1' : '' })} />
      <SearchForm value={search} placeholder="Search buyer name or tracking number" onSearch={(q) => setFilter({ q })} />
      <ErrorText>{error}</ErrorText>
      {!data ? (
        !error && <Spinner />
      ) : data.items.length === 0 ? (
        <p className="muted">
          {search
            ? `No ${unread ? 'unread ' : ''}conversations match “${search}”.`
            : unread
              ? 'No unread messages.'
              : 'No conversations yet. Buyers can message you from their order page.'}
        </p>
      ) : (
        <ul className="list" aria-busy={loading}>
          {data.items.map((c) => (
            <li key={c.order_id}>
              <button className={`list-item${c.unread_count ? ' unread' : ''}`} onClick={() => navigate(`/owner/orders/${c.order_id}`)}>
                <span className="list-main">
                  <strong>
                    {c.customer_name} <span className="mono muted">{c.tracking_number}</span>
                  </strong>
                  <span className="muted">
                    {c.last_sender === 'owner' ? 'You: ' : ''}
                    {c.last_body ?? 'Attachment'}
                  </span>
                </span>
                <span className="list-side">
                  <small className="muted">{formatDateTime(c.last_message_at)}</small>
                  <small className="muted">{STATUS_LABELS[c.status]}</small>
                  {c.unread_count > 0 && <span className="badge">{c.unread_count}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination data={data} noun={data.total === 1 ? 'conversation' : 'conversations'} onPage={goTo} />}
    </>
  );
}
