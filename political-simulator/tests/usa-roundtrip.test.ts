/**
 * Azonosság a teljes modellel: két egyforma világ nyolc évig bájtra azonos; a kényes pillanatokban (kormányzati leállás, függő megerősítés, nyitott elektori eljárás, népszámlálás és mandátumelosztás között, elfogadott, de még
 * nem hatályos körzetbeosztás, alkotmánymódosítás megerősítése közben) mentett és betöltött, illetve lemásolt (structuredClone) világ ugyanúgy folytatódik.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { UsState } from '../src/usa/types.ts';
import { startAmendment } from '../src/usa/evolution.ts';

setStrict(true);
/** Induló világ egy, a Kongresszus által (a próba kedvéért) elfogadott, megerősítés alatt álló módosítással. */
function start(seed: string): World {
  const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); while (w.day < dayOf(2027, 2, 1)) labStep(w);
  const us = w.us!, a = startAmendment(w, 'term.cong', 'congress', us.par[0].id, ['próba 1'])!, m = us.fed.msr.find((x) => x.ref === a.id)!; us.fed.msr = us.fed.msr.filter((x) => x !== m); m.st = 'done'; m.res = 'ok'; m.d1 = w.day; us.fed.done.push(m); let next = 0; for (const x of us.fed.msr) if (!next || x.due < next) next = x.due; us.x!.congress!.next = next; run('law', w, m.id); assert.equal(a.stg, 'rat'); return w;
}
const MOMENTS: [string, (us: UsState, day: number) => boolean][] = [
  ['megerősítés alatt álló alkotmánymódosítás', (us, d) => us.evo.am.some((a) => a.stg === 'rat' && a.rat.length > 0) && ymd(d).d === 17], ['kormányzati leállás', (us) => us.fed.bud.shut !== undefined], ['függő megerősítés', (us) => us.fed.msr.some((m) => m.k === 'nom' && m.st === 'cl')],
  ['nyitott elektori eljárás', (us, d) => us.el.ec !== undefined && us.el.ec.stg === 'cert' && ymd(d).d === 12], ['népszámlálás és mandátumelosztás között', (us, d) => us.geo.cen === 2030 && us.st.every((u) => u.hsN === undefined) && ymd(d).m === 11],
  ['elfogadott, nem hatályos beosztás', (us, d) => us.geo.nx !== undefined && us.geo.nx.cd.y === 2032 && us.geo.rd.length < 40 && ymd(d).m > 5], ['a választás napja előtt az új beosztással', (us, d) => us.geo.nx !== undefined && d === dayOf(2032, 10, 30)],
];

test('két egyforma világ nyolc évig bájtra azonos; mentés-betöltés és másolat a kényes pillanatokban ugyanúgy folytatódik', (t) => {
  const a = start('usa-rt-1'), b = start('usa-rt-1'), end = dayOf(2035, 1, 20), left = new Set(MOMENTS.map((m) => m[0])), marks: { what: string; json: World; clone: World; to: number }[] = []; assert.equal(JSON.stringify(a), JSON.stringify(b));
  while (a.day < end) {
    labStep(a); labStep(b); const us = a.us!;
    for (const [what, at] of MOMENTS) if (left.has(what) && at(us, a.day)) { left.delete(what); const json = JSON.parse(JSON.stringify(a)) as World; usLoad(json); assert.equal(JSON.stringify(json.us), JSON.stringify(us), what + ': a pótlás ép állapoton nem változtat'); marks.push({ what: `${what} (${iso(a.day)})`, json, clone: structuredClone(a), to: a.day + 75 }); }
    for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]; if (m.to > a.day && a.day < end) continue; const want = JSON.stringify(a); while (m.json.day < a.day) labStep(m.json); assert.equal(JSON.stringify(m.json), want, m.what + ': mentésből'); while (m.clone.day < a.day) labStep(m.clone); assert.equal(JSON.stringify(m.clone), want, m.what + ': másolatból'); t.diagnostic(m.what); marks.splice(i, 1); }
    if (ymd(a.day).d === 1 && ymd(a.day).m % 3 === 1) assert.equal(JSON.stringify(a), JSON.stringify(b), iso(a.day));
  }
  assert.equal(JSON.stringify(a), JSON.stringify(b)); assert.deepEqual([...left], []); assert.equal(marks.length, 0); assert.equal(a.us!.log.bad, 0); assert.deepEqual(validate(a), []);
});
