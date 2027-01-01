import Link from 'next/link';
import { Reduction } from '@/components/LabDemos';
import labs from '@/content/labs.json';
import { pick, ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

// The featured project says here what it says on its own page: its motto and the words beside its demo.
const irz = labs.find((lab) => lab.slug === 'irz');

export default function InnovationPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  return (
    <article className="chapter ed-chapter">
      <header className="mast ed-intro">
        <Scene name="circuit" form="signal" first />
        <div className="chapter-wrap ed-intro-content">
          <p className="eyebrow">{w.nav.chapter.innovation.eyebrow}</p>
          <Title className="chapter-title" text={w.pages.innovation} />
          <p className="chapter-lead">
            {t(
              'Önálló fejlesztési koncepciók a zenetanulás, a kreatív technológia és a mindennapi figyelem határán.',
              'Independent concepts exploring music learning, creative technology and everyday attention.',
            )}
          </p>
        </div>
        <span className="art-note">{w.label.project.conceptIllustration}</span>
      </header>
      <div className="chapter-wrap ed-inner">
        <section className="ed-demo-layout ed-featured-demo">
          <div className="ed-demo-copy">
            <p className="eyebrow">
              {w.label.project.featured}
              {' / IRZ'}
            </p>
            <h2 className="section-title">{irz.quote[lang]}</h2>
            <p>{irz.demoText[lang]}</p>
            <Link className="ed-link" href={`/${lang}/innovation/irz`}>
              {t('Az IRZ megismerése', 'Explore IRZ')} <span aria-hidden="true">{'↗'}</span>
            </Link>
          </div>
          <Reduction lang={lang} />
        </section>
        <section className="ed-projects">
          <p className="eyebrow">{w.label.project.projects}</p>
          <h2 className="section-title">{t('A labor munkái', 'From the lab')}</h2>
          <div className="ed-project-list">
            {labs.map((lab) => (
              <Link className="ed-project-row" href={`/${lang}/innovation/${lab.slug}`} key={lab.slug}>
                <div>
                  <h3>{lab.title[lang]}</h3>
                  <span>{lab.kind[lang]}</span>
                </div>
                <p>{(lab.quote ?? lab.demoTitle)[lang]}</p>
                <span className="ed-row-arrow" aria-hidden="true">
                  {'↗'}
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </article>
  );
}
