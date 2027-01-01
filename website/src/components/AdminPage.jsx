'use client';
import { useEffect, useRef, useState } from 'react';
import { Or, Yq } from '../lib/repertoire';
import { videoCategories } from '../lib/videoCategories';
import { useAddress } from '../lib/keep';
import { LOCALE, count, name, pick, say, tr, ui } from '@/i18n';

/**
 * The server answers with codes (server/*.js, functions/api); the words for them are chosen here. These are the
 * codes only the studio meets, and what the browser itself refuses before anything is sent (invalid_image, too_large).
 */
let l = {
  approval_required: tr(
    'A jóváhagyáshoz mindkét nyelven kell alternatív szöveg, és mindkét nyilatkozatot be kell jelölni.',
    'To approve a photo, add alt text in both languages and tick both declarations.',
  ),
  invalid_image: tr(
    'Ezt a képet nem sikerült feldolgozni. Legfeljebb 40 megapixeles JPG-, PNG- vagy WebP-fájlt válassz.',
    'This image could not be processed. Choose a JPG, PNG or WebP file of no more than 40 megapixels.',
  ),
  stale_order: tr(
    'A gyűjtemény közben megváltozott. Frissítsd a listát, majd rendezd újra.',
    'The collection has changed in the meantime. Refresh the list, then reorder it again.',
  ),
  recording_unavailable: tr(
    'A kijelölt felvételek egyike már nem érhető el. Frissítsd a listát.',
    'One of the selected recordings is no longer available. Refresh the list.',
  ),
  not_connected: tr(
    'A honlap adatbázisa még nincs csatlakoztatva, ezért itt most semmi sem módosítható.',
    'The website’s database is not connected yet, so nothing can be changed here for now.',
  ),
  invalid_key: tr('Ellenőrizd a beillesztett API-kulcsot, majd add meg újra.', 'Check the API key you pasted and enter it again.'),
  youtube_key_rejected: tr(
    'A Google elutasította ezt a kulcsot. Nézd meg, hogy a projektben engedélyezve van-e a YouTube Data API v3, és ellenőrizd a kulcs korlátozásait.',
    'Google rejected this key. Check that the YouTube Data API v3 is enabled in the project and review the key’s restrictions.',
  ),
  youtube_channel_mismatch: tr(
    'A YouTube ezzel a kulccsal nem találja a honlaphoz beállított csatornát. Ellenőrizd a szerver csatornabeállítását.',
    'With this key, YouTube could not find the channel set for this website. Check the channel setting on the server.',
  ),
  youtube_quota: tr(
    'A projekt YouTube-kvótája elfogyott. A kvóta megújulása után próbáld újra.',
    'The project’s YouTube quota has been used up. Please try again once it resets.',
  ),
  environment_managed: tr(
    'A kulcs a szerver beállításai között van megadva, itt nem módosítható.',
    'The key is set in the server configuration and cannot be changed here.',
  ),
};
/** The codes whose sentence the whole site shares (ui(lang).error). */
let shared = {
  unauthorized: 'unauthorized',
  not_configured: 'notConfigured',
  invalid: 'invalid',
  rate_limit: 'rateLimit',
  too_large: 'tooLarge',
  not_found: 'notFound',
  forbidden: 'forbidden',
  server_error: 'serverError',
  conflict: 'conflict',
  youtube_unavailable: 'youtubeUnavailable',
};
/** The sentence for what went wrong; anything without one of its own gets the general sentence. */
function n(e, t) {
  let s = e instanceof Error ? e.message : 'network';
  if (Object.hasOwn(l, s)) {
    return l[s][t];
  }
  return ui(t).error[Object.hasOwn(shared, s) ? shared[s] : 'generic'];
}
/** The same under a second name: inside YouTubeConnection `n` is the state of the connection. */
let z = n;
/** Set when a session runs out in the middle of work, so that the login form after the reload can say why it is there. */
let EXPIRED = 'studio:expired';
async function o(e, t = 'GET', s) {
  let i = s instanceof FormData;
  let a = await fetch(e, {
    method: t,
    credentials: 'same-origin',
    cache: 'no-store',
    headers:
      s === undefined || i
        ? undefined
        : {
            'Content-Type': 'application/json',
          },
    body: s === undefined ? undefined : i ? s : JSON.stringify(s),
  });
  let r = await a.json().catch(() => ({}));
  if (!a.ok) {
    if (a.status === 401 && e !== '/api/admin/session') {
      try {
        sessionStorage.setItem(EXPIRED, '1');
      } catch {}
      window.location.reload();
    }
    throw Error(typeof r.error == 'string' ? r.error : a.status === 409 ? 'conflict' : 'network');
  }
  return r;
}
function StudioLogin({ lang, session, expired, onAgain }) {
  let words = ui(lang);
  let [s, l] = useState(false);
  let [c, u] = useState('');
  return (
    <section className="studio chapter-wrap studio-login">
      <p className="eyebrow">{name(lang)}</p>
      <h1 className="chapter-title">{words.studio.title}</h1>
      {!session ? (
        <p className="chapter-lead" role="status">
          {words.status.loading}
        </p>
      ) : session.failed ? (
        <>
          <p role="alert" className="studio-error">
            {tr('A médiakezelő most nem érhető el.', 'The media studio cannot be reached at the moment.')[lang]}
          </p>
          <button className="outline-button" type="button" onClick={onAgain}>
            {words.action.tryAgain}
          </button>
        </>
      ) : session.configured ? (
        <form
          className="studio-login-form"
          method="post"
          action="/api/admin/session"
          onSubmit={async (t) => {
            t.preventDefault();
            let s = t.currentTarget;
            let i = new FormData(s).get('password');
            l(true);
            u('');
            try {
              await o('/api/admin/session', 'POST', {
                password: i,
              });
              s.reset();
              window.location.reload();
            } catch (t) {
              u(n(t, lang));
              l(false);
            }
          }}
        >
          {expired && !c && (
            <p role="status" className="studio-notice">
              {words.error.sessionExpired}
            </p>
          )}
          <label>
            {words.label.studio.password}
            <input name="password" type="password" autoComplete="current-password" required={true} />
          </label>
          <button className="gold-button" disabled={s}>
            {s ? words.status.signingIn : words.action.signIn}
          </button>
          {c && (
            <p role="alert" className="studio-error">
              {c}
            </p>
          )}
        </form>
      ) : (
        <p className="chapter-lead">{tr('A médiakezelő még nincs beállítva.', 'The media studio has not been set up yet.')[lang]}</p>
      )}
    </section>
  );
}
let u = '/api/admin/repertoire';
function RepertoireStudio({ lang }) {
  let t = pick(lang);
  let words = ui(lang);
  let [s, r] = useState(null);
  // Which work is open, what is searched for and whether only the unconfirmed ones show: kept in the address,
  // so they are still there in the other language. No work open means a new one.
  let [l, d] = useAddress('work');
  let [m, g] = useState(0);
  let [v, b] = useAddress('q');
  let [j, x] = useAddress('awaiting');
  let [y, k] = useState('');
  let [f, z] = useState('');
  useEffect(() => {
    let t = true;
    k('');
    o(u)
      .then((e) => {
        if (t) {
          r(e);
        }
      })
      .catch((s) => {
        if (t) {
          k(n(s, lang));
        }
      });
    return () => {
      t = false;
    };
  }, [lang, m]);
  let N = s?.entries.find((e) => e.id === l) ?? null;
  let w =
    s?.entries.filter((e) => (!j || e.status === null) && Or([e.composer.hu, e.composer.en, e.title.hu, e.title.en].join(' ')).includes(Or(v))) ?? [];
  return (
    <section className="studio-rep" aria-labelledby="rep-studio-title">
      <h2 id="rep-studio-title" className="section-title">
        {words.label.repertoire.heading}
      </h2>
      <p className="studio-notice" role="status">
        {f}
      </p>
      {y && (
        <p role="alert" className="studio-error">
          {y}
        </p>
      )}
      <div className="studio-filter">
        <label>
          {words.label.repertoire.searchWorks}
          <input type="search" value={v} onChange={(e) => b(e.target.value)} />
        </label>
        <label className="studio-checkbox">
          <input type="checkbox" checked={!!j} onChange={(e) => x(e.target.checked ? '1' : '')} />
          {t('Csak a megerősítésre váró művek', 'Only works awaiting confirmation')}
        </label>
        <button className="outline-button" type="button" onClick={() => void (z(''), d(''))}>
          {t('Új mű', 'New work')}
        </button>
        <button className="outline-button" type="button" onClick={() => g((e) => e + 1)}>
          {words.action.refreshList}
        </button>
      </div>
      {s ? (
        <div className="studio-workspace">
          <ul className="studio-collection">
            {w.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-pressed={l === s.id}
                  onClick={() => {
                    var e;
                    e = s.id;
                    z('');
                    d(e);
                  }}
                >
                  <strong>{s.title[lang]}</strong>
                  <small>
                    {s.composer[lang]} · {s.status ? Yq[s.status][lang] : words.status.awaitingConfirmation}
                    {!s.published && ' · ' + words.status.hidden}
                  </small>
                </button>
              </li>
            ))}
            {w.length === 0 && <li className="rep-summary">{words.status.empty.noResults}</li>}
          </ul>
          <WorkEditor
            lang={lang}
            data={s}
            work={N}
            onSaved={(e) => {
              d(e ?? '');
              z(e ? words.status.changesSaved : t('A mű törölve.', 'Work deleted.'));
              g((e) => e + 1);
            }}
            key={`${N?.id ?? 'new'}:${N?.revision ?? 0}:${m}`}
          />
        </div>
      ) : (
        <p className="rep-summary" role="status">
          {y ? '' : words.status.loadingRepertoire}
        </p>
      )}
    </section>
  );
}
function WorkEditor({ work, data, lang, onSaved }) {
  let l = pick(lang);
  let words = ui(lang);
  let [d, h] = useState(
    work?.composer ?? {
      hu: '',
      en: '',
    },
  );
  let [m, g] = useState(
    work?.title ?? {
      hu: '',
      en: '',
    },
  );
  let [v, b] = useState(work?.status ?? '');
  let [j, x] = useState(work?.published ?? false);
  let [y, k] = useState(work?.videoIds ?? []);
  let [f, z] = useState(false);
  let [N, w] = useState('');
  let [C, S] = useState('');
  let [A, P] = useState(false);
  let [T, E] = useState(false);
  /** Links a recording to the work, or takes it off. */
  function F(e) {
    z(true);
    k((t) => (t.includes(e) ? t.filter((t) => t !== e) : [...t, e]));
  }
  let I = data.videos.filter((t) => work?.suggestedIds.includes(t.id));
  let K = data.videos.filter((e) => y.includes(e.id));
  let M = N.trim() ? data.videos.filter((e) => !y.includes(e.id) && !I.some((t) => t.id === e.id) && Or(e.title + ' ' + e.id).includes(Or(N))) : [];
  return (
    <div className="studio-editor">
      <h3>{work ? work.title[lang] : l('Új mű hozzáadása', 'Add a work')}</h3>
      <form
        onSubmit={async function (i) {
          i.preventDefault();
          S('');
          P(true);
          try {
            let s = await o(work ? `${u}/${work.id}` : u, work ? 'PATCH' : 'POST', {
              composer: d,
              title: m,
              status: v || null,
              published: j,
              revision: work?.revision,
              ...(f
                ? {
                    channelId: data.channelId,
                    videoIds: y,
                  }
                : {}),
            });
            onSaved(s.id);
          } catch (e) {
            S(
              e instanceof Error && e.message === 'conflict'
                ? l(
                    'A mű közben megváltozott. Frissítsd a listát szerkesztés előtt.',
                    'This work has been changed in the meantime. Refresh the list before editing it.',
                  )
                : n(e, lang),
            );
          } finally {
            P(false);
          }
        }}
      >
        <fieldset className="studio-fields">
          <legend>{l('Szerző és cím', 'Composer and title')}</legend>
          {['hu', 'en'].map((e) => (
            <div key={e}>
              <label>
                {e === 'hu' ? l('Szerző magyarul', 'Composer in Hungarian') : l('Szerző angolul', 'Composer in English')}
                <input
                  lang={e}
                  required={true}
                  maxLength={160}
                  value={d[e]}
                  onChange={(t) =>
                    h({
                      ...d,
                      [e]: t.target.value,
                    })
                  }
                />
              </label>
              <label>
                {e === 'hu' ? l('Műcím magyarul', 'Title in Hungarian') : l('Műcím angolul', 'Title in English')}
                <input
                  lang={e}
                  required={true}
                  maxLength={300}
                  value={m[e]}
                  onChange={(t) =>
                    g({
                      ...m,
                      [e]: t.target.value,
                    })
                  }
                />
              </label>
            </div>
          ))}
        </fieldset>
        <label>
          {l('Megerősített állapot', 'Confirmed status')}
          <select value={v} onChange={(e) => b(e.target.value)}>
            <option value="">{l('Megerősítésre vár · nyilvánosan nincs jelölve', 'Awaiting confirmation · not shown publicly')}</option>
            {Object.entries(Yq).map(([e, t]) => (
              <option value={e} key={e}>
                {t[lang]}
              </option>
            ))}
          </select>
        </label>
        <label className="studio-checkbox">
          <input type="checkbox" checked={j} onChange={(e) => x(e.target.checked)} />
          {l('Megjelenhet a nyilvános repertoárban', 'Show in the public repertoire')}
        </label>
        <fieldset className="studio-checks">
          <legend>{l('A műhöz kapcsolt felvételek', 'Recordings linked to this work')}</legend>
          {K.map((e) => (
            <label className="studio-checkbox" key={e.id}>
              <input type="checkbox" checked={true} onChange={() => F(e.id)} />
              {e.title}
            </label>
          ))}
          {I.filter((e) => !y.includes(e.id)).map((e) => (
            <label className="studio-checkbox" key={e.id}>
              <input type="checkbox" checked={false} onChange={() => F(e.id)} />
              {l('Javasolt felvétel', 'Suggested match')}: {e.title}
            </label>
          ))}
          {data.videos.length > 0 ? (
            <>
              <label>
                {l('Keresés a csatorna nyilvános videói között', 'Search the channel’s public videos')}
                <input type="search" value={N} onChange={(e) => w(e.target.value)} />
              </label>
              <div className="rep-video-pool">
                {M.map((e) => (
                  <label className="studio-checkbox" key={e.id}>
                    <input type="checkbox" checked={false} onChange={() => F(e.id)} />
                    {e.title}
                  </label>
                ))}
              </div>
            </>
          ) : (
            <p className="rep-summary">
              {l('A csatornán jelenleg nincs a műhöz kapcsolható nyilvános felvétel.', 'The channel has no public recordings to link at the moment.')}
            </p>
          )}
          {!!work?.unavailable && !f && (
            <p className="rep-summary">
              {l('Korábban kapcsolt, jelenleg nem elérhető felvételek', 'Previously linked recordings that are currently unavailable')}:{' '}
              {work.unavailable}
            </p>
          )}
          {(K.length > 0 || !!work?.unavailable) && (
            <button
              type="button"
              className="outline-button"
              onClick={() => {
                k([]);
                z(true);
              }}
            >
              {l('Minden felvétel leválasztása a műről', 'Unlink all recordings from this work')}
            </button>
          )}
        </fieldset>
        {C && (
          <p className="studio-error" role="alert">
            {C}
          </p>
        )}
        <div className="rep-actions">
          <button className="gold-button" type="submit" disabled={A}>
            {l('Mű mentése', 'Save work')}
          </button>
          {work && !T && (
            <button className="outline-button" type="button" onClick={() => E(true)} disabled={A}>
              {l('Mű törlése', 'Delete work')}
            </button>
          )}
        </div>
        {T && (
          <div className="rep-confirm">
            <p>
              {l(
                'Törlöd a művet a repertoárból, a hozzá kapcsolt felvételek hivatkozásaival együtt?',
                'Delete this work and its recording links from the repertoire?',
              )}
            </p>
            <div className="rep-actions">
              <button
                type="button"
                className="outline-button"
                disabled={A}
                onClick={async function () {
                  if (work) {
                    P(true);
                    S('');
                    try {
                      await o(`${u}/${work.id}`, 'DELETE', {
                        revision: work.revision,
                      });
                      onSaved(null);
                    } catch (e) {
                      S(
                        e instanceof Error && e.message === 'conflict'
                          ? l(
                              'A mű közben megváltozott. Frissítsd a listát, majd töröld újra.',
                              'This work has been changed in the meantime. Refresh the list, then delete it again.',
                            )
                          : n(e, lang),
                      );
                    } finally {
                      P(false);
                    }
                  }
                }}
              >
                {words.action.confirmDelete}
              </button>
              <button type="button" className="outline-button" disabled={A} onClick={() => E(false)}>
                {words.action.cancel}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
let m = ['portrait', 'concert', 'studio', 'instrument', 'architecture', 'backstage', 'press', 'other'];
let g = ['home', 'about', 'music', 'timeline', 'press', 'gallery'];
/** The categories of a photo, named as the public gallery names them. */
let v = (e) => {
  let t = ui(e);
  return {
    portrait: tr('Portré', 'Portrait')[e],
    concert: tr('Koncert', 'Concert')[e],
    studio: tr('Stúdió', 'Studio')[e],
    instrument: tr('Hangszerrészletek', 'Instrument details')[e],
    architecture: tr('Terek és hangszerek', 'Spaces and instruments')[e],
    backstage: t.media.gallery.behindTheScenes,
    press: t.nav.press,
    other: tr('Egyéb', 'Other')[e],
  };
};
/** Where a photo may appear, named as the pages and their parts are named everywhere else. */
let b = (e) => {
  let t = ui(e);
  return {
    home: t.nav.home,
    about: t.nav.about,
    music: t.nav.chapter.music.title,
    timeline: t.label.about.timeline,
    press: tr('Sajtóanyag', 'Press kit')[e],
    gallery: t.nav.gallery,
  };
};
function j(e, t) {
  return e.caption[t] || e.alt[t] || tr('Fotó', 'Photo')[t] + ' ' + e.id.slice(0, 8);
}
function PhotoEditor({ photo, lang, onChange }) {
  let words = ui(lang);
  let [l, d] = useState(() => ({
    caption: {
      ...photo.caption,
    },
    alt: {
      ...photo.alt,
    },
    category: photo.category,
    gallery: photo.gallery,
    credit: photo.credit,
    placements: [...photo.placements],
    rightsConfirmed: photo.rightsConfirmed,
    peopleConsent: photo.peopleConsent,
  }));
  let [c, u] = useState(false);
  let [h, p] = useState(false);
  let [j, y] = useState('');
  let [k, f] = useState('');
  let z = useRef(null);
  useEffect(() => {
    if (z.current?.complete && z.current.naturalWidth > 0) {
      u(true);
    }
  }, []);
  let N = c && l.placements.length > 0 && l.rightsConfirmed && l.peopleConsent && l.alt.hu.trim() && l.alt.en.trim();
  async function w(i, a = false) {
    p(true);
    y('');
    f('');
    try {
      let n = await o(
        '/api/admin/photos/' + encodeURIComponent(photo.id),
        'PATCH',
        a
          ? {
              approved: false,
            }
          : {
              ...l,
              approved: i,
            },
      );
      onChange(n.photo);
      f(
        a
          ? tr('A jóváhagyás visszavonva. A fotó újra privát.', 'Approval revoked. The photo is private again.')[lang]
          : i
            ? tr('A fotó jóváhagyva. A módosítások mentve.', 'The photo is approved. Changes saved.')[lang]
            : tr('A fotó privát. A módosítások mentve.', 'The photo is private. Changes saved.')[lang],
      );
    } catch (e) {
      y(n(e, lang));
    } finally {
      p(false);
    }
  }
  return (
    <section className="studio-editor" aria-label={tr('Kijelölt fotó szerkesztése', 'Edit selected photo')[lang]}>
      <div className="studio-section-heading">
        <h3>{words.label.studio.photoDetails}</h3>
        <span className={photo.approved ? 'studio-approved' : 'studio-private'}>
          {photo.approved ? words.status.approved : tr('Privát előnézet', 'Private preview')[lang]}
        </span>
      </div>
      <div className="studio-preview">
        <img
          ref={z}
          src={photo.src}
          alt={photo.alt[lang] || tr('A kiválasztott fotó privát előnézete', 'Private preview of the selected photo')[lang]}
          onLoad={() => u(true)}
          onError={() => u(false)}
        />
      </div>
      <p className="studio-image-meta">{say(words.label.unit.pixels, { w: photo.width, h: photo.height })}</p>
      <form
        onSubmit={(t) => {
          t.preventDefault();
          w(photo.approved);
        }}
      >
        <div className="studio-fields">
          {['hu', 'en'].map((e) => (
            <fieldset key={e}>
              <legend>{e === 'hu' ? words.label.studio.hungarianText : words.label.studio.englishText}</legend>
              <label>
                {words.label.studio.caption}
                <input
                  lang={e}
                  maxLength={500}
                  value={l.caption[e]}
                  onChange={(t) =>
                    d((s) => ({
                      ...s,
                      caption: {
                        ...s.caption,
                        [e]: t.target.value,
                      },
                    }))
                  }
                />
              </label>
              <label>
                {words.label.studio.altText}
                <textarea
                  lang={e}
                  rows={2}
                  maxLength={500}
                  value={l.alt[e]}
                  onChange={(t) =>
                    d((s) => ({
                      ...s,
                      alt: {
                        ...s.alt,
                        [e]: t.target.value,
                      },
                    }))
                  }
                />
              </label>
            </fieldset>
          ))}
        </div>
        <div className="studio-fields">
          <label>
            {words.label.category}
            <select
              value={l.category}
              onChange={(e) =>
                d((t) => ({
                  ...t,
                  category: e.target.value,
                }))
              }
            >
              {m.map((e) => (
                <option value={e} key={e}>
                  {v(lang)[e]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {words.label.album}
            <input
              maxLength={100}
              value={l.gallery}
              onChange={(e) =>
                d((t) => ({
                  ...t,
                  gallery: e.target.value,
                }))
              }
            />
          </label>
        </div>
        <label>
          {tr('Fotós / a kép forrása', 'Photographer / credit')[lang]}
          <input
            maxLength={200}
            value={l.credit}
            onChange={(e) =>
              d((t) => ({
                ...t,
                credit: e.target.value,
              }))
            }
          />
        </label>
        <fieldset>
          <legend>{words.label.studio.placement}</legend>
          <div className="studio-checks">
            {g.map((e) => (
              <label key={e}>
                <input
                  type="checkbox"
                  checked={l.placements.includes(e)}
                  onChange={() => {
                    d((t) => ({
                      ...t,
                      placements: t.placements.includes(e) ? t.placements.filter((t) => t !== e) : [...t.placements, e],
                    }));
                  }}
                />
                {b(lang)[e]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{tr('Közzétételi jóváhagyás', 'Publication approval')[lang]}</legend>
          <label className="studio-checkbox">
            <input
              type="checkbox"
              checked={l.rightsConfirmed}
              onChange={(e) =>
                d((t) => ({
                  ...t,
                  rightsConfirmed: e.target.checked,
                }))
              }
            />
            {tr('Rendelkezem a kép közzétételéhez szükséges jogokkal.', 'I hold the rights required to publish this photo.')[lang]}
          </label>
          <label className="studio-checkbox">
            <input
              type="checkbox"
              checked={l.peopleConsent}
              onChange={(e) =>
                d((t) => ({
                  ...t,
                  peopleConsent: e.target.checked,
                }))
              }
            />
            {
              tr(
                'A képen nincs más felismerhető személy, vagy minden felismerhető személy hozzájárult a közzétételhez.',
                'The photo shows no other identifiable person, or every identifiable person has consented to publication.',
              )[lang]
            }
          </label>
          <p className="studio-help">
            {
              tr(
                'A jóváhagyáshoz nézd meg a fotót, írd meg mindkét nyelven az alternatív szöveget, válassz megjelenési helyet, és jelöld be mindkét nyilatkozatot.',
                'To approve a photo, look at it, write alt text in both languages, choose where it appears and tick both declarations.',
              )[lang]
            }
          </p>
        </fieldset>
        <div className="studio-actions">
          <button className="outline-button" type="submit" disabled={h || (photo.approved && !N)}>
            {photo.approved ? words.action.saveChanges : tr('Mentés közzététel nélkül', 'Save privately')[lang]}
          </button>
          {photo.approved ? (
            <button type="button" className="studio-revoke" disabled={h} onClick={() => void w(false, true)}>
              {tr('Jóváhagyás visszavonása', 'Revoke approval')[lang]}
            </button>
          ) : (
            <button type="button" className="gold-button" disabled={h || !N} onClick={() => void w(true)}>
              {tr('Fotó jóváhagyása', 'Approve photo')[lang]}
            </button>
          )}
        </div>
        {k && (
          <p role="status" className="studio-notice">
            {k}
          </p>
        )}
        {j && (
          <p role="alert" className="studio-error">
            {j}
          </p>
        )}
      </form>
    </section>
  );
}
function PhotoStudio({ lang }) {
  let words = ui(lang);
  let [t, s] = useState([]);
  // Which photo is open and which ones are listed: kept in the address, so they are still there in the other language.
  let [l, d] = useAddress('photo');
  let [c, u] = useAddress('show', 'all');
  let [h, p] = useState(false);
  let [m, g] = useState(true);
  let [v, b] = useState('');
  let [k, f] = useState('');
  let [z, N] = useState(0);
  let w = useRef(null);
  async function C() {
    b('');
    g(true);
    try {
      let e = await o('/api/admin/photos');
      s(e.photos);
      N((e) => e + 1);
    } catch (t) {
      b(n(t, lang));
    } finally {
      g(false);
    }
  }
  useEffect(() => {
    C();
  }, [lang]);
  let S = t.filter((e) => c === 'all' || (c === 'approved' ? e.approved : !e.approved));
  let A = S.find((e) => e.id === l) || S[0];
  async function P(i, a) {
    let l = t.map((e) => e.id);
    let d = l.indexOf(i);
    let c = l.indexOf(a);
    if (!(d < 0) && !(c < 0)) {
      [l[d], l[c]] = [l[c], l[d]];
      p(true);
      b('');
      f('');
      try {
        let t = await o('/api/admin/photos', 'PATCH', {
          ids: l,
        });
        s(t.photos);
        f(tr('A galériasorrend mentve.', 'Gallery order saved.')[lang]);
      } catch (t) {
        b(n(t, lang));
      } finally {
        p(false);
      }
    }
  }
  return (
    <section aria-labelledby="photo-library-heading">
      <div className="studio-section-heading">
        <h2 id="photo-library-heading" className="section-title">
          {tr('Fotók válogatása', 'Photo curation')[lang]}
        </h2>
        <button type="button" className="studio-text" disabled={h || m} onClick={() => void C()}>
          {words.action.refreshList}
        </button>
      </div>
      <div className="studio-import">
        <div>
          <h3>{tr('Fotók feltöltése', 'Upload photos')[lang]}</h3>
          <p className="studio-help">
            {
              tr(
                'A JPG-, PNG- és nem animált WebP-fájlok privát előnézetként kerülnek fel. Képenként legfeljebb 20 MB és 40 megapixel.',
                'JPG, PNG and non-animated WebP files are uploaded as private previews. Up to 20 MB and 40 megapixels per image.',
              )[lang]
            }
          </p>
        </div>
        <label className="studio-file">
          {tr('Képfájlok kiválasztása', 'Choose image files')[lang]}
          <input
            ref={w}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple={true}
            disabled={h || m}
            onChange={(t) =>
              void (async function (t) {
                if (!t.length) {
                  return;
                }
                p(true);
                b('');
                f('');
                let i = 0;
                try {
                  for (let e of t) {
                    if (e.size > 20971520) {
                      throw Error('too_large');
                    }
                    let t = await (async function (e) {
                      let t;
                      if (!['image/jpeg', 'image/png', 'image/webp'].includes(e.type)) {
                        throw Error('invalid_image');
                      }
                      try {
                        t = await createImageBitmap(e, {
                          imageOrientation: 'from-image',
                        });
                      } catch {
                        throw Error('invalid_image');
                      }
                      try {
                        if (t.width * t.height > 40000000) {
                          throw Error('invalid_image');
                        }
                        let e = new FormData();
                        for (let [s, i] of [
                          ['small', 480],
                          ['medium', 960],
                          ['large', 1600],
                          ['press', t.width],
                        ]) {
                          let a = document.createElement('canvas');
                          a.width = Math.min(t.width, i);
                          a.height = Math.max(1, Math.round((t.height * a.width) / t.width));
                          let r = a.getContext('2d');
                          if (!r) {
                            throw Error('invalid_image');
                          }
                          r.drawImage(t, 0, 0, a.width, a.height);
                          let l = await new Promise((e, t) =>
                            a.toBlob((s) => (s?.type === 'image/webp' ? e(s) : t(Error('invalid_image'))), 'image/webp', s === 'press' ? 0.95 : 0.84),
                          );
                          e.set(s, l, s + '.webp');
                          a.width = 0;
                          a.height = 0;
                        }
                        return e;
                      } finally {
                        t.close();
                      }
                    })(e);
                    let { photo } = await o('/api/admin/photos', 'POST', t);
                    s((e) => [...e, photo].sort((e, t) => e.order - t.order));
                    d(photo.id);
                    u('pending');
                    i++;
                  }
                } catch (t) {
                  b(n(t, lang));
                } finally {
                  if (i) {
                    f(
                      count(
                        {
                          one: tr('{n} fotó került privát előnézetbe.', '{n} photo uploaded as a private preview.')[lang],
                          other: tr('{n} fotó került privát előnézetbe.', '{n} photos uploaded as private previews.')[lang],
                        },
                        i,
                      ),
                    );
                  }
                  if (w.current) {
                    w.current.value = '';
                  }
                  p(false);
                }
              })(Array.from(t.target.files || []))
            }
          />
        </label>
      </div>
      <div className="studio-filter">
        <label>
          {tr('Jóváhagyási állapot', 'Approval status')[lang]}
          <select value={c} onChange={(e) => u(e.target.value)}>
            <option value="all">{tr('Minden fotó', 'All photos')[lang]}</option>
            <option value="pending">{tr('Privát fotók', 'Private photos')[lang]}</option>
            <option value="approved">{tr('Jóváhagyott fotók', 'Approved photos')[lang]}</option>
          </select>
        </label>
        <span>{count(words.label.count.photos, S.length)}</span>
      </div>
      {v && (
        <p role="alert" className="studio-error">
          {v}
        </p>
      )}
      {k && (
        <p role="status" className="studio-notice">
          {k}
        </p>
      )}
      {m ? (
        <p className="studio-help" role="status">
          {words.status.loading}
        </p>
      ) : A ? (
        <div className="studio-workspace">
          <ol className="studio-collection">
            {S.map((t, s) => (
              <li className={t.id === A.id ? 'current' : ''} key={t.id}>
                <button type="button" className="studio-select-photo" aria-pressed={t.id === A.id} onClick={() => d(t.id)}>
                  <img alt="" src={t.thumb} width="66" height="66" loading="lazy" />
                  <span>
                    <strong>{j(t, lang)}</strong>
                    <small>{t.approved ? words.status.approved : words.status.private}</small>
                  </span>
                </button>
                <div className="studio-order">
                  <button
                    type="button"
                    disabled={h || s === 0}
                    aria-label={say(words.a11y.moveUp, { name: j(t, lang) })}
                    onClick={() => void P(t.id, S[s - 1].id)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={h || s === S.length - 1}
                    aria-label={say(words.a11y.moveDown, { name: j(t, lang) })}
                    onClick={() => void P(t.id, S[s + 1].id)}
                  >
                    ↓
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <PhotoEditor
            photo={A}
            lang={lang}
            onChange={(e) => {
              s((t) => t.map((t) => (t.id === e.id ? e : t)));
              if (c !== 'all') {
                u('all');
              }
              d(e.id);
            }}
            key={A.id + '-' + z}
          />
        </div>
      ) : (
        <p className="studio-empty">{words.status.empty.nothingInView}</p>
      )}
    </section>
  );
}
let k = '/api/admin/youtube/connection';
/** Google's own name for the service, the same in both languages. */
let YOUTUBE_API = 'YouTube Data API v3';
function YouTubeConnection({ lang, importing, onSaving, onSaved }) {
  let words = ui(lang);
  let [n, d] = useState(null);
  let [c, u] = useState(true);
  let [h, p] = useState(0);
  let [m, g] = useState(false);
  let [v, b] = useState(false);
  let [j, x] = useState(null);
  let [y, w] = useState('');
  useEffect(() => {
    let t = true;
    u(true);
    w('');
    o(k)
      .then((e) => {
        if (!['environment', 'saved', 'none'].includes(e.source)) {
          throw Error('network');
        }
        if (t) {
          d(e.source);
        }
      })
      .catch((s) => {
        if (t) {
          w(z(s, lang));
        }
      })
      .finally(() => {
        if (t) {
          u(false);
        }
      });
    return () => {
      t = false;
    };
  }, [lang, h]);
  return (
    <section id="youtube-connection" className="studio-connection" aria-labelledby="youtube-connection-title">
      <h3 id="youtube-connection-title">{tr('YouTube-kapcsolat', 'YouTube connection')[lang]}</h3>
      {c ? (
        <p className="studio-help" role="status">
          {words.status.checkingConnection}
        </p>
      ) : (
        <>
          {n === 'environment' && <p className="studio-help">{l.environment_managed[lang]}</p>}
          {n === 'saved' && !m && (
            <div className="studio-key-state">
              <p className="studio-help">{tr('A kulcs ellenőrizve és beállítva.', 'A verified key is in place.')[lang]}</p>
              <button
                className="studio-text"
                type="button"
                onClick={() => {
                  g(true);
                  x(null);
                  w('');
                }}
              >
                {tr('Kulcs cseréje', 'Replace key')[lang]}
              </button>
            </div>
          )}
          {(n === 'none' || (n === 'saved' && m)) && (
            <form
              method="post"
              action={k}
              autoComplete="off"
              className="studio-key-form"
              onSubmit={async (i) => {
                i.preventDefault();
                if (v || importing) {
                  return;
                }
                let a = i.currentTarget;
                let r = a.elements.namedItem('apiKey');
                let n = r.value.trim();
                a.reset();
                w('');
                x(null);
                if (!n) {
                  w(tr('Írd be az API-kulcsot.', 'Enter the API key.')[lang]);
                  r.focus();
                  return;
                }
                b(true);
                onSaving(true);
                try {
                  let e = await o(k, 'POST', {
                    apiKey: n,
                  });
                  // A key that is saved while its first import has not finished ('pending') comes without counts: not a failure.
                  if (
                    e.saved !== true ||
                    !['updated', 'pending'].includes(e.sync) ||
                    (e.sync === 'updated' && (!Number.isInteger(e.videoCount) || !Number.isInteger(e.playlistCount)))
                  ) {
                    throw Error('network');
                  }
                  x({
                    saved: true,
                    sync: e.sync,
                    videoCount: e.videoCount,
                    playlistCount: e.playlistCount,
                  });
                  d('saved');
                  g(false);
                  onSaved();
                } catch (t) {
                  if (t instanceof Error && t.message === 'environment_managed') {
                    d('environment');
                    g(false);
                    w('');
                  } else {
                    w(z(t, lang));
                  }
                } finally {
                  b(false);
                  onSaving(false);
                }
              }}
            >
              <p className="studio-help">
                {
                  tr(
                    'A saját szervereden tárolt API-kulcs a nyilvános videók beolvasásához kell. A kapcsolathoz nincs szükség YouTube-jelszóra.',
                    'The API key is stored on your own server and used to read public videos. No YouTube password is needed.',
                  )[lang]
                }
              </p>
              <ol className="studio-key-steps">
                <li>
                  {
                    tr(
                      'A Google Cloud felső projektválasztójában válassz vagy hozz létre egy projektet. Nyisd meg a szolgáltatás oldalát, majd kattints az „Engedélyezés” (Enable) gombra.',
                      'In the project selector at the top of Google Cloud, choose or create a project. Open the API’s page and click “Enable”.',
                    )[lang]
                  }{' '}
                  <a
                    href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${YOUTUBE_API} ${words.a11y.opensInNewTab}`}
                  >
                    {YOUTUBE_API} ↗
                  </a>
                </li>
                <li>
                  {
                    tr(
                      'A „Hitelesítési adatok” (Credentials) oldalon válaszd a „Create credentials” → „API key” lehetőséget.',
                      'On the “Credentials” page, choose “Create credentials” → “API key”.',
                    )[lang]
                  }{' '}
                  <a
                    href="https://console.cloud.google.com/apis/credentials"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${tr('Hitelesítési adatok', 'Credentials')[lang]} ${words.a11y.opensInNewTab}`}
                  >
                    {tr('Hitelesítési adatok', 'Credentials')[lang]} ↗
                  </a>
                </li>
                <li>
                  {
                    tr(
                      'Az „API restrictions” alatt válaszd a „Restrict key” lehetőséget, jelöld ki a YouTube Data API v3-at, majd mentsd a beállítást. Illeszd be alább a kulcsot.',
                      'Under “API restrictions”, choose “Restrict key”, select YouTube Data API v3 and save. Paste the key below.',
                    )[lang]
                  }
                </li>
              </ol>
              <label>
                {tr('YouTube API-kulcs', 'YouTube API key')[lang]}
                <input
                  name="apiKey"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  disabled={v}
                  maxLength={256}
                  required={true}
                />
              </label>
              <div className="studio-actions">
                <button type="submit" className="gold-button" disabled={v || importing}>
                  {v
                    ? tr('Ellenőrzés és importálás…', 'Verifying and importing…')[lang]
                    : tr('Kulcs mentése és az importálás indítása', 'Save key and start import')[lang]}
                </button>
                {n === 'saved' && (
                  <button
                    type="button"
                    className="studio-text"
                    disabled={v}
                    onClick={() => {
                      g(false);
                      w('');
                    }}
                  >
                    {words.action.cancel}
                  </button>
                )}
              </div>
            </form>
          )}
          {j && (
            <p className="studio-notice" role="status">
              {j.sync === 'pending'
                ? say(
                    tr(
                      'A kulcs mentve, de az importálás most nem fejeződött be. A „{button}” gombbal újraindíthatod.',
                      'Your key has been saved, but the import did not finish. Choose “{button}” to try again.',
                    )[lang],
                    { button: words.action.syncNow },
                  )
                : say(
                    tr(
                      'A kulcs mentve, az importálás elkészült ({videos}, {playlists}).',
                      'Your key has been saved and the import is complete ({videos}, {playlists}).',
                    )[lang],
                    { videos: count(words.label.count.videos, j.videoCount), playlists: count(words.label.count.playlists, j.playlistCount) },
                  )}
            </p>
          )}
          {y && (
            <p role="alert" className="studio-error">
              {y}
            </p>
          )}
          {!n && (
            <button type="button" className="studio-text" onClick={() => p((e) => e + 1)}>
              {words.action.checkConnectionAgain}
            </button>
          )}
        </>
      )}
    </section>
  );
}
/** What a synchronisation answers when it is not an error (server/videos.js: syncNow). */
let C = (e) => ({
  updated: ui(e).status.syncDone,
  fresh: tr('A videótár naprakész.', 'The video library is up to date.')[e],
  busy: tr('Már fut egy szinkronizálás. Kicsit később frissítsd a listát.', 'A synchronisation is already running. Refresh the list in a moment.')[e],
  unconfigured: tr('A YouTube-kapcsolat még nincs beállítva.', 'The YouTube connection has not been set up yet.')[e],
});
let S = {
  short: tr('Shorts', 'Shorts'),
  video: tr('Videó', 'Video'),
  unknown: tr('Bizonytalan formátum', 'Unconfirmed format'),
};
function A(e, t) {
  return (!e.category && !t.category) || (e.format === 'unknown' && typeof t.short != 'boolean');
}
let P = (e) => e.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
/** A day, with the time if asked for, as the language writes it. YouTube gives a day as text, the server its own times as a number. */
function T(e, t, s = false) {
  let i = e ? new Date(e) : null;
  if (i && Number.isFinite(i.getTime())) {
    return new Intl.DateTimeFormat(LOCALE[t], {
      dateStyle: 'medium',
      ...(s
        ? {
            timeStyle: 'short',
          }
        : {}),
    }).format(i);
  } else {
    return '—';
  }
}
function VideoEditor({ video, initial, lang, onChange }) {
  let words = ui(lang);
  let [d, c] = useState({
    ...initial,
  });
  let [u, h] = useState(initial.order === undefined ? '' : String(initial.order));
  let [p, m] = useState(false);
  let [g, v] = useState('');
  let [b, j] = useState('');
  let x = videoCategories.find((t) => t.id === video.category);
  return (
    <section className="studio-editor" aria-label={tr('Kijelölt videó szerkesztése', 'Edit selected video')[lang]}>
      <p className="eyebrow">{tr('A videó beállításai', 'Video settings')[lang]}</p>
      <h3 className="studio-video-title">{video.title}</h3>
      <p className="studio-video-meta">
        {T(video.publishedAt, lang)} · {S[video.format][lang]} · {x?.label[lang] ?? words.label.studio.uncategorised}
      </p>
      {A(video, initial) && (
        <p className="studio-notice">
          {
            tr(
              'A YouTube adataiból nem derül ki biztosan a kategória vagy a formátum. Nézd meg a felvételt, és válaszd ki a megfelelőt.',
              'YouTube’s data does not make the category or format clear. Check the recording and choose the right one.',
            )[lang]
          }
        </p>
      )}
      <a
        className="studio-text"
        href={'https://www.youtube.com/watch?v=' + encodeURIComponent(video.id)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${words.media.youtube.watchOn} ${words.a11y.opensInNewTab}`}
      >
        {words.media.youtube.watchOn} ↗
      </a>
      {video.description && (
        <details className="studio-source">
          <summary>{words.label.studio.descriptionOnYouTube}</summary>
          <p>{video.description}</p>
        </details>
      )}
      <form
        onSubmit={(t) => {
          t.preventDefault();
          (async function () {
            m(true);
            v('');
            j('');
            let t = {
              ...d,
              order: u === '' ? undefined : Number(u),
            };
            try {
              await o('/api/admin/videos/' + encodeURIComponent(video.id), 'PATCH', {
                category: t.category ?? null,
                short: t.short ?? null,
                featured: !!t.featured,
                hidden: !!t.hidden,
                order: t.order ?? null,
              });
              onChange(t);
              j(words.status.changesSaved);
            } catch (e) {
              v(n(e, lang));
            } finally {
              m(false);
            }
          })();
        }}
      >
        <div className="studio-fields">
          <label>
            {tr('Kategória felülbírálása', 'Category override')[lang]}
            <select
              value={d.category ?? ''}
              onChange={(e) =>
                c((t) => ({
                  ...t,
                  category: e.target.value || undefined,
                }))
              }
            >
              <option value="">{tr('Automatikus kategória', 'Automatic category')[lang]}</option>
              {videoCategories.map((e) => (
                <option value={e.id} key={e.id}>
                  {e.label[lang]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr('Formátum felülbírálása', 'Format override')[lang]}
            <select
              value={typeof d.short == 'boolean' ? (d.short ? 'short' : 'video') : ''}
              onChange={(e) =>
                c((t) => ({
                  ...t,
                  short: e.target.value === '' ? undefined : e.target.value === 'short',
                }))
              }
            >
              <option value="">{tr('Automatikus felismerés', 'Automatic detection')[lang]}</option>
              <option value="video">{tr('Normál videó', 'Standard video')[lang]}</option>
              <option value="short">{S.short[lang]}</option>
            </select>
          </label>
        </div>
        <label>
          {words.label.studio.positionAmongFeatured}
          <input type="number" min={0} step={1} value={u} onChange={(e) => h(e.target.value)} />
        </label>
        <fieldset>
          <legend>{tr('Láthatóság', 'Visibility')[lang]}</legend>
          <label className="studio-checkbox">
            <input
              type="checkbox"
              checked={!!d.featured}
              onChange={(e) =>
                c((t) => ({
                  ...t,
                  featured: e.target.checked,
                }))
              }
            />
            {tr('Kiemelt videó', 'Featured video')[lang]}
          </label>
          <label className="studio-checkbox">
            <input
              type="checkbox"
              checked={!!d.hidden}
              onChange={(e) =>
                c((t) => ({
                  ...t,
                  hidden: e.target.checked,
                }))
              }
            />
            {tr('Elrejtés a nyilvános videótárból', 'Hide from the public video library')[lang]}
          </label>
        </fieldset>
        <button className="gold-button" disabled={p}>
          {words.action.saveChanges}
        </button>
        {b && (
          <p role="status" className="studio-notice">
            {b}
          </p>
        )}
        {g && (
          <p role="alert" className="studio-error">
            {g}
          </p>
        )}
      </form>
    </section>
  );
}
function VideoStudio({ lang }) {
  let words = ui(lang);
  let [t, s] = useState(null);
  let [l, d] = useState(true);
  let [c, u] = useState(false);
  let [h, p] = useState(false);
  let [m, g] = useState(0);
  let [v, b] = useState(null);
  let [j, x] = useState('');
  // What is searched for, which filters are on and which video is open: kept in the address, so they are still
  // there in the other language.
  let [y, k] = useAddress('q');
  let [f, z] = useAddress('filter', 'all');
  let [S, I] = useAddress('category');
  let [K, M] = useAddress('video');
  let [_, O] = useState(24);
  let [V, B] = useState(0);
  async function L() {
    d(true);
    x('');
    try {
      s(await o('/api/admin/videos'));
      B((e) => e + 1);
    } catch (t) {
      x(n(t, lang));
    } finally {
      d(false);
    }
  }
  useEffect(() => {
    L();
  }, [lang]);
  let R = (t?.videos || []).filter((e) => {
    let s = t?.overrides[e.id] || {};
    return (
      (!S || (s.category || e.category || 'other') === S) &&
      (f !== 'review' || !!A(e, s)) &&
      (f !== 'hidden' || !!s.hidden) &&
      (f !== 'featured' || !!s.featured) &&
      (f !== 'shorts' || !!(s.short ?? e.format === 'short')) &&
      P(e.title + ' ' + e.id).includes(P(y))
    );
  });
  let Y = R.find((e) => e.id === K) || R[0];
  return (
    <section aria-labelledby="video-admin-heading">
      <div className="studio-section-heading">
        <h2 className="section-title" id="video-admin-heading">
          {tr('Videók válogatása', 'Video curation')[lang]}
        </h2>
        <button className="studio-text" type="button" disabled={l || c} onClick={() => void L()}>
          {words.action.refreshList}
        </button>
      </div>
      <YouTubeConnection
        lang={lang}
        importing={c}
        onSaving={p}
        onSaved={() => {
          b(null);
          L();
        }}
        key={m}
      />
      <div className="studio-import">
        <div>
          <h3>{tr('YouTube-szinkronizálás', 'YouTube synchronisation')[lang]}</h3>
          <p className="studio-help">
            {tr('Utolsó sikeres szinkronizálás', 'Last successful synchronisation')[lang]}: {T(t?.updatedAt || null, lang, true)}
          </p>
          {t && (
            <p className="studio-help">
              {count(words.label.count.videos, t.videos.length)} · {count(words.label.count.playlists, t.playlists.length)}
            </p>
          )}
        </div>
        <button
          className="outline-button"
          type="button"
          disabled={c || l || h}
          onClick={() =>
            void (async function () {
              u(true);
              b(null);
              x('');
              try {
                let e = await o('/api/admin/sync', 'POST', {});
                b(e);
                if (e.status === 'updated' || e.status === 'fresh') {
                  g((e) => e + 1);
                }
                await L();
              } catch (t) {
                x(n(t, lang));
              } finally {
                u(false);
              }
            })()
          }
        >
          {c ? words.status.synchronising : words.action.syncNow}
        </button>
      </div>
      {v && (
        <p className="studio-notice" role="status">
          {C(lang)[v.status]}
        </p>
      )}
      {j && (
        <p className="studio-error" role="alert">
          {j}
        </p>
      )}
      <div className="studio-filter">
        <label>
          {tr('Keresés cím vagy videóazonosító alapján', 'Search by title or video ID')[lang]}
          <input
            type="search"
            value={y}
            onChange={(e) => {
              k(e.target.value);
              O(24);
            }}
          />
        </label>
        <label>
          {words.label.filter}
          <select
            value={f}
            onChange={(e) => {
              z(e.target.value);
              O(24);
            }}
          >
            {[
              ['all', tr('Minden videó', 'All videos')[lang]],
              ['review', words.status.needsReview],
              ['hidden', words.status.hidden],
              ['featured', words.status.featured],
              ['shorts', tr('Shorts', 'Shorts')[lang]],
            ].map(([t, s]) => (
              <option value={t} key={t}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          {words.label.category}
          <select
            value={S}
            onChange={(e) => {
              I(e.target.value);
              O(24);
            }}
          >
            <option value="">{words.label.option.allCategories}</option>
            {videoCategories.map((t) => (
              <option value={t.id} key={t.id}>
                {t.label[lang]}
              </option>
            ))}
          </select>
        </label>
        <span role="status">{count(words.label.count.results, R.length)}</span>
      </div>
      {l ? (
        <p className="studio-help" role="status">
          {words.status.loading}
        </p>
      ) : Y ? (
        <div className="studio-workspace">
          <div>
            <ol className="studio-collection studio-film-list">
              {R.slice(0, _).map((s) => {
                let a = t?.overrides[s.id] || {};
                return (
                  <li className={s.id === Y.id ? 'current' : ''} key={s.id}>
                    <button className="studio-select-photo" type="button" aria-pressed={s.id === Y.id} onClick={() => M(s.id)}>
                      <span>
                        <strong>{s.title}</strong>
                        <small>
                          {T(s.publishedAt, lang)}
                          {a.hidden ? ' · ' + words.status.hidden : ''}
                          {a.featured ? ' · ' + words.status.featured : ''}
                          {A(s, a) ? ' · ' + words.status.needsReview : ''}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {R.length > _ && (
              <button type="button" className="studio-text" onClick={() => O((e) => e + 24)}>
                {words.action.moreVideos} ↓
              </button>
            )}
          </div>
          <VideoEditor
            video={Y}
            initial={t?.overrides[Y.id] || {}}
            lang={lang}
            onChange={(e) =>
              s((t) =>
                t
                  ? {
                      ...t,
                      overrides: {
                        ...t.overrides,
                        [Y.id]: e,
                      },
                    }
                  : t,
              )
            }
            key={Y.id + '-' + V}
          />
        </div>
      ) : (
        <p className="studio-empty">{words.status.empty.nothingInView}</p>
      )}
    </section>
  );
}
/** The subject of a reply, in the language the sender wrote in: an enquiry is answered as an enquiry, an application as an application. */
const replySubject = (r) => {
  const words = ui(r.lang === 'en' ? 'en' : 'hu').label.studio;
  return say(r.kind === 'application' ? words.replySubjectApplication : words.replySubjectEnquiry, { reference: r.reference });
};
/** Contact messages and applications. Applications are answered with an invitation from the learning platform. */
function MessageStudio({ lang }) {
  const t = pick(lang);
  const words = ui(lang);
  const [rows, setRows] = useState(null);
  // Which ones are listed: kept in the address, so it is still the same list in the other language.
  const [view, setView] = useAddress('view', 'new');
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');
  // A list that did not arrive is not an empty list: the error stands alone, with a way to ask again.
  const load = () => {
    setError('');
    setFailed(false);
    return o('/api/admin/messages').then(setRows, (e) => {
      setFailed(true);
      setError(n(e, lang));
    });
  };
  useEffect(() => {
    load();
  }, []);
  const act = async (id, work) => {
    setBusy(id);
    setError('');
    try {
      setRows(await work());
    } catch (e) {
      setError(n(e, lang));
    } finally {
      setBusy('');
    }
  };
  const mark = (row, status) =>
    act(row.id, async () => {
      const now = await o(`/api/admin/messages/${row.id}`, 'PATCH', { status });
      return rows.map((r) => (r.id === now.id ? now : r));
    });
  const remove = (row) =>
    window.confirm(
      row.kind === 'application'
        ? t(`Végleg törlöd ${row.name} jelentkezését?`, `Permanently delete the application from ${row.name}?`)
        : t(`Végleg törlöd ${row.name} üzenetét?`, `Permanently delete the message from ${row.name}?`),
    ) &&
    act(row.id, async () => {
      await o(`/api/admin/messages/${row.id}`, 'DELETE');
      return rows.filter((r) => r.id !== row.id);
    });
  const fits = {
    new: (r) => r.status === 'new',
    application: (r) => r.kind === 'application',
    contact: (r) => r.kind === 'contact',
    all: () => true,
  };
  const names = {
    new: words.status.awaitingReply,
    application: t('Jelentkezések', 'Applications'),
    contact: words.nav.studio.messages,
    all: words.label.all,
  };
  const shown = rows?.filter(fits[view] ?? fits.new) ?? [];
  return (
    <section aria-labelledby="studio-messages">
      <div className="studio-section-heading">
        <h2 className="section-title" id="studio-messages">
          {t('Üzenetek és jelentkezések', 'Messages and applications')}
        </h2>
      </div>
      <p className="studio-text">
        {t(
          'Egy év után minden üzenet automatikusan törlődik. A jelentkezőt az IRZ tanári felületén tudod meghívni.',
          'Messages are deleted automatically after one year. You can invite an applicant from the teacher’s view in IRZ.',
        )}{' '}
        <a href={`/irz/?lang=${lang}`}>{words.nav.irz.open}</a>
      </p>
      <div className="studio-navigation" role="group" aria-label={words.label.filter}>
        {Object.entries(names).map(([k, name]) => (
          <button type="button" key={k} aria-pressed={k === view} onClick={() => setView(k)}>
            {name} ({rows?.filter(fits[k]).length ?? 0})
          </button>
        ))}
      </div>
      {error && (
        <p className="studio-error" role="alert">
          {error}
        </p>
      )}
      {failed ? (
        <button type="button" className="outline-button" onClick={load}>
          {words.action.tryAgain}
        </button>
      ) : !rows ? (
        <p className="studio-empty" role="status">
          {words.status.loading}
        </p>
      ) : !shown.length ? (
        <p className="studio-empty">{words.status.empty.nothingInView}</p>
      ) : (
        <ul className="studio-messages">
          {shown.map((r) => (
            <li key={r.id} aria-busy={busy === r.id}>
              <p className="studio-message-meta">
                {r.kind === 'application' ? t('Jelentkezés', 'Application') : r.topic[lang]} ·{' '}
                {new Date(r.at).toLocaleString(LOCALE[lang], { dateStyle: 'medium', timeStyle: 'short' })} · {r.reference} · {r.lang.toUpperCase()}
              </p>
              <h3>{r.name}</h3>
              <p>
                <a href={`mailto:${r.email}?subject=${encodeURIComponent(replySubject(r))}`}>{r.email}</a>
              </p>
              {r.kind === 'application' && (
                <p className="studio-message-meta">
                  {r.experience[lang]} · {r.organ[lang]}
                </p>
              )}
              {r.partner && <p className="studio-message-meta">{r.partner[lang]}</p>}
              <p className="studio-message-body">{r.message}</p>
              <div className="studio-actions">
                <span className={r.status === 'new' ? 'studio-private' : 'studio-approved'}>
                  {{ new: words.status.awaitingReply, invited: words.status.invited, closed: words.status.closed }[r.status]}
                </span>
                <button type="button" className="outline-button" disabled={!!busy} onClick={() => mark(r, r.status === 'new' ? 'closed' : 'new')}>
                  {r.status === 'new' ? words.action.markClosed : words.action.reopen}
                </button>
                <button type="button" className="studio-revoke" disabled={!!busy} onClick={() => remove(r)}>
                  {words.action.delete}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
const areas = { videos: 'video', repertoire: 'repertoire', messages: 'messages' };
/** What the areas themselves keep in the address (useAddress); it goes when another area is opened. */
const kept = ['photo', 'show', 'video', 'q', 'filter', 'category', 'work', 'awaiting', 'view'];
function Studio({ lang, initialArea }) {
  let words = ui(lang);
  let [s, l] = useState(initialArea);
  let [d, c] = useState(false);
  let [u, p] = useState('');
  function m(e) {
    if (e === s) {
      return;
    }
    l(e);
    let t = new URL(window.location.href);
    kept.forEach((e) => t.searchParams.delete(e));
    if (e === 'video') {
      t.searchParams.set('tab', 'videos');
    } else {
      if (e === 'repertoire' || e === 'messages') {
        t.searchParams.set('tab', e);
      } else {
        t.searchParams.delete('tab');
      }
      if (t.hash === '#youtube-connection') {
        t.hash = '';
      }
    }
    window.history.replaceState(window.history.state, '', t);
  }
  return (
    <section className="studio chapter-wrap">
      <div className="studio-mast">
        <div>
          <p className="eyebrow">{name(lang)}</p>
          <h1 className="chapter-title">{words.studio.title}</h1>
        </div>
        <button
          className="outline-button"
          type="button"
          disabled={d}
          onClick={async () => {
            c(true);
            p('');
            try {
              await o('/api/admin/session', 'DELETE', {});
              window.location.reload();
            } catch (t) {
              p(n(t, lang));
              c(false);
            }
          }}
        >
          {words.action.signOut}
        </button>
      </div>
      {u && (
        <p className="studio-error" role="alert">
          {u}
        </p>
      )}
      <div className="studio-navigation" role="group" aria-label={words.a11y.editingArea}>
        <button type="button" aria-pressed={s === 'photo'} onClick={() => m('photo')}>
          {words.nav.studio.photos}
        </button>
        <button type="button" aria-pressed={s === 'video'} onClick={() => m('video')}>
          {words.nav.videos}
        </button>
        <button type="button" aria-pressed={s === 'repertoire'} onClick={() => m('repertoire')}>
          {words.nav.studio.repertoire}
        </button>
        <button type="button" aria-pressed={s === 'messages'} onClick={() => m('messages')}>
          {words.nav.studio.messages}
        </button>
      </div>
      {s === 'messages' ? (
        <MessageStudio lang={lang} />
      ) : s === 'repertoire' ? (
        <RepertoireStudio lang={lang} />
      ) : s === 'photo' ? (
        <PhotoStudio lang={lang} />
      ) : (
        <VideoStudio lang={lang} />
      )}
    </section>
  );
}
function AdminPage({ lang }) {
  // Nothing yet while the session is being asked about; { failed: true } when no answer came.
  let [t, s] = useState(null);
  let [r, l] = useState('photo');
  let [i, a] = useState(false);
  function c() {
    s(null);
    o('/api/admin/session').then(s, () =>
      s({
        failed: true,
      }),
    );
  }
  useEffect(() => {
    let e = new URLSearchParams(location.search).get('tab');
    l(areas[e] ?? 'photo');
    try {
      if (sessionStorage.getItem(EXPIRED)) {
        sessionStorage.removeItem(EXPIRED);
        a(true);
      }
    } catch {}
    c();
  }, []);
  if (t?.authenticated) {
    return <Studio lang={lang} initialArea={r} />;
  } else {
    return <StudioLogin lang={lang} session={t} expired={i} onAgain={c} />;
  }
}

export default AdminPage;
