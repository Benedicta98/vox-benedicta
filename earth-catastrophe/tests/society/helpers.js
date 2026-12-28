// Helpers for the infrastructure and society tests: the six modules on the real world, with
// hazards applied through the event store and the impact service (no hazard modules needed).
import { Simulation } from '../../sim/core/engine.js';
import { infrastructureModules } from '../../sim/modules/infrastructure/index.js';
import { societyModules } from '../../sim/modules/society/index.js';
import { testWorld, sum } from '../helpers.js';

export { sum };
export const MODULES = [...infrastructureModules, ...societyModules];
export const mk = (seed = 1, config = {}, modules = MODULES) =>
  Simulation.create({ world: testWorld(), modules, seed, config: { naturalHazards: false, ...config } });
export const restore = (save) => Simulation.restore(JSON.parse(JSON.stringify(save)), { world: testWorld(), modules: MODULES });

export const events = (sim, type) => [...sim.events.archive, ...sim.events.active].filter((e) => e.type === type);
export const country = (sim, iso3) => sim.world.byIso3[iso3];
export const city = (sim, name) => sim.world.cities.findIndex((c) => c.name === name);
export const gdpRatio = (sim, k) => sim.countries.gdp[k] / sim.countries.gdpPot[k];

/** A strong earthquake with its shaking field, as geology.earthquake would leave it. */
export function quake(sim, lat, lon, magnitude) {
  const mmi = (d) => 1.5 * magnitude - 0.5 - 3.2 * Math.log10(d + 12);
  const ev = sim.events.create('earthquake', { lat, lon, severity: 0.8, params: { magnitude } });
  sim.impact.area(ev, 'shaking', lat, lon, 600, mmi);
  sim.world.grid.forCellsWithin(lat, lon, 600, (c, d) => { sim.fields.shake[c] = Math.max(0, mmi(d)); });
  sim.events.setPhase(ev, 'recovery');
  return ev;
}

/** Scans the shared state for NaN / Infinity. */
export function badNumbers(sim) {
  const bad = [];
  for (const g of ['cities', 'countries', 'fields', 'globals']) {
    for (const k of Object.keys(sim[g])) {
      const a = sim[g][k];
      if (typeof a === 'number') { if (!Number.isFinite(a)) bad.push(`${g}.${k}`); } else for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { bad.push(`${g}.${k}[${i}]`); break; }
    }
  }
  return bad;
}
/** Every 0..1 column really is 0..1. */
export function outOfRange(sim) {
  const bad = [];
  const check = (g, names) => { for (const n of names) for (const v of sim[g][n]) if (!(v >= 0 && v <= 1)) { bad.push(`${g}.${n}=${v}`); break; } };
  check('cities', ['damage', 'powerInt', 'commsInt', 'waterInt', 'transportInt', 'healthInt', 'power', 'comms', 'water', 'transport', 'health']);
  check('countries', ['power', 'comms', 'water', 'transport', 'health', 'airTraffic', 'trade', 'labor', 'food', 'stability', 'trust']);
  return bad;
}
