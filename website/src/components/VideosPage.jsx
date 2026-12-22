'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Film, ListVideo, Maximize, Minimize, Play, Search, X } from 'lucide-react';
import { videoCategories } from '../lib/videoCategories';
import { usePublicData } from '../lib/publicData';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

let k = {
  search: '',
  category: '',
  playlist: '',
  view: 'all',
  sort: 'newest',
};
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
  if (Number.isFinite(i.getTime())) {
    return new Intl.DateTimeFormat(t === 'hu' ? 'hu-HU' : 'en-GB', {
      year: 'numeric',
      month: l ? 'short' : 'long',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(i);
  } else {
    return '';
  }
}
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
  let r = lang === 'hu';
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
          <span>{r ? 'Videókönyvtár' : 'Video library'}</span>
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
                aria-label={x ? (r ? 'Teljes képernyő bezárása' : 'Exit full screen') : r ? 'Teljes képernyő' : 'Full screen'}
              >
                {x ? <Minimize size={17} /> : <Maximize size={17} />}
              </button>
            )}
            <button type="button" className="vt-icon" onClick={onClose} aria-label={r ? 'Videónézet bezárása' : 'Close video'}>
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
                  <p role="status">{r ? 'A felvétel jelenleg nem elérhető.' : 'This recording is currently unavailable.'}</p>
                ) : E?.embeddable ? (
                  <>
                    <button className="gold-button" onClick={() => p(film.id)}>
                      <Play size={16} />
                      {r ? 'Lejátszás a YouTube-bal' : 'Play with YouTube'}
                    </button>
                    <p>
                      {r
                        ? 'Indításkor betöltődik a YouTube adatvédelmi szempontból továbbfejlesztett lejátszója. A böngésződ ekkor kapcsolódik a YouTube-hoz.'
                        : 'Playing connects your browser to YouTube and loads its privacy-enhanced player.'}
                    </p>
                  </>
                ) : E ? (
                  <>
                    <a className="gold-button" href={E.url} target="_blank" rel="noopener noreferrer">
                      {r ? 'Megtekintés a YouTube-on' : 'Watch on YouTube'}
                      <ArrowUpRight size={16} />
                    </a>
                    <p>{r ? 'A felvétel az eredeti YouTube-oldalon játszható le.' : 'Playback is available on the original YouTube page.'}</p>
                  </>
                ) : (
                  <p role="status">{r ? 'Felvétel betöltése…' : 'Loading recording…'}</p>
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
              film.viewCount != null ? `${new Intl.NumberFormat(r ? 'hu-HU' : 'en-GB').format(film.viewCount)} ${r ? 'megtekintés' : 'views'}` : '',
              T?.label[lang],
              film.isReplay ? (r ? 'Élő közvetítés felvétele' : 'Livestream replay') : film.format === 'short' ? 'Shorts' : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {E && (
            <>
              <p className="vt-description" dir="auto">
                {E.description}
              </p>
              {E.needsReview && (
                <p className="vl-meta">{r ? 'A felvétel besorolása felülvizsgálatra vár.' : 'Classification is awaiting editorial review.'}</p>
              )}
              <a className="vl-link" href={E.url} rel="noopener noreferrer" target="_blank">
                {r ? 'Eredeti YouTube-videó' : 'Original video on YouTube'}
                <ArrowUpRight size={14} />
              </a>
              {E.playlists.length > 0 && (
                <div className="vt-lists">
                  <h3>{r ? 'Lejátszási listák' : 'Playlists'}</h3>
                  {E.playlists.map((e) => (
                    <a className="vl-link" href={e.url} target="_blank" rel="noopener noreferrer" key={e.id}>
                      {e.title}
                      <ArrowUpRight size={13} />
                    </a>
                  ))}
                </div>
              )}
              {!!E.related.length && (
                <section className="vt-related">
                  <h3>{r ? 'Kapcsolódó felvételek' : 'Related recordings'}</h3>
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
        {S(film.publishedAt, lang, true)}
        {film.viewCount != null && (
          <>
            {' '}
            ·{' '}
            {new Intl.NumberFormat(lang === 'hu' ? 'hu-HU' : 'en-GB', {
              notation: 'compact',
            }).format(film.viewCount)}{' '}
            {lang === 'hu' ? 'megtekintés' : 'views'}
          </>
        )}
      </span>
    </button>
  );
}
function T({ id: e, title, items, lang, vertical = false, onOpen, onAll }) {
  return (
    <section id={e} className="vl-strip">
      <div className="vl-section-title">
        <h2>{title}</h2>
        <button className="vl-link" onClick={onAll}>
          {lang === 'hu' ? 'Összes' : 'View all'}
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
function L({ lang, data }) {
  let l = lang === 'hu';
  return (
    <article className="vl-page">
      <header className="mast vl-mast">
        <Scene name="desk" form="frames" first />
        <div className="chapter-wrap">
          <div className="section-kicker">
            <i />
            {l ? 'Médiaarchívum' : 'Media archive'}
          </div>
          <Title text={l ? 'Videókönyvtár' : 'Video library'} />
          <p>
            {l
              ? 'Koncertfelvételek, zenei művek és alkotói projektek mozgóképes gyűjteménye.'
              : 'The moving-image collection of performances, music and creative projects.'}
          </p>
        </div>
      </header>
      <section className="chapter-wrap vl-empty-state">
        <Film size={28} strokeWidth={1} />
        <div>
          <h2>{l ? 'A felvételek helye' : 'The screening room'}</h2>
          <p>
            {l
              ? 'A könyvtárban jelenleg nincs közzétett videó. A hivatalos csatorna nyilvános felvételei itt lesznek böngészhetők.'
              : 'There are currently no videos published in the library. Public recordings from the official channel will be available here.'}
          </p>
          <div className="vl-empty-links">
            {data.channelUrl && (
              <a className="gold-button" href={data.channelUrl} target="_blank" rel="noopener noreferrer">
                {l ? 'Hivatalos YouTube-csatorna' : 'Official YouTube channel'}
                <ArrowUpRight size={14} />
              </a>
            )}
            <Link className="vl-link" href={`/${lang}/music`}>
              {l ? 'A zenei világ' : 'Explore music'}
              <ArrowUpRight size={14} />
            </Link>
            <Link className="vl-link" href={`/${lang}/gallery`}>
              {l ? 'Fotógaléria' : 'Photo gallery'}
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>
      </section>
    </article>
  );
}
function F({ lang, data, initialFilm }) {
  if (data.count) {
    return <P lang={lang} data={data} initialFilm={initialFilm} />;
  } else {
    return <L lang={lang} data={data} />;
  }
}
function P({ lang, data, initialFilm }) {
  let a = lang === 'hu';
  let [r, n] = useState(0);
  let [o, c] = useState(initialFilm);
  let [u, v] = useState(k);
  let [x, w] = useState(data.initial);
  let [z, N] = useState(false);
  let [L, F] = useState(false);
  let [O, R] = useState(0);
  let $ = useRef(null);
  let Y = useRef(true);
  let U = useRef(null);
  let _ = data.featured[r];
  let H = (e, t) =>
    v((l) => ({
      ...l,
      [e]: t,
    }));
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
  let K = (t) => videoCategories.find((e) => e.id === t)?.label[lang] ?? (a ? 'Egyéb videók' : 'Other videos');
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
  }, [u, O]);
  let V = data.playlists.find((e) => e.id === u.playlist);
  return (
    <article className="vl-page">
      <header className="vl-intro chapter-wrap">
        <Scene form="frames" />
        <div>
          <div className="section-kicker">
            <i />
            {a ? 'Médiaarchívum' : 'Media archive'}
          </div>
          <Title text={a ? 'Videókönyvtár' : 'Video library'} />
        </div>
        <a className="vl-link" href="#video-index">
          {a ? 'Teljes archívum' : 'Full archive'}
          <ArrowDown size={15} />
        </a>
      </header>
      <div className="chapter-wrap">
        <section className="vl-spotlight" aria-label={a ? 'Nagyvászon' : 'Spotlight'}>
          <div className="vl-spot-image">
            <C id={_.id} priority={true} key={_.id} />
          </div>
          <div className="vl-spot-shade" />
          <div className="vl-spot-copy" key={_.id}>
            <div className="section-kicker">
              <i />
              {data.hasFeatured ? (a ? 'Kiemelt felvétel' : 'Featured recording') : a ? 'Legfrissebb felvétel' : 'Latest recording'}
            </div>
            <h2>{_.title}</h2>
            <p>
              {S(_.publishedAt, lang)}
              {A(_.duration) && ` \xb7 ${A(_.duration)}`}
            </p>
            <button className="gold-button" data-video-id={_.id} onClick={() => c(_)}>
              <Play size={15} />
              {a ? 'Megtekintés' : 'Watch recording'}
            </button>
          </div>
          {data.featured.length > 1 && (
            <div className="vl-spot-nav">
              <button
                aria-label={a ? 'Előző kiemelt videó' : 'Previous featured video'}
                onClick={() => n((r + data.featured.length - 1) % data.featured.length)}
              >
                <ChevronLeft size={17} />
              </button>
              <span>
                {r + 1} / {data.featured.length}
              </span>
              <button aria-label={a ? 'Következő kiemelt videó' : 'Next featured video'} onClick={() => n((r + 1) % data.featured.length)}>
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
            title={a ? 'Élő közvetítések visszanézhető felvételei' : 'Livestream replays'}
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
            title="Shorts"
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
              <h2>{a ? 'Lejátszási listák' : 'Playlists'}</h2>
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
                    <small>
                      {e.count} {a ? 'felvétel' : e.count === 1 ? 'recording' : 'recordings'}
                    </small>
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
            {data.channelTitle || 'YouTube'}
          </div>
          <div className="vl-section-title">
            <h2>{a ? 'Teljes videóarchívum' : 'Complete video archive'}</h2>
          </div>
          <div className="vl-filters">
            <label className="vl-search">
              <span>{a ? 'Keresés' : 'Search'}</span>
              <span className="vl-search-field">
                <Search size={16} />
                <input
                  type="search"
                  value={u.search}
                  maxLength={200}
                  placeholder={a ? 'Cím, leírás vagy kulcsszó' : 'Title, description or keyword'}
                  onChange={(e) => H('search', e.target.value)}
                />
              </span>
            </label>
            <label>
              <span>{a ? 'Kategória' : 'Category'}</span>
              <select id="video-category" value={u.category} onChange={(e) => H('category', e.target.value)}>
                <option value="">{a ? 'Minden kategória' : 'All categories'}</option>
                {data.categories.map((e) => (
                  <option value={e} key={e}>
                    {K(e)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{a ? 'Felvételtípus' : 'Recording type'}</span>
              <select id="video-type" value={u.view} onChange={(e) => H('view', e.target.value)}>
                <option value="all">{a ? 'Minden típus' : 'All types'}</option>
                <option value="shorts">Shorts</option>
                <option value="replays">{a ? 'Élő közvetítések' : 'Livestream replays'}</option>
                <option value="featured">{a ? 'Kiemelt videók' : 'Featured videos'}</option>
              </select>
            </label>
            {!!data.playlists.length && (
              <label>
                <span>{a ? 'Lejátszási lista' : 'Playlist'}</span>
                <select id="video-playlist" value={u.playlist} onChange={(e) => H('playlist', e.target.value)}>
                  <option value="">{a ? 'Minden lista' : 'All playlists'}</option>
                  {data.playlists.map((e) => (
                    <option value={e.id} key={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span>{a ? 'Rendezés' : 'Sort by'}</span>
              <select id="video-sort" value={u.sort} onChange={(e) => H('sort', e.target.value)}>
                <option value="newest">{a ? 'Legújabb elöl' : 'Newest first'}</option>
                <option value="oldest">{a ? 'Legrégebbi elöl' : 'Oldest first'}</option>
                <option value="popular">{a ? 'Nézettség' : 'Most viewed'}</option>
              </select>
            </label>
          </div>
          {V && (
            <div className="vl-playlist-detail">
              <h3>{V.title}</h3>
              {V.description && <p>{V.description}</p>}
              <a className="vl-link" href={V.url} rel="noopener noreferrer" target="_blank">
                {a ? 'Lista a YouTube-on' : 'Playlist on YouTube'}
                <ArrowUpRight size={13} />
              </a>
            </div>
          )}
          <div className="vl-results-line">
            <span role="status">
              {z
                ? a
                  ? 'Keresés…'
                  : 'Searching…'
                : L
                  ? a
                    ? 'A lista frissítése nem sikerült.'
                    : 'The list could not be refreshed.'
                  : `${x.count} ${a ? 'felvétel' : x.count === 1 ? 'recording' : 'recordings'}`}
            </span>
            {L && (
              <button className="vl-link" onClick={() => R((e) => e + 1)}>
                {a ? 'Újrapróbálás' : 'Retry'}
              </button>
            )}
            {I && (
              <button
                className="vl-link"
                onClick={() =>
                  v({
                    ...k,
                  })
                }
              >
                {a ? 'Szűrők alaphelyzetbe' : 'Reset filters'}
              </button>
            )}
          </div>
          <div className="vl-grid" aria-busy={z}>
            {x.items.map((t) => (
              <E film={t} lang={lang} onOpen={c} key={t.id} />
            ))}
          </div>
          {!x.items.length && !z && !L && (
            <p className="vl-no-results">{a ? 'Nincs a keresésnek megfelelő felvétel.' : 'No recordings match your search.'}</p>
          )}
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
              {a ? 'További felvételek' : 'More recordings'}
              <ArrowDown size={14} />
            </button>
          )}
          {data.channelUrl && (
            <p className="vl-channel-source">
              <a className="vl-link" href={data.channelUrl} target="_blank" rel="noopener noreferrer">
                {a ? 'Hivatalos YouTube-csatorna' : 'Official YouTube channel'}
                <ArrowUpRight size={14} />
              </a>
            </p>
          )}
        </section>
      </div>
      {o && <M lang={lang} film={o} onClose={() => c(null)} onSelect={c} />}
    </article>
  );
}
function R({ lang, initial }) {
  let l = usePublicData('/api/video-library?overview=1');
  let s = useSearchParams().get('watch');
  let r = usePublicData(s && /^[a-zA-Z0-9_-]{11}$/.test(s) ? '/api/video-library?id=' + s : null);
  let n = l ?? initial;
  let o = JSON.stringify([n.updatedAt, n.count, n.featured.map((e) => e.id), n.initial, n.playlists, n.themes]);
  return <F lang={lang} data={n} initialFilm={r ?? null} key={o + (r?.id ?? '')} />;
}
function VideosPage(e) {
  return (
    <Suspense fallback={<F lang={e.lang} data={e.initial} initialFilm={null} />}>
      <R {...e} />
    </Suspense>
  );
}

export default VideosPage;
