// Shared fixtures of the bridge tests: the synthetic world + toy modules (earthquakes that
// arise on their own, floods that run a full life cycle when spawned).
import { Simulation } from '../../sim/core/engine.js';
import { syntheticWorld } from '../core/helpers.js';
import modules from './fixtures/toy-modules.js';

export { syntheticWorld, modules };

export const FLOOD_AT = { lat: 30.4, lon: 25.0 }; // next to Betaburg (7 M people)

export function mkSim(seed = 7, config = {}) {
  return Simulation.create({ world: syntheticWorld(), modules, seed, config });
}

/** Simulation with one flood scheduled at `atTick` (and natural toy earthquakes unless disabled). */
export function mkFloodSim(seed = 7, atTick = 30, config = {}) {
  const sim = mkSim(seed, config);
  sim.command('spawn', { eventType: 'flood', ...FLOOD_AT, params: { depthM: 6, radiusKm: 300 } }, { atTick, by: 'scenario' });
  return sim;
}

/** JSON round trip — what a message looks like after travelling over the wire. */
export const wire = (msg) => JSON.parse(JSON.stringify(msg));
