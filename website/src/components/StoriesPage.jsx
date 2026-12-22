import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export default function StoriesPage({ lang }) {
  const t = (hu, en) => (lang === 'hu' ? hu : en);
  return (
    <article className="ap-page">
      <header className="mast mast-whole ap-mast">
        <Scene name="sea" form="sea" lift={-0.12} first />
        <div className="ap-frame ap-mast-copy">
          <p className="ap-overline">{t('Kis Benedek · Irodalom', 'Kis Benedek · Literature')}</p>
          <Title text={t('Írói világ', 'Stories')} letters />
          <p>
            {t(
              'A történetmesélés Kis Benedek írói és zeneszerzői munkájának közös kiindulópontja.',
              'Storytelling is a common starting point for Kis Benedek’s writing and composition.',
            )}
          </p>
          <Link className="ap-text-link" href={`/${lang}/contact?topic=publishing`}>
            {t('Irodalmi és kiadói megkeresések', 'Literary and publishing enquiries')} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>
    </article>
  );
}
