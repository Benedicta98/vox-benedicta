'use client';
import { useState } from 'react';
import Link from 'next/link';
import { count, tr, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';

function ShareArticle({ lang, title }) {
  const w = ui(lang);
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
              r(w.status.linkCopied);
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
        {w.action.share} <span aria-hidden="true">↗</span>
      </button>
      <span role="status">{t}</span>
      {l && (
        <label>
          {w.label.journal.linkToCopy}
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
  const w = ui(lang);
  // What is searched for and which topic is chosen live in the address (?q=…&topic=…): a reload, a link and the other language find them again.
  let [r, o] = useAddress('q', '');
  let [f, u] = useAddress('topic', 'all');
  let m = `/${lang}/philosophy`;
  let p = c(r);
  let x = [
    {
      key: 'all',
      text: w.label.all,
    },
    ...topics,
    {
      key: 'cases',
      text: w.label.journal.caseStudies,
    },
  ];
  // An address may name a topic that does not exist: then everything is shown.
  let h = x.some((e) => e.key === f) ? f : 'all';
  let j = rows.filter((e) => (h === 'all' || e.topic === h) && c([e.title, e.lead, e.type, e.searchText].join(' ')).includes(p));
  let b = rows.some((e) => e.format === 'topic');
  let y = b && rows.some((e) => e.format !== 'topic');
  let k = rows.some((e) => e.format === 'sample');
  let v = k && rows.some((e) => e.format !== 'sample');
  return (
    <section className="ed-library" aria-labelledby="journal-library">
      <div className="ed-library-heading">
        <div>
          <p className="eyebrow">{w.label.journal.eyebrow}</p>
          <h2 id="journal-library" className="section-title">
            {w.label.journal.heading}
          </h2>
        </div>
        <form className="ed-search" role="search" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="journal-search">
            <span aria-hidden="true">⌕</span> <span className="ed-sr">{w.label.journal.search}</span>
          </label>
          <input id="journal-search" type="search" value={r} onChange={(e) => o(e.target.value)} placeholder={w.label.journal.search} />
        </form>
      </div>
      <div className="lab-switches ed-filters" role="group" aria-label={w.a11y.filterArticles}>
        {x.map((e) => (
          <button type="button" aria-pressed={h === e.key} onClick={() => u(e.key)} key={e.key}>
            {e.text}
          </button>
        ))}
      </div>
      <div className="ed-results-info">
        <span>
          {h === 'cases'
            ? tr('Személyes, saját tapasztalatból írt beszámolók.', 'First-person accounts drawn from experience.')[lang]
            : b
              ? tr('Rövid témafelvetések egy-egy kiinduló kérdéssel.', 'Short topic briefs, each with a question to explore.')[lang]
              : k
                ? tr('Az esszévázlatok mintaszövegek.', 'The essay outlines are sample texts.')[lang]
                : ''}
        </span>
        <span role="status">{count(w.label.count.results, j.length)}</span>
      </div>
      {j.length > 0 ? (
        <div>
          {j.map((s) => (
            <Link href={m + '/' + s.slug} className="ed-article-row" key={s.slug}>
              <div>
                <span className="ed-type">
                  {s.type}
                  {y && s.format === 'topic' && ' · ' + w.label.journal.topicBrief}
                  {v && s.format === 'sample' && ' · ' + w.label.journal.sampleText}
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
          <p>{h !== 'cases' || rows.some((e) => e.topic === 'cases') ? w.status.empty.noArticlesMatch : w.status.empty.noCaseStudies}</p>
          <button
            className="lab-text-button"
            type="button"
            onClick={() => {
              u('all');
              o('');
            }}
          >
            {w.action.showAllArticles} →
          </button>
        </div>
      )}
    </section>
  );
}

export { JournalLibrary };
export { ShareArticle };
