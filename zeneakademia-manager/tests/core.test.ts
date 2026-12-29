/** A mag alaptulajdonságai: determinizmus, mentés és betöltés, történelmi kezdőévek, 1970 előtti naptár. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stateHash, ymd } from '../src/engine/index.ts';
import { newWorld, START_YEARS } from '../src/sim/newgame.ts';
import { tick } from '../src/sim/tick.ts';
import { headcount, liveInsts, teachersOf, yearOf } from '../src/sim/core.ts';
import type { MWorld } from '../src/sim/types.ts';

const run = (m: MWorld, days: number): MWorld => { for (let d = 0; d < days; d++) tick(m); return m; };

test('azonos magból azonos világ lesz, eltérő magból eltérő', () => {
  const a = run(newWorld({ seed: 'det', year: 2026 }), 400), b = run(newWorld({ seed: 'det', year: 2026 }), 400), c = run(newWorld({ seed: 'det2', year: 2026 }), 400);
  assert.equal(stateHash(a), stateHash(b)); assert.notEqual(stateHash(a), stateHash(c));
});
test('mentés és betöltés után a világ ugyanúgy folytatódik', () => {
  const a = run(newWorld({ seed: 'save', year: 2013 }), 250), b = JSON.parse(JSON.stringify(a)) as MWorld;
  run(a, 300); run(b, 300); assert.equal(stateHash(a), stateHash(b));
});
test('a világ egyetlen JSON-állapot: nincs benne függvény, NaN vagy végtelen', () => {
  const m = run(newWorld({ seed: 'json', year: 2026 }), 420), s = JSON.stringify(m);
  assert.ok(!/null,null,null,null,null/.test(s.slice(0, 2000))); assert.ok(!s.includes('NaN') && !s.includes('Infinity'));
  const walk = (x: unknown, path: string): void => { if (typeof x === 'number') assert.ok(Number.isFinite(x), path); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, path + '.' + k); else assert.notEqual(typeof x, 'function', path); };
  walk(m, 'm');
});
test('minden történelmi kezdőév felépül, és egy tanév lefut rajta', () => {
  for (const { y } of START_YEARS) {
    const m = newWorld({ seed: 'hist', year: y }); assert.equal(yearOf(m), y, `kezdőév ${y}`); assert.ok(m.insts[m.focus], `kiemelt intézmény ${y}`);
    const f = m.insts[m.focus], hc0 = headcount(f); assert.ok(hc0 > 20, `hallgatók ${y}`); assert.ok(teachersOf(m, f).length > 3, `oktatók ${y}`);
    run(m, 400); assert.equal(ymd(m.day).y, y + 1); assert.ok(headcount(f) > hc0 * 0.6 && headcount(f) < hc0 * 1.6, `létszám ${y}: ${hc0} → ${headcount(f)}`);
    for (const i of liveInsts(m)) assert.ok(i.rector && m.people[i.rector], `${i.id} vezetője ${y}`);
  }
});
test('1970 előtt is zajlanak vezetőválasztások (a napsorszám negatív)', () => {
  const m = newWorld({ seed: 'neg', year: 1925 }); assert.ok(m.day < 0); run(m, 365 * 7);
  assert.ok((m.stats.rectorElections ?? 0) >= liveInsts(m).length * 0.5, `választások: ${m.stats.rectorElections}`);
});
test('az 1875-ös világban csak a már működő intézmények szerepelnek, a módszerek pedig korhűek', () => {
  const m = newWorld({ seed: 'old', year: 1875 });
  for (const i of liveInsts(m)) { assert.ok(i.founded <= 1875, i.id); for (const t of teachersOf(m, i)) assert.equal(t.t!.method, 'master'); }
  assert.ok(!m.insts.juil && !m.insts.curtis && !m.insts.geidai);
});
