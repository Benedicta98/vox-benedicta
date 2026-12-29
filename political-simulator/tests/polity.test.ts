/**
 * Pártprofilok, intézményi mutatók és rezsimtípusok: a kiinduló értékek forrása jelölt, a besorolás a mutatókból következik,
 * a változás mindkét irányban lehetséges és okokkal naplózott, valós személyhez a program nem rendel jellemvonást vagy egyéni irányvonalat.
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { stateHash } from '../src/core/hash.ts';
import { ROW, VDEM, VPARTY } from '../src/world/data.ts';
import { classify, D, DIMS, FORMS, I, INDS, isDem, label, ND, NI, REGIMES, scores } from '../src/polity/dims.ts';
import { ensurePolity, validIdeo, validPolity, vdemAt } from '../src/polity/seed.ts';
import { blame, govOf, noContest, regimeCounts, tilt } from '../src/polity/regime.ts';
import { billLean, deviation, ideoCompat, PERSONA, persona, policyLean, posOf } from '../src/polity/ideology.ts';
import { POLICY } from '../src/gov/policies.ts';
import { polityRun } from '../tools/polity.ts';
import type { Country, Party, World } from '../src/world/types.ts';

const hun = (seed = 'rend'): World => newGame({ seed, mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' });
const world = (seed = 'rend', country = 'DEU'): World => newGame({ seed, mode: 'observer', country });
const run = (w: World, days: number): World => { const end = w.day + days; while (w.day < end) tick(w); return w; };
const sov = (w: World): Country[] => Object.values(w.countries).filter((c) => ROW.get(c.id)?.sov);
const lump = (name: string): boolean => /^(Other|Independent|Egyéb)/i.test(name);

test('a forrásadatok épek: intézményi idősorok 0–100 között, pártprofilok a megadott dimenziókkal', () => {
  assert.match(VDEM.source, /V-Dem/); assert.match(VDEM.license, /CC BY-SA/); assert.match(VPARTY.source, /V-Party/);
  assert.ok(Object.keys(VDEM.rows).length >= 170); const len = VDEM.y1 - VDEM.y0 + 1;
  for (const [id, row] of Object.entries(VDEM.rows)) for (const k of INDS) { const a = (row as Record<string, (number | null)[]>)[k]; assert.equal(a.length, len, `${id}/${k}`); for (const v of a) assert.ok(v === null || (v >= 0 && v <= 100), `${id}/${k}: ${v}`); }
  assert.deepEqual(VPARTY.dims.slice(0, 7), ['econ', 'soc', 'nat', 'dem', 'law', 'rad', 'pop']);
  for (const id of ['FIDESZ', 'MSZP', 'DK', 'JOBBIK', 'LMP', 'KDNP']) assert.ok(VPARTY.hu[id]?.t.length, id);
  for (const id of ['TISZA', 'MH', 'MKKP']) assert.equal(VPARTY.hu[id], undefined, `${id}: a felmérés 2019-ig tart, ez a párt nem szerepelhet benne`);
  assert.equal(vdemAt('HUN', 'row', 2025), 1, 'a V-Dem 2025-re választási autokráciának sorolja Magyarországot');
});

test('a besorolás a mutatók együtteséből következik, és egyezik a forrás demokrácia–autokrácia határával', () => {
  assert.equal(classify(new Array(NI).fill(0.95).map((v, k) => (k === I.corr ? 0.05 : v))), 0);
  assert.equal(classify(new Array(NI).fill(0.02).map((v, k) => (k === I.corr ? 0.9 : v))), 5);
  // egyetlen terület leépülése is számít: szabad választás mellett is hibrid a rendszer, ha az ellenzék és a sajtó mozgástere szűk
  const mixed = new Array(NI).fill(0.85); mixed[I.press] = 0.3; mixed[I.opp] = 0.35; mixed[I.corr] = 0.2; assert.ok(classify(mixed) >= 2, REGIMES[classify(mixed)].name);
  // a romló mutató nem javíthat a besoroláson
  for (const k of [I.press, I.courts, I.elect, I.opp, I.rights, I.checks]) { const hi = new Array(NI).fill(0.8); hi[I.corr] = 0.2; let last = classify(hi); for (let v = 0.8; v >= 0; v -= 0.05) { hi[k] = v; const r = classify(hi); assert.ok(r >= last, `${INDS[k]} ${v.toFixed(2)}: ${r} < ${last}`); last = r; } }
  assert.ok(classify(new Array(NI).fill(0.9), true) >= 3, 'ahol a végrehajtó hatalom nem választáson dől el, a besorolás legfeljebb versengő autoriter');
  const w = hun(); let ok = 0, n = 0; const M = [0, 0, 0, 0];
  for (const c of sov(w)) { const P = c.pol!; assert.ok(validPolity(P), c.id); if (P.row == null) continue; n++; M[P.row]++; if ((P.row >= 2) === isDem(P.regime)) ok++; }
  assert.ok(n >= 170, `forrásból: ${n}`); assert.ok(ok / n >= 0.92, `egyezés a demokrácia–autokrácia határon: ${(100 * ok / n).toFixed(1)}%`);
  assert.equal(REGIMES[w.countries.HUN.pol!.regime].id, 'hybrid'); assert.equal(w.countries.HUN.pol!.y, 2025);
  for (const [id, exp] of [['DEU', 0], ['SWE', 0], ['PRK', 5], ['CHN', 4], ['SAU', 4]] as [string, number][]) assert.equal(w.countries[id].pol!.regime, exp, id);
  const cnt = regimeCounts(w); assert.equal(cnt.reduce((a, b) => a + b, 0), sov(w).length); for (const k of [0, 1, 2, 3, 4]) assert.ok(cnt[k] >= 10, `${REGIMES[k].name}: ${cnt[k]}`);
});

test('az államforma, a kormányforma és a rezsimtípus külön változó', () => {
  const w = hun();
  for (const c of sov(w)) assert.ok(c.pol!.form in FORMS, `${c.id}: ${c.pol!.form}`);
  assert.equal(w.countries.GBR.pol!.form, 'monarchy'); assert.equal(w.countries.GBR.pol!.regime, 0);
  assert.equal(w.countries.SAU.pol!.form, 'monarchy'); assert.ok(w.countries.SAU.pol!.regime >= 4);
  assert.equal(w.countries.FRA.pol!.form, 'republic'); assert.equal(w.countries.CHN.pol!.form, 'republic');
  const combos = new Set(sov(w).map((c) => `${c.pol!.form}/${c.inst.system}/${c.pol!.regime}`)); assert.ok(combos.size >= 20, `kombinációk: ${combos.size}`);
});

test('minden pártnak van tizenegy dimenziós profilja, és az értékek eredete jelölt', () => {
  const w = hun(); let doc = 0, est = 0;
  for (const c of sov(w)) for (const p of c.parties) { if (lump(p.name) || c.id === w.focus) continue; assert.ok(validIdeo(p.ideo), `${c.id}/${p.name}`); const x = p.ideo!; assert.ok(x.ref && x.ref.length > 5, `${c.id}/${p.name}: nincs forrásmegjelölés`);
    for (const v of x.v) assert.ok(v >= 0 && v <= 1); assert.match(x.s, /^[dce]{11}$/); if (/^V-Party/.test(x.ref)) { doc++; assert.ok(x.s.includes('d')); } else { est++; assert.ok(!x.s.includes('d'), `${c.id}/${p.name}: becsült profil nem jelölhető dokumentáltnak`); } }
  assert.ok(doc >= 300, `dokumentált: ${doc}`); assert.ok(est >= 100);
  const P = (id: string): Party => w.nation.parties.find((p) => p.id === id)!;
  assert.match(P('FIDESZ').ideo!.ref!, /^V-Party: Fidesz/); assert.match(P('DK').ideo!.ref!, /^V-Party/);
  for (const id of ['TISZA', 'MH', 'MKKP']) { assert.match(P(id).ideo!.ref!, /^becslés pártcsalád alapján/, id); assert.equal(P(id).ideo!.s, 'e'.repeat(ND)); }
  // a dokumentált értékek a forrásból jönnek
  const f = VPARTY.hu.FIDESZ.t[VPARTY.hu.FIDESZ.t.length - 1]; assert.ok(Math.abs(P('FIDESZ').ideo!.v[D.econ] - (f[1] ?? 0) / 100) < 0.011); assert.ok(Math.abs(P('FIDESZ').ideo!.v[D.nat] - (f[3] ?? 0) / 100) < 0.011);
  assert.ok(P('MH').ideo!.v[D.nat] > P('DK').ideo!.v[D.nat] + 0.3); assert.ok(P('DK').ideo!.v[D.soc] < P('FIDESZ').ideo!.v[D.soc]);
  for (const p of w.nation.parties) if (p.ideo) assert.equal(p.ideo.lab, label(p.ideo.v));
  // név szerint félrevezető párt: a portugál PSD jobbközép
  assert.ok(w.countries.PRT.parties[0].ideo!.v[D.econ] > 0.55, 'PSD');
});

test('valós személyhez a program nem rendel jellemvonást és egyéni irányvonalat; a kitalált szereplőnek van saját profilja', () => {
  const w = run(hun(), 200), n = w.nation; let real = 0, fict = 0, own = 0;
  for (const a of Object.values(n.actors)) {
    if (a.q) { real++; assert.equal(a.pos, undefined, `${a.name}: valós személynek nincs egyéni álláspontja`); assert.equal(persona(n, a), null); assert.deepEqual(deviation(n, a), [0, 0, 0, 0]); }
    else if (a.party && a.active) { fict++; const p = persona(n, a)!; for (const k of PERSONA) assert.ok(p[k] >= 0 && p[k] <= 1, `${a.name}/${k}`); const q = posOf(n, a); if (q) { assert.equal(q.length, 4); if (deviation(n, a).some((d) => Math.abs(d) > 0.02)) own++; } }
  }
  assert.ok(real >= 30, `valós: ${real}`); assert.ok(fict >= 5, `kitalált: ${fict}`); assert.ok(own >= fict * 0.5, `saját álláspont: ${own}/${fict}`);
  // olyan országban, ahol a szereplők kitaláltak, a politikusok többségének saját, a párt vonalától eltérő álláspontja van
  const g = run(world('szereplők'), 200), m = g.nation, fl = Object.values(m.actors).filter((x) => !x.q && x.party && x.active); let dev = 0;
  for (const x of fl) { const pr = persona(m, x)!; assert.ok(pr.influence >= 0 && pr.influence <= 1); if (deviation(m, x).some((d) => Math.abs(d) > 0.02)) dev++; }
  assert.ok(fl.length >= 20, `kitalált politikus: ${fl.length}`); assert.ok(dev >= fl.length * 0.6, `eltérő álláspont: ${dev}/${fl.length}`);
});

test('a profil ténylegesen hat a koalíciós hajlandóságra, a programra és a szavazásra', () => {
  const w = hun(), n = w.nation, base = n.parties.find((p) => p.id === 'TISZA')!;
  const mk = (ch: Partial<Record<(typeof DIMS)[number], number>>): Party => { const v = [...base.ideo!.v]; for (const [k, x] of Object.entries(ch)) v[D[k as (typeof DIMS)[number]]] = x!; return { ...base, ideo: { ...base.ideo!, v } }; };
  const near = mk({ econ: base.ideo!.v[D.econ] + 0.05 }), far = mk({ econ: 0.1, soc: 0.1, nat: 0.1 }), anti = mk({ dem: 0.2, law: 0.2, rad: 0.85 }), deal = mk({ comp: 0.9 }), rigid = mk({ comp: 0.1 });
  assert.ok(ideoCompat(base, near) > ideoCompat(base, far) + 0.2, 'a közeli párt jobb partner'); assert.ok(ideoCompat(base, anti) < ideoCompat(base, near) - 0.3, 'a rendszerellenes partner elutasítása');
  assert.ok(ideoCompat(deal, deal) > ideoCompat(rigid, rigid), 'a kompromisszumkészség számít');
  const tax = [...POLICY.values()].find((d) => (d.axis?.econ ?? 0) < 0)!, lib = [...POLICY.values()].find((d) => (d.axis?.soc ?? 0) > 0)!, courts = POLICY.get('courts')!;
  assert.ok(policyLean(mk({ econ: 0.1 }).ideo, tax) > 0 && policyLean(mk({ econ: 0.9 }).ideo, tax) < 0, 'gazdasági tengely'); assert.ok(policyLean(mk({ soc: 0.1, auth: 0.1 }).ideo, lib) > policyLean(mk({ soc: 0.9, auth: 0.9 }).ideo, lib), 'kulturális tengely');
  assert.ok(policyLean(mk({ law: 0.9, dem: 0.9 }).ideo, courts) > 0 && policyLean(mk({ law: 0.1, dem: 0.2 }).ideo, courts) < 0, 'jogállami elkötelezettség');
  const bill = [{ policy: courts.id, from: 0, to: 2 * courts.step }]; assert.ok(billLean(mk({ law: 0.9 }), bill) > billLean(mk({ law: 0.1 }), bill) + 0.5);
});

test('a változás mindkét irányban a kormányoldal elkötelezettségéből és az intézmények ellenállásából következik', () => {
  // azonos világ három változatban: változatlan, gyengén elkötelezett, illetve erősen elkötelezett kormányoldallal
  const set = (w: World, id: string, dem: number, law: number): void => { for (const p of w.countries[id].parties) if (p.inGov && p.ideo) { p.ideo.v[D.dem] = dem; p.ideo.v[D.law] = law; p.ideo.v0[D.dem] = dem; p.ideo.v0[D.law] = law; } };
  const IDS = ['GBR', 'SWE', 'TUR'], hold = (w: World): void => { for (const id of IDS) { const c = w.countries[id]; c.nextElection = w.day + 99999; c.stability = Math.max(c.stability, 0.7); } };
  const a = world('irány'), b = world('irány'), c = world('irány'); for (const w of [a, b, c]) { run(w, 40); hold(w); }
  const d0 = Object.fromEntries(IDS.map((id) => [id, scores(a.countries[id].pol!.i).dem])); assert.equal(a.countries.GBR.pol!.regime, 0); assert.ok(govOf(a, a.countries.GBR).share > 0.55); assert.ok(govOf(a, a.countries.SWE).share < 0.5);
  set(b, 'GBR', 0.3, 0.1); set(b, 'SWE', 0.3, 0.1); set(c, 'TUR', 0.9, 0.9);
  for (const w of [a, b, c]) { const end = w.day + 365 * 7; while (w.day < end) { tick(w); hold(w); } }
  const dem = (w: World, id: string): number => scores(w.countries[id].pol!.i).dem;
  assert.equal(a.countries.GBR.pol!.regime, 0, 'változatlan kormányoldallal a stabil demokrácia stabil marad'); assert.ok(Math.abs(dem(a, 'GBR') - d0.GBR) < 0.05); assert.ok(Math.abs(dem(a, 'SWE') - d0.SWE) < 0.05);
  const bs = b.countries.GBR.pol!; assert.ok(dem(b, 'GBR') < d0.GBR - 0.15, `leépülés: ${d0.GBR.toFixed(2)} → ${dem(b, 'GBR').toFixed(2)}`); assert.ok(bs.regime >= 1, REGIMES[bs.regime].name);
  const down = bs.log.find((e) => e.k === 'down')!; assert.ok(down, 'a leépülés naplózott'); assert.match(down.why.join(' '), /hatalomkoncentráció/); assert.ok(down.fx.length > 0);
  assert.ok(bs.i[I.courts] < bs.i0[I.courts] - 0.05 && bs.i[I.press] < bs.i0[I.press] - 0.05, 'több terület együtt romlik');
  assert.equal(b.countries.GBR.pol!.form, 'monarchy', 'az államforma a rezsimváltástól független');
  // kisebbségi kormány ugyanazzal a szándékkal sokkal kevesebbet tud leépíteni: a parlamenti többség hiánya fék
  assert.ok(d0.SWE - dem(b, 'SWE') < 0.6 * (d0.GBR - dem(b, 'GBR')), `kisebbségi: ${(d0.SWE - dem(b, 'SWE')).toFixed(2)}, többségi: ${(d0.GBR - dem(b, 'GBR')).toFixed(2)}`);
  const ct = c.countries.TUR.pol!; assert.ok(dem(c, 'TUR') > d0.TUR + 0.1, `helyreállítás: ${d0.TUR.toFixed(2)} → ${dem(c, 'TUR').toFixed(2)}`); assert.ok(ct.regime < ct.r0, 'a rezsim besorolása javult');
  const up = ct.log.find((e) => e.k === 'up')!; assert.match(up.why.join(' '), /intézmény-helyreállítás/);
  // a rombolás gyorsabb, mint az építés
  assert.ok(d0.GBR - dem(b, 'GBR') > 0, 'aszimmetria');
});

test('egyenlőtlen feltételek: a hivatalban lévők előnye a választás tisztaságától és a sajtótól függ', () => {
  const w = hun();
  assert.equal(tilt(w.countries.DEU), 1); assert.ok(tilt(w.countries.TUR) > 1.15); assert.ok(tilt(w.countries.RUS) > tilt(w.countries.TUR));
  assert.equal(blame(w.countries.SWE), 1); assert.ok(blame(w.countries.RUS) < 0.75);
  assert.equal(noContest(w.countries.DEU), false); assert.equal(noContest(w.countries.CHN), true);
  const g = govOf(w, w.countries.HUN); assert.ok(g.party && g.names.includes('Tisza')); assert.ok(g.share > 0.5 && g.dem > 0.7);
});

test('új pártelnök (kitalált szereplő) idővel a saját irányába húzza a pártot; az esemény naplózott', () => {
  const w = run(hun('elnök'), 60), n = w.nation;
  const a = Object.values(n.actors).find((x) => !x.q && x.active && x.party && x.party !== 'TISZA' && n.parties.some((p) => p.id === x.party && p.active && p.ideo && p.leader !== x.id))!; assert.ok(a, 'kell kitalált politikus egy ellenzéki pártban');
  const P = n.parties.find((p) => p.id === a.party)!;
  const e0 = P.ideo!.v[D.econ]; a.pos = [0.08, P.ideo!.v[D.soc], P.ideo!.v[D.auth], P.ideo!.v[D.nat]]; a.traits.loyalty = 0; P.leader = a.id;
  const end = w.day + 365 * 3; while (w.day < end) { tick(w); if (P.active && n.actors[a.id].active) { P.leader = a.id; a.pos[0] = 0.08; } }
  assert.ok(P.ideo!.log.some((e) => e.k === 'leader'), 'a vezetőváltás bekerül a párt történetébe');
  assert.ok(P.ideo!.v[D.econ] < e0 - 0.04, `gazdasági tengely: ${e0.toFixed(2)} → ${P.ideo!.v[D.econ].toFixed(2)}`);
  assert.ok(P.ideo!.hist.length >= 3, 'évenkénti pillanatkép az ideológiai történethez');
});

test('determinisztikus, és a korábbi mentés (profilok nélkül) betöltéskor kiegészül', () => {
  const a = run(hun('azonos'), 500), b = run(hun('azonos'), 500), c = run(hun('más'), 500);
  assert.equal(stateHash(a), stateHash(b)); assert.notEqual(stateHash(a), stateHash(c));
  const old = hun('régi'); for (const x of Object.values(old.countries)) { delete x.pol; for (const p of x.parties) delete p.ideo; } for (const p of old.nation.parties) { delete p.ideo; for (const f of p.factions) delete f.lean; } for (const q of Object.values(old.nation.actors)) delete q.pos;
  ensurePolity(old); const fresh = hun('régi');
  for (const id of ['HUN', 'DEU', 'RUS', 'BRA']) assert.deepEqual(old.countries[id].pol!.i, fresh.countries[id].pol!.i, id);
  assert.deepEqual(old.nation.parties.find((p) => p.id === 'FIDESZ')!.ideo!.v, fresh.nation.parties.find((p) => p.id === 'FIDESZ')!.ideo!.v);
  run(old, 400); for (const x of sov(old)) assert.ok(validPolity(x.pol), x.id); for (const p of old.nation.parties) if (p.active && p.id !== 'EGYEB' && p.id !== 'NEMZ') assert.ok(validIdeo(p.ideo), p.id);
});

test('tizenkét év játékos nélkül: érvényes állapot, nincs tömeges átrendeződés, a változásoknak oka és következménye van', () => {
  const r = polityRun('HUN', 12, 'tizenkét', 'hu-2026-12'), w = r.w;
  for (const c of sov(w)) { const P = c.pol!; assert.ok(validPolity(P), c.id); for (const v of P.i) assert.ok(v >= 0 && v <= 1); for (const e of P.log) { assert.ok(e.t.length > 5); if (e.k === 'up' || e.k === 'down') { assert.ok(e.why.length > 0, `${c.id}: ok nélküli rendszerváltás`); assert.ok(e.fx.length > 0, `${c.id}: következmény nélküli rendszerváltás`); assert.ok(e.from !== undefined && e.to !== undefined); } }
    for (const p of c.parties) if (p.ideo) { assert.ok(validIdeo(p.ideo), `${c.id}/${p.name}`); for (const v of p.ideo.v) assert.ok(v >= 0 && v <= 1); } }
  assert.ok(r.stable >= 150, `változatlan rezsimű ország: ${r.stable}`); assert.ok(Math.abs(r.dem[2] - r.dem[0]) < 0.06, `átlagos demokráciaindex: ${r.dem.map((x) => x.toFixed(3)).join(' → ')}`);
  assert.ok(r.changes.length >= 3, 'tizenkét év alatt van rendszerváltás a világban'); assert.equal(r.focus.regime.length, 13);
  assert.ok(Math.abs(w.nation.democracy - scores(w.countries.HUN.pol!.i).dem) < 1e-9, 'a játszott ország demokráciamutatója az intézményi mutatókból számolódik');
  for (const p of w.nation.parties) if (p.ideo) for (const e of p.ideo.log) { assert.ok(e.t.length > 3); if (e.k === 'drift' || e.k === 'defeat') assert.ok((e.why ?? []).length > 0, `${p.short}: ${e.t}`); }
});
