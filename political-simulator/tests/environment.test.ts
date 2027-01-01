/**
 * A rezsimeket megrázó környezet: gazdasági visszaesések (src/economy/recession.ts), az intézményi bizalom és a világhoz mért jövedelem (src/economy/trust.ts), a hatalomátvétel miatti
 * szankciók oka (src/diplomacy/sanctions.ts) és a melegedés (src/world/diplomacy.ts). A tesztek nem írnak elő kimenetet: azt ellenőrzik, hogy az esély és a szint az állapotból következik.
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { ymd } from '../src/core/calendar.ts'; import { rngOf } from '../src/game/context.ts';
import { REC, recessionRisk, stepRecession } from '../src/economy/recession.ts'; import { TRUST, governance, incomeGrowth, richOf, stepTrust } from '../src/economy/trust.ts';
import { causeAlive, impose } from '../src/diplomacy/sanctions.ts'; import { positions } from '../src/diplomacy/council.ts'; import { crisisOf, fragile, noContest, openUp, stabBase } from '../src/polity/regime.ts'; import { militaryCoup } from '../src/polity/court.ts';
import { I } from '../src/polity/dims.ts'; import type { Country, Dossier, World } from '../src/world/types.ts';

const game = (seed: string, days = 35): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); for (let i = 0; i < days; i++) tick(w); return w; };
const run = (w: World, days: number): void => { for (let i = 0; i < days; i++) tick(w); };
/** az ország a sebezhetőség szempontjából semleges állapotban */
const calm = (c: Country): Country => { c.eco.trust = 0.65; c.stability = stabBase(c); c.eco.energy.importDep = 0.5; c.eco.infl = 0.02; c.eco.debt = 0.5; c.lever.tol = 0.62; return c; };

test('K19: a világ melegszik, évtizedenként mintegy 0,2 °C-kal', () => {
  const w = game('env-temp', 0); assert.equal(w.global.temp, 0); run(w, 3 * 365); assert.ok(Math.abs(w.global.temp - 0.063) < 0.004, String(w.global.temp));
});

test('K16: a hatalomátvétel miatti szankció oka látszatválasztással nem szűnik meg, valódi választással vagy a hatalom átadásával igen', () => {
  const w = game('env-szankció'), c = w.countries.NIC ?? w.countries.BLR; assert.ok(!c.inst.rules && noContest(c), c.id); militaryCoup(w, c, rngOf(w, 'teszt'));
  const s = impose(w, { by: 'USA', on: c.id, lvl: 1, why: 'coup' }); assert.ok(causeAlive(w, s)); s.review = w.day + 5000;
  c.inst.lower.elected = true; c.inst.system = 'presidential'; if (c.inst.electoral.kind === 'none') c.inst.electoral.kind = 'pr';
  // verseny nélküli szavazás: a választás napja frissül, az ok fennmarad
  const d0 = w.day; c.nextElection = w.day; while (c.lastElection <= d0) tick(w); assert.ok(noContest(c) && c.lastElection > s.since && c.lastContest === undefined); assert.ok(causeAlive(w, s), 'a verseny nélküli szavazás nem szünteti meg az okot');
  // a hatalom átadása (visszatérés a polgári kormányzáshoz) megszünteti
  const a = structuredClone(w); openUp(a, a.countries[c.id], rngOf(a, 'teszt'), 'restore', ['teszt']); assert.ok(!causeAlive(a, a.intl!.sanctions.find((x) => x.id === s.id)!), 'a hatalom átadása után nincs ok');
  // más megnyitás önmagában még nem, az alapító választás igen
  const b = structuredClone(w), B = b.countries[c.id], sb = b.intl!.sanctions.find((x) => x.id === s.id)!; openUp(b, B, rngOf(b, 'teszt'), 'pact', ['teszt']); assert.ok(causeAlive(b, sb), 'a választás kiírása önmagában nem elég');
  B.nextElection = b.day; const d1 = b.day; while (B.lastElection <= d1) tick(b); assert.equal(B.lastContest, B.lastElection); assert.ok(!causeAlive(b, sb), 'a valódi választás megszünteti az okot');
  // az uniós tagállamok álláspontja a meghosszabbításról is az ok fennállását követi
  const eu = impose(w, { by: 'EU', on: c.id, lvl: 1, why: 'coup' }), mean = (v: World): number => { const p = Object.values(positions(v, { id: '', kind: 'renew', rule: 'unan', title: '', day: v.day, due: v.day, tries: 0, on: c.id, ref: eu.id } as Dossier)); return p.reduce((x, y) => x + y, 0) / p.length; };
  const alive = mean(w); c.lastContest = w.day + 1; const gone = mean(w); delete c.lastContest; assert.ok(gone < alive - 0.2, `${gone} / ${alive}`);
  // tíz év után a korlátozás oka magától is elévül, mint eddig
  const e = structuredClone(w); e.day = s.since + 3651; assert.ok(!causeAlive(e, e.intl!.sanctions.find((x) => x.id === s.id)!));
});

test('K14: a visszaesés esélye és mélysége az állapotból következik, minden összetevő külön is hat', () => {
  const w = game('env-kockázat'), c = calm(w.countries.PRT); w.global.energy = 0; const base = recessionRisk(w, c, 0); assert.ok(Object.values(base.x).every((x) => x === 0), JSON.stringify(base.x));
  assert.ok(Math.abs(base.h - REC.base / 12) < 1e-12 && Math.abs(base.m - REC.depth) < 1e-12, 'sebezhetőség nélkül az alapesély');
  const probe = (name: string, set: (w: World, c: Country) => void): void => { const v = structuredClone(w), k = v.countries.PRT; set(v, k); const r = recessionRisk(v, k, 0); assert.ok(r.h > 1.1 * base.h && r.m > 1.1 * base.m, `${name}: ${r.h} / ${base.h}, ${r.m} / ${base.m}`); };
  probe('bizalom', (_, k) => { k.eco.trust = 0.35; k.stability = stabBase(k); }); probe('nyersanyag', (_, k) => { k.eco.energy.importDep = -0.25; }); probe('infláció', (_, k) => { k.eco.infl = 0.35; }); probe('adósság', (_, k) => { k.eco.debt = 0.85; });
  probe('háború', (v) => { v.wars.push({ a: 'PRT', b: 'MAR', since: v.day, intensity: 0.5 }); }); probe('szankció', (v) => { impose(v, { by: 'USA', on: 'PRT', lvl: 3, why: 'war' }); }); probe('stabilitás', (_, k) => { k.stability -= 0.12; });
  c.eco.energy.importDep = -0.25; w.global.energy = -0.4; const low = recessionRisk(w, c, 0).h; w.global.energy = 0.6; assert.ok(low > 1.2 * recessionRisk(w, c, 0).h, 'alacsony energiaár mellett a kivitelből élő ország sebezhetőbb'); calm(c); w.global.energy = 0;
  assert.ok(recessionRisk(w, c, -0.015).h > 1.4 * base.h && recessionRisk(w, c, 0.01).h < 0.7 * base.h, 'a világgazdaság állása mindkét irányban számít');
  // a kezdőnap valós állapotából: gazdag, alacsony adósságú demokráciák kevésbé kitettek, mint a gyenge intézményű, válságos országok
  const W = game('env-kitett'), risk = (id: string): number => { const r = recessionRisk(W, W.countries[id], 0); return r.h * r.m; };
  for (const a of ['DEU', 'NLD', 'SWE', 'DNK', 'KOR', 'AUS']) for (const b of ['VEN', 'IRN', 'SDN', 'YEM', 'NGA']) assert.ok(risk(b) > 2 * risk(a), `${b} ${risk(b)} / ${a} ${risk(a)}`);
});

test('K14: a visszaesés eseménye: okok számokkal, a termelés kiesése, romló közhangulat, majd vége; a havi lépés mindig két véletlenszámot használ', () => {
  const w = game('env-esemény'), c = w.countries.NGA, q = structuredClone(w), C = q.countries.NGA; let n = 0; while (c.rec!.on === undefined || c.rec!.s! < 0.06) { delete c.rec!.on; c.shocks = c.shocks.filter((s) => s.src !== 'visszaesés'); stepRecession(w, c, 0); if (++n > 20000) assert.fail('nem indult visszaesés'); }
  const ev = c.pol!.log[c.pol!.log.length - 1]; assert.equal(ev.k, 'recess'); assert.ok(ev.why.length >= 1 && ev.why.every((x) => /\d/.test(x)) && ev.fx.length >= 2 && ev.d === w.day, JSON.stringify(ev));
  assert.ok(!ev.t.includes(c.leader) && [...ev.why, ...ev.fx].every((x) => !x.includes(c.leader)));
  c.pol!.log = [ev]; q.rng = structuredClone(w.rng); const r0 = c.eco.real / C.eco.real; let worst = 0, sat = 0; for (let m = 0; m < 30; m++) { run(w, 30); run(q, 30); worst = Math.min(worst, c.eco.growth - C.eco.growth); sat = Math.min(sat, c.satisfaction - C.satisfaction); }
  assert.ok(worst < -0.02 && c.eco.real / C.eco.real < r0 - 0.01 && sat < -3, `${worst}, ${c.eco.real / C.eco.real}, ${sat}`);
  // két véletlenszám havonta, akár indulhat új visszaesés, akár nem
  const step = (on: boolean): string => { const x = structuredClone(w), k = x.countries.PRT; if (on) k.rec!.on = x.day; else delete k.rec!.on; stepRecession(x, k, 0); return JSON.stringify(x.rng.recession); }; assert.equal(step(true), step(false));
  // a folyamatban lévő visszaesés alatt új nem indul, és akkor ér véget, amikor a növekedés ismét pozitív
  const x = w.countries.PRT; x.rec!.on = w.day - 400; x.eco.growth = -0.02; for (let i = 0; i < 300; i++) stepRecession(w, x, -0.05); assert.equal(x.rec!.on, w.day - 400); x.eco.growth = 0.02; stepRecession(w, x, 0); assert.equal(x.rec!.on, undefined);
});

test('K14: a visszaesés a meglévő képleteken át jut el a politikába: nő a válságmutató, és megnyílhat a hatalomátvétel esélye', () => {
  // minden választott hibrid rendszert ugyanaz a lökés ér: az országok közül nem mindegyikben nyílik meg a hatalomátvétel esélye, együtt igen
  const w = game('env-lánc'), q = structuredClone(w), ids = Object.values(w.countries).filter((c) => c.pol?.src === 'vdem' && c.pol.regime === 2 && !c.pol.unel && !c.pol.junta && !c.inst.rules).map((c) => c.id); assert.ok(ids.length >= 5);
  for (const id of ids) { const c = w.countries[id]; c.shocks.push({ key: 'demand', v: -0.2, hl: 8, from: w.day, src: 'visszaesés' }); } const k = ids.map(() => 0); let h = 0, h0 = 0;
  for (let m = 0; m < 24; m++) { run(w, 30); run(q, 30); ids.forEach((id, i) => { k[i] = Math.max(k[i], crisisOf(w.countries[id]) - crisisOf(q.countries[id])); h += fragile(w, w.countries[id]).h; h0 += fragile(q, q.countries[id]).h; }); }
  // Az országonkénti csúcskülönbség zajos, mert a két világ a lökés után a véletlenfolyamokban is eltér: két mért állapotban (a parlamenti adatok frissítése előtt és után) a 19 országból 16, illetve 12
  // lépte át a 0,2-et, az átlag 0,31, illetve 0,28 volt, és mindegyik ország mutatója nőtt. A követelmény ezért: mindenütt nő, az átlag 0,2 felett van, és az országok legalább felében 0,2-nél nagyobb.
  const mean = k.reduce((a, x) => a + x, 0) / k.length;
  assert.ok(k.every((x) => x > 0.05) && mean > 0.2 && k.filter((x) => x > 0.2).length >= ids.length / 2 && h > h0, `${k.map((x) => x.toFixed(2)).join(' ')}; átlag ${mean.toFixed(3)}; ${h} / ${h0}`);
});

test('K14: tíz év a világban: vannak visszaesések, a zárt és gyenge országokban több és mélyebb, a játszott országban nincs', () => {
  const w = game('env-világ'), real: Record<string, number> = {}, N = { a: 0, n: 0, Z: 0, zn: 0, L: 0, ln: 0, z3: 0, l3: 0 }, years: number[] = []; let y = 0;
  for (let d = 0; d < 10 * 365; d++) { tick(w); const t = ymd(w.day); if (t.m !== 1 || t.d !== 1) continue; let bad = 0;
    for (const c of Object.values(w.countries)) { if (c.id === 'HUN' || !c.pol) continue; if (real[c.id]) { const g = c.eco.real / real[c.id] - 1; N.n++; if (g < 0) { N.a++; bad++; } if (c.pol.regime >= 4) { N.zn++; if (g < 0) N.Z++; if (g < -0.03) N.z3++; } if (c.pol.regime === 0) { N.ln++; if (g < 0) N.L++; if (g < -0.03) N.l3++; } } real[c.id] = c.eco.real; } if (y++) years.push(bad); }
  assert.equal(w.countries.HUN.rec, undefined); assert.ok(!w.countries.HUN.shocks.some((s) => s.src === 'visszaesés'));
  const all = N.a / N.n; assert.ok(all > 0.03 && all < 0.13, `nulla alatti országévek: ${all} (dokumentált: 0,094–0,110)`); assert.ok(N.Z / N.zn > 1.2 * (N.L / N.ln) && N.z3 / N.zn > 1.5 * (N.l3 / N.ln), JSON.stringify(N)); assert.ok(years.every((x) => x > 0), 'nem csak egyetlen évben, nem naptár szerint');
});

test('K15: a hatalomátvétel esélye a világhoz mért jövedelmet nézi: az együtt gazdagodó világban nem tűnik el, a felzárkózó országban igen', () => {
  const w = game('env-jövedelem'), c = Object.values(w.countries).find((x) => x.pol?.src === 'vdem' && x.pol.regime === 2 && !x.pol.unel && !x.pol.junta && x.id !== 'HUN')!; c.stability = stabBase(c) - 0.06; c.satisfaction = 38; c.pol!.xr = c.eco.gdp / c.eco.real;
  c.eco.real = (8 * c.demo.pop) / c.pol!.xr; assert.ok(Math.abs(incomeGrowth(w) - 1) < 0.02, `a kezdőnapon a medián a forrásból számolt érték (${incomeGrowth(w)})`); const h0 = fragile(w, c).h; assert.ok(h0 > 0);
  c.eco.real *= 3; const alone = fragile(w, c).h; assert.ok(alone < 0.15 * h0, 'ha csak ez az ország gazdagodik, az esély töredékére esik'); w.inc!.m *= 3; const all = fragile(w, c); assert.ok(Math.abs(all.h - h0) < 1e-9, 'ha a világ vele együtt gazdagodik, az esély változatlan');
  c.eco.real = (1 * c.demo.pop) / c.pol!.xr; assert.ok(fragile(w, c).why.some((x) => /alacsony jövedelem \(egy főre jutó GDP 1000 dollár\), miközben a világ mediánjövedelme a kezdőnap óta \d+%-kal nőtt/.test(x)));
});

test('K15: a bizalom a kormányzást is követi: korrupció, jogszűkítés, megszegett szabályok és visszaesések rontják, a kezdőnapon nincs ugrás', () => {
  const w = game('env-bizalom'), c = w.countries.PRT, rich = richOf(c.eco.real / c.demo.pop), P = c.pol!, g0 = governance(w, c, rich).v;
  assert.ok(Math.abs(c.gt!.v - g0) < 0.01, 'a kezdő bizalom a kormányzás részét már tartalmazza');
  const set = (f: () => void): number => { const i = [...P.i], last = structuredClone(P.last), h = c.rec!.h; f(); const v = governance(w, c, rich).v; P.i = i; P.last = last; c.rec!.h = h; return v; };
  assert.ok(set(() => { P.i[I.corr] += 0.3; }) < g0 - 0.05); assert.ok(set(() => { P.i[I.rights] -= 0.4; }) < g0 - 0.03); assert.ok(set(() => { (P.last ??= {}).annul = w.day - 30; }) < g0 - 0.04); assert.ok(set(() => { c.rec!.h = 0.08; }) < g0 - 0.05);
  assert.ok(set(() => { (P.last ??= {}).crack = w.day - 3000; }) > g0 - 0.01, 'a régi eset hatása lecseng');
  // öt év alatt a rosszabbul kormányzott ország bizalma és stabilitásának szerkezeti szintje elmarad, a jövedelem azonos; naplóbejegyzés készül, okokkal
  const q = structuredClone(c); P.i[I.corr] = 0.8; P.i[I.rights] = 0.4; for (let m = 0; m < 60; m++) { stepTrust(w, c, 1 / 12); stepTrust(w, q, 1 / 12); }
  assert.ok(c.eco.trust < q.eco.trust - 0.08 && stabBase(c) < stabBase(q) - 0.05); const ev = P.log.find((e) => e.k === 'trustdn'); assert.ok(ev && ev.why.some((x) => /korrupció 80\/100/.test(x)) && ev.fx.length >= 2, JSON.stringify(ev));
  // a javuló kormányzás visszaadja
  const low = c.eco.trust; P.i[I.corr] = 0.15; P.i[I.rights] = 0.95; for (let m = 0; m < 72; m++) stepTrust(w, c, 1 / 12); assert.ok(c.eco.trust > low + 0.08 && P.log.some((e) => e.k === 'trustup'));
  // a jövedelem a világhoz mérve számít: az azonos arányban gazdagodó világ önmagában nem emeli a bizalmat
  const a = structuredClone(q), W = structuredClone(w); a.eco.real *= 2; W.inc!.m *= 2; const b = structuredClone(q); for (let m = 0; m < 120; m++) { stepTrust(W, a, 1 / 12); stepTrust(w, b, 1 / 12); } assert.ok(TRUST.rel < 1 || Math.abs(a.eco.trust - b.eco.trust) < 0.002, `${a.eco.trust} / ${b.eco.trust}`);
});

test('régi mentés: az új mezők nélkül is folytatható, és a mentésből folytatott világ ugyanoda jut', () => {
  const w = game('env-mentés', 400), a = JSON.parse(JSON.stringify(w)) as World; run(w, 200); run(a, 200); assert.equal(JSON.stringify(a), JSON.stringify(w), 'mentés és folytatás');
  const o = JSON.parse(JSON.stringify(a)) as World; delete o.inc; delete o.rng.recession; for (const c of Object.values(o.countries)) { delete c.rec; delete c.gt; delete c.lastContest; } assert.doesNotThrow(() => run(o, 400));
  for (const c of Object.values(o.countries)) { assert.ok(Number.isFinite(c.eco.trust + c.stability + c.eco.real), c.id); if (c.id !== 'HUN') assert.ok(c.rec && c.gt, c.id); }
  assert.ok(Math.abs(o.inc!.m0 - w.inc!.m0) < 1e-9, 'a kezdőnapi medián régi mentésben is a forrásból áll elő');
});
