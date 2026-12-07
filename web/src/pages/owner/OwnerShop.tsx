import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { formatPHP } from '@craftiful/shared';
import type { Design, DesignScope, OwnerSettings, PinOption, StickerSet } from '@craftiful/shared';
import { api, errorMessage, ownerToken } from '../../api';
import { ErrorText, FileInput, Modal, Spinner } from '../../components/common';
import { useObjectUrl } from '../../cart';

const SCOPE_LABELS: Record<DesignScope, string> = { sticker: 'Stickers', pin: 'Pins', both: 'Stickers & pins' };

export function OwnerShop() {
  const [params, setParams] = useSearchParams();
  const product = params.get('product') as 'sticker' | 'pin' | null;
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const [sets, setSets] = useState<StickerSet[]>([]);
  const [pins, setPins] = useState<PinOption[]>([]);
  const [editing, setEditing] = useState<Design | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([api.ownerDesigns(), api.ownerStickerSets(), api.ownerPinOptions()])
      .then(([d, s, p]) => {
        setDesigns(d);
        setSets(s);
        setPins(p);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const visible = designs?.filter((d) => !product || d.scope === product || d.scope === 'both');

  const toggleHidden = async (d: Design) => {
    try {
      await api.updateDesign(d.id, { is_active: !d.is_active });
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const remove = async (d: Design) => {
    if (!confirm(`Delete “${d.title}”? Past orders keep their copy of the image.`)) return;
    try {
      await api.deleteDesign(d.id);
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <>
      <div className="row spread">
        <h1>Shop</h1>
        <Link to="/owner/shop/settings" className="icon-btn gear" title="Payment & settings" aria-label="Payment and settings">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path
              fill="currentColor"
              d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1l.4 2.6h4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"
              transform="translate(-1 0)"
            />
          </svg>
        </Link>
      </div>
      <ErrorText>{error}</ErrorText>

      <div className="status-filter">
        {([null, 'sticker', 'pin'] as const).map((p) => (
          <button key={p ?? 'all'} className={product === p ? 'active' : ''} onClick={() => setParams(p ? { product: p } : {})}>
            {p === null ? 'All designs' : p === 'sticker' ? 'Stickers' : 'Pins'}
          </button>
        ))}
      </div>

      <section>
        <div className="row spread">
          <h2>Catalog designs</h2>
          <button className="btn primary" onClick={() => setEditing('new')}>
            + Add design
          </button>
        </div>
        {!visible ? (
          <Spinner />
        ) : visible.length === 0 ? (
          <p className="muted">No designs yet. Add one so buyers can pick it in “Browse designs”.</p>
        ) : (
          <div className="design-grid">
            {visible.map((d) => (
              <div key={d.id} className={`design-card owner${d.is_active ? '' : ' hidden-design'}`}>
                <img src={d.image_url} alt={d.title} loading="lazy" />
                <span>{d.title}</span>
                <small>
                  {SCOPE_LABELS[d.scope]}
                  {d.category && ` · ${d.category}`}
                  {!d.is_active && ' · Hidden'}
                </small>
                <div className="row small-actions">
                  <button className="link" onClick={() => setEditing(d)}>
                    Edit
                  </button>
                  <button className="link" onClick={() => toggleHidden(d)}>
                    {d.is_active ? 'Hide' : 'Show'}
                  </button>
                  <button className="link danger" onClick={() => remove(d)}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {product !== 'pin' && (
        <section>
          <h2>Sticker set prices</h2>
          <div className="price-table">
            {sets.map((s) => (
              <PriceRow
                key={s.id}
                label={`Set ${s.code}`}
                fields={{ size_label: s.size_label, pieces: s.pieces, common_use: s.common_use ?? '', price: s.price }}
                active={s.is_active}
                onSave={(patch) => api.updateStickerSet(s.id, patch).then(load)}
              />
            ))}
          </div>
        </section>
      )}

      {product !== 'sticker' && (
        <section>
          <h2>Pin price</h2>
          <div className="price-table">
            {pins.map((p) => (
              <PriceRow
                key={p.id}
                label={p.name}
                fields={{ size_label: p.size_label, pieces: p.pieces, price: p.price }}
                active={p.is_active}
                onSave={(patch) => api.updatePinOption(p.id, patch).then(load)}
              />
            ))}
          </div>
        </section>
      )}

      {editing && (
        <DesignDialog
          design={editing === 'new' ? null : editing}
          defaultScope={product ?? 'both'}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </>
  );
}

type PriceFields = { size_label: string; pieces: number; price: number; common_use?: string };

function PriceRow({
  label,
  fields,
  active,
  onSave,
}: {
  label: string;
  fields: PriceFields;
  active: boolean;
  onSave: (patch: Partial<PriceFields & { is_active: boolean }>) => Promise<unknown>;
}) {
  const [f, setF] = useState(fields);
  const [isActive, setActive] = useState(active);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(f) !== JSON.stringify(fields) || isActive !== active;

  const save = async () => {
    setState('saving');
    setError(null);
    try {
      await onSave({ ...f, is_active: isActive });
      setState('saved');
    } catch (e) {
      setError(errorMessage(e));
      setState('idle');
    }
  };

  return (
    <div className="card price-row">
      <strong>{label}</strong>
      <label>
        Size
        <input value={f.size_label} onChange={(e) => setF({ ...f, size_label: e.target.value })} />
      </label>
      <label>
        Pcs
        <input type="number" min={1} value={f.pieces} onChange={(e) => setF({ ...f, pieces: e.target.valueAsNumber })} />
      </label>
      {f.common_use !== undefined && (
        <label>
          Common use
          <input value={f.common_use} onChange={(e) => setF({ ...f, common_use: e.target.value })} />
        </label>
      )}
      <label>
        Price (PHP)
        <input type="number" min={0} step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.valueAsNumber })} />
      </label>
      <label className="inline">
        <input type="checkbox" checked={isActive} onChange={(e) => setActive(e.target.checked)} /> Offered
      </label>
      <button className="btn secondary small" disabled={!dirty || state === 'saving'} onClick={save}>
        {state === 'saving' ? 'Saving…' : state === 'saved' && !dirty ? 'Saved' : 'Save'}
      </button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function DesignDialog({
  design,
  defaultScope,
  onClose,
  onSaved,
}: {
  design: Design | null;
  defaultScope: DesignScope;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(design?.title ?? '');
  const [category, setCategory] = useState(design?.category ?? '');
  const [scope, setScope] = useState<DesignScope>(design?.scope ?? defaultScope);
  const [image, setImage] = useState<File | null>(null);
  const preview = useObjectUrl(image);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Give the design a title.');
    if (!design && !image) return setError('Add an image.');
    setBusy(true);
    setError(null);
    try {
      if (design) await api.updateDesign(design.id, { title: title.trim(), category: category.trim() || null, scope }, image);
      else await api.createDesign({ title: title.trim(), category: category.trim() || undefined, scope }, image!);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={design ? 'Edit design' : 'Add design'} onClose={onClose}>
      <form className="form-grid" onSubmit={save}>
        {(preview || design) && <img src={preview ?? design!.image_url} alt="" className="design-preview" />}
        <FileInput imagesOnly label={design ? 'Replace image' : 'Choose image'} onFile={setImage} />
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </label>
        <label>
          Category <span className="muted">(optional)</span>
          <input value={category} onChange={(e) => setCategory(e.target.value)} maxLength={60} placeholder="e.g. Anime, Floral, Pets" />
        </label>
        <label>
          Available for
          <select value={scope} onChange={(e) => setScope(e.target.value as DesignScope)}>
            <option value="both">Stickers & pins</option>
            <option value="sticker">Stickers only</option>
            <option value="pin">Pins only</option>
          </select>
        </label>
        <ErrorText>{error}</ErrorText>
        <button className="btn primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </form>
    </Modal>
  );
}

export function OwnerSettingsPage() {
  const navigate = useNavigate();
  const [s, setS] = useState<OwnerSettings | null>(null);
  const [qr, setQr] = useState<File | null>(null);
  const qrPreview = useObjectUrl(qr);
  const [currentCode, setCurrentCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.ownerSettings().then(setS).catch((e) => setError(errorMessage(e)));
  }, []);

  if (!s) return error ? <ErrorText>{error}</ErrorText> : <Spinner />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const result = await api.updateOwnerSettings(
        {
          payment_method: s.payment_method ?? '',
          account_name: s.account_name ?? '',
          account_number: s.account_number ?? '',
          contact_email: s.contact_email ?? '',
          contact_phone: s.contact_phone ?? '',
          ...(newCode ? { current_code: currentCode, new_code: newCode } : {}),
        },
        qr,
      );
      if (result.token) ownerToken.set(result.token);
      setS(result);
      setQr(null);
      setCurrentCode('');
      setNewCode('');
      setMsg(newCode ? 'Saved. Your code was changed and every other device was logged out.' : 'Saved.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const field = (key: keyof OwnerSettings, label: string, placeholder = '') => (
    <label>
      {label}
      <input value={s[key] ?? ''} placeholder={placeholder} onChange={(e) => setS({ ...s, [key]: e.target.value })} />
    </label>
  );

  return (
    <>
      <button className="back-link link" onClick={() => navigate('/owner/shop')}>
        ← Shop
      </button>
      <h1>Payment &amp; settings</h1>
      <form className="settings" onSubmit={save}>
        <div className="card form-grid">
          <h2>Payment QR code</h2>
          <p className="muted">Buyers see this after you approve their order.</p>
          {(qrPreview || s.payment_qr_url) && <img src={qrPreview ?? s.payment_qr_url!} alt="Payment QR" className="qr" />}
          <FileInput imagesOnly label={s.payment_qr_url ? 'Replace QR code' : 'Upload QR code'} onFile={setQr} />
          {field('payment_method', 'Payment method', 'e.g. GCash')}
          {field('account_name', 'Account name')}
          {field('account_number', 'Account number (optional)')}
        </div>
        <div className="card form-grid">
          <h2>Contact info</h2>
          {field('contact_email', 'Email')}
          {field('contact_phone', 'Mobile number', '09XX XXX XXXX')}
        </div>
        <div className="card form-grid">
          <h2>Change private code</h2>
          <p className="muted">Changing the code logs out every device, including a lost phone.</p>
          <label>
            Current code
            <input type="password" value={currentCode} onChange={(e) => setCurrentCode(e.target.value)} autoComplete="current-password" />
          </label>
          <label>
            New code (at least 8 characters)
            <input type="password" value={newCode} onChange={(e) => setNewCode(e.target.value)} autoComplete="new-password" />
          </label>
        </div>
        <ErrorText>{error}</ErrorText>
        {msg && <p className="success">{msg}</p>}
        <button className="btn primary big" disabled={busy}>
          {busy ? 'Saving…' : 'Save settings'}
        </button>
      </form>
    </>
  );
}
