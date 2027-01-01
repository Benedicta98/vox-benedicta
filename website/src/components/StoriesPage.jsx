import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { name, pick, ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export default function StoriesPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  return (
    <article className="ap-page">
      <header className="mast mast-whole ap-mast">
        <Scene name="sea" form="sea" lift={-0.12} first />
        <div className="ap-frame ap-mast-copy">
          <p className="ap-overline">{`${name(lang)} · ${t('Irodalom', 'Literature')}`}</p>
          <Title text={w.pages.stories} letters />
          <p>
            {t(
              'A történetmesélés Kis Benedek írói és zeneszerzői munkájának közös kiindulópontja.',
              'Storytelling is the shared starting point of Benedek Kis’s work as a writer and as a composer.',
            )}
          </p>
          <Link className="ap-text-link" href={`/${lang}/contact?topic=publishing`}>
            {w.action.publishingEnquiries} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>
    </article>
  );
}
