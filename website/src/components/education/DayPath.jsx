'use client';
import { useState } from 'react';
import { dayPath } from '@/lib/dayPath';
import { pick, say, ui } from '@/i18n';
import { perspectives } from './Rosette';

export default function DayPath({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  const [time, setTime] = useState(25);
  const [strength, setStrength] = useState(2);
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
          [10, 25, 45].map((n) => [n, long(n)]),
        )}
        {row(t('Mennyi erőd van ma?', 'How much energy do you have today?'), strength, setStrength, [
          [1, t('Kevés', 'Not much')],
          [2, t('Elég', 'Enough')],
          [3, t('Sok', 'Plenty')],
        ])}
      </div>
      <ol className="edu-steps" aria-live="polite">
        {path.map((s) => (
          <li key={s.id} style={{ '--p': perspectives[s.p].color }}>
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
