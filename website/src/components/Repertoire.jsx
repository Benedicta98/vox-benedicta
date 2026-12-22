'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import { Or, Yq } from '../lib/repertoire';
import { useRepertoire } from '../lib/publicData';

function RepertoireCatalogue({ lang, entries }) {
  let r = useRef('');
  useEffect(() => {
    let e = window.location.hash;
    if (!e.startsWith('#work-') || r.current === e) {
      return;
    }
    let a = document.getElementById(e.slice(1));
    if (a) {
      r.current = e;
      a.scrollIntoView();
    }
  }, [entries]);
  let s = lang === 'hu';
  let [l, h] = useState('');
  let [p, m] = useState('');
  let [g, j] = useState('');
  let v = Or(l).split(' ').filter(Boolean);
  let x = [...new Set(entries.map((a) => a.composer[lang]))].sort((a, r) => a.localeCompare(r, lang));
  let b = entries.filter(
    (a) =>
      (!p || a.composer[lang] === p) &&
      (!g || a.status === g) &&
      v.every((e) => Or([a.composer.hu, a.composer.en, a.title.hu, a.title.en].join(' ')).includes(e)),
  );
  return (
    <>
      <div className="rep-search">
        <label className="rep-searchbox">
          <span>{s ? 'Keresés a művek között' : 'Search works'}</span>
          <span>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={l}
              maxLength={200}
              onChange={(e) => h(e.target.value)}
              placeholder={s ? 'Cím, szerző vagy jegyzékszám' : 'Title, composer or catalogue number'}
            />
          </span>
        </label>
        <label>
          {s ? 'Zeneszerző' : 'Composer'}
          <select value={p} onChange={(e) => m(e.target.value)}>
            <option value="">{s ? 'Minden szerző' : 'All composers'}</option>
            {x.map((e) => (
              <option key={e}>{e}</option>
            ))}
          </select>
        </label>
        {entries.some((e) => e.status) && (
          <label>
            {s ? 'Státusz' : 'Status'}
            <select value={g} onChange={(e) => j(e.target.value)}>
              <option value="">{s ? 'Minden státusz' : 'All statuses'}</option>
              {Object.entries(Yq)
                .filter(([e]) => entries.some((a) => a.status === e))
                .map(([a, r]) => (
                  <option value={a} key={a}>
                    {r[lang]}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      <div className="rep-count">
        <p role="status">
          {b.length} {s ? 'mű' : b.length === 1 ? 'work' : 'works'}
        </p>
        {(l || p || g) && (
          <button
            type="button"
            className="ap-text-link"
            onClick={() => {
              h('');
              m('');
              j('');
            }}
          >
            {s ? 'Szűrők törlése' : 'Clear filters'}
          </button>
        )}
      </div>
      {b.length ? (
        <ul className="rep-works">
          {b.map((a) => (
            <li id={'work-' + a.id} key={a.id}>
              <span className="rep-composer">{a.composer[lang]}</span>
              <div>
                <h3>{a.title[lang]}</h3>
                {a.status && <p className="rep-stage">{Yq[a.status][lang]}</p>}
                {a.recordings.map((a) => (
                  <Link className="rep-recording" href={`/${lang}/videos?watch=${a.id}`} key={a.id}>
                    {a.title}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rep-none">
          {entries.length
            ? s
              ? 'Nincs a keresésnek megfelelő mű.'
              : 'No works match these filters.'
            : s
              ? 'Jelenleg nincs közzétett mű.'
              : 'No works are currently published.'}
        </p>
      )}
    </>
  );
}
function Repertoire({ lang }) {
  let a = useRepertoire()?.entries ?? [];
  return (
    <section id="repertoire" className="ap-section organ-repertoire" aria-labelledby="organ-repertoire-title">
      <p className="ap-overline">{lang === 'hu' ? 'Műjegyzék' : 'Catalogue of works'}</p>
      <h2 id="organ-repertoire-title">{lang === 'hu' ? 'Orgonarepertoár' : 'Organ repertoire'}</h2>
      <RepertoireCatalogue lang={lang} entries={a} />
    </section>
  );
}

export default Repertoire;
