import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EMAIL_RE, formatPHP, normalizePhone } from '@craftiful/shared';
import type { CartItemInput, StickerSet } from '@craftiful/shared';
import { api, errorMessage } from '../api';
import { useCart, useObjectUrl, type CartItem } from '../cart';
import { DesignThumb, ErrorText, Page, Spinner } from '../components/common';

export function Cart() {
  const cart = useCart();
  const navigate = useNavigate();
  const [sets, setSets] = useState<StickerSet[]>([]);
  const [checkout, setCheckout] = useState(false);

  useEffect(() => {
    api.stickerSets().then(setSets).catch(() => {});
  }, []);

  if (!cart.loaded) {
    return (
      <Page title="Your cart">
        <Spinner />
      </Page>
    );
  }

  if (cart.items.length === 0) {
    return (
      <Page title="Your cart">
        <div className="card center">
          <p>Your cart is empty.</p>
          <div className="row center">
            <Link to="/create/sticker" className="btn primary">
              Make stickers
            </Link>
            <Link to="/create/pin" className="btn primary">
              Make pins
            </Link>
          </div>
        </div>
      </Page>
    );
  }

  return (
    <Page title={checkout ? 'Your contact details' : 'Review your order'}>
      {!checkout ? (
        <>
          <div className="cart-list">
            {cart.items.map((item) => (
              <CartRow key={item.id} item={item} sets={sets} />
            ))}
          </div>
          <div className="row add-more">
            <Link to="/create/sticker" className="btn ghost">
              + Add stickers
            </Link>
            <Link to="/create/pin" className="btn ghost">
              + Add pins
            </Link>
          </div>
          <div className="card total-bar">
            <span>Total</span>
            <strong>{formatPHP(cart.total)}</strong>
          </div>
          <div className="actions">
            <button className="btn primary big" onClick={() => setCheckout(true)}>
              Order
            </button>
          </div>
        </>
      ) : (
        <ContactForm
          onBack={() => setCheckout(false)}
          onDone={(tracking) => {
            cart.clear();
            navigate(`/order-created/${tracking}`, { replace: true });
          }}
        />
      )}
    </Page>
  );
}

function CartRow({ item, sets }: { item: CartItem; sets: StickerSet[] }) {
  const cart = useCart();
  const preview = useObjectUrl(item.design.kind === 'upload' ? item.design.file : null);
  const url = item.design.kind === 'upload' ? preview : item.design.image_url;

  return (
    <div className="card cart-row">
      <DesignThumb url={url} isPdf={item.design.kind === 'upload' && item.design.type === 'application/pdf'} alt="Design" size={88} round={item.product === 'pin'} />
      <div className="cart-row-body">
        <strong>
          {item.product === 'sticker' ? 'Stickers' : 'Pins'} ·{' '}
          {item.design.kind === 'upload' ? item.design.name : item.design.title}
        </strong>
        {item.product === 'sticker' && sets.length > 0 ? (
          <select
            value={item.sticker_set_id ?? ''}
            onChange={(e) => {
              const s = sets.find((x) => x.id === e.target.value)!;
              cart.update(item.id, {
                sticker_set_id: s.id,
                option_label: `Set ${s.code} · ${s.size_label} · ${s.pieces} pcs`,
                unit_price: s.price,
              });
            }}
          >
            {sets.map((s) => (
              <option key={s.id} value={s.id}>
                Set {s.code} · {s.size_label} · {s.pieces} pcs · {formatPHP(s.price)}
              </option>
            ))}
          </select>
        ) : (
          <span className="muted">{item.option_label}</span>
        )}
        <label className="inline">
          {item.product === 'sticker' ? 'Sets' : 'Pins'}
          <input
            type="number"
            min={1}
            max={1000}
            value={item.quantity}
            onChange={(e) => {
              const q = e.target.valueAsNumber;
              if (Number.isInteger(q) && q >= 1 && q <= 1000) cart.update(item.id, { quantity: q });
            }}
          />
          × {formatPHP(item.unit_price)}
        </label>
        <input
          className="note-input"
          value={item.note}
          onChange={(e) => cart.update(item.id, { note: e.target.value.slice(0, 500) })}
          placeholder="Note to the owner (optional)"
        />
      </div>
      <div className="cart-row-side">
        <strong>{formatPHP(item.unit_price * item.quantity)}</strong>
        <button className="link danger" onClick={() => cart.remove(item.id)}>
          Remove
        </button>
      </div>
    </div>
  );
}

function ContactForm({ onBack, onDone }: { onBack: () => void; onDone: (tracking: string) => void }) {
  const cart = useCart();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedPhone = normalizePhone(phone);
    if (!name.trim()) return setError('Enter your name.');
    if (!EMAIL_RE.test(email.trim())) return setError('Enter a valid email address.');
    if (!normalizedPhone) return setError('Enter a PH mobile number like 09XX XXX XXXX.');

    // Each uploaded file is sent once; items point to it by index. No prices are sent.
    const uploads: Blob[] = [];
    const items: CartItemInput[] = cart.items.map((item) => {
      const base = {
        product: item.product,
        sticker_set_id: item.sticker_set_id,
        pin_option_id: item.pin_option_id,
        quantity: item.quantity,
        note: item.note || null,
      };
      if (item.design.kind === 'upload') {
        uploads.push(new File([item.design.file], item.design.name, { type: item.design.type }));
        // Tell the owner which catalog design this came from; the picture alone does not say.
        const from = item.design.catalogTitle ? `[Catalog design "${item.design.catalogTitle}", adjusted by buyer] ` : '';
        return { ...base, note: (from + item.note).trim().slice(0, 500) || null, upload_index: uploads.length - 1 };
      }
      return { ...base, design_id: item.design.id };
    });

    setBusy(true);
    setError(null);
    try {
      const result = await api.createOrder({ name: name.trim(), email: email.trim(), phone: normalizedPhone }, items, uploads);
      onDone(result.trackingNumber);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form className="card form-grid narrow" onSubmit={submit}>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={120} />
      </label>
      <label>
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      </label>
      <label>
        Contact number
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="09XX XXX XXXX"
          autoComplete="tel"
          required
        />
      </label>
      <div className="total-bar">
        <span>
          {cart.items.length} item{cart.items.length === 1 ? '' : 's'} · Total
        </span>
        <strong>{formatPHP(cart.total)}</strong>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="actions spread">
        <button type="button" className="btn ghost" onClick={onBack} disabled={busy}>
          Back to cart
        </button>
        <button className="btn primary big" disabled={busy}>
          {busy ? 'Placing order…' : 'Confirm'}
        </button>
      </div>
    </form>
  );
}
