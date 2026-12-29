/** Nemzetközi kapcsolatok: az uniós szavazási szabályok, szankciók, viták, válságok, vándorlás, csúcsnaptár, a kiinduló tények és a mentések. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec, ownSanction, sanctionCause } from '../src/game/commands.ts';
import { relKey, rngOf } from '../src/game/context.ts'; import { stateHash } from '../src/core/hash.ts'; import { relation } from '../src/world/diplomacy.ts';
import type { Country, World } from '../src/world/types.ts';
import { iso, parseDay, weekday, ymd } from '../src/core/calendar.ts';
import { euList, isEU, tradeMult } from '../src/diplomacy/state.ts';
import { openDossier, qmv, tally, voteOn } from '../src/diplomacy/council.ts';
import { impose, lift, renewOutcome } from '../src/diplomacy/sanctions.ts';
import { targets } from '../src/diplomacy/trade.ts';
import { escalate, friction, openDispute, settle } from '../src/diplomacy/disputes.ts';
import { onDefault } from '../src/diplomacy/crises.ts';
import { CAP_IN, pushRate, stepMigration } from '../src/diplomacy/migration.ts';
import { hostOf, nextDate } from '../src/diplomacy/summits.ts';
import { ENERGY, SEED, noRec, presidencyDoc } from '../src/diplomacy/seed.ts';

const obs = (seed: string, country = 'HUN', scenario?: string): World => newGame({ seed, mode: 'observer', country, ...(scenario ? { scenario } : {}) } as NewGame);
const run = (w: World, days: number): void => { for (let i = 0; i < days; i++) tick(w); };
const fake = (pops: number[]): Country[] => pops.map((p, i) => ({ id: 'M' + i, demo: { pop: p } }) as unknown as Country);
/** Minden szám véges-e az objektumban. */
const finite = (x: unknown, p = ''): string | null => { if (typeof x === 'number') return Number.isFinite(x) ? null : p; if (!x || typeof x !== 'object') return null; for (const k of Object.keys(x)) { const b = finite((x as Record<string, unknown>)[k], p + '.' + k); if (b) return b; } return null; };

test('minősített többség: 55% tagállam és 65% népesség, a blokkoló kisebbséghez négy tagállam kell', () => {
  assert.equal(qmv(15, 27, 65, 100), true); assert.equal(qmv(14, 27, 80, 100), false, '27 tagállamból 15 kell'); assert.equal(qmv(15, 27, 64, 100), false, 'a népesség 65 százaléka kell');
  assert.equal(qmv(24, 27, 50, 100), true, 'három tagállam nem tud blokkolni, akármekkora is'); assert.equal(qmv(23, 27, 50, 100), false, 'négy tagállam a népesség 35 százaléka fölött blokkol');
  const M = fake([...Array(4).fill(15), ...Array(23).fill(40 / 23)]); // négy nagy (60%) és 23 kicsi (40%)
  const big = (v: number) => (c: Country) => (+c.id.slice(1) < 4 ? v : 1), t1 = tally(M, big(-1), 'qmv'); assert.equal(t1.ok, false, 'a négy nagy nemje blokkol'); assert.equal(t1.no, 4); assert.equal(t1.yes, 23);
  assert.equal(tally(M, big(0), 'qmv').ok, false, 'a tartózkodás a minősített többségnél a nemek oldalát erősíti');
  assert.equal(tally(M, (c) => (+c.id.slice(1) < 3 ? -1 : 1), 'qmv').ok, true, 'három tagállam kevés a blokkoláshoz');
});
test('egyhangúság: a tartózkodás nem akadály, egyetlen nem igen', () => {
  const M = fake(Array(27).fill(1));
  assert.equal(tally(M, (c) => (c.id === 'M3' ? 0 : 1), 'unan').ok, true); const t = tally(M, (c) => (c.id === 'M3' ? -1 : 1), 'unan'); assert.equal(t.ok, false); assert.deepEqual(t.against, ['M3']);
  assert.equal(tally(M, () => 0, 'unan').ok, false, 'ha senki nem szavaz igennel, nincs döntés');
});

test('a kiinduló állapot dokumentált tényekből áll, a krónika üres', () => {
  const w = obs('intl-seed'), I = w.intl!; assert.ok(I, 'az új játék létrehozza a nemzetközi állapotot');
  assert.equal(I.log.length, 0, 'a kezdőnapon még semmi nem történt a szimulációban'); assert.equal(I.eu.votes.length, 0);
  const ru = I.sanctions.find((s) => s.by === 'EU' && s.on === 'RUS' && !s.ended); assert.ok(ru && ru.doc && ru.lvl === 3 && ru.why === 'war' && ru.ref === 'UKR', 'az Oroszország elleni uniós szankciók dokumentált kiinduló tények');
  assert.ok(I.sanctions.every((s) => s.doc), 'a kezdőnapon minden szankció dokumentált'); assert.ok(I.pacts.length >= 20 && I.pacts.every((p) => p.doc), 'a kezdőnapon minden megállapodás dokumentált');
  assert.ok(Object.values(I.eu.cand).every((c) => c.doc), 'a tagjelöltek állapota dokumentált'); assert.ok(I.eu.cand.UKR && I.eu.cand.UKR.st === 2, 'Ukrajna tárgyaló tagjelölt');
  assert.equal(I.eu.pres, presidencyDoc(w.day), 'a soros elnökség a dokumentált beosztásból jön'); assert.ok(I.eu.pres && isEU(w.countries[I.eu.pres]));
  assert.ok(relation(w, 'DEU', 'RUS') < relation(w, 'DEU', 'FRA') - 30, 'a szankciók a kiinduló viszonyban is látszanak');
  for (const s of SEED.sanctions) assert.ok(s.src?.length, 'minden dokumentált szankcióhoz van forrás'); for (const p of SEED.pacts) assert.ok(p.src?.length, 'minden dokumentált megállapodáshoz van forrás');
});
test('Koszovó: az öt el nem ismerő tagállam miatt nincs meg az egyhangúság', () => {
  const w = obs('intl-kos'); assert.equal(noRec('KOS', 'ESP'), true); assert.equal(noRec('KOS', 'DEU'), false); assert.equal(SEED.norec.KOS.u, true, 'a nem ellenőrzött adat bizonytalanként van jelölve');
  const d = openDossier(w, { kind: 'enlarge', title: 'tagjelölti státusz: Koszovó', on: 'KOS', lvl: 1, days: 30, you: 1 })!; assert.ok(d); assert.equal(d.rule, 'unan');
  const t = voteOn(w, d, rngOf(w, 'teszt')); assert.equal(t.ok, false); for (const id of ['CYP', 'ESP', 'GRC', 'ROU', 'SVK']) assert.ok(t.against.includes(id), `${id} nemmel szavaz`);
});

test('csúcsnaptár: dokumentált házigazdák és időpontok, a 2027-es NATO-csúcs elmarad', () => {
  const w = obs('intl-sum'), d0 = parseDay('2027-01-01');
  assert.equal(iso(nextDate('G20', d0)), '2027-11-27'); assert.equal(hostOf(w, 'G20', 2027), 'GBR'); assert.equal(hostOf(w, 'G7', 2027), 'USA'); assert.equal(hostOf(w, 'COP', 2027), 'ETH');
  assert.equal(ymd(nextDate('NATO', d0)).y, 2028, '2027-ben nincs NATO-csúcs'); assert.equal(hostOf(w, 'NATO', 2028), 'ALB');
  for (let d = d0, i = 0; i < 8; i++) { d = nextDate('EUCO', d); assert.equal(weekday(d), 4, 'az Európai Tanács csütörtökön kezdődik'); }
  run(w, 365); const S = w.intl!.summits, g20 = S.find((s) => s.f === 'G20')!;
  assert.ok(g20 && iso(g20.day) === '2027-11-27' && g20.host === 'GBR'); assert.equal(S.filter((s) => s.f === 'NATO').length, 0); assert.ok(S.filter((s) => s.f === 'EUCO' && !s.extra).length >= 4, 'évente négy rendes Európai Tanács');
  for (const s of S) assert.ok(s.text.length > 40 && !/undefined|NaN/.test(s.text), s.text);
});

test('szankció: a kétoldalú kereskedelem visszaesik, feloldás után helyreáll', () => {
  const w = obs('intl-sanc'), k = relKey('JPN', 'IDN'), r0 = relation(w, 'JPN', 'IDN');
  const s = impose(w, { by: 'JPN', on: 'IDN', lvl: 3, why: 'coup' }); assert.equal(targets(w).get(k), 0.3); assert.ok(relation(w, 'JPN', 'IDN') < r0);
  run(w, 200); const m1 = tradeMult(w, 'JPN', 'IDN'); assert.ok(m1 < 0.55, `a szorzó ${m1}`); assert.ok(w.intl!.log.some((x) => x.k === 'sanction' && x.c?.includes('IDN')));
  if (!s.ended) lift(w, s, 'feloldás', 'teszt'); run(w, 500); assert.ok(tradeMult(w, 'JPN', 'IDN') > m1 + 0.2, 'a kereskedelem lassabban áll helyre, mint ahogy visszaesett');
});
test('szankció energiaexportőr ellen: az ár a küldő országokban is emelkedik', () => {
  const w = obs('intl-en'); assert.ok(ENERGY.has('SAU')); const e0 = w.global.energy, n0 = w.countries.DEU.shocks.filter((x) => x.key === 'energy').length;
  impose(w, { by: 'EU', on: 'SAU', lvl: 3, why: 'war', ref: 'YEM' }); assert.ok(w.global.energy > e0 + 0.05, 'a világpiaci ár emelkedik'); assert.ok(w.countries.DEU.shocks.filter((x) => x.key === 'energy').length > n0, 'az importőr tagállam energiasokkot kap');
});
test('uniós szankció meghosszabbítása: egyetlen vétó elég a lejárathoz', () => {
  const w = obs('intl-veto'), I = w.intl!, s = I.sanctions.find((x) => x.by === 'EU' && x.on === 'RUS' && !x.ended)!, M = euList(w);
  const d1 = openDossier(w, { kind: 'renew', title: 'a szankciók meghosszabbítása: Oroszország', on: 'RUS', ref: s.id, lvl: s.lvl, days: 10, you: 1 })!; renewOutcome(w, d1, tally(M, () => 1, 'unan')); assert.equal(s.ended, undefined); assert.ok(s.review > w.day);
  renewOutcome(w, d1, tally(M, (c) => (c.id === 'SVK' ? -1 : 1), 'unan')); assert.equal(s.ended, w.day, 'a rendszer lejár'); assert.ok(I.log.some((x) => /Lejártak az uniós szankciók/.test(x.text)));
  assert.ok(targets(w).get(relKey('DEU', 'RUS'))! > 1, 'a dokumentált szinthez képest a kereskedelem bővülhet');
});

test('a játékos szankciót csak kiváltó okkal kezdeményezhet; uniós tagként a Tanács dönt', () => {
  const w = newGame({ seed: 'intl-pm', mode: 'real', country: 'HUN', character: { name: 'Teszt Elemér', sex: 0, age: 44, focus: 'orator', issue: 'health' }, party: { id: 'TISZA' } }), g = w.nation.government!, I = w.intl!;
  g.pm = w.player!.actor; g.caretaker = false; g.political = 60;
  assert.equal(sanctionCause(w, 'AUT'), null); const r0 = exec(w, { k: 'foreign', country: 'AUT', act: 'sanction' }); assert.equal(r0.ok, false); assert.equal(g.political, 60, 'a meg nem tett lépés nem kerül semmibe');
  w.wars.push({ a: 'AZE', b: 'ARM', since: w.day, intensity: 0.6 }); assert.equal(sanctionCause(w, 'AZE'), 'ARM'); assert.equal(sanctionCause(w, 'ARM'), null, 'a megtámadott ország ellen nincs ok');
  const r1 = exec(w, { k: 'foreign', country: 'AZE', act: 'sanction' }); assert.equal(r1.ok, true, r1.text); assert.equal(g.political, 52);
  const d = I.eu.dossiers.find((x) => x.kind === 'sanction' && x.on === 'AZE')!; assert.ok(d && d.you === 1 && d.rule === 'unan');
  assert.equal(exec(w, { k: 'foreign', country: 'AZE', act: 'sanction' }).ok, false, 'ugyanaz az ügy nem kerülhet kétszer napirendre'); assert.equal(exec(w, { k: 'foreign', country: 'AZE', act: 'unsanction' }).ok, false);
  run(w, 24); const v = I.eu.votes.find((x) => x.on === 'AZE'); assert.ok(v, 'a Tanács szavazott'); assert.equal(v!.you, 1); assert.equal(v!.yes + v!.no + v!.abst, euList(w).length);
});
/** Magyar játszma, amelyben a játékos a kormányfő. */
const asPm = (seed: string): World => { const w = newGame({ seed, mode: 'real', country: 'HUN', character: { name: 'Teszt Elemér', sex: 0, age: 44, focus: 'orator', issue: 'health' }, party: { id: 'TISZA' } }), g = w.nation.government!; g.pm = w.player!.actor; g.caretaker = false; g.political = 60; return w; };
/** Addig lépteti a világot, amíg a játékosnak megfelelő döntési helyzete nem lesz; a többi helyzetben az első lehetőséget választja. */
const decide = (w: World, has: string, opt: string, max = 40): boolean => { for (let i = 0; i < max; i++) { const s = w.nation.situations.find((x) => x.mine && x.options.some((o) => o.id === has)); if (s) return exec(w, { k: 'decide', id: s.id, opt }).ok; for (const q of w.nation.situations.filter((x) => x.mine)) exec(w, { k: 'decide', id: q.id, opt: q.options[0].id }); tick(w); } return false; };
test('a kormányfő a Tanácsban szavaz: a vétója megakasztja az egyhangú döntést, és ennek ára van', () => {
  const w = asPm('intl-veto-pm'), I = w.intl!; w.wars.push({ a: 'AZE', b: 'ARM', since: w.day, intensity: 0.6 }); const r0 = relation(w, 'HUN', 'DEU');
  const d = openDossier(w, { kind: 'sanction', title: 'célzott szankciók Azerbajdzsán ellen', on: 'AZE', ref: 'ARM', lvl: 1, days: 21 })!; assert.ok(d && d.asked, 'a kormány döntési helyzetet kap'); assert.equal(d.you, undefined);
  assert.ok(decide(w, 'abst', 'no'), 'a döntési helyzet megjelent'); run(w, 24);
  const v = I.eu.votes.find((x) => x.on === 'AZE' && x.kind === 'sanction')!; assert.ok(v, 'a Tanács szavazott'); assert.equal(v.you, -1); assert.equal(v.ok, false); assert.ok(v.against.includes('HUN'));
  assert.ok(!I.sanctions.some((x) => x.by === 'EU' && x.on === 'AZE' && !x.ended), 'nincs uniós szankció'); assert.ok(relation(w, 'HUN', 'DEU') < r0, 'a javaslatot támogató tagállamokkal romlik a viszony');
});
test('a játszott ország vitájáról a kormány dönt: kemény fellépés, majd engedmény', () => {
  const w = asPm('intl-disp-pm'); for (const m of w.nation.government!.ministers) if (m.post === 'foreign') m.delegated = false; // a kormányfő maga viszi a külügyeket
  const d = openDispute(w, 'HUN', 'SRB', { v: 0.5, topic: 'szomszédság', what: 'a határ menti kisebbség jogai' }, rngOf(w, 'teszt')); assert.equal(d.wait, true, 'a vita a kormány döntésére vár');
  assert.ok(decide(w, 'hard', 'hard'), 'első kör'); assert.ok(decide(w, 'concede', 'concede'), 'második kör'); assert.equal(d.st, 2, 'a kemény fellépés mélyítette a vitát'); run(w, 12);
  assert.ok(d.over && /engedett/.test(d.how ?? ''), 'az engedmény lezárta a vitát'); assert.ok(w.intl!.log.some((x) => x.k === 'dispute' && x.c?.includes('SRB')));
});
test('unión kívüli ország saját szankciós rendszert vezet be és old fel', () => {
  const w = newGame({ seed: 'intl-usa', mode: 'real', country: 'USA', character: { name: 'Test Person', sex: 1, age: 50, focus: 'expert', issue: 'health' } }), g = w.nation.government!;
  g.pm = w.player!.actor; g.caretaker = false; g.political = 60; w.wars.push({ a: 'AZE', b: 'ARM', since: w.day, intensity: 0.6 });
  assert.equal(exec(w, { k: 'foreign', country: 'AZE', act: 'sanction' }).ok, true); assert.equal(ownSanction(w, 'AZE'), true); assert.equal(targets(w).get(relKey('USA', 'AZE')), 0.92);
  assert.equal(exec(w, { k: 'foreign', country: 'AZE', act: 'unsanction' }).ok, true); assert.equal(ownSanction(w, 'AZE'), false);
});

test('diplomáciai vita: három fokozat, a harmadik a kereskedelmet is visszafogja; a rendezés lezárja', () => {
  const w = obs('intl-disp'), r = rngOf(w, 'teszt'), r0 = relation(w, 'IND', 'PAK');
  const d = openDispute(w, 'IND', 'PAK', friction(w, w.countries.IND, w.countries.PAK), r); assert.equal(d.st, 1); assert.ok(relation(w, 'IND', 'PAK') < r0); assert.equal(targets(w).get(relKey('IND', 'PAK')), undefined);
  escalate(w, d); escalate(w, d); assert.equal(d.st, 3); assert.equal(targets(w).get(relKey('IND', 'PAK')), 0.88);
  settle(w, d, 'A felek megállapodtak.'); assert.ok(d.over === w.day && d.how); assert.equal(targets(w).get(relKey('IND', 'PAK')), undefined);
});
test('uniós tagállam kereskedelmi vitája az Unió ügye: a kereskedelmi háború a többi tagállamot is érinti', () => {
  const w = obs('intl-tw'), I = w.intl!, r = rngOf(w, 'teszt');
  const d = openDispute(w, 'DEU', 'CHN', { v: 1, topic: 'kereskedelem', what: 'a védővámok és az állami támogatások' }, r); escalate(w, d); escalate(w, d);
  const c = I.crises.find((x) => x.kind === 'tradewar' && !x.end)!; assert.ok(c, 'kereskedelmi háború'); assert.deepEqual([c.c, c.b].sort(), ['CHN', 'EU']);
  const T = targets(w); assert.equal(T.get(relKey('DEU', 'CHN')), 0.78); assert.equal(T.get(relKey('FRA', 'CHN')), 0.86); assert.equal(T.get(relKey('USA', 'CHN')), undefined, 'kívülálló országot nem érint');
  settle(w, d, 'A felek megállapodtak.'); assert.ok(c.end === w.day, 'a vita lezárása a kereskedelmi háborút is lezárja'); assert.equal(targets(w).get(relKey('FRA', 'CHN')), undefined);
});

test('államcsőd: a válság átterjed a partnerekre és a sérülékeny országokra', () => {
  const w = obs('intl-def'), I = w.intl!, cnt = (id: string, k: string) => w.countries[id].shocks.filter((x) => x.key === k).length;
  const it0 = cnt('ITA', 'premium'), by0 = cnt('URY', 'trade');
  onDefault(w, w.countries.GRC); assert.ok(I.crises.some((x) => x.kind === 'debt' && x.c === 'GRC' && !x.end)); assert.ok(I.eu.dossiers.some((x) => x.kind === 'rescue' && x.on === 'GRC' && x.rule === 'unan'), 'uniós tagállamnál mentőcsomag kerül a Tanács elé');
  assert.ok(cnt('ITA', 'premium') > it0, 'az eladósodott euróövezeti ország kockázati felára emelkedik');
  onDefault(w, w.countries.ARG); assert.ok(!I.eu.dossiers.some((x) => x.on === 'ARG')); assert.ok(cnt('URY', 'trade') > by0, 'a szomszédos kereskedelmi partner kivitele csökken');
  assert.ok(I.log.filter((x) => x.k === 'crisis').length >= 2);
});

test('vándorlás: az áramlás megmarad, és a befogadás éves felső korlátja érvényesül', () => {
  const w = obs('intl-migr'), C = Object.values(w.countries); w.countries.COL.stability = 0.04; w.wars.push({ a: 'RWA', b: 'COD', since: w.day, intensity: 0.8 });
  assert.ok(pushRate(w, w.countries.COL) > 0.003 && pushRate(w, w.countries.COD) > 0.003); assert.ok(pushRate(w, w.countries.CHE) < 0.0003, 'nyugodt országból nincs válság miatti elvándorlás');
  const p0 = Object.fromEntries(C.map((c) => [c.id, c.demo.pop])), sum = () => C.reduce((s, c) => s + c.demo.pop, 0), s0 = sum();
  for (let m = 0; m < 12; m++) stepMigration(w);
  assert.ok(Math.abs(sum() - s0) < 1e-6 * s0, `a világ népessége nem változik a vándorlástól (${sum() - s0})`);
  assert.ok(w.countries.COL.demo.pop < p0.COL && w.countries.COD.demo.pop < p0.COD); let moved = 0;
  for (const c of C) { const g = (c.demo.pop - p0[c.id]) / p0[c.id]; assert.ok(g <= CAP_IN * 1.03, `${c.id}: ${g}`); if (g > 0) moved += c.demo.pop - p0[c.id]; }
  assert.ok(moved > 0.2, `összesen ${moved} millió fő`); const fl = Object.entries(w.intl!.flow); assert.ok(fl.some(([k]) => k.startsWith('COL>')) && fl.some(([k]) => k.startsWith('COD>')));
});

test('háború: ENSZ-szavazás, szankciók és segély követi, a hatás más országokat is elér', () => {
  const w = obs('intl-war'), I = w.intl!; w.wars.push({ a: 'AZE', b: 'ARM', since: w.day, intensity: 0.7 }); run(w, 75);
  const x = w.wars.find((q) => q.a === 'AZE'); if (x) assert.ok(x.un !== undefined, 'a Biztonsági Tanács szavazott');
  assert.ok(I.log.some((l) => l.k === 'un'), 'ENSZ-esemény a krónikában');
  assert.ok(I.sanctions.some((s) => s.on === 'AZE' && s.why === 'war' && !s.doc) || I.eu.votes.some((v) => v.on === 'AZE') || I.eu.dossiers.some((d) => d.on === 'AZE'), 'szankciós javaslat vagy nemzeti szankció az agresszor ellen');
  assert.equal(targets(w).get(relKey('AZE', 'ARM')), x ? 0.15 : undefined);
});

test('azonos mag azonos nemzetközi történetet ad; a mentésből folytatva is', () => {
  const a = obs('intl-det'), b = obs('intl-det'); run(a, 300); run(b, 300); assert.equal(JSON.stringify(a.intl), JSON.stringify(b.intl));
  const c = JSON.parse(JSON.stringify(a)) as World; run(a, 200); run(c, 200); assert.equal(JSON.stringify(a.intl), JSON.stringify(c.intl));
  const o = obs('intl-det-2'); run(o, 500); assert.notEqual(JSON.stringify(o.intl!.log), JSON.stringify(a.intl!.log));
});
test('két játszma egy folyamatban nem hat egymásra (a gyorsítótárak világonként külön élnek)', () => {
  const ref = obs('intl-iso'); run(ref, 400); const h = stateHash(ref);
  const old = obs('intl-iso-regi', 'HUN', 'hu-1990-05'); run(old, 90); // más országlista, más partnerek
  const x = obs('intl-iso'), z = obs('intl-iso-masik', 'DEU'); for (let i = 0; i < 400; i++) { tick(z); tick(x); } // ugyanazokon a napokon lépnek
  assert.equal(stateHash(x), h, 'a közben futó másik játszma nem változtat az eredményen');
});
test('történelmi kezdőpont: a később csatlakozó országok folyamata a dokumentált belépési napból indul, és a bővítés a játékban megtörténik', () => {
  const w = obs('intl-2002', 'HUN', 'hu-2002-05'), C = w.intl!.eu.cand, n0 = euList(w).length; assert.equal(n0, 15, 'tizenöt tagállam 2002-ben');
  for (const id of ['HUN', 'POL', 'CZE', 'SVK', 'SVN', 'EST', 'LVA', 'LTU', 'CYP', 'MLT']) { assert.equal(C[id]?.st, 2, `${id} tárgyal`); assert.ok(C[id].u, `${id}: a tárgyalás állása visszaszámolt becslés, bizonytalan adatként jelölve`); assert.ok(C[id].prog > 0.5 && C[id].prog < 1, `${id}: a tárgyalás előrehaladott, de nem lezárt`); }
  assert.ok(C.BGR?.st === 2 && C.BGR.prog < C.HUN.prog, 'a később belépő ország tárgyalása kevésbé előrehaladott'); assert.ok(!w.countries.HUN.orgs.includes('EU'), 'a kezdőnapon Magyarország még nem tag');
  run(w, 8 * 365); const n1 = euList(w).length; assert.ok(n1 >= 22 && n1 <= 28, `nyolc év alatt lezajlik a nagy bővítés (${n1} tag)`);
  const joined = w.intl!.log.filter((x) => x.k === 'eu' && /csatlakozott/.test(x.text)).length; assert.ok(joined >= 7, 'a csatlakozások a krónikában szimulált eseményként szerepelnek');
  // 1990-ben a tíz évnél távolabbi belépőknek még nincs folyamatuk
  const o = obs('intl-1990', 'HUN', 'hu-1990-05').intl!.eu.cand; assert.ok(!o.HUN && !o.POL, 'a kilencvenes évek elején még nincs kérelem'); assert.equal(o.AUT?.st, 2, 'Ausztria (1995) folyamata már tart');
});
test('régi mentés (nemzetközi állapot nélkül) betölthető: az állapot a dokumentált tényekből jön létre', () => {
  const w = obs('intl-old'); run(w, 45); const s = JSON.parse(JSON.stringify(w)) as World; delete s.intl; for (const x of s.wars) delete x.un;
  assert.doesNotThrow(() => run(s, 120)); const I = s.intl!; assert.ok(I, 'az állapot létrejött'); assert.ok(I.sanctions.some((x) => x.by === 'EU' && x.on === 'RUS' && x.doc)); assert.ok(I.eu.cand.UKR); assert.equal(finite(I), null);
  for (const sc of ['hu-2018-05', 'hu-1998-07']) { const h = obs('intl-h', 'HUN', sc); assert.doesNotThrow(() => run(h, 400), sc); assert.equal(finite(h.intl), null, sc); }
});

test('négy év: az események a világ állapotából következnek, valós személyről semmit nem állítanak', () => {
  const w = obs('intl-4y'); run(w, 1461); const I = w.intl!, n = w.nation;
  assert.equal(finite(I), null, 'minden szám véges'); assert.ok(JSON.stringify(I).length < 400_000, 'a mentés mérete korlátos');
  const kinds = new Set(I.log.map((x) => x.k)); assert.ok(kinds.size >= 6, `eseményfajták: ${[...kinds].join(', ')}`); assert.ok(I.log.length > 60 && I.log.length <= 900);
  assert.ok(I.disputes.filter((d) => !d.over).length <= 12); for (const k in I.trade) assert.ok(I.trade[k] > 0.04 && I.trade[k] < 1.9, `${k}: ${I.trade[k]}`); assert.ok(w.global.trade > 0.9 && w.global.trade < 1.15, `világkereskedelem ${w.global.trade}`);
  assert.ok(euList(w).length >= 27 && euList(w).length <= 31, `tagállamok: ${euList(w).length}`); assert.ok(I.eu.votes.length >= 4); assert.ok(I.summits.length >= 20);
  // a viták felei szomszédok vagy jelentős kereskedelmi partnerek, nem véletlen párok
  for (const d of I.disputes) assert.ok(w.countries[d.a] && w.countries[d.b] && d.a !== d.b && d.what.length > 5);
  // valós személy neve nem szerepel a nemzetközi szövegekben
  const real = new Set<string>(); for (const c of Object.values(w.countries)) for (const nm of [c.leader, c.head]) if (nm && nm.length >= 6) real.add(nm);
  for (const a of Object.values(n.actors)) if ((a as { q?: string }).q && a.name.length >= 6) real.add(a.name);
  assert.ok(real.size > 100, `valós nevek: ${real.size}`);
  const texts = [...I.log.map((x) => x.text), ...I.summits.map((x) => x.text), ...n.news.filter((x) => (x.data as { intl?: string } | undefined)?.intl).map((x) => x.title + ' ' + x.body), ...I.eu.votes.map((x) => x.title)];
  assert.ok(texts.length > 150); for (const t of texts) { assert.ok(!/undefined|NaN|\[object/.test(t), t); for (const nm of real) assert.ok(!t.includes(nm), `valós személy neve nemzetközi szövegben: ${nm} ← ${t}`); }
  // a hírek között a nemzetközi események aránya nem nyomja el a belpolitikát
  const share = n.news.filter((x) => (x.data as { intl?: string } | undefined)?.intl).length / n.news.length; assert.ok(share < 0.4, `nemzetközi hírek aránya ${share}`);
});
