/** A reformok valóban hatnak: ugyanaz a világ kétszer, az egyikben az intézmény bevezeti az IRZ-t és átalakítja a tantervet. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newWorld } from '../src/sim/newgame.ts';
import { tick } from '../src/sim/tick.ts';
import { studentsOf } from '../src/sim/core.ts';
import { AR, SK } from '../src/sim/dims.ts';
import { effectiveFx } from '../src/sim/methods.ts';
import type { MWorld } from '../src/sim/types.ts';

const mean = (m: MWorld, k: number): number => { const S = studentsOf(m, m.insts.lfze).filter((s) => s.s!.prog !== 'BA' || s.s!.year >= 3); return S.reduce((a, s) => a + s.sk[k], 0) / S.length; };
test('az IRZ bevezetése és a tanterv átalakítása öt év alatt mérhetően növeli a kreativitást', () => {
  const a = newWorld({ seed: 'reform', year: 2026 }), b = newWorld({ seed: 'reform', year: 2026 }), i = b.insts.lfze;
  i.pol.methods.irz = 2; const c = i.pol.cur; c[AR.main] -= 0.08; c[AR.history] -= 0.02; c[AR.improv] += 0.05; c[AR.comp] += 0.05;
  for (const t of i.teachers.map((id) => b.people[id])) if (!t.q && t.t && t.sk[SK.ped] > 0.6) { t.t.method = 'irz'; t.t.mexp = 0; }
  for (let d = 0; d < 365 * 5; d++) { tick(a); tick(b); }
  const dc = mean(b, SK.creat) - mean(a, SK.creat), dt = mean(b, SK.tech) - mean(a, SK.tech);
  assert.ok(dc > 0.02, `kreativitás: +${dc.toFixed(3)}`); assert.ok(dt < dc, `a technika nem nő ugyanennyit (cserearány): ${dt.toFixed(3)}`);
});
test('felkészületlen tanár kezében az igényes módszer rosszabbul teljesít', () => {
  const m = newWorld({ seed: 'need', year: 2026 }), x = m.methods.irz, T = Object.values(m.people).filter((t) => t.t && !t.q && t.inst), i = m.insts[T[0].inst!];
  const good = { ...T[0], sk: T[0].sk.map((v, k) => (k === SK.ped ? 0.9 : v)), t: { ...T[0].t!, mexp: 48 } }, weak = { ...T[0], sk: T[0].sk.map((v, k) => (k === SK.ped ? 0.3 : v)), t: { ...T[0].t!, mexp: 48 } };
  const fg = effectiveFx(x, good, i, i.pol.cur), fw = effectiveFx(x, weak, i, i.pol.cur);
  assert.ok(fg[SK.creat] > fw[SK.creat] && fg[SK.theory] > fw[SK.theory]);
  const novice = { ...good, t: { ...good.t, mexp: 0 } }; assert.ok(effectiveFx(x, novice, i, i.pol.cur)[SK.creat] < fg[SK.creat], 'az új módszer első éveiben a többlet csak részben jelentkezik');
});
