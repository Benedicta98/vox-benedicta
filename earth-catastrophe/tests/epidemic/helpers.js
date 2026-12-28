import { Simulation } from '../../sim/core/engine.js';
import { epidemicModules } from '../../sim/modules/epidemic/index.js';
import { realWorld, hasRealWorld, sum } from '../helpers.js';

export { sum, realWorld, epidemicModules };
export const skip = !hasRealWorld() && 'real world pack not built';
export const CORE = 'epidemic.core', HEALTH = 'health.system', POLICY = 'epidemic.policy';

/** Only the modules of this package, on the real world, without natural hazards unless asked. */
export function make(seed, config = {}, startDate) {
  return Simulation.create({ world: realWorld(), modules: epidemicModules, seed, startDate, config: { naturalHazards: false, ...config } });
}
export const restore = (save) => Simulation.restore(JSON.parse(JSON.stringify(save)), { world: realWorld(), modules: epidemicModules });
export const id = (iso3) => realWorld().byIso3[iso3];
export const pandemic = (sim, seedCases = 500) => sim.spawn('epidemic', { seedCases }, { lat: 23.1, lon: 113.3 });

export function badNumbers(sim) {
  const bad = [];
  for (const group of ['countries', 'cities']) for (const k of Object.keys(sim[group])) {
    const a = sim[group][k];
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i]) || a[i] < (k === 'lastEvent' ? -1 : 0)) { bad.push(`${group}.${k}[${i}]=${a[i]}`); break; }
  }
  return bad;
}
