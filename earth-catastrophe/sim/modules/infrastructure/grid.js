// infrastructure.grid — service levels of the five city infrastructure systems, the
// dependencies between them, cascading grid failures, repairs, and the outage events
// (`blackout`, `comms_outage`, `water_crisis`).
//
// Physical integrity (`cities.*Int`) is reduced by hazards through `sim.impact`; this module
// turns integrity into delivered service, restores integrity over time and declares events
// when thresholds are crossed. See README.md for the model and its parameters.

import { clamp, haversineKm } from '../../core/geo.js';
import { dexp, dlog, dpow } from '../../core/dmath.js';
import { causeClass, enumCause, outageSeverity, geomagLat, geomagStress, dominantEvent, payloadId, payloadNum, priceLevel, L } from './common.js';

export const GRID_ID = 'infrastructure.grid';

const SYSTEMS = ['power', 'comms', 'water', 'transport', 'health'];
const INT_COLS = ['powerInt', 'commsInt', 'waterInt', 'transportInt', 'healthInt'];
const EVENT_OF = { power: 'blackout', comms: 'comms_outage', water: 'water_crisis' };
const SYS_OF_TYPE = { blackout: 'power', comms_outage: 'comms', water_crisis: 'water' };
const EVENT_SYSTEMS = ['power', 'comms', 'water'];

/** Cause classes stored per fault (index into this list). */
const CLS = ['technical', 'storm', 'earthquake', 'geomagnetic', 'cascade', 'heat', 'cold', 'flood', 'power', 'drought',
  'contamination', 'cable', 'snow', 'ash', 'fire', 'impact', 'supply', 'epidemic', 'cosmic', 'climate', 'strike'];
const clsIndex = (cls) => Math.max(0, CLS.indexOf(cls));

// ---- parameters ---------------------------------------------------------------------------
export const GRID_PARAMS = {
  /** People without service in one city before it counts towards an outage event. */
  minPeople: 20000,
  /** Service level below which a city's outage is declared … */
  declareBelow: { power: 0.7, comms: 0.6, water: 0.6 },
  /** … and above which it is considered restored. */
  releaseAbove: 0.9,
  /** Repair time constants per system, days (power, comms, water, transport, health). */
  tauDays: [9, 6, 14, 20, 30],
  /** Constant term of the repair law d(int)/dt = (1 - int + floor) / tau · speed. */
  repairFloor: 0.08,
  /** Share of comms / water / hospital function lost in the unpowered part of a city once back-up runs out. */
  commsOnPower: 0.85, waterOnPower: 0.8, healthOnPower: 0.75,
  /** Immediate transport loss in the unpowered share (signals, electric rail, fuel pumps). */
  transportOnPower: 0.25,
  healthOnWater: 0.35, healthOnTransport: 0.3,
  /** Cascades: a city that loses more than this share of its supply within an hour may trip its neighbours. */
  cascadeDrop: 0.3, cascadeBase: 0.5, cascadeHopDecay: 0.55, cascadeMaxHop: 5,
  /** Natural technical failures per year, world-wide (scaled by config.hazardRate). */
  backgroundPerYear: { power: 3.2, comms: 1.4, water: 1.0 },
  /** Hourly trip probability of a fully stressed high-latitude grid during a geomagnetic storm. */
  gicTripPerHour: 0.1,
};
const P = GRID_PARAMS;

// ---- static ---------------------------------------------------------------------------------

function buildStatic(world) {
  const nCity = world.cities.length, nC = world.countries.length;
  const cities = world.cities;
  const absMagLat = new Float32Array(nCity);
  const hiLat = [];
  for (let c = 0; c < nCity; c++) {
    absMagLat[c] = Math.abs(geomagLat(cities[c].lat, cities[c].lon));
    if (absMagLat[c] >= 44) hiLat.push(c);
  }

  // Grid neighbourhoods: up to 4 nearest cities of the same country (≤ 900 km) and up to 2
  // across a land border (≤ 600 km). Coupling weight falls with distance; interconnectors are weaker.
  const linkStart = new Int32Array(nCity + 1);
  const linkTo = [], linkW = [];
  for (let c = 0; c < nCity; c++) {
    linkStart[c] = linkTo.length;
    const k = world.cityCountry[c];
    if (k < 0) continue;
    const here = cities[c];
    const dom = [], cross = [];
    for (const o of world.countryCities[k]) {
      if (o === c) continue;
      const d = haversineKm(here.lat, here.lon, cities[o].lat, cities[o].lon);
      if (d <= 900) dom.push([o, d]);
    }
    for (const nb of world.countries[k].neighbors || []) {
      for (const o of world.countryCities[nb] || []) {
        const d = haversineKm(here.lat, here.lon, cities[o].lat, cities[o].lon);
        if (d <= 600) cross.push([o, d]);
      }
    }
    const byDist = (a, b) => a[1] - b[1] || a[0] - b[0];
    dom.sort(byDist); cross.sort(byDist);
    for (const [o, d] of dom.slice(0, 4)) { linkTo.push(o); linkW.push(dexp(-d / 600)); }
    for (const [o, d] of cross.slice(0, 2)) { linkTo.push(o); linkW.push(0.4 * dexp(-d / 600)); }
  }
  linkStart[nCity] = linkTo.length;

  // Per-country constants.
  const cityShare = new Float64Array(nCity);     // share of the country's listed urban population
  const cityPop = new Float64Array(nC);
  for (let c = 0; c < nCity; c++) if (world.cityCountry[c] >= 0) cityPop[world.cityCountry[c]] += cities[c].pop;
  for (let c = 0; c < nCity; c++) {
    const k = world.cityCountry[c];
    cityShare[c] = k >= 0 && cityPop[k] > 0 ? cities[c].pop / cityPop[k] : 0;
  }
  /** How far the state of the listed cities stands for the whole country: fully for their own people, half for the rest. */
  const cover = new Float32Array(nC);
  for (let k = 0; k < nC; k++) cover[k] = 0.5 + 0.5 * clamp(cityPop[k] / Math.max(1, world.countries[k].pop), 0, 1);
  const reserve = new Float32Array(nC), hydro = new Float32Array(nC);
  const battH = new Float32Array(nC), tankH = new Float32Array(nC), genH = new Float32Array(nC);
  const sampleStart = new Int32Array(nC + 1), sampleCells = [];
  const bgWeight = new Float64Array(nCity);
  for (let k = 0; k < nC; k++) {
    const r = world.resilience[k];
    reserve[k] = 0.12 + 0.2 * r;              // generation reserve margin
    battH[k] = 4 + 8 * r;                     // telecom battery back-up, hours
    tankH[k] = 6 + 18 * r;                    // water storage / back-up pumping, hours
    genH[k] = 24 + 72 * r;                    // hospital generator fuel, hours
    const mix = world.countryEnergyMix[world.countries[k].iso3];
    hydro[k] = mix ? clamp(mix.hydro || 0, 0, 1) : 0.15;
    // a few land cells per country to sense drought (for hydro output)
    sampleStart[k] = sampleCells.length;
    const cells = world.countryCells[k];
    const stepN = Math.max(1, Math.floor(cells.length / 16));
    for (let i = 0; i < cells.length; i += stepN) if (world.layers.landFrac[cells[i]] >= 128) sampleCells.push(cells[i]);
  }
  sampleStart[nC] = sampleCells.length;
  for (let c = 0; c < nCity; c++) {
    const k = world.cityCountry[c];
    bgWeight[c] = k >= 0 ? Math.sqrt(cities[c].pop) * (1.5 - world.resilience[k]) : 0;
  }
  return {
    absMagLat, hiLat, linkStart, linkTo: Int32Array.from(linkTo), linkW: Float32Array.from(linkW),
    cityShare, cityPop, cover, reserve, hydro, battH, tankH, genH,
    sampleStart, sampleCells: Int32Array.from(sampleCells), bgWeight,
    // scratch buffers (no meaning between steps)
    def: [0, 1, 2, 3, 4].map(() => new Float64Array(nC)),
    queue: [],
  };
}

/** Repair capability of a country from its political conditions: organisation, engineering base, war. */
function repairCapability(sim, k) {
  const p = sim.politics(k);
  return (0.35 + 0.9 * (0.5 * p.governance + 0.5 * p.infra)) * (1 - 0.5 * p.war);
}

// ---- state ----------------------------------------------------------------------------------

function init(sim) {
  const n = sim.cities.pop.length, nC = sim.countries.pop.length;
  const perSys = (make) => ({ power: make(), comms: make(), water: make(), transport: make(), health: make() });
  const supply = new Float32Array(nC).fill(1);
  const speedK = new Float32Array(nC);
  for (let k = 0; k < nC; k++) speedK[k] = repairCapability(sim, k);
  return {
    active: new Uint8Array(n),                         // city needs a full update this tick
    fault: perSys(() => new Float32Array(n)),          // service lost without physical damage, 0..1
    rate: perSys(() => new Float32Array(n)),           // restoration of that fault per hour
    fcause: perSys(() => new Int32Array(n)),           // event id behind the fault (0 = none)
    fcls: perSys(() => new Uint8Array(n)),             // cause class of the fault (index into CLS)
    pc: new Float32Array(n).fill(1),                   // continuously energised share last tick
    outH: new Float32Array(n),                         // hours the unpowered share has been dark
    hop: new Uint8Array(n),                            // cascade generation of the current trip
    prio: new Uint8Array(n), prioUntil: new Int32Array(n),
    boost: new Float32Array(n), boostUntil: new Int32Array(n),
    cityEv: { power: new Int32Array(n), comms: new Int32Array(n), water: new Int32Array(n) },
    evList: [],                                        // ids of this module's active events
    supply,                                            // generation adequacy per country 0..1
    demand: new Float32Array(nC).fill(1),
    drought: new Float32Array(nC),
    capacity: new Float32Array(nC).fill(1),
    derate: new Float32Array(nC), derateUntil: new Int32Array(nC),
    shedCls: new Uint8Array(nC), shedCause: new Int32Array(nC),
    speedK,
    supplyDirty: 1,
    wasActive: 0,
    stats: { cascades: 0, cascadeTrips: 0, background: 0, gicTrips: 0 },
  };
}

// ---- faults and events ----------------------------------------------------------------------

/** Takes away part of a system's service without damaging it; it comes back linearly over `hours`. */
function applyFault(st, sys, c, loss, hours, causeId, cls) {
  loss = clamp(loss, 0, 0.98);
  if (!(loss > 0)) return false;
  const f = st.fault[sys];
  if (loss < f[c]) return false;
  f[c] = loss;
  st.rate[sys][c] = loss / Math.max(1, hours);
  st.fcause[sys][c] = causeId > 0 ? causeId : 0;
  st.fcls[sys][c] = clsIndex(cls);
  st.active[c] = 1;
  return true;
}

function createEvent(sim, st, sys, lat, lon, cls, cause, extra) {
  const type = EVENT_OF[sys];
  const ev = sim.events.create(type, {
    lat, lon, cause: cause || null, severity: 0.03, radiusKm: (extra && extra.radiusKm) || 25, phase: 'onset',
    name: (extra && extra.name) || '',
    params: {
      radiusKm: (extra && extra.radiusKm) || 25,
      severity: (extra && extra.severity) || 0,
      durationHours: (extra && extra.durationHours) || 0,
      cause: enumCause(type, cls),
      peopleAffected: 0,
    },
    data: { sys, cls, cities: [], peak: 0, spawned: !!(extra && extra.spawned), cascadeId: 0, hold: (extra && extra.hold) || 0 },
  });
  st.evList.push(ev.id);
  return ev;
}

function join(sim, st, ev, sys, c) {
  if (st.cityEv[sys][c] !== 0) return false;
  st.cityEv[sys][c] = ev.id;
  ev.data.cities.push(c);
  return true;
}

const JOIN_KM = { geomagnetic: 30000, cascade: 1500, technical: 300, power: 2500 };

/** Finds the outage event a city's failure belongs to (same system, class and cause, nearby), or creates one. */
function attach(sim, st, sys, c, cls, cause, national) {
  const type = EVENT_OF[sys];
  const city = sim.world.cities[c];
  const causeId = cause ? cause.id : -1;
  const reach = national ? 8000 : JOIN_KM[cls] || 700;
  const country = sim.world.cityCountry[c];
  for (let i = 0; i < st.evList.length; i++) {
    const e = sim.events.get(st.evList[i]);
    if (!e || e.endTick >= 0 || e.type !== type || e.data.cls !== cls || e.causeId !== causeId) continue;
    if ((e.data.national ? 1 : 0) !== (national ? 1 : 0) || (national && e.country !== country)) continue;
    if (haversineKm(city.lat, city.lon, e.lat, e.lon) <= e.radiusKm + reach) { join(sim, st, e, sys, c); return e; }
  }
  const ev = createEvent(sim, st, sys, city.lat, city.lon, cls, cause);
  if (national) { ev.data.national = 1; ev.country = country; }
  join(sim, st, ev, sys, c);
  return ev;
}

function lastEventOf(sim, c) {
  const id = sim.cities.lastEvent[c];
  return id >= 0 ? sim.events.get(id) : null;
}

/** Why is this system down in this city? → { cls, cause } */
function diagnose(sim, st, sys, c) {
  const C = sim.cities;
  const s = SYSTEMS.indexOf(sys);
  const integrity = C[INT_COLS[s]][c], flt = st.fault[sys][c];
  if (sys === 'power') {
    const k = sim.world.cityCountry[c];
    if (integrity * (1 - flt) >= 0.75 && k >= 0 && st.supply[k] < 0.97) {
      const id = st.shedCause[k];
      return { cls: CLS[st.shedCls[k]], cause: id > 0 ? sim.events.get(id) : null, national: true };
    }
  } else if (integrity * (1 - flt) >= 0.75) {
    // the system itself is fine: it is starved of electricity
    const pe = st.cityEv.power[c];
    return { cls: 'power', cause: pe ? sim.events.get(pe) : lastEventOf(sim, c) };
  }
  if (flt > 1 - integrity) {
    const id = st.fcause[sys][c];
    return { cls: CLS[st.fcls[sys][c]], cause: id > 0 ? sim.events.get(id) : null };
  }
  const ev = lastEventOf(sim, c);
  return { cls: ev ? causeClass(ev) : 'technical', cause: ev };
}

/** Hours until the system is back above the release threshold (rough, for forecasts). */
function etaHours(sim, st, S, sys, c) {
  const C = sim.cities, s = SYSTEMS.indexOf(sys);
  const k = sim.world.cityCountry[c];
  let h = 0;
  const f = st.fault[sys][c], r = st.rate[sys][c];
  if (f > 0.1 && r > 0) h = (f - 0.1) / r;
  const x = 1 - C[INT_COLS[s]][c];
  if (x > 0.1) {
    const speed = Math.max(0.05, (k >= 0 ? st.speedK[k] : 0.5) * (1 - 0.5 * C.damage[c]) * (0.35 + 0.65 * C.transport[c]));
    h = Math.max(h, (P.tauDays[s] * 24 * dlog((x + P.repairFloor) / (0.1 + P.repairFloor))) / speed);
  }
  if (sys !== 'power' && C.power[c] < 0.9) h = Math.max(h, etaHours(sim, st, S, 'power', c));
  return h;
}

/**
 * Starts an outage over an area: cities within the radius lose `severity` of the service
 * (less towards the edge) for about `hours`.
 */
function startOutage(sim, st, sys, o) {
  const world = sim.world;
  const members = [];
  world.forCitiesWithin(o.lat, o.lon, o.radiusKm, (c, d) => { members.push(c, d); });
  if (!members.length) {
    const near = world.nearestCity(o.lat, o.lon, o.radiusKm + 150);
    if (!near) return null;
    members.push(near.id, 0);
  }
  const ev = createEvent(sim, st, sys, o.lat, o.lon, o.cls, o.cause, {
    radiusKm: o.radiusKm, severity: o.severity, durationHours: o.hours, name: o.name, spawned: true, hold: sim.tick + 1,
  });
  for (let i = 0; i < members.length; i += 2) {
    const c = members[i], d = members[i + 1];
    const x = d / Math.max(1, o.radiusKm);
    applyFault(st, sys, c, o.severity * (1 - 0.5 * x * x), o.hours, ev.id, o.cls);
    join(sim, st, ev, sys, c);
  }
  return ev;
}

// ---- supply & demand (daily) ----------------------------------------------------------------

function updateSupply(sim, st, S) {
  const world = sim.world, K = sim.countries, F = sim.fields;
  const nC = K.pop.length, tick = sim.tick;
  const genLoss = sim.query('infrastructure.industry', 'generationLoss');
  for (let k = 0; k < nC; k++) {
    const list = world.countryCities[k];
    // repair capability: institutions × money × public order
    const gdp = K.gdp[k];
    const budgetF = 0.6 + 0.4 * Math.min(1, gdp > 0 ? K.budget[k] / (0.003 * gdp) : 0);
    st.speedK[k] = repairCapability(sim, k) * budgetF * (0.6 + 0.4 * clamp(K.stability[k], 0, 1));
    if (!list.length) continue;

    // demand: heat and cold spells raise the load (sensed at the largest cities)
    let add = 0, hot = 0, cold = 0, wsum = 0;
    const top = Math.min(6, list.length);
    for (let i = 0; i < top; i++) {
      const c = list[i], cell = world.cityCell[c];
      const t = F.temp[cell], an = F.tempAnom[cell], w = S.cityShare[c];
      wsum += w;
      if (an > 3 && t > 20) { const a = 0.035 * (an - 3) * Math.min(1, (t - 20) / 8); add += w * a; hot += w * a; }
      else if (an < -3 && t < 10) { const a = 0.03 * (-an - 3) * Math.min(1, (10 - t) / 15); add += w * a; cold += w * a; }
    }
    const demand = 1 + (wsum > 0 ? Math.min(0.6, add / wsum) : 0);

    // drought → hydro output
    let dr = 0, n = 0;
    for (let i = S.sampleStart[k]; i < S.sampleStart[k + 1]; i++) { dr += F.cropStress[S.sampleCells[i]]; n++; }
    dr = n ? clamp(dr / n, 0, 1) : 0;

    let derate = 0;
    if (st.derate[k] > 0) { if (tick >= st.derateUntil[k]) st.derate[k] = 0; else derate = st.derate[k]; }
    const lost = genLoss ? genLoss[k] : 0;
    const capacity = Math.max(0.1, 1 - S.hydro[k] * 0.65 * dr - lost - derate);
    let sup = Math.min(1, (capacity * (1 + S.reserve[k])) / demand);
    if (sup > 0.985) sup = 1;
    st.demand[k] = demand; st.drought[k] = dr; st.capacity[k] = capacity;

    if (sup < 1) {
      // what is behind the shortfall?
      const c0 = world.cities[list[0]];
      let cls = 'technical', cause = null;
      const heatPart = demand - 1, hydroPart = S.hydro[k] * 0.65 * dr, plantPart = lost + derate;
      if (heatPart >= hydroPart && heatPart >= plantPart) {
        cls = hot >= cold ? 'heat' : 'cold';
        cause = sim.events.nearestActive(c0.lat, c0.lon, hot >= cold ? ['heatwave'] : ['cold_wave', 'blizzard'], 2500);
      } else if (hydroPart >= plantPart) {
        cls = 'drought';
        cause = sim.events.nearestActive(c0.lat, c0.lon, ['drought', 'heatwave'], 2500);
      } else {
        cause = dominantEvent(sim, k, ['blackout', 'comms_outage', 'water_crisis']);
        cls = cause ? causeClass(cause) : 'technical';
        if (cls === 'contamination') cls = 'technical';
      }
      st.shedCls[k] = clsIndex(cls);
      st.shedCause[k] = cause ? cause.id : 0;
    }
    if (sup !== st.supply[k]) {
      st.supply[k] = sup;
      for (let i = 0; i < list.length; i++) st.active[list[i]] = 1;
    }
    if (sup < 0.9) {
      // rolling blackouts across the country are an event even though no single city is fully dark
      const C = sim.cities;
      const cause = st.shedCause[k] > 0 ? sim.events.get(st.shedCause[k]) : null;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (st.cityEv.power[c] === 0 && (1 - sup) * C.pop[c] >= P.minPeople) attach(sim, st, 'power', c, CLS[st.shedCls[k]], cause, true);
      }
    }
  }
  st.supplyDirty = 0;
}

// ---- geomagnetic storms -----------------------------------------------------------------------

function geomagnetic(sim, st, S) {
  const kp = sim.globals.kp;
  const world = sim.world, C = sim.cities;
  const rng = sim.rng('infrastructure.grid.gic');
  let cause;
  for (let i = 0; i < S.hiLat.length; i++) {
    const c = S.hiLat[i];
    const stress = geomagStress(S.absMagLat[c], kp);
    if (stress <= 0 || C.pop[c] <= 0) continue;
    const k = world.cityCountry[c];
    const r = k >= 0 ? world.resilience[k] : 0.5;
    const draw = rng.next();
    if (cause === undefined) cause = sim.events.nearestActive(0, 0, ['geomagnetic_storm', 'solar_storm'], 30000);
    // satellite links, HF radio and network timing suffer first
    if (st.fault.comms[c] < 0.2 * stress) applyFault(st, 'comms', c, 0.25 * stress, 10, cause ? cause.id : 0, 'geomagnetic');
    if (draw >= P.gicTripPerHour * stress * (1.2 - 0.5 * r) || st.fault.power[c] > 0.3) continue;
    // induced currents trip protection relays: a regional voltage collapse, hours to restore
    const loss = 0.35 + 0.55 * stress * rng.next();
    const hours = (3 + 14 * rng.next()) * (1.4 - r);
    if (applyFault(st, 'power', c, loss, hours, cause ? cause.id : 0, 'geomagnetic')) {
      st.stats.gicTrips++;
      if (st.cityEv.power[c] === 0) attach(sim, st, 'power', c, 'geomagnetic', cause);
    }
  }
}

// ---- hourly city update -------------------------------------------------------------------------

function updateCities(sim, st, S) {
  const world = sim.world, C = sim.cities, K = sim.countries;
  const n = C.pop.length, nC = K.pop.length, tick = sim.tick;
  const cc = world.cityCountry, res = world.resilience;
  const ints = [C.powerInt, C.commsInt, C.waterInt, C.transportInt, C.healthInt];
  const pI = ints[0], cI = ints[1], wI = ints[2], tI = ints[3], hI = ints[4];
  const flt = [st.fault.power, st.fault.comms, st.fault.water, st.fault.transport, st.fault.health];
  const rate = [st.rate.power, st.rate.comms, st.rate.water, st.rate.transport, st.rate.health];
  const act = st.active, supply = st.supply, outH = st.outH, pcPrev = st.pc, hop = st.hop;
  const def = S.def;
  const queue = S.queue;
  queue.length = 0;
  let any = 0;
  if (st.wasActive) for (let s = 0; s < 5; s++) def[s].fill(0);

  for (let c = 0; c < n; c++) {
    if (act[c] === 0 && pI[c] === 1 && cI[c] === 1 && wI[c] === 1 && tI[c] === 1 && hI[c] === 1) continue;
    if (!any) { any = 1; if (!st.wasActive) for (let s = 0; s < 5; s++) def[s].fill(0); }
    const k = cc[c];
    const r = k >= 0 ? res[k] : 0.5;
    const sup = k >= 0 ? supply[k] : 1;
    let nominal = sup === 1;

    // 1. faults clear
    for (let s = 0; s < 5; s++) {
      let f = flt[s][c];
      if (f > 0) {
        f -= rate[s][c];
        if (f <= 0.001) { f = 0; if (s === 0) hop[c] = 0; }
        flt[s][c] = f;
        if (f > 0) nominal = false;
      }
    }

    // 2. repairs
    if (pI[c] < 1 || cI[c] < 1 || wI[c] < 1 || tI[c] < 1 || hI[c] < 1) {
      let boost = 0;
      if (st.boost[c] > 0) { if (tick >= st.boostUntil[c]) st.boost[c] = 0; else boost = st.boost[c]; }
      let prio = st.prio[c];
      if (prio && tick >= st.prioUntil[c]) prio = st.prio[c] = 0;
      const speed = (k >= 0 ? st.speedK[k] : 0.5) * (1 - 0.5 * C.damage[c]) * (0.6 + 0.4 * C.comms[c]) * (1 + boost);
      const access = 0.35 + 0.65 * C.transport[c];
      for (let s = 0; s < 5; s++) {
        const col = ints[s];
        let v = col[c];
        if (v >= 1) continue;
        const pr = prio ? (prio - 1 === s ? 2 : 0.85) : 1;
        v += ((1 - v + P.repairFloor) / (P.tauDays[s] * 24)) * speed * (s === 3 ? 1 : access) * pr;
        if (v >= 0.999) v = 1; else nominal = false;
        col[c] = v;
      }
    }

    // 3. services
    const pc = pI[c] * (1 - flt[0][c]);                       // share of the city that is energised
    const drop = pcPrev[c] - pc;
    pcPrev[c] = pc;
    const u = 1 - pc, shed = 1 - sup;
    let h = outH[c];
    if (u > 0.05) h += 1; else if (h > 0) h = h > 6 ? h - 6 : 0;
    outH[c] = h;
    if (h > 0) nominal = false;
    let dC = 0, dW = 0, dH = 0;
    if (k >= 0 && h > 0) {
      if (h > S.battH[k]) dC = Math.min(1, (h - S.battH[k]) / 6);
      if (h > S.tankH[k]) dW = Math.min(1, (h - S.tankH[k]) / 12);
      if (h > S.genH[k]) dH = Math.min(1, (h - S.genH[k]) / 24);
    }
    const pw = pc * sup;
    const tr = tI[c] * (1 - flt[3][c]) * (1 - P.transportOnPower * u - 0.1 * shed);
    const cm = cI[c] * (1 - flt[1][c]) * (1 - P.commsOnPower * u * dC - 0.15 * shed);
    const wa = wI[c] * (1 - flt[2][c]) * (1 - P.waterOnPower * u * dW - 0.2 * shed);
    const he = hI[c] * (1 - flt[4][c]) * (1 - P.healthOnPower * u * dH - 0.05 * shed) *
      (1 - P.healthOnWater * (1 - wa)) * (1 - P.healthOnTransport * (1 - tr));
    C.power[c] = pw; C.comms[c] = cm; C.water[c] = wa; C.transport[c] = tr; C.health[c] = he;
    if (pw < 1 || cm < 1 || wa < 1 || tr < 1 || he < 1) nominal = false;
    act[c] = nominal ? 0 : 1;

    if (k >= 0) {
      const w = S.cityShare[c];
      def[0][k] += w * (1 - pw); def[1][k] += w * (1 - cm); def[2][k] += w * (1 - wa);
      def[3][k] += w * (1 - tr); def[4][k] += w * (1 - he);
    }

    // 4. thresholds → events; sudden losses → cascade candidates
    const pop = C.pop[c];
    if (pw < P.declareBelow.power && st.cityEv.power[c] === 0 && (1 - pw) * pop >= P.minPeople) {
      const d = diagnose(sim, st, 'power', c);
      attach(sim, st, 'power', c, d.cls, d.cause, d.national);
    }
    if (cm < P.declareBelow.comms && st.cityEv.comms[c] === 0 && (1 - cm) * pop >= P.minPeople) {
      const d = diagnose(sim, st, 'comms', c);
      attach(sim, st, 'comms', c, d.cls, d.cause);
    }
    if (wa < P.declareBelow.water && st.cityEv.water[c] === 0 && (1 - wa) * pop >= P.minPeople) {
      const d = diagnose(sim, st, 'water', c);
      attach(sim, st, 'water', c, d.cls, d.cause);
    }
    if (drop > P.cascadeDrop && hop[c] < P.cascadeMaxHop && pop > 0) queue.push(c, drop);
  }

  if (any || st.wasActive) {
    // The countryside hangs on the same networks, but only partly on the cities that were hit
    // (S.cover); a national shortage of generation reaches everybody.
    for (let k = 0; k < nC; k++) {
      const shed = 1 - supply[k], v = S.cover[k];
      K.power[k] = S.cityPop[k] > 0 ? Math.max(0, 1 - shed - Math.max(0, def[0][k] - shed) * v) : supply[k];
      K.comms[k] = Math.max(0, 1 - def[1][k] * v);
      K.water[k] = Math.max(0, 1 - def[2][k] * v);
      K.transport[k] = Math.max(0, 1 - def[3][k] * v);
      K.health[k] = Math.max(0, 1 - def[4][k] * v);
    }
  }
  st.wasActive = any;
  if (queue.length) cascade(sim, st, S, queue);
}

/** The regional blackout that a failure in city `o` has grown into (created when the first neighbour goes dark). */
function cascadeEvent(sim, st, o, j) {
  const oe = st.cityEv.power[o] ? sim.events.get(st.cityEv.power[o]) : null;
  if (oe && oe.data.cls === 'cascade') return oe;
  if (oe && oe.data.cascadeId) {
    const e = sim.events.get(oe.data.cascadeId);
    if (e && e.endTick < 0) return e;
  }
  const city = sim.world.cities[j];
  const ev = createEvent(sim, st, 'power', city.lat, city.lon, 'cascade', oe || lastEventOf(sim, o));
  if (oe) oe.data.cascadeId = ev.id;
  st.stats.cascades++;
  return ev;
}

function cascade(sim, st, S, queue) {
  const world = sim.world, C = sim.cities;
  const cc = world.cityCountry, res = world.resilience;
  const rng = sim.rng('infrastructure.grid.cascade');
  for (let q = 0; q < queue.length; q += 2) {
    const o = queue[q], drop = queue[q + 1];
    const hop = st.hop[o];
    const popO = C.pop[o];
    let tripped = null, cev = null;
    for (let i = S.linkStart[o]; i < S.linkStart[o + 1]; i++) {
      const j = S.linkTo[i];
      const draw = rng.next();
      if (st.fault.power[j] > 0.15 || C.powerInt[j] < 0.5 || C.pop[j] <= 0) continue;
      const kj = cc[j];
      const rj = kj >= 0 ? res[kj] : 0.5;
      const size = Math.min(1, Math.sqrt(popO / C.pop[j]));
      const stressed = kj >= 0 && st.supply[kj] < 1 ? 1.5 : 1;
      const p = P.cascadeBase * drop * S.linkW[i] * size * (1.3 - rj) * dpow(P.cascadeHopDecay, hop) * stressed;
      if (draw >= p) continue;
      // the neighbour's protection trips; nothing is broken, so it is back within hours
      const loss = clamp(drop * (0.55 + 0.45 * rng.next()), 0.2, 0.95);
      const hours = (2 + 16 * (1 - rj)) * (0.6 + 0.9 * rng.next());
      if (!applyFault(st, 'power', j, loss, hours, 0, 'cascade')) continue;
      st.hop[j] = hop + 1;
      st.stats.cascadeTrips++;
      const mine = st.cityEv.power[j];
      if (mine === 0) {
        if (!cev) cev = cascadeEvent(sim, st, o, j);
        join(sim, st, cev, 'power', j);
        cev.data.hold = sim.tick + 1;                 // service columns of the new members follow next hour
      }
      st.fcause.power[j] = mine || cev.id;
      (tripped || (tripped = [])).push(j);
    }
    if (tripped && !cev) cev = sim.events.get(st.cityEv.power[tripped[0]]);
    if (tripped) {
      sim.events.log(cev, 'cascade', { from: o, cities: tripped.slice(0, 8), n: tripped.length });
      sim.emit('grid:cascade', { origin: o, cities: tripped, event: cev.id });
    }
  }
}

// ---- event upkeep -------------------------------------------------------------------------------

function updateEvents(sim, st, S) {
  const world = sim.world, C = sim.cities, tick = sim.tick;
  let write = 0;
  for (let i = 0; i < st.evList.length; i++) {
    const id = st.evList[i];
    const ev = sim.events.get(id);
    if (!ev || ev.endTick >= 0) continue;
    const d = ev.data, sys = d.sys, svc = C[sys], members = d.cities, mine = st.cityEv[sys];
    let aff = 0, popSum = 0, best = -1, bestAff = 0, m = 0;
    for (let j = 0; j < members.length; j++) {
      const c = members[j];
      const s = svc[c];
      if (s >= P.releaseAbove && tick >= d.hold) { if (mine[c] === id) mine[c] = 0; continue; }
      members[m++] = c;
      const a = C.pop[c] * (1 - s);
      aff += a; popSum += C.pop[c];
      if (a > bestAff || best < 0) { bestAff = a; best = c; }
    }
    members.length = m;
    if (m === 0) {
      ev.params.peopleAffected = Math.round(d.peak);
      ev.params.durationHours = tick - ev.startTick;
      sim.events.end(ev);
      continue;
    }
    st.evList[write++] = id;
    // footprint: centred on the worst-hit city
    const centre = world.cities[best];
    let radius = 15;
    for (let j = 0; j < m; j++) {
      const o = world.cities[members[j]];
      const dist = haversineKm(centre.lat, centre.lon, o.lat, o.lon);
      if (dist + 15 > radius) radius = dist + 15;
    }
    if (!d.spawned) { ev.lat = centre.lat; ev.lon = centre.lon; ev.radiusKm = Math.round(radius); ev.params.radiusKm = ev.radiusKm; }
    if (aff > d.peak) d.peak = aff;
    const hours = tick - ev.startTick;
    ev.params.peopleAffected = Math.round(aff);
    ev.params.severity = popSum > 0 ? Math.round((aff / popSum) * 1000) / 1000 : 0;
    if (ev.impact.affected < aff) ev.impact.affected = aff;
    if (ev.impact.cities < m) ev.impact.cities = m;
    const sev = outageSeverity(d.peak, hours);
    if (sev > ev.severity) ev.severity = sev;
    if (hours % 6 === 0 || hours < 3) {
      let eta = 0;
      for (let j = 0; j < m && j < 12; j++) eta = Math.max(eta, etaHours(sim, st, S, sys, members[j]));
      ev.params.durationHours = Math.round(hours + eta);
    }
    if (ev.phase === 'onset' && hours >= 2) sim.events.setPhase(ev, 'peak');
    else if (ev.phase === 'peak' && aff < 0.6 * d.peak) {
      sim.events.setPhase(ev, 'decay');
      sim.events.log(ev, 'restoring', { people: Math.round(aff) });
    }
  }
  st.evList.length = write;
}

// ---- natural technical failures -------------------------------------------------------------------

function background(sim, st, S) {
  if (!sim.config.naturalHazards) return;
  const rate = sim.config.hazardRate === undefined ? 1 : sim.config.hazardRate;
  if (!(rate > 0)) return;
  const rng = sim.rng('infrastructure.grid.background');
  for (const sys of EVENT_SYSTEMS) {
    const n = rng.poisson((P.backgroundPerYear[sys] / 365) * rate);
    for (let i = 0; i < n; i++) {
      const c = rng.weighted(S.bgWeight);
      if (c < 0) break;
      const city = sim.world.cities[c];
      const ev = startOutage(sim, st, sys, {
        lat: city.lat, lon: city.lon,
        radiusKm: rng.powerLaw(15, 300, 1.2),
        severity: rng.range(0.3, 0.85),
        hours: sys === 'water' ? rng.powerLaw(12, 240, 1) : rng.powerLaw(2, 40, 1),
        cls: sys === 'comms' && rng.chance(0.4) ? 'cable' : sys === 'water' && rng.chance(0.3) ? 'contamination' : 'technical',
        cause: null,
      });
      if (ev) st.stats.background++;
    }
  }
}

// ---- module -----------------------------------------------------------------------------------------

/** Price of extra repair crews: about 1.2 USD per resident and week at full boost, at rich-country prices. */
function crewCostUsd(sim, c, boost, hours) {
  const k = sim.world.cityCountry[c];
  return boost * sim.cities.pop[c] * 1.2 * (hours / 168) * (k >= 0 ? priceLevel(sim.world, k) : 1);
}

const DEFAULT_HOURS = { power: 36, comms: 24, water: 240 };

function cityStatus(sim, st, c) {
  const C = sim.cities, S = sim.world.derived[GRID_ID];
  const out = { city: c, outageHours: st.outH[c], priority: st.prio[c] ? SYSTEMS[st.prio[c] - 1] : null, crewBoost: st.boost[c], systems: {} };
  for (let s = 0; s < 5; s++) {
    const sys = SYSTEMS[s];
    out.systems[sys] = {
      integrity: C[INT_COLS[s]][c], service: C[sys][c], fault: st.fault[sys][c],
      etaHours: C[sys][c] < P.releaseAbove ? Math.round(etaHours(sim, st, S, sys, c)) : 0,
      event: st.cityEv[sys] ? st.cityEv[sys][c] : 0,
    };
  }
  return out;
}

const COMMANDS = [{
  type: 'grid:priority', target: 'city',
  label: L('Helyreállítási prioritás', 'Repair priority'),
  describe: L('Egy közműrendszer javítása előnyt kap a városban, és pénzért külön szerelőcsapatok érkeznek.', 'Repairs of one system go first in this city, and extra crews are hired for money.'),
  params: {
    system: { kind: 'enum', label: L('Rendszer', 'System'), options: SYSTEMS, default: 'power' },
    boost: { kind: 'number', label: L('Külön szerelőcsapatok', 'Extra crews'), min: 0, max: 2, step: 0.25, default: 1, unit: '×' },
    hours: { kind: 'number', label: L('Időtartam', 'Duration'), min: 24, max: 2160, step: 24, default: 336, unit: 'h' },
  },
  costUsd: null,
}];

export default {
  id: GRID_ID,
  version: 1,
  cadence: 1,
  eventTypes: ['blackout', 'comms_outage', 'water_crisis'],
  buildStatic,
  init,

  step(sim, st) {
    const S = sim.world.derived[GRID_ID];
    if (sim.tick % 24 === 0 || st.supplyDirty) updateSupply(sim, st, S);
    if (sim.globals.kp >= 7) geomagnetic(sim, st, S);
    updateCities(sim, st, S);
    if (st.evList.length) updateEvents(sim, st, S);
    if (sim.tick % 24 === 11) background(sim, st, S);
  },

  /**
   * Sandbox / cascade entry point for `blackout`, `comms_outage`, `water_crisis`.
   * params: { radiusKm, severity, durationHours, cause }; opts: { lat, lon, cause, name }.
   */
  spawn(sim, st, params, opts, type) {
    const t = type || opts.type || (params.cause === 'drought' || params.cause === 'contamination' ? 'water_crisis' : params.cause === 'cable' ? 'comms_outage' : 'blackout');
    const sys = SYS_OF_TYPE[t];
    if (!sys) return null;
    let lat = opts.lat, lon = opts.lon;
    const rng = sim.rng('infrastructure.grid.spawn');
    if (lat === undefined || lon === undefined) {
      const c = rng.weighted(sim.world.derived[GRID_ID].bgWeight);
      if (c < 0) return null;
      lat = sim.world.cities[c].lat; lon = sim.world.cities[c].lon;
    }
    return startOutage(sim, st, sys, {
      lat, lon,
      radiusKm: params.radiusKm ?? rng.powerLaw(20, 400, 1.1),
      severity: params.severity ?? rng.range(0.4, 0.9),
      hours: params.durationHours ?? DEFAULT_HOURS[sys] * rng.range(0.5, 1.5),
      cls: params.cause || (opts.cause ? causeClass(opts.cause) : 'technical'),
      cause: opts.cause || null,
      name: opts.name,
    });
  },

  commands: {
    /**
     * Non-damage loss of service in one city (used by other modules and scenarios).
     * { city, system, loss: 0..1, hours, cause?: eventId, causeClass?: string }
     */
    'grid:fault': (sim, st, p) => {
      const c = payloadId(p.city, sim.cities.pop.length);
      if (c < 0 || !SYSTEMS.includes(p.system)) return { ok: false, error: 'bad_payload' };
      const ok = applyFault(st, p.system, c, payloadNum(p.loss, 0, 0, 1), payloadNum(p.hours, 24, 1, 20000), payloadNum(p.cause, 0, 0, 2e9), p.causeClass || 'technical');
      return { ok: true, applied: ok };
    },
    /**
     * Repair priority and extra crews for one city: { city, system?, boost?: 0..2, hours?, prepaid? }.
     * Extra crews are paid from the emergency budget through `crisis:spend` unless `prepaid`.
     */
    'grid:priority': (sim, st, p) => {
      const c = payloadId(p.city, sim.cities.pop.length);
      if (c < 0) return { ok: false, error: 'bad_payload' };
      const hours = payloadNum(p.hours, 24 * 14, 1, 24 * 365);
      let s = -1;
      if (p.system !== undefined && p.system !== null && p.system !== 'all') {
        s = SYSTEMS.indexOf(p.system);
        if (s < 0) return { ok: false, error: 'bad_system' };
      }
      let boost = payloadNum(p.boost, 0, 0, 2), costUsd = 0;
      if (boost > 0 && !p.prepaid) {
        const k = sim.world.cityCountry[c];
        const want = crewCostUsd(sim, c, boost, hours);
        const res = k >= 0 ? sim.exec('crisis:spend', { country: k, usd: want, purpose: 'repair' }) : null;
        if (res && res.ok) { costUsd = res.paidUsd; boost *= want > 0 ? costUsd / want : 0; } else if (res && res.error !== 'unknown_command') boost = 0;
        if (!(boost > 0.01) && s < 0) return { ok: false, error: 'no_funds' };
      }
      if (s >= 0) { st.prio[c] = s + 1; st.prioUntil[c] = sim.tick + hours; }
      else if (p.system === 'all') st.prio[c] = 0;
      if (boost > 0) {
        st.boost[c] = Math.max(st.boost[c], boost);
        st.boostUntil[c] = sim.tick + hours;
      }
      st.active[c] = 1;
      return { ok: true, boost, costUsd };
    },
    /** Temporary loss of generating capacity in a country: { country, fraction: 0..0.9, days }. */
    'grid:derate': (sim, st, p) => {
      const k = payloadId(p.country, sim.countries.pop.length);
      if (k < 0) return { ok: false, error: 'bad_payload' };
      st.derate[k] = Math.max(st.derate[k], payloadNum(p.fraction, 0, 0, 0.9));
      st.derateUntil[k] = sim.tick + Math.round(payloadNum(p.days, 7, 0.1, 3650) * 24);
      st.supplyDirty = 1;
      return { ok: true };
    },
  },

  signals: {
    // plants tripping or coming back change the generation balance straight away
    'industry:generation': (sim, st) => { st.supplyDirty = 1; },
    'politics:changed': (sim, st) => { st.supplyDirty = 1; },
  },

  queries: {
    commands: () => COMMANDS,
    /** Per-city service columns (live typed arrays; do not modify). */
    services: (sim) => ({ power: sim.cities.power, comms: sim.cities.comms, water: sim.cities.water, transport: sim.cities.transport, health: sim.cities.health }),
    /** Per-country population-weighted aggregates. */
    countryServices: (sim) => ({ power: sim.countries.power, comms: sim.countries.comms, water: sim.countries.water, transport: sim.countries.transport, health: sim.countries.health }),
    /** Generation adequacy per country: live typed arrays { supply, demand, capacity, drought } + static reserve. */
    supply: (sim, st) => ({ supply: st.supply, demand: st.demand, capacity: st.capacity, drought: st.drought, reserve: sim.world.derived[GRID_ID].reserve }),
    /** Integrity, service, faults and restoration estimate of one city: { city }. */
    cityStatus: (sim, st, a) => (a.city >= 0 && a.city < sim.cities.pop.length ? cityStatus(sim, st, a.city) : null),
    /** Active outages: [{ id, type, system, cause, people, cities: [{ city, service }], etaHours, startTick }] (cached per tick). */
    outages: (sim, st) => {
      const S = sim.world.derived[GRID_ID];
      if (S.outCacheTick === sim.tick && S.outCacheFor === st) return S.outCache;
      const out = [];
      for (const id of st.evList) {
        const ev = sim.events.get(id);
        if (!ev || ev.endTick >= 0) continue;
        const svc = sim.cities[ev.data.sys];
        out.push({
          id, type: ev.type, system: ev.data.sys, cause: ev.params.cause, causeId: ev.causeId,
          people: ev.params.peopleAffected, severity: ev.severity, startTick: ev.startTick,
          etaHours: Math.max(0, ev.params.durationHours - (sim.tick - ev.startTick)),
          cities: ev.data.cities.map((c) => ({ city: c, service: svc[c] })),
        });
      }
      S.outCache = out; S.outCacheTick = sim.tick; S.outCacheFor = st;
      return out;
    },
    /** Grid neighbours of a city: [{ city, weight }]. */
    links: (sim, st, a) => {
      const S = sim.world.derived[GRID_ID], out = [];
      if (!(a.city >= 0 && a.city < sim.cities.pop.length)) return out;
      for (let i = S.linkStart[a.city]; i < S.linkStart[a.city + 1]; i++) out.push({ city: S.linkTo[i], weight: S.linkW[i] });
      return out;
    },
    stats: (sim, st) => ({ ...st.stats }),
    /** Labels of the systems, for the UI. */
    systems: () => [
      { id: 'power', label: L('Áramellátás', 'Electricity') },
      { id: 'comms', label: L('Kommunikáció', 'Communications') },
      { id: 'water', label: L('Víz és csatorna', 'Water & sanitation') },
      { id: 'transport', label: L('Közlekedés', 'Transport') },
      { id: 'health', label: L('Kórházak', 'Hospitals') },
    ],
  },

  metrics: {
    'grid.peopleWithoutPower': (sim) => {
      const C = sim.cities;
      let t = 0;
      for (let c = 0; c < C.pop.length; c++) if (C.power[c] < 1) t += C.pop[c] * (1 - C.power[c]);
      return t;
    },
    'grid.cascades': (sim, st) => st.stats.cascades,
  },

  archiveEvent(sim, st, ev) {
    return { sys: ev.data.sys, cls: ev.data.cls, cascade: ev.data.cascadeId > 0, peak: Math.round(ev.data.peak || 0) };
  },
};
