// Standalone harness of the globe view: real world pack, a bare Simulation without modules,
// injected TEST events and TEST field patterns (none of this is simulation output).
//   app/dev/globe.html?date=2030-06-21T12:00:00Z&layer=weather:temp&events=1&fields=1&lat=47&lon=19&alt=3000
import { World } from '../../sim/world/world.js';
import { Simulation } from '../../sim/core/engine.js';
import { GlobeView } from '../src/globe/index.js';
import { setLang } from '../src/i18n.js';

const q = new URLSearchParams(location.search);
setLang(q.get('lang') === 'en' ? 'en' : 'hu');
const world = new World(await (await fetch('../../data/world/world.json')).json());

/** Stands in for the epidemic module's `mobilityArcs` query. */
const epiStub = {
  id: 'epidemic.core', version: 1, cadence: 24, offset: 0, eventTypes: [], init: () => ({}), step() {},
  queries: { mobilityArcs: () => (window.__g && window.__g.arcs) || [] },
};
function makeSim(date) {
  return Simulation.create({ world, modules: [epiStub], seed: 7, startDate: date || '2030-06-21T12:00:00Z' });
}

const city = (name) => world.cities.findIndex((c) => c.name === name);

function testFields(sim) {
  const g = world.grid, F = sim.fields, C = sim.countries, land = world.layers.landFrac, elev = world.layers.elevation;
  const blob = (lat, lon, la, lo, r) => { const dx = (((lo - lon + 540) % 360) - 180) * Math.cos(la * Math.PI / 180); return Math.exp(-(dx * dx + (la - lat) ** 2) / (r * r)); };
  for (let i = 0; i < g.size; i++) {
    const la = g.latOf(i), lo = g.lonOf(i), s = Math.sin;
    F.temp[i] = 32 - 0.0115 * (la - 8) ** 2 - Math.max(0, elev[i]) * 0.0055 + 3 * s(lo / 20);
    F.tempAnom[i] = 11 * blob(50, 30, la, lo, 14) - 10 * blob(45, -100, la, lo, 16);
    F.precip[i] = Math.max(0, 9 * Math.exp(-((la - 6) ** 2) / 60) + 7 * Math.exp(-((Math.abs(la) - 48) ** 2) / 120) * (0.5 + 0.5 * s(lo / 17 + la / 9)) - 1) + 70 * blob(22, -72, la, lo, 5);
    F.windU[i] = 13 * Math.sin((Math.abs(la) - 28) / 60 * Math.PI) + 3 * s(lo / 25);
    F.windV[i] = 4 * s(lo / 18 + la / 20);
    F.snow[i] = land[i] > 127 && la > 62 ? 40 : 0;
    F.shake[i] = 9 * blob(38, 142, la, lo, 5);
    F.ash[i] = 120 * blob(37, 18, la, lo, 5); F.ashAir[i] = blob(37, 20, la, lo, 7);
    if (land[i] > 100) {
      F.flood[i] = 4 * blob(24, 89, la, lo, 3); F.fire[i] = 0.12 * blob(-34, 149, la, lo, 3) + 0.08 * blob(40, -121, la, lo, 3); F.burned[i] = 0.6 * blob(-33, 147, la, lo, 4);
    }
    F.smoke[i] = blob(-35, 154, la, lo, 7); F.contam[i] = blob(51, 30, la, lo, 3);
  }
  for (let k = 0; k < world.countries.length; k++) {
    C.epiPrev[k] = 10 ** (-7 + ((k * 37) % 60) / 10); C.npi[k] = k % 3 === 0 ? 0.8 : 0;
    C.hospLoad[k] = C.hospCap[k] * (0.4 + ((k * 13) % 20) / 10); C.gdp[k] = C.gdpPot[k] * (0.55 + ((k * 29) % 50) / 100);
    C.power[k] = C.comms[k] = C.water[k] = C.transport[k] = ((k * 17) % 21) / 20;
  }
  for (let c = 0; c < world.cities.length; c++) { const v = C.power[world.cityCountry[c]]; sim.cities.power[c] = sim.cities.comms[c] = sim.cities.water[c] = sim.cities.transport[c] = v; }
  if (window.__g) window.__g.arcs = ['HUN', 'USA', 'BRA', 'IND', 'AUS', 'ZAF'].map((c, i) => ({ from: world.byIso3.CHN, to: world.byIso3[c], weight: 0.2 + i * 0.15 }));
}

function testEvents(sim) {
  const E = sim.events, mk = (t, o) => E.create(t, o);
  const quake = mk('earthquake', { lat: 38.1, lon: 142.8, severity: 0.7, radiusKm: 600, phase: 'peak', params: { magnitude: 8.8, depthKm: 22 } });
  const ts = mk('tsunami', { lat: 38.1, lon: 142.8, severity: 0.6, radiusKm: 2600, phase: 'peak', params: { sourceAmplitudeM: 7 }, cause: quake });
  ts.threats = ['Tokyo', 'Manila', 'Honolulu', 'Los Angeles', 'Taipei'].map((n, i) => ({ city: city(n), eta: 4 + i, level: 0.9 - i * 0.15, hazard: 'tsunami' })).filter((t) => t.city >= 0);
  mk('industrial_accident', { lat: 37.4, lon: 141, severity: 0.4, radiusKm: 60, cause: quake, params: { kind: 'nuclear' } });
  const cy = mk('tropical_cyclone', { lat: 22.5, lon: -72, severity: 0.55, radiusKm: 420, phase: 'peak', name: 'Aranka', params: { category: 4, maxWindMs: 62, headingDeg: 300 }, data: { track: [[13, -48], [14.5, -54], [16.5, -60], [19, -66], [22.5, -72]] } });
  cy.threats = ['Miami', 'Havana', 'Nassau', 'Orlando'].map((n, i) => ({ city: city(n), eta: 24 + i * 6, level: 0.8 - i * 0.2, hazard: 'wind' })).filter((t) => t.city >= 0);
  mk('blackout', { lat: 21, lon: -77.5, severity: 0.35, radiusKm: 300, phase: 'onset', cause: cy });
  const v = mk('volcanic_eruption', { lat: 37.75, lon: 15, severity: 0.5, radiusKm: 380, phase: 'peak', params: { vei: 5, volcanoName: 'Etna', plumeKm: 24 } });
  mk('transport_disruption', { lat: 45.5, lon: 11, severity: 0.3, radiusKm: 700, phase: 'onset', cause: v });
  mk('wildfire', { lat: -34, lon: 149, severity: 0.4, radiusKm: 260, phase: 'peak' });
  mk('flood', { lat: 24, lon: 89, severity: 0.45, radiusKm: 380, phase: 'decay' });
  mk('heatwave', { lat: 50, lon: 30, severity: 0.35, radiusKm: 1100, phase: 'peak' });
  mk('epidemic', { lat: 4.4, lon: 18.6, severity: 0.4, radiusKm: 700, phase: 'onset', params: { pathogenName: 'TX-3' } });
  mk('meteor_impact', { lat: 62, lon: 95, severity: 0.6, radiusKm: 500, phase: 'forecast', params: { diameterM: 220, craterKm: 4 } });
  mk('geomagnetic_storm', { severity: 0.5, phase: 'peak', params: { kp: 8.5, auroraLat: 52 } });
  sim.globals.kp = 8.5;
  mk('drought', { lat: 8, lon: 42, severity: 0.4, radiusKm: 900, phase: 'recovery' });
  E.end(mk('landslide', { lat: -13, lon: -74, severity: 0.3, radiusKm: 120 }));
}

const globe = new GlobeView(document.getElementById('host'), { world, assetsBase: '../assets/', quality: q.get('quality') || 'auto' });
window.__g = { globe, world, makeSim, testFields, testEvents, city, picks: [], arcs: [] };
window.__g.sim = makeSim(q.get('date'));
if (q.has('fields')) testFields(window.__g.sim);
if (q.has('events')) testEvents(window.__g.sim);
await globe.ready;
globe.setSimulation(window.__g.sim);
if (q.has('layer')) globe.setLayer(q.get('layer'));
globe.flyTo({ lat: +(q.get('lat') ?? 25), lon: +(q.get('lon') ?? 15), altitudeKm: +(q.get('alt') ?? 20000), durationMs: 0 });
globe.onPick = (p) => { window.__g.picks.push(p); globe.setSelection(p); };
const hud = document.getElementById('hud');
let last = performance.now();
(function frame(now) {
  globe.update(now - last); last = now;
  const c = globe.getCamera();
  hud.textContent = `${c.lat.toFixed(2)} ${c.lon.toFixed(2)} ${c.altitudeKm.toFixed(0)} km tilt ${c.tilt.toFixed(0)} · ${globe.stats.tier} ${globe.stats.frameMs.toFixed(0)} ms`;
  requestAnimationFrame(frame);
})(last);
window.__g.ready = true;
