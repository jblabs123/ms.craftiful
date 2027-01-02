import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DESIGN_MIME_TYPES, IMAGE_MIME_TYPES, MAX_UPLOAD_BYTES, STATUS_COLORS, STATUS_LABELS } from '@craftiful/shared';
import type { OrderStatus } from '@craftiful/shared';
import { useCart } from '../cart';
import { api, errorMessage, ownerToken } from '../api';
import { CONTACT_EMAIL, FACEBOOK_URL } from '../brand';
import { isIviesBirthday } from '../season/birthday';

export function FacebookLink() {
  return (
    <a className="facebook-link" href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer" aria-label="Visit us on Facebook">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073c0 6.023 4.388 11.02 10.125 11.878v-8.4H7.078v-3.478h3.047V9.42c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.976h-1.513c-1.49 0-1.956.93-1.956 1.885v2.253h3.328l-.532 3.478h-2.796v8.4C19.612 23.093 24 18.096 24 12.073Z"
        />
      </svg>
    </a>
  );
}

export function SiteHeader() {
  const { items } = useCart();
  const [open, setOpen] = useState(false);
  const [tracking, setTracking] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <header className={`site-header${open ? ' open' : ''}`}>
        <Link to="/" className="brand" onClick={close}>
          <img src="/logo.png" alt="" width={44} height={44} />
          Ms. Craftiful
        </Link>
        <nav>
          <Link to="/create/sticker" onClick={close}>
            Stickers
          </Link>
          <Link to="/create/pin" onClick={close}>
            Pins
          </Link>
          <button
            className="nav-link"
            onClick={() => {
              close();
              setTracking(true);
            }}
          >
            Track order
          </button>
          <Link to="/cart" className="cart-link" onClick={close}>
            Cart{items.length > 0 && <span className="badge">{items.length}</span>}
          </Link>
        </nav>
        <FacebookLink />
        <button className="burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span />
          <span />
          <span />
        </button>
      </header>
      {tracking && <TrackOrderModal onClose={() => setTracking(false)} />}
    </>
  );
}

/** Scalloped divider between sections (same as the brand site). */
export function Edge({ color, bg = 'transparent' }: { color: string; bg?: string }) {
  return <div className="edge" style={{ '--c': color, '--bg': bg } as React.CSSProperties} aria-hidden="true" />;
}

export function SiteFooter() {
  return (
    <footer className="foot">
      <span>
        <b>Ms. Craftiful</b> · Miss Craftiful creates crafts! Arts &amp; Crafts Store
      </span>
      <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </footer>
  );
}

export function Page({ title, back, children }: { title?: string; back?: string; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        {back && (
          <Link to={back} className="back-link">
            ← Back
          </Link>
        )}
        {title && <h1>{title}</h1>}
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

export function TrackOrderModal({ onClose, expired }: { onClose: () => void; expired?: boolean }) {
  return (
    <Modal title="Track your order" onClose={onClose}>
      {expired && <p className="muted">Your owner session ended. Enter your code again.</p>}
      <p className="muted">Enter the tracking number we gave you, e.g. MC-7K4P-92QX.</p>
      <TrackOrderForm autoFocus onDone={onClose} />
    </Modal>
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className="status-badge" style={{ color: STATUS_COLORS[status], borderColor: STATUS_COLORS[status] }}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="error" role="alert">
      {children}
    </p>
  );
}

/** Shows an image, or a PDF tile for PDF files/links. */
export function DesignThumb({ url, isPdf, alt, size = 72, round }: { url: string | null; isPdf?: boolean; alt: string; size?: number; round?: boolean }) {
  const pdf = isPdf ?? (url ? /\.pdf($|\?)/i.test(url) : false);
  if (!url) return <div className="thumb thumb-empty" style={{ width: size, height: size }} />;
  if (pdf) {
    return (
      <a className="thumb thumb-pdf" style={{ width: size, height: size }} href={url} target="_blank" rel="noreferrer">
        PDF
      </a>
    );
  }
  return <img className={`thumb${round ? ' thumb-round' : ''}`} src={url} alt={alt} style={{ width: size, height: size }} />;
}

export function validateFile(file: File, imagesOnly = false): string | null {
  const allowed = imagesOnly ? IMAGE_MIME_TYPES : DESIGN_MIME_TYPES;
  if (!allowed.includes(file.type)) {
    return imagesOnly ? 'Use a PNG, JPG or WEBP image.' : 'Use a PNG, JPG, WEBP or PDF file.';
  }
  if (file.size > MAX_UPLOAD_BYTES) return 'The file is larger than 10 MB.';
  return null;
}

export function FileInput({
  label,
  imagesOnly,
  onFile,
}: {
  label: string;
  imagesOnly?: boolean;
  onFile: (file: File) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const accept = imagesOnly ? 'image/png,image/jpeg,image/webp' : 'image/png,image/jpeg,image/webp,application/pdf';

  const take = (file: File | undefined) => {
    if (!file) return;
    const problem = validateFile(file, imagesOnly);
    setError(problem);
    if (!problem) onFile(file);
  };

  return (
    <div>
      <label
        className={`dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          take(e.dataTransfer.files[0]);
        }}
      >
        <input type="file" accept={accept} onChange={(e) => take(e.target.files?.[0])} hidden />
        <strong>{label}</strong>
        <span className="muted">{imagesOnly ? 'PNG, JPG or WEBP' : 'PNG, JPG, WEBP or PDF'} · up to 10 MB</span>
      </label>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** One box for both tracking numbers and the owner's private code. On her birthday, typing "ivie" opens her page. */
export function TrackOrderForm({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().toLowerCase() === 'ivie' && isIviesBirthday()) {
      navigate('/happy-birthday');
      onDone?.();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.access(code);
      if (result.kind === 'order') navigate(`/track/${result.trackingNumber}`);
      else {
        ownerToken.set(result.token);
        navigate('/owner');
      }
      onDone?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="track-form">
      <label htmlFor="track-code">Tracking number</label>
      <div className="row">
        <input
          id="track-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="MC-XXXX-XXXX"
          autoComplete="off"
          autoFocus={autoFocus}
          spellCheck={false}
        />
        <button className="btn primary" disabled={busy || !code.trim()}>
          {busy ? 'Checking…' : 'Track'}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Spinner() {
  return <div className="spinner" aria-label="Loading" />;
}
