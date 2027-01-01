'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { format, pick, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';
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
      hu: 'Orgonajáték a fasori református templomban',
      en: 'Organ music at Fasori Reformed Church',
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
        composer: {
          hu: 'Alekszandr Borogyin',
          en: 'Alexander Borodin',
        },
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
/** The week as the calendar shows it, by the names the dictionary knows. */
let DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** A composer's name is one word for both languages, or a pair where Hungarian spells it in its own way. */
let who = (e, lang) => (typeof e == 'string' ? e : e[lang]);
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
  let q = ui(lang);
  let c = pick(lang);
  let [v, k] = useState(() => new Date(initialDate + 'T12:00:00Z'));
  // What has been chosen lives in the address (?period=…&type=…&month=…&day=…), so that a link, a reload and the
  // other language find it again. Whatever an address says that the calendar does not know counts as not chosen.
  let [O, x] = useAddress('period', 'upcoming');
  let [R, C] = useAddress('type', 'all');
  let [B, b] = useAddress('month', '');
  let [G, f] = useAddress('day', '');
  useEffect(() => {
    let e = new Date();
    let a = p(e.getFullYear(), e.getMonth(), e.getDate());
    if (m(a) !== initialDate) {
      k(a);
    }
  }, [initialDate]);
  let j = ['month', 'archive'].includes(O) ? O : 'upcoming';
  let w = ['solo', 'chamber'].includes(R) ? R : 'all';
  // Without a chosen month the calendar opens at the next event, or at today.
  let H = h(v);
  let z = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(B) && B < '9999' ? p(Number(B.slice(0, 4)), Number(B.slice(5)) - 1) : H;
  let N = z.getUTCFullYear();
  let S = z.getUTCMonth();
  let A = N + '-' + d(S + 1);
  let y = /^\d{4}-\d{2}-\d{2}$/.test(G) && G.startsWith(A) ? G : '';
  let T = format.date(lang, A);
  let E = (z.getUTCDay() + 6) % 7;
  let M = p(N, S + 1, 0).getUTCDate();
  let F = m(v);
  let P = (e) => format.date(lang, e);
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
      b(m(e) === m(H) ? '' : m(e).slice(0, 7));
      f('');
      x('month');
    }
  }
  return (
    <article className="ap-page">
      <header className="mast ap-mast">
        <Scene name="organ" form="pipes" lift={-0.17} first />
        <div className="ap-frame ap-mast-copy">
          <p className="ap-overline">{c('Élő zene', 'Live music')}</p>
          <Title text={q.pages.concerts} letters />
          <p>{c('Szólóestek, kamarazene és művészeti együttműködések.', 'Recitals, chamber music and artistic collaborations.')}</p>
          <a href="#calendar" className="ap-text-link">
            {q.label.concert.calendar} <span aria-hidden="true">↓</span>
          </a>
        </div>
      </header>
      <div className="ap-frame ap-body">
        <section className="ap-section" id="calendar">
          <p className="ap-overline">{c('Program', 'Diary')}</p>
          <h2>{q.label.concert.calendar}</h2>
          <div className="ap-calendar-layout">
            <div className="ap-calendar" role="group" aria-label={q.a11y.calendarChoose}>
              <div className="ap-cal-header">
                <button type="button" aria-label={q.a11y.previousMonth} onClick={() => W(p(N, S - 1))}>
                  ←
                </button>
                <h3 aria-live="polite">{T}</h3>
                <button type="button" aria-label={q.a11y.nextMonth} onClick={() => W(p(N, S + 1))}>
                  →
                </button>
              </div>
              <div className="ap-cal-grid">
                {DAYS.map((e) => (
                  <span className="ap-weekday" key={e}>
                    <abbr title={q.date.weekdayLong[e]}>{q.date.weekdayShort[e]}</abbr>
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
                        aria-label={P(a) + (i ? q.a11y.dayHasEvent : '')}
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
                  {q.a11y.jumpToMonth}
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
                  {q.date.today}
                </button>
              </div>
            </div>
            <div className="ap-cal-list">
              <div className="ap-filter-row" role="group" aria-label={q.label.concert.period}>
                {[
                  {
                    id: 'month',
                    label: q.label.concert.selectedMonth,
                  },
                  {
                    id: 'upcoming',
                    label: q.label.concert.upcoming,
                  },
                  {
                    id: 'archive',
                    label: q.label.concert.archive,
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
                {q.label.concert.type}
                <select value={w} onChange={(e) => C(e.target.value)}>
                  <option value="all">{q.label.option.allConcerts}</option>
                  <option value="solo">{q.label.concert.kindSolo}</option>
                  <option value="chamber">{q.label.concert.kindChamber}</option>
                </select>
              </label>
              <div aria-live="polite" className="ap-events">
                <h3>{j === 'month' ? (y ? P(y) : T) : j === 'archive' ? q.label.concert.pastEvents : q.label.concert.upcomingEvents}</h3>
                {D.length ? (
                  D.map((t) => (
                    <article id={t.id} className="ap-event-details" key={t.id}>
                      <p className="ap-overline">
                        <time dateTime={t.date}>{P(t.date)}</time> {t.time}
                      </p>
                      <h4>{t.title[lang]}</h4>
                      <p className="ap-event-status">
                        {t.status === 'planned'
                          ? q.label.concert.statusPlanned
                          : t.status === 'completed'
                            ? q.label.concert.statusPast
                            : q.label.concert.statusAnnounced}
                      </p>
                      <p>{t.venue[lang]}</p>
                      {t.programme.length > 0 && (
                        <>
                          <h5>{t.status === 'planned' ? q.label.concert.plannedProgramme : q.label.concert.programme}</h5>
                          <ol className="ap-event-programme">
                            {t.programme.map((t) => (
                              <li key={who(t.composer, 'en') + t.title.hu}>
                                <span className="ap-work-composer">{who(t.composer, lang)}</span>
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
                          {q.action.tickets} <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
                        </a>
                      )}
                    </article>
                  ))
                ) : (
                  <p>{j === 'archive' ? q.status.empty.concertArchiveLater : q.status.empty.noConcertsInPeriod}</p>
                )}
              </div>
              <Link className="ap-text-link" href={'/' + lang + '/contact?topic=concert'}>
                {q.action.sendConcertInvitation} <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
        <section className="ap-section ap-split" id="collaborations">
          <div>
            <p className="ap-overline">{c('Közös alkotás', 'Working together')}</p>
            <h2>{c('Együttműködések', 'Collaborations')}</h2>
            <p className="ap-prose">
              {c(
                'Közös koncert, kamaraformáció vagy filmes projekt. Válaszd ki a művészeti területedet, és írj.',
                'A joint concert, a chamber ensemble or a film project. Choose your discipline to start an enquiry.',
              )}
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
