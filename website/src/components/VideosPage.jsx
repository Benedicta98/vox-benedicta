'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  ListVideo,
  Maximize,
  Minimize,
  Play,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { videoCategories } from '../lib/videoCategories';
import { usePublicAnswer, usePublicData } from '../lib/publicData';
import { useAddress, useDraft } from '../lib/keep';
import { holdPage } from './holdPage';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { moving } from '@/motion/state';
import { LOCALE, NAME, count, format, name, pick, say, tr, ui } from '@/i18n';

/** What the page itself has to say about the list of recordings watched; the rest are words of the dictionary. */
const WORDS = {
  recent: tr('Nemrég megnézted', 'Recently watched'),
  recentNote: tr(
    'Ez a lista csak a böngésződben él, ezen az eszközön. A megnézett felvételek azonosítóit őrzi, és sehová nem továbbítja.',
    'This list lives only in your browser, on this device. It keeps the IDs of the recordings you have watched and sends them nowhere.',
  ),
  clear: tr('Lista törlése', 'Clear the list'),
  cleared: tr('A lista üres: a böngésződ már semmit nem őriz belőle.', 'The list is empty: your browser no longer keeps any of it.'),
  seen: tr('Megnézted', 'Watched'),
};

/**
 * What this visitor has watched lately: the ids of the recordings, newest first, kept in this browser
 * (localStorage) and sent nowhere. One list for every part of the page, and for other tabs of the same browser.
 */
const SEEN = 'videos:watched';
const MOST_SEEN = 12;
const NONE = [];
const ID = /^[a-zA-Z0-9_-]{11}$/;
const readers = new Set();
let seenNow = null;
function readSeen() {
  if (!seenNow) {
    try {
      const kept = JSON.parse(localStorage.getItem(SEEN) || '[]');
      seenNow = Array.isArray(kept) ? kept.filter((id) => typeof id === 'string' && ID.test(id)).slice(0, MOST_SEEN) : NONE;
    } catch {
      seenNow = NONE;
    }
  }
  return seenNow;
}
function writeSeen(ids) {
  seenNow = ids;
  try {
    if (ids.length) {
      localStorage.setItem(SEEN, JSON.stringify(ids));
    } else {
      localStorage.removeItem(SEEN);
    }
  } catch {}
  readers.forEach((f) => f());
}
function watchSeen(f) {
  const elsewhere = (e) => {
    if (e.key === SEEN || e.key === null) {
      seenNow = null;
      f();
    }
  };
  readers.add(f);
  addEventListener('storage', elsewhere);
  return () => {
    readers.delete(f);
    removeEventListener('storage', elsewhere);
  };
}
const useSeen = () => useSyncExternalStore(watchSeen, readSeen, () => NONE);
const remember = (id) => writeSeen([id, ...readSeen().filter((x) => x !== id)].slice(0, MOST_SEEN));
const forget = (id) => writeSeen(readSeen().filter((x) => x !== id));

/** The recordings met during this visit, by id: a list of ids can be shown again without asking for each. */
const met = new Map();
const asked = new Map();
/** What the library says of one recording: its tile, 'gone' when it is no longer published, null when no answer came. */
function lookUp(id) {
  if (!asked.has(id)) {
    asked.set(
      id,
      fetch(`/api/video-library?id=${encodeURIComponent(id)}`, { cache: 'no-store' })
        .then((r) => (r.status === 404 ? 'gone' : r.ok ? r.json() : null))
        .catch(() => null)
        .then((film) => {
          // No answer is not an answer: the next look asks again.
          if (!film) {
            asked.delete(id);
          } else if (film !== 'gone') {
            met.set(id, film);
          }
          return film;
        }),
    );
  }
  return asked.get(id);
}

/** The filters as they stand when nothing is chosen. Each lives in the address under its own name (?search=…&category=…). */
let k = {
  search: '',
  category: '',
  playlist: '',
  view: 'all',
  sort: 'newest',
};
/** YouTube's own name for its short vertical videos: the same in both languages. */
const SHORTS = 'Shorts';
function A(e) {
  if (!Number.isFinite(e) || e <= 0) {
    return '';
  }
  let t = Math.floor(e);
  let l = Math.floor(t / 3600);
  let i = Math.floor(t / 60) % 60;
  if (l) {
    return [l, String(i).padStart(2, '0'), String(t % 60).padStart(2, '0')].join(':');
  } else {
    return `${i}:${String(t % 60).padStart(2, '0')}`;
  }
}
function S(e, t, l = false) {
  let i = new Date(e);
  if (!Number.isFinite(i.getTime())) {
    return '';
  }
  // The whole date is written by the site's own rules; only the short month is asked of the browser.
  if (!l) {
    return format.date(t, i.toISOString().slice(0, 10));
  }
  return new Intl.DateTimeFormat(LOCALE[t], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(i);
}
/** "1,234 views", or "1.2k views" on a tile: the word goes by the number, the number is written as the language writes it. */
function views(e, t, l = false) {
  let i = ui(e).label.count.views;
  return say(t === 1 ? i.one : i.other, {
    n: l
      ? new Intl.NumberFormat(LOCALE[e], {
          notation: 'compact',
          compactDisplay: e === 'hu' ? 'long' : 'short',
        }).format(t)
      : format.number(e, t),
  });
}
/** What a link that opens in a new tab is called: its own words, then the warning. */
let away = (e, t) => `${t} ${ui(e).a11y.opensInNewTab}`;
function C({ id: e, priority = false }) {
  let [l, a] = useState(false);
  if (l) {
    return (
      <span className="vl-absent" aria-hidden="true">
        <Film strokeWidth={1} size={28} />
      </span>
    );
  } else {
    return (
      <img
        src={`/api/video-thumbnail/${encodeURIComponent(e)}`}
        alt=""
        decoding="async"
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        onError={() => a(true)}
      />
    );
  }
}
/** Sharing a recording: the device's own sheet where there is one, otherwise the link is copied, otherwise shown. */
function Share({ lang, film }) {
  let words = ui(lang);
  let [said, tell] = useState('');
  let [link, show] = useState('');
  return (
    <div className="vt-share">
      <button
        type="button"
        className="vl-link"
        onClick={async () => {
          // The link opens this recording here, whatever else the address holds at the moment.
          let url = `${location.origin}${location.pathname}?watch=${encodeURIComponent(film.id)}`;
          tell('');
          show('');
          try {
            if (navigator.share) {
              await navigator.share({ title: film.title, url });
              return;
            }
            if (navigator.clipboard) {
              await navigator.clipboard.writeText(url);
              tell(words.status.linkCopied);
              return;
            }
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') {
              return;
            }
          }
          show(url);
        }}
      >
        {words.action.share}
        <Share2 size={14} aria-hidden="true" />
      </button>
      <span role="status">{said}</span>
      {link && (
        <label>
          {words.label.journal.linkToCopy}
          <input readOnly={true} value={link} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </div>
  );
}
function M({ lang, film, origin, undone, swept, onClose, onSelect }) {
  let words = ui(lang);
  let n = useRef(null);
  let o = useRef(null);
  let c = useRef(null);
  let screen = useRef(null);
  // What the recording is opened for: Play, or the way to YouTube where it cannot be played here.
  let main = useRef(null);
  let player = useRef(null);
  let gone = useRef(false);
  let shown = useRef(film.id);
  shown.current = film.id;
  let [h, u] = useState(null);
  let [v, p] = useState('');
  let [j, f] = useState(false);
  let [x, g] = useState(false);
  let [b, k] = useState(false);
  let E = h?.id === film.id ? h : null;
  /** The picture on the page that the recording was opened from, while it still shows this recording and is in sight. */
  let source = () => {
    let el = origin?.current;
    if (!el?.isConnected || el.dataset.videoId !== shown.current) {
      return null;
    }
    let r = (el.querySelector('.vl-picture') ?? el.closest('.vl-spotlight')?.querySelector('.vl-spot-image') ?? el).getBoundingClientRect();
    return r.width && r.bottom > 0 && r.top < innerHeight ? r : null;
  };
  /** The theatre drawn so small and so placed that its screen lies on that picture: where it comes from and goes back to. */
  let onto = (r) => {
    let d = n.current.getBoundingClientRect();
    let s = screen.current.getBoundingClientRect();
    let by = r.width / s.width;
    let x = r.left - d.left - by * (s.left - d.left);
    let y = r.top + (r.height - s.height * by) / 2 - d.top - by * (s.top - d.top);
    return `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${by.toFixed(4)})`;
  };
  /** Closes: the lights come up, and the theatre goes back into the picture it was opened from; `quick` leaves that out. */
  let leave = (quick) => {
    if (gone.current) {
      return;
    }
    gone.current = true;
    let d = n.current;
    let wide = !!document.fullscreenElement;
    if (wide) {
      document.exitFullscreen().catch(() => {});
    }
    if (quick === true || !moving() || !d?.animate) {
      onClose();
      return;
    }
    d.getAnimations().forEach((a) => a.cancel());
    let to = !wide && o.current && o.current.scrollTop < 8 ? source() : null;
    let over = false;
    let end = () => {
      if (!over) {
        over = true;
        onClose();
      }
    };
    d.setAttribute('data-closing', '');
    d.animate(
      to
        ? [
            { transform: 'none', opacity: 1 },
            { transform: onto(to), opacity: 0.15 },
          ]
        : [
            { transform: 'none', opacity: 1, transformOrigin: '50% 50%' },
            { transform: 'translate3d(0, 14px, 0) scale(0.97)', opacity: 0, transformOrigin: '50% 50%' },
          ],
      { duration: to ? 400 : 240, easing: 'cubic-bezier(0.5, 0, 0.15, 1)', fill: 'forwards' },
    ).finished.then(end, end);
    setTimeout(end, 700);
  };
  useLayoutEffect(() => {
    let e = n.current;
    if (!e) {
      return;
    }
    let t = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let free = holdPage(document.documentElement);
    e.showModal();
    // Opened from a picture on the page, the theatre grows out of that picture while the lights go down.
    let from = moving() && e.animate ? source() : null;
    let flight = null;
    if (from) {
      e.setAttribute('data-flown', '');
      flight = e.animate(
        [
          { transform: onto(from), opacity: 0.35 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 680, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    }
    k(!!document.fullscreenEnabled && !!o.current?.requestFullscreen);
    let i = () => g(document.fullscreenElement === o.current);
    document.addEventListener('fullscreenchange', i);
    return () => {
      // Whatever opens the theatre again measures it at rest.
      flight?.cancel();
      document.removeEventListener('fullscreenchange', i);
      free();
      e.close();
      // Focus goes back to what opened the theatre; a recording chosen inside it does not change where that was.
      let back = origin?.current?.isConnected ? origin.current : t;
      if (back?.isConnected) {
        back.focus({
          preventScroll: true,
        });
      }
    };
    // Once, when the theatre opens.
  }, []);
  useEffect(() => {
    let e = new AbortController();
    u(null);
    p('');
    f(false);
    c.current?.focus({
      preventScroll: true,
    });
    o.current?.scrollTo({
      top: 0,
    });
    (async () => {
      try {
        let l = await fetch(`/api/video-library?id=${encodeURIComponent(film.id)}`, {
          signal: e.signal,
          cache: 'no-store',
        });
        if (!l.ok) {
          throw Error();
        }
        let i = await l.json();
        if (!e.signal.aborted) {
          u(i);
        }
      } catch {
        if (!e.signal.aborted) {
          f(true);
        }
      }
    })();
    return () => e.abort();
  }, [film.id]);
  useEffect(() => {
    // The main action takes the focus as soon as it is there, unless the visitor has already gone on to something else:
    // Enter then plays, and Tab goes on to the links below.
    let held = document.activeElement;
    if (E && (held === c.current || held === n.current || held === document.body)) {
      main.current?.focus({
        preventScroll: true,
      });
    }
  }, [E]);
  useEffect(() => {
    // Play has made way for the player: the focus goes into it, where its own keys work.
    if (v === film.id) {
      player.current?.focus({
        preventScroll: true,
      });
    }
  }, [v, film.id]);
  useEffect(() => {
    // The browser's Back (the Back gesture on a phone) has taken the step that opened the theatre: it closes as it
    // does by hand, without the way back into the picture where the browser has already shown one itself. The
    // page stays as it stood under the theatre: the browser would take it to where it was at the moment of
    // opening, which is somewhere else if it was still on its way to the recording then.
    if (!undone) {
      return;
    }
    let t = setTimeout(() => {
      scrollTo({ left: swept.current.x, top: swept.current.y, behavior: 'instant' });
      leave(swept.current.shown);
    }, 0);
    return () => clearTimeout(t);
    // `leave` is made anew with every rendering and closes only once.
  }, [undone]);
  let T = videoCategories.find((e) => e.id === film.category);
  return (
    <dialog
      ref={n}
      className="video-theater"
      aria-labelledby="video-theater-title"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClick={(e) => {
        if (e.target === n.current) {
          leave();
        }
      }}
      onKeyDown={(e) => {
        // Tab stays inside the theatre, as it does in the photo viewer.
        if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) {
          return;
        }
        let all = n.current?.querySelectorAll('button:not([disabled]), a[href], input, iframe');
        if (!all?.length) {
          return;
        }
        let first = all[0];
        let last = all[all.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }}
    >
      <div className="vt-panel" ref={o}>
        <div className="vt-bar">
          <span>{words.nav.videos}</span>
          <div>
            {b && (
              <button
                type="button"
                className="vt-icon"
                data-lean="4"
                onClick={async function () {
                  try {
                    if (document.fullscreenElement) {
                      await document.exitFullscreen();
                    } else {
                      await o.current?.requestFullscreen();
                    }
                  } catch {
                    k(false);
                  }
                }}
                aria-label={x ? words.scene.fullscreen.exit : words.scene.fullscreen.enter}
              >
                {x ? <Minimize size={17} /> : <Maximize size={17} />}
              </button>
            )}
            <button type="button" className="vt-icon" data-lean="4" onClick={leave} aria-label={words.media.video.close}>
              <X size={21} />
            </button>
          </div>
        </div>
        <div className="vt-screen" ref={screen}>
          {E?.embeddable && v === film.id ? (
            <iframe
              ref={player}
              title={film.title}
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(film.id)}?autoplay=1&playsinline=1&rel=0`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen={true}
              referrerPolicy="strict-origin-when-cross-origin"
              key={film.id}
            />
          ) : (
            <>
              <C id={film.id} priority={true} key={film.id} />
              <div className="vt-consent">
                {j ? (
                  <p role="status">{words.status.recordingUnavailable}</p>
                ) : E?.embeddable ? (
                  <>
                    <button
                      ref={main}
                      className="gold-button"
                      onClick={() => {
                        p(film.id);
                        remember(film.id);
                      }}
                    >
                      <Play size={16} />
                      {words.media.youtube.playVia}
                    </button>
                    <p>{words.media.youtube.consent}</p>
                  </>
                ) : E ? (
                  <>
                    <a
                      ref={main}
                      className="gold-button"
                      href={E.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={away(lang, words.media.youtube.watchOn)}
                      onClick={() => remember(film.id)}
                    >
                      {words.media.youtube.watchOn}
                      <ArrowUpRight size={16} />
                    </a>
                    <p>{words.media.youtube.playOnItsPage}</p>
                  </>
                ) : (
                  <p role="status">{words.status.loadingRecording}</p>
                )}
              </div>
            </>
          )}
        </div>
        <div className="vt-copy">
          <h2 ref={c} tabIndex={-1} id="video-theater-title">
            {film.title}
          </h2>
          <p className="vl-meta">
            {[
              S(film.publishedAt, lang),
              A(film.duration),
              film.viewCount != null ? views(lang, film.viewCount) : '',
              T?.label[lang],
              film.isReplay ? words.media.video.livestreamReplay : film.format === 'short' ? SHORTS : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {E && (
            <>
              <p className="vt-description" dir="auto">
                {E.description}
              </p>
              {E.needsReview && <p className="vl-meta">{words.status.categoryAwaitingReview}</p>}
              <div className="vt-links">
                <a
                  className="vl-link"
                  href={E.url}
                  rel="noopener noreferrer"
                  target="_blank"
                  aria-label={away(lang, words.media.youtube.originalVideo)}
                  onClick={() => remember(film.id)}
                >
                  {words.media.youtube.originalVideo}
                  <ArrowUpRight size={14} />
                </a>
                <Share lang={lang} film={film} key={film.id} />
              </div>
              {E.playlists.length > 0 && (
                <div className="vt-lists">
                  <h3>{words.label.playlists}</h3>
                  {E.playlists.map((e) => (
                    <a className="vl-link" href={e.url} target="_blank" rel="noopener noreferrer" aria-label={away(lang, e.title)} key={e.id}>
                      {e.title}
                      <ArrowUpRight size={13} />
                    </a>
                  ))}
                </div>
              )}
              {!!E.related.length && (
                <section className="vt-related">
                  <h3>{words.media.video.related}</h3>
                  <div>
                    {E.related.map((e) => (
                      <button type="button" onClick={(t) => onSelect(e, t.currentTarget)} data-video-id={e.id} key={e.id}>
                        <span className="vt-mini">
                          <C id={e.id} />
                        </span>
                        <span>{e.title}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
function E({ film, lang, onOpen, vertical = false, watched = false }) {
  let a = A(film.duration);
  return (
    <button
      type="button"
      className={`vl-tile${vertical ? ' vl-vertical' : ''}`}
      data-video-id={film.id}
      data-reveal=""
      onClick={(e) => onOpen(film, e.currentTarget)}
    >
      <span className="vl-picture" data-glow="" data-tilt="4">
        <C id={film.id} />
        <span className="vl-circle" aria-hidden="true" data-depth="16">
          <Play size={16} />
        </span>
        {watched && (
          <span className="vl-seen">
            <Check size={11} aria-hidden="true" />
            {WORDS.seen[lang]}
          </span>
        )}
        {a && <span className="vl-duration">{a}</span>}
      </span>
      <span className="vl-tile-title">{film.title}</span>
      <span className="vl-meta">
        {[S(film.publishedAt, lang, true), film.viewCount != null ? views(lang, film.viewCount, true) : ''].filter(Boolean).join(' · ')}
      </span>
    </button>
  );
}
function T({ id: e, title, items, lang, vertical = false, seen, onOpen, onAll }) {
  return (
    <section id={e} className="vl-strip">
      <div className="vl-section-title">
        <h2 data-reveal="words">{title}</h2>
        <button className="vl-link" onClick={onAll} aria-label={say(ui(lang).a11y.viewAllOf, { title })}>
          {ui(lang).action.viewAll}
          <ArrowRight size={14} />
        </button>
      </div>
      <div className={`vl-row${vertical ? ' vl-short-row' : ''}`}>
        {items.map((e) => (
          <E film={e} lang={lang} vertical={vertical} watched={seen.has(e.id)} onOpen={onOpen} key={e.id} />
        ))}
      </div>
    </section>
  );
}
/** The recordings watched lately on this device: said plainly where the list lives, with a way to empty it. */
function Recent({ lang, ids, known, onOpen }) {
  let [, found] = useState(0);
  let [cleared, clear] = useState(false);
  let head = useRef(null);
  useEffect(() => {
    let here = true;
    for (let id of ids) {
      if (known.has(id) || met.has(id)) {
        continue;
      }
      lookUp(id).then((film) => {
        if (film === 'gone') {
          // A recording that is no longer published has no place in the list either.
          forget(id);
        } else if (film && here) {
          found((n) => n + 1);
        }
      });
    }
    return () => {
      here = false;
    };
  }, [ids, known]);
  if (!ids.length && !cleared) {
    return null;
  }
  let films = ids.map((id) => known.get(id) ?? met.get(id)).filter(Boolean);
  return (
    <section id="library-recent" className="vl-strip vl-recent" aria-labelledby="library-recent-title">
      <div className="vl-recent-head">
        <h2 id="library-recent-title" ref={head} tabIndex={-1}>
          <i aria-hidden="true" />
          {WORDS.recent[lang]}
        </h2>
        {ids.length > 0 && (
          <button
            type="button"
            className="vl-link"
            onClick={() => {
              writeSeen(NONE);
              clear(true);
              // The button goes with the list; whoever pressed it is left at the heading, where the result is said.
              head.current?.focus({ preventScroll: true });
            }}
          >
            {WORDS.clear[lang]}
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      {ids.length > 0 && <p className="vl-recent-note">{WORDS.recentNote[lang]}</p>}
      {/* Said aloud only when the list has just been emptied, not whenever the list appears. */}
      <p className="vl-recent-note" role="status">
        {ids.length ? '' : WORDS.cleared[lang]}
      </p>
      {films.length > 0 && (
        <div className="vl-row vl-recent-row">
          {films.map((e) => (
            <E film={e} lang={lang} onOpen={onOpen} key={e.id} />
          ))}
        </div>
      )}
    </section>
  );
}
function L({ lang, data, state, again }) {
  let l = pick(lang);
  let words = ui(lang);
  return (
    <article className="vl-page">
      <header className="mast vl-mast">
        <Scene name="desk" form="frames" first />
        <div className="chapter-wrap">
          <div className="section-kicker">
            <i />
            {words.nav.mediaArchive}
          </div>
          <Title text={words.nav.videos} />
          <p>
            {l(
              'Koncertfelvételek, zenei művek és alkotói projektek mozgóképes gyűjteménye.',
              'Concert recordings, musical works and creative projects on video.',
            )}
          </p>
        </div>
      </header>
      <section className="chapter-wrap vl-empty-state">
        <Film size={28} strokeWidth={1} />
        <div>
          <h2>{l('A vetítőterem', 'The screening room')}</h2>
          {/* Nothing published is said only when the library has answered so: not while it is on its way, and not when it did not come. */}
          {state === 'ready' ? (
            <p>{words.status.empty.noRecordingsPublished}</p>
          ) : (
            <p role="status">{state === 'loading' ? words.status.loadingVideoLibrary : words.error.videoLibraryLoad}</p>
          )}
          {state !== 'loading' && (
            <div className="vl-empty-links">
              {state === 'failed' && (
                <button type="button" className="outline-button" onClick={again}>
                  {words.action.tryAgain}
                </button>
              )}
              {data.channelUrl && (
                <a
                  className="gold-button"
                  href={data.channelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={away(lang, words.media.youtube.officialChannel)}
                >
                  {words.media.youtube.officialChannel}
                  <ArrowUpRight size={14} />
                </a>
              )}
              <Link className="vl-link" href={`/${lang}/music`}>
                {l('A zenei világ', 'Explore Music')}
                <ArrowUpRight size={14} />
              </Link>
              <Link className="vl-link" href={`/${lang}/gallery`}>
                {words.nav.gallery}
                <ArrowUpRight size={14} />
              </Link>
            </div>
          )}
        </div>
      </section>
    </article>
  );
}
function F({ lang, data, state, again, onOpen }) {
  if (data.count) {
    return <P lang={lang} data={data} onOpen={onOpen} />;
  } else {
    return <L lang={lang} data={data} state={state} again={again} />;
  }
}
function P({ lang, data, onOpen: c }) {
  let words = ui(lang);
  // The list of everything, and the link at the top of the page that leads to it.
  let a = words.media.video.completeLibrary;
  // Which featured recording is up stays with the tab, so the other language shows the same one.
  let [turned, n] = useDraft('videos:featured', 0);
  let r = Math.min(Math.max(0, Math.trunc(turned) || 0), data.featured.length - 1);
  // The filters live in the address, so a link, a reload and the other language all show the same list.
  let [search, setSearch] = useAddress('search', k.search);
  let [category, setCategory] = useAddress('category', k.category);
  let [playlist, setPlaylist] = useAddress('playlist', k.playlist);
  let [view, setView] = useAddress('view', k.view);
  let [sort, setSort] = useAddress('sort', k.sort);
  let kept = { search, category, playlist, view, sort };
  let set = { search: setSearch, category: setCategory, playlist: setPlaylist, view: setView, sort: setSort };
  // What the address asks for counts only while the library knows it.
  let u = {
    search,
    category: data.categories.includes(category) ? category : k.category,
    playlist: data.playlists.some((e) => e.id === playlist) ? playlist : k.playlist,
    view: ['shorts', 'replays', 'featured'].includes(view) ? view : k.view,
    sort: ['oldest', 'popular'].includes(sort) ? sort : k.sort,
  };
  let [x, w] = useState(data.initial);
  let [z, N] = useState(false);
  let [L, F] = useState(false);
  let [O, R] = useState(0);
  let $ = useRef(null);
  let Y = useRef(true);
  let U = useRef(null);
  let find = useRef(null);
  let swipe = useRef(null);
  let held = useRef(false);
  let ids = useSeen();
  let seen = useMemo(() => new Set(ids), [ids]);
  let _ = data.featured[r];
  let H = (e, t) => set[e](t);
  // Only what really changes is written, so the address is touched as little as possible.
  let v = (e) => {
    for (let t in k) {
      if (kept[t] !== e[t]) {
        set[t](e[t]);
      }
    }
  };
  let I = !!u.search || !!u.category || !!u.playlist || u.view !== 'all' || u.sort !== 'newest';
  let W = (e) => {
    v({
      ...k,
      ...e,
    });
    U.current?.focus({
      preventScroll: true,
    });
    U.current?.scrollIntoView();
  };
  let K = (t) => videoCategories.find((e) => e.id === t)?.label[lang] ?? words.media.video.otherRecordings;
  useEffect(() => {
    if (Y.current) {
      Y.current = false;
      return;
    }
    $.current?.abort();
    let e = new AbortController();
    $.current = e;
    N(true);
    F(false);
    let t = window.setTimeout(async () => {
      try {
        let t = await fetch(`/api/video-library?${new URLSearchParams(u)}`, {
          signal: e.signal,
          cache: 'no-store',
        });
        if (!t.ok) {
          throw Error();
        }
        let l = await t.json();
        if (!e.signal.aborted) {
          w(l);
        }
      } catch {
        if (!e.signal.aborted) {
          F(true);
        }
      } finally {
        if (!e.signal.aborted) {
          N(false);
        }
      }
    }, !!u.search * 170);
    return () => {
      clearTimeout(t);
      e.abort();
      $.current?.abort();
    };
  }, [u.search, u.category, u.playlist, u.view, u.sort, O]);
  let V = data.playlists.find((e) => e.id === u.playlist);
  // Every recording the page already holds, by id: the list of those watched is shown from here first.
  let known = useMemo(() => {
    let all = new Map();
    for (let list of [data.featured, ...data.themes.map((e) => e.items), data.replays, data.shorts, x.items]) {
      for (let e of list) {
        all.set(e.id, e);
      }
    }
    return all;
  }, [data, x]);
  useEffect(() => {
    if (held.current) {
      held.current = false;
      document.querySelector('.vl-spot-copy .gold-button')?.focus({ preventScroll: true });
    }
  }, [r]);
  // A slash leads to the search, as it does in many libraries, while the focus is somewhere in the library itself:
  // on the page at large a single key would take the browser's own quick find away, and throw the view far down.
  let toSearch = (e) => {
    let t = e.target;
    if (
      e.key !== '/' ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.defaultPrevented ||
      (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))
    ) {
      return;
    }
    e.preventDefault();
    find.current?.focus({ preventScroll: true });
    find.current?.select();
    find.current?.scrollIntoView({ block: 'center' });
  };
  return (
    <article className="vl-page">
      <header className="vl-intro chapter-wrap">
        <Scene form="frames" />
        <div>
          <div className="section-kicker">
            <i />
            {words.nav.mediaArchive}
          </div>
          <Title text={words.nav.videos} />
        </div>
        <a className="vl-link" href="#video-index">
          {a}
          <ArrowDown size={15} />
        </a>
      </header>
      <div className="chapter-wrap">
        <section
          className="vl-spotlight"
          aria-label={data.hasFeatured ? words.media.video.featured : words.media.video.latest}
          aria-roledescription={data.featured.length > 1 ? words.scene.carousel.role : undefined}
          onKeyDown={(e) => {
            // With the keyboard inside it, the arrows turn the featured recordings as the two buttons do.
            let turn = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!turn || data.featured.length < 2 || e.altKey || e.ctrlKey || e.metaKey) {
              return;
            }
            e.preventDefault();
            // The words of the spotlight are set anew with every recording; focus that stood among them is put back.
            held.current = !!document.activeElement?.closest('.vl-spot-copy');
            n((r + turn + data.featured.length) % data.featured.length);
          }}
          onPointerDown={(e) => {
            swipe.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null;
          }}
          onPointerCancel={() => {
            swipe.current = null;
          }}
          onPointerUp={(e) => {
            // A finger pushing it sideways turns them too.
            let from = swipe.current;
            swipe.current = null;
            if (!from || data.featured.length < 2) {
              return;
            }
            let dx = e.clientX - from.x;
            if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(e.clientY - from.y) * 1.5) {
              n((r + (dx < 0 ? 1 : -1) + data.featured.length) % data.featured.length);
            }
          }}
        >
          <div className="vl-spot-image" data-reveal="zoom">
            <span className="vl-spot-frame" key={_.id}>
              <C id={_.id} priority={true} />
            </span>
          </div>
          <div className="vl-spot-shade" />
          <div className="vl-spot-copy" key={_.id}>
            <div className="section-kicker">
              <i />
              {data.hasFeatured ? words.media.video.featured : words.media.video.latest}
            </div>
            <h2>{_.title}</h2>
            <p>
              {S(_.publishedAt, lang)}
              {A(_.duration) && ` \xb7 ${A(_.duration)}`}
            </p>
            <button className="gold-button" data-video-id={_.id} onClick={(e) => c(_, e.currentTarget)}>
              <Play size={15} />
              {words.media.video.watch}
            </button>
          </div>
          {data.featured.length > 1 && (
            <div className="vl-spot-nav">
              <button
                data-lean="4"
                aria-label={words.media.video.previousFeatured}
                onClick={() => n((r + data.featured.length - 1) % data.featured.length)}
              >
                <ChevronLeft size={17} />
              </button>
              <span aria-hidden="true">{say(words.label.position, { n: r + 1, total: data.featured.length })}</span>
              {/* Whoever cannot see the picture change hears which recording has come. */}
              <span className="vl-unseen" role="status">
                {`${say(words.label.position, { n: r + 1, total: data.featured.length })} · ${_.title}`}
              </span>
              <button data-lean="4" aria-label={words.media.video.nextFeatured} onClick={() => n((r + 1) % data.featured.length)}>
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </section>
        <Recent lang={lang} ids={ids} known={known} onOpen={c} />
        {data.themes.map((t) => (
          <T
            title={K(t.category)}
            items={t.items}
            lang={lang}
            seen={seen}
            onOpen={c}
            onAll={() =>
              W({
                category: t.category,
              })
            }
            key={t.category}
          />
        ))}
        {data.replays.length > 0 && (
          <T
            id="library-replays"
            title={words.label.option.livestreamReplays}
            items={data.replays}
            lang={lang}
            seen={seen}
            onOpen={c}
            onAll={() =>
              W({
                view: 'replays',
              })
            }
          />
        )}
        {data.shorts.length > 0 && (
          <T
            id="library-shorts"
            title={SHORTS}
            items={data.shorts}
            lang={lang}
            vertical={true}
            seen={seen}
            onOpen={c}
            onAll={() =>
              W({
                view: 'shorts',
              })
            }
          />
        )}
        {data.playlists.length > 0 && (
          <section className="vl-strip">
            <div className="vl-section-title">
              <h2 data-reveal="words">{words.label.playlists}</h2>
            </div>
            <div className="vl-playlists">
              {data.playlists.map((e) => (
                <button
                  data-glow=""
                  data-reveal=""
                  onClick={() =>
                    W({
                      playlist: e.id,
                    })
                  }
                  key={e.id}
                >
                  <ListVideo size={20} />
                  <span>
                    {e.title}
                    <small>{count(words.label.count.recordings, e.count)}</small>
                  </span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          </section>
        )}
        <section id="video-index" ref={U} tabIndex={-1} className="vl-index" onKeyDown={toSearch}>
          <div className="section-kicker">
            <i />
            {/* The channel is called what YouTube calls it; where that is the artist's name, it stands in the order of the language. */}
            {Object.values(NAME).includes(data.channelTitle) ? name(lang) : data.channelTitle || 'YouTube'}
          </div>
          <div className="vl-section-title">
            <h2 data-reveal="words">{a}</h2>
          </div>
          <div className="vl-filters">
            <label className="vl-search">
              <span>{words.label.search}</span>
              <span className="vl-search-field">
                <Search size={16} />
                <input
                  type="search"
                  ref={find}
                  value={u.search}
                  maxLength={200}
                  placeholder={words.media.video.searchPlaceholder}
                  aria-keyshortcuts="/"
                  onChange={(e) => H('search', e.target.value)}
                  onKeyDown={(e) => {
                    // Escape empties the field first, in every browser alike.
                    if (e.key === 'Escape' && u.search) {
                      e.preventDefault();
                      H('search', '');
                    }
                  }}
                />
                {/* The key that leads here from anywhere in the library; shown while it works. */}
                <kbd className="vl-key" aria-hidden="true">
                  /
                </kbd>
              </span>
            </label>
            <label>
              <span>{words.label.category}</span>
              <select id="video-category" value={u.category} onChange={(e) => H('category', e.target.value)}>
                <option value="">{words.label.option.allCategories}</option>
                {data.categories.map((e) => (
                  <option value={e} key={e}>
                    {K(e)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{words.label.recordingType}</span>
              <select id="video-type" value={u.view} onChange={(e) => H('view', e.target.value)}>
                <option value="all">{words.label.option.allTypes}</option>
                <option value="shorts">{SHORTS}</option>
                <option value="replays">{words.label.option.livestreamReplays}</option>
                <option value="featured">{words.label.option.featuredRecordings}</option>
              </select>
            </label>
            {!!data.playlists.length && (
              <label>
                <span>{words.label.playlist}</span>
                <select id="video-playlist" value={u.playlist} onChange={(e) => H('playlist', e.target.value)}>
                  <option value="">{words.label.option.allPlaylists}</option>
                  {data.playlists.map((e) => (
                    <option value={e.id} key={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span>{words.label.sortBy}</span>
              <select id="video-sort" value={u.sort} onChange={(e) => H('sort', e.target.value)}>
                <option value="newest">{words.label.sort.newestFirst}</option>
                <option value="oldest">{words.label.sort.oldestFirst}</option>
                <option value="popular">{words.label.sort.mostViewedFirst}</option>
              </select>
            </label>
          </div>
          {V && (
            <div className="vl-playlist-detail">
              <h3>{V.title}</h3>
              {V.description && <p>{V.description}</p>}
              <a className="vl-link" href={V.url} rel="noopener noreferrer" target="_blank" aria-label={away(lang, words.media.youtube.playlistOn)}>
                {words.media.youtube.playlistOn}
                <ArrowUpRight size={13} />
              </a>
            </div>
          )}
          <div className="vl-results-line">
            <span role="status">{z ? words.status.loading : L ? words.error.listRefresh : count(words.label.count.recordings, x.count)}</span>
            {L && (
              <button className="vl-link" onClick={() => R((e) => e + 1)}>
                {words.action.tryAgain}
              </button>
            )}
            {I && (
              <button className="vl-link" onClick={() => v(k)}>
                {words.action.clearFilters}
              </button>
            )}
          </div>
          <div className="vl-grid" aria-busy={z}>
            {x.items.map((t) => (
              <E film={t} lang={lang} watched={seen.has(t.id)} onOpen={c} key={t.id} />
            ))}
          </div>
          {!x.items.length && !z && !L && <p className="vl-no-results">{words.status.empty.noRecordingsMatch}</p>}
          {x.nextOffset != null && !L && (
            <button
              className="outline-button vl-load"
              onClick={async function () {
                if (x.nextOffset == null || z) {
                  return;
                }
                $.current?.abort();
                let e = new AbortController();
                $.current = e;
                N(true);
                F(false);
                try {
                  let t = new URLSearchParams({
                    ...u,
                    offset: String(x.nextOffset),
                  });
                  let l = await fetch(`/api/video-library?${t}`, {
                    signal: e.signal,
                    cache: 'no-store',
                  });
                  if (!l.ok) {
                    throw Error();
                  }
                  let i = await l.json();
                  if (e.signal.aborted) {
                    return;
                  }
                  w((e) => ({
                    ...i,
                    items: [...new Map([...e.items, ...i.items].map((e) => [e.id, e])).values()],
                  }));
                } catch {
                  if (!e.signal.aborted) {
                    F(true);
                  }
                } finally {
                  if (!e.signal.aborted) {
                    N(false);
                  }
                }
              }}
              disabled={z}
            >
              {words.action.moreRecordings}
              <ArrowDown size={14} />
            </button>
          )}
          {data.channelUrl && (
            <p className="vl-channel-source">
              <a
                className="vl-link"
                href={data.channelUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={away(lang, words.media.youtube.officialChannel)}
              >
                {words.media.youtube.officialChannel}
                <ArrowUpRight size={14} />
              </a>
            </p>
          )}
        </section>
      </div>
    </article>
  );
}
function R({ lang, initial }) {
  // Undefined while the library is on its way, null when it did not come: neither means that it is empty.
  let [l, again] = usePublicAnswer('/api/video-library?overview=1');
  // The open recording lives in the address as ?watch=ID, so a link, a reload and the other language all open it.
  // Opening one by hand is a step of its own in the browser's history: Back closes the theatre.
  let [s, watch] = useAddress('watch', '', { steps: true });
  // One opened here is known by its tile already; one that came with the address is asked for.
  let [chosen, choose] = useState(null);
  let known = chosen?.id === s ? chosen : null;
  let r = usePublicData(!known && /^[a-zA-Z0-9_-]{11}$/.test(s) ? '/api/video-library?id=' + s : null);
  let film = known ?? r ?? null;
  // The recording in the theatre. It stays a moment longer than the address says when Back has closed it: the
  // theatre is still in the room then, going back into the picture it came out of.
  let [held, hold] = useState(null);
  if (film && held?.id !== film.id) {
    hold(film);
  }
  // A step in the history as it was taken: where the page stood, and whether the browser itself has shown the
  // way back (a swipe on a phone), in which case the theatre simply goes.
  let swept = useRef({ x: 0, y: 0, shown: false });
  useEffect(() => {
    let walked = (e) => (swept.current = { x: scrollX, y: scrollY, shown: !!e.hasUAVisualTransition });
    addEventListener('popstate', walked);
    return () => removeEventListener('popstate', walked);
  }, []);
  // What on the page the theatre was opened from: it grows out of it, goes back into it, and returns focus to it.
  let origin = useRef(null);
  let open = (e, from) => {
    if (e) {
      met.set(e.id, e);
      // A recording chosen inside the theatre leaves the way back where it was.
      if (!from?.closest('dialog')) {
        origin.current = from ?? null;
      }
    }
    choose(e);
    if (!e) {
      hold(null);
    }
    watch(e?.id ?? '');
  };
  let n = l ?? initial;
  let o = JSON.stringify([n.updatedAt, n.count, n.featured.map((e) => e.id), n.initial, n.playlists, n.themes]);
  return (
    <>
      <F lang={lang} data={n} state={l ? 'ready' : l === undefined ? 'loading' : 'failed'} again={again} onOpen={open} key={o} />
      {/* Outside the library, which is built anew whenever its contents change: a recording being watched stays open. */}
      {held && <M lang={lang} film={held} origin={origin} undone={!film} swept={swept} onClose={() => open(null)} onSelect={open} />}
    </>
  );
}
function VideosPage(e) {
  return <R {...e} />;
}

export default VideosPage;
