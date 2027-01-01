/**
 * Az adás ábrái. Minden fajta ugyanabban a biztonsági téglalapban készül: fejléc (a „szimuláció” jelzéssel és a címmel), tartalom, lábjegyzet;
 * semmi nem rajzolódhat a megadott téglalapon kívülre (tests/tvframe.test.ts minden fajtát minden színpadméreten megmér).
 * `mn`: a legkisebb olvasható betűméret a célvászon képpontjaiban (a szövegnagyítással együtt nő).
 */
import { num } from '../i18n/hungarian.ts';
import { L as T } from '../i18n/ui.ts';
import { calm, still } from '../app/motion.ts';
import { revealAt } from '../politics/reveal.ts';
import { BG, type Ctx, DIM, drawMap, E, F, fit, hemi, INK, logo, motif, oneLine, RED, RULE, wrap } from './gfx.ts';
import { drawLiveMap, liveChart, type LiveInfo, openedOf, stepNow } from './live-gfx.ts';
import { cabinet, compareBars, lines, yearline } from './gfx-more.ts';
import type { Gfx } from './rundown.ts';
import type { Rect } from './framing.ts';

/** rajzkörnyezet: vászon, hely, egység (u), legkisebb betű (mn), idő */
export interface Box { c: Ctx; x: number; y: number; w: number; h: number; u: number; mn: number; t: number }
export const tx = (b: Box, k: number): number => Math.max(b.mn, b.u * k);
export const SIM_TAG = (): string => T('SZIMULÁCIÓ', 'SIMULATION');
/** A kép saját jelzése: szaggatott keret = szimulált, folytonos = dokumentált adat egy szimulációs műsorban. Visszaadja a magasságát. */
function tag(b: Box, right: number, y: number, doc?: boolean, center = false): number {
  const { c } = b, px = Math.max(b.mn * 0.95, b.u * 0.44), s = doc ? T('SZIMULÁCIÓ · DOKUMENTÁLT ADAT', 'SIMULATION · DOCUMENTED DATA') : SIM_TAG(), H = px * 1.62;
  c.font = F(px, 720); const w = c.measureText(s).width + px * 1.1, x = center ? right - w / 2 : right - w;
  c.save(); c.globalAlpha = 1; c.textAlign = 'left'; c.strokeStyle = DIM; c.lineWidth = Math.max(1, px * 0.1); if (!doc) c.setLineDash([px * 0.34, px * 0.24]);
  c.strokeRect(x + 1, y + 1, w - 2, H - 2); c.setLineDash([]); c.fillStyle = INK; c.fillText(s, x + px * 0.55, y + H * 0.71); c.restore(); return H;
}
/** fejléc: jelzés és cím; a tartalom kezdetének y koordinátáját adja vissza */
function header(b: Box, title: string, doc?: boolean): number {
  const { c, x, y, w, u } = b, H = tag(b, x + w, y, doc); c.fillStyle = RED; c.fillRect(x, y + H * 0.35, u * 1.5, Math.max(2, u * 0.13));
  const top = y + H + u * 0.12, hi = Math.max(b.mn * 1.15, u * 1.05), q = fit(c, title, w, hi * 2.3, hi, Math.max(b.mn * 1.1, u * 0.6), 700), l = q.lines.slice(0, 2);
  if (q.lines.length > 2) l[1] = l[1].replace(/\s+\S*$/, '') + '…';
  c.fillStyle = INK; l.forEach((s, i) => oneLine(c, s, x, top + q.px * (i + 0.82) * 1.06, w, q.px, 700)); return top + q.px * l.length * 1.1 + u * 0.32;
}
/** lábjegyzet a hely alján; visszaadja, mekkora helyet foglalt el */
function foot(b: Box, text: string | undefined, max = 2): number {
  if (!text) return 0; const { c, x, y, w, h } = b, px = tx(b, 0.46); c.font = F(px, 450); const l = wrap(c, text, w, max); c.fillStyle = DIM; c.textAlign = 'left';
  l.forEach((s, i) => oneLine(c, s, x, y + h - px * 0.25 - (l.length - 1 - i) * px * 1.22, w, px, 450)); return l.length * px * 1.22 + px * 0.45;
}
const swatch = (c: Ctx, x: number, y: number, s: number, col: string): void => { c.fillStyle = col; c.fillRect(x, y, s * 0.62, s); };

function title(b: Box, g: Extract<Gfx, { k: 'title' }>): void {
  const { c, x, y, w, h, t, mn } = b, br = g.tone === 'break', s = Math.min(w, h * 1.7), mid = x + w / 2, sub = Math.max(mn, s * 0.032), tagH = Math.max(mn * 0.95, b.u * 0.44) * 1.62;
  const lg = br ? 0 : Math.min(h * 0.22, s * 0.085), q = fit(c, g.title, w * 0.92, h * 0.44, Math.max(mn * 1.2, s * 0.085), Math.max(mn, s * 0.03), 800), th = q.px * 1.08 * q.lines.length;
  const fix = lg * 2.3 + th + tagH * 1.6, under = g.sub && fix + sub * 1.8 <= h /* ha az alcím nem fér el, kimarad, a jelzés nem */, all = fix + (under ? sub * 1.8 : 0); let Y = y + Math.max(0, (h - all) / 2);
  c.textAlign = 'center'; if (lg) { logo(c, mid, Y + lg, lg * E(t * 1.5), t); Y += lg * 2.3; }
  if (br) { c.fillStyle = RED; c.fillRect(x, Y - q.px * 0.1, w * E(t * 2), th + q.px * 0.3); }
  c.fillStyle = br ? '#1b1b1d' : INK; c.globalAlpha = E(t * 2 - 0.2); q.lines.forEach((l, i) => oneLine(c, l, mid, Y + q.px * (i * 1.08 + 0.86), w, q.px, 800)); Y += th + (br ? q.px * 0.3 : 0);
  if (under) { c.fillStyle = DIM; oneLine(c, g.sub!, mid, Y + sub * 1.3, w, sub, 500); Y += sub * 1.8; } c.globalAlpha = 1; tag(b, mid, Math.min(y + h - tagH, Y + tagH * 0.5), false, true); c.textAlign = 'left';
}
function head(b: Box, g: Extract<Gfx, { k: 'head' }>): void {
  const { c, x, y, w, h, u, t } = b, H = tag(b, x + w, y), px = tx(b, 0.58); if (w > u * 11) motif(c, g.topic, x + w - Math.min(w, h) * 0.28, y + h * 0.62, Math.min(w, h) * 0.56, t);
  c.font = F(px, 650); const top = y + H + u * 0.3, tw = Math.min(w, c.measureText(g.topic).width + px * 1.4); c.fillStyle = RED; c.fillRect(x, top, tw * E(t * 3), px * 1.75); c.fillStyle = '#1b1b1d'; oneLine(c, g.topic, x + px * 0.7, top + px * 1.2, tw - px * 1.4 + 1, px, 650);
  const Y = top + px * 1.75 + u * 0.35, d = tx(b, 0.52), room = y + h - Y - d * 1.7, q = fit(c, g.title, w > u * 11 ? w * 0.78 : w, room, Math.max(b.mn * 1.2, u * 1.6), Math.max(b.mn * 1.05, u * 0.62), 700); c.fillStyle = INK;
  q.lines.forEach((l, i) => { const a = E(t * 2.4 - i * 0.22); c.globalAlpha = a; oneLine(c, l, x, Y + q.px * (i * 1.08 + 0.85), w, q.px, 700); }); c.globalAlpha = 1; c.fillStyle = DIM; oneLine(c, g.date, x, y + h - d * 0.3, w, d, 450);
}
function cards(b: Box, g: Extract<Gfx, { k: 'cards' }>): void {
  const { c, x, w, u, t, mn } = b, Y0 = header(b, g.title, g.doc), n = Math.max(1, g.rows.length), room = b.y + b.h - Y0, rh = Math.min(room / n, u * 3.2), lp = tx(b, 0.48), tight = rh < lp * 1.35 + mn * 1.7; let Y = Y0;
  g.rows.forEach((r, i) => {
    const a = E(t * 2 - i * 0.35); c.globalAlpha = a; c.fillStyle = RULE; c.fillRect(x, Y, w, Math.max(1, u * 0.05)); c.font = F(lp, 500); const rw = r[2] ? Math.min(Math.max(w * 0.45, w - c.measureText(r[0]).width - lp * 2), c.measureText(r[2]).width + 1) : 0;
    if (tight) { // kevés hely: a név és az érték egy sorban
      const lw = w * 0.42, hi = Math.min(rh * 0.62, u * 0.95); c.fillStyle = DIM; oneLine(c, r[0], x, Y + rh * 0.66, lw - lp * 0.5, lp, 500); const q = fit(c, r[1], w - lw, rh * 0.94, hi, Math.min(hi, mn * 0.95), 650); c.fillStyle = INK; q.lines.forEach((l, k) => oneLine(c, l, x + lw, Y + rh * 0.12 + q.px * (k * 1.05 + 0.84) + Math.max(0, (rh * 0.88 - q.px * 1.05 * q.lines.length) / 2), w - lw, q.px, 650));
    } else {
      c.fillStyle = DIM; oneLine(c, r[0], x, Y + lp * 1.35, w - rw - lp, lp, 500); if (r[2]) { c.textAlign = 'right'; oneLine(c, r[2], x + w, Y + lp * 1.35, rw, lp, 500); c.textAlign = 'left'; }
      const q = fit(c, r[1], w, rh - lp * 1.9, Math.max(mn * 1.1, u * 1.05), Math.max(mn, u * 0.5), 650); c.fillStyle = INK; q.lines.forEach((l, k) => oneLine(c, l, x + (1 - a) * u * 0.5, Y + lp * 1.6 + q.px * (k * 1.08 + 0.86), w - (1 - a) * u * 0.5, q.px, 650));
    }
    Y += rh;
  }); c.globalAlpha = 1;
}
function quote(b: Box, g: Extract<Gfx, { k: 'quote' }>): void {
  const { c, x, y, w, h, u, t } = b, H = tag(b, x + w, y), np = tx(b, 0.72), rp = tx(b, 0.5), Y = y + H + u * 0.3, room = y + h - Y - np * 1.5 - rp * 1.5, l = x + u * 0.8; c.fillStyle = g.color; c.fillRect(x, Y, u * 0.16, room * E(t * 2));
  const q = fit(c, `„${g.text}”`, w - u * 0.8, room, Math.max(b.mn * 1.2, u * 1.3), Math.max(b.mn, u * 0.6), 550); c.fillStyle = INK; q.lines.forEach((s, i) => { c.globalAlpha = E(t * 2 - i * 0.2); oneLine(c, s, l, Y + q.px * (i * 1.1 + 0.85), w - u * 0.8, q.px, 550); });
  c.globalAlpha = 1; oneLine(c, g.name, l, y + h - rp * 1.7, w - u * 0.8, np, 700); c.fillStyle = DIM; oneLine(c, g.role, l, y + h - rp * 0.3, w - u * 0.8, rp, 450);
}
/**
 * Sávdiagram felirata: a hosszú név több sorba törik. Ami így sem fér ki, abból a „A → B → C, 2122” alakú sornál (egy kabinet kormányfői, a hivatalba
 * lépés évével) a közbülső nevek rövidülnek „…”-ra; az évszám mindig megmarad, mert az különbözteti meg a sorokat.
 */
function rowLabel(c: Ctx, s: string, w: number, h: number, px: number): { px: number; lines: string[] } {
  c.font = F(px, 600); if (c.measureText(s).width * 0.76 <= w) return { px, lines: [s] };
  const m = /^(.+)(, \d{4})$/.exec(s), N = (m?.[1] ?? s).split(' → '), y = m?.[2] ?? '', first = fit(c, s, w, h, px, px * 0.76, 600);
  for (const v of [s, ...(N.length > 2 ? [`${N[0]} → … → ${N[N.length - 1]}${y}`] : []), ...(N.length > 1 ? [`${N[0]} → …${y}`] : [])]) {
    const q = fit(c, v, w, h, px, px * 0.76, 600); c.font = F(q.px, 600); if (q.lines.join(' ') === v && q.lines.every((l) => c.measureText(l).width <= w)) return q;
  }
  if (!y) return first; let z = N[0]; c.font = F(first.px, 600); while (z.length > 2 && c.measureText(`${z}…${y}`).width > w) z = z.slice(0, -1).trimEnd(); return { px: first.px, lines: [`${z}…${y}`] };
}
function bars(b: Box, g: Extract<Gfx, { k: 'bars' }>): void {
  const { c, x, w, u, t, mn } = b, Y = header(b, g.title, g.doc), F0 = foot(b, g.note), n = g.rows.length || 1, rh = Math.min((b.y + b.h - Y - F0) / n, Math.max(u * 1.75, mn * 2.2)), np = Math.max(mn, rh * 0.36), vp = Math.max(mn, rh * 0.44), dp = Math.max(mn * 0.95, rh * 0.32), k = g.unit === '%' ? 100 : 1;
  const val = (v: number): string => (g.unit === '%' ? num(v * k, 1) + '%' : num(v, g.unit === 'év' ? 1 : 0)), dl = (d: number | undefined): string => (d === undefined ? '' : `${d * k > 0.05 ? '▲' : d * k < -0.05 ? '▼' : '='} ${num(Math.abs(d * k), 1)}`), vals = g.rows.map((r) => r[2]), lo = Math.min(0, ...vals), mx = g.max ?? Math.max(0.0001, ...vals, 0) * 1.02;
  c.font = F(np, 600); const lw = Math.min(w * 0.38, Math.max(...g.rows.map((r) => c.measureText(r[0]).width)) + np * 0.8); c.font = F(vp, 700); const vw = Math.max(...g.rows.map((r) => c.measureText(val(r[2])).width)); c.font = F(dp, 500); const dw = Math.max(0, ...g.rows.map((r) => (r[3] === undefined ? 0 : c.measureText(dl(r[3])).width + dp * 0.9)));
  const W = Math.max(u, w - lw - vw - dw - vp * 0.5), zero = x + lw + (W * -lo) / (mx - lo);
  g.rows.forEach((r, i) => {
    const yy = Y + i * rh, a = E(t * 1.5 - i * 0.12), bw = ((W * Math.abs(r[2])) / (mx - lo)) * a, neg = r[2] < 0; c.fillStyle = INK; const two = rowLabel(c, r[0], lw - np * 0.6, rh * 0.92, np); two.lines.forEach((q, j) => oneLine(c, q, x, yy + rh * 0.5 + two.px * (0.35 + (j - (two.lines.length - 1) / 2) * 1.08), lw - np * 0.6, two.px));
    c.fillStyle = r[1]; c.beginPath(); c.roundRect(neg ? zero - bw : zero, yy + rh * 0.22, Math.max(2, bw), rh * 0.56, neg ? [3, 0, 0, 3] : [0, 3, 3, 0]); c.fill();
    c.fillStyle = INK; c.font = F(vp, 700); const X = zero + (neg ? 0 : bw) + vp * 0.3, v = val(r[2]); c.fillText(v, X, yy + rh * 0.5 + vp * 0.35); if (r[3] !== undefined) { const q = c.measureText(v).width; c.fillStyle = DIM; c.font = F(dp, 500); c.fillText(dl(r[3]), X + q + dp * 0.7, yy + rh * 0.5 + dp * 0.35); }
  }); c.fillStyle = DIM; c.fillRect(zero - 1, Y, 2, rh * n);
}
/** mandátumok: patkó és lista; álló helyen egymás alatt */
function seats(b: Box, g: Extract<Gfx, { k: 'seats' }>): void {
  const { c, x, w, u, t, mn } = b, Y = header(b, g.title, g.doc), F0 = foot(b, g.note), room = b.y + b.h - Y - F0, tall = room > w * 0.85, lw = tall ? w : Math.max(w * 0.34, Math.min(w * 0.5, mn * 13)), hw = tall ? w : w - lw - u, mp = tx(b, 0.46), box = (tall ? room * 0.46 : room) - mp * 1.3, hh = Math.min(box, hw * 0.52), R = Math.min(hh, hw / 2), Y1 = Y + (tall ? 0 : (box - hh) * 0.45);
  hemi(c, g.rows, g.total, x, Y1, hw, hh, t); c.textAlign = 'center'; c.fillStyle = INK; c.font = F(Math.max(mn, R * 0.17), 750); c.fillText(num(g.total), x + hw / 2, Y1 + hh - R * 0.08); c.fillStyle = DIM; oneLine(c, `${T('többség', 'majority')}: ${g.maj}`, x + hw / 2, Y1 + hh + mp * 1.15, hw, mp, 450); c.textAlign = 'left';
  const lx = tall ? x : x + hw + u, ly = tall ? Y + hh + mp * 1.3 + u * 0.3 : Y, lh = tall ? room - (ly - Y) : room, fitN = Math.max(1, Math.floor(lh / (mn * 1.3))), show = g.rows.length > fitN ? g.rows.slice(0, fitN - 1) : g.rows, rest = g.rows.slice(show.length), all: [string, string, number][] = rest.length ? [...show, [T(`további ${rest.length} párt`, `${rest.length} more`), '#6d6962', rest.reduce((a, r) => a + r[2], 0)]] : show, rh = Math.min(Math.max(u * 1.45, mn * 1.6), lh / all.length), np = Math.max(mn, rh * 0.42), vp = Math.max(mn, rh * 0.58);
  all.forEach((r, i) => { const yy = ly + rh * i; c.globalAlpha = E(t * 1.6 - i * 0.15); swatch(c, lx, yy + rh * 0.5 - np * 0.5, np, r[1]); c.fillStyle = INK; c.font = F(vp, 750); const v = num(r[2]), vw = c.measureText(v).width; oneLine(c, r[0], lx + np, yy + rh * 0.5 + np * 0.35, lw - np * 1.5 - vw, np); c.textAlign = 'right'; c.font = F(vp, 750); c.fillText(v, lx + lw, yy + rh * 0.5 + vp * 0.35); c.textAlign = 'left'; }); c.globalAlpha = 1;
}
function vote(b: Box, g: Extract<Gfx, { k: 'vote' }>): void {
  const { c, x, w, u, t, mn } = b, Y = header(b, g.title), sum = g.total || 1, room = b.y + b.h - Y, rh = Math.min(room * 0.21, Math.max(u * 1.8, mn * 2)), np = Math.max(mn, rh * 0.36), vp = Math.max(mn, rh * 0.48), cap = tx(b, 0.46), rows: [string, number, string][] = [[T('Igen', 'Yes'), g.yes, '#00a888'], [T('Nem', 'No'), g.no, '#e76624'], [T('Tartózkodik', 'Abstained'), g.abstain, '#8b867d']];
  c.font = F(np, 600); const lw = Math.max(...rows.map((r) => c.measureText(r[0]).width)) + np; c.font = F(vp, 750); const W = w - lw - c.measureText(num(sum)).width - vp * 0.6, top = Y + cap * 1.4, nx = x + lw + (W * g.need) / sum;
  rows.forEach((r, i) => { const a = E(t * 1.4 - i * 0.2), yy = top + i * rh, bw = (W * r[1]) / sum; c.fillStyle = INK; oneLine(c, r[0], x, yy + rh * 0.5 + np * 0.35, lw, np); c.fillStyle = r[2]; c.beginPath(); c.roundRect(x + lw, yy + rh * 0.2, Math.max(2, bw * a), rh * 0.6, [0, 4, 4, 0]); c.fill(); c.fillStyle = INK; c.font = F(vp, 750); c.fillText(num(r[1]), x + lw + bw * a + vp * 0.3, yy + rh * 0.5 + vp * 0.35); });
  c.strokeStyle = INK; c.lineWidth = Math.max(2, u * 0.08); c.setLineDash([u * 0.24, u * 0.2]); c.beginPath(); c.moveTo(nx, top); c.lineTo(nx, top + rh * 0.98); c.stroke(); c.setLineDash([]); c.fillStyle = DIM; const r = nx > x + w * 0.6; c.textAlign = r ? 'right' : 'left'; oneLine(c, `${T('szükséges', 'needed')}: ${g.need}`, nx, top - cap * 0.35, r ? nx - x : x + w - nx, cap, 450); c.textAlign = 'left';
  const ry = top + rh * 3, left = b.y + b.h - ry, s = Math.min(left * 0.42, Math.max(u * 0.7, mn * 0.9)), cx = x + s, cy = ry + left * 0.55; c.globalAlpha = E(t * 1.5 - 0.9); c.fillStyle = g.ok ? '#00a888' : '#e76624'; c.beginPath(); c.arc(cx, cy, s, 0, 7); c.fill(); c.strokeStyle = '#1b1b1d'; c.lineWidth = s * 0.24; c.lineCap = 'round'; c.beginPath();
  if (g.ok) { c.moveTo(cx - s * 0.45, cy); c.lineTo(cx - s * 0.1, cy + s * 0.36); c.lineTo(cx + s * 0.48, cy - s * 0.4); } else for (const q of [1, -1]) { c.moveTo(cx - s * 0.36, cy - s * 0.36 * q); c.lineTo(cx + s * 0.36, cy + s * 0.36 * q); } c.stroke(); c.fillStyle = INK; const rp = Math.max(mn, s * 1.4); oneLine(c, g.ok ? T('Elfogadva', 'Passed') : T('Elutasítva', 'Rejected'), x + s * 2.6, cy + rp * 0.35, w - s * 2.6, rp, 750); c.globalAlpha = 1;
}
/** kész térkép: a jelmagyarázat széles helyen jobbra, álló helyen a térkép alatt; a megjegyzés alul */
function map(b: Box, g: Extract<Gfx, { k: 'map' }>, info?: LiveInfo): void {
  const { c, x, w, u, t } = b, Y = header(b, g.title, g.doc), F0 = foot(b, g.note), room = b.y + b.h - Y - F0, tall = room > w * 0.9, lp = tx(b, 0.58), lw = tall ? w : Math.max(w * 0.3, Math.min(w * 0.42, lp * 11)), mh = tall ? Math.max(room * 0.5, room - g.legend.length * lp * 1.7) : room, ly = tall ? Y + mh + u * 0.2 : Y, lx = tall ? x : x + w - lw + u * 0.5;
  if (info) drawMap(c, info.n, x, Y, tall ? w : w - lw, mh, (ids) => { const m: Record<string, number> = {}; for (const id of ids) if (g.fill[id]) m[g.fill[id]] = (m[g.fill[id]] ?? 0) + 1; const q = Object.entries(m).sort((a, z) => z[1] - a[1])[0]; return q ? [q[0], 1] : ['#39383a', 0]; }, t);
  const n = Math.max(1, g.legend.length), rh = Math.min((Y + room - ly) / n, lp * 2); g.legend.slice(0, Math.max(1, Math.floor((Y + room - ly + 1) / Math.max(rh, lp * 1.15)))).forEach((r, i) => { const yy = ly + i * Math.max(rh, lp * 1.15); swatch(c, lx, yy + rh * 0.5 - lp * 0.5, lp, r[1]); c.fillStyle = INK; oneLine(c, r[0], lx + lp * 1.1, yy + rh * 0.5 + lp * 0.35, x + w - lx - lp * 1.1, lp); });
}

/** Rajzol egy ábrát a megadott téglalapba. t: másodperc a megjelenés óta. */
export function draw(c: Ctx, x: number, y: number, w: number, h: number, g0: Gfx, t0: number, info?: LiveInfo, mn = 0): void {
  c.save(); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const t = still() ? 99 : calm() ? t0 * 3 : t0, u = Math.min(h / 11.5, w / 13), b: Box = { c, x, y, w, h, u, mn: mn ? Math.max(mn, Math.min(u * 0.4, mn * 1.25)) : u * 0.4, t }, g = g0.k === 'live' && info?.v && g0.mode !== 'map' ? liveChart(g0.mode, info.v, t0, info.n) : g0;
  switch (g.k) {
    case 'title': title({ ...b, t: calm() ? 9 : t }, g); break;
    case 'head': head(b, g); break;
    case 'cards': cards(b, g); break;
    case 'quote': quote(b, g); break;
    case 'bars': bars(b, g); break;
    case 'seats': seats(b, g); break;
    case 'vote': vote(b, g); break;
    case 'map': map(b, g, info); break;
    case 'line': { const Y = header(b, g.title, g.doc), f = foot(b, g.note); lines(b, Y, b.y + b.h - f, [{ name: '', color: '#4f9fe0', v: g.v }], g.from, g.unit, g.scale); break; }
    case 'lines': { const Y = header(b, g.title, g.doc), f = foot(b, g.note); lines(b, Y, b.y + b.h - f, g.series, g.from, g.unit, g.scale); break; }
    case 'cmp': { const Y = header(b, g.title, g.doc), f = foot(b, g.note); compareBars(b, Y, b.y + b.h - f, g); break; }
    case 'cabinet': { const Y = header(b, g.title), f = foot(b, g.note); cabinet(b, Y, b.y + b.h - f, g); break; }
    case 'year': { const Y = header(b, g.title), f = foot(b, g.note); yearline(b, Y, b.y + b.h - f, g); break; }
    case 'live': if (info?.v) { const Y = header(b, `${info.v.R.family === 'regional' ? T('Térségek', 'Regions') : T('Egyéni körzetek', 'Constituencies')} · ${openedOf(info.v.R, revealAt(info.v.R, stepNow(info.v, t0)))}`, !info.v.e.simulated), room = y + h - Y; drawLiveMap(c, x, Y, w, room, info.v, info.n, t0, u, room > w * 0.95, b.mn); } break;
  }
  c.restore();
}
/** Videofal: háttér, és az ábra a kijelölt szabad helyen (`at0`, a vászon arányában; null: most nincs hely, csak a háttér látszik; szám: a helyszínek kijelzőinek állandó területe). */
export function wall(c: Ctx, W: number, H: number, g: Gfx | null, t: number, at0: Rect | null | number, info?: LiveInfo, T0 = 0, mn = 0): void {
  const b = c.createLinearGradient(0, 0, W, H); b.addColorStop(0, '#3b3a41'); b.addColorStop(0.5, '#29292d'); b.addColorStop(1, '#5a2a20'); c.fillStyle = b; c.fillRect(0, 0, W, H);
  c.save(); c.globalAlpha = 0.045; logo(c, W * 0.5, H * 0.52, H * 0.66, calm() ? 0 : T0, '#ffffff', 3); c.restore(); c.fillStyle = RED; c.fillRect(0, H - 10, W, 10);
  const at = typeof at0 === 'number' ? ROOM_SCREEN : at0; if (!g || !at) return; const p = Math.min(at.w * W, at.h * H) * 0.035, x = at.x * W, y = at.y * H, w = at.w * W, h = at.h * H;
  if (g.k !== 'title') { c.fillStyle = BG; c.globalAlpha = 0.84; c.fillRect(x, y, w, h); c.globalAlpha = 1; } draw(c, x + p, y + p, w - 2 * p, h - 2 * p, g, t, info, mn);
}
/** a helyszínek kijelzőinek állandó rajzterülete, ha a kivágást nem a kamera szabja meg */
export const ROOM_SCREEN: Rect = { x: 0.05, y: 0.06, w: 0.9, h: 0.84 };
/**
 * Teljes képernyős ábra a színpad fölött. `ins`: a felső és az alsó feliratsáv magassága vászon-képpontban, `k`: vászon-képpont egy CSS-képpontra,
 * `ts`: a beállított szövegnagyítás.
 */
export function fullFrame(c: Ctx, W: number, H: number, g: Gfx, t: number, info: LiveInfo | undefined, ins: { top: number; bottom: number }, k: number, ts: number): void {
  c.globalAlpha = still() ? 1 : Math.min(1, t / (calm() ? 0.12 : 0.35)); c.fillStyle = BG; c.fillRect(0, 0, W, H); const r = fullRect(W, H, ins, k); draw(c, r.x, r.y, r.w, r.h, g, t, info, 11.5 * k * ts); c.globalAlpha = 1;
}
export function fullRect(W: number, H: number, ins: { top: number; bottom: number }, k: number): Rect {
  const pad = Math.max(10 * k, Math.min(W, H) * 0.025), top = ins.top + pad * 0.6, h = Math.max(60 * k, H - top - ins.bottom - pad * 0.8), w = Math.min(W - 2 * pad, h * 2.7); return { x: (W - w) / 2, y: top, w, h };
}
