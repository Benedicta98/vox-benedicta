import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export default function StoriesPage({ lang }) {
  const t = (hu, en) => (lang === 'hu' ? hu : en);
  return (
    <article className="ap-page">
      <header className="ap-mast ap-story-mast">
        <div className="ap-frame ap-mast-copy">
          <p className="ap-overline">{t('Kis Benedek · Irodalom', 'Kis Benedek · Literature')}</p>
          <h1>{t('Írói világ', 'Stories')}</h1>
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
