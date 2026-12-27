import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatPHP } from '@craftiful/shared';
import type { PinOption, StickerSet } from '@craftiful/shared';
import { api } from '../api';
import { CONTACT_EMAIL, FACEBOOK_URL } from '../brand';
import { Edge, SiteFooter, SiteHeader, TrackOrderModal } from '../components/common';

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

const SCALLOPS = 14;

function PinArt() {
  return (
    <div className="art" aria-hidden="true">
      <svg className="scallop" viewBox="0 0 220 220">
        <g fill="var(--pink)">
          {Array.from({ length: SCALLOPS }, (_, i) => (
            <circle
              key={i}
              r="24"
              cx={110 + 82 * Math.cos((2 * Math.PI * i) / SCALLOPS)}
              cy={110 + 82 * Math.sin((2 * Math.PI * i) / SCALLOPS)}
            />
          ))}
          <circle cx="110" cy="110" r="86" />
        </g>
      </svg>
      <div className="pin">
        <span>PUT YOUR</span>
        <b>OWN DESIGN</b>
        <span>HERE!</span>
      </div>
      <div className="size">37 mm / 1.46 inch</div>
      <i className="spark s1">✦</i>
      <i className="spark s2">✦</i>
      <i className="spark s3">✦</i>
    </div>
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
              <button className="btn ghost" onClick={() => setTracking(true)}>
                Track order
              </button>
            </div>
          </div>
          <PinArt />
        </section>
        <Edge color="var(--pink)" />

        <section className="section">
          <div className="section__inner">
            <h2>Small pin, your whole idea</h2>
            <ul className="feats">
              {FEATURES.map(([title, text]) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="section tint" id="order">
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
        </section>
        <Edge color="var(--blush)" />

        {(sets.length > 0 || pin) && (
          <section className="section" id="prices">
            <div className="section__inner">
              <h2>Price list</h2>
              <p className="sub">One design per sticker set. Want another design? Just add another set to your cart.</p>
              <div className="price-grid">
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
                {pin && (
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
                )}
              </div>
            </div>
          </section>
        )}

        <Edge color="var(--page-edge, var(--cream))" bg="var(--orange)" />
        <section className="cta">
          <h2>Got a design in mind? Let’s pin it.</h2>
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
