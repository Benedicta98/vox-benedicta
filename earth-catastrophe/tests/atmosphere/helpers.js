import { Simulation } from '../../sim/core/engine.js';
import { atmosphereBase, atmosphereHazards } from '../../sim/modules/atmosphere/index.js';
import { hasRealWorld, realWorld } from '../helpers.js';

export const skip = !hasRealWorld() && 'real world pack not built';
export const MODULES = [...atmosphereBase, ...atmosphereHazards];

export function make({ seed = 5, date = '2030-01-01T00:00:00Z', natural = true, config = {}, modules = MODULES } = {}) {
  return Simulation.create({ world: realWorld(), modules, seed, startDate: date, config: { naturalHazards: natural, ...config } });
}
export const restore = (save) => Simulation.restore(JSON.parse(JSON.stringify(save)), { world: realWorld(), modules: MODULES });

export const allEvents = (sim) => [...sim.events.archive, ...sim.events.active];
export const ofType = (sim, type) => allEvents(sim).filter((e) => e.type === type);
export const deathsOf = (list) => list.reduce((t, e) => t + e.impact.deaths, 0);
export const at = (sim, field, lat, lon) => sim.fields[field][sim.world.grid.index(lat, lon)];
export const cityId = (sim, name) => sim.world.cities.findIndex((c) => c.name === name);
export const country = (sim, iso) => sim.world.byIso3[iso];

/** Names of fields, columns and globals that contain NaN or Infinity. */
export function badNumbers(sim) {
  const bad = [];
  for (const group of ['fields', 'cities', 'countries']) {
    for (const [k, a] of Object.entries(sim[group])) if (a.some((x) => !Number.isFinite(x))) bad.push(`${group}.${k}`);
  }
  for (const [k, x] of Object.entries(sim.globals)) if (!Number.isFinite(x)) bad.push(k);
  return bad;
}
/** Records the phases an event goes through: call before stepping. */
export function phasesOf(sim, ev) {
  const seen = [ev.phase];
  sim.on('event:phase', (p) => { if (p.event === ev) seen.push(p.to); });
  return seen;
}
