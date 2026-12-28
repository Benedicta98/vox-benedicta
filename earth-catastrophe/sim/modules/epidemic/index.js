// Health system and epidemic modules, in execution order.
import health from './health.js';
import core from './core.js';
import policy from './policy.js';

export const epidemicModules = [health, core, policy];
