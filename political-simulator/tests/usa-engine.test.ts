/**
 * Az amerikai mély modell a teljes motorban: új játék, napi léptetés háttérországként és játszott országként, parancsok, visszajátszás, mentés. A mély modell nélküli világok bitre azonosságát a tests/usa-golden.test.ts őrzi.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { exec } from '../src/game/commands.ts';
import { stateHash } from '../src/core/hash.ts';
import type { Command, World } from '../src/world/types.ts';
import { iso, parseDay, ymd } from '../src/core/calendar.ts';
import { validate, type UsCmd } from '../src/usa/index.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isReal } from '../src/usa/log.ts';
import { OF, stOf } from '../src/usa/office.ts';
import { startOptions } from '../src/usa/career.ts';
import { isFict } from '../src/usa/people.ts';
import { electionDay } from '../src/usa/rules.ts';

setStrict(true);
const base: NewGame = { seed: 'm1', mode: 'observer', country: 'HUN' }, copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const ok = (w: World): void => assert.deepEqual(validate(w), [], iso(w.day));
const days = (w: World, n: number): void => { for (let i = 0; i < n; i++) tick(w); };
const us = (c: UsCmd): Command => ({ k: 'us', c });

test('új játék: a mély modell csak kérésre és támogatott kezdőnapon épül fel, a világ többi része és a véletlenfolyamok változatlanok', () => {
  const a = newGame(base), b = newGame({ ...base, us: true }); assert.equal(a.us, undefined); assert.ok(b.us); ok(b);
  for (const o of [{ startDay: parseDay('2027-03-01'), country: 'DEU' }, { scenario: 'hu-2018-05' }]) assert.equal(newGame({ ...base, ...o, us: true }).us, undefined);
  assert.equal(stateHash(newGame({ ...base, us: false })), stateHash(a));
  const rng = Object.fromEntries(Object.entries(b.rng).filter(([k]) => !k.startsWith('us:'))); assert.deepEqual(rng, a.rng); const names = (w: World): World => { const v = copy(w); delete v.us; v.rng = {}; delete (v.countries as Record<string, unknown>).USA; if (v.archive) delete v.archive.USA; for (const c of Object.values(v.countries)) { c.leader = c.leaderQ ? c.leader : ''; if (!c.headQ) delete c.head; for (const p of Object.values(c.elite?.p ?? {})) if (!p.q) p.name = ''; } for (const x of Object.values(v.nation.actors)) if (!x.q) x.name = ''; if (v.archive && !Object.keys(v.archive).length) delete v.archive; return v; };
  assert.equal(stateHash(names(b)), stateHash(names(a)), 'a neveken kívül más ország is változott');
});

test('kitalált település: a fic mező bekapcsolja a mély modellt, hibás beállítás magyar hibát ad, nélküle nincs nyoma', () => {
  const w = newGame({ ...base, country: 'USA', fic: { id: 'riverdale' } }); assert.ok(w.us?.x?.fiction); ok(w); days(w, 40); ok(w);
  assert.throws(() => newGame({ ...base, fic: { id: 'riverdale', shift: 1.5 } }), /Az eltolás egész szám/); assert.ok(!/fiction/.test(JSON.stringify(newGame({ ...base, us: true }).us)));
});

test('háttérország harminc éven át: hibátlan állapot, törvényes választási napok, archívum, kész országsor, mentésből azonos folytatás', () => {
  const w = newGame({ ...base, seed: 'm2', us: true }), c = w.countries.USA; let v: World | null = null; const rows = new Map<string, number>();
  while (w.day < parseDay('2057-01-01')) {
    tick(w); const t = ymd(w.day); if (v) tick(v); if (t.d !== 2) continue; ok(w); for (const r of w.archive!.USA) if (r.sim) rows.set(r.kind + iso(r.day), r.day);
    if (t.y === 2030 && t.m === 9) v = copy(w); if (v && t.y === 2031 && t.m === 3) { assert.equal(stateHash(v), stateHash(w), 'a mentésből folytatott világ eltér'); v = null; }
  }
  const E = Array.from({ length: 15 }, (_, i) => electionDay(2028 + 2 * i)); assert.deepEqual([...rows].filter(([k]) => k.startsWith('lower')).map((x) => x[1]), E); assert.deepEqual([...rows].filter(([k]) => k.startsWith('head')).map((x) => x[1]), E.filter((_, i) => i % 2 === 0));
  assert.equal(w.us!.on, 1); assert.equal(c.inst.rules!.head.by, 'college'); assert.ok(c.parties.reduce((s, p) => s + p.seats, 0) === c.inst.lower.seats); assert.ok(!c.leaderQ); assert.equal(ymd(c.headUntil!).m, 1); assert.equal(ymd(c.headUntil!).d, 20);
});

test('amerikai játszma tizenkét évig: a nemzeti réteg alszik, a világ él, a megállás okai a mély modellből jönnek', () => {
  const w = newGame({ ...base, country: 'USA', us: true }), n = w.nation, frozen = (): string => { const { news, used, seq, ...rest } = n; void news; void used; void seq; return JSON.stringify(rest); }, f0 = frozen(); assert.ok(!w.player);
  const other = JSON.stringify(w.countries.DEU.parties), stop: string[] = []; let m = 0; while (w.day < parseDay('2039-01-01')) { const p = tick(w); if (p) stop.push(p + iso(w.day)); if (ymd(w.day).d === 2 && ++m % 3 === 0) { ok(w); assert.equal(frozen(), f0, 'az alvó nemzeti réteg változott: ' + iso(w.day)); } }
  assert.deepEqual(stop, [2028, 2030, 2032, 2034, 2036, 2038].map((y) => 'election' + iso(electionDay(y)))); assert.notEqual(JSON.stringify(w.countries.DEU.parties), other); assert.ok(w.archive!.DEU.length > 2); assert.ok(w.intl!.disputes.length > 0); assert.ok(w.intl!.disputes.every((d) => d.over || !d.wait || w.day - d.day < 90), 'az USA vitája beragadt'); assert.ok(n.news.length <= 2500);
});

const hasPlayer = (w: World): boolean => w.player !== null;
const START: UsCmd = { c: 'start', lv: 'L', name: 'Teszt Elek', sx: 0, b: 1985, st: stOf('PA'), party: 'USA-0' };
test('parancsok: elutasítások magyarul, nyom nélkül; az amerikai játszmában a régi politikai parancsok nem futnak', () => {
  const no = (w: World, c: Command, re: RegExp): void => { const s = JSON.stringify(w), r = exec(w, c); assert.equal(r.ok, false); assert.match(r.text, re); assert.equal(JSON.stringify(w), s, 'az elutasított parancs nyomot hagyott: ' + JSON.stringify(c)); };
  no(newGame(base), us(START), /nincs részletes amerikai modell/); no(newGame({ ...base, us: true }), us(START), /Megfigyelő/); no(newGame({ ...base, mode: 'real', us: true }), us(START), /játszott ország/);
  const w = newGame({ ...base, mode: 'real', country: 'USA', us: true, character: { name: 'Teszt Elemér', sex: 0, age: 44, focus: 'orator', issue: 'health' } }); assert.equal(hasPlayer(w), false, 'játékos csak a start paranccsal jön létre');
  for (const k of ['act', 'bill', 'sandbox', 'event', 'merge', 'snap']) no(w, { k, id: 'speech' }, /részletes amerikai modell/); no(w, us({ c: 'sb-ap', shift: 5 }), /homokozó/); no(w, { k: 'us' }, /Hiányos/); no(w, us({ c: 'run', of: 'P' }), /Nincs futó pálya/);
  assert.equal(exec(w, us(START)).ok, true); assert.ok(w.player?.us && isFict(w.player.us.p)); ok(w); no(w, us(START), /Már fut/); assert.equal(w.commands.length, 1);
  const s = newGame({ ...base, mode: 'sandbox', country: 'USA', us: true }), ap = s.us!.env.ap; assert.equal(exec(s, us({ c: 'sb-ap', shift: 5 })).ok, true); assert.ok(s.us!.env.ap > ap); assert.equal(s.us!.sb, 1); no(s, us({ c: 'sb-seat', of: OF.P, party: 'USA-0' }), /./); ok(s);
});

test('az amerikai pálya a parancsnaplóból visszajátszható, és mentésből ugyanoda jut; új döntési helyzetnél megáll', () => {
  const cfg: NewGame = { ...base, seed: 'm5', mode: 'real', country: 'USA', us: true }, a = newGame(cfg), N = 900; const seat = startOptions(a, stOf('PA')).find((o) => o.k === 'seat' && (o.p === undefined || o.p === 'USA-0'))!;
  const c: UsCmd = { ...START, as: 'seat', of: seat.of } as UsCmd; assert.equal(exec(a, us(c)).ok, true); let stops = 0, b: World | null = null;
  for (let d = 0; d < N; d++) {
    const p = tick(a), q = a.player!.us!.pend; if (p === 'decision') { stops++; assert.ok(q || a.player!.us!.end); } if (b) tick(b);
    const play = (w: World): void => { if (d === 20) exec(w, us({ c: 'effort', eff: [0, 3, 1, 0] })); if (d % 7 === 0) { const k = w.player!.us!.pend; if (k) exec(w, us({ c: 'choose', opt: k.opts[d % k.opts.length][0], ref: k.ref })); } if (d === 300) exec(w, us({ c: 'sponsor', dom: 0, dir: 1 })); }; play(a); if (b) play(b); if (d === 440) b = copy(a);
  }
  assert.ok(a.commands.length > 3, `${a.commands.length} parancs`); assert.ok(stops > 0); assert.equal(stateHash(b!), stateHash(a), 'mentésből folytatva'); ok(a);
  const r = newGame(cfg), q = [...a.commands]; while (q.length && q[0].day === r.day) exec(r, q.shift()!.c); for (let d = 0; d < N; d++) { tick(r); while (q.length && q[0].day === r.day) assert.equal(exec(r, q.shift()!.c).ok, true); } assert.equal(stateHash(r), stateHash(a), 'a parancsnaplóból');
  assert.ok(!isReal(a.player!.us!.p));
});
