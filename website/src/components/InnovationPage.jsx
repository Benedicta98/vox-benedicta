import Link from 'next/link';
import { Reduction } from '@/components/LabDemos';
import labs from '@/content/labs.json';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export default function InnovationPage({ lang }) {
  const t = (hu, en) => (lang === 'hu' ? hu : en);
  return (
    <article className="chapter ed-chapter">
      <header className="mast ed-intro">
        <Scene name="circuit" form="signal" first />
        <div className="chapter-wrap ed-intro-content">
          <p className="eyebrow">{'03 / INNOVATION'}</p>
          <Title className="chapter-title" text={t('Innovációs labor', 'Innovation Lab')} />
          <p className="chapter-lead">
            {t(
              'Önálló fejlesztési koncepciók a zenetanulás, a kreatív technológia és a mindennapi figyelem határán.',
              'Independent concepts exploring music learning, creative technology and everyday attention.',
            )}
          </p>
        </div>
        <span className="art-note">{t('Koncepcióillusztráció', 'Concept illustration')}</span>
      </header>
      <div className="chapter-wrap ed-inner">
        <section className="ed-demo-layout ed-featured-demo">
          <div className="ed-demo-copy">
            <p className="eyebrow">
              {t('Kiemelt projekt', 'Featured project')}
              {' / IRZ'}
            </p>
            <h2 className="section-title">{t('Egy mű – négy nézőpont.', 'One work, four perspectives.')}</h2>
            <p>
              {t(
                'Ugyanaz a két ütem négy nehézségi szinten. Indulj az akkordváztól, majd építsd vissza a hangközöket, a gerinchangokat és végül a teljes dallamot. A szinteken visszafelé haladva a harmóniai redukciót követheted.',
                'Explore the same two bars at four levels of difficulty. Start with the chord skeleton, then restore intervals, main notes and the complete melody. Move back through the levels to follow the harmonic reduction.',
              )}
            </p>
            <Link className="ed-link" href={`/${lang}/innovation/irz`}>
              {t('Az IRZ megismerése', 'Explore IRZ')} <span aria-hidden="true">{'↗'}</span>
            </Link>
          </div>
          <Reduction lang={lang} />
        </section>
        <section className="ed-projects">
          <p className="eyebrow">{t('Projektek', 'Projects')}</p>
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
