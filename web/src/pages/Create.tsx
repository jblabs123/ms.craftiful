import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { formatPHP } from '@craftiful/shared';
import type { Design, PinOption, Product, StickerSet } from '@craftiful/shared';
import { api, errorMessage } from '../api';
import { useCart, useObjectUrl, type CartDesign } from '../cart';
import { DesignThumb, ErrorText, FileInput, Page, Spinner } from '../components/common';

export function Create() {
  const { product } = useParams<{ product: Product }>();
  if (product !== 'sticker' && product !== 'pin') return <Navigate to="/" replace />;
  return <CreateFlow key={product} product={product} />;
}

function CreateFlow({ product }: { product: Product }) {
  const [design, setDesign] = useState<CartDesign | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const noun = product === 'sticker' ? 'Stickers' : 'Pins';

  return (
    <Page title={`${noun}: ${step === 1 ? 'choose your design' : 'choose your option'}`} back={step === 1 ? '/' : undefined}>
      <ol className="steps">
        <li className={step === 1 ? 'current' : 'done'}>1. Design</li>
        <li className={step === 2 ? 'current' : ''}>2. Option</li>
        <li>3. Cart</li>
      </ol>
      {step === 1 ? (
        <ChooseDesign
          product={product}
          selected={design}
          onSelect={setDesign}
          onNext={() => setStep(2)}
        />
      ) : (
        <ChooseOption product={product} design={design!} onBack={() => setStep(1)} />
      )}
    </Page>
  );
}

function ChooseDesign({
  product,
  selected,
  onSelect,
  onNext,
}: {
  product: Product;
  selected: CartDesign | null;
  onSelect: (d: CartDesign | null) => void;
  onNext: () => void;
}) {
  const [tab, setTab] = useState<'upload' | 'browse'>(selected?.kind === 'catalog' ? 'browse' : 'upload');
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uploadPreview = useObjectUrl(selected?.kind === 'upload' ? selected.file : null);

  useEffect(() => {
    if (tab !== 'browse' || designs) return;
    api.catalogDesigns(product).then(setDesigns).catch((e) => setError(errorMessage(e)));
  }, [tab, product, designs]);

  return (
    <section>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'upload'} className={tab === 'upload' ? 'active' : ''} onClick={() => setTab('upload')}>
          Upload my design
        </button>
        <button role="tab" aria-selected={tab === 'browse'} className={tab === 'browse' ? 'active' : ''} onClick={() => setTab('browse')}>
          Browse designs
        </button>
      </div>

      {tab === 'upload' ? (
        <div className="card">
          <FileInput
            label={selected?.kind === 'upload' ? 'Choose a different file' : 'Click to choose a file, or drop it here'}
            onFile={(file) => onSelect({ kind: 'upload', file, name: file.name, type: file.type })}
          />
          {selected?.kind === 'upload' && (
            <div className="preview">
              <DesignThumb url={uploadPreview} isPdf={selected.type === 'application/pdf'} alt="Your design" size={220} />
              <p>{selected.name}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <ErrorText>{error}</ErrorText>
          {!designs && !error && <Spinner />}
          {designs?.length === 0 && <p className="muted">No designs in the catalog yet. Upload your own instead.</p>}
          <div className="design-grid">
            {designs?.map((d) => {
              const active = selected?.kind === 'catalog' && selected.id === d.id;
              return (
                <button
                  key={d.id}
                  className={`design-card${active ? ' selected' : ''}`}
                  onClick={() => onSelect({ kind: 'catalog', id: d.id, title: d.title, image_url: d.image_url })}
                >
                  <img src={d.image_url} alt={d.title} loading="lazy" />
                  <span>{d.title}</span>
                  {d.category && <small>{d.category}</small>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="actions">
        <button className="btn primary" disabled={!selected} onClick={onNext}>
          Next: choose option
        </button>
      </div>
    </section>
  );
}

function ChooseOption({ product, design, onBack }: { product: Product; design: CartDesign; onBack: () => void }) {
  const cart = useCart();
  const navigate = useNavigate();
  const [sets, setSets] = useState<StickerSet[] | null>(null);
  const [pins, setPins] = useState<PinOption[] | null>(null);
  const [setId, setSetId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(product === 'pin' ? 10 : 1);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const preview = useObjectUrl(design.kind === 'upload' ? design.file : null);

  useEffect(() => {
    const load = product === 'sticker' ? api.stickerSets().then(setSets) : api.pinOptions().then(setPins);
    load.catch((e) => setError(errorMessage(e)));
  }, [product]);

  const set = sets?.find((s) => s.id === setId);
  const pin = pins?.[0];
  const unit = product === 'sticker' ? set?.price ?? 0 : pin?.price ?? 0;
  const validQty = Number.isInteger(quantity) && quantity >= 1 && quantity <= 1000;

  const addToCart = () => {
    if (product === 'sticker' && !set) return setError('Choose a sticker set.');
    if (product === 'pin' && !pin) return setError('Pins are not available right now.');
    if (!validQty) return setError('Enter a quantity from 1 to 1000.');
    cart.add({
      product,
      design,
      sticker_set_id: set?.id ?? null,
      pin_option_id: product === 'pin' ? pin!.id : null,
      option_label: set ? `Set ${set.code} · ${set.size_label} · ${set.pieces} pcs` : `${pin!.name} · ${pin!.size_label}`,
      unit_price: unit,
      quantity,
      note: note.trim(),
    });
    navigate('/cart');
  };

  return (
    <section>
      <div className="card selected-design">
        <DesignThumb
          url={design.kind === 'upload' ? preview : design.image_url}
          isPdf={design.kind === 'upload' && design.type === 'application/pdf'}
          alt="Chosen design"
          size={80}
        />
        <div>
          <strong>{design.kind === 'upload' ? design.name : design.title}</strong>
          <p className="muted">{design.kind === 'upload' ? 'Your upload' : 'From our catalog'}</p>
        </div>
        <button className="btn ghost" onClick={onBack}>
          Change design
        </button>
      </div>

      {!sets && !pins && !error && <Spinner />}

      {product === 'sticker' && sets && (
        <>
          <h2>Choose a sticker set</h2>
          <p className="muted">Every piece in a set uses this one design. Want another design? Add another set to your cart.</p>
          <div className="set-grid">
            {sets.map((s) => (
              <button key={s.id} className={`set-card${s.id === setId ? ' selected' : ''}`} onClick={() => setSetId(s.id)}>
                <span className="set-code">Set {s.code}</span>
                <strong>{s.size_label}</strong>
                <span>{s.pieces} pcs</span>
                <small>{s.common_use}</small>
                <span className="price">{formatPHP(s.price)}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {product === 'pin' && pin && (
        <div className="card">
          <h2>{pin.name}</h2>
          <p>
            One size: <strong>{pin.size_label}</strong> · {formatPHP(pin.price)} per pin
          </p>
        </div>
      )}

      <div className="card form-grid">
        <label>
          {product === 'sticker' ? 'How many sets?' : 'How many pins?'}
          <input
            type="number"
            min={1}
            max={1000}
            value={Number.isNaN(quantity) ? '' : quantity}
            onChange={(e) => setQuantity(e.target.valueAsNumber)}
          />
        </label>
        <label>
          Note to the owner <span className="muted">(optional)</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. white border please" rows={2} />
        </label>
      </div>

      <div className="actions spread">
        <div className="line-total">
          {validQty && unit > 0 ? (
            <>
              {quantity} × {formatPHP(unit)} = <strong>{formatPHP(unit * quantity)}</strong>
            </>
          ) : (
            <span className="muted">Choose an option to see the price</span>
          )}
        </div>
        <button className="btn primary" onClick={addToCart} disabled={(product === 'sticker' && !set) || !validQty}>
          Add to cart
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
