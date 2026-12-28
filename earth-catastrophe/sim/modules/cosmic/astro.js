// Rare astronomical catastrophes: a gamma-ray burst, a nearby supernova, a comet shower.
// Radiation splits nitrogen in the stratosphere; the nitrogen oxides destroy ozone (more UV on
// crops and people for years) and dim the sunlight a little. A comet shower raises the impact
// rate for months. This module owns `globals.ozoneLoss`.

import { DEG, haversineKm } from '../../core/geo.js';
import { DEG2RAD, clamp, clamp01, dasin, dcos, dexp, smoothstep } from '../../core/dmath.js';
import { dropId, hasPoint } from '../geology/common.js';

export const ASTRO_ID = 'cosmic.astro';

const RATE_PER_YEAR = 3e-6;             // all three kinds together: practically never by itself
const KINDS = ['gamma_ray_burst', 'nearby_supernova', 'comet_shower'];
const OZONE_RECOVERY_DAYS = 1500;       // e-folding time
const RISE_DAYS = { gamma_ray_burst: 2, nearby_supernova: 150, comet_shower: 1 };
const OZONE = { gamma_ray_burst: 0.75, nearby_supernova: 0.6, comet_shower: 0 };
const DIMMING = { gamma_ray_burst: 1.2, nearby_supernova: 0.7, comet_shower: 0 }; // °C of cooling at full intensity

function spawn(sim, st, params, opts) {
  const rng = sim.rng(ASTRO_ID + '.source');
  const kind = params.kind || rng.pick(KINDS);
  const intensity = params.intensity !== undefined ? params.intensity : Math.round(rng.range(0.1, 0.8) * 100) / 100;
  // Sub-stellar point: the hemisphere that faces the source.
  const lat = hasPoint(opts) ? opts.lat : dasin(rng.range(-1, 1)) / DEG2RAD;
  const lon = hasPoint(opts) ? opts.lon : rng.range(-180, 180);
  const ev = sim.events.create('cosmic_event', {
    lat, lon, params: { kind, intensity }, cause: opts.cause, name: opts.name,
    phase: kind === 'gamma_ray_burst' ? 'onset' : 'forecast', severity: clamp(0.25 + 0.6 * intensity, 0, 0.95),
    data: { done: 0, comets: 0, durationDays: kind === 'comet_shower' ? Math.round(200 + 500 * intensity) : 0 },
  });
  st.live.push(ev.id);
  if (kind === 'gamma_ray_burst') flash(sim, ev);
  return ev;
}

/** The burst ionises the upper atmosphere of the facing hemisphere: satellites and radio links fail at once. */
function flash(sim, ev) {
  const rng = sim.rng(ASTRO_ID + '.flash');
  sim.events.log(ev, 'flash', {});
  for (const c of sim.world.cities) {
    const cosZ = dcos(haversineKm(ev.lat, ev.lon, c.lat, c.lon) / 6371);
    if (cosZ > 0) sim.impact.infra(ev, c.id, 'comms', 0.6 * ev.params.intensity * Math.sqrt(cosZ) * rng.range(0.4, 1));
  }
}

function evolve(sim, st, ev) {
  const { kind, intensity } = ev.params, D = ev.data;
  const days = (sim.tick - ev.startTick) / 24;
  if (kind === 'comet_shower') {
    if (ev.phase === 'forecast' && days >= 20) sim.events.setPhase(ev, 'onset');
    const t = days / D.durationDays;
    if (ev.phase === 'onset' && t > 0.3) sim.events.setPhase(ev, 'peak');
    if (ev.phase === 'peak' && t > 0.7) sim.events.setPhase(ev, 'decay');
    if (t >= 1) return false;
    if (days >= 20) {
      const rng = sim.rng(ASTRO_ID + '.comets');
      // a handful of bodies in all, most of them small
      const shape = 2 * smoothstep(0, 0.45, t) * (1 - smoothstep(0.55, 1, t));
      if (rng.chance(clamp01(((2 + 14 * intensity) / D.durationDays) * shape))) {
        const hit = sim.spawn('meteor_impact', { density: 'ice', diameterM: rng.powerLaw(25, 200 + 1800 * intensity, 1.3), leadDays: rng.chance(0.6) ? rng.int(2, 40) : 0 }, { cause: ev });
        if (hit) D.comets++;
      }
    }
    return true;
  }
  // ozone chemistry and dimming build up over the rise time
  const f = smoothstep(0, RISE_DAYS[kind], days);
  const inc = f - D.done;
  if (inc > 0) {
    D.done = f;
    st.loss = clamp(st.loss + (1 - st.loss) * OZONE[kind] * intensity * inc, 0, 0.95);
    sim.globals.aerosolCooling += DIMMING[kind] * intensity * inc;
  }
  if (ev.phase === 'forecast' && days >= 5) sim.events.setPhase(ev, 'onset');
  if (ev.phase === 'onset' && f >= 0.6) sim.events.setPhase(ev, 'peak');
  if (ev.phase === 'peak' && days > RISE_DAYS[kind] + 60) sim.events.setPhase(ev, 'decay');
  return st.loss > 0.03 || days < 90;
}

/** More ultraviolet light: poorer harvests and a slowly rising number of deaths. */
function ultraviolet(sim, ev, loss) {
  const world = sim.world, grid = world.grid, K = sim.countries, crop = sim.fields.cropStress;
  const decl = -23.4 * dcos(6.283185307179586 * (sim.yearFrac + 10 / 365));
  for (let r = 0; r < grid.h; r++) {
    const sun = dcos((grid.latOfRow(r) - decl) * DEG);
    if (sun <= 0.1) continue;
    const add = 0.006 * loss * sun, cap = Math.min(1, 1.2 * loss * sun);
    for (let i = r * grid.w, e = i + grid.w; i < e; i++) {
      if (world.cellRuralPop[i] > 0 && crop[i] < cap) crop[i] = Math.min(cap, crop[i] + add);
    }
  }
  for (let k = 0; k < K.pop.length; k++) {
    const sun = Math.max(0.1, dcos((world.countries[k].lat - decl) * DEG));
    const deaths = K.pop[k] * 4e-8 * loss * sun;
    if (deaths > 0) sim.impact.casualties(ev, k, deaths, { injured: deaths * 5 });
  }
}

export default {
  id: ASTRO_ID,
  version: 1,
  cadence: 24,
  offset: 0,
  eventTypes: ['cosmic_event'],
  init: () => ({ live: [], loss: 0 }),

  step(sim, st) {
    if (sim.config.naturalHazards && sim.rng(ASTRO_ID).chance((RATE_PER_YEAR * sim.config.hazardRate) / 365.25)) spawn(sim, st, {}, {});
    let source = null;
    const ids = st.live.slice();
    for (const id of ids) {
      const ev = sim.events.get(id);
      if (ev && ev.endTick < 0 && evolve(sim, st, ev)) { if (ev.params.kind !== 'comet_shower') source = ev; continue; }
      dropId(st.live, id);
      if (ev && ev.endTick < 0) sim.events.end(ev);
    }
    if (st.loss > 0) {
      st.loss *= dexp(-1 / OZONE_RECOVERY_DAYS);
      if (st.loss < 1e-4) st.loss = 0;
      if (st.loss > 0.03) ultraviolet(sim, source, st.loss);
    }
    sim.globals.ozoneLoss = st.loss;
  },

  spawn,
  archiveEvent: (sim, st, ev) => ({ comets: ev.data.comets }),
};
