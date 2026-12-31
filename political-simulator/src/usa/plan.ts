/**
 * Körzetbeosztások olvasása (alapfájl, nem modul): a `UsPlan` tömörített oszlopainak kibontása és a lapok–körzetek megfeleltetése.
 * Tiszta függvények az állapot és az adatcsomag fölött; számolt gyorsítótáruk a beosztás objektumához kötött (WeakMap), az állapotba nem írnak.
 * A beosztást a census.ts írja; a választói modell (voters.ts) és a térkép ezen a fájlon keresztül olvassa.
 */
import type { UsPlan, UsState } from './types.ts';
import { decQ } from './cols.ts';
import * as D from './data.ts';
import { dexp } from '../core/dmath.ts';
import { A64, dec2, get1, get2 } from './util.ts';

/** Egy tagállam lapjainak körzetbeosztása: laponként az első körzet száma (1-től), a második körzeté (0 = nincs) és a második körzetbe eső népesség aránya (0…1). A tömbök a tagállam lapjainak adatcsomagbeli sorrendjében állnak. */
export interface FaceMap { d1: Int16Array; d2: Int16Array; f2: Float32Array }
const EMPTY: FaceMap = { d1: new Int16Array(0), d2: new Int16Array(0), f2: new Float32Array(0) };

/** `cut`: a megosztott lapok listája (ritka tárolásnál); `d2`, `f2`: a sűrű tárolás kibontott oszlopai. Az első körzetek oszlopából (`of`) csak a kért tagállam része bomlik ki. */
interface PlanCache { of?: string; sp?: string; o2?: string; fr?: string; st: FaceMap[]; cut?: [number, number, number][]; d2?: Int16Array; f2?: Float64Array }
const CACHE = new WeakMap<UsPlan, PlanCache>();
/** A beosztás gyorsítótára; ha az oszlopok (egy tagállam újrarajzolása után) kicserélődtek, újra épül. */
function cacheOf(plan: UsPlan): PlanCache {
  let c = CACHE.get(plan);
  if (!c || c.of !== plan.of || c.sp !== plan.sp || c.o2 !== plan.o2 || c.fr !== plan.fr) {
    c = { of: plan.of, sp: plan.sp, o2: plan.o2, fr: plan.fr, st: [] };
    if (plan.base === 0) {
      const n = D.faceCount(), dense = plan.o2 !== undefined; if (plan.of?.length !== 2 * n || (dense && (plan.o2!.length !== 2 * n || plan.fr?.length !== n))) throw new Error('a szimulált körzetbeosztás oszlopainak hossza hibás');
      if (dense) { c.d2 = dec2(plan.o2!); c.f2 = decQ('plan.fr', plan.fr!); } else { c.cut = splitsOf(plan); for (const [f] of c.cut) if (f >= n) throw new Error('a megosztott lapok listája hibás: ' + f); }
    }
    CACHE.set(plan, c);
  }
  return c;
}
/** A megosztott lapok: [a lap sorszáma, a második körzet száma, az oda eső népesség aránya 1/63 lépésekben], lapsorszám szerint; a ritka (`sp`) és a sűrű (`o2`, `fr`) tárolást egyaránt olvassa. */
export function splitsOf(p: Pick<UsPlan, 'sp' | 'o2' | 'fr'>): [number, number, number][] {
  const out: [number, number, number][] = []; if (p.sp !== undefined) { const at = (i: number): number => get1(p.sp!, i); for (let i = 0; i + 5 < p.sp.length; i += 6) out.push([at(i) * 4096 + at(i + 1) * 64 + at(i + 2), at(i + 3) * 64 + at(i + 4), at(i + 5)]); return out; }
  const d = dec2(p.o2 ?? ''); for (let i = 0; i < d.length; i++) if (d[i] > 0) { const q = get1(p.fr!, i); if (q > 0) out.push([i, d[i], q]); } return out;
}
/** A ritka lista (`sp`, lapsorszám szerint növekvő, hat jel laponként) azon szakasza, amely az `a` ≤ lap < `b` lapokra vonatkozik: [kezdet, vég] jelben. */
export function splitRange(sp: string, a: number, b: number): [number, number] {
  const at = (x: number): number => { let lo = 0, hi = sp.length / 6; while (lo < hi) { const m = (lo + hi) >> 1, i = 6 * m; if (get1(sp, i) * 4096 + get1(sp, i + 1) * 64 + get1(sp, i + 2) < x) lo = m + 1; else hi = m; } return 6 * lo; };
  return [at(a), at(b)];
}
/** A megosztott lapok listája a tárolt, ritka alakban. */
export const packSplits = (a: readonly (readonly [number, number, number])[]): string => { let s = ''; for (const [f, d, q] of a) s += A64[f >> 12] + A64[(f >> 6) & 63] + A64[f & 63] + A64[d >> 6] + A64[d & 63] + A64[q]; return s; };
/**
 * Egy tagállam lap–körzet megfeleltetése. Dokumentált beosztásnál (`base` 1) az adatcsomag rétegéből: `y` ≥ 2026 a 120. Kongresszus körzetei, korábban a 119. Kongresszuséi; szimuláltnál (`base` 0) az oszlopokból.
 * Határok nélküli beosztásnál (`base` 2) és a lapokkal nem fedett szigetterületeken üres tömbök: a hívó ott a tagállam alapértékére és a körzet eltérésére (`ln`) támaszkodik. Nem módosítandó.
 * Az egyetlen (at-large) körzet és a küldötti terület száma 1.
 */
export function faceMap(us: UsState, plan: UsPlan, st: number): FaceMap {
  void us; if (plan.base === 2) return EMPTY;
  const c = cacheOf(plan); if (c.st[st]) return c.st[st];
  const f = D.facesOf('st', st), n = f.length, m: FaceMap = { d1: new Int16Array(n), d2: new Int16Array(n), f2: new Float32Array(n) };
  if (plan.base === 1) {
    const k = plan.y >= 2026 ? 'cd' : 'cd119', col = D.faceCols()[k], no = D.districtCols(k).no;
    for (let i = 0; i < n; i++) { const d = col[f[i]]; m.d1[i] = d < no.length ? Math.max(1, no[d]) : 1; }
  } else {
    const of = plan.of!, { cut, d2, f2 } = c; for (let i = 0; i < n; i++) m.d1[i] = Math.max(0, get2(of, f[i]));
    if (cut) { const lo = n ? f[0] : 0, hi = n ? f[n - 1] : -1; for (const [x, d, q] of cut) if (x >= lo && x <= hi && d > 0 && q > 0) { const i = f[x - lo] === x ? x - lo : f.indexOf(x); if (i >= 0) { m.d2[i] = d; m.f2[i] = q / 63; } } }
    else for (let i = 0; i < n; i++) if (d2![f[i]] > 0 && f2![f[i]] > 0) { m.d2[i] = d2![f[i]]; m.f2[i] = f2![f[i]]; }
  }
  return (c.st[st] = m);
}
/** A jelöltállításkor és a megadott napon tartott választáson érvényes kongresszusi beosztás (az elfogadott új beosztás a `from` naptól) */
export function planAt(us: UsState, day: number): UsPlan { const nx = us.geo.nx; return nx && day >= nx.from ? nx.cd : us.geo.cd; }

/**
 * A tagállam lapjainak népessége. Dokumentált beosztásnál a 2020-as népszámlálás (ezen egyensúlyozták ki a körzeteket); szimuláltnál a modell folyó becslése:
 * a lap 2020-as népessége a megye 2020–2025-ös dokumentált és azóta szimulált növekedésével (a megyén belüli arányokat a modell állandónak veszi).
 */
function facePops(us: UsState, plan: UsPlan, st: number): Float64Array {
  const f = D.facesOf('st', st), F = D.faceCols(), out = new Float64Array(f.length);
  for (let i = 0; i < f.length; i++) out[i] = F.pop20[f[i]];
  if (plan.base !== 0) return out;
  const C = D.countyCols(), k = countyGrowth(us);
  for (let i = 0; i < f.length; i++) { const c = F.cty[f[i]], a = C.pop20[c], b = C.pop25[c]; if (a > 0 && b > 0) out[i] *= b / a; out[i] *= k[c]; }
  return out;
}
const GROWTH = new WeakMap<UsState, { pg: string; k: Float64Array }>();
/** A megyék 2025 óta szimulált növekedési szorzója (`exp` a `cty.pg` oszlopból). Világonként egy számolt tömb, érvényes, amíg az oszlop szövege azonos; nem módosítandó. */
export function countyGrowth(us: UsState): Float64Array {
  const o = GROWTH.get(us); if (o && o.pg === us.cty.pg) return o.k;
  const k = decQ('cty.pg', us.cty.pg); for (let c = 0; c < k.length; c++) k[c] = dexp(k[c]); GROWTH.set(us, { pg: us.cty.pg, k }); return k;
}

/** A körzetek népessége egy tagállamban a beosztás és a lapok népessége szerint (index: körzetszám − 1). */
export function districtPops(us: UsState, plan: UsPlan, st: number): number[] {
  const m = faceMap(us, plan, st), p = facePops(us, plan, st), n = m.d1.length ? Math.max(plan.n[st] ?? 0, 1) : plan.n[st] ?? 0, out: number[] = new Array(n).fill(0);
  if (plan.base === 2) return out;
  for (let i = 0; i < m.d1.length; i++) {
    const a = m.d1[i] - 1, b = m.d2[i] - 1, q = b >= 0 ? p[i] * m.f2[i] : 0;
    if (a >= 0 && a < n) out[a] += p[i] - q;
    if (b >= 0 && b < n) out[b] += q;
  }
  return out;
}
/** A beosztás ellenőrzése egy tagállamra: minden lap körzethez tartozik, a körzetszámok 1…n, a népességi eltérés a megengedett határon belül; a hibák listája (üres = rendben). */
export function planErrors(us: UsState, plan: UsPlan, st: number, tol: number): string[] {
  const out: string[] = [], id = D.stInfo(st).usps, n = plan.n[st] ?? 0; if (n < 1 || plan.base === 2) return out;
  const m = faceMap(us, plan, st), used = new Uint8Array(n + 1); let none = 0, wrong = 0, same = 0;
  for (let i = 0; i < m.d1.length; i++) {
    const a = m.d1[i], b = m.d2[i];
    if (a < 1) none++; else if (a > n) wrong++; else used[a] = 1;
    if (b > n) wrong++; else if (b > 0) used[b] = 1;
    if (b > 0 && b === a) same++;
  }
  if (none) out.push(`${id}: ${none} lap nem tartozik körzethez`);
  if (wrong) out.push(`${id}: ${wrong} lap körzetszáma nagyobb a körzetek számánál (${n})`);
  if (same) out.push(`${id}: ${same} megosztott lap két fele azonos körzetben van`);
  for (let d = 1; d <= n; d++) if (!used[d]) out.push(`${id}: a(z) ${d}. körzethez nem tartozik lap`);
  const p = districtPops(us, plan, st); let s = 0; for (const x of p) s += x;
  if (!(s > 0)) { out.push(`${id}: a beosztás népessége nulla`); return out; }
  p.forEach((x, i) => { const e = (x * n) / s - 1; if (Math.abs(e) > tol) out.push(`${id}: a(z) ${i + 1}. körzet népessége ${(e * 100).toFixed(2)} százalékkal tér el az átlagtól`); });
  return out;
}
/**
 * A régi beosztás egy körzetének megoszlása az új beosztás körzetei között a népesség szerint (a hivatalban lévő képviselő új körzetének kijelöléséhez): [új körzetszám, népességarány] csökkenő sorrendben.
 * A súly mindkét beosztásnál ugyanaz: a `b` beosztás szerinti népesség. Egy laponként megosztott területen a két felosztást függetlennek vesszük. Ha valamelyik beosztásnak nincsenek határai,
 * a körzet önmagának felel meg, amíg a sorszáma az új beosztásban is létezik; különben üres lista. A visszaadott lista közös (gyorsítótárból való), nem módosítandó.
 */
export function overlap(us: UsState, a: UsPlan, b: UsPlan, st: number, d: number): [number, number][] {
  const A = faceMap(us, a, st), B = faceMap(us, b, st);
  if (!A.d1.length || !B.d1.length) return d >= 1 && d <= (b.n[st] ?? 0) ? [[d, 1]] : [];
  const pg = b.base === 0 ? us.cty.pg : ''; let L = OVER.get(us); if (!L) OVER.set(us, (L = [])); let o = L[st];
  if (!o || o.pg !== pg || (o.base === 0) !== (b.base === 0) || !alike(o.A, A) || !alike(o.B, B)) o = L[st] = { A, B, base: b.base, pg, by: overlaps(A, B, facePops(us, b, st)) };
  return o.by[d] ?? [];
}
interface Overlap { A: FaceMap; B: FaceMap; base: number; pg: string; by: [number, number][][] }
/** Világonként és tagállamonként a legutóbb kérdezett beosztáspár összes megoszlása. Érvényes, amíg a két lap–körzet megfeleltetés tartalma és a népesség bemenete azonos: egy másik tagállam újrarajzolása (új beosztástárgy) így nem számoltatja újra. Az eredménye nem módosítandó. */
const OVER = new WeakMap<UsState, Overlap[]>();
/** Azonos tartalmú-e két megfeleltetés. */
function alike(x: FaceMap, y: FaceMap): boolean {
  if (x === y) return true; const n = x.d1.length; if (y.d1.length !== n) return false; for (let i = 0; i < n; i++) if (x.d1[i] !== y.d1[i] || x.d2[i] !== y.d2[i] || x.f2[i] !== y.f2[i]) return false; return true;
}
/** Minden régi körzet megoszlása egy menetben: a lapok sorrendjében összegez, mint a körzetenkénti számítás. */
function overlaps(A: FaceMap, B: FaceMap, p: Float64Array): [number, number][][] {
  const N = p.length; let na = 0, nb = 0; for (let i = 0; i < N; i++) { na = Math.max(na, A.d1[i], A.d2[i]); nb = Math.max(nb, B.d1[i], B.d2[i]); }
  const m = nb + 1, W = new Float64Array((na + 1) * m), S = new Float64Array(na + 1), add = (d: number, i: number, x: number): void => { if (!(x > 0)) return; S[d] += x; W[d * m + B.d1[i]] += x * (1 - B.f2[i]); if (B.d2[i] > 0) W[d * m + B.d2[i]] += x * B.f2[i]; };
  for (let i = 0; i < N; i++) { const d = A.d1[i], e = A.d2[i]; add(d, i, p[i] * (1 - A.f2[i])); if (e !== d) add(e, i, p[i] * A.f2[i]); }
  return Array.from(S, (s, d) => { const o: [number, number][] = []; for (let k = 1; k <= nb; k++) { const x = W[d * m + k]; if (x > 0) o.push([k, x / s]); } return o.sort((x, y) => y[1] - x[1] || x[0] - y[0]); });
}
