// Atmosphere package: weather and climate fields, and the hazards that arise from them.
// See README.md in this folder for queries, signals and event data.
import climate from './climate.js';
import cyclone from './cyclone.js';
import convective from './convective.js';
import extremes from './extremes.js';
import drought from './drought.js';
import wildfire from './wildfire.js';
import flood from './flood.js';

/** Runs before every other module: the fields everything else reads. */
export const atmosphereBase = [climate];

/** Hazards, in execution order (after geology and cosmic). */
export const atmosphereHazards = [cyclone, convective, extremes, drought, wildfire, flood];
