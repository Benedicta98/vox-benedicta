import Link from 'next/link';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { pick, ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title, { Reading } from '@/motion/Title';

export default function StoriesPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  // Where storytelling can already be met on this site: the composer's side of it, and the written thoughts.
  const ways = [
    {
      path: 'music#composition',
      over: w.nav.composition,
      title: t('Zene és történet', 'Music and storytelling'),
    },
    {
      path: 'music/vihar-es-tornado-szuletese',
      over: t('Kiemelt saját projekt', 'Featured original project'),
      title: w.label.music.stormTitle,
    },
    {
      path: 'philosophy',
      over: w.nav.chapter.philosophy.title,
      title: w.pages.philosophy,
    },
  ];
  return (
    <article className="ap-page st-page">
      {/* One scene, two windows high: the sea stays while the name of the chapter leaves and its one sentence arrives. */}
      <header className="mast ap-mast st-stage">
        <Scene name="sea" form="sea" lift={-0.12} first />
        <div className="ap-frame st-opening">
          <div className="ap-mast-copy" data-parallax="-0.1">
            {/* Numbered like the other four chapters; the dictionary has the other four, this one stands here until it has five. */}
            <p className="ap-overline">{w.nav.chapter.stories.eyebrow ?? t('02 / Írás', '02 / Stories')}</p>
            <Title text={w.pages.stories} letters />
          </div>
          <a className="st-cue" href="#sentence">
            <span>{w.action.scroll}</span>
            <ArrowDown size={15} aria-hidden="true" />
          </a>
        </div>
        <div className="ap-frame st-sentence" id="sentence">
          <div className="st-line">
            <Reading
              text={t(
                'A történetmesélés Kis Benedek írói és zeneszerzői munkájának közös kiindulópontja.',
                'Storytelling is the shared starting point of Benedek Kis’s work as a writer and as a composer.',
              )}
            />
          </div>
          <Link className="ap-text-link" href={`/${lang}/contact?topic=publishing`}>
            {w.action.publishingEnquiries} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>
      <nav className="ap-frame st-ways" aria-labelledby="st-ways">
        <p className="ap-overline" id="st-ways">
          {t('Innen tovább', 'Where it leads')}
        </p>
        <ul>
          {ways.map((way) => (
            <li key={way.path} data-rise>
              <Link prefetch={false} href={`/${lang}/${way.path}`} data-glow="open">
                <span className="st-way-over">{way.over}</span>
                <span className="st-way-title">{way.title}</span>
                <ArrowUpRight size={22} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </article>
  );
}
