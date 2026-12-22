import { useState } from 'react';
import { DAY, date, todayDay, useLocale, useT } from '../i18n';
import { type Day, PERSPECTIVES } from '../types';

interface Week { start: number; minutes: number; by: number[]; other: number }
/** The last [n] weeks, Monday first; minutes without a perspective are kept apart as "other". */
export function weeksOf(days: Day[], today: number, n = 12): Week[] {
  const monday = today - ((new Date(today * DAY).getUTCDay() + 6) % 7);
  const weeks = Array.from({ length: n }, (_, i): Week => ({ start: monday - (n - 1 - i) * 7, minutes: 0, by: [0, 0, 0, 0], other: 0 }));
  for (const d of days) {
    const w = weeks[n - 1 - Math.floor((monday + 6 - d.day) / 7)];
    if (!w || d.day > today) continue;
    w.minutes += d.minutes;
    PERSPECTIVES.forEach((_, i) => { w.by[i] += d.by[i] ?? 0; });
    w.other += Math.max(0, d.minutes - d.by.reduce((a, b) => a + b, 0));
  }
  return weeks;
}

/** Weekly minutes as stacked bars. Every value is also in the readout above, by touch, mouse or keyboard, and in a table. */
export function Weeks({ days }: { days: Day[] }) {
  const t = useT(), l = useLocale(), weeks = weeksOf(days, todayDay());
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(60, ...weeks.map(w => w.minutes));
  const all: Week = weeks.reduce((a, w) => ({ start: 0, minutes: a.minutes + w.minutes, by: a.by.map((x, i) => x + w.by[i]), other: a.other + w.other }), { start: 0, minutes: 0, by: [0, 0, 0, 0], other: 0 });
  const shown = on === null ? all : weeks[on];
  const span = (w: Week) => `${date(l, w.start)} – ${date(l, w.start + 6)}`;
  const parts = (w: Week): [string, number, string][] => [...PERSPECTIVES.map((p, i): [string, number, string] => [p, w.by[i], t.p[p]]), ...(all.other ? [['', w.other, t.journal.other] as [string, number, string]] : [])];
  return (
    <figure className="stack s">
      <figcaption><h2 className="head">{t.journal.weeks}</h2><p className="small soft">{t.journal.weeksText}</p></figcaption>
      <div className="row wrap base" style={{ minHeight: 30 }} aria-live="polite"><strong className="num">{t.n.min(shown.minutes)}</strong><span className="small soft">{on === null ? t.journal.total : span(weeks[on])}</span></div>
      <div className="weeks" onPointerLeave={() => setOn(null)}>
        {weeks.map((w, i) => (
          <div key={w.start} tabIndex={0} role="img" aria-label={`${span(w)}: ${t.n.min(w.minutes)}. ${parts(w).filter(x => x[1]).map(x => `${x[2]} ${x[1]}`).join(', ')}`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} style={{ borderBottom: '1px solid var(--line-2)', opacity: on === null || on === i ? 1 : 0.55 }}>
            {parts(w).map(([p, m]) => m > 0 && <i key={p} className={p} style={{ height: `${(m / max) * 100}%`, width: '100%', maxWidth: 24, marginInline: 'auto' }} />)}
          </div>
        ))}
      </div>
      <div className="row small soft num" style={{ justifyContent: 'space-between' }}><span>{date(l, weeks[0].start)}</span><span>{t.g.today}</span></div>
      <div className="legend">{parts(shown).map(([p, m, name]) => <span key={p} className={p}><i style={{ background: 'var(--c, var(--line-2))' }} />{name} <b className="num" style={{ color: 'var(--ink)' }}>{m}</b></span>)}</div>
    </figure>
  );
}
