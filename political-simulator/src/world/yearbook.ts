/**
 * Világévkönyv: minden január 1-jén, a hónap számításai előtt egy tömör sor minden országról, a lezárt év végi állapottal.
 * Csak olvas: véletlent nem húz, a világ más mezőjéhez nem nyúl, és a szimuláció egyetlen része sem olvassa; kizárólag a krónika képernyője
 * (world/chronicle.ts) használja. Régi mentésben hiányzik: az első január 1-jén jön létre, a korábbi évekről nincs sora.
 *
 * Tárolás. Egy ország egy éve 17 nyomtatható karakter (CH); az évek sorai az országok rögzített sorrendjében (`c`) állnak egymás után.
 * Minden mutató kerekített lépésekben, vegyes alapú számként van csomagolva; a 0 kód mindenütt azt jelenti, hogy nincs adat (a tartományból
 * kilógó érték is ide kerül, mert a levágott szám hamis volna). A vezető személye és a vezető kormánypárt csak változáskor kap bejegyzést.
 */
import type { Country, World } from './types.ts';
import { ymd } from '../core/calendar.ts';
import { isResidual } from './residual.ts';
import { scores } from '../polity/dims.ts';
import { isNation } from '../usa/util.ts';

export interface Yearbook {
  /** a tárolás változata */ v: 1;
  /** az első sor éve; a sorok hézag nélkül követik egymást (kimaradt évnél üres szöveg áll) */ y0: number;
  /** az országok sorrendje */ c: string[];
  /** évenként az összes ország csomagolt mutatói */ r: string[];
  /** a vezető (kormányfő, ahol nincs: államfő) változásai országonként: [év − y0, név, 1 = valós személy] */ l: Record<string, ([number, string] | [number, string, 1])[]>;
  /** a vezető kormánypárt változásai országonként: [év − y0, a párt sorszáma a `p` táblában; −1 = nincs kormányzó párt] */ g: Record<string, [number, number][]>;
  /** pártok, amelyek valaha vezették a kormányt: [rövid név, szín] */ p: [string, string][];
  /** a külföldi pártok legutóbb látott névsora országonként: [azonosító az országkód nélkül, név, alakulás éve (0: a kezdőnapon már létezett)] */ m: Record<string, [string, string, number][]>;
  /** megszűnt vagy beolvadt külföldi pártok: [ország sorszáma, név, alakulás éve (0: a kezdőnapon már létezett), az az év, amelynek a végére eltűnt] */ e: [number, string, number, number][];
}

/** Egy ország egy évi sora; a hiányzó érték null. Az arányok tizedes törtek (0,03 = 3%), a GDP/fő ezer USD, a népesség millió fő. */
export interface YbRow { regime: number | null; dem: number | null; sat: number | null; stab: number | null; growth: number | null; unemp: number | null; infl: number | null; debt: number | null; gdppc: number | null; pop: number | null }

/** a nyomtatható ASCII-jelek a két, JSON-ban két bájtot foglaló jel (" és \) nélkül */
const AB = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).filter((c) => c !== '"' && c !== '\\').join('');
const N = AB.length, CODE = new Int16Array(128).fill(-1);
for (let i = 0; i < N; i++) CODE[AB.charCodeAt(i)] = i;
/** egy mutató: `lo` a legkisebb érték, `st` a lépésköz, `n` a lépések száma; `f`: öt értékes jegyű lebegőpontos szám 0,0001 és 10 000 között */
interface Ch { k: keyof YbRow; n: number; lo?: number; st?: number; f?: 1 }
const F = 90000 * 8;
/** a csomagok: karakterszám és az együtt tárolt mutatók */
const GROUPS: [number, Ch[]][] = [
  [4, [{ k: 'regime', n: 6, lo: 0, st: 1 }, { k: 'dem', n: 201, lo: 0, st: 0.005 }, { k: 'sat', n: 201, lo: 0, st: 0.5 }, { k: 'stab', n: 201, lo: 0, st: 0.005 }]],
  [3, [{ k: 'growth', n: 1000, lo: -0.5, st: 0.001 }, { k: 'unemp', n: 750, lo: 0, st: 0.001 }]],
  [2, [{ k: 'infl', n: 8600, lo: -0.3, st: 0.001 }]],
  [2, [{ k: 'debt', n: 8600, lo: 0, st: 0.001 }]],
  [3, [{ k: 'gdppc', n: F, f: 1 }]],
  [3, [{ k: 'pop', n: F, f: 1 }]],
];
export const CH = GROUPS.reduce((a, g) => a + g[0], 0);
const code = (c: Ch, x: number): number => {
  if (!Number.isFinite(x)) return 0;
  if (!c.f) { const i = Math.round((x - c.lo!) / c.st!); return i < 0 || i >= c.n ? 0 : i + 1; }
  if (x < 1e-4) return 0;
  let e = 0, m = x * 1e4; while (m >= 10 && e < 8) { m /= 10; e++; }
  let d = Math.round(m * 1e4); if (d === 100000) { d = 10000; e++; }
  return e > 7 ? 0 : e * 90000 + (d - 10000) + 1;
};
const value = (c: Ch, i: number): number | null => {
  if (!i) return null; i--;
  if (!c.f) return Math.round((c.lo! + i * c.st!) * 1e6) / 1e6;
  const e = Math.floor(i / 90000), d = (i % 90000) + 10000; return Number(`${d}e${e - 8}`);
};
/** egy sor csomagolása és kibontása (a tesztek is ezt ellenőrzik) */
export function packRow(r: YbRow): string {
  let o = '';
  for (const [w, chs] of GROUPS) { let x = 0; for (const c of chs) { const v = r[c.k]; x = x * (c.n + 1) + (v === null ? 0 : code(c, v)); } let s = ''; for (let i = 0; i < w; i++) { s = AB[x % N] + s; x = Math.floor(x / N); } o += s; }
  return o;
}
export function unpackRow(s: string, at = 0): YbRow {
  const o = {} as YbRow;
  for (const [w, chs] of GROUPS) { let x = 0; for (let i = 0; i < w; i++) x = x * N + CODE[s.charCodeAt(at++)]; for (let i = chs.length - 1; i >= 0; i--) { const c = chs[i]; o[c.k] = value(c, x % (c.n + 1)); x = Math.floor(x / (c.n + 1)); } }
  return o;
}

/** A vezető kormánypárt: a játszott országban a kormány első pártja, másutt a legtöbb mandátumú kormánypárt. */
export function leadParty(w: World, c: Country): { id: string; short: string; color: string } | null {
  if (isNation(w, c.id)) { const id = w.nation.government?.parties[0]; return w.nation.parties.find((p) => p.id === id) ?? null; }
  let b: Country['parties'][number] | null = null; for (const p of c.parties) if (p.inGov && (!b || p.seats > b.seats)) b = p; return b;
}
/** A vezető neve; `real`: a kezdőnapon dokumentált, valós személy. */
export function leaderName(w: World, c: Country): { name: string; real: boolean } | null {
  if (isNation(w, c.id)) { const a = w.nation.government && w.nation.actors[w.nation.government.pm]; return a ? { name: a.name, real: !!a.q } : null; }
  return c.leader ? { name: c.leader, real: !!c.leaderQ } : null;
}
export const rowOf = (c: Country): YbRow => ({ regime: c.pol ? c.pol.regime : null, dem: c.pol ? scores(c.pol.i).dem : null, sat: c.satisfaction, stab: c.stability, growth: c.eco.growth, unemp: c.eco.unemp, infl: c.eco.infl, debt: c.eco.debt, gdppc: c.eco.real / c.demo.pop, pop: c.demo.pop });
const EMPTY: YbRow = { regime: null, dem: null, sat: null, stab: null, growth: null, unemp: null, infl: null, debt: null, gdppc: null, pop: null };

/** A naptári év első napján lezárja az előző évet. Más napon nem csinál semmit. */
export function stepYearbook(w: World): void {
  const t = ymd(w.day); if (t.m !== 1 || t.d !== 1) return; const y = t.y - 1;
  const B = (w.yb ??= { v: 1, y0: y, c: Object.keys(w.countries).sort(), r: [], l: {}, g: {}, p: [], m: {}, e: [] });
  const at = y - B.y0; if (at < B.r.length) return; while (B.r.length < at) B.r.push('');
  const pi = new Map(B.p.map((p, i) => [p[0] + p[1], i])); let s = '';
  B.c.forEach((id, ci) => {
    const c = w.countries[id]; if (!c) { s += packRow(EMPTY); return; } s += packRow(rowOf(c));
    const L = leaderName(w, c), l = (B.l[id] ??= []), ll = l[l.length - 1], nm = L?.name ?? ''; if (!ll || ll[1] !== nm) l.push(L?.real ? [at, nm, 1] : [at, nm]);
    const P = leadParty(w, c), g = (B.g[id] ??= []), k = P ? P.short + P.color : ''; let i = -1;
    if (P) { const q = pi.get(k); if (q === undefined) { i = B.p.length; B.p.push([P.short, P.color]); pi.set(k, i); } else i = q; } if (!g.length || g[g.length - 1][1] !== i) g.push([at, i]);
    if (isNation(w, id)) { delete B.m[id]; return; } // a játszott ország pártjait a `nation.parties` megőrzi
    const cut = (x: string): string => (x.startsWith(id + '-') ? x.slice(id.length + 1) : x), now = new Set(c.parties.map((p) => cut(p.id)));
    for (const p of B.m[id] ?? []) if (!now.has(p[0])) B.e.push([ci, p[1], p[2], y]);
    B.m[id] = c.parties.filter((p) => !isResidual(p)).map((p) => [cut(p.id), p.name, p.born ? ymd(p.born).y : 0]);
  });
  B.r.push(s);
}
/** egy ország egy évi sora; null, ha arról az évről nincs bejegyzés */
export function ybRow(w: World, id: string, y: number): YbRow | null { const B = w.yb, i = B ? B.c.indexOf(id) : -1, s = B?.r[y - B.y0]; return !B || i < 0 || !s ? null : unpackRow(s, i * CH); }
/** a változáslista utolsó, az adott évben már érvényes eleme */
export const ybAt = <T extends [number, ...unknown[]]>(l: T[] | undefined, at: number): T | null => { let o: T | null = null; for (const x of l ?? []) { if (x[0] > at) break; o = x; } return o; };
/** a lefedett évek [első, utolsó]; null, ha nincs évkönyv */
export const ybYears = (w: World): [number, number] | null => (w.yb?.r.length ? [w.yb.y0, w.yb.y0 + w.yb.r.length - 1] : null);
