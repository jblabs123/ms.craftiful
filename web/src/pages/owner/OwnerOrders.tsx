import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ALL_STATUSES, DATE_PRESETS, PAYMENT_LABELS, STATUS_LABELS, formatDateTime, formatPHP, formatPhone, manilaDay, presetRange,
} from '@craftiful/shared';
import type { DatePreset, Message, OrderStatus, OwnerOrder } from '@craftiful/shared';
import { api, errorMessage } from '../../api';
import { DesignThumb, ErrorText, Modal, Spinner, StatusBadge } from '../../components/common';
import { Pagination, SearchForm, useFilters, usePaged } from '../../components/Pagination';
import { StatusTracker } from '../../components/StatusTracker';
import { Chat } from '../../components/Chat';
import { useLive, useOwner } from './OwnerShell';

export function OwnerHome() {
  const { summary } = useOwner();
  return (
    <>
      <h1>Hello, Ms. Craftiful</h1>
      <div className="stat-row">
        <div className="card stat">
          <span className="stat-value">{summary?.today_new_orders ?? '–'}</span>
          <span>New orders today</span>
        </div>
        <div className="card stat">
          <span className="stat-value">{summary?.waiting_on_owner ?? '–'}</span>
          <span>Waiting on you</span>
        </div>
        <div className="card stat">
          <span className="stat-value">{summary?.unread_messages ?? '–'}</span>
          <span>Unread messages</span>
        </div>
      </div>
      <div className="product-buttons">
        <Link to="/owner/shop?product=sticker" className="product-btn sticker">
          <strong>Stickers</strong>
          <span>Designs and set prices</span>
        </Link>
        <Link to="/owner/shop?product=pin" className="product-btn pin">
          <strong>Pins</strong>
          <span>Designs and pin price</span>
        </Link>
      </div>
      <Link to="/owner/orders?status=pending" className="btn secondary">
        See pending orders
      </Link>
    </>
  );
}

export function OwnerOrders() {
  const { summary } = useOwner();
  const navigate = useNavigate();
  const { get, setFilter } = useFilters();
  const status = get('status') as OrderStatus | '';
  const search = get('q');
  const when = get('when') as DatePreset;
  const { from, to } = presetRange(when, { from: get('from'), to: get('to') });
  const { data, error, loading, load, goTo } = usePaged(
    useCallback((page: number) => api.ownerOrders({ status, q: search, from, to, page }), [status, search, from, to]),
  );
  useLive(['order:updated', 'notification:new'], load);

  return (
    <>
      <h1>Orders</h1>
      <div className="status-filter">
        <button className={!status ? 'active' : ''} onClick={() => setFilter({ status: '' })}>
          All
        </button>
        {ALL_STATUSES.map((s) => (
          <button key={s} className={status === s ? 'active' : ''} onClick={() => setFilter({ status: s })}>
            {STATUS_LABELS[s]}
            {/* The counts are for all orders, so they would mislead next to a search or date. */}
            {!search && !from && !to && <span className="count">{summary?.counts[s] ?? 0}</span>}
          </button>
        ))}
      </div>
      <SearchForm value={search} placeholder="Search tracking number, name, email or phone" onSearch={(q) => setFilter({ q })} />
      <div className="row date-filter">
        <label className="inline">
          Placed
          <select value={when} onChange={(e) => setFilter({ when: e.target.value, from: '', to: '' })}>
            {DATE_PRESETS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {when === 'custom' && (
          <>
            <label className="inline">
              From
              <input type="date" value={from} max={to || manilaDay()} onChange={(e) => setFilter({ from: e.target.value })} />
            </label>
            <label className="inline">
              To
              <input type="date" value={to} min={from} max={manilaDay()} onChange={(e) => setFilter({ to: e.target.value })} />
            </label>
          </>
        )}
      </div>
      <ErrorText>{error}</ErrorText>
      {!data ? (
        !error && <Spinner />
      ) : data.items.length === 0 ? (
        <p className="muted">No orders here.</p>
      ) : (
        <div className="table-wrap" aria-busy={loading}>
          <table className="orders-table">
            <thead>
              <tr>
                <th>Tracking no.</th>
                <th>Buyer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th>Placed</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.id} onClick={() => navigate(`/owner/orders/${o.id}`)} className="clickable">
                  <td className="mono">{o.tracking_number}</td>
                  <td>{o.customer_name}</td>
                  <td>{o.item_count}</td>
                  <td>{formatPHP(o.total)}</td>
                  <td>
                    <StatusBadge status={o.status} />
                    {o.status === 'approved' && o.payment_status === 'submitted' && <span className="pill">Proof to check</span>}
                  </td>
                  <td>{formatDateTime(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination data={data} noun={data.total === 1 ? 'order' : 'orders'} onPage={goTo} />}
    </>
  );
}

export function OwnerOrderDetail() {
  const { id = '' } = useParams();
  const { refreshSummary } = useOwner();
  const [order, setOrder] = useState<OwnerOrder | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reasonFor, setReasonFor] = useState<'reject' | 'payment' | null>(null);

  const load = useCallback(() => {
    api.ownerOrder(id).then(setOrder).catch((e) => setError(errorMessage(e)));
  }, [id]);
  const loadMessages = useCallback(() => {
    api
      .ownerMessages(id)
      .then((m) => {
        setMessages(m);
        refreshSummary();
      })
      .catch(() => {});
  }, [id, refreshSummary]);

  useEffect(() => {
    load();
    loadMessages();
  }, [load, loadMessages]);
  useLive(['order:updated'], load);
  useLive(['message:new'], loadMessages);

  const act = async (fn: () => Promise<OwnerOrder>) => {
    setBusy(true);
    setError(null);
    try {
      setOrder(await fn());
      refreshSummary();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!order) return error ? <ErrorText>{error}</ErrorText> : <Spinner />;

  return (
    <>
      <Link to="/owner/orders" className="back-link">
        ← Orders
      </Link>
      <div className="status-head">
        <div>
          <h1 className="tracking-title">{order.tracking_number}</h1>
          <p className="muted">Placed {formatDateTime(order.created_at)}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <ErrorText>{error}</ErrorText>

      <div className="card actions-card">
        {order.status === 'pending' && (
          <>
            <button className="btn primary" disabled={busy} onClick={() => act(() => api.approve(order.id))}>
              Accept order
            </button>
            <button className="btn danger" disabled={busy} onClick={() => setReasonFor('reject')}>
              Reject
            </button>
          </>
        )}
        {order.status === 'approved' && (
          <>
            <button
              className="btn primary"
              disabled={busy || order.payment_status !== 'submitted'}
              onClick={() => act(() => api.startProduction(order.id))}
              title={order.payment_status !== 'submitted' ? 'Waiting for the buyer to upload payment proof' : undefined}
            >
              Payment OK · In production
            </button>
            {order.payment_status === 'submitted' && (
              <button className="btn danger" disabled={busy} onClick={() => setReasonFor('payment')}>
                Proof invalid
              </button>
            )}
            {order.payment_status !== 'submitted' && <span className="muted">Waiting for the buyer’s payment proof.</span>}
          </>
        )}
        {order.status === 'in_production' && (
          <button className="btn primary" disabled={busy} onClick={() => act(() => api.markReady(order.id))}>
            Done · Ready to claim
          </button>
        )}
        {order.status === 'ready_to_claim' && (
          <button className="btn primary" disabled={busy} onClick={() => act(() => api.markClaimed(order.id))}>
            Mark as claimed
          </button>
        )}
        {(order.status === 'claimed' || order.status === 'rejected') && <span className="muted">This order is finished.</span>}
      </div>

      <div className="status-layout">
        <div>
          <div className="card">
            <h2>Buyer</h2>
            <p>
              <strong>{order.customer_name}</strong>
              <br />
              <a href={`mailto:${order.customer_email}`}>{order.customer_email}</a>
              <br />
              <a href={`tel:${order.customer_phone}`}>{formatPhone(order.customer_phone)}</a>
            </p>
            {order.rejection_reason && <p className="error">Rejected: {order.rejection_reason}</p>}
          </div>

          <div className="card">
            <h2>Items</h2>
            <ul className="item-list">
              {order.items.map((it) => (
                <li key={it.id}>
                  <DesignThumb url={it.design_url} alt={it.design_title ?? 'Buyer design'} size={72} round={it.product === 'pin'} />
                  <div>
                    <strong>{it.product === 'sticker' ? 'Stickers' : 'Pins'}</strong> · {it.option_label}
                    <br />
                    <span className="muted">
                      {it.is_uploaded_design ? 'Buyer upload' : `Catalog: ${it.design_title ?? 'removed design'}`} · {it.quantity} ×{' '}
                      {formatPHP(it.unit_price)}
                    </span>
                    {it.note && <p className="note">“{it.note}”</p>}
                    {it.design_url && (
                      <a href={it.design_url} target="_blank" rel="noreferrer" download>
                        Download full size
                      </a>
                    )}
                  </div>
                  <strong>{formatPHP(it.line_total)}</strong>
                </li>
              ))}
            </ul>
            <div className="total-bar">
              <span>Total</span>
              <strong>{formatPHP(order.total)}</strong>
            </div>
          </div>

          <div className="card">
            <h2>Payment</h2>
            <p>{PAYMENT_LABELS[order.payment_status]}</p>
            {order.payment_ref_no && <p>Reference no.: <strong className="mono">{order.payment_ref_no}</strong></p>}
            {order.payment_invalid_reason && order.payment_status === 'invalid' && <p className="error">You said: {order.payment_invalid_reason}</p>}
            {order.payment_proof_url && (
              <a href={order.payment_proof_url} target="_blank" rel="noreferrer">
                <DesignThumb url={order.payment_proof_url} alt="Payment proof" size={200} />
              </a>
            )}
          </div>

          <div className="card">
            <h2>History</h2>
            <StatusTracker status={order.status} history={order.history} />
          </div>
        </div>

        <div className="card chat-card">
          <h2>Chat with {order.customer_name}</h2>
          <Chat
            me="owner"
            otherName={order.customer_name}
            messages={messages}
            onSend={async (body, file) => {
              const m = await api.sendOwnerMessage(order.id, body, file);
              setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
            }}
          />
        </div>
      </div>

      {reasonFor && (
        <ReasonDialog
          title={reasonFor === 'reject' ? 'Reject this order' : 'Payment proof is invalid'}
          hint={reasonFor === 'reject' ? 'The buyer will see this reason.' : 'Tell the buyer what is wrong so they can upload again.'}
          onClose={() => setReasonFor(null)}
          onSubmit={async (reason) => {
            await act(() => (reasonFor === 'reject' ? api.reject(order.id, reason) : api.paymentInvalid(order.id, reason)));
            setReasonFor(null);
          }}
        />
      )}
    </>
  );
}

function ReasonDialog({
  title,
  hint,
  onClose,
  onSubmit,
}: {
  title: string;
  hint: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim()) onSubmit(reason.trim());
        }}
      >
        <p className="muted">{hint}</p>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} autoFocus />
        <button className="btn danger" disabled={!reason.trim()}>
          Confirm
        </button>
      </form>
    </Modal>
  );
}
