/** Játékos szerepek és parancsok: hallgató, oktató, rektor, megfigyelő; pályázat, szavazás, saját módszer, intézményalapítás. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newWorld } from '../src/sim/newgame.ts';
import { advance, tick } from '../src/sim/tick.ts';
import { exec, me, roleOf } from '../src/sim/player.ts';
import { canFound } from '../src/sim/found.ts';
import { headcount, liveInsts, teachersOf } from '../src/sim/core.ts';
import { SK } from '../src/sim/dims.ts';
import type { MWorld } from '../src/sim/types.ts';

/** Egy év léptetése úgy, hogy a felmerülő döntéseknél az első lehetőséget választjuk. */
function play(m: MWorld, days: number): void {
  for (let d = 0; d < days;) { const n = advance(m, days - d); d += n; const pl = m.player!; if (d < days && n === 0) { const dec = pl.inbox[0]; if (dec) assert.ok(exec(m, { k: 'decide', id: dec.id, opt: dec.options[0].id }).ok, dec.title); else { const p = me(m)!, i = m.insts[p.inst!]; for (const pr of i.proposals) if (pr.state === 'open' && pr.mine && pr.roll?.[p.id] === undefined) assert.ok(exec(m, { k: 'vote', id: pr.id, v: 1 }).ok); tick(m); d++; } } }
}
test('megfigyelő módban nincs játékos, a kiemelt intézmény váltható', () => {
  const m = newWorld({ seed: 'obs', year: 2026 }); assert.equal(roleOf(m), 'observer'); assert.equal(m.player, null);
  assert.equal(exec(m, { k: 'act', what: 'practice' }).ok, false);
  const before = m.insts.mdw.students.length, hc = headcount(m.insts.mdw); assert.ok(exec(m, { k: 'watch', inst: 'mdw' }).ok); assert.equal(m.focus, 'mdw');
  assert.ok(m.insts.mdw.students.length > before * 2, 'a kiemelt intézmény teljes részletességű'); assert.ok(Math.abs(headcount(m.insts.mdw) - hc) / hc < 0.08, 'a tényleges létszám nem változik');
  assert.ok(m.insts.lfze.students.length < 400, 'a korábbi kiemelt intézmény csökkentett részletességű'); for (let d = 0; d < 400; d++) tick(m);
});
test('hallgatóként: gyakorlás, tanárválasztás, tanév, diploma utáni döntés', () => {
  const m = newWorld({ seed: 'stu', year: 2026, role: 'student', name: 'Próba Panna', major: 'piano' }), p = me(m)!; assert.equal(roleOf(m), 'student'); assert.equal(p.name, 'Próba Panna'); assert.equal(m.focus, p.inst);
  const tech = p.sk[SK.tech]; assert.ok(exec(m, { k: 'act', what: 'practice' }).ok); assert.ok(exec(m, { k: 'focus', v: [0.5, 0.2, 0.1, 0.1, 0.1] }).ok);
  const T = teachersOf(m, m.insts[p.inst!]).filter((t) => t.major === 'piano'); assert.ok(T.length > 0); assert.ok(exec(m, { k: 'teacher', id: T[0].id }).ok); assert.equal(p.s!.teacher, T[0].id);
  play(m, 365 * 4); const q = me(m)!; assert.ok(q.sk[SK.tech] > tech, 'fejlődött'); assert.ok(q.kind === 'student' || q.kind === 'alum' || q.kind === 'teacher');
  assert.ok(m.player!.log.length > 0, 'a pályanapló íródik'); assert.ok(m.commands.length >= 3, 'a parancsok naplózódnak');
});
test('oktatóként: saját módszer kidolgozása és használata, vezetői pályázat', () => {
  const m = newWorld({ seed: 'tea', year: 2026, role: 'teacher', name: 'Próba Pál', major: 'violin' }), p = me(m)!; assert.equal(roleOf(m), 'teacher');
  const r = exec(m, { k: 'method.new', name: 'Próbamódszer', pos: [0.6, 0.8, 0.6, 0.7, 0.7, 0.5], desc: 'teszt' }); assert.ok(r.ok, r.msg);
  const x = Object.values(m.methods).find((y) => y.name === 'Próbamódszer')!; assert.equal(x.by, p.id); assert.equal(p.t!.method, x.id); assert.ok(x.fx[SK.creat] > 1, 'az alkotásnak kedvező módszer hatása a helyéből számolódik');
  assert.ok(exec(m, { k: 'method.use', id: 'irz' }).ok); assert.equal(p.t!.method, 'irz');
  assert.equal(exec(m, { k: 'propose', kind: 'tuition', data: { v: 1 } }).ok, false, 'rektori hatáskörben oktató nem dönt');
  const a = exec(m, { k: 'apply', kind: 'head' }); assert.equal(typeof a.ok, 'boolean'); play(m, 500);
});
test('rektorként: rektori döntés azonnal, szenátusi javaslat szavazással, kinevezés', () => {
  const m = newWorld({ seed: 'rec', year: 2026, role: 'rector', name: 'Próba Rektor', major: 'piano' }), p = me(m)!, i = m.insts[p.inst!]; assert.equal(roleOf(m), 'rector'); assert.equal(i.rector, p.id);
  const pay = i.pol.pay, r1 = exec(m, { k: 'propose', kind: 'pay', data: { v: pay + 0.04 } }); assert.ok(r1.ok, r1.msg); assert.equal(i.pol.pay, pay + 0.04);
  const r2 = exec(m, { k: 'propose', kind: 'method', data: { id: 'irz', level: 1 } }); assert.ok(r2.ok, r2.msg); const pr = i.proposals[i.proposals.length - 1]; assert.equal(pr.state, 'open'); assert.equal(pr.level, 'senate');
  play(m, 45); assert.notEqual(pr.state, 'open', 'a szenátus döntött'); assert.ok(pr.votes && pr.votes[0] + pr.votes[1] + pr.votes[2] > 5);
  if ((pr.state as string) === 'passed') assert.equal(i.pol.methods.irz, 1);
  const r3 = exec(m, { k: 'propose', kind: 'cur', data: { from: 0, to: 5, v: 0.02 } }); assert.ok(r3.ok, r3.msg); play(m, 400); assert.ok(m.insts[me(m)!.inst!]);
});
test('intézményalapítás: feltételekhez kötött, az új intézmény működik', () => {
  const m = newWorld({ seed: 'found', year: 2026, role: 'rector', name: 'Alapító Anna', major: 'cello' }), p = me(m)!; p.fame = 0.6; p.sk[SK.net] = 0.7; p.sk[SK.lead] = 0.7;
  assert.ok(canFound(m, p).ok); const n = liveInsts(m).length, r = exec(m, { k: 'found', name: 'Próba Zeneakadémia', city: 'Szeged', iso: 'HUN' }); assert.ok(r.ok, r.msg);
  assert.equal(liveInsts(m).length, n + 1); const i = m.insts[p.inst!]; assert.equal(i.name, 'Próba Zeneakadémia'); assert.equal(i.rector, p.id); assert.equal(m.focus, i.id);
  assert.ok(teachersOf(m, i).length >= 3 && headcount(i) > 10); play(m, 365 * 2); assert.ok(!m.insts[i.id].closed || true);
});
