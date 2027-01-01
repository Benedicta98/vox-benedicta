/*
 * The keys of an organ manual: whatever sounds on the sheet above is seen pressed here. It only answers; there is
 * nothing to press, and a screen reader is told about the music by the sheet itself. Four octaves from the great C
 * where there is room; on a narrow screen only the keys the minuet needs, so that they stay large enough to be seen.
 */
const BLACK = new Set([1, 3, 6, 8, 10]);
const WIDE = 24;
function lay(from, to) {
  const keys = [];
  let place = 0;
  for (let m = from; m <= to; m++) {
    if (BLACK.has(m % 12)) keys.push({ m, black: true, x: place * WIDE - 7 });
    else keys.push({ m, x: place++ * WIDE });
  }
  return { keys, width: place * WIDE };
}
const MANUALS = { wide: lay(36, 84), narrow: lay(48, 79) };

export default function Manual({ sounding = [] }) {
  const on = new Set(sounding.map((n) => n[2]));
  return Object.entries(MANUALS).map(([size, { keys, width }]) => (
    <svg className={`edu-manual edu-manual-${size}`} viewBox={`0 0 ${width} 58`} aria-hidden="true" focusable="false" key={size}>
      <rect className="edu-manual-bed" x="0" y="0" width={width} height="58" />
      {/* The black keys last: they lie on top of the white ones. */}
      {[false, true].map((black) =>
        keys
          .filter((k) => !!k.black === black)
          .map((k) => (
            <g key={k.m} className={black ? 'edu-manual-key black' : 'edu-manual-key'} data-on={on.has(k.m) ? '' : undefined}>
              <rect x={k.x + 0.75} y="0" width={(black ? 14 : WIDE) - 1.5} height={black ? 33 : 54} rx="1.5" />
              <rect className="edu-manual-lit" x={k.x + 0.75} y="0" width={(black ? 14 : WIDE) - 1.5} height={black ? 33 : 54} rx="1.5" />
            </g>
          )),
      )}
      {/* The shadow of the music desk on the far end of the keys. */}
      <rect className="edu-manual-shade" x="0" y="0" width={width} height="7" />
    </svg>
  ));
}
