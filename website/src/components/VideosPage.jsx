'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Film, ListVideo, Maximize, Minimize, Play, Search, X } from 'lucide-react';
import { videoCategories } from '../lib/videoCategories';
import { usePublicAnswer, usePublicData } from '../lib/publicData';
import { useAddress } from '../lib/keep';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { LOCALE, NAME, count, format, name, pick, say, ui } from '@/i18n';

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
function M({ lang, film, onClose, onSelect }) {
  let r = pick(lang);
  let words = ui(lang);
  let n = useRef(null);
  let o = useRef(null);
  let c = useRef(null);
  let [h, u] = useState(null);
  let [v, p] = useState('');
  let [j, f] = useState(false);
  let [x, g] = useState(false);
  let [b, k] = useState(false);
  let E = h?.id === film.id ? h : null;
  useEffect(() => {
    let e = n.current;
    if (!e) {
      return;
    }
    let t = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let l = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    e.showModal();
    k(!!document.fullscreenEnabled && !!o.current?.requestFullscreen);
    let i = () => g(document.fullscreenElement === o.current);
    document.addEventListener('fullscreenchange', i);
    return () => {
      document.removeEventListener('fullscreenchange', i);
      document.documentElement.style.overflow = l;
      e.close();
      if (t?.isConnected) {
        t.focus({
          preventScroll: true,
        });
      }
    };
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
  let T = videoCategories.find((e) => e.id === film.category);
  return (
    <dialog
      ref={n}
      className="video-theater"
      aria-labelledby="video-theater-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === n.current) {
          onClose();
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
            <button type="button" className="vt-icon" onClick={onClose} aria-label={words.media.video.close}>
              <X size={21} />
            </button>
          </div>
        </div>
        <div className="vt-screen">
          {E?.embeddable && v === film.id ? (
            <iframe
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
                    <button className="gold-button" onClick={() => p(film.id)}>
                      <Play size={16} />
                      {words.media.youtube.playVia}
                    </button>
                    <p>
                      {r(
                        'Indításkor a YouTube lejátszója fokozott adatvédelmi módban töltődik be, és a böngésződ ekkor kapcsolódik a YouTube-hoz.',
                        'Pressing play connects your browser to YouTube and loads its privacy-enhanced player.',
                      )}
                    </p>
                  </>
                ) : E ? (
                  <>
                    <a
                      className="gold-button"
                      href={E.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={away(lang, words.media.youtube.watchOn)}
                    >
                      {words.media.youtube.watchOn}
                      <ArrowUpRight size={16} />
                    </a>
                    <p>{r('A felvétel az eredeti YouTube-oldalon játszható le.', 'This recording can be played on its YouTube page.')}</p>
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
              <a
                className="vl-link"
                href={E.url}
                rel="noopener noreferrer"
                target="_blank"
                aria-label={away(lang, words.media.youtube.originalVideo)}
              >
                {words.media.youtube.originalVideo}
                <ArrowUpRight size={14} />
              </a>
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
                      <button type="button" onClick={() => onSelect(e)} data-video-id={e.id} key={e.id}>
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
function E({ film, lang, onOpen, vertical = false }) {
  let a = A(film.duration);
  return (
    <button type="button" className={`vl-tile${vertical ? ' vl-vertical' : ''}`} data-video-id={film.id} onClick={() => onOpen(film)}>
      <span className="vl-picture">
        <C id={film.id} />
        <span className="vl-circle" aria-hidden="true">
          <Play size={16} />
        </span>
        {a && <span className="vl-duration">{a}</span>}
      </span>
      <span className="vl-tile-title">{film.title}</span>
      <span className="vl-meta">
        {[S(film.publishedAt, lang, true), film.viewCount != null ? views(lang, film.viewCount, true) : ''].filter(Boolean).join(' · ')}
      </span>
    </button>
  );
}
function T({ id: e, title, items, lang, vertical = false, onOpen, onAll }) {
  return (
    <section id={e} className="vl-strip">
      <div className="vl-section-title">
        <h2>{title}</h2>
        <button className="vl-link" onClick={onAll} aria-label={say(ui(lang).a11y.viewAllOf, { title })}>
          {ui(lang).action.viewAll}
          <ArrowRight size={14} />
        </button>
      </div>
      <div className={`vl-row${vertical ? ' vl-short-row' : ''}`}>
        {items.map((e) => (
          <E film={e} lang={lang} vertical={vertical} onOpen={onOpen} key={e.id} />
        ))}
      </div>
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
            <p>
              {l(
                'A videótárban jelenleg nincs közzétett felvétel. A hivatalos YouTube-csatorna nyilvános felvételei itt lesznek böngészhetők.',
                'There are currently no recordings published in the video library. Public recordings from the official YouTube channel will be available to browse here.',
              )}
            </p>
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
  let a = pick(lang)('A teljes videótár', 'The complete video library');
  let [r, n] = useState(0);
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
        <section className="vl-spotlight" aria-label={data.hasFeatured ? words.media.video.featured : words.media.video.latest}>
          <div className="vl-spot-image">
            <C id={_.id} priority={true} key={_.id} />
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
            <button className="gold-button" data-video-id={_.id} onClick={() => c(_)}>
              <Play size={15} />
              {words.media.video.watch}
            </button>
          </div>
          {data.featured.length > 1 && (
            <div className="vl-spot-nav">
              <button aria-label={words.media.video.previousFeatured} onClick={() => n((r + data.featured.length - 1) % data.featured.length)}>
                <ChevronLeft size={17} />
              </button>
              <span>{say(words.label.position, { n: r + 1, total: data.featured.length })}</span>
              <button aria-label={words.media.video.nextFeatured} onClick={() => n((r + 1) % data.featured.length)}>
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </section>
        {data.themes.map((t) => (
          <T
            title={K(t.category)}
            items={t.items}
            lang={lang}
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
              <h2>{words.label.playlists}</h2>
            </div>
            <div className="vl-playlists">
              {data.playlists.map((e) => (
                <button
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
        <section id="video-index" ref={U} tabIndex={-1} className="vl-index">
          <div className="section-kicker">
            <i />
            {/* The channel is called what YouTube calls it; where that is the artist's name, it stands in the order of the language. */}
            {Object.values(NAME).includes(data.channelTitle) ? name(lang) : data.channelTitle || 'YouTube'}
          </div>
          <div className="vl-section-title">
            <h2>{a}</h2>
          </div>
          <div className="vl-filters">
            <label className="vl-search">
              <span>{words.label.search}</span>
              <span className="vl-search-field">
                <Search size={16} />
                <input
                  type="search"
                  value={u.search}
                  maxLength={200}
                  placeholder={words.media.video.searchPlaceholder}
                  onChange={(e) => H('search', e.target.value)}
                />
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
              <E film={t} lang={lang} onOpen={c} key={t.id} />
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
  let [s, watch] = useAddress('watch');
  // One opened here is known by its tile already; one that came with the address is asked for.
  let [chosen, choose] = useState(null);
  let known = chosen?.id === s ? chosen : null;
  let r = usePublicData(!known && /^[a-zA-Z0-9_-]{11}$/.test(s) ? '/api/video-library?id=' + s : null);
  let film = known ?? r ?? null;
  let open = (e) => {
    choose(e);
    watch(e?.id ?? '');
  };
  let n = l ?? initial;
  let o = JSON.stringify([n.updatedAt, n.count, n.featured.map((e) => e.id), n.initial, n.playlists, n.themes]);
  return (
    <>
      <F lang={lang} data={n} state={l ? 'ready' : l === undefined ? 'loading' : 'failed'} again={again} onOpen={open} key={o} />
      {/* Outside the library, which is built anew whenever its contents change: a recording being watched stays open. */}
      {film && <M lang={lang} film={film} onClose={() => open(null)} onSelect={open} />}
    </>
  );
}
function VideosPage(e) {
  return <R {...e} />;
}

export default VideosPage;
