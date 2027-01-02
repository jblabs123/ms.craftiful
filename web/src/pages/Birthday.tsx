import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Girl } from '../components/Girl';
import { isIviesBirthday, playBirthdaySong } from '../season/birthday';
import { startEffect } from '../season/effects';
import { BIRTHDAY } from '../season/outfits';

/** How long the candles stay out and the fireworks go on, in ms. */
const PARTY = 10_000;

/** A surprise for Ivie, the owner. Opens by typing "ivie" in the Track order box, only on her birthday. */
export function Birthday() {
  const [open] = useState(() => isIviesBirthday());
  return open ? <Party /> : <Navigate to="/" replace />;
}

function Party() {
  const [blown, setBlown] = useState(false);
  const [playing, setPlaying] = useState(false);
  const sky = useRef<HTMLCanvasElement>(null);
  const stopSong = useRef(() => {});

  // Blowing out the candles sets off fireworks. Then they light again, ready for another wish.
  useEffect(() => {
    if (!blown) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stop = reduced
      ? () => {}
      : startEffect(sky.current!, { kind: 'fireworks', colors: ['#e9569c', '#f2a516', '#2f8fc6', '#7a58cf', '#3fa667'], pace: 0.3 });
    const timer = setTimeout(() => setBlown(false), PARTY);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [blown]);

  useEffect(() => () => stopSong.current(), []);

  const toggleSong = () => {
    if (playing) stopSong.current();
    else stopSong.current = playBirthdaySong(() => setPlaying(false));
    setPlaying(!playing);
  };

  return (
    <main className={`birthday${blown ? ' blown' : ''}`}>
      <h1>Happy Birthday, Ivie!</h1>
      <p className="birthday__wish">
        To our one and only Ms. Craftiful: may your day be as bright, sweet and colorful as everything you create.
      </p>
      <div className="birthday__girls">
        <Girl pose="cheer" says="Happy birthday!" wears={BIRTHDAY.cheer} />
        <Girl pose="wink" says="This one’s for you!" wears={BIRTHDAY.gift} />
        <Girl pose="cake" says={blown ? 'Yay! Wish granted!' : 'Make a wish, then tap the cake!'} wears={BIRTHDAY.cake} onTap={() => setBlown(true)} />
        <Girl pose="teach" says="Enjoy your day!" wears={BIRTHDAY.balloons} />
        <Girl pose="laugh" says="We love you!" wears={BIRTHDAY.joy} />
      </div>
      <div className="birthday__floor">
        <button className="btn secondary" onClick={toggleSong}>
          {playing ? '■ Stop the song' : '♪ Play the song'}
        </button>
        <Link to="/" className="btn primary">
          Back to the shop
        </Link>
      </div>
      <canvas ref={sky} className="birthday__sky" aria-hidden="true" />
    </main>
  );
}
