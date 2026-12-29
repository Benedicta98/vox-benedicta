// Toy module set for bridge / CLI tests: the kernel's toy earthquake plus a small flood
// module that exercises everything the bridge reads — phases, moving centre, radius,
// derived params, threats, log entries, a shared grid field, city damage, self-ending
// events and an archived track. Not a physical model.
import { toyQuake } from '../../core/helpers.js';
import { haversineKm } from '../../../sim/core/geo.js';

export const toyFlood = {
  id: 'atmosphere.flood',
  version: 1,
  cadence: 1,
  eventTypes: ['flood'],
  init: () => ({ spawned: 0 }),
  step(sim, st) {
    const flood = sim.fields.flood;
    const grid = sim.world.grid;
    for (const ev of sim.events.ofType('flood').slice()) {
      const age = sim.tick - ev.startTick;
      const d = ev.data;
      const peakAt = d.riseTicks, endAt = d.riseTicks + d.fallTicks;
      const level = age <= peakAt ? age / peakAt : Math.max(0, 1 - (age - peakAt) / d.fallTicks);
      const depth = d.peakDepthM * level;
      // The crest drifts slowly east.
      ev.lon += 0.02;
      d.track.push([sim.tick, ev.lat, ev.lon]);
      ev.params.depthM = depth;
      ev.params.areaKm2 = Math.PI * ev.radiusKm * ev.radiusKm * level;
      ev.severity = Math.min(1, 0.1 + 0.08 * depth);
      if (age < 3) sim.events.setPhase(ev, 'forecast');
      else if (age < peakAt) sim.events.setPhase(ev, 'onset');
      else if (age < peakAt + 4) sim.events.setPhase(ev, 'peak');
      else sim.events.setPhase(ev, 'decay');
      if (age === peakAt) sim.events.log(ev, 'crest', { depthM: depth });
      grid.forCellsWithin(ev.lat, ev.lon, ev.radiusKm, (cell, dist) => {
        flood[cell] = Math.max(flood[cell] * 0.9, depth * (1 - dist / (ev.radiusKm + 1)));
      });
      const threats = [];
      sim.world.forCitiesWithin(ev.lat, ev.lon, ev.radiusKm * 1.5, (city, dist) => {
        threats.push({ city, eta: ev.startTick + peakAt, level: Math.max(0, 1 - dist / (ev.radiusKm * 1.5)), hazard: 'flood' });
      });
      threats.sort((a, b) => a.eta - b.eta || a.city - b.city);
      ev.threats = threats;
      if (age >= 3) {
        sim.impact.area(ev, 'flood', ev.lat, ev.lon, ev.radiusKm, (dist) => depth * (1 - dist / (ev.radiusKm + 1)));
      }
      if (age >= endAt) {
        grid.forCellsWithin(ev.lat, ev.lon, ev.radiusKm + 200, (cell) => { flood[cell] = 0; });
        sim.events.end(ev);
      }
    }
  },
  spawn(sim, st, params, opts) {
    st.spawned++;
    const depth = params.depthM ?? 3;
    return sim.events.create('flood', {
      lat: opts.lat, lon: opts.lon, cause: opts.cause, name: opts.name || `Toy flood ${st.spawned}`,
      params: { kind: params.kind ?? 'river', depthM: 0, radiusKm: params.radiusKm ?? 250, durationDays: params.durationDays ?? 2 },
      radiusKm: params.radiusKm ?? 250, severity: 0.1, phase: 'forecast',
      data: { peakDepthM: depth, riseTicks: 12, fallTicks: Math.max(6, Math.round((params.durationDays ?? 2) * 24) - 12), track: [] },
    });
  },
  archiveEvent(sim, st, ev) {
    return { track: ev.data.track.filter((p, i) => i % 6 === 0) };
  },
  queries: {
    nearest: (sim, st, { lat, lon }) => {
      let best = null, bestD = Infinity;
      for (const ev of sim.events.ofType('flood')) {
        const d = haversineKm(lat, lon, ev.lat, ev.lon);
        if (d < bestD) { best = ev.id; bestD = d; }
      }
      return best;
    },
  },
};

export { toyQuake };
export const modules = [toyQuake, toyFlood];
export default modules;
