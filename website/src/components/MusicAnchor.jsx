'use client';
import { useEffect } from 'react';

/** Where this page writes down in which language it was last read, and when it was left. */
const LEFT = 'left:music';

/**
 * Whether the reader has just come from this page in the other language. The language switch leaves a note of the
 * place they were reading at (i18n/place.js), still here when the page arrives; at the very top of a page it leaves
 * none, so the page also says itself, on leaving, which language it was read in.
 */
function comesFromTwin(lang) {
  try {
    const kept = JSON.parse(sessionStorage.getItem('place'));
    const here = location.pathname.replace(/^\/(hu|en)(?=\/|$)/, '').replace(/\/$/, '');
    if (kept && kept.page === here && Date.now() - kept.time < 15_000) return true;
    const left = JSON.parse(sessionStorage.getItem(LEFT));
    return !!left && left.lang !== lang && Date.now() - left.time < 3000;
  } catch {
    return false;
  }
}

/**
 * The photographs and the works of this page arrive after it, and each arrival pushes what stands below further
 * down: a link to a part of the page (#repertoire, #composition, #work-…, #composer-…) would land too high.
 * So the part a link asked for is put back in its place whenever the page grows, until the visitor does
 * something, or the page has had the time to settle.
 */
export default function MusicAnchor() {
  useEffect(() => {
    const lang = location.pathname.match(/^\/(hu|en)(?=\/|$)/)?.[1] ?? '';
    const twin = comesFromTwin(lang);
    const leave = () => {
      try {
        sessionStorage.setItem(LEFT, JSON.stringify({ lang, time: Date.now() }));
      } catch {}
    };
    const id = decodeURIComponent(location.hash.slice(1));
    const page = document.querySelector('main');
    if (!id) return leave;
    if (twin) {
      // A change of language carries the whole address over, the part a link once asked for included. The reader has
      // read on since: they are taken to where they were reading, not back to that part. The address lets go of it,
      // so that nothing on the page follows it again and the place kept for the other language is found.
      try {
        history.replaceState(history.state, '', location.pathname + location.search);
      } catch {}
      return leave;
    }
    if (!page || !('ResizeObserver' in window)) return leave;
    let at = NaN;
    const hold = () => {
      const target = document.getElementById(id);
      if (!target) return;
      const top = target.getBoundingClientRect().top;
      // The first time it goes where the browser puts such a target; afterwards only if it has been pushed away.
      if (Number.isNaN(at) || Math.abs(top - at) > 2) {
        target.scrollIntoView({ behavior: 'instant' });
        at = target.getBoundingClientRect().top;
      }
    };
    const grown = new ResizeObserver(hold);
    const stop = () => grown.disconnect();
    grown.observe(page);
    const signs = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
    // After the click that brought the visitor here has ended: that one is no sign of wanting to be elsewhere.
    const listen = setTimeout(() => signs.forEach((e) => addEventListener(e, stop, { once: true, passive: true })), 50);
    const enough = setTimeout(stop, 8000);
    return () => {
      leave();
      stop();
      clearTimeout(listen);
      clearTimeout(enough);
      signs.forEach((e) => removeEventListener(e, stop));
    };
  }, []);
  return null;
}
