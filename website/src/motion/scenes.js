/**
 * The pictures the stage can bring to life. `kind` is what moves in them (motion/gl.js); `x`, `y` say which part
 * must stay in sight when the window crops the picture, and `part` which part the upright version shows (from, width).
 * The files in public/scenes: <name>.webp (wide), <name>-s.webp (wide, small), <name>-p.webp (upright) and their
 * depth maps <name>-d.webp and <name>-pd.webp.
 */
export const scenes = {
  organ: { kind: 'gold', x: 0.62, y: 0.45, w: 2400, h: 1000, part: [0.6625, 0.2749] },
  desk: { kind: 'candle', x: 0.5, y: 0.5, w: 1920, h: 1280, part: [0.5, 0.44] },
  sea: { kind: 'sea', x: 0.5, y: 0.5, w: 1920, h: 1280, part: [0.18, 0.44] },
  storm: { kind: 'storm', x: 0.72, y: 0.5, w: 2400, h: 1007, part: [0.7066, 0.2768] },
  circuit: { kind: 'circuit', x: 0.6, y: 0.5, w: 1920, h: 1280, part: [0.41, 0.44] },
  library: { kind: 'beam', x: 0.45, y: 0.5, w: 1920, h: 1280, part: [0.2, 0.44] },
  console: { kind: 'gold', x: 0.45, y: 0.55, w: 2400, h: 1000, part: [0.1625, 0.275] },
};
export const PORTRAIT = '(max-aspect-ratio: 4/5)';
