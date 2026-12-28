// Public entry point of the simulation core.
//
//   import { createSimulation, loadDefaultModules } from './sim/index.js';
//   const sim = createSimulation({ world, seed: 42 });
//   sim.stepDays(30);

import { Simulation, DEFAULT_CONFIG, TICKS_PER_DAY, SAVE_FORMAT, SAVE_VERSION } from './core/engine.js';
import { Timeline } from './core/timeline.js';
import { World } from './world/world.js';
import { EVENT_TYPES, CATEGORIES, PHASES, sandboxParams, normalizeParams } from './core/event-types.js';
import { HAZARDS } from './core/impact.js';
import { CITY_COLUMNS, COUNTRY_COLUMNS, GRID_FIELDS, GLOBALS, INFRA_SYSTEMS } from './core/schema.js';
import { atmosphereBase, atmosphereHazards } from './modules/atmosphere/index.js';
import { geologyModules } from './modules/geology/index.js';
import { cosmicModules } from './modules/cosmic/index.js';
import { infrastructureModules } from './modules/infrastructure/index.js';
import { epidemicModules } from './modules/epidemic/index.js';
import { societyModules } from './modules/society/index.js';

/** All simulation modules in their fixed execution order. */
export function defaultModules() {
  return [
    ...atmosphereBase,         // weather & climate fields first: everything else reads them
    ...geologyModules,
    ...cosmicModules,
    ...atmosphereHazards,
    ...infrastructureModules,  // services react to this tick's damage
    ...epidemicModules,        // health system, epidemics, health policy
    ...societyModules,         // economy, recovery, crisis response
  ];
}

/**
 * Creates a simulation with the default module set.
 * @param {object} o { world, seed, startDate, config, modules }
 */
export function createSimulation({ world, seed = 1, startDate, config, modules } = {}) {
  if (!world) throw new Error('createSimulation: a World is required');
  return Simulation.create({ world, modules: modules || defaultModules(), seed, startDate, config });
}

/** Restores a simulation from a save, with the default module set. */
export function restoreSimulation(save, { world, modules } = {}) {
  return Simulation.restore(save, { world, modules: modules || defaultModules() });
}

export {
  Simulation, Timeline, World,
  DEFAULT_CONFIG, TICKS_PER_DAY, SAVE_FORMAT, SAVE_VERSION,
  EVENT_TYPES, CATEGORIES, PHASES, sandboxParams, normalizeParams,
  HAZARDS, CITY_COLUMNS, COUNTRY_COLUMNS, GRID_FIELDS, GLOBALS, INFRA_SYSTEMS,
};
