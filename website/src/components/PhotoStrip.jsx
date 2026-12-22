'use client';
import Lightbox from './Lightbox';
import { usePhotos } from '../lib/publicData';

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
      {placement !== 'about' && <h2 className="section-title">{h}</h2>}
      <Lightbox lang={lang} photos={d} mode={placement} />
    </section>
  );
}

export default PhotoStrip;
