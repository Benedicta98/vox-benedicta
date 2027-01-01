'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, Maximize2, X } from 'lucide-react';
import { count, pick, say, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';

/** What the categories are called, in the order of the filter row. */
function g(lang) {
  let t = pick(lang);
  return {
    portrait: t('Portrék', 'Portraits'),
    concert: t('Koncertek', 'Concerts'),
    studio: t('Stúdió', 'Studio'),
    instrument: t('Hangszerrészletek', 'Instrument details'),
    architecture: t('Terek és hangszerek', 'Spaces and instruments'),
    backstage: ui(lang).media.gallery.behindTheScenes,
    press: t('Sajtó', 'Press'),
    other: t('Egyéb', 'Other'),
  };
}
function m(e, t) {
  return e.caption[t] || e.alt[t];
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
function v(e) {
  if (e.pointerType !== 'mouse' || !matchMedia('(prefers-reduced-motion: no-preference) and (hover: hover)').matches) {
    return;
  }
  let t = e.currentTarget;
  let r = t.getBoundingClientRect();
  let n = (e.clientX - r.left) / r.width;
  let a = (e.clientY - r.top) / r.height;
  t.style.setProperty('--pg-x', `${n * 100}%`);
  t.style.setProperty('--pg-y', `${a * 100}%`);
  t.style.setProperty('--pg-turn', `${(n - 0.5) * 1.6}deg`);
}
function LightboxDialog({ photos, initialId, lang, close, show }) {
  let i = useRef(null);
  let l = useRef(null);
  let o = useRef(null);
  let [h, u] = useState(() =>
    Math.max(
      0,
      photos.findIndex((e) => e.id === initialId),
    ),
  );
  let g = Math.min(h, photos.length - 1);
  let v = photos[g];
  let y = ui(lang);
  let b = (t) => u((r) => (r + t + photos.length) % photos.length);
  useEffect(() => {
    // The address follows the photograph on show, so the other language opens the same one.
    show(v.id);
  }, [show, v.id]);
  useEffect(() => {
    let e = i.current;
    if (!e) {
      return;
    }
    let t = document.activeElement;
    let r = document.body.style.overflow;
    e.showModal();
    l.current?.focus({
      preventScroll: true,
    });
    document.body.style.overflow = 'hidden';
    return () => {
      e.close();
      document.body.style.overflow = r;
      if (t instanceof HTMLElement && t.isConnected) {
        t.focus({
          preventScroll: true,
        });
      }
    };
  }, []);
  return (
    <dialog
      ref={i}
      className="pg-lightbox"
      aria-label={y.media.gallery.imageViewer}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={function (t) {
        if (
          !t.altKey &&
          !t.ctrlKey &&
          !t.metaKey &&
          (t.key === 'ArrowRight' && (t.preventDefault(), b(1)),
          t.key === 'ArrowLeft' && (t.preventDefault(), b(-1)),
          t.key === 'Home' && (t.preventDefault(), u(0)),
          t.key === 'End' && (t.preventDefault(), u(photos.length - 1)),
          t.key === 'Tab')
        ) {
          let e = i.current?.querySelectorAll('button:not([disabled]),a[href]');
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
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          close();
        }
      }}
    >
      <div className="pg-view-top">
        <span>{y.media.gallery.imageViewer}</span>
        <button type="button" ref={l} className="pg-icon" aria-label={y.media.gallery.close} onClick={close}>
          <X size={21} />
        </button>
      </div>
      <div
        className="pg-view-stage"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            close();
          }
        }}
        onTouchStart={(e) => {
          o.current =
            e.touches.length === 1
              ? {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                }
              : null;
        }}
        onTouchCancel={() => {
          o.current = null;
        }}
        onTouchEnd={(e) => {
          let t = o.current;
          let r = e.changedTouches[0];
          o.current = null;
          if (!t || !r || e.touches.length || (window.visualViewport?.scale ?? 1) > 1) {
            return;
          }
          let n = r.clientX - t.x;
          let a = r.clientY - t.y;
          if (Math.abs(n) >= 48 && Math.abs(n) > Math.abs(a) * 1.5) {
            b(n < 0 ? 1 : -1);
          }
        }}
      >
        <figure className="pg-lightbox-figure" data-photo-id={v.id} key={v.id}>
          <img
            src={v.src}
            srcSet={v.srcSet}
            sizes="(max-width: 760px) 100vw, 88vw"
            alt={v.alt[lang]}
            width={v.width}
            height={v.height}
            decoding="async"
          />
        </figure>
      </div>
      <div className="pg-view-foot">
        <div aria-live="polite" aria-atomic="true" className="pg-view-description">
          <p>{m(v, lang)}</p>
          {v.credit && <small>{say(y.media.gallery.credit, { name: v.credit })}</small>}
        </div>
        <div className="pg-view-controls">
          {v.pressUrl && <PressDownload photo={v} lang={lang} />}
          <span className="pg-counter">{say(y.label.position, { n: g + 1, total: photos.length })}</span>
          {photos.length > 1 && (
            <>
              <button type="button" className="pg-icon" onClick={() => b(-1)} aria-label={y.media.gallery.previous}>
                <ArrowLeft size={18} />
              </button>
              <button type="button" className="pg-icon" onClick={() => b(1)} aria-label={y.media.gallery.next}>
                <ArrowRight size={18} />
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
function Lightbox({ photos, lang, mode }) {
  // Kept in the address, so a link, a reload and the other language all find the same album, category and open
  // photograph: ?album=…&category=…&photo=… in the gallery. A strip of photographs has no filters, and several of
  // them may share a page, so each keeps its open photograph under its own name (?music-photo=…).
  let own = mode === 'gallery' ? '' : mode + '-';
  let [keptCategory, i] = useAddress(own + 'category', 'all');
  let [keptAlbum, s] = useAddress(own + 'album');
  let [keptPhoto, c] = useAddress(own + 'photo');
  let d = useRef(null);
  let n = g(lang);
  let j = ui(lang);
  let h = [...new Set(photos.map((e) => e.gallery).filter(Boolean))];
  // What the address asks for counts only while it is there among the photographs.
  let l = mode === 'gallery' && h.includes(keptAlbum) ? keptAlbum : '';
  let b = l ? photos.filter((e) => e.gallery === l) : photos;
  let x = Object.keys(n).filter((e) => b.some((t) => t.category === e));
  let a = mode === 'gallery' && x.includes(keptCategory) ? keptCategory : 'all';
  let k = a === 'all' ? b : b.filter((e) => e.category === a);
  let o = k.some((e) => e.id === keptPhoto) ? keptPhoto : '';
  let z = useCallback(() => {
    c('');
    requestAnimationFrame(() =>
      d.current?.focus({
        preventScroll: true,
      }),
    );
  }, [c]);
  return (
    <div className={`pg-collection pg-mode-${mode}`}>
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
      <div className="pg-masonry" data-count={Math.min(3, k.length)}>
        {k.map((e) => (
          <figure data-photo-id={e.id} className="pg-print" key={e.id}>
            <button
              type="button"
              className="pg-open"
              data-portrait={e.category === 'portrait'}
              aria-haspopup="dialog"
              aria-label={say(j.media.gallery.open, { caption: m(e, lang) })}
              onPointerMove={e.category === 'portrait' ? v : undefined}
              onPointerLeave={(e) => {
                e.currentTarget.style.removeProperty('--pg-turn');
              }}
              onClick={(t) => {
                d.current = t.currentTarget;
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
              <span className="pg-magnify" aria-hidden="true">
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
      {o && <LightboxDialog photos={k} initialId={o} lang={lang} close={z} show={c} />}
    </div>
  );
}

export default Lightbox;
