/**
 * A játékos lakója a motorban (src/usa/fiction-bridge.ts: markMe, ownSeat, mortal; fiction-cmd.ts: fic-me, fic-new; lead.md L9.2): a motor nem vonultatja vissza, nem ritkítja ki, nem indítja újra, nem kéri fel és nem lépteti vissza;
 * ugyanaz a lakó jelölés nélkül mindezt megtapasztalja. A jelölés a lakó halálakor megszűnik, új lakó választásakor átkerül. A próbák a lakót az állapotából választják; név és kulcs nem szerepel bennük.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usExec, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { UsPerson } from '../src/usa/types.ts';
import { keys } from '../src/usa/util.ts';
import { create, person as personOf, prune } from '../src/usa/people.ts';
import { AP_GEN, emerge, enter, open, raceOf } from '../src/usa/race.ts';
import { holder } from '../src/usa/seats.ts';
import { nextRegular } from '../src/usa/rules.ts';
import { countyCols } from '../src/usa/data.ts';
import { ageOf, hasRole, signOf, type FicState, type Rid } from '../src/usa/fiction-types.ts';
import { FICTIONS } from '../src/usa/fiction-data.ts';
import { districts, enterRace, mortal, person, syncPeople } from '../src/usa/fiction-bridge.ts';
import { ctxLive } from '../src/usa/fiction.ts';

setStrict(true); assert.ok(AP_GEN > 0);
const ID = keys(FICTIONS).at(-1)!, town = (w: World): FicState => w.us!.x!.fiction!, load = (s: string): World => { const w = JSON.parse(s) as World; usLoad(w); return w; };
let base = ''; function world(): World { if (!base) { const w = newGame({ seed: 'enyem', mode: 'observer', country: 'HUN' }); initUs(w, { fic: { id: ID } }); base = JSON.stringify(w); } return load(base); }
/** Közéleti szerep és motorbeli személy nélküli, helyben élő, dolgozó felnőtt; a legfiatalabb a megadott sávban. */
const pick = (w: World, lo = 32, hi = 45): Rid => { const S = town(w), i = keys(S.r).filter((k) => S.r[k].loc < 0 && S.r[k].st === 'a' && S.r[k].pid === undefined && !hasRole(S, k) && ageOf(S.r[k], w.day) >= lo && ageOf(S.r[k], w.day) <= hi).sort((a, b) => S.r[b].b - S.r[a].b)[0]; assert.ok(i, 'nincs megfelelő lakó'); return i; };
const marks = (w: World): UsPerson[] => Object.values(w.us!.ppl.a).filter((p) => p.me === 1);
/** A lakó személye, a jelöléssel vagy anélkül; erős, törekvő, ismert: a motor szívesen kérné fel. */
function setup(mark: boolean, amb = 0.95, q = 1): { w: World; S: FicState; i: Rid; p: UsPerson } {
  const w = world(), S = town(w), i = pick(w); S.r[i].g = signOf(amb) + S.r[i].g.slice(1); if (mark) assert.equal(usExec(w, { c: 'fic-me', r: i }), null); const p = personOf(w.us!, person(w, S, i)!)!; assert.equal(p.me, mark ? 1 : undefined); p.q = q; p.fame = 0.6; assert.deepEqual(validate(w), []); return { w, S, i, p };
}
const stands = (w: World, pid: string): boolean => w.us!.el.races.some((r) => r.stg !== 'done' && r.c.some((c) => c.p === pid && c.out === undefined));

test('tíz év: a játékos lakója csak a játékos döntésére indul; a saját tisztségéért bejelentés nélkül nem, azzal igen; jelölés nélkül a motor maga indítja újra', () => {
  const seat = (mark: boolean): ReturnType<typeof setup> & { of: string } => {
    const x = setup(mark), { w, S, i, p } = x, of = `CB:${S.o.host}-1`; assert.equal(mark ? usExec(w, { c: 'fic-run', of }) : enterRace(w, S, i, of), null); const end = dayOf(2028, 1, 15);
    while (w.day < end) { labStep(w); const r = raceOf(w.us!, of); if (r) for (const c of r.c) if (c.p[0] === 'f') { c.q = c.p === p.id ? 1 : -1; c.m = c.p === p.id ? 60 : -60; } } assert.equal(p.of, of); assert.equal(S.r[i].ek, of); return { ...x, of };
  };
  const a = seat(true), { w, S, i, p, of } = a, next = nextRegular(w, of, w.day), term = ymd(next).y; assert.ok(term > 2027 && term < 2036); let copy = '', ran = false; const car0 = p.car.length;
  while (w.day < dayOf(2037, 1, 10) && S.r[i]) {
    labStep(w); if (ymd(w.day).d !== 1) continue; assert.deepEqual(validate(w), [], iso(w.day)); assert.deepEqual(marks(w).map((x) => x.id), [p.id], iso(w.day)); assert.equal(p.out, undefined, 'visszavonult: ' + iso(w.day)); assert.equal(personOf(w.us!, p.id), p, 'kiesett a tárból');
    if (stands(w, p.id)) { ran = true; assert.equal(raceOf(w.us!, of)?.c.some((c) => c.p === p.id && c.out === undefined), true, 'más versenyben áll'); if (!copy) copy = JSON.stringify(w); } if (w.day > next) assert.ok(!stands(w, p.id), 'a motor indította: ' + iso(w.day));
  }
  assert.ok(w.day > dayOf(2036, 12, 1), 'a lakó megélte a tíz évet'); assert.ok(ran && copy, 'a hely versenye megnyílt'); assert.equal(p.of, undefined); assert.equal(S.r[i].ek, undefined); assert.notEqual(holder(w.us!, of)?.h, p.id); assert.equal(S.c['br.stay0'], 1); assert.ok(!S.L.some((l) => l.k === 'elect' && l.r?.[0] === i && l.d >= dayOf(2028, 2, 1)));
  assert.ok(p.car.slice(car0).every((s) => !'ERDP'.includes(s[1])), 'indult: ' + JSON.stringify(p.car)); assert.equal(S.r[i].run, undefined);
  // bejelentett újraindulás: ugyanabból az állapotból a zárás után is a mezőnyben áll, kétszer nem jelenthető be; betöltött másolaton
  const v = load(copy), V = town(v), q = personOf(v.us!, p.id)!; assert.equal(usExec(v, { c: 'fic-run', of }), null); const id = raceOf(v.us!, of)!.id; assert.equal(V.re, id); assert.match(usExec(v, { c: 'fic-run', of })!, /már bejelentetted/); q.q = 1; const day = raceOf(v.us!, of)!.day;
  while (v.day < day - 1) labStep(v); assert.ok(raceOf(v.us!, of)!.c.some((c) => c.p === q.id && c.inc && c.w === 1) || q.car.some((s) => s[1] === 'P'), 'a bejelentett lakó a mezőnyben'); assert.equal(V.c['br.stay0'], undefined);
  // jelölés nélkül a motor dönt: a hivatalban lévő lakó magától újra a mezőnyben áll, vagy a tömeges döntés tartja meg a helyén
  const b = seat(false); while (b.w.day < dayOf(term + 1, 2, 2)) { labStep(b.w); if (stands(b.w, b.p.id)) break; } assert.ok(stands(b.w, b.p.id) || b.p.car.some((s) => 'ERDP'.includes(s[1]) && s[0] >= next), 'a motor nem indította újra: ' + JSON.stringify(b.p.car)); assert.equal(b.S.c['br.stay0'], undefined);
});

test('tétlenség és ritkítás: a jelöletlen lakót a motor visszavonultatja, a jelöltet nem; a hivatkozás nélküli személy kiesik a tárból, a megjelölt nem', () => {
  const idle = (mark: boolean): UsPerson => { const { w, p } = setup(mark); p.seen = w.day - 9 * 366; const end = w.day + 40; while (w.day < end) { labStep(w); } return p; }; assert.notEqual(idle(false).out, undefined); assert.equal(idle(true).out, undefined);
  const { w, S, i, p } = setup(true), us = w.us!, st = countyCols().st[S.o.host]; for (let k = 0; k < 700; k++) create(w, { st, party: us.env.top[k % 2], key: 'tomeg' + k }); const free = create(w, { st, party: us.env.top[0], key: 'arva', fic: 1, fame: 0, q: -1 })!; for (const x of Object.values(us.ppl.a)) if (x.of === undefined) x.seen = w.day - 700; p.fame = 0; p.q = -1; free.seen = p.seen = w.day - 1400;
  delete S.r[i].pid; assert.ok(prune(w) > 100); assert.equal(personOf(us, free.id), undefined); assert.equal(personOf(us, p.id), p, 'a megjelölt személy a lakó hivatkozása nélkül is marad');
});

test('felkérés: a párt a jelöletlen lakót jelöltnek állítja, a játékosét nem', () => {
  const asked = (mark: boolean): boolean => { const { w, S, p } = setup(mark), us = w.us!, of = `CB:${S.o.host}-2`; let hit = false; const s = JSON.stringify(w); for (let k = 0; k < 12 && !hit; k++) { const v = load(s); v.us!.seed = 'felkeres' + k; hit = emerge(v, of, p.p || us.env.top[0], 6, dayOf(2027, 11, 2)).includes(p.id); } return hit; };
  assert.equal(asked(false), true); assert.equal(asked(true), false);
});

test('visszalépés: zsúfolt mezőnyben az esélytelen lakót a motor visszalépteti, a játékosét nem', () => {
  const kept = (mark: boolean): boolean => {
    const { w, S, i, p } = setup(mark, 0, -1), us = w.us!, st = countyCols().st[S.o.host]; while (w.day < dayOf(2028, 1, 4)) labStep(w); if (p.of || S.r[i].run) assert.fail('a próba lakója foglalt'); const of = `H:${us.st[st].id}-${districts(w, S).cd}`, r = raceOf(us, of) ?? open(w, of, nextRegular(w, of, w.day), { force: 1 })!; if (p.p === '') p.p = us.env.top[0];
    /* öt erős párttárs: a lakó állása így biztosan a visszaléptetés 7%-os küszöbe alatt marad (három mellett 6,5–7,7% volt, a mezőny többi tagjától függően) */
    for (let k = 0; k < 5; k++) enter(w, r, create(w, { st, party: p.p, home: S.o.host, key: 'eros' + k, b: 1975 })!.id, p.p, { q: 1, m: 60 }); assert.equal(enterRace(w, S, i, of), null); p.q = -1; p.fame = 0; const c = r.c.find((x) => x.p === p.id)!; c.q = -1; c.m = -60; while (r.stg === 'field') { if (c.out !== undefined) return false; labStep(w); } return true;
  }; assert.equal(kept(true), true); assert.equal(kept(false), false);
});

test('a jelölés a lakó halálával megszűnik, új lakó választásakor átkerül; új szereplő személye a létrejöttekor kapja meg', () => {
  const { w, S, i, p } = setup(true), us = w.us!, seed = us.seed; S.r[i].b = dayOf(1935, 1, 1); let k = 0; for (; k < 200 && p.dead === undefined; k++) { us.seed = 'halando' + k; mortal(w, ctxLive(w, S)); } us.seed = seed; assert.ok(k > 5 && p.dead === w.day, 'a halandóság sorsolása: ' + k); assert.deepEqual(syncPeople(w, ctxLive(w, S)).dead, [i]); assert.deepEqual(marks(w), []);
  while (ymd(w.day).d !== 1 || S.r[i]) labStep(w); assert.ok(S.a.some((o) => o.i === i)); assert.deepEqual(validate(w), []); const j = keys(S.r).find((x) => S.r[x].pid !== undefined && ageOf(S.r[x], w.day) >= 25)!; assert.equal(usExec(w, { c: 'fic-me', r: j }), null); assert.deepEqual(marks(w).map((x) => x.id), [S.r[j].pid]); assert.deepEqual(validate(w), []);
  // a személy nélküli lakó választása a régi jelölést leveszi; az új személy a létrejöttekor kapja meg
  delete S.me; const z = pick(w, 25, 60); assert.equal(usExec(w, { c: 'fic-me', r: z }), null); assert.deepEqual(marks(w), []); const id = person(w, S, z)!; assert.deepEqual(marks(w).map((x) => x.id), [id]); assert.deepEqual(validate(w), []);
  // az ellenőrző észreveszi a hiányzó és az idegen jelölést
  delete personOf(us, id)!.me; assert.ok(validate(w).some((m) => /jelölése hiányzik/.test(m))); personOf(us, S.r[j].pid!)!.me = 1; assert.ok(validate(w).some((m) => /nem a kiválasztott lakó/.test(m)));
  const v = world(), V = town(v); for (const x of keys(V.r).filter((k) => V.r[k].org === 'g' && !hasRole(V, k) && V.r[k].pid === undefined && !V.r[k].pr).slice(0, 2)) delete V.r[x]; assert.equal(usExec(v, { c: 'fic-new', n: 'Próba Lakó', sx: 1, b: dayOf(1990, 5, 5) }), null); const n = person(v, V, V.me!)!; assert.deepEqual(marks(v).map((x) => x.id), [n]); assert.equal(personOf(v.us!, n)!.n, 'Próba Lakó');
});

test('egyszerre egy saját szereplő: futó országos pálya mellett nincs saját lakó, élő saját lakó mellett nem indul országos pálya', () => {
  const START = (x: World) => ({ c: 'start', lv: 'L', st: countyCols().st[town(x).o.host], party: x.us!.env.top[0], name: 'Teszt Elek', sx: 0, b: 1985 }) as const;
  /* 1. országos pálya fut: a lakó választása és létrehozása elutasítva, a világ változatlan, a jelölés az országos szereplőnél marad */
  const w = world(), i = pick(w); assert.equal(usExec(w, START(w)), null); const me = marks(w); assert.equal(me.length, 1); const snap = JSON.stringify(w);
  for (const c of [{ c: 'fic-me', r: i }, { c: 'fic-new', n: 'Próba Anna', sx: 1, b: dayOf(1990, 5, 5) }] as const) { assert.match(usExec(w, c) ?? '', /egyszerre egy saját szereplő/); assert.equal(JSON.stringify(w), snap); }
  assert.deepEqual(marks(w).map((p) => p.id), me.map((p) => p.id)); assert.deepEqual(validate(w), []);
  /* 2. él a saját lakó: országos pálya nem indul, a világ változatlan */
  const v = world(), j = pick(v); assert.equal(usExec(v, { c: 'fic-me', r: j }), null); const s2 = JSON.stringify(v); assert.match(usExec(v, START(v)) ?? '', /egyszerre egy saját szereplő/); assert.equal(JSON.stringify(v), s2); assert.equal(v.player?.us, undefined);
  /* 3. saját lakó nélkül az országos pálya a modul mellett is elindul */
  const u = world(); assert.equal(usExec(u, START(u)), null); assert.deepEqual(validate(u), []);
});
