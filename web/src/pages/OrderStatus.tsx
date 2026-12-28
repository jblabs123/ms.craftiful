import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PAYMENT_LABELS, STATUS_DESCRIPTIONS, formatDateTime, formatPHP } from '@craftiful/shared';
import type { BuyerOrder, Message } from '@craftiful/shared';
import { api, connectSocket, errorMessage } from '../api';
import { DesignThumb, ErrorText, FileInput, Page, Spinner, StatusBadge } from '../components/common';
import { StatusTracker } from '../components/StatusTracker';
import { Chat } from '../components/Chat';

export function OrderStatus() {
  const { tracking = '' } = useParams();
  const [order, setOrder] = useState<BuyerOrder | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.getOrder(tracking).then(setOrder).catch((e) => setError(errorMessage(e)));
  }, [tracking]);

  const loadMessages = useCallback(() => {
    api.buyerMessages(tracking).then(setMessages).catch(() => {});
  }, [tracking]);

  useEffect(() => {
    load();
    loadMessages();
    const socket = connectSocket();
    socket.on('connect', () => socket.emit('join:order', tracking));
    socket.on('order:updated', load);
    socket.on('message:new', ({ message }) => {
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    });
    return () => {
      socket.disconnect();
    };
  }, [tracking, load, loadMessages]);

  if (error) {
    return (
      <Page title="Order status" back="/">
        <ErrorText>{error}</ErrorText>
      </Page>
    );
  }
  if (!order) {
    return (
      <Page title="Order status">
        <Spinner />
      </Page>
    );
  }

  return (
    <Page>
      <div className="status-head">
        <div>
          <p className="muted">Tracking number</p>
          <h1 className="tracking-title">{order.tracking_number}</h1>
          <p className="muted">Placed {formatDateTime(order.created_at)}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <div className="status-layout">
        <div>
          <div className="card">
            <StatusTracker status={order.status} history={order.history} />
          </div>

          <div className={`card next-step ${order.status}`}>
            <h2>What happens next</h2>
            <p>{STATUS_DESCRIPTIONS[order.status]}</p>
            {order.status === 'rejected' && order.rejection_reason && (
              <p>
                <strong>Reason:</strong> {order.rejection_reason}
              </p>
            )}
            {order.status === 'claimed' && (
              <Link to="/" className="btn primary">
                Home
              </Link>
            )}
          </div>

          {order.status === 'approved' && <PaymentSection order={order} onUpdated={setOrder} />}

          <div className="card">
            <h2>Your items</h2>
            <ul className="item-list">
              {order.items.map((it) => (
                <li key={it.id}>
                  <DesignThumb url={it.design_url} alt={it.design_title ?? 'Your design'} size={56} round={it.product === 'pin'} />
                  <div>
                    <strong>{it.product === 'sticker' ? 'Stickers' : 'Pins'}</strong> · {it.option_label}
                    <br />
                    <span className="muted">
                      {it.quantity} × {formatPHP(it.unit_price)}
                      {it.note && ` · “${it.note}”`}
                    </span>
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
        </div>

        <div className="card chat-card">
          <h2>Chat with Ms. Craftiful</h2>
          <Chat
            me="buyer"
            otherName="Ms. Craftiful"
            messages={messages}
            onSend={async (body, file) => {
              const m = await api.sendBuyerMessage(tracking, body, file);
              setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
            }}
          />
        </div>
      </div>
    </Page>
  );
}

function PaymentSection({ order, onUpdated }: { order: BuyerOrder; onUpdated: (o: BuyerOrder) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [refNo, setRefNo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const p = order.payment;
  const canUpload = order.payment_status === 'unpaid' || order.payment_status === 'invalid';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return setError('Attach a screenshot of your payment.');
    if (!refNo.trim()) return setError('Enter the reference number.');
    setBusy(true);
    setError(null);
    try {
      onUpdated(await api.submitPayment(order.tracking_number, file, refNo.trim()));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card payment">
      <h2>Pay {formatPHP(order.total)}</h2>
      <p className={`payment-status ${order.payment_status}`}>{PAYMENT_LABELS[order.payment_status]}</p>
      {order.payment_status === 'invalid' && order.payment_invalid_reason && (
        <p className="error">Owner’s note: {order.payment_invalid_reason}</p>
      )}

      {canUpload && (
        <>
          <div className="qr-block">
            {p?.qr_url ? <img src={p.qr_url} alt="Payment QR code" className="qr" /> : <p className="muted">The owner will send the payment QR code soon.</p>}
            <div>
              {p?.method && (
                <p>
                  <strong>{p.method}</strong>
                </p>
              )}
              {p?.account_name && <p>Account name: {p.account_name}</p>}
              {p?.account_number && <p>Account number: {p.account_number}</p>}
              <p className="muted small">Scan the QR code, pay the exact total, then upload a screenshot and the reference number.</p>
            </div>
          </div>
          <form onSubmit={submit} className="form-grid">
            <FileInput label={file ? `Selected: ${file.name}` : 'Upload payment screenshot'} onFile={setFile} />
            <label>
              Reference number
              <input value={refNo} onChange={(e) => setRefNo(e.target.value)} maxLength={100} placeholder="e.g. 1234 567 890123" />
            </label>
            <ErrorText>{error}</ErrorText>
            <button className="btn primary" disabled={busy}>
              {busy ? 'Uploading…' : 'Send payment proof'}
            </button>
          </form>
        </>
      )}
      {order.payment_status === 'submitted' && (
        <p className="muted">
          Reference no. {order.payment_ref_no}. The owner will check it and start production.
        </p>
      )}
    </div>
  );
}
