/**
 * A rezsimdinamika három részének együttműködése (src/polity/regime.ts, contest.ts, court.ts; src/diplomacy/sanctions.ts; src/economy/*): amit az egyik mechanizmus állapotként ír, azt a másik olvassa.
 * A részek külön tesztjei: consolidation, openings, environment. Itt az átmenetek közös pontjai szerepelnek: megnyitás és hatalomkoncentráció, hatalomátvétel és választás, napló, közös régi mentés.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { Rng } from '../src/core/rng.ts';
import { stateHash } from '../src/core/hash.ts';
import { seedState } from '../src/core/rng.ts';
import { causeAlive, impose } from '../src/diplomacy/sanctions.ts';
import { D, I, NI, classify } from '../src/polity/dims.ts';
import { accepts, contest, ownLoss, yieldOf } from '../src/polity/contest.ts';
import { annul, coupKeep, govOf, leftOver, lightCoalition, logEv, noContest, onCoup, openUp, ownLevel, stepOnward, stepPolity, tilt, type Gov } from '../src/polity/regime.ts';
import { resumeHazard } from '../src/polity/court.ts';
import type { Country, World } from '../src/world/types.ts';

const first = newGame({ seed: 'együtt', mode: 'observer', country: 'HUN' }); for (let d = 0; d < 35; d++) tick(first);
const at = (id: string): { w: World; c: Country; P: NonNullable<Country['pol']> } => { const w = structuredClone(first), c = w.countries[id]; return { w, c, P: c.pol! }; };
/** futó hatalomkoncentráció a hivatalban lévő kormány alatt, a saját leépítés nyomaival */
const consolidating = (id: string): ReturnType<typeof at> => { const o = at(id), { w, c, P } = o; delete P.tr; delete P.sus; delete P.pre; delete P.junta;
  P.cg = { gn: c.govNo, a: 0, dir: -1, from: w.day - 300, until: w.day + 300, o: 1, p: 1, big: 1 }; P.cs = { gn: c.govNo, a: [0, 1] }; P.dl = { 0: w.day, 1: w.day }; P.dz = { gn: c.govNo, l: new Array<number>(NI).fill(0.08) }; return o; };
const last = (c: Country, k: string) => [...c.pol!.log].reverse().find((e) => e.k === k);

test('megnyitás: lezárja a hatalomkoncentráció szakaszát és felszabadítja a leépített területeket; a korlátozott megnyitásnál a hivatalban maradó vezetés előnye megmarad', () => {
  for (const kind of ['revolt', 'restore', 'opening', 'pact', 'pressed'] as const) { const { w, c, P } = consolidating('TUR'); P.regime = 4; openUp(w, c, new Rng('m'), kind, ['próba 1']);
    assert.ok(!P.cg && !P.cm && !P.dl, kind); if (kind === 'pressed') { assert.ok(P.dz && P.cs, 'a vezetés ugyanaz: a saját leépítése megmarad'); assert.ok(tilt(c) > 1); } else { assert.ok(!P.dz && !P.cs, kind); assert.equal(tilt(c), 1, kind); } }
});

test('átmenet: az alapító választásig a kormánypárt nem indít hatalomféltő átalakítást; ugyanabban az állapotban átmenet nélkül igen', () => {
  const run = (open: boolean): number => { let n = 0; for (let s = 0; s < 30; s++) { const { w, c, P } = at('TUR'); w.rng.contest = seedState('átmenet/' + s); c.govNo = 3; delete P.tr; const old = [...c.parties].sort((a, b) => b.seats - a.seats)[0];
    for (const p of c.parties) { p.inGov = p === old; p.support = p === old ? 0.3 : p.support * 0.6; if (p.ideo) { p.ideo.v[D.dem] = 0.3; p.ideo.v[D.law] = 0.3; } } P.log = [];
    for (let m = 0; m < 9; m++) { w.day += 30; if (open) P.tr = { k: 'opening', until: w.day + 400 }; c.nextElection = w.day + 900; c.govSince = w.day - 200; for (let k = 0; k < NI; k++) if (k !== I.corr) P.i[k] = 0.6; stepPolity(w); } if (P.log.some((e) => e.k === 'drive-' && e.why.some((x) => /beéri/.test(x)))) n++; } return n; };
  const with_ = run(true), without = run(false); assert.equal(with_, 0); assert.ok(without >= 5, `átmenet nélkül: ${without}/30`);
});

test('a megnyitás folytatódása leáll, ha a kormány maga kezd leépítésbe', () => {
  const g: Gov = { dem: 0.9, law: 0.9, pop: 0.3, share: 0.6, tenure: 1, names: 'próba', party: true };
  const a = consolidating('TUR'); a.P.on = a.w.day - 200; const i = [...a.P.i]; stepOnward(a.w, a.c, g); assert.deepEqual(a.P.i, i); assert.equal(a.P.on, undefined);
  const b = at('TUR'); delete b.P.cg; delete b.P.tr; b.P.on = b.w.day - 200; for (let k = 0; k < NI; k++) b.P.i[k] = 0.4; stepOnward(b.w, b.c, g); assert.ok(b.P.i[I.press] > 0.4 && b.P.on !== undefined);
});

test('hatalomátvétel erősebb intézmények mellett: korlátozott keretek maradnak, de választott kormány csak a hatalom átadása után lehet; a szankció oka addig fennáll', () => {
  const { w, c, P } = consolidating('GHA'), i = [...P.i], s = impose(w, { by: 'USA', on: c.id, lvl: 1, why: 'coup' }); w.day += 1; onCoup(w, c, ['próba: 1']);
  assert.ok(!P.cg && classify(P.i) === 3 && Math.abs(P.i[I.elect] - coupKeep(i) * i[I.elect]) < 1e-9); P.regime = 3; assert.ok(noContest(c)); assert.ok(causeAlive(w, s));
  // a naptár szerinti szavazás nem ad kormányt, nem szünteti meg a felfüggesztést és a szankció okát sem
  c.nextElection = w.day + 1; const d0 = w.day; while (c.lastElection <= d0) tick(w); assert.ok(P.junta !== undefined && P.sus && !c.parties.some((p) => p.inGov)); assert.ok(causeAlive(w, s));
  // versengő autoriter keretek között is van út a hatalom átadásához
  P.regime = 3; w.day += 200; assert.ok(resumeHazard(w, c, P.rc!) > 0); openUp(w, c, new Rng('v'), 'restore', ['próba 1']); assert.ok(!P.junta && !P.sus && !noContest(c)); assert.ok(!causeAlive(w, s)); assert.match(last(c, 'restore')!.t, /katonai vezetés átadja/);
});

test('megsemmisített választás demokráciában: csak saját leépítés után, felfüggeszti a rendet, és a saját leépítéshez számít', () => {
  const g: Gov = { dem: 0.12, law: 0.12, pop: 0.6, share: 0.6, tenure: 5, names: 'próba', party: true }; let hit = 0, none = 0;
  for (let s = 0; s < 24; s++) { for (const own of [true, false]) { const { w, c, P } = consolidating('TUR'); w.rng.annul = seedState('annul/' + s); P.regime = 1; P.mob = 0; c.stability = 0.7; for (let k = 0; k < NI; k++) P.i[k] = 0.4; if (!own) delete P.dz; const l0 = own ? ownLoss(P, c.govNo) : 0;
    if (annul(w, c, g)) { if (own) { hit++; assert.equal(P.sus!.k, 'annul'); assert.equal(P.pre![I.elect], 0.4); assert.ok(ownLoss(P, c.govNo) > l0 + 0.05); assert.ok(govOf(w, c).party); } else none++; } } }
  assert.ok(hit >= 3, `${hit}/24`); assert.equal(none, 0, 'aki nem bontott le semmit, annak nincs mire támaszkodnia');
});

test('a kezdőnapi kormány azzal a renddel él együtt, amely alatta kialakult; a játszma során hivatalba lépőnek a saját mércéje számít', () => {
  assert.equal(ownLevel(0.24, 0.6, false, 0), 0.24); assert.equal(ownLevel(0.24, 0.6, true, 0), 0.6); assert.equal(ownLevel(0.24, 0.6, true, 1), 0.24, 'dokumentált leépítés közben a kezdőnapi szint nem nyugvópont');
  assert.ok(ownLevel(0.24, 0.6, true, 0.5) > 0.24 && ownLevel(0.24, 0.6, true, 0.5) < 0.6); assert.equal(ownLevel(0.7, 0.6, true, 0), 0.7);
  const y = yieldOf(0.15, 0, 0).own, a = accepts(0.6, 0.15, y), b = accepts(0.24, 0.15, y); assert.ok(a > b); assert.ok(leftOver(0.6, 0.15, y, 0.6) < leftOver(0.6, 0.15, y));
});

test('a reform oda terjed tovább, ahol van mit javítani: magas szintnél a kiterjedés aránya kicsi, nagy elmaradásnál teljes', () => {
  const ratio = (lvl: number): number => { const { w, c, P } = at('GBR'); for (let k = 0; k < NI; k++) P.i[k] = lvl; delete P.cs; delete P.cb; P.cg = { gn: c.govNo, a: 0, dir: 1, from: w.day, until: w.day + 400, o: 2 };
    const r = contest(w, c, { base: new Array<number>(NI).fill(0), names: 'próba', share: 0.63, power: 0.6, resist: 0.5, commit: 0.9, eu: 0, tgt: new Array<number>(NI).fill(0.95) }, () => undefined); return r.reach[I.press] / r.extra[I.courts]; };
  const low = ratio(0.5), mid = ratio(0.8), high = ratio(0.9); assert.ok(low > 0.3 && mid < 0.7 * low && high < 0.25 * low && high > 0, `${low} ${mid} ${high}`);
});

test('napló: a gazdasági és bizalmi bejegyzések nem szorítják ki az átalakításokat, és azok sem egymást', () => {
  const { w, c, P } = at('NGA'); P.log = []; const ev = (k: string): void => { w.day++; logEv(w, c, { k, t: k, why: ['1'], fx: ['1'] }, 0.1); };
  ev('drive-'); ev('consol'); for (let i = 0; i < 12; i++) ev(i % 2 ? 'recess' : 'trustdn'); assert.ok(last(c, 'drive-') && last(c, 'consol')); assert.equal(P.log.filter((e) => e.k === 'recess' || e.k === 'trustdn').length, 3);
  for (let i = 0; i < 20; i++) ev('stall'); assert.equal(P.log.filter((e) => e.k === 'stall').length, 10); assert.equal(P.log.filter((e) => e.k === 'recess' || e.k === 'trustdn').length, 3);
});

test('elnöki rendszer: a győztes elnök pártja a hozzá közel álló kisebb pártokkal keres többséget; vállalható partner nélkül kisebbségben kormányoz; a nála nagyobb párt nem partnere', () => {
  const { c } = at('GHA'), base = c.parties.find((p) => p.ideo)!, mk = (id: string, seats: number, far: boolean): Country['parties'][number] => { const q = structuredClone(base); q.id = id; q.name = q.short = id; q.seats = seats; q.inGov = false; if (far) { q.ideo!.v[D.econ] = q.ideo!.v[D.econ] > 0.5 ? 0.02 : 0.98; q.ideo!.v[D.soc] = q.ideo!.v[D.soc] > 0.5 ? 0.02 : 0.98; q.ideo!.v[D.nat] = q.ideo!.v[D.nat] > 0.5 ? 0.02 : 0.98; q.ideo!.v[D.dem] = q.ideo!.v[D.dem] > 0.5 ? 0.05 : 0.95; } return q; };
  const form = (rest: [string, number, boolean][]): string[] => { const P0 = mk('ELN', 35, false); c.parties = [P0, ...rest.map(([id, n, far]) => mk(id, n, far))]; return [...lightCoalition(c, [...c.parties].sort((a, b) => b.seats - a.seats), 100, false, P0)].sort(); };
  assert.deepEqual(form([['X', 30, true], ['Y', 17, true], ['A', 10, false], ['B', 8, false]]), ['A', 'B', 'ELN'], '35 + 10 + 8 a 100-ból, a nagyobb, de távoli pártok nélkül');
  assert.deepEqual(form([['X', 33, true], ['Y', 32, true]]), ['ELN'], 'távoli pártokkal nem köt szövetséget'); assert.deepEqual(form([['NAGY', 45, false], ['X', 20, true]]), ['ELN'], 'a nagyobb párt az ellenzék vezető ereje');
});

test('közös régi mentés: az összes új mező nélkül is folytatható; a futás közben mentett világ azonos módon folytatódik', () => {
  const w = structuredClone(first); for (let d = 0; d < 1300; d++) tick(w); const old = JSON.parse(JSON.stringify(w)) as World, same = JSON.parse(JSON.stringify(w)) as World;
  delete old.demo3; delete old.sus0; delete old.inc; for (const s of ['seize', 'resume', 'pressed', 'recession']) delete (old.rng as Record<string, unknown>)[s];
  for (const c of Object.values(old.countries)) { delete c.rec; delete c.gt; delete c.lastContest; const P = c.pol; if (!P) continue; delete P.dl; delete P.dz; delete P.sus; delete P.on; delete P.gl; if (P.tr) delete P.tr.low; if (P.cg) { delete P.cg.p; delete P.cg.big; } if (P.rc) delete P.rc.hot; }
  for (let d = 0; d < 300; d++) { tick(old); tick(w); tick(same); } assert.equal(stateHash(w), stateHash(same)); for (const c of Object.values(old.countries)) if (c.pol) assert.ok(c.pol.i.every((x) => x >= 0 && x <= 1), c.id);
});
