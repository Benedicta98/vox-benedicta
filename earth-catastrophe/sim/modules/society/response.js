// crisis.response — warnings, evacuation, emergency money, relief operations and foreign aid.
//
// The same operations serve everyone: AI governments (only where sim.aiControls(country)) and
// players (country, city or international organisation) through commands. What an order achieves
// depends on the place: compliance follows trust and the state of communications, the speed of an
// evacuation follows roads and organisation, relief depends on money and on whether airports and
// ports can receive it.
//
// How well an AI government reacts scales with sim.politics(country).governance: how quickly a
// threat is recognised, how well it is judged, and how much of the money reaches its purpose.
//
// The impact service books deaths at the moment of impact, so search and rescue cannot undo
// them; it treats the consequences instead — field hospitals for the injured (`health:surge`),
// crews for the lifelines (`grid:priority`) — and thereby limits the deaths that follow.

import { clamp, clamp01, dpow } from '../../core/dmath.js';
import { payloadId, payloadNum, priceLevel } from '../infrastructure/common.js';

export const RESPONSE_ID = 'crisis.response';

export const RESPONSE_PARAMS = {
  /** Emergency budget a country holds in normal times and refills within a year, share of GDP. */
  budgetShare: 0.01,
  /** Hours an AI government needs to act on a threat: best … worst governed. */
  delayHours: [1.5, 20], delayTsunamiHours: [0.15, 3],
  /** Expected severity at which an AI orders advisory / warning / evacuation. */
  levels: [0.06, 0.18, 0.38],
  /** Governments do not empty cities for hazards further away than this. */
  evacuateLeadHours: 60, warnLeadHours: 240,
  /** Share of a one-million city that can leave per hour under ideal conditions. */
  evacuationPerHour: 0.07, returnPerHour: 0.03,
  /** Cost of keeping one person evacuated, USD per day at rich-country prices. */
  evacueeUsdPerDay: 45,
  /** Alert and evacuation stay in force this long after the threat has passed / the last order. */
  holdHours: 30, orderHours: 120,
  /** World-wide donor money per day while there are open appeals, share of donor GDP. */
  donorPerDay: 2.2e-6,
  orgFundUsd: 3e9, orgIncomePerYear: 8e9,
};
const P = RESPONSE_PARAMS;

/** Hazards from which leaving the city does not help. */
const STAY = { heat: 1, cold: 1, geomagnetic: 1, snow: 1, hail: 1, tornado: 1 };
const PURPOSES = ['rescue', 'repair', 'medical', 'food', 'reconstruction'];
const PRIORITIES = ['balanced', 'lives', 'infrastructure', 'reconstruction'];
/** How relief money is split by priority: medical, repair, food, reconstruction. */
const SPLIT = {
  balanced: [0.3, 0.3, 0.2, 0.2], lives: [0.5, 0.2, 0.3, 0], infrastructure: [0.15, 0.6, 0.1, 0.15], reconstruction: [0.1, 0.2, 0.1, 0.6],
};
const L = (hu, en) => ({ hu, en });

function init(sim) {
  const nC = sim.countries.pop.length, nCity = sim.cities.pop.length;
  return {
    // cities under an alert or evacuation
    list: [],                                   // city ids with anything going on
    on: new Uint8Array(nCity),
    want: new Float32Array(nCity),              // ordered evacuation, share of the population
    alertUntil: new Int32Array(nCity), evacUntil: new Int32Array(nCity),
    orderTick: new Int32Array(nCity).fill(-1),  // when the current evacuation was ordered
    eventAtOrder: new Int32Array(nCity),        // cities.lastEvent when the order was given
    seen: {},                                   // 'event:city' → { t: tick noticed, j: judgement factor }
    // countries
    evacuated: new Float64Array(nC),            // person-hours away from home since the last daily step
    quality: new Float32Array(nC), falseAlarm: new Float32Array(nC),
    foodRelief: new Float32Array(nC), foodFund: new Float64Array(nC),
    debt: new Float32Array(nC),                 // extra emergency borrowing, share of GDP / 0.1
    prio: new Uint8Array(nC),                   // index into PRIORITIES
    auto: new Uint8Array(nC),                   // a player country that delegated spending
    spent: { medical: new Float64Array(nC), repair: new Float64Array(nC), food: new Float64Array(nC), reconstruction: new Float64Array(nC), evacuation: new Float64Array(nC), other: new Float64Array(nC) },
    spentToday: new Float64Array(nC),
    appeals: [],                                // [{ country, tick, need, got }]
    orgFund: P.orgFundUsd,
    given: new Float64Array(nC),                // aid given to others, USD
    counts: { warnings: 0, evacuations: 0, falseAlarms: 0, appeals: 0 },
  };
}

// ---- warnings and evacuation -------------------------------------------------------------

function track(st, c) {
  if (!st.on[c]) { st.on[c] = 1; st.list.push(c); }
}

function warn(sim, st, c, level, until) {
  const C = sim.cities;
  if (level > C.alert[c]) st.counts.warnings++;
  C.alert[c] = level;
  st.alertUntil[c] = Math.max(until, sim.tick + 1);
  track(st, c);
}

/** Share of the people who follow an evacuation order. */
function compliance(sim, c) {
  const k = sim.world.cityCountry[c], trust = k >= 0 ? sim.countries.trust[k] : 0.5;
  return clamp((0.68 + 0.4 * trust) * (0.6 + 0.4 * sim.cities.comms[c]), 0.2, 1);
}

/** Share of the city that can leave in one hour. */
function evacuationSpeed(sim, c) {
  const k = sim.world.cityCountry[c], C = sim.cities;
  const gov = k >= 0 ? sim.politics(k).governance : 0.4;
  const size = clamp(dpow(1e6 / Math.max(1e4, C.pop[c]), 0.3), 0.3, 1.8);
  return P.evacuationPerHour * size * (0.4 + 0.6 * gov) * (0.2 + 0.8 * C.transport[c]);
}

function evacuate(sim, st, c, fraction, until) {
  const C = sim.cities;
  if (st.want[c] <= 0) {
    st.counts.evacuations++;
    st.orderTick[c] = sim.tick;
    st.eventAtOrder[c] = C.lastEvent[c];
  }
  st.want[c] = Math.max(st.want[c], fraction);
  st.evacUntil[c] = Math.max(st.evacUntil[c], until);
  warn(sim, st, c, 3, Math.max(st.alertUntil[c], until));
}

/** Money: takes up to `usd` from the emergency budget, returns what was available. */
function pay(sim, st, k, usd, purpose) {
  const K = sim.countries;
  if (!(usd > 0) || k < 0) return 0;
  const paid = Math.min(usd, Math.max(0, K.budget[k]));
  if (!(paid > 0)) return 0;
  K.budget[k] -= paid;
  (st.spent[purpose] || st.spent.other)[k] += paid;
  st.spentToday[k] += paid;
  return paid;
}

/** Hourly: people leave, stay away, come home; alerts expire. */
function moveCities(sim, st) {
  const C = sim.cities, world = sim.world, tick = sim.tick;
  let w = 0;
  for (let i = 0; i < st.list.length; i++) {
    const c = st.list[i], k = world.cityCountry[c], pop = C.pop[c];
    let out = Math.min(C.evacuated[c], pop);
    if (st.want[c] > 0 && tick >= st.evacUntil[c]) {
      st.want[c] = 0;
      if (C.lastEvent[c] === st.eventAtOrder[c] && k >= 0 && world.countries[k].pop > 0) {   // nothing happened
        st.counts.falseAlarms++;
        st.falseAlarm[k] = Math.min(1, st.falseAlarm[k] + (2 * out) / world.countries[k].pop);
      }
    }
    if (st.want[c] > 0) {
      const target = st.want[c] * compliance(sim, c) * pop;
      if (out < target) out = Math.min(target, out + evacuationSpeed(sim, c) * pop);
    } else if (out > 0) {
      // people return when the place can take them
      const back = P.returnPerHour * clamp01(1 - 1.5 * C.damage[c]) * clamp01(0.1 + C.power[c]) * (C.alert[c] >= 3 && tick < st.alertUntil[c] ? 0 : 1);
      out -= Math.max(pop * back, pop * 0.002);
      if (out < 1) out = 0;
    }
    C.evacuated[c] = out;
    if (C.alert[c] && tick >= st.alertUntil[c]) C.alert[c] = 0;
    if (out > 0 || C.alert[c] || st.want[c] > 0) { st.list[w++] = c; if (k >= 0) st.evacuated[k] += out; } else st.on[c] = 0;
  }
  st.list.length = w;
}

/** Is the government AI responsible for this city? */
function aiCity(sim, c) {
  const k = sim.world.cityCountry[c], p = sim.config.player;
  return k >= 0 && sim.aiControls(k) && !(p && p.kind === 'city' && p.id === c);
}

/** AI governments follow the forecasts of all active events. */
function watchThreats(sim, st) {
  const tick = sim.tick, world = sim.world, C = sim.cities;
  for (const ev of sim.events.active) {
    const list = ev.threats;
    if (!list || !list.length || ev.phase === 'recovery') continue;
    for (let i = 0; i < list.length; i++) {
      const t = list[i], c = t.city, lead = t.eta - tick;
      if (lead < -P.holdHours || lead > P.warnLeadHours || !(t.level > 0.02) || !aiCity(sim, c)) continue;
      const gov = sim.politics(world.cityCountry[c]).governance;
      const key = ev.id + ':' + c;
      let s = st.seen[key];
      if (!s) {
        // the weaker the services, the larger the misjudgement — in both directions
        const err = sim.rng(RESPONSE_ID).normal(0, 0.1 + 0.3 * (1 - gov));
        s = st.seen[key] = { t: tick, j: clamp(1 + err, 0.3, 1.8) };
      }
      const D = t.hazard === 'tsunami' ? P.delayTsunamiHours : P.delayHours;
      const delay = (D[1] + (D[0] - D[1]) * gov) * (1 + 0.6 * (1 - C.comms[c]));
      // This module runs at the end of the hour, so an hour has passed since a threat that appeared in this tick.
      if (tick + 1 - s.t < delay) continue;
      const level = t.level * s.j;
      const until = Math.max(tick + 12, t.eta + P.holdHours);
      const stay = STAY[t.hazard];
      if (level >= P.levels[2] && !stay && lead <= P.evacuateLeadHours) {
        if (lead >= -2 || st.want[c] > 0) evacuate(sim, st, c, clamp(0.25 + 0.75 * level * (0.6 + 0.4 * gov), 0.3, 0.9), until);
        else if (C.alert[c] < 2) warn(sim, st, c, 2, until);
      } else {
        const lv = level >= P.levels[1] ? 2 : level >= P.levels[0] ? 1 : 0;
        if (lv > C.alert[c]) warn(sim, st, c, lv, until);
        else if (lv && C.alert[c] === lv && until > st.alertUntil[c]) st.alertUntil[c] = until;
      }
    }
  }
}

// ---- relief ------------------------------------------------------------------------------

/** What the current damage calls for, USD per day (0 when nothing is wrong). */
function needPerDay(sim, st, k) {
  const K = sim.countries, W = sim.world, price = priceLevel(W, k), pop = K.pop[k];
  const people = 18 * price * K.displaced[k] + 60 * price * K.injured[k] + 1.2 * price * pop * Math.max(0, 0.85 - K.food[k]);
  const lifelines = 0.4 * price * pop * Math.max(0, 0.97 - 0.5 * (K.power[k] + K.water[k]));
  const gap = sim.query('society.recovery', 'status', { country: k });
  return people + lifelines + (gap ? gap.lostUsd * 0.00012 : 0);
}

/** Spends money for one purpose; returns the amount used. `eff` = share that reaches its purpose. */
function relief(sim, st, k, purpose, usd, eff, city) {
  const W = sim.world, C = sim.cities, price = priceLevel(W, k);
  const useful = usd * eff;
  if (purpose === 'medical' || purpose === 'rescue') {
    const beds = useful * (purpose === 'rescue' ? 0.6 : 1) / (900 * price * 21);                // a field bed for three weeks
    if (beds >= 1) sim.exec('health:surge', { country: k, beds: Math.round(beds), days: 21 });
  }
  if (purpose === 'repair' || purpose === 'rescue') {
    let money = useful * (purpose === 'rescue' ? 0.4 : 1);
    // the places with the most people without services first
    const list = city >= 0 ? [city] : worstCities(sim, k, 6);
    let total = 0;
    for (const c of list) total += C.pop[c];
    for (const c of list) {
      const part = (money * C.pop[c]) / Math.max(1, total);
      const boost = clamp(part / Math.max(1, C.pop[c] * 1.2 * price), 0, 2);                      // price of a week of full crews, see grid:priority
      if (boost > 0.02) sim.exec('grid:priority', { city: c, boost, hours: 168, prepaid: true });
    }
  }
  if (purpose === 'food') st.foodFund[k] += useful;
  if (purpose === 'reconstruction') {
    sim.exec('recovery:fund', { country: k, usd: useful });
    if (city >= 0) sim.exec('recovery:priority', { city, weight: 2 });
  }
  return usd;
}

function worstCities(sim, k, n) {
  const C = sim.cities, list = sim.world.countryCities[k], out = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const missing = 5 - C.powerInt[c] - C.waterInt[c] - C.transportInt[c] - C.healthInt[c] - C.commsInt[c];
    if (missing > 0.15) out.push([c, missing * C.pop[c]]);
  }
  out.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return out.slice(0, n).map((x) => x[0]);
}

const spendingMode = (sim, st, k) => sim.aiControls(k) || st.auto[k] === 1;
const efficiency = (sim, k) => 0.35 + 0.65 * sim.politics(k).governance;

/** Once a day: budgets refill, governments in trouble spend, appeals are raised and answered. */
function daily(sim, st) {
  const K = sim.countries, W = sim.world, nC = K.pop.length;
  for (let k = 0; k < nC; k++) {
    // appropriations: the reserve is topped up over a year; borrowed money is paid back over five
    const full = P.budgetShare * K.gdp[k];
    if (K.budget[k] < full) K.budget[k] += Math.min(full - K.budget[k], full / 365);
    if (st.debt[k] > 0) st.debt[k] = Math.max(0, st.debt[k] - st.debt[k] / 1800 - 1e-5);
    if (st.falseAlarm[k] > 0) st.falseAlarm[k] = st.falseAlarm[k] > 0.001 ? st.falseAlarm[k] * 0.98 : 0;

    // evacuees have to be housed and fed
    if (st.evacuated[k] > 0) pay(sim, st, k, (st.evacuated[k] / 24) * P.evacueeUsdPerDay * priceLevel(W, k), 'evacuation');

    const troubled = K.displaced[k] > 200 || K.injured[k] > 200 || K.power[k] < 0.96 || K.water[k] < 0.96 || K.food[k] < 0.85;
    let need = 0;
    if (troubled) {
      need = needPerDay(sim, st, k);
      if (spendingMode(sim, st, k)) govern(sim, st, k, need);
      const small = Math.max(1e5, 2e-7 * K.gdp[k]);
      if (need > small) {
        // Did the money keep up with the need? Remembered for weeks, felt as trust.
        const cover = clamp01((st.spentToday[k] * efficiency(sim, k)) / need);
        st.quality[k] += (2 * cover - 1 - st.quality[k]) * 0.05;
      } else st.quality[k] *= 0.97;
    } else if (st.quality[k] !== 0) st.quality[k] = Math.abs(st.quality[k]) < 0.004 ? 0 : st.quality[k] * 0.97;
    st.spentToday[k] = 0;

    // food programmes: 0.7 USD feeds a person for a day at local prices
    if (st.foodFund[k] > 0) {
      const perDay = Math.min(st.foodFund[k], st.foodFund[k] / 20 + 1000);
      st.foodFund[k] -= perDay;
      st.foodRelief[k] = clamp(perDay / (Math.max(1, K.pop[k]) * 0.7 * sim.globals.foodPriceIndex), 0, 0.5);
      if (st.foodFund[k] < 1) st.foodFund[k] = 0;
    } else st.foodRelief[k] = 0;
  }
  foreignAid(sim, st);
  st.evacuated.fill(0);
}

/** An AI government (or the delegated civil protection of a player country) decides what to do today. */
function govern(sim, st, k, need) {
  const K = sim.countries, gov = sim.politics(k).governance, eff = efficiency(sim, k);
  // large disasters: a supplementary budget
  if (K.budget[k] < need * 20 && need > 1e-6 * K.gdp[k] && st.debt[k] < 0.3 && sim.aiControls(k) && sim.tick % 168 < 24) appropriate(sim, st, k, 0.004 * (0.5 + 0.5 * gov));
  const want = Math.min(need * (0.5 + 0.7 * gov), K.budget[k] * 0.08);
  if (want > 1000) {
    const split = SPLIT[PRIORITIES[st.prio[k]]];
    const parts = [
      ['medical', split[0] * (K.injured[k] > 50 || K.hospLoad[k] > K.hospCap[k] ? 1 : 0)],
      ['repair', split[1] * (K.power[k] < 0.98 || K.water[k] < 0.98 || K.transport[k] < 0.98 || K.health[k] < 0.97 ? 1 : 0)],
      ['food', split[2] * (K.food[k] < 0.95 ? 1 + 3 * (1 - K.food[k]) : 0)],
      ['reconstruction', split[3]],
    ];
    let s = 0;
    for (const p of parts) s += p[1];
    for (const p of parts) {
      const usd = s > 0 ? (want * p[1]) / s : 0;
      if (usd > 500) { const paid = pay(sim, st, k, usd, p[0]); if (paid > 0) relief(sim, st, k, p[0], paid, eff, -1); }
    }
  }
  // what the country cannot carry itself becomes an appeal, sooner where the state is alert
  if (sim.aiControls(k) && need > 1e5 && need * 120 > (0.08 + 0.5 * gov * gov) * K.budget[k] && !st.appeals.some((a) => a.country === k)) {
    if (sim.rng(RESPONSE_ID).next() < 0.25 + 0.6 * gov) appeal(sim, st, k, need * 120);
  }
}

function appropriate(sim, st, k, share) {
  const K = sim.countries, usd = share * K.gdp[k];
  K.budget[k] += usd;
  st.debt[k] = Math.min(1, st.debt[k] + share * 10);
  return usd;
}

function appeal(sim, st, k, need) {
  const a = st.appeals.find((x) => x.country === k);
  if (a) { a.need = Math.max(a.need, need); a.tick = sim.tick; return a; }
  const n = { country: k, tick: sim.tick, need, got: 0 };
  st.appeals.push(n);
  st.counts.appeals++;
  sim.emit('crisis:appeal', { country: k, needUsd: need });
  return n;
}

/** How much relief can physically enter the country, 0..1. */
function access(sim, k) {
  const K = sim.countries, port = sim.query('infrastructure.transport', 'portLevel');
  return clamp(0.1 + 0.9 * (0.45 * K.airTraffic[k] + 0.3 * (port ? port[k] : 1) + 0.25 * K.transport[k]) * (1 - 0.6 * sim.politics(k).war), 0.05, 1);
}

function deliver(sim, st, k, usd) {
  const K = sim.countries;
  K.budget[k] += usd;
  K.aid[k] += usd;
}

function foreignAid(sim, st) {
  st.orgFund = Math.min(2 * P.orgFundUsd, st.orgFund + P.orgIncomePerYear / 365);
  if (!st.appeals.length) return;
  const K = sim.countries, W = sim.world, nC = K.pop.length;
  let ask = 0;
  const today = [];
  for (const a of st.appeals) {
    // help arrives a day or two after the call, then as fast as the entry points allow
    const age = (sim.tick - a.tick) / 24;
    const x = age < 1 ? 0 : ((a.need - a.got) / 45) * clamp01((age - 0.5) / 4) * access(sim, a.country);
    today.push(Math.max(0, x));
    ask += today[today.length - 1];
  }
  if (ask > 0) {
    // donors: AI-run countries that are rich and not in trouble themselves
    const needy = {};
    for (const a of st.appeals) needy[a.country] = 1;
    const offers = [];
    let pool = 0;
    for (let k = 0; k < nC; k++) {
      const r = W.resilience[k];
      if (r < 0.6 || needy[k] || !sim.aiControls(k)) continue;
      const mood = clamp01((K.gdp[k] / Math.max(1, K.gdpPot[k]) - 0.85) / 0.12) * clamp01(K.food[k] * 2 - 1);
      const usd = Math.min(P.donorPerDay * K.gdp[k] * (r - 0.3) * mood, K.budget[k] * 0.02);
      if (usd > 0) { offers.push([k, usd]); pool += usd; }
    }
    const org = aiOrg(sim) ? Math.min(st.orgFund, ask * 0.25) : 0;
    const total = Math.min(ask, pool + org);
    const share = pool + org > 0 ? total / (pool + org) : 0;
    for (const [k, usd] of offers) { K.budget[k] -= usd * share; st.given[k] += usd * share; }
    st.orgFund -= org * share;
    for (let i = 0; i < st.appeals.length; i++) {
      const got = (total * today[i]) / ask;
      st.appeals[i].got += got;
      deliver(sim, st, st.appeals[i].country, got);
    }
  }
  st.appeals = st.appeals.filter((a) => a.got < a.need * 0.98 && sim.tick - a.tick < 24 * 240 &&
    (K.displaced[a.country] > 200 || K.food[a.country] < 0.9 || K.power[a.country] < 0.95 || sim.tick - a.tick < 24 * 20));
}

/** The international organisation acts on its own unless the player runs it. */
const aiOrg = (sim) => !(sim.config.player && sim.config.player.kind === 'org') && sim.config.aiGovernments !== false;

function forgetThreats(sim, st) {
  for (const key of Object.keys(st.seen)) {
    const ev = sim.events.get(+key.slice(0, key.indexOf(':')));
    if (!ev || ev.endTick >= 0 || sim.tick - st.seen[key].t > 24 * 60) delete st.seen[key];
  }
}

// ---- commands ----------------------------------------------------------------------------

const cityOf = (sim, p) => payloadId(p.city, sim.cities.pop.length);
const countryOf = (sim, p) => payloadId(p.country, sim.countries.pop.length);
const bad = { ok: false, error: 'bad_payload' };

const commands = {
  /** { city, level: 0..3, hours? } — 0 lifts the warning. */
  'crisis:warn': (sim, st, p) => {
    const c = cityOf(sim, p);
    if (c < 0 || typeof p.level !== 'number' || !Number.isFinite(p.level)) return { ...bad };
    const level = clamp(Math.round(p.level), 0, 3);
    if (level === 0) { sim.cities.alert[c] = 0; st.alertUntil[c] = sim.tick; st.want[c] = 0; return { ok: true, level }; }
    if (level < 3 && st.want[c] > 0) st.want[c] = 0;                // stepping down ends the evacuation order
    warn(sim, st, c, level, sim.tick + payloadNum(p.hours, 72, 1, 2160));
    return { ok: true, level };
  },
  /** { city, fraction: 0..1, hours? } — 0 calls the evacuees home. */
  'crisis:evacuate': (sim, st, p) => {
    const c = cityOf(sim, p);
    if (c < 0 || typeof p.fraction !== 'number' || !Number.isFinite(p.fraction)) return { ...bad };
    const fraction = clamp(p.fraction, 0, 1);
    if (fraction === 0) { st.want[c] = 0; if (sim.cities.alert[c] === 3) sim.cities.alert[c] = 1; return { ok: true, fraction }; }
    st.want[c] = Math.min(st.want[c], fraction);                    // a new order replaces the old one, also downwards
    evacuate(sim, st, c, fraction, sim.tick + payloadNum(p.hours, P.orderHours, 6, 2160));
    const perHour = evacuationSpeed(sim, c), reach = fraction * compliance(sim, c);
    return { ok: true, fraction, expected: reach, hoursNeeded: Math.ceil(Math.max(0, reach - sim.cities.evacuated[c] / Math.max(1, sim.cities.pop[c])) / perHour) };
  },
  /** { country, usd, purpose, city? } — spends emergency money on one purpose. */
  'crisis:deploy': (sim, st, p) => {
    let k = countryOf(sim, p);
    const c = cityOf(sim, p);
    if (k < 0 && c >= 0) k = sim.world.cityCountry[c];
    if (k < 0 || !PURPOSES.includes(p.purpose)) return { ...bad };
    if (c >= 0 && sim.world.cityCountry[c] !== k) return { ...bad };
    const paid = pay(sim, st, k, payloadNum(p.usd, 0, 0, 1e13), p.purpose === 'rescue' ? 'medical' : p.purpose);
    if (!(paid > 0)) return { ok: false, error: 'no_funds' };
    relief(sim, st, k, p.purpose, paid, efficiency(sim, k), c);
    return { ok: true, paidUsd: paid };
  },
  /** The same for one city: { city, usd, purpose }. */
  'crisis:cityRelief': (sim, st, p) => {
    const c = cityOf(sim, p);
    return c < 0 ? { ...bad } : commands['crisis:deploy'](sim, st, { city: c, usd: p.usd, purpose: p.purpose });
  },
  /** { country, gdpPct } — supplementary budget on credit (at most 5 % of output outstanding). */
  'crisis:appropriate': (sim, st, p) => {
    const k = countryOf(sim, p);
    if (k < 0) return { ...bad };
    const share = Math.min(payloadNum(p.gdpPct, 0, 0, 5) / 100, Math.max(0, 0.05 - st.debt[k] / 10));
    if (!(share > 1e-6)) return { ok: false, error: 'debt_limit' };
    return { ok: true, usd: appropriate(sim, st, k, share) };
  },
  /** { country, needUsd? } — asks the world for help. */
  'crisis:requestAid': (sim, st, p) => {
    const k = countryOf(sim, p);
    if (k < 0) return { ...bad };
    const need = needPerDay(sim, st, k) * 120;
    if (!(need > 1e6)) return { ok: false, error: 'no_need' };
    const a = appeal(sim, st, k, Math.min(need, payloadNum(p.needUsd, need, 0, 1e14)));
    return { ok: true, needUsd: a.need };
  },
  /** { country (recipient), usd, from? } — aid from the player's country or organisation (or `from`). */
  'crisis:sendAid': (sim, st, p) => {
    const k = countryOf(sim, p), pl = sim.config.player;
    let from = payloadId(p.from, sim.countries.pop.length);
    if (from < 0 && pl && pl.kind === 'country') from = pl.id;
    if (k < 0 || k === from) return { ...bad };
    let usd = payloadNum(p.usd, 0, 0, 1e13);
    if (from >= 0) { usd = pay(sim, st, from, usd, 'other'); st.given[from] += usd; } else { usd = Math.min(usd, st.orgFund); st.orgFund -= usd; }
    if (!(usd > 0)) return { ok: false, error: 'no_funds' };
    // what cannot land is lost to detours and waiting; it still costs the donor
    const arrived = usd * (0.4 + 0.6 * access(sim, k));
    deliver(sim, st, k, arrived);
    const a = st.appeals.find((x) => x.country === k);
    if (a) a.got += arrived;
    return { ok: true, paidUsd: usd, arrivedUsd: arrived };
  },
  /** { country, priority, delegate } — how relief money is split; `delegate` lets the civil service spend it. */
  'crisis:setPriorities': (sim, st, p) => {
    const k = countryOf(sim, p);
    if (k < 0 || (p.priority !== undefined && !PRIORITIES.includes(p.priority))) return { ...bad };
    if (p.priority !== undefined) st.prio[k] = PRIORITIES.indexOf(p.priority);
    if (p.delegate !== undefined) st.auto[k] = p.delegate ? 1 : 0;
    return { ok: true, priority: PRIORITIES[st.prio[k]], delegate: st.auto[k] === 1 };
  },
  /** For other modules (health, epidemic policy, grid): { country, usd, purpose } → { ok, paidUsd }. */
  'crisis:spend': (sim, st, p) => {
    const k = countryOf(sim, p);
    if (k < 0) return { ...bad };
    const paid = pay(sim, st, k, payloadNum(p.usd, 0, 0, 1e14), p.purpose);
    return paid > 0 ? { ok: true, paidUsd: paid } : { ok: false, error: 'no_funds', paidUsd: 0 };
  },
};

const USD = { kind: 'number', label: L('Összeg', 'Amount'), min: 1e6, max: 5e10, step: 1e6, default: 1e8, unit: 'USD', log: true };
const PURPOSE = { kind: 'enum', label: L('Cél', 'Purpose'), options: PURPOSES, default: 'rescue',
  optionLabels: { rescue: L('Kutatás-mentés', 'Search and rescue'), repair: L('Közművek javítása', 'Lifeline repairs'), medical: L('Tábori kórházak', 'Field hospitals'), food: L('Élelmiszersegély', 'Food relief'), reconstruction: L('Újjáépítés', 'Reconstruction') } };
/** `roles`: kinds of player who can give the order (docs/ARCHITECTURE.md §9). */
const CATALOGUE = [
  { type: 'crisis:warn', target: 'city', roles: ['country', 'city'], label: L('Lakossági riasztás', 'Public warning'),
    describe: L('Figyelmeztetés vagy riasztás a városban: az emberek védett helyre húzódnak, kevesebb az áldozat.', 'An advisory or warning in the city: people take shelter and casualties fall.'),
    params: { level: { kind: 'number', label: L('Szint', 'Level'), min: 0, max: 3, step: 1, default: 2 }, hours: { kind: 'number', label: L('Érvényesség', 'Valid for'), min: 6, max: 720, step: 6, default: 72, unit: 'h' } }, costUsd: 0 },
  { type: 'crisis:evacuate', target: 'city', roles: ['country', 'city'], label: L('Kitelepítés', 'Evacuation'),
    describe: L('A lakosság megadott hányadát kimenekíti. Időbe és pénzbe kerül; téves riasztás után csökken a bizalom.', 'Moves the given share of the people out. It takes time and money; a false alarm costs trust.'),
    params: { fraction: { kind: 'number', label: L('A lakosság aránya', 'Share of the population'), min: 0, max: 1, step: 0.05, default: 0.6 }, hours: { kind: 'number', label: L('Érvényesség', 'Valid for'), min: 12, max: 720, step: 12, default: P.orderHours, unit: 'h' } }, costUsd: null },
  { type: 'crisis:deploy', target: 'country', roles: ['country'], label: L('Vészhelyzeti pénz bevetése', 'Deploy emergency funds'),
    describe: L('A vészhelyzeti keretből fizet mentést, javítást, gyógyítást, élelmet vagy újjáépítést.', 'Pays for rescue, repairs, medical care, food or reconstruction from the emergency budget.'), params: { usd: USD, purpose: PURPOSE }, costUsd: null },
  { type: 'crisis:cityRelief', target: 'city', roles: ['country', 'city'], label: L('Segítség egy városnak', 'Relief for one city'),
    describe: L('A vészhelyzeti pénzt egyetlen városra összpontosítja.', 'Concentrates emergency money on a single city.'), params: { usd: USD, purpose: PURPOSE }, costUsd: null },
  { type: 'crisis:appropriate', target: 'country', roles: ['country'], label: L('Rendkívüli költségvetés', 'Supplementary budget'),
    describe: L('Hitelből feltölti a vészhelyzeti keretet; az adósság évekig fékezi a gazdaságot.', 'Tops up the emergency budget on credit; the debt slows the economy for years.'),
    params: { gdpPct: { kind: 'number', label: L('A GDP arányában', 'Share of GDP'), min: 0.1, max: 5, step: 0.1, default: 0.5, unit: '%' } }, costUsd: 0 },
  { type: 'crisis:requestAid', target: 'country', roles: ['country'], label: L('Nemzetközi segítség kérése', 'Request international aid'),
    describe: L('Segélykérés a világhoz. A segély napok múlva indul, és működő repülőtereken, kikötőkön át érkezik.', 'An appeal to the world. Aid starts within days and arrives through working airports and ports.'), params: {}, costUsd: 0 },
  { type: 'crisis:sendAid', target: 'country', roles: ['country', 'org'], label: L('Segély küldése', 'Send aid'),
    describe: L('Pénz és készlet küldése egy bajba jutott országnak a saját keretből vagy a nemzetközi alapból.', 'Sends money and supplies to a country in trouble from your own budget or the international fund.'), params: { usd: USD }, costUsd: null },
  { type: 'crisis:setPriorities', target: 'country', roles: ['country'], label: L('Kárelhárítási elsőbbség', 'Relief priorities'),
    describe: L('Meghatározza, mire menjen a segélypénz, és rábízható-e a napi költés a polgári védelemre.', 'Sets where relief money goes and whether civil protection may spend it day by day.'),
    params: {
      priority: { kind: 'enum', label: L('Elsőbbség', 'Priority'), options: PRIORITIES, default: 'balanced',
        optionLabels: { balanced: L('Kiegyensúlyozott', 'Balanced'), lives: L('Életmentés', 'Saving lives'), infrastructure: L('Közművek', 'Lifelines'), reconstruction: L('Újjáépítés', 'Reconstruction') } },
      delegate: { kind: 'bool', label: L('A polgári védelem önállóan költhet', 'Civil protection may spend on its own'), default: true },
    }, costUsd: 0 },
];

export default {
  id: RESPONSE_ID,
  version: 1,
  cadence: 1,
  init,

  step(sim, st) {
    if (sim.config.aiGovernments) watchThreats(sim, st);
    if (st.list.length) moveCities(sim, st);
    if (sim.tick % 24 === 0) daily(sim, st);
    if (sim.tick % 168 === 0) forgetThreats(sim, st);
  },

  commands,

  queries: {
    /** Player actions; { role: 'country'|'city'|'org' } filters, default: the role of config.player (all without a player). */
    commands: (sim, st, a) => {
      const role = a.role || (sim.config.player && sim.config.player.kind);
      return role ? CATALOGUE.filter((c) => c.roles.includes(role)) : CATALOGUE;
    },
    /** Live arrays read by society.economy. `awayHours` = person-hours spent evacuated since the last daily step. */
    influence: (sim, st) => ({ awayHours: st.evacuated, foodRelief: st.foodRelief, debt: st.debt, quality: st.quality, falseAlarm: st.falseAlarm }),
    /** Cities under alert or evacuation: [{ city, alert, ordered, evacuated, until }]. */
    operations: (sim, st) => st.list.map((c) => ({ city: c, alert: sim.cities.alert[c], ordered: st.want[c], evacuated: sim.cities.evacuated[c], until: Math.max(st.alertUntil[c], st.evacUntil[c]) })),
    /** { country } → money and quality of the response. */
    status: (sim, st, a) => {
      const k = countryOf(sim, a), K = sim.countries;
      if (k < 0) return null;
      const spent = {};
      for (const x of Object.keys(st.spent)) spent[x] = st.spent[x][k];
      const ap = st.appeals.find((x) => x.country === k);
      return {
        country: k, budgetUsd: K.budget[k], aidReceivedUsd: K.aid[k], aidGivenUsd: st.given[k], debtGdpPct: st.debt[k] * 10, needPerDayUsd: needPerDay(sim, st, k),
        spent, quality: st.quality[k], priority: PRIORITIES[st.prio[k]], delegate: st.auto[k] === 1, access: access(sim, k),
        appeal: ap ? { needUsd: ap.need, receivedUsd: ap.got, sinceTick: ap.tick } : null,
      };
    },
    /** Open appeals for the organisation player: { fundUsd, appeals: [{ country, needUsd, receivedUsd, sinceTick }] }. */
    appeals: (sim, st) => ({ fundUsd: st.orgFund, appeals: st.appeals.map((x) => ({ country: x.country, needUsd: x.need, receivedUsd: x.got, sinceTick: x.tick })) }),
    stats: (sim, st) => ({ ...st.counts }),
  },

  metrics: {
    'crisis.evacuated': (sim) => { const e = sim.cities.evacuated; let t = 0; for (let i = 0; i < e.length; i++) t += e[i]; return t; },
    'crisis.aid': (sim) => { const a = sim.countries.aid; let t = 0; for (let i = 0; i < a.length; i++) t += a[i]; return t; },
  },
};
