'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUpRight, CalendarPlus, ChevronDown } from 'lucide-react';
import { count, format, localize, say, tr, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';
import { calendarFile, saveFile } from '@/lib/concertIcs';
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
/** What only this page says, in each language. The names of things in the calendar are in i18n/ui.js. */
const OWN = {
  kicker: tr('Élő zene', 'Live music'),
  lead: tr('Szólóestek, kamarazene és művészeti együttműködések.', 'Recitals, chamber music and artistic collaborations.'),
  next: tr('Következő a naptárban', 'Next in the diary'),
  dayLine: tr('{date}, {weekday}', '{weekday} {date}'),
  tomorrow: tr('Holnap', 'Tomorrow'),
  inDays: tr('{n} nap múlva', 'In {n} days'),
  keep: tr('Naptárba teszem', 'Add to calendar'),
  keepOf: tr('Naptárba teszem: {title}', 'Add to calendar: {title}'),
  kept: tr('A naptárfájl elkészült: {file}', 'Calendar file ready: {file}'),
  over: tr('Elmúlt időpont', 'Date passed'),
  askProgramme: tr('Érdeklődöm erről a műsorról', 'Enquire about this programme'),
  invite: tr(
    'Orgonaestet, hangversenyt vagy közös produkciót tervezel? Írd meg, hol és mikor, és milyen műsorra gondolsz.',
    'Planning an organ recital, a concert or a joint production? Say where and when, and what kind of programme you have in mind.',
  ),
  askDay: tr('Erre a napra érdeklődöm', 'Enquire about this date'),
  askMonth: tr('Erre a hónapra érdeklődöm', 'Enquire about this month'),
  found: tr('{heading}: {found}', '{heading}: {found}'),
  together: tr('Közös alkotás', 'Working together'),
  collaborations: tr('Együttműködések', 'Collaborations'),
  collaborate: tr(
    'Közös koncert, kamaraformáció vagy filmes projekt. Válaszd ki a művészeti területedet, és írj.',
    'A joint concert, a chamber ensemble or a film project. Choose your discipline to start an enquiry.',
  ),
};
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
let noon = (iso) => new Date(iso + 'T12:00:00Z');
/** Whole days from one date to another. */
let daysTo = (from, to) => Math.round((noon(to) - noon(from)) / 86_400_000);
/** The month the calendar opens at: that of the next event, or the present one. */
function h(today) {
  let t = l.filter((t) => t.date >= today && t.status !== 'completed').sort((e, t) => e.date.localeCompare(t.date))[0];
  let a = noon(t ? t.date : today);
  return p(a.getUTCFullYear(), a.getUTCMonth());
}

/** Today, as the visitor's own clock says it. */
function localToday() {
  let e = new Date();
  return e.getFullYear() + '-' + d(e.getMonth() + 1) + '-' + d(e.getDate());
}
/**
 * The page is built on one day and read on another. While it comes alive the browser repeats the day written into
 * the built page, so that both draw the same calendar; right after that the visitor's own day takes its place.
 */
function builtToday() {
  if (typeof document == 'undefined') {
    return new Date().toISOString().slice(0, 10);
  }
  return document.querySelector('[data-today]')?.getAttribute('data-today') || localToday();
}
/** A tab left open overnight learns the new day when it is looked at again. */
function watchDay(tell) {
  addEventListener('focus', tell);
  document.addEventListener('visibilitychange', tell);
  return () => {
    removeEventListener('focus', tell);
    document.removeEventListener('visibilitychange', tell);
  };
}

/** Five lines and a whole bar of rest: nothing is played here yet. */
function Rest() {
  return (
    <svg className="cc-rest" viewBox="0 0 160 48" width="160" height="48" fill="none" aria-hidden="true">
      <path d="M0 8h160M0 16h160M0 24h160M0 32h160M0 40h160" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <path d="M52 4v40M108 4v40" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <rect x="72" y="16" width="16" height="5" fill="currentColor" />
    </svg>
  );
}

/** One evening: when and where, and, opened, what is played. */
function Concert({ lang, event, today, open, onToggle, repertoireIds }) {
  let q = ui(lang);
  let own = localize(OWN, lang);
  let [said, tell] = useState('');
  let ahead = event.status !== 'completed' && event.date >= today;
  let away = daysTo(today, event.date);
  let weekday = q.date.weekdayLong[DAYS[(noon(event.date).getUTCDay() + 6) % 7]];
  let when = say(own.dayLine, { date: format.date(lang, event.date), weekday: lang === 'hu' ? weekday.toLowerCase() : weekday });
  let soon = ahead && away < 100 ? (away === 0 ? q.date.today : away === 1 ? own.tomorrow : say(own.inDays, { n: away })) : '';
  let status =
    event.status === 'planned'
      ? q.label.concert.statusPlanned
      : event.status === 'completed'
        ? q.label.concert.statusPast
        : q.label.concert.statusAnnounced;
  let heading = event.status === 'planned' ? q.label.concert.plannedProgramme : q.label.concert.programme;
  let known = event.programme.filter((e) => e.repertoireId && repertoireIds.includes(e.repertoireId)).map((e) => e.repertoireId);
  let panel = event.id + '-programme';
  useEffect(() => {
    if (!said) {
      return;
    }
    let t = setTimeout(() => tell(''), 7000);
    return () => clearTimeout(t);
  }, [said]);
  function keep() {
    let file = event.id + '.ics';
    let address = location.origin + location.pathname + '#' + event.id;
    let notes = [status];
    if (event.programme.length) {
      notes.push('', heading + ':', ...event.programme.map((e, t) => t + 1 + '. ' + who(e.composer, lang) + ': ' + e.title[lang]));
    }
    notes.push('', address);
    saveFile(
      file,
      calendarFile({
        id: event.id,
        date: event.date,
        time: event.time,
        tentative: event.status === 'planned',
        title: event.title[lang],
        place: event.venue[lang],
        notes: notes.join('\n'),
        url: address,
        host: location.hostname,
      }),
    );
    tell(say(own.kept, { file }));
  }
  return (
    <article id={event.id} className="ap-event-details cc-event" data-when={ahead ? 'ahead' : 'past'} data-reveal="rise" data-glow="">
      <p className="cc-date" aria-hidden="true">
        <span className="cc-day">{Number(event.date.slice(8))}</span>
        <span className="cc-month">{format.date(lang, event.date.slice(0, 7))}</span>
      </p>
      <div className="cc-body">
        <p className="ap-overline">
          <time dateTime={event.date}>{when}</time>
          {event.time && <span>{event.time}</span>}
          {soon && <span className="cc-soon">{soon}</span>}
          {!ahead && event.status !== 'completed' && <span className="cc-soon cc-over">{own.over}</span>}
        </p>
        <h4>{event.title[lang]}</h4>
        <p className="cc-venue">{event.venue[lang]}</p>
        <p className="ap-event-status">
          {status}
          <span aria-hidden="true"> · </span>
          {event.kind === 'chamber' ? q.label.concert.kindChamber : q.label.concert.kindSolo}
        </p>
        <div className="cc-actions">
          {event.programme.length > 0 && (
            <button type="button" className="cc-toggle" aria-expanded={open} aria-controls={panel} onClick={onToggle}>
              <span>{heading}</span>
              <span className="cc-count">{count(q.label.count.works, event.programme.length)}</span>
              <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          {ahead && (
            <button type="button" className="cc-keep" onClick={keep} aria-label={say(own.keepOf, { title: event.title[lang] })}>
              <CalendarPlus size={16} strokeWidth={1.5} aria-hidden="true" />
              {own.keep}
            </button>
          )}
          {event.tickets && event.status === 'announced' && ahead && (
            <a className="ap-text-link" href={event.tickets}>
              {q.action.tickets} <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </a>
          )}
        </div>
        <p className="cc-said" role="status">
          {said}
        </p>
        {event.programme.length > 0 && (
          <div className="cc-programme" id={panel} hidden={!open}>
            <h5>{heading}</h5>
            <ol className="ap-event-programme">
              {event.programme.map((t, a) => (
                <li key={who(t.composer, 'en') + t.title.hu} style={{ '--i': a }}>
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
            {known.length > 0 && (
              <Link className="ap-text-link cc-ask" href={`/${lang}/contact?topic=concert&programme=${known.join(',')}`}>
                {own.askProgramme} <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function ConcertCalendar({ lang, today, repertoireIds }) {
  let s = lang === 'hu';
  let q = ui(lang);
  let own = localize(OWN, lang);
  // What has been chosen lives in the address (?period=…&type=…&month=…&day=…&open=…), so that a link, a reload and the
  // other language find it again. Whatever an address says that the calendar does not know counts as not chosen.
  let [O, x] = useAddress('period', 'upcoming');
  let [R, C] = useAddress('type', 'all');
  let [B, b] = useAddress('month', '');
  let [G, f] = useAddress('day', '');
  let [opened, open] = useAddress('open', '');
  // A link may name one evening (#fasori-2027-01-03): its programme is the one that stands open.
  // Until the page has come alive every programme is open, so that without scripts none of them stays shut.
  let [named, name] = useState(null);
  useEffect(() => name(location.hash.slice(1)), []);
  // The day the arrow keys stand on, and the one they are on their way to while its month is being drawn.
  let [cursor, stand] = useState('');
  let wanted = useRef('');
  let grid = useRef(null);
  let events = useRef(null);
  let j = ['month', 'archive'].includes(O) ? O : 'upcoming';
  let w = ['solo', 'chamber'].includes(R) ? R : 'all';
  // Without a chosen month the calendar opens at the next event, or at today.
  let H = h(today);
  let z = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(B) && B < '9999' ? p(Number(B.slice(0, 4)), Number(B.slice(5)) - 1) : H;
  let N = z.getUTCFullYear();
  let S = z.getUTCMonth();
  let A = N + '-' + d(S + 1);
  let y = /^\d{4}-\d{2}-\d{2}$/.test(G) && G.startsWith(A) ? G : '';
  // The years to choose from: those of the evenings, this one with three more, and the one on view.
  let seen = [...l.map((e) => Number(e.date.slice(0, 4))), Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 3, N];
  let years = Array.from({ length: Math.max(...seen) - Math.min(...seen) + 1 }, (_, i) => Math.min(...seen) + i);
  let T = format.date(lang, A);
  let E = (z.getUTCDay() + 6) % 7;
  let M = p(N, S + 1, 0).getUTCDate();
  let F = today;
  let P = (e) => format.date(lang, e);
  let U = l.filter((e) => w === 'all' || e.kind === w);
  // Every evening is either still to come or belongs to the archive. One that was only planned and whose day has gone by
  // is kept there as what it is: planned, with the words that its date has passed (never as one that was held).
  let ahead = (e) => e.status !== 'completed' && e.date >= F;
  let past = (e) => !ahead(e);
  let D = U.filter((e) => (j === 'archive' ? past(e) : j === 'upcoming' ? ahead(e) : y ? e.date === y : e.date.startsWith(A))).sort((e, t) =>
    j === 'archive' ? t.date.localeCompare(e.date) : e.date.localeCompare(t.date),
  );
  let next = l.filter(ahead).sort((e, t) => e.date.localeCompare(t.date))[0];
  let heading = j === 'month' ? (y ? P(y) : T) : j === 'archive' ? q.label.concert.pastEvents : q.label.concert.upcomingEvents;
  // One programme stands open: the one asked for, or else the first of the list.
  let shown = opened === 'none' ? '' : (D.find((e) => e.id === opened) ?? D.find((e) => e.id === named) ?? D[0])?.id;
  // In a month the evenings still to come and those already over stand apart.
  let groups =
    j === 'month' && D.some(ahead) && !D.every(ahead)
      ? [
          [q.label.concert.upcomingEvents, D.filter(ahead)],
          [q.label.concert.pastEvents, D.filter((e) => !ahead(e))],
        ]
      : [['', D]];
  // An empty day or month that is still to come can be asked for right away.
  let wish = j !== 'month' ? '' : y ? (y >= F ? y : '') : A >= F.slice(0, 7) ? A : '';
  let resting = y && y.startsWith(A) ? y : cursor.startsWith(A) ? cursor : F.startsWith(A) ? F : A + '-01';
  function W(e) {
    if (!(e.getUTCFullYear() < 1000) && !(e.getUTCFullYear() > 9998)) {
      b(m(e) === m(H) ? '' : m(e).slice(0, 7));
      f('');
      x('month');
    }
  }
  useEffect(() => {
    // The arrow keys have gone over the edge of the month: the day they were heading for takes the focus in the new one.
    if (wanted.current) {
      grid.current?.querySelector(`[data-day="${wanted.current}"]`)?.focus();
      wanted.current = '';
    }
  }, [A]);
  function keys(e) {
    let from = e.target.closest?.('button[data-day]')?.dataset.day;
    let step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!from || e.altKey || e.ctrlKey || e.metaKey) {
      return;
    }
    let t = noon(from);
    let weekday = (t.getUTCDay() + 6) % 7;
    if (step) {
      t.setUTCDate(t.getUTCDate() + step);
    } else if (e.key === 'Home') {
      t.setUTCDate(t.getUTCDate() - weekday);
    } else if (e.key === 'End') {
      t.setUTCDate(t.getUTCDate() + 6 - weekday);
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      let a = e.key === 'PageUp' ? -1 : 1;
      let i = p(t.getUTCFullYear(), t.getUTCMonth() + a);
      t = p(i.getUTCFullYear(), i.getUTCMonth(), Math.min(t.getUTCDate(), p(i.getUTCFullYear(), i.getUTCMonth() + 1, 0).getUTCDate()));
    } else {
      return;
    }
    e.preventDefault();
    let to = m(t);
    if (t.getUTCFullYear() < 1000 || t.getUTCFullYear() > 9998) {
      return;
    }
    stand(to);
    if (to.startsWith(A)) {
      grid.current?.querySelector(`[data-day="${to}"]`)?.focus();
    } else {
      wanted.current = to;
      W(p(t.getUTCFullYear(), t.getUTCMonth()));
    }
  }
  return (
    <article className="ap-page cc-page" data-today={today}>
      <header className="mast ap-mast">
        <Scene name="organ" form="pipes" lift={-0.17} first />
        <div className="ap-frame ap-mast-copy">
          <p className="ap-overline">{own.kicker}</p>
          <Title text={q.pages.concerts} letters />
          <p>{own.lead}</p>
          <a href="#calendar" className="ap-text-link">
            {q.label.concert.calendar} <span aria-hidden="true">↓</span>
          </a>
        </div>
      </header>
      {/* The next evening stands at the foot of the opening picture: on it, beside the words, where the window is wide;
          right under it where it is narrow, so that the words keep the dark part of the picture to themselves. */}
      {next && (
        <div className="ap-frame cc-next-place">
          <a
            className="cc-next"
            href={'#' + next.id}
            data-glow=""
            data-tilt="4"
            onClick={() => {
              // The evening may be hidden by what is chosen in the calendar: it is brought back before the page goes to it.
              x('upcoming');
              C('all');
              f('');
              open(next.id);
            }}
          >
            <span className="cc-next-label">{own.next}</span>
            <span className="cc-next-day" data-depth="14" aria-hidden="true">
              {Number(next.date.slice(8))}
            </span>
            <span className="cc-next-text">
              <strong>{next.title[lang]}</strong>
              <time dateTime={next.date}>{P(next.date)}</time>
            </span>
            <ArrowDown size={16} strokeWidth={1.5} aria-hidden="true" />
          </a>
        </div>
      )}
      <div className="ap-frame ap-body">
        <section className="ap-section" id="calendar">
          <p className="ap-overline">{q.label.concert.diary}</p>
          <h2>{q.label.concert.calendar}</h2>
          <div className="ap-calendar-layout">
            <div className="ap-calendar" role="group" aria-label={q.a11y.calendarChoose} data-reveal="rise">
              <div className="ap-cal-header">
                <button type="button" aria-label={q.a11y.previousMonth} onClick={() => W(p(N, S - 1))}>
                  ←
                </button>
                <h3 aria-live="polite">{T}</h3>
                <button type="button" aria-label={q.a11y.nextMonth} onClick={() => W(p(N, S + 1))}>
                  →
                </button>
              </div>
              <div className="ap-cal-grid" ref={grid} onKeyDown={keys}>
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
                        data-day={a}
                        // One stop for the Tab key; the arrows walk from day to day.
                        tabIndex={a === resting ? 0 : -1}
                        onFocus={() => stand(a)}
                        onClick={() => {
                          f(y === a ? '' : a);
                          x('month');
                          // Where the list stands below the calendar, a day with an evening brings the evening into sight.
                          if (i && y !== a) {
                            requestAnimationFrame(() => {
                              let e = events.current?.getBoundingClientRect();
                              if (e && (e.top > innerHeight * 0.7 || e.top < 0)) {
                                events.current.scrollIntoView();
                              }
                            });
                          }
                        }}
                        key={a}
                      >
                        {t + 1}
                      </button>
                    );
                  },
                )}
              </div>
              {/* Two lists of our own: the browser's month field would speak the browser's language, not the page's. */}
              <div className="ap-cal-jump">
                <div role="group" aria-label={q.a11y.jumpToMonth} className="ap-cal-when">
                  <span aria-hidden="true">{q.a11y.jumpToMonth}</span>
                  {(s ? ['year', 'month'] : ['month', 'year']).map((part) => (
                    <select
                      key={part}
                      aria-label={q.date[part]}
                      value={part === 'year' ? N : S}
                      onChange={(e) => W(part === 'year' ? p(Number(e.target.value), S) : p(N, Number(e.target.value)))}
                    >
                      {part === 'year'
                        ? years.map((year) => (
                            <option key={year} value={year}>
                              {format.date(lang, year)}
                            </option>
                          ))
                        : format.months(lang).map((month, i) => (
                            <option key={month} value={i}>
                              {month}
                            </option>
                          ))}
                    </select>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    let e = noon(F);
                    W(p(e.getUTCFullYear(), e.getUTCMonth()));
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
                    found: U.filter(ahead).length,
                  },
                  {
                    id: 'archive',
                    label: q.label.concert.archive,
                    found: U.filter(past).length,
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
                    {/* The space is for whoever hears the button: its name is "Upcoming 1", not "Upcoming1". */}
                    {e.found > 0 && ' '}
                    {e.found > 0 && <span className="cc-found">{e.found}</span>}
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
              <div className="ap-events" ref={events}>
                <h3>{heading}</h3>
                {/* Said aloud when the choice changes; the programmes that open and close below are not read out again. */}
                <p className="cc-unseen" role="status">
                  {say(own.found, { heading, found: count(q.label.count.results, D.length) })}
                </p>
                {D.length ? (
                  groups.map(([label, events]) => (
                    <div className="cc-group" key={label}>
                      {label && <p className="cc-group-name">{label}</p>}
                      {events.map((e) => (
                        <Concert
                          lang={lang}
                          event={e}
                          today={F}
                          open={named === null || shown === e.id}
                          onToggle={() => open(shown === e.id ? 'none' : e.id)}
                          repertoireIds={repertoireIds}
                          key={e.id}
                        />
                      ))}
                    </div>
                  ))
                ) : (
                  <div className="cc-empty" data-reveal="rise">
                    <Rest />
                    <p className="cc-empty-lead">{j === 'archive' ? q.status.empty.concertArchiveLater : q.status.empty.noConcertsInPeriod}</p>
                    {j !== 'archive' && (
                      <>
                        <p>{own.invite}</p>
                        <Link className="gold-button" href={`/${lang}/contact?topic=concert${wish ? '&date=' + wish : ''}`}>
                          {wish ? (y ? own.askDay : own.askMonth) : q.action.sendConcertInvitation}
                          <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </div>
              {(D.length > 0 || j === 'archive') && (
                <Link className="ap-text-link" href={'/' + lang + '/contact?topic=concert'}>
                  {q.action.sendConcertInvitation} <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </section>
        <section className="ap-section ap-split" id="collaborations">
          <div>
            <p className="ap-overline">{own.together}</p>
            <h2>{own.collaborations}</h2>
            <p className="ap-prose">{own.collaborate}</p>
          </div>
          <div className="ap-partner-links">
            {Object.entries(I8).map(([t, a]) => (
              <Link href={'/' + lang + '/contact?topic=collaboration&partner=' + t} data-glow="" data-reveal="rise" key={t}>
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
  let today = useSyncExternalStore(watchDay, localToday, builtToday);
  let a = useRepertoire()?.entries;
  return <ConcertCalendar lang={lang} today={today} repertoireIds={Array.isArray(a) ? a.map((e) => e.id) : []} />;
}

export default ConcertsPage;
