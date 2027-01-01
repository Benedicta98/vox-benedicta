/** Elemző ábrák: több vonal közös tengelyen, akkor és most, kabinettábla, évszalag. A fejlécet és a lábjegyzetet a gfx-draw.ts adja hozzá. */
import { dayOf, ymd } from '../core/calendar.ts';
import { num } from '../i18n/hungarian.ts';
import { getLang, L as T } from '../i18n/ui.ts';
import { BG, DIM, E, F, INK, oneLine, RED, RULE, wrap } from './gfx.ts';
import type { Box } from './gfx-draw.ts';
import type { Gfx, GSer } from './rundown.ts';

const STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const size = (b: Box, k: number): number => Math.max(b.mn, b.u * k);
const shortMonth = (m: number): string => (getLang() === 'en' ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] : ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'][m - 1]);
/** érték kiírva a mértékegységéhez illő pontossággal */
const show = (v: number, unit: string): string => num(v, unit === 'pont' ? 0 : unit === 'M fő' ? 2 : 1) + (unit === '%' ? '%' : '');

/** Havi sorok közös tengelyen; a vonalak végén név és érték áll, így a szín nem az egyetlen azonosító. */
export function lines(b: Box, y0: number, y1: number, ser: GSer[], from: number, unit: string, scale: number): void {
  const { c, x, w, t, u } = b, tp = size(b, 0.46), n = Math.max(2, ...ser.map((s) => s.v.length)), one = ser.length === 1, vp = size(b, one ? 0.95 : 0.66), np = size(b, 0.5), all = ser.flatMap((s) => s.v.map((v) => v * scale)).filter(Number.isFinite);
  const nm = (s: GSer): string => s.name; c.font = F(vp, 750); const vw = Math.max(...ser.map((s) => c.measureText(show((s.v.at(-1) ?? 0) * scale, unit)).width)); c.font = F(np, 560); const nw = one ? 0 : Math.min(w * 0.3, Math.max(...ser.map((s) => c.measureText(nm(s)).width))), rw = Math.max(vw, nw) + tp * 1.1;
  let lo = Math.min(...all), hi = Math.max(...all); const span = unit === '%' ? 1.6 : unit === 'pont' ? 6 : Math.abs(hi) * 0.01, pad = Math.max((hi - lo) * 0.12, (span - (hi - lo)) / 2, 0.01); lo -= pad; hi += pad;
  const st = STEPS.find((q) => (hi - lo) / q <= 4.5) ?? 2000, dc = st < 0.1 ? 2 : st < 1 ? 1 : 0, top = y0 + tp * 0.4, H = y1 - top - tp * 1.9, P = (q: number): number => top + H - ((q - lo) / (hi - lo)) * H, ticks: number[] = []; for (let q = Math.ceil(lo / st) * st; q <= hi; q += st) ticks.push(q);
  c.font = F(tp, 450); const lx = x + Math.max(...ticks.map((q) => c.measureText(num(q, dc)).width), tp) + tp * 0.6, W = Math.max(u, x + w - rw - lx), X = (i: number): number => lx + (W * i) / (n - 1);
  for (const q of ticks) { c.fillStyle = RULE; c.fillRect(lx, P(q), W, Math.max(1, u * 0.04)); c.fillStyle = DIM; c.textAlign = 'right'; c.fillText(num(q, dc), lx - tp * 0.5, P(q) + tp * 0.35); }
  // időtengely: másfél évig hónapok, fölötte évszámok
  c.textAlign = 'center'; c.fillStyle = DIM; const m0 = ymd(from), yrs = n / 12; let last = -1e9; for (let i = 0; i < n; i++) { const mm = m0.m - 1 + i, yy = m0.y + Math.floor(mm / 12), m = (mm % 12) + 1, lab = yrs <= 1.6 ? (i % 3 === 0 ? (i === 0 || m <= 3 ? `${yy}. ${shortMonth(m)}` : shortMonth(m)) : '') : m === 1 ? String(yy) : ''; if (!lab) continue; const q = c.measureText(lab).width / 2, px = Math.max(x + q, X(i)); if (px - q < last + tp * 0.8 || px + q > x + w) continue; c.fillText(lab, px, y1 - tp * 0.35); last = px + q; }
  // vonalak
  const k = E(t * 0.9), ends: { s: GSer; y: number }[] = [];
  for (const s of ser) {
    const off = n - s.v.length, m = Math.max(0, (s.v.length - 1) * k), i0 = Math.floor(m), fr = m - i0, at = (i: number): number => P(s.v[i] * scale); c.beginPath(); for (let i = 0; i <= i0; i++) c.lineTo(X(i + off), at(i));
    const ex = i0 + 1 < s.v.length ? X(i0 + off + fr) : X(i0 + off), ey = i0 + 1 < s.v.length ? at(i0) + (at(i0 + 1) - at(i0)) * fr : at(i0); c.lineTo(ex, ey); c.strokeStyle = s.color; c.lineWidth = Math.max(2.5, u * 0.11); c.lineJoin = 'round'; c.stroke();
    c.fillStyle = BG; c.beginPath(); c.arc(ex, ey, u * 0.24, 0, 7); c.fill(); c.fillStyle = s.color; c.beginPath(); c.arc(ex, ey, u * 0.17, 0, 7); c.fill(); ends.push({ s, y: P((s.v.at(-1) ?? 0) * scale) });
  }
  // végfeliratok: egymást nem fedhetik
  const gap = one ? vp : vp + np * 1.15; ends.sort((p, q) => p.y - q.y); const lim = y1 - tp * 1.9; for (let r = 0; r < 12; r++) { for (let i = 1; i < ends.length; i++) { const d = gap - (ends[i].y - ends[i - 1].y); if (d > 0) { ends[i - 1].y -= d / 2; ends[i].y += d / 2; } } for (const e of ends) e.y = Math.max(top + gap * 0.5, Math.min(lim - gap * 0.35, e.y)); }
  c.textAlign = 'left'; const rx = x + w - rw + tp; for (const e of ends) { if (!one) { c.fillStyle = e.s.color; c.fillRect(rx - tp * 0.45, e.y - gap * 0.42, tp * 0.22, gap * 0.84); c.fillStyle = DIM; oneLine(c, nm(e.s), rx, e.y - gap * 0.42 + np * 0.8, rw - tp, np, 560); } c.fillStyle = INK; oneLine(c, show((e.s.v.at(-1) ?? 0) * scale, unit), rx, one ? e.y + vp * 0.35 : e.y - gap * 0.42 + np * 0.95 + vp * 0.85, rw - tp, vp, 750); }
}

/** Akkor és most: a teli sáv a mostani, a keretes a korábbi érték (szaggatott = szimulált, folytonos = dokumentált). */
export function compareBars(b: Box, y0: number, y1: number, g: Extract<Gfx, { k: 'cmp' }>): void {
  const { c, x, w, u, t } = b, kp = size(b, 0.5), np = size(b, 0.62), vp = size(b, 0.58), pct = g.unit === '%', val = (v: number | null): string => (v === null ? T('nincs adat', 'no data') : pct ? num(v * 100, 1) + '%' : num(v, g.unit === 'év' ? 1 : 0)), old = (X: number, Y: number, W: number, H: number, col: string): void => { c.save(); c.globalAlpha *= 0.3; c.fillStyle = col; c.fillRect(X, Y, W, H); c.restore(); c.save(); c.strokeStyle = INK; c.lineWidth = Math.max(1, u * 0.05); if (!g.docA) c.setLineDash([u * 0.16, u * 0.12]); c.strokeRect(X, Y, W, H); c.restore(); };
  // jelmagyarázat egy sorban
  const key = y0 + kp * 0.9; c.fillStyle = INK; c.fillRect(x, key - kp * 0.7, kp * 1.5, kp * 0.75); oneLine(c, g.b, x + kp * 2, key, w * 0.5 - kp * 2.4, kp, 560); old(x + w * 0.5, key - kp * 0.7, kp * 1.5, kp * 0.75, INK); c.fillStyle = DIM; oneLine(c, g.a, x + w * 0.5 + kp * 2, key, w * 0.5 - kp * 2, kp, 560);
  const Y = y0 + kp * 1.7, most = Math.max(1, Math.floor((y1 - Y) / (b.mn * 2.1))), cut = g.rows.length > most, R = cut ? g.rows.slice(0, Math.max(1, most - 1)) : g.rows, n = R.length + (cut ? 1 : 0) || 1, rh = Math.min((y1 - Y) / n, Math.max(u * 2.1, vp * 2.7)), mx = Math.max(0.0001, ...g.rows.flatMap((r) => [Math.abs(r[2] ?? 0), Math.abs(r[3] ?? 0)])) * 1.02; c.font = F(np, 600); const lw = Math.min(w * 0.36, Math.max(...g.rows.map((r) => c.measureText(r[0]).width)) + np * 0.8); c.font = F(vp, 750); const vw = Math.max(...g.rows.flatMap((r) => [c.measureText(val(r[2])).width, c.measureText(val(r[3])).width])) + vp * 0.5, W = Math.max(u, w - lw - vw);
  R.forEach((r, i) => {
    const yy = Y + i * rh, a = E(t * 1.5 - i * 0.12), h1 = rh * 0.4, h2 = rh * 0.32, p = Math.min(vp, rh * 0.44); c.fillStyle = INK; oneLine(c, r[0], x, yy + rh * 0.42 + np * 0.35, lw - np * 0.6, np);
    const b1 = ((W * Math.abs(r[3] ?? 0)) / mx) * a, b0 = (W * Math.abs(r[2] ?? 0)) / mx; c.fillStyle = r[1]; c.fillRect(x + lw, yy + rh * 0.08, Math.max(2, b1), h1); if (r[2] !== null) old(x + lw, yy + rh * 0.52, Math.max(2, b0), h2, r[1]);
    c.fillStyle = INK; c.font = F(p, 750); c.fillText(val(r[3]), x + lw + Math.max(2, b1) + vp * 0.3, yy + rh * 0.08 + h1 * 0.5 + p * 0.35); c.fillStyle = DIM; c.font = F(p * 0.92, 500); c.fillText(val(r[2]), x + lw + Math.max(2, r[2] === null ? 0 : b0) + vp * 0.3, yy + rh * 0.52 + h2 * 0.5 + p * 0.33);
  }); c.fillStyle = DIM; c.fillRect(x + lw - 1, Y, 2, rh * R.length); if (cut) oneLine(c, T(`és további ${g.rows.length - R.length} sor`, `and ${g.rows.length - R.length} more rows`), x, Y + rh * R.length + kp * 1.2, w, kp, 500);
}

/** Kabinettábla: a kormányfő névtáblája, alatta a tárcák. Arckép nincs; az új miniszter neve mellett az „új” jel áll. */
export function cabinet(b: Box, y0: number, y1: number, g: Extract<Gfx, { k: 'cabinet' }>): void {
  const { c, x, w, u, t, mn } = b, l0 = size(b, 0.42), hp = Math.min(size(b, 0.85), (y1 - y0) * 0.08 + mn * 0.5), ph = l0 * 1.25 + hp * 1.35, side = (x0: number, yy: number, h: number, col: string): void => { c.fillStyle = col; c.fillRect(x0, yy, Math.max(3, u * 0.14), h); };
  side(x, y0, ph, g.pm.color); const px = x + u * 0.45 + 3, pw = w - u * 0.45 - 3; c.fillStyle = DIM; oneLine(c, `${g.pm.post} · ${g.pm.party} · ${g.pm.since}`, px, y0 + l0 * 0.95, pw, l0, 500); c.fillStyle = INK; oneLine(c, g.pm.name, px, y0 + l0 * 1.25 + hp * 0.95, pw, hp, 750);
  // a legnagyobb betű, amellyel minden tárca elfér
  const top = y0 + ph + u * 0.3, room = y1 - top, n = g.posts.length, mark = g.posts.some((p) => !p[5]); let np = Math.max(mn, Math.min(u * 0.62, mn * 1.8)), cols = 1, rows = 1; const lay = (): boolean => { cols = Math.max(1, Math.min(4, Math.floor(w / (np * 14.5)))); rows = Math.max(1, Math.floor(room / (np * 2.55))); return rows * cols >= n; }; while (!lay() && np > mn) np = Math.max(mn, np * 0.94);
  while (cols > 1 && Math.ceil(n / (cols - 1)) <= rows && w / cols < np * 20) cols--; const lp = Math.max(mn * 0.95, np * 0.8), cut = n > rows * cols, list = cut ? [...g.posts].sort((p, q) => +q[5] - +p[5]).slice(0, Math.max(1, rows * cols - 1)) : g.posts, R = cut ? rows : Math.ceil(n / cols), rh = Math.min(room / R, np * 3.3), cw = w / cols;
  list.forEach((p, i) => {
    const X = x + Math.floor(i / R) * cw, Y = top + (i % R) * rh, W = cw - u * 0.4, y2 = Y + lp * 1.15 + np * 0.95; c.globalAlpha = E(t * 1.8 - i * 0.07); side(X, Y, lp * 1.15 + np * 1.15, p[3]); const nx = X + u * 0.3 + 3, nw = W - u * 0.3 - 3; c.fillStyle = DIM; oneLine(c, p[0], nx, Y + lp * 0.95, nw, lp, 480);
    c.font = F(lp * 0.9, 700); const tagT = T('új', 'new'), tw = mark && p[5] ? c.measureText(tagT).width + lp * 0.8 : 0; c.font = F(lp, 560); const partyW = Math.min(nw * 0.36, c.measureText(p[2]).width + 2), room2 = nw - partyW - (tw ? tw + lp * 0.5 : 0) - lp * 0.6; c.font = F(np, 680); const need = Math.min(room2, c.measureText(p[1]).width + 1); c.fillStyle = INK; oneLine(c, p[1], nx, y2, room2, np, 680);
    c.textAlign = 'right'; c.fillStyle = DIM; oneLine(c, p[2], nx + nw, y2, partyW, lp, 560); c.textAlign = 'left'; if (tw) { const bx = nx + need + lp * 0.5; c.strokeStyle = INK; c.lineWidth = Math.max(1, lp * 0.09); c.strokeRect(bx, y2 - lp * 0.96, tw, lp * 1.25); c.fillStyle = INK; c.font = F(lp * 0.9, 700); c.fillText(tagT, bx + lp * 0.4, y2 - lp * 0.05); }
  }); c.globalAlpha = 1;
  if (cut) { const i = list.length, k = n - list.length; c.fillStyle = DIM; oneLine(c, T(`és további ${k} tárca`, `and ${k} more posts`), x + Math.floor(i / R) * cw + 3, top + (i % R) * rh + lp * 1.6, cw - u * 0.5 - 3, lp, 560); }
}

/** Évszalag: tizenkét hónap, sávonként az események jele; alatta a számozott események listája. */
export function yearline(b: Box, y0: number, y1: number, g: Extract<Gfx, { k: 'year' }>): void {
  const { c, x, u, t, mn } = b, beside = b.w > (y1 - y0) * 2.1 /* alacsony, széles helyen a lista a szalag mellé kerül */, w = beside ? b.w * 0.5 : b.w, lp = size(b, 0.48), lanes = g.lanes.length, r = Math.max(lp * 0.72, u * 0.3), lh = r * 2.5, from = dayOf(g.year, 1, 1), len = dayOf(g.year + 1, 1, 1) - from; c.font = F(lp, 600); const lw = Math.min(w * 0.28, Math.max(...g.lanes.map((s) => c.measureText(s).width)) + lp), W = w - lw - r, X = (d: number): number => x + lw + r * 0.5 + (W * Math.max(0, Math.min(len, d - from))) / len;
  const step = W / 12 > lp * 2.7 ? 1 : W / 12 > lp * 1.4 ? 2 : 3; c.fillStyle = DIM; for (let m = 1; m <= 12; m++) { const q = X(dayOf(g.year, m, 1)); c.fillStyle = RULE; c.fillRect(q, y0 + lp * 1.4, 1, lanes * lh); if ((m - 1) % step === 0) { c.fillStyle = DIM; oneLine(c, shortMonth(m), q + 2, y0 + lp, (W / 12) * step - 3, lp, 480); } }
  g.lanes.forEach((s, i) => { const Y = y0 + lp * 1.4 + (i + 0.5) * lh; c.fillStyle = INK; oneLine(c, s, x, Y + lp * 0.35, lw - lp * 0.6, lp, 600); c.fillStyle = DIM; c.fillRect(x + lw, Y, W + r, 1); });
  const all = g.rows, numb = (i: number): string => String(i + 1); let prev: [number, number] = [-1, -1e9];
  all.forEach((q, i) => { const Y = y0 + lp * 1.4 + (q[1] + 0.5) * lh; let px = X(q[0]); if (prev[0] === q[1] && px - prev[1] < r * 1.9) px = Math.min(x + w - r, prev[1] + r * 1.9); prev = [q[1], px]; c.globalAlpha = E(t * 1.6 - ((q[0] - from) / len) * 1.2); c.fillStyle = INK; c.beginPath(); c.arc(px, Y, r, 0, 7); c.fill(); c.fillStyle = BG; c.font = F(r * 1.15, 750); c.textAlign = 'center'; c.fillText(numb(i), px, Y + r * 0.42); c.textAlign = 'left'; }); c.globalAlpha = 1;
  // lista: a legnagyobb betű, amellyel minden bejegyzés teljes szövege elfér; ha a legkisebbel sem megy, a lista végén áll, hány maradt ki
  const X0 = beside ? x + b.w * 0.53 : x, W0 = b.w - (X0 - x), top = beside ? y0 : y0 + lp * 1.4 + lanes * lh + u * 0.4, room = y1 - top; let tp = Math.max(mn, Math.min(u * 0.62, mn * 1.8)), dw = 0, ls: string[][] = []; const lay = (): boolean => { dw = tp * 5; c.font = F(tp, 560); ls = all.map((q) => wrap(c, q[2], W0 - tp * 1.6 - dw, 3)); return ls.reduce((a, l) => a + l.length * 1.14 + 0.35, 0) * tp <= room; }; while (!lay() && tp > mn) tp = Math.max(mn, tp * 0.94);
  let Y = top, done = 0; for (const q of all) { const i = done, l = ls[i], H = (l.length * 1.14 + 0.35) * tp, last = i === all.length - 1; if (Y + H + (last ? 0 : tp * 1.3) > y1 + 1) { if (!(last && Y + H <= y1 + 1)) break; } c.globalAlpha = E(t * 1.6 - i * 0.15); c.fillStyle = RED; c.font = F(tp, 750); c.fillText(numb(i), X0, Y + tp); c.fillStyle = DIM; oneLine(c, `${shortMonth(ymd(q[0]).m)} ${ymd(q[0]).d}.`, X0 + tp * 1.6, Y + tp, dw - tp * 0.4, tp * 0.9, 500); c.fillStyle = INK; l.forEach((s, k) => oneLine(c, s, X0 + tp * 1.6 + dw, Y + tp * (1 + k * 1.14), W0 - tp * 1.6 - dw, tp, 560)); Y += H; done++; } c.globalAlpha = 1;
  if (done < all.length) { c.fillStyle = DIM; oneLine(c, T(`és további ${all.length - done} esemény`, `and ${all.length - done} more events`), X0, Y + tp, W0, tp * 0.95, 500); }
}
