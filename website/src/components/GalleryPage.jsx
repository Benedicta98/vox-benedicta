'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Lightbox from './Lightbox';
import { usePublicAnswer } from '../lib/publicData';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { pick, ui } from '@/i18n';

function GalleryPage({ lang }) {
  let s = pick(lang);
  let w = ui(lang);
  // Undefined while the photographs are on their way, null when they did not come: neither means that there are none.
  let [a, again] = usePublicAnswer('/api/media/photos?placement=gallery');
  let r = a?.photos ?? [];
  let d = r.find((e) => e.category === 'instrument') ?? r[0];
  // Waiting is put into words only when it lasts: most visitors never see the line.
  let [slow, setSlow] = useState(false);
  // Asked again by hand: the button stays where it is (and keeps the focus) until the answer has come.
  let [asking, ask] = useState(false);
  let body = useRef(null);
  useEffect(() => {
    if (a !== undefined) {
      setSlow(false);
      return;
    }
    let t = setTimeout(() => setSlow(true), 600);
    return () => clearTimeout(t);
  }, [a]);
  useEffect(() => {
    if (!asking || a === undefined) {
      return;
    }
    ask(false);
    // The button has gone with the message: whoever pressed it goes on at the first control of the photographs.
    if (a?.photos.length) {
      body.current?.querySelector('select, button')?.focus({ preventScroll: true });
    }
  }, [a, asking]);
  let failed = a === null || (a === undefined && asking);
  return (
    <article className="pg-page">
      <header className={`mast pg-mast${r.length || (a === undefined && !asking) ? '' : ' pg-mast-empty'}`}>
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
          {/* What is happening while there are no photographs to show: said aloud as well, in one place that only changes its words. */}
          <p className="chapter-lead pg-mast-word" role="status" data-waiting={a === undefined ? '' : undefined}>
            {a === null
              ? s('A fényképeket most nem sikerült betölteni. Próbáld újra később.', 'The photographs could not be loaded. Please try again later.')
              : a === undefined && (slow || asking)
                ? w.status.loading
                : ''}
          </p>
          {failed && (
            <div className="pg-mast-ways">
              <button
                type="button"
                className="outline-button"
                aria-disabled={a === undefined || undefined}
                onClick={() => {
                  if (a === null) {
                    ask(true);
                    again();
                  }
                }}
              >
                {w.action.tryAgain}
              </button>
              <Link className="text-link" href={`/${lang}/contact?topic=press`}>
                {w.action.pressEnquiries} <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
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
      {/* While the answer is on its way the room below is kept, so that nothing has to move when the photographs come. */}
      {a === undefined && !asking && <div className="pg-gallery-wait" aria-hidden="true" />}
      {r.length > 0 && (
        <div className="chapter-wrap pg-gallery-body" ref={body}>
          <Lightbox lang={lang} photos={r} mode="gallery" />
        </div>
      )}
    </article>
  );
}

export default GalleryPage;
