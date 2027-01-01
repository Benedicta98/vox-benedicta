'use client';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Lightbox from './Lightbox';
import { usePhotos } from '../lib/publicData';
import { ui } from '@/i18n';

let s = {
  home: {
    hu: 'Képek az alkotói világból',
    en: 'The creative world in photographs',
  },
  about: {
    hu: 'Művészportrék',
    en: 'Artist portraits',
  },
  music: {
    hu: 'Zenei pillanatok',
    en: 'Music in photographs',
  },
  timeline: {
    hu: 'Képes idővonal',
    en: 'The timeline in photographs',
  },
  press: {
    hu: 'Sajtófotók',
    en: 'Press photographs',
  },
};
function PhotoStrip({ lang, placement, fallback = null, limit }) {
  let c = usePhotos(placement)?.photos ?? [];
  let d = limit === undefined ? c : c.slice(0, Math.max(0, limit));
  if (!d.length) {
    return fallback;
  }
  let h = s[placement][lang];
  return (
    <section className={`pg-band pg-band-${placement}${placement === 'about' ? '' : ' chapter-wrap'}`} aria-label={h}>
      {placement !== 'about' && (
        <div className="pg-band-head">
          <h2 className="section-title">{h}</h2>
          {/* A strip shows a few photographs; the way to all of them is one step from here. */}
          <Link className="text-link" href={`/${lang}/gallery`} data-rise="">
            {ui(lang).nav.gallery} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}
      <Lightbox lang={lang} photos={d} mode={placement} />
    </section>
  );
}

export default PhotoStrip;
