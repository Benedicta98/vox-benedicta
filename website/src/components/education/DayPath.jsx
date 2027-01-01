'use client';
import { useState } from 'react';
import { dayPath } from '@/lib/dayPath';
import { pick, say, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';
import { perspectives } from './Rosette';

const TIMES = [10, 25, 45];

export default function DayPath({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  // How much time and energy there is today stays in the address; what was set aside is only of this moment.
  const [keptTime, keepTime] = useAddress('time', '25');
  const [keptStrength, keepStrength] = useAddress('energy', '2');
  const time = TIMES.includes(+keptTime) ? +keptTime : 25;
  const strength = [1, 2, 3].includes(+keptStrength) ? +keptStrength : 2;
  const setTime = (v) => keepTime(String(v));
  const setStrength = (v) => keepStrength(String(v));
  const [without, setWithout] = useState([]);
  const path = dayPath(time, strength, without);
  const minutes = path.reduce((n, s) => n + s.minutes, 0);
  const long = (n) => say(w.label.unit.minutes, { n });
  const choose = (set) => (v) => {
    set(v);
    setWithout([]);
  };
  const row = (label, value, set, options) => (
    <div className="edu-choice">
      <span>{label}</span>
      <div className="lab-switches" role="group" aria-label={label}>
        {options.map(([v, name]) => (
          <button type="button" key={v} aria-pressed={v === value} onClick={() => choose(set)(v)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="lab-demo-screen edu-day">
      <div className="lab-displayline">
        <span>{t('A mai út · G-dúr menüett', 'Today’s path · Minuet in G major')}</span>
        <span>{long(minutes)}</span>
      </div>
      <div className="edu-tools">
        {row(
          t('Mennyi időd van?', 'How much time do you have?'),
          time,
          setTime,
          TIMES.map((n) => [n, long(n)]),
        )}
        {row(t('Mennyi erőd van ma?', 'How much energy do you have today?'), strength, setStrength, [
          [1, t('Kevés', 'Not much')],
          [2, t('Elég', 'Enough')],
          [3, t('Sok', 'Plenty')],
        ])}
      </div>
      {/* The time there is, and how the steps share it; the list below says the same in words. */}
      <div className="edu-budget" aria-hidden="true">
        {path.map((s) => (
          <i key={s.id} style={{ '--p': perspectives[s.p].color, flexGrow: s.minutes }} />
        ))}
        {time > minutes && <i className="free" style={{ flexGrow: time - minutes }} />}
      </div>
      <ol className="edu-steps" aria-live="polite">
        {path.map((s) => (
          <li key={s.id} style={{ '--p': perspectives[s.p].color }} data-glow="">
            <div>
              <p className="edu-step-head">
                {perspectives[s.p].name[lang]} · {long(s.minutes)}
              </p>
              <p>{s.text[lang]}</p>
              <p className="edu-small">{s.why[lang]}</p>
            </div>
            <button
              type="button"
              className="lab-text-button"
              onClick={() => setWithout((gone) => [...gone, s.id])}
              aria-label={say(w.a11y.somethingElseInstead, { step: s.text[lang] })}
            >
              {w.action.somethingElse}
            </button>
          </li>
        ))}
      </ol>
      <p className="lab-feedback">
        {path.length
          ? t('Bármelyik javaslatot félreteheted, és a sorrendről is te döntesz.', 'You can set any suggestion aside, and the order is up to you.')
          : t('Ma ennyi elég. Játssz, amit szeretnél.', 'That is enough for today. Play whatever you like.')}{' '}
        {without.length > 0 && (
          <button type="button" className="lab-text-button edu-next" onClick={() => setWithout([])}>
            {w.action.originalSuggestions}
          </button>
        )}
      </p>
    </div>
  );
}
