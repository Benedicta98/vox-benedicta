'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import { Or, Yq } from '../lib/repertoire';
import { useRepertoireAnswer } from '../lib/publicData';
import { useAddress } from '../lib/keep';
import { count, say, ui } from '@/i18n';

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
  let s = ui(lang);
  // The filters live in the address (?repertoire=…&composer=…&status=…), so a link and the other language find them.
  let [l, h] = useAddress('repertoire');
  let [keptComposer, m] = useAddress('composer');
  let [keptStatus, j] = useAddress('status');
  let v = Or(l).split(' ').filter(Boolean);
  // A composer is written differently in the two languages: the address keeps the international form.
  let x = [...new Map(entries.map((a) => [a.composer.en, a.composer[lang]]))].sort((a, r) => a[1].localeCompare(r[1], lang));
  let y = Object.entries(Yq).filter(([e]) => entries.some((a) => a.status === e));
  // What the address asks for counts only while it is there among the works.
  let p = x.some(([e]) => e === keptComposer) ? keptComposer : '';
  let g = y.some(([e]) => e === keptStatus) ? keptStatus : '';
  let b = entries.filter(
    (a) =>
      (!p || a.composer.en === p) &&
      (!g || a.status === g) &&
      v.every((e) => Or([a.composer.hu, a.composer.en, a.title.hu, a.title.en].join(' ')).includes(e)),
  );
  return (
    <>
      <div className="rep-search">
        <label className="rep-searchbox">
          <span>{s.label.repertoire.searchWorks}</span>
          <span>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={l} maxLength={200} onChange={(e) => h(e.target.value)} placeholder={s.form.searchWorksPlaceholder} />
          </span>
        </label>
        <label>
          {s.label.composer}
          <select value={p} onChange={(e) => m(e.target.value)}>
            <option value="">{s.label.option.allComposers}</option>
            {x.map(([e, a]) => (
              <option value={e} key={e}>
                {a}
              </option>
            ))}
          </select>
        </label>
        {y.length > 0 && (
          <label>
            {s.label.status}
            <select value={g} onChange={(e) => j(e.target.value)}>
              <option value="">{s.label.option.allStatuses}</option>
              {y.map(([a, r]) => (
                <option value={a} key={a}>
                  {r[lang]}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="rep-count">
        <p role="status">{count(s.label.count.works, b.length)}</p>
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
            {s.action.clearFilters}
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
                  <Link
                    className="rep-recording"
                    href={`/${lang}/videos?watch=${a.id}`}
                    aria-label={say(s.a11y.recordingLink, { title: a.title })}
                    key={a.id}
                  >
                    {a.title}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rep-none">{entries.length ? s.status.empty.noWorksMatch : s.status.empty.noWorksPublished}</p>
      )}
    </>
  );
}
function Repertoire({ lang }) {
  // Undefined while the works are on their way, null when they did not come: neither means that nothing is published.
  let [a, again] = useRepertoireAnswer();
  let s = ui(lang);
  return (
    <section id="repertoire" className="ap-section organ-repertoire" aria-labelledby="organ-repertoire-title">
      <p className="ap-overline">{s.label.repertoire.works}</p>
      <h2 id="organ-repertoire-title">{s.label.repertoire.heading}</h2>
      {a ? (
        <RepertoireCatalogue lang={lang} entries={a.entries} />
      ) : (
        <div className="rep-count">
          <p role="status">{a === undefined ? s.status.loadingRepertoire : s.error.repertoireLoad}</p>
          {a === null && (
            <button type="button" className="ap-text-link" onClick={again}>
              {s.action.tryAgain}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default Repertoire;
