'use client';
import { useState } from 'react';
import Link from 'next/link';
import { tr } from '../lib/tr';

function ShareArticle({ lang, title }) {
  let [t, r] = useState('');
  let [l, c] = useState('');
  return (
    <div className="ed-share">
      <button
        type="button"
        className="lab-button"
        onClick={async function () {
          r('');
          c('');
          try {
            if (navigator.share) {
              await navigator.share({
                title: title,
                url: window.location.href,
              });
              return;
            }
            if (navigator.clipboard) {
              await navigator.clipboard.writeText(window.location.href);
              r(tr('Hivatkozás kimásolva.', 'Link copied.')[lang]);
              return;
            }
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') {
              return;
            }
          }
          c(window.location.href);
        }}
      >
        {tr('Megosztás', 'Share')[lang]} <span aria-hidden="true">↗</span>
      </button>
      <span role="status">{t}</span>
      {l && (
        <label>
          {tr('Másolható hivatkozás', 'Link to copy')[lang]}
          <input readOnly={true} value={l} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </div>
  );
}
let c = (e) =>
  e
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
function JournalLibrary({ lang, rows, topics }) {
  let [r, o] = useState('');
  let [h, u] = useState('all');
  let m = `/${lang}/philosophy`;
  let p = c(r);
  let j = rows.filter((e) => (h === 'all' || e.topic === h) && c([e.title, e.lead, e.type, e.searchText].join(' ')).includes(p));
  let x = [
    {
      key: 'all',
      text: tr('Mind', 'All')[lang],
    },
    ...topics,
    {
      key: 'cases',
      text: tr('Esettanulmányok', 'Case studies')[lang],
    },
  ];
  let b = rows.some((e) => e.format === 'topic');
  let y = b && rows.some((e) => e.format !== 'topic');
  let k = rows.some((e) => e.format === 'sample');
  let v = k && rows.some((e) => e.format !== 'sample');
  return (
    <section className="ed-library" aria-labelledby="journal-library">
      <div className="ed-library-heading">
        <div>
          <p className="eyebrow">{tr('Digitális folyóirat', 'Digital journal')[lang]}</p>
          <h2 id="journal-library" className="section-title">
            {tr('Olvasótér', 'Reading room')[lang]}
          </h2>
        </div>
        <form className="ed-search" role="search" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="journal-search">
            <span aria-hidden="true">⌕</span> <span className="ed-sr">{tr('Keresés az írásokban', 'Search the journal')[lang]}</span>
          </label>
          <input
            id="journal-search"
            type="search"
            value={r}
            onChange={(e) => o(e.target.value)}
            placeholder={tr('Keresés az írásokban', 'Search the journal')[lang]}
          />
        </form>
      </div>
      <div className="lab-switches ed-filters" role="group" aria-label={tr('Írások szűrése', 'Filter articles')[lang]}>
        {x.map((e) => (
          <button type="button" aria-pressed={h === e.key} onClick={() => u(e.key)} key={e.key}>
            {e.text}
          </button>
        ))}
      </div>
      <div className="ed-results-info">
        <span>
          {h === 'cases'
            ? tr('Első személyű tapasztalati beszámolók', 'First-person experiential accounts')[lang]
            : b
              ? tr(
                  'Rövid szerkesztőségi témaleírások, mindegyikhez egy kiinduló kérdéssel.',
                  'Short editorial topic briefs, each with a question to explore.',
                )[lang]
              : k
                ? tr('Az esszévázlatok szerkesztőségi mintaszövegek.', 'The essay sketches are editorial samples.')[lang]
                : ''}
        </span>
        <span role="status">
          {j.length} {tr('találat', j.length === 1 ? 'result' : 'results')[lang]}
        </span>
      </div>
      {j.length > 0 ? (
        <div>
          {j.map((s) => (
            <Link href={m + '/' + s.slug} className="ed-article-row" key={s.slug}>
              <div>
                <span className="ed-type">
                  {s.type}
                  {y && s.format === 'topic' && ' · ' + tr('Témaleírás', 'Topic brief')[lang]}
                  {v && s.format === 'sample' && ' · ' + tr('Mintaszöveg', 'Sample')[lang]}
                </span>
                <h3>{s.title}</h3>
                <p>{s.lead}</p>
              </div>
              <span className="ed-row-arrow" aria-hidden="true">
                ↗
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="ed-empty">
          <p>
            {h !== 'cases' || rows.some((e) => e.topic === 'cases')
              ? tr('Ehhez a kereséshez nincs találat.', 'No articles match this search.')[lang]
              : tr('Személyes esettanulmány még nem jelent meg.', 'No personal case study has been published yet.')[lang]}
          </p>
          <button
            className="lab-text-button"
            type="button"
            onClick={() => {
              u('all');
              o('');
            }}
          >
            {tr('Minden írás megjelenítése', 'Show all articles')[lang]} →
          </button>
        </div>
      )}
    </section>
  );
}

export { JournalLibrary };
export { ShareArticle };
