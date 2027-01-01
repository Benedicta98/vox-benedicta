import Link from 'next/link';
import { ShareArticle, TopicRows, TopicTrail, TurnKeys } from '@/components/Journal';
import { ReadMark } from '@/components/readTopics';
import topics from '@/content/topics.json';
import { pick, say, ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title, { Reading } from '@/motion/Title';

const two = (n) => String(n).padStart(2, '0');

export default function TopicPage({ lang, topic }) {
  const t = pick(lang);
  const w = ui(lang);
  // The topics stand in the order of the journal, and the row closes into a ring: after the last comes the first.
  const at = topics.findIndex((x) => x.slug === topic.slug);
  const before = topics[(at + topics.length - 1) % topics.length];
  const after = topics[(at + 1) % topics.length];
  const path = (x) => `/${lang}/philosophy/${x.slug}`;
  return (
    <article className="chapter ed-chapter">
      <ReadMark slug={topic.slug} />
      <TurnKeys before={path(before)} after={path(after)} />
      <header className="mast ed-intro">
        <Scene name="library" form="vault" first />
        <div className="chapter-wrap ed-intro-content">
          <Link className="ed-back" href={`/${lang}/philosophy`}>
            ← {w.pages.philosophy}
          </Link>
          <p className="eyebrow">{topic.theme[lang]}</p>
          <Title className="chapter-title" text={topic.title[lang]} />
          <p className="chapter-lead">{topic.lead[lang]}</p>
        </div>
      </header>
      <div className="chapter-wrap ed-inner">
        <div className="ed-reading">
          <div className="ed-reading-head">
            <p className="ed-type">{topic.type[lang]}</p>
            <p className="ed-onward-count" aria-hidden="true">
              {say(w.label.position, { n: two(at + 1), total: two(topics.length) })}
            </p>
          </div>
          <TopicTrail lang={lang} slugs={topics.map((x) => x.slug)} slug={topic.slug} />
          {/* The question is the whole text: it is read out word by word as it comes up the page. */}
          <div className="ed-prose ed-question">
            <Reading text={topic.body[lang]} />
          </div>
          <ShareArticle lang={lang} title={topic.title[lang]} />
        </div>
        <section className="ed-next" aria-labelledby="topic-related">
          <p className="eyebrow">{t('Innen tovább', 'Where it leads')}</p>
          <h2 className="section-title" id="topic-related">
            {w.label.journal.relatedTopics}
          </h2>
          <TopicRows
            lang={lang}
            rows={topic.related.map((slug) => {
              const other = topics.find((x) => x.slug === slug);
              return { slug, type: other.theme[lang], title: other.title[lang], lead: other.lead[lang] };
            })}
          />
        </section>
        <nav className="ed-onward" aria-label={w.label.journal.heading} data-rise>
          <Link className="ed-onward-step" href={path(before)} rel="prev" data-glow="">
            <span className="ed-onward-way">
              <span aria-hidden="true">←</span> {t('Előző téma', 'Previous topic')}
            </span>
            <strong>{before.title[lang]}</strong>
            <small>{before.theme[lang]}</small>
          </Link>
          <Link className="ed-onward-step ed-onward-next" href={path(after)} rel="next" data-glow="">
            <span className="ed-onward-way">
              {t('Következő téma', 'Next topic')} <span aria-hidden="true">→</span>
            </span>
            <strong>{after.title[lang]}</strong>
            <small>{after.theme[lang]}</small>
          </Link>
        </nav>
        <div className="ed-onward-foot">
          <Link className="ed-index-link" href={`/${lang}/philosophy#journal-library`}>
            ← {w.label.journal.heading}
          </Link>
          {/* A hint for whoever has keys under the hands (TurnKeys); the two links above do the same for everybody. */}
          <span className="ed-onward-keys" aria-hidden="true">
            <span>{t('Lapozás', 'Turn the page')}</span>
            <kbd>←</kbd>
            <kbd>→</kbd>
          </span>
        </div>
      </div>
    </article>
  );
}
