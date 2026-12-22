'use client';
import { useEffect, useRef, useState } from 'react';
import { tr } from '../lib/tr';

let n = [
  tr('Keress két lehetséges időpontot a próbára a naptáradban.', 'Find two possible rehearsal times in your calendar.'),
  tr('Nézd meg, melyik időpontban szabad a terem.', 'Check which time the room is available.'),
  tr('Írd egyetlen egyeztető üzenetbe az időpontot és a helyszínt.', 'Put the time and place together in one scheduling message.'),
];
function AccessibilityDemo({ lang }) {
  let [t, a] = useState([]);
  let o = t.length;
  let c = t.filter((e) => e === 'done').length;
  let d = o - c;
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{tr('Példafeladat · próba egyeztetése', 'Example task · scheduling a rehearsal')[lang]}</span>
        <span>
          {Math.min(o + 1, n.length)} / {n.length}
        </span>
      </div>
      <div className="lab-current-step" aria-live="polite">
        {o < n.length ? <p>{n[o][lang]}</p> : <p>{tr('A lépések áttekintése kész.', 'Step review complete.')[lang]}</p>}
        <p className="lab-feedback">
          {tr('Kész', 'Done')[lang]} · {c}   {tr('Későbbre hagyva', 'Deferred')[lang]} · {d}
        </p>
      </div>
      {o < n.length && (
        <div className="lab-step-actions">
          <button type="button" className="lab-button" onClick={() => a((e) => [...e, 'done'])}>
            {tr('Lépés kész', 'Mark step done')[lang]}
          </button>
          <button type="button" className="lab-text-button" onClick={() => a((e) => [...e, 'later'])}>
            {tr('Későbbre hagyom', 'Leave for later')[lang]}
          </button>
        </div>
      )}
      {d > 0 && (
        <details className="lab-deferred">
          <summary>
            {tr('Elhalasztott teendők', 'Deferred tasks')[lang]} ({d})
          </summary>
          <ul>
            {t.map(
              (t, r) =>
                t === 'later' && (
                  <li key={n[r].en}>
                    {n[r][lang]}
                    <button
                      type="button"
                      className="lab-text-button"
                      aria-label={tr('Elhalasztott lépés kész', 'Complete deferred step')[lang] + ' · ' + n[r][lang]}
                      onClick={() => a((e) => e.map((e, t) => (t === r ? 'done' : e)))}
                    >
                      {tr('Elhalasztott lépés kész', 'Complete deferred step')[lang]}
                    </button>
                  </li>
                ),
            )}
          </ul>
        </details>
      )}
      {o > 0 && (
        <button type="button" className="lab-text-button" onClick={() => a((e) => e.slice(0, -1))}>
          {tr('Előző lépés', 'Previous step')[lang]}
        </button>
      )}
    </div>
  );
}
let o = [
  {
    name: tr('Akkordváz', 'Chord skeleton'),
    description: tr(
      'Ütemenként egy akkord szól. A C-dúr hármashangzat a tonika, a G-dúr a domináns.',
      'Each bar holds one chord. The C major triad is the tonic and the G major triad is the dominant.',
    ),
    bars: [[[0, 2, 4]], [[4, 6, 8]]],
  },
  {
    name: tr('Hangközök', 'Intervals'),
    description: tr(
      'Az alaphang félkottákban ismétlődik. Fölötte előbb a terc, majd a kvint emeli ki az akkord hangjait.',
      'The root repeats in half notes. First a third, then a fifth above it brings out the notes of each chord.',
    ),
    bars: [
      [
        [0, 2],
        [0, 4],
      ],
      [
        [4, 6],
        [4, 8],
      ],
    ],
  },
  {
    name: tr('Gerinchangok', 'Main notes'),
    description: tr(
      'Az akkordhangok most egymás után szólalnak meg. A negyedek kirajzolják a dallam fő irányát.',
      'The chord tones now sound in succession. Quarter notes trace the main contour of the melody.',
    ),
    bars: [
      [[0], [2], [4], [2]],
      [[4], [6], [8], [6]],
    ],
  },
  {
    name: tr('Dallam', 'Melody'),
    description: tr(
      'A negyedek között is megszólal egy-egy hang. A teljes nyolcadmozgásban végig követhető a C-dúr és a G-dúr harmónia.',
      'Another note now falls between each pair of beats. The C major and G major harmonies remain audible throughout the eighth-note melody.',
    ),
    bars: [
      [[0], [1], [2], [3], [4], [3], [2], [0]],
      [[4], [5], [6], [7], [8], [7], [6], [4]],
    ],
  },
];
function ReductionScore({ level, lang }) {
  return (
    <svg
      viewBox="0 0 640 160"
      className="lab-score"
      role="img"
      aria-label={(lang === 'hu' ? 'Két ütemes C-dúr–G-dúr kottapélda. ' : 'Two-bar C major to G major example. ') + o[level].description[lang]}
    >
      <g stroke="currentColor" opacity=".37" strokeWidth="1">
        {[62, 72, 82, 92, 102].map((e) => (
          <path d={`M18 ${e} H620`} key={e} />
        ))}
      </g>
      <text x="16" y="100" fill="currentColor" fontFamily="Noto Music, Apple Symbols, Segoe UI Symbol, serif" fontSize="46">
        𝄞
      </text>
      <g fill="currentColor" fontFamily="Georgia, serif" fontSize="24" fontWeight="bold" textAnchor="middle">
        <text x="62" y="81">
          4
        </text>
        <text x="62" y="102">
          4
        </text>
      </g>
      <g stroke="currentColor">
        <path d="M336 62v40 M616 62v40" />
        <path d="M621 62v40" strokeWidth="3" />
      </g>
      {o[level].bars.map((e, t) => (
        <g key={t}>
          {e.map((a, r) => {
            let l = (t ? 347 : 66) + ((r + 0.5) / e.length) * 257;
            let n = Math.floor(r / 4) * 4;
            let i = e.slice(n, n + 4).flat();
            let o = 112 - Math.max(...(e.length === 8 ? i : a)) * 5 - 28;
            let c = 112 - Math.min(...a) * 5;
            return (
              <g stroke="currentColor" strokeWidth="1.6" key={r}>
                {a.includes(0) && <path d={`M${l - 10} 112h20`} />}
                {e.length > 1 && <path d={`M${l + 5} ${c}V${o}`} />}
                {e.length === 8 && r % 4 == 0 && <path d={`M${l + 4.2} ${o}h${771 / e.length + 1.6}`} strokeWidth="4" />}
                {a.map((t) => (
                  <ellipse
                    cx={l}
                    cy={112 - t * 5}
                    rx={e.length === 1 ? 7 : 5.7}
                    ry="3.9"
                    transform={`rotate(-16 ${l} ${112 - t * 5})`}
                    fill={e.length <= 2 ? '#15191b' : 'currentColor'}
                    key={t}
                  />
                ))}
              </g>
            );
          })}
          <text x={t ? 475 : 200} y="148" textAnchor="middle" fill="#c6a46c" fontFamily="Georgia, serif" fontSize="18">
            {t ? 'G · V' : 'C · I'}
          </text>
        </g>
      ))}
    </svg>
  );
}
function Reduction({ lang }) {
  let [t, a] = useState(0);
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{tr('Kottapélda', 'Score example')[lang]}</span>
        <span>
          {tr('Szint', 'Level')[lang]} {t + 1} / {o.length} · {tr('C-dúr', 'C major')[lang]} · 4/4
        </span>
      </div>
      <ReductionScore level={t} lang={lang} />
      <div className="lab-switches" role="group" aria-label={tr('Redukciós réteg', 'Reduction layer')[lang]}>
        {o.map((r, l) => (
          <button type="button" aria-pressed={l === t} onClick={() => a(l)} key={r.name.hu}>
            {r.name[lang]}
          </button>
        ))}
      </div>
      <p className="lab-feedback" aria-live="polite">
        {o[t].description[lang]}
      </p>
    </div>
  );
}
let h = [
  {
    title: tr('Gyakorlás', 'Practice'),
    cues: [
      tr('A kottát a kezdő ütemnél kinyitom.', 'Open the score at the starting bar.'),
      tr('A hangszernél helyet készítek.', 'Clear a place at the instrument.'),
      tr('Kiválasztom az első frázist.', 'Choose the first phrase.'),
    ],
  },
  {
    title: tr('Olvasás', 'Reading'),
    cues: [
      tr('A könyvet a székemhez készítem.', 'Place the book beside my chair.'),
      tr('Előkészítem a világítást.', 'Prepare the lighting.'),
      tr('A telefont csendes helyre teszem.', 'Put my phone somewhere quiet.'),
    ],
  },
  {
    title: tr('Alkotás', 'Creating'),
    cues: [
      tr('Egy ötletet leírok a jegyzetfüzetbe.', 'Write one idea in a notebook.'),
      tr('A szükséges eszközöket kikészítem.', 'Set out the tools I need.'),
      tr('Kijelölöm az első tíz percet.', 'Reserve the first ten minutes.'),
    ],
  },
];
function LifeQuestDemo({ lang }) {
  let [t, a] = useState(0);
  let [n, i] = useState([]);
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{tr('Mai cél', "Today's goal")[lang]}</span>
        <span>
          {n.length} / 3 · {n.length * 10} XP
        </span>
      </div>
      <div className="lab-switches" role="group" aria-label={tr('Választható célok', 'Available goals')[lang]}>
        {h.map((r, l) => (
          <button
            type="button"
            aria-pressed={t === l}
            onClick={() => {
              if (t !== l) {
                a(l);
                i([]);
              }
            }}
            key={l}
          >
            {r.title[lang]}
          </button>
        ))}
      </div>
      <div className="lab-steps">
        {h[t].cues.map((t, a) => (
          <label key={t.en}>
            <input type="checkbox" checked={n.includes(a)} onChange={() => i((e) => (e.includes(a) ? e.filter((e) => e !== a) : [...e, a]))} />
            <span>
              {t[lang]}
              {a === 0 && <small className="lab-minimum">{tr('Minimumfeladat', 'Minimum task')[lang]}</small>}
            </span>
          </label>
        ))}
      </div>
      <p className="lab-feedback" aria-live="polite">
        {n.length === 3
          ? tr('A környezet készen áll a kezdésre.', 'Your surroundings are ready for a start.')[lang]
          : tr('Az első lépés környezete most alakul.', 'Your preparation for the first step is taking shape.')[lang]}
      </p>
    </div>
  );
}
let u = [
  tr('Ismerkedés a művel', 'Exploring the piece'),
  tr('Részletek gyakorlása', 'Working on passages'),
  tr('Részek összekapcsolása', 'Joining sections'),
  tr('Egybefüggő átjátszás', 'Playing through'),
];
let p = 'kb-repertoire-demo-v1';
function PracticeJournalDemo({ lang }) {
  let [t, a] = useState([]);
  let [n, i] = useState('');
  let [o, c] = useState('72');
  let [d, h] = useState(0);
  let [m, g] = useState('');
  useEffect(() => {
    try {
      let e = JSON.parse(localStorage.getItem(p) || '[]');
      if (Array.isArray(e)) {
        a(e.filter((e) => e && typeof e.title == 'string' && Number.isFinite(e.tempo) && Number.isFinite(e.at)).slice(0, 20));
      }
    } catch {}
  }, []);
  let j = (e) => {
    a(e);
    try {
      localStorage.setItem(p, JSON.stringify(e));
      return true;
    } catch {
      return false;
    }
  };
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{tr('Saját repertoár', 'My repertoire')[lang]}</span>
        <span>{t.length} / 20</span>
      </div>
      <form
        className="lab-journal-form lab-stage-form"
        onSubmit={(a) => {
          a.preventDefault();
          if (n.trim()) {
            g(
              j(
                [
                  {
                    title: n.trim(),
                    tempo: Number(o),
                    at: Date.now(),
                    stage: d,
                  },
                  ...t,
                ].slice(0, 20),
              )
                ? tr('Bejegyzés mentve ezen az eszközön.', 'Entry saved on this device.')[lang]
                : tr('A bejegyzés erre a látogatásra elmentve.', 'Entry saved for this visit.')[lang],
            );
            i('');
          }
        }}
      >
        <label>
          {tr('A mű címe', 'Piece title')[lang]}
          <input required={true} maxLength={70} value={n} pattern={'.*\\S.*'} onChange={(e) => i(e.target.value)} />
        </label>
        <label>
          {tr('Tempó (BPM)', 'Tempo (BPM)')[lang]}
          <input required={true} type="number" min="20" max="360" value={o} onChange={(e) => c(e.target.value)} />
        </label>
        <label>
          {tr('Gyakorlási szakasz', 'Practice stage')[lang]}
          <select value={d} onChange={(e) => h(Number(e.target.value))}>
            {u.map((t, a) => (
              <option value={a} key={t.en}>
                {t[lang]}
              </option>
            ))}
          </select>
        </label>
        <button className="lab-button">{tr('Rögzítés', 'Record')[lang]}</button>
      </form>
      {t.length > 0 && (
        <ol className="lab-log">
          {t.map((a, r) => (
            <li key={a.at + '-' + r}>
              <span>
                {a.title}
                {typeof a.stage == 'number' && u[a.stage] && (
                  <small className="lab-entry-stage">
                    {u[a.stage][lang]}
                    <progress value={a.stage + 1} max={u.length} aria-label={tr('Gyakorlási szakasz', 'Practice stage')[lang] + ' · ' + a.title} />
                  </small>
                )}
              </span>
              <span>{a.tempo} BPM</span>
              <button
                type="button"
                aria-label={tr('Bejegyzés törlése', 'Remove entry')[lang] + ' · ' + a.title}
                onClick={() => {
                  j(t.filter((e, t) => t !== r));
                  g(tr('Bejegyzés törölve.', 'Entry removed.')[lang]);
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="lab-feedback" role="status">
        {m || tr('A napló az utolsó húsz bejegyzést őrzi meg.', 'The journal keeps your twenty most recent entries.')[lang]}
      </p>
    </div>
  );
}
let g = [
  [1, 2, 3, 1, 2, 3, 4, 5],
  [5, 4, 3, 2, 1, 3, 2, 1],
];
function FingeringDemo({ lang }) {
  let [t, a] = useState(0);
  let [n, i] = useState(g);
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{tr('Manuál', 'Manual')[lang]}</span>
        <span>{tr('C-dúr', 'C major')[lang]}</span>
      </div>
      <div className="lab-switches" role="group" aria-label={tr('Kéz', 'Hand')[lang]}>
        {[tr('Jobb kéz', 'Right hand'), tr('Bal kéz', 'Left hand')].map((r, l) => (
          <button type="button" aria-pressed={t === l} onClick={() => a(l)} key={l}>
            {r[lang]}
          </button>
        ))}
      </div>
      <div className="lab-keyboard">
        {['C', 'D', 'E', 'F', 'G', 'A', lang === 'hu' ? 'H' : 'B', 'C'].map((a, r) => (
          <button
            type="button"
            data-black={[0, 1, 3, 4, 5].includes(r)}
            aria-label={n[t][r] + a + ' · ' + a + (r === 7 ? '5' : '4') + ' · ' + tr('ujjszám', 'finger')[lang] + ' ' + n[t][r]}
            onClick={() => i((e) => e.map((e, a) => (a === t ? e.map((e, t) => (t === r ? (e % 5) + 1 : e)) : e)))}
            key={r}
          >
            <strong>{n[t][r]}</strong>
            {a}
          </button>
        ))}
      </div>
      <button className="lab-text-button" type="button" onClick={() => i(g)}>
        {tr('Mintaujjrend visszaállítása', 'Restore sample fingering')[lang]} ↺
      </button>
    </div>
  );
}
function FocusDemo({ lang }) {
  let [t, a] = useState(60);
  let [n, i] = useState(60);
  let [o, c] = useState(false);
  let d = useRef(0);
  useEffect(() => {
    if (!o) {
      return;
    }
    let e = window.setInterval(() => {
      let e = Math.max(0, Math.ceil((d.current - Date.now()) / 1000));
      i(e);
      if (e === 0) {
        c(false);
      }
    }, 200);
    return () => window.clearInterval(e);
  }, [o]);
  let h = (e) => {
    a(e);
    i(e);
    c(false);
  };
  return (
    <div className="lab-demo-screen lab-timer">
      <div className="lab-displayline">
        <span>{tr('Fókuszidő', 'Focus time')[lang]}</span>
        <span>{o ? tr('Folyamatban', 'In progress')[lang] : tr('Csendes mód', 'Silent mode')[lang]}</span>
      </div>
      <div className="lab-switches" role="group" aria-label={tr('Időtartam', 'Duration')[lang]}>
        {[60, 180, 300].map((a) => (
          <button type="button" onClick={() => h(a)} aria-pressed={t === a} key={a}>
            {a / 60} {tr('perc', 'min')[lang]}
          </button>
        ))}
      </div>
      <p className="lab-clock" role="timer" aria-label={tr('Hátralévő idő', 'Remaining time')[lang]}>
        {String(Math.floor(n / 60)).padStart(2, '0')}
        <span>:</span>
        {String(n % 60).padStart(2, '0')}
      </p>
      <progress max={t} value={t - n} aria-label={tr('Eltelt idő', 'Elapsed time')[lang]} />
      <div className="lab-timer-actions">
        <button
          type="button"
          className="lab-button"
          onClick={() => {
            if (o) {
              c(false);
            } else {
              let e = n || t;
              i(e);
              d.current = Date.now() + e * 1000;
              c(true);
            }
          }}
        >
          {o ? tr('Szünet', 'Pause')[lang] : n < t && n > 0 ? tr('Folytatás', 'Resume')[lang] : tr('Indítás', 'Start')[lang]}
        </button>
        <button type="button" className="lab-text-button" onClick={() => h(t)}>
          {tr('Visszaállítás', 'Reset')[lang]}
        </button>
      </div>
      <span role="status">{n === 0 ? tr('A figyelmi szünet véget ért.', 'Your attention break is complete.')[lang] : ''}</span>
    </div>
  );
}
function LabDemo({ id: e, lang }) {
  switch (e) {
    case 'irz':
      return <Reduction lang={lang} />;
    case 'lifequest':
      return <LifeQuestDemo lang={lang} />;
    case 'repertoire-tracker':
      return <PracticeJournalDemo lang={lang} />;
    case 'orgonaujjrend':
      return <FingeringDemo lang={lang} />;
    case 'cognitive-accessibility':
      return <AccessibilityDemo lang={lang} />;
    case 'antiscroll':
      return <FocusDemo lang={lang} />;
    default:
      return null;
  }
}

export { Reduction };
export default LabDemo;
