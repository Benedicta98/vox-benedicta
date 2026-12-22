'use client';
import { useState } from 'react';
import { dayPath } from '@/lib/dayPath';
import { pick } from '@/lib/site';
import { perspectives } from './Rosette';

export default function DayPath({ lang }) {
  const t = pick(lang);
  const [time, setTime] = useState(25);
  const [strength, setStrength] = useState(2);
  const [without, setWithout] = useState([]);
  const path = dayPath(time, strength, without);
  const minutes = path.reduce((n, s) => n + s.minutes, 0);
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
        <span>{t('Mai útvonal · G-dúr menüett', 'Today’s path · Minuet in G major')}</span>
        <span>
          {minutes} {t('perc', 'min')}
        </span>
      </div>
      <div className="edu-tools">
        {row(t('Mennyi időd van?', 'How much time do you have?'), time, setTime, [
          [10, t('10 perc', '10 min')],
          [25, t('25 perc', '25 min')],
          [45, t('45 perc', '45 min')],
        ])}
        {row(t('Mennyi erőd van ma?', 'How much energy do you have today?'), strength, setStrength, [
          [1, t('Kevés', 'Little')],
          [2, t('Elég', 'Enough')],
          [3, t('Sok', 'Plenty')],
        ])}
      </div>
      <ol className="edu-steps" aria-live="polite">
        {path.map((s) => (
          <li key={s.id} style={{ '--p': perspectives[s.p].color }}>
            <div>
              <p className="edu-step-head">
                {t(...perspectives[s.p].name)} · {s.minutes} {t('perc', 'min')}
              </p>
              <p>{t(...s.text)}</p>
              <p className="edu-small">{t(...s.why)}</p>
            </div>
            <button
              type="button"
              className="lab-text-button"
              onClick={() => setWithout((w) => [...w, s.id])}
              aria-label={`${t('Mást kérek', 'Something else')}: ${t(...s.text)}`}
            >
              {t('Mást kérek', 'Something else')}
            </button>
          </li>
        ))}
      </ol>
      <p className="lab-feedback">
        {path.length
          ? t('A javaslat bármikor félretehető, a sorrend is a tiéd.', 'You can set the suggestion aside at any time, and the order is up to you.')
          : t('Ma ennyi elég. Játssz, amit szeretnél.', 'That is enough for today. Play whatever you like.')}{' '}
        {without.length > 0 && (
          <button type="button" className="lab-text-button edu-next" onClick={() => setWithout([])}>
            {t('Vissza az első javaslathoz', 'Back to the first suggestion')}
          </button>
        )}
      </p>
    </div>
  );
}
