'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpRight, Check, Copy } from 'lucide-react';
import { format, name, say, tr, ui } from '@/i18n';
import { usePhotos } from '../lib/publicData';
import { moving } from '@/motion/state';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

let c = tr('Egressy Béni Konzervatórium', 'Egressy Béni Conservatoire');
let d = tr('Liszt Ferenc Zeneművészeti Egyetem', 'Liszt Ferenc Academy of Music');
let h = tr('2027-től · Tervek', 'From 2027 · Plans');
let m = tr('Csepeli református templom', 'Csepel Reformed Church');
let p = {
  start: '2025-11-03',
  end: '2025-11-06',
  city: 'New York',
  institution: 'The Juilliard School',
  teacher: 'Paul Jacobs',
  type: tr('Szakmai látogatás', 'Professional visit'),
  lesson: tr('Egyéni orgonaóra', 'One-to-one organ lesson'),
};
p.period = tr(format.range('hu', p.start, p.end), format.range('en', p.start, p.end));
/** A day as a year with its fraction, for the ruler of the timeline. */
const inYears = (day) => +day.slice(0, 4) + (+day.slice(5, 7) - 1) / 12;
/**
 * The stations of the timeline. `years` says where a station lies on the ruler: [from, to], where a missing end
 * means that it is still going on, and the same year twice a single moment. They repeat what `period` says.
 */
let g = [
  {
    id: 'egressy',
    years: [2009, 2019],
    period: tr('2009–2019', '2009–2019'),
    shortTitle: tr('Konzervatórium', 'Conservatoire'),
    title: c,
    text: tr(
      'Kis Benedek 2009 és 2019 között az Egressy Béni Konzervatóriumban folytatta zenei tanulmányait.',
      'From 2009 to 2019, Benedek Kis studied music at the Egressy Béni Conservatoire.',
    ),
  },
  {
    id: 'csepel',
    years: [2019],
    period: tr('2019 óta', 'Since 2019'),
    shortTitle: tr('Kántori szolgálat', 'Organist and cantor'),
    title: m,
    text: tr(
      '2019 óta a csepeli református templom orgonistája és kántora. A gyülekezeti ének és a liturgikus orgonajáték folyamatosan jelen van zenei életében.',
      'He has been organist and cantor at Csepel Reformed Church since 2019. Congregational singing and liturgical organ playing are a constant part of his musical life.',
    ),
    href: 'gallery',
    link: tr('Orgonaképek a galériában', 'Organ photographs in the gallery'),
  },
  {
    id: 'egyhaz-zene-ba',
    years: [2019, 2022],
    period: tr('2019–2022', '2019–2022'),
    shortTitle: tr('Egyházzene BA', 'Church Music BA'),
    title: tr('Egyházzene BA, orgona főtárgy', 'BA in Church Music (principal study: organ)'),
    text: tr(
      'A Liszt Ferenc Zeneművészeti Egyetemen 2019 és 2022 között tanult egyházzene alapszakon, orgona főtárggyal. BA-diplomáját 2022-ben szerezte meg.',
      'He studied Church Music at the Liszt Ferenc Academy of Music from 2019 to 2022, with organ as his principal study. He received his BA in 2022.',
    ),
  },
  {
    id: 'egyhaz-zene-ma',
    years: [2025, 2026],
    period: tr('2025', '2025'),
    shortTitle: tr('Egyházzene MA', 'Church Music MA'),
    title: tr('Egyházzene MA, orgona főtárgy', 'MA in Church Music (principal study: organ)'),
    text: tr(
      '2025-ben egyházzene MA-diplomát szerzett a Liszt Ferenc Zeneművészeti Egyetemen, orgona főtárggyal.',
      'He earned his MA in Church Music at the Liszt Ferenc Academy of Music in 2025, with organ as his principal study.',
    ),
  },
  {
    id: 'new-york-2025',
    years: [inYears(p.start), inYears(p.start)],
    period: p.period,
    shortTitle: tr('New York', 'New York'),
    title: tr('Szakmai látogatás a Juilliardon', 'A professional visit to Juilliard'),
    text: tr(
      'A New York-i szakmai látogatás során egyéni orgonaórán vett részt Paul Jacobsnál a Juilliard Schoolban.',
      'During his visit to New York, he had a one-to-one organ lesson with Paul Jacobs at The Juilliard School.',
    ),
    href: '#juilliard',
    link: tr('A látogatás részletei', 'More about the visit'),
  },
  {
    id: 'alkotas-2026',
    years: [2026, 2027],
    period: tr('2026', '2026'),
    shortTitle: tr('Irodalom és technológia', 'Writing and technology'),
    title: tr('Írás és kreatív technológia', 'Writing and creative technology'),
    text: tr(
      'Írói munkájával párhuzamosan a zenetanulást és a mindennapi életminőséget támogató technológiai projekteken dolgozik.',
      'Alongside his writing, he is developing technology projects that support music learning and everyday quality of life.',
    ),
    href: 'innovation',
    link: tr('Az Innovációs labor projektjei', 'Explore the Innovation Lab'),
  },
  {
    id: 'tervek-2027',
    years: [2027],
    period: h,
    shortTitle: tr('Alkotói irányok', 'Creative directions'),
    title: tr('A műfajokon átívelő pálya folytatása', 'Continuing a multidisciplinary career'),
    text: tr(
      'A következő időszakra további tanulmányokat és nemzetközi orgonaművészeti együttműködéseket tervez.',
      'For the next stage of his career, he is planning further study and international collaborations as an organist.',
    ),
    href: '#plans',
    link: tr('Továbbtanulási és alkotói tervek', 'Plans for study and creative work'),
  },
];
let u = {
  city: 'Budapest',
  institutions: {
    egressy: c,
    academy: d,
    church: m,
  },
  intro: tr(
    'Budapesten él és alkot. Munkájában az orgona és a zeneszerzés mellett az irodalom és a kreatív technológia is önálló teret kap.',
    'Based in Budapest, he works across organ performance, composition, literature and creative technology.',
  ),
  practice: [
    tr(
      'A Liszt Ferenc Zeneművészeti Egyetemen egyházzenét tanult, orgona főtárggyal. BA-diplomáját 2022-ben, MA-diplomáját 2025-ben szerezte meg.',
      'He studied Church Music at the Liszt Ferenc Academy of Music with organ as his principal study, earning his BA in 2022 and his MA in 2025.',
    ),
    tr(
      'Orgonistaként a liturgikus szolgálatban, a szólójátékban, a kamarazenei együttműködésekben és a kórusmunkában egyaránt tapasztalatot szerzett. A csepeli kántori szolgálat mellett önálló zenei és alkotói projekteken dolgozik, és nemzetközi művészeti kapcsolatokat épít.',
      'As an organist, he has experience of playing for services, solo performance, chamber music and work with choirs. Alongside his post as cantor in Csepel, he pursues musical and creative projects of his own and is building international artistic connections.',
    ),
    tr(
      'Zeneszerzőként a szimfonikus hangszínek, az orgona, a kamarazene és a filmzene foglalkoztatják. A zenei dramaturgia és a történetmesélés számára a zeneszerzés és az írás közös kérdése.',
      'As a composer, he is drawn to orchestral colour, the organ, chamber music and film music. Musical dramaturgy and storytelling are questions that his composing and his writing share.',
    ),
    tr(
      'Technológiai és pedagógiai munkájában azt vizsgálja, hogyan segítheti a mesterséges intelligencia a repertoárból kiinduló zenetanulást és a mindennapi élet szervezését.',
      'In technology and education, he explores how artificial intelligence can support repertoire-based music learning and the organisation of everyday life.',
    ),
  ],
  mentor: {
    name: tr('Pálúr János', 'János Pálúr'),
    relationship: tr('Orgonatanulmányok és művészi mentorálás', 'Organ studies and artistic mentorship'),
  },
  contacts: [
    tr('Bódiss Tamás', 'Tamás Bódiss'),
    tr('Tóka Ágoston', 'Ágoston Tóka'),
    tr('Pétery Dóra', 'Dóra Pétery'),
    tr('Horváth Márton Levente', 'Márton Levente Horváth'),
    tr('Lénárt Linda', 'Linda Lénárt'),
  ],
  future: {
    period: h,
    title: tr('A következő fejezet', 'The next chapter'),
    lead: tr(
      '2027-től azt tervezi, hogy párhuzamosan építi tovább előadói, zeneszerzői, írói és technológiai munkáját.',
      'From 2027, he plans to keep developing his work as a performer, composer, author and innovator side by side.',
    ),
    plans: [
      {
        title: tr('Továbbtanulás', 'Further study'),
        text: tr(
          'A Yale Institute of Sacred Music a további egyházzenei tanulmányok egyik lehetséges helyszíne.',
          'The Yale Institute of Sacred Music is one possibility he is considering for further study in church music.',
        ),
      },
      {
        title: tr('Nemzetközi projektek', 'International projects'),
        text: tr(
          'Tervei között szerepelnek nemzetközi orgonaművészeti együttműködések, valamint külföldi koncertek és művészeti projektek előkészítése.',
          'His plans include international collaborations as an organist, and preparing concerts and artistic projects abroad.',
        ),
      },
    ],
  },
};
let k = {
  kicker: tr('Szakmai életrajz', 'Biography'),
  imageAlt: tr('Orgonasípok meleg fényben', 'Organ pipes in warm light'),
  imageNote: tr('illusztráció', 'illustrative image'),
  practiceTitle: tr('Alkotói portré', 'Creative practice'),
  ties: tr('Szakmai kapcsolatok', 'Professional connections'),
  mentorLabel: tr('Tanulmányok és mentorálás', 'Study and mentorship'),
  visitTitle: tr('Egy orgonaóra New Yorkban', 'An organ lesson in New York'),
  visitText: tr(
    'Kis Benedek 2025. november 3. és 6. között szakmai látogatáson járt New Yorkban. A Juilliard Schoolban Paul Jacobs egyéni orgonaóráján vett részt.',
    'Benedek Kis was in New York on a professional visit from 3 to 6 November 2025. While there, he had a one-to-one organ lesson with Paul Jacobs at The Juilliard School.',
  ),
  visitLocation: tr('Az óra helyszíne', 'Venue for the lesson'),
  visitTeacher: tr('Az orgonaórát tartotta', 'Organ lesson with'),
  visitAnchor: tr('New York-i látogatás', 'New York visit'),
  futureAnchor: tr('Tervek 2027-től', 'Plans from 2027'),
  // The words of the timeline's own controls.
  previous: tr('Előző állomás', 'Previous milestone'),
  next: tr('Következő állomás', 'Next milestone'),
  stepping: tr('Léptetés az állomások között', 'Step through the milestones'),
  keys: tr('Billentyűzettel is', 'Keys'),
  or: tr('vagy', 'or'),
  backToTimeline: tr('Vissza a pályaívhez', 'Back to the timeline'),
  // For those who need the biography itself: a programme booklet, an announcement, an article.
  copyBiography: tr('Életrajz másolása', 'Copy biography'),
  biographyCopied: tr('Az életrajz a vágólapra került.', 'Biography copied.'),
};

/** The ruler of the timeline runs from the first station to a year past the last plan, so that what is still going on has room to run out. */
const FIRST = g[0].years[0];
const LAST = Math.ceil(Math.max(...g.flatMap((s) => s.years))) + 1;
const onRuler = (year) => (year - FIRST) / (LAST - FIRST);
const DECADES = [];
for (let year = Math.ceil(FIRST / 10) * 10; year < LAST; year += 10) DECADES.push(year);
const IDS = g.map((s) => s.id);
/** The places of this page that an address can name; only these are ever rewritten when the reader moves on. */
const PLACES = ['', '#timeline', '#juilliard', '#plans', ...IDS.map((id) => '#' + id)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** The height of the line the reader's eye is taken to be on: a station is reached when its top crosses it. */
const readingLine = () => clamp(innerHeight * 0.28, 135, 195);

/** The language the timeline last spoke in this tab, to know a change of language from any other arrival. */
let spoke = '';

function setPlace(hash) {
  if (location.hash === hash) return;
  try {
    history.replaceState(history.state, '', location.pathname + location.search + hash);
  } catch {}
}

function Timeline({ lang }) {
  let w = ui(lang);
  const section = useRef(null);
  const list = useRef(null);
  const picker = useRef(null);
  // Where a run of quick steps is heading while the page is still on its way there.
  const aim = useRef(null);
  // Whether the focus came into the timeline with the keyboard; asked at that moment, because a key pressed later
  // makes any focus look as if it had.
  const byKeys = useRef(false);
  // Whether the reader has just come over from this page in the other language.
  const turned = useRef(null);
  turned.current ??= spoke !== '' && spoke !== lang;
  const [active, setActive] = useState(0);
  // Whether the reader is among the stations at all: before the first of them and after the last, none is the current one to step from.
  const [within, setWithin] = useState(false);
  const [said, setSaid] = useState('');
  useEffect(() => {
    const root = section.current;
    const ol = list.current;
    if (!root || !ol) return;
    spoke = lang;
    const items = Array.from(ol.children);
    let asked = 0;
    let shown = 0;
    let inside = false;
    let settle = 0;
    function measure() {
      asked = 0;
      // Far from the window there is nothing to read off. The page itself is asked every time: a remembered
      // "far away" could be out of date (a link that lands here while the page is still being put together).
      const around = root.getBoundingClientRect();
      if (around.bottom < -160 || around.top > innerHeight + 160) {
        if (inside) setWithin((inside = false));
        return;
      }
      const line = readingLine();
      const tops = items.map((el) => el.getBoundingClientRect().top);
      const end = ol.getBoundingClientRect().bottom;
      let at = 0;
      for (let i = 0; i < tops.length && tops[i] <= line; i++) at = i;
      const run = Math.max(tops[tops.length - 1] - tops[0], 1);
      root.style.setProperty('--read-progress', clamp((line - tops[0]) / run).toFixed(4));
      if (inside !== (inside = tops[0] <= line && end > line)) setWithin(inside);
      if (at !== shown) setActive((shown = at));
    }
    // The address follows the reader, but only once the page has come to rest: a link that is on its way to
    // another part of the page must arrive there with its own address.
    function rest() {
      aim.current = null;
      if (!PLACES.includes(location.hash)) return;
      if (inside) setPlace('#' + IDS[shown]);
      else if (IDS.includes(location.hash.slice(1))) setPlace('');
    }
    function scroll() {
      asked ||= requestAnimationFrame(measure);
      clearTimeout(settle);
      settle = setTimeout(rest, 180);
    }
    // The list of the bar closes when the reader turns to anything else.
    const away = (e) => {
      if (picker.current?.open && !picker.current.contains(e.target)) picker.current.open = false;
    };
    // The rail stays beside the stations until the last of them has been read: the list keeps as much room below
    // that station as the rail is taller than it, so the two leave the window together.
    const rail = root.querySelector('.bio-timeline-rail');
    const last = items[items.length - 1];
    const landing = (el) =>
      (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + parseFloat(getComputedStyle(el).scrollMarginTop);
    const fit = () => {
      const held = getComputedStyle(rail);
      const room = held.position === 'sticky' ? rail.offsetHeight + parseFloat(held.top) - landing(last) - last.offsetHeight : 0;
      ol.style.setProperty('--bio-room', `${Math.max(0, Math.ceil(room))}px`);
    };
    const sized = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : undefined;
    sized?.observe(rail);
    sized?.observe(last);
    fit();
    addEventListener('scroll', scroll, { passive: true });
    addEventListener('resize', scroll);
    addEventListener('pointerdown', away, { passive: true });
    measure();
    // Arriving with a station in the address. From a link, on a page that is still finding its heights (fonts,
    // pictures), the station may have slipped from where the browser first put it: it is put back. So it is after a
    // change of language: the page has kept its height in pixels while every text changed its length, and the
    // header is back over what the reader had before their eyes. After a reload the reader is where they were,
    // somewhere within the station: only if it is no longer the one under the reading line is it brought back.
    // Anything the reader does ends it.
    const wanted = items[IDS.indexOf(location.hash.slice(1))];
    const linked = performance.now() < 5000 && performance.getEntriesByType?.('navigation')[0]?.type === 'navigate';
    const exact = linked || turned.current;
    let own = !!wanted;
    const stop = () => (own = false);
    const back = () => {
      if (!own) return;
      const top = wanted.getBoundingClientRect().top;
      const next = wanted.nextElementSibling?.getBoundingClientRect().top ?? Infinity;
      const lost = exact ? Math.abs(top - landing(wanted)) > 24 : top > readingLine() || next <= readingLine();
      if (lost) wanted.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    const timers = own ? [60, 300, 800, 1500].map((ms) => setTimeout(back, ms)) : [];
    const signs = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
    if (own) for (const sign of signs) addEventListener(sign, stop, { once: true, passive: true });
    return () => {
      cancelAnimationFrame(asked);
      clearTimeout(settle);
      timers.forEach(clearTimeout);
      sized?.disconnect();
      removeEventListener('scroll', scroll);
      removeEventListener('resize', scroll);
      removeEventListener('pointerdown', away);
      for (const sign of signs) removeEventListener(sign, stop);
    };
  }, []);

  /** Goes to a station: the page moves there, the address names it, and with `focus` it is read out as well. */
  function go(to, focus) {
    const el = list.current?.children[to];
    if (!el) return;
    aim.current = to;
    el.scrollIntoView({ block: 'start' });
    setPlace('#' + g[to].id);
    if (focus) el.focus({ preventScroll: true });
    else setSaid(`${say(w.label.position, { n: to + 1, total: g.length })} – ${g[to].period[lang]}: ${g[to].title[lang]}`);
    if (picker.current) picker.current.open = false;
  }
  // Seen from above the first station the next one is the first, and from below the last the previous one is the last.
  const here = within ? active : active === 0 ? -1 : g.length;
  const step = (by) => go((aim.current ?? here) + by, false);
  function keys(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && picker.current?.open) {
      picker.current.open = false;
      picker.current.querySelector('summary')?.focus();
      return;
    }
    const letter = { j: 1, k: -1 }[e.key.toLowerCase()];
    // The arrows keep scrolling the page for a reader who has only clicked into the text: they step for those
    // who came here with the keyboard.
    const arrow = byKeys.current ? { ArrowDown: 1, ArrowUp: -1 }[e.key] : undefined;
    const by = letter ?? arrow;
    if (!by || e.shiftKey) return;
    e.preventDefault();
    const held = Array.from(list.current.children).indexOf(e.target.closest?.('.bio-timeline-list > li'));
    go((held >= 0 ? held : (aim.current ?? here)) + by, true);
  }

  const now = g[active];
  const [from, to = LAST] = now.years;
  const position = say(w.label.position, { n: active + 1, total: g.length });
  const jumps = g.map((s, i) => (
    <a
      href={'#' + s.id}
      aria-current={active === i ? 'location' : undefined}
      data-past={i < active ? '' : undefined}
      onClick={() => picker.current && (picker.current.open = false)}
      key={s.id}
    >
      <span>{s.period[lang]}</span> {s.shortTitle[lang]}
    </a>
  ));
  const stepper = (where) => (
    <div className={`bio-stepper bio-stepper-${where}`} role="group" aria-label={k.stepping[lang]}>
      <button type="button" data-lean="4" aria-label={k.previous[lang]} aria-disabled={here <= 0 || undefined} onClick={() => step(-1)}>
        <ArrowUp size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <button type="button" data-lean="4" aria-label={k.next[lang]} aria-disabled={here >= g.length - 1 || undefined} onClick={() => step(1)}>
        <ArrowDown size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
  return (
    <section
      className="chapter-wrap bio-timeline"
      id="timeline"
      aria-labelledby="bio-timeline-heading"
      ref={section}
      onKeyDown={keys}
      onFocus={(e) => {
        byKeys.current = e.target.matches(':focus-visible');
        // Said on the page as well: the hint names the keys that step from here, and a station wears its ring only
        // when the keyboard (or a step) brought the focus to it, not after a click into its text.
        e.currentTarget.toggleAttribute('data-by-keys', byKeys.current);
        if (e.target.parentElement === list.current) e.target.toggleAttribute('data-by-keys', byKeys.current);
      }}
    >
      <div className="bio-timeline-rail">
        <h2 className="section-title" id="bio-timeline-heading">
          {w.label.about.timeline}
        </h2>
        {/* The same as the list of stations below says, for the eye: the years to scale, and where the reader is. */}
        <div className="bio-axis" aria-hidden="true">
          <p className="bio-axis-now">
            <span key={now.id}>{now.period[lang]}</span>
            <span>{position}</span>
          </p>
          <div className="bio-axis-rule" style={{ '--years': LAST - FIRST }}>
            {g.map((s, i) => (
              <i className="bio-axis-start" data-past={i <= active ? '' : undefined} style={{ '--at': onRuler(s.years[0]).toFixed(4) }} key={s.id} />
            ))}
            <div className="bio-axis-view">
              <i
                className="bio-axis-span"
                data-open={now.years.length < 2 ? '' : undefined}
                style={{ '--at': onRuler(from).toFixed(4), '--len': (onRuler(to) - onRuler(from)).toFixed(4) }}
              />
              <i className="bio-axis-here" style={{ '--at': onRuler(from).toFixed(4) }} />
            </div>
            {DECADES.map((year) => (
              <b style={{ '--at': onRuler(year).toFixed(4) }} key={year}>
                {year}
              </b>
            ))}
          </div>
        </div>
        <nav className="bio-timeline-nav" aria-label={w.a11y.timelineJump} data-glow="open">
          {jumps}
        </nav>
        <div className="bio-timeline-keys">
          {stepper('rail')}
          {/* Shown while the focus is in the timeline, where the keys work; the arrows only to those they step for. */}
          <p>
            {k.keys[lang]}{' '}
            <span className="bio-keys-arrows">
              <kbd>↑</kbd> <kbd>↓</kbd> {k.or[lang]}{' '}
            </span>
            <kbd>J</kbd> <kbd>K</kbd>
          </p>
        </div>
      </div>
      {/* On a narrow window the rail cannot stand beside the stations: this bar goes along above them instead. */}
      <div className="bio-timeline-bar">
        <details className="bio-timeline-picker" ref={picker}>
          <summary>
            <span className="bio-unseen">{w.a11y.timelineJump}: </span>
            <span className="bio-bar-date">{now.period[lang]}</span>
            <span className="bio-bar-title">{now.shortTitle[lang]}</span>
          </summary>
          <nav className="bio-timeline-options" aria-label={w.a11y.timelineJump}>
            {jumps}
          </nav>
        </details>
        {stepper('bar')}
        <i className="bio-bar-read" aria-hidden="true" />
      </div>
      <ol className="bio-timeline-list" ref={list}>
        {g.map((s, i) => (
          <li
            id={s.id}
            tabIndex={-1}
            data-active={active === i ? 'true' : undefined}
            data-past={i < active ? '' : undefined}
            aria-current={active === i ? 'step' : undefined}
            key={s.id}
          >
            <p className="bio-date">{s.period[lang]}</p>
            <h3>{s.title[lang]}</h3>
            <p>{s.text[lang]}</p>
            {s.href &&
              s.link &&
              (s.href.startsWith('#') ? (
                <a className="bio-link" href={s.href}>
                  {s.link[lang]} <span aria-hidden="true">↓</span>
                </a>
              ) : (
                <Link className="bio-link" href={`/${lang}/${s.href}`}>
                  {s.link[lang]} <span aria-hidden="true">↗</span>
                </Link>
              ))}
          </li>
        ))}
      </ol>
      <p className="bio-unseen" aria-live="polite">
        {said}
      </p>
    </section>
  );
}

/** What stands in the frame when there is no portrait to show: the organ, and the caption says that it is an illustration. */
const ORGAN = { src: '/images/hero-organ.webp', width: 1600, height: 680 };
const PORTRAIT_SIZES = '(max-width:760px) 90vw, 42vw';

/**
 * The portrait arrives like a still from a film: the frame is there at once, and the picture comes into it when it
 * is known which one it is (the studio's own portrait, or the organ when there is none) and it has been loaded.
 * The picture itself is never hidden or moved: a curtain in front of it does the arriving, so the browser can count
 * it as painted the moment it is there. Caption and description always belong to the picture in the frame.
 */
function Portrait({ lang, portraits }) {
  let w = ui(lang);
  const answer = usePhotos('about');
  const img = useRef(null);
  // An answer that does not come must not keep the frame empty.
  const [waited, setWaited] = useState(false);
  // The picture in the frame, and whether it has been loaded.
  const [shown, setShown] = useState(() => portraits[0] ?? null);
  const [arrived, setArrived] = useState(false);
  // A portrait whose file did not come: the organ stands in for it.
  const [failed, setFailed] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);
  // What should stand there as far as is known: the answer's portrait, or the organ when the answer says there is
  // none; without an answer the portrait the page was built with, and where there is none either, the organ once
  // the answer has failed or has taken too long.
  const known = answer ? (answer.photos[0] ?? ORGAN) : (portraits[0] ?? (answer === null || waited ? ORGAN : null));
  const wanted = known && known.src === failed ? ORGAN : known;
  const next = useRef(wanted);
  next.current = wanted;
  const at = shown?.src;
  useEffect(() => {
    const to = next.current;
    if (!to || to.src === at) return;
    // The first picture simply comes into the empty frame.
    if (!at) return setShown(to);
    // A later one (the answer came after the organ was already on show): the curtain comes down first, and the
    // pictures change places behind it, once the new one is there.
    setArrived(false);
    let here = true;
    const fetched = new Promise((done) => {
      const ahead = new Image();
      ahead.onload = ahead.onerror = done;
      ahead.sizes = PORTRAIT_SIZES;
      if (to.srcSet) ahead.srcset = to.srcSet;
      ahead.src = to.src;
    });
    const down = new Promise((done) => setTimeout(done, moving() ? 700 : 0));
    Promise.all([fetched, down]).then(() => here && setShown(to));
    return () => {
      here = false;
    };
  }, [wanted?.src, at]);
  useEffect(() => {
    // A picture that was there before this code ran has already had its load event.
    if (img.current?.complete && img.current.naturalWidth) setArrived(true);
  }, [at]);
  const organ = shown?.src === ORGAN.src;
  // The frame stands as a portrait does, whatever comes into it, so that nothing below it has to move when the
  // answer arrives; only a photograph that is known to lie on its side gets the lower frame.
  const tall = shown && !organ ? shown.height >= shown.width : true;
  const illustration = w.label.about.organDetail + ' · ' + k.imageNote[lang];
  return (
    <figure className={`kb-portrait bio-portrait${tall ? ' tall' : ''}`} data-arrival={arrived ? 'in' : 'wait'}>
      <div className="bio-still" data-tilt="3" data-glow>
        <div className="bio-still-move" data-parallax="0.06">
          {shown ? (
            <img
              ref={img}
              src={shown.src}
              srcSet={shown.srcSet}
              sizes={PORTRAIT_SIZES}
              alt={organ ? k.imageAlt[lang] : shown.alt[lang]}
              width={shown.width}
              height={shown.height}
              decoding="async"
              fetchPriority="high"
              onLoad={() => setArrived(true)}
              onError={() => (organ ? setArrived(true) : setFailed(shown.src))}
              key={shown.src}
            />
          ) : (
            // Until it is known which picture it is, the frame is empty; without scripts it never would be known.
            <noscript>
              <img src={ORGAN.src} alt={k.imageAlt[lang]} width={ORGAN.width} height={ORGAN.height} />
            </noscript>
          )}
        </div>
        <span className="bio-still-curtain" aria-hidden="true" />
        <span className="bio-still-marks" data-depth="16" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
      <figcaption>
        {!shown ? (
          <noscript>
            <span>{illustration}</span>
          </noscript>
        ) : organ ? (
          <span>{illustration}</span>
        ) : (
          <>
            <span>{shown.caption[lang]}</span>
            {shown.credit && <small>{say(w.media.gallery.credit, { name: shown.credit })}</small>}
          </>
        )}
      </figcaption>
    </figure>
  );
}

/**
 * The biography as plain text, for whoever has to print or announce it: the name, the callings and the paragraphs
 * of the page, in the language of the page. Where the clipboard cannot be written, the paragraphs are marked
 * instead, ready for the device's own Copy command.
 */
function TakeBiography({ lang }) {
  let w = ui(lang);
  const [told, tell] = useState('');
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!told) return;
    const t = setTimeout(() => (tell(''), setDone(false)), 6000);
    return () => clearTimeout(t);
  }, [told]);
  async function copy() {
    const text = [`${name(lang)} – ${w.meta.roles}`, u.intro[lang], ...u.practice.map((i) => i[lang])].join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      tell(k.biographyCopied[lang]);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.bio-prose'));
      const marked = getSelection();
      marked.removeAllRanges();
      marked.addRange(range);
      tell(w.status.textSelected);
    }
  }
  return (
    <div className="bio-take">
      <button type="button" className="bio-link" onClick={copy}>
        {done ? <Check size={15} strokeWidth={1.6} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.5} aria-hidden="true" />}
        {k.copyBiography[lang]}
      </button>
      <Link className="bio-link" href={`/${lang}/contact#press`} prefetch={false}>
        {w.nav.pressKit} <span aria-hidden="true">↗</span>
      </Link>
      <p aria-live="polite">{told}</p>
    </div>
  );
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

function AboutPage({ lang, portraits, timelinePhotos }) {
  let w = ui(lang);
  return (
    <article className="chapter kb-about bio-page">
      <header className="chapter-wrap bio-hero">
        <Scene form="opening" lift={-0.4} />
        <div className="bio-hero-copy">
          <p className="eyebrow">
            {k.kicker[lang]} <span aria-hidden="true">/</span> {u.city}
          </p>
          <Title className="chapter-title" text={name(lang)} letters />
          <p className="bio-roles">{w.meta.roles}</p>
          <p className="chapter-lead">{u.intro[lang]}</p>
          <nav className="bio-local-nav" aria-label={w.a11y.biographySections}>
            <a href="#timeline">{w.label.about.timeline}</a>
            <a href="#juilliard">{k.visitAnchor[lang]}</a>
            <a href="#plans">{k.futureAnchor[lang]}</a>
          </nav>
        </div>
        <Portrait lang={lang} portraits={portraits} />
      </header>
      <section className="chapter-wrap bio-text-band" aria-labelledby="bio-practice-heading">
        <div className="bio-text-head">
          <h2 id="bio-practice-heading" className="section-title">
            {k.practiceTitle[lang]}
          </h2>
          <TakeBiography lang={lang} />
        </div>
        <div className="bio-prose">
          {u.practice.map((i, at) => (
            <p key={i.hu}>
              <span className="bio-prose-no" aria-hidden="true">
                {ROMAN[at]}
              </span>
              {i[lang]}
            </p>
          ))}
        </div>
      </section>
      <Timeline lang={lang} />
      {timelinePhotos}
      <section className="bio-visit" id="juilliard" aria-labelledby="bio-visit-heading" data-glow>
        <div className="bio-visit-light" aria-hidden="true" />
        <div className="chapter-wrap bio-visit-inner">
          <div className="bio-visit-heading">
            <p className="eyebrow">
              {p.type[lang]} · {p.period[lang]}
            </p>
            <h2 id="bio-visit-heading" data-reveal="words">
              {k.visitTitle[lang]}
            </h2>
          </div>
          <div className="bio-visit-body">
            <p>{k.visitText[lang]}</p>
            <dl>
              <div>
                <dt>{k.visitLocation[lang]}</dt>
                <dd>{p.institution}</dd>
              </div>
              <div>
                <dt>{k.visitTeacher[lang]}</dt>
                <dd>{p.teacher}</dd>
              </div>
            </dl>
            <a className="bio-link bio-back" href="#new-york-2025">
              <span aria-hidden="true">↑</span> {k.backToTimeline[lang]}
            </a>
          </div>
        </div>
      </section>
      <section className="chapter-wrap bio-connections" aria-labelledby="bio-contacts-heading">
        <div className="bio-mentorship">
          <h2 className="section-title">{k.mentorLabel[lang]}</h2>
          <p className="bio-person">{u.mentor.name[lang]}</p>
          <p>{u.mentor.relationship[lang]}</p>
        </div>
        <div className="bio-contact-list">
          <h2 id="bio-contacts-heading" className="section-title">
            {k.ties[lang]}
          </h2>
          <ul>
            {u.contacts.map((i) => (
              <li key={i.hu}>{i[lang]}</li>
            ))}
          </ul>
        </div>
      </section>
      <section className="bio-future" aria-labelledby="bio-plans-heading" id="plans">
        {/* The single line of the first chapter, opening once more. */}
        <svg className="bio-opening" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true">
          {[1, 15, 29, 43, 57].map((y) => (
            <path d={`M0 1C420 1 560 ${y} 1000 ${y}`} key={y} />
          ))}
        </svg>
        <div className="chapter-wrap bio-future-grid">
          <div className="bio-future-head">
            <p className="eyebrow">{u.future.period[lang]}</p>
            <h2 id="bio-plans-heading" className="section-title">
              {u.future.title[lang]}
            </h2>
            <p className="chapter-lead">{u.future.lead[lang]}</p>
          </div>
          <div>
            <dl>
              {u.future.plans.map((i, at) => (
                <div data-reveal="rise" data-glow="open" key={i.title.hu}>
                  <dt>
                    <span className="bio-plan-no" aria-hidden="true">
                      {String(at + 1).padStart(2, '0')}
                    </span>
                    {i.title[lang]}
                  </dt>
                  <dd>{i.text[lang]}</dd>
                </div>
              ))}
            </dl>
            <div className="bio-future-ways">
              <Link className="outline-button" href={`/${lang}/contact?topic=collaboration`}>
                {w.action.discussCollaboration}
                <ArrowUpRight size={15} strokeWidth={1.5} aria-hidden="true" />
              </Link>
              <a className="bio-link bio-back" href="#tervek-2027">
                <span aria-hidden="true">↑</span> {k.backToTimeline[lang]}
              </a>
            </div>
          </div>
        </div>
      </section>
    </article>
  );
}

export default AboutPage;
