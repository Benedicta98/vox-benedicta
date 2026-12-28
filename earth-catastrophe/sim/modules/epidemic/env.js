// Seasonal drivers of transmission.
//
// With the climate module loaded a country's temperature comes from `fields.temp` at its
// largest cities; without it a calendar proxy (latitude + day of year) gives the same
// quantity, so the model behaves alike in both configurations.

import { dcos, TWO_PI, clamp } from '../../core/dmath.js';

const SAMPLES = 4;

/** Calendar proxy for the daily mean temperature (°C) at a latitude. */
export function tempProxy(lat, yearFrac) {
  const mean = 27 - 0.0085 * lat * lat;
  const amp = Math.min(15, 0.32 * Math.abs(lat));
  // +1 in mid-July: northern summer, southern winter
  const season = dcos(TWO_PI * (yearFrac - 0.54));
  return mean + amp * season * (lat >= 0 ? 1 : -1);
}

/** Cold index −1 (hot) … 0 (15 °C) … +1 (freezing). */
export const coldIndex = (tempC) => clamp((15 - tempC) / 15, -1, 1);

/** Static: population-weighted latitude and up to SAMPLES sample cells per country. */
export function buildClimateSamples(world) {
  const nC = world.countries.length;
  const cell = new Int32Array(nC * SAMPLES).fill(-1), weight = new Float64Array(nC * SAMPLES);
  const lat = new Float64Array(nC);
  for (let k = 0; k < nC; k++) {
    const ids = world.countryCities[k].slice(0, SAMPLES);
    if (!ids.length) {
      const c = world.countries[k];
      cell[k * SAMPLES] = world.grid.index(c.lat, c.lon); weight[k * SAMPLES] = 1; lat[k] = c.lat;
      continue;
    }
    let total = 0;
    for (const i of ids) total += Math.max(1, world.cities[i].pop);
    ids.forEach((i, n) => {
      const w = Math.max(1, world.cities[i].pop) / total;
      cell[k * SAMPLES + n] = world.cityCell[i];
      weight[k * SAMPLES + n] = w;
      lat[k] += w * world.cities[i].lat;
    });
  }
  return { cell, weight, lat };
}

/** Writes today's cold index of every country into `out`. */
export function coldIndices(sim, samples, out) {
  const real = sim.has('atmosphere.climate'), temp = sim.fields.temp, frac = sim.yearFrac;
  for (let k = 0; k < out.length; k++) {
    let t = 0;
    if (real) {
      for (let n = k * SAMPLES; n < (k + 1) * SAMPLES; n++) if (samples.cell[n] >= 0) t += samples.weight[n] * temp[samples.cell[n]];
    } else t = tempProxy(samples.lat[k], frac);
    out[k] = coldIndex(t);
  }
}
