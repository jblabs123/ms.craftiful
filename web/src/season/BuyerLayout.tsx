import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { SeasonContext } from './context';
import { startEffect } from './effects';
import { previewSeason, seasonFor, themeOf, type SeasonId } from './themes';
import './season.css';

const preview = previewSeason(window.location.search);
const currentSeason = () => preview ?? seasonFor(new Date());

/** Wraps the buyer pages: applies this month's theme (or `always`) and its background animation. Owner pages stay plain. */
export function BuyerLayout({ always }: { always?: SeasonId }) {
  const [month, setSeason] = useState(currentSeason);
  const season = always ?? month;
  const canvas = useRef<HTMLCanvasElement>(null);

  // A tab left open past midnight on the last of the month picks up the new theme.
  useEffect(() => {
    const check = () => setSeason(currentSeason());
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const toolbar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previousToolbar = toolbar?.content;
    const theme = themeOf(season);
    root.dataset.season = season;
    if (theme.page) root.style.setProperty('--page-bg', theme.page);
    if (theme.hero) root.style.setProperty('--hero-bg', theme.hero);
    if (toolbar) toolbar.content = theme.toolbar;

    // Visitors who ask their device for less motion keep the theme without the animation.
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let stop = () => {};
    const run = () => {
      stop();
      stop = reduced.matches ? () => {} : startEffect(canvas.current!, theme.effect);
    };
    run();
    reduced.addEventListener('change', run);

    return () => {
      reduced.removeEventListener('change', run);
      stop();
      delete root.dataset.season;
      root.style.removeProperty('--page-bg');
      root.style.removeProperty('--hero-bg');
      if (toolbar && previousToolbar) toolbar.content = previousToolbar;
    };
  }, [season]);

  return (
    <SeasonContext.Provider value={season}>
      <canvas ref={canvas} className="season-canvas" aria-hidden="true" />
      <Outlet />
    </SeasonContext.Provider>
  );
}
