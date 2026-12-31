/**
 * A polgári kormányzás hirtelen összeomlása választási demokráciában és hibrid rendszerben (src/polity/regime.ts: fragile; a kiváltás: src/world/diplomacy.ts).
 * A tesztek nem írnak elő kimenetet: azt ellenőrzik, hogy az esély az állapotból következik (ha a stabilitás nem esik az intézményi bizalomból következő szint alá, nulla; erős intézmények és magas
 * jövedelem mellett elenyésző; gyenge intézmények, szegénység és közeli előzmény mellett nagyobb), hogy a tartósan alacsony stabilitás önmagában nem kiváltó ok, hogy a dokumentált múltból
 * számolt bemenetek a forrásból származnak, és hogy az eseménynek van oka és következménye.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { rngOf } from '../src/game/context.ts';
import { I, classify } from '../src/polity/dims.ts';
import { FRAGILE, FRAGILE_MAX, coupKeep, fragile, noContest, onCoup, stabBase } from '../src/polity/regime.ts';
import { vdemPast } from '../src/polity/seed.ts';
import { militaryCoup } from '../src/polity/court.ts';
import type { Country, World } from '../src/world/types.ts';

const game = (seed: string): World => newGame({ seed, mode: 'observer', country: 'HUN' });
/** az ország válsághelyzetbe állítva: a stabilitás az intézményi bizalomból következő szint alá esik (a teszt csak az esélyt olvassa ki, a világot nem lépteti) */
const inCrisis = (c: Country, drop = 0.08, sat = 38): Country => { c.stability = stabBase(c) - drop; c.satisfaction = sat; return c; };

test('a dokumentált múlt: a besorolás kora és az utolsó összeomlás óta eltelt idő a forrás idősorából számolódik', () => {
  const w = game('frag-múlt');
  const usa = vdemPast('USA', w.start), deu = vdemPast('DEU', w.start), mli = vdemPast('MLI', w.start), tun = vdemPast('TUN', w.start), bol = vdemPast('BOL', w.start);
  assert.ok(deu.age >= 35 && deu.bd === 99, `Németország: 1990 óta változatlan besorolás, összeomlás nélkül (${deu.age}, ${deu.bd})`);
  assert.ok(usa.bd === 99, 'Egyesült Államok: a forrás nem rögzít összeomlást');
  assert.ok(mli.bd <= 6 && mli.age <= 6, `Mali: a 2021-es fordulat a forrásban (${mli.age}, ${mli.bd})`);
  assert.ok(tun.bd <= 5, `Tunézia: a 2021–2022-es fordulat a forrásban (${tun.bd})`);
  assert.ok(bol.bd >= 4 && bol.bd <= 7, `Bolívia: a 2020-as fordulat a forrásban (${bol.bd})`);
  // forrás nélküli ország: ismeretlen, semleges érték; a korábbi kezdőévnél a múlt a kezdőévig számít
  assert.deepEqual(vdemPast('XXX', w.start), { age: 12, bd: 99 });
  const w18 = newGame({ seed: 'frag-18', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }), mli18 = vdemPast('MLI', w18.start);
  assert.ok(mli18.bd >= 4 && mli18.bd <= 7, `Mali 2018-ban: a 2012-es fordulat óta eltelt idő (${mli18.bd})`);
});

test('az esély az állapotból következik: válság nélkül nulla, erős intézmények és magas jövedelem mellett elenyésző', () => {
  const w = game('frag-állapot'), all = Object.values(w.countries).filter((c) => c.pol && c.pol.regime <= 2 && !c.pol.junta && !c.pol.unel);
  assert.ok(all.length > 60);
  for (const c of all) { c.stability = stabBase(c); assert.equal(fragile(w, c).h, 0, c.id + ': ha a stabilitás nincs a bizalomból következő szint alatt, nincs esély'); const t = c.eco.trust; c.eco.trust = 0.1; c.stability = stabBase(c); assert.ok(c.stability < 0.3); assert.equal(fragile(w, c).h, 0, c.id + ': a tartósan (a kevés bizalom miatt) alacsony stabilitás önmagában nem kiváltó ok'); c.eco.trust = t; }
  for (const c of all) if (c.pol!.src !== 'vdem') assert.equal(fragile(w, inCrisis(c)).h, 0, c.id + ': forrás nélküli (becsült mutatójú) országra a szabály nem vonatkozik');
  for (const c of Object.values(w.countries)) if (c.pol && c.pol.regime >= 3) assert.equal(fragile(w, inCrisis(c)).h, 0, c.id);
  const h = (id: string): number => fragile(w, inCrisis(w.countries[id])).h;
  // ugyanabban a válságban: megszilárdult, gazdag demokráciák elenyésző, szegény és gyenge intézményű országok érdemi eséllyel
  for (const id of ['DEU', 'USA', 'JPN', 'FRA', 'POL', 'KOR']) assert.ok(h(id) < 0.0002, `${id}: ${h(id)}`);
  const rich = Math.max(...['DEU', 'USA', 'JPN', 'FRA', 'POL', 'KOR'].map(h));
  const weakIds = all.filter((c) => c.pol!.src === 'vdem' && 0.5 * (c.pol!.i[I.checks] + c.pol!.i[I.elect]) < 0.6 && (1000 * c.eco.real) / c.demo.pop < 4000).map((c) => c.id);
  assert.ok(weakIds.length >= 3, `van szegény, gyenge intézményű demokrácia vagy hibrid rendszer a kezdőnapon (${weakIds.join(', ')})`);
  for (const id of weakIds) assert.ok(h(id) > 20 * Math.max(rich, 1e-6) && h(id) < 0.2, `${id}: ${h(id)}`);
  // a havi esély a legrosszabb esetben is korlátos, és az alapállandó nem kvóta
  assert.ok(Math.max(...all.map((c) => fragile(w, inCrisis(c, 0.3, 10)).h)) <= FRAGILE_MAX && FRAGILE > 0 && FRAGILE < 0.03 && FRAGILE_MAX <= 0.03, 'a tényezők a legrosszabb esetben sem halmozódnak a felső korlát fölé');
});

test('irányok: gyengébb ellensúlyok, mélyebb válság, közeli előzmény és alacsonyabb jövedelem mellett nagyobb az esély; az okok az állapotot nevezik meg', () => {
  const w = game('frag-irány'), c = Object.values(w.countries).find((x) => x.pol && x.pol.src === 'vdem' && x.pol.regime === 2 && !x.pol.unel && !x.pol.junta && x.id !== 'HUN')!; inCrisis(c, 0.05);
  const P = c.pol!; P.i[I.checks] = 0.7; P.i[I.elect] = 0.6; delete c.lever.coup; const base = fragile(w, c);
  assert.ok(base.h > 0 && base.why.length >= 2 && /megingott stabilitás \(\d+\/100; az intézményi bizalomból következő szint \d+\/100\)/.test(base.why[0]) && /elégedetlenség \(\d+\/100\)/.test(base.why[1]));
  P.i[I.checks] = 0.45; const weaker = fragile(w, c); assert.ok(weaker.h > base.h && weaker.why.some((x) => /gyenge intézményi ellensúlyok/.test(x))); P.i[I.checks] = 0.3; P.i[I.elect] = 0.4; assert.equal(fragile(w, c).h, weaker.h, 'a gyenge és a közepes ellensúlyok kockázata a forrásban azonos'); P.i[I.elect] = 0.6; P.i[I.checks] = 0.7;
  P.i[I.checks] = 0.9; P.i[I.elect] = 0.85; assert.ok(fragile(w, c).h < 0.2 * base.h, 'erős ellensúlyok mellett töredék esély'); P.i[I.checks] = 0.7; P.i[I.elect] = 0.6;
  const sb = stabBase(c); c.stability = sb - 0.02; const mild = fragile(w, c).h; c.stability = sb - 0.09; const deep = fragile(w, c).h; c.stability = sb + 0.01; assert.equal(fragile(w, c).h, 0); assert.ok(mild < base.h && deep > base.h); c.stability = sb - 0.05;
  c.satisfaction = 60; assert.ok(!fragile(w, c).why.some((x) => /elégedetlenség/.test(x)), 'elégedett közhangulat mellett az okok között nem szerepel elégedetlenség'); c.satisfaction = 38;
  const infl = c.eco.infl; c.eco.infl = 0.3; assert.ok(fragile(w, c).why.some((x) => /elszabadult infláció \(30%\)/.test(x))); c.eco.infl = infl;
  P.since = w.day + 1 - 30 * 365; c.lever.coup = w.day - 40 * 365; const settled = fragile(w, c).h; c.lever.coup = w.day - 2 * 365; const trap = fragile(w, c);
  assert.ok(trap.h > settled && trap.h < 2.3 * settled && trap.why.some((x) => /éve már történt hatalomátvétel/.test(x)), 'a közeli előzmény növeli az esélyt, de önmagában legfeljebb bő kétszeresére'); delete c.lever.coup;
  // a jövedelem a kezdőnap névleges dollárján számít (az átváltási arány rögzített), a reálnövekedéssel együtt nő
  P.xr = c.eco.gdp / c.eco.real; const real = c.eco.real, usd = (k: number): number => { c.eco.real = (k * c.demo.pop) / (1000 * P.xr!); const v = fragile(w, c); c.eco.real = real; return v.h; };
  assert.ok(usd(1000) > 1.8 * usd(4000) && Math.abs(usd(4000) - usd(9000)) < 1e-12 && usd(20000) < 0.15 * usd(9000) && usd(60000) < 0.05 * usd(9000), 'szegény országban nagyobb, 12 000 dollár felett töredék az esély');
  c.eco.real = (1000 * c.demo.pop) / (1000 * P.xr); assert.ok(fragile(w, c).why.some((x) => /alacsony jövedelem \(egy főre jutó GDP 1000 dollár\)/.test(x))); c.eco.real = real;
  // katonai vezetés, folyamatban lévő átmenet és autoriter rendszer: itt más mechanizmusok döntenek
  P.junta = w.day; assert.equal(fragile(w, c).h, 0); delete P.junta; P.tr = { k: 'opening', until: w.day + 100 }; assert.equal(fragile(w, c).h, 0); delete P.tr; P.regime = 3; assert.equal(fragile(w, c).h, 0);
});

test('az összeomlás eseménye: katonai vezetés, okokkal és következményekkel; valós személyről nem állít semmit', () => {
  const w = game('frag-esemény'); for (let d = 0; d < 40; d++) tick(w);
  const c = Object.values(w.countries).find((x) => x.pol && x.pol.src === 'vdem' && x.pol.regime === 2 && !x.pol.unel && !x.pol.junta && x.elite && x.id !== 'HUN' && x.leaderQ)!; inCrisis(c);
  const f = fragile(w, c), was = c.leader, r0 = c.pol!.regime, e0 = c.pol!.i[I.elect], pre = [...c.pol!.i]; assert.ok(f.h > 0);
  militaryCoup(w, c, rngOf(w, 'fragile'), f.why, 'coup:frag');
  const P = c.pol!, ev = P.log[P.log.length - 1];
  assert.equal(ev.k, 'coup'); assert.deepEqual(ev.why, f.why); assert.ok(ev.fx.length >= 2); assert.ok(P.junta === w.day && c.lever.coup === w.day && Math.abs(P.i[I.elect] - Math.max(0.005, coupKeep(pre) * e0)) < 1e-9 && P.i[I.elect] < 0.35 * e0, 'a választási mutató a megelőző ellensúlyoktól függő töredékére esik (dokumentált kvartilisek: 0,00 / 0,04 / 0,13)');
  assert.ok(classify(P.i) >= 3, 'a mutatók autoriter rendszert jeleznek');
  // K9: a mélység a megelőző állapotból következik: gyenge ellensúlyok mellett a rendszer bezárul, erősek mellett korlátozott választások maradnak (a dokumentált hirtelen esések közül demokráciából 11-ből 7 így végződött)
  const after = (lvl: number): { r: number; fx: string } => { const v = structuredClone(w), q = v.countries[c.id], Q = q.pol!; delete Q.junta; Q.regime = 1; Q.i = pre.map((x, k) => (k === I.corr ? x : k === I.elect || k === I.opp ? 0.7 : lvl)); onCoup(v, q, f.why); return { r: classify(Q.i), fx: Q.log[Q.log.length - 1].fx[0] }; };
  const weak = after(0.4), strong = after(0.75); assert.equal(weak.r, 4); assert.equal(strong.r, 3); assert.match(weak.fx, /felfüggesztett parlament.*gyengék voltak \(40\/100\)/); assert.match(strong.fx, /korlátozott választási keretek maradnak.*\(75\/100\)/);
  assert.ok(noContest(Object.assign(c, { pol: { ...P, regime: 3 } })), 'katonai vezetés alatt korlátozott keretek mellett sincs kormányt adó választás'); c.pol = P;
  assert.ok(!ev.t.includes(was) && ev.why.every((x) => !x.includes(was)) && ev.fx.every((x) => !x.includes(was)), 'a korábbi (valós) vezető neve nem szerepel az eseményben');
  assert.equal(c.leaderQ, undefined, 'az új vezető kitalált szereplő'); assert.notEqual(c.leader, was);
  assert.equal(fragile(w, c).h, 0, 'katonai vezetés alatt nincs újabb ilyen esemény'); assert.equal(r0, 2);
});

test('teljes futás: tizenöt év alatt az esemény csak megingott stabilitású országot ér, megszilárdult gazdag demokráciát nem, és minden bejegyzésnek van oka', () => {
  const w = game('frag-futás'); const seen = new Set<string>(); let n = 0;
  for (let d = 0; d < 15 * 365; d++) { tick(w);
    if (d % 30) continue;
    for (const c of Object.values(w.countries)) for (const e of c.pol?.log ?? []) { if (e.k !== 'coup') continue; const id = c.id + ':' + e.d; if (seen.has(id)) continue; seen.add(id);
      const mm = /^megingott stabilitás \((\d+)\/100; az intézményi bizalomból következő szint (\d+)\/100\)/.exec(e.why[0] ?? ''); if (!mm) continue; n++; // csak ennek a mechanizmusnak az eseményei (az autoriter rendszerek puccsait a hatalmi kör modellje adja)
      assert.ok(e.why.length >= 2 && e.fx.length >= 2, c.id);
      assert.ok(+mm[1] < +mm[2], `${c.id}: az esemény a bizalomból következő szint alá esett stabilitás mellett történt (${mm[1]} / ${mm[2]})`); assert.equal(c.pol!.src, 'vdem', c.id);
      assert.ok(!['DEU', 'USA', 'JPN', 'FRA', 'GBR', 'ITA', 'ESP', 'CAN', 'AUS', 'KOR', 'NLD', 'SWE'].includes(c.id), `${c.id}: megszilárdult, gazdag demokráciában nem történik`); } }
  assert.ok(n <= 25, `nincs tömeges összeomlás (${n} esemény 15 év alatt)`);
});
