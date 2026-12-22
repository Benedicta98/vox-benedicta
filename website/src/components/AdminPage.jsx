'use client';
import { useEffect, useRef, useState } from 'react';
import { Or, Yq } from '../lib/repertoire';
import { videoCategories } from '../lib/videoCategories';
import { tr } from '../lib/tr';

let l = {
  unauthorized: tr('A jelszó hibás, vagy a munkamenet lejárt.', 'The password is incorrect or the session has expired.'),
  not_configured: tr('A szolgáltatás beállítása még hiányzik.', 'The service has not been configured.'),
  invalid: tr('Ellenőrizd a megadott mezőket.', 'Check the values in the form.'),
  approval_required: tr(
    'A jóváhagyáshoz mindkét nyelven képleírás és a két nyilatkozat szükséges.',
    'Approval requires both image descriptions and both publication confirmations.',
  ),
  rate_limit: tr('Túl sok kérés érkezett. Várj egy kicsit, majd próbáld újra.', 'Too many requests. Wait a little before trying again.'),
  too_large: tr('A kiválasztott fájl túl nagy.', 'The selected file is too large.'),
  invalid_image: tr('A szerver nem tudta feldolgozni ezt a képet.', 'The server could not process this image.'),
  conflict: tr(
    'A gyűjtemény közben megváltozott. Frissítsd a listát, majd rendezd újra.',
    'The collection changed. Refresh the list and try reordering again.',
  ),
  network: tr('A művelet nem sikerült. Próbáld újra.', 'The operation could not be completed. Please try again.'),
};
function n(e, t) {
  let s = e instanceof Error ? e.message : 'network';
  return (Object.hasOwn(l, s) ? l[s] : l.network)[t];
}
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
      window.location.reload();
    }
    throw Error(a.status !== 409 || (r.error && r.error !== 'stale_order') ? (typeof r.error == 'string' ? r.error : 'network') : 'conflict');
  }
  return r;
}
function StudioLogin({ lang, configured }) {
  let [s, l] = useState(false);
  let [c, u] = useState('');
  return (
    <section className="studio chapter-wrap studio-login">
      <p className="eyebrow">{tr('Kis Benedek · Szerkesztőség', 'Kis Benedek · Editorial')[lang]}</p>
      <h1 className="chapter-title">{tr('Privát médiakezelő', 'Private media studio')[lang]}</h1>
      {configured ? (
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
          <label>
            {tr('Adminisztrátori jelszó', 'Administrator password')[lang]}
            <input name="password" type="password" autoComplete="current-password" required={true} />
          </label>
          <button className="gold-button" disabled={s}>
            {s ? tr('Belépés…', 'Signing in…')[lang] : tr('Belépés', 'Sign in')[lang]}
          </button>
          {c && (
            <p role="alert" className="studio-error">
              {c}
            </p>
          )}
        </form>
      ) : (
        <p className="chapter-lead">{tr('A médiakezelő beállításra vár.', 'The media studio is awaiting configuration.')[lang]}</p>
      )}
    </section>
  );
}
let u = '/api/admin/repertoire';
function RepertoireStudio({ lang }) {
  let t = lang === 'hu';
  let [s, r] = useState(null);
  let [l, d] = useState(null);
  let [m, g] = useState(0);
  let [v, b] = useState('');
  let [j, x] = useState(false);
  let [y, k] = useState('');
  let [f, z] = useState('');
  useEffect(() => {
    let t = true;
    k('');
    o(u)
      .then((e) => {
        if (t) {
          r(e);
          d((t) => (t === null ? null : e.entries.some((e) => e.id === t) ? t : null));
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
        {t ? 'Orgonarepertoár' : 'Organ repertoire'}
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
          {t ? 'Mű keresése' : 'Find a work'}
          <input type="search" value={v} onChange={(e) => b(e.target.value)} />
        </label>
        <label className="studio-checkbox">
          <input type="checkbox" checked={j} onChange={(e) => x(e.target.checked)} />
          {t ? 'Státuszellenőrzésre vár' : 'Awaiting status review'}
        </label>
        <button className="outline-button" type="button" onClick={() => void (z(''), d(null))}>
          {t ? 'Új mű' : 'New work'}
        </button>
        <button className="outline-button" type="button" onClick={() => g((e) => e + 1)}>
          {t ? 'Lista frissítése' : 'Refresh list'}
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
                    {s.composer[lang]} · {s.status ? Yq[s.status][lang] : t ? 'Státusz megerősítésre vár' : 'Status awaiting confirmation'}
                    {!s.published && (t ? ' · Rejtett' : ' · Hidden')}
                  </small>
                </button>
              </li>
            ))}
            {w.length === 0 && <li className="rep-summary">{t ? 'Nincs találat.' : 'No matching works.'}</li>}
          </ul>
          <WorkEditor
            lang={lang}
            data={s}
            work={N}
            onSaved={(e) => {
              d(e);
              z(t ? 'Változtatások mentve.' : 'Changes saved.');
              g((e) => e + 1);
            }}
            key={`${N?.id ?? 'new'}:${N?.revision ?? 0}:${m}`}
          />
        </div>
      ) : (
        <p className="rep-summary" role="status">
          {y ? '' : t ? 'Repertoár betöltése…' : 'Loading repertoire…'}
        </p>
      )}
    </section>
  );
}
function WorkEditor({ work, data, lang, onSaved }) {
  let l = lang === 'hu';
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
  function VideoStudio(e) {
    z(true);
    k((t) => (t.includes(e) ? t.filter((t) => t !== e) : [...t, e]));
  }
  let I = data.videos.filter((t) => work?.suggestedIds.includes(t.id));
  let K = data.videos.filter((e) => y.includes(e.id));
  let M = N.trim() ? data.videos.filter((e) => !y.includes(e.id) && !I.some((t) => t.id === e.id) && Or(e.title + ' ' + e.id).includes(Or(N))) : [];
  return (
    <div className="studio-editor">
      <h3>{work ? work.title[lang] : l ? 'Új mű felvétele' : 'Add a work'}</h3>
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
              e instanceof Error && e.message === 'recording_unavailable'
                ? l
                  ? 'A videólista megváltozott. Frissítsd a listát.'
                  : 'Video availability changed. Refresh the list.'
                : e instanceof Error && e.message === 'conflict'
                  ? l
                    ? 'A mű közben megváltozott. Frissítsd a listát szerkesztés előtt.'
                    : 'This work has changed. Refresh the list before editing.'
                  : n(e, lang),
            );
          } finally {
            P(false);
          }
        }}
      >
        <fieldset className="studio-fields">
          <legend>{l ? 'Szerző és cím' : 'Composer and title'}</legend>
          {['hu', 'en'].map((e) => (
            <div key={e}>
              <label>
                {e === 'hu' ? (l ? 'Szerző magyarul' : 'Composer in Hungarian') : l ? 'Szerző angolul' : 'Composer in English'}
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
                {e === 'hu' ? (l ? 'Műcím magyarul' : 'Title in Hungarian') : l ? 'Műcím angolul' : 'Title in English'}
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
          {l ? 'Megerősített státusz' : 'Confirmed status'}
          <select value={v} onChange={(e) => b(e.target.value)}>
            <option value="">{l ? 'Megerősítésre vár · nyilvánosan nincs jelölve' : 'Awaiting confirmation · unpublished status'}</option>
            {Object.entries(Yq).map(([e, t]) => (
              <option value={e} key={e}>
                {t[lang]}
              </option>
            ))}
          </select>
        </label>
        <label className="studio-checkbox">
          <input type="checkbox" checked={j} onChange={(e) => x(e.target.checked)} />
          {l ? 'Megjelenhet a nyilvános repertoárban' : 'Publish in the repertoire catalogue'}
        </label>
        <fieldset className="studio-checks">
          <legend>{l ? 'A műhöz kapcsolt felvételek' : 'Linked recordings'}</legend>
          {K.map((e) => (
            <label className="studio-checkbox" key={e.id}>
              <input type="checkbox" checked={true} onChange={() => F(e.id)} />
              {e.title}
            </label>
          ))}
          {I.filter((e) => !y.includes(e.id)).map((e) => (
            <label className="studio-checkbox" key={e.id}>
              <input type="checkbox" checked={false} onChange={() => F(e.id)} />
              {l ? 'Egyezési javaslat' : 'Suggested match'} · {e.title}
            </label>
          ))}
          {data.videos.length > 0 ? (
            <>
              <label>
                {l ? 'Keresés a csatorna nyilvános videói között' : 'Search public channel recordings'}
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
              {l
                ? 'A csatorna videóarchívumában jelenleg nincs kapcsolható nyilvános felvétel.'
                : 'There are currently no public channel recordings available to link.'}
            </p>
          )}
          {!!work?.unavailable && !f && (
            <p className="rep-summary">
              {l ? 'Jelenleg elérhetetlen korábbi hivatkozások' : 'Previously linked recordings currently unavailable'} · {work.unavailable}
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
              {l ? 'Minden videókapcsolat törlése' : 'Clear all recording links'}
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
            {l ? 'Mű mentése' : 'Save work'}
          </button>
          {work && !T && (
            <button className="outline-button" type="button" onClick={() => E(true)} disabled={A}>
              {l ? 'Mű törlése' : 'Delete work'}
            </button>
          )}
        </div>
        {T && (
          <div className="rep-confirm">
            <p>
              {l
                ? 'Törlöd a művet és a hozzá kapcsolt felvételek hivatkozásait a katalógusból?'
                : 'Remove this work and its recording links from the catalogue?'}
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
                      S(n(e, lang));
                    } finally {
                      P(false);
                    }
                  }
                }}
              >
                {l ? 'Törlés megerősítése' : 'Confirm removal'}
              </button>
              <button type="button" className="outline-button" disabled={A} onClick={() => E(false)}>
                {l ? 'Mégse' : 'Cancel'}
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
let v = {
  portrait: tr('Portré', 'Portrait'),
  concert: tr('Koncert', 'Concert'),
  studio: tr('Stúdió', 'Studio'),
  instrument: tr('Hangszerrészletek', 'Instrument details'),
  architecture: tr('Terek és hangszerek', 'Spaces and instruments'),
  backstage: tr('Színfalak mögött', 'Backstage'),
  press: tr('Sajtó', 'Press'),
  other: tr('Egyéb', 'Other'),
};
let b = {
  home: tr('Nyitóoldal', 'Homepage'),
  about: tr('Bemutatkozás', 'About'),
  music: tr('Zene', 'Music'),
  timeline: tr('Idővonal', 'Timeline'),
  press: tr('Sajtócsomag', 'Press kit'),
  gallery: tr('Galéria', 'Gallery'),
};
function j(e, t) {
  return e.caption[t] || e.alt[t] || tr('Fotó', 'Photo')[t] + ' ' + e.id.slice(0, 8);
}
function PhotoEditor({ photo, lang, onChange }) {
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
        i
          ? tr('A jóváhagyott beállítások mentve.', 'Approved settings saved.')[lang]
          : tr('A kép privát. A módosítások mentve.', 'The photo is private. Changes saved.')[lang],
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
        <h3>{tr('Képszerkesztő', 'Photo editor')[lang]}</h3>
        <span className={photo.approved ? 'studio-approved' : 'studio-private'}>
          {photo.approved ? tr('Jóváhagyva', 'Approved')[lang] : tr('Privát előnézet', 'Private preview')[lang]}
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
      <p className="studio-image-meta">
        {photo.width} × {photo.height} px
      </p>
      <form
        onSubmit={(t) => {
          t.preventDefault();
          w(photo.approved);
        }}
      >
        <div className="studio-fields">
          {['hu', 'en'].map((e) => (
            <fieldset key={e}>
              <legend>{e === 'hu' ? tr('Magyar szöveg', 'Hungarian text')[lang] : tr('Angol szöveg', 'English text')[lang]}</legend>
              <label>
                {tr('Képaláírás', 'Caption')[lang]} ({e.toUpperCase()})
                <input
                  maxLength={1500}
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
                {tr('Alternatív képleírás', 'Alt description')[lang]} ({e.toUpperCase()})
                <textarea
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
            {tr('Fotókategória', 'Photo category')[lang]}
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
                  {v[e][lang]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr('Galéria neve', 'Gallery name')[lang]}
            <input
              maxLength={120}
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
          {tr('Fotós / képkredit', 'Photographer / credit')[lang]}
          <input
            maxLength={300}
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
          <legend>{tr('Megjelenési helyek', 'Display locations')[lang]}</legend>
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
                {b[e][lang]}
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
                'A jóváhagyáshoz tekintsd meg a képet, töltsd ki mindkét képleírást, válassz megjelenési helyet és jelöld be a két nyilatkozatot.',
                'To approve, review the photo, fill in both alt descriptions, choose a display location and confirm both statements.',
              )[lang]
            }
          </p>
        </fieldset>
        <div className="studio-actions">
          <button className="outline-button" type="submit" disabled={h || (photo.approved && !N)}>
            {photo.approved ? tr('Módosítások mentése', 'Save changes')[lang] : tr('Privát mentés', 'Save privately')[lang]}
          </button>
          {photo.approved ? (
            <button type="button" className="studio-revoke" disabled={h} onClick={() => void w(false, true)}>
              {tr('Jóváhagyás visszavonása', 'Revoke approval')[lang]}
            </button>
          ) : (
            <button type="button" className="gold-button" disabled={h || !N} onClick={() => void w(true)}>
              {tr('Kép jóváhagyása', 'Approve photo')[lang]}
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
  let [t, s] = useState([]);
  let [l, d] = useState('');
  let [c, u] = useState('all');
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
      d((t) => (e.photos.some((e) => e.id === t) ? t : e.photos[0]?.id || ''));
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
          {tr('Fotók kurálása', 'Photo curation')[lang]}
        </h2>
        <button type="button" className="studio-text" disabled={h || m} onClick={() => void C()}>
          {tr('Lista frissítése', 'Refresh list')[lang]}
        </button>
      </div>
      <div className="studio-import">
        <div>
          <h3>{tr('Képek feltöltése', 'Upload photos')[lang]}</h3>
          <p className="studio-help">
            {
              tr(
                'A JPG, PNG és állókép WebP fájlok privát előnézetbe kerülnek. Legfeljebb 20 MiB és 40 megapixel képenként.',
                'JPG, PNG and still WebP uploads start as private previews. Up to 20 MiB and 40 megapixels per image.',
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
                    f(tr('Privát előnézetbe feltöltött képek', 'Photos uploaded for private review')[lang] + ': ' + i);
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
            <option value="all">{tr('Minden kép', 'All photos')[lang]}</option>
            <option value="pending">{tr('Privát képek', 'Private photos')[lang]}</option>
            <option value="approved">{tr('Jóváhagyott képek', 'Approved photos')[lang]}</option>
          </select>
        </label>
        <span>
          {S.length} {tr('kép', S.length === 1 ? 'photo' : 'photos')[lang]}
        </span>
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
          {tr('Betöltés…', 'Loading…')[lang]}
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
                    <small>{t.approved ? tr('Jóváhagyva', 'Approved')[lang] : tr('Privát', 'Private')[lang]}</small>
                  </span>
                </button>
                <div className="studio-order">
                  <button
                    type="button"
                    disabled={h || s === 0}
                    aria-label={tr('Előrébb', 'Move earlier')[lang] + ' · ' + j(t, lang)}
                    onClick={() => void P(t.id, S[s - 1].id)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={h || s === S.length - 1}
                    aria-label={tr('Hátrébb', 'Move later')[lang] + ' · ' + j(t, lang)}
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
        <p className="studio-empty">{tr('Ebben a nézetben még nincs fotó.', 'No photos in this view yet.')[lang]}</p>
      )}
    </section>
  );
}
let k = '/api/admin/youtube/connection';
let f = {
  invalid_key: tr('Ellenőrizd a bemásolt API-kulcsot, majd add meg újra.', 'Check the copied API key and enter it again.'),
  youtube_key_rejected: tr(
    'A Google elutasította ezt a kulcsot. Ellenőrizd a projektben a YouTube Data API v3 engedélyezését és a kulcs korlátozásait.',
    'Google rejected the key. Check that YouTube Data API v3 is enabled in the project and review the key restrictions.',
  ),
  youtube_channel_mismatch: tr(
    'A csatorna azonosítója eltér a beállított csatornától. Ellenőrizd a szerver csatornabeállítását.',
    'The channel identity differs from the configured channel. Check the channel setting on the server.',
  ),
  youtube_quota: tr(
    'A projekt YouTube-kvótája elfogyott. A kvóta megújulása után próbáld újra.',
    "The project's YouTube quota has been reached. Try again after the quota resets.",
  ),
  youtube_unavailable: tr(
    'A YouTube-ellenőrzés most nem elérhető. Próbáld újra később.',
    'YouTube verification is currently unavailable. Try again later.',
  ),
  environment_managed: tr('A kulcsot a szerver környezeti beállítása kezeli.', 'The key is managed in the server configuration.'),
  sync_busy: tr('Egy import már folyamatban van. A befejezése után próbáld újra.', 'An import is already running. Try again when it finishes.'),
};
function z(e, t) {
  let s = e instanceof Error ? e.message : '';
  if (Object.hasOwn(f, s)) {
    return f[s][t];
  } else {
    return n(e, t);
  }
}
function YouTubeConnection({ lang, importing, onSaving, onSaved }) {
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
          {tr('Kapcsolat ellenőrzése…', 'Checking connection…')[lang]}
        </p>
      ) : (
        <>
          {n === 'environment' && <p className="studio-help">{f.environment_managed[lang]}</p>}
          {n === 'saved' && !m && (
            <div className="studio-key-state">
              <p className="studio-help">{tr('Ellenőrzött kulcs beállítva.', 'Verified key configured.')[lang]}</p>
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
                  w(f.invalid_key[lang]);
                  r.focus();
                  return;
                }
                b(true);
                onSaving(true);
                try {
                  let e = await o(k, 'POST', {
                    apiKey: n,
                  });
                  if (
                    e.saved !== true ||
                    !['updated', 'pending'].includes(e.sync) ||
                    !Number.isInteger(e.videoCount) ||
                    !Number.isInteger(e.playlistCount)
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
                      'A Google Cloud felső projektválasztójában válassz vagy hozz létre egy projektet. Nyisd meg a szolgáltatást, majd kattints az Engedélyezés (Enable) gombra.',
                      'Choose or create a project in the Google Cloud project selector. Open the API and click Enable.',
                    )[lang]
                  }{' '}
                  <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener noreferrer">
                    YouTube Data API v3 ↗
                  </a>
                </li>
                <li>
                  {
                    tr(
                      'A Hitelesítési adatok oldalon válaszd a Create credentials → API key lehetőséget.',
                      'On the Credentials page, choose Create credentials → API key.',
                    )[lang]
                  }{' '}
                  <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">
                    {tr('Hitelesítési adatok', 'Credentials')[lang]} ↗
                  </a>
                </li>
                <li>
                  {
                    tr(
                      'Az API restrictions alatt válaszd a Restrict key lehetőséget, engedélyezd a YouTube Data API v3-at, majd mentsd a beállítást. Másold ide a kulcsot.',
                      'Under API restrictions, choose Restrict key, select YouTube Data API v3 and save. Paste the key below.',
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
                    ? tr('Ellenőrzés és import…', 'Verifying and importing…')[lang]
                    : tr('Kulcs mentése és import indítása', 'Save key and start import')[lang]}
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
                    {tr('Mégse', 'Cancel')[lang]}
                  </button>
                )}
              </div>
            </form>
          )}
          {j && (
            <p className="studio-notice" role="status">
              {j.sync === 'pending'
                ? tr(
                    'A kulcsot mentettük. Az import most nem fejeződött be. A Szinkronizálás most gombbal újraindíthatod.',
                    'Your key was saved. The import could not finish. Choose Sync now to retry.',
                  )[lang]
                : lang === 'hu'
                  ? `Kulcs mentve. Az import elk\xe9sz\xfclt (${j.videoCount} vide\xf3, ${j.playlistCount} lej\xe1tsz\xe1si lista).`
                  : `Key saved. Import complete (${j.videoCount} ${j.videoCount === 1 ? 'video' : 'videos'}, ${j.playlistCount} ${j.playlistCount === 1 ? 'playlist' : 'playlists'}).`}
            </p>
          )}
          {y && (
            <p role="alert" className="studio-error">
              {y}
            </p>
          )}
          {!n && (
            <button type="button" className="studio-text" onClick={() => p((e) => e + 1)}>
              {tr('Kapcsolat újbóli ellenőrzése', 'Check connection again')[lang]}
            </button>
          )}
        </>
      )}
    </section>
  );
}
let C = {
  updated: tr('A szinkronizálás elkészült.', 'Synchronisation complete.'),
  fresh: tr('Az archívum naprakész.', 'The archive is up to date.'),
  busy: tr('Egy szinkronizálás már fut. Később frissítsd a listát.', 'A sync is already running. Refresh the list shortly.'),
  unconfigured: tr('A YouTube-kapcsolat beállításra vár.', 'The YouTube connection is awaiting configuration.'),
};
let S = {
  short: tr('Shorts', 'Shorts'),
  video: tr('Videó', 'Video'),
  unknown: tr('Bizonytalan formátum', 'Unconfirmed format'),
};
function A(e, t) {
  return (!e.category && !t.category) || (e.format === 'unknown' && typeof t.short != 'boolean');
}
let P = (e) => e.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
function T(e, t, s = false) {
  if (e && Number.isFinite(Date.parse(e))) {
    return new Intl.DateTimeFormat(t === 'hu' ? 'hu-HU' : 'en-GB', {
      dateStyle: 'medium',
      ...(s
        ? {
            timeStyle: 'short',
          }
        : {}),
    }).format(new Date(e));
  } else {
    return '—';
  }
}
function VideoEditor({ video, initial, lang, onChange }) {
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
      <p className="eyebrow">{tr('Videó szerkesztése', 'Video editor')[lang]}</p>
      <h3 className="studio-video-title">{video.title}</h3>
      <p className="studio-video-meta">
        {T(video.publishedAt, lang)} · {S[video.format][lang]} · {x?.label[lang] ?? tr('Besorolás nélkül', 'Unclassified')[lang]}
      </p>
      {A(video, initial) && (
        <p className="studio-notice">
          {
            tr(
              'A forrás alapján a besorolás vagy a formátum bizonytalan. Ellenőrizd a felvételt, majd válaszd ki a megfelelő értéket.',
              'The source leaves the category or format uncertain. Review the recording and select the appropriate value.',
            )[lang]
          }
        </p>
      )}
      <a className="studio-text" href={'https://www.youtube.com/watch?v=' + encodeURIComponent(video.id)} target="_blank" rel="noopener noreferrer">
        {tr('Megtekintés a YouTube-on', 'View on YouTube')[lang]} ↗
      </a>
      {video.description && (
        <details className="studio-source">
          <summary>{tr('Forrásleírás', 'Source description')[lang]}</summary>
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
              j(tr('A videóbeállítások mentve.', 'Video settings saved.')[lang]);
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
              <option value="">{tr('Automatikus besorolás', 'Automatic classification')[lang]}</option>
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
              <option value="short">Shorts</option>
            </select>
          </label>
        </div>
        <label>
          {tr('Kiemelési sorrend', 'Featured order')[lang]}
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
            {tr('Elrejtés a nyilvános videótárból', 'Hide from public video library')[lang]}
          </label>
        </fieldset>
        <button className="gold-button" disabled={p}>
          {tr('Videóbeállítások mentése', 'Save video settings')[lang]}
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
  let [t, s] = useState(null);
  let [l, d] = useState(true);
  let [c, u] = useState(false);
  let [h, p] = useState(false);
  let [m, g] = useState(0);
  let [v, b] = useState(null);
  let [j, x] = useState('');
  let [y, k] = useState('');
  let [f, z] = useState('all');
  let [S, I] = useState('');
  let [K, M] = useState('');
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
          {tr('Videók kurálása', 'Video curation')[lang]}
        </h2>
        <button className="studio-text" type="button" disabled={l || c} onClick={() => void L()}>
          {tr('Lista frissítése', 'Refresh list')[lang]}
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
            {tr('Utolsó sikeres frissítés', 'Last successful update')[lang]} · {T(t?.updatedAt || null, lang, true)}
          </p>
          {t && (
            <p className="studio-help">
              {t.videos.length} {tr('videó', 'videos')[lang]} · {t.playlists.length} {tr('lejátszási lista', 'playlists')[lang]}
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
          {c ? tr('Szinkronizálás…', 'Synchronising…')[lang] : tr('Szinkronizálás most', 'Sync now')[lang]}
        </button>
      </div>
      {v && (
        <p className="studio-notice" role="status">
          {C[v.status][lang]}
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
          {tr('Videószűrő', 'Video filter')[lang]}
          <select
            value={f}
            onChange={(e) => {
              z(e.target.value);
              O(24);
            }}
          >
            {[
              ['all', tr('Minden videó', 'All videos')],
              ['review', tr('Ellenőrzésre vár', 'Needs review')],
              ['hidden', tr('Elrejtve', 'Hidden')],
              ['featured', tr('Kiemelt', 'Featured')],
              ['shorts', tr('Shorts', 'Shorts')],
            ].map(([t, s]) => (
              <option value={String(t)} key={String(t)}>
                {typeof s == 'string' ? s : s[lang]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr('Kategóriaszűrő', 'Category filter')[lang]}
          <select
            value={S}
            onChange={(e) => {
              I(e.target.value);
              O(24);
            }}
          >
            <option value="">{tr('Minden kategória', 'All categories')[lang]}</option>
            {videoCategories.map((t) => (
              <option value={t.id} key={t.id}>
                {t.label[lang]}
              </option>
            ))}
          </select>
        </label>
        <span role="status">
          {R.length} {tr('találat', R.length === 1 ? 'result' : 'results')[lang]}
        </span>
      </div>
      {l ? (
        <p className="studio-help" role="status">
          {tr('Betöltés…', 'Loading…')[lang]}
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
                          {a.hidden ? ' · ' + tr('Elrejtve', 'Hidden')[lang] : ''}
                          {a.featured ? ' · ' + tr('Kiemelt', 'Featured')[lang] : ''}
                          {A(s, a) ? ' · ' + tr('Ellenőrzésre vár', 'Needs review')[lang] : ''}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {R.length > _ && (
              <button type="button" className="studio-text" onClick={() => O((e) => e + 24)}>
                {tr('További videók', 'More videos')[lang]} ↓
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
        <p className="studio-empty">{tr('Ebben a nézetben nincs videó.', 'No videos in this view.')[lang]}</p>
      )}
    </section>
  );
}
/** Contact messages and applications. Applications are answered with an invitation from the learning platform. */
function MessageStudio({ lang }) {
  const t = (hu, en) => (lang === 'hu' ? hu : en);
  const [rows, setRows] = useState(null);
  const [view, setView] = useState('new');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const load = () =>
    o('/api/admin/messages').then(setRows, (e) => {
      setRows([]);
      setError(n(e, lang));
    });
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
    window.confirm(t(`Végleg törlöd ${row.name} üzenetét?`, `Delete the message from ${row.name} for good?`)) &&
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
    new: t('Válaszra vár', 'Waiting'),
    application: t('Jelentkezések', 'Applications'),
    contact: t('Üzenetek', 'Messages'),
    all: t('Mind', 'All'),
  };
  const shown = rows?.filter(fits[view]) ?? [];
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
          'Every message is deleted automatically after one year. You can invite an applicant from the teacher’s side of IRZ.',
        )}{' '}
        <a href={`/irz/?lang=${lang}`}>{t('IRZ megnyitása', 'Open IRZ')}</a>
      </p>
      <div className="studio-navigation" role="group" aria-label={t('Szűrés', 'Filter')}>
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
      {!rows ? (
        <p className="studio-empty">{t('Betöltés…', 'Loading…')}</p>
      ) : !shown.length ? (
        <p className="studio-empty">{t('Itt most nincs üzenet.', 'There are no messages here.')}</p>
      ) : (
        <ul className="studio-messages">
          {shown.map((r) => (
            <li key={r.id} aria-busy={busy === r.id}>
              <p className="studio-message-meta">
                {r.kind === 'application' ? t('Jelentkezés', 'Application') : r.topic[lang]} ·{' '}
                {new Date(r.at).toLocaleString(lang === 'hu' ? 'hu-HU' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {r.reference} ·{' '}
                {r.lang.toUpperCase()}
              </p>
              <h3>{r.name}</h3>
              <p>
                <a
                  href={`mailto:${r.email}?subject=${encodeURIComponent(`${r.lang === 'hu' ? 'Válasz a megkeresésedre' : 'Reply to your enquiry'} · ${r.reference}`)}`}
                >
                  {r.email}
                </a>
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
                  {{ new: t('Válaszra vár', 'Waiting'), invited: t('Meghívva', 'Invited'), closed: t('Lezárva', 'Closed') }[r.status]}
                </span>
                <button type="button" className="outline-button" disabled={!!busy} onClick={() => mark(r, r.status === 'new' ? 'closed' : 'new')}>
                  {r.status === 'new' ? t('Lezárom', 'Close') : t('Újranyitom', 'Reopen')}
                </button>
                <button type="button" className="studio-revoke" disabled={!!busy} onClick={() => remove(r)}>
                  {t('Törlés', 'Delete')}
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
function Studio({ lang, initialArea }) {
  let [s, l] = useState(initialArea);
  let [d, c] = useState(false);
  let [u, p] = useState('');
  function m(e) {
    l(e);
    let t = new URL(window.location.href);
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
          <p className="eyebrow">{tr('Privát szerkesztőség', 'Private editorial workspace')[lang]}</p>
          <h1 className="chapter-title">{tr('Médiakezelő', 'Media studio')[lang]}</h1>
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
          {tr('Kilépés', 'Sign out')[lang]}
        </button>
      </div>
      {u && (
        <p className="studio-error" role="alert">
          {u}
        </p>
      )}
      <div className="studio-navigation" role="group" aria-label={tr('Szerkesztési terület', 'Editing area')[lang]}>
        <button type="button" aria-pressed={s === 'photo'} onClick={() => m('photo')}>
          {tr('Fotótár', 'Photo library')[lang]}
        </button>
        <button type="button" aria-pressed={s === 'video'} onClick={() => m('video')}>
          {tr('Videótár', 'Video library')[lang]}
        </button>
        <button type="button" aria-pressed={s === 'repertoire'} onClick={() => m('repertoire')}>
          {tr('Repertoár', 'Repertoire')[lang]}
        </button>
        <button type="button" aria-pressed={s === 'messages'} onClick={() => m('messages')}>
          {tr('Üzenetek', 'Messages')[lang]}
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
  let [t, s] = useState(null);
  let [r, l] = useState('photo');
  useEffect(() => {
    let e = new URLSearchParams(location.search).get('tab');
    l(areas[e] ?? 'photo');
    o('/api/admin/session').then(s, () =>
      s({
        configured: false,
        authenticated: false,
      }),
    );
  }, []);
  if (t?.authenticated) {
    return <Studio lang={lang} initialArea={r} />;
  } else {
    return <StudioLogin lang={lang} configured={t?.configured ?? false} />;
  }
}

export default AdminPage;
