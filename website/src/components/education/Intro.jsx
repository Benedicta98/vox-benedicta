import Link from 'next/link';
import { ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

/** The opening of every page in the fifth chapter. */
export default function Intro({ lang, title, lead, quote, eyebrow = ui(lang).nav.chapter.education.eyebrow, inner }) {
  return (
    <header className={inner ? 'mast mast-inner ed-intro' : 'mast ed-intro'}>
      <Scene name="console" form="voices" lift={inner ? 0.34 : 0.05} first />
      <div className="chapter-wrap ed-intro-content">
        {inner && (
          <Link prefetch={false} className="ed-back" href={`/${lang}/education`}>
            ← {ui(lang).pages.education}
          </Link>
        )}
        <p className="eyebrow">{eyebrow}</p>
        <Title className="chapter-title" text={title} />
        {quote && <p className="ed-quote">{quote}</p>}
        {lead && <p className="chapter-lead">{lead}</p>}
      </div>
    </header>
  );
}

export function Section({ id, eyebrow, title, children, className = '' }) {
  return (
    <section className={`edu-section ${className}`} id={id} aria-labelledby={`${id}-title`}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="section-title" id={`${id}-title`}>
        {title}
      </h2>
      {children}
    </section>
  );
}
