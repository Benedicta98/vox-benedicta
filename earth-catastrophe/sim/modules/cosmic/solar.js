// Space weather: solar flares and coronal mass ejections (CMEs), their flight to the Earth and
// the geomagnetic storms they cause. The module keeps the planetary Kp index current every hour
// and turns strong storms into lasting damage of high-latitude power grids; the short-lived
// protection trips and radio blackouts are modelled by the grid module, which reads `kp`.

import { DEG } from '../../core/geo.js';
import { TWO_PI, clamp, dasin, dcos, dexp, dlog, dpow, dsin } from '../../core/dmath.js';
import { HOURS_PER_YEAR, finishEvent, finishThreats, forLive, impactSeverity } from '../geology/common.js';

export const SOLAR_ID = 'cosmic.solar';

const AU_KM = 1.496e8;
const FLARES_PER_YEAR = 9;    // X-class flares, average over the solar cycle
const CYCLE_YEARS = 11, CYCLE_MAX = 2025.2;

/** Solar activity relative to the long-term mean, 0.1 … 2. */
function activity(sim) {
  const phase = (sim.year + sim.yearFrac - CYCLE_MAX) / CYCLE_YEARS;
  return 1.05 + 0.95 * dcos(TWO_PI * phase);
}

function buildStatic(world) {
  // Geomagnetic latitude (centred dipole, pole at 80.7° N, 72.7° W): what matters for induced currents.
  const n = world.cities.length, mag = new Float32Array(n);
  const sp = dsin(80.7 * DEG), cp = dcos(80.7 * DEG);
  for (let i = 0; i < n; i++) {
    const c = world.cities[i];
    const s = dsin(c.lat * DEG) * sp + dcos(c.lat * DEG) * cp * dcos((c.lon + 72.7) * DEG);
    mag[i] = Math.abs(dasin(clamp(s, -1, 1)) / DEG);
  }
  return { mag };
}

const kpOfDst = (dst) => clamp(5 + 1.92 * dlog(Math.max(-dst, 1) / 50), 0, 9);
/** Lowest latitude with aurora overhead. */
const auroraLatOf = (kp, dst) => Math.round(clamp(66.5 - 2 * kp - 0.008 * Math.max(0, -dst - 250), 20, 67) * 10) / 10;

/** Induced-current stress 0..1 of a city at geomagnetic latitude `mag`. */
function inducedStress(mag, dst) {
  const strength = clamp((-dst - 200) / 900, 0, 1);
  if (strength <= 0) return 0;
  const edge = 56 - 22 * strength; // the electrojet moves towards the equator
  return clamp((mag - edge) / 14, 0, 1) * (0.25 + 0.75 * strength) * (mag > 72 ? 0.7 : 1);
}

// ---- solar storm: flare and CME ----------------------------------------------------------------------

function spawnSolar(sim, st, params, opts, natural) {
  const rng = sim.rng(SOLAR_ID + '.source');
  const flareClass = Math.round(10 * (params.flareClass !== undefined ? params.flareClass : rng.powerLaw(1, 60, 1.1))) / 10;
  const cmeSpeedKms = Math.round(params.cmeSpeedKms !== undefined ? params.cmeSpeedKms : clamp(700 + 480 * dlog(1 + flareClass) + rng.normal(0, 260), 400, 3200));
  const earthDirected = params.earthDirected !== undefined ? params.earthDirected : !natural || rng.chance(0.22);
  // Fast clouds are slowed down by the solar wind on their way.
  const hours = Math.round(AU_KM / 3600 / (430 + (cmeSpeedKms - 430) * 0.78));
  // A southward magnetic field couples to the Earth's; its direction is unknown until arrival.
  const coupling = natural ? rng.range(0.05, 1.05) : rng.range(0.8, 1.1);
  const ev = sim.events.create('solar_storm', {
    lat: -23.4 * dcos(TWO_PI * (sim.yearFrac + 10 / 365)), lon: ((180 - 15 * sim.hour + 540) % 360) - 180, // subsolar point
    params: { flareClass, cmeSpeedKms, earthDirected, arrivalHours: earthDirected ? hours : 0 },
    cause: opts.cause, name: opts.name, phase: earthDirected ? 'forecast' : 'peak',
    severity: clamp(0.03 + 0.045 * dlog(1 + flareClass) + (earthDirected ? cmeSpeedKms / 14000 : 0), 0, 0.6),
    data: { arrival: earthDirected ? sim.tick + hours : -1, coupling, stormId: -1 },
  });
  st.live.push(ev.id);
  sim.events.log(ev, 'flare', { flareClass });
  if (earthDirected) {
    const dst = expectedDst(cmeSpeedKms, 0.9);
    ev.threats = threats(sim, dst, ev.data.arrival + 4);
    sim.events.log(ev, 'cme_launched', { speedKms: cmeSpeedKms, arrivalHours: hours });
  }
  return ev;
}

const expectedDst = (speed, coupling) => -Math.min(2000, 960 * dpow(speed / 2400, 2.3) * coupling);

function threats(sim, dst, eta) {
  const mag = sim.world.derived[SOLAR_ID].mag, list = [];
  for (let i = 0; i < mag.length; i++) {
    const s = inducedStress(mag[i], dst);
    if (s > 0.05) list.push({ city: i, eta, level: Math.round(100 * clamp(0.7 * s, 0, 1)) / 100, hazard: 'geomagnetic' });
  }
  return finishThreats(list);
}

// ---- geomagnetic storm -----------------------------------------------------------------------------------

function spawnGeomagnetic(sim, st, params, opts) {
  const rng = sim.rng(SOLAR_ID + '.storm');
  let { kp, dstNt } = params;
  if (dstNt === undefined) dstNt = kp !== undefined ? -50 * dexp((Math.min(kp, 9) - 5) / 1.92) : -rng.range(100, 500);
  if (kp === undefined) kp = kpOfDst(dstNt);
  kp = Math.round(clamp(kp, 5, 9) * 10) / 10;
  dstNt = Math.round(clamp(dstNt, -2000, -50));
  const durationHours = params.durationHours !== undefined ? Math.round(params.durationHours) : Math.round(clamp(rng.range(16, 34) + 18 * clamp(-dstNt / 1000, 0, 1), 6, 96));
  const strength = clamp(-dstNt / 1000, 0, 1);
  const ev = sim.events.create('geomagnetic_storm', {
    lat: 0, lon: 0, params: { kp, dstNt, durationHours, auroraLat: auroraLatOf(kp, dstNt) },
    cause: opts.cause, name: opts.name, phase: 'onset', severity: clamp(0.04 + 0.03 * (kp - 5) + 0.38 * strength, 0, 0.6),
    data: { peakAt: Math.max(2, Math.round(durationHours * 0.22)) },
  });
  if (dstNt < -200) ev.threats = threats(sim, dstNt, sim.tick + ev.data.peakAt);
  st.live.push(ev.id);
  return ev;
}

/** Storm profile 0..1: sudden commencement, main phase, slow recovery of the ring current. */
function profile(age, D, T) {
  if (age <= D) return clamp((age + 0.5) / D, 0, 1);
  return dexp((-3 * (age - D)) / Math.max(1, T - D));
}

function gridDamage(sim, ev, level) {
  const mag = sim.world.derived[SOLAR_ID].mag, rng = sim.rng(SOLAR_ID + '.grid');
  const world = sim.world;
  for (let i = 0; i < mag.length; i++) {
    const s = inducedStress(mag[i], ev.params.dstNt * level);
    if (s <= 0.02) continue;
    // Transformers overheat; hardened, well-run networks lose fewer. Local ground conductivity varies.
    const loss = 0.55 * s * (1.25 - 0.6 * world.resilience[world.cityCountry[i]]) * rng.range(0.4, 1.3);
    const seen = ev.hits.infra ? ev.hits.infra[i] || 0 : 0;
    if (loss > seen) {
      sim.impact.infra(ev, i, 'power', (loss - seen) / (1 - seen));
      sim.impact.infra(ev, i, 'comms', 0.3 * (loss - seen));
      if (seen === 0) ev.impact.affected += sim.cities.pop[i];
      ev.hits.infra[i] = Math.max(loss, ev.hits.infra[i]);
      const k = world.cityCountry[i];
      sim.impact.loss(ev, k, (loss - seen) * sim.cities.pop[i] * world.gdpPerCap[k] * 0.03);
    }
  }
}

// ---- module ---------------------------------------------------------------------------------------------------

export default {
  id: SOLAR_ID,
  version: 1,
  cadence: 1,
  eventTypes: ['solar_storm', 'geomagnetic_storm'],
  buildStatic,
  init: () => ({ live: [], quiet: 1.7, flares: 0 }),

  step(sim, st) {
    const rng = sim.rng(SOLAR_ID);
    if (sim.config.naturalHazards && sim.config.hazardRate > 0) {
      if (rng.chance((FLARES_PER_YEAR * activity(sim) * sim.config.hazardRate) / HOURS_PER_YEAR)) {
        st.flares++;
        spawnSolar(sim, st, {}, {}, true);
      }
    }
    // Background Kp wanders with the solar wind; new value every three hours like the real index.
    if (sim.tick % 3 === 0) st.quiet = clamp(st.quiet + 0.06 * (1.7 - st.quiet) + rng.normal(0, 0.32), 0, 4.7);
    let kp = st.quiet;

    if (st.live.length) {
      forLive(sim, st.live, (ev) => {
        const age = sim.tick - ev.startTick;
        if (ev.type === 'solar_storm') {
          const D = ev.data;
          if (ev.phase === 'forecast' && sim.tick >= D.arrival) {
            const dst = expectedDst(ev.params.cmeSpeedKms, D.coupling);
            ev.threats = [];
            sim.events.setPhase(ev, 'peak');
            sim.events.log(ev, 'cme_arrival', { dstNt: Math.round(dst) });
            if (dst <= -50) {
              const storm = spawnGeomagnetic(sim, st, { dstNt: dst }, { cause: ev });
              D.stormId = storm.id;
            }
          } else if (ev.phase === 'peak' && sim.tick - ev.phaseTick >= 12) { finishEvent(sim, ev); return false; }
          return true;
        }
        const T = ev.params.durationHours, P = ev.data.peakAt;
        const level = profile(age, P, T);
        kp = Math.max(kp, st.quiet + (ev.params.kp - st.quiet) * dpow(level, 0.6));
        if (ev.params.dstNt < -200 && age <= P + 2) { gridDamage(sim, ev, level); ev.severity = Math.max(ev.severity, impactSeverity(ev)); }
        if (ev.phase === 'onset' && age >= P) { ev.threats = []; sim.events.setPhase(ev, 'peak'); sim.events.log(ev, 'main_phase', { kp: ev.params.kp }); }
        else if (ev.phase === 'peak' && age >= P + 0.3 * (T - P)) sim.events.setPhase(ev, 'decay');
        else if (age >= T) { finishEvent(sim, ev); return false; }
        return true;
      });
    }
    sim.globals.kp = Math.round(clamp(kp, 0, 9) * 100) / 100;
  },

  spawn: (sim, st, params, opts, type) => (type === 'geomagnetic_storm' ? spawnGeomagnetic(sim, st, params, opts) : spawnSolar(sim, st, params, opts, false)),

  archiveEvent: (sim, st, ev) => (ev.type === 'solar_storm' ? { arrival: ev.data.arrival } : {}),

  queries: {
    /** Absolute geomagnetic latitude per city, degrees (static). */
    magneticLatitude: (sim) => sim.world.derived[SOLAR_ID].mag,
    /** Space-weather summary: { kp, activity, auroraLat, inTransit: [{ eventId, eta }] }. */
    status: (sim, st) => ({
      kp: sim.globals.kp, activity: activity(sim), auroraLat: auroraLatOf(sim.globals.kp, 0),
      inTransit: st.live.map((id) => sim.events.get(id)).filter((e) => e && e.phase === 'forecast').map((e) => ({ eventId: e.id, eta: e.data.arrival })),
    }),
  },
  metrics: { 'cosmic.kp': (sim) => sim.globals.kp },
};
