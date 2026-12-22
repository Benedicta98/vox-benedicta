'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, Maximize2, X } from 'lucide-react';

let g = {
  portrait: {
    hu: 'Portrék',
    en: 'Portraits',
  },
  concert: {
    hu: 'Koncertek',
    en: 'Concerts',
  },
  studio: {
    hu: 'Stúdió',
    en: 'Studio',
  },
  instrument: {
    hu: 'Hangszerrészletek',
    en: 'Instrument details',
  },
  architecture: {
    hu: 'Terek és hangszerek',
    en: 'Spaces and instruments',
  },
  backstage: {
    hu: 'Kulisszák mögött',
    en: 'Backstage',
  },
  press: {
    hu: 'Sajtó',
    en: 'Press',
  },
  other: {
    hu: 'Egyéb',
    en: 'Other',
  },
};
function m(e, t) {
  return e.caption[t] || e.alt[t];
}
function PressDownload({ photo, lang }) {
  if (!photo.pressUrl) {
    return null;
  }
  let r = lang === 'hu' ? 'Nagy felbontású letöltés' : 'High-resolution download';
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
function LightboxDialog({ photos, initialId, lang, close }) {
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
  let y = lang === 'hu';
  let b = (t) => u((r) => (r + t + photos.length) % photos.length);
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
      aria-label={y ? 'Képnézegető' : 'Image viewer'}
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
        <span>{y ? 'Képnézegető' : 'Image viewer'}</span>
        <button type="button" ref={l} className="pg-icon" aria-label={y ? 'Képnézegető bezárása' : 'Close image viewer'} onClick={close}>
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
          {v.credit && (
            <small>
              {y ? 'Fotó' : 'Photograph'} · {v.credit}
            </small>
          )}
        </div>
        <div className="pg-view-controls">
          {v.pressUrl && <PressDownload photo={v} lang={lang} />}
          <span className="pg-counter">
            {g + 1} / {photos.length}
          </span>
          {photos.length > 1 && (
            <>
              <button type="button" className="pg-icon" onClick={() => b(-1)} aria-label={y ? 'Előző fénykép' : 'Previous photograph'}>
                <ArrowLeft size={18} />
              </button>
              <button type="button" className="pg-icon" onClick={() => b(1)} aria-label={y ? 'Következő fénykép' : 'Next photograph'}>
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
  let [a, i] = useState('all');
  let [l, s] = useState('');
  let [o, c] = useState(null);
  let d = useRef(null);
  let h = [...new Set(photos.map((e) => e.gallery).filter(Boolean))];
  let b = l ? photos.filter((e) => e.gallery === l) : photos;
  let k = a === 'all' ? b : b.filter((e) => e.category === a);
  let x = Object.keys(g).filter((e) => b.some((t) => t.category === e));
  let j = lang === 'hu';
  let z = useCallback(() => {
    c(null);
    requestAnimationFrame(() =>
      d.current?.focus({
        preventScroll: true,
      }),
    );
  }, []);
  return (
    <div className={`pg-collection pg-mode-${mode}`}>
      {mode === 'gallery' && (
        <div className="pg-index-bar">
          {h.length > 0 && (
            <label className="pg-albums">
              Album
              <select
                value={l}
                onChange={(e) => {
                  s(e.target.value);
                  i('all');
                }}
              >
                <option value="">{j ? 'Minden album' : 'All albums'}</option>
                {h.map((e) => (
                  <option value={e} key={e}>
                    {e}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="pg-filters" role="group" aria-label={j ? 'Fényképek kategóriái' : 'Photograph categories'}>
            <button type="button" aria-pressed={a === 'all'} onClick={() => i('all')}>
              {j ? 'Összes fénykép' : 'All photographs'}
            </button>
            {x.map((e) => (
              <button type="button" aria-pressed={a === e} onClick={() => i(e)} key={e}>
                {g[e][lang]}
              </button>
            ))}
          </div>
          <span className="pg-result" role="status">
            {k.length} {j ? 'fénykép' : k.length === 1 ? 'photograph' : 'photographs'}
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
              aria-label={(j ? 'Fénykép megnyitása: ' : 'Open photograph: ') + m(e, lang)}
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
              {e.credit && (
                <small>
                  {j ? 'Fotó' : 'Photograph'} · {e.credit}
                </small>
              )}
              {mode === 'press' && <PressDownload photo={e} lang={lang} />}
            </figcaption>
          </figure>
        ))}
      </div>
      {o && k.length > 0 && <LightboxDialog photos={k} initialId={o} lang={lang} close={z} />}
    </div>
  );
}

export default Lightbox;
