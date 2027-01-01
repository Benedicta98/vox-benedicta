/** Adásgrafika: minden ábrát futás közben rajzol a szimuláció adataiból (videofalra és teljes képernyőre is). */
import type { Nation } from '../world/types.ts';
import { electGeo } from './elect-geo.ts';
import type { LiveInfo } from './live-gfx.ts';
export type { LiveInfo };
/* az ábrafajták rajza (draw) és a videofal (wall) külön fájlban: src/tv/gfx-draw.ts */
export { draw, wall } from './gfx-draw.ts';

export const INK = '#f1ece1', DIM = '#a8a297', FAINT = '#6d6962', BG = '#1b1b1d', RULE = '#3b3a3a', RED = '#ff5136';
export type Ctx = CanvasRenderingContext2D;
export const E = (t: number): number => { const x = Math.max(0, Math.min(1, t)); return 1 - (1 - x) ** 3; };
export const F = (px: number, w = 600, st = ''): string => `${w} ${st ? st + ' ' : ''}${px.toFixed(1)}px Archivo, system-ui, sans-serif`;
export function wrap(c: Ctx, t: string, w: number, max = 9): string[] { const o: string[] = []; let l = ''; for (const q of t.split(/\s+/)) { const s = l ? l + ' ' + q : q; if (c.measureText(s).width > w && l) { o.push(l); l = q; if (o.length === max - 1) { /* az utolsó sor a maradékot kapja */ } } else l = s; } if (l) o.push(l); if (o.length > max) { const r = o.slice(0, max); let z = r[max - 1]; while (z.length > 3 && c.measureText(z + '…').width > w) z = z.slice(0, -1); r[max - 1] = z.trim() + '…'; return r; } return o; }
/** olyan betűméret, amellyel a szöveg elfér adott helyen */
export function fit(c: Ctx, t: string, w: number, h: number, hi: number, lo: number, wt = 700, st = ''): { px: number; lines: string[] } { for (let px = hi; ; px *= 0.92) { c.font = F(px, wt, st); const l = wrap(c, t, w, 99); if ((l.length * px * 1.08 <= h && l.every((q) => c.measureText(q).width <= w)) || px <= lo) return { px, lines: wrap(c, t, w, Math.max(1, Math.floor(h / (px * 1.08)))) }; } }
/** Egysoros név: előbb kisebb betűvel, végső esetben rövidítve fér el. */
export function oneLine(c: Ctx, t: string, x: number, y: number, w: number, px: number, wt = 600): void { let p = px; for (c.font = F(p, wt); c.measureText(t).width > w && p > px * 0.76; c.font = F(p, wt)) p *= 0.95; let z = t; while (z.length > 2 && c.measureText(z).width > w) z = z.replace(/…$/, '').slice(0, -1).trimEnd() + '…'; c.fillText(z, x, y); }
/** csatornaembléma: délkörök */
export function logo(c: Ctx, x: number, y: number, r: number, t: number, col = RED, lw = r * 0.09): void { c.save(); c.translate(x, y); c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); for (let i = 0; i < 4; i++) { const a = ((i / 4 + t * 0.05) % 1) * Math.PI, k = Math.cos(a); c.globalAlpha = 0.35 + 0.65 * Math.sin(a); c.beginPath(); c.ellipse(0, 0, Math.abs(k) * r, r, 0, -Math.PI / 2, Math.PI / 2, k < 0); c.stroke(); } c.globalAlpha = 0.6; for (const u of [-0.45, 0, 0.45]) { const w = Math.sqrt(1 - u * u) * r; c.beginPath(); c.moveTo(-w, u * r); c.lineTo(w, u * r); c.stroke(); } c.restore(); }
export function motif(c: Ctx, topic: string, x: number, y: number, s: number, t: number): void {
  c.save(); c.translate(x, y); c.strokeStyle = '#4b4845'; c.fillStyle = '#4b4845'; c.lineWidth = s * 0.012; const L = (...p: number[]) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i] * s, p[i + 1] * s); c.stroke(); };
  if (/Parlament|Belpol|Pártok|Kormány|Államfő|Koalíció|Bizalmi/.test(topic)) for (let r = 0; r < 5; r++) { const R = 0.2 + r * 0.075, n = 9 + r * 4; for (let i = 0; i < n; i++) { const a = Math.PI * (i / (n - 1)); c.beginPath(); c.arc(-Math.cos(a) * R * s, (0.25 - Math.sin(a) * R) * s, 0.017 * s, 0, 7); c.globalAlpha = i / n < E(t / 1.5) ? 1 : 0.1; c.fill(); } }
  else if (/Gazdas/.test(topic)) { for (let i = 0; i < 9; i++) { const h = (0.12 + 0.05 * i + 0.09 * Math.sin(i * 2.1)) * E(t * 1.2 - i * 0.07); c.fillRect((-0.45 + i * 0.1) * s, (0.32 - h) * s, 0.06 * s, h * s); } L(-0.47, 0.34, 0.47, 0.34); }
  else if (/Külf|Dipl/.test(topic)) logo(c, 0, 0, s * 0.4, t, '#55524e', s * 0.012);
  else if (/Választ/.test(topic)) { L(-0.32, 0, 0.32, 0, 0.32, 0.36, -0.32, 0.36, -0.32, 0); L(-0.14, 0, 0.14, 0); const y0 = -0.34 + 0.2 * E(t / 1.4); c.strokeRect(-0.13 * s, y0 * s, 0.26 * s, 0.28 * s); L(-0.06, y0 + 0.13, -0.015, y0 + 0.18, 0.07, y0 + 0.07); }
  else if (/Vizsg/.test(topic)) { c.beginPath(); c.arc(-0.06 * s, -0.06 * s, 0.24 * s, 0, 7); c.stroke(); c.lineWidth *= 2.2; L(0.12, 0.12, 0.34, 0.34); }
  else if (/Katasz|Rendk/.test(topic)) for (let i = 0; i < 4; i++) { c.globalAlpha = 1 - (((t * 0.35 + i / 4) % 1)); c.beginPath(); c.arc(0, 0, ((t * 0.35 + i / 4) % 1) * 0.44 * s, 0, 7); c.stroke(); }
  else if (/Tech/.test(topic)) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + t * 0.1, X = Math.cos(a) * 0.34, Y = Math.sin(a) * 0.34; L(0, 0, X, Y); c.beginPath(); c.arc(X * s, Y * s, 0.035 * s, 0, 7); c.fill(); }
  else for (let i = 0; i < 24; i++) { const X = ((i * 0.618) % 1) - 0.5, Y = ((i * 0.7549) % 1) - 0.5; c.beginPath(); c.arc(X * s * 0.9, Y * s * 0.8, 0.03 * s, 0, 7); c.fill(); } c.restore();
}
interface Shape { path: Path2D; cons: string[]; cx: number; cy: number }
const shapeCache = new Map<string, { shapes: Shape[]; ar: number }>();
/** választókerületek vagy régiók körvonala egységnégyzetben */
export function shapesOf(n: Nation): { shapes: Shape[]; ar: number } {
  const key = n.id + n.cons.length; let q = shapeCache.get(key); if (q) return q; const src: { polys: number[][][]; cons: string[] }[] = [];
  for (const g of electGeo(n).shapes) src.push({ polys: g.rings, cons: g.units }); /* a közös választási geometria (elect-geo.ts) kész, lapos koordinátái */
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const s of src) for (const p of s.polys) for (const [a, b] of p) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
  const k = 1, w = (x1 - x0) * k || 1, h = y1 - y0 || 1; q = { ar: w / h, shapes: src.map((s) => { const path = new Path2D(); let cx = 0, cy = 0, m = 0; for (const p of s.polys) { p.forEach(([a, b], i) => { const X = ((a - x0) * k) / w, Y = (b - y0) / h; if (i) path.lineTo(X, Y); else path.moveTo(X, Y); cx += X; cy += Y; m++; }); path.closePath(); } return { path, cons: s.cons, cx: cx / (m || 1), cy: cy / (m || 1) }; }) }; shapeCache.set(key, q); return q;
}
export function drawMap(c: Ctx, n: Nation, x: number, y: number, w: number, h: number, col: (cons: string[]) => [string, number], t = 9): void {
  const q = shapesOf(n), W = Math.min(w, h * q.ar), H = W / q.ar, X = x + (w - W) / 2, Y = y + (h - H) / 2; q.shapes.forEach((s, i) => { const [f, a] = col(s.cons); c.save(); c.translate(X, Y); c.scale(W, H); c.globalAlpha = Math.max(0, Math.min(1, t * 2 - (i / q.shapes.length) * 0.8)); c.fillStyle = '#39383a'; c.fill(s.path, 'evenodd'); c.globalAlpha *= a; c.fillStyle = f; c.fill(s.path, 'evenodd'); c.restore(); c.save(); c.translate(X, Y); c.scale(W, H); c.lineWidth = 1.6 / Math.sqrt(W * H) * Math.max(1, W / 900); c.strokeStyle = BG; c.stroke(s.path); c.restore(); });
}
export function hemi(c: Ctx, rows: [string, string, number][], total: number, x: number, y: number, w: number, h: number, t: number): void {
  const R = Math.min(w / 2, h), rn = Math.max(3, Math.min(12, Math.round(Math.sqrt(total / 4.2)))), r0 = 0.42, radii = Array.from({ length: rn }, (_, i) => r0 + ((1 - r0) * (i + 0.5)) / rn), sum = radii.reduce((a, b) => a + b, 0); const pts: [number, number, number][] = []; let left = total; radii.forEach((q, i) => { const k = i === rn - 1 ? left : Math.min(left, Math.round((total * q) / sum)); left -= k; for (let j = 0; j < k; j++) { const a = k > 1 ? j / (k - 1) : 0.5; pts.push([a, q, i]); } }); pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cols: string[] = []; for (const r of rows) for (let i = 0; i < r[2]; i++) cols.push(r[1]); const d = Math.min((R * (1 - r0)) / rn, (Math.PI * R * 0.72) / (total / rn)) * 0.43; pts.forEach((p, i) => { const a = Math.PI * p[0], k = E(t * 1.4 - p[0] * 0.7); c.beginPath(); c.arc(x + w / 2 - Math.cos(a) * p[1] * R * 0.97, y + h - Math.sin(a) * p[1] * R * 0.97, d * (0.3 + 0.7 * k), 0, 7); c.fillStyle = i < cols.length && k > 0.05 ? cols[i] : '#3c3b3c'; c.fill(); });
}
/** Pártrendezvény háttérfala: a párt színe, neve, fő témája és egy a nevéből számolt embléma. */
export interface PartyGfx { k: 'party'; id: string; name: string; short: string; color: string; line: string }
export function partyWall(c: Ctx, W: number, H: number, g: PartyGfx): void {
  const v = [1, 3, 5].map((i) => parseInt(g.color.slice(i, i + 2), 16)), sh = (k: number, w = 0): string => `rgb(${v.map((x) => Math.round(x * k + 255 * w)).join()})`; let s = 7; for (const ch of g.id + g.short) s = (s * 31 + ch.charCodeAt(0)) >>> 0; const b = c.createLinearGradient(0, 0, W, H); b.addColorStop(0, sh(0.62)); b.addColorStop(1, sh(0.3)); c.fillStyle = b; c.fillRect(0, 0, W, H);
  c.save(); c.translate(W * 0.83, H * 0.5); c.strokeStyle = sh(0.85, 0.12); const m = 3 + (s % 5), kind = (s >> 4) % 3, R = H * 0.62; for (let i = 0; i < 7; i++) { c.lineWidth = H * 0.028; c.globalAlpha = 0.55 - i * 0.06; c.beginPath(); const r = R * (0.24 + i * 0.13); if (kind === 0) c.arc(0, 0, r, -0.9 - i * 0.12, 2.2 + i * 0.16); else for (let q = 0; q <= m; q++) { const a = (q / m) * Math.PI * 2 + (kind === 1 ? 0.3 : i * 0.14); c[q ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); } c.restore();
  c.fillStyle = '#fff'; c.textBaseline = 'alphabetic'; const f = fit(c, g.short, W * 0.6, H * 0.4, H * 0.3, H * 0.1, 800, 'expanded'); c.font = F(f.px, 800, 'expanded'); f.lines.forEach((l, i) => c.fillText(l, W * 0.06, H * 0.13 + f.px * (0.8 + i))); const y = H * 0.13 + f.px * f.lines.length + H * 0.09; c.globalAlpha = 0.85; c.font = F(H * 0.062, 600); if (g.name !== g.short) c.fillText(g.name, W * 0.062, y); c.globalAlpha = 1; c.fillStyle = sh(1, 0.4); c.fillRect(W * 0.062, y + H * 0.045, W * 0.09, H * 0.012); c.fillStyle = '#fff'; c.font = F(H * 0.075, 680); c.fillText(g.line, W * 0.062, y + H * 0.15);
}
