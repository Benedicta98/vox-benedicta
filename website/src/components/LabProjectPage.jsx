import Link from 'next/link';
import LabDemo from '@/components/LabDemos';
import labs from '@/content/labs.json';
import { pick, say, ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

const two = (n) => String(n).padStart(2, '0');

export default function LabProjectPage({ lang, lab }) {
  const t = pick(lang);
  const w = ui(lang);
  // The six stand in a row, and the row closes into a ring: after the last comes the first.
  const at = labs.findIndex((x) => x.slug === lab.slug);
  const before = labs[(at + labs.length - 1) % labs.length];
  const after = labs[(at + 1) % labs.length];
  return (
    <article className="chapter ed-chapter">
      <header className="mast ed-intro">
        <Scene name="circuit" form="signal" first />
        <div className="chapter-wrap ed-intro-content">
          <Link className="ed-back" href={`/${lang}/innovation`}>
            ← {w.pages.innovation}
          </Link>
          <p className="eyebrow">{lab.kind[lang]}</p>
          <Title className="chapter-title" text={lab.title[lang]} />
          {lab.quote && <p className="ed-quote">{lab.quote[lang]}</p>}
        </div>
        <span className="art-note">{w.label.project.conceptIllustration}</span>
      </header>
      <div className="chapter-wrap ed-inner">
        <section className="ed-project-info">
          <div>
            <p className="eyebrow">{w.label.project.theProject}</p>
            <p className="ed-lede">{lab.lede[lang]}</p>
            {lab.more && (
              <Link className="ed-link" href={`/${lang}/${lab.more.path}`} prefetch={false}>
                {lab.more.text[lang]} <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
          <dl className="ed-metadata">
            <dt>{w.label.project.developmentStatus}</dt>
            <dd>{lab.status[lang]}</dd>
          </dl>
        </section>
        {/* The demo stands like an instrument on a stage: lit from above, on a floor of its own, with its name on a plate. */}
        <section className="ed-demo-layout lab-stage" aria-labelledby="lab-demo-title">
          <div className="ed-demo-copy">
            <p className="eyebrow">{w.label.project.interactiveDemo}</p>
            <h2 className="section-title" id="lab-demo-title">
              {lab.demoTitle[lang]}
            </h2>
            <p>{lab.demoText[lang]}</p>
          </div>
          <div className="lab-stage-floor">
            <LabDemo id={lab.slug} lang={lang} />
            <p className="lab-plate" aria-hidden="true">
              <span>{lab.title[lang]}</span>
              <span>{lab.demoTitle[lang]}</span>
            </p>
          </div>
        </section>
        <section className="ed-feature-section">
          <p className="eyebrow">{w.label.project.features}</p>
          <h2 className="section-title">{w.label.project.insideConcept}</h2>
          <ul className="ed-features">
            {lab.features[lang].map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </section>
        <details className="ed-capture">
          <summary>{w.label.project.demoScreenshot}</summary>
          <figure>
            <img
              src={`/images/lab/${lab.slug}-${lang}.webp`}
              loading="lazy"
              width="1020"
              height={lab.captureHeight}
              alt={say(w.a11y.screenshotOf, { title: lab.title[lang], demoTitle: lab.demoTitle[lang] })}
            />
            <figcaption>
              {lab.title[lang]} · {lab.demoTitle[lang]}
            </figcaption>
          </figure>
        </details>
        <nav className="ed-onward" aria-label={w.label.project.projects} data-rise>
          <Link className="ed-onward-step" href={`/${lang}/innovation/${before.slug}`} rel="prev" data-glow="">
            <span className="ed-onward-way">
              <span aria-hidden="true">←</span> {t('Előző projekt', 'Previous project')}
            </span>
            <strong>{before.title[lang]}</strong>
            <small>{before.kind[lang]}</small>
          </Link>
          <Link className="ed-onward-step ed-onward-next" href={`/${lang}/innovation/${after.slug}`} rel="next" data-glow="">
            <span className="ed-onward-way">
              {t('Következő projekt', 'Next project')} <span aria-hidden="true">→</span>
            </span>
            <strong>{after.title[lang]}</strong>
            <small>{after.kind[lang]}</small>
          </Link>
        </nav>
        <div className="ed-onward-foot">
          <Link className="ed-index-link" href={`/${lang}/innovation`}>
            ← {w.nav.allProjects}
          </Link>
          <span className="ed-onward-count">{say(w.label.position, { n: two(at + 1), total: two(labs.length) })}</span>
        </div>
      </div>
    </article>
  );
}
