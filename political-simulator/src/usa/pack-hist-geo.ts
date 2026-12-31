/**
 * hist-geo.json olvasója: a 107., 111., 115. és 117. Kongresszus körzetbeosztása a csomag lapjain (építő: tools/data/us/build-hist-geo.mjs, leírás: README-hist-geo.md);
 * a 119. Kongresszusé a `geo.json` pontos `cd119` oszlopából áll elő.
 *
 * A lapok a 120., illetve a 119. Kongresszus körzetei szerint készültek, ezért a régi körzethatár egy lapot több részre vághat: a lap első (legnagyobb) része `d1`, a második `d2`
 * (aránya `f2`), a többi a ritka `xi`, `xd`, `xf` listában van; az első rész aránya a maradék (1 − f2 − a lap `xf` elemei). Az arány a lap **2020-as** népességének aránya,
 * lakatlan lapon a területé (`basis`). A régi körzetek népessége is 2020-as: a körzet akkori népességére nincs itt adat.
 *
 * A körzetszám mindenhol 1…n a tagállamon belül; az egyetlen (at-large) körzet és a küldötti hely száma 1 (a `FedTerm.n` és a `cdNumbers()` ezeknél 0-t ad).
 * A visszafejtés az első használatkor történik; a visszaadott tömbök közösek, nem módosíthatók.
 */
import raw from '../../data/usa/hist-geo.json' with { type: 'json' };
import type { IntCol } from './pack.ts';
import { col } from './pack.ts';
import { faceCount, facePop20, faceUnits } from './pack-geo.ts';
import { cdDelegateRow, cdNumbers, pop2020, stateUnits, unitRange } from './pack-units.ts';

/** Forrásleírás a csomag fejlécében; `use`: mire szolgált. */
export interface HistGeoSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string; use: string }
/** A csomag fejléce. `src`: oszlop → forrásazonosítók, a leghosszabb illeszkedő előtag érvényes. */
export interface HistGeoMeta { v: number; asOf: string; sources: HistGeoSource[]; cite: { lewis: string }; status: Record<string, string>; src: Record<string, string[]>; notes: string[] }
/** Egy Kongresszus beosztása a fájlban (az oszlopok leírása: `meta.notes`). */
interface RawPlan { src: string; n: number[]; gr: string; fl: Record<string, string>; g: IntCol; v: IntCol; si: IntCol; sd: IntCol; sv: IntCol; xi: IntCol; xd: IntCol; xv: IntCol; ei: IntCol; ed: IntCol; near: IntCol; pop: IntCol }
interface HistGeoPack { meta: HistGeoMeta; z: { i: IntCol; w: IntCol }; P: Record<string, RawPlan>; lc: { f: IntCol; st: IntCol; s: IntCol; m: IntCol; a: IntCol; b: IntCol } }

const P = raw as unknown as HistGeoPack;
const NST = 56;

/** Egy Kongresszus körzetbeosztása a lapokon. */
export interface HistPlan {
  congress: number;
  /** Körzetek száma tagállamonként (56 elem, a csomag sorrendje); küldötti egységnél 1, hely nélküli egységnél 0 (Északi-Mariana-szigetek a 107. Kongresszusban). */
  n: number[];
  /** Laponként a legnagyobb rész körzetszáma, 1…n. A 119. Kongresszusnál 0 a hivatalosan egyik körzethez sem sorolt nyolc vízterületi, lakatlan lapon. */
  d1: Int16Array;
  /** Laponként a második rész körzetszáma; 0 = az egész lap egy körzeté. */
  d2: Int16Array;
  /** Laponként a második rész aránya (0–0,5). */
  f2: Float32Array;
  /** A harmadik és további részek: lapindex (növekvő), körzetszám, arány. */
  xi: Int32Array; xd: Int16Array; xf: Float32Array;
  /** Az arányok alapja laponként: 0 = népesség; 1 = szárazföldi terület (lakatlan lap); 2 = vízterület (lakatlan, szárazföld nélküli lap). */
  basis: Uint8Array;
  /** Azok a (lakatlan, vízterületi) lapok, amelyeket a határfájl egyik körzete sem fed: a legközelebbi körzet számát kapták, tehát becslés. */
  near: Int32Array;
  /** Tagállamonként a határvonalak forrásminősége: `o` hivatalos, `c` tudományos gyűjtemény, `d` lap nélküli szigetterület (nincs vonal); '' = nincs hely. */
  grade: string[];
  /** Tagállamonként '' vagy a jel kulcsa (`HIST_FLAG_HU`). */
  flags: string[];
}
/** Egy körzet sora. */
export interface HistDistrict {
  st: number;
  /** Körzetszám, 1…n. */
  no: number;
  /** Körzetjel a `cdLabels()` szabálya szerint: `CA-12`, egyetlen körzetnél és küldöttnél `WY-AL`. */
  label: string;
  /** Hivatalos azonosító: FIPS + kétjegyű szám (`00` egyetlen körzet, `98` küldött). */
  geoid: string;
  /** A körzet területének népessége a 2020-as népszámlálás szerint, fő (nem a korabeli népesség). */
  pop20: number;
  grade: string;
  flag: string;
  /** Szavazati jog nélküli küldött (Puerto Ricónál rezidens biztos) helye. */
  delegate: boolean;
}
/** A jelek magyar szövege. */
export const HIST_FLAG_HU: Record<string, string> = {
  minor: 'a tagállam legutóbbi határváltozása csekély kiigazítás volt (a népesség kevesebb mint 0,05 %-a)',
  nc107_plan1997: 'a hivatalos iratok eltérően nevezik meg a 2000 novemberében hatályos tervet; itt az 1997-es terv szerepel, a Népszámlálási Hivatal 107. kongresszusi határfájlja szerint',
  nc117_one_source: 'a 2020-ra átrajzolt határoknak egyetlen digitális forrása van, egy tudományos gyűjtemény',
  delegate: 'szavazati jog nélküli képviselet, egyetlen körzet',
  no_faces: 'szavazati jog nélküli képviselet; a szigetterületnek nincs laptáblája, a népesség az egész területé',
};

const plans = new Map<number, HistPlan>(), dists = new Map<number, HistDistrict[]>();
const i16 = (c: IntCol): Int16Array => Int16Array.from(col(c)), i32 = (c: IntCol): Int32Array => Int32Array.from(col(c));
let basisCache: Uint8Array | null = null;
function basisOf(): Uint8Array {
  if (basisCache) return basisCache;
  const out = new Uint8Array(faceCount()), i = col(P.z.i), w = col(P.z.w); for (let k = 0; k < i.length; k++) out[i[k]] = 1 + w[k];
  return (basisCache = out);
}
const rawPlan = (congress: number): RawPlan => { const r = P.P[congress]; if (!r) throw new RangeError('nincs körzetbeosztás ehhez a Kongresszushoz: ' + congress); return r; };
function plan119(): HistPlan {
  const nf = faceCount(), no = cdNumbers(), u = faceUnits('cd119'), d1 = new Int16Array(nf), n: number[] = [];
  for (let s = 0; s < NST; s++) { const [a, b] = unitRange('cd', s); n.push(b - a || (cdDelegateRow(s) >= 0 ? 1 : 0)); }
  for (let f = 0; f < nf; f++) d1[f] = u[f] < no.length ? no[u[f]] || 1 : 0;
  const isl = islands(); return { congress: 119, n, d1, d2: new Int16Array(nf), f2: new Float32Array(nf), xi: new Int32Array(0), xd: new Int16Array(0), xf: new Float32Array(0), basis: basisOf(), near: new Int32Array(0),
    grade: n.map((_, s) => (isl.has(s) ? 'd' : 'o')), flags: n.map((_, s) => (isl.has(s) ? 'no_faces' : cdDelegateRow(s) >= 0 ? 'delegate' : '')) };
}
/** A lap nélküli szigetterületek (a 111. Kongresszus jeleiből: ott mind a négynek van helye). */
const islands = (): Set<number> => new Set(Object.entries(P.P['111'].fl).filter(([, k]) => k === 'no_faces').map(([s]) => +s));

/** A csomag fejléce (források, státuszok). */
export function histGeoMeta(): HistGeoMeta { return P.meta; }
/** Egy oszlop (pl. `p.d1`, `lc.share`) forrásazonosítói. */
export function histGeoSourcesOf(column: string): string[] {
  let best = ''; for (const k of Object.keys(P.meta.src)) if ((column === k || column.startsWith(k + '.')) && k.length > best.length) best = k;
  return best ? P.meta.src[best] : [];
}
/** A Lewis–DeVine–Pitcher–Martis-gyűjtemény hivatkozása; ahol a 117. Kongresszus észak-karolinai körzetei megjelennek, ezt fel kell tüntetni. */
export function histLinesCitation(): string { return P.meta.cite.lewis; }
/** Azok a Kongresszusok, amelyeknek a körzetbeosztása megvan. */
export function histPlanCongresses(): number[] { return [...Object.keys(P.P).map(Number), 119].sort((a, b) => a - b); }
/** Egy Kongresszus körzetbeosztása a kezdőnapon (107, 111, 115, 117, 119); más számra `RangeError`. */
export function histPlan(congress: number): HistPlan {
  let p = plans.get(congress); if (p) return p;
  if (congress === 119) p = plan119();
  else {
    const r = rawPlan(congress), nf = faceCount(), pop = facePop20(), d1 = new Int16Array(nf), d2 = new Int16Array(nf), f2 = new Float32Array(nf), g = col(r.g), v = col(r.v), share = (f: number, x: number): number => x / (pop[f] || 1e4);
    let at = 0, d = 0; for (let k = 0; k < g.length; k++) { d1.fill(d, at, at + g[k]); at += g[k]; d += v[k]; } d1.fill(d, at);
    const si = col(r.si), sd = col(r.sd), sv = col(r.sv); for (let k = 0; k < si.length; k++) { const f = si[k]; d2[f] = sd[k]; f2[f] = share(f, sv[k]); }
    const xi = i32(r.xi), xv = col(r.xv);
    p = { congress, n: r.n, d1, d2, f2, xi, xd: i16(r.xd), xf: Float32Array.from(xv, (x, k) => share(xi[k], x)), basis: basisOf(), near: i32(r.near),
      grade: Array.from(r.gr, (c) => (c === '-' ? '' : c)), flags: r.n.map((_, s) => r.fl[s] ?? '') };
  }
  plans.set(congress, p); return p;
}
/** Egy lap részei csökkenő arány szerint; az arányok összege 1. Üres, ha a lap egyik körzethez sem tartozik (119. Kongresszus, vízterület). */
export function histFaceParts(congress: number, face: number): { no: number; share: number }[] {
  const p = histPlan(congress); if (!p.d1[face]) return []; const out = [{ no: p.d1[face], share: 1 }]; if (!p.d2[face]) return out;
  const add = (no: number, share: number): void => { out.push({ no, share }); out[0].share -= share; }; add(p.d2[face], p.f2[face]);
  let a = 0, b = p.xi.length; while (a < b) { const m = (a + b) >> 1; if (p.xi[m] < face) a = m + 1; else b = m; }
  for (; a < p.xi.length && p.xi[a] === face; a++) add(p.xd[a], p.xf[a]);
  return out;
}
/** Egy lap körzetbesorolásának minősége: a tagállam vonalainak betűje, a legközelebbi körzethez sorolt (`near`) lapoknál `d`; '' = a lap egyik körzethez sem tartozik. */
export function histFaceGrade(congress: number, face: number): string { const p = histPlan(congress); return !p.d1[face] ? '' : p.near.includes(face) ? 'd' : p.grade[faceUnits('st')[face]]; }
/** Olyan részek, amelyekkel egy körzet lakatlan tömbökkel (vagy a terület egy húszezredénél kisebb darabbal) nyúlik be egy lapba: arányuk 0, ezért a `histPlan` nem sorolja fel őket. Lapindex szerint növekvő. */
export function histEmptyParts(congress: number): { face: number; no: number }[] { if (congress === 119) return []; const r = rawPlan(congress), d = col(r.ed); return Array.from(col(r.ei), (face, k) => ({ face, no: d[k] })); }
/** Egy Kongresszus körzetei tagállam, majd szám szerint; a küldötti helyek is. */
export function histDistricts(congress: number): HistDistrict[] {
  let l = dists.get(congress); if (l) return l;
  const p = histPlan(congress), S = stateUnits(); let pop: ArrayLike<number>;
  if (congress === 119) {
    const at = [0]; for (const k of p.n) at.push(at[at.length - 1] + k);
    const a = new Float64Array(at[NST]), fp = facePop20(), st = faceUnits('st'); for (let f = 0; f < fp.length; f++) if (p.d1[f]) a[at[st[f]] + p.d1[f] - 1] += fp[f];
    for (const s of islands()) a[at[s]] = pop2020('st')[s];
    pop = a;
  } else pop = col(rawPlan(congress).pop);
  l = []; for (let st = 0; st < NST; st++) for (let no = 1; no <= p.n[st]; no++) {
    const one = p.n[st] === 1, delegate = cdDelegateRow(st) >= 0, two = String(no).padStart(2, '0');
    l.push({ st, no, label: S[st].usps + '-' + (one ? 'AL' : two), geoid: S[st].fips + (delegate ? '98' : one ? '00' : two), pop20: pop[l.length], grade: p.grade[st], flag: p.flags[st], delegate });
  }
  dists.set(congress, l); return l;
}
/** Egy tagállam határvonalainak forrásazonosítói; üres = nincs hely. A szigetterületeknél a helylista és a népesség forrása. */
export function histPlanSources(congress: number, st: number): string[] {
  const p = histPlan(congress), g = p.grade[st]; if (!g) return []; if (g === 'd') return ['leg', 'ia20'];
  if (congress === 119) return ['bef119'];
  return p.flags[st] === 'nc117_one_source' ? ['lewis_nc117'] : congress === 107 ? ['sf1geo2000', 'rel0010', 'rel1020', 'prevgenz107'] : [rawPlan(congress).src];
}
/** Körzethatár-változás két egymást követő Kongresszus között. */
export interface HistLinesChange {
  from: number; to: number; st: number;
  /** Azoknak az aránya a tagállam 2020-as népességében, akiknek a körzetszáma változott (0–1); az átszámozást is változásnak veszi. Számított. */
  share: number;
  /** Hivatalosan közölt, de 0,05 % alatti kiigazítás. */
  minor: boolean;
  /** Körzetek száma előtte és utána. */
  nFrom: number; nTo: number;
}
let changes: HistLinesChange[] | null = null;
/**
 * A 107. és a 119. Kongresszus közötti határváltozások időrendben. Ami nincs a listában, az nem mérhető változás: a 111. Kongresszusig 0,5 %, utána 0,05 % alatti eltérés.
 * A lista az egész időszakot lefedi: egy korábbi kezdőnapon a kezdőnap Kongresszusánál későbbi sorok **még nem ismertek**, a motor nem használhatja fel őket.
 */
export function histLinesChanged(): HistLinesChange[] {
  if (changes) return changes;
  const L = P.lc, f = col(L.f), st = col(L.st), s = col(L.s), m = col(L.m), a = col(L.a), b = col(L.b);
  return (changes = Array.from(f, (from, k) => ({ from, to: from + 1, st: st[k], share: s[k] / 1e5, minor: m[k] === 1, nFrom: a[k], nTo: b[k] })));
}
