// Shared by the geology and cosmic tests.
import { Simulation } from '../../sim/core/engine.js';
import { geologyModules } from '../../sim/modules/geology/index.js';
import { cosmicModules } from '../../sim/modules/cosmic/index.js';
import { testWorld } from '../helpers.js';

export const MODULES = [...geologyModules, ...cosmicModules];

export function make(seed = 1, config = {}, world = testWorld()) {
  return Simulation.create({ world, modules: MODULES, seed, config });
}
/** Simulation without natural hazards: only what the test spawns. */
export const calm = (seed = 1) => make(seed, { naturalHazards: false });

export const reload = (sim) => Simulation.restore(JSON.parse(JSON.stringify(sim.serialize())), { world: sim.world, modules: MODULES });
export const allEvents = (sim, type) => [...sim.events.active, ...sim.events.archive].filter((e) => !type || e.type === type);
export const chainDeaths = (sim, root) => sim.events.chain(root).reduce((t, e) => t + e.impact.deaths, 0);
export const iso = (sim, code) => sim.world.countries.findIndex((c) => c.iso3 === code);

/** Names of the shared arrays / scalars that contain NaN or Infinity. */
export function badNumbers(sim) {
  const bad = [];
  for (const g of ['cities', 'countries', 'fields', 'globals']) {
    for (const k of Object.keys(sim[g])) {
      const a = sim[g][k];
      if (typeof a === 'number' ? !Number.isFinite(a) : a.some((v) => !Number.isFinite(v))) bad.push(`${g}.${k}`);
    }
  }
  return bad;
}
