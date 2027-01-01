'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { tr } from '../lib/tr';
import { usePhotos } from '../lib/publicData';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

let c = tr('Egressy Béni Konzervatórium', 'Egressy Béni Conservatory');
let d = tr('Liszt Ferenc Zeneművészeti Egyetem', 'Liszt Ferenc Academy of Music');
let h = tr('2027-től · Tervek', 'From 2027 · Plans');
let m = tr('Csepeli református templom', 'Reformed church in Csepel');
let p = {
  start: '2025-11-03',
  end: '2025-11-06',
  period: tr('2025. november 3–6.', '3–6 November 2025'),
  city: 'New York',
  institution: 'The Juilliard School',
  teacher: 'Paul Jacobs',
  type: tr('Szakmai látogatás', 'Professional visit'),
  lesson: tr('Egyéni orgonaóra', 'Individual organ lesson'),
};
let g = [
  {
    id: 'egressy',
    period: tr('2009–2019', '2009–2019'),
    shortTitle: tr('Konzervatórium', 'Conservatory'),
    title: c,
    text: tr(
      'Kis Benedek 2009 és 2019 között az Egressy Béni Konzervatóriumban folytatta zenei tanulmányait.',
      'From 2009 to 2019, Kis Benedek studied music at the Egressy Béni Conservatory.',
    ),
  },
  {
    id: 'csepel',
    period: tr('2019 óta', 'Since 2019'),
    shortTitle: tr('Kántori szolgálat', 'Church music'),
    title: m,
    text: tr(
      '2019 óta a csepeli református templom orgonistája és kántora. A gyülekezeti ének és a liturgikus orgonajáték folyamatosan jelen van zenei életében.',
      'He has served as organist and cantor at the Reformed church in Csepel since 2019. Congregational singing and liturgical organ playing remain part of his musical practice.',
    ),
    href: 'gallery',
    link: tr('Orgonaképek a galériában', 'Organ photographs in the gallery'),
  },
  {
    id: 'egyhaz-zene-ba',
    period: tr('2019–2022', '2019–2022'),
    shortTitle: tr('Egyházzene BA', 'Church Music BA'),
    title: tr('Egyházzene BA, orgona főtárgy', 'BA in Church Music, principal study in organ'),
    text: tr(
      'A Liszt Ferenc Zeneművészeti Egyetemen 2019 és 2022 között tanult egyházzene alapszakon, orgona főtárggyal. BA-diplomáját 2022-ben szerezte meg.',
      'He studied Church Music at the Liszt Ferenc Academy of Music from 2019 to 2022, majoring in organ. He received his BA in 2022.',
    ),
  },
  {
    id: 'egyhaz-zene-ma',
    period: tr('2025', '2025'),
    shortTitle: tr('Egyházzene MA', 'Church Music MA'),
    title: tr('Egyházzene MA, orgona főtárgy', 'MA in Church Music, principal study in organ'),
    text: tr(
      '2025-ben egyházzene MA-diplomát szerzett a Liszt Ferenc Zeneművészeti Egyetemen, orgona főtárggyal.',
      'He earned his MA in Church Music at the Liszt Ferenc Academy of Music in 2025, with organ as his principal study.',
    ),
  },
  {
    id: 'new-york-2025',
    period: p.period,
    shortTitle: tr('New York', 'New York'),
    title: tr('Szakmai látogatás a Juilliardon', 'A professional visit to Juilliard'),
    text: tr(
      'A New York-i szakmai látogatás során egyéni orgonaórán vett részt Paul Jacobsnál a The Juilliard Schoolban.',
      'During his visit to New York, he took an individual organ lesson with Paul Jacobs at The Juilliard School.',
    ),
    href: '#juilliard',
    link: tr('A látogatás részletei', 'Visit details'),
  },
  {
    id: 'alkotas-2026',
    period: tr('2026', '2026'),
    shortTitle: tr('Irodalom és technológia', 'Writing and technology'),
    title: tr('Írás és kreatív technológia', 'Writing and creative technology'),
    text: tr(
      'Írói munkájával párhuzamosan a zenetanulást és a mindennapi életminőséget támogató technológiai projekteken dolgozik.',
      'Alongside his writing, he is developing technology projects that explore music learning and quality of life.',
    ),
    href: 'innovation',
    link: tr('Az Innovációs labor projektjei', 'Explore the Innovation Lab'),
  },
  {
    id: 'tervek-2027',
    period: h,
    shortTitle: tr('Alkotói irányok', 'Creative directions'),
    title: tr('A műfajokon átívelő pálya folytatása', 'Continuing a multidisciplinary career'),
    text: tr(
      'A következő időszakra további tanulmányokat és nemzetközi orgonaművészeti együttműködéseket tervez.',
      'He is considering further study and planning international organ collaborations for the next stage of his career.',
    ),
    href: '#plans',
    link: tr('Továbbtanulási és alkotói tervek', 'Further study and creative plans'),
  },
];
let u = {
  name: 'Kis Benedek',
  city: 'Budapest',
  institutions: {
    egressy: c,
    academy: d,
    church: m,
  },
  roles: tr('Orgonista · Zeneszerző · Író · Innovátor', 'Organist · Composer · Author · Innovator'),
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
      'Orgonistaként a liturgikus szolgálat, a szólójáték, a kamarazenei együttműködések és a kórusmunka egyaránt része szakmai hátterének. A csepeli kántori szolgálat mellett önálló zenei és alkotói projekteken dolgozik, és nemzetközi művészeti kapcsolatokat épít.',
      'His musical background spans liturgical service, solo organ playing, chamber collaborations and choral work. Alongside his work as a cantor in Csepel, he pursues independent musical and creative projects and is developing international artistic contacts.',
    ),
    tr(
      'Zeneszerzőként a szimfonikus hangszínek, az orgona, a kamarazene és a filmzene foglalkoztatják. A zenei dramaturgia és a történetmesélés a kompozíció és az írás közös kérdései számára.',
      'As a composer, he is interested in symphonic colours, the organ, chamber music and film scoring. Musical dramaturgy and storytelling connect his work in composition and fiction.',
    ),
    tr(
      'Technológiai és pedagógiai munkájában azt vizsgálja, hogyan segítheti a mesterséges intelligencia a repertoárból kiinduló zenetanulást és a mindennapi élet szervezését.',
      'In technology and education, he explores how AI can support repertoire-based music learning and the organisation of daily life.',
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
      '2027-től az előadói, zeneszerzői, írói és technológiai munka párhuzamos továbbépítését tervezi.',
      'From 2027, he plans to continue developing his work as a performer, composer, author and innovator in parallel.',
    ),
    plans: [
      {
        title: tr('Továbbtanulás', 'Further study'),
        text: tr(
          'A Yale Institute of Sacred Music a további egyházzenei tanulmányok egyik lehetséges helyszíne.',
          'The Yale Institute of Sacred Music is one possibility he is considering for further study in sacred music.',
        ),
      },
      {
        title: tr('Nemzetközi projektek', 'International projects'),
        text: tr(
          'Tervei között szerepelnek nemzetközi orgonaművészeti együttműködések, valamint külföldi koncertek és művészeti projektek előkészítése.',
          'His plans include international organ collaborations and the preparation of concerts and artistic projects abroad.',
        ),
      },
    ],
  },
};
let k = {
  kicker: tr('Szakmai életrajz', 'Professional biography'),
  imageAlt: tr('Orgonasípok meleg fényben', 'Organ pipes in warm light'),
  imageCredit: tr('Orgonarészlet · szerkesztői illusztráció', 'Organ detail · editorial illustration'),
  practiceTitle: tr('Alkotói portré', 'Creative practice'),
  timelineTitle: tr('Pályaív', 'Career timeline'),
  timelineNav: tr('Ugrás a pályaív egy állomásához', 'Jump to a career milestone'),
  ties: tr('Szakmai kapcsolatok', 'Professional connections'),
  mentorLabel: tr('Tanulmányok és mentorálás', 'Study and mentorship'),
  visitTitle: tr('Egy orgonaóra New Yorkban', 'An organ lesson in New York'),
  visitText: tr(
    'Kis Benedek 2025. november 3–6. között szakmai látogatáson járt New Yorkban. A The Juilliard Schoolban Paul Jacobs egyéni orgonaóráján vett részt.',
    'Kis Benedek visited New York from 3 to 6 November 2025. During this professional visit, he took one individual organ lesson with Paul Jacobs at The Juilliard School.',
  ),
  visitLocation: tr('Az óra helyszíne', 'Venue for the lesson'),
  visitTeacher: tr('Az orgonaórát tartotta', 'Organ lesson with'),
  visitAnchor: tr('New York-i látogatás', 'New York visit'),
  futureAnchor: tr('Tervek 2027-től', 'Plans from 2027'),
  contact: tr('Együttműködési megkeresés', 'Discuss a collaboration'),
};
function Timeline({ lang }) {
  let i = useRef(null);
  let [t, a] = useState(g[0].id);
  useEffect(() => {
    let e = i.current;
    if (!e) {
      return;
    }
    let t = Array.from(e.children);
    let r = 0;
    let n = true;
    function s() {
      r = 0;
      if (!e || !n) {
        return;
      }
      let i = Math.min(195, Math.max(135, window.innerHeight * 0.28));
      let s = t.map((e) => e.getBoundingClientRect().top);
      let o = 0;
      for (let e = 0; e < s.length && !(s[e] > i); e++) {
        o = e;
      }
      let l = Math.max(s[s.length - 1] - s[0], 1);
      let c = Math.max(0, Math.min(1, (i - s[0]) / l));
      e.style.setProperty('--read-progress', String(c));
      a(t[o].id);
    }
    function o() {
      if (n && !r) {
        r = requestAnimationFrame(s);
      }
    }
    let l =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([e]) => {
              n = e.isIntersecting;
              o();
            },
            {
              rootMargin: '160px 0px',
            },
          )
        : undefined;
    l?.observe(e);
    window.addEventListener('scroll', o, {
      passive: true,
    });
    window.addEventListener('resize', o);
    o();
    return () => {
      cancelAnimationFrame(r);
      l?.disconnect();
      window.removeEventListener('scroll', o);
      window.removeEventListener('resize', o);
    };
  }, []);
  let n = g.map((i) => (
    <a href={'#' + i.id} aria-current={t === i.id ? 'location' : undefined} key={i.id}>
      <span>{i.period[lang]}</span>
      {i.shortTitle[lang]}
    </a>
  ));
  return (
    <section className="chapter-wrap bio-timeline" id="timeline" aria-labelledby="bio-timeline-heading">
      <div className="bio-timeline-rail">
        <h2 className="section-title" id="bio-timeline-heading">
          {k.timelineTitle[lang]}
        </h2>
        <nav className="bio-timeline-nav" aria-label={k.timelineNav[lang]}>
          {n}
        </nav>
        <details className="bio-timeline-picker">
          <summary>{k.timelineNav[lang]}</summary>
          <nav className="bio-timeline-options" aria-label={k.timelineNav[lang]}>
            {n}
          </nav>
        </details>
      </div>
      <ol className="bio-timeline-list" ref={i}>
        {g.map((i) => (
          <li id={i.id} tabIndex={-1} data-active={t === i.id ? 'true' : undefined} key={i.id}>
            <p className="bio-date">{i.period[lang]}</p>
            <h3>{i.title[lang]}</h3>
            <p>{i.text[lang]}</p>
            {i.href &&
              i.link &&
              (i.href.startsWith('#') ? (
                <a className="bio-link" href={i.href}>
                  {i.link[lang]} <span aria-hidden="true">↓</span>
                </a>
              ) : (
                <Link className="bio-link" href={`/${lang}/${i.href}`}>
                  {i.link[lang]} <span aria-hidden="true">↗</span>
                </Link>
              ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
function AboutPage({ lang, portraits, timelinePhotos }) {
  let n = (usePhotos('about')?.photos ?? portraits)[0];
  return (
    <article className="chapter kb-about bio-page">
      <header className="chapter-wrap bio-hero">
        <Scene form="opening" lift={-0.4} />
        <div className="bio-hero-copy">
          <p className="eyebrow">
            {k.kicker[lang]} <span aria-hidden="true">/</span> {u.city}
          </p>
          <Title className="chapter-title" text={u.name} letters />
          <p className="bio-roles">{u.roles[lang]}</p>
          <p className="chapter-lead">{u.intro[lang]}</p>
          <nav className="bio-local-nav" aria-label={lang === 'hu' ? 'Az életrajz fejezetei' : 'Biography sections'}>
            <a href="#timeline">{k.timelineTitle[lang]}</a>
            <a href="#juilliard">{k.visitAnchor[lang]}</a>
            <a href="#plans">{k.futureAnchor[lang]}</a>
          </nav>
        </div>
        <figure className={`kb-portrait bio-portrait${n && n.height >= n.width ? ' tall' : ''}`}>
          <img
            src={n?.src || '/images/hero-organ.webp'}
            srcSet={n?.srcSet}
            sizes="(max-width:760px) 90vw, 42vw"
            alt={n?.alt[lang] || k.imageAlt[lang]}
            width={n?.width || 1600}
            height={n?.height || 680}
          />
          <figcaption>{n ? [n.caption[lang], n.credit].filter(Boolean).join(' · ') : k.imageCredit[lang]}</figcaption>
        </figure>
      </header>
      <section className="chapter-wrap bio-text-band" aria-labelledby="bio-practice-heading">
        <h2 id="bio-practice-heading" className="section-title">
          {k.practiceTitle[lang]}
        </h2>
        <div className="bio-prose">
          {u.practice.map((i) => (
            <p key={i.hu}>{i[lang]}</p>
          ))}
        </div>
      </section>
      <Timeline lang={lang} />
      {timelinePhotos}
      <section className="bio-visit" id="juilliard" aria-labelledby="bio-visit-heading">
        <div className="bio-visit-light" aria-hidden="true" />
        <div className="chapter-wrap bio-visit-inner">
          <div className="bio-visit-heading">
            <p className="eyebrow">
              {p.type[lang]} · {p.period[lang]}
            </p>
            <h2 id="bio-visit-heading">{k.visitTitle[lang]}</h2>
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
        <div className="chapter-wrap bio-future-grid">
          <div>
            <p className="eyebrow">{u.future.period[lang]}</p>
            <h2 id="bio-plans-heading" className="section-title">
              {u.future.title[lang]}
            </h2>
            <p className="chapter-lead">{u.future.lead[lang]}</p>
          </div>
          <div>
            <dl>
              {u.future.plans.map((i) => (
                <div key={i.title.hu}>
                  <dt>{i.title[lang]}</dt>
                  <dd>{i.text[lang]}</dd>
                </div>
              ))}
            </dl>
            <Link className="bio-link" href={`/${lang}/contact?topic=collaboration`}>
              {k.contact[lang]} <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>
    </article>
  );
}

export default AboutPage;
