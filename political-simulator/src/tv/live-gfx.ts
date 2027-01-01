/**
 * A választási műsor ábrái az eredménybemutatóból (src/politics/reveal.ts). Az átmenet közben látszó állások is valódi lépések:
 * az ábra az előző mondat állásától a mostaniig egységenként nyitja meg a végleges eredményeket.
 */
import { still } from '../app/motion.ts';
import { num, pct } from '../i18n/hungarian.ts';
import { L as T } from '../i18n/ui.ts';
import { revealAt, type Reveal, type RevState } from '../politics/reveal.ts';
import { residualId } from '../world/residual.ts';
import { basisOf, turnoutKnown } from '../world/election-src.ts';
import type { ElectionRecord, Nation } from '../world/types.ts';
import { electGeo, mosaic, type Mosaic } from './elect-geo.ts';
import { BG, type Ctx, DIM, F, INK, oneLine, wrap } from './gfx.ts';
import { closedText, openedText } from './reveal-text.ts';
import type { Gfx } from './rundown.ts';

export interface LiveInfo { n: Nation; /** a választási éjszaka állása: a bemutató, az előző és a mostani lépés */ v?: { R: Reveal; e: ElectionRecord; from: number; step: number } }
type Live = Required<LiveInfo>['v'];
const CLOSED = '#39383a', OPEN = 2.2;
/** a képen most látható lépés: az előző állástól a mostaniig halad, egész egységenként */
export const stepNow = (v: Live, t: number): number => (still() || t >= OPEN ? v.step : v.from + Math.floor((v.step - v.from) * Math.max(0, t / OPEN)));
const named = (e: ElectionRecord, p: string): [string, string] => e.names[p] ?? [p, '#888888'];
const simText = (e: ElectionRecord): string => ({ sim: T('szimulált eredmény', 'simulated result'), est: T('becsült kiinduló adat', 'estimated starting data'), doc: T('dokumentált eredmény', 'documented result') })[basisOf(e)];
export const openedOf = (R: Reveal, S: RevState): string => openedText(S.opened, R.units.length, R.family === 'regional');

/** Mandátum- és szavazatábra a megnyitott állásból. Az országos szavazatarány csak a megnyitása után kerül képernyőre. */
export function liveChart(mode: 'seats' | 'bars', v: Live, t: number, n?: Nation): Gfx {
  const ordered = (l: [string, number][]): [string, number][] => l.sort((a, b) => +residualId(n?.parties ?? [], a[0]) - +residualId(n?.parties ?? [], b[0]) || b[1] - a[1]); /* a gyűjtősor nem párt: mindig az utolsó sor */
  const { R, e } = v, S = revealAt(R, mode === 'bars' ? v.step : stepNow(v, t)), list = R.family === 'mixed' || R.family === 'regional';
  if (mode === 'bars' && S.national) return { k: 'bars', title: list ? T('Listás szavazatok, végeredmény', 'List votes, final result') : T('Országos szavazatarány, végeredmény', 'National vote share, final result'), rows: ordered(Object.entries(R.list).filter((x) => x[1] > 0.008)).slice(0, 6).map(([p, x]) => [...named(e, p), x]), unit: '%', note: `${turnoutKnown(e) ? `${T('részvétel', 'turnout')} ${pct(e.turnout)}` : T('részvétel: nincs adat', 'turnout: no data')} · ${simText(e)}` };
  const open = S.seatsOpen === R.total;
  return { k: 'seats', title: open ? T('Végleges mandátumok', 'Final seats') : T('Megnyitott mandátumok', 'Seats opened so far'), rows: ordered(Object.entries(S.seats)).map(([p, k]) => [...named(e, p), k]), total: R.total, maj: R.maj, note: `${open ? '' : `${num(S.seatsOpen)} / ${num(R.total)} ${T('hely', 'seats')}; ${openedOf(R, S)} · `}${simText(e)}` };
}

let layKey = '', lay: Mosaic | null = null; const paths = new Map<string, Path2D>();
function regionMosaic(n: Nation, R: Reveal, w: number, h: number, px: number): Mosaic {
  const key = `${R.id}|${Math.round(w)}|${Math.round(h)}`; if (key === layKey && lay) return lay;
  const by = new Map<string, string[]>(); for (const c of n.cons) (by.get(c.region) ?? by.set(c.region, []).get(c.region)!).push(c.id);
  layKey = key; return (lay = mosaic(n.regions.map((r) => ({ region: r.id, name: r.name, ids: by.get(r.id) ?? [] })), w, h, n.regions.length > 24 ? 0 : px * 1.35, px * 0.58));
}
/** Választókerületek: a megnyitottak a győztes színével, a többi semleges. Arányos rendszerben a térség legtöbb szavazatot kapott pártja színez. */
export function drawLiveMap(c: Ctx, x: number, y: number, w: number, h: number, v: Live, n: Nation, t: number, u0: number, tall: boolean, mn = 0): void {
  const u = Math.max(u0, mn * 1.35); /* kis képen a feliratok nem mehetnek az olvasható méret alá: inkább kevesebb sor fér ki */
  const { R, e } = v, k = stepNow(v, t), S = revealAt(R, k), reg = R.family === 'regional', col = new Map<string, string>(), fresh = new Set<string>();
  for (let i = 0; i < S.opened; i++) { const q = R.units[i], p = q.winner ?? (reg ? q.top : null); col.set(q.id, p ? named(e, p)[1] : '#6d6962'); if (i >= v.from) fresh.add(q.id); }
  const lw = tall ? 0 : Math.max(w * 0.28, Math.min(w * 0.4, u * 6.4)), mw = w - lw - (tall ? 0 : u), mh = tall ? h * 0.62 : h, g = electGeo(n), glow = still() ? 0 : Math.max(0, 1 - Math.max(0, t - OPEN) / 2.5);
  if (g.exact || reg) {
    const z = Math.min(mw / g.w, mh / g.h), X = x + (mw - g.w * z) / 2, Y = y + (mh - g.h * z) / 2;
    c.save(); c.translate(X, Y); c.scale(z, z);
    for (const s of g.shapes) {
      const key = `${n.id}|${n.cons.length}|${s.id}`; let p = paths.get(key); if (!p) { p = new Path2D(); for (const r of s.rings) { r.forEach(([a, b], i) => (i ? p!.lineTo(a, b) : p!.moveTo(a, b))); p.closePath(); } paths.set(key, p); }
      const f = s.units.map((id) => col.get(id)).find(Boolean); c.fillStyle = f ?? CLOSED; c.fill(p, 'evenodd'); c.lineWidth = 1.6 / z; c.strokeStyle = BG; c.stroke(p);
    }
    if (glow > 0) for (const s of g.shapes) if (s.units.some((id) => fresh.has(id))) { c.globalAlpha = glow; c.lineWidth = 2.6 / z; c.strokeStyle = INK; c.stroke(paths.get(`${n.id}|${n.cons.length}|${s.id}`)!); }
    c.restore();
  } else {
    const px = Math.max(9, u * 0.36), m = regionMosaic(n, R, mw, mh, px), gap = m.size > 9 ? 2 : 1;
    if (m.named) { c.fillStyle = DIM; c.font = F(px, 520); for (const b of m.blocks) { let s = b.name; while (s.length > 3 && c.measureText(s).width > b.w) s = s.replace(/…$/, '').slice(0, -1) + '…'; c.fillText(s, x + b.x, y + b.y + px); } }
    for (const q of m.tiles) { c.fillStyle = col.get(q.id) ?? CLOSED; c.fillRect(x + q.x, y + q.y, m.size - gap, m.size - gap); if (glow > 0 && fresh.has(q.id)) { c.globalAlpha = glow; c.lineWidth = 2; c.strokeStyle = INK; c.strokeRect(x + q.x, y + q.y, m.size - gap, m.size - gap); c.globalAlpha = 1; } }
  }
  const unitSeats: Record<string, number> = {}; if (reg) Object.assign(unitSeats, S.lead); else for (let i = 0; i < S.opened; i++) { const p = R.units[i].winner; if (p) unitSeats[p] = (unitSeats[p] ?? 0) + 1; }
  const lx = tall ? x : x + w - lw, ly = tall ? y + mh + u * 0.6 : y + u * 0.4, cw = tall ? w : lw, room = y + h - ly, left = R.units.length - S.opened, rh = Math.min(u * 1.35, room / 5), rows = Object.entries(unitSeats).sort((a, b) => b[1] - a[1]).slice(0, Math.max(2, Math.min(6, Math.floor((room - u * 1.4) / rh) - (left ? 1 : 0))));
  rows.forEach(([p, k2], i) => { const yy = ly + i * rh; c.fillStyle = named(e, p)[1]; c.fillRect(lx, yy, u * 0.5, u * 0.8); c.fillStyle = INK; oneLine(c, named(e, p)[0], lx + u * 0.8, yy + u * 0.63, cw - u * 2.1, u * 0.6); c.textAlign = 'right'; c.font = F(u * 0.85, 750); c.fillText(String(k2), lx + cw, yy + u * 0.7); c.textAlign = 'left'; });
  let yy = ly + rows.length * rh; if (left) { c.fillStyle = CLOSED; c.fillRect(lx, yy, u * 0.5, u * 0.8); c.fillStyle = DIM; oneLine(c, closedText(), lx + u * 0.8, yy + u * 0.63, cw - u * 2.1, u * 0.52, 480); c.textAlign = 'right'; c.font = F(u * 0.7, 600); c.fillText(String(left), lx + cw, yy + u * 0.67); c.textAlign = 'left'; yy += rh; }
  c.fillStyle = DIM; c.font = F(u * 0.5, 450); wrap(c, `${reg ? T('Térségek az ott legtöbb szavazatot kapott párt szerint; a helyeket nem térségenként osztják el.', 'Regions by the party with most votes there; seats are not allocated here.') + ' ' : ''}${openedOf(R, S)} · ${simText(e)}`, cw, Math.max(1, Math.min(6, Math.floor((y + h - yy - u * 0.1) / (u * 0.66))))).forEach((q, i) => oneLine(c, q, lx, yy + u * (0.5 + i * 0.66), cw, u * 0.5, 450));
}
