// Every texture of the scene is computed here, from seeded noise and a few canvas strokes: nothing is
// downloaded. The makers work on plain arrays and only touch a canvas to hand the result to the GPU.
// They are the slowest part of building the scene, so every one of them is a generator that yields after
// each row of pixels: index.js runs them a few milliseconds at a time, and the page never waits for a
// whole map. They are made once per journey, whatever tier is shown later.
import { CanvasTexture, ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { rng, tileNoise, clamp, lerp, smoothstep } from './util.js';

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, { srgb = false, repeat = true, aniso = 4, mips = true } = {}) {
  const t = new CanvasTexture(canvas);
  // A map is uploaded once and a lost context is not restored (index.js), so the canvas is not needed
  // after that: emptied, it gives back its memory, which is most of what the maps cost on a phone.
  t.onUpdate = () => {
    canvas.width = canvas.height = 0;
  };
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = mips;
  t.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter;
  return t;
}

/** Fills a canvas from a per-pixel function that writes [r, g, b, a] in 0..255 into `o`. Yields after every row. */
function* paint(w, h, fn) {
  const c = canvasOf(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const o = [0, 0, 0, 255];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      o[3] = 255;
      fn(x, y, o);
      d[i] = o[0];
      d[i + 1] = o[1];
      d[i + 2] = o[2];
      d[i + 3] = o[3];
    }
    yield;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** One grey value per pixel (0..1) as a canvas: roughness maps. */
function* grey(w, h, values) {
  return yield* paint(w, h, (x, y, o) => {
    o[0] = o[1] = o[2] = clamp(values[y * w + x], 0, 1) * 255;
  });
}

/**
 * Tangent-space normal map from a height field. `strength` is given for a texture `ref` pixels wide:
 * a smaller version of the same map has a larger height step per pixel and is scaled down to give
 * the same slopes.
 */
function* normalCanvas(height, w, h, strength, ref = w) {
  strength *= w / ref;
  const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  return yield* paint(w, h, (x, y, o) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    o[0] = (-dx * l * 0.5 + 0.5) * 255;
    // canvas rows run downwards while v runs upwards, hence the sign
    o[1] = (dy * l * 0.5 + 0.5) * 255;
    o[2] = (l * 0.5 + 0.5) * 255;
  });
}

const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ------------------------------------------------------------------ pipe metal

/**
 * Polished front-pipe tin. Pipe metal is planed and scraped along the pipe and rolled up by hand, so
 * its mirror is never perfect: long faint streaks, a slow waviness round the body, cloudy patches where
 * the surface has dulled, and the marks of hands near the foot. u runs round the pipe, v along it.
 */
export function* tinMaps(size, aniso) {
  const n = tileNoise(11),
    n2 = tileNoise(12);
  const height = new Float32Array(size * size),
    rough = new Float32Array(size * size);
  const color = yield* paint(size, size, (x, y, o) => {
    const u = x / size,
      v = y / size;
    const cloud = n.fbm(u, v, 3, 4, 4);
    const streak = n.fbm(u, v, 160, 2, 2, 0.6);
    const smear = n2.fbm(u, v, 7, 2, 3);
    // oxide: scattered dull islands, what keeps a row of pipes from looking like chrome tubing
    const oxide = smoothstep(0.58, 0.78, n2.fbm(u, v, 5, 7, 4));
    // ... and a slow bloom of it at the scale of the whole pipe: low in contrast, but no two pipes take the light alike
    const bloom = n.fbm(u, v, 2, 3, 3);
    rough[y * size + x] = 0.7 + 0.2 * (cloud - 0.5) + 0.1 * (streak - 0.5) + 0.16 * (smear - 0.5) + 0.22 * oxide + 0.22 * (bloom - 0.5);
    height[y * size + x] =
      0.5 * Math.sin(Math.PI * 4 * u + 5 * n2(v * 3, 0.5, 3, 1)) +
      0.28 * Math.sin(Math.PI * 10 * u + 7 * n2(v * 4, 3.5, 4, 1)) +
      0.5 * (n.fbm(u, v, 5, 2, 3) - 0.5);
    const c = 0.92 + 0.08 * n2.fbm(u, v, 4, 5, 4) - 0.05 * oxide - 0.06 * (bloom - 0.5);
    o[0] = 255 * c;
    o[1] = 255 * c * 0.995;
    o[2] = 255 * c * (0.975 - 0.02 * oxide);
  });
  return {
    map: toTexture(color, { srgb: true, aniso }),
    roughnessMap: toTexture(yield* grey(size, size, rough), { aniso }),
    normalMap: toTexture(yield* normalCanvas(height, size, size, 5, 512), { aniso }),
  };
}

/**
 * Pipes inside the case: spotted metal (a tin-lead alloy that crystallises in round mottles as it
 * cools) under a century of dust. Seen only in passing, so one set of maps serves all the ranks.
 */
export function* spottedMaps(size, aniso) {
  const r = rng(21),
    n = tileNoise(22);
  const G = 40;
  const pts = [];
  for (let i = 0; i < G * G; i++) pts.push([r(), r(), 0.6 + 0.8 * r()]);
  const height = new Float32Array(size * size),
    rough = new Float32Array(size * size);
  const color = yield* paint(size, size, (x, y, o) => {
    const u = x / size,
      v = y / size;
    const gx = u * G,
      gy = v * G,
      cx = Math.floor(gx),
      cy = Math.floor(gy);
    let f1 = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const p = pts[((((cy + j) % G) + G) % G) * G + ((((cx + i) % G) + G) % G)];
        const d = Math.hypot(cx + i + p[0] - gx, cy + j + p[1] - gy) / p[2];
        if (d < f1) f1 = d;
      }
    }
    const spot = 1 - smoothstep(0.3, 0.52, f1 + 0.25 * (n.fbm(u, v, 24, 24, 2) - 0.5));
    const dust = n.fbm(u, v, 3, 5, 4);
    const c = lerp(0.78, 0.74, spot) * (0.94 + 0.06 * dust);
    o[0] = 255 * c * 0.98;
    o[1] = 255 * c * 0.99;
    o[2] = 255 * c;
    rough[y * size + x] = 0.78 + 0.07 * spot + 0.14 * (dust - 0.5);
    height[y * size + x] = 0.4 * Math.sin(Math.PI * 6 * u + 5 * n(v * 3, 0.5, 3, 1)) + 0.2 * (dust - 0.5) - 0.05 * spot;
  });
  return {
    map: toTexture(color, { srgb: true, aniso }),
    roughnessMap: toTexture(yield* grey(size, size, rough), { aniso }),
    normalMap: toTexture(yield* normalCanvas(height, size, size, 4, 512), { aniso }),
  };
}

// ------------------------------------------------------------------ wood

/**
 * Wood with the grain along u. Growth rings are warped bands across the board, fibres a very stretched
 * noise, pores short dark dashes that are also rougher and a little sunk; `figure` is the slow change of
 * tone that makes one plank differ from the next.
 */
export function* woodMaps({
  w,
  h,
  seed,
  palette,
  rings = 9,
  warp = 2.2,
  poreAmt = 0.5,
  figure = 0.35,
  fibreAmt = 0.28,
  lateAmt = 0.42,
  refW = w,
  aniso = 4,
}) {
  const n = tileNoise(seed),
    n2 = tileNoise(seed + 1);
  const [dark, mid, light] = palette.map(hex);
  const height = new Float32Array(w * h),
    rough = new Float32Array(w * h);
  const color = yield* paint(w, h, (x, y, o) => {
    const u = x / w,
      v = y / h;
    const wp = n.fbm(u, v, 3, 5, 4);
    const ring = (v * rings + wp * warp) % 1;
    const late = smoothstep(0.55, 1, Math.abs(ring * 2 - 1));
    const fibre = n2.fbm(u, v, 12, 180, 2, 0.6);
    const slow = n2.fbm(u, v, 2, 3, 3);
    const pore = smoothstep(0.7, 0.85, n.fbm(u, v, 48, 240, 2, 0.7)) * poreAmt;
    const t = clamp(0.5 + figure * (slow - 0.5) * 2 + fibreAmt * (fibre - 0.5) - lateAmt * late, 0, 1);
    let c = t < 0.5 ? mix3(dark, mid, t * 2) : mix3(mid, light, t * 2 - 1);
    c = mix3(c, dark, pore * 0.8);
    o[0] = c[0];
    o[1] = c[1];
    o[2] = c[2];
    rough[y * w + x] = 0.8 + 0.2 * pore + 0.12 * late - 0.18 * (fibre - 0.5);
    height[y * w + x] = 0.35 * (fibre - 0.5) - 0.5 * pore - 0.12 * late;
  });
  return {
    map: toTexture(color, { srgb: true, aniso }),
    roughnessMap: toTexture(yield* grey(w, h, rough), { aniso }),
    normalMap: toTexture(yield* normalCanvas(height, w, h, 2.2, refW), { aniso }),
  };
}

// ------------------------------------------------------------------ stone

/**
 * Flagstones or ashlar: courses of unequal height, each cut into slabs of unequal length, as a mason
 * lays what the quarry sends. Joints are darker, rougher and sunk; a floor is worn smoother in the
 * middle of each slab than at its edges, which is what lets it take the window light in patches.
 */
export function* stoneMaps({
  size,
  seed,
  rows,
  cols,
  palette,
  joint = 0.006,
  worn = 0.25,
  toneVar = 0.45,
  jointDark = 0.45,
  relief = 3,
  irregular = 0,
  refSize = size,
  aniso = 4,
}) {
  const n = tileNoise(seed),
    r = rng(seed + 5);
  const [dark, mid, light] = palette.map(hex);
  const part = (k) => {
    const w = Array.from({ length: k }, () => 1 + irregular * (r() * 1.4 - 0.5));
    const sum = w.reduce((x, y) => x + y, 0);
    const edges = [0];
    for (const x of w) edges.push(edges[edges.length - 1] + x / sum);
    return edges;
  };
  const rowEdges = part(rows);
  const courses = Array.from({ length: rows }, (_, i) => {
    const k = Math.max(2, cols + (irregular > 0 ? Math.round((r() - 0.5) * 2 * irregular) : 0));
    return { edges: part(k), shift: irregular > 0 ? r() : (i % 2) * (0.5 / cols), tones: Array.from({ length: k }, () => [r(), r()]) };
  });
  const height = new Float32Array(size * size),
    rough = new Float32Array(size * size);
  const color = yield* paint(size, size, (x, y, o) => {
    const u = x / size,
      v = y / size;
    let row = 0;
    while (row < rows - 1 && v >= rowEdges[row + 1]) row++;
    const c = courses[row];
    const fu = (u + c.shift) % 1;
    let col = 0;
    while (col < c.edges.length - 2 && fu >= c.edges[col + 1]) col++;
    const edge = Math.min(fu - c.edges[col], c.edges[col + 1] - fu, v - rowEdges[row], rowEdges[row + 1] - v);
    const j = 1 - smoothstep(joint * 0.5, joint * 1.6, edge + 0.004 * (n.fbm(u, v, 40, 40, 2) - 0.5));
    const tn = c.tones[col];
    const mott = n.fbm(u, v, 6, 6, 5);
    const grain = n.fbm(u, v, 80, 80, 2);
    const t = clamp(0.5 + (tn[0] - 0.5) * toneVar + (mott - 0.5) * 0.9 + (grain - 0.5) * 0.25, 0, 1);
    let cc = t < 0.5 ? mix3(dark, mid, t * 2) : mix3(mid, light, t * 2 - 1);
    cc = mix3(cc, [dark[0] * jointDark, dark[1] * jointDark, dark[2] * jointDark], j);
    o[0] = cc[0];
    o[1] = cc[1];
    o[2] = cc[2];
    const centre = smoothstep(0.0, 0.12, edge * Math.min(rows, cols));
    rough[y * size + x] = clamp(0.92 - worn * centre * (0.6 + 0.8 * mott) + 0.3 * j + 0.1 * (grain - 0.5), 0.2, 1);
    height[y * size + x] = -1.2 * j + 0.5 * (mott - 0.5) + 0.15 * (grain - 0.5) + (tn[1] - 0.5) * 0.3;
  });
  return {
    map: toTexture(color, { srgb: true, aniso }),
    roughnessMap: toTexture(yield* grey(size, size, rough), { aniso }),
    normalMap: toTexture(yield* normalCanvas(height, size, size, relief, refSize), { aniso }),
  };
}

// ------------------------------------------------------------------ gold leaf

/**
 * Leaf is laid in small squares over a red clay ground (bole): faint seams, a little change of tone
 * from leaf to leaf, and the bole showing only where the gold has rubbed thin (the hollows of the
 * carving are darkened by its geometry, not here). The colour of the metal is the material's: this
 * map is nearly white. The surface under the leaf was cut with a gouge, and the burnisher followed
 * its facets: that slow unevenness is what lets the ridges catch the window in small points.
 */
export function* goldMaps(size, aniso) {
  const n = tileNoise(31),
    r = rng(32);
  const G = 6;
  const tone = Array.from({ length: G * G }, () => r());
  const height = new Float32Array(size * size),
    rough = new Float32Array(size * size);
  const color = yield* paint(size, size, (x, y, o) => {
    const u = x / size,
      v = y / size;
    const cx = Math.floor(u * G),
      cy = Math.floor(v * G);
    const su = u * G - cx,
      sv = v * G - cy;
    const seam = 1 - smoothstep(0.0, 0.035, Math.min(su, 1 - su, sv, 1 - sv) + 0.03 * (n.fbm(u, v, 30, 30, 2) - 0.5));
    const worn = smoothstep(0.7, 0.9, n.fbm(u, v, 5, 5, 5));
    const t = 0.9 + 0.1 * tone[cy * G + cx] - 0.1 * seam;
    const c = mix3([255 * t, 250 * t, 240 * t], [150, 74, 46], worn * 0.45);
    o[0] = c[0];
    o[1] = c[1];
    o[2] = c[2];
    const facet = n.fbm(u, v, 9, 9, 2);
    rough[y * size + x] = 0.58 + 0.4 * worn + 0.2 * seam + 0.36 * (n.fbm(u, v, 12, 12, 3) - 0.5) - 0.12 * (facet - 0.5);
    height[y * size + x] = 0.5 * n.fbm(u, v, 18, 18, 3) + 1.6 * facet - 0.3 * seam;
  });
  return {
    map: toTexture(color, { srgb: true, aniso }),
    roughnessMap: toTexture(yield* grey(size, size, rough), { aniso }),
    normalMap: toTexture(yield* normalCanvas(height, size, size, 2.5, 256), { aniso }),
  };
}

// ------------------------------------------------------------------ ivory

/**
 * Key coverings: a fine straight grain along the key (u), the slight yellowing of old ivory, and the
 * polish of a century of fingers, which is strongest in the middle of the playing surface. Each
 * key samples its own strip of the map (see the instance uv in materials.js), so no two are alike.
 */
export function* ivoryMaps(size, aniso) {
  const n = tileNoise(41);
  const rough = new Float32Array(size * size);
  const color = yield* paint(size, size, (x, y, o) => {
    const u = x / size,
      v = y / size;
    const grain = n.fbm(u, v, 3, 120, 2, 0.6);
    const slow = n.fbm(u, v, 5, 4, 4);
    const t = 0.9 + 0.045 * (grain - 0.5) - 0.12 * (slow - 0.5);
    // Never whiter than old bone: nothing in a dim church has an albedo above 0.8. And hardly yellow:
    // the lamp is warm already, and ivory that is yellow under a warm lamp photographs as butter.
    o[0] = 233 * t;
    o[1] = 228 * t * (0.995 - 0.02 * slow);
    o[2] = 214 * t * (0.98 - 0.07 * slow);
    rough[y * size + x] = 0.66 + 0.5 * (n.fbm(u, v, 4, 6, 3) - 0.5) + 0.12 * (grain - 0.5);
  });
  return { map: toTexture(color, { srgb: true, aniso }), roughnessMap: toTexture(yield* grey(size, size, rough), { aniso }) };
}

// ------------------------------------------------------------------ paper and porcelain

/**
 * An open score on the desk, three staves to a system as organ music is printed: clefs, a brace,
 * bar lines, and notes that are set the way an engraver sets them. Every beamed group has one stem
 * direction (taken from where the group lies on the staff), one straight beam with a gentle slope,
 * and stems that reach it; single notes, half notes and rests stand between the groups. It is not a
 * piece, and nobody could play it, but nothing in it is wrong at a glance: the owner of this page is
 * a musician, and so are his visitors. Two pages side by side; the gutter between them is darker.
 */
export function* scoreTexture(seed, aniso) {
  const w = 1024,
    h = 704;
  const r = rng(seed);
  const c = canvasOf(w, h);
  const ctx = c.getContext('2d');
  // a cooler cream than the ivory of the keys under it: paper and bone must not be one colour
  ctx.fillStyle = '#d7d3c8';
  ctx.fillRect(0, 0, w, h);
  const n = tileNoise(seed + 1);
  const img = ctx.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const page = Math.abs((((x / w) * 2) % 1) - 0.5);
      const f = 0.93 + 0.1 * n.fbm(x / w, y / h, 5, 7, 4) - 0.1 * smoothstep(0.38, 0.5, page) - 0.05 * smoothstep(0.4, 0.5, Math.abs(y / h - 0.5));
      img.data[k] *= f;
      img.data[k + 1] *= f;
      img.data[k + 2] *= f * 0.99;
    }
    yield;
  }
  ctx.putImageData(img, 0, 0);
  const ink = 'rgba(30,25,22,0.86)';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'butt';
  const gap = 5; // between two lines of a staff
  const line = (x0, y0, x1, y1, lw) => {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  /** A note head on staff position `step` (0: the bottom line, 8: the top one), open for a half note. */
  const head = (x, y, open) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.35);
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.5, 2.5, 0, 0, Math.PI * 2);
    if (open) {
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else ctx.fill();
    ctx.restore();
  };
  const STEM = 17;
  for (const page of [0, 1]) {
    const left = page * 512 + (page ? 36 : 44),
      right = page * 512 + 512 - (page ? 44 : 36);
    let y = 52;
    for (let sys = 0; sys < 4; sys++) {
      const top = y;
      const bars = [0.27, 0.52, 0.77].map((f) => lerp(left, right, f));
      for (let st = 0; st < 3; st++) {
        for (let l = 0; l < 5; l++) line(left, y + l * gap, right, y + l * gap, 0.8);
        const at = (step) => y + 4 * gap - step * (gap / 2);
        // the clef: a tall curl for the hands, a comma with two dots for the feet (and the left hand, now and then)
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (st === 2 || (st === 1 && r() < 0.5)) {
          ctx.arc(left + 9, at(6), 3.2, Math.PI * 0.9, Math.PI * 2.1);
          ctx.quadraticCurveTo(left + 13, at(2.5), left + 6, at(0.5));
          ctx.stroke();
          for (const d of [7, 5]) {
            ctx.beginPath();
            ctx.arc(left + 16, at(d), 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.moveTo(left + 9, at(-2.4));
          ctx.bezierCurveTo(left + 9, at(4), left + 15, at(9), left + 10.5, at(10.5));
          ctx.bezierCurveTo(left + 5, at(8), left + 15, at(3), left + 9.5, at(0.6));
          ctx.bezierCurveTo(left + 3.5, at(1.5), left + 5, at(5), left + 10, at(4.2));
          ctx.stroke();
        }
        // notes, bar by bar: nothing crosses a bar line
        const edges = [left + 24, ...bars, right];
        for (let b = 0; b < edges.length - 1; b++) {
          let x = edges[b] + 9;
          const end = edges[b + 1] - 7;
          while (x < end) {
            const kind = r();
            if (kind < 0.1) {
              // a rest: the small zigzag of a crotchet rest
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(x - 1.5, at(6.2));
              ctx.lineTo(x + 1.8, at(4.6));
              ctx.lineTo(x - 1.2, at(3.4));
              ctx.lineTo(x + 1.6, at(1.8));
              ctx.stroke();
              x += 13 + r() * 4;
            } else if (kind < 0.4 || end - x < 24) {
              // a single note: a half note now and then
              const step = 1 + Math.floor(r() * 7);
              const up = step < 4;
              const open = kind < 0.2;
              head(x, at(step), open);
              const sx = x + (up ? 3.1 : -3.1);
              line(sx, at(step), sx, at(step) + (up ? -STEM : STEM), 1);
              x += (open ? 19 : 14) + r() * 4;
            } else {
              // a beamed group: two to four quavers moving by step
              const count = Math.min(2 + Math.floor(r() * 3), Math.max(2, Math.floor((end - x) / 11)));
              const steps = [1 + Math.floor(r() * 7)];
              for (let g = 1; g < count; g++) steps.push(clamp(steps[g - 1] + Math.floor(r() * 5) - 2, -1, 9));
              const mean = steps.reduce((a, v) => a + v, 0) / count;
              const up = mean < 4;
              const xs = steps.map((_, g) => x + g * 11.5);
              const sx = xs.map((v) => v + (up ? 3.1 : -3.1));
              const tip = (g) => at(steps[g]) + (up ? -STEM : STEM);
              // one straight beam from the first stem to the last, never steep, and far enough from every head
              const slope = clamp((tip(count - 1) - tip(0)) / (sx[count - 1] - sx[0]), -0.22, 0.22);
              let y0 = tip(0);
              for (let g = 0; g < count; g++) {
                const need = tip(g) - slope * (sx[g] - sx[0]);
                y0 = up ? Math.min(y0, need) : Math.max(y0, need);
              }
              const beam = (v) => y0 + slope * (v - sx[0]);
              for (let g = 0; g < count; g++) {
                head(xs[g], at(steps[g]), false);
                line(sx[g], at(steps[g]), sx[g], beam(sx[g]), 1);
              }
              line(sx[0] - 0.5, beam(sx[0] - 0.5), sx[count - 1] + 0.5, beam(sx[count - 1] + 0.5), 2.8);
              x = xs[count - 1] + 15 + r() * 6;
            }
          }
        }
        y += 5 * gap + 22;
      }
      // bar lines through the whole system, the line that joins it on the left, and the brace of the two hands
      const bottom = y - 22 - gap;
      for (const bx of [left, ...bars, right]) line(bx, top, bx, bottom, 1);
      line(left - 4, top - 1, left - 4, bottom + 1, 2.2);
      const handsBottom = top + 5 * gap + 22 + 4 * gap;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(left - 7, top);
      ctx.quadraticCurveTo(left - 12, (top + handsBottom) / 2 - 8, left - 13, (top + handsBottom) / 2);
      ctx.quadraticCurveTo(left - 12, (top + handsBottom) / 2 + 8, left - 7, handsBottom);
      ctx.stroke();
      y += 20;
    }
  }
  return toTexture(c, { srgb: true, repeat: false, aniso });
}

/**
 * Faces of the drawknobs: eight porcelain discs with an engraved legend. The legend is pen strokes
 * that only look like lettering: the knobs read as engraved at the distance the camera keeps, and
 * the canvas stays free of real text. Cream, low in contrast, the engraving filled in grey-brown.
 */
export function knobFaces(seed) {
  const cell = 128,
    c = canvasOf(cell * 4, cell * 2),
    g = c.getContext('2d');
  const r = rng(seed);
  for (let k = 0; k < 8; k++) {
    const cx = (k % 4) * cell + cell / 2,
      cy = Math.floor(k / 4) * cell + cell / 2;
    const grad = g.createRadialGradient(cx - 10, cy - 14, 6, cx, cy, cell * 0.55);
    grad.addColorStop(0, '#ddd4c0');
    grad.addColorStop(0.7, '#d2c8b1');
    grad.addColorStop(1, '#b9ad92');
    g.fillStyle = grad;
    g.fillRect(cx - cell / 2, cy - cell / 2, cell, cell);
    g.strokeStyle = k === 3 || k === 6 ? 'rgba(112,40,30,0.62)' : 'rgba(52,44,38,0.62)';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // Two lines of engraving: a word and, smaller, a pitch. Strokes of a pen, not letters.
    const line = (y, n, size, lw) => {
      g.lineWidth = lw;
      let x = cx - (n * size * 0.78) / 2;
      for (let i = 0; i < n; i++) {
        const kind = Math.floor(r() * 5);
        g.beginPath();
        if (kind === 0) {
          g.moveTo(x, y + size);
          g.lineTo(x, y - size * 0.2);
          g.quadraticCurveTo(x + size * 0.5, y - size * 0.4, x + size * 0.45, y + size);
        } else if (kind === 1) {
          g.ellipse(x + size * 0.25, y + size * 0.45, size * 0.25, size * 0.5, 0, 0.5, Math.PI * 1.8);
        } else if (kind === 2) {
          g.moveTo(x, y - size * 0.7);
          g.lineTo(x, y + size);
        } else if (kind === 3) {
          g.moveTo(x, y);
          g.lineTo(x + size * 0.22, y + size);
          g.lineTo(x + size * 0.45, y);
        } else {
          g.moveTo(x + size * 0.45, y + size * 0.1);
          g.quadraticCurveTo(x - size * 0.1, y - size * 0.1, x, y + size * 0.5);
          g.quadraticCurveTo(x + size * 0.1, y + size * 1.1, x + size * 0.45, y + size * 0.9);
        }
        g.stroke();
        x += size * 0.78;
      }
    };
    line(cy - 15, 5 + Math.floor(r() * 4), 11, 1.9);
    line(cy + 9, 2 + Math.floor(r() * 2), 9, 1.7);
  }
  return toTexture(c, { srgb: true, repeat: false, aniso: 4 });
}

// ------------------------------------------------------------------ the window

/** Canvas filters are not available everywhere; a trip through a small canvas blurs well enough. */
function softened(src, factor) {
  const small = canvasOf(Math.max(2, Math.round(src.width / factor)), Math.max(2, Math.round(src.height / factor)));
  const sg = small.getContext('2d');
  sg.imageSmoothingEnabled = true;
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(src, 0, 0, small.width, small.height);
  const out = canvasOf(src.width, src.height);
  const og = out.getContext('2d');
  og.imageSmoothingEnabled = true;
  og.imageSmoothingQuality = 'high';
  og.drawImage(small, 0, 0, out.width, out.height);
  return out;
}

/** A pointed arch: two arcs struck from the opposite springing points. */
function lancet(g, x, y, w, h) {
  const spring = y + h - w * 0.95;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, spring);
  g.arc(x + w, spring, w, Math.PI, (Math.PI * 2) / 3, true);
  g.arc(x, spring, w, Math.PI / 3, 0, true);
  g.lineTo(x + w, y);
  g.closePath();
}

/**
 * What the key light passes through on its way through the air: a tall window of three lancets with
 * leaded quarries. The stone between the lancets is wide enough to part the light into three shafts.
 * On the organ itself this stencil would lie as dark bars and blots across the bright pipes, which
 * read as a fault of the picture, not as a window: what falls on the surfaces is sunPool(), below.
 */
export function windowCookie(size = 512, seed = 3) {
  const r = rng(seed);
  const c = canvasOf(size, size);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.save();
  // canvas y runs downwards; draw with y up
  g.translate(0, size);
  g.scale(1, -1);
  // the window fills the middle of the lamp's cone, which is wider than it (KEY in plan.js)
  g.translate(size / 2, size / 2);
  g.scale(0.79, 0.79);
  g.translate(-size / 2, -size / 2);
  const lights = 3;
  const margin = size * 0.085,
    gap = size * 0.1;
  const w = (size - margin * 2 - gap * (lights - 1)) / lights;
  for (let i = 0; i < lights; i++) {
    const x = margin + i * (w + gap);
    const h = size * (i === 1 ? 0.82 : 0.73);
    g.save();
    lancet(g, x, size * 0.08, w, h);
    g.clip();
    const grd = g.createLinearGradient(0, size * 0.08, 0, size * 0.9);
    grd.addColorStop(0, '#5a5245');
    grd.addColorStop(0.2, '#d9c8a8');
    grd.addColorStop(0.5, '#fff4dc');
    grd.addColorStop(1, '#fff9ec');
    g.fillStyle = grd;
    g.fillRect(x, 0, w, size);
    // old glass: each quarry transmits a little differently
    const q = w / 5;
    for (let a = -2; a < 8; a++) {
      for (let b = 0; b < 40; b++) {
        const qx = x + a * q + (b % 2) * q * 0.5,
          qy = size * 0.08 + b * q * 0.55;
        const v = r();
        g.fillStyle = v < 0.5 ? `rgba(60,40,10,${v * 0.3})` : `rgba(255,255,255,${(v - 0.5) * 0.25})`;
        g.beginPath();
        g.moveTo(qx, qy);
        g.lineTo(qx + q * 0.5, qy + q * 0.55);
        g.lineTo(qx, qy + q * 1.1);
        g.lineTo(qx - q * 0.5, qy + q * 0.55);
        g.closePath();
        g.fill();
      }
    }
    g.restore();
  }
  g.restore();
  // The outer lights go out towards the walls, and every edge is as wide as a shaft is by the time it has come
  // down the nave: a sharp one would cut the picture in two, lit haze on this side and black on the other.
  g.globalCompositeOperation = 'multiply';
  const fade = g.createLinearGradient(0, 0, size, 0);
  fade.addColorStop(0.1, '#000');
  fade.addColorStop(0.39, '#fff');
  fade.addColorStop(0.61, '#fff');
  fade.addColorStop(0.9, '#000');
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  return toTexture(softened(softened(c, 20), 9), { srgb: true, repeat: false, aniso: 1, mips: false });
}

/**
 * The same sunlight where it lands on the organ and the wall: the three lancets have run together
 * into one pool. It is even across the whole front, and it only falls off, slowly, outside it: to
 * both sides, into the vault, and downwards, where the sill keeps it from the floor and leaves the
 * console to its lamp. Nothing in it may have an edge that shows on a pipe.
 */
export function* sunPool(size = 64) {
  const c = yield* paint(size, size, (x, y, o) => {
    const u = (x + 0.5) / size - 0.5,
      v = 1 - (y + 0.5) / size;
    // Round, because the cone of the lamp is round: it must have nothing left to cut off at its rim, or the wall
    // beside the organ shows the cut as a black disc. The whole front lies inside 0.72.
    const around = 1 - smoothstep(0.7, 0.98, 2 * Math.hypot(u, v - 0.5));
    const sill = (0.1 + 0.9 * smoothstep(0.17, 0.37, v)) * smoothstep(0.12, 0.18, v);
    const light = around * sill;
    // the warmth of old glass, a little deeper where the light is going out
    o[0] = 255 * Math.pow(light, 1 / 2.2);
    o[1] = 255 * Math.pow(light * (0.86 + 0.06 * light), 1 / 2.2);
    o[2] = 255 * Math.pow(light * (0.62 + 0.12 * light), 1 / 2.2);
  });
  return toTexture(c, { srgb: true, repeat: false, aniso: 1, mips: false });
}

/** A narrower stencil for the patch of window light that lies on the nave floor. */
export function floorCookie(size = 256) {
  const c = canvasOf(size, size);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.save();
  g.translate(0, size);
  g.scale(1, -1);
  g.fillStyle = '#fff';
  for (let i = 0; i < 2; i++) {
    lancet(g, size * (0.2 + i * 0.33), size * 0.12, size * 0.27, size * 0.74);
    g.fill();
  }
  g.fillStyle = '#000';
  g.fillRect(0, size * 0.44, size, size * 0.02);
  g.restore();
  return toTexture(softened(c, 9), { srgb: true, repeat: false, aniso: 1, mips: false });
}

// ------------------------------------------------------------------ all of them

/**
 * The textures as build steps: each entry is a generator that makes one set of maps and yields while
 * it works (see the head of this file). `scale` halves the sizes for devices that start on the low
 * tier. `out` gets a dispose() for every map in it.
 */
export function textureSteps(renderer, scale, out) {
  const aniso = Math.min(scale < 1 ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  const s = (n) => Math.max(64, Math.round(n * scale));
  out.dispose = () => {
    for (const v of Object.values(out)) {
      if (v && v.isTexture) v.dispose();
      else if (v && typeof v === 'object') for (const t of Object.values(v)) if (t && t.isTexture) t.dispose();
    }
  };
  return [
    function* () {
      out.tin = yield* tinMaps(s(512), aniso);
    },
    function* () {
      out.spotted = yield* spottedMaps(s(512), aniso);
    },
    // Walnut: dark brown with a grey cast and a quiet figure; no red, or it turns into mahogany.
    function* () {
      out.walnut = yield* woodMaps({
        w: s(1024),
        h: s(512),
        refW: 1024,
        seed: 51,
        palette: ['#1d130c', '#37271a', '#503b28'],
        rings: 6,
        warp: 3.6,
        figure: 0.46,
        fibreAmt: 0.15,
        lateAmt: 0.26,
        poreAmt: 0.42,
        aniso,
      });
    },
    // Inside the case nothing is finished: bare softwood, warm where the light finds it.
    function* () {
      out.pine = yield* woodMaps({
        w: s(512),
        h: s(256),
        refW: 512,
        seed: 61,
        palette: ['#4a3724', '#7b5d3c', '#a58558'],
        rings: 9,
        warp: 1.6,
        poreAmt: 0.1,
        figure: 0.32,
        fibreAmt: 0.16,
        lateAmt: 0.2,
        aniso,
      });
    },
    function* () {
      out.oak = yield* woodMaps({
        w: s(512),
        h: s(256),
        refW: 512,
        seed: 67,
        palette: ['#20170f', '#3a2b1c', '#54402b'],
        rings: 8,
        warp: 2.0,
        poreAmt: 0.5,
        figure: 0.3,
        fibreAmt: 0.2,
        lateAmt: 0.3,
        aniso,
      });
    },
    function* () {
      out.floor = yield* stoneMaps({
        size: s(1024),
        refSize: 1024,
        seed: 71,
        rows: 7,
        cols: 4,
        irregular: 0.75,
        palette: ['#47433c', '#5f594f', '#766f62'],
        joint: 0.0016,
        worn: 0.42,
        toneVar: 0.3,
        jointDark: 0.55,
        relief: 2,
        aniso,
      });
    },
    function* () {
      out.wall = yield* stoneMaps({
        size: s(512),
        refSize: 512,
        seed: 81,
        rows: 6,
        cols: 3,
        irregular: 0.45,
        palette: ['#3e3a34', '#4a453e', '#555048'],
        joint: 0.0014,
        worn: 0.05,
        toneVar: 0.14,
        jointDark: 0.8,
        relief: 1.5,
        aniso,
      });
    },
    function* () {
      out.gold = yield* goldMaps(s(256), aniso);
      out.ivory = yield* ivoryMaps(256, aniso);
    },
    function* () {
      out.score = yield* scoreTexture(97, aniso);
      yield;
      out.knobs = knobFaces(97);
      yield;
      out.cookie = windowCookie(scale < 1 ? 256 : 512);
      yield;
      out.sun = yield* sunPool();
      out.floorCookie = floorCookie(256);
    },
  ];
}
