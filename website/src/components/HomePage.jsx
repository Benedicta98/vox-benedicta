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
import { pageNames, chapters } from '@/lib/chapters';
import { usePhotos } from '@/lib/publicData';
import Scene from '@/motion/Scene';
import { hear } from '@/motion/sound';
import Title from '@/motion/Title';

const passages = [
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
    scene: 'storm',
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
    scene: 'sea',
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
    scene: 'circuit',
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
    scene: 'library',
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
    scene: 'console',
    alt: {
      hu: 'Négymanuálos orgona játszóasztala, a pulton nyitott kottával',
      en: 'A four-manual organ console with an open score on the music desk',
    },
  },
];
const forms = { storm: ['sea', 0.12], sea: ['sea', -0.1], circuit: ['signal', 0], library: ['vault', 0], console: ['voices', 0] };

/** The five chapters as one film: each has the whole window, and the light passes from one to the next while you scroll. */
function Journey({ lang }) {
  return (
    <div className="journey">
      {passages.map((t) => (
        <section className={`chapter-scene journey-${t.id}`} aria-labelledby={`journey-${t.id}-title`} id={`journey-${t.id}`} key={t.id}>
          <Scene name={t.scene} alt={t.id === 'innovation' ? '' : t.alt[lang]} form={forms[t.scene][0]} lift={forms[t.scene][1]} />
          <div className="site-width journey-frame">
            <div className="journey-copy">
              <div className="journey-types" data-rise>
                <span>{t.section}</span>
                <i aria-hidden="true" />
                {t.subject[lang]}
              </div>
              <h2 id={`journey-${t.id}-title`} data-rise>
                {t.title[lang]}
              </h2>
              {t.id === 'philosophy' ? <blockquote data-rise>{t.passage[lang]}</blockquote> : <p data-rise>{t.passage[lang]}</p>}
              <Link className="text-link" href={`/${lang}/${t.path}`} prefetch={false} data-rise>
                {t.link[lang]} <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
            {t.id === 'innovation' && (
              <figure className="journey-score" data-rise>
                <img src={`/images/lab/irz-${lang}.webp`} alt={t.alt[lang]} loading="lazy" decoding="async" width={1020} height={518} />
              </figure>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Where we are in the film: a small staff at the edge of the window, whose note moves from line to line. */
function Staff({ lang }) {
  const [here, setHere] = useState(-1);
  useEffect(() => {
    const parts = passages.map((t) => document.getElementById(`journey-${t.id}`));
    const seen = new IntersectionObserver(
      () => {
        const middle = innerHeight / 2;
        setHere(
          parts.findIndex((x) => {
            const r = x.getBoundingClientRect();
            return r.top <= middle && r.bottom > middle;
          }),
        );
      },
      { rootMargin: '-49% 0px -49% 0px', threshold: [0, 0.01] },
    );
    parts.forEach((x) => seen.observe(x));
    return () => seen.disconnect();
  }, []);
  return (
    <nav
      className="staff"
      data-here={here >= 0 ? '' : undefined}
      aria-label={lang === 'hu' ? 'Öt fejezet' : 'Five chapters'}
      style={{ '--here': Math.max(here, 0) }}
    >
      {passages.map((t, i) => (
        <a href={`#journey-${t.id}`} aria-current={i === here ? 'location' : undefined} tabIndex={here >= 0 ? undefined : -1} key={t.id}>
          <span>{t.section}</span>
        </a>
      ))}
      <i aria-hidden="true" />
    </nav>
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
const slides = [
  ['organ', 'staff', -0.12],
  ['sea', 'sea', -0.12],
  ['circuit', 'signal', 0],
  ['library', 'vault', 0],
  ['console', 'voices', 0],
];
const roles = ['music#repertoire', 'music/vihar-es-tornado-szuletese', 'stories', 'innovation'];
const icons = [Music2, Feather, Orbit, Compass, GraduationCap];
const texts = {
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

function HomePage({ lang, portraits }) {
  const photos = usePhotos('home')?.photos ?? portraits;
  const [slide, setSlide] = useState(0);
  const [turned, setTurned] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [silent, setSilent] = useState(false);
  const [full, setFull] = useState(false);
  const [canFill, setCanFill] = useState(false);
  const audio = useRef(null);
  const hero = useRef(null);
  const hu = lang === 'hu';
  useEffect(() => {
    setCanFill(!!document.fullscreenEnabled);
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  // The first scene belongs to the artist's own photographs; further ones follow after the five worlds.
  const world = slide < slides.length ? slide : 0;
  const photo = world === 0 ? photos[slide === 0 ? 0 : slide - slides.length + 1] : undefined;
  const count = slides.length + Math.max(0, photos.length - 1);
  const text = texts[lang][world];
  const [scene, form, rise] = slides[world];
  // A portrait keeps its face free: the head stays whole, the five lines pass below the chin, and on a phone the words begin under it.
  const face = photo?.category === 'portrait';
  const wide = face && photo.width > photo.height;
  const lift = face ? -0.58 : rise;
  const turn = (by) => {
    setTurned(true);
    setSlide((slide + by + count) % count);
  };
  return (
    <div className="home">
      <section
        className={face ? 'home-hero mast face' : 'home-hero mast'}
        ref={hero}
        aria-roledescription={hu ? 'Lapozható bemutató' : 'Carousel'}
        aria-label={hu ? 'Kiemelt alkotói területek' : 'Featured creative disciplines'}
      >
        <Scene
          name={photo ? undefined : scene}
          photo={
            photo && {
              src: photo.src,
              srcSet: photo.srcSet,
              sizes: `max(100vw, ${Math.round((photo.width / photo.height) * 100)}vh)`,
              width: photo.width,
              height: photo.height,
              x: 0.5,
              y: face ? 0.3 : 0.55,
              px: wide ? 0.66 : 0.5,
              head: face ? 0.6 : undefined,
            }
          }
          alt={photo?.alt[lang] ?? ''}
          form={form}
          lift={lift}
          first={slide === 0}
        />
        <div className="hero-frame site-width">
          <div className="hero-copy" data-words aria-live={turned ? 'polite' : undefined} aria-atomic="true" key={slide}>
            <span className="hero-kicker">
              <i />
              {text.eyebrow}
            </span>
            <Title text={text.title} letters={world === 0} className={world === 0 ? 'hero-name' : ''} />
            <p className="hero-roles">
              {text.subtitle.split(' · ').map((t, i) => (
                <span key={t}>
                  {i > 0 && <b aria-hidden="true">·</b>}
                  {world === 0 ? (
                    <Link href={`/${lang}/${roles[i]}`} prefetch={false}>
                      {t}
                    </Link>
                  ) : (
                    t
                  )}
                </span>
              ))}
            </p>
            <p className="hero-motto">{text.quote}</p>
            <div className="hero-actions">
              <Link
                prefetch={false}
                className="gold-button"
                onClick={async (e) => {
                  if (world === 0 && document.fullscreenElement) {
                    e.preventDefault();
                    await document.exitFullscreen();
                    location.hash = 'universe';
                    document.getElementById('universe')?.scrollIntoView();
                  }
                }}
                href={world === 0 ? '#universe' : `/${lang}/${chapters[world].id}`}
              >
                {text.action}
                <ArrowRight size={17} strokeWidth={1.6} />
              </Link>
              <Link prefetch={false} className="outline-button" href={`/${lang}/contact`}>
                {hu ? 'Kapcsolat' : 'Contact'}
                <ArrowUpRight size={15} strokeWidth={1.5} />
              </Link>
            </div>
          </div>
          {photo && <p className="hero-photo-credit">{[photo.caption[lang], photo.credit].filter(Boolean).join(' · ')}</p>}
          <div className="hero-console">
            <button
              type="button"
              className={`sound-toggle ${playing ? 'playing' : ''}`}
              onClick={async () => {
                const a = audio.current;
                if (!a) return;
                if (!a.paused) {
                  a.pause();
                  return;
                }
                try {
                  hear(a, 0.32);
                  await a.play();
                  setSilent(false);
                } catch {
                  setSilent(true);
                }
              }}
              aria-pressed={playing}
              title={
                playing
                  ? hu
                    ? 'Hangkép BE – kikapcsolás'
                    : 'Soundscape ON – turn off'
                  : hu
                    ? 'Hangkép KI – bekapcsolás'
                    : 'Soundscape OFF – turn on'
              }
            >
              <span className="sound-bars" aria-hidden="true">
                {[5, 10, 16, 8, 13, 6, 9].map((height, i) => (
                  <i style={{ height, animationDelay: `${-(i * 0.21)}s` }} key={i} />
                ))}
              </span>
              <span>{silent ? (hu ? 'Újrapróbálás' : 'Retry') : hu ? 'Hangkép' : 'Soundscape'}</span>
              <span className="sound-state">{playing ? (hu ? 'BE' : 'ON') : hu ? 'KI' : 'OFF'}</span>
            </button>
            <audio ref={audio} src="/audio/organ-study.mp3" preload="none" loop onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
            <a className="scroll-hint" href="#universe">
              <span />
              {hu ? 'Görgess' : 'Scroll'}
              <ArrowDown size={12} />
            </a>
            <div className="scene-controls">
              {canFill && (
                <button
                  className="expand-view"
                  type="button"
                  title={full ? (hu ? 'Teljes képernyő bezárása' : 'Exit full screen') : hu ? 'Teljes képernyő' : 'Full screen'}
                  aria-label={full ? (hu ? 'Teljes képernyő bezárása' : 'Exit full screen') : hu ? 'Teljes képernyő' : 'Full screen'}
                  onClick={async () => {
                    try {
                      if (document.fullscreenElement) await document.exitFullscreen();
                      else await document.documentElement.requestFullscreen();
                    } catch {
                      setCanFill(false);
                    }
                  }}
                >
                  {full ? <Minimize size={13} /> : <Maximize size={13} />}
                </button>
              )}
              <span className="scene-index">
                <strong>{String(slide + 1).padStart(2, '0')}</strong>
                <i />
                {String(count).padStart(2, '0')}
              </span>
              <button type="button" aria-label={hu ? 'Előző jelenet' : 'Previous scene'} onClick={() => turn(-1)}>
                <ChevronLeft size={16} />
              </button>
              <button type="button" aria-label={hu ? 'Következő jelenet' : 'Next scene'} onClick={() => turn(1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>
      <section id="universe" className="universe-section site-width" aria-labelledby="universe-title">
        <Scene form="pipes" glow={0.55} />
        <header className="universe-heading">
          <div>
            <div className="section-kicker">
              <i />
              {hu ? 'Felfedezés' : 'Explore'}
            </div>
            <h2 id="universe-title" data-rise>
              {hu ? 'Alkotói univerzum' : 'Creative universe'}
            </h2>
          </div>
          <div className="chapter-count">
            <i />
            {hu ? 'Öt fejezet' : 'Five chapters'}
          </div>
        </header>
        <div className="universe-grid">
          {chapters.map((t, i) => {
            const Icon = icons[i];
            return (
              <Link prefetch={false} href={`/${lang}/${t.id}`} className={`world-tile tile-${t.id}`} style={{ '--i': i }} data-rise key={t.id}>
                <img
                  src={`/images/${t.id}.webp`}
                  srcSet={`/images/${t.id}-small.webp 384w, /images/${t.id}.webp 768w`}
                  sizes="(max-width:760px) 92vw, 40vw"
                  width="768"
                  height="512"
                  alt=""
                  loading="lazy"
                />
                <div className="tile-shade" />
                <div className="tile-key">
                  <span>0{i + 1}</span>
                  <i />
                  <Icon size={16} strokeWidth={1.35} />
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
      <Staff lang={lang} />
    </div>
  );
}

export default HomePage;
