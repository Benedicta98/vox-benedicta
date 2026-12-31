/** Helyi kormányzás: kezdőállapot, költségvetési dinamika, felülíró törvények feltételei és hatása, népszavazások, visszahívás, tömörített oszlopok, meghatározottság, a valós személyek szabálya, sebesség. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { ymd } from '../src/core/calendar.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { isolate, run, type Mod } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { counted, entries, isReal } from '../src/usa/log.ts';
import { DC, OF, USPS, stOf } from '../src/usa/office.ts';
import { CAPS } from '../src/usa/types.ts';
import { FIN0, cityFin, decQ, encQ } from '../src/usa/cols.ts';
import { dec2, enc2 } from '../src/usa/util.ts';
import { schedule } from '../src/usa/calendar.ts';
import { setRule } from '../src/usa/rules.ts';
import { holder, seat, vacate } from '../src/usa/seats.ts';
import { create, person } from '../src/usa/people.ts';
import { countyCols, placeCol, placeCount, placeFinanceQuality, placeOwnPop, placeTierCount, schoolCount } from '../src/usa/data.ts';
import { HOME_MAX, cityFinance, cityGov, countySummary, homeOf, pending, preemptHazard, preempted, referendum, stateDims } from '../src/usa/local.ts';

setStrict(true);
/** Az intézmények közül csak a tagállami és a helyi réteg fut: a többi hatása itt nem tárgy. */
const LAYERS: Mod[] = ['rules', 'calendar', 'seats', 'people', 'parties', 'voters', 'race', 'primaries', 'elect-federal', 'elect-state', 'elect-local', 'states', 'local', 'census', 'start', 'check'];
const fresh = (seed: string): World => { isolate(LAYERS); const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const only = <T>(f: () => T): T => { isolate(['local']); try { return f(); } finally { isolate(LAYERS); } };
const X = (w: World): NonNullable<NonNullable<NonNullable<World['us']>['x']>['local']> => w.us!.x!.local!;
const avg = (a: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; };
/** A helyi réteg és a szerkezet szabályai (a próba a naptárat átugorhatja, ezért az elmaradt idegen tétel itt nem hiba). */
const mine = (w: World): string[] => validate(w).filter((x) => /^(local|core|calendar):/.test(x) && !x.startsWith('core:calendar: múltbeli'));
/** Hónapok léptetése a helyi réteg önmagában: a tagállami mezőket a próba állítja; a naptárból csak a helyi népszavazások futnak le. */
const months = (w: World, n: number, each?: (w: World) => void): World => only(() => { for (let k = 0; k < n; k++) { do w.day++; while (ymd(w.day).d !== 1); const cal = w.us!.el.cal, due = cal.filter((x) => x[0] <= w.day); w.us!.el.cal = cal.filter((x) => x[0] > w.day); for (const x of due) if (x[1] === 'ballot') run('due:ballot', w, x[2], x[0]); each?.(w); run('month', w); if (ymd(w.day).m === 1) run('year', w); } return w; });
const START = fresh('usa-local');
const TX = stOf('TX'), TOP = START.us!.env.top;
const cities = (st: number): number[] => START.us!.loc.city.map((_, i) => i).filter((i) => placeCol('st')[i] === st);
/** Kitalált polgármester egy nem valós betöltőjű nagyvárosban. */
const fictMayor = (w: World, i: number): string => { const us = w.us!, of = OF.mayor(i), st = placeCol('st')[i], h = holder(us, of)!; if (h.h) vacate(w, of, 'term', { quiet: 1 }); if (holder(us, of)!.h) return holder(us, of)!.h; const p = create(w, { st, party: TOP[0], key: 'proba' + i })!; seat(w, of, p.id, TOP[0], { by: 'app', why: ['próba: 1 kinevezés'] }); return p.id; };
const openCity = START.us!.loc.city.findIndex((c, i) => !isReal(c.m.h) && !c.al && placeCol('st')[i] === stOf('CA') && i > 20);

test('kezdőállapot: dokumentált pénzügyek, becsült rendeletek, tartományok', () => {
  const us = START.us!; assert.deepEqual(validate(START), []);
  let doc = 0; us.loc.city.forEach((z, i) => { const c = cityFin(z), f = cityFinance(i); assert.equal(c.bal, f.bal); assert.equal(c.debt, f.debt); assert.equal(c.ap, 50); assert.equal(c.cf, 0); assert.equal(f.src === 'none', placeFinanceQuality(i) === 0); if (f.src === 'doc') doc++; });
  assert.ok(doc > 300, `dokumentált pénzügyű nagyváros: ${doc}`);
  // a demokrata többségű városok rendeletei baloldalibbak a republikánusokénál
  const p = dec2(X(START).p), L = us.loc.city.map((c) => avg(cityFin(c).pol)); assert.ok(avg(L.filter((_, i) => p[i] > 2700)) < avg(L.filter((_, i) => p[i] < 1800)) - 0.05);
  const s = countySummary(us, TX); assert.equal(s.n, countyCols().st.filter((v, i) => v === TX && countyCols().gov[i] === 1).length); assert.ok(Math.abs(s.fis) <= 1 && s.pol > 0.4 && s.pol < 0.8);
  assert.ok(countySummary(us, TX).pol > countySummary(us, stOf('MA')).pol); assert.deepEqual(countySummary(us, stOf('CT')), { fis: 0, pol: 0.5, n: 0 }, 'megyei önkormányzat nélküli tagállam');
});

test('cityGov: a tanács összeszámlálása, megosztottság, pártonkívüliség, a főváros', () => {
  const w = copy(START), us = w.us!, c = us.loc.city[openCity], n = c.cs.p.length; fictMayor(w, openCity);
  c.cs.p = 'B'.repeat(n); c.m.p = TOP[0]; let g = cityGov(us, openCity); assert.deepEqual(g.council, { B: n }); assert.equal(g.divided, true); assert.equal(g.mayor, TOP[0]);
  c.cs.p = 'A'.repeat(n); g = cityGov(us, openCity); assert.equal(g.divided, false); c.m.p = '~'; assert.equal(cityGov(us, openCity).np, true);
  const dc = us.loc.city.findIndex((x) => x.al !== undefined); assert.equal(cityGov(us, dc).mayor, us.st[DC].off.G.p); assert.throws(() => cityGov(us, 5000));
});

test('költségvetés: visszaesésben és a tagállami támogatás csökkenésekor romlik, jó években helyreáll', () => {
  const eco = (g: number, cut: number) => (w: World): void => { w.countries.USA.eco.growth = g; for (const u of w.us!.st) { u.eco.g = 0; if (cut && ymd(w.day).m === 7 && ymd(w.day).y === 2027) u.bud.exp = Math.round(u.bud.exp * (1 - cut) * 1e4) / 1e4; } };
  const fis = (w: World): number[] => { const us = w.us!; return [avg(us.loc.city.map((c) => cityFin(c).bal)), avg(decQ('cty.fis', us.cty.fis)), avg(decQ('t2.fis', us.loc.t2.fis)), avg(decQ('sb.fis', us.loc.sb.fis))]; };
  const calm = fis(months(copy(START), 25, eco(0.021, 0))), bad = months(copy(START), 25, eco(-0.02, 0)), slump = fis(bad), aid = fis(months(copy(START), 25, eco(0.021, 0.12)));
  calm.forEach((v, k) => { assert.ok(slump[k] < v - 0.02, `visszaesés hatása (${k}): ${v} → ${slump[k]}`); assert.ok(aid[k] < v - 0.004, `támogatáscsökkentés hatása (${k}): ${v} → ${aid[k]}`); });
  assert.ok(aid[3] - calm[3] < aid[2] - calm[2], 'az iskolakörzeteket a támogatás csökkenése jobban érinti');
  assert.ok(avg(bad.us!.loc.city.map((c) => cityFin(c).ap)) < 49 && counted(bad.us!, 'lo.cut') > counted(START.us!, 'lo.cut'));
  const back = fis(months(bad, 60, eco(0.024, 0))); back.forEach((v, k) => assert.ok(v > slump[k] + 0.02, `helyreállás (${k})`));
});

test('korlátok: szélsőséges bemenetnél is a tartományban marad minden mutató', () => {
  for (const g of [-0.12, 0.12]) {
    const w = months(copy(START), 60, (x) => { x.countries.USA.eco.growth = g; for (const u of x.us!.st) { u.eco.g = g; u.bud.exp = 0.05; u.bud.late = 1; } }), us = w.us!; assert.deepEqual(mine(w), []);
    assert.equal(us.cty.fis.length, 2 * countyCols().st.length); assert.equal(us.cty.pol.length, us.cty.fis.length); assert.equal(us.loc.t2.fis.length, 2 * (placeCount() - placeTierCount(1))); assert.equal(us.loc.sb.ten.length, 2 * schoolCount());
    for (const s of [us.cty.fis, us.cty.pol, us.loc.t2.fis, us.loc.sb.fis, us.loc.sb.ten]) assert.match(s, /^[A-Za-z0-9_-]+$/);
  }
});

/** Egységes republikánus kormányzású tagállam, erősen eltérő állással; a nagyvárosok demokrata választókkal. */
function clash(tri: string, home: number, far: boolean): World {
  const w = copy(START), us = w.us!; us.st.forEach((u, s) => { u.tri = s === TX ? tri : ''; if (s === TX) u.pol = u.pol.map(() => (far ? 0.8 : 0.45)); });
  setRule(w, TX, 'home.rule', home, ['próba: 1 szabály']); const p = dec2(X(w).p); for (const i of cities(TX)) p[i] = 3300; X(w).p = enc2(p);
  for (const i of cities(TX)) { us.loc.city[i].cs.p = 'A'.repeat(us.loc.city[i].cs.p.length); cityFin(us.loc.city[i]).pol = [0.4, 0.4, 0.45, 0.45]; } return w;
}
const law = (w: World): number => preempted(w.us!, TX).length;

test('felülírás: csak egységes ellenkező kormányzat, távoli rendeletek és gyenge önállóság mellett', () => {
  assert.ok(preemptHazard(TOP[1], 0.3, false, 0.1) > preemptHazard(TOP[1], 0.6, false, 0.1)); assert.equal(preemptHazard('', 0.3, false, 0.1), 0); assert.equal(preemptHazard(TOP[1], HOME_MAX, false, 0.1), 0);
  assert.equal(preemptHazard(TOP[1], 0.3, true, 0.1), 0); assert.equal(preemptHazard(TOP[1], 0.3, false, 0), 0);
  const go = (tri: string, home: number, far: boolean): World => months(clash(tri, home, far), 11);
  assert.equal(law(go(TOP[0], 0.2, true)), 0, 'azonos párt'); assert.equal(law(go('', 0.2, true)), 0, 'megosztott kormányzás'); assert.equal(law(go(TOP[1], 0.9, true)), 0, 'erős önállóság'); assert.equal(law(go(TOP[1], 0.2, false)), 0, 'közeli rendeletek');
  // ugyanez a helyzet a négy feltétel együttes teljesülésével: évi ≈ 24%-os esély területenként
  const w = months(clash(TOP[1], 0.2, true), 35), us = w.us!, L = preempted(us, TX); assert.ok(L.length >= 1, 'három év alatt legalább egy törvény'); assert.deepEqual(us.st.map((_, s) => s).filter((s) => s !== TX && s !== stOf('NE') && preempted(us, s).length), []); // Nebraskában (pártonkívüli kamara) a kormányzó pártja számít
  assert.deepEqual(mine(w), []);
  const at = stateDims(us, TX); for (const i of cities(TX)) for (const d of L) assert.ok(Math.abs(cityFin(us.loc.city[i]).pol[d] - at[d]) < 0.05 + 0.1 * homeOf(w, i) + 0.002, 'a rendelet a tagállami sávban');
  const e = entries(us, { k: 'lo.conf', u: 'TX' }); assert.equal(e.length, L.length); for (const x of e) { assert.ok(x.why.length >= 3 && x.why.every((y) => y.length <= 160)); assert.ok(/\d/.test(x.why[0]) && x.fx!.length && !x.a); }
  const free = months(clash(TOP[1], 0.95, true), 12), cf = (y: World): number => avg(cities(TX).map((i) => cityFin(y.us!.loc.city[i]).cf)); assert.ok(cf(w) > cf(free) + 0.2, `konfliktus: ${cf(w)} és ${cf(free)}`);
  assert.ok(avg(cities(TX).map((i) => cityFin(w.us!.loc.city[i]).pol[L[0]])) > avg(cities(TX).map((i) => cityFin(free.us!.loc.city[i]).pol[L[0]])) + 0.1);
  // ellentétes egységes kormányzat idővel eltörli
  months(w, 300, (x) => { x.us!.st[TX].tri = TOP[0]; x.us!.st[TX].pol = x.us!.st[TX].pol.map(() => 0.4); }); assert.equal(w.us!.x!.local!.pe.filter((e) => e[0] === TX && e[3] === TOP[1]).length, 0, 'az ellentétes párt törvényei'); assert.ok(counted(w.us!, 'lo.repeal') >= L.length);
});

test('népszavazás: kiírás feltételei, eredmény, hatás, korlátok', () => {
  const w = copy(START), us = w.us!, i = cities(TX)[0], d = w.day + 30, why = ['próba: 1 ok'];
  assert.equal(referendum(w, 'pl:' + i, 'bond', 'Kötvény', w.day, why), false, 'elmúlt nap'); assert.equal(referendum(w, 'pl:4000', 'bond', 'Kötvény', d, why), false); assert.equal(referendum(w, 'xx:1', 'tax', 'Adó', d, why), false); assert.equal(referendum(w, 'cty:1', 'recall', 'x', d, why), false);
  const pr = countyCols().st.findIndex((s) => s === stOf('PR')); assert.equal(referendum(w, 'cty:' + pr, 'tax', 'Adó', d, why), false, 'terület');
  assert.equal(referendum(w, 'pl:' + i, 'bond', 'Kötvény', d, why), true); assert.equal(referendum(w, 'pl:' + i, 'bond', 'Kötvény', d + 5, why), false, 'ugyanaz a kérdés'); for (const k of ['tax', 'charter'] as const) assert.equal(referendum(w, 'pl:' + i, k, 'Kérdés', d, why), true);
  for (let s = 0; s < 40; s++) referendum(w, 'sd:' + s, 'tax', 'Iskolai adó', d, why); assert.deepEqual(mine(w), []); assert.equal(pending(us).filter((x) => x.u === 'pl:' + i).length, 3);
  const c0 = { debt: cityFin(us.loc.city[i]).debt }, h0 = homeOf(w, i), sf = decQ('sb.fis', us.loc.sb.fis), n = pending(us).length;
  only(() => { const it = us.el.cal.filter((x) => x[1] === 'ballot'); us.el.cal = us.el.cal.filter((x) => x[1] !== 'ballot'); w.day = d; for (const x of it) run('due:ballot', w, x[2], d); });
  assert.equal(pending(us).length, 0); assert.ok(n > CAPS.refs && us.loc.refs.length <= CAPS.refs && us.loc.refs.length > 25); assert.equal(X(w).sum, undefined);
  for (const r of us.loc.refs) { assert.equal(r.ok, r.yes > 0.5 ? 1 : 0); assert.ok(r.why.length >= 1); }
  const c1 = cityFin(us.loc.city[i]), ok = (k: string): boolean => counted(us, `lo.ref.${k}.ok`) > 0;
  assert.equal(c1.debt, ok('bond') ? Math.round((c0.debt + 0.12) * 1e4) / 1e4 : c0.debt); assert.ok(Math.abs(homeOf(w, i) - h0 - (ok('charter') ? 0.1 : 0)) < 1e-9);
  const now = decQ('sb.fis', us.loc.sb.fis), up = us.loc.refs.filter((r) => r.u.startsWith('sd:')); for (const r of up) { const s = Number(r.u.slice(3)); assert.ok(Math.abs(now[s] - sf[s] - (r.ok ? 0.2 : 0)) < 0.002); }
  assert.equal(now.length, sf.length); assert.equal(entries(us, { k: 'lo.ref' }).filter((e) => e.u === undefined).length, 1, 'közös bejegyzés a napról');
});

test('visszahívás: csak kitalált polgármester ellen; siker esetén a tisztség új betöltőt kap', () => {
  const w = copy(START), us = w.us!, real = us.loc.city.findIndex((c, i) => isReal(c.m.h) && placeCol('st')[i] === stOf('CA')), d = w.day + 50, why = ['próba: 1 ok'];
  setRule(w, stOf('CA'), 'recall', 1, ['próba: 1 szabály']); assert.ok(real >= 0); assert.equal(referendum(w, 'pl:' + real, 'recall', 'Szavazás a polgármester visszahívásáról', d, why), false, 'valós személy ellen nem');
  assert.equal(us.loc.city[openCity].m.h, '?'); assert.equal(referendum(w, 'pl:' + openCity, 'recall', 'x', d, why), false, 'ismeretlen betöltő ellen nem');
  w.day++; const pid = fictMayor(w, openCity), c = cityFin(us.loc.city[openCity]); assert.equal(c.ap, 54, 'kezdeti bizalom'); c.ap = 8;
  assert.equal(referendum(w, 'pl:' + openCity, 'recall', 'Szavazás a polgármester visszahívásáról', d, why), true); assert.deepEqual(mine(w), []);
  const kept = copy(w); cityFin(kept.us!.loc.city[openCity]).ap = 78; const [key] = us.el.cal.filter((x) => x[1] === 'ballot').map((x) => x[2]);
  for (const x of [w, kept]) { x.us!.el.cal = x.us!.el.cal.filter((y) => y[1] !== 'ballot'); x.day = d; run('due:ballot', x, key, d); }
  assert.notEqual(us.loc.city[openCity].m.h, pid); assert.ok(us.loc.city[openCity].m.h, 'van utód'); assert.ok(!isReal(us.loc.city[openCity].m.h)); assert.equal(person(us, pid)?.of, undefined); assert.equal(kept.us!.loc.city[openCity].m.h, pid);
  // ha közben más lép a tisztségbe, a kiírás megszűnik
  const y = copy(kept); referendum(y, 'pl:' + openCity, 'recall', 'x', d + 60, why); vacate(y, OF.mayor(openCity), 'term', { quiet: 1 }); assert.equal(pending(y.us!).length, 0); assert.ok(!y.us!.el.cal.some((z) => z[1] === 'ballot'));
  // más modul népszavazási kulcsát a kezelő átengedi
  schedule(y, y.day, 'ballot', 'CA:zz'); const n = JSON.stringify(y.us!.loc); only(() => run('due:ballot', y, 'CA:zz', y.day)); assert.equal(JSON.stringify(y.us!.loc), n);
});

test('együtt a többi réteggel: négy év, meghatározottság, folytatás mentésből, szabályok', () => {
  const live = (w: World, y: number, check = false): World => { const end = w.day + Math.round(365.25 * y); while (w.day < end) { labStep(w); if (check && ymd(w.day).d === 2) assert.deepEqual(mine(w), []); } return w; };
  const drop = (w: World): World => { w.us!.el.cal = w.us!.el.cal.filter((d) => !['census', 'apport', 'redist'].includes(d[1])); return w; }; // a népszámlálási évtized a census.ts próbáinak tárgya
  const a = live(drop(copy(START)), 2, true), mid = copy(a); live(a, 2, true); live(mid, 2);
  assert.equal(JSON.stringify(mid.us), JSON.stringify(a.us), 'a mentésből folytatott futás azonos'); const b = live(live(drop(fresh('usa-local')), 2), 2), [ja, jb] = [a, b].map((x) => JSON.stringify(x.us)); let k = 0; while (k < ja.length && ja[k] === jb[k]) k++; assert.ok(ja === jb, 'azonos magból azonos futás: ' + ja.slice(k - 80, k + 40) + ' | ' + jb.slice(k - 20, k + 40));
  const us = a.us!, ap = us.loc.city.map((c) => cityFin(c).ap), m = avg(ap), sd = Math.sqrt(avg(ap.map((v) => (v - m) ** 2))); assert.ok(m > 40 && m < 60 && sd > 3 && sd < 10, `megítélés ${m} ± ${sd}`);
  assert.ok(us.loc.refs.length > 0); const n = X(a).pe.length; assert.ok(n > 0 && n < 60, `${n} felülíró törvény négy év alatt`);
  for (const [s, d] of X(a).pe) assert.ok(USPS[s] && d < 4 && s !== DC);
  for (const e of us.log.e) if (['lo.budget', 'lo.conf', 'lo.ref', 'lo.ord'].includes(e.k)) { assert.ok(!(e.a ?? []).some(isReal)); assert.ok(e.why.length > 0); }
  for (const r of us.loc.refs) if (r.k === 'recall') assert.ok(!isReal(us.loc.city[Number(r.u.slice(3))].m.h));
});

test('oszlopok: a semleges megye nem mozdul, a főváros megítélése a tagállami szinté', () => {
  const w = months(copy(START), 13), us = w.us!, C = countyCols(), f = decQ('cty.fis', us.cty.fis), i = C.gov.findIndex((g) => g !== 1); assert.ok(Math.abs(f[i]) < 0.001); assert.equal(cityFin(us.loc.city.find((c) => c.al)!).ap, us.st[DC].ap);
  assert.equal(encQ('cty.fis', f), us.cty.fis); assert.ok(placeOwnPop().length === placeCount());
});

test('sebesség: a havi és az éves lépés a mérce többszörösén belül (a géphez mért viszonyszám)', () => {
  const w = copy(START), med = (f: () => void, n: number): number => { const a: number[] = []; for (let k = 0; k < n; k++) { const t = process.cpuUsage(); f(); const d = process.cpuUsage(t); a.push((d.user + d.system) / 1000); } return a.sort((x, y) => x - y)[n >> 1]; };
  const s = us(w), unit = med(() => { for (let k = 0; k < 10; k++) encQ('cty.fis', decQ('cty.fis', s.cty.fis)); }, 15); // nyugodt gépen ≈ 1 ms
  only(() => { for (let k = 0; k < 40; k++) run('month', w); const m = med(() => run('month', w), 40), y = med(() => { X(w).rq = {}; s.el.cal = s.el.cal.filter((d) => d[1] !== 'ballot'); run('year', w); }, 15); assert.ok(m < 2 + 2 * unit, `havi lépés ${m} ms (mérce: ${unit})`); assert.ok(y < 12 + 12 * unit, `éves lépés ${y} ms (mérce: ${unit})`); });
});
const us = (w: World): NonNullable<World['us']> => w.us!;

test('a nagyvárosok tömörített mutatói veszteség nélkül tárolják a négy tizedesre kerekített értékeket', () => {
  const c = { fin: FIN0 }, f = cityFin(c); assert.deepEqual([f.pol, f.bal, f.debt, f.ap, f.cf], [[0.5, 0.5, 0.5, 0.5], 0, 0, 50, 0]);
  for (let k = 0; k <= 10000; k++) { const u = k / 1e4, b = Math.round((u - 0.5) * 1e4) / 1e4, d = Math.round(6 * u * 1e4) / 1e4, a = Math.round(100 * u * 1e4) / 1e4; f.pol = [u, 1 - u > 1 ? 1 : Math.round((1 - u) * 1e4) / 1e4, 0, 1]; f.bal = b; f.debt = d; f.ap = a; f.cf = u; assert.equal(c.fin.length, 25); assert.ok(f.pol[0] === u && f.pol[3] === 1 && f.bal === b && f.debt === d && f.ap === a && f.cf === u, String(k)); }
  f.setPol(2, 0.1234); assert.equal(f.pol[2], 0.1234); assert.equal(f.cf, 1); assert.throws(() => { f.bal = -0.6; }, /tartományon kívül/); assert.throws(() => { f.cf = NaN; }, /tartományon kívül/);
});
