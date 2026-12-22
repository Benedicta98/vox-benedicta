'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { I8 } from '../lib/programme';
import { useRepertoire } from '../lib/publicData';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

let l = [
  {
    id: 'fasori-2027-01-03',
    date: '2027-01-03',
    status: 'planned',
    title: {
      hu: 'Orgonajáték a Fasori református templomban',
      en: 'Organ playing at Fasori Reformed Church',
    },
    venue: {
      hu: 'Fasori református templom',
      en: 'Fasori Reformed Church',
    },
    kind: 'solo',
    programme: [
      {
        composer: 'Johann Sebastian Bach',
        title: {
          hu: 'g-moll fantázia és fúga, BWV 542',
          en: 'Fantasia and Fugue in G minor, BWV 542',
        },
        repertoireId: 'bach-bwv-542',
      },
      {
        composer: 'Alexander Borodin',
        title: {
          hu: 'Au Couvent',
          en: 'Au Couvent',
        },
        repertoireId: 'borodin-au-couvent',
      },
      {
        composer: 'Olivier Messiaen',
        title: {
          hu: 'Le Verbe',
          en: 'Le Verbe',
        },
        repertoireId: 'messiaen-le-verbe',
      },
      {
        composer: 'Eugène Gigout',
        title: {
          hu: 'Toccata',
          en: 'Toccata',
        },
        repertoireId: 'gigout-toccata',
      },
    ],
  },
];
let d = (e) => String(e).padStart(2, '0');
function m(e) {
  return e.getUTCFullYear() + '-' + d(e.getUTCMonth() + 1) + '-' + d(e.getUTCDate());
}
function p(e, t, a = 1) {
  return new Date(Date.UTC(e, t, a, 12));
}
function h(e) {
  let t = l.filter((t) => t.date >= m(e) && t.status !== 'completed').sort((e, t) => e.date.localeCompare(t.date))[0];
  let a = t ? new Date(t.date + 'T12:00:00Z') : e;
  return p(a.getUTCFullYear(), a.getUTCMonth());
}
function ConcertCalendar({ lang, initialDate, repertoireIds }) {
  let s = lang === 'hu';
  let g = s ? 'hu-HU' : 'en-GB';
  let [v, k] = useState(() => new Date(initialDate + 'T12:00:00Z'));
  let [z, b] = useState(() => h(v));
  let [y, f] = useState('');
  let [j, x] = useState('upcoming');
  let [w, C] = useState('all');
  useEffect(() => {
    let e = new Date();
    let a = p(e.getFullYear(), e.getMonth(), e.getDate());
    if (m(a) !== initialDate) {
      k(a);
      b(h(a));
    }
  }, [initialDate]);
  let N = z.getUTCFullYear();
  let S = z.getUTCMonth();
  let A = N + '-' + d(S + 1);
  let T = z.toLocaleDateString(g, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  let E = (z.getUTCDay() + 6) % 7;
  let M = p(N, S + 1, 0).getUTCDate();
  let K = s
    ? ['Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap']
    : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  let F = m(v);
  let P = (e) =>
    new Date(e + 'T12:00:00Z').toLocaleDateString(g, {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  let U = l.filter((e) => w === 'all' || e.kind === w);
  let D = U.filter((e) =>
    j === 'archive'
      ? e.status === 'completed' && e.date < F
      : j === 'upcoming'
        ? e.status !== 'completed' && e.date >= F
        : y
          ? e.date === y
          : e.date.startsWith(A),
  ).sort((e, t) => (j === 'archive' ? t.date.localeCompare(e.date) : e.date.localeCompare(t.date)));
  function W(e) {
    if (!(e.getUTCFullYear() < 1000) && !(e.getUTCFullYear() > 9998)) {
      b(e);
      f('');
      x('month');
    }
  }
  return (
    <article className="ap-page">
      <header className="mast ap-mast">
        <Scene name="organ" form="pipes" lift={-0.17} first />
        <div className="ap-frame ap-mast-copy">
          <p className="ap-overline">{s ? 'Élő zene' : 'Live music'}</p>
          <Title text={s ? 'Koncertek' : 'Concerts'} letters />
          <p>{s ? 'Szólóestek, kamarazene és művészeti együttműködések.' : 'Recitals, chamber music and artistic collaborations.'}</p>
          <a href="#calendar" className="ap-text-link">
            {s ? 'Eseménynaptár' : 'Concert calendar'} <span aria-hidden="true">↓</span>
          </a>
        </div>
      </header>
      <div className="ap-frame ap-body">
        <section className="ap-section" id="calendar">
          <p className="ap-overline">{s ? 'Program' : 'Programme'}</p>
          <h2>{s ? 'Eseménynaptár' : 'Concert calendar'}</h2>
          <div className="ap-calendar-layout">
            <div className="ap-calendar" role="group" aria-label={s ? 'Hónap és nap kiválasztása' : 'Select month and day'}>
              <div className="ap-cal-header">
                <button type="button" aria-label={s ? 'Előző hónap' : 'Previous month'} onClick={() => W(p(N, S - 1))}>
                  ←
                </button>
                <h3 aria-live="polite">{T}</h3>
                <button type="button" aria-label={s ? 'Következő hónap' : 'Next month'} onClick={() => W(p(N, S + 1))}>
                  →
                </button>
              </div>
              <div className="ap-cal-grid">
                {(s ? ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']).map((e, t) => (
                  <span className="ap-weekday" key={K[t]}>
                    <abbr title={K[t]}>{e}</abbr>
                  </span>
                ))}
                {Array.from(
                  {
                    length: E,
                  },
                  (e, t) => (
                    <span aria-hidden="true" key={'blank' + t} />
                  ),
                )}
                {Array.from(
                  {
                    length: M,
                  },
                  (e, t) => {
                    let a = A + '-' + d(t + 1);
                    let i = U.some((e) => e.date === a);
                    return (
                      <button
                        type="button"
                        aria-label={P(a) + (i ? (s ? ', eseménnyel' : ', programme listed') : '')}
                        aria-current={a === F ? 'date' : undefined}
                        aria-pressed={y === a}
                        className={i ? 'ap-has-event' : ''}
                        onClick={() => {
                          f(y === a ? '' : a);
                          x('month');
                        }}
                        key={a}
                      >
                        {t + 1}
                      </button>
                    );
                  },
                )}
              </div>
              <div className="ap-cal-jump">
                <label>
                  {s ? 'Ugrás hónapra' : 'Jump to month'}
                  <input
                    type="month"
                    min="1000-01"
                    max="9998-12"
                    value={A}
                    onChange={(e) => {
                      let t = e.target.value;
                      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(t)) {
                        W(p(Number(t.slice(0, 4)), Number(t.slice(5)) - 1));
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    W(p(v.getUTCFullYear(), v.getUTCMonth()));
                    f(F);
                  }}
                >
                  {s ? 'Ma' : 'Today'}
                </button>
              </div>
            </div>
            <div className="ap-cal-list">
              <div className="ap-filter-row" role="group" aria-label={s ? 'Időszak' : 'Time period'}>
                {[
                  {
                    id: 'month',
                    label: s ? 'Kiválasztott hónap' : 'Selected month',
                  },
                  {
                    id: 'upcoming',
                    label: s ? 'Közelgő' : 'Upcoming',
                  },
                  {
                    id: 'archive',
                    label: s ? 'Archívum' : 'Archive',
                  },
                ].map((e) => (
                  <button
                    type="button"
                    aria-pressed={j === e.id}
                    onClick={() => {
                      x(e.id);
                      f('');
                    }}
                    key={e.id}
                  >
                    {e.label}
                  </button>
                ))}
              </div>
              <label className="ap-kind">
                {s ? 'Műsortípus' : 'Programme type'}
                <select value={w} onChange={(e) => C(e.target.value)}>
                  <option value="all">{s ? 'Minden program' : 'All programmes'}</option>
                  <option value="solo">{s ? 'Szólóorgona' : 'Solo organ'}</option>
                  <option value="chamber">{s ? 'Kamarazene' : 'Chamber music'}</option>
                </select>
              </label>
              <div aria-live="polite" className="ap-events">
                <h3>
                  {j === 'month'
                    ? y
                      ? P(y)
                      : T
                    : j === 'archive'
                      ? s
                        ? 'Korábbi események'
                        : 'Past events'
                      : s
                        ? 'Közelgő fellépések'
                        : 'Upcoming performances'}
                </h3>
                {D.length ? (
                  D.map((t) => (
                    <article id={t.id} className="ap-event-details" key={t.id}>
                      <p className="ap-overline">
                        <time dateTime={t.date}>{P(t.date)}</time> {t.time}
                      </p>
                      <h4>{t.title[lang]}</h4>
                      <p className="ap-event-status">
                        {t.status === 'planned'
                          ? s
                            ? 'Tervezett alkalom'
                            : 'Planned appearance'
                          : t.status === 'completed'
                            ? s
                              ? 'Megtartott esemény'
                              : 'Past performance'
                            : s
                              ? 'Meghirdetett esemény'
                              : 'Announced event'}
                      </p>
                      <p>{t.venue[lang]}</p>
                      {t.programme.length > 0 && (
                        <>
                          <h5>{t.status === 'planned' ? (s ? 'Tervezett műsor' : 'Planned programme') : s ? 'Műsor' : 'Programme'}</h5>
                          <ol className="ap-event-programme">
                            {t.programme.map((t) => (
                              <li key={t.composer + t.title.hu}>
                                <span className="ap-work-composer">{t.composer}</span>
                                {t.repertoireId && repertoireIds.includes(t.repertoireId) ? (
                                  <Link href={`/${lang}/music#work-${t.repertoireId}`}>
                                    {t.title[lang]} <ArrowUpRight size={13} aria-hidden="true" />
                                  </Link>
                                ) : (
                                  <span>{t.title[lang]}</span>
                                )}
                              </li>
                            ))}
                          </ol>
                        </>
                      )}
                      {t.tickets && t.status === 'announced' && t.date >= F && (
                        <a className="ap-text-link" href={t.tickets}>
                          {s ? 'Jegyvásárlás' : 'Tickets'} <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
                        </a>
                      )}
                    </article>
                  ))
                ) : (
                  <p>
                    {j === 'archive'
                      ? s
                        ? 'Az archívumba később kerülnek fel jóváhagyott koncertprogramok.'
                        : 'Approved concert programmes will be added to the archive.'
                      : s
                        ? 'Erre az időszakra még nincs közzétett koncert.'
                        : 'Concerts for this period have yet to be announced.'}
                  </p>
                )}
              </div>
              <Link className="ap-text-link" href={'/' + lang + '/contact?topic=concert'}>
                {s ? 'Koncertmeghívás' : 'Send a concert invitation'} <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
        <section className="ap-section ap-split" id="collaborations">
          <div>
            <p className="ap-overline">{s ? 'Közös alkotás' : 'Working together'}</p>
            <h2>{s ? 'Együttműködések' : 'Collaborations'}</h2>
            <p className="ap-prose">
              {s
                ? 'Közös koncert, kamaraformáció vagy filmes projekt. Válassz művészeti területet a megkereséshez.'
                : 'A shared concert, a chamber ensemble or a film project. Choose your discipline to start an enquiry.'}
            </p>
          </div>
          <div className="ap-partner-links">
            {Object.entries(I8).map(([t, a]) => (
              <Link href={'/' + lang + '/contact?topic=collaboration&partner=' + t} key={t}>
                {a[+!s]} <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </article>
  );
}
function ConcertsPage({ lang }) {
  let t = new Date().toISOString().slice(0, 10);
  let a = useRepertoire()?.entries ?? [];
  return <ConcertCalendar lang={lang} initialDate={t} repertoireIds={a.map((e) => e.id)} />;
}

export default ConcertsPage;
