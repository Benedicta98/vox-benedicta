'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Compass,
  Music2,
  Feather,
  GraduationCap,
  Images,
  Maximize,
  Minimize,
  Orbit,
} from 'lucide-react';
import { pageNames, chapters } from '../lib/chapters';
import { usePhotos } from '../lib/publicData';

let z = [
  {
    id: 'music',
    section: 'Music',
    subject: {
      hu: 'Zeneszerzés',
      en: 'Composition',
    },
    title: {
      hu: 'Vihar és tornádó születése',
      en: 'The Storm and the Birth of a Tornado',
    },
    passage: {
      hu: 'Kis Benedek saját zenei projektje. A szimfonikus hangzás és a filmzenére jellemző történetmesélés egyaránt foglalkoztatja zeneszerzőként.',
      en: 'An original music project by Kis Benedek. His work as a composer draws on his interests in symphonic sound and the storytelling possibilities of film music.',
    },
    link: {
      hu: 'A zeneszerzői projekt',
      en: 'Explore the composition',
    },
    path: 'music/vihar-es-tornado-szuletese',
    image: '/images/storm.webp',
    alt: {
      hu: 'Viharfelhők a zeneszerzői projekt hangulatképén',
      en: 'Storm clouds in the artwork for the composition project',
    },
  },
  {
    id: 'stories',
    section: 'Stories',
    subject: {
      hu: 'Irodalom',
      en: 'Literature',
    },
    title: {
      hu: 'Történetmesélés',
      en: 'Storytelling',
    },
    passage: {
      hu: 'Az írás és a zeneszerzés közös kérdése, hogyan bontakozik ki egy történet. A mondatok ritmusa éppúgy teret adhat a várakozásnak, mint egy zenei szünet.',
      en: 'Writing and composition share a concern with how a story unfolds. The rhythm of a sentence can leave room for anticipation, much like a rest in music.',
    },
    link: {
      hu: 'Az írói fejezet',
      en: 'Explore the writing chapter',
    },
    path: 'stories',
    image: '/images/stories.webp',
    alt: {
      hu: 'Hullámzó tenger alkonyati fényben',
      en: 'Waves in the evening light',
    },
  },
  {
    id: 'innovation',
    section: 'Innovation',
    subject: {
      hu: 'IRZ',
      en: 'IRZ',
    },
    title: {
      hu: 'Egy mű – négy nézőpont.',
      en: 'One work, four perspectives.',
    },
    passage: {
      hu: 'Hogyan épül a dallam néhány akkordra? Az IRZ interaktív bemutatójában a harmóniai váztól lépésenként juthatsz el a díszített dallamig.',
      en: 'How does a melody grow from a few chords? In the interactive IRZ study, begin with a harmonic outline and build up to an ornamented melody, one layer at a time.',
    },
    link: {
      hu: 'A harmóniai redukció kipróbálása',
      en: 'Try harmonic reduction',
    },
    path: 'innovation/irz',
    image: '/images/innovation.webp',
    alt: {
      hu: 'Az IRZ harmóniai redukciót bemutató kottaképe',
      en: 'The score in the IRZ harmonic reduction demonstration',
    },
  },
  {
    id: 'philosophy',
    section: 'Philosophy',
    subject: {
      hu: 'Ember és MI',
      en: 'Human & AI',
    },
    title: {
      hu: 'A szabadság mértéke',
      en: 'A measure of freedom',
    },
    passage: {
      hu: '„A technológiai fejlődés valódi sikere nem az, hogy az ember mennyivel többet képes dolgozni, hanem az, hogy mennyivel szabadabban képes élni.”',
      en: '“The true success of technological progress lies not in how much more people can work, but in how much more freely they can live.”',
    },
    link: {
      hu: 'A téma felfedezése',
      en: 'Explore the topic',
    },
    path: 'philosophy/a-szabadsag-merteke',
    image: '/images/philosophy.webp',
    alt: {
      hu: 'Napfény egy boltíves könyvtár olvasóasztalán',
      en: 'A shaft of sunlight falls across a reading desk in a vaulted library',
    },
  },
  {
    id: 'education',
    section: 'Education',
    subject: {
      hu: 'Zenepedagógia',
      en: 'Music pedagogy',
    },
    title: {
      hu: 'Ugyanaz a mű, négy irányból',
      en: 'The same work, from four directions',
    },
    passage: {
      hu: 'Tanítványaimmal egyetlen műből indulunk ki. Ugyanazt a zenét játsszuk, halljuk, továbbírjuk és rögtönözve is megszólaltatjuk. Ehhez készült az IRZ, a saját oktatási platformom.',
      en: 'With my students I begin from a single work. We play it, hear it, continue it on paper and improvise with it. IRZ, my own learning platform, was made for this.',
    },
    link: {
      hu: 'Az oktatási fejezet',
      en: 'Explore the education chapter',
    },
    path: 'education',
    image: '/images/education.webp',
    alt: {
      hu: 'Négymanuálos orgona játszóasztala, a pulton nyitott kottával',
      en: 'A four-manual organ console with an open score on the music desk',
    },
  },
];
function Journey({ lang }) {
  let t = useRef(null);
  let [i, n] = useState(false);
  let [a, r] = useState(0);
  useEffect(() => {
    let e;
    let i = t.current;
    if (!i || !('IntersectionObserver' in window)) {
      return;
    }
    let s = Array.from(i.querySelectorAll('.journey-copy'));
    let a = window.matchMedia('(min-width: 860px) and (min-height: 510px) and (prefers-reduced-motion: no-preference)');
    function o() {
      e?.disconnect();
      n(a.matches);
      if (!a.matches) {
        return;
      }
      let t = window.innerHeight / 2;
      let i = Math.floor(t - 2);
      e = new IntersectionObserver(
        () => {
          let e = s.map((e) => {
            let i = e.getBoundingClientRect();
            return Math.abs(i.top + i.height / 2 - t);
          });
          r(e.indexOf(Math.min(...e)));
        },
        {
          rootMargin: `-${i}px 0px`,
        },
      );
      s.forEach((t) => e?.observe(t));
    }
    o();
    a.addEventListener('change', o);
    window.addEventListener('resize', o);
    return () => {
      e?.disconnect();
      a.removeEventListener('change', o);
      window.removeEventListener('resize', o);
    };
  }, []);
  return (
    <div ref={t} className="journey site-width" data-sticky={i}>
      {z.map((t, i) => (
        <section
          className={`journey-chapter journey-${t.id}`}
          aria-labelledby={`journey-${t.id}-title`}
          style={{
            '--journey-row': i + 1,
          }}
          key={t.id}
        >
          <figure className="journey-art" data-active={i === a}>
            <img
              className="journey-scene"
              src={t.image}
              alt={t.id === 'innovation' ? '' : t.alt[lang]}
              loading="lazy"
              decoding="async"
              width={768}
              height={512}
            />
            {t.id === 'innovation' && (
              <img
                className="journey-score"
                src={`/images/lab/irz-${lang}.webp`}
                alt={t.alt[lang]}
                loading="lazy"
                decoding="async"
                width={1020}
                height={518}
              />
            )}
          </figure>
          <div className="journey-copy">
            <div className="journey-types">
              <span>{t.section}</span>
              <i aria-hidden="true" />
              {t.subject[lang]}
            </div>
            <h2 id={`journey-${t.id}-title`}>{t.title[lang]}</h2>
            {t.id === 'philosophy' ? <blockquote>{t.passage[lang]}</blockquote> : <p>{t.passage[lang]}</p>}
            <Link className="text-link" href={`/${lang}/${t.path}`} prefetch={false} onFocus={() => r(i)}>
              {t.link[lang]} <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>
      ))}
    </div>
  );
}
function ArchiveLinks({ lang }) {
  let t = lang === 'hu' ? 'Médiaarchívum' : 'Media archive';
  return (
    <nav className="archive-links" aria-label={t}>
      <span className="archive-links-title">{t}</span>
      <Link href={`/${lang}/gallery`} prefetch={false}>
        <Images aria-hidden={true} size={17} />
        {pageNames[lang].gallery}
        <ArrowUpRight aria-hidden={true} size={13} />
      </Link>
      <Link href={`/${lang}/videos`} prefetch={false}>
        <Clapperboard aria-hidden={true} size={17} />
        {pageNames[lang].videos}
        <ArrowUpRight aria-hidden={true} size={13} />
      </Link>
    </nav>
  );
}
let C = ['/images/hero-organ.webp', '/images/stories.webp', '/images/innovation.webp', '/images/philosophy.webp', '/images/education-wide.webp'];
let I = ['music#repertoire', 'music/vihar-es-tornado-szuletese', 'stories', 'innovation'];
let P = [Music2, Feather, Orbit, Compass, GraduationCap];
let F = {
  hu: [
    {
      eyebrow: 'Személyes alkotói portfólió',
      title: 'Kis Benedek',
      subtitle: 'Orgonista · Zeneszerző · Író · Innovátor',
      quote: '„Az alkotásnak nincsenek műfaji határai.”',
      action: 'Fedezd fel az alkotói világomat',
    },
    {
      eyebrow: 'Kis Benedek / Stories',
      title: 'Írói világ',
      subtitle: 'Irodalom · Zenei dramaturgia',
      quote: 'A történetmesélés összeköti az írást és a zeneszerzést.',
      action: 'Fedezd fel az írói világot',
    },
    {
      eyebrow: 'Innovation / Alkotói labor',
      title: 'Innovation Lab',
      subtitle: 'Zene · Technológia · Mesterséges intelligencia',
      quote: '„Egy mű – négy nézőpont.”',
      action: 'Fedezd fel a projekteket',
    },
    {
      eyebrow: 'Philosophy / Gondolatok',
      title: 'Philosophy',
      subtitle: 'Esszék · Kreativitás · Életminőség',
      quote: 'Hogyan segíthet a technológia szabadabban élni?',
      action: 'Fedezd fel a témákat',
    },
    {
      eyebrow: 'Education / Zenepedagógia',
      title: 'Education',
      subtitle: 'Orgonaoktatás · IRZ-módszer · Digitális tanulás',
      quote: 'Ne a motivációt erőltesd, alakítsd át a környezetet!',
      action: 'Fedezd fel a módszeremet',
    },
  ],
  en: [
    {
      eyebrow: 'Personal creative portfolio',
      title: 'Kis Benedek',
      subtitle: 'Organist · Composer · Author · Innovator',
      quote: '“Creativity knows no boundaries of genre.”',
      action: 'Explore my creative universe',
    },
    {
      eyebrow: 'Kis Benedek / Stories',
      title: 'Writing',
      subtitle: 'Literature · Musical dramaturgy',
      quote: 'Storytelling connects writing and composition.',
      action: 'Explore the writing chapter',
    },
    {
      eyebrow: 'Innovation / Creative lab',
      title: 'Innovation Lab',
      subtitle: 'Music · Technology · Artificial intelligence',
      quote: '“One piece – four perspectives.”',
      action: 'Explore the projects',
    },
    {
      eyebrow: 'Philosophy / Ideas',
      title: 'Philosophy',
      subtitle: 'Essays · Creativity · Quality of life',
      quote: 'How can technology help us live more freely?',
      action: 'Explore the topics',
    },
    {
      eyebrow: 'Education / Music pedagogy',
      title: 'Education',
      subtitle: 'Organ teaching · The IRZ method · Digital learning',
      quote: 'Don’t force motivation. Reshape the environment!',
      action: 'Explore my method',
    },
  ],
};
function T(e) {
  if (!window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)').matches) {
    return;
  }
  let t = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mag-x', `${(e.clientX - t.left - t.width / 2) * 0.024}px`);
  e.currentTarget.style.setProperty('--mag-y', `${(e.clientY - t.top - t.height / 2) * 0.065}px`);
}
function q(e) {
  e.currentTarget.style.setProperty('--mag-x', '0px');
  e.currentTarget.style.setProperty('--mag-y', '0px');
}
function HomePage({ lang, portraits }) {
  let i = usePhotos('home')?.photos ?? portraits;
  let [a, r] = useState(0);
  let [o, l] = useState(false);
  let [c, d] = useState(false);
  let [h, u] = useState(false);
  let [m, x] = useState(false);
  useEffect(() => {
    x(!!document.fullscreenEnabled);
    let e = () => u(document.fullscreenElement === N.current);
    document.addEventListener('fullscreenchange', e);
    return () => document.removeEventListener('fullscreenchange', e);
  }, []);
  let z = useRef(null);
  let N = useRef(null);
  let E = lang === 'hu';
  let M = a < C.length ? a : 0;
  let S = M === 0 ? i[a === 0 ? 0 : a - C.length + 1] : undefined;
  let O = S ? `(max-width: 760px) max(100vw, ${Math.round((S.width * 78) / S.height)}svh), 100vw` : undefined;
  let B = C.length + Math.max(0, i.length - 1);
  let W = F[lang][M];
  useEffect(() => {
    let e = N.current;
    if (!e) {
      return;
    }
    let t = window.matchMedia('(min-width: 760px) and (prefers-reduced-motion: no-preference)');
    let i = 0;
    function s() {
      i = 0;
      if (t.matches && e && window.scrollY < e.offsetHeight + 100) {
        e.style.setProperty('--travel', `${Math.max(window.scrollY, 0) * 0.15}px`);
      }
    }
    function n() {
      if (!i && t.matches) {
        i = requestAnimationFrame(s);
      }
    }
    function a(i) {
      if (t.matches && i.pointerType === 'mouse' && e) {
        e.style.setProperty('--light-x', `${(i.clientX / window.innerWidth) * 100}%`);
        e.style.setProperty('--light-y', `${(i.clientY / e.offsetHeight) * 100}%`);
      }
    }
    window.addEventListener('scroll', n, {
      passive: true,
    });
    e.addEventListener('pointermove', a, {
      passive: true,
    });
    return () => {
      window.removeEventListener('scroll', n);
      e.removeEventListener('pointermove', a);
      cancelAnimationFrame(i);
    };
  }, []);
  return (
    <>
      <section
        className={`home-hero scene-${a}`}
        ref={N}
        aria-roledescription={E ? 'Lapozható bemutató' : 'Carousel'}
        aria-label={E ? 'Kiemelt alkotói területek' : 'Featured creative disciplines'}
      >
        <div className="hero-art" data-wide-portrait={S && S.category === 'portrait' && S.width > S.height ? 'true' : undefined} key={`art-${a}`}>
          <picture>
            {M === 0 && !S && (
              <>
                <source media="(max-width: 520px)" srcSet="/images/hero-organ-mobile.webp" />
                <source media="(max-width: 1000px)" srcSet="/images/hero-organ-tablet.webp" />
              </>
            )}
            <img
              src={S?.src ?? C[M]}
              srcSet={S?.srcSet}
              sizes={O}
              alt={S?.alt[lang] ?? ''}
              fetchPriority={a === 0 ? 'high' : 'auto'}
              width={S?.width ?? 1942}
              height={S?.height ?? 809}
            />
          </picture>
        </div>
        <div className="hero-shade" />
        <div className="hero-light" />
        <div className="hero-dust" aria-hidden="true">
          {Array.from(
            {
              length: 9,
            },
            (e, t) => (
              <i
                style={{
                  left: `${24 + ((t * 37) % 70)}%`,
                  top: `${20 + ((t * 19) % 72)}%`,
                  animationDelay: `${-(t * 1.6)}s`,
                }}
                key={t}
              />
            ),
          )}
        </div>
        <div className="hero-frame site-width">
          <div className="hero-copy" aria-live="polite" aria-atomic="true" key={`copy-${a}`}>
            <span className="hero-kicker">
              <i />
              {W.eyebrow}
            </span>
            <h1 className={M === 0 ? 'hero-name' : ''}>{W.title}</h1>
            <p className="hero-roles">
              {W.subtitle.split(' · ').map((t, i) => (
                <span key={t}>
                  {i > 0 && <b aria-hidden="true">·</b>}
                  {M === 0 ? (
                    <Link href={`/${lang}/${I[i]}`} prefetch={false}>
                      {t}
                    </Link>
                  ) : (
                    t
                  )}
                </span>
              ))}
            </p>
            <p className="hero-motto">{W.quote}</p>
            <div className="hero-actions">
              <Link
                prefetch={false}
                className="gold-button"
                onMouseMove={T}
                onMouseLeave={q}
                onClick={async (e) => {
                  if (M === 0 && document.fullscreenElement) {
                    e.preventDefault();
                    await document.exitFullscreen();
                    location.hash = 'universe';
                    document.getElementById('universe')?.scrollIntoView();
                  }
                }}
                href={M === 0 ? '#universe' : `/${lang}/${chapters[M].id}`}
              >
                {W.action}
                <ArrowRight size={17} strokeWidth={1.6} />
              </Link>
              <Link prefetch={false} className="outline-button" onMouseMove={T} onMouseLeave={q} href={`/${lang}/contact`}>
                {E ? 'Kapcsolat' : 'Contact'}
                <ArrowUpRight size={15} strokeWidth={1.5} />
              </Link>
            </div>
          </div>
          {S && <p className="hero-photo-credit">{[S.caption[lang], S.credit].filter(Boolean).join(' · ')}</p>}
          <div className="hero-console">
            <button
              type="button"
              className={`sound-toggle ${o ? 'playing' : ''}`}
              onClick={async function () {
                let e = z.current;
                if (e) {
                  if (!e.paused) {
                    e.pause();
                    return;
                  }
                  try {
                    e.volume = 0.32;
                    await e.play();
                    d(false);
                  } catch {
                    d(true);
                  }
                }
              }}
              aria-pressed={o}
              title={o ? (E ? 'Hangkép BE – kikapcsolás' : 'Soundscape ON – turn off') : E ? 'Hangkép KI – bekapcsolás' : 'Soundscape OFF – turn on'}
            >
              <span className="sound-bars" aria-hidden="true">
                {[5, 10, 16, 8, 13, 6, 9].map((e, t) => (
                  <i
                    style={{
                      height: e,
                      animationDelay: `${-(t * 0.21)}s`,
                    }}
                    key={t}
                  />
                ))}
              </span>
              <span>{c ? (E ? 'Újrapróbálás' : 'Retry') : E ? 'Hangkép' : 'Soundscape'}</span>
              <span className="sound-state">{o ? (E ? 'BE' : 'ON') : E ? 'KI' : 'OFF'}</span>
            </button>
            <audio ref={z} src="/audio/organ-study.mp3" preload="none" loop={true} onPlay={() => l(true)} onPause={() => l(false)} />
            <a className="scroll-hint" href="#universe">
              <span />
              {E ? 'Görgess' : 'Scroll'}
              <ArrowDown size={12} />
            </a>
            <div className="scene-controls">
              {m && (
                <button
                  className="expand-view"
                  type="button"
                  title={h ? (E ? 'Teljes képernyő bezárása' : 'Exit full screen') : E ? 'Teljes képernyő' : 'Full screen'}
                  aria-label={h ? (E ? 'Teljes képernyő bezárása' : 'Exit full screen') : E ? 'Teljes képernyő' : 'Full screen'}
                  onClick={async function () {
                    try {
                      if (document.fullscreenElement) {
                        await document.exitFullscreen();
                      } else {
                        await N.current?.requestFullscreen();
                      }
                    } catch {
                      x(false);
                    }
                  }}
                >
                  {h ? <Minimize size={13} /> : <Maximize size={13} />}
                </button>
              )}
              <span className="scene-index">
                <strong>{String(a + 1).padStart(2, '0')}</strong>
                <i />
                {String(B).padStart(2, '0')}
              </span>
              <button aria-label={E ? 'Előző jelenet' : 'Previous scene'} onClick={() => r((a + B - 1) % B)}>
                <ChevronLeft size={16} />
              </button>
              <button aria-label={E ? 'Következő jelenet' : 'Next scene'} onClick={() => r((a + 1) % B)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>
      <section id="universe" className="universe-section site-width" aria-labelledby="universe-title">
        <header className="universe-heading">
          <div>
            <div className="section-kicker">
              <i />
              {E ? 'Felfedezés' : 'Explore'}
            </div>
            <h2 id="universe-title">{E ? 'Alkotói univerzum' : 'Creative universe'}</h2>
          </div>
          <div className="chapter-count">
            <i />
            {E ? 'Öt fejezet' : 'Five chapters'}
          </div>
        </header>
        <div className="universe-grid">
          {chapters.map((t, i) => {
            let ChapterIcon = P[i];
            return (
              <Link prefetch={false} href={`/${lang}/${t.id}`} className={`world-tile tile-${t.id}`} key={t.id}>
                <img
                  src={`/images/${t.id}.webp`}
                  srcSet={`/images/${t.id}-small.webp 384w, /images/${t.id}.webp 768w`}
                  sizes="(max-width:760px) 44vw, 23vw"
                  width="768"
                  height="512"
                  alt=""
                  loading="lazy"
                />
                <div className="tile-shade" />
                <div className="tile-key">
                  <span>0{i + 1}</span>
                  <i />
                  <ChapterIcon size={16} strokeWidth={1.35} />
                </div>
                <div className="tile-text">
                  <h3>{t.title}</h3>
                  <span>{t[lang]}</span>
                </div>
                <span className="tile-arrow">
                  <ArrowUpRight size={19} strokeWidth={1.4} />
                </span>
              </Link>
            );
          })}
        </div>
        <ArchiveLinks lang={lang} />
      </section>
      <Journey lang={lang} />
    </>
  );
}

export default HomePage;
