// Shared set-up: small deterministic "catastrophes" made directly with sim.events and
// sim.impact, so the tests do not depend on any hazard module.
import { Simulation } from '../../sim/core/engine.js';
import { NewsDesk } from '../../sim/news/index.js';
import { testWorld, syntheticWorld } from '../helpers.js';

export { testWorld, syntheticWorld };

/** A scripted module: runs plan[tick](sim, refs) inside the engine step, like a real hazard module. */
export function scriptModule(plan) {
  return {
    id: 'test.script', version: 1, cadence: 1,
    init: () => ({ refs: {} }),
    step(sim, st) { if (plan[sim.tick]) plan[sim.tick](sim, st.refs); },
  };
}

export const cityId = (world, name) => world.cities.findIndex((c) => c.name === name);

export function makeSim({ world = testWorld(), plan = {}, seed = 5, startDate = '2030-03-14T00:00:00Z', modules = [], config = {} } = {}) {
  return Simulation.create({ world, modules: [...modules, scriptModule(plan)], seed, startDate, config: { naturalHazards: false, ...config } });
}

export const EV = (sim, refs, k) => sim.events.get(refs[k]);

/** Quake near a big city → tsunami → blackout; a cyclone; an epidemic. Runs through every programme kind. */
export function bigPlan(world, big = 'Manila', other = 'Jakarta', third = 'Tokyo') {
  const A = cityId(world, big), B = cityId(world, other), C = cityId(world, third);
  const a = world.cities[A], b = world.cities[B], cc = world.cities[C];
  return {
    3(sim, r) {
      const ev = sim.events.create('earthquake', { lat: a.lat + 0.3, lon: a.lon + 0.4, severity: 0.72, radiusKm: 260, params: { magnitude: 7.2, depthKm: 14, faultType: 'thrust', maxMmi: 8.4 } });
      r.quake = ev.id;
      sim.impact.city(ev, 'shaking', A, 7.6);
    },
    6(sim, r) {
      const q = EV(sim, r, 'quake');
      sim.impact.city(q, 'shaking', A, 8.4);
      const ts = sim.events.create('tsunami', { lat: a.lat - 0.5, lon: a.lon - 1, severity: 0.5, radiusKm: 500, cause: q, params: { sourceAmplitudeM: 3, source: 'earthquake', maxRunupM: 4.3 } });
      ts.threats = [{ city: B, eta: 14, level: 0.6, hazard: 'tsunami' }];
      r.tsunami = ts.id;
    },
    9(sim, r) { sim.events.setPhase(EV(sim, r, 'quake'), 'peak'); },
    14(sim, r) { const ts = EV(sim, r, 'tsunami'); ts.threats = []; sim.events.log(ts, 'wave_arrival', { city: B }); sim.impact.city(ts, 'tsunami', B, 2.6); },
    20(sim, r) { sim.impact.city(EV(sim, r, 'quake'), 'shaking', A, 9.2); },
    22(sim, r) {
      const bo = sim.events.create('blackout', { lat: a.lat, lon: a.lon, severity: 0.45, radiusKm: 180, cause: EV(sim, r, 'quake'), params: { radiusKm: 180, severity: 0.7, durationHours: 60, cause: 'earthquake', peopleAffected: 8123456 } });
      r.blackout = bo.id;
    },
    30(sim, r) {
      const cy = sim.events.create('tropical_cyclone', { lat: cc.lat - 8, lon: cc.lon + 2, severity: 0.45, radiusKm: 350, phase: 'onset', params: { category: 3, maxWindMs: 55, pressureHpa: 948, name: 'Zefirin' } });
      cy.threats = [{ city: C, eta: 78, level: 0.55, hazard: 'wind' }];
      r.cyclone = cy.id;
    },
    40(sim, r) { const cy = EV(sim, r, 'cyclone'); cy.params.category = 5; cy.params.maxWindMs = 74; cy.severity = 0.75; sim.events.log(cy, 'category', { category: 5 }); },
    50(sim, r) {
      const ep = sim.events.create('epidemic', { lat: b.lat, lon: b.lon, severity: 0.4, params: { pathogenId: 'x', pathogenName: 'Vesper–9', agent: 'virus', scope: 'regional', wave: 1, countriesAffected: 4, activeCases: 12345, totalCases: 23456, totalDeaths: 321, rEff: 1.83 } });
      r.epidemic = ep.id;
      const k = sim.world.cityCountry[B];
      sim.countries.epiPrev[k] = 0.001; sim.countries.epiCases[k] = 23456; sim.countries.deathsEpi[k] = 321; sim.countries.npi[k] = 0.6;
    },
    80(sim, r) { const ep = EV(sim, r, 'epidemic'); Object.assign(ep.params, { scope: 'pandemic', countriesAffected: 31, activeCases: 412345, totalCases: 912345, totalDeaths: 9876 }); sim.events.log(ep, 'scope', { scope: 'pandemic' }); },
    90(sim, r) { const cy = EV(sim, r, 'cyclone'); cy.lat = cc.lat; cy.lon = cc.lon; cy.threats = []; sim.events.log(cy, 'landfall', { city: C }); sim.impact.city(cy, 'wind', C, 74); },
    120(sim, r) { const k = sim.world.cityCountry[A]; sim.countries.hospLoad[k] = sim.countries.hospCap[k] * 1.7; sim.countries.power[k] = 0.42; sim.events.setPhase(EV(sim, r, 'quake'), 'recovery'); },
    130(sim) { sim.globals.tradeIndex = 0.71; sim.globals.airTrafficIndex = 0.55; },
    150(sim, r) { sim.events.end(EV(sim, r, 'tsunami')); sim.events.end(EV(sim, r, 'cyclone')); },
  };
}

/** Runs a planned simulation hour by hour with an attached desk. */
export function run({ world = testWorld(), plan, ticks = 200, lang = 'hu', seed = 5, startDate, step = 1 } = {}) {
  const sim = makeSim({ world, plan: plan || bigPlan(world), seed, startDate });
  const desk = new NewsDesk({ world, lang });
  desk.attach(sim);
  for (let i = 0; i < ticks; i += step) { sim.step(step); desk.update(sim); }
  return { world, sim, desk };
}

/** Every text of a render, flattened. */
export const textsOf = (r) => [r.headline, r.lead, r.lowerThird, r.ticker, ...r.body, ...r.lines.map((l) => l.text), ...r.cast.map((p) => p.role)].filter(Boolean);
