/**
 * The motion toolkit: what any element of the site can ask for with an attribute, on any page, in either language.
 * No component is needed. The behaviour is below, the look in styles/base.css under "The toolkit". All of it rests
 * when the visitor has switched motion off (html[data-motion='off']), and nothing is ever hidden without scripts.
 *
 * UNDER THE POINTER (mouse or pen; a finger gets none of it)
 *
 *   data-glow            A soft warm light follows the pointer across the element: on cards, tiles, rows, pictures.
 *                          <li data-glow>…</li>
 *                        The light is the element's ::after (keep that free) and needs the element positioned (it
 *                        gets position: relative unless its own style says otherwise). It reaches 22px beyond the
 *                        element (never further than the page's margin) and fades out there; an element that clips
 *                        its content ends it at its own edge.
 *                        Nothing is clipped by the toolkit, so data-glow="open" looks the same and may stay.
 *                        The script sets --gx / --gy (pixels from the top left) and data-glowing while the pointer
 *                        is there. To tune: --glow (strength, 0.13), --glow-size (radius, 380px), --glow-tint (r g b).
 *
 *   data-tilt="5"        The element leans in space towards the pointer, five degrees at most, and eases back.
 *   data-depth="18"      A descendant of it that floats above: the larger the number, the further it shifts.
 *                          <a class="card" data-tilt="4"><img …/><h3 data-depth="18">…</h3></a>
 *                        While it leans the element carries data-tilting, --tilt-x / --tilt-y (-1…1) and an inline
 *                        transform (its own is put back afterwards); at rest it has none, so its text stays sharp.
 *                        Put hover transforms of your own on an inner element. data-depth uses translate.
 *   data-tilt-plane      A descendant of it that leans in its place: the picture of a card that also carries words.
 *                        The card itself then stays flat, so that its words are sharp while it answers the hand
 *                        (a turned surface is drawn softer on ordinary screens); data-depth shifts them as before.
 *                          <a class="card" data-tilt="3"><span data-tilt-plane><img …/></span><h3 data-depth="18">…</h3></a>
 *                        The plane needs no transform of its own, and a picture in it that is a little larger than
 *                        the card (2% is enough), so that no edge of it shows while it turns.
 *
 *   data-lean="8"        The element leans up to eight pixels towards the pointer, as .gold-button and
 *                        .outline-button do without being asked. Uses translate (--mag-x / --mag-y).
 *                          <button data-lean="5">…</button>
 *
 * ON THE WAY THROUGH THE WINDOW
 *
 *   data-reveal          The element unveils when it comes into sight, and goes back once it has left below the
 *                        window, so it plays again on the way back down; what leaves above stays. Only what lies
 *                        below the window is ever hidden (data-seen="wait", then "in"), and it shows at once when
 *                        the keyboard reaches into it. Those that arrive together follow one another (--n).
 *                          rise    (default) comes up out of the dark                 <p data-reveal>…</p>
 *                          mask    a picture or its frame wipes open from above       <figure data-reveal="mask"><img …/></figure>
 *                          zoom    a frame fades in and the picture in it settles from slightly larger: in step
 *                                  with the scrolling where the browser can and no ancestor clips (data-scrub),
 *                                  otherwise in time. On an <img> itself the whole picture settles.
 *                                                                                      <div data-reveal="zoom"><img …/></div>
 *                          words   a heading's words come up line after line          <h2 data-reveal="words">…</h2>
 *                                  The heading's own text is never touched: a copy (aria-hidden, inert) plays over
 *                                  it and is taken away. A <Title> plays its own parts again. Longer texts rise whole.
 *
 *   data-parallax="0.12" The element moves against the scrolling by that share of its distance from the middle of
 *                        the window, as if further away; negative values run ahead, as if nearer (-0.5…0.5).
 *                          <div class="portrait" data-parallax="0.08"><img …/></div>
 *                        Uses translate, so reveal and parallax belong on two different elements.
 *
 *   data-still           On an ancestor: nothing inside it waits or drifts.
 *   data-rise            (older, motion/Motion.jsx) rises once and stays.
 *
 * One pointermove listener and one frame job serve every element. Rectangles are measured when the pointer arrives,
 * when the page moves under it and a few times a second while something may be growing, never on every frame;
 * each frame reads first and writes afterwards, and writes only custom properties, transform and translate.
 */
import { moving, onFrame } from './state';

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const number = (text, otherwise) => (Number.isFinite(parseFloat(text)) ? parseFloat(text) : otherwise);

/** One frame job for the whole toolkit; it runs only while one of its tasks has something to do. */
const tasks = new Set();
let off = null;
function beat(now, dt) {
  for (const task of tasks) if (task(now, dt) === false) tasks.delete(task);
  if (!tasks.size && off) off = void off();
}
const need = (task) => {
  tasks.add(task);
  off ||= onFrame(beat);
};
const drop = (task) => {
  tasks.delete(task);
  if (!tasks.size && off) off = void off();
};

const LEAN = '.gold-button, .outline-button, [data-lean]';
/** The main buttons ease themselves (a transition in base.css); everything else is eased here. */
const SPRUNG = '.gold-button, .outline-button';
/** What is a picture by itself, not a frame around one. */
const PICTURE = 'img, video, canvas';
/** The most words that still come up one by one. */
const MOST = 60;

/** Light, tilt and lean: whatever follows the pointer. */
function hand() {
  let px = 0;
  let py = 0;
  let over = null;
  let under;
  let moved = false;
  let stale = false;
  let read = 0;
  let glows = [];
  let tilt = null;
  let lean = null;
  const bent = new Set();
  /** Where a light went out, so that it glides on from there if the pointer comes straight back. */
  const left = new WeakMap();

  const take = (el, kind, old) => {
    if (old && old.el !== el) old.live = false;
    if (!el) return null;
    for (const f of bent) {
      if (f.el === el && f.kind === kind) {
        f.live = true;
        f.r = null;
        return f;
      }
    }
    const f = { el, kind, live: true, r: null, x: 0, y: 0, on: false };
    if (kind === 'tilt') f.far = clamp(number(el.dataset.tilt, 4), 0, 12);
    else Object.assign(f, { far: clamp(number(el.dataset.lean, 6), 0, 40), soft: !el.matches(SPRUNG) });
    bent.add(f);
    return f;
  };
  const rest = (f) => {
    bent.delete(f);
    const s = f.el.style;
    if (f.kind === 'tilt') {
      const turned = (f.plane ?? f.el).style;
      if (f.own) turned.transform = f.own;
      else turned.removeProperty('transform');
      s.removeProperty('--tilt-x');
      s.removeProperty('--tilt-y');
      f.el.removeAttribute('data-tilting');
    } else {
      s.removeProperty('--mag-x');
      s.removeProperty('--mag-y');
    }
  };
  const dark = (g, now = -1) => {
    g.el.removeAttribute('data-glowing');
    if (g.x !== undefined) left.set(g.el, { x: g.x, y: g.y, at: now });
  };
  const inside = (r) => px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;

  const follow = (now, dt) => {
    if (over && !over.isConnected) over = null;
    if (moved && over !== under) {
      under = over;
      const at = over?.closest ? over : null;
      const chain = [];
      for (let el = at?.closest('[data-glow]'); el; el = el.parentElement?.closest('[data-glow]')) chain.push(el);
      for (const g of glows) if (!chain.includes(g.el)) dark(g, now);
      glows = chain.map((el) => glows.find((g) => g.el === el) ?? { el, r: null });
      tilt = take(at?.closest('[data-tilt]'), 'tilt', tilt);
      lean = take(at?.closest(LEAN), 'lean', lean);
    }

    // Read: once when the pointer arrives, again when the page has moved under it, and now and then while it
    // travels (a tile that grows under the hand).
    const again = stale || (moved && now - read > 0.25);
    if (again) read = now;
    for (const g of glows) if (again || !g.r) g.r = g.el.getBoundingClientRect();
    for (const f of bent) if (f.live && (stale || !f.r || (again && f.kind === 'tilt'))) f.r = f.el.getBoundingClientRect();
    if (stale) {
      // The page was scrolled away under a resting pointer: what is no longer under it lets go.
      for (const g of glows) if (!inside(g.r)) dark(g, now);
      const kept = glows.filter((g) => inside(g.r));
      if (kept.length !== glows.length || (tilt && !inside(tilt.r)) || (lean && !inside(lean.r))) under = undefined;
      glows = kept;
      if (tilt && !inside(tilt.r)) tilt = take(null, 'tilt', tilt);
      if (lean && !inside(lean.r)) lean = take(null, 'lean', lean);
    }
    stale = false;

    // Write.
    let busy = moved;
    moved = false;
    const glide = 1 - Math.exp(-dt * 16);
    for (const g of glows) {
      const tx = px - g.r.left;
      const ty = py - g.r.top;
      if (g.x === undefined) {
        const before = left.get(g.el);
        const fresh = before && now - before.at < 0.7;
        g.x = fresh ? before.x : tx;
        g.y = fresh ? before.y : ty;
        g.el.setAttribute('data-glowing', '');
      }
      g.x += (tx - g.x) * glide;
      g.y += (ty - g.y) * glide;
      if (Math.abs(tx - g.x) + Math.abs(ty - g.y) < 0.3) Object.assign(g, { x: tx, y: ty });
      else busy = true;
      if (g.x === g.wx && g.y === g.wy) continue;
      g.el.style.setProperty('--gx', `${(g.wx = g.x).toFixed(1)}px`);
      g.el.style.setProperty('--gy', `${(g.wy = g.y).toFixed(1)}px`);
    }
    for (const f of bent) {
      if (!f.el.isConnected) {
        bent.delete(f);
        continue;
      }
      const s = f.el.style;
      // What has no size (hidden since the pointer arrived) is at rest.
      const held = f.live && f.r.width > 0 && f.r.height > 0;
      const nx = held ? clamp(((px - f.r.left) / f.r.width) * 2 - 1, -1, 1) : 0;
      const ny = held ? clamp(((py - f.r.top) / f.r.height) * 2 - 1, -1, 1) : 0;
      if (f.kind === 'lean' && !f.soft) {
        if (!f.live) rest(f);
        else if (nx !== f.x || ny !== f.y) {
          f.on = true;
          s.setProperty('--mag-x', `${((f.x = nx) * f.far).toFixed(2)}px`);
          s.setProperty('--mag-y', `${((f.y = ny) * f.far * 0.7).toFixed(2)}px`);
        }
        continue;
      }
      // Towards the hand quickly, back to rest slowly.
      const ease = 1 - Math.exp(-dt * (f.live ? 7.5 : 4.2));
      f.x += (nx - f.x) * ease;
      f.y += (ny - f.y) * ease;
      const far = Math.abs(nx - f.x) + Math.abs(ny - f.y);
      if (!f.live && far < 0.004) {
        if (f.on) rest(f);
        else bent.delete(f);
        continue;
      }
      if (far > 0.002) busy = true;
      else if (f.on) continue;
      if (f.kind === 'lean') {
        s.setProperty('--mag-x', `${(f.x * f.far).toFixed(2)}px`);
        s.setProperty('--mag-y', `${(f.y * f.far * 0.7).toFixed(2)}px`);
        f.on = true;
        continue;
      }
      if (!f.on) {
        f.on = true;
        // What turns: the element, or the plane inside it that it has named for that (its words then stay flat).
        f.plane = [...f.el.querySelectorAll('[data-tilt-plane]')].find((p) => p.closest('[data-tilt]') === f.el) ?? f.el;
        f.own = f.plane.style.transform;
        // A large card is seen from further away, so that its edges do not swing out of proportion.
        f.view = Math.round(Math.max(700, Math.max(f.r.width, f.r.height) * 2.4));
        f.el.setAttribute('data-tilting', f.plane === f.el ? '' : 'plane');
        for (const c of f.el.querySelectorAll('[data-depth]')) c.style.setProperty('--depth', clamp(number(c.dataset.depth, 12), -80, 80));
      }
      s.setProperty('--tilt-x', f.x.toFixed(3));
      s.setProperty('--tilt-y', f.y.toFixed(3));
      f.plane.style.transform = `perspective(${f.view}px) rotateX(${(-f.y * f.far).toFixed(2)}deg) rotateY(${(f.x * f.far).toFixed(2)}deg)`;
    }
    return busy;
  };

  const move = (e) => {
    if (e.pointerType === 'touch') return;
    px = e.clientX;
    py = e.clientY;
    over = e.target;
    moved = true;
    need(follow);
  };
  const gone = () => {
    over = null;
    moved = true;
    need(follow);
  };
  const shift = () => {
    if (!glows.length && !bent.size) return;
    stale = true;
    need(follow);
  };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('blur', gone);
  addEventListener('scroll', shift, { passive: true, capture: true });
  addEventListener('resize', shift);
  document.documentElement.addEventListener('pointerleave', gone);
  return () => {
    removeEventListener('pointermove', move);
    removeEventListener('blur', gone);
    removeEventListener('scroll', shift, { capture: true });
    removeEventListener('resize', shift);
    document.documentElement.removeEventListener('pointerleave', gone);
    drop(follow);
    for (const g of glows) dark(g);
    for (const f of [...bent]) if (f.on) rest(f);
    glows = [];
  };
}

/**
 * A heading's words, each where it stands, on a sheet over the heading: the real text stays as it is (a screen
 * reader, a search, a selection and React all still find it) and only turns transparent while its copy plays.
 */
function split(list) {
  const range = document.createRange();
  const word = (node, from, to) => {
    range.setStart(node, from);
    range.setEnd(node, to);
    return range.getClientRects()[0];
  };
  // Read: where every word stands.
  const plans = [];
  for (const el of list) {
    const box = el.getBoundingClientRect();
    const words = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node; words.length <= MOST && (node = walk.nextNode());) {
      if (node.parentElement.closest('.unveil-words')) continue;
      // A hyphen is a place where a line may break, so what stands before and after it are words of their own here.
      for (const m of node.data.matchAll(/[^\s-]*-+|[^\s-]+/g)) {
        const r = word(node, m.index, m.index + m[0].length);
        if (r?.width) words.push({ node, text: m[0], r });
      }
    }
    if (words.length && words.length <= MOST) plans.push({ el, words, left: box.left + el.clientLeft, top: box.top + el.clientTop });
  }
  // Write: the sheet.
  for (const p of plans) {
    const sheet = document.createElement('span');
    sheet.className = 'unveil-words';
    sheet.setAttribute('aria-hidden', 'true');
    sheet.inert = true;
    let line = -1;
    let floor = -Infinity;
    let place = 0;
    p.wait = 0;
    for (const w of p.words) {
      // A new line begins where a word's middle lies below the line so far (smaller type sits on the same line).
      if ((w.r.top + w.r.bottom) / 2 > floor) {
        line++;
        place = 0;
        floor = w.r.bottom;
      }
      // The word in the dress it wears: its inline ancestors up to the heading, copied without their contents.
      let dressed = (w.copy = document.createTextNode(w.text));
      for (let a = w.node.parentElement; a && a !== p.el; a = a.parentElement) {
        const shell = a.cloneNode(false);
        for (const name of ['id', 'href', 'tabindex', 'data-reveal', 'data-seen']) shell.removeAttribute(name);
        shell.append(dressed);
        dressed = shell;
      }
      const part = document.createElement('span');
      part.className = 'unveil-part';
      const wait = line * 0.12 + place++ * 0.045;
      p.wait = Math.max(p.wait, wait);
      part.style.setProperty('--d', `${wait.toFixed(3)}s`);
      part.append(dressed);
      w.box = document.createElement('span');
      w.box.className = 'unveil-word';
      Object.assign(w, { x: w.r.left - p.left, y: w.r.top - p.top });
      w.box.style.cssText = `left:${w.x.toFixed(2)}px;top:${w.y.toFixed(2)}px`;
      w.box.append(part);
      sheet.append(w.box);
    }
    p.el.append(sheet);
    p.el.setAttribute('data-split', 'play');
  }
  // Read back where the copies came to stand, then put each exactly on its word.
  for (const p of plans) for (const w of p.words) w.now = word(w.copy, 0, w.text.length);
  for (const p of plans) {
    for (const w of p.words) {
      if (!w.now) continue;
      w.box.style.cssText = `left:${(w.x + w.r.left - w.now.left).toFixed(2)}px;top:${(w.y + w.r.top - w.now.top).toFixed(2)}px`;
    }
  }
  return plans;
}

/** Unveiling and drifting: whatever answers to its way through the window. */
function sight() {
  if (!('IntersectionObserver' in window)) return () => {};
  const scrub = typeof CSS !== 'undefined' && CSS.supports('animation-timeline: view()');
  const met = new WeakSet();
  const sheets = new Map();
  const drifts = new Map();

  /**
   * The heading is itself again. Out of sight the copy is simply taken away; in sight the text comes back under
   * it first and the copy fades out over it, so that no edge of a letter jumps.
   */
  const whole = (el, seen) => {
    clearTimeout(sheets.get(el));
    sheets.delete(el);
    const sheet = el.querySelector(':scope > .unveil-words:not([data-done])');
    if (!seen || !sheet) {
      for (const old of el.querySelectorAll(':scope > .unveil-words')) old.remove();
      return el.removeAttribute('data-split');
    }
    el.setAttribute('data-split', 'done');
    sheet.setAttribute('data-done', '');
    setTimeout(() => {
      sheet.remove();
      if (!el.querySelector(':scope > .unveil-words')) el.removeAttribute('data-split');
    }, 800);
  };
  /**
   * While its copy plays, the heading's own text is transparent. Should the page write the heading anew in that time
   * (a title that follows a filter, a count that arrives), the copy is gone or says the old words: the heading is
   * itself again at once, before the next picture is drawn.
   */
  const rewritten = new MutationObserver((records) => {
    for (const { target } of records) {
      const at = target.nodeType === 1 ? target : target.parentElement;
      const el = at?.closest('[data-split]');
      if (!el || !sheets.has(el) || at.closest('.unveil-words')) continue;
      if (target !== el || !el.querySelector(':scope > .unveil-words')) whole(el);
    }
  });
  const seen = new IntersectionObserver((entries) => {
    const below = entries[0]?.rootBounds?.bottom ?? innerHeight;
    const coming = [];
    for (const e of entries) {
      const state = e.target.getAttribute('data-seen');
      if (e.isIntersecting) {
        if (state === 'wait') coming.push(e);
      } else if (state !== 'wait' && e.boundingClientRect.top >= below - 1) {
        // Only what has left below the window goes back; it cannot be seen doing so.
        if (sheets.has(e.target)) whole(e.target);
        e.target.setAttribute('data-seen', 'wait');
      }
    }
    if (!coming.length) return;
    coming.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
    const spoken = coming.map((e) => e.target).filter((el) => el.dataset.reveal === 'words' && !el.querySelector('.title-part'));
    const plans = spoken.length ? split(spoken) : [];
    // A whole paragraph word by word would be restless (and many boxes): it rises in one piece instead.
    for (const el of spoken) el.toggleAttribute('data-plain', !plans.some((p) => p.el === el));
    coming.forEach((e, n) => {
      e.target.style.setProperty('--n', Math.min(n, 8));
      e.target.setAttribute('data-seen', 'in');
    });
    for (const p of plans) {
      const n = +p.el.style.getPropertyValue('--n') || 0;
      sheets.set(
        p.el,
        setTimeout(() => whole(p.el, true), (p.wait + n * 0.075 + 1.4) * 1000),
      );
      rewritten.observe(p.el, { childList: true, characterData: true, subtree: true });
    }
  });

  // Where the browser cannot tie an animation to the scrolling itself, the drift is worked out here.
  let at = NaN;
  let tall = 0;
  let idle = 0;
  let read = 0;
  const drift = (now) => {
    const y = scrollY;
    const h = innerHeight;
    let fresh = y !== at || h !== tall;
    let live = 0;
    // The page above may have grown since (a picture arrived, a panel opened): look again now and then while it moves.
    const again = fresh && now - read > 0.6;
    if (again) read = now;
    for (const [el, d] of drifts) {
      if (!el.isConnected) drifts.delete(el);
      else if (d.on && ++live && (again || d.mid === null)) {
        const r = el.getBoundingClientRect();
        d.mid = r.top + y - d.y + r.height / 2;
        fresh = true;
      }
    }
    if (!live) return false;
    if (!fresh) return ++idle < 30;
    idle = 0;
    at = y;
    tall = h;
    for (const [el, d] of drifts) {
      if (!d.on) continue;
      const to = -d.k * (d.mid - y - h / 2);
      if (Math.abs(to - d.y) < 0.05) continue;
      d.y = to;
      el.style.translate = `0 ${to.toFixed(1)}px`;
    }
    return true;
  };
  const nearby = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const d = drifts.get(e.target);
        if (d) Object.assign(d, { on: e.isIntersecting, mid: null });
      }
      need(drift);
    },
    { rootMargin: '40% 0px' },
  );
  const scrolled = () => {
    if (drifts.size) need(drift);
  };
  const resized = () => {
    // The words of a copy in play stand where the heading's words stood before: the heading takes over.
    for (const el of [...sheets.keys()]) whole(el, true);
    for (const d of drifts.values()) d.mid = null;
    scrolled();
  };

  /**
   * The browser can tie an animation to an element's way through the window, but it measures that way inside the
   * nearest ancestor that clips (overflow: hidden is a scroller to it). Only what stands free is left to it.
   */
  const free = (el) => {
    if (!scrub) return false;
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(a);
      if (!/^(visible|clip)$/.test(overflowX) || !/^(visible|clip)$/.test(overflowY)) return false;
    }
    return true;
  };
  const find = () => {
    const fresh = [];
    for (const el of document.querySelectorAll('[data-reveal], [data-parallax]')) {
      if (met.has(el)) continue;
      met.add(el);
      if (!el.closest('[data-still]')) fresh.push(el);
    }
    // Read all, then write all.
    const scrubbed = fresh.map((el) => (el.hasAttribute('data-parallax') || (el.dataset.reveal === 'zoom' && !el.matches(PICTURE))) && free(el));
    fresh.forEach((el, i) => {
      if (el.hasAttribute('data-reveal')) seen.observe(el);
      if (scrubbed[i]) el.setAttribute('data-scrub', '');
      if (!el.hasAttribute('data-parallax')) return;
      const k = clamp(number(el.dataset.parallax, 0.1), -0.5, 0.5);
      el.style.setProperty('--plx', k);
      if (scrubbed[i]) return;
      drifts.set(el, { k, on: false, mid: null, y: 0 });
      nearby.observe(el);
    });
  };
  let asked = 0;
  const later = new MutationObserver(() => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      find();
    });
  });
  find();
  later.observe(document.body, { childList: true, subtree: true });
  addEventListener('scroll', scrolled, { passive: true });
  addEventListener('resize', resized);
  return () => {
    later.disconnect();
    seen.disconnect();
    nearby.disconnect();
    rewritten.disconnect();
    cancelAnimationFrame(asked);
    removeEventListener('scroll', scrolled);
    removeEventListener('resize', resized);
    drop(drift);
    for (const el of [...sheets.keys()]) whole(el);
    for (const el of drifts.keys()) el.style.removeProperty('translate');
    for (const el of document.querySelectorAll('[data-seen]')) el.removeAttribute('data-seen');
    for (const el of document.querySelectorAll('[data-scrub]')) el.removeAttribute('data-scrub');
    for (const el of document.querySelectorAll('[data-plain]')) el.removeAttribute('data-plain');
  };
}

/** Starts the toolkit for the page in the window; returns how to put everything back. */
export function toolkit() {
  if (!moving()) return () => {};
  const stops = [hand(), sight()];
  return () => stops.forEach((stop) => stop());
}
