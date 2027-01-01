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
import { name, pick, say, tr, ui } from '@/i18n';
import { pageNames, chapters } from '@/lib/chapters';
import Voyage from './Voyage';
import { useAddress } from '@/lib/keep';
import { Organ } from '@/lib/organ';
import { usePhotos } from '@/lib/publicData';
import Scene from '@/motion/Scene';
import { PORTRAIT, scenes } from '@/motion/scenes';
import { hear } from '@/motion/sound';
import { moving } from '@/motion/state';
import Title from '@/motion/Title';

/** The short name of a chapter, as the menus say it. */
const chapterName = (id, lang) => chapters.find((t) => t.id === id).title[lang];
/** A word of the interface as a pair, for the lists below. */
const word = (find) => tr(find(ui('hu')), find(ui('en')));

const passages = [
  {
    id: 'music',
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
      en: 'An original composition project by Benedek Kis. As a composer, he is drawn equally to symphonic sound and to the storytelling of film music.',
    },
    link: {
      hu: 'A zeneszerzői projekt',
      en: 'Explore the composition project',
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
      en: 'Writing and composition share one question: how does a story unfold? The rhythm of a sentence can leave room for anticipation, just as a rest does in music.',
    },
    link: {
      hu: 'Az írói világ',
      en: 'Explore Stories',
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
    subject: {
      hu: 'IRZ',
      en: 'IRZ',
    },
    title: {
      hu: 'Egy mű – négy nézőpont',
      en: 'One work, four perspectives',
    },
    passage: {
      hu: 'Hogyan épül a dallam néhány akkordra? Az IRZ interaktív bemutatójában a harmóniaváztól lépésenként juthatsz el a díszített dallamig.',
      en: 'How does a melody grow from a few chords? In the interactive IRZ demo, you start from the harmonic outline and build up, step by step, to the ornamented melody.',
    },
    link: {
      hu: 'Próbáld ki a harmóniai redukciót',
      en: 'Try harmonic reduction',
    },
    path: 'innovation/irz',
    scene: 'circuit',
    alt: {
      hu: 'Az IRZ harmóniai redukciót bemutató kottaképe',
      en: 'The score in the IRZ harmonic reduction demo',
    },
  },
  {
    id: 'philosophy',
    subject: word((w) => w.label.theme.humansAndAi),
    title: {
      hu: 'A szabadság mértéke',
      en: 'The measure of freedom',
    },
    passage: {
      hu: '„A technológiai fejlődés valódi sikere nem az, hogy az ember mennyivel többet képes dolgozni, hanem az, hogy mennyivel szabadabban képes élni.”',
      en: '“The true success of technological progress lies not in how much more people can work, but in how much more freely they can live.”',
    },
    link: {
      hu: 'Fedezd fel a témát',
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
    subject: {
      hu: 'Zenepedagógia',
      en: 'Music pedagogy',
    },
    title: {
      hu: 'Ugyanaz a mű, négy irányból',
      en: 'The same work, from four angles',
    },
    passage: {
      hu: 'Kis Benedek a tanítványaival egyetlen műből indul ki. Ugyanazt a zenét játsszák, hallják, továbbírják és rögtönözve is megszólaltatják. Ehhez készült az IRZ, a saját tanulási platformja.',
      en: 'Benedek Kis and his students start from a single work. They play it, listen to it, continue it on paper and improvise on it. IRZ, his own learning platform, was built for this.',
    },
    link: {
      hu: 'Az oktatási fejezet',
      en: 'Explore Education',
    },
    path: 'education',
    scene: 'console',
    alt: {
      hu: 'Négymanuálos orgona játszóasztala, a kottatartón nyitott kottával',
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
            {/* The words are one layer of the scene and drift against the picture; each of them arrives by itself, and leaves again when one scrolls back. */}
            <div className="journey-copy" data-parallax="-0.1">
              <div className="journey-types" data-reveal="rise">
                <span>{chapterName(t.id, lang)}</span>
                <i aria-hidden="true" />
                {t.subject[lang]}
              </div>
              <h2 id={`journey-${t.id}-title`} data-reveal="words">
                {t.title[lang]}
              </h2>
              {t.id === 'philosophy' ? <blockquote data-reveal="rise">{t.passage[lang]}</blockquote> : <p data-reveal="rise">{t.passage[lang]}</p>}
              <Link className="text-link" href={`/${lang}/${t.path}`} prefetch={false} data-reveal="rise">
                {t.link[lang]} <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
            {t.id === 'innovation' && (
              // It looks like the demo it shows, so a hand that reaches for it is taken there: by the link beside it, which the keyboard has anyway.
              <figure
                className="journey-score"
                data-parallax="0.05"
                onClick={(e) => e.currentTarget.previousElementSibling.querySelector('a').click()}
              >
                <img
                  src={`/images/lab/irz-${lang}.webp`}
                  alt={t.alt[lang]}
                  loading="lazy"
                  decoding="async"
                  width={1020}
                  height={609}
                  data-reveal="zoom"
                />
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
    <nav className="staff" data-here={here >= 0 ? '' : undefined} aria-label={ui(lang).a11y.chaptersOnPage} style={{ '--here': Math.max(here, 0) }}>
      {passages.map((t, i) => (
        <a
          href={`#journey-${t.id}`}
          aria-current={i === here ? 'location' : undefined}
          data-past={i < here ? '' : undefined}
          tabIndex={here >= 0 ? undefined : -1}
          key={t.id}
        >
          <span>{chapterName(t.id, lang)}</span>
        </a>
      ))}
      <i aria-hidden="true" />
      {/* The chapter by name, written along the edge: the links above already say it to whoever cannot see it. */}
      {here >= 0 && (
        <span className="staff-name" aria-hidden="true" key={here}>
          <span>{String(here + 1).padStart(2, '0')}</span>
          {chapterName(passages[here].id, lang)}
        </span>
      )}
    </nav>
  );
}
function ArchiveLinks({ lang }) {
  let t = ui(lang).nav.mediaArchive;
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
/** Said over the five worlds while the soundscape is on: a pipe that sounds is said to speak. */
const pipesSpeak = tr('A sípok megszólalnak', 'The pipes speak');
/** Where the tab keeps that the soundscape was on when the visitor left (as lib/keep.js names its drafts). */
const SOUND = 'draft:soundscape';
/** A page without the language it is written in. */
const unspoken = (path) => path.replace(/^\/(hu|en)(?=\/|$)/, '').replace(/\/$/, '');
/** Whether an address is the page in the window in the other language. */
const sameElsewhere = (path) => path !== location.pathname && unspoken(path) === unspoken(location.pathname);
/** What the hero says on each of its five scenes: the artist first, then the four other worlds under their own names. */
const texts = (lang) => {
  const t = pick(lang);
  const w = ui(lang);
  return [
    {
      eyebrow: t('Személyes alkotói portfólió', 'Personal creative portfolio'),
      title: name(lang),
      subtitle: w.meta.roles,
      quote: t('„Az alkotásnak nincsenek műfaji határai.”', '“Creativity knows no boundaries of genre.”'),
      action: t('Fedezd fel az alkotói univerzumot', 'Explore the creative universe'),
    },
    {
      eyebrow: `${name(lang)} / ${chapterName('stories', lang)}`,
      title: w.nav.chapter.stories.page,
      subtitle: t('Irodalom · zenei dramaturgia', 'Literature · Musical dramaturgy'),
      quote: t('A történetmesélés összeköti az írást és a zeneszerzést.', 'Storytelling connects writing and composition.'),
      action: t('Fedezd fel az írói világot', 'Explore Stories'),
    },
    {
      eyebrow: `${chapterName('innovation', lang)} / ${t('Kreatív technológia', 'Creative technology')}`,
      title: w.nav.chapter.innovation.page,
      subtitle: t('Zene · technológia · mesterséges intelligencia', 'Music · Technology · Artificial intelligence'),
      quote: t('„Egy mű – négy nézőpont.”', '“One work, four perspectives.”'),
      action: t('Fedezd fel a projekteket', 'Explore the projects'),
    },
    {
      eyebrow: `${chapterName('philosophy', lang)} / ${t('Gondolatok', 'Ideas')}`,
      title: chapterName('philosophy', lang),
      subtitle: t('Esszék · kreativitás · életminőség', 'Essays · Creativity · Quality of life'),
      quote: t('Hogyan segíthet a technológia szabadabban élni?', 'How can technology help us live more freely?'),
      action: t('Fedezd fel a témákat', 'Explore the topics'),
    },
    {
      eyebrow: `${chapterName('education', lang)} / ${t('Zenepedagógia', 'Music pedagogy')}`,
      title: chapterName('education', lang),
      subtitle: t('Orgonaoktatás · IRZ-módszer · digitális tanulás', 'Organ teaching · The IRZ method · Digital learning'),
      quote: t('Ne a motivációt erőltesd: alakítsd át a környezetet!', 'Don’t force motivation. Reshape the environment.'),
      action: t('Fedezd fel a módszert', 'Explore the method'),
    },
  ];
};

/** How wide a picture that fills the window is drawn: what the browser needs to know to choose among its files. */
const fill = (w, h) => `max(100vw, ${Math.round((w / h) * 100)}vh)`;
/**
 * Asks for the picture of a scene before it is turned to, the way motion/Scene.jsx will ask for it: the browser
 * chooses the same file, so the turn finds it (and its depth map) already here and never shows an empty frame.
 */
function askAhead(world, photo) {
  const img = new Image();
  // After everything the page in sight still waits for.
  img.fetchPriority = 'low';
  if (photo) {
    img.sizes = fill(photo.width, photo.height);
    if (photo.srcSet) img.srcset = photo.srcSet;
    img.src = photo.src;
    return [img];
  }
  const name = slides[world][0];
  const upright = matchMedia(PORTRAIT).matches;
  if (upright) img.src = `/scenes/${name}-p.webp`;
  else {
    img.sizes = fill(scenes[name].w, scenes[name].h);
    img.srcset = `/scenes/${name}-s.webp 1100w, /scenes/${name}.webp ${scenes[name].w}w`;
    img.src = `/scenes/${name}.webp`;
  }
  const depth = new Image();
  depth.fetchPriority = 'low';
  depth.src = `/scenes/${name}-${upright ? 'pd' : 'd'}.webp`;
  return [img, depth];
}

/**
 * What the five pipes of the front sound, left to right (MIDI). As on a real organ front the tallest, in the middle,
 * is the lowest, and the pairs at its sides are a tone apart. Together they are fifths upon fifths (G–D–A–E) with
 * no third: any of them agree with each other, and with the D minor of the soundscape whichever chord it is on.
 */
const NOTES = [62, 55, 50, 57, 64];
/** The organ of the examples (lib/organ.js) as it sounds in a church: a pipe speaks softly and dies away by itself. */
class Front extends Organ {
  /** Returns how to let the pipe go before its breath is over. */
  speak(midi) {
    const at = this.start();
    const wind = this.audio.createGain();
    const pipe = this.audio.createOscillator();
    pipe.setPeriodicWave(this.wave);
    pipe.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    // Every change approaches its value instead of jumping to it, so a pipe let go in the middle of its attack does not click.
    wind.gain.setValueAtTime(0, at);
    wind.gain.setTargetAtTime(0.055, at, 0.045);
    wind.gain.setTargetAtTime(0, at + 1.5, 0.5);
    pipe.connect(wind).connect(this.out);
    pipe.start(at);
    pipe.stop(at + 5);
    const entry = { wind, pipe };
    this.sounding.add(entry);
    pipe.onended = () => this.sounding.delete(entry);
    return () => this.audio && wind.gain.setTargetAtTime(0, this.audio.currentTime, 0.5);
  }
}

/** What stands on the n-th scene of the hero: one of the five worlds, or one of the artist's own photographs. */
const sceneAt = (n, photos) => {
  // The first scene belongs to the artist's own photographs; further ones follow after the five worlds.
  const world = n < slides.length ? n : 0;
  return { world, photo: world === 0 ? photos[n === 0 ? 0 : n - slides.length + 1] : undefined };
};

function HomePage({ lang, portraits }) {
  const answer = usePhotos('home');
  const photos = answer?.photos ?? portraits;
  // The scene lives in the address (?scene=2), so the other language opens on the same one.
  const [kept, setSlide] = useAddress('scene', '0');
  const [turned, setTurned] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [silent, setSilent] = useState(false);
  const [full, setFull] = useState(false);
  const [canFill, setCanFill] = useState(false);
  const audio = useRef(null);
  const hero = useRef(null);
  const words = useRef(null);
  const w = ui(lang);
  useEffect(() => {
    setCanFill(!!document.fullscreenEnabled);
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  const count = slides.length + Math.max(0, photos.length - 1);
  // A number the hero does not have (or does not have yet, while the photographs arrive) shows the first scene.
  const slide = /^\d+$/.test(kept) && +kept < count ? +kept : 0;
  const { world, photo } = sceneAt(slide, photos);
  const text = texts(lang)[world];
  const [scene, form, rise] = slides[world];
  // A portrait keeps its face free: the head stays whole, the five lines pass below the chin, and on a phone the words begin under it.
  // Until the photographs have answered, the opening is laid out as for a portrait, so that the words do not move when it comes.
  const face = photo ? photo.category === 'portrait' : world === 0 && answer === undefined;
  const wide = !!photo && face && photo.width > photo.height;
  const lift = face ? -0.58 : rise;
  const held = useRef(null);
  const turn = (by) => {
    // The words are written anew with every scene: whoever turns from one of their two buttons finds the same button under the hand again.
    const at = document.activeElement;
    held.current = words.current?.contains(at) ? (at.classList.contains('outline-button') ? '.outline-button' : '.gold-button') : null;
    setTurned(true);
    setSlide(String((slide + by + count) % count));
  };
  useEffect(() => {
    if (held.current) words.current?.querySelector(held.current)?.focus({ preventScroll: true });
    held.current = null;
  }, [slide]);

  // The arrow keys turn the scenes: from anywhere inside the hero, and from the page itself while the hero is what one looks at.
  const turning = useRef(turn);
  useEffect(() => {
    turning.current = turn;
  });
  useEffect(() => {
    const key = (e) => {
      const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!by || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el = hero.current;
      const at = document.activeElement;
      const inside = el.contains(at);
      const nowhere = !at || at === document.body || at.id === 'main-content';
      if (!inside && !(nowhere && el.getBoundingClientRect().bottom > innerHeight / 2)) return;
      // Never out of a field that uses these keys itself, and never behind the open menu.
      if (at?.matches?.('input, textarea, select, [contenteditable]') || document.documentElement.hasAttribute('data-menu')) return;
      e.preventDefault();
      turning.current(by);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  // On a touch screen a stroke to the side does the same; up and down remains the page's own.
  const stroke = useRef(null);
  const swipe = {
    onTouchStart: (e) => {
      const t = e.touches[0];
      stroke.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e) => {
      const from = stroke.current;
      stroke.current = null;
      if (!from) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - from.x;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(t.clientY - from.y) * 1.7) turn(dx < 0 ? 1 : -1);
    },
    onTouchCancel: () => {
      stroke.current = null;
    },
  };

  // The picture of the next scene is fetched while this one is looked at; of the one before too, once the visitor has begun to turn.
  const ahead = useRef(new Map());
  useEffect(() => {
    // Not for a visitor who has asked the browser to spare the line.
    if (navigator.connection?.saveData) return;
    const fetchThem = () => {
      for (const n of turned ? [slide + 1, slide - 1] : [slide + 1]) {
        const next = sceneAt((n + count) % count, photos);
        const what = next.photo?.src ?? slides[next.world][0];
        if (!ahead.current.has(what)) ahead.current.set(what, askAhead(next.world, next.photo));
      }
    };
    // The very first time only after the opening picture and the page's own files have had the line to themselves.
    const wait = setTimeout(fetchThem, turned ? 0 : 1800);
    return () => clearTimeout(wait);
  }, [slide, count, turned, photos]);

  // Where the browser cannot tie an animation to the scroll itself (home.css), the words are told how far they have left the window.
  useEffect(() => {
    if (window.CSS?.supports?.('animation-timeline: view()')) return;
    let asked = 0;
    let said = '';
    const measure = () => {
      asked = 0;
      const el = words.current;
      if (!el) return;
      // Where the words lie on the page, without the drift they are given here.
      let top = 0;
      for (let e = el; e; e = e.offsetParent) top += e.offsetTop;
      const gone = (moving() ? Math.min(1, Math.max(0, (scrollY + 90 - top) / el.offsetHeight)) : 0).toFixed(3);
      if (gone !== said) hero.current.style.setProperty('--gone', (said = gone));
    };
    const scroll = () => (asked ||= requestAnimationFrame(measure));
    measure();
    addEventListener('scroll', scroll, { passive: true });
    addEventListener('resize', scroll);
    return () => {
      removeEventListener('scroll', scroll);
      removeEventListener('resize', scroll);
      cancelAnimationFrame(asked);
    };
  }, []);

  // The pipes of the front answer the hand, but only while the visitor has the soundscape on.
  const front = useRef(null);
  const voices = useRef([]);
  const speak = (i) => {
    if (!playing || !front.current || voices.current[i]) return;
    voices.current[i] = front.current.speak(NOTES[i]);
  };
  const hush = (i) => {
    voices.current[i]?.();
    voices.current[i] = null;
  };
  useEffect(
    () => () => {
      const organ = front.current;
      front.current = null;
      organ?.silence();
      // Closed only after the last tone has died away, or it would end with a click.
      if (organ) setTimeout(() => organ.close(), 400);
    },
    [],
  );
  const begin = (from = 0) => {
    const a = audio.current;
    hear(a, 0.32);
    // The pipes get their wind here, under the visitor's own hand, as browsers want it. Without them the soundscape plays all the same.
    try {
      (front.current ??= new Front()).start();
    } catch {
      front.current = null;
    }
    if (from) a.currentTime = from;
    return a.play();
  };
  const sound = async () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    try {
      await begin();
      setSilent(false);
    } catch (e) {
      // A second click that takes the first one back ends the start as well (AbortError): nothing was refused.
      if (e?.name !== 'AbortError') setSilent(true);
    }
  };
  // The soundscape goes along into the other language: what was sounding when the visitor left for it plays on there from
  // the same bar. Where the browser wants a hand for that first, it simply stays off.
  const sounding = useRef(false);
  useEffect(() => {
    let kept = null;
    try {
      kept = JSON.parse(sessionStorage.getItem(SOUND));
      sessionStorage.removeItem(SOUND);
    } catch {}
    if (kept && kept.from !== lang && Date.now() - kept.at < 8000 && audio.current) begin(kept.time).catch(() => {});
  }, []);
  // A new page is scrolled to its top while this one is still here, and for that moment the hero would show its own
  // picture behind the page that arrives. Whoever leaves from further down therefore takes no picture of the hero along.
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let back = 0;
    const go = (e) => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.origin !== location.origin || a.pathname === location.pathname) return;
      // Only for this same page in the other language (see above): whoever leaves for another page has left the soundscape behind.
      try {
        if (sounding.current && sameElsewhere(a.pathname))
          sessionStorage.setItem(SOUND, JSON.stringify({ from: lang, at: Date.now(), time: audio.current?.currentTime ?? 0 }));
      } catch {}
      if (hero.current.getBoundingClientRect().bottom > 0) return;
      setLeaving(true);
      // Should the new page not come, the hero has its picture again.
      clearTimeout(back);
      back = setTimeout(() => setLeaving(false), 6000);
    };
    // Before the link itself has answered the click: afterwards it is too late to tell whether it leads away.
    document.addEventListener('click', go, true);
    return () => {
      document.removeEventListener('click', go, true);
      clearTimeout(back);
    };
  }, []);
  /** The tile one goes into is taken along as a picture of its own (home.css, world-open), so that it can open towards the new page. */
  const open = (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const tile = e.currentTarget;
    // One at a time: two pictures under the same name would call the whole passage off.
    for (const other of tile.parentElement.children) other.removeAttribute('data-opening');
    tile.setAttribute('data-opening', '');
    // Should the new page not come, the tile is itself again.
    setTimeout(() => tile.removeAttribute('data-opening'), 4000);
  };
  return (
    <div className="home">
      <section
        className={face ? 'home-hero mast face' : 'home-hero mast'}
        ref={hero}
        aria-roledescription={w.scene.carousel.role}
        aria-label={w.scene.carousel.label}
        {...swipe}
      >
        <Scene
          name={photo || leaving ? undefined : scene}
          photo={
            photo &&
            !leaving && {
              src: photo.src,
              srcSet: photo.srcSet,
              sizes: fill(photo.width, photo.height),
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
          <div className="hero-copy" data-words aria-live={turned ? 'polite' : undefined} aria-atomic="true" ref={words} key={slide}>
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
                {w.nav.contact}
                <ArrowUpRight size={15} strokeWidth={1.5} />
              </Link>
            </div>
          </div>
          {photo && (
            <p className="hero-photo-credit">
              {[photo.caption[lang], photo.credit && say(w.media.gallery.credit, { name: photo.credit })].filter(Boolean).join(' · ')}
            </p>
          )}
          <div className="hero-console">
            <button
              type="button"
              className={`sound-toggle ${playing ? 'playing' : ''}`}
              onClick={sound}
              aria-pressed={playing}
              title={playing ? w.scene.sound.turnOff : w.scene.sound.turnOn}
            >
              <span className="sound-bars" aria-hidden="true">
                {[5, 10, 16, 8, 13, 6, 9].map((height, i) => (
                  <i style={{ height, animationDelay: `${-(i * 0.21)}s` }} key={i} />
                ))}
              </span>
              <span>{silent ? w.action.tryAgain : w.scene.sound.label}</span>
              {/* The state is for the eye (the ear has aria-pressed); beside “Try again” it would say the wrong thing. */}
              {!silent && (
                <span className="sound-state" aria-hidden="true">
                  {playing ? w.status.on : w.status.off}
                </span>
              )}
            </button>
            <audio
              ref={audio}
              src="/audio/organ-study.mp3"
              preload="none"
              loop
              onPlay={() => {
                sounding.current = true;
                setPlaying(true);
              }}
              onPause={() => {
                sounding.current = false;
                setPlaying(false);
                front.current?.silence();
                voices.current = [];
              }}
            />
            {/* An ordinary link, for the hand, the keyboard and the address alike: where #organ lands is said once, in home.css. */}
            <a className="scroll-hint" href="#organ">
              <span />
              {w.action.scroll}
              <ArrowDown size={12} />
            </a>
            <div className="scene-controls">
              {canFill && (
                <button
                  className="expand-view"
                  type="button"
                  title={full ? w.scene.fullscreen.exit : w.scene.fullscreen.enter}
                  aria-label={full ? w.scene.fullscreen.exit : w.scene.fullscreen.enter}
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
              <span className="scene-index" role="img" aria-label={say(w.scene.carousel.position, { n: slide + 1, total: count })}>
                <strong>{String(slide + 1).padStart(2, '0')}</strong>
                <i />
                {String(count).padStart(2, '0')}
              </span>
              <button type="button" aria-label={w.scene.carousel.previous} aria-keyshortcuts="ArrowLeft" data-lean="5" onClick={() => turn(-1)}>
                <ChevronLeft size={16} />
              </button>
              <button type="button" aria-label={w.scene.carousel.next} aria-keyshortcuts="ArrowRight" data-lean="5" onClick={() => turn(1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>
      <Voyage lang={lang} />
      <section id="universe" className="universe-section site-width" aria-labelledby="universe-title">
        <Scene form="pipes" glow={0.55} />
        <header className="universe-heading">
          <div>
            <div className="section-kicker">
              <i />
              {w.action.explore}
            </div>
            <h2 id="universe-title" data-reveal="words">
              {w.nav.universe}
            </h2>
          </div>
          <div className="chapter-count">
            {playing && (
              <span className="pipes-live">
                <span className="sound-bars" aria-hidden="true">
                  {[6, 11, 8, 13, 7].map((height, i) => (
                    <i style={{ height, animationDelay: `${-(i * 0.23)}s` }} key={i} />
                  ))}
                </span>
                {pipesSpeak[lang]}
              </span>
            )}
            <i />
            {w.nav.fiveChapters}
          </div>
        </header>
        <div
          className="universe-grid"
          // Side by side like keys, the pipes can be walked with the arrow keys too.
          onKeyDown={(e) => {
            const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!by || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            const tiles = [...e.currentTarget.children];
            const next = tiles[tiles.indexOf(document.activeElement) + by];
            if (!next) return;
            e.preventDefault();
            next.focus();
          }}
        >
          {chapters.map((t, i) => {
            const Icon = icons[i];
            return (
              <Link
                prefetch={false}
                href={`/${lang}/${t.id}`}
                className={`world-tile tile-${t.id}`}
                style={{ '--i': i }}
                data-rise
                data-glow
                data-tilt="3"
                onPointerEnter={(e) => e.pointerType === 'mouse' && speak(i)}
                onPointerLeave={() => hush(i)}
                // A tap or a click focuses as well; the pipe answers only the focus that came by keyboard.
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && speak(i)}
                onBlur={() => hush(i)}
                onClick={open}
                key={t.id}
              >
                {/* Only the picture leans under the hand (data-tilt-plane): the words stay on the flat of the page, and sharp. */}
                <span className="tile-picture" data-tilt-plane>
                  <img
                    src={`/images/${t.id}.webp`}
                    srcSet={`/images/${t.id}-small.webp 384w, /images/${t.id}.webp 768w`}
                    sizes="(max-width:760px) 92vw, 40vw"
                    width="768"
                    height="512"
                    alt=""
                    loading="lazy"
                  />
                </span>
                <div className="tile-shade" />
                <div className="tile-key" data-depth="10">
                  <span>0{i + 1}</span>
                  <i />
                  <Icon size={16} strokeWidth={1.35} />
                </div>
                <div className="tile-text" data-depth="18">
                  <h3>{t.title[lang]}</h3>
                  <span>{t[lang]}</span>
                </div>
                <span className="tile-arrow" data-depth="26">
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
