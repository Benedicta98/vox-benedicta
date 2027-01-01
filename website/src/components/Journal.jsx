'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { count, say, tr, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';
import { forgetReadTopics, useReadTopics } from '@/components/readTopics';

const WORDS = {
  read: tr('Olvastad', 'Read'),
  opened: tr(
    '{n} / {total} témát már megnyitottál. Ezt csak ez az eszköz jegyzi meg.',
    'You have opened {n} of {total} topics. Only this device remembers that.',
  ),
  forget: tr('Jelölések törlése', 'Clear the marks'),
  forgotten: tr('A jelölések törölve.', 'The marks have been cleared.'),
  found: tr('Találat a kérdésben', 'Found in the question'),
  place: tr('{n}. téma, összesen {total}', 'Topic {n} of {total}'),
  placeRead: tr('{n}. téma, összesen {total}; eddig {read} témát nyitottál meg', 'Topic {n} of {total}; you have opened {read} so far'),
};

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

/** The text with every place lit where the search matches it, found the way the search itself looks: without accents and capitals. */
function Lit({ text, find }) {
  if (!find) return text;
  // Letter by letter, so that a place in the plain text can be led back to its place in the written one.
  const letters = [...text];
  const plain = letters.map((x) =>
    x
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase(),
  );
  const starts = [];
  let whole = '';
  plain.forEach((x, i) => {
    for (let k = 0; k < x.length; k++) starts.push(i);
    whole += x;
  });
  const parts = [];
  let done = 0;
  for (let at = whole.indexOf(find); at !== -1; at = whole.indexOf(find, at + find.length)) {
    const from = starts[at];
    const to = starts[at + find.length - 1] + 1;
    if (from < done) continue;
    if (from > done) parts.push(letters.slice(done, from).join(''));
    parts.push(<mark key={from}>{letters.slice(from, to).join('')}</mark>);
    done = to;
  }
  if (!parts.length) return text;
  if (done < letters.length) parts.push(letters.slice(done).join(''));
  return parts;
}

/** One writing in a list: the journal's rows and the related topics under a topic are the same thing. */
function Row({ lang, href, row, find = '', read, mixed }) {
  const w = ui(lang);
  const inQuestion = find && row.searchText && !c([row.title, row.lead].join(' ')).includes(find) && c(row.searchText).includes(find);
  return (
    <Link href={href} className="ed-article-row" data-glow="open">
      <div>
        <span className="ed-type">
          {row.type}
          {mixed?.topic && row.format === 'topic' && ' · ' + w.label.journal.topicBrief}
          {mixed?.sample && row.format === 'sample' && ' · ' + w.label.journal.sampleText}
          {read && (
            <span className="ed-read">
              <span aria-hidden="true">✓</span> {WORDS.read[lang]}
            </span>
          )}
        </span>
        <h3>
          <Lit text={row.title} find={find} />
        </h3>
        <p>
          <Lit text={row.lead} find={find} />
        </p>
        {inQuestion && (
          <p className="ed-found">
            <span className="ed-sr">{WORDS.found[lang]}: </span>
            <Lit text={row.searchText} find={find} />
          </p>
        )}
      </div>
      <span className="ed-row-arrow" aria-hidden="true">
        ↗
      </span>
    </Link>
  );
}

function JournalLibrary({ lang, rows, topics }) {
  const w = ui(lang);
  // What is searched for and which topic is chosen live in the address (?q=…&topic=…): a reload, a link and the other language find them again.
  let [r, o] = useAddress('q', '');
  let [f, u] = useAddress('topic', 'all');
  const read = useReadTopics();
  const [said, tell] = useState('');
  const field = useRef(null);
  const told = useRef(null);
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
  const opened = rows.filter((e) => read.includes(e.slug)).length;
  useEffect(() => {
    // A slash anywhere on the page goes to the search, as in a library catalogue; not while something is being typed.
    const key = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      field.current?.focus();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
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
          <input
            id="journal-search"
            type="search"
            ref={field}
            value={r}
            onChange={(e) => o(e.target.value)}
            placeholder={w.label.journal.search}
            aria-keyshortcuts="/"
          />
          {!r && (
            <kbd className="ed-key" aria-hidden="true">
              /
            </kbd>
          )}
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
            <Row lang={lang} href={m + '/' + s.slug} row={s} find={p} read={read.includes(s.slug)} mixed={{ topic: y, sample: v }} key={s.slug} />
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
      {/* How far the visitor has come, and the way to wipe it: it is theirs, and it never leaves the device. */}
      <p className="ed-read-note">
        {opened > 0 && (
          <>
            <span>{say(WORDS.opened[lang], { n: opened, total: rows.length })}</span>
            <button
              type="button"
              className="lab-text-button"
              onClick={() => {
                // The button is gone with the marks: the focus goes to the line that says so, and stays in its place on the page.
                told.current?.focus();
                forgetReadTopics();
                tell(WORDS.forgotten[lang]);
              }}
            >
              {WORDS.forget[lang]}
            </button>
          </>
        )}
        <span role="status" tabIndex={-1} ref={told}>
          {opened > 0 ? '' : said}
        </span>
      </p>
    </section>
  );
}

/** The related topics under a topic: the same rows as in the journal, with the same marks. */
function TopicRows({ lang, rows }) {
  const read = useReadTopics();
  return rows.map((row) => <Row lang={lang} href={`/${lang}/philosophy/${row.slug}`} row={row} read={read.includes(row.slug)} key={row.slug} />);
}

/**
 * Where a topic stands among all of them: a line of marks, one for each, this one raised. The ones already opened
 * are drawn through. It shows the way come, it is not a control: the ways onwards stand below the text.
 */
function TopicTrail({ lang, slugs, slug }) {
  const read = useReadTopics();
  const at = slugs.indexOf(slug);
  const opened = slugs.filter((x) => x !== slug && read.includes(x)).length;
  return (
    <div
      className="ed-trail"
      role="img"
      aria-label={say((opened ? WORDS.placeRead : WORDS.place)[lang], { n: at + 1, total: slugs.length, read: opened })}
    >
      {slugs.map((x, i) => (
        <i key={x} data-here={i === at ? '' : undefined} data-read={i !== at && read.includes(x) ? '' : undefined} />
      ))}
    </div>
  );
}

/** The left and right arrow keys turn the page to the topic before and after, unless somebody is typing or choosing. */
function TurnKeys({ before, after }) {
  const router = useRouter();
  useEffect(() => {
    const key = (e) => {
      const to = e.key === 'ArrowLeft' ? before : e.key === 'ArrowRight' ? after : null;
      if (!to || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
      // Only from the page itself: not from the header, not under an open menu, not from a field or a control.
      if (document.documentElement.hasAttribute('data-menu') || (e.target !== document.body && !e.target.closest?.('main'))) return;
      if (e.target.closest?.('input, textarea, select, button, summary, [contenteditable], [role="group"], dialog')) return;
      e.preventDefault();
      router.push(to);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [router, before, after]);
  return null;
}

export { JournalLibrary };
export { ShareArticle };
export { TopicRows, TopicTrail, TurnKeys };
