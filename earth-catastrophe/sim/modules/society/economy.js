// society.economy — output, work, harvests, food, trade, trust and public order.
//
// Runs once a day for every country. Everything is relative to an undisturbed country
// (all indices 1): long-term growth is the business of the political simulator, so potential
// output only follows the size of the population.
//
//   supply side   capital (what society.recovery has not replaced yet), labour (sick, injured,
//                 displaced, evacuated, measures), services (power, transport …), inputs (trade)
//   harvest       fields.cropStress, ash cover, contamination, dimmed sunlight and cooling
//                 → growing season → harvest index months later
//   food          home harvest + imports + stocks against need; price through world supply
//   trade         a country's own throughput × that of its partners (gravity model), smoothed over
//                 days: a shock reaches neighbours first and the other side of the world later
//   society       trust and stability drift around the political values of sim.politics()
//
// Crises are declared when these state variables cross thresholds; nothing is scripted.

import { haversineKm } from '../../core/geo.js';
import { clamp, clamp01, dexp, dlog10, dpow, smoothstep } from '../../core/dmath.js';
import { activeEvent, causeClass, dominantEvent } from '../infrastructure/common.js';

export const ECONOMY_ID = 'society.economy';

export const ECONOMY_PARAMS = {
  capitalShare: 0.35, laborShare: 0.6,
  /** Output lost when a service fails completely (applied multiplicatively). */
  onPower: 0.5, onTransport: 0.28, onComms: 0.12, onWater: 0.1,
  /** Output lost under the strictest public-health measures. */
  onNpi: 0.17,
  /** Output falls to its new level within days, but climbs back over months. */
  fallDays: 6, riseDays: 55,
  /** Growing-season memory and the delay until the harvest is on the market, days. */
  seasonDays: 45, harvestDays: 60,
  /** Food stocks in days of consumption: poorest … richest countries. */
  stockDays: [45, 130],
  /** World food price responds to a supply gap with this exponent. */
  priceExponent: 3.2,
  /** Weight of the trading partners in a country's supply chains. */
  partnerWeight: 0.28,
  tradeDays: 9,
  partners: 12,
  /** Event thresholds: declared when crossed, over when clearly passed back. */
  economicDrop: 0.07, economicEnd: 0.035,
  foodCrisis: 0.75, foodEnd: 0.86,
  humanShare: 0.012, humanMin: 60000, humanLarge: 700000,
  supplyWorldShare: 0.0025, supplyTrade: 0.82, supplyEnd: 0.92,
};
const P = ECONOMY_PARAMS;
const SECTORS = ['food', 'energy', 'manufacturing', 'medical', 'shipping'];
/** Which part of a country's economy each sector stands for, as a throughput weight. */
const SECTOR_WEIGHT = { food: 0.5, energy: 0.8, manufacturing: 1, medical: 0.35, shipping: 0.9 };
const OWN_TYPES = ['supply_chain_disruption', 'food_crisis', 'economic_crisis', 'humanitarian_crisis'];

// ---- static -------------------------------------------------------------------------------

function buildStatic(world) {
  const nC = world.countries.length, grid = world.grid;
  const N = P.partners;
  const partner = new Int32Array(nC * N).fill(-1), partnerW = new Float32Array(nC * N);
  const tradeShare = new Float64Array(nC), tradeUsd = new Float64Array(nC);
  let tradeTotal = 0;
  for (let k = 0; k < nC; k++) {
    const c = world.countries[k];
    tradeShare[k] = clamp((c.tradeGdpPct || 40) / 100, 0.05, 2);
    tradeUsd[k] = c.gdpUsd * tradeShare[k];
    tradeTotal += tradeUsd[k];
  }
  for (let k = 0; k < nC; k++) {
    const a = world.countries[k], list = [];
    for (let j = 0; j < nC; j++) {
      const b = world.countries[j];
      if (j === k || !(tradeUsd[j] > 0)) continue;
      const near = (a.neighbors || []).includes(j) ? 1.8 : 1;
      list.push([j, (near * dpow(tradeUsd[j], 0.8)) / (300 + haversineKm(a.lat, a.lon, b.lat, b.lon))]);
    }
    list.sort((x, y) => y[1] - x[1] || x[0] - y[0]);
    let s = 0;
    const m = Math.min(N, list.length);
    for (let i = 0; i < m; i++) s += list[i][1];
    for (let i = 0; i < m; i++) { partner[k * N + i] = list[i][0]; partnerW[k * N + i] = list[i][1] / s; }
  }

  // Sample cells of farm land, weighted by where the rural population lives.
  const start = new Int32Array(nC + 1), cells = [], cw = [];
  for (let k = 0; k < nC; k++) {
    start[k] = cells.length;
    let own = world.countryCells[k].filter((i) => world.cellRuralPop[i] > 0);
    if (own.length > 24) {
      const step = own.length / 24, pick = [];
      for (let q = 0; q < 24; q++) pick.push(own[Math.floor((q + 0.5) * step)]);
      own = pick;
    }
    if (!own.length) own = [grid.index(world.countries[k].lat, world.countries[k].lon)];
    let s = 0;
    for (const i of own) s += Math.sqrt(world.cellRuralPop[i]) + 1;
    for (const i of own) { cells.push(i); cw.push((Math.sqrt(world.cellRuralPop[i]) + 1) / s); }
  }
  start[nC] = cells.length;

  // Self-sufficiency: value of farm output per person against a need that grows with income.
  const self = new Float32Array(nC), agriW = new Float64Array(nC), agriShare = new Float32Array(nC), sea = new Float32Array(nC);
  const stockDays = new Float32Array(nC);
  const ports = new Float64Array(nC);
  for (const p of world.ports) if (p.city >= 0) ports[world.cityCountry[p.city]] += 1; else { const k = world.nearestCountry(p.lat, p.lon, 300); if (k >= 0) ports[k] += 1; }
  let agriTotal = 0;
  for (let k = 0; k < nC; k++) {
    const c = world.countries[k], r = world.resilience[k];
    agriShare[k] = clamp((c.agriGdpPct || 3) / 100, 0, 0.7);
    agriW[k] = agriShare[k] * c.gdpUsd;
    agriTotal += agriW[k];
    self[k] = clamp(agriW[k] / Math.max(1, c.pop * (120 + 600 * r * r)), 0.03, 1.5);
    sea[k] = ports[k] > 0 ? ((c.neighbors || []).length ? 0.55 : 0.9) : 0;
    stockDays[k] = P.stockDays[0] + (P.stockDays[1] - P.stockDays[0]) * r;
  }
  return { partner, partnerW, tradeShare, tradeUsd, tradeTotal, start, cells: Int32Array.from(cells), cw: Float64Array.from(cw), self, agriW, agriTotal, agriShare, sea, stockDays,
    out: new Float32Array(nC), next: new Float32Array(nC), ones: new Float32Array(nC).fill(1), zeros: new Float32Array(nC) };
}

// ---- state --------------------------------------------------------------------------------

function init(sim) {
  const K = sim.countries, nC = K.pop.length;
  for (let k = 0; k < nC; k++) {
    const p = sim.politics(k);
    K.trust[k] = p.trust;
    K.stability[k] = p.stability;
  }
  return {
    pop0: Float64Array.from(K.pop),
    gdp0: Float64Array.from(K.gdpPot),
    gdpPrev: Float64Array.from(K.gdpPot),        // yesterday's potential, the yardstick of yesterday's ratio
    season: new Float32Array(nC).fill(1),        // state of the crop now standing in the fields
    stock: new Float32Array(nC).fill(1),         // food reserves, 1 = full
    prevDeaths: Float64Array.from(K.deaths),
    prevEpi: Float64Array.from(K.deathsEpi),
    grief: new Float32Array(nC),                 // recent deaths per person, fading over two months
    linked: sim.state.politics ? 1 : 0,
    evs: { food: new Int32Array(nC), econ: new Int32Array(nC), human: new Int32Array(nC), supply: new Int32Array(nC) },
    active: [],                                  // ids of the events above
    forced: [],                                  // spawned supply disruptions [{ id, sector, sev, until, w: {country: share} }]
  };
}

// ---- crisis events ------------------------------------------------------------------------

function open(sim, st, slot, type, k, params, severity, cause, lat, lon, radiusKm) {
  const c = sim.world.countries[k], cap = sim.world.cities[c.capitalCity] || c;
  const ev = sim.events.create(type, {
    lat: lat ?? cap.lat, lon: lon ?? cap.lon, country: k, cause, severity, phase: 'onset', params, radiusKm: radiusKm || Math.min(1500, 0.56 * Math.sqrt(c.areaKm2 || 1e4)),
    data: { slot, peak: 0 },
  });
  st.evs[slot][k] = ev.id;
  st.active.push(ev.id);
  return ev;
}

/** Follows a crisis through onset → peak → decay by the size of its measure `x`. */
function follow(sim, ev, x, severity) {
  const d = ev.data;
  if (x > d.peak * 1.02 && ev.phase === 'decay') sim.events.setPhase(ev, 'peak');
  if (x > d.peak) d.peak = x;
  ev.severity = Math.max(ev.severity, severity);
  const age = sim.tick - ev.startTick;
  if (ev.phase === 'onset' && age >= 72) sim.events.setPhase(ev, 'peak');
  else if (ev.phase === 'peak' && x < 0.7 * d.peak) sim.events.setPhase(ev, 'decay');
}

function close(sim, st, slot, k) {
  const ev = activeEvent(sim, st.evs[slot][k]);
  st.evs[slot][k] = 0;
  if (ev) sim.events.end(ev);
}

/** What spoiled the harvest: a drought in reach, or whatever dims the sun for the whole planet. */
function harvestCause(sim, c) {
  const drought = sim.events.nearestActive(c.lat, c.lon, ['drought'], 1500);
  if (drought) return drought;
  if (sim.globals.aerosolCooling < 0.25 && sim.globals.sunlight > 0.97) return null;
  let best = null;
  for (const ev of sim.events.active) {
    if ((ev.type === 'volcanic_eruption' || ev.type === 'meteor_impact' || ev.type === 'cosmic_event') && (!best || ev.severity > best.severity)) best = ev;
  }
  return best;
}

/** A slump is news of its own where it was struck, where it matters to the world, or where it is deep. */
function slump(sim, st, k, drop, pop) {
  if (drop <= P.economicDrop || pop < 2e5) return false;
  const gap = sim.query('society.recovery', 'capitalGap');
  return (gap && gap[k] > 0.004) || sim.countries.gdpPot[k] > 1.5e11 || (drop > 0.18 && pop > 5e6);
}

const round3 = (x) => Math.round(x * 1000) / 1000;

function crises(sim, st, S, k) {
  const K = sim.countries, E = st.evs, c = sim.world.countries[k];
  const pop = K.pop[k];
  const size = clamp(dlog10(Math.max(1, pop) / 1e5) / 4, 0, 1);         // 100 000 people → 0, a billion → 1

  // food
  const food = K.food[k];
  let ev = activeEvent(sim, E.food[k]);
  if (!ev && food < P.foodCrisis && pop > 2e5) {
    const cause = K.agri[k] < 0.92 ? harvestCause(sim, c) || dominantEvent(sim, k, OWN_TYPES) : dominantEvent(sim, k, OWN_TYPES) || harvestCause(sim, c);
    ev = open(sim, st, 'food', 'food_crisis', k, { country: k, foodSecurity: round3(food), cause: cause ? causeClass(cause) : K.agri[k] < 0.85 ? 'harvest' : 'price' }, 0.2, cause);
  }
  if (ev) {
    ev.params.foodSecurity = round3(food);
    follow(sim, ev, 1 - food, clamp(0.15 + 0.55 * (1 - food) + 0.3 * size, 0, 1));
    const hungry = pop * (1 - food);
    if (hungry > ev.impact.affected) ev.impact.affected = hungry;
    if (food < 0.6) {
      const gap = 0.6 - food;
      sim.impact.casualties(ev, k, Math.min(pop * 0.002, pop * 0.004 * gap * gap));
    }
    if (food > P.foodEnd) close(sim, st, 'food', k);
  } else E.food[k] = 0;

  // economy
  const drop = 1 - K.gdp[k] / Math.max(1, K.gdpPot[k]);
  ev = activeEvent(sim, E.econ[k]);
  if (!ev && slump(sim, st, k, drop, pop)) {
    let cause = dominantEvent(sim, k, OWN_TYPES);
    if (!cause && K.agri[k] < 0.92) cause = harvestCause(sim, c);
    let why = cause ? causeClass(cause) : K.agri[k] < 0.92 ? 'harvest' : 'trade';
    if (K.npi[k] > 0.25 || K.epiPrev[k] > 0.02) {
      const epi = sim.events.nearestActive(c.lat, c.lon, ['epidemic'], 20100);
      if (epi) { cause = epi; why = 'epidemic'; }
    } else if (!cause && E.supply[k] > 0) cause = activeEvent(sim, E.supply[k]);
    ev = open(sim, st, 'econ', 'economic_crisis', k, { country: k, gdpDropPct: Math.round(drop * 1000) / 10, cause: why }, 0.2, cause);
  }
  if (ev) {
    ev.params.gdpDropPct = Math.round(drop * 1000) / 10;
    const worldShare = K.gdpPot[k] / 1e14;
    follow(sim, ev, drop, clamp(0.1 + 1.1 * drop + 0.9 * Math.min(0.3, worldShare) + 0.1 * size, 0, 1));
    if (drop < P.economicEnd) close(sim, st, 'econ', k);
  } else E.econ[k] = 0;

  // people driven from their homes
  const out = K.displaced[k];
  const limit = Math.max(P.humanMin, Math.min(P.humanLarge, P.humanShare * pop));
  ev = activeEvent(sim, E.human[k]);
  if (!ev && out > limit) {
    const cause = dominantEvent(sim, k, OWN_TYPES);
    ev = open(sim, st, 'human', 'humanitarian_crisis', k, { country: k, displaced: Math.round(out), cause: causeClass(cause) }, 0.2, cause, cause ? cause.lat : undefined, cause ? cause.lon : undefined);
  }
  if (ev) {
    ev.params.displaced = Math.round(out);
    const misery = 1 + 0.6 * (1 - Math.min(K.water[k], K.food[k]));
    follow(sim, ev, out, clamp((0.12 * dlog10(Math.max(10, out) / 1e4) + 0.8 * Math.min(0.4, out / Math.max(1, pop)) + 0.08) * misery, 0.05, 0.95));
    if (out > ev.impact.affected) ev.impact.affected = out;
    if (out < 0.3 * limit) close(sim, st, 'human', k);
  } else E.human[k] = 0;

  // supply chains
  const gap = 1 - K.trade[k];
  const lost = (S.tradeUsd[k] / S.tradeTotal) * gap;
  ev = activeEvent(sim, E.supply[k]);
  if (!ev && pop > 2e5 && ((K.trade[k] < P.supplyTrade && lost > P.supplyWorldShare) || (K.trade[k] < 0.55 && pop > 5e6)) && !st.forced.some((f) => f.w[k] > 0.3)) {
    const cause = dominantEvent(sim, k, OWN_TYPES);
    const port = (sim.query('infrastructure.transport', 'portLevel') || S.ones)[k];
    const sector = K.npi[k] > 0.3 || K.epiPrev[k] > 0.02 ? 'medical' : S.sea[k] * (1 - port) > 0.2 ? 'shipping' : K.power[k] < 0.75 ? 'energy' : K.agri[k] < 0.75 ? 'food' : 'manufacturing';
    ev = open(sim, st, 'supply', 'supply_chain_disruption', k, { sector, severity: round3(gap), durationDays: 30, radiusKm: 1500 }, 0.2, cause);
  }
  if (ev) {
    ev.params.severity = round3(gap);
    const age = (sim.tick - ev.startTick) / 24;
    if (age > ev.params.durationDays - 10) ev.params.durationDays = Math.round(age + 20);
    follow(sim, ev, gap, clamp(0.12 + 0.35 * gap + 5 * lost, 0, 0.9));
    if (K.trade[k] > P.supplyEnd) close(sim, st, 'supply', k);
  } else E.supply[k] = 0;
}

// ---- one day ------------------------------------------------------------------------------

function stepForced(sim, st, own) {
  let w = 0;
  for (const f of st.forced) {
    const ev = activeEvent(sim, f.id);
    if (!ev) continue;
    if (sim.tick >= f.until) { sim.events.end(ev); continue; }
    const age = sim.tick - ev.startTick, total = f.until - ev.startTick, x = age / total;
    if (ev.phase === 'onset' && x > 0.1) sim.events.setPhase(ev, 'peak');
    if (ev.phase === 'peak' && x > 0.7) sim.events.setPhase(ev, 'decay');
    const now = f.sev * SECTOR_WEIGHT[f.sector] * (x > 0.7 ? (1 - x) / 0.3 : 1);
    for (const key of Object.keys(f.w)) own[+key] *= 1 - now * f.w[key];
    st.forced[w++] = f;
  }
  st.forced.length = w;
}

function growing(sim, S, k) {
  const F = sim.fields;
  let q = 0;
  for (let i = S.start[k]; i < S.start[k + 1]; i++) {
    const cell = S.cells[i];
    const stress = Math.max(0, F.cropStress[cell] - 0.08) / 0.92;
    let v = 1 - 0.85 * clamp01(stress);
    const ash = F.ash[cell];
    if (ash > 3) v *= 1 - 0.85 * smoothstep(3, 120, ash);
    if (F.flood[cell] > 0.3) v *= 1 - 0.4 * clamp01(F.flood[cell]);
    if (F.contam[cell] > 0.1) v *= 1 - 0.8 * F.contam[cell];
    q += S.cw[i] * v;
  }
  return q;
}

const toward = (x, target, days) => x + (target - x) * (1 - dexp(-1 / days));

function step(sim, st) {
  const S = sim.world.derived[ECONOMY_ID], K = sim.countries, C = sim.cities, G = sim.globals, world = sim.world;
  const nC = K.pop.length;
  const port = sim.query('infrastructure.transport', 'portLevel') || S.ones;
  const capGap = sim.query('society.recovery', 'capitalGap') || S.zeros;
  const rebuild = sim.query('society.recovery', 'spending') || S.zeros;
  const response = sim.query('crisis.response', 'influence');
  const away = response ? response.awayHours : S.zeros;

  // 1. supply chains: own throughput, then partners (yesterday's values: shocks travel link by link)
  const own = S.out, next = S.next;
  for (let k = 0; k < nC; k++) {
    const war = sim.politics(k).war, sea = S.sea[k];
    const logistics = 1 - sea * 0.6 * (1 - port[k]) - 0.3 * (1 - K.transport[k]) - 0.18 * (1 - K.power[k]) - 0.08 * (1 - K.airTraffic[k]) - 0.07 * (1 - K.comms[k]);
    own[k] = Math.max(0.03, logistics) * (1 - 0.1 * K.npi[k]) * (1 - 0.1 * (1 - K.travel[k])) * (1 - 0.45 * war);
  }
  if (st.forced.length) stepForced(sim, st, own);
  const w = P.partnerWeight, N = P.partners;
  for (let k = 0; k < nC; k++) {
    let miss = 0;
    for (let i = 0; i < N; i++) {
      const j = S.partner[k * N + i];
      if (j < 0) break;
      const active = K.trade[j] * (0.5 + 0.5 * Math.min(1, K.gdp[j] / Math.max(1, K.gdpPot[j])));
      miss += S.partnerW[k * N + i] * (1 - active);
    }
    next[k] = toward(K.trade[k], clamp(own[k] * (1 - w * miss), 0, 1), own[k] < K.trade[k] ? P.tradeDays * 0.6 : P.tradeDays * 1.6);
  }
  let tradeLost = 0;
  for (let k = 0; k < nC; k++) { K.trade[k] = next[k] > 0.9999 ? 1 : next[k]; tradeLost += S.tradeUsd[k] * (1 - K.trade[k]); }
  G.tradeIndex = clamp(1 - tradeLost / S.tradeTotal, 0, 1);

  // 2. harvests and world food supply
  const dim = 1 - 0.9 * clamp01(1 - G.sunlight) - 0.25 * clamp01(G.ozoneLoss);
  let supply = 0, exportable = 0, exportable0 = 0;
  for (let k = 0; k < nC; k++) {
    const lat = Math.abs(world.countries[k].lat);
    const frost = 1 - clamp(G.aerosolCooling * (0.02 + 0.0016 * lat), 0, 0.85);        // short seasons first in high latitudes
    const inputs = (0.75 + 0.25 * K.labor[k]) * (0.88 + 0.12 * Math.min(K.power[k], K.transport[k]));
    st.season[k] = toward(st.season[k], clamp(growing(sim, S, k) * dim * frost * inputs, 0, 1.2), P.seasonDays);
    const a = toward(K.agri[k], st.season[k], P.harvestDays);
    K.agri[k] = a > 0.9995 ? 1 : a;
    supply += S.agriW[k] * K.agri[k];
    const surplus = Math.max(0, S.self[k] - 1) * S.agriW[k];
    exportable0 += surplus + 0.1 * S.agriW[k];
    exportable += (Math.max(0, S.self[k] * K.agri[k] - 1) + 0.1 * K.agri[k]) * S.agriW[k] * K.trade[k];
  }
  const worldSupply = clamp(supply / S.agriTotal, 0.02, 1.2);
  const worldExports = clamp(exportable / exportable0, 0, 1);
  const priceTarget = clamp(dpow(1 / worldSupply, P.priceExponent) * (1 + 0.6 * (1 - G.tradeIndex)) * (1 + 0.35 * (1 - worldExports)), 1, 12);
  const price = toward(G.foodPriceIndex, priceTarget, priceTarget > G.foodPriceIndex ? 18 : 60);
  G.foodPriceIndex = Math.abs(price - 1) < 0.0005 ? 1 : price;

  // 3. country by country
  for (let k = 0; k < nC; k++) {
    const pol = sim.politics(k), r = world.resilience[k], pop = Math.max(1, K.pop[k]);
    const displaced = clamp01(K.displaced[k] / pop), injured = clamp01(K.injured[k] / pop), gone = clamp01(away[k] / 24 / pop);

    // food
    const home = Math.min(1, S.self[k]) * K.agri[k] * Math.min(1.1, S.self[k] > 1 ? S.self[k] : 1);
    const need = 1 - Math.min(1, home);
    if (need > 0.002 || st.stock[k] < 1 || K.food[k] < 1 || G.foodPriceIndex > 1.01) {
      const normal = Math.max(0, 1 - S.self[k]);
      const reach = (0.35 + 0.65 * K.trade[k]) * (0.25 + 0.75 * worldExports);
      const afford = clamp((0.35 + 0.8 * r) / dpow(G.foodPriceIndex, 0.7), 0, 1);
      const imports = Math.min(need, normal * reach + Math.max(0, need - normal) * reach * afford);
      let gap = need - imports;
      const fromStock = Math.min(gap, st.stock[k] * S.stockDays[k], 0.8 * gap);
      st.stock[k] = clamp(st.stock[k] - fromStock / S.stockDays[k] + (gap < 0.01 ? 1 / 240 : 0), 0, 1);
      gap -= fromStock;
      const poor = clamp((G.foodPriceIndex - 1) * 0.11 * (1.05 - r), 0, 0.45);              // priced out
      const local = 0.12 * (1 - K.transport[k]) + 0.06 * (1 - K.water[k]) + 0.3 * displaced;   // cannot be reached
      const relief = response ? response.foodRelief[k] : 0;
      const target = clamp(1 - Math.max(0, gap + poor + local - relief), 0.05, 1);
      const f = toward(K.food[k], target, target < K.food[k] ? 9 : 25);
      K.food[k] = f > 0.9995 ? 1 : f;
    }

    // work
    const sick = Math.min(0.5, 1.1 * K.epiPrev[k]);
    K.labor[k] = clamp(1 - sick - 0.5 * injured - 0.45 * displaced - 0.8 * gone - 0.08 * K.npi[k], 0.1, 1);

    // output
    const pot = st.gdp0[k] * (st.pop0[k] > 0 ? dpow(K.pop[k] / st.pop0[k], 0.85) : 1);
    K.gdpPot[k] = pot;
    const services = (1 - P.onPower * (1 - K.power[k])) * (1 - P.onTransport * (1 - K.transport[k])) * (1 - P.onComms * (1 - K.comms[k])) * (1 - P.onWater * (1 - K.water[k]));
    const debt = response ? response.debt[k] : 0;
    const order = 1 - 0.25 * clamp01(pol.stability - K.stability[k]) - 0.15 * Math.min(1, debt);
    const inputs = 1 - Math.min(0.22, 0.14 * S.tradeShare[k] + 0.05) * (1 - K.trade[k]) - 0.02 * (1 - K.airTraffic[k]);
    const farm = 1 + S.agriShare[k] * (K.agri[k] - 1);
    let y = dpow(1 - 0.9 * Math.min(1, capGap[k]), P.capitalShare) * dpow(K.labor[k], P.laborShare) * services * order * inputs * farm * (1 - P.onNpi * K.npi[k]) * (0.85 + 0.15 * K.food[k]);
    y += Math.min(0.04, (0.35 * rebuild[k] * 365) / Math.max(1, pot));                     // rebuilding is also work and income
    const now = K.gdp[k] / Math.max(1, st.gdpPrev[k]);
    let v = toward(now, y, y < now ? P.fallDays : P.riseDays / (0.5 + 0.7 * pol.governance));
    if (Math.abs(v - 1) < 1e-5 && y === 1) v = 1;
    K.gdp[k] = v * pot;

    // society
    const dead = Math.max(0, K.deaths[k] - st.prevDeaths[k]) + Math.max(0, K.deathsEpi[k] - st.prevEpi[k]);
    st.prevDeaths[k] = K.deaths[k]; st.prevEpi[k] = K.deathsEpi[k];
    st.grief[k] = st.grief[k] * 0.984 + dead / pop;
    const grief = Math.min(1, 60 * st.grief[k]);
    const outage = 0.5 * (1 - K.power[k]) + 0.35 * (1 - K.water[k]) + 0.15 * (1 - K.health[k]);
    const quality = response ? response.quality[k] : 0;                                      // −1 failed … +1 exemplary
    const blunder = response ? response.falseAlarm[k] : 0;
    const trustTarget = clamp(pol.trust + (quality > 0 ? 0.05 : 0.12) * quality - 0.3 * grief * (1 - 0.6 * Math.max(0, quality)) - 0.25 * outage - 0.5 * (1 - K.food[k]) - 0.08 * K.npi[k] - 0.2 * blunder, 0.02, 0.98);
    K.trust[k] = toward(K.trust[k], trustTarget, trustTarget < K.trust[k] ? 18 : 60);
    const orderTarget = clamp(pol.stability - 0.6 * (1 - K.food[k]) - 0.5 * Math.max(0, 1 - v) - 0.3 * outage - 0.35 * displaced - 0.12 * grief - 0.18 * pol.war - 0.2 * Math.max(0, pol.trust - K.trust[k]), 0.02, 0.98);
    K.stability[k] = toward(K.stability[k], orderTarget, orderTarget < K.stability[k] ? 20 : 90);

    crises(sim, st, S, k);
  }
  // potential output of today is the yardstick for tomorrow's ratio
  st.gdpPrev.set(K.gdpPot);

  let m = 0;
  for (const id of st.active) if (activeEvent(sim, id)) st.active[m++] = id;
  st.active.length = m;
}

export default {
  id: ECONOMY_ID,
  version: 1,
  cadence: 24,
  eventTypes: OWN_TYPES,
  buildStatic,
  init,
  step,

  /** Only `supply_chain_disruption` can be started from outside; the other crises follow from the state. */
  spawn(sim, st, params, opts, type) {
    if (type !== 'supply_chain_disruption') return null;
    const world = sim.world, rng = sim.rng(ECONOMY_ID + '.spawn'), S = world.derived[ECONOMY_ID];
    let { lat, lon } = opts;
    if (lat === undefined || lon === undefined) {
      const k = rng.weighted(S.tradeUsd);
      if (k < 0) return null;
      lat = world.countries[k].lat; lon = world.countries[k].lon;
    }
    const sector = params.sector || rng.pick(SECTORS);
    const severity = params.severity ?? rng.range(0.2, 0.7);
    const durationDays = params.durationDays ?? Math.round(rng.powerLaw(15, 300, 1));
    const radiusKm = params.radiusKm ?? rng.powerLaw(500, 6000, 1);
    // countries inside the area, less towards its edge; a large country is touched only in part
    const w = {}, here = world.nearestCountry(lat, lon, 700);
    let share = 0;
    for (let k = 0; k < world.countries.length; k++) {
      const c = world.countries[k], d = haversineKm(lat, lon, c.lat, c.lon), size = 0.56 * Math.sqrt(c.areaKm2 || 1);
      let f = clamp01((radiusKm + size - d) / (2 * size + 0.4 * radiusKm + 1));
      if (k === here) f = Math.max(f, clamp01(radiusKm / (size + 1)), 0.15);
      if (f > 0.02) { w[k] = f; share += (f * S.tradeUsd[k]) / S.tradeTotal; }
    }
    if (!share) return null;
    const ev = sim.events.create('supply_chain_disruption', {
      lat, lon, cause: opts.cause, name: opts.name, radiusKm, phase: 'onset',
      severity: clamp(0.1 + 0.25 * severity + 1.2 * share * severity, 0, 0.9),
      params: { sector, severity, durationDays, radiusKm }, data: { spawned: 1, peak: severity },
    });
    st.forced.push({ id: ev.id, sector, sev: severity, until: sim.tick + Math.round(durationDays * 24), w });
    return ev;
  },

  signals: {
    // The first link to the political simulator replaces the stand-in values at once; later
    // snapshots only move the targets, otherwise the two models would shake each other.
    'politics:changed': (sim, st, { linked }) => {
      if (linked && !st.linked) {
        const K = sim.countries;
        for (let k = 0; k < K.pop.length; k++) { const p = sim.politics(k); K.trust[k] = p.trust; K.stability[k] = p.stability; }
      }
      st.linked = linked ? 1 : 0;
    },
  },

  queries: {
    /** { country } → strongest trading partners [{ country, weight, trade }]. */
    partners: (sim, st, a) => {
      const S = sim.world.derived[ECONOMY_ID], out = [];
      if (!(a.country >= 0 && a.country < sim.countries.pop.length)) return out;
      for (let i = 0; i < P.partners; i++) { const j = S.partner[a.country * P.partners + i]; if (j >= 0) out.push({ country: j, weight: S.partnerW[a.country * P.partners + i], trade: sim.countries.trade[j] }); }
      return out;
    },
    /** { country } → economic and social state in one record. */
    status: (sim, st, a) => {
      const K = sim.countries, k = a.country;
      if (!(k >= 0 && k < K.pop.length)) return null;
      const S = sim.world.derived[ECONOMY_ID];
      return {
        country: k, gdpRatio: K.gdp[k] / Math.max(1, K.gdpPot[k]), labor: K.labor[k], trade: K.trade[k], agri: K.agri[k], cropNow: st.season[k],
        food: K.food[k], foodStockDays: st.stock[k] * S.stockDays[k], selfSufficiency: S.self[k], trust: K.trust[k], stability: K.stability[k],
        events: { food: st.evs.food[k], economy: st.evs.econ[k], humanitarian: st.evs.human[k], supply: st.evs.supply[k] },
      };
    },
  },

  metrics: {
    'economy.gdpGapPct': (sim) => { const K = sim.countries; let a = 0, b = 0; for (let k = 0; k < K.gdp.length; k++) { a += K.gdp[k]; b += K.gdpPot[k]; } return b > 0 ? 100 * (1 - a / b) : 0; },
    'economy.crises': (sim, st) => st.active.length,
  },

  archiveEvent: (sim, st, ev) => ({ peak: ev.data.peak || 0 }),
};
