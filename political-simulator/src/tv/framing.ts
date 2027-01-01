/**
 * Képkivágás az adáshoz: hol lehet ábra a képen, hogy semmi ne lógjon ki belőle, és semmi ne takarja el.
 * Tiszta geometria (megjelenítés nélkül tesztelhető): a kamera vetítéséből kiszámolja a videofalnak azt a téglalapját, amelyet a néző
 * teljes egészében lát, és amelyet sem a bemondó, sem a képernyő feliratai (felső sáv, felirat, hírcsík) nem takarnak.
 */
import type { Camera } from '../render/pipeline.ts';
import type { V3 } from '../render/math.ts';

/** a kép széleitől lefoglalt sávok a magasság, illetve a szélesség arányában (0…1) */
export interface Insets { top: number; bottom: number; side: number }
/** képernyőfelület a díszletben: középpont, méret (m), görbületi sugár (0: sík) */
export interface Plane { c: V3; w: number; h: number; r: number }
export interface Rect { x: number; y: number; w: number; h: number }
/** a falon kijelölt hely: a textúra arányában, és hogy mekkorának látszik a képen (a kép magasságához mérve) */
export interface WallSpot extends Rect { sw: number; sh: number }

export const WALL: Plane = { c: [0, 2.32, -4.15], w: 8.2, h: 3.36, r: 6.2 };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** világpont → képernyő: x, y a [-1, 1] tartományban (y fölfelé nő), d: mélység */
export function projector(c: Camera, aspect: number): (p: V3) => [x: number, y: number, d: number] {
  const f = unit(sub(c.to, c.eye)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), t = Math.tan((c.fov * Math.PI) / 360);
  return (p) => { const q = sub(p, c.eye), d = dot(q, f); return [dot(q, r) / (d * t * aspect), dot(q, u) / (d * t), d]; };
}
/** a felület pontja; u balról jobbra, v fentről lefelé (0…1), ahogy a textúrára rajzolunk */
export function onPlane(s: Plane, u: number, v: number): V3 {
  const a = s.r ? ((u - 0.5) * s.w) / s.r : 0, y = s.c[1] + (0.5 - v) * s.h;
  return s.r ? [s.c[0] + Math.sin(a) * s.r, y, s.c[2] + s.r - Math.cos(a) * s.r] : [s.c[0] + (u - 0.5) * s.w, y, s.c[2]];
}

/** 16:9-re tervezett beállítás keskenyebb képen: a vízszintes kivágás nagyjából megmarad, közelinél a beszélő kerül középre */
export function narrowCam(c: Camera, f: V3 | null, a: number): Camera {
  if (a > 1.6) return c;
  if (!f || c.fov > 31) return { ...c, fov: Math.min(76, (360 / Math.PI) * Math.atan(Math.tan((c.fov * Math.PI) / 360) * Math.min(1.5, 1.6 / a))) };
  const k = Math.min(1, (1.65 - a) / 0.55) * 0.9;
  return { ...c, to: [c.to[0] + (f[0] - c.to[0]) * k, c.to[1], c.to[2] + (f[2] - c.to[2]) * k], fov: c.fov * (1 + 0.22 * k) };
}

/** ennél keskenyebb képen az ábra a bemondó fölé kerül, nem mellé */
export const STACK = 1.45;
/**
 * Osztott beállítás keskeny képre: fent a videofal felső része az ábrával, alatta a beszélő mellképe. A dőlés és a látószög úgy adódik,
 * hogy a fal teteje a felső felirat alá, a beszélő mellkasa az alsó feliratok fölé essen.
 */
export function stackShot(head: V3, ins: Insets, wall: Plane = WALL): Camera {
  const ez = head[2] + 3.5, ey = 1.34, ex = head[0] * 0.72, top = wall.c[1] + wall.h / 2 + 0.02, dw = ez - wall.c[2];
  const hi = Math.atan((top - ey) / dw), lo = Math.atan((head[1] - 0.44 - ey) / 3.5), yt = Math.max(0.3, 1 - 2 * ins.top), yb = Math.max(0.3, 1 - 2 * ins.bottom);
  let a = lo, b = hi; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (Math.tan(hi - m) / yt > Math.tan(m - lo) / yb) a = m; else b = m; }
  const t = Math.tan(hi - a) / yt, fov = (Math.atan(t) * 360) / Math.PI;
  return { eye: [ex, ey, ez], to: [head[0] * 0.86, ey + Math.tan(a) * 3.5, head[2]], fov };
}

const COLS = 82, ROWS = 42;
/**
 * A fal legnagyobb szabad téglalapja. `cams`: a kameramozgás kezdete és vége (mindkettőn látszania kell). `people`: fejek helye.
 * `desk`: a pult vagy a pulpitus teteje előtt álló takarás (világméterben, [x0, x1, teteje, z]).
 */
export function freeRect(s: Plane, cams: Camera[], aspect: number, ins: Insets, people: V3[], desk?: [number, number, number, number], minW = 0.9, minH = 0.6): WallSpot | null {
  const P = cams.map((c) => projector(c, aspect)), yt = 1 - 2 * ins.top, yb = -1 + 2 * ins.bottom, xs = 1 - 2 * ins.side, box: [number, number, number, number][][] = P.map((p) => {
    const o: [number, number, number, number][] = [], add = (x0: number, y0: number, x1: number, y1: number, z: number): void => { const a = p([x0, y0, z]), b = p([x1, y1, z]), c = p([x0, y1, z]), d = p([x1, y0, z]); if (Math.min(a[2], b[2], c[2], d[2]) < 0.1) return; o.push([Math.min(a[0], b[0], c[0], d[0]), Math.min(a[1], b[1], c[1], d[1]), Math.max(a[0], b[0], c[0], d[0]), Math.max(a[1], b[1], c[1], d[1])]); };
    for (const h of people) { add(h[0] - 0.19, h[1] - 0.25, h[0] + 0.19, h[1] + 0.2, h[2]); add(h[0] - 0.36, -0.2, h[0] + 0.36, h[1] - 0.14, h[2]); }
    if (desk) add(desk[0], -0.2, desk[1], desk[2], desk[3]); return o;
  });
  // látszik-e a rácspont minden kameraálláson, takarás nélkül
  const ok = new Uint8Array((COLS + 1) * (ROWS + 1));
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
    const q = onPlane(s, 0.015 + (0.97 * i) / COLS, 0.03 + (0.94 * j) / ROWS);
    ok[j * (COLS + 1) + i] = P.every((p, k) => { const [x, y, d] = p(q); return d > 0.1 && Math.abs(x) <= xs && y <= yt && y >= yb && !box[k].some((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3]); }) ? 1 : 0;
  }
  const cw = (0.97 * s.w) / COLS, rh = (0.94 * s.h) / ROWS, run = new Int16Array(COLS + 1); let best: { s: number; i0: number; i1: number; j0: number; j1: number } | null = null;
  for (let j0 = 0; j0 < ROWS; j0++) {
    run.fill(1); for (let j1 = j0; j1 <= ROWS; j1++) {
      for (let i = 0; i <= COLS; i++) run[i] &= ok[j1 * (COLS + 1) + i];
      const h = (j1 - j0) * rh; if (h < minH) continue; let st = -1;
      for (let i = 0; i <= COLS + 1; i++) {
        if (i <= COLS && run[i]) { if (st < 0) st = i; continue; } if (st < 0) continue;
        const w = (i - 1 - st) * cw; if (w >= minW) { const v = Math.min(w, h * 2.3) * Math.min(h, w * 1.25); if (!best || v > best.s + 1e-6) best = { s: v, i0: st, i1: i - 1, j0, j1 }; } st = -1;
      }
    }
  }
  if (!best) return null;
  const x = 0.015 + (0.97 * best.i0) / COLS, y = 0.03 + (0.94 * best.j0) / ROWS, w = (0.97 * (best.i1 - best.i0)) / COLS, h = (0.94 * (best.j1 - best.j0)) / ROWS;
  const p = P[0], a = p(onPlane(s, x, y + h / 2)), b = p(onPlane(s, x + w, y + h / 2)), c = p(onPlane(s, x + w / 2, y)), d = p(onPlane(s, x + w / 2, y + h));
  return { x, y, w, h, sw: ((b[0] - a[0]) / 2) * aspect, sh: (c[1] - d[1]) / 2 };
}
