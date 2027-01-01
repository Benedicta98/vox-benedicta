'use client';
import { useEffect, useState } from 'react';
import { say, tr, ui } from '@/i18n';
import { useDraft } from '@/lib/keep';

// What a visitor has chosen or entered in a demo is kept in this tab (useDraft), so a change of language continues it.
let n = [
  tr('Keress két lehetséges időpontot a próbára a naptáradban.', 'Find two possible rehearsal times in your calendar.'),
  tr('Nézd meg, melyik időpontban szabad a terem.', 'Check at which of those times the room is free.'),
  tr('Írd egyetlen egyeztető üzenetbe az időpontot és a helyszínt.', 'Write one message to arrange the time and the place.'),
];
function AccessibilityDemo({ lang }) {
  const w = ui(lang);
  let [q, a] = useDraft('lab-schedule', []);
  let t = Array.isArray(q) ? q.slice(0, n.length) : [];
  let o = t.length;
  let c = t.filter((e) => e === 'done').length;
  let d = o - c;
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{tr('Példafeladat · próba egyeztetése', 'Example task · scheduling a rehearsal')[lang]}</span>
        <span>{say(w.label.position, { n: Math.min(o + 1, n.length), total: n.length })}</span>
      </div>
      <div className="lab-current-step" aria-live="polite">
        {o < n.length ? <p>{n[o][lang]}</p> : <p>{tr('Minden lépést áttekintettél.', 'You have been through every step.')[lang]}</p>}
        <p className="lab-feedback">
          {w.status.done} · {c} {'\u00a0'} {w.status.leftForLater} · {d}
        </p>
      </div>
      {o < n.length && (
        <div className="lab-step-actions">
          <button type="button" className="lab-button" onClick={() => a([...t, 'done'])}>
            {w.action.markStepDone}
          </button>
          <button type="button" className="lab-text-button" onClick={() => a([...t, 'later'])}>
            {w.action.leaveForLater}
          </button>
        </div>
      )}
      {d > 0 && (
        <details className="lab-deferred">
          <summary>
            {w.status.deferredSteps} ({d})
          </summary>
          <ul>
            {t.map(
              (s, r) =>
                s === 'later' && (
                  <li key={n[r].en}>
                    {n[r][lang]}
                    <button
                      type="button"
                      className="lab-text-button"
                      aria-label={tr('Későbbre hagyott lépés kész', 'Complete deferred step')[lang] + ' · ' + n[r][lang]}
                      onClick={() => a(t.map((e, i) => (i === r ? 'done' : e)))}
                    >
                      {tr('Későbbre hagyott lépés kész', 'Complete deferred step')[lang]}
                    </button>
                  </li>
                ),
            )}
          </ul>
        </details>
      )}
      {o > 0 && (
        <button type="button" className="lab-text-button" onClick={() => a(t.slice(0, -1))}>
          {w.action.previousStep}
        </button>
      )}
    </div>
  );
}
let o = [
  {
    // The first level has one name on the whole site, so it comes from the dictionary (label.music).
    word: 'levelOutline',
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
      'The root repeats in minims. Above it, first the third and then the fifth bring out the notes of each chord.',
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
    name: tr('Gerinchangok', 'Structural notes'),
    description: tr(
      'Az akkordhangok most egymás után szólalnak meg. A negyedek kirajzolják a dallam fő irányát.',
      'The notes of each chord now sound one after another. Crotchets trace the main contour of the melody.',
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
      'Another note now sounds between the crotchets. The C major and G major harmonies can still be followed throughout the running quavers.',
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
      aria-label={
        tr('Kétütemes kottapélda: C-dúr, majd G-dúr. ', 'Two-bar music example: C major, then G major. ')[lang] + o[level].description[lang]
      }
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
  const w = ui(lang);
  let [q, a] = useDraft('lab-reduction', 0);
  let t = o[q] ? q : 0;
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{w.label.music.musicExample}</span>
        <span>
          {say(w.label.music.levelOf, { n: t + 1, total: o.length })} · {w.label.music.keyCMajor} · 4/4
        </span>
      </div>
      <ReductionScore level={t} lang={lang} />
      <div className="lab-switches" role="group" aria-label={w.label.music.reductionLevel}>
        {o.map((r, l) => (
          <button type="button" aria-pressed={l === t} onClick={() => a(l)} key={l}>
            {r.word ? w.label.music[r.word] : r.name[lang]}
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
      tr('Kinyitom a kottát a kezdő ütemnél.', 'Open the score at the starting bar.'),
      tr('Helyet csinálok a hangszernél.', 'Clear a space at the instrument.'),
      tr('Kiválasztom az első frázist.', 'Choose the first phrase.'),
    ],
  },
  {
    title: tr('Olvasás', 'Reading'),
    cues: [
      tr('A székem mellé készítem a könyvet.', 'Place the book beside my chair.'),
      tr('Előkészítem a világítást.', 'Prepare the lighting.'),
      tr('Csendes helyre teszem a telefont.', 'Put my phone where it won’t disturb me.'),
    ],
  },
  {
    title: tr('Alkotás', 'Creating'),
    cues: [
      tr('Leírok egy ötletet a jegyzetfüzetbe.', 'Write one idea in a notebook.'),
      tr('Kikészítem a szükséges eszközöket.', 'Set out the tools I need.'),
      tr('Kijelölöm az első tíz percet.', 'Reserve the first ten minutes.'),
    ],
  },
];
function LifeQuestDemo({ lang }) {
  const w = ui(lang);
  let [q, a] = useDraft('lab-lifequest-goal', 0);
  let [k, i] = useDraft('lab-lifequest-done', []);
  let t = h[q] ? q : 0;
  let n = Array.isArray(k) ? k : [];
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{tr('Mai cél', 'Today’s goal')[lang]}</span>
        <span>
          {say(w.label.position, { n: n.length, total: 3 })} · {n.length * 10} {w.label.unit.xp}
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
            <input type="checkbox" checked={n.includes(a)} onChange={() => i(n.includes(a) ? n.filter((e) => e !== a) : [...n, a])} />
            <span>
              {t[lang]}
              {a === 0 && <small className="lab-minimum">{tr('Minimumfeladat', 'Minimum task')[lang]}</small>}
            </span>
          </label>
        ))}
      </div>
      <p className="lab-feedback" aria-live="polite">
        {n.length === 3
          ? tr('A környezet készen áll a kezdésre.', 'Your surroundings are ready: you can begin.')[lang]
          : tr('Most alakul a környezet az első lépéshez.', 'Your surroundings are taking shape for the first step.')[lang]}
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
  const w = ui(lang);
  let [t, a] = useState([]);
  let [n, i] = useDraft('lab-journal-title', '');
  let [o, c] = useDraft('lab-journal-tempo', '72');
  let [d, h] = useDraft('lab-journal-stage', 0);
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
        <span>{say(w.label.position, { n: t.length, total: 20 })}</span>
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
                ? w.status.entrySaved
                : w.status.entrySavedForVisit,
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
          {w.label.music.tempo} ({w.label.unit.bpm})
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
        <button className="lab-button">{w.action.logEntry}</button>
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
              <span>
                {a.tempo} {w.label.unit.bpm}
              </span>
              <button
                type="button"
                aria-label={w.action.removeEntry + ' · ' + a.title}
                onClick={() => {
                  j(t.filter((e, t) => t !== r));
                  g(w.status.entryRemoved);
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="lab-feedback" role="status">
        {m || tr('A napló a legutóbbi húsz bejegyzést őrzi meg.', 'The journal keeps your twenty most recent entries.')[lang]}
      </p>
    </div>
  );
}
let g = [
  [1, 2, 3, 1, 2, 3, 4, 5],
  [5, 4, 3, 2, 1, 3, 2, 1],
];
function FingeringDemo({ lang }) {
  const w = ui(lang);
  let [q, a] = useDraft('lab-fingering-hand', 0);
  let [k, i] = useDraft('lab-fingering', g);
  let t = q === 1 ? 1 : 0;
  let n = Array.isArray(k) && k.length === 2 && k.every((e) => Array.isArray(e) && e.length === 8) ? k : g;
  return (
    <div className="lab-demo-screen">
      <div className="lab-displayline">
        <span>{tr('Manuál', 'Manual')[lang]}</span>
        <span>{w.label.music.keyCMajor}</span>
      </div>
      <div className="lab-switches" role="group" aria-label={tr('Kéz', 'Hand')[lang]}>
        {[w.label.music.rightHand, w.label.music.leftHand].map((r, l) => (
          <button type="button" aria-pressed={t === l} onClick={() => a(l)} key={l}>
            {r}
          </button>
        ))}
      </div>
      <div className="lab-keyboard">
        {['C', 'D', 'E', 'F', 'G', 'A', tr('H', 'B')[lang], 'C'].map((a, r) => (
          <button
            type="button"
            data-black={[0, 1, 3, 4, 5].includes(r)}
            aria-label={n[t][r] + a + ' · ' + a + (r === 7 ? '5' : '4') + ' · ' + say(w.label.music.finger, { n: n[t][r] })}
            onClick={() => i(n.map((e, a) => (a === t ? e.map((e, t) => (t === r ? (e % 5) + 1 : e)) : e)))}
            key={r}
          >
            <strong>{n[t][r]}</strong>
            {a}
          </button>
        ))}
      </div>
      <button className="lab-text-button" type="button" onClick={() => i(g)}>
        {w.action.restoreSampleFingering} ↺
      </button>
    </div>
  );
}
// The chosen length, the seconds left and, while the timer runs, the moment it ends.
let f = { total: 60, left: 60, until: 0 };
function FocusDemo({ lang }) {
  const w = ui(lang);
  // Kept as one draft, so a timer that is running goes on running in the other language.
  let [q, s] = useDraft('lab-focus', f);
  let k = q && q.total > 0 && q.left >= 0 && q.until >= 0 ? q : f;
  let [m, x] = useState(0);
  let t = k.total;
  let o = k.until > 0;
  let n = o ? Math.min(t, Math.max(0, Math.ceil((k.until - m) / 1000))) : k.left;
  useEffect(() => {
    if (!o) {
      return;
    }
    let e = () => {
      if (Date.now() >= k.until) {
        s({ total: t, left: 0, until: 0 });
      } else {
        x(Date.now());
      }
    };
    e();
    let i = window.setInterval(e, 200);
    return () => window.clearInterval(i);
  }, [o, k.until, t, s]);
  let h = (e) => s({ total: e, left: e, until: 0 });
  return (
    <div className="lab-demo-screen lab-timer">
      <div className="lab-displayline">
        <span>{tr('Fókuszidő', 'Focus time')[lang]}</span>
        <span>{o ? w.status.inProgress : tr('Csendes mód', 'Silent mode')[lang]}</span>
      </div>
      <div className="lab-switches" role="group" aria-label={w.label.timer.duration}>
        {[60, 180, 300].map((a) => (
          <button type="button" onClick={() => h(a)} aria-pressed={t === a} key={a}>
            {say(w.label.unit.minutes, { n: a / 60 })}
          </button>
        ))}
      </div>
      <p className="lab-clock" role="timer" aria-label={w.label.timer.remaining}>
        {String(Math.floor(n / 60)).padStart(2, '0')}
        <span>:</span>
        {String(n % 60).padStart(2, '0')}
      </p>
      <progress max={t} value={t - n} aria-label={w.label.timer.elapsed} />
      <div className="lab-timer-actions">
        <button
          type="button"
          className="lab-button"
          onClick={() => {
            if (o) {
              s({ total: t, left: n, until: 0 });
            } else {
              let e = n || t;
              let i = Date.now();
              x(i);
              s({ total: t, left: e, until: i + e * 1000 });
            }
          }}
        >
          {o ? w.action.timerPause : n < t && n > 0 ? w.action.timerResume : w.action.timerStart}
        </button>
        <button type="button" className="lab-text-button" onClick={() => h(t)}>
          {w.action.timerReset}
        </button>
      </div>
      <span role="status">{n === 0 ? tr('A csendes szünet véget ért.', 'Your quiet pause is over.')[lang] : ''}</span>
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
