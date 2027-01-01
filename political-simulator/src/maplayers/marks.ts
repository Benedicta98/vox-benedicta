/**
 * Eseményjelek: ugyanaz a jelkészlet és rajzoló szolgálja ki a földgömböt (feliratvászon) és a síktérképet. Csoportonként más alak és más ábra (a szín csak kiegészít),
 * a súly a méret, a kor az áttetszőség. A jel helye csak annyira pontos, mint a bejegyzésé: országnál, régiónál a terület közepe fölött áll, pontszerű helyet nem mutat.
 */
import { LOCAL, center } from '../local/data.ts';
import { GlobeCamera } from '../globe/camera.ts';
import { regionCenter, regionsOf, ring } from '../geo/topology.ts';
import { CITIES, GEO, type GeoRegion } from '../world/data.ts';
import { type MapCat, type MapEvent, type Place, placeKey } from '../world/mapfeed.ts';
import { labelPoint, unitPieces, unproject } from '../usa/pack-geo.ts';
import { L } from '../i18n/ui.ts';

type P2 = [number, number];
export interface CatDef { hu: string; en: string; color: string; /** a jel alakja: sokszög egységnyi sugárral (üres: kör) */ shape: P2[]; /** ábra 24×24-es rácson */ d: string }
export const CAT_DEF: Record<MapCat, CatDef> = {
  disaster: { hu: 'Természeti katasztrófák', en: 'Natural disasters', color: '#f0766f', shape: [[0, -1.22], [1.18, 0.86], [-1.18, 0.86]], d: 'M13 7.500l-3.500 6h5l-3.500 6' },
  conflict: { hu: 'Viták, szankciók, háborúk', en: 'Disputes, sanctions, wars', color: '#f0813f', shape: [[0, -1.24], [1.24, 0], [0, 1.24], [-1.24, 0]], d: 'M7.500 7.500l9 9M16.500 7.500l-9 9' },
  economy: { hu: 'Gazdasági válságok', en: 'Economic crises', color: '#e6a42a', shape: [[-0.95, -0.95], [0.95, -0.95], [0.95, 0.25], [0, 1.15], [-0.95, 0.25]], d: 'M6 7l4 4 3-2.500 4.500 6M17.500 10.500v4h-4' },
  government: { hu: 'Választások, kormányváltások', en: 'Elections, changes of government', color: '#5aa2f2', shape: [[-0.95, -0.95], [0.95, -0.95], [0.95, 0.95], [-0.95, 0.95]], d: 'M6 17.500h12M6 9.500l6-3.500 6 3.500zM8.500 10v7M12 10v7M15.500 10v7' },
  reform: { hu: 'Intézményi változások', en: 'Institutional changes', color: '#a99bf5', shape: [[-0.55, -1], [0.55, -1], [1.14, 0], [0.55, 1], [-0.55, 1], [-1.14, 0]], d: 'M8.500 6h5l2.500 2.500V18H8.500zM10.500 11h3.500M10.500 14h3.500' },
  movement: { hu: 'Társadalmi mozgalmak', en: 'Social movements', color: '#ef6ca3', shape: [[-1.15, -0.9], [1.15, -0.9], [1.15, 0.6], [0.1, 0.6], [-0.45, 1.2], [-0.45, 0.6], [-1.15, 0.6]], d: 'M7 10.500v3h2l6 3V7.500l-6 3zM17.500 10.500v3' },
  infrastructure: { hu: 'Beruházások, fejlesztések', en: 'Investment, development', color: '#3cc257', shape: [[0, -1.2], [1.05, -0.35], [1.05, 0.95], [-1.05, 0.95], [-1.05, -0.35]], d: 'M7 17.500v-5h4v5M13 17.500V9h4v8.500M6 17.500h12' },
  cooperation: { hu: 'Nemzetközi együttműködés', en: 'International cooperation', color: '#2fc0a0', shape: [], d: 'M10 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M14 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7' },
};
export const catName = (c: MapCat): string => L(CAT_DEF[c].hu, CAT_DEF[c].en);
export const rgb = (s: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as [number, number, number];

// ---------- helyek ----------
/** Amerikai területek, amelyek a térképadatban külön országként szerepelnek, nem az Egyesült Államok régiójaként (Puerto Rico mindkettő). */
const TERR: Record<string, string> = { GU: 'GUM', MP: 'MNP', VI: 'VIR', AS: 'ASM' };
/** egy amerikai tagállam vagy terület régiói a térképadatban */
export const stateAreas = (st: string): GeoRegion[] => { const l = GEO.regions.filter((g) => g.id === 'US-' + st); return l.length ? l : TERR[st] ? regionsOf(TERR[st]) : []; };
/** a terület országkódja a térképadatban, ha ott nem az Egyesült Államok régiója */
export const terrOf = (st: string): string | undefined => TERR[st];
let cam: GlobeCamera | null = null; const memo = new Map<string, P2 | null>();
const biggest = (l: GeoRegion[]): P2 | null => { let b: P2 | null = null, A = -1; for (const g of l) { let s = 0; for (const p of g.a) for (let r = ring(p[0]), i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1]; if (Math.abs(s) > A) { A = Math.abs(s); b = regionCenter(g); } } return b; };
/** egy amerikai megye belső pontja földrajzi koordinátában */
const county = (i: number): P2 | null => { const p = unitPieces('cty', i); if (!p.length) return null; const [x, y] = labelPoint(p[0]); return Number.isFinite(x) ? unproject(x, y) : null; };
/** A hely ábrázolási pontja: terület esetén annak közepe (országnál a fővárosa, ha ismert, különben a feliratának helye). Két ország közti ügynél null: annak a jele az ív közepén áll. */
export function anchorOf(p: Place): P2 | null {
  const k = placeKey(p), m = memo.get(k); if (m !== undefined) return m; let o: P2 | null = null;
  if (p.k === 'country') { const q = CITIES.find((x) => x[0] === p.c && x[5]); if (q) o = [q[2], q[3]]; else { const f = (cam ??= new GlobeCamera()).frame(p.c); o = [f.lon, f.lat]; } }
  else if (p.k === 'region') o = biggest(GEO.regions.filter((g) => p.geo.includes(g.id)));
  else if (p.k === 'state') o = biggest(stateAreas(p.st));
  else if (p.k === 'town') { const c = p.key === 'bp' ? CITIES.find((x) => x[0] === 'HUN' && x[5]) : null; o = c ? [c[2], c[3]] : LOCAL.rows[+p.key] ? center(+p.key) : null; }
  else if (p.k === 'county') o = county(p.i);
  memo.set(k, o); return o;
}
/** a terület, amelyre a bejegyzés vonatkozik (régió, tagállam): halvány kitöltéssel jelenik meg, mert ezen belüli pontot a motor nem ismer */
export const areaOf = (p: Place): GeoRegion[] => (p.k === 'region' ? GEO.regions.filter((g) => p.geo.includes(g.id)) : p.k === 'state' ? stateAreas(p.st) : []);

// ---------- jelek ----------
export interface Mark { key: string; at: P2 | null; /** két ország közti ügy két végpontja */ arc?: [P2, P2]; items: MapEvent[]; /** 0…1: a legsúlyosabb esemény súlya és a legfrissebb kora az időszakhoz képest */ w: number; age: number }
/** fontosság a megjelenítési korlátnál: a súly, a korral legfeljebb harmadával csökkentve */
export const score = (e: MapEvent, day: number, days: number): number => e.w * (1 - 0.33 * Math.min(1, (day - e.day) / days));
/** A legfontosabb `cap` esemény; ebből legfeljebb `fine` lehet településé vagy tagállamé, mert ezek száma minden más csoportét meghaladja. */
export function topOf(l: MapEvent[], day: number, days: number, cap: number, fine: number): MapEvent[] { let t = fine; return [...l].sort((a, b) => score(b, day, days) - score(a, day, days)).filter((e) => (e.place.k !== 'town' && e.place.k !== 'state') || t-- > 0).slice(0, cap); }
/** az ország alatti helyek az országuk jelébe olvadnak */
const coarser = (p: Place): Place => (p.k === 'town' ? { k: 'country', c: 'HUN' } : p.k === 'region' ? { k: 'country', c: p.c } : p.k === 'state' ? { k: 'country', c: 'USA' } : p);
/** Események jelekbe rendezve, hely szerint; `shown`: hánynak van helye. `coarse`: országnál finomabb hely nélkül (messziről és a síktérképen). */
export function marksOf(top: MapEvent[], day: number, days: number, coarse = false): { marks: Mark[]; shown: number } {
  const M = new Map<string, Mark>(); let shown = 0;
  const add = (key: string, at: P2 | null, arc: [P2, P2] | undefined, e: MapEvent): void => { let m = M.get(key); if (!m) M.set(key, (m = { key, at, ...(arc ? { arc } : {}), items: [], w: 0, age: 1 })); m.items.push(e); m.w = Math.max(m.w, e.w); m.age = Math.min(m.age, Math.max(0, (day - e.day) / days)); };
  /* a főváros körzetében az ország, a fővárosi régió és a kerületek jele egybeesne: ezek egy jelbe kerülnek */
  const cc = (p: Place): string => placeKey(coarser(p)), owner = new Map<string, string>(), near = (p: Place, a: P2): string => { for (const [k, m] of M) if (m.at && owner.get(k) === cc(p) && Math.hypot(m.at[0] - a[0], m.at[1] - a[1]) < 0.12) return k; const k = placeKey(p); owner.set(k, cc(p)); return k; };
  for (const e of top) {
    const p = coarse ? coarser(e.place) : e.place; if (p.k === 'pair') { const a = anchorOf({ k: 'country', c: p.a }), b = anchorOf({ k: 'country', c: p.b }); if (a && b) { add(placeKey(p), null, [a, b], e); shown++; } continue; }
    const ps: Place[] = p.k === 'group' ? p.c.map((c) => ({ k: 'country' as const, c })) : [p]; let ok = false; for (const q of ps) { const a = anchorOf(q); if (a) { add(near(q, a), a, undefined, e); ok = true; } } if (ok) shown++;
  }
  for (const m of M.values()) m.items.sort((a, b) => b.day - a.day || b.w - a.w);
  return { marks: [...M.values()].sort((a, b) => b.w - a.w), shown };
}
/** egy jel csoportjai, a legsúlyosabb elöl (legfeljebb három ábra látszik) */
export const catsOf = (m: Mark): MapCat[] => [...new Set([...m.items].sort((a, b) => b.w - a.w).map((e) => e.cat))];

export interface Hit { x: number; y: number; w: number; h: number; mark: Mark }
const GLYPH = new Map<MapCat, Path2D>();
/** egy jel kirajzolása adott középponttal és sugárral */
export function badge(c: CanvasRenderingContext2D, cat: MapCat, x: number, y: number, r: number, full = true, on = false): void {
  const D = CAT_DEF[cat]; c.beginPath(); if (D.shape.length) { D.shape.forEach(([a, b], i) => (i ? c.lineTo(x + a * r, y + b * r) : c.moveTo(x + a * r, y + b * r))); c.closePath(); } else c.arc(x, y, r * 1.05, 0, 7);
  c.lineJoin = 'round'; c.fillStyle = full ? (on ? '#f4f6fa' : 'rgba(9,12,18,.93)') : D.color; c.strokeStyle = D.color; c.lineWidth = r * (full ? 0.2 : 0.1); c.fill(); c.stroke(); if (!full) return;
  let p = GLYPH.get(cat); if (!p) GLYPH.set(cat, (p = new Path2D(D.d))); const k = (r * (cat === 'disaster' ? 0.96 : 1.12)) / 12; c.save(); c.translate(x - 12 * k, y + (cat === 'disaster' ? 0.2 * r : cat === 'movement' ? -0.14 * r : cat === 'economy' ? -0.14 * r : 0) - 12 * k); c.scale(k, k); c.strokeStyle = on ? '#0b0f16' : '#f4f6fa'; c.lineWidth = 1.9; c.lineCap = 'round'; c.stroke(p); c.restore();
}
/** a szigetelt (vászontól független) alak SVG-úttal, a jelmagyarázathoz */
export const shapePath = (cat: MapCat): string => { const s = CAT_DEF[cat].shape; return s.length ? 'M' + s.map(([a, b]) => `${(12 + a * 9).toFixed(1)} ${(12 + b * 9).toFixed(1)}`).join('L') + 'z' : 'M21.500 12a9.500 9.500 0 1 1-19 0 9.500 9.500 0 0 1 19 0z'; };

export interface DrawOpts { /** képpontarány */ px: number; /** a jelek alapmérete (1: asztali) */ size: number; /** a jel a helye fölött áll ennyi képponttal */ rise: number; /** kiemelt jel kulcsa (rámutatás, nyitott kártya) */ on?: string | null; /** ív közepének helye a képen */ mid?: (m: Mark) => [number, number, boolean] }
/** A jelek kirajzolása; a visszaadott téglalapok (képpontban) a rámutatáshoz valók. Ahol két jel fedné egymást, a kisebb súlyú ábra nélküli kis jellé húzódik össze. */
export function drawMarks(c: CanvasRenderingContext2D, marks: Mark[], at: (p: P2) => [number, number, boolean], o: DrawOpts): Hit[] {
  const { px } = o, used: Hit[] = [], big: [Mark, MapCat[], number, number, number, number][] = [], small: [Mark, number, number, number][] = [], k = o.size * px;
  const free = (x: number, y: number, w: number, h: number): boolean => !used.some((u) => Math.abs(u.x - x) < (u.w + w) / 2 && Math.abs(u.y - y) < (u.h + h) / 2);
  const order = o.on ? [...marks].sort((a, b) => (b.key === o.on ? 1 : 0) - (a.key === o.on ? 1 : 0)) : marks;
  for (const m of order) {
    const [x, gy, ok] = m.arc ? o.mid?.(m) ?? [0, 0, false] : at(m.at!); if (!ok) continue; const cats = catsOf(m).slice(0, 3), r = (8.6 + 4.4 * m.w) * k, y = m.arc ? gy : gy - o.rise * px - r * 0.6, n = m.items.length, W = r * 2.5 * cats.length + (n > cats.length ? 11 * k : 0), H = r * 2.5;
    if (free(x, y, W, H)) { used.push({ x, y, w: W, h: H, mark: m }); big.push([m, cats, x, y, r, gy]); } else { used.push({ x, y: m.arc ? gy : gy - 2 * px, w: 9 * k, h: 9 * k, mark: m }); small.push([m, x, m.arc ? gy : gy - 2 * px, 3.6 * k]); }
  }
  for (const [m, x, y, r] of small) { c.globalAlpha = 1 - 0.38 * m.age; badge(c, catsOf(m)[0], x, y, r, false); }
  for (const [m, cats, x, y, r, gy] of big.reverse()) {
    const on = m.key === o.on, W = r * 2.5 * (cats.length - 1), n = m.items.length; c.globalAlpha = on ? 1 : 1 - 0.38 * m.age;
    if (!m.arc && o.rise) { c.strokeStyle = 'rgba(244,246,250,.75)'; c.lineWidth = 1.1 * px; c.beginPath(); c.moveTo(x, gy); c.lineTo(x, y + r); c.stroke(); }
    cats.forEach((q, i) => badge(c, q, x - W / 2 + i * r * 2.5, y, r, true, on));
    if (n > cats.length) { const s = `${n}`; c.font = `680 ${10.5 * k}px Archivo, sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(8,8,9,.9)'; c.lineWidth = 3 * px; c.strokeText(s, x + W / 2 + r * 1.25, y - r * 0.55); c.fillStyle = '#fff'; c.fillText(s, x + W / 2 + r * 1.25, y - r * 0.55); }
  }
  c.globalAlpha = 1; return used;
}
/** a legközelebbi jel egy képpont körül; `pad`: a tapintási ráhagyás */
export function hitAt(l: Hit[], x: number, y: number, pad: number): Mark | null { let b: Mark | null = null, D = Infinity; for (const h of l) { const dx = Math.max(0, Math.abs(h.x - x) - h.w / 2), dy = Math.max(0, Math.abs(h.y - y) - h.h / 2), d = Math.hypot(dx, dy); if (d <= pad && d < D) { D = d; b = h.mark; } } return b; }
