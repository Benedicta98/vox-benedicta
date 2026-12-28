// Asteroid and comet impacts: atmospheric entry (break-up, airburst or ground impact), blast,
// heat, crater, ejecta, seismic shaking, tsunami, dust and cooling.
//
// Scaling laws after Collins, Melosh & Marcus (2005), "Earth Impact Effects Program";
// occurrence after Brown et al. (2002).

import { haversineKm } from '../../core/geo.js';
import { PI, DEG2RAD, clamp, dasin, dcbrt, dexp, dlog, dlog10, dpow, dsin } from '../../core/dmath.js';
import { HOURS_PER_YEAR, cityRadiusKm, finishEvent, finishThreats, forLive, hasPoint, impactSeverity, isSea } from '../geology/common.js';

export const IMPACTOR_ID = 'cosmic.impactor';

const RATE_10M = 0.12;              // bodies ≥ 10 m per year
const SIZE_EXPONENT = 2.7;
const DENSITY = { ice: 1000, stone: 3200, iron: 7800 };
const J_PER_MT = 4.184e15;
const SCALE_H = 8000;               // atmospheric scale height, m
const BLAST_KMH = 1200, EJECTA_KMH = 9000;
const HALF_EARTH_KM = 20016;

// ---- physics --------------------------------------------------------------------------------------

/** What happens to the body: { energyMt, airburst, burstM, craterKm, waterCavityKm }. */
export function entry(diameterM, velocityKms, angleDeg, density, ocean, depthM) {
  const rho = DENSITY[density] || DENSITY.stone;
  const v = velocityKms * 1000, sin = dsin(angleDeg * DEG2RAD);
  const energyJ = 0.5 * rho * (PI / 6) * diameterM * diameterM * diameterM * v * v;
  const out = { energyMt: energyJ / J_PER_MT, airburst: false, burstM: 0, craterKm: 0, waterCavityKm: 0 };
  const strength = dpow(10, 2.107 + 0.0624 * Math.sqrt(rho)); // Pa
  const f = (4.07 * 2 * SCALE_H * strength) / (rho * diameterM * v * v * sin);
  if (f < 1) {
    const zBreak = -SCALE_H * (dlog(strength / (1.0 * v * v)) + 1.308 - 0.314 * f - 1.303 * Math.sqrt(1 - f));
    if (zBreak > 0) {
      const disp = diameterM * sin * Math.sqrt(rho / (2 * dexp(-zBreak / SCALE_H)));
      const zBurst = zBreak - 2 * SCALE_H * dlog(1 + (disp / (2 * SCALE_H)) * Math.sqrt(48));
      if (zBurst > 0) { out.airburst = true; out.burstM = zBurst; return out; }
    }
  }
  const cavity = (target, k) => k * dcbrt(rho / target) * dpow(diameterM, 0.78) * dpow(v, 0.44) * dpow(9.81, -0.22) * dcbrt(sin);
  if (ocean) {
    out.waterCavityKm = cavity(1000, 1.365) / 1000;
    if (diameterM < 0.25 * depthM) return out; // the water stops it
  }
  const transient = cavity(2700, 1.161) / 1000 * (ocean ? 0.7 : 1);
  out.craterKm = transient < 2.56 ? 1.25 * transient : (1.17 * dpow(transient, 1.13)) / dpow(3.2, 0.13);
  return out;
}

/** Peak overpressure (kPa) at ground distance r km. */
export function overpressureKpa(energyMt, burstM, rKm) {
  const s = dcbrt(energyMt * 1000);        // yield scaling, kt^(1/3)
  const r = Math.max(rKm * 1000, 50), x = r / s, z = burstM / s;
  const far = (cross, d) => ((75 * (cross / d)) / 4) * (1 + 3 * dpow(cross / d, 1.3));
  if (z > 0) {
    const mach = z < 550 ? (550 * z) / (1.2 * (550 - z)) : Infinity;
    if (x < mach) {
      const p0 = 3.14e11 * dpow(z, -2.6);
      // Far out only the sound wave is left; a meteor radiates it along its whole path (×3).
      const wave = 3 * far(290, Math.sqrt(x * x + z * z)) * dexp(-burstM / 32000);
      return Math.min(5000, Math.max((p0 * dexp(-34.87 * dpow(z, -1.73) * x)) / 1000, wave));
    }
    return Math.min(5000, far(289 + 0.65 * z, x));
  }
  return Math.min(5000, far(290, x));
}

/** Thermal exposure 0..1 at distance r km (1 = clothes ignite), zero beyond the fireball's horizon. */
function thermal(energyMt, airburst, rKm) {
  const J = energyMt * J_PER_MT;
  const fireballKm = 2e-6 * dcbrt(J);
  if (rKm > 130 * Math.sqrt(Math.max(fireballKm, 0.05))) return 0;
  const flux = (0.003 * J) / (2 * PI * Math.max(rKm, 0.5) * Math.max(rKm, 0.5) * 1e6);
  const need = 1e6 * dpow(energyMt, 1 / 6);
  return clamp((flux / need) * (airburst ? 0.6 : 1), 0, 1);
}

function radiusForKpa(E, z, kpa) {
  if (overpressureKpa(E, z, 0.05) < kpa) return 0;
  let lo = 0, hi = HALF_EARTH_KM;
  for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (overpressureKpa(E, z, mid) > kpa) lo = mid; else hi = mid; }
  return hi;
}

/** Global cooling from dust, soot and sulphate, °C. */
function coolingC(energyMt, ocean) {
  const x = dlog10(Math.max(energyMt, 1)) - 3;
  return x > 0 ? Math.min(20, 0.6 * x * x) * (ocean ? 0.6 : 1) : 0;
}

// ---- occurrence and discovery ------------------------------------------------------------------------

function spawn(sim, st, params, opts) {
  const world = sim.world, rng = sim.rng(IMPACTOR_ID + '.source');
  let { lat, lon } = opts;
  if (!hasPoint(opts)) { lat = dasin(rng.range(-1, 1)) / DEG2RAD; lon = rng.range(-180, 180); }
  const density = params.density || ['ice', 'stone', 'iron'][rng.weighted([0.06, 0.88, 0.06])];
  const diameterM = Math.round(10 * (params.diameterM !== undefined ? params.diameterM : rng.powerLaw(10, 15000, SIZE_EXPONENT))) / 10;
  const velocityKms = params.velocityKms !== undefined ? params.velocityKms : Math.round(10 * clamp(density === 'ice' ? rng.normal(45, 10) : rng.normal(19, 4), 11, 72)) / 10;
  // most likely entry angle 45°: probability ∝ sin 2θ
  const angleDeg = params.angleDeg !== undefined ? params.angleDeg : Math.round(clamp(dasin(Math.sqrt(rng.next())) / DEG2RAD, 10, 90));
  const leadDays = params.leadDays !== undefined ? params.leadDays : 0;
  const cell = world.grid.index(lat, lon);
  const ocean = isSea(world, cell);
  const X = entry(diameterM, velocityKms, angleDeg, density, ocean, ocean ? Math.max(10, -world.layers.elevation[cell]) : 0);
  const E = X.energyMt;
  const leadH = Math.round(leadDays * 24);
  const ev = sim.events.create('meteor_impact', {
    lat, lon, cause: opts.cause, name: opts.name, phase: leadH > 0 ? 'forecast' : 'onset',
    params: {
      diameterM, velocityKms, angleDeg, density, leadDays,
      energyMt: E < 1 ? Math.round(E * 1000) / 1000 : Math.round(E * 10) / 10,
      airburst: X.airburst, craterKm: Math.round(X.craterKm * 100) / 100, ocean,
    },
    severity: clamp(0.03 + 0.1 * dlog10(1 + E) * (leadH > 0 ? 0.8 : 1), 0.02, 0.9),
    radiusKm: Math.max(1, Math.round(radiusForKpa(E, X.burstM, 5))),
    data: { E, burstM: Math.round(X.burstM), hitAt: sim.tick + leadH, front: 0, ejecta: 0, waveRadiusKm: 0, struck: false, cavityKm: X.waterCavityKm, defence: 0, effort: 0 },
  });
  st.live.push(ev.id);
  if (leadH > 0) { forecast(sim, ev); sim.events.log(ev, 'discovered', { leadDays }); }
  else strike(sim, st, ev);
  return ev;
}

/** Source of the tsunami: the cavity in the water, limited by the depth of the sea. */
function oceanWave(sim, ev) {
  const cell = sim.world.grid.index(ev.lat, ev.lon);
  const depth = Math.max(20, -sim.world.layers.elevation[cell]);
  const cavity = ev.data.cavityKm;
  const height = Math.min(0.14 * cavity * 1000, depth); // m, at the rim of the cavity
  const amplitudeM = Math.min(300, height);
  return { amplitudeM, radiusKm: (cavity / 2) * (height / amplitudeM) };
}

function forecast(sim, ev) {
  const D = ev.data, E = D.E, world = sim.world, list = [];
  const reach = Math.min(6000, Math.max(radiusForKpa(E, D.burstM, 5), 10));
  world.forCitiesWithin(ev.lat, ev.lon, reach, (city, d) => {
    list.push({ city, eta: D.hitAt, level: Math.round(100 * clamp(0.15 + overpressureKpa(E, D.burstM, d) / 40, 0, 1)) / 100, hazard: 'blast' });
  });
  if (ev.params.ocean && !ev.params.airburst) {
    const w = oceanWave(sim, ev);
    const far = Math.min(12000, (w.radiusKm * w.amplitudeM * 2.5) / 2);
    if (far > 100) {
      for (const c of world.cities) {
        if (!c.coastal || c.elev > 60) continue;
        const d = haversineKm(ev.lat, ev.lon, c.lat, c.lon);
        if (d <= reach || d > far) continue;
        const runup = (2.5 * w.amplitudeM * w.radiusKm) / (w.radiusKm + d);
        list.push({ city: c.id, eta: D.hitAt + Math.ceil(d / 650), level: Math.round(100 * clamp(dlog(1 + runup) / 3.4, 0.05, 1)) / 100, hazard: 'tsunami' });
      }
    }
  }
  ev.threats = finishThreats(list);
}

// ---- the impact -----------------------------------------------------------------------------------------

function strike(sim, st, ev) {
  const D = ev.data, E = D.E, p = ev.params, world = sim.world;
  D.struck = true;
  D.hitAt = sim.tick;
  ev.threats = [];
  sim.events.setPhase(ev, 'onset');
  sim.events.log(ev, p.airburst ? 'airburst' : 'impact', { energyMt: p.energyMt, burstKm: Math.round(D.burstM / 100) / 10, craterKm: p.craterKm });
  D.blastKm = Math.min(HALF_EARTH_KM, Math.round(radiusForKpa(E, D.burstM, 0.5)));
  D.ejectaKm = E > 3e6 && !p.airburst ? HALF_EARTH_KM : 0;

  // heat of the fireball: at the speed of light
  if (E > 5 && p.velocityKms >= 13) {
    const horizon = Math.min(3000, 130 * Math.sqrt(2e-6 * dcbrt(E * J_PER_MT)));
    sim.impact.area(ev, 'thermal', ev.lat, ev.lon, horizon, (d, la, lo, city) => {
      const I = thermal(E, p.airburst, Math.sqrt(d * d + D.burstM * D.burstM * 1e-6 + (city < 0 ? 900 : 9)));
      return I > 0.04 ? I : 0;
    });
  }
  fronts(sim, ev);

  const rng = sim.rng(IMPACTOR_ID + '.cascade');
  if (p.ocean && !p.airburst && D.cavityKm > 0.3) {
    const w = oceanWave(sim, ev);
    D.waveRadiusKm = w.radiusKm;
    if (w.amplitudeM >= 0.5) sim.spawn('tsunami', { source: 'impact', sourceAmplitudeM: Math.round(w.amplitudeM * 10) / 10 }, { lat: ev.lat, lon: ev.lon, cause: ev });
  }
  if (!p.airburst) {
    const magnitude = 0.67 * dlog10(E * J_PER_MT) - 5.87;
    if (magnitude >= 6) sim.spawn('earthquake', { magnitude: Math.min(9.6, Math.round(magnitude * 10) / 10), depthKm: 3, faultType: 'normal' }, { lat: ev.lat, lon: ev.lon, cause: ev });
  }
  if (!p.ocean && E > 3) {
    const n = E > 1e6 ? 6 : E > 1e4 ? 3 : 1;
    for (let k = 0; k < n; k++) {
      const r = k === 0 ? 0 : (1 + 2 * rng.next()) * Math.min(12, 0.25 * dcbrt(E));
      sim.spawn('wildfire', { ignition: 'impact', startSizeKm2: clamp(6 * dpow(E, 0.6), 5, 2000) }, {
        lat: clamp(ev.lat + r * dsin(k * 2.1), -89, 89), lon: ev.lon + r * dsin(k * 2.1 + 1.57), cause: ev,
      });
    }
  }
  st.dust += coolingC(E, p.ocean && p.craterKm === 0);
  ev.severity = Math.max(ev.severity, clamp(0.03 + 0.12 * dlog10(1 + E), 0, 1), impactSeverity(ev));
}

/** Applies the parts of the blast wave and the ejecta curtain that arrive during this hour. */
function fronts(sim, ev) {
  const D = ev.data;
  if (D.front < D.blastKm) {
    const to = Math.min(D.blastKm, D.front + BLAST_KMH);
    blast(sim, ev, D.front, to);
    D.front = to;
  }
  if (D.ejecta < D.ejectaKm) {
    const to = Math.min(D.ejectaKm, D.ejecta + EJECTA_KMH);
    ejecta(sim, ev, D.ejecta, to);
    D.ejecta = to;
  }
}

const blastLethality = (kpa) => clamp((kpa - 5) / 25, 0, 1);

function blast(sim, ev, from, to) {
  const world = sim.world, grid = world.grid, D = ev.data, E = D.E;
  const crater = ev.params.craterKm / 2;
  world.forCitiesWithin(ev.lat, ev.lon, to, (city, d) => {
    if (from > 0 && d <= from) return;
    const R = 0.5 * cityRadiusKm(world.cities[city].pop);
    if (d < crater) { sim.impact.city(ev, 'blast', city, 5000, { lethality: 2 }); return; }
    const kpa = overpressureKpa(E, D.burstM, Math.sqrt(d * d + R * R));
    if (kpa >= 5) sim.impact.city(ev, 'blast', city, kpa, { lethality: blastLethality(kpa) });
    if (kpa >= 0.5 && kpa < 12) {
      // shattered windows: many injured, hardly any deaths
      const country = world.cityCountry[city], pop = sim.cities.pop[city];
      sim.impact.casualties(ev, country, 0, { city, injured: pop * 0.0015 * kpa, lossUsd: pop * world.gdpPerCap[country] * 0.0015 * kpa });
    }
  });
  const r5 = Math.min(to, radiusForKpa(E, D.burstM, 6) + 80);
  if (r5 <= from) return;
  grid.forCellsWithin(ev.lat, ev.lon, r5, (cell, d) => {
    if (!(world.cellRuralPop[cell] > 0) || (from > 0 && d <= from)) return;
    if (d > 700) {
      const kpa = overpressureKpa(E, D.burstM, d);
      if (kpa >= 6) sim.impact.cell(ev, 'blast', cell, kpa, { lethality: blastLethality(kpa) });
      return;
    }
    // the damage zone may be much smaller than the cell: sample 5 × 5 points in it
    const la = grid.latOf(cell), lo = grid.lonOf(cell);
    let n = 0, sum = 0;
    for (let a = -2; a <= 2; a++) {
      for (let b = -2; b <= 2; b++) {
        const kpa = overpressureKpa(E, D.burstM, haversineKm(ev.lat, ev.lon, la + a * 0.2 * grid.cellDeg, lo + b * 0.2 * grid.cellDeg));
        if (kpa >= 6) { n++; sum += Math.min(kpa, 200); }
      }
    }
    if (n) {
      const kpa = sum / n, share = n / 25;
      sim.impact.cell(ev, 'blast', cell, kpa, { exposure: share, lethality: blastLethality(kpa) / Math.sqrt(share) });
    }
  });
}

/** Ejecta of a giant impact falls back all over the planet and heats the sky. */
function ejecta(sim, ev, from, to) {
  const world = sim.world, grid = world.grid;
  const heat = clamp((dlog10(ev.data.E) - 6.4) / 2.6, 0, 1);
  const at = (d) => heat * clamp(1.05 - d / 26000, 0.2, 1);
  for (const c of world.cities) {
    const d = haversineKm(ev.lat, ev.lon, c.lat, c.lon);
    if (d >= from && d < to + 1) sim.impact.city(ev, 'thermal', c.id, at(d));
  }
  for (let cell = 0; cell < grid.size; cell++) {
    if (!(world.cellRuralPop[cell] > 0)) continue;
    const d = haversineKm(ev.lat, ev.lon, grid.latOf(cell), grid.lonOf(cell));
    if (d >= from && d < to + 1) sim.impact.cell(ev, 'thermal', cell, at(d));
  }
}

// ---- planetary defence --------------------------------------------------------------------------------------

const DEFENCE = { kinetic: { costUsd: 1.5e9, prepDays: 150 }, nuclear: { costUsd: 6e9, prepDays: 90 } };

/** Chance that the missions launched so far push the body off its course. */
function successChance(ev, method, leadDays) {
  const d = ev.params.diameterM;
  const left = leadDays - DEFENCE[method].prepDays;
  if (left <= 0) return 0;
  // needed push grows with the mass, the available push with the time left to drift
  const size = method === 'kinetic' ? 170 : 900;
  return clamp(0.92 / (1 + dpow(d / (size * Math.sqrt(left / 300)), 2.2)), 0, 0.92);
}

function deflect(sim, st, payload) {
  const ev = sim.events.get(payload.event);
  if (!ev || ev.type !== 'meteor_impact' || ev.endTick >= 0) return { ok: false, error: 'no_such_event' };
  if (ev.phase !== 'forecast') return { ok: false, error: 'too_late' };
  const method = DEFENCE[payload.method] ? payload.method : 'kinetic';
  const lead = (ev.data.hitAt - sim.tick) / 24;
  const chance = successChance(ev, method, lead);
  if (chance <= 0) return { ok: false, error: 'too_late' };
  if (ev.data.effort >= 3) return { ok: false, error: 'limit_reached' };
  ev.data.effort++;
  st.missions.push({ id: ev.id, method, chance, at: sim.tick + Math.round(24 * (DEFENCE[method].prepDays + 0.3 * (lead - DEFENCE[method].prepDays))) });
  sim.events.log(ev, 'mission_launched', { method });
  return { ok: true, chance };
}

function missions(sim, st) {
  for (let i = 0; i < st.missions.length; i++) {
    const m = st.missions[i];
    if (sim.tick < m.at) continue;
    st.missions.splice(i--, 1);
    const ev = sim.events.get(m.id);
    if (!ev || ev.endTick >= 0 || ev.phase !== 'forecast') continue;
    const ok = sim.rng(IMPACTOR_ID + '.defence').chance(m.chance);
    sim.events.log(ev, ok ? 'deflected' : 'mission_failed', { method: m.method });
    if (ok) { ev.threats = []; ev.data.deflected = true; ev.severity = 0.1; sim.events.end(ev); }
  }
}

// ---- module --------------------------------------------------------------------------------------------------

export default {
  id: IMPACTOR_ID,
  version: 1,
  cadence: 1,
  eventTypes: ['meteor_impact'],
  init: () => ({ live: [], missions: [], dust: 0 }),

  step(sim, st) {
    if (sim.tick % 24 === 6) {
      if (sim.config.naturalHazards && sim.config.hazardRate > 0) {
        const rng = sim.rng(IMPACTOR_ID);
        if (rng.chance((RATE_10M * 24 * sim.config.hazardRate) / HOURS_PER_YEAR)) {
          const diameterM = rng.powerLaw(10, 15000, SIZE_EXPONENT);
          // Surveys know most large bodies; small ones come unannounced or are seen hours before.
          const known = rng.chance(clamp((dlog10(diameterM) - 0.9) / 2, 0.05, 0.95));
          const leadDays = !known ? 0 : diameterM < 60 ? Math.round(rng.range(0.2, 6) * 10) / 10 : Math.round(rng.range(10, 60 + 2 * Math.min(diameterM, 1500)));
          sim.spawn('meteor_impact', { diameterM, leadDays }, {});
        }
      }
      // Soot and dust spread through the stratosphere over a few weeks; the climate module decays them.
      if (st.dust > 0) {
        const d = st.dust < 1e-5 ? st.dust : st.dust * 0.12;
        sim.globals.aerosolCooling += d;
        st.dust -= d;
      }
    }
    if (st.missions.length) missions(sim, st);
    if (!st.live.length) return;
    forLive(sim, st.live, (ev) => {
      const D = ev.data;
      if (!D.struck) {
        if (sim.tick >= D.hitAt) strike(sim, st, ev);
        return true;
      }
      fronts(sim, ev);
      const age = sim.tick - D.hitAt;
      if (ev.phase === 'onset' && age >= 1) sim.events.setPhase(ev, 'peak');
      else if (ev.phase === 'peak' && age >= 6 && D.front >= D.blastKm) sim.events.setPhase(ev, 'decay');
      else if (ev.phase === 'decay' && age >= (D.E > 100 ? 24 * 14 : 48)) { finishEvent(sim, ev); return false; }
      if (age <= 24) ev.severity = Math.max(ev.severity, impactSeverity(ev));
      return true;
    });
  },

  spawn,
  archiveEvent: (sim, st, ev) => ({ burstM: ev.data.burstM, hitAt: ev.data.hitAt, deflected: !!ev.data.deflected }),

  commands: {
    /** { event, method: 'kinetic' | 'nuclear' } — launches a deflection mission. */
    'impactor:deflect': deflect,
  },
  queries: {
    commands: () => [{
      type: 'impactor:deflect', target: 'event', costUsd: null,
      label: { hu: 'Eltérítő küldetés indítása', en: 'Launch a deflection mission' },
      describe: {
        hu: 'Űreszköz indul, hogy letérítse pályájáról a közeledő égitestet. Kis testnél és hosszú előrejelzési időnél van jó esélye; a felkészülés hónapokig tart.',
        en: 'A spacecraft is sent to push the approaching body off its course. The chances are good for small bodies and long warning times; preparation takes months.',
      },
      params: {
        method: {
          kind: 'enum', options: ['kinetic', 'nuclear'], default: 'kinetic', label: { hu: 'Módszer', en: 'Method' },
          optionLabels: { kinetic: { hu: 'Becsapódó szonda', en: 'Kinetic impactor' }, nuclear: { hu: 'Nukleáris robbantás', en: 'Nuclear standoff burst' } },
        },
      },
    }],
    /** Outlook of an approaching body: { hoursLeft, energyMt, radii: { kPa: km }, chance: { kinetic, nuclear } }. */
    outlook(sim, st, { event }) {
      const ev = sim.events.get(event);
      if (!ev || ev.type !== 'meteor_impact' || ev.endTick >= 0) return null;
      const D = ev.data, lead = (D.hitAt - sim.tick) / 24;
      return {
        hoursLeft: Math.max(0, D.hitAt - sim.tick), energyMt: ev.params.energyMt,
        radii: { 5: radiusForKpa(D.E, D.burstM, 5), 20: radiusForKpa(D.E, D.burstM, 20), 35: radiusForKpa(D.E, D.burstM, 35) },
        chance: { kinetic: D.struck ? 0 : successChance(ev, 'kinetic', lead), nuclear: D.struck ? 0 : successChance(ev, 'nuclear', lead) },
      };
    },
  },
};
