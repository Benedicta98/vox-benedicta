/** Önkormányzati kormányzás: költségvetés, feladatok, beruházások és hosszú távú következmények (modell), a valós jogi korlátokkal. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { ROWS, isMixed } from '../src/local/data.ts'; import { localElectionDay } from '../src/local/rules.ts';
import { AREAS, CAPITAL_KEY, DEV, NQ, PROJECT, PROJECTS, TAX_MAX, budgetOf, ensureGov, financeChance, governedKeys, incumbentFactor, keyOf, projectBlock, relTarget, startProject, townType } from '../src/local/gov.ts';
import { Rng, seedState } from '../src/core/rng.ts';
import type { TownGov, World } from '../src/world/types.ts';

const obs = (seed = 'gov'): World => newGame({ seed, mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' });
const years = (w: World, y: number): void => { for (let d = 0; d < Math.round(365.25 * y); d++) tick(w); };
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const big = (name: string): number => ROWS.findIndex((r) => r.n === name && isMixed(r));

test('minden tízezer lakos feletti településnek, kerületnek és a fővárosnak van kiinduló állapota, a korlátokon belül', () => {
  const w = obs(), st = w.local!, keys = governedKeys(); assert.ok(st.gov); assert.equal(Object.keys(st.gov!).length, keys.length); assert.ok(keys.includes(CAPITAL_KEY)); assert.equal(keys.length, ROWS.filter(isMixed).length + 1);
  for (const k of keys) { const g: TownGov = st.gov![k], b = budgetOf(w, k, g);
    assert.ok(Math.abs(sum(g.spend) - 1) < 1e-9, `${k}: a kiadási arányok összege 1`); assert.equal(g.spend.length, AREAS.length); assert.equal(g.q.length, NQ);
    assert.ok(g.q.every((v) => v >= 0 && v <= 1) && g.sat >= 5 && g.sat <= 95 && g.debt >= 0 && g.tax >= 0 && g.tax <= TAX_MAX && g.res >= 0 && g.res <= 1, `${k}: értékhatárok`);
    assert.ok(Math.abs(b.revenue - (b.transfer + b.business + b.resident + b.other)) < 1e-9, `${k}: bevételi azonosság`); assert.ok(Math.abs(sum(b.areas) - b.spendable) < 1e-9, `${k}: a kiadások összege a felosztható keret`);
    assert.ok(b.revenue > 0 && b.spendable <= Math.max(b.base * 0.25, b.revenue - b.service - b.ownShare) + 1e-9, `${k}: a működés nem hiányos`); }
  // nagyságrend: a főváros költségvetése a legnagyobb, a nagyobb város többől gazdálkodik
  const B = (k: string): number => budgetOf(w, k, st.gov![k]).revenue; assert.ok(B(CAPITAL_KEY) > B(keyOf(big('Debrecen'))) && B(keyOf(big('Debrecen'))) > B(keyOf(big('Ózd'))));
});

test('a ráfordításnak hosszú távú következménye van: az elhanyagolt terület leromlik, a kiemelt javul', () => {
  const base = obs('gov-long'), i = big('Szolnok'), k = keyOf(i), A = structuredClone(base), B = structuredClone(base), q0 = base.local!.gov![k].q[1];
  const set = (w: World, infra: number): void => { const g = w.local!.gov![k]; g.you = true; const s = g.spend.slice(); s[1] = infra; const t = sum(s); g.spend = s.map((v) => v / t); };
  set(A, 0.5); set(B, 0.02); years(A, 10); years(B, 10); const a = A.local!.gov![k], b = B.local!.gov![k];
  assert.ok(a.q[1] > q0 + 0.03, `a kiemelt infrastruktúra javul: ${q0.toFixed(3)} → ${a.q[1].toFixed(3)}`); assert.ok(b.q[1] < q0 - 0.05, `az elhanyagolt infrastruktúra romlik: ${q0.toFixed(3)} → ${b.q[1].toFixed(3)}`);
  assert.ok(a.biz > b.biz, 'a jobb infrastruktúra erősebb helyi gazdaságot hoz'); assert.ok(b.q[0] > a.q[0], 'amire több jut, az jobb állapotban van (üzemeltetés)');
  // a változás lassú: az első évben az infrastruktúra alig mozdul
  const C = structuredClone(base); set(C, 0.02); years(C, 1); assert.ok(q0 - C.local!.gov![k].q[1] < (q0 - b.q[1]) * 0.35, 'egy év alatt csak a romlás töredéke következik be');
});

test('az adókulcs: a magasabb iparűzési adó több bevétel, de gyengébb helyi gazdaság', () => {
  const base = obs('gov-tax'), k = keyOf(big('Eger')), A = structuredClone(base), B = structuredClone(base); for (const [w, t] of [[A, 2], [B, 0.6]] as [World, number][]) { const g = w.local!.gov![k]; g.you = true; g.tax = t; }
  const now = (w: World): number => budgetOf(w, k, w.local!.gov![k]).business; assert.ok(now(A) > now(B) * 2.5, 'azonnal több bevétel'); years(A, 9); years(B, 9);
  assert.ok(B.local!.gov![k].biz > A.local!.gov![k].biz + 0.03, 'az alacsony kulcs mellett a helyi gazdaság erősebb'); assert.ok(A.local!.gov![k].tax <= TAX_MAX);
});

test('beruházások: szabályok, finanszírozás, elkészülés és tartós hatás', () => {
  const w = obs('gov-proj'), i = big('Kecskemét'), k = keyOf(i), g = w.local!.gov![k], r = new Rng(seedState('p')); g.you = true; g.proj = []; g.done = {}; g.wait = {}; g.debt = 0;
  assert.equal(startProject(w, k, g, 'nincs', 'own', r).ok, false); const q0 = g.q[3];
  assert.ok(startProject(w, k, g, 'park', 'own', r).ok); assert.equal(g.proj.length, 1); assert.match(projectBlock(w, k, g, 'park'), /folyamatban/);
  const d0 = g.debt, road = PROJECT.get('roads')!; g.rel = 1; let ok = false; for (let n = 0; n < 40 && !ok; n++) { g.wait = {}; startProject(w, k, g, 'roads', 'loan', r); ok = g.proj.some((p) => p.id === 'roads'); } assert.ok(ok, 'jó viszony mellett a hitelhez megvan a hozzájárulás'); assert.ok(Math.abs(g.debt - d0 - road.cost) < 1e-9, 'a hitel az adósságot az árral növeli');
  assert.match(projectBlock(w, k, g, 'square'), /legfeljebb két/); assert.ok(budgetOf(w, k, g).ownShare > 0, 'a saját forrás a működési keretet terheli');
  years(w, 4.2); assert.ok(g.done.park !== undefined && g.done.roads !== undefined, 'elkészültek'); assert.equal(g.proj.filter((p) => p.id === 'park' || p.id === 'roads').length, 0); assert.ok(g.q[3] > q0, 'a park után jobbak a közterületek'); assert.match(projectBlock(w, k, g, 'park'), /nem időszerű/);
  // a hitel esélye az adóssággal csökken, a pályázaté a kormánnyal való viszonnyal nő; túl nagy adósságnál nincs újabb hitel
  const h = structuredClone(g); h.debt = 0; h.rel = 0; const c0 = financeChance(h, 'loan'); h.debt = 0.6; assert.ok(financeChance(h, 'loan') < c0); h.rel = -0.5; const p0 = financeChance(h, 'grant'); h.rel = 0.5; assert.ok(financeChance(h, 'grant') > p0); assert.equal(financeChance(h, 'own'), 1);
  g.debt = 0.85; g.proj = []; assert.match(startProject(w, k, g, 'sewer', 'loan', r).text, /adósság/);
  for (const d of PROJECTS) for (const key of [CAPITAL_KEY, k]) if (d.types && !d.types.includes(townType(key))) assert.ok(projectBlock(w, key, w.local!.gov![key], d.id).length > 0);
});

test('a település állapota hat a polgármester újraválasztására, és korlátosan az országos politikára', () => {
  const w = obs('gov-inc'), st = w.local!; assert.equal(incumbentFactor(st, big('Pécs')) > 0.7 && incumbentFactor(st, big('Pécs')) < 1.35, true);
  const g = st.gov![keyOf(big('Pécs'))]; g.sat = 20; const lo = incumbentFactor(st, big('Pécs')); g.sat = 80; const hi = incumbentFactor(st, big('Pécs')); g.sat = 50; assert.ok(lo < 1 && hi > 1 && Math.abs(incumbentFactor(st, big('Pécs')) - 1) < 1e-9); assert.equal(incumbentFactor(st, 0 /* kis település: nincs modell */) === 1 || isMixed(ROWS[0]), true);
  const E = localElectionDay(2029)!; while (w.day < E - 1) tick(w);
  const kept = (sat: number): number => { const c = structuredClone(w), s = c.local!, before = { ...s.mayor }; for (const x of Object.values(s.gov!)) x.sat = sat; tick(c); let n = 0; ROWS.forEach((r, i) => { if (isMixed(r) && before[i] && s.mayor[i] === before[i] && s.since[i] < 2029) n++; }); return n; };
  const good = kept(88), bad = kept(12); assert.ok(good > bad + 8, `jó állapotú településeken több polgármester marad: ${good} és ${bad}`);
  for (const x of Object.values(st.gov!)) assert.ok(Math.abs(x.push) <= 0.1 + 1e-9, 'az országos visszahatás korlátos');
  const n = w.nation, gov = n.government!.parties[0], opp = n.parties.find((p) => p.active && !n.government!.parties.includes(p.id))!.id; assert.ok(relTarget(n, gov) > 0 && relTarget(n, opp) < 0 && relTarget(n, 'FUGG') === 0);
});

test('évtizedes futás: az értékek korlátosak maradnak, a mentés mérete nem nő korlátlanul, és az eredmény determinisztikus', () => {
  const a = obs('gov-dec'), b = obs('gov-dec'); years(a, 3); years(b, 3); assert.equal(JSON.stringify(a.local!.gov), JSON.stringify(b.local!.gov)); years(a, 22);
  const v = Object.values(a.local!.gov!); for (const g of v) { assert.ok(g.q.every((x) => x >= 0 && x <= 1) && g.sat >= 5 && g.sat <= 95 && g.debt >= 0 && g.debt < 1.2 && g.biz >= 0.5 && g.biz <= 1.7 && g.tax >= 0 && g.tax <= TAX_MAX && g.res >= 0 && g.res <= 1 && g.rel >= -1 && g.rel <= 1); assert.ok(Math.abs(sum(g.spend) - 1) < 1e-9); assert.ok(g.proj.length <= 2 && g.hist.length <= 40 && g.log.length <= 14); }
  const sat = v.map((g) => g.sat), mean = sum(sat) / sat.length; assert.ok(mean > 35 && mean < 65, `átlagos elégedettség ${mean.toFixed(1)}`); assert.ok(Math.max(...sat) - Math.min(...sat) > 4, 'a települések sorsa eltér egymástól');
  assert.ok(v.some((g) => Object.keys(g.done).length > 0), 'készültek el beruházások'); assert.ok(JSON.stringify(a.local!.gov).length < 400_000, 'a mentés önkormányzati része kicsi marad');
  assert.ok(v.filter((g) => g.spend[DEV] > 0).length === v.length);
});

test('régi mentés (a kormányzási adatok nélkül) betöltve is működik', () => {
  const w = obs('gov-old'); years(w, 0.3); delete w.local!.gov; const old = JSON.parse(JSON.stringify(w)) as World; assert.equal(old.local!.gov, undefined);
  for (let d = 0; d < 45; d++) tick(old); assert.ok(old.local!.gov && Object.keys(old.local!.gov).length === governedKeys().length); assert.ok(ensureGov(old));
});

test('helyi hírek: a főváros, a megyei jogú városok és a játékos településének ügyei bekerülnek a hírfolyamba, a többieké nem', () => {
  const w = obs('gov-news'), seen: string[] = []; let last = 0; for (let d = 0; d < 365 * 9; d++) { tick(w); const n = w.nation.news; for (let k = Math.max(0, n.length - 6); k < n.length; k++) if (n[k].topic === 'local' && n[k].day === w.day && !seen.includes(n[k].title)) seen.push(n[k].title); last = n.length; }
  assert.ok(seen.length >= 3, `helyi hírek kilenc év alatt: ${seen.length}`); assert.ok(last > 0);
  const big = new Set(['Budapest', ...ROWS.filter((r) => r.k === 2).map((r) => r.n)]); for (const t of seen) assert.ok([...big].some((nm) => t.includes(nm)), `csak nagyváros vagy a főváros: ${t}`);
  assert.ok(seen.some((t) => /elkészült (a|az) /.test(t)), seen.slice(0, 3).join(' | '));
});
