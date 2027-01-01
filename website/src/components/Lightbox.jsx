'use client';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowRight, Download, Maximize, Maximize2, Minimize, Minus, Plus, X } from 'lucide-react';
import { count, say, tr, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';
import { holdPage } from './holdPage';
import { moving } from '@/motion/state';

/** What the viewer itself has to say; everything else is a word of the dictionary. */
const WORDS = {
  zoom: tr('Nagyítás és kicsinyítés', 'Zoom'),
  zoomIn: tr('Nagyítás', 'Zoom in'),
  zoomOut: tr('Kicsinyítés', 'Zoom out'),
  zoomReset: tr('Vissza a teljes képhez (most {percent})', 'Back to the whole picture (now {percent})'),
  strip: tr('Fényképek', 'Photographs'),
  thumb: tr('{n}. fénykép: {caption}', 'Photograph {n}: {caption}'),
  place: tr('{n}. fénykép, összesen {total}.', 'Photograph {n} of {total}.'),
};

/**
 * How far a photograph can be enlarged, and by how much one press of a key or a button does it. The limit goes by
 * the photograph: half as large again as its largest file is wide, since beyond that it only turns soft; never less
 * than twice the size on show, never more than four times.
 */
const MOST = 4;
const LEAST = 2;
const STEP = 1.6;
/** How wide the photograph on show is drawn, for the browser's choice among its sizes. */
const SIZES = '(max-width: 760px) 100vw, 88vw';
/** Enlarged, it asks for the largest there is, once, instead of a size for every step on the way. */
const LARGEST = `${MOST * 100}vw`;

/** What the categories are called, in the order of the filter row. */
function g(lang) {
  let t = ui(lang).media.gallery;
  return {
    portrait: t.category.portrait,
    concert: t.category.concert,
    studio: t.category.studio,
    instrument: t.category.instrument,
    architecture: t.category.architecture,
    backstage: t.behindTheScenes,
    press: t.category.press,
    other: t.category.other,
  };
}
function m(e, t) {
  return e.caption[t] || e.alt[t];
}
/** How many pixels wide the largest file of a photograph is. */
function widest(photo) {
  return Math.max(0, ...[...(photo.srcSet ?? '').matchAll(/\s(\d+)w/g)].map((found) => +found[1])) || photo.width;
}
function PressDownload({ photo, lang }) {
  if (!photo.pressUrl) {
    return null;
  }
  let r = ui(lang).media.gallery.downloadHighRes;
  return (
    <a className="pg-download" href={photo.pressUrl} download={true} aria-label={r + ' – ' + m(photo, lang)}>
      <Download size={15} aria-hidden="true" />
      {r}
    </a>
  );
}

/** Where a picture is drawn inside its own box (it may stand in a box of another shape): centre and size. */
function pictureBox(img, ratio) {
  const r = img.getBoundingClientRect();
  if (!r.width || !r.height) {
    return null;
  }
  const w = Math.min(r.width, r.height * ratio);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w, h: w / ratio };
}

/** The row of small pictures under the photograph: one press shows any of them. */
const Filmstrip = memo(function Filmstrip({ photos, current, lang, jump }) {
  const row = useRef(null);
  useEffect(() => {
    const r = row.current;
    const el = r?.children[current];
    if (!el) {
      return;
    }
    const left = el.offsetLeft - (r.clientWidth - el.offsetWidth) / 2;
    const held = r.contains(document.activeElement);
    r.scrollTo({ left, behavior: moving() ? 'smooth' : 'auto' });
    // Whoever walks the row with the keyboard stays on the photograph on show.
    if (held) {
      el.focus({ preventScroll: true });
    }
  }, [current]);
  return (
    <div
      className="pg-strip"
      role="group"
      aria-label={WORDS.strip[lang]}
      ref={row}
      onWheel={(e) => {
        // An ordinary wheel turns the row sideways: it has no other way to go.
        if (!e.deltaX) {
          e.currentTarget.scrollLeft += e.deltaY;
        }
      }}
    >
      {photos.map((p, i) => (
        <button
          type="button"
          className="pg-thumb"
          aria-current={i === current ? 'true' : undefined}
          aria-label={say(WORDS.thumb[lang], { n: i + 1, caption: m(p, lang) })}
          tabIndex={i === current ? 0 : -1}
          onClick={() => jump(i)}
          key={p.id}
        >
          <img src={p.thumb} alt="" width={p.width} height={p.height} loading="lazy" decoding="async" draggable={false} />
        </button>
      ))}
    </div>
  );
});

function LightboxDialog({ photos, initialId, lang, close, show, where, lifted, away, swept }) {
  let dialog = useRef(null);
  // Everything in the viewer stands in one room: a dialog itself may not fill the screen, what is in it may.
  let room = useRef(null);
  let closer = useRef(null);
  let stage = useRef(null);
  let frame = useRef(null);
  // The enlargement lives outside React: it follows every movement of a finger.
  let view = useRef({ s: 1, x: 0, y: 0 });
  let box = useRef({ w: 0, h: 0, cx: 0, cy: 0, fw: 0, fh: 0 });
  let fingers = useRef(new Map());
  let touch = useRef(null);
  let tapped = useRef(null);
  let bare = useRef(false);
  let gone = useRef(false);
  // When the viewer opened: a press beside the picture right after that is the end of a double click, not a wish to close.
  let since = useRef(0);
  let limit = useRef(MOST);
  let [most, setMost] = useState(MOST);
  let [zoom, setZoom] = useState(1);
  let [full, setFull] = useState(false);
  let [canFull, setCanFull] = useState(false);
  let [at, setAt] = useState(() => ({
    i: Math.max(
      0,
      photos.findIndex((e) => e.id === initialId),
    ),
    was: null,
    dir: 0,
    drag: 0,
    n: 0,
  }));
  let i = Math.min(at.i, photos.length - 1);
  let v = photos[i];
  let y = ui(lang);
  let kinds = g(lang);
  let shown = useRef(v.id);
  shown.current = v.id;

  /** Puts the enlargement on the picture, kept inside what there is to see. */
  let apply = useCallback((glide = false) => {
    let f = frame.current;
    if (!f) {
      return;
    }
    let e = view.current;
    let b = box.current;
    e.s = Math.min(e.s, limit.current);
    let mx = Math.max(0, (b.fw * e.s - b.w) / 2);
    let my = Math.max(0, (b.fh * e.s - b.h) / 2);
    e.x = Math.min(mx, Math.max(-mx, e.x));
    e.y = Math.min(my, Math.max(-my, e.y));
    f.toggleAttribute('data-glide', glide);
    if (e.s !== 1) {
      // A picture still arriving gives way to the hand at once.
      f.style.animation = 'none';
    }
    f.style.transform = e.s === 1 ? '' : `translate3d(${e.x.toFixed(1)}px, ${e.y.toFixed(1)}px, 0) scale(${e.s.toFixed(3)})`;
    setZoom(Math.round(e.s * 100) / 100);
  }, []);
  /** Enlarges to `s` so that the point (px, py), counted from the middle of the stage, stays where it is. */
  let zoomTo = useCallback(
    (s, px = 0, py = 0, glide = true) => {
      let e = view.current;
      let next = Math.min(limit.current, Math.max(1, s));
      let k = next / e.s;
      e.x = next === 1 ? 0 : px - (px - e.x) * k;
      e.y = next === 1 ? 0 : py - (py - e.y) * k;
      e.s = next;
      apply(glide);
    },
    [apply],
  );
  let measure = useCallback(() => {
    let s = stage.current;
    let f = frame.current;
    if (!s || !f) {
      return;
    }
    let r = s.getBoundingClientRect();
    box.current = { w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, fw: f.offsetWidth, fh: f.offsetHeight };
    // The photograph on show says how wide its largest file is (data-widest).
    let far = f.offsetWidth ? ((+f.dataset.widest || 0) / f.offsetWidth) * 1.5 : MOST;
    limit.current = Math.min(MOST, Math.max(LEAST, Math.round(far * 10) / 10));
    setMost(limit.current);
  }, []);

  /** To another photograph: the one on show leaves towards where it was pushed, the next one follows it in. */
  let turn = (delta, drag = 0) => {
    if (photos.length < 2 || gone.current) {
      return;
    }
    view.current = { s: 1, x: 0, y: 0 };
    setZoom(1);
    setAt((a) => {
      let from = Math.min(a.i, photos.length - 1);
      return { i: (from + delta + photos.length) % photos.length, was: moving() ? photos[from] : null, dir: delta, drag, n: a.n + 1 };
    });
  };
  let jump = useCallback(
    (to) => {
      if (gone.current) {
        return;
      }
      view.current = { s: 1, x: 0, y: 0 };
      setZoom(1);
      setAt((a) => {
        let from = Math.min(a.i, photos.length - 1);
        return to === from ? a : { i: to, was: moving() ? photos[from] : null, dir: to > from ? 1 : -1, drag: 0, n: a.n + 1 };
      });
    },
    [photos],
  );

  /** Closes: the photograph goes back to its place on the page, if that is in sight; `quick` leaves out the flight. */
  let leave = useCallback(
    (quick) => {
      if (gone.current) {
        return;
      }
      gone.current = true;
      let id = shown.current;
      let d = dialog.current;
      let f = frame.current;
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      // The page comes to the photograph last seen, under cover of the viewer.
      let to = where(id, true);
      if (quick === true || !moving() || !d || !f?.animate) {
        close(id);
        return;
      }
      measure();
      let b = box.current;
      let over = false;
      let end = () => {
        if (!over) {
          over = true;
          close(id);
        }
      };
      d.setAttribute('data-leaving', '');
      f.removeAttribute('data-glide');
      f.style.animation = 'none';
      let now = getComputedStyle(f).transform;
      let then =
        to && b.fw && b.fh
          ? `translate3d(${(to.x - b.cx).toFixed(1)}px, ${(to.y - b.cy).toFixed(1)}px, 0) scale(${(to.w / b.fw).toFixed(4)}, ${(to.h / b.fh).toFixed(4)})`
          : `${now === 'none' ? '' : now} scale(0.94)`;
      f.animate(
        [
          { transform: now, opacity: 1 },
          { transform: then, opacity: to ? 1 : 0 },
        ],
        { duration: to ? 420 : 260, easing: 'cubic-bezier(0.5, 0, 0.15, 1)', fill: 'forwards' },
      ).finished.then(end, end);
      setTimeout(end, 700);
    },
    [close, where, measure],
  );

  useEffect(() => {
    // The address follows the photograph on show, so the other language opens the same one.
    if (!gone.current && !away) {
      show(v.id);
    }
  }, [show, v.id, away]);
  useEffect(() => {
    // The browser's Back (the Back gesture on a phone) has taken the step that opened the viewer: it closes as it
    // does by hand, without the flight where the browser has already shown the way back itself. The page first
    // stands again as it stood under the viewer: the browser would take it to where it was at the moment of
    // opening, which is somewhere else if it was still on its way to the photograph then.
    if (!away) {
      return;
    }
    let t = setTimeout(() => {
      scrollTo({ left: swept.current.x, top: swept.current.y, behavior: 'instant' });
      leave(swept.current.shown);
    }, 0);
    return () => clearTimeout(t);
  }, [away, leave, swept]);
  useLayoutEffect(() => {
    let e = dialog.current;
    if (!e) {
      return;
    }
    let t = document.activeElement;
    e.showModal();
    closer.current?.focus({
      preventScroll: true,
    });
    let free = holdPage(document.body);
    since.current = performance.now();
    measure();
    // Opened by hand, the photograph rises from its place on the page into the viewer.
    let f = frame.current;
    let from = lifted && moving() && f?.animate ? where(initialId, false) : null;
    let b = box.current;
    if (from && b.fw && b.fh) {
      e.setAttribute('data-flying', '');
      f.style.animation = 'none';
      // Its own arrival stays switched off afterwards: switched on again, it would play after the landing.
      let land = () => e.removeAttribute('data-flying');
      f.animate(
        [
          {
            transform: `translate3d(${(from.x - b.cx).toFixed(1)}px, ${(from.y - b.cy).toFixed(1)}px, 0) scale(${(from.w / b.fw).toFixed(4)}, ${(from.h / b.fh).toFixed(4)})`,
          },
          { transform: 'none' },
        ],
        { duration: 640, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      ).finished.then(land, land);
    }
    return () => {
      if (document.fullscreenElement && e.contains(document.fullscreenElement)) {
        document.exitFullscreen().catch(() => {});
      }
      e.close();
      free();
      if (t instanceof HTMLElement && t.isConnected) {
        t.focus({
          preventScroll: true,
        });
      }
    };
    // Once, when the viewer opens.
  }, []);
  useLayoutEffect(() => {
    // Every photograph begins whole, and its own size is what the enlargement is measured against.
    view.current = { s: 1, x: 0, y: 0 };
    measure();
  }, [v.id, measure]);
  useEffect(() => {
    let s = stage.current;
    if (!s) {
      return;
    }
    let seen =
      'ResizeObserver' in window
        ? new ResizeObserver(() => {
            measure();
            apply();
          })
        : null;
    seen?.observe(s);
    // The wheel enlarges around the pointer. React listens passively, and this has to keep the page from zooming.
    let wheel = (e) => {
      e.preventDefault();
      let b = box.current;
      // A pinch on a trackpad arrives as a wheel with Ctrl held, in small steps; a mouse wheel in large ones.
      let far = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
      zoomTo(view.current.s * Math.exp(-far * (e.ctrlKey ? 0.012 : 0.0024)), e.clientX - b.cx, e.clientY - b.cy, !e.ctrlKey && Math.abs(far) >= 50);
    };
    s.addEventListener('wheel', wheel, { passive: false });
    setCanFull(!!document.fullscreenEnabled && !!room.current?.requestFullscreen);
    let screen = () => setFull(!!document.fullscreenElement && document.fullscreenElement === room.current);
    document.addEventListener('fullscreenchange', screen);
    return () => {
      seen?.disconnect();
      s.removeEventListener('wheel', wheel);
      document.removeEventListener('fullscreenchange', screen);
    };
  }, [measure, apply, zoomTo]);
  useEffect(() => {
    // The neighbours are fetched ahead, so turning to them shows a finished picture.
    if (photos.length < 2) {
      return;
    }
    let near = [photos[(i + 1) % photos.length], photos[(i - 1 + photos.length) % photos.length]];
    let held = near.map((p) => {
      let img = new Image();
      img.decoding = 'async';
      img.sizes = SIZES;
      if (p.srcSet) {
        img.srcset = p.srcSet;
      }
      img.src = p.src;
      return img;
    });
    return () => {
      held.length = 0;
    };
  }, [photos, i]);
  useEffect(() => {
    // Should the leaving picture never report that it has gone (a hidden tab), it is cleared away all the same.
    if (!at.was) {
      return;
    }
    let t = setTimeout(() => setAt((a) => (a.n === at.n ? { ...a, was: null } : a)), 900);
    return () => clearTimeout(t);
  }, [at.was, at.n]);

  let settle = () => {
    let f = frame.current;
    if (f) {
      f.setAttribute('data-glide', '');
      f.style.transform = '';
    }
  };
  let down = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) {
      return;
    }
    let f = fingers.current;
    let b = box.current;
    let o = view.current;
    bare.current = false;
    f.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    if (f.size === 2) {
      let [p, q] = [...f.values()];
      touch.current = {
        kind: 'pinch',
        d: Math.hypot(p.x - q.x, p.y - q.y) || 1,
        s: o.s,
        mx: (p.x + q.x) / 2 - b.cx,
        my: (p.y + q.y) / 2 - b.cy,
        x: o.x,
        y: o.y,
      };
    } else if (f.size === 1) {
      touch.current = { kind: '', x0: e.clientX, y0: e.clientY, x: o.x, y: o.y, t: e.timeStamp, bare: e.target === e.currentTarget, moved: false };
    }
  };
  let move = (e) => {
    let f = fingers.current;
    let t = touch.current;
    if (!t || !f.has(e.pointerId)) {
      return;
    }
    f.set(e.pointerId, { x: e.clientX, y: e.clientY });
    let o = view.current;
    let b = box.current;
    if (t.kind === 'pinch') {
      let [p, q] = [...f.values()];
      if (!q) {
        return;
      }
      let s = Math.min(limit.current, Math.max(1, (t.s * Math.hypot(p.x - q.x, p.y - q.y)) / t.d));
      // What lay under the two fingers stays under them.
      o.x = (p.x + q.x) / 2 - b.cx - ((t.mx - t.x) * s) / t.s;
      o.y = (p.y + q.y) / 2 - b.cy - ((t.my - t.y) * s) / t.s;
      o.s = s;
      apply();
      return;
    }
    let dx = e.clientX - t.x0;
    let dy = e.clientY - t.y0;
    if (!t.moved) {
      if (Math.hypot(dx, dy) < 8) {
        return;
      }
      t.moved = true;
      // Enlarged, the hand moves the picture. Whole, a push sideways turns to the next one, and a finger drawing it
      // down puts it away.
      t.kind =
        o.s > 1
          ? 'pan'
          : Math.abs(dx) > Math.abs(dy) * 1.5 && photos.length > 1
            ? 'swipe'
            : dy > Math.abs(dx) * 1.5 && e.pointerType !== 'mouse'
              ? 'sink'
              : 'rest';
      if (t.kind === 'pan') {
        stage.current?.setAttribute('data-held', '');
      }
    }
    if (t.kind === 'pan') {
      o.x = t.x + dx;
      o.y = t.y + dy;
      apply();
    } else if (t.kind === 'swipe' && moving() && frame.current) {
      // The picture goes with the finger, so the hand feels what it is turning.
      frame.current.removeAttribute('data-glide');
      frame.current.style.animation = 'none';
      frame.current.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
    } else if (t.kind === 'sink' && moving() && frame.current) {
      // The picture comes down with the finger and the room lightens: the page shows where it is going back to.
      let far = Math.max(0, dy);
      frame.current.removeAttribute('data-glide');
      frame.current.style.animation = 'none';
      frame.current.style.transform = `translate3d(0, ${far.toFixed(1)}px, 0) scale(${(1 - Math.min(0.18, far / 2200)).toFixed(3)})`;
      dialog.current?.style.setProperty('--pg-sink', Math.min(0.7, far / 460).toFixed(3));
    }
  };
  let up = (e) => {
    let f = fingers.current;
    let t = touch.current;
    if (!f.delete(e.pointerId) || !t) {
      return;
    }
    let o = view.current;
    if (t.kind === 'pinch') {
      if (f.size >= 2) {
        return;
      }
      if (o.s < 1.05) {
        zoomTo(1);
      }
      // The finger that stays goes on moving the picture; the gesture is no tap any more.
      let [p] = [...f.values()];
      touch.current = p ? { kind: o.s > 1 ? 'pan' : 'rest', x0: p.x, y0: p.y, x: o.x, y: o.y, t: e.timeStamp, bare: false, moved: true } : null;
      return;
    }
    if (f.size) {
      return;
    }
    touch.current = null;
    stage.current?.removeAttribute('data-held');
    if (t.kind === 'swipe') {
      let dx = e.clientX - t.x0;
      let quick = Math.abs(dx) / Math.max(1, e.timeStamp - t.t) > 0.5 && Math.abs(dx) > 36;
      let enough = moving() ? Math.abs(dx) > Math.min(110, box.current.w * 0.2) || quick : Math.abs(dx) >= 48;
      if (e.type !== 'pointercancel' && enough) {
        turn(dx < 0 ? 1 : -1, moving() ? dx : 0);
      } else {
        settle();
      }
      return;
    }
    if (t.kind === 'sink') {
      if (e.type !== 'pointercancel' && e.clientY - t.y0 > (moving() ? 110 : 80)) {
        leave();
      } else {
        settle();
        dialog.current?.style.removeProperty('--pg-sink');
      }
      return;
    }
    if (t.moved || e.type === 'pointercancel') {
      return;
    }
    // A press that did not move. Beside the picture it closes the viewer; twice on the picture it enlarges or restores it.
    if (t.bare) {
      // The click that follows a touch does the closing: closed any sooner, that click would land on the page underneath.
      // Not while the photograph is still arriving: the second click of a double click on its tile lands here.
      bare.current = performance.now() - since.current > 500 && !dialog.current?.hasAttribute('data-flying');
      return;
    }
    let last = tapped.current;
    if (last && e.timeStamp - last.t < 340 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40) {
      tapped.current = null;
      if (o.s > 1) {
        zoomTo(1);
      } else {
        zoomTo(2.5, e.clientX - box.current.cx, e.clientY - box.current.cy);
      }
    } else {
      tapped.current = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    }
  };

  let percent = `${Math.round(zoom * 100)}%`;
  let ratio = v.width / v.height;
  return (
    <dialog
      ref={dialog}
      className="pg-lightbox"
      aria-label={y.media.gallery.imageViewer}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onKeyDown={function (t) {
        if (t.altKey || t.ctrlKey || t.metaKey) {
          return;
        }
        let o = view.current;
        let k = t.key;
        // Enlarged, the arrows look around the picture first; where there is no more of it, they turn to the next one.
        let look = (dx, dy) => {
          let was = [o.x, o.y];
          o.x += dx;
          o.y += dy;
          apply(true);
          return o.x !== was[0] || o.y !== was[1];
        };
        let far = Math.max(90, box.current.w * 0.2);
        if (k === 'ArrowRight' || k === 'ArrowLeft') {
          t.preventDefault();
          let d = k === 'ArrowRight' ? 1 : -1;
          if (!(o.s > 1 && look(-d * far, 0))) {
            turn(d);
          }
        } else if ((k === 'ArrowUp' || k === 'ArrowDown') && o.s > 1) {
          t.preventDefault();
          look(0, k === 'ArrowUp' ? far : -far);
        } else if (k === 'Home') {
          t.preventDefault();
          jump(0);
        } else if (k === 'End') {
          t.preventDefault();
          jump(photos.length - 1);
        } else if (k === '+' || k === '=') {
          t.preventDefault();
          zoomTo(o.s * STEP);
        } else if (k === '-' || k === '_') {
          t.preventDefault();
          zoomTo(o.s / STEP);
        } else if (k === '0') {
          t.preventDefault();
          zoomTo(1);
        } else if (k === 'Tab') {
          let e = dialog.current?.querySelectorAll('button:not([disabled]):not([tabindex="-1"]),a[href]');
          if (!e?.length) {
            return;
          }
          let r = e[0];
          let n = e[e.length - 1];
          if (t.shiftKey && document.activeElement === r) {
            t.preventDefault();
            n.focus();
          } else if (!t.shiftKey && document.activeElement === n) {
            t.preventDefault();
            r.focus();
          }
        }
      }}
    >
      <div className="pg-view" ref={room}>
        <div className="pg-view-veil" aria-hidden="true" />
        <div className="pg-view-top">
          <span className="pg-view-name">
            <span>{y.media.gallery.imageViewer}</span>
            <span className="pg-counter" aria-hidden="true">
              {say(y.label.position, { n: i + 1, total: photos.length })}
            </span>
          </span>
          <div className="pg-view-tools">
            <div className="pg-zoom" role="group" aria-label={WORDS.zoom[lang]}>
              <button
                type="button"
                className="pg-icon"
                aria-label={WORDS.zoomOut[lang]}
                aria-disabled={zoom <= 1}
                aria-keyshortcuts="-"
                title={`${WORDS.zoomOut[lang]} (−)`}
                onClick={() => zoomTo(view.current.s / STEP)}
              >
                <Minus size={17} />
              </button>
              <button
                type="button"
                className="pg-zoom-level"
                aria-label={say(WORDS.zoomReset[lang], { percent })}
                aria-disabled={zoom <= 1}
                aria-keyshortcuts="0"
                title={`${say(WORDS.zoomReset[lang], { percent })} (0)`}
                onClick={() => zoomTo(1)}
              >
                {percent}
              </button>
              <button
                type="button"
                className="pg-icon"
                aria-label={WORDS.zoomIn[lang]}
                aria-disabled={zoom >= most}
                aria-keyshortcuts="+"
                title={`${WORDS.zoomIn[lang]} (+)`}
                onClick={() => zoomTo(view.current.s * STEP)}
              >
                <Plus size={17} />
              </button>
            </div>
            {canFull && (
              <button
                type="button"
                className="pg-icon pg-view-full"
                data-lean="4"
                aria-label={full ? y.scene.fullscreen.exit : y.scene.fullscreen.enter}
                onClick={async () => {
                  try {
                    if (document.fullscreenElement) {
                      await document.exitFullscreen();
                    } else {
                      await room.current?.requestFullscreen();
                    }
                  } catch {
                    setCanFull(false);
                  }
                }}
              >
                {full ? <Minimize size={17} /> : <Maximize size={17} />}
              </button>
            )}
            <button type="button" ref={closer} className="pg-icon" data-lean="4" aria-label={y.media.gallery.close} onClick={leave}>
              <X size={21} />
            </button>
          </div>
          <i className="pg-progress" aria-hidden="true" style={{ '--pg-at': (i + 1) / photos.length }} />
        </div>
        <div
          className="pg-view-stage"
          ref={stage}
          data-zoomed={zoom > 1 ? '' : undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onClick={() => {
            if (bare.current) {
              bare.current = false;
              leave();
            }
          }}
        >
          {at.was && (
            <div
              className="pg-ghost"
              aria-hidden="true"
              data-dir={at.dir}
              style={{ '--pg-ratio': at.was.width / at.was.height, '--pg-drag': `${at.drag}px`, backgroundImage: `url("${at.was.thumb}")` }}
              onAnimationEnd={() => setAt((a) => ({ ...a, was: null }))}
              key={at.n}
            >
              <img src={at.was.src} srcSet={at.was.srcSet} sizes={SIZES} alt="" draggable={false} />
            </div>
          )}
          <figure
            className="pg-lightbox-figure"
            data-photo-id={v.id}
            data-from={at.dir}
            data-widest={widest(v)}
            ref={frame}
            style={{ '--pg-ratio': ratio, backgroundImage: `url("${v.thumb}")` }}
            key={v.id}
          >
            <img
              src={v.src}
              srcSet={v.srcSet}
              sizes={zoom > 1 ? LARGEST : SIZES}
              alt={v.alt[lang]}
              width={v.width}
              height={v.height}
              decoding="async"
              draggable={false}
            />
          </figure>
        </div>
        {photos.length > 1 && <Filmstrip photos={photos} current={i} lang={lang} jump={jump} />}
        <div className="pg-view-foot">
          <div aria-live="polite" aria-atomic="true" className="pg-view-description">
            <div className="pg-view-words" key={v.id}>
              <span className="pg-unseen">{say(WORDS.place[lang], { n: i + 1, total: photos.length })}</span>
              <span className="pg-view-kind">{[kinds[v.category], v.gallery].filter(Boolean).join(' · ')}</span>
              <p>{m(v, lang)}</p>
              {v.credit && <small>{say(y.media.gallery.credit, { name: v.credit })}</small>}
            </div>
          </div>
          <div className="pg-view-controls">
            {v.pressUrl && <PressDownload photo={v} lang={lang} />}
            {photos.length > 1 && (
              <>
                <button type="button" className="pg-icon" data-lean="4" onClick={() => turn(-1)} aria-label={y.media.gallery.previous}>
                  <ArrowLeft size={18} />
                </button>
                <button type="button" className="pg-icon" data-lean="4" onClick={() => turn(1)} aria-label={y.media.gallery.next}>
                  <ArrowRight size={18} />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}

/** How many columns the photographs stand in: the widths at which the stylesheet turns, too. */
const WIDE = '(min-width: 1001px)';
const MIDDLE = '(min-width: 651px)';
function watchWidth(f) {
  const lists = [matchMedia(WIDE), matchMedia(MIDDLE)];
  lists.forEach((l) => l.addEventListener('change', f));
  return () => lists.forEach((l) => l.removeEventListener('change', f));
}
const columnsNow = () => (matchMedia(WIDE).matches ? 3 : matchMedia(MIDDLE).matches ? 2 : 1);

/**
 * Deals the photographs into columns in their own order, so that the tallest column is as short as it can be:
 * the wall stays level at the bottom, and whoever reads or tabs through it meets the pictures in order.
 */
function deal(photos, n) {
  const sum = [0];
  for (const p of photos) {
    // A caption's worth of height goes with every picture.
    sum.push(sum[sum.length - 1] + p.height / p.width + 0.18);
  }
  const m = photos.length;
  const best = [sum.map((s, i) => (i ? Infinity : 0))];
  const cut = [[]];
  for (let c = 1; c <= n; c++) {
    best[c] = Array(m + 1).fill(Infinity);
    cut[c] = [];
    for (let i = c; i <= m; i++) {
      for (let j = c - 1; j < i; j++) {
        const tall = Math.max(best[c - 1][j], sum[i] - sum[j]);
        if (tall < best[c][i]) {
          best[c][i] = tall;
          cut[c][i] = j;
        }
      }
    }
  }
  const columns = [];
  for (let c = n, i = m; c > 0; c--) {
    const j = cut[c][i] ?? 0;
    columns.unshift(photos.slice(j, i));
    i = j;
  }
  return columns;
}

function Lightbox({ photos, lang, mode }) {
  // Kept in the address, so a link, a reload and the other language all find the same album, category and open
  // photograph: ?album=…&category=…&photo=… in the gallery. A strip of photographs has no filters, and several of
  // them may share a page, so each keeps its open photograph under its own name (?music-photo=…).
  // Opening a photograph by hand is a step of its own in the browser's history: Back closes the viewer.
  let own = mode === 'gallery' ? '' : mode + '-';
  let [keptCategory, i] = useAddress(own + 'category', 'all');
  let [keptAlbum, s] = useAddress(own + 'album');
  let [keptPhoto, c] = useAddress(own + 'photo', '', { steps: true });
  let root = useRef(null);
  // Whether the viewer was opened by hand here: only then does the photograph rise from its place on the page.
  let lifted = useRef(false);
  let back = useRef('');
  // A step in the history as it was taken: where the page stood, and whether the browser itself has shown the way
  // back (a swipe on a phone), in which case the viewer leaves without its flight.
  let swept = useRef({ x: 0, y: 0, shown: false });
  // The photograph in the viewer. It follows the address while the viewer is open, and stays a moment longer when
  // Back has closed it: the viewer is still in the room then, putting the photograph back in its place.
  let [held, hold] = useState('');
  let n = g(lang);
  let j = ui(lang);
  let wide = useSyncExternalStore(watchWidth, columnsNow, () => 3);
  let h = [...new Set(photos.map((e) => e.gallery).filter(Boolean))];
  // What the address asks for counts only while it is there among the photographs.
  let l = mode === 'gallery' && h.includes(keptAlbum) ? keptAlbum : '';
  let b = l ? photos.filter((e) => e.gallery === l) : photos;
  let x = Object.keys(n).filter((e) => b.some((t) => t.category === e));
  let a = mode === 'gallery' && x.includes(keptCategory) ? keptCategory : 'all';
  let k = useMemo(() => {
    let b = l ? photos.filter((e) => e.gallery === l) : photos;
    return a === 'all' ? b : b.filter((e) => e.category === a);
  }, [photos, l, a]);
  let o = k.some((e) => e.id === keptPhoto) ? keptPhoto : '';
  if (o && held !== o) {
    hold(o);
  }
  useEffect(() => {
    let walked = (e) => (swept.current = { x: scrollX, y: scrollY, shown: !!e.hasUAVisualTransition });
    addEventListener('popstate', walked);
    return () => removeEventListener('popstate', walked);
  }, []);
  let across = mode === 'about' ? 1 : Math.max(1, Math.min(wide, k.length));
  let columns = useMemo(() => deal(k, across), [k, across]);
  /** Where on the page a photograph stands, or nothing when it is out of sight; `bring` first scrolls the page to it. */
  let where = useCallback((id, bring) => {
    // The frame is measured, not the picture in it: the picture may still be settling into its frame.
    let frame = root.current?.querySelector(`.pg-print[data-photo-id="${CSS.escape(id)}"] .pg-open`);
    let img = frame?.querySelector('img');
    if (!img) {
      return null;
    }
    if (bring) {
      // With its caption, and only as far as it takes.
      frame.closest('.pg-print').scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    let at = pictureBox(frame, +img.getAttribute('width') / +img.getAttribute('height') || 1);
    return at && at.y + at.h / 2 > 0 && at.y - at.h / 2 < innerHeight ? at : null;
  }, []);
  let z = useCallback(
    (id) => {
      lifted.current = false;
      back.current = id;
      hold('');
      c('');
    },
    [c],
  );
  useLayoutEffect(() => {
    // Once the viewer has gone, focus returns to the page at the photograph last seen: that is where the page now stands.
    if (!held && back.current) {
      let print = root.current?.querySelector(`.pg-print[data-photo-id="${CSS.escape(back.current)}"]`);
      // The photograph has just landed on its place: should that place be unveiling itself at this moment, it is
      // brought to rest, so the two fit.
      for (let a of print?.getAnimations?.({ subtree: true }) ?? []) {
        try {
          a.finish();
        } catch {}
      }
      print?.querySelector('.pg-open')?.focus({
        preventScroll: true,
      });
      back.current = '';
    }
  }, [held]);
  return (
    <div className={`pg-collection pg-mode-${mode}`} ref={root}>
      {mode === 'gallery' && (
        <div className="pg-index-bar">
          {h.length > 0 && (
            <label className="pg-albums">
              {j.label.album}
              <select
                value={l}
                onChange={(e) => {
                  s(e.target.value);
                  i('all');
                }}
              >
                <option value="">{j.label.option.allAlbums}</option>
                {h.map((e) => (
                  <option value={e} key={e}>
                    {e}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="pg-filters" role="group" aria-label={j.media.gallery.categories}>
            <button type="button" aria-pressed={a === 'all'} onClick={() => i('all')}>
              {j.label.option.allPhotographs}
            </button>
            {x.map((e) => (
              <button type="button" aria-pressed={a === e} onClick={() => i(e)} key={e}>
                {n[e]}
              </button>
            ))}
          </div>
          <span className="pg-result" role="status">
            {count(j.label.count.photographs, k.length)}
          </span>
        </div>
      )}
      <div className="pg-masonry" data-count={Math.min(3, k.length)} style={{ '--pg-across': across }}>
        {columns.map((column, at) => (
          // Of several columns the second hangs lower and runs a little ahead of the scrolling: the wall is not one
          // flat sheet. Ahead, not behind, so that it never comes level with its neighbours while their tops are in sight.
          <div className="pg-column" data-parallax={at === 1 ? '-0.05' : undefined} key={at}>
            {column.map((e) => (
              <figure data-photo-id={e.id} data-on-show={held === e.id ? '' : undefined} data-reveal="mask" className="pg-print" key={e.id}>
                <button
                  type="button"
                  className="pg-open"
                  data-portrait={e.category === 'portrait'}
                  data-glow=""
                  data-tilt="3"
                  aria-haspopup="dialog"
                  aria-label={say(j.media.gallery.open, { caption: m(e, lang) })}
                  onClick={() => {
                    lifted.current = true;
                    c(e.id);
                  }}
                >
                  <img
                    src={e.thumb}
                    srcSet={e.srcSet}
                    sizes={mode === 'about' ? '(max-width: 760px) 90vw, 40vw' : '(max-width: 600px) 90vw, (max-width: 1000px) 45vw, 33vw'}
                    alt={e.alt[lang]}
                    width={e.width}
                    height={e.height}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="pg-magnify" aria-hidden="true" data-depth="14">
                    <Maximize2 size={16} />
                  </span>
                </button>
                <figcaption className="pg-caption">
                  <span>{m(e, lang)}</span>
                  {e.credit && <small>{say(j.media.gallery.credit, { name: e.credit })}</small>}
                  {mode === 'press' && <PressDownload photo={e} lang={lang} />}
                </figcaption>
              </figure>
            ))}
          </div>
        ))}
      </div>
      {held && (
        <LightboxDialog photos={k} initialId={held} lang={lang} close={z} show={c} where={where} lifted={lifted.current} away={!o} swept={swept} />
      )}
    </div>
  );
}

export default Lightbox;
