import Link from 'next/link';
import LabDemo from '@/components/LabDemos';
import { pick } from '@/lib/site';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export default function LabProjectPage({ lang, lab }) {
  const t = pick(lang);
  return (
    <article className="chapter ed-chapter">
      <header className="mast ed-intro">
        <Scene name="circuit" form="signal" first />
        <div className="chapter-wrap ed-intro-content">
          <Link className="ed-back" href={`/${lang}/innovation`}>
            ← {t('Innovációs labor', 'Innovation Lab')}
          </Link>
          <p className="eyebrow">{lab.kind[lang]}</p>
          <Title className="chapter-title" text={lab.title[lang]} />
          {lab.quote && <p className="ed-quote">{lab.quote[lang]}</p>}
        </div>
        <span className="art-note">{t('Koncepcióillusztráció', 'Concept illustration')}</span>
      </header>
      <div className="chapter-wrap ed-inner">
        <section className="ed-project-info">
          <div>
            <p className="eyebrow">{t('A projekt', 'The project')}</p>
            <p className="ed-lede">{lab.lede[lang]}</p>
            {lab.more && (
              <Link className="ed-link" href={`/${lang}/${lab.more.path}`} prefetch={false}>
                {lab.more.text[lang]} <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
          <dl className="ed-metadata">
            <dt>{t('Fejlesztési állapot', 'Development status')}</dt>
            <dd>{lab.status[lang]}</dd>
          </dl>
        </section>
        <section className="ed-demo-layout">
          <div className="ed-demo-copy">
            <p className="eyebrow">{t('Interaktív koncepcióbemutató', 'Interactive concept demo')}</p>
            <h2 className="section-title">{lab.demoTitle[lang]}</h2>
            <p>{lab.demoText[lang]}</p>
          </div>
          <LabDemo id={lab.slug} lang={lang} />
        </section>
        <section className="ed-feature-section">
          <p className="eyebrow">{t('Funkciók', 'Features')}</p>
          <h2 className="section-title">{t('A koncepció elemei', 'Inside the concept')}</h2>
          <ul className="ed-features">
            {lab.features[lang].map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </section>
        <details className="ed-capture">
          <summary>{t('A bemutató képernyőképe', 'Demo screenshot')}</summary>
          <figure>
            <img
              src={`/images/lab/${lab.slug}-${lang}.webp`}
              loading="lazy"
              width="1020"
              height={lab.captureHeight}
              alt={`${lab.title[lang]} · ${lab.demoTitle[lang]}`}
            />
            <figcaption>
              {lab.title[lang]} · {t('Interaktív koncepcióbemutató', 'Interactive concept preview')}
            </figcaption>
          </figure>
        </details>
        <Link className="ed-index-link" href={`/${lang}/innovation`}>
          ← {t('Minden projekt', 'All projects')}
        </Link>
      </div>
    </article>
  );
}
