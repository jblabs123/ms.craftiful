import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { formatPHP } from '@craftiful/shared';
import type { Design, PinOption, Product, StickerSet } from '@craftiful/shared';
import { api, errorMessage } from '../api';
import { useCart, useObjectUrl, type CartDesign } from '../cart';
import { DesignThumb, ErrorText, FileInput, Page, Spinner } from '../components/common';
import { DesignEditor } from '../design/DesignEditor';
import { ProductPreview } from '../design/ProductPreview';
import { draftFromCatalog, draftFromFile, finishDraft, fitWhole, removeBackground, type Draft } from '../design/draft';

/** What the buyer picked in step 1: a picture they can adjust, or a file used exactly as it is (PDF). */
type Choice = { kind: 'draft'; draft: Draft } | { kind: 'as-is'; design: CartDesign };

export function Create() {
  const { product } = useParams<{ product: Product }>();
  if (product !== 'sticker' && product !== 'pin') return <Navigate to="/" replace />;
  return <CreateFlow key={product} product={product} />;
}

function CreateFlow({ product }: { product: Product }) {
  const [design, setDesign] = useState<CartDesign | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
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
          choice={choice}
          setChoice={setChoice}
          onNext={(d) => {
            setDesign(d);
            setStep(2);
          }}
        />
      ) : (
        <ChooseOption product={product} design={design!} onBack={() => setStep(1)} />
      )}
    </Page>
  );
}

const REMOVING = 'Removing the background…';

function catalogOf(choice: Choice | null) {
  const design = choice?.kind === 'draft' ? choice.draft.catalog : choice?.design;
  return design?.kind === 'catalog' ? design : null;
}

/** Runs when the preview card appears, which may be below a long list of catalog designs. */
function scrollToPreview(el: HTMLElement | null) {
  el?.scrollIntoView({ block: 'nearest' });
}

function ChooseDesign({
  product,
  choice,
  setChoice,
  onNext,
}: {
  product: Product;
  choice: Choice | null;
  setChoice: React.Dispatch<React.SetStateAction<Choice | null>>;
  onNext: (d: CartDesign) => void;
}) {
  const [tab, setTab] = useState<'upload' | 'browse'>(catalogOf(choice) ? 'browse' : 'upload');
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [canCut, setCanCut] = useState(false);
  // Goes up with every new pick, so a slow result for an earlier design is ignored.
  const latest = useRef(0);
  const catalog = catalogOf(choice);

  const begin = (message: string) => {
    setChoice(null);
    setBusy(message);
    setError(null);
    setNotice(null);
    setCanCut(false);
    return ++latest.current;
  };

  const patchDraft = (patch: Partial<Draft>) =>
    setChoice((c) => (c?.kind === 'draft' ? { kind: 'draft', draft: { ...c.draft, ...patch } } : c));

  const cutBackground = async (draft: Draft, job: number) => {
    setBusy(REMOVING);
    setNotice(null);
    setCanCut(false);
    try {
      const cut = await removeBackground(draft.original);
      if (job !== latest.current) return;
      if (cut) patchDraft({ ...cut, useCut: true, frame: fitWhole(cut.cut), touched: true });
      else setNotice('We could not tell the background apart from your design, so it was left as it is.');
    } catch {
      if (job !== latest.current) return;
      setNotice('The background could not be removed. Check your connection and try again, or continue with the background.');
      setCanCut(true);
    }
    setBusy(null);
  };

  const skipCut = () => {
    latest.current++;
    setBusy(null);
    setNotice('The background was kept.');
    setCanCut(true);
  };

  const pickFile = async (file: File) => {
    const job = begin('Opening your design…');
    if (file.type === 'application/pdf') {
      setChoice({ kind: 'as-is', design: { kind: 'upload', file, name: file.name, type: file.type } });
      setBusy(null);
      return;
    }
    try {
      const draft = await draftFromFile(file);
      if (job !== latest.current) return;
      setChoice({ kind: 'draft', draft });
      await cutBackground(draft, job);
    } catch {
      if (job !== latest.current) return;
      setError('This picture could not be opened. Please try another file.');
      setBusy(null);
    }
  };

  const pickCatalog = async (d: Design) => {
    const design = { kind: 'catalog' as const, id: d.id, title: d.title, image_url: d.image_url };
    const job = begin('Opening the design…');
    let next: Choice = { kind: 'as-is', design };
    try {
      next = { kind: 'draft', draft: await draftFromCatalog(design) };
    } catch (err) {
      console.error('Catalog design cannot be adjusted', err); // it can still be ordered as it is
    }
    if (job !== latest.current) return;
    setChoice(next);
    setCanCut(product === 'pin' && next.kind === 'draft'); // catalog pictures are only cut out if the buyer asks
    setBusy(null);
  };

  const next = async () => {
    if (!choice) return;
    if (choice.kind === 'as-is') return onNext(choice.design);
    setBusy('Saving your design…');
    try {
      onNext(await finishDraft(choice.draft, product));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  };

  useEffect(
    () => () => {
      latest.current++;
    },
    [],
  );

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
            label={choice && !catalog ? 'Choose a different file' : 'Click to choose a file, or drop it here'}
            onFile={(file) => void pickFile(file)}
          />
          <p className="muted small">We remove the background for you. PDF files are sent as they are, without a preview.</p>
        </div>
      ) : (
        <div className="card">
          {!designs && !error && <Spinner />}
          {designs?.length === 0 && <p className="muted">No designs in the catalog yet. Upload your own instead.</p>}
          <div className="design-grid">
            {designs?.map((d) => {
              const active = catalog?.id === d.id;
              return (
                <button
                  key={d.id}
                  className={`design-card${active ? ' selected' : ''}`}
                  onClick={() => void pickCatalog(d)}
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

      <ErrorText>{error}</ErrorText>
      {(busy || choice) && (
        <div className="card" ref={scrollToPreview}>
          <h2>{product === 'pin' ? 'Your pin' : 'Your sticker'}</h2>
          <div role="status">
            {busy && (
              <div className="editor-busy">
                <Spinner />
                {busy}
                {busy === REMOVING && (
                  <>
                    <span className="muted small">Photos take longer, mostly the first time.</span>
                    <button className="btn ghost small" onClick={skipCut}>
                      Keep the background
                    </button>
                  </>
                )}
              </div>
            )}
            {notice && <p className="warn">{notice}</p>}
          </div>
          {canCut && !busy && choice?.kind === 'draft' && (
            <p>
              <button className="btn ghost small" onClick={() => void cutBackground(choice.draft, ++latest.current)}>
                Remove the background
              </button>
            </p>
          )}
          {choice?.kind === 'draft' && !busy && <DesignEditor product={product} draft={choice.draft} onChange={patchDraft} />}
          {choice?.kind === 'as-is' &&
            (choice.design.kind === 'upload' ? (
              <p>
                <strong>{choice.design.name}</strong> is ready to send. For a preview, upload a PNG, JPG or WEBP picture instead.
              </p>
            ) : (
              <ProductPreview product={product} url={choice.design.image_url} />
            ))}
        </div>
      )}

      <div className="actions">
        <button className="btn primary" disabled={!choice || !!busy} onClick={() => void next()}>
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
        {design.kind === 'upload' && design.type === 'application/pdf' ? (
          <DesignThumb url={preview} isPdf alt="Chosen design" size={80} />
        ) : (
          <ProductPreview product={product} url={design.kind === 'upload' ? preview : design.image_url} pieces={set?.pieces} />
        )}
        <div>
          <strong>{design.kind === 'upload' ? design.name : design.title}</strong>
          <p className="muted">{design.kind === 'catalog' ? 'From our catalog' : design.catalogTitle ? 'From our catalog, adjusted by you' : 'Your upload'}</p>
          {set && <p className="muted">One set: {set.pieces} pieces, {set.size_label} each</p>}
        </div>
        <button className="btn ghost" onClick={onBack}>
          Change or adjust design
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
