/**
 * The five lines of the staff, and what they become. A form says where line [i] (0–4) runs at [t] (0–1), in a
 * space where the window is two units high and [w] is half its width; z points towards the viewer.
 */
const { sin, cos, PI, abs, sign, min, max, hypot, floor } = Math;
const smooth = (a, b, x) => {
  const u = min(1, max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
export const GOLD = [0.9, 0.74, 0.5];
const gold = [GOLD, GOLD, GOLD, GOLD, GOLD];

export const forms = {
  /** Where everything begins: a staff in the air of a large room. */
  staff: {
    colors: gold,
    at(p, i, t, time, w) {
      const s = t * 2 - 1;
      const k = i - 2;
      p.x = s * w * 1.3;
      p.z = 0.55 * s + 0.2 * sin(time * 0.13);
      p.y = k * -0.085 * (1 + 0.45 * s) + 0.1 * sin(s * 2.1 + time * 0.19) + 0.018 * sin(s * 5 - time * 0.5 + i * 0.7);
    },
  },
  /** Music: one pipe and its first five partials, standing waves on a common axis. */
  overtones: {
    colors: gold,
    at(p, i, t, time, w) {
      const n = i + 1;
      p.x = (t * 2 - 1) * w * 1.06;
      p.y = (0.36 / n ** 0.62) * sin(PI * n * t) * cos(time * (0.42 + n * 0.17) + i * 1.3);
      p.z = 0.5 - i * 0.26 + 0.25 * cos(PI * n * t);
    },
  },
  /** Stories: the swell of the sea, or a line of handwriting. */
  sea: {
    colors: [GOLD, [0.72, 0.72, 0.62], [0.55, 0.68, 0.68], [0.5, 0.66, 0.7], GOLD],
    at(p, i, t, time, w) {
      const s = t * 2 - 1;
      const near = i / 4;
      const x = s * w * 1.35;
      p.x = x + 0.05 * cos(x * 3.1 - time * 0.7 + i);
      p.z = -1 + near * 1.75;
      p.y =
        0.2 -
        near * 0.42 +
        (0.045 + near * 0.05) * sin(x * 2.3 - time * 0.62 + i * 1.7) +
        0.03 * sin(x * 4.7 - time * 0.95 + i * 2.6) +
        0.012 * sin(x * 11 - time * 1.4 + i);
    },
  },
  /** Innovation: a wave that has been measured, step by step. */
  signal: {
    colors: [GOLD, [0.86, 0.62, 0.36], GOLD, [0.62, 0.72, 0.56], GOLD],
    at(p, i, t, time, w) {
      const s = t * 2 - 1;
      const steps = 13 + i * 3;
      const cell = t * steps;
      const n = floor(cell);
      const held = (m) => {
        const u = m / steps;
        return sin(u * 7 + time * 0.33 + i * 1.9) * 0.6 + sin(u * 17 - time * 0.21 + i) * 0.4;
      };
      const rounded = (v) => Math.round(v * 4) / 4;
      p.x = s * w * 1.25;
      p.y = (i - 2) * -0.15 + 0.085 * (rounded(held(n)) + (rounded(held(n + 1)) - rounded(held(n))) * smooth(0.93, 1, cell - n));
      p.z = 0.5 * sin(i * 2.4) - 0.1;
    },
  },
  /** Philosophy: the ribs of a vault, one behind the other. */
  vault: {
    colors: gold,
    at(p, i, t, time, w) {
      const half = min(0.92, w * 0.82);
      const s = t * 2 - 1;
      const side = sign(s) || 1;
      const u = abs(s);
      const spring = -0.18;
      p.z = 0.55 - i * 0.78 + 0.08 * sin(time * 0.2);
      // Seen from here, even the farthest arch stands below the window.
      const foot = (-1.5 * (3.2 - p.z)) / 3.2;
      if (u > 0.6) {
        p.x = side * half;
        p.y = spring + (foot - spring) * ((u - 0.6) / 0.4);
      } else {
        // Each side is an arc around a point beyond the middle: that makes the arch pointed.
        const r = half * 1.42;
        const c = r - half;
        const top = Math.acos(c / r);
        const a = top * (1 - u / 0.6);
        p.x = side * (r * cos(a) - c);
        p.y = spring + r * sin(a) * 0.86;
      }
    },
  },
  /** Education: one work, and four voices around it, each in its colour. */
  voices: {
    colors: [
      [0.95, 0.68, 0.2],
      [0.62, 0.48, 0.92],
      [1, 0.93, 0.8],
      [0.95, 0.47, 0.3],
      [0.22, 0.72, 0.65],
    ],
    at(p, i, t, time, w) {
      const s = t * 2 - 1;
      p.x = s * w * 1.25;
      const mid = 0.07 * sin(s * 2.6 + time * 0.2);
      if (i === 2) {
        p.y = mid;
        p.z = 0;
        return;
      }
      const v = i < 2 ? i : i - 1;
      const a = s * 3.3 + (v * PI) / 2 + time * 0.24;
      const r = 0.25 * (0.72 + 0.28 * cos(s * 2.2));
      p.y = mid + r * sin(a);
      p.z = 1.7 * r * cos(a);
    },
  },
  /** Concerts and the player: pipes, upright. */
  pipes: {
    colors: gold,
    at(p, i, t, time, w) {
      const k = i - 2;
      p.x = w * 0.52 + k * min(0.17, w * 0.13) + 0.008 * sin(PI * 3 * t) * cos(time * 1.1 + i * 1.7);
      p.y = -1.15 + t * (2.15 - 0.17 * abs(k));
      p.z = 0.35 - abs(k) * 0.3;
    },
  },
  /** One life, several callings: a single line that opens. */
  opening: {
    colors: gold,
    at(p, i, t, time, w) {
      const k = i - 2;
      const s = t * 2 - 1;
      const open = smooth(-0.35, 1.05, s);
      p.x = s * w * 1.25;
      p.y = -0.1 + 0.06 * sin(s * 2.4 + time * 0.2) - k * (0.008 + 0.34 * open * open) + 0.02 * sin(s * 6 + time * 0.4 + i) * open;
      p.z = 0.6 * open * cos(k * 1.3);
    },
  },
  /** Pictures: frames within frames. */
  frames: {
    colors: gold,
    at(p, i, t, time, w) {
      const a = t * PI * 2 + PI * 0.25;
      const c = cos(a);
      const q = sin(a);
      const m = max(abs(c), abs(q));
      const round = 1 / (m + 0.1 * (hypot(c, q) - m) + 0.06);
      const size = 0.98;
      p.x = c * round * min(w * 0.93, 1.5) * size;
      p.y = q * round * 0.8 * size;
      p.z = 0.35 - i * 0.62 + 0.1 * sin(time * 0.25 + i * 0.6);
    },
  },
  /** Where somebody is reading: the lines step aside and stand in the margin. */
  margin: {
    colors: gold,
    at(p, i, t, time, w) {
      p.x = w * (0.984 - 0.0155 * i) + 0.0035 * sin(t * 9 + time * 0.5 + i * 1.3);
      p.y = 1.12 - t * 2.24;
      p.z = 0;
    },
  },
  /** Contact, and the end of every page: five lines in unison. */
  unison: {
    colors: gold,
    at(p, i, t, time, w) {
      const k = i - 2;
      const s = t * 2 - 1;
      const apart = 1 - smooth(-1, 0.45, s);
      p.x = s * w * 1.25;
      p.y = 0.05 * sin(s * 2 + time * 0.25) - k * 0.3 * apart * apart + 0.015 * sin(s * 7 - time * 0.6 + i) * apart;
      p.z = 0.5 * apart * sin(k * 1.4);
    },
  },
};

/**
 * Soggetto cavato: a theme carved out of a name, as Josquin did it. Every vowel is a syllable of the old scale
 * (ut re mi fa sol la); the result says on which height of the staff the note stands, 0 being the lowest line.
 */
const SOLFA = { u: 0, e: 1, i: 2, a: 3, o: 4 };
export const cavato = (name) =>
  [...name.normalize('NFD').toLowerCase()]
    .map((c) => (c === 'y' ? 'i' : c))
    .filter((c) => c in SOLFA)
    .map((c) => SOLFA[c]);
