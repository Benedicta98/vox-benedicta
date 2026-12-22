'use client';
import { useState } from 'react';
import { pick } from '@/lib/site';
import { Dot, Petals, order, perspectives } from './Rosette';

/* An invented student's repertoire. Each work stands towards the perspectives it has been explored from, as on the platform's own map. */
const IDEAS = {
  cadence: ['Barokk záradék (IV–V–I)', 'Baroque cadence (IV–V–I)'],
  bass: ['Lépésenként ereszkedő basszus', 'Bass descending by step'],
  waiting: ['Késleltetéslánc', 'Chain of suspensions'],
};
const WORKS = [
  {
    id: 'menuet',
    at: [215, 300],
    by: 'Christian Petzold',
    name: ['G-dúr menüett', 'Minuet in G major'],
    more: 'BWV Anh. 114',
    lights: [0.8, 0.5, 0.35, 0.6],
    ideas: ['cadence'],
  },
  {
    id: 'ruf',
    at: [290, 150],
    by: 'Johann Sebastian Bach',
    name: ['Ich ruf zu dir, Herr Jesu Christ', 'Ich ruf zu dir, Herr Jesu Christ'],
    more: 'BWV 639',
    lights: [0.9, 0.2, 0.55, 0.95],
    ideas: ['cadence', 'waiting'],
  },
  {
    id: 'prelude',
    at: [565, 180],
    by: 'Johann Sebastian Bach',
    name: ['C-dúr prelúdium', 'Prelude in C major'],
    more: 'BWV 846',
    lights: [0.35, 0.1, 0.85, 0.6],
    ideas: ['cadence', 'bass', 'waiting'],
  },
  {
    id: 'chopin',
    at: [445, 268],
    by: 'Frédéric Chopin',
    name: ['c-moll prelűd', 'Prelude in C minor'],
    more: 'Op. 28/20',
    lights: [0.45, 0.35, 0.4, 0.4],
    ideas: ['bass'],
  },
  {
    id: 'wachet',
    at: [385, 400],
    by: 'Johann Sebastian Bach',
    name: ['Wachet auf, ruft uns die Stimme', 'Wachet auf, ruft uns die Stimme'],
    more: 'BWV 645',
    lights: [0.5, 0.75, 0.15, 0.3],
    ideas: ['cadence'],
  },
  {
    id: 'loss',
    at: [600, 365],
    by: 'Robert Schumann',
    name: ['Az első veszteség', 'First Loss'],
    more: 'Op. 68/16',
    lights: [0.7, 0.3, 0.75, 0.15],
    ideas: [],
  },
];
/** The first words of a chorale are enough on the map: “Ich ruf zu dir”. */
const short = (s) => s.split(',')[0];

export default function RepertoireMap({ lang }) {
  const t = pick(lang);
  const [id, setId] = useState('menuet');
  const [idea, setIdea] = useState('cadence');
  const work = WORKS.find((w) => w.id === id);
  const pairs = WORKS.flatMap((a, i) => WORKS.slice(i + 1).flatMap((b) => a.ideas.filter((x) => b.ideas.includes(x)).map((x) => [a, b, x])));
  const far = (v) => (v > 0.75 ? t('otthonos', 'at home') : v > 0.4 ? t('alakul', 'taking shape') : t('első lépések', 'first steps'));
  return (
    <div className="edu-map">
      <svg viewBox="0 0 800 520" role="group" aria-label={t('Egy mintatanítvány repertoártérképe', 'Repertoire map of a sample student')}>
        <g className="edu-orbits" aria-hidden="true">
          {[80, 155, 230].map((r) => (
            <circle key={r} cx="400" cy="265" r={r} />
          ))}
          <path d="M150 265H650M400 30V500" />
        </g>
        <g className="edu-compass" aria-hidden="true">
          <text x="400" y="22" textAnchor="middle">
            {t(...perspectives.LISTEN.name)}
          </text>
          <text x="400" y="515" textAnchor="middle">
            {t(...perspectives.COMPOSE.name)}
          </text>
          <text x="138" y="270" textAnchor="end">
            {t(...perspectives.PLAY.name)}
          </text>
          <text x="662" y="270">
            {t(...perspectives.IMPROVISE.name)}
          </text>
        </g>
        <g aria-hidden="true">
          {pairs.map(([a, b, x]) => (
            <path
              key={a.id + b.id + x}
              className={x === idea ? 'edu-thread lit' : 'edu-thread'}
              d={`M${a.at} Q${(a.at[0] + b.at[0]) / 2 + (b.at[1] - a.at[1]) * 0.14} ${(a.at[1] + b.at[1]) / 2 - (b.at[0] - a.at[0]) * 0.14} ${b.at}`}
            />
          ))}
        </g>
        {WORKS.map((w) => (
          <g
            key={w.id}
            transform={`translate(${w.at})`}
            className="edu-world"
            role="button"
            tabIndex={0}
            aria-pressed={w.id === id}
            aria-label={`${w.by}: ${t(...w.name)}`}
            onClick={() => setId(w.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setId(w.id);
              }
            }}
          >
            <circle r="37" className="edu-halo" />
            <g transform="scale(.6)">
              <Petals lights={w.lights} />
            </g>
            <text y="54" textAnchor="middle" aria-hidden="true">
              {short(t(...w.name))}
            </text>
          </g>
        ))}
      </svg>
      <div className="edu-map-side">
        <div aria-live="polite">
          <p className="ed-type">{work.by}</p>
          <h3>{t(...work.name)}</h3>
          <p className="edu-small">{work.more}</p>
          <dl className="edu-lights">
            {order.map((p, i) => (
              <div key={p}>
                <dt>
                  <Dot p={p} /> {t(...perspectives[p].name)}
                </dt>
                <dd>
                  <i>
                    <b style={{ width: `${work.lights[i] * 100}%`, background: perspectives[p].color }} />
                  </i>
                  {far(work.lights[i])}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="edu-choice">
          <span>{t('Közös zenei gondolat', 'Shared musical idea')}</span>
          <div className="lab-switches" role="group" aria-label={t('Közös zenei gondolat', 'Shared musical idea')}>
            {Object.entries(IDEAS).map(([k, name]) => (
              <button type="button" key={k} aria-pressed={k === idea} onClick={() => setIdea(k)}>
                {t(...name)}
              </button>
            ))}
          </div>
        </div>
        <p className="lab-feedback" aria-live="polite">
          {t('Itt is megtalálható:', 'Also found in:')}{' '}
          {WORKS.filter((w) => w.ideas.includes(idea))
            .map((w) => t(...w.name))
            .join(' · ')}
        </p>
      </div>
    </div>
  );
}
