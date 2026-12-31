/** Az amerikai mély modell személyei: névszűrő, lappangó azonosság, tárolttá válás, életpálya, ritkítás, a valós személyek döntési pontjai. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';
import { validate } from '../src/usa/index.ts';
import { buildRoot } from '../src/usa/init.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate } from '../src/usa/hooks.ts';
import { isRealName, realNameCount } from '../src/usa/realkeys.ts';
import { CAPS, UNKNOWN, type Pid, type UsParty, type UsState } from '../src/usa/types.ts';
import { OF, USPS, kindOf, stOf } from '../src/usa/office.ts';
import { fedExecTerms, giOfState, governorRows, incomingOfficers, mayorRows, officerRows, placeTier, houseSeats, justiceSeats, realKey, realNames, senateSeats } from '../src/usa/data.ts';
import { rngFor } from '../src/usa/util.ts';
import * as P from '../src/usa/people.ts';
import { holder, officeOf, rebuildHouse, seat, stations } from '../src/usa/seats.ts';
import { nextRegular, officeKind, setRule, termLimit, termStart } from '../src/usa/rules.ts';

setStrict(true);
// a próba az alsó rétegek saját szerződését vizsgálja: a választásokat lebonyolító és az azokra épülő modulok kezelői itt nem futnak (az együttes futást a tests/usa-cycle.test.ts ellenőrzi)
isolate(['rules', 'calendar', 'seats', 'people', 'parties', 'voters', 'census', 'start', 'check']);
const cur = (id: string, d: number): UsParty['cur'][number] => ({ id, n: 'próba ' + id, pos: [0.3 + d, 0.3, 0.4, 0.4], sty: [0.8, 0.3, 0.3, 0.8], nb: [0.3, 0.3, 0.4, 0.4], wb: 0.5, wo: 0.5, w: 0.5, reg: [0, 0, 0, 0, 0, 0, 0, 0, 0], since: 0, mom: 0 });
const party = (id: string, ch: string, code: string, x: number): UsParty => ({ id, n: id, s: id, col: '#888888', ch, eng: 1, real: 1, code, since: 0, pos: [x, x, x, x], sty: [0.8, 0.3, 0.3, 0.8], cur: [cur('a', 0), cur('b', 0.1)], org: 0.5, dis: 0, v: 0.5 });
/** Önálló környezet: a gyökér, két párt; a helyeket a próba maga tölti fel. */
function world(seed = 'usa-people'): { w: World; us: UsState } {
  const w = newGame({ seed, mode: 'observer', country: 'HUN' }), us = buildRoot(w);
  us.par.push(party('USA-0', '0', 'D', 0.3), party('USA-1', '1', 'R', 0.7)); return { w, us };
}
const months = (w: World, n: number, each?: () => void): void => {
  for (let i = 0; i < n; i++) { const t = ymd(w.day); w.day = t.m === 12 ? dayOf(t.y + 1, 1, 1) : dayOf(t.y, t.m + 1, 1); P.month(w); w.us!.at.m = w.day; each?.(); }
};
const TX = stOf('TX');

test('névszűrő: a sorsolt név soha nem egyezik valós személyével; a szűrő ténylegesen dolgozik', () => {
  const { us } = world();
  assert.ok(realNameCount() > 10_000, String(realNameCount()));
  let bad = 0, retried = 0, max = 0;
  for (let i = 0; i < 200_000; i++) { const d = P.drawName(us, 'n' + i, { st: i % 56, sx: (i & 1) as 0 | 1, b: 1935 + (i % 80) }); if (isRealName(d.n)) bad++; if (d.tries > 1) retried++; max = Math.max(max, d.tries); }
  assert.equal(bad, 0);
  assert.ok(retried > 2_000, `a szűrő ${retried} alkalommal lépett közbe`);
  assert.ok(max >= 2);
  // célzott: a csomag nevei minden alakjukban fennakadnak, és kézzel sem adhatók meg
  const { w } = world(), all = realNames();
  for (let i = 0; i < all.length; i += 97) { const n = all[i]; assert.ok(isRealName(n), n); assert.equal(P.create(w, { st: TX, party: '', key: 'x' + i, name: n }), null); }
  assert.equal(P.create(w, { st: TX, party: '', key: 'u', name: '  ' }), null);
  assert.equal(P.create(w, { st: TX, party: '', key: 'u', name: 'Zzyx {p0} Qwortle' }), null);
  assert.equal(Object.keys(w.us!.ppl.a).length, 0);
});

test('nevek: a tagállam összetétele és a születési év látszik a neveken', () => {
  const { us } = world(), share = (st: string, set: string[], b = 1970): number => { let k = 0; for (let i = 0; i < 4000; i++) if (set.includes(P.usName(us, 'c' + i, { st: stOf(st), sx: 1, b }).split(' ').pop()!)) k++; return k / 4000; };
  const sp = ['Garcia', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Perez', 'Sanchez', 'Ramirez', 'Torres'];
  assert.ok(share('PR', sp) > 3 * share('OH', sp)); assert.ok(share('NM', sp) > share('VT', sp));
  const given = (b: number, n: string[]): number => { let k = 0; for (let i = 0; i < 4000; i++) if (n.includes(P.usName(us, 'g' + i, { st: stOf('OH'), sx: 1, b }).split(' ')[0])) k++; return k; };
  assert.ok(given(1935, ['Betty', 'Shirley', 'Barbara']) > 3 * given(1988, ['Betty', 'Shirley', 'Barbara']));
  assert.ok(given(1988, ['Ashley', 'Brittany', 'Samantha']) > 3 * given(1935, ['Ashley', 'Brittany', 'Samantha']));
});

test('lappangó személy: a mag és a kulcs függvénye, a megtekintés nem ír', () => {
  const { w, us } = world(), keys: Pid[] = [P.latentKey('SL:TX-14', 2030), P.latentKey('SB:120-3', 2027), P.latentKey('CE:200', 2032), P.latentKey('M:900', 2028), P.latentCand('H:TX-3@2028', 1), P.latentCand('S:MN-1@21200', 0)];
  const before = JSON.stringify(w), a = keys.map((k) => P.latent(us, k));
  assert.equal(JSON.stringify(w), before);
  assert.deepEqual(a[0], { ...a[0], of: 'SL:TX-14', y0: 2030, id: keys[0] }); assert.equal(a[4].of, 'H:TX-3'); assert.equal(a[4].y0, 2028); assert.equal(a[5].y0, ymd(21200).y);
  // független állapotváltozás és JSON-kör után is ugyanaz
  us.par[0].pos = [0.1, 0.1, 0.1, 0.1]; us.sv += 5; us.st[TX].ru['gov.term'] = 2; w.day += 900;
  const w2 = JSON.parse(JSON.stringify(w)) as World;
  assert.deepEqual(keys.map((k) => P.latent(w2.us!, k)), a);
  for (const x of a) { assert.equal(P.nameOf(us, x.id), x.n); assert.equal(P.birthOf(us, x.id), x.b); assert.equal(P.sexOf(us, x.id), x.sx); assert.equal(x.g.length, 14); assert.ok(!isRealName(x.n)); }
  assert.equal(P.stateOf(us, keys[0]), TX); assert.ok(P.stateOf(us, keys[1]) >= 0 && P.stateOf(us, keys[2]) >= 0 && P.stateOf(us, keys[3]) >= 0);
  // más mag, más személy
  assert.notDeepEqual(keys.map((k) => P.latent(world('masik').us, k).n), a.map((x) => x.n));
  assert.throws(() => P.latent(us, '~SL:TX-14')); assert.throws(() => P.latent(us, '~XX:1@2030'));
  assert.equal(P.nameOf(us, ''), ''); assert.equal(P.nameOf(us, UNKNOWN), ''); assert.equal(P.nameOf(us, 'f999'), '');
});

test('lappangó személyek eloszlása: életkor az első megválasztáskor, nők aránya (a modellfeltevések mércéi)', () => {
  const { us } = world(), med = (f: (i: number) => string, y = 2027): { q: number[]; f: number } => { const a: number[] = []; let f1 = 0; for (let i = 0; i < 3000; i++) { const k = P.latentKey(f(i), y); a.push(y - P.birthOf(us, k)); f1 += P.sexOf(us, k); } a.sort((x, z) => x - z); return { q: [0.1, 0.5, 0.9].map((q) => a[Math.floor(q * a.length)]), f: f1 / a.length }; };
  const L = med((i) => `SL:TX-${i}`), H = med((i) => `H:TX-${i}`), S = med((i) => `SB:${i}-0`);
  assert.ok(Math.abs(L.q[1] - 48) <= 2 && Math.abs(H.q[1] - 50) <= 2 && Math.abs(S.q[1] - 45) <= 2);
  assert.ok(H.q[0] >= 33 && H.q[0] <= 41 && H.q[2] >= 59 && H.q[2] <= 67, H.q.join());
  assert.ok(L.f > 0.33 && L.f < 0.41 && H.f > 0.3 && H.f < 0.38, `${L.f} ${H.f}`);
  assert.ok(med((i) => `SL:TX-${i}`, 2070).f > L.f);
  for (let i = 0; i < 2000; i++) assert.ok(2027 - P.birthOf(us, P.latentKey(`H:TX-${i}`, 2027)) >= 25);
});

test('tárolttá válás: a név, a nem, a születési év és a vonások megmaradnak; ismételt hívás ugyanazt adja', () => {
  const { w, us } = world(), key = P.latentKey('SL:TX-14', 2024), a = P.latent(us, key);
  const p = P.promote(w, key, { st: TX, party: 'USA-1', home: 2500, cu: 'b' });
  assert.deepEqual([p.n, p.sx, p.b, p.g.slice(0, 7), p.lk, p.cu, p.home], [a.n, a.sx, a.b, a.g.slice(0, 7), key, 'b', 2500]);
  assert.equal(P.promote(w, key, { st: TX, party: 'USA-0' }), p); assert.equal(Object.keys(us.ppl.a).length, 1);
  // az irány az áramlat pillanatnyi állása + a rögzített eltérés, és a párt későbbi mozgása nem viszi magával
  const pos = P.ownPos(p); pos.forEach((x, i) => assert.ok(Math.abs(x - us.par[1].cur[1].pos[i]) < 0.25)); us.par[1].cur[1].pos = [0.9, 0.9, 0.9, 0.9]; assert.deepEqual(P.ownPos(p), pos);
  assert.equal(P.traits(p).length, 7); assert.equal(P.ownSty(p).length, 3); assert.ok(P.traits(p).every((x) => x >= 0 && x <= 1));
  assert.ok(p.q >= -1 && p.q <= 1 && p.fame > 0);
  assert.throws(() => P.promote(w, 'f0', { st: 0, party: '' })); assert.equal(P.partyOf(us, key), 'USA-1');
  // azonos kulcsú létrehozás azonos személyt ad
  const x = P.create(w, { st: TX, party: 'USA-0', key: 'H:TX-3@2028#1' })!, y = P.create(world().w, { st: TX, party: 'USA-0', key: 'H:TX-3@2028#1' })!;
  assert.deepEqual({ ...x, id: '' }, { ...y, id: '' });
  const own = P.create(w, { st: TX, party: '', cau: 'USA-0', key: 'me', name: 'Quillon Zebrowicz', sx: 0, b: 1985, q: 0.2, fame: 0.05, me: 1 })!;
  assert.deepEqual([own.n, own.sx, own.b, own.q, own.fame, own.me, own.cau], ['Quillon Zebrowicz', 0, 1985, 0.2, 0.05, 1, 'USA-0']);
});

test('valós személy: adatai a csomagból, és egyetlen módosító függvény sem alkalmazható rá', () => {
  const { w, us } = world(), g = governorRows()[TX], pid = 'r' + realKey(g.gi), snap = JSON.stringify(w);
  assert.ok(P.isReal(pid) && P.nameOf(us, pid).includes(' ')); assert.ok(P.birthOf(us, pid) > 1900); assert.equal(P.partyOf(us, pid), 'USA-1'); assert.equal(P.stateOf(us, pid), TX);
  assert.equal(P.ageOf(us, pid, w.day), 2027 - P.birthOf(us, pid));
  const nb = houseSeats(120).map((s) => s.gi).filter((i) => i >= 0).map((i) => 'r' + realKey(i)).filter((r) => P.birthOf(us, r) === 0);
  assert.ok(nb.length > 0); for (const r of nb) assert.equal(P.ageOf(us, r, w.day), -1);
  assert.equal(P.nameOf(us, 'rNINCS'), ''); assert.equal(P.partyOf(us, 'rNINCS'), UNKNOWN);
  const calls: [string, () => unknown][] = [
    ['promote', () => P.promote(w, pid, { st: 0, party: '' })], ['touch', () => P.touch(w, pid)], ['setParty', () => P.setParty(w, pid, 'USA-0', ['x'])], ['setCurrent', () => P.setCurrent(w, pid, 'a')], ['bump', () => P.bump(w, pid, { fame: 0.1 })],
    ['scandal', () => P.scandal(w, pid, 0.5, ['x'])], ['retire', () => P.retire(w, pid, ['x'])], ['die', () => P.die(w, pid)], ['comeback', () => P.comeback(w, pid)],
  ];
  for (const [n, f] of calls) assert.throws(f, new RegExp('valós személy|lappangó'), n);
  for (const f of [P.traits, P.ownPos, P.ownSty]) assert.throws(() => f({ id: pid, g: 'A'.repeat(14) } as never));
  assert.equal(JSON.stringify(w), snap);
});

test('halandóság: a dokumentált előreszámítás rátái; 50 évesen várható életkor a halálkor', () => {
  for (const [age, lo, hi] of [[50, 0.002, 0.006], [65, 0.007, 0.018], [78, 0.025, 0.05], [88, 0.08, 0.14]] as const) { const m = (P.yearRate(0, age, 2027) + P.yearRate(1, age, 2027)) / 2; assert.ok(m > lo && m < hi, `${age}: ${m}`); }
  let mean = 0; for (const sx of [0, 1] as const) { let s = 1, e = 0; for (let a = 50; a < 120; a++) { const d = s * (1 - Math.exp(-P.yearRate(sx, a, 1977 + a))); e += d * (a + 0.5); s -= d; } mean += (e + 120 * s) / 2; }
  assert.ok(mean >= 80 && mean <= 86, String(mean));
  assert.ok(P.yearRate(0, 70, 2080) < P.yearRate(0, 70, 2030)); assert.equal(P.yearRate(1, 70, 2100), P.yearRate(1, 70, 2300));
  // a havi lépésben: az ötvenéves, közéletben tartott személyek közül 30 év alatt a táblának megfelelő arány hal meg
  const exp = 1 - [0, 1].reduce((q, sx) => { let s = 1; for (let a = 50; a < 80; a++) s *= 1 - P.yearRate(sx as 0 | 1, a, 1977 + a); return q + s / 2; }, 0);
  let gone = 0, n = 0;
  for (const seed of ['h1', 'h2', 'h3', 'h4']) {
    const { w, us } = world(seed); for (let i = 0; i < 300; i++) P.create(w, { st: i % 51, party: 'USA-0', key: 'h' + i, sx: (i & 1) as 0 | 1, b: 1977 });
    const ids = Object.keys(us.ppl.a), dead = new Set<string>(); // az élők minden hónapban érintettek, ezért a tárból csak elhunyt eshet ki
    months(w, 360, () => { for (const id of ids) { const p = us.ppl.a[id]; if (!p || p.dead !== undefined) dead.add(id); else { delete p.out; p.seen = w.day; } } });
    n += 300; gone += dead.size;
  }
  assert.ok(Math.abs(gone / n - exp) < 0.05, `${gone / n} – várt ${exp}`);
});

test('ritkítás: 3000 létrehozott személy után a tár a korlátokon belül marad; a hivatkozottak és a játékos megmarad', () => {
  const { w, us } = world('ritkitas'), keep: Pid[] = [];
  for (let i = 0; i < 3000; i++) {
    const p = P.create(w, { st: i % 51, party: i % 2 ? 'USA-0' : 'USA-1', key: 'r' + i, ...(i === 7 ? { me: 1 as const } : {}) })!;
    if (i === 7) keep.push(p.id); if (i === 11) { us.par[1].cur[0].head = p.id; keep.push(p.id); } if (i === 13) { us.nx.push({ d: w.day + 400, of: 'G:TX', h: p.id, p: 'USA-1', by: 'el', src: 'sim' }); keep.push(p.id); }
    if (i === 17) { us.fed.lead.hmaj = p.id; keep.push(p.id); } if (i % 40 === 39) w.day++;
  }
  assert.ok(Object.keys(us.ppl.a).length <= CAPS.held + CAPS.bench + CAPS.retired);
  P.prune(w); const free = Object.values(us.ppl.a).filter((p) => p.of === undefined && p.out === undefined);
  assert.ok(free.length <= CAPS.bench + keep.length, String(free.length)); for (const id of keep) assert.ok(us.ppl.a[id], id);
  assert.equal(P.prune(w), 0);
  months(w, 120); for (const id of keep.filter((x) => x !== keep[2])) assert.ok(us.ppl.a[id], id);
  assert.ok(Object.values(us.ppl.a).filter((p) => p.out !== undefined || p.dead !== undefined).length <= CAPS.retired);
  assert.deepEqual(validate(w).filter((m) => m.startsWith('people') || m.startsWith('core:people')), []);
});

test('botrány: a feddhetetlenség és a kitettség szerint; hatása számszerű, lecseng; visszavonulás és visszatérés', () => {
  const { w, us } = world('botrany'), p = P.create(w, { st: TX, party: 'USA-0', key: 'b' })!;
  P.bump(w, p.id, { ap: 10, fame: 0.2, wc: 1.5, q: 5 }); assert.deepEqual([p.ap, p.wc, p.q], [60, 1.5, 1]); P.bump(w, p.id, { q: -0.7 });
  P.scandal(w, p.id, 0.5, ['próbaok 0,50']); assert.equal(p.sc, 0.5); assert.equal(p.ap, 49);
  const e = us.log.e[us.log.e.length - 1]; assert.ok(e.t.includes('{p0}') && e.t.includes('kitalált') && e.why.length === 1 && e.fx!.length === 2); assert.ok(!e.t.includes(p.n));
  assert.throws(() => P.scandal(w, p.id, 0.5, []), /ok nélküli/);
  p.sc = 0.5; months(w, 18, () => { p.seen = w.day; }); assert.ok((p.sc ?? 0) < 0.05, String(p.sc));
  P.retire(w, p.id, ['próbaok']); assert.ok(p.out !== undefined); P.comeback(w, p.id); assert.equal(p.out, undefined);
  P.die(w, p.id); assert.equal(p.dead, w.day); assert.throws(() => P.comeback(w, p.id));
  P.setCurrent(w, p.id, 'a'); assert.equal(p.cu, 'a'); assert.throws(() => P.setCurrent(w, p.id, 'z')); P.setCurrent(w, p.id, undefined); assert.ok(!('cu' in p));
});

/** A követett országos tisztségek dokumentált betöltői a helyek moduljának függvényeivel ültetve (a teljes kezdőállapot a start.ts dolga). */
function seated(seed?: string): { w: World; us: UsState; real: [string, Pid][] } {
  const x = world(seed), { w, us } = x, real: [string, Pid][] = [], pa = (c: string): string => (c === 'D' ? 'USA-0' : c === 'R' ? 'USA-1' : '');
  const H = houseSeats(120), n = USPS.map((_, s) => H.filter((h) => h.st === s).length);
  n.forEach((v, i) => { us.st[i].hs = v; us.geo.cd.n[i] = v; }); rebuildHouse(w, n);
  const put = (of: string, gi: number, c: string, since: number | null, until?: number): void => { if (gi < 0) return; const pid = 'r' + realKey(gi); seat(w, of, pid, pa(c), { src: 'doc', by: kindOf(of) === 'J' ? 'app' : 'el', since: since ?? w.day, ...(until ? { until } : {}) }); real.push([of, pid]); };
  for (const h of H) put(h.key.replace(/-0$/, '-1'), h.gi, h.party, h.since);
  for (const s of senateSeats(120)) us.fed.sen.push({ h: '', p: '', since: w.day, st: s.st, cl: s.cls as 1 | 2 | 3 }); for (const s of senateSeats(120)) put(s.key, s.gi, s.party, s.since);
  for (const g of governorRows()) { us.st[g.st].off.G = { h: '', p: '', since: w.day }; put(OF.st('G', g.st), g.next && !g.next.reelected ? g.next.gi : g.gi, g.next ? g.next.party : g.party, g.next ? g.next.day : g.since); }
  justiceSeats().forEach((_, i) => { us.fed.sc.j.push({ h: '', by: 'USA-0', since: w.day, ...(i === 0 ? { cj: 1 as const } : {}) }); }); justiceSeats().forEach((j, i) => put('J:' + i, j.gi, '', w.day - 3000));
  const pr = fedExecTerms().filter((t) => t.start <= w.day && t.end > w.day); for (const t of pr) put(t.office, t.row, t.party, t.start, t.end);
  return { ...x, real };
}

test('valós személy indulása: csak a betöltött tisztségéért, a kezdőnapi cikluskorlát és a horizont keretei között', () => {
  const { w, us, real } = seated(), of = new Map(real);
  const h = of.get('H:TX-1')!; assert.equal(officeOf(us, h), 'H:TX-1');
  assert.ok(P.realCanRun(w, h, 'H:TX-1')); for (const x of ['H:TX-2', 'S:TX-1', 'G:TX', 'P', 'VP', 'M:3']) assert.ok(!P.realCanRun(w, h, x), x);
  // a kétszer megválasztott elnök nem indulhat, a bíró tisztsége nem választott
  const pres = of.get('P')!; assert.equal(P.realCanRun(w, pres, 'P'), false); assert.equal(P.realCanRun(w, of.get('J:0')!, 'J:0'), false);
  // kitalált személyre a kérdés nem értelmezett
  const f = P.create(w, { st: TX, party: 'USA-0', key: 'k' })!; assert.ok(!P.realCanRun(w, f.id, 'H:TX-1')); assert.throws(() => P.realLeaves(w, f.id, 'H:TX-1', w.day));
  // a korlát eltörlése valós személynek nem ad új jogot, a bevezetése viszont rá is érvényes
  setRule(w, -1, 'pres.limit', 9, ['próba'], { quiet: 1 }); assert.equal(P.realCanRun(w, pres, 'P'), false);
  const free = real.filter(([k, pid]) => k.startsWith('G:') && P.realCanRun(w, pid, k)), barred = real.filter(([k, pid]) => k.startsWith('G:') && !P.realCanRun(w, pid, k));
  assert.ok(free.length > 5 && barred.length > 5, `${free.length}/${barred.length}`);
  for (const [k, pid] of barred) { const st = stOf(k.slice(2)); if (termLimit(w, k) > 0) { setRule(w, st, 'gov.limit', '0', ['próba'], { quiet: 1 }); assert.ok(!P.realCanRun(w, pid, k), k); } }
  // horizont: a 12. év után véget érő ciklusból már nem indulhat
  w.day = us.d0 + Math.round(11.2 * 365.25); assert.ok(!P.realCanRun(w, h, 'H:TX-1'));
});

test('valós személy távozása: számolt és ismételhető, csak ciklusvégen; függő változás előtt nulla; a 12. év után biztos', () => {
  const { w, us, real } = seated(), end = (y: number): number => dayOf(y, 1, 3), snap = JSON.stringify(w), H = real.filter(([k]) => k.startsWith('H:'));
  const rate = (y: number): number => H.filter(([k, p]) => P.realLeaves(w, p, k, end(y))).length / H.length;
  assert.ok(Math.abs(rate(2029) - P.realExitRate(2)) < 0.06); assert.ok(Math.abs(rate(2035) - P.realExitRate(8)) < 0.08); assert.equal(rate(2041), 1); assert.equal(rate(2047), 1);
  assert.deepEqual(H.map(([k, p]) => P.realLeaves(w, p, k, end(2031))), H.map(([k, p]) => P.realLeaves(w, p, k, end(2031)))); assert.equal(JSON.stringify(w), snap);
  const J = real.filter(([k]) => k.startsWith('J:'));
  // bírói hely: csak június 30-án, a 12. év után sem biztos (a vezetői döntés – decisions.md J1 – a korábbi ugrást eltörölte; az évente legalább egy távozást a scotus.ts adja, próbája ott van)
  for (const [k, p] of J) for (const d of [dayOf(2030, 1, 3), dayOf(2041, 6, 29), dayOf(2041, 7, 1)]) assert.equal(P.realLeaves(w, p, k, d), false);
  assert.ok(P.realExitRate(0.5, true) > 0.03 && P.realExitRate(0.5, true) < 0.04); assert.ok(P.realExitRate(11.5, true) > 0.1 && P.realExitRate(11.5, true) < 0.14); assert.ok(P.realExitRate(14, true) < 0.2);
  const [k, p] = H.find(([a, b]) => P.realLeaves(w, b, a, end(2029)))!;
  us.nx.push({ d: us.d0 + 3, of: k, h: 'rX', p: 'USA-0', by: 'el', src: 'pend' }); assert.equal(P.realLeaves(w, p, k, end(2029)), false); assert.equal(P.realCanRun(w, p, k), false);
});

/**
 * A mérce minden név szerint követett tisztségre szól: a `seated` országos tisztségei, a választott vagy kinevezett tagállami tisztségviselők és az első szintű városok vezetői. A ciklusvégek a
 * szabálymodul választási naptárából jönnek; a cikluskorlátot az ültetett tisztségeknél a `realCanRun` adja. A vereség ciklusonkénti
 * esélye a választási modell mért értéke (tools/usa-lab.ts valasztas, 8 mag × 100 év; előválasztással együtt).
 */
const LOSS: Record<string, number> = { H: 0.095, D: 0.03, S: 0.165, G: 0.17, LG: 0.16, AG: 0.18, SS: 0.18, M: 0.1, J: 0, C: 0 };
function survival(seeds: string[], years: number[]): { all: number[]; n: number; by: Record<string, { n: number; s: number[] }> } {
  const by: Record<string, { n: number; s: number[] }> = {}, tot = years.map(() => 0); let n = 0;
  for (const seed of seeds) {
    const { w, us, real } = seated('exit-' + seed), d0 = us.d0, seats = new Set(real.map(([k]) => k)), list = [...real];
    const inc = new Map(incomingOfficers().map((o) => [o.kind + o.st, o])), K = { L: 'LG', A: 'AG', S: 'SS', T: 'TR', U: 'AU' } as Record<string, string>;
    for (const o of officerRows()) { const e = inc.get(o.kind + o.st), gi = e ? giOfState(e.person) : o.gi, of = `${K[o.kind]}:${USPS[o.st]}`; if (gi >= 0 && officeKind(w, of) !== 'none') list.push([of, 'r' + realKey(gi)]); }
    for (const m of mayorRows()) { const gi = m.next ? m.next.gi : m.gi; if (m.seatable && gi >= 0 && placeTier(m.place) === 1) list.push(['M:' + m.place, 'r' + realKey(gi)]); }
    for (const [of, pid] of list) {
      const k = kindOf(of), clock = officeKind(w, of) === 'el' ? of : k === 'J' ? '' : 'G:' + of.slice(3); let gone = Infinity;
      const next = (d: number): number => { if (!clock) { const y = ymd(d).y; return dayOf(y, 6, 30) > d ? dayOf(y, 6, 30) : dayOf(y + 1, 6, 30); } let e = nextRegular(w, clock, d - 500); while (e > 0 && termStart(w, clock, e) <= d) e = nextRegular(w, clock, e); return e > 0 ? termStart(w, clock, e) : 0; };
      for (let d = next(d0 + 40); d > 0 && d < d0 + 21 * 366; d = next(d)) {
        w.day = d - 70; const barred = seats.has(of) && k !== 'J' && !P.realCanRun(w, pid, of); w.day = d0;
        if (barred || P.realLeaves(w, pid, of, d) || rngFor(us, 'proba-vereseg', pid + '|' + of, d).f() < (LOSS[k] ?? 0.1)) { gone = (d - d0) / 365.2425; break; }
      }
      const b = (by[k] ??= { n: 0, s: years.map(() => 0) }); n++; b.n++; years.forEach((y, i) => { if (gone > y) { tot[i]++; b.s[i]++; } });
    }
  }
  return { all: tot.map((x) => x / n), n, by };
}

test('a valós tisztségviselők aránya a követett tisztségekben: 4 év után 60–75%, 8 év után 20–35%, 16 év után nulla (a bírói helyek kivételével)', () => {
  const r = survival(['a', 'b', 'c', 'd'], [3.9, 4.25, 7.9, 8.25, 16.25]), msg = r.all.map((x) => x.toFixed(3)).join(' ') + ` (${r.n / 4} tisztség) ` + Object.entries(r.by).map(([k, b]) => `${k} ${b.n / 4}: ${b.s.map((x) => (x / b.n).toFixed(2)).join('/')}`).join('; ');
  if (process.env.USA_MEASURE) console.log(msg);
  // a mérési pont a 4., 8., 16. év januári hivatalváltásai után van (a kongresszus január 3-án, a kezdőnaptól 4,008 évre vált): előtte egy nappal az arány még kb. 0,81 és 0,42
  assert.ok(r.all[1] >= 0.6 && r.all[1] <= 0.75, msg); assert.ok(r.all[3] >= 0.2 && r.all[3] <= 0.35, msg); for (const k of Object.keys(r.by)) if (k !== 'J') assert.equal(r.by[k].s[4], 0, `${k}: ${msg}`); // a bíráké a scotus.ts külön rendje (J1)
  assert.ok(r.all[0] > r.all[1] && r.all[2] > r.all[3], msg);
});

test('életpálya tisztségben: halál, lemondás, pártváltás a helyek moduljával; kitalált személynél is okkal naplózva', () => {
  const { w, us } = seated('palya'), a = P.create(w, { st: TX, party: 'USA-1', cu: 'a', key: 'G:TX@2026#1' })!; us.st[TX].off.G = { h: '', p: '', since: w.day };
  seat(w, 'G:TX', a.id, 'USA-1', { by: 'el', why: ['próbaok 1,0'] }); assert.equal(a.of, 'G:TX');
  P.setParty(w, a.id, 'USA-0', ['próbaok 2,0']); assert.equal(a.p, 'USA-0'); assert.ok(!('cu' in a)); assert.ok(stations(us, a.id).some((s) => s[1] === 'W')); assert.equal(P.partyOf(us, a.id), 'USA-0');
  P.setParty(w, a.id, '', ['próbaok 3,0'], 'USA-0'); assert.equal(a.cau, 'USA-0'); assert.throws(() => P.setParty(w, a.id, 'USA-9', ['x']));
  P.die(w, a.id); assert.equal(a.of, undefined); assert.equal(holder(us, 'G:TX')!.h, ''); assert.equal(stations(us, a.id).filter((s) => s[1] === 'Z').length, 1);
  const b = P.create(w, { st: TX, party: 'USA-1', key: 'G:TX@2026#2' })!; seat(w, 'G:TX', b.id, 'USA-1', { by: 'succ', why: ['próbaok'] });
  P.retire(w, b.id, ['próbaok']); assert.equal(holder(us, 'G:TX')!.h, ''); assert.equal(stations(us, b.id).filter((s) => s[1] === 'Q').length, 1);
  assert.equal(us.log.bad, 0); for (const e of us.log.e) { assert.ok(!e.t.includes(a.n) && !e.t.includes(b.n)); if (e.src === 'sim') assert.ok(e.why.length > 0); }
  // csak a saját szabályok: a próbaállapot nem teljes kezdőállapot
  assert.deepEqual(validate(w, 400).filter((m) => /^(people|core:(people|log|json))/.test(m)), []);
});

test('ismételhetőség: azonos mag azonos állapot; mentés és visszatöltés után a futás ugyanúgy folytatódik; valós személyhez semmi nem kerül', () => {
  const go = (cut: number): string => {
    let { w, us } = seated('ism'); const occ = Object.values(us.st).slice(0, 40);
    occ.forEach((u, i) => { u.off.AG = { h: '', p: '', since: w.day }; const p = P.create(w, { st: i, party: i % 2 ? 'USA-0' : 'USA-1', key: 'AG:' + u.id + '@2026', b: 1945 + i })!; seat(w, 'AG:' + u.id, p.id, p.p, { by: 'el', why: ['próba'], quiet: 1 }); });
    for (let i = 0; i < 200; i++) P.create(w, { st: i % 51, party: 'USA-0', key: 'x' + i });
    for (let m = 0; m < 180; m++) { if (m === cut) { w = JSON.parse(JSON.stringify(w)) as World; us = w.us!; } months(w, 1); }
    assert.equal(us.log.bad, 0);
    assert.deepEqual(validate(w, 400).filter((x) => /^(people|core:(people|log|json))/.test(x)), []);
    assert.deepEqual(Object.keys(us.ppl.r), []); assert.ok(!Object.keys(us.ppl.a).some((id) => !id.startsWith('f')));
    for (const e of us.log.e) assert.ok(!(e.a ?? []).some(P.isReal)); assert.ok(Object.values(us.ppl.a).some((p) => p.dead !== undefined));
    return JSON.stringify(us);
  };
  const a = go(-1); assert.equal(go(-1), a); assert.equal(go(77), a);
});
