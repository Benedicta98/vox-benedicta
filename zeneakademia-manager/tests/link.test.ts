/** Összekapcsolás a GPS 2.0 világával: közös naptár, környezet a politikai világból, visszahatás, és a GPS érintetlensége. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stateHash } from '../src/engine/index.ts';
import { newWorld } from '../src/sim/newgame.ts';
import { contextFromGps, isLinked, linkWorlds, linkedTick } from '../src/link/gps.ts';
import { newGame } from '../../political-simulator/src/game/newgame.ts';
import { tick as gpsTick } from '../../political-simulator/src/game/tick.ts';

test('önálló módban minden ország környezete a saját modellből származik', () => {
  const m = newWorld({ seed: 'own', year: 2026 }); for (const c of Object.values(m.ctx)) assert.equal(c.src, 'own');
});
test('összekapcsolva a két világ együtt halad, a környezet a GPS-ből jön', () => {
  const L = linkWorlds({ seed: 'link', scenario: 'hu-2026-01' }); assert.ok(isLinked(L)); assert.equal(L.zm.day, L.gps.day);
  for (const iso of ['HUN', 'AUT', 'DEU', 'USA']) assert.equal(L.zm.ctx[iso].src, 'gps', iso);
  const hun = L.gps.countries.HUN; assert.equal(L.zm.ctx.HUN.gov, hun.govNo); assert.equal(L.zm.ctx.HUN.infl, hun.eco.infl);
  for (let d = 0; d < 340; d++) linkedTick(L);
  assert.equal(L.zm.day, L.gps.day); assert.equal(L.zm.ctx.HUN.gov, L.gps.countries.HUN.govNo); assert.equal(L.zm.ctx.HUN.growth, L.gps.countries.HUN.eco.growth);
  assert.ok(L.echo.length === 0 || L.echo.every((e) => Math.abs(e.human) < 0.05), 'a visszahatás kicsi');
  const copy = JSON.parse(JSON.stringify(L)); assert.ok(isLinked(copy)); for (let d = 0; d < 30; d++) { linkedTick(L); linkedTick(copy); } assert.equal(stateHash(copy), stateHash(L), 'a közös mentés betöltve ugyanúgy folytatódik');
});
test('a GPS-környezet képzése tiszta függvény: nem módosítja a politikai világot', () => {
  const L = linkWorlds({ seed: 'pure', scenario: 'hu-2026-01' }), h = stateHash(L.gps), base = L.base.HUN;
  const c = contextFromGps(L.gps, 'HUN', L.zm.ctx.HUN, base, Object.keys(L.zm.ctx)); assert.equal(stateHash(L.gps), h); assert.equal(c.src, 'gps'); assert.ok(c.auton > 0 && c.auton < 1 && c.freedom > 0 && c.freedom < 1);
});
test('az összekapcsolás nem változtat a politikai szimuláció működésén (a visszahatás előtt bitre azonos)', () => {
  const L = linkWorlds({ seed: 'same', scenario: 'hu-2026-01' }), g = newGame({ seed: 'same/gps', mode: 'observer', country: 'HUN', scenario: 'hu-2026-01' });
  assert.equal(stateHash(L.gps), stateHash(g)); for (let d = 0; d < 90; d++) { linkedTick(L); gpsTick(g); } assert.equal(stateHash(L.gps), stateHash(g));
});
