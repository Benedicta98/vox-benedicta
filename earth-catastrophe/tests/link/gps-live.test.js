// Joint run with the REAL Global Political Simulator (read-only): its newGame(), tick(), addShock()
// and news() drive a political world while an Earth simulation runs beside it on the same seed.
//
// The political simulator is looked for in $GPS_DIR, then in ../political-simulator (where it
// lands once both branches are merged). Without it the tests are skipped.
//   GPS_DIR=/path/to/political-simulator node --test tests/link/gps-live.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Simulation } from '../../sim/core/engine.js';
import { stateHash, iso } from '../../sim/foundation/index.js';
import { EarthLink, politicalSnapshot } from '../../sim/link/political.js';
import { hasRealWorld, realWorld } from '../helpers.js';
import { toyQuake } from '../core/helpers.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const GPS = [process.env.GPS_DIR, resolve(here, '../../../political-simulator')].filter(Boolean).find((d) => existsSync(join(d, 'src/game/tick.ts')));
const skip = !GPS ? 'the political simulator is not present (set GPS_DIR)' : !hasRealWorld() ? 'the world data pack has not been built' : false;

async function gps() {
  const load = (p) => import(pathToFileURL(join(GPS, p)).href);
  const [{ newGame }, { tick }, { addShock, news }] = await Promise.all([load('src/game/newgame.ts'), load('src/game/tick.ts'), load('src/game/context.ts')]);
  return { newGame, tick, host: { addShock, news } };
}
const createSimulation = (o) => Simulation.create(o);

/** Runs `days` political days; with `quake` a devastating earthquake strikes the capital region on day 20. */
async function joint({ days, quake, country = 'JPN', seed = 'kozos-vilag' }) {
  const { newGame, tick, host } = await gps();
  const w = newGame({ seed, mode: 'observer', country });
  const link = EarthLink.create({ w, world: realWorld(), modules: [toyQuake], config: { naturalHazards: false }, createSimulation });
  const sim = link.sim, C = sim.world.byGps[country];
  let hit = null;
  for (let d = 0; d < days; d++) {
    tick(w);
    if (quake && d === 20) {
      const cities = sim.world.cities.map((c, i) => ({ c, i })).filter((x) => x.c.country === C).sort((a, b) => b.c.pop - a.c.pop).slice(0, 4);
      const ev = sim.events.create('earthquake', { lat: cities[0].c.lat, lon: cities[0].c.lon, severity: 0.95, phase: 'forecast' });
      sim.events.setPhase(ev, 'onset');
      hit = { deaths: 0, lossUsd: 0 };
      for (const x of cities) { const r = sim.impact.city(ev, 'shaking', x.i, 10); if (r) { hit.deaths += r.deaths; hit.lossUsd += r.lossUsd; } }
    }
    link.day(w, host);
  }
  return { w, link, hit };
}

test('live: the Earth simulation starts from the political world (seed, day, country ids)', { skip }, async () => {
  const { newGame } = await gps();
  const w = newGame({ seed: 'azonos', mode: 'observer', country: 'HUN' });
  const link = EarthLink.create({ w, world: realWorld(), modules: [toyQuake], createSimulation });
  assert.equal(link.sim.state.seed, w.seed);
  assert.equal(link.sim.day, w.day);
  assert.equal(iso(link.sim.day), iso(w.day));
  const snap = politicalSnapshot(w);
  const ids = Object.keys(snap.countries);
  assert.ok(ids.length >= 190, `${ids.length} political countries`);
  const unknown = ids.filter((id) => link.sim.world.byGps[id] === undefined);
  assert.deepEqual(unknown, [], 'every country of the political world exists on the Earth map');
  link.sim.step(1);
  const p = link.sim.politics(link.sim.world.byGps.HUN);
  assert.equal(p.linked, true);
  assert.equal(p.trust, snap.countries.HUN.trust);
});

test('live: with nothing happening on Earth the political world runs exactly as it does alone', { skip }, async () => {
  const { newGame, tick } = await gps();
  const alone = newGame({ seed: 'kozos-vilag', mode: 'observer', country: 'JPN' });
  for (let d = 0; d < 120; d++) tick(alone);
  const { w } = await joint({ days: 120, quake: false });
  assert.equal(stateHash(w), stateHash(alone));
});

test('live: a catastrophe on Earth reaches the political economy, news and population — reproducibly', { skip }, async () => {
  const calm = await joint({ days: 400, quake: false });
  const a = await joint({ days: 400, quake: true });
  const b = await joint({ days: 400, quake: true });
  assert.ok(a.hit.deaths > 10000 && a.hit.lossUsd > 1e10, `the earthquake was severe (${Math.round(a.hit.deaths)} deaths)`);
  assert.equal(stateHash(a.w), stateHash(b.w), 'same seed, same joint world');
  assert.equal(a.link.sim.hash(), b.link.sim.hash());
  assert.notEqual(stateHash(a.w), stateHash(calm.w));

  const J = a.w.countries.JPN, J0 = calm.w.countries.JPN;
  assert.ok(a.w.nation.news.some((n) => n.topic === 'disaster' && n.data && n.data.earth !== undefined && /Földrengés/.test(n.title)), 'the political news archive carries the earthquake');
  assert.ok(J.demo.pop < J0.demo.pop, 'the dead are missing from the political population');
  assert.ok(J.eco.real < J0.eco.real, `real output is lower after the catastrophe (${J.eco.real} vs ${J0.eco.real})`);
  assert.ok(J.eco.debt > J0.eco.debt, 'reconstruction raised public debt');
  // countries that were not struck feel it at most through the political simulator's own channels
  assert.equal(a.w.countries.BRA.shocks.filter((s) => s.src === 'earth').length, 0);
});
