import { World } from '../../sim/world/world.js';
import { makeSyntheticWorldData } from '../../sim/world/synthetic.js';

let world = null;
export function syntheticWorld() {
  if (!world) world = new World(makeSyntheticWorldData());
  return world;
}

/** Minimal earthquake module used to exercise the engine. */
export const toyQuake = {
  id: 'geology.earthquake',
  version: 1,
  cadence: 1,
  eventTypes: ['earthquake'],
  init: () => ({ count: 0, pings: 0 }),
  step(sim, st) {
    const rng = sim.rng('toy');
    if (sim.config.naturalHazards && rng.chance(0.02)) {
      sim.spawn('earthquake', { magnitude: rng.range(6, 8.5) }, { lat: rng.range(-30, 50), lon: rng.range(-20, 40) });
    }
    for (const ev of sim.events.ofType('earthquake')) {
      if (ev.phase === 'onset' && sim.tick - ev.startTick >= 2) sim.events.setPhase(ev, 'recovery');
    }
  },
  spawn(sim, st, params, opts) {
    const m = params.magnitude ?? 7;
    const ev = sim.events.create('earthquake', { lat: opts.lat, lon: opts.lon, params: { ...params, magnitude: m }, cause: opts.cause, severity: (m - 4) / 5.6 });
    st.count++;
    sim.impact.area(ev, 'shaking', ev.lat, ev.lon, 500, (d) => 1.5 * m - 0.5 - 3.2 * Math.log10(d + 12));
    return ev;
  },
  commands: { 'toy:ping': (sim, st, p) => { st.pings += p.n; return { ok: true, pings: st.pings }; } },
  queries: { count: (sim, st) => st.count },
  metrics: { 'toy.quakes': (sim, st) => st.count },
};
