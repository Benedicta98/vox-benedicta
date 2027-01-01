/**
 * Keeps the reader's place when the language changes. The two versions are built from the same parts, so the
 * n-th heading or paragraph of one page is the n-th of the other: what is remembered is which of them stood
 * nearest to the top of the window and how far from it, never a number of pixels from the top of the page
 * (the two texts differ in length). Only in the browser.
 */
const KEY = 'place';
/** Just below the header. */
const TOP = 96;
const MARKS = 'main h1, main h2, main h3, main h4, main p, main li, main figure, main summary, main blockquote';
const page = () => location.pathname.replace(/^\/(hu|en)(?=\/|$)/, '').replace(/\/$/, '');
const room = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
/** Not carried along by the window: what sticks or floats says nothing about where the reader is. */
function still(el) {
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const how = getComputedStyle(e).position;
    if (how === 'sticky' || how === 'fixed') return false;
  }
  return true;
}

/** Call right before leaving for the other language. */
export function keepPlace() {
  try {
    sessionStorage.removeItem(KEY);
    if (scrollY < 8) return;
    const marks = [...document.querySelectorAll(MARKS)];
    const near = marks
      .map((el, at) => ({ el, at, r: el.getBoundingClientRect() }))
      .filter((m) => m.r.height > 0)
      .sort((a, b) => Math.abs(a.r.top - TOP) - Math.abs(b.r.top - TOP))
      .find((m) => still(m.el));
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        page: page(),
        at: near?.at ?? -1,
        of: marks.length,
        dy: near ? near.r.top - TOP : 0,
        share: scrollY / room(),
        time: Date.now(),
      }),
    );
  } catch {}
}

/**
 * Call when a page has arrived: if the reader has just come from the same page in the other language, goes back
 * to the place, and again while pictures and late parts find their height. Anything the reader does ends it.
 */
export function findPlace() {
  let kept;
  try {
    kept = JSON.parse(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
  } catch {}
  if (!kept || kept.page !== page() || Date.now() - kept.time > 15_000) return () => {};
  // (A #part in the address does not matter here: the reader has long read on from where it once led.)
  let own = true;
  const stop = () => (own = false);
  const go = () => {
    if (!own) return;
    const marks = [...document.querySelectorAll(MARKS)];
    const mark = marks.length === kept.of ? marks[kept.at] : null;
    // The same heading or paragraph at the same height; where the two pages are built differently, the same share of the way.
    const top = mark ? scrollY + mark.getBoundingClientRect().top - TOP - kept.dy : kept.share * room();
    scrollTo({ top: Math.max(0, top), behavior: 'instant' });
  };
  const timers = [0, 120, 400, 900, 1600, 3000].map((ms) => setTimeout(go, ms));
  // After the click that brought the reader here has ended: that one is not a sign of wanting to be elsewhere.
  const listen = setTimeout(() => {
    for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(e, stop, { once: true, passive: true });
  }, 50);
  return () => {
    stop();
    clearTimeout(listen);
    timers.forEach(clearTimeout);
    for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown']) removeEventListener(e, stop);
  };
}
