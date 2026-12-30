/**
 * A polgári kormányzás hirtelen összeomlása választási demokráciában és hibrid rendszerben (src/polity/regime.ts: fragile; a kiváltás: src/world/diplomacy.ts).
 * A tesztek nem írnak elő kimenetet: azt ellenőrzik, hogy az esély az állapotból következik (válság nélkül nulla, erős intézmények, magas jövedelem és megszilárdult rendszer mellett elenyésző,
 * gyenge intézmények, szegénység és közeli előzmény mellett nagyobb), hogy a dokumentált múltból számolt bemenetek a forrásból származnak, és hogy az eseménynek van oka és következménye.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { rngOf } from '../src/game/context.ts';
import { I } from '../src/polity/dims.ts';
import { FRAGILE, fragile } from '../src/polity/regime.ts';
import { vdemPast } from '../src/polity/seed.ts';
import { militaryCoup } from '../src/polity/court.ts';
import type { Country, World } from '../src/world/types.ts';

const game = (seed: string): World => newGame({ seed, mode: 'observer', country: 'HUN' });
/** az ország válsághelyzetbe állítva (a teszt csak az esélyt olvassa ki, a világot nem lépteti) */
const inCrisis = (c: Country, stab = 0.3, sat = 38): Country => { c.stability = stab; c.satisfaction = sat; return c; };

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
  for (const c of all) { c.stability = 0.7; c.satisfaction = 50; assert.equal(fragile(w, c).h, 0, c.id + ': stabil országban nincs esély'); }
  for (const c of Object.values(w.countries)) if (c.pol && c.pol.regime >= 3) assert.equal(fragile(w, inCrisis(c)).h, 0, c.id);
  const h = (id: string): number => fragile(w, inCrisis(w.countries[id])).h;
  // ugyanabban a válságban: megszilárdult, gazdag demokráciák elenyésző, szegény és gyenge intézményű országok érdemi eséllyel
  for (const id of ['DEU', 'USA', 'JPN', 'FRA', 'POL', 'KOR']) assert.ok(h(id) < 0.0002, `${id}: ${h(id)}`);
  const rich = Math.max(...['DEU', 'USA', 'JPN', 'FRA', 'POL', 'KOR'].map(h));
  const weakIds = all.filter((c) => 0.5 * (c.pol!.i[I.checks] + c.pol!.i[I.elect]) < 0.6 && (1000 * c.eco.real) / c.demo.pop < 4000).map((c) => c.id);
  assert.ok(weakIds.length >= 3, `van szegény, gyenge intézményű demokrácia vagy hibrid rendszer a kezdőnapon (${weakIds.join(', ')})`);
  for (const id of weakIds) assert.ok(h(id) > 20 * Math.max(rich, 1e-6) && h(id) < 0.2, `${id}: ${h(id)}`);
  // a havi esély a legrosszabb esetben is korlátos, és az alapállandó nem kvóta
  assert.ok(Math.max(...all.map((c) => fragile(w, inCrisis(c, 0.05, 10)).h)) < 0.6 && FRAGILE > 0 && FRAGILE < 0.03);
});

test('irányok: gyengébb ellensúlyok, mélyebb válság, közeli előzmény és alacsonyabb jövedelem mellett nagyobb az esély; az okok az állapotot nevezik meg', () => {
  const w = game('frag-irány'), c = Object.values(w.countries).find((x) => x.pol && x.pol.regime === 2 && !x.pol.unel && !x.pol.junta && x.id !== 'HUN')!; inCrisis(c);
  const P = c.pol!; P.i[I.checks] = 0.55; P.i[I.elect] = 0.5; delete c.lever.coup; const base = fragile(w, c);
  assert.ok(base.h > 0 && base.why.length >= 2 && /megingott stabilitás \(\d+\/100\)/.test(base.why[0]) && /elégedetlenség \(\d+\/100\)/.test(base.why[1]));
  P.i[I.checks] = 0.35; const weaker = fragile(w, c); assert.ok(weaker.h > base.h && weaker.why.some((x) => /gyenge intézményi ellensúlyok/.test(x))); P.i[I.checks] = 0.55;
  P.i[I.checks] = 0.9; P.i[I.elect] = 0.85; assert.ok(fragile(w, c).h < 0.2 * base.h, 'erős ellensúlyok mellett töredék esély'); P.i[I.checks] = 0.55; P.i[I.elect] = 0.5;
  c.stability = 0.45; const mild = fragile(w, c).h; c.stability = 0.2; const deep = fragile(w, c).h; assert.ok(mild < base.h && deep > base.h); c.stability = 0.3;
  c.lever.coup = w.day - 2 * 365; const trap = fragile(w, c); assert.ok(trap.h > 2 * base.h && trap.why.some((x) => /éve már történt hatalomátvétel/.test(x))); delete c.lever.coup;
  const real = c.eco.real; c.eco.real = real * 20; const richer = fragile(w, c).h; c.eco.real = real / 20; const poorer = fragile(w, c); c.eco.real = real;
  assert.ok(richer < base.h && poorer.h >= base.h && richer < 0.5 * poorer.h);
  // katonai vezetés, folyamatban lévő átmenet és autoriter rendszer: itt más mechanizmusok döntenek
  P.junta = w.day; assert.equal(fragile(w, c).h, 0); delete P.junta; P.tr = { k: 'opening', until: w.day + 100 }; assert.equal(fragile(w, c).h, 0); delete P.tr; P.regime = 3; assert.equal(fragile(w, c).h, 0);
});

test('az összeomlás eseménye: katonai vezetés, okokkal és következményekkel; valós személyről nem állít semmit', () => {
  const w = game('frag-esemény'); for (let d = 0; d < 40; d++) tick(w);
  const c = Object.values(w.countries).find((x) => x.pol && x.pol.regime === 2 && !x.pol.unel && !x.pol.junta && x.elite && x.id !== 'HUN' && x.leaderQ)!; inCrisis(c);
  const f = fragile(w, c), was = c.leader, r0 = c.pol!.regime, e0 = c.pol!.i[I.elect]; assert.ok(f.h > 0);
  militaryCoup(w, c, rngOf(w, 'fragile'), f.why, 'coup:frag');
  const P = c.pol!, ev = P.log[P.log.length - 1];
  assert.equal(ev.k, 'coup'); assert.deepEqual(ev.why, f.why); assert.ok(ev.fx.length >= 2); assert.ok(P.junta === w.day && c.lever.coup === w.day && P.i[I.elect] < 0.5 * e0);
  assert.ok(!ev.t.includes(was) && ev.why.every((x) => !x.includes(was)) && ev.fx.every((x) => !x.includes(was)), 'a korábbi (valós) vezető neve nem szerepel az eseményben');
  assert.equal(c.leaderQ, undefined, 'az új vezető kitalált szereplő'); assert.notEqual(c.leader, was);
  assert.equal(fragile(w, c).h, 0, 'katonai vezetés alatt nincs újabb ilyen esemény'); assert.equal(r0, 2);
});

test('teljes futás: tizenöt év alatt az esemény csak válságban lévő, nem megszilárdult országot ér, és minden bejegyzésnek van oka', () => {
  const w = game('frag-futás'); const seen = new Set<string>(); let n = 0;
  for (let d = 0; d < 15 * 365; d++) { tick(w);
    if (d % 30) continue;
    for (const c of Object.values(w.countries)) for (const e of c.pol?.log ?? []) { if (e.k !== 'coup') continue; const id = c.id + ':' + e.d; if (seen.has(id)) continue; seen.add(id);
      if (!/^megingott stabilitás/.test(e.why[0] ?? '') || !/^tartós elégedetlenség/.test(e.why[1] ?? '')) continue; n++; // csak az új mechanizmus eseményei (az autoriter rendszerek puccsait a hatalmi kör modellje adja)
      assert.ok(e.why.length >= 2 && e.fx.length >= 2, c.id);
      const stab = +(/megingott stabilitás \((\d+)\/100\)/.exec(e.why[0])?.[1] ?? 100); assert.ok(stab < 50, `${c.id}: az esemény megingott stabilitás mellett történt (${stab})`);
      assert.ok(!['DEU', 'USA', 'JPN', 'FRA', 'GBR', 'ITA', 'ESP', 'CAN', 'AUS', 'KOR', 'NLD', 'SWE'].includes(c.id), `${c.id}: megszilárdult, gazdag demokráciában nem történik`); } }
  assert.ok(n <= 25, `nincs tömeges összeomlás (${n} esemény 15 év alatt)`);
});
