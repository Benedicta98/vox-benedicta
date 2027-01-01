'use client';
import { pick, tr, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';
import { Dot, Petals, order, perspectives } from './Rosette';

/* A fictional student's repertoire. Each work stands towards the perspectives it has been explored from, as on the platform's own map. */
const IDEAS = {
  cadence: tr('Barokk zárlat (IV–V–I)', 'Baroque cadence (IV–V–I)'),
  bass: tr('Lépésenként ereszkedő basszus', 'Stepwise descending bass'),
  waiting: tr('Késleltetéslánc', 'Chain of suspensions'),
};
/** A catalogue number is written the same in both languages; an opus number is not. */
const same = (s) => tr(s, s);
const WORKS = [
  {
    id: 'menuet',
    at: [215, 300],
    by: 'Christian Petzold',
    name: tr('G-dúr menüett', 'Minuet in G major'),
    more: same('BWV Anh. 114'),
    lights: [0.8, 0.5, 0.35, 0.6],
    ideas: ['cadence'],
  },
  {
    id: 'ruf',
    at: [290, 150],
    by: 'Johann Sebastian Bach',
    name: same('Ich ruf zu dir, Herr Jesu Christ'),
    more: same('BWV 639'),
    lights: [0.9, 0.2, 0.55, 0.95],
    ideas: ['cadence', 'waiting'],
  },
  {
    id: 'prelude',
    at: [565, 180],
    by: 'Johann Sebastian Bach',
    name: tr('C-dúr prelúdium', 'Prelude in C major'),
    more: same('BWV 846'),
    lights: [0.35, 0.1, 0.85, 0.6],
    ideas: ['cadence', 'bass', 'waiting'],
  },
  {
    id: 'chopin',
    at: [445, 268],
    by: 'Frédéric Chopin',
    name: tr('c-moll prelűd', 'Prelude in C minor'),
    more: tr('op. 28/20', 'Op. 28 No. 20'),
    lights: [0.45, 0.35, 0.4, 0.4],
    ideas: ['bass'],
  },
  {
    id: 'wachet',
    at: [385, 400],
    by: 'Johann Sebastian Bach',
    name: same('Wachet auf, ruft uns die Stimme'),
    more: same('BWV 645'),
    lights: [0.5, 0.75, 0.15, 0.3],
    ideas: ['cadence'],
  },
  {
    id: 'loss',
    at: [600, 365],
    by: 'Robert Schumann',
    name: tr('Első veszteség', 'First Loss'),
    more: tr('op. 68/16', 'Op. 68 No. 16'),
    lights: [0.7, 0.3, 0.75, 0.15],
    ideas: [],
  },
];
/** The first words of a chorale are enough on the map: “Ich ruf zu dir”. */
const short = (s) => s.split(',')[0];

export default function RepertoireMap({ lang }) {
  const t = pick(lang);
  const words = ui(lang);
  // The work and the idea that are open stay in the address: a link or the other language opens the same map.
  const [keptWork, setId] = useAddress('work', 'menuet');
  const [keptIdea, setIdea] = useAddress('idea', 'cadence');
  const work = WORKS.find((w) => w.id === keptWork) ?? WORKS[0];
  const id = work.id;
  const idea = Object.hasOwn(IDEAS, keptIdea) ? keptIdea : 'cadence';
  const pairs = WORKS.flatMap((a, i) => WORKS.slice(i + 1).flatMap((b) => a.ideas.filter((x) => b.ideas.includes(x)).map((x) => [a, b, x])));
  const far = (v) => (v > 0.75 ? t('otthonos', 'at home') : v > 0.4 ? t('alakul', 'taking shape') : t('első lépések', 'first steps'));
  return (
    <div className="edu-map" data-reveal="">
      <svg viewBox="0 0 800 520" role="group" aria-label={t('Egy mintatanítvány repertoártérképe', 'A sample student’s repertoire map')}>
        <g className="edu-orbits" aria-hidden="true">
          {[80, 155, 230].map((r) => (
            <circle key={r} cx="400" cy="265" r={r} />
          ))}
          <path d="M150 265H650M400 30V500" />
        </g>
        <g className="edu-compass" aria-hidden="true">
          <text x="400" y="22" textAnchor="middle">
            {perspectives.LISTEN.name[lang]}
          </text>
          <text x="400" y="515" textAnchor="middle">
            {perspectives.COMPOSE.name[lang]}
          </text>
          <text x="138" y="270" textAnchor="end">
            {perspectives.PLAY.name[lang]}
          </text>
          <text x="662" y="270">
            {perspectives.IMPROVISE.name[lang]}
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
            aria-label={`${w.by}: ${w.name[lang]}`}
            onClick={() => setId(w.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setId(w.id);
              }
            }}
          >
            {/* Room for a fingertip around the flower, however small the map is drawn. */}
            <circle r="56" className="edu-reach" />
            <circle r="44" className="edu-ring" />
            <circle r="37" className="edu-halo" />
            <g transform="scale(.6)">
              <Petals lights={w.lights} />
            </g>
            <text y="54" textAnchor="middle" aria-hidden="true">
              {short(w.name[lang])}
            </text>
          </g>
        ))}
      </svg>
      <div className="edu-map-side">
        <div aria-live="polite">
          <p className="ed-type">{work.by}</p>
          <h3>{work.name[lang]}</h3>
          <p className="edu-small">{work.more[lang]}</p>
          <dl className="edu-lights">
            {order.map((p, i) => (
              <div key={p}>
                <dt>
                  <Dot p={p} /> {perspectives[p].name[lang]}
                </dt>
                <dd>
                  <i>
                    <b style={{ '--v': work.lights[i], background: perspectives[p].color }} />
                  </i>
                  {far(work.lights[i])}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="edu-choice">
          <span>{words.label.education.sharedIdea}</span>
          <div className="lab-switches" role="group" aria-label={words.label.education.sharedIdea}>
            {Object.entries(IDEAS).map(([k, name]) => (
              <button type="button" key={k} aria-pressed={k === idea} onClick={() => setIdea(k)}>
                {name[lang]}
              </button>
            ))}
          </div>
        </div>
        <p className="lab-feedback" aria-live="polite">
          {t('Ezekben a művekben található meg:', 'Found in:')}{' '}
          {WORKS.filter((w) => w.ideas.includes(idea))
            .map((w) => w.name[lang])
            .join(' · ')}
        </p>
      </div>
    </div>
  );
}
