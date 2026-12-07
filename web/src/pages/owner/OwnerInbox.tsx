import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NOTIFICATION_LABELS, STATUS_LABELS, formatDateTime } from '@craftiful/shared';
import type { Conversation, Notification } from '@craftiful/shared';
import { api, errorMessage } from '../../api';
import { ErrorText, Spinner } from '../../components/common';
import { useLive, useOwner } from './OwnerShell';

export function OwnerNotifications() {
  const navigate = useNavigate();
  const { refreshSummary } = useOwner();
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.notifications().then(setItems).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);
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
        <button className="btn ghost small" onClick={markAll} disabled={!items?.some((n) => !n.is_read)}>
          Mark all as read
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
      {!items ? (
        <Spinner />
      ) : items.length === 0 ? (
        <p className="muted">No notifications yet.</p>
      ) : (
        <ul className="list">
          {items.map((n) => (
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
    </>
  );
}

export function OwnerMessages() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.conversations().then(setItems).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);
  useLive(['message:new'], load);

  return (
    <>
      <h1>Messages</h1>
      <ErrorText>{error}</ErrorText>
      {!items ? (
        <Spinner />
      ) : items.length === 0 ? (
        <p className="muted">No conversations yet. Buyers can message you from their order page.</p>
      ) : (
        <ul className="list">
          {items.map((c) => (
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
    </>
  );
}
