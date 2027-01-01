/**
 * Homokozó (sandbox.ts): minden parancs a tulajdonos modul függvényein át hat, `user` forrású bejegyzést ír, megjelöli a világot (`us.sb`), és ép állapotot hagy (`validate` üres) – azonnal és a rákövetkező hónapokban is.
 * Valós személyt célzó parancs mindig elutasítva; az elutasított parancs nyom nélkül marad; azonos parancsok azonos világot adnak; a mentett és visszatöltött világ azonosan folytatja.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { iso, ymd } from '../src/core/calendar.ts';
import { initUs, usExec, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { OfficeKey, UsCommand } from '../src/usa/types.ts';
import { badPartyName } from '../src/usa/career.ts';
import { SB_CRISES, SB_EVENTS } from '../src/usa/sandbox.ts';
import { OF, stOf } from '../src/usa/office.ts';
import { chamber, holder, packedCh, tallyFed } from '../src/usa/seats.ts';
import { create, isReal, nameOf, person } from '../src/usa/people.ts';
import { fedRule, stRule } from '../src/usa/rules.ts';
import { nextDue } from '../src/usa/calendar.ts';
import { AMENDMENTS } from '../src/usa/evolution.ts';
import { lean } from '../src/usa/voters.ts';
import { realNames } from '../src/usa/data.ts';

setStrict(true);
const D = 'USA-0', R = 'USA-1', TX = stOf('TX'), PA = stOf('PA'), PR = stOf('PR');
const cache = new Map<string, string>();
/** Világ a magból a kezdőnap után `days` nappal (egyszer számolva). */
function world(days = 0): World {
  const id = String(days); let s = cache.get(id); if (!s) { let w: World; if (days === 0) { w = newGame({ seed: 'homok', mode: 'observer', country: 'HUN' }); initUs(w); } else { w = world(0); go(w, days); } cache.set(id, (s = JSON.stringify(w))); } return JSON.parse(s) as World;
}
const go = (w: World, n: number): void => { for (let i = 0; i < n; i++) labStep(w); };
const ok = (w: World, what = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${what}`);
/** Sikeres parancs: `null`, `user` bejegyzés, a világ megjelölve, ép állapot. */
function run(w: World, c: UsCommand): void {
  const n = w.us!.log.e.filter((e) => e.src === 'user').length; assert.equal(usExec(w, c), null, JSON.stringify(c)); assert.equal(w.us!.sb, 1); const L = w.us!.log.e.filter((e) => e.src === 'user'); assert.equal(L.length, n + 1, 'pontosan egy `user` bejegyzés: ' + JSON.stringify(c)); assert.ok(L.at(-1)!.why.length > 0); ok(w, JSON.stringify(c));
}
/** Elutasított parancs: magyar indok, változatlan állapot. */
function refuse(w: World, c: UsCommand, re: RegExp): void { const a = JSON.stringify(w), e = usExec(w, c); assert.ok(e !== null, 'el kellett volna utasítani: ' + JSON.stringify(c)); assert.match(e, re); assert.ok(JSON.stringify(w) === a, 'az elutasított parancs nyomot hagyott: ' + JSON.stringify(c)); }

test('valós személyt célzó parancs és nem dokumentált betöltő helye: mindig elutasítva', () => {
  const w = world(), us = w.us!, real = us.fed.hou.find((s) => isReal(s.h))!, of = OF.house(real.st, real.d), G = us.st.findIndex((u) => isReal(u.off.G?.h ?? '')); assert.ok(G >= 0);
  for (const x of [of, 'S:CA-1', OF.st('G', G), 'SU:CA-0', 'J:0'] as OfficeKey[]) { assert.ok(isReal(holder(us, x)!.h), x); refuse(w, { c: 'sb-seat', of: x, party: D }, /valós személy/); refuse(w, { c: 'sb-event', k: 'vacancy', of: x }, /valós személy/); }
  refuse(w, { c: 'sb-event', k: 'vacancy', of: 'P' }, /valós személy/); refuse(w, { c: 'sb-seat', of: 'SU:TX-0', party: R }, /nem nevezi meg/); refuse(w, { c: 'sb-seat', of: 'CC:0-0', party: D, pid: real.h }, /nem nevezi meg|[Vv]alós/);
  const v = world(1100); let free = ''; for (let i = 0; i < 9 && !free; i++) { const h = holder(v.us!, `CC:5-${i}`); if (h && h.lat) free = `CC:5-${i}`; } assert.ok(free); refuse(v, { c: 'sb-seat', of: free, party: D, pid: real.h }, /Valós személy/);
  const m = us.loc.city.findIndex((c) => isReal(c.m.h)); refuse(w, { c: 'sb-event', k: 'recall', of: 'M:' + m }, /valós személy/); refuse(w, { c: 'sb-event', k: 'crisis', sub: 'court' }, /valós személy/);
});

test('hibás bemenet: magyar indokkal, nyom nélkül', () => {
  const w = world(); const bad: [UsCommand, RegExp][] = [
    [{ c: 'sb-rule', scope: -1, key: 'nincs', v: 1 }, /Ismeretlen szabály/], [{ c: 'sb-rule', scope: 99, key: 'rcv', v: 1 }, /hatókör/], [{ c: 'sb-rule', scope: -1, key: 'scotus.size', v: 300 }, /Érvénytelen érték/], [{ c: 'sb-rule', scope: -1, key: 'house.size', v: 900 }, /legfeljebb 600/], [{ c: 'sb-rule', scope: TX, key: 'leg.l.seats', v: 50 }, /önmagában nem írható át/], [{ c: 'sb-rule', scope: -1, key: 'house.size', v: Number(fedRule(w, 'house.size')) }, /már most is/],
    [{ c: 'sb-rule', scope: -1, key: 'house.term', v: 1 }, /legalább két évre/], [{ c: 'sb-rule', scope: -1, key: 'pres.start', v: '02-20' }, /beiktatás napja/], [{ c: 'sb-seat', of: 'P', party: D }, /valós|választás/], [{ c: 'sb-seat', of: 'zz', party: D }, /Ismeretlen/], [{ c: 'sb-party', party: D }, /Meg kell adni/], [{ c: 'sb-party', party: 'x', org: 0.5 }, /párt/], [{ c: 'sb-party', party: D, pos: [0, 1, 2, 0] }, /négy szám/], [{ c: 'sb-party', party: D, org: 7 }, /0 és 1/],
    [{ c: 'sb-current', party: D, cu: 'zz', w: 0.5 }, /áramlat/], [{ c: 'sb-env', party: D, shift: 9 }, /közötti/], [{ c: 'sb-env', party: D, shift: NaN }, /közötti/], [{ c: 'sb-lean', party: D, shift: 0.2, st: PR }, /tagállamban/], [{ c: 'sb-ap', shift: 99 }, /közötti/], [{ c: 'sb-eco' }, /legalább egy/], [{ c: 'sb-eco', growth: 3 }, /közötti/],
    [{ c: 'sb-event', k: 'valami' }, /Ismeretlen esemény/], [{ c: 'sb-event', k: 'vacancy' }, /Meg kell adni/], [{ c: 'sb-event', k: 'redraw' }, /tagállamot/], [{ c: 'sb-event', k: 'amend', sub: 'nincs' }, /Ismeretlen/], [{ c: 'sb-event', k: 'movement', sub: 'nincs' }, /Ismeretlen/], [{ c: 'sb-event', k: 'split' }, /pártot/],
    [{ c: 'sb-found', name: realNames()[0], pos: [0.5, 0.5, 0.5, 0.5] }, /valós közszereplő/], [{ c: 'sb-found', name: 'A', pos: [0.5, 0.5, 0.5, 0.5] }, /karakter/], [{ c: 'sb-found', name: 'Rendes Párt', pos: [0.5] }, /négy/], [{ c: 'sb-admit', st: TX }, /már tagállam/]];
  for (const [c, re] of bad) refuse(w, c, re); assert.equal(w.us!.sb, undefined);
});

test('szabályok, pártok, hangulat, gazdaság: a parancs hat, és a következő hónapok is épek', () => {
  const w = world(), us = w.us!; const type = stRule(w, PA, 'prim.type') === 'o' ? 'c' : 'o'; run(w, { c: 'sb-rule', scope: PA, key: 'prim.type', v: type }); assert.equal(stRule(w, PA, 'prim.type'), type); assert.equal(us.log.e.at(-1)!.lv, 'S'); run(w, { c: 'sb-rule', scope: -1, key: 'scotus.size', v: 13 }); assert.equal(fedRule(w, 'scotus.size'), 13);
  const p = us.par[0], c = p.cur.filter((x) => x.end === undefined), other = c.map((x) => x.wb); run(w, { c: 'sb-current', party: D, cu: c[1].id, w: 0.6, mom: 0.5 }); assert.ok(Math.abs(c[1].wb - 0.6) < 0.01, 'a súly nem érte el a célt: ' + c[1].wb); assert.ok(Math.abs(p.cur.reduce((s, x) => s + x.wb, 0) - 1) < 0.01); assert.notDeepEqual(c.map((x) => x.wb), other); assert.equal(c[1].mom, 0.5);
  run(w, { c: 'sb-party', party: D, pos: p.pos.map((x) => Math.max(0, x - 0.05)) }); run(w, { c: 'sb-current', party: D, cu: c[0].id, pos: [0.2, 0.2, 0.3, 0.3] }); assert.deepEqual(c[0].pos, [0.2, 0.2, 0.3, 0.3]); const s0 = us.st[TX].org[D].s; run(w, { c: 'sb-party', party: D, org: Math.min(1, p.org + 0.2) }); assert.ok(us.st[TX].org[D].s > s0 + 0.15);
  const e0 = us.env.p[R]; run(w, { c: 'sb-env', party: R, shift: 0.4 }); assert.ok(us.env.p[R] > e0 + 0.3); const l0 = lean(w, 'st:' + TX); run(w, { c: 'sb-lean', party: D, shift: 0.5, st: TX }); assert.ok(lean(w, 'st:' + TX) > l0, 'a tagállam pártállása nem mozdult'); const a0 = us.env.ap; run(w, { c: 'sb-ap', shift: -20 }); assert.ok(us.env.ap < a0 - 5);
  run(w, { c: 'sb-eco', growth: -0.05, unemp: 0.1 }); assert.equal(w.countries.USA.eco.growth, -0.05); const id0 = us.par.length; run(w, { c: 'sb-found', name: 'Folyóvidéki Párt', pos: [0.4, 0.5, 0.5, 0.5] }); assert.equal(us.par.length, id0 + 1); assert.equal(us.par.at(-1)!.s, 'FP'); run(w, { c: 'sb-event', k: 'split', party: R }); assert.equal(us.par.at(-1)!.from, R);
  const v = JSON.parse(JSON.stringify(w)) as World; usLoad(v); for (let i = 0; i < 6; i++) { go(w, 30); ok(w); } go(v, 180); assert.ok(JSON.stringify(v) === JSON.stringify(w), 'a homokozó parancsai után mentett világ másként folytatja'); assert.equal(us.log.bad, 0);
});

test('kitalált személy ültetése: tömörített helyen azonnal, névvel követett tisztségben a következő napon, választás nélkül is a rendes úton', () => {
  const w = world(1100), us = w.us!; let leg = ''; const c = chamber(us, TX, 'L')!; for (let i = 0; i < c.n && !leg; i++) if (holder(us, `SL:TX-${i}`)!.lat && c.p[i] === us.par[1].ch) leg = `SL:TX-${i}`; run(w, { c: 'sb-seat', of: leg, party: D }); assert.equal(holder(us, leg)!.p, D); assert.ok(!isReal(holder(us, leg)!.h));
  let cc = ''; for (let i = 0; i < 9 && !cc; i++) if (holder(us, `CC:66-${i}`)?.lat) cc = `CC:66-${i}`; run(w, { c: 'sb-seat', of: cc, party: R }); assert.equal(packedCh(us, cc), 'B'); const h = us.fed.hou.find((s) => s.h && !isReal(s.h) && s.p === R)!; assert.ok(h, 'nincs kitalált képviselő'); const of = OF.house(h.st, h.d), was = h.h, t0 = tallyFed(us, 'H').seats[D]; run(w, { c: 'sb-seat', of, party: D }); assert.equal(holder(us, of)!.h, was); go(w, 1); ok(w); assert.notEqual(holder(us, of)!.h, was); assert.equal(holder(us, of)!.p, D); assert.equal(tallyFed(us, 'H').seats[D], t0 + 1);
  const cab = us.fed.cab.find((x) => x.h && !isReal(x.h)); if (cab) { run(w, { c: 'sb-seat', of: 'C:' + cab.k, party: R }); go(w, 1); ok(w); assert.equal(person(us, us.fed.cab.find((x) => x.k === cab.k)!.h)!.p, R); } const G = us.st.findIndex((u) => u.k === 'state' && !!u.off.G.h && !isReal(u.off.G.h)); assert.ok(G >= 0, 'nincs kitalált kormányzó'); const pid = create(w, { st: G, party: D, key: 'G:TX@proba', b: 1975 })!.id;
  refuse(w, { c: 'sb-seat', of: OF.st('G', G), party: R, pid }, /pártja más/); run(w, { c: 'sb-seat', of: OF.st('G', G), party: D, pid }); go(w, 1); assert.equal(us.st[G].off.G.h, pid); for (let i = 0; i < 4; i++) { go(w, 30); ok(w); }
});

test('események: megüresedés, népszámlálás, újrarajzolás, válság, mozgalom, módosítás, felvétel', () => {
  const w = world(1100), us = w.us!; const s = us.fed.hou.find((x) => x.h && !isReal(x.h))!, of = OF.house(s.st, s.d); run(w, { c: 'sb-event', k: 'vacancy', of }); assert.equal(holder(us, of)!.h, ''); refuse(w, { c: 'sb-event', k: 'vacancy', of }, /már betöltetlen/);
  refuse(w, { c: 'sb-event', k: 'census' }, /folyamatban/); /* 2030-ban a rendes népszámlálás már a naptárban áll */ run(w, { c: 'sb-event', k: 'crisis' }); assert.equal(us.evo.cr!.k, 'ec'); refuse(w, { c: 'sb-event', k: 'crisis' }, /Már folyamatban/); const q0 = us.evo.q.court ?? 0; run(w, { c: 'sb-event', k: 'movement', sub: 'court' }); assert.ok(us.evo.q.court > q0);
  /* a próba olyan területet választ, ahol még nem folyik felvételi eljárás: a modell a saját pályáján maga is elindíthatja (ott a parancs elutasítása a helyes válasz) */
  const busy = (st: number): boolean => us.evo.adm.some((x) => x.st === st && (x.stg === 'vote' || x.stg === 'act')), T = [PR, ...us.st.map((_, i) => i).filter((i) => i !== PR && us.st[i].k !== 'state' && us.st[i].id !== 'DC')].find((st) => !busy(st)); assert.ok(T !== undefined, 'minden területen folyik felvételi eljárás');
  if (T !== PR) refuse(w, { c: 'sb-admit', st: PR }, /folyamatban/);
  run(w, { c: 'sb-admit', st: T! }); assert.equal(us.evo.adm.at(-1)!.stg, 'vote'); assert.equal(us.evo.adm.at(-1)!.st, T); refuse(w, { c: 'sb-admit', st: T! }, /folyamatban/); let k = 0; for (let st = 0; st < 51 && !k; st++) if (usExec(w, { c: 'sb-event', k: 'redraw', st }) === null) k = 1; assert.ok(k, 'egyik tagállamban sem indítható újrarajzolás'); ok(w); run(w, { c: 'sb-event', k: 'amend', sub: amendKey(w) });
  const m = us.loc.city.findIndex((c, i) => !c.al && c.m.h !== '' && !isReal(c.m.h) && c.m.h !== '?' && usExec(w, { c: 'sb-event', k: 'recall', of: 'M:' + i }) === null); assert.ok(m >= 0, 'egyik városban sem írható ki visszahívás'); for (let i = 0; i < 14; i++) { go(w, 30); ok(w); } assert.ok(holder(us, of)!.h || us.fed.hou.find((x) => OF.house(x.st, x.d) === of)?.sp !== undefined || nextDue(us, 'gen') > 0); assert.ok(Object.keys(SB_EVENTS).length >= 8 && Object.keys(SB_CRISES).length === 5); assert.equal(us.log.bad, 0);
});
/** Az első módosítás, amelynek a javaslata most előterjeszthető. */
function amendKey(w: World): string { for (const k of KEYS) { const v = JSON.parse(JSON.stringify(w)) as World; if (usExec(v, { c: 'sb-event', k: 'amend', sub: k }) === null) return k; } throw new Error('egyik módosítás sem terjeszthető elő'); }
const KEYS = Object.keys(AMENDMENTS);

test('rendkívüli népszámlálás: a mandátumok újraosztása és a körzetrajzolás a rendes úton következik, a következő rendes népszámlálás tíz évvel később esedékes', () => {
  const w = world(), us = w.us!, y = ymd(w.day).y; run(w, { c: 'sb-event', k: 'census' }); go(w, 1); ok(w); assert.equal(us.geo.cen, y); assert.ok(nextDue(us, 'apport') > 0); refuse(w, { c: 'sb-event', k: 'census' }, /folyamatban/); for (let i = 0; i < 26; i++) { go(w, 30); if (i % 3 === 0) ok(w); } assert.ok(us.log.e.some((e) => e.k === 'census' && e.t.startsWith('A képviselőházi helyek újraelosztása'))); assert.equal(nextDue(us, 'census'), 0); assert.equal(us.fed.hou.length, 435);
});

test('azonos parancssor azonos világot ad; a homokozó a játékos helyét nem érinti', () => {
  const C: UsCommand[] = [{ c: 'sb-env', party: D, shift: -0.3 }, { c: 'sb-rule', scope: -1, key: 'pres.limit', v: 0 }, { c: 'sb-event', k: 'movement', sub: 'ec' }, { c: 'sb-found', name: 'Hegyvidéki Lista', pos: [0.3, 0.6, 0.5, 0.4], only: PA }], play = (): World => { const w = world(); for (const c of C) { run(w, c); go(w, 25); } return w; }; assert.ok(JSON.stringify(play()) === JSON.stringify(play()));
  const w = world(); assert.equal(usExec(w, { c: 'start', lv: 'L', st: PA, party: D, name: 'Teszt Elek', sx: 0, b: 1980, of: 'CC:5-0' }), null); refuse(w, { c: 'sb-seat', of: 'CC:5-0', party: D }, /játékos/); refuse(w, { c: 'sb-event', k: 'vacancy', of: 'CC:5-0' }, /játékos/); run(w, { c: 'sb-ap', shift: 5 }); go(w, 20); ok(w);
});

test('új párt neve: valós vezető tisztségviselő neve semmilyen alakban, létező vagy dokumentált párté sem adható', () => {
  const w = world(), us = w.us!, pos = [0.5, 0.5, 0.5, 0.5]; for (const h of [us.fed.pres.h, us.fed.lead.spk, us.st[4].off.G.h]) { const L = nameOf(us, h).split(' '), a = L[0], b = L[L.length - 1]; for (const n of [`${a} ${b} Párt`, `${b} Párt`, `${b}ista Mozgalom`, `${b} ${a} Pártja`, `${a} ${b} pártja`.toLowerCase(), `${b}ért Összefogás`]) refuse(w, { c: 'sb-found', name: n, pos }, /valós közszereplő/); }
  for (const n of [us.par[0].n, us.par[1].n.toLowerCase(), 'Republikánus Pártja', 'Democratic Party', 'Zöld Párt', 'Méltóság Projekt']) refuse(w, { c: 'sb-found', name: n, pos }, /már létezik/); refuse(w, { c: 'sb-found', name: 'Párt', pos }, /megkülönböztető/); for (const n of ['Új Demokrata Párt', 'Polgári Összefogás', 'Haladás és Rend']) assert.equal(badPartyName(us, n), null, n);
});
