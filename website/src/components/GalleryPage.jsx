'use client';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Lightbox from './Lightbox';
import { usePhotos } from '../lib/publicData';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { pick, ui } from '@/i18n';

function GalleryPage({ lang }) {
  let s = pick(lang);
  let w = ui(lang);
  let a = usePhotos('gallery');
  let r = a?.photos ?? [];
  let d = r.find((e) => e.category === 'instrument') ?? r[0];
  return (
    <article className="pg-page">
      <header className={`mast pg-mast${r.length ? '' : ' pg-mast-empty'}`}>
        <Scene
          name={d ? undefined : 'organ'}
          photo={
            d && {
              src: d.src,
              srcSet: d.srcSet,
              width: d.width,
              height: d.height,
              sizes: `max(100vw, ${Math.round((d.width / d.height) * 100)}vh)`,
              y: 0.45,
            }
          }
          form="frames"
          first
        />
        <div className="chapter-wrap pg-mast-copy">
          <p className="section-kicker">
            <i aria-hidden="true" />
            {w.media.visualArchive}
          </p>
          <Title className="chapter-title" text={w.pages.gallery} letters />
          {a && r.length === 0 && (
            <>
              <p className="chapter-lead">
                {s(
                  'Az első fotóválogatás közzétételre vár. Ha sajtófotóra van szükséged, írj a kapcsolati oldalon.',
                  'The first collection of photographs is awaiting publication. If you need a press photograph, please get in touch.',
                )}
              </p>
              <Link className="text-link" href={`/${lang}/contact?topic=press`}>
                {w.action.pressEnquiries} <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
      </header>
      {r.length > 0 && (
        <div className="chapter-wrap pg-gallery-body">
          <Lightbox lang={lang} photos={r} mode="gallery" />
        </div>
      )}
    </article>
  );
}

export default GalleryPage;
