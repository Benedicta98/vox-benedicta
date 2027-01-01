'use client';
import { useEffect, useRef, useState } from 'react';
import minuet from '@/content/minuet.json';
import { pick, say, ui } from '@/i18n';

/* The three levels of the demo, from the harmonic outline to the original; their names are words of the interface. */
const LEVELS = { frame: 'levelOutline', tune: 'levelTune', full: 'levelFull' };
export const levels = Object.keys(LEVELS);
export const levelName = (k, lang) => ui(lang).label.music[LEVELS[k]];
export const notesOf = (level) => minuet.wide[level].notes;
/** A note is [start in beats, length, midi, staff, x, y]: x is the left edge of its head on the sheet, y its middle. */
const HEAD = 6;

/** The keys that move a page. */
const SCROLLS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

/**
 * Turns the page for the listener the way a page-turner does: only forwards, and only while the reader leaves the
 * page alone. From a press of Listen (or of a bar) a bar that sounds below the window is brought up under the
 * header, but never further than the end of the sheet and its keys: where the whole sheet fits into the window it
 * is brought in once, at the press. Whoever moves the page after the press, by wheel, finger, keys or scrollbar,
 * keeps it until the next press, and nothing is ever pulled back upwards.
 */
function useFollowing(bar, on) {
  const sheets = useRef({});
  const run = useRef({ free: false, first: true, turn: null });
  const playing = on && bar >= 0;
  useEffect(() => {
    if (!playing) return;
    // Every press begins a new run: the player falls silent for a moment first, so this starts afresh.
    const r = run.current;
    Object.assign(r, { free: false, first: true, turn: null });
    const taken = () => {
      r.free = true;
    };
    const keyed = (e) => SCROLLS.has(e.key) && !e.defaultPrevented && taken();
    const scrolled = () => {
      const t = r.turn;
      // The hook's own turning goes towards its place and not past it; any other movement is the reader's.
      if (t && performance.now() < t.until && scrollY >= t.at - 1 && scrollY <= t.to + 1) t.at = scrollY;
      else taken();
    };
    addEventListener('wheel', taken, { passive: true });
    addEventListener('touchmove', taken, { passive: true });
    addEventListener('keydown', keyed);
    addEventListener('scroll', scrolled, { passive: true });
    return () => {
      removeEventListener('wheel', taken);
      removeEventListener('touchmove', taken);
      removeEventListener('keydown', keyed);
      removeEventListener('scroll', scrolled);
    };
  }, [playing]);
  useEffect(() => {
    const r = run.current;
    if (!playing || r.free) return;
    const first = r.first;
    r.first = false;
    // Below the header, above the button that stops the music.
    const top = 96;
    const bottom = innerHeight - 76;
    for (const sheet of Object.values(sheets.current)) {
      const mark = sheet?.offsetParent ? sheet.querySelector('.edu-now') : null;
      if (!mark) continue;
      const all = sheet.getBoundingClientRect();
      const now = mark.getBoundingClientRect();
      // A sheet that fits into the window is looked at as a whole when the music begins; a longer one bar by bar.
      const low = first && all.height <= bottom - top ? all.bottom : now.bottom;
      if (low <= bottom + 1) continue;
      // The keys under the sheet belong to it, where they are shown.
      const keys = [...sheet.parentElement.querySelectorAll('.edu-manual')].map((m) => m.getBoundingClientRect()).find((m) => m.height > 0);
      const by = Math.min(now.top - top - 8, (keys ?? all).bottom - bottom);
      if (by < 2) continue;
      r.turn = { at: scrollY, to: Math.min(scrollY + by, document.documentElement.scrollHeight - innerHeight), until: performance.now() + 2500 };
      // How it moves is the page's own matter: gently, or at once where motion is switched off.
      scrollBy({ top: by });
    }
  }, [bar, playing]);
  return sheets;
}

/** The bar a step away: beside it on the same system, or the nearest one on the system above or below. */
function beside(bars, i, key) {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[key];
  if (step) return i + step;
  if (key === 'Home') return 0;
  if (key === 'End') return bars.length - 1;
  const way = { ArrowDown: 1, ArrowUp: -1 }[key];
  if (!way) return null;
  const [x, y, w] = bars[i];
  const others = bars.map((b, j) => ({ j, y: b[1], far: Math.abs(b[0] + b[2] / 2 - x - w / 2) })).filter((b) => (b.y - y) * way > 0.5);
  if (!others.length) return i;
  const line = Math[way > 0 ? 'min' : 'max'](...others.map((b) => b.y));
  return others.filter((b) => b.y === line).sort((a, b) => a.far - b.far)[0].j;
}

/**
 * Eight bars of the minuet as an engraved sheet, drawn once for wide and once for narrow screens.
 * On top of it: where the music is, what belongs to a bar, and bars to tap. For the Tab key the bars are one stop:
 * the arrow keys, Home and End go from bar to bar.
 */
export default function Score({ level, lang, beat = null, pace = 0.75, marks = [], fingers = [], zone = null, follow = false, onBar, barLabel }) {
  const bar = beat === null ? -1 : Math.floor(beat / 3);
  const sheets = useFollowing(bar, follow);
  const [stop, setStop] = useState(0);
  const work = `Christian Petzold: ${pick(lang)('G-dúr menüett', 'Minuet in G major')}, ${say(ui(lang).label.music.bars, { a: 1, b: 8 })}`;
  return ['wide', 'narrow'].map((size) => {
    const s = minuet[size][level];
    const [x0, , ,] = s.bars[0];
    const now = beat === null ? null : s.notes.filter((n) => n[0] <= beat + 0.02).reduce((a, n) => (n[0] > a[0] ? n : a), s.notes[0]);
    // Until the next note begins the line travels towards it; at the end of a system, to the end of the bar.
    let glide = null;
    if (now) {
      const [x, y, w] = s.bars[bar];
      const after = s.notes.filter((n) => n[0] > now[0] + 0.01).reduce((a, n) => (!a || n[0] < a[0] ? n : a), null);
      const near = after && s.bars[Math.floor(after[0] / 3)][1] === y;
      glide = {
        '--dx': ((near ? after[4] + HEAD : x + w - 3) - (now[4] + HEAD)).toFixed(1),
        '--time': `${(((after ? after[0] : 24) - now[0]) * pace).toFixed(2)}s`,
      };
    }
    const sounding = beat === null ? [] : s.notes.filter((n) => n[0] <= beat + 0.02 && beat < n[0] + n[1] - 0.02);
    return (
      <div
        className={`edu-sheet edu-${size}`}
        key={size}
        data-playing={beat === null ? undefined : ''}
        ref={(el) => {
          sheets.current[size] = el;
        }}
      >
        <img
          src={`/images/education/minuet-${level}-${size}.svg`}
          width={s.w}
          height={Math.round(s.h)}
          loading="lazy"
          alt={`${work}. ${levelName(level, lang)}.`}
        />
        <svg viewBox={`0 0 ${s.w} ${s.h}`} aria-hidden="true">
          {zone &&
            s.bars
              .slice(zone[0], zone[1])
              .map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y - 14} width={w} height={h + 28} className="edu-zone" />)}
          {bar >= 0 && (
            <g key={`bar${bar}`} className="edu-now-bar">
              <rect x={s.bars[bar][0]} y={s.bars[bar][1] - 14} width={s.bars[bar][2]} height={s.bars[bar][3] + 28} className="edu-now" />
              <path
                d={`M${s.bars[bar][0]} ${s.bars[bar][1] - 14}h${s.bars[bar][2]}M${s.bars[bar][0]} ${s.bars[bar][1] + s.bars[bar][3] + 14}h${s.bars[bar][2]}`}
                className="edu-now-edge"
              />
            </g>
          )}
          {sounding.map((n) => (
            <circle key={`note${n[0]}-${n[2]}`} cx={n[4] + HEAD} cy={n[5]} r="10.5" className="edu-sound" />
          ))}
          {now && (
            <path key={`at${now[0]}`} d={`M${now[4] + HEAD} ${s.bars[bar][1] - 14}v${s.bars[bar][3] + 28}`} className="edu-line" style={glide} />
          )}
          {fingers.map(([at, finger]) => {
            const n = s.notes.find((m) => m[0] === at && m[3] === 0);
            return n ? (
              <text key={at} x={n[4] + HEAD} y={s.bars[Math.floor(at / 3)][1] - 22} className="edu-finger">
                {finger}
              </text>
            ) : null;
          })}
          {marks.map(({ bar: i, text, sub, strong }) => {
            const [x, y, w, h] = s.bars[i];
            const left = x + (x <= x0 + 1 ? 62 : 10);
            return (
              <g key={i} className={strong ? 'edu-mark strong' : 'edu-mark'}>
                <text x={Math.min(left, x + w - 60)} y={y + h + 27}>
                  {text}
                  <tspan dx="9" className="edu-sub">
                    {sub}
                  </tspan>
                </text>
              </g>
            );
          })}
        </svg>
        {onBar &&
          s.bars.map(([x, y, w, h], i) => (
            <button
              type="button"
              key={i}
              className="edu-bar"
              aria-label={barLabel(i)}
              aria-current={i === bar ? 'true' : undefined}
              tabIndex={i === stop ? 0 : -1}
              onFocus={() => setStop(i)}
              onKeyDown={(e) => {
                const to = e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ? null : beside(s.bars, i, e.key);
                if (to === null) return;
                // Also at either end: the page stays where it is while somebody walks along the bars.
                e.preventDefault();
                e.currentTarget.parentElement.querySelectorAll('.edu-bar')[to]?.focus();
              }}
              onClick={() => onBar(i)}
              style={{
                left: `${(x / s.w) * 100}%`,
                top: `${((y - 14) / s.h) * 100}%`,
                width: `${(w / s.w) * 100}%`,
                height: `${((h + 28) / s.h) * 100}%`,
              }}
            />
          ))}
      </div>
    );
  });
}
