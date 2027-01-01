import Link from 'next/link';
import { Reduction, ReductionScore } from '@/components/LabDemos';
import labs from '@/content/labs.json';
import { pick, say, ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

// The featured project says here what it says on its own page: its motto and the words beside its demo.
const irz = labs.find((lab) => lab.slug === 'irz');
const two = (n) => String(n).padStart(2, '0');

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
              {w.action.exploreIrz} <span aria-hidden="true">{'↗'}</span>
            </Link>
          </div>
          <div className="lab-stage-floor">
            <Reduction lang={lang} />
          </div>
        </section>
        <section className="ed-projects" aria-labelledby="lab-works">
          <div className="lab-works-head">
            <div>
              <p className="eyebrow">{w.label.project.projects}</p>
              <h2 className="section-title" id="lab-works">
                {t('A labor munkái', 'From the lab')}
              </h2>
            </div>
            {/* The way through the six: every number leads to its project further down. */}
            <nav className="lab-works-index" aria-label={w.label.project.projects}>
              {labs.map((lab, i) => (
                <a href={`#lab-${lab.slug}`} key={lab.slug}>
                  <span aria-hidden="true">{two(i + 1)}</span>
                  <span className="ed-sr">{lab.title[lang]}</span>
                </a>
              ))}
            </nav>
          </div>
          <ol className="lab-show-list">
            {labs.map((lab, i) => (
              <li className="lab-show" id={`lab-${lab.slug}`} data-glow="" key={lab.slug}>
                <div className="lab-show-copy" data-reveal="">
                  <p className="lab-show-count" aria-hidden="true">
                    {say(w.label.position, { n: two(i + 1), total: two(labs.length) })}
                  </p>
                  <p className="lab-show-kind">{lab.kind[lang]}</p>
                  <h3>
                    <Link className="lab-show-link" href={`/${lang}/innovation/${lab.slug}`}>
                      {lab.title[lang]}
                    </Link>
                  </h3>
                  <p className="lab-show-quote">{(lab.quote ?? lab.demoTitle)[lang]}</p>
                  <dl className="lab-show-status">
                    <dt>{w.label.project.developmentStatus}</dt>
                    <dd>{lab.status[lang]}</dd>
                  </dl>
                  <span className="ed-link lab-show-more" aria-hidden="true">
                    {w.action.exploreProject} <span>{'↗'}</span>
                  </span>
                </div>
                {/* Only the picture leans towards the pointer: the words beside it stay sharp. */}
                <figure className="lab-show-shot" data-tilt="3.5">
                  {lab.picture === 'score' ? (
                    // Its demo stands live right above: here its two bars are drawn as they sound in the end, the melody.
                    <div className="lab-show-frame lab-show-drawn" data-reveal="mask">
                      <ReductionScore level={3} lang={lang} />
                      <ReductionScore level={3} lang={lang} stacked />
                    </div>
                  ) : (
                    <div className="lab-show-frame" data-reveal="mask">
                      <img
                        src={`/images/lab/${lab.slug}-${lang}.webp`}
                        loading="lazy"
                        decoding="async"
                        width="1020"
                        height={lab.captureHeight}
                        alt={say(w.a11y.screenshotOf, { title: lab.title[lang], demoTitle: lab.demoTitle[lang] })}
                      />
                    </div>
                  )}
                  {/* Said as what it is, a picture: the demo itself is on the project's page. */}
                  <figcaption data-depth="14">
                    {lab.picture === 'score' ? w.label.music.musicExample : w.label.project.demoScreenshot} · {lab.demoTitle[lang]}
                  </figcaption>
                  {/* For the pointer only: the card's own link lies under the picture, this one on it. */}
                  <Link className="lab-show-door" href={`/${lang}/innovation/${lab.slug}`} tabIndex={-1} aria-hidden="true" />
                </figure>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </article>
  );
}
