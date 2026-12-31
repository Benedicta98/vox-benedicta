import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dayOf } from '../src/core/calendar.ts';
import { faceLandKm2, facePop20, faceUnits } from '../src/usa/pack-geo.ts';
import { cdLabels, cdNumbers, pop2020, stateIndex, unitGeoids } from '../src/usa/pack-units.ts';
import { seatsByCensus } from '../src/usa/pack-elections.ts';
import { fedAllTerms, fedSeatsOn } from '../src/usa/pack-people-fed.ts';
import { HIST_FLAG_HU, histDistricts, histEmptyParts, histFaceGrade, histFaceParts, histGeoMeta, histGeoSourcesOf, histLinesChanged, histLinesCitation, histPlan, histPlanCongresses, histPlanSources } from '../src/usa/pack-hist-geo.ts';

const START = [[107, 2001, 1990, ['CA-32']], [111, 2009, 2000, ['IL-05']], [115, 2017, 2010, []], [117, 2021, 2010, ['LA-02', 'LA-05', 'NY-22']], [119, 2025, 2020, null]] as const;
const st = faceUnits('st'), pop = facePop20(), NF = pop.length, ix = (u: string): number => stateIndex(u);

test('régi körzetek: méret, fejléc, források', () => {
  const bytes = readFileSync(new URL('../data/usa/hist-geo.json', import.meta.url)).length; assert.ok(bytes <= 240000, `hist-geo.json ${bytes} bájt`);
  const m = histGeoMeta(), ids = new Set(m.sources.map((s) => s.id)); assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30'); assert.equal(ids.size, m.sources.length);
  assert.ok(m.sources.every((s) => s.url.startsWith('https://') && s.lic.length > 4 && ['official', 'academic'].includes(s.kind)));
  assert.ok(Object.values(m.status).every((s) => ['doc', 'mixed', 'est'].includes(s)));
  for (const k of Object.keys(m.status)) { const s = histGeoSourcesOf(k); assert.ok(s.length > 0 && s.every((x) => ids.has(x)), k); }
  // a szerzők kért hivatkozási alakja, és a származtatott adat mellett az MIT-licenc szövege
  assert.match(histLinesCitation(), /^Jeffrey B\. Lewis, Brandon DeVine, Lincoln Pitcher, and Kenneth C\. Martis\. \(2013\) Digital Boundary Definitions of U\.S\. Congressional Districts, 1789-2012\. \[Data file and code book\]\. Retrieved from http:\/\/cdmaps\.polisci\.ucla\.edu .*github\.com\/JeffreyBLewis.* on 2026-12-30\.$/);
  const readme = readFileSync(new URL('../tools/data/us/README-hist-geo.md', import.meta.url), 'utf8'); for (const s of ['Copyright (c) 2013-2018 Jeffrey B. Lewis', 'The above copyright notice and this permission notice shall be included', 'THE SOFTWARE IS PROVIDED "AS IS"']) assert.ok(readme.includes(s), s);
  assert.deepEqual(histPlanCongresses(), [107, 111, 115, 117, 119]); assert.throws(() => histPlan(112), RangeError);
  for (const c of histPlanCongresses()) for (let s = 0; s < 56; s++) { const p = histPlan(c), l = histPlanSources(c, s); assert.equal(l.length > 0, p.n[s] > 0); assert.ok(l.every((x) => ids.has(x))); }
});

test('régi körzetek: laponként érvényes körzet, a részek összege 1, a körzetek népessége lakosra pontos', () => {
  for (const [c] of START) {
    const p = histPlan(c), D = histDistricts(c), at = [0]; p.n.forEach((k) => at.push(at[at.length - 1] + k));
    assert.equal(D.length, at[56]); const got = new Float64Array(D.length), none: number[] = [], big = new Map<number, number>();
    for (const a of [p.d1, p.d2, p.f2, p.basis]) assert.equal(a.length, NF);
    p.xi.forEach((f, k) => { assert.ok(k === 0 || f >= p.xi[k - 1]); assert.ok(p.xf[k] > 0 && p.xf[k] <= p.f2[f] + 1e-7); big.set(f, (big.get(f) ?? 0) + p.xf[k]); });
    for (let f = 0; f < NF; f++) {
      if (p.d1[f] === 0) { none.push(f); continue; }
      assert.ok(p.d1[f] >= 1 && p.d1[f] <= p.n[st[f]] && p.d2[f] >= 0 && p.d2[f] <= p.n[st[f]] && p.d1[f] !== p.d2[f]); assert.equal(p.d2[f] > 0, p.f2[f] > 0);
      const first = 1 - p.f2[f] - (big.get(f) ?? 0); assert.ok(first > 0 && first >= p.f2[f] - 1e-6, `${c}/${f}: az első rész a legnagyobb`); if (big.has(f)) assert.ok(p.d2[f] > 0);
      assert.equal(p.basis[f] === 0, pop[f] > 0);
      if (p.d2[f]) { const q = histFaceParts(c, f); assert.ok(Math.abs(q.reduce((a, x) => a + x.share, 0) - 1) < 1e-6); assert.equal(new Set(q.map((x) => x.no)).size, q.length); for (const x of q) { assert.ok(x.no >= 1 && x.no <= p.n[st[f]] && x.share > 0); got[at[st[f]] + x.no - 1] += Math.round(x.share * pop[f]); if (pop[f]) assert.ok(Math.abs(x.share * pop[f] - Math.round(x.share * pop[f])) < 0.05, 'a rész egész számú lakos'); } }
      else got[at[st[f]] + p.d1[f] - 1] += pop[f];
    }
    D.forEach((d, k) => { if (d.flag !== 'no_faces') assert.equal(got[k], d.pop20, `${c} ${d.label}`); else { assert.equal(got[k], 0); assert.equal(d.pop20, pop2020('st')[d.st]); assert.equal(d.grade, 'd'); } });
    if (c === 119) { assert.equal(none.length, 8); assert.ok(none.every((f) => pop[f] === 0 && faceLandKm2()[f] === 0 && histFaceGrade(119, f) === '' && histFaceParts(119, f).length === 0)); } else assert.equal(none.length, 0);
    assert.ok([...p.near].every((f) => p.basis[f] === 2 && histFaceGrade(c, f) === 'd'));
  }
});

test('régi körzetek: helykiosztás, a csomag képviselői, üres helyek', () => {
  for (const [c, y, cen, vac] of START) {
    const p = histPlan(c), D = histDistricts(c), app = seatsByCensus(cen)!, label = new Set(D.map((d) => d.label)); assert.equal(label.size, D.length);
    for (let s = 0; s < 51; s++) assert.equal(p.n[s], app[s] || 1, `${c}/${s}`); assert.equal(D.filter((d) => !d.delegate).length, 435); assert.equal(D.length, c === 107 ? 440 : 441);
    const U = new Map(D.map((d) => [d.st * 100 + d.no, d])), key = (t: { st: number; n: number }): number => t.st * 100 + (t.n || 1), on = fedSeatsOn(dayOf(y, 1, 21)).filter((t) => t.ch === 'H'), occ = new Set(on.map(key));
    for (const k of occ) assert.ok(U.has(k), `${c}: a tag körzete hiányzik: ${k}`);
    if (vac) assert.deepEqual(D.filter((d) => !occ.has(d.st * 100 + d.no)).map((d) => d.label), vac);
    const all = new Set(fedAllTerms().filter((t) => t.ch === 'H' && t.start < dayOf(y + 2, 1, 3) && t.end > dayOf(y, 1, 3)).map(key)); assert.deepEqual([...all].sort((a, b) => a - b), [...U.keys()].sort((a, b) => a - b));
  }
  assert.equal(histPlan(107).n[ix('MP')], 0); assert.equal(histPlan(107).grade[ix('MP')], ''); assert.equal(histPlan(111).n[ix('MP')], 1);
});

test('régi körzetek: a 119. Kongresszus a pontos cd119 oszlop, a jelek és minőségek', () => {
  const p = histPlan(119), u = faceUnits('cd119'), no = cdNumbers(); for (let f = 0; f < NF; f++) assert.equal(p.d1[f], u[f] === 65535 ? 0 : no[u[f]] || 1); assert.ok(p.d2.every((x) => x === 0)); assert.equal(p.xi.length, 0); assert.equal(histEmptyParts(119).length, 0);
  assert.deepEqual(histDistricts(119).map((d) => d.label).sort(), cdLabels().slice().sort()); assert.deepEqual(histDistricts(119).map((d) => d.geoid).sort(), unitGeoids('cd').slice().sort());
  const flagged = (c: number): string => histPlan(c).flags.map((k, s) => (k && k !== 'delegate' && k !== 'no_faces' ? s + k : '')).filter(Boolean).join();
  assert.equal(flagged(107), ix('NC') + 'nc107_plan1997'); assert.equal(flagged(111), ''); assert.equal(flagged(115), ix('MN') + 'minor'); assert.equal(flagged(117), `${ix('CO')}minor,${ix('MN')}minor,${ix('NC')}nc117_one_source`); assert.equal(flagged(119), '');
  for (const [c] of START) histPlan(c).grade.forEach((g, s) => { assert.equal(g, histPlan(c).n[s] === 0 ? '' : ['AS', 'GU', 'MP', 'VI'].map(ix).includes(s) ? 'd' : c === 117 && s === ix('NC') ? 'c' : 'o'); const k = histPlan(c).flags[s]; assert.ok(!k || HIST_FLAG_HU[k].length > 10); });
  assert.deepEqual(histPlanSources(117, ix('NC')), ['lewis_nc117']); assert.deepEqual(histPlanSources(117, ix('VA')), ['tl2020_cd116']);
});

test('régi körzetek: kézzel kiolvasott értékek és a felosztás számai', () => {
  // cd107_parts.csv, 13. lap: AL-3 9 384 fő, AL-6 4 309 fő; 74. lap: AL-3 csak lakatlan tömbökkel érinti
  const q = histFaceParts(107, 13); assert.deepEqual(q.map((x) => [x.no, Math.round(x.share * 13693)]), [[3, 9384], [6, 4309]]);
  assert.deepEqual(histFaceParts(107, 74), [{ no: 4, share: 1 }]); assert.ok(histEmptyParts(107).some((e) => e.face === 74 && e.no === 3));
  // a 3670. (lakatlan, vízterületi) lap részei a tömbök vízfelületéből, m²: hist/cd-lines/water_parts.csv
  const water: Record<number, Record<number, number>> = { 107: { 1: 299597331, 2: 1304474, 5: 102655424, 7: 191705797, 9: 742188306, 10: 408632006 }, 111: { 2: 490251863, 5: 2302415, 7: 102708748, 9: 1140767773, 10: 10052539 }, 115: { 1: 816837, 2: 489435026, 5: 2302415, 7: 102708748, 9: 1147735436, 10: 3084876 } }; water[117] = water[115];
  for (const c of [107, 111, 115, 117]) { const l = histFaceParts(c, 3670); assert.equal(histPlan(c).basis[3670], 2); assert.deepEqual(l.map((x) => x.no).sort((a, b) => a - b), Object.keys(water[c]).map(Number)); for (const x of l) assert.ok(Math.abs(x.share - water[c][x.no] / 1746083338) < 0.0003, `${c}/IL-${x.no}: ${x.share}`); }
  const by = (c: number, l: string): number => histDistricts(c).find((d) => d.label === l)!.pop20;
  assert.equal(by(107, 'AL-01'), 739532); assert.equal(by(107, 'AZ-03'), 1703746); assert.equal(by(111, 'CA-33'), 649355); assert.equal(by(115, 'AL-07'), 664606); assert.equal(by(117, 'WY-AL'), 576851); assert.equal(by(107, 'GU-AL'), 153836);
  // lakott osztott lapok, harmadik és további részek népessége, legtöbb rész, közelítéssel besorolt lapok (README 4. szakasz)
  const want: Record<number, number[]> = { 107: [2165, 113159726, 1816041, 6, 0, 606], 111: [2265, 117506204, 2198725, 5, 14, 686], 115: [2027, 102560479, 1311233, 6, 7, 584], 117: [1872, 96281383, 1263474, 6, 7, 352] };
  for (const c of [107, 111, 115, 117]) { const p = histPlan(c); let n = 0, w = 0, x = 0, most = 0; for (let f = 0; f < NF; f++) if (p.d2[f]) { most = Math.max(most, histFaceParts(c, f).length); if (pop[f]) { n++; w += pop[f]; } } p.xi.forEach((f, k) => { x += Math.round(p.xf[k] * pop[f]); }); assert.deepEqual([n, w, x, most, p.near.length, histEmptyParts(c).length], want[c]); }
});

test('régi körzetek: határváltozások a 107. és a 119. Kongresszus között', () => {
  const l = histLinesChanged(); assert.equal(l.length, 147);
  l.forEach((r, i) => { assert.ok(r.to === r.from + 1 && r.from >= 107 && r.to <= 119 && r.share > 0 && r.share <= 1); assert.equal(r.minor, r.share < 0.0005); if (i) assert.ok(r.from > l[i - 1].from || (r.from === l[i - 1].from && r.st > l[i - 1].st)); });
  const get = (f: number, u: string) => l.find((r) => r.from === f && r.st === ix(u));
  assert.equal(get(107, 'AL')!.share, 0.1185); assert.equal(get(115, 'PA')!.share, 0.95286); assert.equal(get(116, 'NC')!.share, 0.44665); assert.deepEqual(l.filter((r) => r.minor).map((r) => `${r.from}:${r.st}`), [`114:${ix('MN')}`, `115:${ix('CO')}`, `115:${ix('MN')}`]);
  // a körzetszámok változása a beosztásokkal egyezik: ha a sorok közt a tagállamnak van változása, a záró szám a következő beosztásé
  for (const [a, b] of [[107, 111], [111, 115], [115, 117], [117, 119]]) for (let s = 0; s < 51; s++) { const c = l.filter((r) => r.st === s && r.from >= a && r.to <= b); if (c.length) { assert.equal(c[0].nFrom, histPlan(a).n[s]); assert.equal(c[c.length - 1].nTo, histPlan(b).n[s]); } else assert.equal(histPlan(a).n[s], histPlan(b).n[s]); }
});

test('régi körzetek: importkor nincs visszafejtés, az első hívás gyors', () => {
  const url = new URL('../src/usa/pack-hist-geo.ts', import.meta.url).href;
  const code = `const o = globalThis.atob; let n = 0; globalThis.atob = (x) => { n++; return o(x); }; const M = await import(${JSON.stringify(url)}); const at = n, t = [], u = []; for (const c of [107, 111, 115, 117, 119]) { const s = performance.now(), c0 = process.cpuUsage(); M.histPlan(c); const d = process.cpuUsage(c0); t.push(performance.now() - s); u.push((d.user + d.system) / 1000); } console.log(JSON.stringify({ at, t, u }));`;
  // terhelt gépen a falióra-idő a többszörösére nyúlik: a határ a hívás saját processzoridejére is teljesülhet (a mérés ugyanabban a folyamatban készül)
  let best = Infinity, cpu = Infinity; for (let k = 0; k < 8 && best > 15 && cpu > 15; k++) { const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }), j = JSON.parse(r.stdout) as { at: number; t: number[]; u: number[] }; assert.equal(j.at, 0, 'importkor nem bomlik ki oszlop'); best = Math.min(best, Math.max(...j.t)); cpu = Math.min(cpu, Math.max(...j.u)); }
  assert.ok(best <= 15 || cpu <= 15, `a histPlan első hívása ${best.toFixed(1)} ms (processzoridő: ${cpu.toFixed(1)} ms)`);
});
