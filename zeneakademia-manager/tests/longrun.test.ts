/** Önálló, játékos nélküli futás: a tízéves világ átmegy a hosszú futások ellenőrzésein (a 25 és 50 éves futást a tools/longrun.ts végzi). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../tools/longrun.ts';

test('tíz év önálló szimuláció 2026-tól: minden ellenőrzés teljesül', () => {
  const { rep } = run({ from: 2026, years: 10, seed: 'teszt-2026', focus: 'lfze' }); for (const c of rep.checks) assert.ok(c.ok, `${c.name}: ${c.detail}`);
});
test('tíz év önálló szimuláció 1945-től, bécsi kiemelt intézménnyel', () => {
  const { rep, m } = run({ from: 1945, years: 10, seed: 'teszt-1945', focus: 'mdw' }); assert.equal(m.focus, 'mdw'); for (const c of rep.checks) assert.ok(c.ok, `${c.name}: ${c.detail}`);
});
