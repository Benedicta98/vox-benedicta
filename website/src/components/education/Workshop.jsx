'use client';
import { useEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { pick, say, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';
import Manual from './Manual';
import { Dot, order, perspectives } from './Rosette';
import Score, { levelName, levels, notesOf } from './Score';
import { usePlayer } from './usePlayer';

/* The same eight bars from four sides. The harmony of each bar is the one the platform's sample score uses. */
const COMPOSER = 'Christian Petzold';
const HARMONY = ['G', 'G', 'C', 'G', 'D7', 'G', 'D', 'D7'];
const ROLE = { G: 'T', C: 'S', D: 'D', D7: 'D', Am: 'S', 'F♯ø': 'D' };
const VOICES = { G: [55, 59, 62], C: [48, 55, 64], D: [50, 57, 66], D7: [50, 60, 66], Am: [57, 60, 64], 'F♯ø': [54, 57, 60, 64] };
const symbol = (c) => c.replace('7', '⁷');
const chord = (name, bar, staff = 1) => VOICES[name].map((m) => [bar * 3, 3, m, staff]);
const FINGERS = [
  [0, 5],
  [1, 1],
  [1.5, 2],
  [2, 3],
  [2.5, 4],
  [3, 5],
  [4, 1],
  [5, 1],
  [6, 3],
  [7, 1],
  [7.5, 2],
  [8, 3],
  [8.5, 4],
  [9, 5],
  [10, 1],
  [11, 1],
];

/** A label at the head of a button or a line; inside a sentence it stands in lower case. */
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const small = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** What lies on the desk, and which bar of it is sounding. */
function Head({ lang, t, beat }) {
  const w = ui(lang).label.music;
  return (
    <div className="lab-displayline">
      <span>{`${COMPOSER} · ${t('G-dúr menüett', 'Minuet in G major')}`}</span>
      <span data-now={beat === null ? undefined : ''}>
        {capital(beat === null ? say(w.bars, { a: 1, b: 8 }) : say(w.bar, { n: Math.floor(beat / 3) + 1 }))}
      </span>
    </div>
  );
}

function PlayButton({ playing, onPlay, onStop, lang, label }) {
  const w = ui(lang);
  return (
    <button type="button" className="lab-button edu-play" data-playing={playing || undefined} onClick={playing ? onStop : onPlay}>
      {playing ? <Square size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
      {playing ? w.action.stop : (label ?? w.action.listen)}
    </button>
  );
}

function Switch({ label, options, value, onChange }) {
  return (
    <div className="edu-choice">
      <span id={`c-${label}`}>{label}</span>
      <div className="lab-switches" role="group" aria-label={label}>
        {options.map(([v, name]) => (
          <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

const TEMPI = [58, 80, 120];

function PlayView({ lang, t, level, setLevel }) {
  const w = ui(lang);
  // The tempo is a choice too: it stays in the address like the perspective and the level.
  const [keptTempo, setTempo] = useAddress('tempo', '80');
  const bpm = TEMPI.includes(+keptTempo) ? +keptTempo : 80;
  const { beat, pace, sounding, playing, play, stop } = usePlayer();
  const from = (bar) => play(notesOf(level), { bpm, from: bar * 3 });
  return (
    <>
      <Head lang={lang} t={t} beat={beat} />
      <Score
        lang={lang}
        level={level}
        beat={beat}
        pace={pace}
        follow
        fingers={level === 'frame' ? [] : FINGERS}
        onBar={from}
        barLabel={(i) => say(w.a11y.playFromBar, { n: i + 1 })}
      />
      <Manual sounding={sounding} />
      <div className="edu-tools">
        <PlayButton playing={playing} onPlay={() => from(0)} onStop={stop} lang={lang} />
        <Switch
          label={w.label.music.level}
          value={level}
          options={levels.map((k) => [k, levelName(k, lang)])}
          onChange={(k) => {
            stop();
            setLevel(k);
          }}
        />
        <Switch
          label={w.label.music.tempo}
          value={bpm}
          options={[
            [58, t('Lassan', 'Slow')],
            [80, t('Nyugodtan', 'Relaxed')],
            [120, t('Tempóban', 'At tempo')],
          ]}
          onChange={(v) => {
            stop();
            setTempo(String(v));
          }}
        />
      </div>
      <p className="lab-feedback" aria-live="polite">
        {
          {
            frame: t(
              'A mű csontváza: ütemenként egyetlen akkord. Már ez is játszható, és megmutatja, hová tart a zene.',
              'The outline of the piece: a single chord in each bar. Even this can be played, and it shows where the music is heading.',
            ),
            tune: t(
              'A dallam már teljes, a bal kéz ütemenként egy hangot játszik. A számok egy lehetséges ujjrendet mutatnak az első négy ütemben.',
              'The melody is complete, while the left hand plays one note in each bar. The numbers show one possible fingering for the first four bars.',
            ),
            full: t(
              'Az eredeti nyolc ütem. Bármikor visszaléphetsz egy egyszerűbb szintre.',
              'The original eight bars. You can go back to a simpler level at any time.',
            ),
          }[level]
        }{' '}
        {t('Kattints egy ütemre, és onnan indul a lejátszás.', 'Select a bar to start playing from there.')}{' '}
        <span className="edu-desk">
          {t('A billentyűzeten a nyilakkal léphetsz ütemről ütemre.', 'From the keyboard, the arrow keys move from bar to bar.')}
        </span>
      </p>
    </>
  );
}

const FIFTHS = ['D7', 'Am', 'F♯ø'];
/** In the address the chords are called by plain letters: d7, am, f. */
const PLAIN = { D7: 'd7', Am: 'am', 'F♯ø': 'f' };

function ComposeView({ lang, t }) {
  const [keptFifth, keepFifth] = useAddress('harmony', 'd7');
  const fifth = FIFTHS.find((c) => PLAIN[c] === keptFifth) ?? 'D7';
  const setFifth = (c) => keepFifth(PLAIN[c]);
  const { beat, pace, sounding, playing, play, stop } = usePlayer();
  const harmony = HARMONY.map((c, i) => (i === 4 ? fifth : c));
  const listen = (c = fifth, from = 9, to = 18) => {
    const h = HARMONY.map((x, i) => (i === 4 ? c : x));
    play([...notesOf('tune').filter((n) => n[3] === 0), ...h.flatMap((x, i) => chord(x, i))], { bpm: 88, from, to });
  };
  return (
    <>
      <Head lang={lang} t={t} beat={beat} />
      <Score
        lang={lang}
        level="tune"
        beat={beat}
        pace={pace}
        follow
        marks={harmony.map((c, i) => ({ bar: i, text: symbol(c), sub: ROLE[c], strong: i === 4 }))}
      />
      <Manual sounding={sounding} />
      <div className="edu-tools">
        <PlayButton playing={playing} onPlay={() => listen(fifth, 0, 24)} onStop={stop} lang={lang} />
        <Switch
          label={t('Az 5. ütem harmóniája', 'Harmony of bar 5')}
          value={fifth}
          options={FIFTHS.map((c) => [c, symbol(c)])}
          onChange={(c) => {
            setFifth(c);
            listen(c);
          }}
        />
      </div>
      <p className="lab-feedback" aria-live="polite">
        {
          {
            D7: t(
              'Domináns szeptimakkord: a c és a fisz feszültsége egyenesen a G-dúr felé húz.',
              'A dominant seventh: the tension between C and F sharp pulls straight towards G major.',
            ),
            Am: t(
              'Szubdomináns színezetű a-moll: lágyabb út ugyanahhoz a tonikához, feszítő vezetőhang nélkül.',
              'A minor, subdominant in colour: a gentler route to the same tonic, without the pull of the leading note.',
            ),
            'F♯ø': t(
              'Fiszre épülő félszűkített szeptim: a domináns alaphangja hiányzik, a vonzása megmarad.',
              'A half-diminished seventh on F sharp: the root of the dominant is missing, but its pull remains.',
            ),
          }[fifth]
        }{' '}
        {t('T: tonika, S: szubdomináns, D: domináns.', 'T: tonic, S: subdominant, D: dominant.')}
      </p>
    </>
  );
}

const WHITE = [62, 64, 66, 67, 69, 71, 72, 74, 76, 78, 79];
const NAMES = { hu: ['D', 'E', 'Fisz', 'G', 'A', 'H', 'C', 'D', 'E', 'Fisz', 'G'], en: ['D', 'E', 'F♯', 'G', 'A', 'B', 'C', 'D', 'E', 'F♯', 'G'] };
const KEYS = 'asdfghjklé'.split('');
/** The middle row of the keyboard, wherever its letters are on this visitor's layout. */
const ROW = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'];
/** Read aloud, a sharp sign is often skipped: the key is named in words. */
const spoken = (name) => name.replace('♯', ' sharp');

function ImproviseView({ lang, t }) {
  const w = ui(lang);
  const { beat, pace, playing, play, stop, press } = usePlayer();
  const [held, setHeld] = useState([]);
  const down = useRef(new Map());
  const bar = beat === null ? 0 : Math.floor(beat / 3);
  const tones = VOICES[HARMONY[bar]].map((m) => m % 12);
  const lower = (id, midi) => {
    if (down.current.has(id)) return;
    down.current.set(id, press(midi));
    setHeld((h) => [...h, midi]);
  };
  const lift = (id, midi) => {
    down.current.get(id)?.();
    if (down.current.delete(id)) setHeld((h) => h.filter((m) => m !== midi));
  };
  useEffect(() => {
    const keys = down.current;
    return () => keys.forEach((let_go) => let_go());
  }, []);
  const keyed = (e, act) => {
    const i = ROW.includes(e.code) ? ROW.indexOf(e.code) : KEYS.indexOf(e.key.toLowerCase());
    if (i < 0 || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    e.preventDefault();
    act('k' + i, WHITE[i]);
  };
  return (
    <>
      <Head lang={lang} t={t} beat={beat} />
      <Score
        lang={lang}
        level="frame"
        beat={beat}
        pace={pace}
        marks={HARMONY.map((c, i) => ({ bar: i, text: symbol(c), sub: '', strong: i === bar && playing }))}
      />
      <div className="edu-tools">
        <PlayButton
          playing={playing}
          onPlay={() =>
            play(
              HARMONY.flatMap((c, i) => chord(c, i)),
              { bpm: 84, loop: true },
            )
          }
          onStop={stop}
          lang={lang}
          label={w.action.startAccompaniment}
        />
        <p className="edu-hint">
          {w.status.nowPlaying}: <strong>{symbol(HARMONY[bar])}</strong>.{' '}
          {t('A kiemelt billentyűk az akkord hangjai.', 'The highlighted keys belong to the chord.')}
        </p>
      </div>
      {/* The middle row of the keyboard plays too, once a key has the focus. */}
      <div
        className="edu-keys"
        role="group"
        aria-label={t('Billentyűk a rögtönzéshez: a G-dúr skála hangjai', 'Keys for improvising: the notes of the G major scale')}
        onKeyDown={(e) => keyed(e, lower)}
        onKeyUp={(e) => keyed(e, lift)}
      >
        {WHITE.map((m, i) => (
          <button
            type="button"
            key={m}
            data-fits={tones.includes(m % 12) || undefined}
            data-held={held.includes(m) || undefined}
            aria-label={spoken(NAMES[lang][i]) + (i > 6 ? ` ${w.a11y.upperOctave}` : '')}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              lower('p' + e.pointerId, m);
            }}
            onPointerUp={(e) => lift('p' + e.pointerId, m)}
            onPointerCancel={(e) => lift('p' + e.pointerId, m)}
            onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), !e.repeat && lower('f' + m, m))}
            onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && lift('f' + m, m)}
            onBlur={() => lift('f' + m, m)}
          >
            <span>{NAMES[lang][i]}</span>
          </button>
        ))}
      </div>
      <p className="lab-feedback">
        {t(
          'A menüett harmóniái ismétlődnek alattad. Kezdd egyetlen hanggal ütemenként, aztán lépj tovább a szomszédos hangokra. Rossz hang itt nincs, legfeljebb olyan, amelyik tovább szeretne menni.',
          'The harmonies of the minuet repeat beneath you. Begin with one note in each bar, then move to the notes next to it. There are no wrong notes here, only notes that want to move on.',
        )}{' '}
        <span className="edu-desk">
          {t(
            'Ha a billentyűkön áll a fókusz, a billentyűzeted középső sora is megszólaltatja őket, az A-tól jobbra.',
            'While the focus is on the keys, the middle row of your keyboard plays them too, from A rightwards.',
          )}
        </span>
      </p>
    </>
  );
}

const PARTS = [
  [0, 2],
  [2, 4],
  [4, 6],
  [6, 8],
];

function ListenView({ lang, t }) {
  const w = ui(lang);
  const { beat, pace, play } = usePlayer();
  // The first question is the same for everybody; later ones are drawn by lot.
  const [asked, setAsked] = useState({ kind: 'where', right: 1 });
  const [given, setGiven] = useState(null);
  const [heard, setHeard] = useState(false);
  const { kind, right } = asked;
  const sound = (i) => {
    if (kind === 'where') play(notesOf('full'), { bpm: 88, from: PARTS[i][0] * 3, to: PARTS[i][1] * 3 });
    else play(notesOf(levels[i]), { bpm: 96, from: 0, to: 12 });
  };
  const options = kind === 'where' ? PARTS.map(([a, b]) => capital(say(w.label.music.bars, { a: a + 1, b }))) : levels.map((k) => levelName(k, lang));
  // The same answer inside a sentence: “bars 3–4”, “the harmonic outline”.
  const named = (i) => (kind === 'where' ? small(options[i]) : t(small(options[i]), `the ${small(options[i])}`));
  const next = () => {
    const kind = asked.kind === 'where' ? 'layer' : 'where';
    setAsked({ kind, right: Math.floor(Math.random() * (kind === 'where' ? 4 : 3)) });
    setGiven(null);
    setHeard(false);
  };
  return (
    <>
      {/* Until there is an answer, neither the sheet nor its head gives away where the music is. */}
      <Head lang={lang} t={t} beat={given === null ? null : beat} />
      <Score
        lang={lang}
        level="full"
        beat={given === null ? null : beat}
        pace={pace}
        zone={kind === 'where' && given !== null ? PARTS[right] : null}
      />
      <div className="edu-tools">
        <PlayButton
          playing={false}
          lang={lang}
          label={heard ? w.action.listenAgain : undefined}
          onPlay={() => {
            setHeard(true);
            sound(right);
          }}
        />
        <Switch
          label={kind === 'where' ? t('Melyik részlet szólt?', 'Which excerpt was it?') : t('Melyik szint szólt?', 'Which level was it?')}
          value={given}
          options={options.map((name, i) => [i, name])}
          onChange={(i) => {
            setGiven(i);
            if (given !== null || i !== right) sound(i);
          }}
        />
      </div>
      <p className="lab-feedback" aria-live="polite">
        {given === null
          ? t(
              'Hallgasd meg a részletet kotta nélkül, aztán keresd meg a helyét. A kérdések mindig abból a műből jönnek, amelyet éppen tanulsz.',
              'Listen to the excerpt without following the score, then find its place. The questions always come from the piece you are learning.',
            )
          : given === right
            ? t(`Igen, ez volt az: ${named(right)}.`, `Yes, that was it: ${named(right)}.`)
            : t(
                `Most ezt hallod: ${named(given)}. A kérdésben ez szólt: ${named(right)}. Hasonlítsd össze a kettőt.`,
                `You are now hearing ${named(given)}; the question played ${named(right)}. Compare the two.`,
              )}{' '}
        {given !== null && (
          <button type="button" className="lab-text-button edu-next" onClick={next}>
            {w.action.anotherQuestion}
          </button>
        )}
      </p>
    </>
  );
}

const VIEWS = { PLAY: PlayView, COMPOSE: ComposeView, IMPROVISE: ImproviseView, LISTEN: ListenView };

export default function Workshop({ lang }) {
  const t = pick(lang);
  // The perspective and the level are kept in the address: the other language, a reload or a link opens the same.
  const [keptView, setP] = useAddress('perspective', 'PLAY');
  const [keptLevel, setLevel] = useAddress('level', 'tune');
  const p = order.includes(keptView) ? keptView : 'PLAY';
  const level = levels.includes(keptLevel) ? keptLevel : 'tune';
  const View = VIEWS[p];
  const tabs = useRef({});
  const move = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const end = { Home: 0, End: 3 }[e.key];
    if (!step && end === undefined) return;
    e.preventDefault();
    const n = order[end ?? (order.indexOf(p) + step + 4) % 4];
    setP(n);
    tabs.current[n]?.focus();
  };
  return (
    <div className="edu-workshop" data-rise="">
      <div className="edu-tabs" role="tablist" aria-label={t('A négy nézőpont', 'The four perspectives')} onKeyDown={move}>
        {order.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`tab-${k}`}
            aria-selected={k === p}
            aria-controls="workshop-panel"
            tabIndex={k === p ? 0 : -1}
            style={{ '--p': perspectives[k].color }}
            ref={(e) => {
              tabs.current[k] = e;
            }}
            onClick={() => setP(k)}
          >
            <Dot p={k} />
            <span>
              {perspectives[k].name[lang]}
              <small>{perspectives[k].long[lang]}</small>
            </span>
          </button>
        ))}
      </div>
      <div
        className="lab-demo-screen edu-panel"
        role="tabpanel"
        id="workshop-panel"
        aria-labelledby={`tab-${p}`}
        style={{ '--p': perspectives[p].color }}
      >
        <View lang={lang} t={t} key={p} level={level} setLevel={setLevel} />
      </div>
    </div>
  );
}
