/**
 * geo.json olvasója: az Egyesült Államok térképi topológiája (építő: tools/data/us/build-geo.mjs, leírás: tools/data/us/README-geo.md).
 *
 * Fogalmak:
 *   `lap` (face): a 2020-as népszámlálási tömbök egy olyan halmaza, amelynek megyéje, 120. és 119. kongresszusi körzete, tagállami felső- és
 *      alsóházi körzete azonos. A lapok sora rögzített (stage/faces_blocks.csv, 14 441 sor); minden körzet és megye lapok uniója, és egy
 *      későbbi újraosztás is lapokból rak össze körzeteket. A lapok az 50 tagállamot, Columbia kerületet és Puerto Ricót fedik le.
 *   `darab` (piece): rajzolható egység. A 0 … faceCount()−1 darab maga a lap; utánuk a négy szigetterület (AS, GU, MP, VI) 13 megyéje áll
 *      megyénként egy darabbal (nekik nincs lapjuk, mert a tömbtábla nem tartalmazza őket). Minden geometriai függvény darabindexet vár.
 *   `ív` (arc): két csomópont közti határvonal; a szomszédos darabok ugyanazt az ívet használják, ellentétes irányban.
 *
 * Koordináták: vászon-kilométer az összetett Albers-vetületben, x keletre, y DÉLRE nő (képernyő-irány). A fő keret az összefüggő 48 tagállam;
 * Alaszka (0,35-szörös nagyítással), Hawaii, Puerto Rico a Virgin-szigetekkel, Guam, az Északi-Mariana-szigetek és Amerikai Szamoa
 * külön betétkeretben áll (`insets()`); a `project()` a tagállam FIPS-kódja szerint választ keretet.
 * Körüljárás: a külső gyűrű előjeles területe (`ringArea`) pozitív – a képernyőn az óramutató járásával egyező –, a lyuké negatív.
 *
 * Adatállapot: a határok hivatalos TIGER/Line vonalak, változó tűréssel egyszerűsítve és a kartográfiai partvonalra vágva (`doc`, generalizált);
 * a laptábla oszlopai dokumentáltak (`doc`); a címkepontok és a gazdalap (`faceHost`) számított segédadat (`est`).
 * Az alakzat a belvizeket (tavak, folyók) is tartalmazza, ezért területe (`shapeKm2`) nem a szárazföldi terület: az a `faceLandKm2()`.
 * A visszafejtés az első használatkor történik; import idején nincs munka.
 */
import raw from '../../data/usa/geo.json' with { type: 'json' };
import type { IntCol } from './pack.ts';
import { col } from './pack.ts';

// ------------------------------------------------------------------ a fájl szerkezete

/** Forrásleírás a csomag fejlécében. */
export interface GeoSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce: változat, állapotnap, források, oszloponkénti státusz (`doc` | `est`), megjegyzések. */
export interface GeoMeta { v: number; asOf: string; sources: GeoSource[]; status: Record<string, string>; notes: string[] }
/** Egy vetületi keret: gömbi Albers-féle területtartó kúpvetület állandói. Elrendezési állandó, nem forrásadat. */
export interface GeoFrame {
  /** A keret neve: `main` (a 48 összefüggő tagállam és minden más, ami nincs felsorolva) vagy a tagállam FIPS-kódja. */
  id: string;
  /** A keretbe tartozó tagállamok FIPS-kódjai (a fő keretnél üres). */
  fips: string[];
  /** A két szabványos szélesség, fok. */
  lat1: number; lat2: number;
  /** Középmeridián és kezdőszélesség, fok: ez a pont kerül a vászon (dx, dy) pontjára. */
  lon0: number; lat0: number;
  /** Nagyítás (vászon-km / valós km); Alaszkánál 0,35. */
  k: number;
  /** A keret kezdőpontjának helye a vásznon, km. */
  dx: number; dy: number;
}
/** Egy betét kerete a felületnek: sokszög vászon-km-ben (a csúcsok sorban, zárópont nélkül). Elrendezési állandó. */
export interface GeoInset { id: string; fips: string[]; poly: [number, number][] }
/** A laptábla (14 441 sor, a stage/faces_blocks.csv sorrendjében). Az oszlopok kódolva állnak; a visszafejtett alakot a függvények adják. */
export interface GeoFaceTable {
  /** A lapok száma. */
  n: number;
  /** Megyénként a lapok száma, a megyék közös sorrendjében (3 235 érték); ebből adódik a lap megyéje, mert a lapok megye szerint rendezettek. Dokumentált (2020-as tömbök, TIGER 2026 megyék). */
  ctyN: IntCol;
  /** A 120. Kongresszus körzete: 0–434 a szavazati jogú körzetek közös sorrendje, 435 + k a k. küldött (0 DC, 4 Puerto Rico); −1 = nincs (víztömbök). Dokumentált (Block Equivalency File). */
  cd120: IntCol;
  /** A 119. Kongresszus körzete csak ott, ahol eltér a 120.-től: `i` a lapindexek, `v` az értékek (kódolás, mint a cd120). Dokumentált. */
  cd119x: { i: IntCol; v: IntCol };
  /** Tagállami felsőházi körzet (2026-os beosztás), a közös sorrend indexe; −1 = nincs. Dokumentált. */
  sldu: IntCol;
  /** Tagállami alsóházi körzet (2026-os beosztás), a közös sorrend indexe; −1 = nincs (Nebraska, Columbia kerület, víztömbök). Dokumentált. */
  sldl: IntCol;
  /** Népesség a 2020-as népszámlálás szerint (2020. április 1.), fő. Dokumentált (P.L. 94-171 tömbösszeg). */
  pop20: IntCol;
  /** Szárazföldi terület, km² (0,001 km² pontossággal). Dokumentált (a tömbök AREALAND összege). */
  area: IntCol;
  /** Címkepont darabonként (lapok, utánuk a szigetterületi megyék), 1 bájt base64-ben: v·16 + u, a darab befoglaló téglalapjának 16×16-os rácsán. Számított (`est`). */
  lab: string;
  /** Címkepont-kivételek (keskeny alakzat): `i` darabindex, `x`, `y` rácsegységben. Számított. */
  labx: { i: number[]; x: number[]; y: number[] };
  /** Gazdalap az alakzat nélküli lapokhoz: `i` a lapindexek, `h` a gazdalap indexe mínusz a lapindex. Számított (`est`). */
  host: { i: IntCol; h: IntCol };
}
/** A teljes csomag. */
export interface GeoPack {
  meta: GeoMeta;
  /** Rács → vászon-km: x = gx·scale[0] + translate[0], y = gy·scale[1] + translate[1]. (A places.json pontjai ugyanezen a rácson állnak.) */
  transform: { scale: [number, number]; translate: [number, number] };
  /** A teljes vászon befoglaló téglalapja, km: [x0, y0, x1, y1]. */
  bbox: [number, number, number, number];
  /** Az ívek és az ívpontok száma. */
  nArcs: number; nPts: number;
  /** Ívek: base64, zigzag-varint. Ívszám, majd ívenként fej (pontszám·2 + folytatás) és (dx, dy) párok rácsegységben; a különbséglánc az ívek között nem indul újra, és folytatás = 1 esetén az első pont az előző ív utolsó pontja (nincs leírva). Dokumentált, generalizált. */
  arcs: string;
  /** Gyűrűk: base64, varint. Darabonként fej: páratlan = egyetlen külső gyűrű (ívszám·2 + 1); páros = gyűrűszám·2, utána gyűrűnként (ívszám·2 + lyuk). Az ívek jelek: 2n = n új ív sorban, előre; 2d + 1 = a (számláló − 1 − d). ív megfordítva. */
  rings: string;
  f: GeoFaceTable;
  /** A szigetterületi megyék darabjai: `cty` a megye közös indexe, `cd` a küldött körzetindexe (435 + k), `area` szárazföldi terület km²-ben (TIGER 2026; dokumentált). */
  isl: { n: number; cty: number[]; cd: number[]; area: number[] };
  /** Tagállamok (56, FIPS-sorrend): kód, megyéinek száma a közös megyesorrendben, címkepont vászon-km-ben (számított). */
  st: { fips: string[]; ctyN: number[]; lab: [number, number][] };
  insets: GeoInset[];
  /** A vetület: a földgömb sugara (km) és a keretek. */
  albers: { R: number; frames: GeoFrame[] };
}

const P = raw as unknown as GeoPack;

/** A „nincs ilyen egység” jelzőértéke az egységoszlopokban. */
export const NONE = 65535;
/** A térkép rétegei: tagállam, megye, a 120. és a 119. Kongresszus körzete, tagállami felső- és alsóházi körzet. */
export type GeoLayer = 'st' | 'cty' | 'cd120' | 'cd119' | 'sldu' | 'sldl';
export const GEO_LAYERS: GeoLayer[] = ['st', 'cty', 'cd120', 'cd119', 'sldu', 'sldl'];

/** A csomag fejléce. */
export function geoMeta(): GeoMeta { return P.meta; }
/** A lapok száma (14 441): a laptábla sorai. */
export function faceCount(): number { return P.f.n; }
/** A darabok száma: lapok + szigetterületi megyék (14 454). */
export function pieceCount(): number { return P.f.n + P.isl.n; }
/** A teljes vászon befoglaló téglalapja, km: [x0, y0, x1, y1]. */
export function geoBounds(): [number, number, number, number] { return P.bbox; }
/** Rács → vászon-km átváltás állandói. */
export function geoTransform(): { scale: [number, number]; translate: [number, number] } { return P.transform; }
/** A betétek keretei (Alaszka, Hawaii, Puerto Rico + Virgin-szigetek, Guam, Északi-Mariana-szigetek, Amerikai Szamoa). */
export function insets(): GeoInset[] { return P.insets; }
/** A vetületi keretek. */
export function frames(): GeoFrame[] { return P.albers.frames; }
/** A tagállamok FIPS-kódjai a közös sorrendben (56). */
export function stateFips(): string[] { return P.st.fips; }
/** A tagállam címkepontja vászon-km-ben: a legnagyobb összefüggő rész belső pontja. Számított. */
export function stateLabel(st: number): [number, number] { return P.st.lab[st]; }

// ------------------------------------------------------------------ ívek

interface ArcStore { g: Int32Array; o: Int32Array; k: Float64Array; km: Float64Array[] }
let arcStore: ArcStore | null = null;
/** Varint-olvasó egy base64 szövegre. */
function reader(b64: string): { vi: () => number; zz: () => number; done: () => boolean } {
  const s = atob(b64); let p = 0;
  const vi = (): number => { let z = 0, m = 1, b: number; do { b = s.charCodeAt(p++); z += (b & 127) * m; m *= 128; } while (b & 128); return z; };
  return { vi, zz: () => { const z = vi(); return z % 2 ? -(z + 1) / 2 : z / 2; }, done: () => p === s.length };
}
function arcData(): ArcStore {
  if (arcStore) return arcStore;
  const r = reader(P.arcs), n = r.vi(), g = new Int32Array(P.nPts * 2), o = new Int32Array(n + 1);
  let x = 0, y = 0, w = 0;
  for (let i = 0; i < n; i++) {
    const h = r.vi(), len = h >> 1; o[i] = w >> 1;
    for (let j = 0; j < len; j++) { if (j > 0 || !(h & 1)) { x += r.zz(); y += r.zz(); } g[w++] = x; g[w++] = y; }
  }
  o[n] = w >> 1;
  if (n !== P.nArcs || w !== P.nPts * 2 || !r.done()) throw new Error('geo.json: hibás ívfolyam');
  const [sx, sy] = P.transform.scale, [tx, ty] = P.transform.translate, k = new Float64Array(w), km: Float64Array[] = new Array(n);
  for (let i = 0; i < w; i += 2) { k[i] = g[i] * sx + tx; k[i + 1] = g[i + 1] * sy + ty; }
  for (let i = 0; i < n; i++) km[i] = k.subarray(2 * o[i], 2 * o[i + 1]);
  return (arcStore = { g, o, k, km });
}
/** Az ívek száma. */
export function arcCount(): number { return P.nArcs; }
/** A visszafejtett ívek: ívenként [x, y, x, y, …] vászon-km-ben (közös tároló nézetei; nem módosítandók). */
export function arcs(): Float64Array[] { return arcData().km; }

// ------------------------------------------------------------------ gyűrűk

interface RingStore { po: Int32Array; ro: Int32Array; ids: Int32Array; hole: Uint8Array }
let ringStore: RingStore | null = null;
function ringData(): RingStore {
  if (ringStore) return ringStore;
  const r = reader(P.rings), np = pieceCount(), po = new Int32Array(np + 1), ro: number[] = [0], ids: number[] = [], hole: number[] = [];
  let next = 0;
  for (let p = 0; p < np; p++) {
    po[p] = hole.length;
    let h = r.vi(), nr = 1; if (h % 2 === 0) { nr = h / 2; h = -1; }
    for (let q = 0; q < nr; q++) {
      const rh = h >= 0 ? h : r.vi(), len = rh >> 1; hole.push(h >= 0 ? 0 : rh & 1);
      for (let c = 0; c < len;) { const t = r.vi(); if (t % 2 === 0) { for (let m = t / 2; m > 0; m--, c++) ids.push(next++); } else { ids.push(~(next - 1 - (t - 1) / 2)); c++; } }
      ro.push(ids.length);
    }
  }
  po[np] = hole.length;
  if (next !== P.nArcs || !r.done()) throw new Error('geo.json: hibás gyűrűfolyam');
  return (ringStore = { po, ro: Int32Array.from(ro), ids: Int32Array.from(ids), hole: Uint8Array.from(hole) });
}
/** Van-e a darabnak rajzolható alakzata. (Az alakzat nélküli lap sora megvan a táblában; lásd `faceHost`.) */
export function hasShape(piece: number): boolean { const R = ringData(); return R.po[piece + 1] > R.po[piece]; }
/**
 * A darab gyűrűi: előjeles ívazonosítók listái (negatív azonosító: a `~id` ív megfordítva), ahogy a src/geo/topology.ts `ring()` várja.
 * Sorrend: sokszögenként a külső gyűrű, utána a lyukai; hogy melyik gyűrű lyuk, azt a `ringHoles` adja. Alakzat nélküli darabnál üres.
 */
export function faceRings(piece: number): number[][] {
  const R = ringData(), out: number[][] = [];
  for (let r = R.po[piece]; r < R.po[piece + 1]; r++) out.push(Array.from(R.ids.subarray(R.ro[r], R.ro[r + 1])));
  return out;
}
/** A `faceRings(piece)` gyűrűinek lyuk-jelzői, ugyanabban a sorrendben. */
export function ringHoles(piece: number): boolean[] {
  const R = ringData(), out: boolean[] = [];
  for (let r = R.po[piece]; r < R.po[piece + 1]; r++) out.push(R.hole[r] === 1);
  return out;
}
/** A darab sokszögekre bontva: [sokszög][gyűrű][ív]; a sokszög első gyűrűje a külső, a többi lyuk (a világtérkép `GeoRegion.a` alakja). */
export function facePolys(piece: number): number[][][] {
  const rings = faceRings(piece), holes = ringHoles(piece), out: number[][][] = [];
  rings.forEach((r, i) => { if (holes[i] && out.length) out[out.length - 1].push(r); else out.push([r]); });
  return out;
}
/** Egy gyűrű (vagy ívsor) pontjai vászon-km-ben: [x, y, x, y, …], zárópont nélkül. */
export function ringPoints(ids: ArrayLike<number>): number[] {
  const A = arcData().km, out: number[] = [];
  for (let q = 0; q < ids.length; q++) {
    const id = ids[q], a = A[id < 0 ? ~id : id], n = a.length / 2;
    for (let k = 0; k < n - 1; k++) { const i = id < 0 ? n - 1 - k : k; out.push(a[2 * i], a[2 * i + 1]); }
  }
  return out;
}
/** Egy pontsor előjeles területe vászon-km²-ben; pozitív: külső gyűrű (a képernyőn az óramutató járásával egyező), negatív: lyuk. */
export function ringArea(pts: ArrayLike<number>): number {
  let s = 0; const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) s += pts[2 * j] * pts[2 * i + 1] - pts[2 * i] * pts[2 * j + 1];
  return s / 2;
}

/**
 * Darabok uniójának határa az ívek kioltásával: amelyik ívet a halmaz két darabja is használja (ellentétes irányban), az belső határ és kiesik;
 * a megmaradó ívek zárt gyűrűkké fűződnek. Visszatérés: gyűrűk előjeles ívazonosító-listái; a külső határok területe pozitív, a lyukaké negatív.
 * Alakzat nélküli darab nem ad ívet. Kirajzoláshoz: `outline(d).map(ringPoints)`, páros–páratlan vagy nem nulla kitöltéssel.
 */
export function outline(pieces: ArrayLike<number>): number[][] {
  const R = ringData(), A = arcData(), seen = new Set<number>(), dir = new Map<number, number>();
  for (let q = 0; q < pieces.length; q++) {
    const p = pieces[q]; if (seen.has(p)) continue; seen.add(p);
    for (let s = R.ro[R.po[p]], e = R.ro[R.po[p + 1]]; s < e; s++) { const id = R.ids[s], a = id < 0 ? ~id : id; if (dir.has(a)) dir.delete(a); else dir.set(a, id); }
  }
  const node = (id: number, end: boolean): number => { const a = id < 0 ? ~id : id, q = (id < 0) !== end ? A.o[a + 1] - 1 : A.o[a]; return A.g[2 * q] * 131072 + A.g[2 * q + 1]; };
  const from = new Map<number, number[]>();
  for (const id of dir.values()) { const k = node(id, false), l = from.get(k); if (l) l.push(id); else from.set(k, [id]); }
  const used = new Set<number>(), out: number[][] = [];
  for (const first of dir.values()) {
    if (used.has(first)) continue;
    const ring: number[] = [], home = node(first, false);
    for (let id: number | undefined = first; id !== undefined;) {
      used.add(id); ring.push(id);
      const at = node(id, true); if (at === home) break;
      const l = from.get(at); id = undefined;
      if (l) for (const c of l) if (!used.has(c)) { id = c; break; }
    }
    out.push(ring);
  }
  return out;
}

// ------------------------------------------------------------------ laptábla és egységek

let ctySt: Uint8Array | null = null;
/** A megye tagállama: a megyék közös sorrendjére a tagállam indexe (0–55). */
export function countyState(): Uint8Array {
  if (ctySt) return ctySt;
  const n = P.st.ctyN.reduce((s, v) => s + v, 0), out = new Uint8Array(n); let w = 0;
  P.st.ctyN.forEach((c, s) => { for (let i = 0; i < c; i++) out[w++] = s; });
  return (ctySt = out);
}
const unitCache = new Map<GeoLayer, Uint16Array>();
/**
 * Az egység indexe darabonként az adott rétegben (hossz: `pieceCount()`; az első `faceCount()` elem a laptábla oszlopa).
 *   `st`: tagállam (0–55, FIPS-sorrend); `cty`: megye (a közös megyesorrend indexe);
 *   `cd120`, `cd119`: kongresszusi körzet: 0–434 a szavazati jogú körzetek, 435 + k a k. küldött (DC, AS, GU, MP, PR, VI sorrendben);
 *   `sldu`, `sldl`: tagállami felső- és alsóházi körzet (a közös sorrend indexe).
 * `NONE` (65535): nincs ilyen egység – víztömbökből álló lap, alsóház nélküli Nebraska és Columbia kerület, a szigetterületek törvényhozási körzetei.
 * Dokumentált (2020-as tömbök és a Census Block Equivalency fájljai). Nem módosítandó.
 */
export function pieceUnits(layer: GeoLayer): Uint16Array {
  let u = unitCache.get(layer); if (u) return u;
  const nf = P.f.n, np = pieceCount(); u = new Uint16Array(np);
  if (layer === 'cty') { const c = col(P.f.ctyN); let w = 0; for (let i = 0; i < c.length; i++) for (let k = 0; k < c[i]; k++) u[w++] = i; P.isl.cty.forEach((v, i) => { u[nf + i] = v; }); }
  else if (layer === 'st') { const c = pieceUnits('cty'), s = countyState(); for (let i = 0; i < np; i++) u[i] = s[c[i]]; }
  else if (layer === 'cd119') { u.set(pieceUnits('cd120')); const xi = col(P.f.cd119x.i), xv = col(P.f.cd119x.v); for (let k = 0; k < xi.length; k++) u[xi[k]] = xv[k] < 0 ? NONE : xv[k]; }
  else {
    const c = col(P.f[layer]); for (let i = 0; i < nf; i++) u[i] = c[i] < 0 ? NONE : c[i];
    for (let i = 0; i < P.isl.n; i++) u[nf + i] = layer === 'cd120' ? P.isl.cd[i] : NONE;
  }
  unitCache.set(layer, u); return u;
}
/** A laptábla egységoszlopa (hossz: `faceCount()`): a `pieceUnits(layer)` első része. */
export function faceUnits(layer: GeoLayer): Uint16Array { return pieceUnits(layer).subarray(0, P.f.n); }
/** A lapok népessége a 2020-as népszámlálás szerint, fő (összegük 334 735 155). Dokumentált. Nem módosítandó. */
export function facePop20(): Float64Array { return col(P.f.pop20); }
/** A lapok szárazföldi területe, km² (0,001 km² pontossággal; a tömbök hivatalos AREALAND értékeinek összege). Dokumentált. Nem módosítandó. */
export function faceLandKm2(): Float64Array { return col(P.f.area); }
/** A szigetterületi megyék darabjai: a megye közös indexe és szárazföldi területe (km², TIGER 2026). A k. elem darabindexe `faceCount() + k`. */
export function islandPieces(): { county: number[]; landKm2: number[] } { return { county: P.isl.cty, landKm2: P.isl.area }; }

let hostCache: Int32Array | null = null;
/**
 * Gazdalap laponként: a rajzolható lapnál önmaga; az alakzat nélküli lapnál az a lap, amelynek alakzata a területét viseli
 * (a szomszéd, amelybe az egyszerűsítéskor beolvadt, vagy – a sosem rajzolható, szárazföld nélküli lapoknál – a megyéjének leginkább egyező lapja).
 * Számított (`est`). A térképen az alakzat nélküli lap adatait a gazdalapnál lehet megmutatni; a táblákban a lap önállóan számít.
 */
export function faceHost(): Int32Array {
  if (hostCache) return hostCache;
  const out = new Int32Array(P.f.n); for (let i = 0; i < out.length; i++) out[i] = i;
  const hi = col(P.f.host.i), hh = col(P.f.host.h); for (let k = 0; k < hi.length; k++) out[hi[k]] = hi[k] + hh[k];
  return (hostCache = out);
}
/** Az alakzat nélküli lapok indexei (növekvő sorrendben). */
export function shapelessFaces(): number[] { return Array.from(col(P.f.host.i)); }
let guestCache: Map<number, number[]> | null = null;
/**
 * Azok az alakzat nélküli lapok, amelyeknek a területét ez a lap viseli (a `faceHost` fordítottja, növekvő sorrendben); a legtöbb lapnál üres.
 * A térképen egy alakzatra mutatva a lap saját sora mellett ezeket is fel kell sorolni, különben a népességük nem látszik sehol.
 * Csak megjelenítési segédadat: a vendéglapok körzetkódjai eltérhetnek a gazdáétól, ezért az összesítések mindig a laptáblából készüljenek.
 */
export function hostedFaces(piece: number): number[] {
  if (!guestCache) {
    guestCache = new Map(); const h = faceHost();
    for (const f of shapelessFaces()) { const l = guestCache.get(h[f]); if (l) l.push(f); else guestCache.set(h[f], [f]); }
  }
  return guestCache.get(piece) ?? [];
}

const invCache = new Map<GeoLayer, { start: Int32Array; list: Int32Array }>();
/** Az egységek száma a rétegben (a legnagyobb előforduló index + 1): 56 tagállam, 3 235 megye, 441 kongresszusi körzet a küldöttekkel, 1 958 felső- és 4 873 alsóházi körzet. */
export function layerSize(layer: GeoLayer): number { return inverse(layer).start.length - 1; }
function inverse(layer: GeoLayer): { start: Int32Array; list: Int32Array } {
  let v = invCache.get(layer); if (v) return v;
  const u = pieceUnits(layer); let n = 0; for (let i = 0; i < u.length; i++) if (u[i] !== NONE && u[i] >= n) n = u[i] + 1;
  const start = new Int32Array(n + 1); for (let i = 0; i < u.length; i++) if (u[i] !== NONE) start[u[i] + 1]++;
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const fill = start.slice(0, n), list = new Int32Array(start[n]); for (let i = 0; i < u.length; i++) if (u[i] !== NONE) list[fill[u[i]]++] = i;
  invCache.set(layer, (v = { start, list })); return v;
}
/** Az egység darabjai (növekvő darabindexek; az alakzat nélküli lapok is benne vannak). Nem módosítandó. */
export function unitPieces(layer: GeoLayer, unit: number): Int32Array { const v = inverse(layer); return v.list.subarray(v.start[unit], v.start[unit + 1]); }
/** Az egység határa (`outline` az egység darabjaira). */
export function unitOutline(layer: GeoLayer, unit: number): number[][] { return outline(unitPieces(layer, unit)); }

// ------------------------------------------------------------------ szomszédság és határvonalak

let sideCache: Int32Array | null = null;
/**
 * Az ívek két oldala: ívenként két darabindex – [2a] az a darab, amelynek gyűrűje előre járja be az ívet, [2a + 1] a szemközti darab,
 * vagy −1, ha nincs (tengerpart, országhatár, a betét széle).
 */
export function arcSides(): Int32Array {
  if (sideCache) return sideCache;
  const R = ringData(), out = new Int32Array(P.nArcs * 2).fill(-1), np = pieceCount();
  for (let p = 0; p < np; p++) for (let s = R.ro[R.po[p]], e = R.ro[R.po[p + 1]]; s < e; s++) { const id = R.ids[s]; if (id < 0) out[2 * ~id + 1] = p; else out[2 * id] = p; }
  return (sideCache = out);
}
/**
 * Határívek egy tetszőleges beosztáshoz: `unitOf[darab]` az egység azonosítója (például `pieceUnits('sldl')` vagy egy új körzetbeosztás).
 * Visszatérés: azoknak az íveknek az indexe, amelyeknek a két oldalán más egység áll; `outer` esetén a külső határ (part, országhatár) ívei is.
 * Vonalas kirajzoláshoz: `arcs()[i]`.
 */
export function borderArcs(unitOf: ArrayLike<number>, outer = true): number[] {
  const S = arcSides(), out: number[] = [];
  for (let a = 0; a < P.nArcs; a++) { const r = S[2 * a + 1]; if (r < 0 ? outer : unitOf[S[2 * a]] !== unitOf[r]) out.push(a); }
  return out;
}

/** Szomszédsági lista tömörített alakban: a `p` darab szomszédai `list[start[p]] … list[start[p + 1] − 1]`, a közös határ hossza `km` (valós km). */
export interface GeoAdjacency { start: Int32Array; list: Int32Array; km: Float64Array }
let adjCache: GeoAdjacency | null = null;
/**
 * A darabok szomszédsága a közös ívek alapján (szimmetrikus; a szomszédok növekvő sorrendben). A közös határ hossza valós kilométer
 * (a keret nagyításával visszaosztva), az egyszerűsített vonalon mérve. Az alakzat nélküli lap egyetlen szomszédja a gazdalapja, 0 km-rel.
 * A szigetek és a betétek között nincs él: az összefüggőséget kezelő kódnak a vízen átívelő kapcsolatokat magának kell pótolnia.
 */
export function adjacency(): GeoAdjacency {
  if (adjCache) return adjCache;
  const S = arcSides(), A = arcData(), np = pieceCount(), len = new Map<number, number>(), kk = pieceScale();
  for (let a = 0; a < P.nArcs; a++) {
    const l = S[2 * a], r = S[2 * a + 1]; if (r < 0 || r === l) continue;
    let d = 0; for (let q = 2 * A.o[a], e = 2 * A.o[a + 1] - 2; q < e; q += 2) d += Math.hypot(A.k[q + 2] - A.k[q], A.k[q + 3] - A.k[q + 1]);
    const key = Math.min(l, r) * np + Math.max(l, r); len.set(key, (len.get(key) ?? 0) + d / kk[l]);
  }
  const host = faceHost(); for (let f = 0; f < host.length; f++) if (host[f] !== f) len.set(Math.min(f, host[f]) * np + Math.max(f, host[f]), 0);
  const keys = Array.from(len.keys()).sort((a, b) => a - b), start = new Int32Array(np + 1);
  for (const k of keys) { start[Math.floor(k / np) + 1]++; start[(k % np) + 1]++; }
  for (let i = 0; i < np; i++) start[i + 1] += start[i];
  const fill = start.slice(0, np), list = new Int32Array(start[np]), km = new Float64Array(start[np]);
  // az élek (kisebb, nagyobb) szerint rendezettek: előbb minden darab a nála kisebb szomszédjait kapja meg növekvő sorrendben, aztán a nagyobbakat
  for (const k of keys) { const a = Math.floor(k / np), b = k % np; list[fill[b]] = a; km[fill[b]++] = len.get(k) as number; }
  for (const k of keys) { const a = Math.floor(k / np), b = k % np; list[fill[a]] = b; km[fill[a]++] = len.get(k) as number; }
  return (adjCache = { start, list, km });
}

// ------------------------------------------------------------------ vetület

interface FrameConst { f: GeoFrame; n: number; C: number; r0: number }
let frameCache: { byFips: Map<string, FrameConst>; main: FrameConst; byId: Map<string, FrameConst> } | null = null;
const RAD = Math.PI / 180;
function frameData(): { byFips: Map<string, FrameConst>; main: FrameConst; byId: Map<string, FrameConst> } {
  if (frameCache) return frameCache;
  const byFips = new Map<string, FrameConst>(), byId = new Map<string, FrameConst>(); let main: FrameConst | null = null;
  for (const f of P.albers.frames) {
    const s1 = Math.sin(f.lat1 * RAD), s2 = Math.sin(f.lat2 * RAD), n = (s1 + s2) / 2, C = Math.cos(f.lat1 * RAD) ** 2 + 2 * n * s1;
    const c: FrameConst = { f, n, C, r0: Math.sqrt(C - 2 * n * Math.sin(f.lat0 * RAD)) / n };
    byId.set(f.id, c); if (f.id === 'main') main = c; for (const s of f.fips) byFips.set(s, c);
  }
  if (!main) throw new Error('geo.json: nincs fő keret');
  return (frameCache = { byFips, main, byId });
}
/**
 * Földrajzi pont → vászon-km a tagállam keretében: `fips` a tagállam kétjegyű FIPS-kódja (például '06' Kalifornia, '02' Alaszka).
 * Gömbi Albers-féle területtartó kúpvetület; ugyanazok az állandók, amelyekkel a térkép és a places.json pontjai készültek.
 * Ha a betétes tagállam vagy terület pontja a saját betétkeretén kívülre esne (például a nem rajzolt Rose-sziget, amely Alaszka betétjébe
 * kerülne), az eredmény [NaN, NaN]: ennek a pontnak nincs helye a térképen.
 */
export function project(lon: number, lat: number, fips: string): [number, number] {
  const F = frameData(), c = F.byFips.get(fips) ?? F.main, f = c.f;
  let dl = lon - f.lon0; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
  const r = Math.sqrt(c.C - 2 * c.n * Math.sin(lat * RAD)) / c.n, t = c.n * dl * RAD, R = P.albers.R;
  const x = R * r * Math.sin(t) * f.k + f.dx, y = -R * (c.r0 - r * Math.cos(t)) * f.k + f.dy;
  const own = P.insets.find((q) => q.fips.includes(fips)); if (own && insetAt(x, y) !== own) return [NaN, NaN];
  return [x, y];
}
/** Melyik keretbe esik a vászon egy pontja: a betét azonosítója (`AK`, `HI`, `PR`, `GU`, `MP`, `AS`) vagy `null` a fő keretben. */
export function insetAt(x: number, y: number): GeoInset | null {
  for (const f of P.insets) {
    let c = false; const q = f.poly;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > y !== q[j][1] > y && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
    if (c) return f;
  }
  return null;
}
/** Vászon-km → földrajzi pont [hosszúság, szélesség] fokban; a keretet a pont helye dönti el (`insetAt`). A `project` fordítottja. */
export function unproject(x: number, y: number): [number, number] {
  const F = frameData(), ins = insetAt(x, y), c = ins ? (F.byFips.get(ins.fips[0]) ?? F.main) : F.main, f = c.f, R = P.albers.R, sg = c.n < 0 ? -1 : 1;
  const a = (x - f.dx) / (R * f.k), b = c.r0 + (y - f.dy) / (R * f.k), r = sg * Math.hypot(a, b), t = Math.atan2(sg * a, sg * b);
  let lon = f.lon0 + t / c.n / RAD; if (lon > 180) lon -= 360; else if (lon < -180) lon += 360;
  return [lon, Math.asin(Math.max(-1, Math.min(1, (c.C - r * r * c.n * c.n) / (2 * c.n)))) / RAD];
}
let scaleCache: Float64Array | null = null;
/** A darab keretének nagyítása (vászon-km / valós km): Alaszkában 0,35, Guamon 2, az Északi-Mariana-szigeteken 0,6, Amerikai Szamoán 1,2, máshol 1. */
export function pieceScale(): Float64Array {
  if (scaleCache) return scaleCache;
  const st = pieceUnits('st'), F = frameData(), out = new Float64Array(st.length);
  for (let i = 0; i < out.length; i++) out[i] = (F.byFips.get(P.st.fips[st[i]]) ?? F.main).f.k;
  return (scaleCache = out);
}

// ------------------------------------------------------------------ alakzatok mérete, címkepont, pontkeresés

interface PickIndex { cell: number; nx: number; ny: number; start: Int32Array; items: Int32Array }
let boxCache: Float64Array | null = null, pickCache: PickIndex | null = null;
/** A darabok befoglaló téglalapjai vászon-km-ben: darabonként [x0, y0, x1, y1]; alakzat nélküli darabnál NaN. Nem módosítandó. */
export function pieceBoxes(): Float64Array {
  if (boxCache) return boxCache;
  const R = ringData(), A = arcData(), np = pieceCount(), out = new Float64Array(np * 4).fill(NaN);
  for (let p = 0; p < np; p++) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let s = R.ro[R.po[p]], e = R.ro[R.po[p + 1]]; s < e; s++) {
      const id = R.ids[s], a = id < 0 ? ~id : id;
      for (let q = 2 * A.o[a], end = 2 * A.o[a + 1]; q < end; q += 2) { const x = A.k[q], y = A.k[q + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x0 <= x1) { out[4 * p] = x0; out[4 * p + 1] = y0; out[4 * p + 2] = x1; out[4 * p + 3] = y1; }
  }
  return (boxCache = out);
}
/** A darab alakzatának területe valós km²-ben (a keret nagyításával visszaosztva). A belvizeket is tartalmazza, ezért nem a szárazföldi terület. */
export function shapeKm2(piece: number): number {
  const R = ringData(), A = arcData(); let s = 0;
  for (let q = R.ro[R.po[piece]], e = R.ro[R.po[piece + 1]]; q < e; q++) {
    const id = R.ids[q], a = id < 0 ? ~id : id; let t = 0;
    for (let i = 2 * A.o[a], end = 2 * A.o[a + 1] - 2; i < end; i += 2) t += A.k[i] * A.k[i + 3] - A.k[i + 2] * A.k[i + 1];
    s += id < 0 ? -t : t;
  }
  const k = pieceScale()[piece]; return s / 2 / (k * k);
}
/** Benne van-e a pont (vászon-km) a darab alakzatában (páros–páratlan szabály; a lyukak kívül esnek). */
export function pieceContains(piece: number, x: number, y: number): boolean {
  const R = ringData(), A = arcData(), K = A.k; let c = false;
  for (let s = R.ro[R.po[piece]], e = R.ro[R.po[piece + 1]]; s < e; s++) {
    const id = R.ids[s], a = id < 0 ? ~id : id;
    for (let q = 2 * A.o[a], end = 2 * A.o[a + 1] - 2; q < end; q += 2) { const yi = K[q + 1], yj = K[q + 3]; if (yi > y !== yj > y && x < ((K[q + 2] - K[q]) * (y - yi)) / (yj - yi) + K[q]) c = !c; }
  }
  return c;
}
function pickIndex(): PickIndex {
  if (pickCache) return pickCache;
  const B = pieceBoxes(), np = pieceCount(), cell = 10, [bx0, by0, bx1, by1] = P.bbox, nx = Math.ceil((bx1 - bx0) / cell), ny = Math.ceil((by1 - by0) / cell);
  const start = new Int32Array(nx * ny + 1);
  const span = (p: number): [number, number, number, number] => [Math.max(0, Math.floor((B[4 * p] - bx0) / cell)), Math.max(0, Math.floor((B[4 * p + 1] - by0) / cell)), Math.min(nx - 1, Math.floor((B[4 * p + 2] - bx0) / cell)), Math.min(ny - 1, Math.floor((B[4 * p + 3] - by0) / cell))];
  for (let p = 0; p < np; p++) { if (B[4 * p] !== B[4 * p]) continue; const [cx0, cy0, cx1, cy1] = span(p); for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) start[cy * nx + cx + 1]++; }
  for (let i = 0; i < nx * ny; i++) start[i + 1] += start[i];
  const fill = start.slice(0, nx * ny), items = new Int32Array(start[nx * ny]);
  for (let p = 0; p < np; p++) { if (B[4 * p] !== B[4 * p]) continue; const [cx0, cy0, cx1, cy1] = span(p); for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) items[fill[cy * nx + cx]++] = p; }
  return (pickCache = { cell, nx, ny, start, items });
}
/**
 * Pontkeresés: melyik darab alakzatába esik a vászon (x, y) pontja (km); −1, ha egyikbe sem (tenger, külföld, a betétek közti üres vászon).
 * 10 km-es rácsú térbeli indexet használ, amely az első híváskor épül fel. Az eredmény lehet szigetterületi darab is (index ≥ `faceCount()`).
 */
export function pieceAt(x: number, y: number): number {
  const I = pickIndex(), B = pieceBoxes(), cx = Math.floor((x - P.bbox[0]) / I.cell), cy = Math.floor((y - P.bbox[1]) / I.cell);
  if (cx < 0 || cy < 0 || cx >= I.nx || cy >= I.ny) return -1;
  for (let q = I.start[cy * I.nx + cx], e = I.start[cy * I.nx + cx + 1]; q < e; q++) {
    const p = I.items[q]; if (x < B[4 * p] || x > B[4 * p + 2] || y < B[4 * p + 1] || y > B[4 * p + 3]) continue;
    if (pieceContains(p, x, y)) return p;
  }
  return -1;
}
let labCache: Float64Array | null = null;
/**
 * A darab címkepontja vászon-km-ben: belső pont, amely a darab befoglaló téglalapjának 16×16-os rácsán a legmesszebb van a határtól.
 * Az alakzat nélküli lapnál a gazdalap címkepontja; az alakzat nélküli szigetterületi megyénél (Rose-sziget, Swains-sziget) [NaN, NaN]. Számított (`est`).
 */
export function labelPoint(piece: number): [number, number] {
  if (!labCache) {
    const B = pieceBoxes(), np = pieceCount(), s = atob(P.f.lab), out = new Float64Array(np * 2).fill(NaN);
    for (let p = 0; p < np; p++) {
      if (B[4 * p] !== B[4 * p]) continue; const b = s.charCodeAt(p);
      out[2 * p] = B[4 * p] + (((b & 15) + 0.5) / 16) * (B[4 * p + 2] - B[4 * p]); out[2 * p + 1] = B[4 * p + 1] + (((b >> 4) + 0.5) / 16) * (B[4 * p + 3] - B[4 * p + 1]);
    }
    const [sx, sy] = P.transform.scale, [tx, ty] = P.transform.translate;
    P.f.labx.i.forEach((p, k) => { out[2 * p] = P.f.labx.x[k] * sx + tx; out[2 * p + 1] = P.f.labx.y[k] * sy + ty; });
    labCache = out;
  }
  const q = piece < P.f.n ? faceHost()[piece] : piece;
  return [labCache[2 * q], labCache[2 * q + 1]];
}
