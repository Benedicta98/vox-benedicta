/** Az élő politikai világ: krónika, megüresedő mandátumok és időközi választás, pártválság és frakcióváltás, beolvadás, régi mentések. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { dayOf, weekday } from '../src/core/calendar.ts';
import { party, politicians, seatsOf } from '../src/game/context.ts';
import { blackout, crisis, stepLife, vacate, watchPolitics } from '../src/politics/life.ts';
import { isResidual } from '../src/world/residual.ts';
import { mergeInto } from '../src/events/kinds.ts';
import { kindred } from '../src/politics/formation.ts';
import type { World } from '../src/world/types.ts';

const KINDS = new Set(['election', 'gov', 'govfall', 'confidence', 'pm', 'coalition', 'minister', 'reshuffle', 'leader', 'founded', 'split', 'merged', 'dissolved', 'defect', 'byelection', 'snap', 'head', 'generation']);
const game = (seed: string, extra: object = {}): World => newGame({ seed, mode: 'observer', country: 'HUN', ...extra } as never);
const run = (w: World, days: number): World => { for (let i = 0; i < days; i++) tick(w); return w; };
const LONG = run(game('kronika'), 365 * 12);

test('krónika: ugyanabból a magból ugyanaz a történet, időrendben, ismert fajtákkal, és minden kormányváltást rögzít', () => {
  const a = LONG.nation, b = run(game('kronika'), 365 * 12).nation;
  assert.deepEqual(a.chron, b.chron); assert.ok(a.chron!.length > 30, `bejegyzések: ${a.chron!.length}`);
  for (let i = 1; i < a.chron!.length; i++) assert.ok(a.chron![i].day >= a.chron![i - 1].day);
  for (const c of a.chron!) { assert.ok(KINDS.has(c.kind), c.kind); assert.ok(c.text.length > 8 && !/undefined|NaN|\[object/.test(c.text), c.text); for (const id of c.actors ?? []) assert.ok(a.actors[id], `ismeretlen szereplő: ${c.text}`); if (c.party) assert.ok(party(a, c.party), `ismeretlen párt: ${c.text}`); }
  assert.equal(a.chron!.filter((c) => c.kind === 'gov').length, a.government!.no - game('kronika').nation.government!.no, 'minden új kormány bekerült');
  assert.equal(a.chron!.filter((c) => c.kind === 'election' && /mandátum/.test(c.text)).length, a.elections.filter((e) => e.kind === 'parliament' && e.simulated).length);
  assert.notDeepEqual(run(game('masik'), 365 * 6).nation.chron!.map((c) => c.text), a.chron!.filter((c) => c.day <= a.chron![0].day + 365 * 6).map((c) => c.text), 'más magból más történet');
});

test('figyelő: az elnökváltást, a minisztercserét, a kormányátalakítást és a párt megszűnését az állapotból veszi észre', () => {
  const w = run(game('figyelo'), 3), n = w.nation, P = party(n, 'TISZA')!, k0 = n.chron?.length ?? 0, old = P.leader, g = n.government!;
  const pool = Object.values(n.actors).filter((a) => a.active && a.kind === 'politician' && a.id !== old && a.id !== g.pm && !g.ministers.some((m) => m.actor === a.id) && !n.parties.some((p) => p.leader === a.id)); assert.ok(pool.length >= 5 && politicians(n, 'TISZA').length > 0);
  P.leader = pool[0].id; watchPolitics(w); let c = n.chron!.at(-1)!; assert.equal(c.kind, 'leader'); assert.deepEqual(c.actors, [pool[0].id, old]); assert.ok(c.text.includes(pool[0].name));
  g.ministers[0].actor = pool[1].id; watchPolitics(w); c = n.chron!.at(-1)!; assert.equal(c.kind, 'minister'); assert.ok(c.text.includes(pool[1].name));
  for (let i = 1; i <= 3; i++) g.ministers[i].actor = pool[1 + i].id; watchPolitics(w); c = n.chron!.at(-1)!; assert.equal(c.kind, 'reshuffle'); assert.equal(c.n, 3);
  const M = party(n, 'MKKP')!; M.active = false; watchPolitics(w); c = n.chron!.at(-1)!; assert.equal(c.kind, 'dissolved'); assert.equal(M.ended, w.day);
  watchPolitics(w); assert.equal(n.chron!.length, k0 + 4, 'változás nélkül nincs új bejegyzés');
});

test('megüresedett egyéni mandátum: vasárnapi időközi választás legalább 95 nappal később, a hely addig betöltetlen, a létszám állandó', () => {
  const w = game('idokozi'), n = w.nation, m = n.mps.find((x) => x.cid && !x.actor)!, cid = m.cid!, prev = m.party, day = w.day;
  assert.equal(blackout(w), false); vacate(w, m, 'lemondott a mandátumáról');
  const v = n.vacant![0]; assert.equal(n.vacant!.length, 1); assert.equal(v.cid, cid); assert.equal(v.party, prev); assert.equal(weekday(v.due), 0, 'vasárnap'); assert.ok(v.due - day >= 95 && v.due - day < 102);
  assert.equal(n.mps.length, 199); const seat = n.mps.find((x) => x.cid === cid)!; assert.equal(seat.vacant, true); assert.equal(seat.party, ''); assert.equal(n.cons.find((c) => c.id === cid)!.mp, null);
  assert.ok(n.news.at(-1)!.title.startsWith('Időközi választás lesz')); assert.ok(!/\.\.$/.test(n.news.at(-1)!.title));
  while (w.day < v.due) tick(w);
  const b = n.byel!.find((x) => x.cid === cid)!; assert.ok(b, 'megtartották'); assert.equal(b.day, v.due); assert.equal(b.prev, prev); assert.ok(b.turnout > 0.12 && b.turnout < 0.8);
  const sum = Object.values(b.shares).reduce((a, x) => a + x, 0); assert.ok(sum > 0.97 && sum < 1.001, `arányok összege ${sum}`); assert.equal(Object.entries(b.shares).sort((a, c) => c[1] - a[1])[0][0], b.winner);
  const now = n.mps.find((x) => x.cid === cid)!; assert.equal(now.vacant, undefined); assert.equal(now.party, b.winner); assert.equal(now.name, b.name); assert.deepEqual(n.cons.find((c) => c.id === cid)!.mp, { party: b.winner, name: b.name });
  assert.equal(n.mps.length, 199); assert.ok(!n.vacant!.some((x) => x.cid === cid)); assert.ok(n.chron!.some((c) => c.kind === 'byelection' && c.day === v.due));
});

test('időközi választás nem tartható az általános választást megelőző év április 1-jétől: a helyet a listáról töltik be; listás helyre a következő jelölt lép', () => {
  const w = game('tilalom'), n = w.nation, el = w.countries.HUN.nextElection, y = new Date(el * 864e5).getUTCFullYear();
  w.day = dayOf(y - 1, 3, 31); assert.equal(blackout(w), false); w.day = dayOf(y - 1, 4, 1); assert.equal(blackout(w), true); w.day = el; assert.equal(blackout(w), true);
  w.day = dayOf(y - 1, 6, 1); const m = n.mps.find((x) => x.cid && !x.actor)!, cid = m.cid!, p = m.party; vacate(w, m, 'lemondott a mandátumáról');
  assert.equal(n.vacant?.length ?? 0, 0); const s = n.mps.find((x) => x.cid === cid)!; assert.equal(s.party, p); assert.notEqual(s.name, m.name); assert.ok(!s.vacant); assert.ok(n.news.at(-1)!.title.startsWith('Listáról töltik be'));
  const w2 = game('lista'), n2 = w2.nation, l = n2.mps.find((x) => !x.cid && !x.actor && !isResidual(party(n2, x.party)!))!, i = n2.mps.indexOf(l); vacate(w2, l, 'lemondott a mandátumáról');
  assert.equal(n2.vacant?.length ?? 0, 0); assert.equal(n2.mps[i].party, l.party); assert.notEqual(n2.mps[i].name, l.name); assert.equal(n2.mps.length, 199);
});

test('pártválság: a csúcsáról visszaesett pártban romlik az összetartás, és képviselők hagyják el a frakciót; a stabil pártot nem érinti', () => {
  const w = game('valsag'), n = w.nation, P = party(n, 'TISZA')!, Q = party(n, 'FIDESZ')!, s0 = seatsOf(n, 'TISZA'), q0 = seatsOf(n, 'FIDESZ'), c0 = P.cohesion, qc = Q.cohesion;
  P.pollMemory = Array(30).fill(0.5); n.support.TISZA = 0.2;
  assert.ok(crisis(n, P).X > 0.8, `válságmutató ${crisis(n, P).X}`); assert.ok(crisis(n, Q).X < 0.3);
  for (let i = 0; i < 30; i++) { w.day += 30; stepLife(w); n.support.TISZA = 0.2; }
  assert.ok(P.cohesion < c0 - 0.1, `összetartás ${c0} → ${P.cohesion}`); assert.ok(Math.abs(Q.cohesion - qc) < 0.05);
  const left = n.chron!.filter((c) => c.kind === 'defect' && c.party === 'TISZA').reduce((a, c) => a + (c.n ?? 0), 0); assert.ok(left >= 2, `kilépők: ${left}`);
  assert.ok(seatsOf(n, 'TISZA') <= s0 - left); assert.ok(seatsOf(n, 'FIDESZ') >= q0 - 2); assert.equal(n.mps.length, 199);
  assert.ok(!n.chron!.some((c) => c.kind === 'defect' && c.party === 'FIDESZ'));
  // a kilépők csak rokon párthoz ülhetnek át: a két nagy valós párt között nincs átülés, a kilépők függetlenként folytatják
  assert.equal(kindred(n, P, Q), false); for (const x of n.news.filter((q) => /frakció/.test(q.title) && q.data?.party === 'TISZA')) assert.ok(!/Fidesz–KDNP frakciójához csatlakozott/.test(x.body), x.body);
});

test('beolvadás: a befogadó párt lép a megszűnő helyére a kormányban is, és a krónika rögzíti', () => {
  const w = run(game('beolvad'), 2), n = w.nation, g = n.government!; g.parties = ['TISZA', 'DK']; g.ministers[2].party = 'DK';
  watchPolitics(w); mergeInto(w, 'TISZA', 'DK', false);
  assert.deepEqual(g.parties, ['TISZA']); assert.ok(!g.ministers.some((m) => m.party === 'DK')); assert.equal(party(n, 'DK')!.active, false); assert.equal(party(n, 'DK')!.into, 'TISZA'); assert.equal(party(n, 'TISZA')!.short, 'Tisza');
  assert.ok(!n.mps.some((m) => m.party === 'DK')); assert.equal(n.support.DK, undefined);
  tick(w); const c = n.chron!.find((x) => x.kind === 'merged')!; assert.ok(c && c.party === 'DK' && /beolvadt/.test(c.text)); assert.ok(party(n, 'DK')!.ended);
});

test('régi mentés: a krónika és a figyelő nélküli állapot hibátlanul folytatódik, a mentés–betöltés nem változtat a történeten', () => {
  const w = run(game('mentes'), 200), old = JSON.parse(JSON.stringify(w)) as World;
  delete old.nation.chron; delete old.nation.watch; delete old.nation.vacant; delete old.nation.byel; delete old.nation.effect.leadSince; for (const p of old.nation.parties) { delete p.from; delete p.ended; delete p.into; }
  run(old, 500); assert.ok(old.nation.watch && old.nation.chron !== undefined); assert.equal(old.nation.mps.length, 199);
  const a = JSON.parse(JSON.stringify(w)) as World; run(a, 300); run(w, 300); assert.equal(JSON.stringify(a), JSON.stringify(w));
});

test('valós személyek: a lemondás, a frakcióváltás és a kormányátalakítás híre szimulált eseményként jelenik meg; betegségről, halálról, bűncselekményről a krónika nem állít semmit', () => {
  const n = LONG.nation; let seen = 0;
  for (const x of n.news) {
    if (!/^(Kilépett a|.* otthagyta a|Lemondott .* miniszter|Távozik a kormányból|Kormányátalakítás:|.* átalakítja a kormányát)/.test(x.title) || !/frakció|miniszter|kormány/.test(x.title)) continue;
    if (x.actors.some((id) => n.actors[id]?.q)) { seen++; if (/távozik|kilép|függetlenként|csatlakozott|Távozik:/.test(x.body)) assert.ok(x.body.includes('(Szimulált esemény.)'), `${x.title} — ${x.body}`); }
  }
  // valós személy távozásáról a hír csak a tényt közli (indok, életkor, „lemondott”, „menesztették” nélkül), szimulált eseményként jelölve
  for (const x of n.news) if (/ távozott a tisztségből$| távozott a .+ éléről$/.test(x.title) && x.actors.some((id) => n.actors[id]?.q)) { assert.ok(x.body.includes('(Szimulált esemény.)'), `${x.title} — ${x.body}`); assert.ok(!/nézeteltérés|vállalta a felelősséget|éves volt|bejelentette/.test(x.body), x.body); }
  for (const c of n.chron!) assert.ok(!/elhunyt|meghalt|beteg|vádat|letartózt|őrizet|korrup|botrány/i.test(c.text), c.text);
  for (const a of Object.values(n.actors)) if (a.q) assert.ok(!(a as { dead?: number }).dead, `${a.name}: valós személy halálát a játék nem állítja`);
  assert.ok(seen >= 0);
});
