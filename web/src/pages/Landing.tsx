import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatPHP } from '@craftiful/shared';
import type { PinOption, StickerSet } from '@craftiful/shared';
import { api } from '../api';
import { CONTACT_EMAIL, FACEBOOK_URL } from '../brand';
import { Edge, SiteFooter, SiteHeader, TrackOrderModal } from '../components/common';
import { Girl } from '../components/Girl';

const FEATURES: [string, string][] = [
  ['Any design', 'Your art, a photo, a logo or a doodle. Upload it, or pick one from our designs.'],
  ['Pins & stickers', '37 mm button pins, or sticker sets from mini 1.5" to extra-large 4".'],
  ['No account needed', 'Order in a few steps. Your tracking number is all you need to come back.'],
];

const STEPS: [string, string][] = [
  ['Pick & upload', 'Choose stickers or pins, then upload your design or browse ours.'],
  ['Choose your option', 'Pick a sticker set or how many pins, and add it to your cart.'],
  ['Place your order', 'Enter your contact details and save your tracking number.'],
  ['Pay & track', 'Once approved, pay via QR, then follow your order until it’s ready to claim.'],
];

/** Pink cloud label with stitching, above each price group. */
function PriceLabel({ children }: { children: string }) {
  const cloud = `M38 12${'q23.5 -14 47 0'.repeat(5)}C318 12 318 74 273 74${'q-23.5 14 -47 0'.repeat(5)}C-7 74 -7 12 38 12Z`;
  const rays = 'M30 8 14 -8M26 22H2M30 36 14 52';
  return (
    <h2 className="price-label">
      <svg viewBox="-50 0 411 86" aria-hidden="true">
        <path d={cloud} fill="var(--blush)" stroke="var(--pink)" strokeOpacity="0.45" strokeWidth="4" />
        <path
          d={cloud}
          transform="translate(155.5 43) scale(0.95 0.86) translate(-155.5 -43)"
          fill="none"
          stroke="var(--pink)"
          strokeOpacity="0.7"
          strokeWidth="1.5"
          strokeDasharray="7 5"
        />
        <g stroke="var(--purple)" strokeWidth="6" strokeLinecap="round">
          <path d={rays} transform="translate(-42 25) scale(0.9 0.8)" />
          <path d={rays} transform="translate(353 25) scale(-0.9 0.8)" />
        </g>
      </svg>
      <span>{children}</span>
    </h2>
  );
}

export function Landing() {
  const [params] = useSearchParams();
  const expired = params.get('owner') === 'expired';
  const [tracking, setTracking] = useState(expired);
  const [sets, setSets] = useState<StickerSet[]>([]);
  const [pin, setPin] = useState<PinOption | null>(null);

  useEffect(() => {
    api.stickerSets().then(setSets).catch(() => {});
    api.pinOptions().then((p) => setPin(p[0] ?? null)).catch(() => {});
  }, []);

  return (
    <>
      <SiteHeader />
      <main id="top">
        <section className="hero">
          <div className="hero__text">
            <h1>Upload your design and let’s turn it into pins or stickers.</h1>
            <p className="lead">Pick a product, send us your art, and we’ll craft it by hand: packed and ready to give.</p>
            <div className="actions">
              <Link to="/create/sticker" className="btn">
                Stickers
              </Link>
              <Link to="/create/pin" className="btn">
                Pins
              </Link>
              <button className="btn track" onClick={() => setTracking(true)}>
                Track order
              </button>
            </div>
          </div>
          <Girl pose="wave" greets says="Hi! Welcome to Ms. Craftiful!" />
        </section>
        <Edge color="var(--pink)" />

        <section className="section girl-right">
          <div className="section__inner">
            <h2>Your vision, Our creation!</h2>
            <ul className="feats">
              {FEATURES.map(([title, text]) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
          <Girl pose="wink" says="Your idea, made by hand!" />
        </section>

        <section className="section tint girl-left" id="order">
          <div className="section__inner">
            <h2>How to order</h2>
            <ol className="how">
              {STEPS.map(([title, text]) => (
                <li key={title}>
                  <b>{title}</b>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </div>
          <Girl pose="teach" says="It’s easy, just 4 steps!" />
        </section>
        <Edge color="var(--blush)" />

        {(sets.length > 0 || pin) && (
          <section className="section girl-corner" id="prices">
            <div className="section__inner">
              {sets.length > 0 && (
                <>
                  <PriceLabel>Stickers</PriceLabel>
                  <p className="sub center">One design per sticker set. Want another design? Just add another set to your cart.</p>
                  <div className="price-cards">
                    {sets.map((s) => (
                      <Link key={s.id} to="/create/sticker" className="craft-card">
                        <div className="craft-card__box">
                          <p className="craft-card__title">Set {s.code}</p>
                          <div className="craft-card__body">
                            <strong>{s.size_label}</strong>
                            <span>{s.pieces} pcs</span>
                            <small>{s.common_use}</small>
                          </div>
                        </div>
                        <div className="craft-card__foot">
                          <span>{formatPHP(s.price)}</span>
                          <span className="buy">Order</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </>
              )}
              {pin && (
                <>
                  <PriceLabel>Pin badge</PriceLabel>
                  <div className="price-cards">
                    <Link to="/create/pin" className="craft-card">
                      <div className="craft-card__box">
                        <p className="craft-card__title">{pin.name}</p>
                        <div className="craft-card__body">
                          <span className="mini" />
                          <strong>{pin.size_label}</strong>
                        </div>
                      </div>
                      <div className="craft-card__foot">
                        <span>{formatPHP(pin.price)} each</span>
                        <span className="buy">Order</span>
                      </div>
                    </Link>
                  </div>
                </>
              )}
            </div>
            <Girl pose="laugh" says="Pick your favorite!" />
          </section>
        )}

        <Edge color="var(--page-edge, var(--cream))" bg="var(--orange)" />
        <section className="cta">
          <h2>Got a design in mind? Let’s make it.</h2>
          <p>Order right here, or PM us directly. Thank you for choosing Ms. Craftiful!</p>
          <div className="actions">
            <Link to="/create/pin" className="btn">
              Start my order
            </Link>
            <a className="btn ghost" href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">
              Message on Facebook
            </a>
            <a className="btn ghost" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
      {tracking && <TrackOrderModal expired={expired} onClose={() => setTracking(false)} />}
    </>
  );
}
