import Link from 'next/link';
import { ShareArticle } from '@/components/Journal';
import topics from '@/content/topics.json';
import { ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export default function TopicPage({ lang, topic }) {
  const w = ui(lang);
  return (
    <article className="chapter ed-chapter">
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
          <p className="ed-type">{topic.type[lang]}</p>
          <div className="ed-prose">
            <p>{topic.body[lang]}</p>
          </div>
          <ShareArticle lang={lang} title={topic.title[lang]} />
        </div>
        <section className="ed-next">
          <h2 className="section-title">{w.label.journal.relatedTopics}</h2>
          {topic.related.map((slug) => {
            const other = topics.find((x) => x.slug === slug);
            return (
              <Link href={`/${lang}/philosophy/${slug}`} className="ed-article-row" key={slug}>
                <div>
                  <span className="ed-type">{other.theme[lang]}</span>
                  <h3>{other.title[lang]}</h3>
                </div>
                <span className="ed-row-arrow" aria-hidden="true">
                  ↗
                </span>
              </Link>
            );
          })}
        </section>
      </div>
    </article>
  );
}
