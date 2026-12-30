// lean.json építője: dokumentált megyei elnökválasztási eredmények (2000–2024) + illesztett pártmodell (modellbecslés).
// Futtatás:  node tools/data/us/build-lean.mjs          (részletes diagnosztikával: LEAN_DIAG=1 node tools/data/us/build-lean.mjs)
// Előtte:    python3 -I tools/data/us/stage/election-results/stage_lean_extras.py <raw> <stage>   (lásd README-lean.md)
// Bemenet: a közös stage-táblák (spine, faces_blocks), az election-results és a census-people család stage-fájljai, valamint
// a 2026-os képviselőházi kutatási tábla. Kimenet: data/usa/lean.json (≤ 300 000 bájt) és rövid jelentés a szabványos kimeneten.
// Minden számítás determinisztikus: saját exp/log (a src/core/dmath.ts másolata), rögzített bejárási sorrend, nincs véletlen.
import fs from 'node:fs';
import path from 'node:path';
import { encInts, csv, spine, write, must, STAGE, RESEARCH } from './codec.mjs';

const ER = path.join(STAGE, 'election-results'), CP = path.join(STAGE, 'census-people');
const DIAG = process.env.LEAN_DIAG === '1';
const YEARS = [2000, 2004, 2008, 2012, 2016, 2020, 2024], NY = YEARS.length, Y16 = 4, Y20 = 5, Y24 = 6;
const say = (...a) => console.log(...a);

// ---------- determinisztikus elemi függvények (a src/core/dmath.ts szó szerinti megfelelői)
const LN2 = 0.6931471805599453, LN10 = 2.302585092994046, dv = new DataView(new ArrayBuffer(8));
function dexp(x) {
  if (x > 700) x = 700; if (x < -700) return 0;
  const k = Math.round(x / LN2), r = x - k * LN2; let term = 1, sum = 1;
  for (let i = 1; i < 14; i++) { term = (term * r) / i; sum += term; }
  let p = 1, b = k < 0 ? 0.5 : 2, n = Math.abs(k);
  while (n > 0) { if (n & 1) p *= b; b *= b; n >>= 1; }
  return sum * p;
}
function dlog(x) {
  if (!(x > 0)) return x === 0 ? -745 : NaN;
  dv.setFloat64(0, x); let hi = dv.getUint32(0), e = ((hi >>> 20) & 0x7ff) - 1023;
  if (e === -1023) return dlog(x * 18014398509481984) - 54 * LN2;
  hi = (hi & 0x000fffff) | 0x3ff00000; dv.setUint32(0, hi); let m = dv.getFloat64(0);
  if (m > 1.4142135623730951) { m /= 2; e++; }
  const t = (m - 1) / (m + 1), t2 = t * t; let s = 0, p = t;
  for (let i = 1; i < 26; i += 2) { s += p / i; p *= t2; }
  return 2 * s + e * LN2;
}
const sig = (x) => 1 / (1 + dexp(-x));
const lgt = (p) => dlog(p / (1 - p));
const log10 = (x) => dlog(x) / LN10;
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const num = (s) => (s === '' || s === undefined ? NaN : +s);
const sum = (a) => { let s = 0; for (const x of a) s += x; return s; };
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/** Legnagyobb maradék módszere: nem negatív valós számok egészre kerekítése úgy, hogy az összeg pontosan `total` legyen. */
function lr(vals, total) {
  const s = sum(vals), out = new Array(vals.length).fill(0);
  if (!(s > 0)) { must(total === 0, 'lr: nulla súlyok mellett nem nulla összeg'); return out; }
  const fr = []; let left = total;
  for (let i = 0; i < vals.length; i++) { const x = (vals[i] * total) / s, f = Math.floor(x); out[i] = f; left -= f; fr.push([x - f, i]); }
  fr.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < left; k++) out[fr[k][1]]++;
  return out;
}
/** κ keresése: Σ n_i·σ(base_i + κ) = target (monoton; Newton-lépés felezéses védelemmel). */
function shiftFor(n, base, target) {
  let tot = 0; for (let i = 0; i < n.length; i++) tot += n[i];
  if (!(tot > 0)) return 0;
  must(target > 0 && target < tot, `shiftFor: a cél (${target}) kívül esik a (0, ${tot}) tartományon`);
  let lo = -40, hi = 40, k = 0;
  for (let it = 0; it < 200; it++) {
    let g = -target, d = 0;
    for (let i = 0; i < n.length; i++) { if (!n[i]) continue; const p = sig(base[i] + k); g += n[i] * p; d += n[i] * p * (1 - p); }
    if (Math.abs(g) <= 1e-10 * tot) return k;
    if (g > 0) hi = k; else lo = k;
    let nk = d > 0 ? k - g / d : NaN;
    if (!(nk > lo && nk < hi)) nk = (lo + hi) / 2;
    if (nk === k) return k;
    k = nk;
  }
  return k;
}
/** Szimmetrikus pozitív definit egyenletrendszer megoldása Cholesky-felbontással (A alsó háromszögét olvassa). */
function cholSolve(A, b) {
  const p = b.length, L = Array.from({ length: p }, () => new Float64Array(p));
  for (let a = 0; a < p; a++) { const La = L[a]; for (let c = 0; c <= a; c++) {
    let s = A[a][c]; const Lc = L[c]; for (let k = 0; k < c; k++) s -= La[k] * Lc[k];
    if (a === c) { must(s > 1e-10 * A[a][a], 'Cholesky: szinguláris mátrix (oszlop ' + a + ')'); La[a] = Math.sqrt(s); } else La[c] = s / Lc[c];
  } }
  const z = new Float64Array(p), x = new Float64Array(p);
  for (let a = 0; a < p; a++) { let s = b[a]; for (let k = 0; k < a; k++) s -= L[a][k] * z[k]; z[a] = s / L[a][a]; }
  for (let a = p - 1; a >= 0; a--) { let s = z[a]; for (let k = a + 1; k < p; k++) s -= L[k][a] * x[k]; x[a] = s / L[a][a]; }
  return x;
}
/** Súlyozott legkisebb négyzetek normálegyenlettel. X: sorok tömbje (p hosszú), y, w. */
function wls(X, y, w, allowEmpty = false) {
  const n = X.length, p = X[0].length, A = Array.from({ length: p }, () => new Float64Array(p)), b = new Float64Array(p);
  for (let i = 0; i < n; i++) { const x = X[i], wi = w[i]; for (let a = 0; a < p; a++) { const xa = x[a] * wi; if (!xa) continue; b[a] += xa * y[i]; for (let c = 0; c <= a; c++) A[a][c] += xa * x[c]; } }
  if (allowEmpty) for (let a = 0; a < p; a++) if (A[a][a] === 0) A[a][a] = 1; // megfigyelés nélküli állandó (keresztellenőrzésnél): együtthatója 0
  return cholSolve(A, b);
}
const dot = (x, b) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * b[i]; return s; };
/** Illeszkedési mutatók: súlyozott R², maradék szórás (logit), RMSE részarányban. */
function fitStats(X, y, w, beta) {
  let sw = 0, sy = 0; for (let i = 0; i < y.length; i++) { sw += w[i]; sy += w[i] * y[i]; }
  const ybar = sy / sw; let sst = 0, sse = 0, sp = 0;
  for (let i = 0; i < y.length; i++) { const p = dot(X[i], beta), e = y[i] - p; sst += w[i] * (y[i] - ybar) ** 2; sse += w[i] * e * e; sp += w[i] * (sig(p) - sig(y[i])) ** 2; }
  return { r2: 1 - sse / sst, sd: Math.sqrt(sse / sw), rmse: Math.sqrt(sp / sw) };
}
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
/** K-szoros keresztellenőrzés (a részeket a kulcs hash-e jelöli ki): a kihagyott részre adott előrejelzés R²-e. */
function cvR2(X, y, w, keys, K = 5, allowEmpty = false) {
  const fold = keys.map((k) => fnv(k) % K); let sse = 0;
  for (let h = 0; h < K; h++) {
    const tr = []; for (let i = 0; i < y.length; i++) if (fold[i] !== h) tr.push(i);
    const b = wls(tr.map((i) => X[i]), tr.map((i) => y[i]), tr.map((i) => w[i]), allowEmpty);
    for (let i = 0; i < y.length; i++) if (fold[i] === h) sse += w[i] * (y[i] - dot(X[i], b)) ** 2;
  }
  let sw = 0, sy = 0; for (let i = 0; i < y.length; i++) { sw += w[i]; sy += w[i] * y[i]; }
  let sst = 0; for (let i = 0; i < y.length; i++) sst += w[i] * (y[i] - sy / sw) ** 2;
  return 1 - sse / sst;
}
function corr(a, b, w) {
  let sw = 0, ma = 0, mb = 0; for (let i = 0; i < a.length; i++) { const wi = w ? w[i] : 1; sw += wi; ma += wi * a[i]; mb += wi * b[i]; } ma /= sw; mb /= sw;
  let saa = 0, sbb = 0, sab = 0; for (let i = 0; i < a.length; i++) { const wi = w ? w[i] : 1; saa += wi * (a[i] - ma) ** 2; sbb += wi * (b[i] - mb) ** 2; sab += wi * (a[i] - ma) * (b[i] - mb); }
  return { r: sab / Math.sqrt(saa * sbb), slope: sab / saa, icpt: mb - (sab / saa) * ma };
}
function ranks(a) {
  const ix = a.map((_, i) => i).sort((i, j) => a[i] - a[j] || i - j), r = new Array(a.length);
  for (let i = 0; i < ix.length;) { let j = i; while (j + 1 < ix.length && a[ix[j + 1]] === a[ix[i]]) j++; for (let k = i; k <= j; k++) r[ix[k]] = (i + j) / 2; i = j + 1; }
  return r;
}
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const rms = (a) => Math.sqrt(sum(a.map((x) => x * x)) / a.length);
const maxAbs = (a) => { let m = 0; for (const x of a) m = Math.max(m, Math.abs(x)); return m; };

// ---------- közös sorrendek, felületdarabok (face)
const sp = spine();
const NST = sp.st.length, NC = sp.cty.length, NCD = 435;
must(NST === 56 && NC === 3235 && sp.cd120.length === NCD && sp.cd119.length === NCD && sp.sldu.length === 1958 && sp.sldl.length === 4873, 'spine: váratlan elemszámok');
const stIdx = new Map(sp.st.map((s, i) => [s.fips, i])), uspsIdx = new Map(sp.st.map((s, i) => [s.usps, i]));
const ctyIdx = new Map(sp.cty.map((c, i) => [c, i]));
const LAY = { cd120: new Map(sp.cd120.map((c, i) => [c, i])), cd119: new Map(sp.cd119.map((c, i) => [c, i])), sldu: new Map(sp.sldu.map((c, i) => [c, i])), sldl: new Map(sp.sldl.map((c, i) => [c, i])) };
const LAYERS = ['cd120', 'cd119', 'sldu', 'sldl'];
// A Census Bureau kilenc körzete (division), tagállami FIPS szerint; 0 = terület.
const DIVS = { 1: '09 23 25 33 44 50', 2: '34 36 42', 3: '17 18 26 39 55', 4: '19 20 27 29 31 38 46', 5: '10 11 12 13 24 37 45 51 54', 6: '01 21 28 47', 7: '05 22 40 48', 8: '04 08 16 30 32 35 49 56', 9: '02 06 15 41 53' };
const divOfFips = new Map(); for (const [d, s] of Object.entries(DIVS)) for (const f of s.split(' ')) divOfFips.set(f, +d);
const stDiv = sp.st.map((s) => divOfFips.get(s.fips) ?? 0);
must(stDiv.filter((d) => d > 0).length === 51, 'körzetbesorolás: 50 tagállam + DC');
const ctySt = sp.cty.map((c) => stIdx.get(c.slice(0, 2)));
const votes = (i) => stDiv[ctySt[i]] > 0; // van-e elnökválasztás a megyében (50 tagállam + DC)
for (let i = 1; i < NC; i++) must(ctySt[i] >= ctySt[i - 1], 'a megyék nincsenek tagállam szerint rendezve');

const facesRaw = csv(path.join(STAGE, 'faces_blocks.csv')), NF = facesRaw.length;
must(NF === 14441, 'faces_blocks.csv: 14 441 sor kell, van ' + NF);
const fCty = new Int32Array(NF), fPop = new Float64Array(NF), fLand = new Float64Array(NF), fSt = new Int32Array(NF);
const fLay = { cd120: new Int32Array(NF), cd119: new Int32Array(NF), sldu: new Int32Array(NF), sldl: new Int32Array(NF) };
const fKey = { cd: [], sldu: [], sldl: [] }; // az ACS-peremek kulcsai (állam + kód; üres = nincs ilyen egység)
for (let f = 0; f < NF; f++) {
  const r = facesRaw[f], st = r.county.slice(0, 2);
  fCty[f] = ctyIdx.get(r.county) ?? -1; must(fCty[f] >= 0, 'ismeretlen megye a face-táblában: ' + r.county);
  must(f === 0 || fCty[f] >= fCty[f - 1], 'a face-tábla nincs megye szerint rendezve');
  fSt[f] = stIdx.get(st); fPop[f] = +r.pop2020; fLand[f] = +r.aland_m2 / 1e6;
  for (const L of LAYERS) fLay[L][f] = LAY[L].get(st + r[L]) ?? -1;
  fKey.cd.push(st + r.cd119); fKey.sldu.push(r.sldu ? st + r.sldu : ''); fKey.sldl.push(r.sldl ? st + r.sldl : '');
}
must(sum(fPop) === 334735155, 'a face-népességek összege nem 334 735 155');
const nf = new Array(NC).fill(0), f0 = new Array(NC).fill(-1);
for (let f = 0; f < NF; f++) { if (f0[fCty[f]] < 0) f0[fCty[f]] = f; nf[fCty[f]]++; }
const cPop20 = new Float64Array(NC), cLand = new Float64Array(NC);
for (let f = 0; f < NF; f++) { cPop20[fCty[f]] += fPop[f]; cLand[fCty[f]] += fLand[f]; }
for (const L of LAYERS) { const seen = new Set(fLay[L]); seen.delete(-1); must(seen.size === sp[L].length, `${L}: nem minden körzethez tartozik face`); }

// ---------- ACS 2020–2024 peremek (megye, CD119, SLDU, SLDL, állam)
const VARS = ['pop', 'p25', 'ba', 'blk', 'his', 'asn', 'aian', 'old', 'agg', 'cvap'];
function acsRow(r) {
  const pop = num(r.pop), pci = num(r.per_capita_income);
  return { pop, p25: num(r.edu_pop25), ba: num(r.edu_ba) + num(r.edu_grad), blk: num(r.nh_black), his: num(r.hispanic), asn: num(r.nh_asian), aian: num(r.nh_aian),
    old: num(r.age_65_74) + num(r.age_75p), agg: pop > 0 ? pci * pop : 0, cvap: num(r.cvap), mhi: num(r.med_hh_income), pci };
}
const acs = {};
for (const k of ['county', 'cd', 'sldu', 'sldl', 'state']) acs[k] = new Map(csv(path.join(CP, `acs5_2024_${k}.csv`)).map((r) => [r.geoid, acsRow(r)]));
{ // hivatalos országos összegek (50 tagállam + DC): népesség és választókorú állampolgárok
  let p = 0, c = 0; for (const [g, r] of acs.state) if (g !== '72') { p += r.pop; c += r.cvap; }
  must(p === 334922499, 'ACS: az országos népesség nem 334 922 499: ' + p); must(c === 240833681, 'ACS: az országos CVAP nem 240 833 681: ' + c);
  let pc = 0; for (const [g, r] of acs.county) if (g.slice(0, 2) !== '72') pc += r.pop; must(pc === p, 'ACS: a megyék összege eltér az országostól');
}

// ---------- a modell dimenziói (nyers értékek) és a standardizálás állandói
// ba: diplomások aránya (25+), dens: log10(fő/km²), blk/his/asn/ain: nem spanyol ajkú fekete, spanyol ajkú, ázsiai, őslakos arány,
// a65: 65 évesek és idősebbek aránya, inc: ln(háztartások medián jövedelme, USD). A nevek a units.json profilkulcsai.
const DIMS = ['ba', 'dens', 'blk', 'his', 'asn', 'ain', 'a65', 'inc'], K = DIMS.length;
const rawDims = (a, dens, inc) => [a.ba / a.p25, dens, a.blk / a.pop, a.his / a.pop, a.asn / a.pop, a.aian / a.pop, a.old / a.pop, inc];
const densOf = (pop, km2) => log10(clamp(km2 > 0 ? pop / km2 : 0, 0.05, 40000));
const SHARE_DIMS = [0, 2, 3, 4, 5, 6]; // a részarány típusú dimenziók indexei
const cRaw = new Array(NC).fill(null), cAcs = new Array(NC).fill(null);
let mhiEst = 0; const incImp = []; // [megyesor, becsült medián háztartási jövedelem (dollár)] ott, ahol az ACS nem közöl mediánt
for (let i = 0; i < NC; i++) {
  const a = acs.county.get(sp.cty[i]); if (!a || !(a.pop > 0)) continue; cAcs[i] = a;
  let mhi = a.mhi;
  if (!(mhi > 0)) { // hiányzó medián: tagállami medián × az egy főre jutó jövedelmek aránya, dollárra kerekítve (a modell a kiszállított értékkel számol)
    const s = acs.state.get(sp.cty[i].slice(0, 2)); mhi = Math.round((s.mhi * a.pci) / s.pci); must(mhi > 0, 'nem becsülhető a medián jövedelem: ' + sp.cty[i]); mhiEst++; if (votes(i)) incImp.push([i, mhi]);
  }
  a.mhiUse = mhi; cRaw[i] = rawDims(a, densOf(cPop20[i], cLand[i]), dlog(mhi));
}
const dimM = new Float64Array(K), dimS = new Float64Array(K);
{ let sw = 0; const m = new Float64Array(K), q = new Float64Array(K);
  for (let i = 0; i < NC; i++) if (cRaw[i] && votes(i)) { const w = cAcs[i].pop; sw += w; for (let k = 0; k < K; k++) { m[k] += w * cRaw[i][k]; q[k] += w * cRaw[i][k] ** 2; } }
  for (let k = 0; k < K; k++) { dimM[k] = m[k] / sw; dimS[k] = Math.sqrt(q[k] / sw - dimM[k] ** 2); } }
// A kiszállított állandók kerekítettek; a modell ugyanezekkel a kerekített értékekkel számol (a játék pontosan ezt kapja).
for (let k = 0; k < K; k++) { dimM[k] = Math.round(dimM[k] * 1e5) / 1e5; dimS[k] = Math.round(dimS[k] * 1e5) / 1e5; }
const zOf = (raw) => raw.map((x, k) => (x - dimM[k]) / dimS[k]);
const cZ = cRaw.map((r) => (r ? zOf(r) : null));

// ---------- megyei elnökválasztási eredmények
const stOff = YEARS.map(() => new Map()); // hivatalos tagállami összesítés (2000: MEDSL/Clerk – az összes szavazat lent az érvényes szavazatokra javítva; 2004–2024: FEC)
for (const r of csv(path.join(ER, 'state_president_1976_2024.csv'))) { const yi = YEARS.indexOf(+r.year); if (yi >= 0) stOff[yi].set(r.state, { d: +r.dem, r: +r.rep, t: +r.total }); }
for (const m of stOff) must(m.size === 51, 'tagállami elnökválasztási tábla: évente 51 egység');
// 2000: a tagállami tábla összes szavazata a MEDSL nyers fájl `totalvotes` mezője, amely Nebraskában elírt (967 019 a jelöltsorok 697 019-es összege helyett),
// Massachusetts, Nevada és New York sorában pedig az üres és érvénytelen szavazólapokat is tartalmazza. Az összehasonlításhoz az érvényes szavazatok összege kell:
// a jelöltsorok összege e sorok nélkül (stage_lean_extras.py → lean_state_total_valid_2000.csv; ugyanez a javítás áll az elections.json `pres.fx` listájában).
// A D és az R szavazatszám változatlan; a 2000-es összes szavazatot az építő csak az alábbi ellenőrzéshez használja.
{ const fix = []; let n = 0;
  for (const r of csv(path.join(ER, 'lean_state_total_valid_2000.csv'))) {
    const o = stOff[0].get(r.state), tv = +r.total_valid; n++;
    must(YEARS[0] === 2000 && +r.year === 2000 && !!o && +r.total_staged === o.t && tv <= o.t && tv >= o.d + o.r, 'a 2000-es érvényes tagállami összeg nem illik a tagállami táblához: ' + r.state);
    if (tv !== o.t) { fix.push(r.state + ':' + (o.t - tv)); o.t = tv; }
  }
  must(n === 51 && fix.join() === 'MA:31022,NE:270000,NV:456,NY:138216', 'a 2000-es tagállami összegek javításai megváltoztak: ' + fix.join()); }
{ const tot = (yi, k) => sum([...stOff[yi].values()].map((v) => v[k]));
  must(tot(Y24, 'd') === 75017613 && tot(Y24, 'r') === 77302580 && tot(Y24, 't') === 155238302, 'FEC 2024 országos összeg eltér');
  must(tot(Y20, 'd') === 81283501 && tot(Y20, 'r') === 74223975, 'FEC 2020 országos összeg eltér');
  must(tot(Y16, 'd') === 65853514 && tot(Y16, 'r') === 62984828 && tot(Y16, 't') === 136669276, 'FEC 2016 országos összeg eltér'); }

const res = YEARS.map(() => new Array(NC).fill(null)); // {d, r, t} megyénként; null = nincs adat
const stat = YEARS.map(() => new Array(NC).fill('x')); // 'd' dokumentált, 'e' becsült, 'm' hiányzik, 'x' nincs elnökválasztás
const ctOld = YEARS.map(() => new Map()), fileSum = YEARS.map(() => new Map());
const KALAWAO = ctyIdx.get('15005'), MAUI = ctyIdx.get('15009'), BROOMFIELD = ctyIdx.get('08014');
const srcOfYear = YEARS.map(() => new Set());
for (const r of csv(path.join(ER, 'county_president_2000_2024.csv'))) {
  const yi = YEARS.indexOf(+r.year); must(yi >= 0, 'váratlan év a megyei táblában');
  const v = { d: +r.dem, r: +r.rep, t: +r.total }, st = r.fips.slice(0, 2);
  must(v.d > 0 && v.r > 0 && v.t >= v.d + v.r, 'megyei sor: hibás szavazatszám ' + r.year + ' ' + r.fips);
  srcOfYear[yi].add(r.source);
  const u = sp.st[stIdx.get(st)].usps, s = fileSum[yi].get(u) ?? { d: 0, r: 0, t: 0 }; s.d += v.d; s.r += v.r; s.t += v.t; fileSum[yi].set(u, s);
  if (r.fips === '02000') continue; // Alaszka: a megyei fájlban csak tagállami összeg van (a hivatalos tagállami értéket használjuk)
  if (st === '09' && +r.year < 2024) { ctOld[yi].set(r.fips, v); continue; } // Connecticut régi megyéi
  const i = ctyIdx.get(r.fips); must(i !== undefined, 'a megyei tábla ismeretlen egységet tartalmaz: ' + r.fips);
  must(res[yi][i] === null, 'ismétlődő megyei sor'); res[yi][i] = v; stat[yi][i] = 'd';
}
for (let yi = 0; yi < NY; yi++) {
  must([...srcOfYear[yi]].join() === (YEARS[yi] <= 2016 ? 'MEDSL' : 'fallback:tonmcg(media-scraped)'), 'a megyei tábla forrása megváltozott: ' + YEARS[yi] + ' ' + [...srcOfYear[yi]].join());
  for (let i = 0; i < NC; i++) {
    if (!votes(i)) continue;
    const st = sp.cty[i].slice(0, 2);
    if (st === '02' || (st === '09' && yi < Y24)) { stat[yi][i] = 'e'; continue; } // később becsüljük
    if (i === KALAWAO) { must(res[yi][i] === null, 'Kalawao megyének váratlanul van saját sora'); stat[yi][i] = 'm'; continue; }
    if (i === BROOMFIELD && yi === 0) { must(res[yi][i] === null, 'Broomfield 2000'); stat[yi][i] = 'm'; continue; }
    must(res[yi][i] !== null, `hiányzó megyei eredmény: ${YEARS[yi]} ${sp.cty[i]}`);
  }
}

// --- ellenőrzés: a megyei fájl tagállami összegei a hivatalos tagállami összegekhez képest (0,5 %); az ismert kivételek listája
const KNOWN_EXC = new Set(['2000 GA', '2000 IA', '2000 WY', '2004 AK', '2004 ME', '2004 MS', '2004 NY', '2008 MT', '2008 NJ', '2008 NY', '2008 PA', '2008 SD', '2008 WY',
  '2012 CT', '2012 ME', '2012 NY', '2016 AZ', '2016 MA', '2016 ME', '2016 PA', '2016 WA', '2020 AK', '2020 KS', '2020 ME', '2024 AK', '2024 IL', '2024 MA', '2024 MD', '2024 ND', '2024 NE', '2024 NY', '2024 OR',
  '2024 RI', '2024 VT', '2024 WA', '2024 WY']);
const exc = []; // [év, tagállam indexe, D eltérés, R eltérés, összes eltérés] ezrelékben (megyei összeg a hivataloshoz képest)
for (let yi = 0; yi < NY; yi++) for (const [u, o] of stOff[yi]) {
  const s = fileSum[yi].get(u); must(!!s, 'nincs megyei összeg: ' + YEARS[yi] + ' ' + u);
  const dd = s.d / o.d - 1, dr = s.r / o.r - 1, dt = s.t / o.t - 1;
  if (Math.max(Math.abs(dd), Math.abs(dr), Math.abs(dt)) > 0.005) {
    must(KNOWN_EXC.has(YEARS[yi] + ' ' + u), `új, 0,5 %-nál nagyobb eltérés a megyei és a tagállami összeg között: ${YEARS[yi]} ${u} D ${(dd * 100).toFixed(2)} % R ${(dr * 100).toFixed(2)} % össz. ${(dt * 100).toFixed(2)} %`);
    exc.push([YEARS[yi], uspsIdx.get(u), Math.round(dd * 1000), Math.round(dr * 1000), Math.round(dt * 1000)]);
  }
}
must(exc.length === KNOWN_EXC.size, 'az ismert kivételek listája már nem pontos (egy eltérés megszűnt): frissíteni kell');
// New York 2004 és 2012: a MEDSL megyei fájl a fúziós listák (Working Families, Conservative…) szavazatait „egyéb”-ként kódolja →
// a trendoszlop kétpárti arányához a megyei D és R szavazatokat a hivatalos tagállami összegre skálázzuk (becslés, jelölve).
const fus = YEARS.map(() => null);
for (const y of [2004, 2012]) { const yi = YEARS.indexOf(y), s = fileSum[yi].get('NY'), o = stOff[yi].get('NY'); fus[yi] = { fd: o.d / s.d, fr: o.r / s.r }; must(fus[yi].fd > 1.02 && fus[yi].fr > 1.04, 'NY fúziós korrekció: a hiba már nincs a forrásban, a korrekciót törölni kell'); }
const NYST = stIdx.get('36');
/** Kétpárti demokrata arány a megye adott évi eredményéből (NY 2004/2012 korrigálva); NaN, ha nincs adat. */
const S2 = (yi, i) => { const v = res[yi][i]; if (!v) return NaN; const f = fus[yi] && ctySt[i] === NYST ? fus[yi] : null; return f ? (v.d * f.fd) / (v.d * f.fd + v.r * f.fr) : v.d / (v.d + v.r); };

// ---------- IPF: face-szintű becslés az ACS-peremekből (SLDL, SLDU, CD119, megye), kiinduló érték a 2020-as blokknépesség
const sldPop24 = new Map(csv(path.join(ER, 'lean_sld2024_blockpop.csv')).map((r) => [r.kind + ':' + r.geoid, +r.pop2020]));
function partition(name, keyOf, table, kind) {
  const ids = new Map(), unit = new Int32Array(NF).fill(-1);
  for (let f = 0; f < NF; f++) { const k = keyOf(f); if (!k) continue; let u = ids.get(k); if (u === undefined) { u = ids.size; ids.set(k, u); } unit[f] = u; }
  const keys = [...ids.keys()], pop = new Float64Array(keys.length); for (let f = 0; f < NF; f++) if (unit[f] >= 0) pop[unit[f]] += fPop[f];
  let dropped = 0;
  const ok = keys.map((k, u) => {
    if (!table.has(k)) { dropped++; return false; }
    if (kind) { const p = sldPop24.get(kind + ':' + k); if (p !== undefined && Math.abs(p - pop[u]) > 0.001 * Math.max(p, 1)) { dropped++; return false; } } // a 2026-os körzethatár eltér az ACS 2024-es határától
    return true;
  });
  return { name, unit, keys, ok, dropped, target: (v) => keys.map((k, u) => (ok[u] ? table.get(k)[v] : NaN)) };
}
// A megyei perem az utolsó lépés: a megyék összege így pontos, a körzeti peremek a jelentésben közölt tűrésen belül teljesülnek.
const PARTS = [partition('sldl', (f) => fKey.sldl[f], acs.sldl, 'sldl'), partition('sldu', (f) => fKey.sldu[f], acs.sldu, 'sldu'), partition('cd119', (f) => fKey.cd[f], acs.cd), partition('megye', (f) => sp.cty[fCty[f]], acs.county)];
const IPF_SWEEPS = 400; // rögzített körszám (determinisztikus); a peremek kis ellentmondásai miatt a konvergencia lassú
/**
 * Egy számláló (v) illesztése a négy peremre. Külön függvény: a modul legfelső szintje túl nagy ahhoz, hogy a futtatómotor
 * optimalizálja, a benne futó ciklus ötször lassabb lenne (az eredmény ugyanaz, csak a futásidő más).
 */
function ipfFit(v) {
  const x = Float64Array.from(fPop), T = PARTS.map((P) => P.target(v)); let dev = 0, starved = 0;
  for (let it = 0; it <= IPF_SWEEPS; it++) {
    dev = 0; starved = 0;
    for (let pi = 0; pi < PARTS.length; pi++) {
      const P = PARTS[pi], t = T[pi], s = new Float64Array(P.keys.length);
      for (let f = 0; f < NF; f++) if (P.unit[f] >= 0) s[P.unit[f]] += x[f];
      const fac = new Float64Array(P.keys.length).fill(1);
      for (let u = 0; u < fac.length; u++) { if (!(t[u] >= 0)) continue; if (s[u] > 0) { fac[u] = t[u] / s[u]; if (t[u] >= 50) dev = Math.max(dev, Math.abs(fac[u] - 1)); } else if (t[u] > 0) starved++; }
      if (it === IPF_SWEEPS && pi < PARTS.length - 1) continue; // az utolsó kör csak mér, és a megyei peremre igazít
      for (let f = 0; f < NF; f++) if (P.unit[f] >= 0) x[f] *= fac[P.unit[f]];
    }
  }
  return { x, dev, starved };
}
const est = {}; const ipfRep = [];
for (const v of VARS) {
  const { x, dev, starved } = ipfFit(v);
  est[v] = x; ipfRep.push(`${v} ${dev.toExponential(1)}${starved ? ' (népesség nélküli célegység: ' + starved + ')' : ''}`);
  must(dev < (v === 'agg' ? 3e-2 : 1.5e-2), `IPF: túl nagy maradék eltérés: ${v} ${dev}`);
}
// face-szintű standardizált dimenziók
const fZ = new Array(NF);
for (let f = 0; f < NF; f++) {
  const c = fCty[f], ca = cAcs[c];
  if (!ca) { fZ[f] = null; continue; }
  const e = {}; for (const v of VARS) e[v] = est[v][f];
  if (!(e.pop > 0.5) || !(e.p25 > 0.5)) { fZ[f] = cZ[c]; continue; } // lakatlan darab: a megye értéke (súlya nulla)
  const dens = fLand[f] > 0 && fPop[f] > 0 ? densOf(fPop[f], fLand[f]) : cRaw[c][1];
  const inc = dlog(ca.mhiUse) + dlog(clamp(e.agg / e.pop / (ca.agg / ca.pop), 1 / 3, 3)); // megyei medián × (a darab egy főre jutó jövedelme / a megyéé)
  const raw = rawDims(e, dens, inc); for (const k of SHARE_DIMS) raw[k] = clamp(raw[k], 0, 1); // az IPF külön illesztett számlálói miatt egy arány kissé kiléphet a [0, 1] tartományból
  fZ[f] = zOf(raw);
}

// ---------- regresszió évenként: kétpárti logit ~ 8 standardizált dimenzió + 9 körzeti (division) állandó, kétpárti szavazattal súlyozva
// Megfigyelések: csak dokumentált egységek – a megyék (Connecticutban 2000–2020 között nincs a mai régiókra dokumentált eredmény,
// ezért az állam ezekben az években kimarad), továbbá Alaszka egyetlen tagállami egységként (hivatalos tagállami eredmény).
const akSt = stIdx.get('02'), akA = acs.state.get('02');
let akPop20 = 0, akLand = 0; for (let i = 0; i < NC; i++) if (ctySt[i] === akSt) { akPop20 += cPop20[i]; akLand += cLand[i]; }
const akZ = zOf(rawDims(akA, densOf(akPop20, akLand), dlog(akA.mhi)));
const rowOf = (z, div) => { const x = new Float64Array(K + 9); for (let k = 0; k < K; k++) x[k] = z[k]; x[K + div - 1] = 1; return x; };
function sample(yi) {
  const X = [], y = [], w = [], keys = [], sts = [];
  for (let i = 0; i < NC; i++) {
    if (stat[yi][i] !== 'd' || !cZ[i]) continue;
    X.push(rowOf(cZ[i], stDiv[ctySt[i]])); y.push(lgt(S2(yi, i))); w.push(res[yi][i].d + res[yi][i].r); keys.push(sp.cty[i]); sts.push(ctySt[i]);
  }
  const o = stOff[yi].get('AK'); X.push(rowOf(akZ, 9)); y.push(dlog(o.d / o.r)); w.push(o.d + o.r); keys.push('02000'); sts.push(akSt);
  return { X, y, w, keys, sts };
}
const beta = [], fe = [], fit = [], altFit = [];
for (let yi = 0; yi < NY; yi++) {
  const S = sample(yi), b = wls(S.X, S.y, S.w);
  beta.push(Array.from(b.slice(0, K)).map(r4)); fe.push(Array.from(b.slice(K)).map(r4));
  const sq = fitStats(S.X, S.y, S.w, Float64Array.from([...beta[yi], ...fe[yi]])); // a kiszállított (kerekített) együtthatókkal
  fit.push({ n: S.y.length, r2: sq.r2, sd: sq.sd, rmse: sq.rmse, r2cv: cvR2(S.X, S.y, S.w, S.keys) });
  // összehasonlítás (csak a jelentéshez): körzeti állandók nélkül, illetve tagállami állandókkal
  const X0 = S.X.map((x) => Float64Array.from([...x.slice(0, K), 1])), b0 = wls(X0, S.y, S.w);
  const stList = [...new Set(S.sts)].sort((a, c) => a - c), XS = S.X.map((x, j) => { const r = new Float64Array(K + stList.length); for (let k = 0; k < K; k++) r[k] = x[k]; r[K + stList.indexOf(S.sts[j])] = 1; return r; }), bS = wls(XS, S.y, S.w);
  altFit.push({ r2none: fitStats(X0, S.y, S.w, b0).r2, cvNone: cvR2(X0, S.y, S.w, S.keys), b0: Array.from(b0.slice(0, K)), r2state: fitStats(XS, S.y, S.w, bS).r2, cvState: cvR2(XS, S.y, S.w, S.keys, 5, true), bS: Array.from(bS.slice(0, K)) });
}
must(fit[Y24].r2 > 0.8 && fit[Y24].r2cv > 0.78, 'a 2024-es regresszió illeszkedése váratlanul gyenge');
/** A megyei modell előrejelzése (logit) standardizált profilra. */
const model = (yi, z, div) => fe[yi][div - 1] + dot(z, beta[yi]);
const aOf = (yi, z) => dot(z, beta[yi]);

// ---------- részvétel: szavazat / CVAP megyénként (2016, 2020, 2024); a nevező az ACS 2020–2024 CVAP a megye népességváltozásával skálázva
const pe = new Map(csv(path.join(CP, 'popest_county_2020_2025.csv')).map((r) => [r.fips, r]));
const ph = new Map(csv(path.join(CP, 'popest_county_history_1970_2025.csv')).map((r) => [r.fips, r]));
const stApr = new Map(); for (const r of csv(path.join(CP, 'popest_state_history_1900_2026.csv'))) if ((r.kind === 'census_apr1' && r.year === '2010') || (r.kind === 'census_apr1_base' && r.year === '2020')) stApr.set(r.state_fips + ':' + r.year, +r.population);
const cvapY = [Y16, Y20, Y24].map(() => new Float64Array(NC)); let pop16ByState = 0;
for (let i = 0; i < NC; i++) {
  if (!votes(i) || !cAcs[i]) continue;
  const e = pe.get(sp.cty[i]); must(!!e, 'nincs népességbecslés: ' + sp.cty[i]);
  const ref = (+e.pop2020 + +e.pop2021 + +e.pop2022 + +e.pop2023 + +e.pop2024) / 5, h = ph.get(sp.cty[i]), st = sp.cty[i].slice(0, 2);
  let p16; // 2016. július 1.: mértani interpoláció a 2010-es és a 2020-as népszámlálás között
  if (h && +h.census2010 > 0 && +h.base2020 > 0) p16 = +h.census2010 * dexp((6.25 / 10) * dlog(+h.base2020 / +h.census2010));
  else { const s10 = stApr.get(st + ':2010'), s20 = stApr.get(st + ':2020'); must(s10 > 0 && s20 > 0, 'nincs tagállami népszámlálási adat: ' + st); p16 = +e.base2020 * dexp((-3.75 / 10) * dlog(s20 / s10)); pop16ByState++; } // kódváltozás (CT, AK): a tagállam növekedési ütemével
  const c = cAcs[i].cvap; cvapY[0][i] = (c * p16) / ref; cvapY[1][i] = (c * +e.pop2020) / ref; cvapY[2][i] = (c * +e.pop2024) / ref;
}
// részvételi modell: logit(szavazat/CVAP) ~ ugyanazok a dimenziók + körzeti állandók, CVAP-pal súlyozva (2024, dokumentált megyék)
const turnFit = {};
{ const X = [], y = [], w = [], keys = [];
  for (let i = 0; i < NC; i++) { if (stat[Y24][i] !== 'd' || !cZ[i] || !(cvapY[2][i] > 0)) continue; X.push(rowOf(cZ[i], stDiv[ctySt[i]])); y.push(lgt(clamp(res[Y24][i].t / cvapY[2][i], 0.05, 0.97))); w.push(cvapY[2][i]); keys.push(sp.cty[i]); }
  const b = wls(X, y, w); turnFit.beta = Array.from(b.slice(0, K)).map(r4); turnFit.fe = Array.from(b.slice(K)).map(r4);
  const s = fitStats(X, y, w, Float64Array.from([...turnFit.beta, ...turnFit.fe])); Object.assign(turnFit, { n: y.length, r2: s.r2, sd: s.sd, r2cv: cvR2(X, y, w, keys) }); }

// ---------- Connecticut 2000–2020: a nyolc régi megye eredménye → kilenc tervezési régió (becslés), települési szinten
// 1. Minden település 2024-es kétpárti logitja = a régió dokumentált 2024-es logitja + a település profiljának eltérése a régióétól
//    a 2024-es megyei együtthatókkal, a régió eredményére igazítva; szavazatsúly = 18+ népesség × részvételi modell.
// 2. Az y évre: település logitja = 2024-es logit + (β_y − β_2024)·z, régi megyénként egy eltolással úgy, hogy a régi megye dokumentált
//    D és R szavazata pontosan kijöjjön. A régió becslése a településeinek összege; az „egyéb” szavazat a kétpárti szavazattal arányos.
{
  const towns = csv(path.join(ER, 'lean_ct_town_xwalk.csv')).map((t) => ({ old: t.old_county, i: ctyIdx.get(t.planning_region), vap: +t.vap2020,
    z: zOf(rawDims({ pop: +t.acs_pop, p25: +t.edu_pop25, ba: +t.edu_ba_plus, blk: +t.nh_black, his: +t.hispanic, asn: +t.nh_asian, aian: +t.nh_aian, old: +t.age65p }, densOf(+t.pop2020, +t.aland_m2 / 1e6), dlog(+t.med_hh_income))) }));
  must(towns.length === 169 && towns.every((t) => t.i !== undefined && t.z.every(Number.isFinite)), 'CT: 169 település teljes profillal');
  const ctIdx = [...new Set(towns.map((t) => t.i))].sort((a, b) => a - b); must(ctIdx.length === 9, 'CT: kilenc régió');
  for (const i of ctIdx) {
    const T = towns.filter((t) => t.i === i), v = res[Y24][i]; must(!!v, 'CT 2024: hiányzó régió');
    const tau = clamp(v.t / cvapY[2][i], 0.2, 0.95), g = T.map((t) => dot(t.z, turnFit.beta)), gbar = sum(g.map((x, j) => x * T[j].vap)) / sum(T.map((t) => t.vap));
    const w = T.map((t, j) => t.vap * sig(lgt(tau) + clamp(g[j] - gbar, -2, 2))), ws = sum(w), n = w.map((x) => ((v.d + v.r) * x) / ws);
    const a = T.map((t) => aOf(Y24, t.z)), abar = sum(a.map((x, j) => x * n[j])) / (v.d + v.r), base = a.map((x) => dlog(v.d / v.r) + clamp(x - abar, -3.5, 3.5)), k = shiftFor(n, base, v.d);
    T.forEach((t, j) => { t.n24 = n[j]; t.l24 = base[j] + k; });
  }
  for (let yi = 0; yi < Y24; yi++) {
    must(ctOld[yi].size === 8, 'CT: nyolc régi megye ' + YEARS[yi]);
    const D = new Map(ctIdx.map((i) => [i, 0])), V = new Map(ctIdx.map((i) => [i, 0])), O = new Map(ctIdx.map((i) => [i, 0]));
    for (const [c, v] of ctOld[yi]) {
      const T = towns.filter((t) => t.old === c), ns = sum(T.map((t) => t.n24)), n = T.map((t) => ((v.d + v.r) * t.n24) / ns);
      const base = T.map((t) => t.l24 + clamp(aOf(yi, t.z) - aOf(Y24, t.z), -2, 2)), k = shiftFor(n, base, v.d);
      T.forEach((t, j) => { D.set(t.i, D.get(t.i) + n[j] * sig(base[j] + k)); V.set(t.i, V.get(t.i) + n[j]); O.set(t.i, O.get(t.i) + ((v.t - v.d - v.r) * t.n24) / ns); });
    }
    const o = [...ctOld[yi].values()], sd = sum(o.map((v) => v.d)), sr = sum(o.map((v) => v.r)), so = sum(o.map((v) => v.t - v.d - v.r));
    const di = lr(ctIdx.map((i) => D.get(i)), sd), ri = lr(ctIdx.map((i) => V.get(i) - D.get(i)), sr), oi = lr(ctIdx.map((i) => O.get(i)), so);
    ctIdx.forEach((i, j) => { res[yi][i] = { d: di[j], r: ri[j], t: di[j] + ri[j] + oi[j] }; });
  }
}

// ---------- Alaszka 2016, 2020: a képviselőházi körzetenkénti (HD, 2013-as határok) eredmények szétosztása a borough-okra (becslés)
const akHd = new Map(); for (const r of csv(path.join(ER, 'lean_ak_hd_results.csv'))) akHd.set(r.year + ':' + +r.hd, { d: +r.dem, r: +r.rep });
const akB = []; for (let i = 0; i < NC; i++) if (ctySt[i] === akSt) akB.push(i);
must(akB.length === 30, 'Alaszka: 30 borough');
function akFromCells(yi) { // (borough × HD) cellák a 2020-as blokknépességből; HD-n belül a borough-ok demográfiai eltérése a megyei modellből
  const y = YEARS[yi], cells = csv(path.join(ER, 'lean_ak_borough_hd2013_pop2020.csv')).map((r) => ({ i: ctyIdx.get(r.county), h: +r.hd, p: +r.pop2020 }));
  const D = new Map(), V = new Map();
  for (let h = 1; h <= 40; h++) {
    const cs = cells.filter((c) => c.h === h && c.p > 0), v = akHd.get(y + ':' + h); must(cs.length > 0 && !!v, 'AK: üres HD ' + h);
    const wt = cs.map((c) => (c.p * cAcs[c.i].cvap) / cAcs[c.i].pop), ws = sum(wt), n = wt.map((x) => ((v.d + v.r) * x) / ws), a = cs.map((c) => aOf(yi, cZ[c.i]));
    const abar = sum(a.map((x, j) => x * n[j])) / (v.d + v.r), base = a.map((x) => dlog(v.d / v.r) + x - abar), k = shiftFor(n, base, v.d);
    cs.forEach((c, j) => { D.set(c.i, (D.get(c.i) ?? 0) + n[j] * sig(base[j] + k)); V.set(c.i, (V.get(c.i) ?? 0) + n[j]); });
  }
  return { D: akB.map((i) => D.get(i) ?? 0), R: akB.map((i) => (V.get(i) ?? 0) - (D.get(i) ?? 0)) };
}
function akStore(yi, D, R) { // a hivatalos tagállami összegre igazítva, egészre kerekítve; az „egyéb” szavazat a kétpárti szavazattal arányos
  const o = stOff[yi].get('AK'), di = lr(D, o.d), ri = lr(R, o.r), oi = lr(di.map((d, j) => d + ri[j]), o.t - o.d - o.r);
  akB.forEach((i, j) => { must(di[j] > 0 && ri[j] > 0, 'AK: üres borough-becslés'); res[yi][i] = { d: di[j], r: ri[j], t: di[j] + ri[j] + oi[j] }; });
}
for (const yi of [Y16, Y20]) { const c = akFromCells(yi); akStore(yi, c.D, c.R); }

// országos kétpárti demokrata arány a megyei sorokból (Alaszka a hivatalos tagállami összeggel)
const NAT = YEARS.map((_, yi) => { const o = stOff[yi].get('AK'); let d = o.d, r = o.r; for (let i = 0; i < NC; i++) if (res[yi][i] && ctySt[i] !== akSt) { d += res[yi][i].d; r += res[yi][i].r; } return d / (d + r); });

// ---------- 2026-os képviselőházi eredmények (harmadlagos forrás: Wikipedia-tábla) – a megyén belüli szerkezet kalibrálásához is kell
const h26rows = csv(path.join(RESEARCH, 'facts-federal-2026-data', 'house_2026_districts.csv'));
const DPARTY = new Set(['Democratic', 'DFL', 'Democratic-NPL']);
const H = { w: new Array(NCD).fill(''), dp: new Array(NCD).fill(0), rp: new Array(NCD).fill(0), inc: new Array(NCD).fill('0'), fl: new Array(NCD).fill('0'), ro: new Array(NCD).fill('0'), pvi: new Array(NCD).fill(NaN) };
const del = sp.del.map(() => ({ w: '', p: 0 }));
function parseCands(s) { // „Név (Párt) 12.3%; …” → a demokrata, illetve republikánus jelöltek százalékainak összege (0,1 %), a jelöltek száma
  let d = 0, r = 0, nd = 0, nr = 0, pct = true;
  for (const part of s.replaceAll('&nbsp;', ' ').split(';')) {
    const m = /^(.*)\(([^()]*)\)\s*(?:([\d.]+)%)?$/.exec(part.trim()); if (!m) continue;
    const isD = DPARTY.has(m[2]), isR = m[2] === 'Republican'; if (!isD && !isR) continue;
    if (m[3] === undefined) pct = false; else if (isD) d += +m[3]; else r += +m[3];
    if (isD) nd++; else nr++;
  }
  return { d: pct ? Math.round(d * 10) : 0, r: pct ? Math.round(r * 10) : 0, nd, nr };
}
const partyCh = (p) => (DPARTY.has(p) ? 'D' : p === 'Republican' ? 'R' : p ? 'I' : '');
let h26n = 0;
for (const r of h26rows) {
  const fips = sp.st[uspsIdx.get(r.st)]?.fips; must(!!fips, 'ismeretlen tagállam a 2026-os táblában: ' + r.st);
  const c = parseCands(r.all_candidates), wp = Math.round(parseFloat(r.winner_pct || '0') * 10);
  if (r.voting_seat !== 'yes') { const j = sp.del.indexOf(fips); must(j >= 0, 'ismeretlen küldötti hely: ' + r.st); del[j] = { w: r.winner_party, p: wp }; continue; }
  const u = LAY.cd120.get(fips + (r.district === 'AL' ? '00' : r.district.padStart(2, '0'))); must(u !== undefined && H.w[u] === '', 'a 2026-os körzet nem illeszthető: ' + r.st + '-' + r.district);
  must(r.winner_party === 'D' || r.winner_party === 'R', 'váratlan győztes párt'); h26n++;
  H.w[u] = r.winner_party; H.dp[u] = c.d; H.rp[u] = c.r;
  must(!wp || !(c.d + c.r) || (r.winner_party === 'D' ? c.d : c.r) >= wp - 1, 'a győztes százaléka nem egyezik a jelöltlistával: ' + r.st + '-' + r.district);
  // hivatalban lévő képviselő az általános választáson: újraválasztották, vagy az általános választáson kapott ki
  const ran = new Set(); for (const [st, pa] of [[r.incumbent_status, r.incumbent_party], [r.other_incumbent_status, r.other_incumbent_party]]) if (/^Incumbent (re-elected|lost re-election)/.test(st)) ran.add(partyCh(pa));
  H.inc[u] = ran.size === 0 ? '0' : ran.size > 1 ? 'B' : [...ran][0];
  H.fl[u] = r.party_change === 'Democratic gain' ? 'D' : r.party_change === 'Republican gain' ? 'R' : '0'; must(r.party_change === '' || H.fl[u] !== '0', 'váratlan party_change');
  H.ro[u] = r.decided_in_runoff === 'yes' ? '1' : '0';
  const pv = /^([DR])\+(\d+)$/.exec(r.cook_pvi_2026); H.pvi[u] = pv ? (pv[1] === 'D' ? 1 : -1) * +pv[2] : r.cook_pvi_2026 === 'EVEN' ? 0 : NaN;
}
must(h26n === NCD && H.w.filter((x) => x === 'D').length === 260 && H.w.filter((x) => x === 'R').length === 175, '2026: 260 D / 175 R kell legyen a 435 körzetben');
must(H.fl.filter((x) => x === 'D').length === 52 && H.fl.filter((x) => x === 'R').length === 4, '2026: a pártváltások száma eltér (a kutatási tábla szerint 52 D és 4 R nyereség a 435 körzetben)');
must(H.pvi.every(Number.isFinite), '2026: minden körzethez kell Cook PVI');
must(del.filter((d) => d.w !== '').length === 5, '2026: öt küldötti választás (Puerto Ricóban nem volt)');
const cont = []; for (let u = 0; u < NCD; u++) if (H.dp[u] > 0 && H.rp[u] > 0) cont.push(u); // mindkét nagy párt jelöltjével megvívott körzetek
for (const u of cont) must((H.dp[u] > H.rp[u]) === (H.w[u] === 'D') || H.ro[u] === '1', 'a győztes és a százalékok ellentmondanak: ' + sp.cd120[u]);
const h26y = cont.map((u) => H.dp[u] / (H.dp[u] + H.rp[u]));
// országos képviselőházi szavazatösszeg és részvétel a kutatási jegyzetből (Wikipedia-infobox; harmadlagos)
const natH = (() => {
  const h = JSON.parse(fs.readFileSync(path.join(RESEARCH, 'facts-2026-notes.json'), 'utf8')).house2026;
  return { d: h.votes.D, r: h.votes.R, dp: Math.round(h.pct.D * 10), rp: Math.round(h.pct.R * 10), turn: Math.round(h.turnout_pct_eligible * 10) };
})();
must(natH.d === 67308741 && natH.r === 50342101, '2026: az országos képviselőházi szavazatösszeg megváltozott a kutatási jegyzetben');

// ---------- face-szint: becsült kétpárti szavazat (2024) és eredményegységek
// Eredményegység: a megye; Alaszkában a képviselőházi körzet (HD, 2022-es határok = SLDL), DC-ben a kerület (ward = SLDU), mert ott
// ezekre van dokumentált 2024-es eredmény. Kalawao megye szavazatai Maui megyében vannak, ezért a darabja nulla súlyt kap.
const dcC = ctyIdx.get('11001'), dcW = new Map(csv(path.join(ER, 'lean_dc_wards_2024.csv')).map((r) => [+r.ward, { d: +r.dem, r: +r.rep }]));
must(sum([...dcW.values()].map((v) => v.d)) === res[Y24][dcC].d && sum([...dcW.values()].map((v) => v.r)) === res[Y24][dcC].r, 'DC: a kerületek összege nem egyezik a megyei sorral');
const unitMap = new Map();
{ const hs = { d: 0, r: 0 }; for (let h = 1; h <= 40; h++) { const v = akHd.get('2024:' + h); must(!!v, 'AK 2024: hiányzó HD'); hs.d += v.d; hs.r += v.r; }
  const o = stOff[Y24].get('AK');
  for (let f = 0; f < NF; f++) {
    const c = fCty[f], r = facesRaw[f]; let key, v;
    if (!votes(c) || c === KALAWAO) continue;
    if (ctySt[c] === akSt) { key = 'ak' + +r.sldl; const h = akHd.get('2024:' + +r.sldl); must(!!h, 'AK: ismeretlen HD a face-táblában'); v = { d: (h.d * o.d) / hs.d, r: (h.r * o.r) / hs.r }; } // a hivatalos tagállami összegre skálázva
    else if (c === dcC) { key = 'dc' + +r.sldu; v = dcW.get(+r.sldu); must(!!v, 'DC: ismeretlen kerület'); }
    else { key = 'c' + c; v = res[Y24][c]; }
    if (!unitMap.has(key)) unitMap.set(key, { d: v.d, r: v.r, L: dlog(v.d / v.r), faces: [] });
    unitMap.get(key).faces.push(f);
  } }
const units = [...unitMap.values()];
const akTurn = (() => { const o = stOff[Y24].get('AK'); let c = 0; for (const i of akB) c += cvapY[2][i]; return o.t / c; })();
const fN = new Float64Array(NF); // becsült kétpárti szavazat face-enként: az egység szavazata a CVAP × részvételi modell arányában
for (const u of units) {
  const F = u.faces, c0 = fCty[F[0]], tau = clamp(ctySt[c0] === akSt ? akTurn : res[Y24][c0].t / cvapY[2][c0], 0.2, 0.95);
  const g = F.map((f) => dot(fZ[f], turnFit.beta)), cv = F.map((f) => est.cvap[f]); let cs = sum(cv);
  if (!(cs > 0)) { for (let j = 0; j < F.length; j++) cv[j] = fPop[F[j]]; cs = sum(cv); }
  if (!(cs > 0)) { cv.fill(1); cs = F.length; }
  const gbar = sum(g.map((x, j) => x * cv[j])) / cs, wt = g.map((x, j) => cv[j] * sig(lgt(tau) + clamp(x - gbar, -2, 2))), ws = sum(wt);
  F.forEach((f, j) => { fN[f] = ((u.d + u.r) * wt[j]) / ws; });
}
const cN = new Float64Array(NC); for (let f = 0; f < NF; f++) cN[fCty[f]] += fN[f];
const zF = new Float64Array(NF * K); for (let f = 0; f < NF; f++) if (fZ[f]) for (let k = 0; k < K; k++) zF[f * K + k] = fZ[f][k];
const dzY = {}; for (const yi of [Y16, Y20]) { const a = new Float64Array(NF); for (let f = 0; f < NF; f++) if (fZ[f]) a[f] = clamp(aOf(yi, fZ[f]) - aOf(Y24, fZ[f]), -2, 2); dzY[yi] = a; }

// ---------- megyén belüli szerkezet: face-logitok
/** 2024: egységen belül logit = az egység logitja + (g·z − súlyozott átlag) + a CD120 körzet eltolása (τ), az egység eredményére igazítva. */
function faceLogits24(g, tau) {
  const L = new Float64Array(NF).fill(NaN);
  for (const u of units) {
    const F = u.faces, m = F.length;
    if (m === 1) { L[F[0]] = u.L; continue; }
    const a = new Float64Array(m), n = new Float64Array(m), base = new Float64Array(m); let sa = 0, sn = 0;
    for (let j = 0; j < m; j++) { const f = F[j]; let x = 0; for (let k = 0; k < K; k++) x += g[k] * zF[f * K + k]; a[j] = x; n[j] = fN[f]; sa += n[j] * x; sn += n[j]; }
    const abar = sa / sn;
    for (let j = 0; j < m; j++) { const d = fLay.cd120[F[j]]; base[j] = u.L + clamp(a[j] - abar, -3.5, 3.5) + (tau && d >= 0 ? tau[d] : 0); }
    const k = shiftFor(n, base, u.d);
    for (let j = 0; j < m; j++) L[F[j]] = base[j] + k;
  }
  return L;
}
/** 2016, 2020: face-logit = a 2024-es logit + (β_év − β_2024)·z, megyénként az adott évi megyei eredményre igazítva; súly = W, az évre skálázva. */
function faceYear(yi, L24, W, cW) {
  const L = new Float64Array(NF).fill(NaN), V = new Float64Array(NF), dz = dzY[yi];
  for (let c = 0; c < NC; c++) {
    const v = res[yi][c]; if (!v || nf[c] === 0 || !(cW[c] > 0)) continue;
    const sc = (v.d + v.r) / cW[c], a = f0[c], m = nf[c];
    if (m === 1) { L[a] = dlog(v.d / v.r); V[a] = W[a] * sc; continue; }
    const n = new Float64Array(m), base = new Float64Array(m);
    for (let j = 0; j < m; j++) { n[j] = W[a + j] * sc; base[j] = L24[a + j] + dz[a + j]; }
    const k = shiftFor(n, base, v.d);
    for (let j = 0; j < m; j++) { L[a + j] = base[j] + k; V[a + j] = n[j]; }
  }
  return { L, V };
}
/** Kétpárti demokrata arány egy körzetréteg egységeire a face-ekből (NaN, ahol nincs szavazat). */
function layerShares(layer, n, L, W) {
  const D = new Float64Array(n), V = new Float64Array(n);
  for (let f = 0; f < NF; f++) { const u = layer[f]; if (u < 0 || !(W[f] > 0)) continue; D[u] += W[f] * sig(L[f]); V[u] += W[f]; }
  return { s: Array.from(D, (d, u) => (V[u] > 0 ? d / V[u] : NaN)), v: V };
}
/** A Cook PVI képlete a becsült körzeti arányokból: 0,75 × (2024-es eltérés az országostól) + 0,25 × (2020-as), százalékpontban. */
const pviFrom = (s24, s20) => s24.map((s, u) => 100 * (0.75 * (s - NAT[Y24]) + 0.25 * (s20[u] - NAT[Y20])));
function pviEval(g, tau) {
  const L24 = faceLogits24(g, tau), y20 = faceYear(Y20, L24, fN, cN);
  const s24 = layerShares(fLay.cd120, NCD, L24, fN).s, s20 = layerShares(fLay.cd120, NCD, y20.L, y20.V).s;
  return { L24, s24, e: pviFrom(s24, s20).map((p, u) => H.pvi[u] - p) };
}
const rank26 = (s24) => corr(ranks(cont.map((u) => s24[u])), ranks(h26y)).r;
const perfSdOf = (s24) => { const d = cont.map((u, j) => lgt(h26y[j]) - lgt(s24[u])), m = sum(d) / d.length; return Math.sqrt(sum(d.map((x) => (x - m) ** 2)) / d.length); };
const calStat = (ev) => ({ rmse: rms(ev.e), max: maxAbs(ev.e), rank: rank26(ev.s24), sd: perfSdOf(ev.s24) });

// --- A lépés: a megyén belüli gradiens (g, 8 együttható) kalibrálása a körzeti szintű dokumentált adatra (Cook PVI, harmadlagos),
// Gauss–Newton-iterációval, gerincbüntetéssel a megyei 2024-es együtthatók felé: min Σ_d e_d² + ρ·|g − β_2024|².
// Az őslakos arány (ain) együtthatója rögzített (= β_2024): országos szórása nagyon kicsi (0,03), a körzeti adatban csak néhány körzet
// azonosítja, ezért a kalibrált érték a többségében őslakos területeken (Alaszka, rezervátumok) szélsőséges kivetítést adna.
const RHO = 300, LAMBDA = 4, GH = 0.02;
const rhoK = DIMS.map((d) => (d === 'ain' ? 1e12 : RHO));
const b24v = Float64Array.from(beta[Y24]);
function fitG(use) {
  let g = Float64Array.from(b24v);
  const obj = (gg) => { const e = pviEval(gg, null).e; let s = 0; for (let d = 0; d < NCD; d++) if (use[d]) s += e[d] * e[d]; for (let k = 0; k < K; k++) s += rhoK[k] * (gg[k] - b24v[k]) ** 2; return { s, e }; };
  let cur = obj(g), iters = 0;
  for (; iters < 20; iters++) {
    const J = []; for (let k = 0; k < K; k++) { const gp = Float64Array.from(g); gp[k] += GH; const ep = pviEval(gp, null).e; J.push(ep.map((x, d) => (x - cur.e[d]) / GH)); }
    const A = Array.from({ length: K }, () => new Float64Array(K)), b = new Float64Array(K);
    for (let k = 0; k < K; k++) { for (let l = 0; l <= k; l++) { let s = k === l ? rhoK[k] : 0; for (let d = 0; d < NCD; d++) if (use[d]) s += J[k][d] * J[l][d]; A[k][l] = s; }
      let s = rhoK[k] * (g[k] - b24v[k]); for (let d = 0; d < NCD; d++) if (use[d]) s += J[k][d] * cur.e[d]; b[k] = -s; }
    const step = cholSolve(A, b); let t = 1, nx = null, gn = null;
    while (t > 1e-3) { gn = g.map((x, k) => x + t * step[k]); nx = obj(gn); if (nx.s < cur.s) break; t /= 2; }
    if (t <= 1e-3) break;
    const rel = (cur.s - nx.s) / cur.s; g = gn; cur = nx;
    if (rel < 1e-7) break;
  }
  return { g, iters };
}
const all1 = new Uint8Array(NCD).fill(1);
const calBase = calStat(pviEval(b24v, null));
const fitA = fitG(all1), gW = Float64Array.from(fitA.g, r4); // a kiszállított (kerekített) gradienssel számolunk tovább
const calA = calStat(pviEval(gW, null));
// --- B lépés: körzetenkénti (CD120) logit-eltolás τ_d a megosztott megyékben, gerincbüntetéssel: min Σ_d e_d² + λ·Σ_d τ_d².
// A Jacobi-mátrix a 2024-es szerkezetből: J[d][k] = 100/N_d · Σ_egység (δ_dk·V_ud − V_ud·V_uk / V_u), V = Σ n·p·(1−p).
function fitTau(g) {
  const tau = new Float64Array(NCD); let iters = 0, last = Infinity;
  const Nd = new Float64Array(NCD); for (let f = 0; f < NF; f++) if (fLay.cd120[f] >= 0) Nd[fLay.cd120[f]] += fN[f];
  for (; iters < 25; iters++) {
    const ev = pviEval(g, tau), J = Array.from({ length: NCD }, () => new Float64Array(NCD));
    for (const u of units) {
      if (u.faces.length === 1) continue;
      const Vd = new Map(); let Vu = 0;
      for (const f of u.faces) { const p = sig(ev.L24[f]), v = fN[f] * p * (1 - p), d = fLay.cd120[f]; Vu += v; if (d >= 0) Vd.set(d, (Vd.get(d) ?? 0) + v); }
      if (Vd.size < 2 || !(Vu > 0)) continue;
      for (const [d, vd] of Vd) { J[d][d] += vd; for (const [k, vk] of Vd) J[d][k] -= (vd * vk) / Vu; }
    }
    for (let d = 0; d < NCD; d++) { const s = 100 / Nd[d]; for (let k = 0; k < NCD; k++) J[d][k] *= s; }
    const A = Array.from({ length: NCD }, () => new Float64Array(NCD)), b = new Float64Array(NCD);
    for (let d = 0; d < NCD; d++) { const Jd = J[d], ed = ev.e[d]; for (let k = 0; k < NCD; k++) { const x = Jd[k]; if (!x) continue; b[k] += x * ed; for (let l = 0; l <= k; l++) if (Jd[l]) A[k][l] += x * Jd[l]; } }
    for (let k = 0; k < NCD; k++) { A[k][k] += LAMBDA; b[k] -= LAMBDA * tau[k]; }
    const step = cholSolve(A, b); last = 0;
    for (let k = 0; k < NCD; k++) { tau[k] += step[k]; last = Math.max(last, Math.abs(step[k])); }
    if (last < 1e-7) break;
  }
  must(last < 1e-5, 'a körzeti eltolások (τ) iterációja nem konvergált: ' + last);
  return { tau, iters };
}
const fitB = fitTau(gW), tauW = fitB.tau;
const evFinal = pviEval(gW, tauW), calB = calStat(evFinal);
const fL = evFinal.L24; // a végleges (még nem kvantált) 2024-es face-logit
// a megyei adatok önálló ellenőrzése: a (szinte) csak egész megyékből álló körzetek PVI-je a megyei eredményekből adódik
const nCdOfCty = new Array(NC).fill(0); { const seen = new Set(); for (let f = 0; f < NF; f++) { const k = fCty[f] * 1000 + fLay.cd120[f]; if (fLay.cd120[f] >= 0 && !seen.has(k)) { seen.add(k); nCdOfCty[fCty[f]]++; } } }
const splitShare = new Float64Array(NCD); // a körzet szavazatainak mekkora része jön több körzet között megosztott megyéből
{ const tot = new Float64Array(NCD); for (let f = 0; f < NF; f++) { const d = fLay.cd120[f]; if (d < 0) continue; tot[d] += fN[f]; if (nCdOfCty[fCty[f]] > 1) splitShare[d] += fN[f]; } for (let d = 0; d < NCD; d++) splitShare[d] /= tot[d] || 1; }
const wholeCd = []; for (let d = 0; d < NCD; d++) if (splitShare[d] < 0.01) wholeCd.push(d);
const wholeErr = wholeCd.map((d) => evFinal.e[d]);
must(wholeCd.length >= 15 && maxAbs(wholeErr) < 0.6, 'az egész megyékből álló körzetek becsült PVI-je eltér a dokumentálttól: a megyei adatok vagy a PVI-képlet hibás');
let cvA = null;
if (DIAG) { // az A lépés ötszörös keresztellenőrzése (körzetek hash szerint)
  const fold = sp.cd120.map((id) => fnv(id) % 5), e = new Float64Array(NCD);
  for (let h = 0; h < 5; h++) { const g = fitG(Uint8Array.from(fold, (x) => (x === h ? 0 : 1))).g, ev = pviEval(g, null); for (let d = 0; d < NCD; d++) if (fold[d] === h) e[d] = ev.e[d]; }
  cvA = rms(Array.from(e));
}

// ---------- Alaszka 2024: borough = a face-ek összege, a hivatalos tagállami összegre igazítva (becslés)
{ const D = akB.map(() => 0), R = akB.map(() => 0), pos = new Map(akB.map((i, j) => [i, j]));
  for (let f = 0; f < NF; f++) { const j = pos.get(fCty[f]); if (j === undefined) continue; const p = sig(fL[f]); D[j] += fN[f] * p; R[j] += fN[f] * (1 - p); }
  akStore(Y24, D, R); }
// Alaszka 2000–2012: egyenletes (tagállami) logit-elmozdulás a 2016-os becsült borough-értékekről, a hivatalos tagállami arányra igazítva
for (let yi = 0; yi < Y16; yi++) {
  const o = stOff[yi].get('AK'), o16 = stOff[Y16].get('AK'), n = akB.map((i) => ((res[Y16][i].d + res[Y16][i].r) * (o.d + o.r)) / (o16.d + o16.r));
  const base = akB.map((i) => dlog(res[Y16][i].d / res[Y16][i].r)), k = shiftFor(n, base, o.d);
  akB.forEach((i, j) => { const p = sig(base[j] + k); res[yi][i] = { d: n[j] * p, r: n[j] * (1 - p), t: (n[j] * o.t) / (o.d + o.r) }; });
}

// ---------- egészre kerekítés és kvantálás: a kiszállított face-oszlopok (v: kétpárti szavazat, o: logit-eltérés a megyétől, 0,01 egységben)
const OQ = 0.01;
const cL24 = new Float64Array(NC).fill(NaN); for (let i = 0; i < NC; i++) if (res[Y24][i]) cL24[i] = dlog(res[Y24][i].d / res[Y24][i].r);
const faceV = new Array(NF).fill(0), faceO = new Array(NF).fill(0);
for (let i = 0; i < NC; i++) {
  if (!res[Y24][i] || nf[i] === 0) continue;
  const F = Array.from({ length: nf[i] }, (_, j) => f0[i] + j), n = lr(F.map((f) => fN[f]), res[Y24][i].d + res[Y24][i].r);
  F.forEach((f, j) => { faceV[f] = n[j]; faceO[f] = nf[i] > 1 ? Math.round((fL[f] - cL24[i]) / OQ) : 0; });
}
/** A kiszállított oszlopok visszafejtése pontosan úgy, ahogy a játék teszi: megyénként egy κ, hogy a face-ek összege a megye D szavazata legyen. */
function decodeFaces(V, O) {
  const out = new Float64Array(NF).fill(NaN);
  for (let i = 0; i < NC; i++) {
    if (nf[i] === 0) continue;
    const src = res[Y24][i] ? i : i === KALAWAO ? MAUI : -1; if (src < 0) continue;
    const n = [], base = []; for (let j = 0; j < nf[i]; j++) { n.push(V[f0[i] + j]); base.push(cL24[src] + O[f0[i] + j] * OQ); }
    const k = src === i && nf[i] > 1 ? shiftFor(n, base, res[Y24][i].d) : 0;
    for (let j = 0; j < nf[i]; j++) out[f0[i] + j] = base[j] + k;
  }
  return out;
}
const dL24 = decodeFaces(faceV, faceO);
const cV = new Float64Array(NC); for (let f = 0; f < NF; f++) cV[fCty[f]] += faceV[f];
const FY = { [Y16]: faceYear(Y16, dL24, faceV, cV), [Y20]: faceYear(Y20, dL24, faceV, cV), [Y24]: { L: dL24, V: Float64Array.from(faceV) } };

// ---------- körzetek és tagállamok
const lay = {};
for (const Lr of LAYERS) { lay[Lr] = {}; for (const yi of [Y16, Y20, Y24]) lay[Lr][yi] = layerShares(fLay[Lr], sp[Lr].length, FY[yi].L, FY[yi].V); }
const stSum = [Y16, Y20, Y24].map(() => sp.st.map(() => ({ d: 0, r: 0, t: 0 })));
[Y16, Y20, Y24].forEach((yi, k) => { for (let i = 0; i < NC; i++) { const v = res[yi][i]; if (!v) continue; const s = stSum[k][ctySt[i]]; s.d += v.d; s.r += v.r; s.t += v.t; } });
// a modell az igazítás után pontosan visszaadja a megyei, így a tagállami 2024-es eredményt (a kiszállított oszlopokból visszafejtve)
let maxStDev = 0, maxCtyDev = 0;
{ const D = new Float64Array(NST), cD = new Float64Array(NC);
  for (let f = 0; f < NF; f++) if (faceV[f] > 0) { const d = faceV[f] * sig(dL24[f]); D[fSt[f]] += d; cD[fCty[f]] += d; }
  for (let s = 0; s < NST; s++) if (stDiv[s] > 0) maxStDev = Math.max(maxStDev, Math.abs(D[s] - stSum[2][s].d));
  for (let i = 0; i < NC; i++) if (res[Y24][i]) maxCtyDev = Math.max(maxCtyDev, Math.abs(cD[i] - res[Y24][i].d));
  must(maxCtyDev < 0.01 && maxStDev < 0.05, `a face-modell nem adja vissza a 2024-es megyei/tagállami eredményt: ${maxCtyDev} / ${maxStDev}`);
  for (let i = 0; i < NC; i++) if (res[Y24][i] && nf[i]) must(cV[i] === res[Y24][i].d + res[Y24][i].r, 'face-szavazatok összege ≠ megyei kétpárti szavazat: ' + sp.cty[i]); }
// Alaszka és Connecticut becsült sorai a megfelelő tagállami összeget adják ki
[Y16, Y20, Y24].forEach((yi, k) => { const o = stOff[yi].get('AK'), s = stSum[k][akSt]; must(s.d === o.d && s.r === o.r && s.t === o.t, 'AK: a borough-ok összege nem a hivatalos tagállami eredmény ' + YEARS[yi]); });
[Y16, Y20].forEach((yi, k) => { const o = fileSum[yi].get('CT'), s = stSum[k][stIdx.get('09')]; must(s.d === o.d && s.r === o.r && s.t === o.t, 'CT: a régiók összege nem a régi megyék összege ' + YEARS[yi]); });
// hivatalos tagállami kétpárti arány a megyei forrás összegéhez képest (2024)
let maxOffDev = 0, natD = 0, natR = 0, natT = 0;
for (const [u, o] of stOff[Y24]) { const s = stSum[2][uspsIdx.get(u)]; maxOffDev = Math.max(maxOffDev, Math.abs(s.d / (s.d + s.r) - o.d / (o.d + o.r))); natD += s.d; natR += s.r; natT += s.t; }
must(maxOffDev < 0.0005, 'a megyei forrás 2024-es tagállami kétpárti aránya 0,05 százalékpontnál jobban eltér a hivatalostól: ' + maxOffDev);
const nat2p24 = natD / (natD + natR);
must(Math.abs(nat2p24 - NAT[Y24]) < 1e-12 && Math.abs(nat2p24 - 0.4925) < 0.0003, 'országos kétpárti demokrata arány 2024: ' + nat2p24);
{ let dWins = 0; for (let s = 0; s < NST; s++) if (stDiv[s] > 0 && stSum[2][s].d > stSum[2][s].r) dWins++; must(dWins === 20, '2024: 19 tagállam + DC demokrata többségű kell legyen a megyei összegből: ' + dWins); }
// független ellenőrzés a 119. Kongresszus körzetein (ezekre semmit sem kalibráltunk): a becsült 2024-es elnökválasztási kétpárti arány
// és a 2024-es képviselőházi választás hivatalos (Clerk) kétpárti aránya a mindkét nagy párt által megvívott körzetekben
const h24 = csv(path.join(ER, 'house_races_1976_2024.csv')).filter((r) => r.year === '2024' && r.territory === '0' && r.special === '0' && r.major_contested === '1' && +r.dem_votes > 0 && +r.rep_votes > 0);
const h24x = [], h24y = [];
for (const r of h24) { const u = LAY.cd119.get(sp.st[uspsIdx.get(r.state)].fips + r.district); must(u !== undefined, 'a 2024-es képviselőházi körzet nem illeszthető: ' + r.state + '-' + r.district); h24x.push(lay.cd119[Y24].s[u]); h24y.push(+r.dem_votes / (+r.dem_votes + +r.rep_votes)); }
const rk24 = corr(ranks(h24x), ranks(h24y)).r, lin24 = corr(h24x.map(lgt), h24y.map(lgt));
must(h24.length > 380 && rk24 > 0.9, 'a CD119-becslés rangkorrelációja a 2024-es képviselőházi eredménnyel nem éri el a 0,9-et: ' + rk24);
// a végleges (visszafejtett) körzeti becslés és a Cook PVI
const cdS24 = lay.cd120[Y24].s, cdS20 = lay.cd120[Y20].s;
const pviEst = pviFrom(cdS24, cdS20), pviErr = pviEst.map((p, u) => H.pvi[u] - p);
const pviFit = corr(pviEst, H.pvi);
must(rms(pviErr) < 0.4 && maxAbs(pviErr) < 2, 'a végleges CD120-becslés eltérése a Cook PVI-től nagyobb a vártnál: ' + rms(pviErr));

// ---------- megyei maradékok: b (2024-hez rögzítve), valamint a 2016-os és 2020-as regresszió maradéka
const bRes = [Y16, Y20, Y24].map((yi) => { const o = new Float64Array(NC).fill(NaN); for (let i = 0; i < NC; i++) if (res[yi][i] && cZ[i]) o[i] = dlog(res[yi][i].d / res[yi][i].r) - model(yi, cZ[i], stDiv[ctySt[i]]); return o; });
const swingFit = [Y16, Y20].map((yi) => { // mennyit magyaráz az együtthatók változása a megyei elmozdulásból (2024-ig; dokumentált megyék)
  const act = [], expl = [], w = [];
  for (let i = 0; i < NC; i++) if (stat[yi][i] === 'd' && stat[Y24][i] === 'd' && cZ[i]) { act.push(cL24[i] - dlog(res[yi][i].d / res[yi][i].r)); expl.push(model(Y24, cZ[i], stDiv[ctySt[i]]) - model(yi, cZ[i], stDiv[ctySt[i]])); w.push(res[Y24][i].d + res[Y24][i].r); }
  const c = corr(expl, act, w); let sw = 0, m = 0; for (let j = 0; j < act.length; j++) { sw += w[j]; m += w[j] * act[j]; } m /= sw;
  let sst = 0, sse = 0; for (let j = 0; j < act.length; j++) { sst += w[j] * (act[j] - m) ** 2; sse += w[j] * (act[j] - expl[j]) ** 2; }
  return { y: YEARS[yi], r: c.r, slope: c.slope, r2: 1 - sse / sst, sdAct: Math.sqrt(sst / sw), sdUnexpl: Math.sqrt(sse / sw) };
});

// ---------- a 2026-os eredményekből adódó országos környezet: logit(D kétpárti 2026) − logit(becsült elnökválasztási kétpárti 2024)
const hy = h26y.map(lgt), hx = cont.map((u) => lgt(cdS24[u])), hinc = cont.map((u) => (H.inc[u] === 'D' ? 1 : H.inc[u] === 'R' ? -1 : 0));
const hdiff = hy.map((y, j) => y - hx[j]);
const envRaw = sum(hdiff) / cont.length, envMed = median(hdiff);
const bEnv = wls(cont.map((_, j) => Float64Array.from([1, hinc[j]])), hdiff, cont.map(() => 1)); // E és a hivatalban lévők előnye (a lean együtthatója 1)
const bFree = wls(cont.map((_, j) => Float64Array.from([1, hinc[j], hx[j]])), hy, cont.map(() => 1));
const envNat = lgt(natH.d / (natH.d + natH.r)) - lgt(nat2p24);
const rk = rank26(cdS24), rkLin = corr(hx, hy);
must(rk > 0.9, 'a CD-lean rangkorrelációja a 2026-os körzeti eredménnyel nem éri el a 0,9-et: ' + rk);
const perfSd = Math.sqrt(sum(hdiff.map((x, j) => (x - bEnv[0] - bEnv[1] * hinc[j]) ** 2)) / cont.length);

// ---------- országos részvételi sor (elnökválasztás / félidő): leadott szavazat a legmagasabb tisztségre és CPS szerinti választókorú népesség
const bm = JSON.parse(fs.readFileSync(path.join(ER, 'benchmarks.json'), 'utf8')).turnout.by_year;
const tn = { y: [], k: '', b: [], vap: [], s: '', nr: [] };
// félidőben a szavazatszám a képviselőházi körzetek összege: azok a körzetek, amelyekben az egyetlen jelölt mellett nem közöltek szavazatszámot
// (nr = a számuk), kimaradnak, ezért a félidős részvétel alsó becslés (elnökválasztási évben az elnökre leadott szavazat teljes: nr = 0)
const hrRows = csv(path.join(ER, 'house_races_1976_2024.csv')).filter((r) => r.special === '0' && r.territory === '0');
for (const y of Object.keys(bm).map(Number).sort((a, b) => a - b)) {
  const r = bm[y]; tn.y.push(y); tn.k += r.type === 'presidential' ? 'P' : 'M'; tn.b.push(Math.round(r.ballots_highest_office / 1000)); tn.vap.push(Math.round(r.cps_voting_age_pop_thousands)); tn.s += y <= 2000 ? 'a' : 'o';
  if (r.type === 'midterm') { const q = hrRows.filter((x) => +x.year === y); must(q.length === 435 && q.reduce((a, x) => a + +x.total_votes, 0) === r.ballots_highest_office, 'félidős szavazatszám = a 435 körzet közölt szavazatainak összege: ' + y); tn.nr.push(q.filter((x) => x.no_vote_reported === '1').length); } else tn.nr.push(0);
  must(r.type === 'presidential' || r.type === 'midterm', 'részvételi sor: ismeretlen választástípus');
  must(Math.abs((r.ballots_highest_office / 1000 / r.cps_voting_age_pop_thousands) * 100 - r.votes_per_vap_pct) < 0.06, 'részvételi sor: az arány nem egyezik');
}
must(tn.y.length === 24 && tn.y[0] === 1976 && tn.y[23] === 2024 && tn.b[23] === 155238 && !tn.y.includes(2022), 'országos részvételi sor: 1976–2024, 24 választás (2022 nélkül)');

// ---------- kimenet
const q = sp.cty.map((c, i) => { const st = c.slice(0, 2); return !votes(i) ? 'x' : st === '02' ? 'a' : st === '09' ? 'c' : i === KALAWAO ? 'k' : i === BROOMFIELD ? 'b' : st === '36' ? 'n' : 'd'; }).join('');
const col3 = (yi, k) => encInts(sp.cty.map((_, i) => { const v = res[yi][i]; return v ? (k === 'o' ? v.t - v.d - v.r : v[k]) : 0; }));
const share = (yi, i) => { const s = S2(yi, i); return Number.isFinite(s) ? Math.round(1000 * s) : -1; };
// trend: láncolt különbségek 2016-tól visszafelé (s12 = S2012 − S2016, s08 = S2008 − S2012, …); hiányzó érték helyén 0, a státuszt `q` adja
const trend = []; { let prev = sp.cty.map((_, i) => share(Y16, i)); for (let yi = Y16 - 1; yi >= 0; yi--) { const cur = sp.cty.map((_, i) => share(yi, i)); trend[yi] = cur.map((s, i) => (s < 0 || prev[i] < 0 ? 0 : s - prev[i])); prev = cur.map((s, i) => (s < 0 ? prev[i] : s)); } }
const turnCol = (k) => sp.cty.map((_, i) => { const yi = [Y16, Y20, Y24][k], v = res[yi][i]; return v && cvapY[k][i] > 0 && i !== KALAWAO ? Math.round((1000 * v.t) / cvapY[k][i]) : -1; });
const t24 = turnCol(2), t20 = turnCol(1), t16 = turnCol(0);
const b24 = Array.from(bRes[2], (x) => (Number.isFinite(x) ? Math.round(x * 1000) : 0));
const bd = (k) => Array.from(bRes[k], (x, i) => (Number.isFinite(x) && Number.isFinite(bRes[2][i]) ? Math.round(x * 100) - Math.round(b24[i] / 10) : 0));
const sCol = (Lr, yi) => lay[Lr][yi].s.map((s) => (Number.isFinite(s) ? Math.round(s * 1000) : -1));
const layOut = (Lr) => { const s24 = sCol(Lr, Y24), s20 = sCol(Lr, Y20), s16 = sCol(Lr, Y16);
  return { s24: encInts(s24), d20: encInts(s20.map((s, u) => (s < 0 ? 0 : s - s24[u]))), d16: encInts(s16.map((s, u) => (s < 0 ? 0 : s - s24[u]))) }; };
must(incImp.length <= 5, 'váratlanul sok megyében hiányzik a medián háztartási jövedelem: ' + incImp.length);
const GOT = '2026-12-30';
const SRC = [
  { id: 'medsl-county', pub: 'MIT Election Data and Science Lab', title: 'County Presidential Election Returns 2000–2016 (GitHub-kiadás, 20190722-es változat)', url: 'https://raw.githubusercontent.com/MEDSL/county-returns/master/countypres_2000-2016.csv', got: GOT, lic: 'a tárolóban nincs licencfájl (a Dataverse-kiadás, doi:10.7910/DVN/VOQCHQ, CC0 – nem ellenőrzött)', kind: 'academic' },
  { id: 'tonmcg', pub: 'Tony McGovern (tonmcg/US_County_Level_Election_Results_08-24)', title: 'US County Level Presidential Results 2020, 2024 – médiaoldalak eredményközléseiből gyűjtve (doi:10.5281/zenodo.14223604)', url: 'https://raw.githubusercontent.com/tonmcg/US_County_Level_Election_Results_08-24/master/', got: GOT, lic: 'MIT', kind: 'tertiary' },
  { id: 'fec', pub: 'Federal Election Commission', title: 'Federal Elections 2004–2020; 2024 Presidential General Election Results (tagállami összegek)', url: 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/', got: GOT, lic: 'közkincs (az Egyesült Államok szövetségi kormányának műve)', kind: 'official' },
  { id: 'medsl-state', pub: 'MIT Election Data and Science Lab', title: 'U.S. President 1976–2016, tagállami szint (GitHub-kiadás; forrása a Képviselőház jegyzője)', url: 'https://raw.githubusercontent.com/MEDSL/constituency-returns/master/1976-2016-president.csv', got: GOT, lic: 'a tárolóban nincs licencfájl', kind: 'academic' },
  { id: 'acs5', pub: 'U.S. Census Bureau', title: 'American Community Survey, ötéves becslések 2020–2024, táblaalapú összefoglaló fájl: megyék, kongresszusi és tagállami körzetek, megyerészek (B15003, B03002, B01001, B19013, B19301, B29001: választókorú állampolgárok)', url: 'https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/', got: GOT, lic: 'közkincs (az Egyesült Államok szövetségi kormányának műve)', kind: 'official' },
  { id: 'blocks', pub: 'U.S. Census Bureau', title: '2020-as népszámlálás, P.L. 94-171 blokkadatok; a 119. és a 120. Kongresszus, valamint a tagállami körzetek blokkmegfeleltetési és kapcsolati fájljai', url: 'https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/', got: GOT, lic: 'közkincs (az Egyesült Államok szövetségi kormányának műve)', kind: 'official' },
  { id: 'popest', pub: 'U.S. Census Bureau', title: 'Népességbecslések: megyék (Vintage 2025) és 2010-es népszámlálási értékeik; tagállamok 2010-es és 2020-as népszámlálási értékei', url: 'https://www2.census.gov/programs-surveys/popest/datasets/', got: GOT, lic: 'közkincs (az Egyesült Államok szövetségi kormányának műve)', kind: 'official' },
  { id: 'cps', pub: 'U.S. Census Bureau', title: 'Current Population Survey, Voting and Registration, A-1 (1976–2020) és A-9 (2024) történeti tábla: választókorú népesség', url: 'https://www2.census.gov/programs-surveys/cps/tables/time-series/voting-historical-time-series/a1.xlsx', got: GOT, lic: 'közkincs (az Egyesült Államok szövetségi kormányának műve)', kind: 'official' },
  { id: 'house-returns', pub: 'MIT Election Data and Science Lab; Federal Election Commission', title: 'A legmagasabb tisztségre leadott szavazatok: MEDSL U.S. President és U.S. House 2000-ig, FEC Federal Elections 2002–2024', url: 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/', got: GOT, lic: 'közkincs (FEC); nincs licencfájl (MEDSL)', kind: 'academic' },
  { id: 'wiki-house-2026', pub: 'Wikipedia', title: '2026 United States House of Representatives elections (1393874362. változat): körzeti eredmények, országos szavazatösszeg, részvétel', url: 'https://en.wikipedia.org/w/index.php?title=2026_United_States_House_of_Representatives_elections&oldid=1393874362', got: GOT, lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'cook-pvi', pub: 'Wikipedia (az index összeállítója: The Cook Political Report)', title: 'A 2026-os képviselőházi választás szócikkének körzeti táblája, „PVI” oszlop (1393874362. változat): a 2026-os körzetek Cook Partisan Voting Indexe; csak a körzeti becslések kalibrálására és ellenőrzésére, az értékek nincsenek a csomagban', url: 'https://en.wikipedia.org/w/index.php?title=2026_United_States_House_of_Representatives_elections&oldid=1393874362', got: GOT, lic: 'CC BY-SA 4.0 (a tábla); az indexértékeket a csomag nem közli', kind: 'tertiary' },
];
const stCols = ['d16', 'r16', 'o16', 'd20', 'r20', 'o20', 'd24', 'r24', 'o24', 's12', 's08', 's04', 's00'];
const status = { 'cty.q': 'doc', 'cty.nf': 'doc', 'cty.al': 'doc', 'cty.b': 'est', 'cty.b16': 'est', 'cty.b20': 'est', 'cty.t16': 'est', 'cty.t20': 'est', 'cty.t24': 'est', 'face.o': 'est', 'face.v': 'est',
  'st.div': 'doc', 'st.nc': 'doc', 'st.d': 'doc', 'st.r': 'doc', 'st.o': 'doc', 'model.m': 'est', 'model.s': 'est', 'model.beta': 'est', 'model.fe': 'est', 'model.fit': 'est', 'model.g': 'est', 'model.cal': 'est', 'model.turn': 'est', 'model.imp': 'est', 'exc': 'doc',
  'h26.w': 'doc', 'h26.dp': 'doc', 'h26.rp': 'doc', 'h26.inc': 'doc', 'h26.fl': 'doc', 'h26.ro': 'doc', 'h26.del': 'doc', 'h26.nat': 'doc', 'h26.env': 'est', 'tn.b': 'doc', 'tn.vap': 'doc', 'tn.nr': 'doc' };
for (const c of stCols) status['cty.' + c] = 'mixed';
for (const Lr of LAYERS) for (const c of ['s24', 'd20', 'd16']) status[Lr + '.' + c] = 'est';
const out = {
  meta: { v: 1, asOf: '2026-12-30', sources: SRC, status,
    notes: ['cty szavazat- és trendoszlopok – soronkénti állapot a cty.q-ban: d = dokumentált (2000–2016 medsl-county, tudományos; 2020 és 2024 tonmcg, harmadlagos); n = ugyanez, de az s04 és az s12 a hivatalos tagállami összegre skálázott becslés (fúziós listák); b = a 2000-es érték hiányzik; c = 2024 dokumentált, 2000–2020 modellbecslés; a = minden év modellbecslés (a tagállami összeg hivatalos: fec, medsl-state); k = nincs külön eredmény (a cty.al[1] megyében számolják); x = nincs elnökválasztás',
      'st.d/r/o: az adott év forrásának (ysrc) megyei sorai összegezve; Alaszka: hivatalos tagállami összeg (fec). exc: két dokumentált forrás számtani különbsége (a megyei fájl tagállami összege a hivatalos tagállami összeghez képest; 2000-ben az összes szavazat a medsl-state jelöltsorainak összege az üres és érvénytelen szavazólapok sorai nélkül), modell nélkül',
      'h26: harmadlagos forrás (wiki-house-2026); a százalékok a forrás 2026-12-30-i állapotát mutatják, egyes tagállamokban még nem hitelesített eredmények. tn.s soronként: a = tudományos (medsl-state, house-returns), o = hivatalos (fec); tn.vap: cps. tn.nr: ennyi körzetben nem közöltek szavazatszámot (egyetlen jelölt); félidőben a tn.b ezek nélküli összeg, tehát a részvétel alsó határa',
      'A körzeti és a face-értékek modellbecslések: a megyei eredményekhez rögzítve és a cook-pvi indexre kalibrálva; a módszer leírása: tools/data/us/README-lean.md'] },
  yrs: YEARS, ysrc: YEARS.map((y) => (y <= 2016 ? 'medsl-county' : 'tonmcg')),
  cty: { q, d16: col3(Y16, 'd'), r16: col3(Y16, 'r'), o16: col3(Y16, 'o'), d20: col3(Y20, 'd'), r20: col3(Y20, 'r'), o20: col3(Y20, 'o'), d24: col3(Y24, 'd'), r24: col3(Y24, 'r'), o24: col3(Y24, 'o'),
    s12: encInts(trend[3]), s08: encInts(trend[2]), s04: encInts(trend[1]), s00: encInts(trend[0]),
    b: encInts(b24), b16: encInts(bd(0)), b20: encInts(bd(1)),
    t24: encInts(t24), t20: encInts(t20.map((t, i) => (t < 0 ? 0 : t - t24[i]))), t16: encInts(t16.map((t, i) => (t < 0 ? 0 : t - t24[i]))),
    nf: encInts(nf), al: [KALAWAO, MAUI] },
  face: { o: encInts(faceO), v: encInts(faceV), oq: OQ },
  cd120: layOut('cd120'), cd119: layOut('cd119'), sldu: layOut('sldu'), sldl: layOut('sldl'),
  st: { div: stDiv, nc: sp.st.map((_, s) => ctySt.filter((x) => x === s).length), d: stSum.map((a) => a.map((s) => s.d)), r: stSum.map((a) => a.map((s) => s.r)), o: stSum.map((a) => a.map((s) => s.t - s.d - s.r)) },
  model: { dims: DIMS, m: Array.from(dimM), s: Array.from(dimS), beta, fe, fit: { n: fit.map((f) => f.n), r2: fit.map((f) => r4(f.r2)), sd: fit.map((f) => r4(f.sd)), cv: fit.map((f) => r4(f.r2cv)) },
    g: Array.from(gW), cal: { rho: RHO, lam: LAMBDA, rmse: [r4(calBase.rmse), r4(calA.rmse), r4(rms(pviErr))], whole: [wholeCd.length, r4(rms(wholeErr))] },
    turn: { beta: turnFit.beta, fe: turnFit.fe, r2: r4(turnFit.r2), sd: r4(turnFit.sd) }, imp: incImp },
  exc,
  h26: { src: 'wiki-house-2026', w: H.w.join(''), dp: encInts(H.dp), rp: encInts(H.rp), inc: H.inc.join(''), fl: H.fl.join(''), ro: H.ro.join(''), del: { st: sp.del.map((f) => stIdx.get(f)), w: del.map((d) => d.w), p: del.map((d) => d.p) },
    nat: natH, env: { e: r4(bEnv[0]), inc: r4(bEnv[1]), raw: r4(envRaw), med: r4(envMed), nat: r4(envNat), n: cont.length, sd: r4(perfSd) } },
  tn,
};
const bytes = write('lean.json', out, 300000);

// ---------- jelentés
const pct = (x, d = 2) => (100 * x).toFixed(d);
say(`\nsorok: megye ${NC}, face ${NF}, CD120 ${sp.cd120.length}, CD119 ${sp.cd119.length}, SLDU ${sp.sldu.length}, SLDL ${sp.sldl.length}; lean.json ${bytes} bájt`);
const sizeOf = (v) => Buffer.byteLength(JSON.stringify(v)); // UTF-8 bájt (a fejléc ékezetes szövege miatt nem a karakterszám)
say('táblaméretek (bájt):', Object.entries(out).map(([k, v]) => `${k} ${sizeOf(v)}`).join(', '));
say('megyei oszlopok:', Object.entries(out.cty).map(([k, v]) => `${k} ${sizeOf(v)}`).join(', '));
say('face-oszlopok:', Object.entries(out.face).map(([k, v]) => `${k} ${sizeOf(v)}`).join(', '));
say(`megyei státuszok (cty.q): ${[...'dnbcakx'].map((c) => `${c} ${[...q].filter((x) => x === c).length}`).join(', ')}`);
say(`\nstandardizálás (népességgel súlyozott megyei átlag ± szórás, 50 tagállam + DC): ${DIMS.map((d, k) => `${d} ${dimM[k]}±${dimS[k]}`).join(', ')}; becsült medián jövedelem: ${mhiEst} megye (${incImp.map(([i, v]) => `${sp.cty[i]}: ${v} dollár`).join(', ')})`);
say('\nregresszió (8 dimenzió + 9 körzeti állandó; súly: kétpárti szavazat; csak dokumentált egységek):');
say('év    n     R²      R²(cv5) szórás(logit) RMSE(arány)  ' + DIMS.map((d) => d.padStart(7)).join(''));
for (let yi = 0; yi < NY; yi++) say(`${YEARS[yi]}  ${fit[yi].n}  ${fit[yi].r2.toFixed(4)}  ${fit[yi].r2cv.toFixed(4)}   ${fit[yi].sd.toFixed(4)}       ${fit[yi].rmse.toFixed(4)}     ` + beta[yi].map((b) => b.toFixed(3).padStart(7)).join(''));
say('körzeti állandók (1 New England … 9 Pacific):'); for (let yi = 0; yi < NY; yi++) say(`${YEARS[yi]}  ` + fe[yi].map((b) => b.toFixed(3).padStart(7)).join(''));
say('összehasonlítás – R² / R²(cv5): állandók nélkül | tagállami állandókkal');
for (let yi = 0; yi < NY; yi++) say(`${YEARS[yi]}  ${altFit[yi].r2none.toFixed(4)} / ${altFit[yi].cvNone.toFixed(4)} | ${altFit[yi].r2state.toFixed(4)} / ${altFit[yi].cvState.toFixed(4)}`);
say('2024-es együtthatók a három specifikációban (körzeti | nincs | tagállami):'); for (let k = 0; k < K; k++) say(`  ${DIMS[k].padEnd(5)} ${beta[Y24][k].toFixed(3)} | ${altFit[Y24].b0[k].toFixed(3)} | ${altFit[Y24].bS[k].toFixed(3)}`);
{ // egy körzet kihagyásával újrabecsült 2024-es együtthatók szélső értékei
  const S = sample(Y24), lo = new Array(K).fill(Infinity), hi2 = new Array(K).fill(-Infinity);
  for (let d = 1; d <= 9; d++) { const keep = []; for (let j = 0; j < S.y.length; j++) if (stDiv[S.sts[j]] !== d) keep.push(j); const cols = [...Array(K).keys(), ...[...Array(9).keys()].filter((x) => x !== d - 1).map((x) => K + x)];
    const b = wls(keep.map((j) => Float64Array.from(cols.map((c) => S.X[j][c]))), keep.map((j) => S.y[j]), keep.map((j) => S.w[j])); for (let k = 0; k < K; k++) { lo[k] = Math.min(lo[k], b[k]); hi2[k] = Math.max(hi2[k], b[k]); } }
  say('2024, egy-egy körzet kihagyásával: ' + DIMS.map((d, k) => `${d} ${lo[k].toFixed(3)}…${hi2[k].toFixed(3)}`).join(', ')); }
say('megyei elmozdulások magyarázata az együtthatók változásával (logit, szavazattal súlyozva):', swingFit.map((s) => `${s.y}→2024: r ${s.r.toFixed(3)}, meredekség ${s.slope.toFixed(2)}, R² ${s.r2.toFixed(3)}, tényleges szórás ${s.sdAct.toFixed(4)}, magyarázatlan ${s.sdUnexpl.toFixed(4)}`).join(' | '));
{ const YS = [Y16, Y20, Y24];
  const sdB = (k) => { let sw = 0, s2 = 0; for (let i = 0; i < NC; i++) if (stat[YS[k]][i] === 'd' && Number.isFinite(bRes[k][i])) { const w = res[YS[k]][i].d + res[YS[k]][i].r; sw += w; s2 += w * bRes[k][i] ** 2; } return Math.sqrt(s2 / sw); };
  const cb = (a, c) => { const x = [], y = [], w = []; for (let i = 0; i < NC; i++) if (stat[YS[a]][i] === 'd' && stat[YS[c]][i] === 'd' && Number.isFinite(bRes[a][i]) && Number.isFinite(bRes[c][i])) { x.push(bRes[a][i]); y.push(bRes[c][i]); w.push(res[Y24][i].d + res[Y24][i].r); } return corr(x, y, w).r; };
  say(`megyei maradék (b) szórása: 2016 ${sdB(0).toFixed(4)}, 2020 ${sdB(1).toFixed(4)}, 2024 ${sdB(2).toFixed(4)}; a maradékok korrelációja 2016–2024 ${cb(0, 2).toFixed(3)}, 2020–2024 ${cb(1, 2).toFixed(3)}`); }
say(`\nrészvételi modell (2024, logit(szavazat/CVAP)): n ${turnFit.n}, R² ${turnFit.r2.toFixed(4)}, R²(cv5) ${turnFit.r2cv.toFixed(4)}, szórás ${turnFit.sd.toFixed(4)}; együtthatók ${DIMS.map((d, k) => `${d} ${turnFit.beta[k]}`).join(', ')}; állandók ${turnFit.fe.join(' ')}`);
{ const tot = (k, yi) => { let v = 0, c = 0; for (let i = 0; i < NC; i++) if (res[yi][i] && cvapY[k][i] > 0) { v += res[yi][i].t; c += cvapY[k][i]; } return [v, c]; };
  say('országos szavazat/CVAP (becsült nevezővel): ' + [[0, Y16], [1, Y20], [2, Y24]].map(([k, yi]) => { const [v, c] = tot(k, yi); return `${YEARS[yi]}: ${pct(v / c, 1)} % (CVAP ${Math.round(c)})`; }).join(', ') + `; 2016-os népesség tagállami ütemmel: ${pop16ByState} megye; megyei részvétel 2024 szélső értékei: ${Math.min(...t24.filter((t) => t >= 0)) / 10} % … ${Math.max(...t24) / 10} %`); }
say(`\nIPF (${IPF_SWEEPS} kör; a legnagyobb relatív eltérés a legalább 50 fős peremcéloknál):`, ipfRep.join(' | ')); say('IPF kihagyott peremegységek:', PARTS.map((P) => `${P.name} ${P.dropped}/${P.keys.length}`).join(', '));
say(`\nmegyén belüli szerkezet (CD120, n = ${NCD}; PVI-eltérés pontban, 2026-os rangkorreláció a ${cont.length} megvívott körzetben, a logit-eltérés szórása):`);
say(`  megyei együtthatókkal (β_2024):      RMSE ${calBase.rmse.toFixed(3)}, legnagyobb ${calBase.max.toFixed(1)}, rang ${calBase.rank.toFixed(4)}, szórás ${calBase.sd.toFixed(4)}`);
say(`  A: kalibrált gradiens g (${fitA.iters} iteráció): RMSE ${calA.rmse.toFixed(3)}, legnagyobb ${calA.max.toFixed(1)}, rang ${calA.rank.toFixed(4)}, szórás ${calA.sd.toFixed(4)}${cvA === null ? '' : `; ötszörös keresztellenőrzés RMSE ${cvA.toFixed(3)}`}`);
say(`  A+B: körzeti eltolásokkal (${fitB.iters} iteráció): RMSE ${calB.rmse.toFixed(3)}, legnagyobb ${calB.max.toFixed(2)}, rang ${calB.rank.toFixed(4)}, szórás ${calB.sd.toFixed(4)}`);
say(`  g = ${DIMS.map((d, k) => `${d} ${gW[k]}`).join(', ')}  (β_2024 = ${beta[Y24].join(', ')})`);
say(`  τ: szórás ${rms(Array.from(tauW)).toFixed(3)}, legnagyobb ${maxAbs(tauW).toFixed(2)}, |τ| > 0,3: ${Array.from(tauW).filter((t) => Math.abs(t) > 0.3).length} körzet`);
say(`  egész megyékből álló körzetek (megosztott megyéből < 1 % szavazat): ${wholeCd.length}; PVI-eltérésük RMSE ${rms(wholeErr).toFixed(3)}, legnagyobb ${maxAbs(wholeErr).toFixed(2)} (a PVI egészre kerekített: ±0,5)`);
say(`  a kiszállított (kvantált, visszafejtett) oszlopokból: RMSE ${rms(pviErr).toFixed(3)}, legnagyobb ${maxAbs(pviErr).toFixed(2)}, |eltérés| > 0,5: ${pviErr.filter((e) => Math.abs(e) > 0.5).length}, > 1: ${pviErr.filter((e) => Math.abs(e) > 1).length}; r ${pviFit.r.toFixed(4)}, meredekség ${pviFit.slope.toFixed(3)}`);
say(`\nellenőrzések: face→megye legnagyobb eltérés ${maxCtyDev.toExponential(1)} szavazat, face→tagállam ${maxStDev.toExponential(1)} szavazat; megyei forrás vs hivatalos tagállami kétpárti arány 2024: legfeljebb ${pct(maxOffDev, 4)} százalékpont`);
say(`országos kétpárti D arány a megyei sorokból: ${YEARS.map((y, yi) => `${y} ${pct(NAT[yi], 3)} %`).join(', ')} (2024: D ${natD}, R ${natR}, összes ${natT})`);
say(`0,5 %-nál nagyobb megyei–tagállami eltérések: ${exc.length} tagállam-év: ` + exc.map((e) => `${e[0]} ${sp.st[e[1]].usps} (D ${e[2] / 10} %, R ${e[3] / 10} %, össz. ${e[4] / 10} %)`).join('; '));
say(`NY fúziós korrekció: 2004 D×${fus[1].fd.toFixed(4)} R×${fus[1].fr.toFixed(4)}, 2012 D×${fus[3].fd.toFixed(4)} R×${fus[3].fr.toFixed(4)}`);
say(`\n2026-os képviselőház: megvívott körzet ${cont.length}; rangkorreláció (CD120 lean ↔ 2026 kétpárti D) ${rk.toFixed(4)}, lineáris (logit) ${rkLin.r.toFixed(4)}, meredekség ${rkLin.slope.toFixed(3)}`);
say(`független ellenőrzés (CD119, 2024-es képviselőházi választás, hivatalos): megvívott körzet ${h24.length}; rangkorreláció ${rk24.toFixed(4)}, lineáris (logit) ${lin24.r.toFixed(4)}, meredekség ${lin24.slope.toFixed(3)}`);
say(`környezet (logit): E ${bEnv[0].toFixed(4)} (hivatalban lévők előnye ${bEnv[1].toFixed(4)}), nyers átlag ${envRaw.toFixed(4)}, medián ${envMed.toFixed(4)}, országos szavazatarányból ${envNat.toFixed(4)}; szabad meredekséggel: E ${bFree[0].toFixed(4)}, inc ${bFree[1].toFixed(4)}, meredekség ${bFree[2].toFixed(3)}; körzeti eltérés szórása ${perfSd.toFixed(4)}`);
say(`E százalékpontban 50 %-nál: ${pct(sig(bEnv[0]) - 0.5, 2)}; a 2024-es országos arányhoz adva: ${pct(sig(lgt(nat2p24) + bEnv[0]), 2)} % kétpárti D; országos képviselőházi kétpárti D 2026: ${pct(natH.d / (natH.d + natH.r), 2)} %`);
say(`hivatalban lévő indulók: D ${H.inc.filter((x) => x === 'D').length}, R ${H.inc.filter((x) => x === 'R').length}, mindkettő ${H.inc.filter((x) => x === 'B').length}, egyéb ${H.inc.filter((x) => x === 'I').length}, nyílt ${H.inc.filter((x) => x === '0').length}; százalék nélküli vagy egypárti körzet: ${NCD - cont.length}`);
if (DIAG) {
  { // a magyarázó változók együttmozgása: varianciainflációs tényező (VIF) dimenziónként, a 2024-es mintán, szavazattal súlyozva
    const S = sample(Y24), vif = [];
    for (let k = 0; k < K; k++) { const X = S.X.map((x) => Float64Array.from([...x].filter((_, j) => j !== k))), y = S.X.map((x) => x[k]); vif.push(1 / (1 - fitStats(X, y, S.w, wls(X, y, S.w)).r2)); }
    say('\nVIF (2024, a többi dimenzióra és a körzeti állandókra vetítve): ' + DIMS.map((d, k) => `${d} ${vif[k].toFixed(2)}`).join(', ')); }
  { // a kalibráció hatása a 119. Kongresszus körzetein (ezekre nincs körzeti index): rangkorreláció a 2024-es képviselőházi eredménnyel
    const idx = h24.map((r) => LAY.cd119.get(sp.st[uspsIdx.get(r.state)].fips + r.district));
    const rkOf = (L) => { const s = layerShares(fLay.cd119, NCD, L, fN).s; const x = idx.map((u) => s[u]); return [corr(ranks(x), ranks(h24y)).r, corr(x.map(lgt), h24y.map(lgt)).r]; };
    const flat = new Float64Array(NF).fill(NaN); for (const u of units) for (const f of u.faces) flat[f] = u.L;
    const a = rkOf(flat), b = rkOf(pviEval(b24v, null).L24), c = rkOf(pviEval(gW, null).L24), d = rkOf(fL);
    say(`\nCD119 ↔ 2024-es képviselőházi eredmény (rang / lineáris logit): megyén belüli szerkezet nélkül ${a[0].toFixed(4)} / ${a[1].toFixed(4)}; megyei együtthatókkal ${b[0].toFixed(4)} / ${b[1].toFixed(4)}; kalibrált gradienssel ${c[0].toFixed(4)} / ${c[1].toFixed(4)}; körzeti eltolásokkal ${d[0].toFixed(4)} / ${d[1].toFixed(4)}`);
    const pv = (L) => { const y20 = faceYear(Y20, L, fN, cN); const e = pviFrom(layerShares(fLay.cd120, NCD, L, fN).s, layerShares(fLay.cd120, NCD, y20.L, y20.V).s).map((p, u) => H.pvi[u] - p); return `RMSE ${rms(e).toFixed(3)}, legnagyobb ${maxAbs(e).toFixed(1)}`; };
    say(`CD120 PVI megyén belüli szerkezet nélkül: ${pv(flat)}`); }
  say('\nlegnagyobb megyei részvételi értékek 2024 (szavazat/CVAP):', [...Array(NC).keys()].filter((i) => t24[i] >= 0).sort((a, b) => t24[b] - t24[a]).slice(0, 14).map((i) => `${sp.cty[i]} ${t24[i] / 10} % (szavazat ${res[Y24][i].t}, CVAP ${Math.round(cvapY[2][i])})`).join('; '), '| 100 % felett:', t24.filter((t) => t > 1000).length, '| 90 % felett:', t24.filter((t) => t > 900).length);
  const worst = [...Array(NCD).keys()].sort((a, b) => Math.abs(pviErr[b]) - Math.abs(pviErr[a])).slice(0, 15);
  say('\nlegnagyobb végső PVI-eltérések:', worst.map((u) => `${sp.cd120[u]} becslés ${pviEst[u].toFixed(1)} PVI ${H.pvi[u]} τ ${tauW[u].toFixed(2)} megosztott ${splitShare[u].toFixed(2)}`).join('; '));
  const bigT = [...Array(NCD).keys()].sort((a, b) => Math.abs(tauW[b]) - Math.abs(tauW[a])).slice(0, 15);
  say('legnagyobb τ:', bigT.map((u) => `${sp.cd120[u]} ${tauW[u].toFixed(2)}`).join('; '));
  say('AK borough-ok 2016/2020/2024 (becslés, kétpárti D %):', akB.map((i) => `${sp.cty[i]} ${[Y16, Y20, Y24].map((yi) => pct(res[yi][i].d / (res[yi][i].d + res[yi][i].r), 1)).join('/')}`).join(' '));
  say('CT régiók 2000…2024 (kétpárti D %; 2024 dokumentált):', [...Array(NC).keys()].filter((i) => sp.cty[i].startsWith('09')).map((i) => `${sp.cty[i]} ${YEARS.map((_, yi) => pct(S2(yi, i), 1)).join('/')}`).join(' '));
  const perf = cont.map((u, j) => [hdiff[j] - bEnv[0] - bEnv[1] * hinc[j], sp.cd120[u]]).sort((a, b) => b[0] - a[0]);
  say('legnagyobb felül-/alulteljesítés 2026 (logit):', perf.slice(0, 8).map((p) => `${p[1]} ${p[0].toFixed(2)}`).join('; '), ' … ', perf.slice(-8).map((p) => `${p[1]} ${p[0].toFixed(2)}`).join('; '));
}
