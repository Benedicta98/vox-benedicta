// Static mobility network between countries (built once per world, in buildStatic).
//
//   air     expected travellers per day from country j to country k: every country's
//           international traffic (from its yearly air passengers) is spread over the others in
//           proportion to their traffic and decreasing with distance. Dense row-major matrix.
//   border  daily crossings between countries that share a land border, as a sparse list.
//
// The epidemic model multiplies both by today's openness of the two countries
// (countries.travel, countries.airTraffic, countries.transport).

import { haversineKm } from '../../core/geo.js';
import { clamp, dlog10, dpow } from '../../core/dmath.js';

/** Large countries fly mostly at home, small ones mostly abroad. */
const internationalShare = (pop) => clamp(1.05 - 0.26 * dlog10(pop / 1e6 + 1), 0.2, 1);

export function buildMobility(world) {
  const W = world.countries, n = W.length;
  /** International departures per day. */
  const out = new Float64Array(n);
  let world_ = 0;
  for (let k = 0; k < n; k++) {
    const c = W[k];
    if (!(c.pop > 0)) continue;
    // Territories without a recorded airline still receive a trickle of travellers.
    out[k] = Math.max((c.airPassengers || 0) * internationalShare(c.pop), c.pop * 0.02) / 365 / 2;
    world_ += out[k];
  }
  const air = new Float32Array(n * n);
  if (world_ > 0) {
    const w = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) {
        w[k] = k === j ? 0 : out[k] / (1 + haversineKm(W[j].lat, W[j].lon, W[k].lat, W[k].lon) / 2500);
        sum += w[k];
      }
      if (sum > 0) for (let k = 0; k < n; k++) {
        const t = (0.5 * out[j] * w[k]) / sum;     // half of each flow is booked by either side,
        air[j * n + k] += t; air[k * n + j] += t;  // so that travel is balanced in both directions
      }
    }
  }
  const from = [], to = [], flow = [];
  for (let a = 0; a < n; a++) {
    for (const b of W[a].neighbors || []) {
      if (!(b >= 0 && b < n) || b === a || !(W[a].pop > 0 && W[b].pop > 0)) continue;
      from.push(a); to.push(b); flow.push(0.05 * dpow(Math.min(W[a].pop, W[b].pop), 0.75));
    }
  }
  return { n, out, air, from: Int32Array.from(from), to: Int32Array.from(to), flow: Float64Array.from(flow) };
}
