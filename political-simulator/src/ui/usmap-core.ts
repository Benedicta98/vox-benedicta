/**
 * Az amerikai többszintű térkép tiszta részei: nézetállapot és lefúrás, részletességi szintek (ívek egyszerűsítése a sokszögkeretekhez), pontkeresés, színezés és jelmagyarázat.
 * Nem használ DOM-ot, ezért Node alatt is fut és tesztelhető. Minden érték a view.ts rétegeiből jön, az alakzatok ívei a pack-geo.ts-ből (a data.ts-en át).
 *
 * Elv: a színek adatjelek. A pártok színe a párt saját színe, felületenként (sötét, világos) olvasható világosságra igazítva; a párt neve mindig mellette áll. Ahol a szín önmagában
 * nem különböztetne meg két kategóriát (kisebb pártok, a semleges állapotok), csíkozás vagy pontozás is jelzi. Semleges mennyiségek (népesség, jövedelem) színe nem lehet pártszín.
 */
import type { World } from '../world/types.ts';
import { num, pct } from '../i18n/hungarian.ts';
import { arcs, outline } from '../usa/data.ts';
import { homeCounty, layerKeys, mapShapes, metrics, partyTag, unitRef, unitsAt, type Layer, type Lv, type MapShapes, type PlacePoints, type ShapeLv, type VBasis } from '../usa/view.ts';

// ================================================================ nézetállapot
/** A kirajzolt egységek szintje. */
export type MapLv = 'st' | 'cty' | 'cd' | 'su' | 'sl' | 'pl';
/** `path`: a megnyitott egységek az országtól lefelé (`us`, tagállam, megye vagy körzet, település); `lv`: a kirajzolt egységek szintje; `nat`: az országos nézetben utoljára választott szint; `sel`: a kijelölt egység vagy üres. */
export interface MapState { path: string[]; lv: MapLv; nat: 'st' | 'cty' | 'cd'; sel: string; metric: string; party: string; year: number; dom: number }
export const START: Readonly<MapState> = { path: ['us'], lv: 'st', nat: 'st', sel: '', metric: 'winner', party: '', year: 0, dom: 0 };
export const LEVEL_NAMES: Readonly<Record<MapLv, string>> = { st: 'Tagállamok', cty: 'Megyék', cd: 'Kongresszusi körzetek', su: 'Felsőházi körzetek', sl: 'Alsóházi körzetek', pl: 'Települések' };
export const LEVEL_SHORT: Readonly<Record<MapLv, string>> = { st: 'Tagállam', cty: 'Megye', cd: 'Kongresszusi', su: 'Felsőházi', sl: 'Alsóházi', pl: 'Település' };
/** A megnyitott tagállam sorszáma; −1 az országos nézetben. */
export const stateOf = (s: MapState): number => (s.path.length > 1 ? Number(s.path[1].slice(3)) : -1);
/** A megnyitott legmélyebb egység. */
export const focusOf = (s: MapState): string => s.path[s.path.length - 1];
/** A megnyitott megye vagy körzet; üres, ha a nézet nincs ilyen mélyen. */
export const areaOf = (s: MapState): string => s.path[2] ?? '';
/** A választható szintek: az országban tagállam, megye és kongresszusi körzet; egy tagállamban csak azok, amelyekből van legalább egy (Nebraskának nincs alsóháza, a területeknek nincs szavazati jogú körzetük). */
export function levelsAt(w: World, s: MapState): MapLv[] {
  const st = stateOf(s); if (st < 0) return ['st', 'cty', 'cd'];
  return [...(['cty', 'cd', 'su', 'sl'] as const).filter((lv) => mapShapes(w, lv, st).keys.length > 0), 'pl'];
}
/** A mutató megtartása szintváltáskor, ha az új szinten is van ilyen; különben a mindenhol elérhető legutóbbi győztes. */
const metricAt = (lv: MapLv, k: string): string => (metrics(lv).some((m) => m.k === k) ? k : 'winner');
const at = (s: MapState, o: Partial<MapState>): MapState => { const n = { ...s, ...o }; n.metric = metricAt(n.lv, n.metric); return n; };
export function setLevel(w: World, s: MapState, lv: MapLv): MapState {
  if (!levelsAt(w, s).includes(lv)) return s; const nat = s.path.length < 2 ? (lv as MapState['nat']) : s.nat;
  return at(s, { lv, nat, path: s.path.slice(0, 2), sel: s.sel && unitRef(w, s.sel)?.lv === lv ? s.sel : '' });
}
/** A megjeleníthető választási év: a kért, ha ezen a szinten van róla eredmény, különben a legutóbbi elérhető; 0, ha egy sincs. A választó, a réteg és a kijelölés kártyája is ezt használja. */
export function yearOn(Y: readonly { y: number; cty: boolean }[], lv: string, year: number): number { const L = Y.filter((y) => lv === 'st' || y.cty).map((y) => y.y); return L.includes(year) ? year : L.length ? Math.max(...L) : 0; }
/** Kicsinyítéskor bezárul-e a megnyitott egység: amikor a szülő egység illesztett nézete már majdnem elért (`up`), és a nézet a saját illesztésétől is érezhetően eltávolodott (`own`). */
export const closes = (k: number, own: number, up: number): boolean => k <= Math.min(up * 1.15, own * 0.8);
export function setMetric(s: MapState, metric: string, o: { party?: string; year?: number; dom?: number } = {}): MapState { return at(s, { ...o, metric }); }
/** Egy egység megnyitása: tagállam → a megyéi vagy az előzőleg nézett körzetszint; megye, körzet → a települései; település. Ismeretlen kulcsra az állapot változatlan. */
export function drill(w: World, s: MapState, key: string): MapState {
  const u = unitRef(w, key); if (!u) return s;
  if (u.lv === 'us') return at(s, { path: ['us'], lv: s.nat, sel: '' });
  if (u.lv === 'sd') return s;
  const st = 'st:' + u.st;
  if (u.lv === 'st') { const n = at(s, { path: ['us', st], sel: '' }), L = levelsAt(w, n), want: MapLv = s.lv === 'st' ? 'cty' : s.lv; return at(n, { lv: L.includes(want) ? want : L[0] }); }
  if (u.lv === 'pl') {
    // a települést a megnyitott megye vagy körzet alatt hagyja, ha onnan nyílik; különben a táblázat szerinti megyéje alá kerül
    if (s.path.length > 2 && s.path[1] === st && s.sel === key) return at(s, { path: [...s.path.slice(0, 3), key], sel: '' });
    const c = homeCounty(w, key); return at(s, { path: ['us', st, ...(c ? [c] : []), key], lv: s.path[1] === st && s.lv !== 'st' && s.lv !== 'pl' ? s.lv : 'cty', sel: '' });
  }
  return at(s, { path: ['us', st, key], lv: u.lv, sel: '' });
}
/** Egy szinttel följebb; a bezárt egység marad kijelölve, hogy a helye látszódjon. */
export function up(s: MapState): MapState {
  if (s.path.length < 2) return s.sel ? { ...s, sel: '' } : s; const last = focusOf(s), path = s.path.slice(0, -1);
  if (path.length > 1) return at(s, { path, sel: last }); return at(s, { path, lv: s.nat, sel: s.nat === 'st' ? last : '' });
}
/** Kijelölés listából, hivatkozásból vagy keresésből: ha az egység a mostani nézetben látszik, a nézet marad; különben megnyílik a tagállama és a szintje. */
export function select(w: World, s: MapState, key: string): MapState {
  if (!key) return { ...s, sel: '' }; const u = unitRef(w, key); if (!u) return s; if (u.lv === 'us') return drill(w, s, 'us');
  if (u.lv === 'st') return s.path.length < 2 && s.lv === 'st' ? { ...s, sel: key } : at(s, { path: ['us'], lv: 'st', nat: 'st', sel: key });
  if (u.lv === 'sd') return s; const st = 'st:' + u.st;
  if (s.path.length < 2 && s.lv === u.lv) return { ...s, sel: key };
  if (u.lv === 'pl') return s.path[1] === st ? { ...s, path: s.path.slice(0, 3), sel: key } : at(s, { path: ['us', st], lv: 'pl', sel: key });
  return at(s, { path: s.path[1] === st && s.lv === u.lv ? s.path.slice(0, 2) : ['us', st], lv: u.lv, sel: key });
}
/** Betöltés vagy körzetújraosztás után: a már nem létező egységek és szintek kikerülnek az állapotból. */
export function settle(w: World, s: MapState): MapState {
  let k = s.path.findIndex((x) => !unitRef(w, x)); if (k < 0) k = s.path.length; const sel = s.sel && unitRef(w, s.sel) ? s.sel : ''; const n = { ...s, path: k ? s.path.slice(0, k) : ['us'], sel }; if (n.path.length < 2 && s.path.length > 1) n.lv = s.nat;
  const L = levelsAt(w, n), lv = L.includes(n.lv) ? n.lv : L[0]; if (k === s.path.length && sel === s.sel && lv === s.lv) return s; return at(n, { lv });
}

// ================================================================ részletesség és sokszögkeretek
/** Egy képkockán rajzolható legtöbb egység és gyűrűpont (decisions.md C5). */
export const BUDGET = { narrow: { polys: 3500, points: 60000 }, wide: { polys: 6000, points: 120000 } } as const;
/** Az országos megye- és körzetréteg ettől a nagyítástól (képpont/vászon-km) látszik; alatta a tagállamok. */
export const NATIONAL_MIN_K = 0.1;
/** Az egyszerűsítés tűrései vászon-km-ben, a legfinomabbtól. A 0 az adatcsomag eredeti vonala. */
const TOLS = [0, 0.3, 0.6, 1, 1.5, 2, 3];
/** Egy pontsor egyszerűsítése Douglas–Peucker-módszerrel; a végpontok maradnak, zárt ívből legalább három pont. */
export function simplify(a: ArrayLike<number>, tol: number): Float64Array {
  const n = a.length / 2; if (n < 3 || tol <= 0) return Float64Array.from(a);
  const keep = new Uint8Array(n), S = [0, n - 1], closed = a[0] === a[2 * n - 2] && a[1] === a[2 * n - 1]; let c = 2, first = closed; keep[0] = keep[n - 1] = 1;
  while (S.length) {
    const j = S.pop()!, i = S.pop()!, x = a[2 * i], y = a[2 * i + 1], dx = a[2 * j] - x, dy = a[2 * j + 1] - y, L = dx * dx + dy * dy; let b = 0, q = -1;
    for (let k = i + 1; k < j; k++) { const px = a[2 * k] - x, py = a[2 * k + 1] - y, u = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0, ex = px - u * dx, ey = py - u * dy, d = ex * ex + ey * ey; if (d > b) { b = d; q = k; } }
    if (q > 0 && (first || b > tol * tol || (closed && c < 4))) { keep[q] = 1; c++; S.push(i, q, q, j); } first = false;
  }
  const o = new Float64Array(2 * c); let w = 0; for (let k = 0; k < n; k++) if (keep[k]) { o[w++] = a[2 * k]; o[w++] = a[2 * k + 1]; } return o;
}
const ARCS = new Map<number, Map<number, Float64Array>>();
/** Egy ív az adott tűréssel; a két szomszéd ugyanazt az ívet kapja, ezért nem keletkezik rés. */
function arcAt(id: number, tol: number): Float64Array { if (!tol) return arcs()[id]; let m = ARCS.get(tol); if (!m) ARCS.set(tol, (m = new Map())); let a = m.get(id); if (!a) m.set(id, (a = simplify(arcs()[id], tol))); return a; }
const RINGS = new WeakMap<MapShapes, number[][][]>();
/** Az egységek határgyűrűi ívazonosítókkal; alakzatonként egyszer számolódik. */
export function ringsOf(S: MapShapes): number[][][] { let r = RINGS.get(S); if (!r) RINGS.set(S, (r = S.pieces.map((p) => outline(p)))); return r; }
/** Egy rajzolásra kész réteg: egységenként a gyűrűk pontsorai, a befoglaló téglalapok, a belső és külső határívek egyszer, és a méretek. */
export interface Geometry { tol: number; rings: Float64Array[][]; box: Float64Array; lines: Float64Array[]; polys: number; points: number }
const GEOMS = new WeakMap<MapShapes, Map<number, Geometry>>();
export function geometry(S: MapShapes, tol: number): Geometry {
  let m = GEOMS.get(S); if (!m) GEOMS.set(S, (m = new Map())); const hit = m.get(tol); if (hit) return hit;
  const R = ringsOf(S), box = new Float64Array(R.length * 4).fill(NaN), used = new Set<number>(), lines: Float64Array[] = []; let points = 0, polys = 0;
  const rings = R.map((rs, u) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const out = rs.map((ids) => {
      // két ívből álló gyűrű (egyetlen szomszédba ékelt város) túl durva tűréssel vonallá esne össze: ott az eredeti vonal marad
      let t = tol, n = 0; for (const id of ids) n += arcAt(id < 0 ? ~id : id, t).length / 2 - 1; if (n < 3) { t = 0; n = 0; for (const id of ids) n += arcAt(id < 0 ? ~id : id, 0).length / 2 - 1; }
      const p = new Float64Array(2 * n); let k = 0;
      for (const id of ids) { const g = id < 0 ? ~id : id, a = arcAt(g, t), l = a.length / 2; if (!used.has(g)) { used.add(g); lines.push(a); } for (let q = 0; q < l - 1; q++) { const i = id < 0 ? l - 1 - q : q, x = a[2 * i], y = a[2 * i + 1]; p[k++] = x; p[k++] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      points += n; return p;
    });
    if (out.length) { polys++; box.set([x0, y0, x1, y1], u * 4); } return out;
  });
  const g: Geometry = { tol, rings, box, lines, polys, points }; m.set(tol, g); return g;
}
/** A legfinomabb részletesség, amely belefér a keretbe (`from`: a legkisebb megengedett tűrés); `null`, ha semmilyen egyszerűsítéssel nem fér bele: ilyenkor a réteg nem rajzolható, csak egy megnyitott tagállamban. */
export function detail(S: MapShapes, lim: { polys: number; points: number }, from = 0): Geometry | null {
  if (S.keys.length > lim.polys) return null; for (const t of TOLS) { if (t < from) continue; const g = geometry(S, t); if (g.points <= lim.points) return g; } return null;
}
/** Egy országos réteg és a fölé rajzolt tagállamhatárok közös részletessége: a kettő együtt fér a keretbe; `null`, ha a legdurvább egyszerűsítéssel sem. */
export function national(S: MapShapes, states: MapShapes, lim: { polys: number; points: number }, from: number): { g: Geometry; st: Geometry } | null {
  for (const t of TOLS) { if (t < from) continue; const st = geometry(states, t), g = detail(S, { polys: lim.polys - st.polys, points: lim.points - st.points }, t); if (g) return { g, st }; } return null;
}
/** A legkisebb tűrés, amely a nagyításnál még fél képpontnál kisebb eltérést ad. */
export const tolFor = (k: number): number => { let t = 0; for (const x of TOLS) if (x * k <= 0.5) t = x; return t; };

// ================================================================ pontkeresés
/** Az egység sorszáma egy darab alatt; −1, ha a darabnak itt nincs egysége. */
export const unitAtPiece = (S: MapShapes, piece: number): number => (piece < 0 ? -1 : S.at[piece] ?? -1);
/** A darab tagállamának kulcsa. */
export const stateAtPiece = (w: World, piece: number): string => (piece < 0 ? '' : unitsAt(w, piece).st ?? '');
/** A legközelebbi településpont az `r` km-es körben (a `skip` pontok nélkül); −1, ha nincs. */
export function nearest(P: PlacePoints, x: number, y: number, r: number, ok: (i: number) => boolean): number { let b = r * r, q = -1; for (let i = 0; i < P.x.length; i++) { const dx = P.x[i] - x, dy = P.y[i] - y, d = dx * dx + dy * dy; if (d < b && ok(i)) { b = d; q = i; } } return q; }
/** A szomszéd a megadott irányban (−1…1 lépések) egy pontlistában: a legkisebb, az irányra merőlegesen büntetett távolság. */
export function neighbour(xy: ArrayLike<number>, from: number, dx: number, dy: number): number { let b = Infinity, q = -1; for (let i = 0; i < xy.length / 2; i++) { if (i === from) continue; const x = xy[2 * i] - xy[2 * from], y = xy[2 * i + 1] - xy[2 * from + 1], a = x * dx + y * dy; if (!(a > 0)) continue; const c = Math.abs(x * dy - y * dx), d = a + 2.2 * c; if (c <= a * 1.6 && d < b) { b = d; q = i; } } return q; }

// ================================================================ színek
export type Theme = 'dark' | 'light';
/** Kitöltés: szín és minta (`flat` teli, `stripe` és `mirror` ferde csíkozás, `dots` pontozás, `void` ritka, vékony rácsozás: hiányzó adat). */
export interface Fill { c: string; pat: 'flat' | 'stripe' | 'mirror' | 'dots' | 'void' }
export interface MapColors { stage: string; land: string; none: string; line: string; border: string; text: string; halo: string; sel: string; frame: string; dot: string; grey: string; weak: string }
export const COLORS: Readonly<Record<Theme, MapColors>> = {
  dark: { stage: '#07090d', land: '#171c25', none: '#5a6476', line: '#07090d', border: '#c9d1dd', text: '#f2f5f9', halo: '#07090d', sel: '#ffffff', frame: '#394354', dot: '#eef1f6', grey: '#868c97', weak: '#4b5464' },
  light: { stage: '#dfe4ea', land: '#eef1f5', none: '#98a2b1', line: '#f7f9fb', border: '#2c3542', text: '#141a23', halo: '#f7f9fb', sel: '#0b0f15', frame: '#aab3c0', dot: '#121821', grey: '#7b828d', weak: '#a9b1bd' },
};
type Lch = [number, number, number];
const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), gam = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
export function toLch(hex: string): Lch {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}
/** OKLCH → hex; a képernyőn nem ábrázolható telítettség csökken, a világosság és az árnyalat marad. */
export function fromLch([L, C, H]: Lch): string {
  for (let c = C; ; c -= 0.004) {
    const a = Math.max(0, c) * Math.cos(H), b = Math.max(0, c) * Math.sin(H), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const v = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c <= 0 || v.every((x) => x >= -0.0005 && x <= 1.0005)) return '#' + v.map((x) => Math.round(255 * gam(Math.max(0, Math.min(1, x)))).toString(16).padStart(2, '0')).join('');
  }
}
/** Színtévesztő-biztos csere: a zöld pártszín kékeszöld, mert a vörös párttól vörös-zöld színtévesztéssel nem válna el (palettaellenőrző: ΔE 4,3 helyett 11,4). A párt neve mindig mellette áll. */
export const SAFE: Readonly<Record<string, string>> = { '#3f9b4f': '#1f9e8f' };
const PARTY = new Map<string, string>();
/** Egy párt színe a térképen: az árnyalat a párté, a világosság a felület olvasható sávjába igazítva. `step` 0: teljes; 1: halványabb (szűk győzelem). */
export function partyColor(col: string, th: Theme, step: 0 | 1 = 0): string {
  const k = `${col}${th}${step}`; let v = PARTY.get(k); if (v) return v; const [L, C, H] = toLch(SAFE[col] ?? col), base = th === 'dark' ? Math.max(0.55, Math.min(0.68, L)) : Math.max(0.46, Math.min(0.62, L));
  v = fromLch(step ? (th === 'dark' ? [Math.max(0.425, base - 0.14), C * 0.6, H] : [Math.min(0.69, base + 0.16), C * 0.6, H]) : [base, Math.max(C, 0.11), H]); PARTY.set(k, v); return v;
}
/** Áramlatok lépcsői egy párton belül: az árnyalat a párté, a világosság az áramlat állandó sorszámához (view.ts: `currentIndex`) kötött, ezért egy áramlat színe minden térképszinten, napon és az ülésrendben ugyanaz. Az ötödik áramlattól csíkozás különböztet meg. */
const CUR_L: Readonly<Record<Theme, readonly number[]>> = { dark: [0.5, 0.62, 0.74, 0.86], light: [0.36, 0.47, 0.58, 0.69] };
export function currentFill(col: string, th: Theme, i: number): Fill { const [, C, H] = toLch(SAFE[col] ?? col), n = Math.max(0, i); return { c: fromLch([CUR_L[th][n % 4], Math.max(0.09, C * 0.85), H]), pat: n > 3 ? 'stripe' : 'flat' }; }
/** Egyetlen árnyalat lépcsői: sötét felületen a több világosabb, világos felületen a több sötétebb. */
export function ramp(hue: number, chroma: number, n: number, th: Theme): string[] {
  const [a, b] = th === 'dark' ? [0.425, 0.86] : [0.69, 0.34]; return Array.from({ length: n }, (_, i) => { const t = n < 2 ? 0.6 : i / (n - 1); return fromLch([a + (b - a) * t, chroma * (0.72 + 0.56 * t * (1 - t) * 2), hue]); });
}
/** A semleges mennyiségek árnyalata (kékeszöld): egyik nagy pártéval sem téveszthető össze. */
const NEUTRAL_HUE = 3.18, NEUTRAL_CHROMA = 0.105;
/** Széttartó skála: `n` lépcső a `neg` párt felé, semleges közép, `n` lépcső a `pos` párt felé. */
export function diverging(neg: string, pos: string, th: Theme, n = 3): string[] {
  const arm = (col: string): string[] => { const [, C, H] = toLch(col); return Array.from({ length: n }, (_, i) => { const t = (i + 1) / n; return fromLch(th === 'dark' ? [0.36 + 0.29 * t, Math.max(C, 0.12) * (0.42 + 0.6 * t), H] : [0.81 - 0.36 * t, Math.max(C, 0.12) * (0.36 + 0.66 * t), H]); }); };
  return [...arm(neg).reverse(), th === 'dark' ? '#454c59' : '#bcc3cd', ...arm(pos)];
}

// ================================================================ értékek felirata
/** Az értékek állapotának rövid felirata a térképen, a jelmagyarázatban és a táblázatban. */
export const STATUS: Readonly<Record<VBasis, string>> = { doc: 'dokumentált', est: 'modellbecslés', asm: 'modellfeltevés', sim: 'szimuláció', none: 'nincs dokumentált adat' };
const BASES: readonly VBasis[] = ['none', 'doc', 'est', 'asm', 'sim'];
const signed = (x: number, d: number): string => (x > 0 ? '+' : '') + num(x, d);
/** Egy számérték a réteg mértékegységével; széttartó mutatónál a vezető párt nevével és előnyével. */
export function fmt(l: Pick<Layer, 'kind' | 'unit' | 'pos' | 'neg' | 'cats' | 'metric'>, v: number, dg = 1): string {
  if (!(v === v)) return STATUS.none; if (l.kind === 'cat') return l.cats?.[v]?.hu ?? STATUS.none;
  if (l.kind === 'div') { const p = Math.round(Math.abs(v) * 1000) / 10; return p < 0.05 ? 'kiegyenlített' : `${(v > 0 ? l.pos : l.neg)?.n ?? ''} +${num(p, 1)} pont`; }
  switch (l.unit) {
    case 'arány': return l.metric === 'growth' ? signed(v * 100, 1) + '%' : l.metric === 'income' ? num(v, 2) : pct(v, v === 0 ? 0 : dg);
    case 'fő': case 'hely': return `${num(v)} ${l.unit}`; case 'dollár': return `${num(v)} dollár`; case 'év': return `${num(v, 1)} év`; case 'pont': return `${num(v, 0)} pont`; case 'fő/km²': return `${num(v, v < 100 ? 1 : 0)} fő/km²`;
    case 'ezrelék/év': return `${signed(v, 1)} ezrelék/év`; default: return `${num(v, 2)}${l.unit ? ` (${l.unit})` : ''}`;
  }
}

// ================================================================ színezés
/** Egy sor a jelmagyarázatban: kitöltés, felirat, darabszám; `weak`: a szűk győzelem halványabb lépcsője ugyanahhoz a kategóriához. */
export interface LegendRow { f: Fill; hu: string; n: number; weak?: Fill }
/** `fills`: soronként a kitöltés, `rows`: a jelmagyarázat; `scale`: osztályozott skálánál igaz (a sorok sorrendje a skáláé). `b`: állapotonként a sorok száma. */
export interface Paint { l: Layer; keys: string[]; index: Map<string, number>; fills: Fill[]; rows: LegendRow[]; scale: boolean; tight: boolean; b: [VBasis, number][]; /** az arányok tizedesjegyei, amelyekkel a szomszédos osztályok felirata különbözik */ dg: number }
/** Szűk győzelem: 5 pontnál kisebb különbség (megjelenítési megállapodás, a széttartó skála középső osztályának határa). */
export const NARROW = 0.05;
const flat = (c: string): Fill => ({ c, pat: 'flat' });
/** A hiányzó adat jele: minta, nem szín, így egyetlen osztály árnyalatával sem téveszthető össze. */
export const voidFill = (th: Theme): Fill => ({ c: COLORS[th].none, pat: 'void' });
/** A pártkategóriák két nagy tömbje teli színt kap, minden más párt csíkozást: a kisebb pártok színe közel eshet a nagyokéhoz. */
function catFills(w: World, l: Layer, big: readonly string[], th: Theme): { f: Fill[]; weak: (Fill | undefined)[] } {
  const P = COLORS[th], cats = l.cats ?? [], weak: (Fill | undefined)[] = [];
  if (cats.length && cats.every((c) => /^\d{4}$/.test(c.k))) { const r = ramp(NEUTRAL_HUE, NEUTRAL_CHROMA, cats.length, th); return { f: cats.map((_, i) => flat(r[i])), weak }; }
  if (l.metric === 'current') return { f: cats.map((c) => (c.i === undefined ? { c: P.weak, pat: 'dots' } : currentFill(partyTag(w.us!, c.k.split('/')[0]).col, th, c.i))), weak };
  const f = cats.map((c, i): Fill => {
    switch (c.k) { case '': return flat(P.grey); case '~': return { c: P.grey, pat: 'mirror' }; case '-': return { c: P.grey, pat: 'stripe' }; case '!': return { c: P.weak, pat: 'dots' }; case 'div': case 'mix': return flat(P.grey); default: }
    const c0 = partyColor(c.col ?? '#8a8f98', th), main = big.includes(c.k); if (l.m && main) weak[i] = flat(partyColor(c.col ?? '#8a8f98', th, 1)); return { c: c0, pat: main ? 'flat' : 'stripe' };
  });
  return { f, weak };
}
/** Az ötödölő osztályhatárok két értékes jegyre kerekítve, hogy a jelmagyarázat olvasható legyen; az egységek besorolása és a darabszámok is ezekhez igazodnak. Ahol a kerekítés két határt összevonna vagy a legkisebb érték alá vinné, az eredeti marad. */
function rounded(l: Layer): number[] {
  const c = l.cuts ?? [], r = c.map((x) => { if (!x) return x; const e = 10 ** (Math.floor(Math.log10(Math.abs(x))) - 1); return Math.round(x / e) * e; }); return r.every((x, i) => (i ? x > r[i - 1] : x > (l.lo ?? -Infinity))) && (l.hi === undefined || !r.length || r[r.length - 1] <= l.hi) ? r : c;
}
/** Rövid számalak a jelmagyarázathoz. */
const brief = (l: Layer, v: number, dg: number): string => (l.unit === 'fő' && v >= 1e6 ? `${num(v / 1e6, v < 1e7 ? 1 : 0)} millió fő` : fmt(l, v, dg));
/** Az osztályhatárok és a tizedesjegyek úgy, hogy minden határ felirata más legyen, és egyik se olvasódjon nullának; ami három tizedessel sem válik el, az egy osztály. */
function readable(l: Layer, cuts: readonly number[]): { cuts: number[]; dg: number } {
  const all = cuts.filter((c) => c !== 0 || l.lo !== 0), ok = (d: number): boolean => { const t = all.map((c) => brief(l, c, d)); return new Set(t).size === t.length && !all.some((c, i) => c !== 0 && !/[1-9]/.test(t[i])); };
  let dg = 1; while (dg < 3 && l.unit === 'arány' && !ok(dg)) dg++; const seen = new Set<string>(); return { dg, cuts: all.filter((c) => { const t = brief(l, c, dg); if (seen.has(t) || (c !== 0 && l.unit === 'arány' && !/[1-9]/.test(t))) return false; seen.add(t); return true; }) };
}
/** Egy réteg színezése. `big`: a két nagy tömb pártja; `hue`: a `support` rétegnél a párt színe. A `keys` sorrendje a rétegé. */
export function paint(w: World, l: Layer, th: Theme, big: readonly string[], hue?: string): Paint {
  const P = COLORS[th], keys = layerKeys(w, l), index = new Map(keys.map((k, i) => [k, i])), none = voidFill(th), fills: Fill[] = [], rows: LegendRow[] = [], n = [0, 0, 0, 0, 0]; let tight = false, dg = 1; for (const b of l.bs) n[b]++;
  if (l.kind === 'cat') {
    const { f, weak } = catFills(w, l, big, th); l.v.forEach((v, k) => { if (!(v === v)) { fills.push(none); return; } const q = weak[v]; if (q && l.m![k] < NARROW) { fills.push(q); tight = true; } else fills.push(f[v]); });
    const cats = l.cats ?? [], ord = [...cats.keys()].filter((i) => cats[i].n > 0); if (!cats.every((c) => /^\d{4}$/.test(c.k))) ord.sort((a, b) => cats[b].n - cats[a].n || a - b); for (const i of ord) rows.push({ f: f[i], hu: cats[i].hu, n: cats[i].n, ...(tight && weak[i] ? { weak: weak[i] } : {}) });
  } else {
    const rd = l.kind === 'seq' ? readable(l, rounded(l)) : null, cuts = rd?.cuts ?? l.cuts ?? [], c = l.kind === 'div' ? diverging(l.neg?.col ?? '#8a8f98', l.pos?.col ?? '#8a8f98', th, cuts.length / 2) : ramp(hue ? toLch(SAFE[hue] ?? hue)[2] : NEUTRAL_HUE, hue ? Math.max(0.12, toLch(SAFE[hue] ?? hue)[1] * 0.85) : NEUTRAL_CHROMA, cuts.length + 1, th), F = c.map(flat), N = new Array<number>(c.length).fill(0), zero: Fill = { c: P.weak, pat: 'dots' }; let nz = 0; dg = rd?.dg ?? 1;
    l.v.forEach((v) => { if (!(v === v)) { fills.push(none); return; } if (l.zero && v === 0) { nz++; fills.push(zero); return; } let q = 0; while (q < cuts.length && v >= cuts[q]) q++; N[q]++; fills.push(F[q]); });
    const lab = (i: number): string => {
      if (l.kind === 'div') { const m = cuts.length / 2; if (i === m) return `${num(cuts[m] * 100)} pontnál kisebb különbség`; const s = i > m ? l.pos : l.neg, a = i > m ? cuts[i - 1] : -cuts[i], b = i > m ? cuts[i] : i ? -cuts[i - 1] : undefined; return `${s?.n ?? ''} +${b === undefined ? `${num(a * 100)} pont fölött` : `${num(a * 100)}–${num(b * 100)} pont`}`; }
      if (!cuts.length) return l.lo === undefined ? '' : fmt(l, l.lo, dg) + (l.hi !== l.lo ? ` – ${fmt(l, l.hi!, dg)}` : ''); return i === 0 ? `${brief(l, cuts[0], dg)} alatt` : i === cuts.length ? `legalább ${brief(l, cuts[i - 1], dg)}` : `${brief(l, cuts[i - 1], dg)} – ${brief(l, cuts[i], dg)}`;
    };
    // széttartó skálánál a két vég üres osztályai kimaradnak, a közbülső üres osztály látszik
    let i0 = 0, i1 = c.length - 1; if (l.kind === 'div') { while (i0 < i1 && !N[i0]) i0++; while (i1 > i0 && !N[i1]) i1--; }
    if (l.none < l.v.length) for (let i = i1; i >= i0; i--) if (l.kind === 'div' || N[i]) rows.push({ f: F[i], hu: lab(i), n: N[i] });
    if (nz) rows.push({ f: zero, hu: l.zero!, n: nz });
  }
  if (l.none) rows.push({ f: none, hu: STATUS.none, n: l.none });
  return { l, keys, index, fills, rows, scale: l.kind !== 'cat', tight, dg, b: BASES.map((b, i) => [b, n[i]] as [VBasis, number]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]) };
}
/** Egy egység értéke a rétegben felirattal: érték, állapot (az adat évével), és a győzelem különbsége, ha a réteg ismeri. `null`, ha az egység nincs a rétegben. */
export function valueOf(p: Paint, key: string): { value: string; status: string; margin?: string; fill: Fill } | null {
  const i = p.index.get(key); if (i === undefined) return null; const v = p.l.v[i], b = BASES[p.l.bs[i]], m = p.l.m?.[i];
  return { value: fmt(p.l, v, p.dg), status: STATUS[b] + (b !== 'none' && p.l.y ? `, ${p.l.y}` : ''), fill: p.fills[i], ...(b !== 'none' && m !== undefined && m === m && p.l.cats?.[v]?.col ? { margin: `különbség: ${num(m * 100, 1)} pont` } : {}) };
}
/** A réteg rövid leírása képernyőolvasóhoz és a vászon feliratához. */
export function summary(p: Paint, where: string, lv: string): string {
  const top = p.rows.slice(0, 5).map((r) => `${r.hu}: ${num(r.n)}`).join('; '); return `Térkép: ${where}, ${lv.toLowerCase()}. Mutató: ${p.l.hu}. Állapot: ${p.b.map(([b, n]) => `${STATUS[b]} ${num(n)}`).join(', ')}. ${top}. A teljes lista a panel táblázatában érhető el.`;
}
export type { Lv, ShapeLv };
