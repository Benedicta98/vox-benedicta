import minuet from '@/content/minuet.json';

const LEVELS = {
  frame: ['Harmóniaváz', 'Harmonic frame'],
  tune: ['Dallam és basszus', 'Melody and bass'],
  full: ['Eredeti kotta', 'Original score'],
};
export const levels = Object.keys(LEVELS);
export const levelName = (k, l) => LEVELS[k][l === 'hu' ? 0 : 1];
export const notesOf = (level) => minuet.wide[level].notes;

/**
 * Eight bars of the minuet as an engraved sheet, drawn once for wide and once for narrow screens.
 * On top of it: where the music is, what belongs to a bar, and bars to tap.
 */
export default function Score({ level, lang, beat = null, marks = [], fingers = [], zone = null, onBar, barLabel }) {
  const bar = beat === null ? -1 : Math.floor(beat / 3);
  return ['wide', 'narrow'].map((size) => {
    const s = minuet[size][level];
    const [x0, , ,] = s.bars[0];
    const now = beat === null ? null : s.notes.filter((n) => n[0] <= beat + 0.02).reduce((a, n) => (n[0] > a[0] ? n : a), s.notes[0]);
    return (
      <div className={`edu-sheet edu-${size}`} key={size}>
        <img
          src={`/images/education/minuet-${level}-${size}.svg`}
          width={s.w}
          height={Math.round(s.h)}
          loading="lazy"
          alt={
            lang === 'hu'
              ? `Christian Petzold: G-dúr menüett, 1–8. ütem. ${levelName(level, lang)}.`
              : `Christian Petzold: Minuet in G major, bars 1–8. ${levelName(level, lang)}.`
          }
        />
        <svg viewBox={`0 0 ${s.w} ${s.h}`} aria-hidden="true">
          {zone &&
            s.bars
              .slice(zone[0], zone[1])
              .map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y - 14} width={w} height={h + 28} className="edu-zone" />)}
          {bar >= 0 && <rect x={s.bars[bar][0]} y={s.bars[bar][1] - 14} width={s.bars[bar][2]} height={s.bars[bar][3] + 28} className="edu-now" />}
          {now && <path d={`M${now[4] + 6} ${s.bars[bar][1] - 14}v${s.bars[bar][3] + 28}`} className="edu-line" />}
          {fingers.map(([at, finger]) => {
            const n = s.notes.find((m) => m[0] === at && m[3] === 0);
            return n ? (
              <text key={at} x={n[4] + 6} y={s.bars[Math.floor(at / 3)][1] - 22} className="edu-finger">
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
