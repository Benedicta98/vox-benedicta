import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { rngOf } from '../src/game/context.ts';
import { tick } from '../src/game/tick.ts';
import { iso, parseDay } from '../src/core/calendar.ts';
import { refreshSupport, stepSociety, twoCamps } from '../src/society/model.ts';
import { castVotes, secondOrder } from '../src/politics/election.ts';
import { byElection } from '../src/politics/life.ts';
import { LEAD_PARTY_SINCE } from '../src/world/known.ts';
import type { PartyId, World } from '../src/world/types.ts';

// Mechanizmustesztek: nem egy-egy mag pályáját rögzítik, hanem azt, hogy a választói modell szabályai mindenütt ugyanúgy hatnak.
const game = (country: string, seed = 'elszamoltatas'): World => newGame({ seed, mode: 'observer', country });
const cache: Record<string, World> = {}; const base = (country: string): World => structuredClone((cache[country] ??= game(country)));
/** Csak a társadalmi modell lép, a csoportok elégedettsége minden héten a megadott értéken áll (a gazdaság és az események hatása nélkül). */
function society(w: World, weeks: number, sat: number): World { const r = rngOf(w, 'society'); for (let i = 0; i < weeks; i++) { for (const g of w.nation.groups) g.sat = sat; stepSociety(w, r); } return w; }
const meanBase = (w: World, p: PartyId): number => { let m = 0, e = 0; for (const x of w.nation.cons) { const b = x.base[p]; if (b !== undefined && b > -9) { m += b * x.electors; e += x.electors; } } return m / e; };
const lead = (w: World): PartyId => w.nation.government!.parties[0];

test('elszámoltatás: a tartós elégedetlenség a tömör kétpárti rendszerben is megbünteti az elnök pártját, az elégedettség megjutalmazza', () => {
  const calm = society(base('USA'), 104, 50), bad = society(base('USA'), 104, 32), good = society(base('USA'), 104, 64), p = lead(calm);
  assert.equal(calm.nation.effect.loose, 0.2, 'az Egyesült Államok a legerősebb pártkötődésű kezdőpont');
  const loss = bad.nation.support[p] - calm.nation.support[p], gain = good.nation.support[p] - calm.nation.support[p];
  // ugyanazzal a zajjal futó párhuzamos világok: a különbség tisztán a kormány megítéléséből jön
  assert.ok(loss < -0.06, `két év mély elégedetlenség legalább hat pontot visz: ${(100 * loss).toFixed(1)}`);
  assert.ok(gain > 0.03, `két év elégedettség legalább három pontot hoz: ${(100 * gain).toFixed(1)}`);
});
test('elszámoltatás: a büntetés nagyságrendje nem függ a pártrendszer tömörségétől (Egyesült Államok, Japán, Magyarország)', () => {
  const drop = (c: string): number => { const calm = society(base(c), 78, 50), bad = society(base(c), 78, 34), ids = calm.nation.government!.parties; return ids.reduce((a, p) => a + bad.nation.support[p] - calm.nation.support[p], 0); };
  const usa = drop('USA'), jpn = drop('JPN'), hun = drop('HUN');
  for (const [c, d] of [['USA', usa], ['JPN', jpn], ['HUN', hun]] as const) assert.ok(d < -0.04, `${c}: a kormányoldal veszít (${(100 * d).toFixed(1)} pont)`);
  assert.ok(usa < 0.5 * hun && jpn < 0.5 * hun, `a tömör rendszerben a hatás legalább fele a lazáénak: USA ${(100 * usa).toFixed(1)}, JPN ${(100 * jpn).toFixed(1)}, HUN ${(100 * hun).toFixed(1)}`);
});

test('másodrendű választás: csak elnöki rendszerben, az elnökválasztástól külön tartott törvényhozási választáson hat, és a kormány megítélésétől függ', () => {
  const w = base('USA'), n = w.nation; assert.ok(n.president.until - w.day >= 270);
  const at = (a: number): number => { n.approval = a; return secondOrder(w)!.shift; };
  assert.equal(secondOrder(w)!.party, lead(w)); assert.ok(secondOrder(w)!.why.length > 20);
  assert.ok(at(30) < at(45) && at(45) < at(55) && at(55) <= at(70), 'népszerűtlenebb elnök pártja többet veszít');
  assert.ok(at(45) < -0.1 && at(20) >= -0.28 && at(90) <= 0.05 && at(62) > 0, 'korlátos; a népszerű elnök pártját nem sújtja');
  n.president.until = w.day + 75; assert.equal(secondOrder(w), null, 'elnökválasztással egy napon nem másodrendű');
  for (const c of ['HUN', 'JPN', 'DEU']) assert.equal(secondOrder(base(c)), null, `${c}: a parlamenti választás a kormányról dönt`);
});
test('másodrendű választás: ugyanazon a napon az elnök pártja a félidős szavazáson kevesebbet kap, a többi párt nem veszít', () => {
  const a = base('USA'), b = base('USA'); a.nation.approval = b.nation.approval = 42; const so = secondOrder(a)!, p = so.party;
  const mid = castVotes(a, rngOf(a, 'election'), { party: { [p]: so.shift } }), on = castVotes(b, rngOf(b, 'election'));
  const sh = (c: typeof mid, q: PartyId): number => c.list[q] / c.valid, d = sh(mid, p) - sh(on, p);
  assert.ok(d < -0.02 && d > -0.12, `az elnök pártja ${(100 * d).toFixed(1)} ponttal gyengébb`);
  for (const q of Object.keys(on.list)) if (q !== p) assert.ok(sh(mid, q) >= sh(on, q) - 1e-9);
  assert.deepEqual(a.nation.support, b.nation.support, 'a szavazási eltolás a támogatottságot magát nem változtatja meg');
});
test('másodrendű választás: a játékban az elnökválasztás évében nincs, a félidőben van, és az oka a választás adataiban és a hírben is szerepel', () => {
  const w = game('USA', 'felido'), n = w.nation; while (iso(w.day) < '2030-11-15') tick(w);
  const E = n.elections.filter((e) => e.kind === 'parliament' && e.simulated); assert.deepEqual(E.map((e) => iso(e.day).slice(0, 4)), ['2028', '2030']);
  assert.equal(E[0].second, undefined); const s = E[1].second!; assert.ok(s && s.why.length > 20 && s.shift >= -0.28 && s.shift <= 0.05);
  const pres = n.elections.filter((e) => e.kind === 'president').at(-1)!, top = Object.entries(pres.seats).sort((x, y) => y[1] - x[1])[0][0]; assert.equal(s.party, top, 'az eltolás a hivatalban lévő elnök pártjára hat');
  const item = n.news.find((x) => x.day === E[1].day && x.title.startsWith('Félidős választás')); assert.ok(item && item.body.includes(s.why), 'a hír megnevezi az okot');
});

test('két nagy tábor: a szabály súlya az Egyesült Államokban teljes, domináns párt és sokpárti rendszer mellett nulla', () => {
  const usa = twoCamps(base('USA').nation), jpn = twoCamps(base('JPN').nation), hun = twoCamps(base('HUN').nation), can = twoCamps(base('CAN').nation);
  assert.ok(usa.w > 0.999 && usa.w <= 1); assert.equal(usa.ids.length, 2); assert.ok(Math.abs(usa.mid - 0.5) < 0.01);
  assert.equal(jpn.w, 0, 'Japánban a második szervezett párt a kezdőnapon nem tábor'); assert.equal(hun.w, 0, 'laza pártkötődés mellett nem hat');
  assert.ok(can.w > 0.2 && can.w < 0.8, `Kanada a kettő között van: ${can.w.toFixed(2)}`);
});
test('nincs rögzített célarány: a meggyengült domináns párt körzeti alapja ugyanúgy mozog, mint a meg nem gyengülté', () => {
  // két párhuzamos világ ugyanazzal a zajjal; az egyikben a vezető párt 14 ponttal gyengébb. Ha bármi rögzített arány felé húzná, a két alap eltérően mozogna.
  const make = (cut: number): World => { const w = base('JPN'), n = w.nation, p = lead(w); for (const x of n.cons) if (x.base[p] !== undefined) x.base[p] -= cut; refreshSupport(w); n.effect.leadSince = w.day; return w; };
  const weak = make(0.6), ctl = make(0), p = lead(weak), s0 = weak.nation.support[p]; assert.ok(s0 > 0.27 && s0 < 0.42 && ctl.nation.support[p] > 0.47, `a párt 47% alá esett: ${(100 * s0).toFixed(1)}`);
  const b0 = meanBase(weak, p), c0 = meanBase(ctl, p); society(weak, 156, 50); society(ctl, 156, 50); const d = (meanBase(weak, p) - b0) - (meanBase(ctl, p) - c0);
  assert.ok(Math.abs(d) < 0.04, `három év alatt a két alap elmozdulása legfeljebb négy századdal tér el: ${d.toFixed(3)}`);
});
test('megszokás: a tartósan jobban megítélt párt beágyazottsága nő, a többieké csökken; rögzített küszöb nélkül, a kötődés arányában', () => {
  const make = (extra: number): World => { const w = base('HUN'), n = w.nation, p = lead(w); for (const g of n.groups) g.aff[p] = (g.aff[p] ?? 0) + extra; refreshSupport(w); return w; };
  // A többlet 0,3 és 0,6: ebben a sávban a vezető párt nem válik egyeduralkodóvá (63, illetve 69%). Ennél nagyobb többletnél (1,2: 80%) a beépülés lassul, mert a mérce a
  // támogatottsággal súlyozott átlag, amelyet ekkor már szinte egyedül ez a párt ad (mért beépülés 0,3 / 0,6 / 1,2 többletre: 0,014 / 0,025 / 0,040).
  const ctl = make(0), one = make(0.3), two = make(0.6), p = lead(ctl), q = ctl.nation.parties.filter((x) => x.active && x.id !== p && x.id !== 'EGYEB' && x.id !== 'NEMZ').sort((a, b) => ctl.nation.support[b.id] - ctl.nation.support[a.id])[0].id;
  for (const w of [ctl, one, two]) society(w, 104, 50);
  const up1 = meanBase(one, p) - meanBase(ctl, p), up2 = meanBase(two, p) - meanBase(ctl, p), down = meanBase(two, q) - meanBase(ctl, q);
  assert.ok(up1 > 0.008 && up2 > 1.6 * up1, `a nagyobb tartós előnyből több épül be: ${up1.toFixed(3)}, ${up2.toFixed(3)}`);
  assert.ok(down < -0.008, `a vetélytárs alapja ugyanettől kopik: ${down.toFixed(3)}`);
});
test('két nagy tábor: az Egyesült Államokban a nagyobb tábor előnye olvad, a kisebbé nő, és amit az egyik veszít, a másik kapja', () => {
  // két párhuzamos világ ugyanazzal a zajjal: az egyikben a szabály hat, a másikban (laza pártkötődés) nem; a különbség maga a szabály
  const make = (loose?: number): World => { const w = base('USA'), n = w.nation, [a, b] = twoCamps(n).ids; if (loose) n.effect.loose = loose; for (const x of n.cons) { x.base[a] += 0.4; x.base[b] -= 0.4; } refreshSupport(w); return w; };
  const w = make(), ctl = make(1), [a, b] = twoCamps(w.nation).ids; assert.ok(w.nation.support[a] - w.nation.support[b] > 0.3); assert.equal(twoCamps(ctl.nation).w, 0);
  society(w, 104, 50); society(ctl, 104, 50); const da = meanBase(w, a) - meanBase(ctl, a), db = meanBase(w, b) - meanBase(ctl, b);
  assert.ok(da < -0.08 && db > 0.08, `a nagyobb tábor alapja csökken (${da.toFixed(3)}), a kisebbé nő (${db.toFixed(3)})`);
  // a megszokás a két világban eltérően hat (más a pártkötődés), ezért a kioltás nem pontos; a szabály maga nullaösszegű
  assert.ok(Math.abs(da + db) < 0.35 * Math.min(-da, db), `a két elmozdulás nagyrészt kioltja egymást: ${da.toFixed(3)} + ${db.toFixed(3)}`);
});
test('időközi választás: a megtartott körzet nem ad országos lendületet, az elhódított igen', () => {
  const aff = (w: World, p: PartyId): number => w.nation.groups.reduce((s, g) => s + (g.aff[p] ?? 0) * g.size, 0) / w.nation.groups.reduce((s, g) => s + g.size, 0);
  const run = (flip: boolean): { won: boolean; d: number } => {
    const w = base('JPN'), n = w.nation, p = lead(w), i = n.mps.findIndex((m) => m.party === p && m.cid), m = n.mps[i], cc = n.cons.find((x) => x.id === m.cid)!;
    const other = n.parties.find((q) => q.active && q.id !== p && q.id !== 'EGYEB' && q.id !== 'NEMZ')!.id;
    cc.base[p] = (cc.base[p] ?? 0) + (flip ? -8 : 8); const target = flip ? other : p; if (flip) cc.base[other] = (cc.base[other] ?? 0) + 8;
    m.vacant = true; const before = aff(w, target); byElection(w, { cid: m.cid!, party: p, name: m.name, day: w.day, due: w.day, why: 'próba' });
    return { won: n.byel!.at(-1)!.winner === target, d: aff(w, target) - before };
  };
  const hold = run(false), gain = run(true); assert.ok(hold.won && gain.won);
  assert.equal(hold.d, 0); assert.ok(Math.abs(gain.d - 0.02) < 1e-9);
});

test('a kormányzás kopása a dokumentált hatalmi időből számol: Japánban 2012 végétől, nem a legutóbbi választástól', () => {
  for (const [c, [short, day]] of Object.entries(LEAD_PARTY_SINCE)) { assert.match(day, /^\d{4}-\d\d-\d\d$/); assert.ok(day < '2027-01-01' && short.length > 1, c); }
  for (const c of ['JPN', 'CAN', 'ESP', 'AUS']) { const w = base(c), n = w.nation, [short, day] = LEAD_PARTY_SINCE[c]; assert.equal(n.parties.find((p) => p.id === lead(w))!.short, short); assert.equal(n.effect.leadSince, parseDay(day), c); assert.ok(n.government!.since > parseDay(day)); }
  for (const c of ['USA', 'HUN', 'DEU']) assert.equal(base(c).nation.effect.leadSince, undefined, `${c}: nincs korábbi dokumentált kezdet, az első lépés a kabinet beiktatását veszi`);
  // a hosszú hatalmi idő a társadalmi modellben is látszik: ugyanabban a világban a frissen hatalomra került pártot kevésbé koptatja a kormányzás
  const old = society(base('JPN'), 104, 50), fresh = base('JPN'); fresh.nation.effect.leadSince = fresh.nation.government!.since; society(fresh, 104, 50); const p = lead(old);
  assert.ok(old.nation.support[p] < fresh.nation.support[p] - 0.02, `tizennégy év kormányzás után a párt gyengébb: ${(100 * (old.nation.support[p] - fresh.nation.support[p])).toFixed(1)} pont`);
});
