import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRealWorld } from '../helpers.js';
import { mk, restore, events, country, city, quake, badNumbers, outOfRange, gdpRatio, sum, MODULES } from './helpers.js';

const skip = !hasRealWorld() && 'real world pack not built';
const RESPONSE = 'crisis.response';

test('economy: a quiet year stays at potential, with stable order and prices', { skip }, () => {
  const sim = mk(5, { naturalHazards: true });
  const g0 = sum(sim.countries.gdp), s0 = sum(sim.countries.stability);
  sim.stepDays(20);
  sim.profile = {};
  let low = 2, high = 0;
  for (let m = 0; m < 12; m++) { sim.stepDays(30); const y = sum(sim.countries.gdp) / sum(sim.countries.gdpPot); low = Math.min(low, y); high = Math.max(high, y); }
  assert.ok(low > 0.97 && high < 1.03, `world output ${low}..${high}`);
  assert.ok(Math.abs(sum(sim.countries.gdp) / g0 - 1) < 0.03);
  assert.ok(Math.abs(sum(sim.countries.stability) / s0 - 1) < 0.03);
  assert.ok(Math.abs(sim.globals.foodPriceIndex - 1) < 0.05);
  assert.equal(events(sim, 'economic_crisis').length + events(sim, 'food_crisis').length, 0);
  let ms = 0;
  for (const m of MODULES) ms += sim.profile[m.id] || 0;
  console.log(`    six modules: ${(ms / (360 * 24)).toFixed(3)} ms per tick`);
  assert.ok(ms / (360 * 24) < 1.2, 'design budget 0.3 ms per tick; headroom for busy machines');
});

test('economy + recovery: output dips after a great earthquake and comes back over months', { skip }, () => {
  const sim = mk(3), jp = country(sim, 'JPN');
  quake(sim, 35.4, 139.6, 9);
  const K = sim.countries, out0 = K.displaced[jp];
  const tokyo = sim.world.countryCities[jp][0], dmg0 = sim.cities.damage[tokyo];
  assert.ok(out0 > 1e5 && dmg0 > 0.02);
  const y = [];
  for (let d = 0; d < 10; d++) { sim.stepDays(1); y.push(gdpRatio(sim, jp)); }
  sim.fields.shake.fill(0);
  const dip = Math.min(...y);
  assert.ok(dip < 0.98 && dip > 0.6, `dip ${dip}`);
  assert.ok(events(sim, 'humanitarian_crisis').length >= 1);
  sim.stepDays(50);
  const later = gdpRatio(sim, jp);
  assert.ok(later > dip && later < 0.999, `still recovering after two months (${later})`);
  assert.ok(K.displaced[jp] < out0 && K.displaced[jp] > 0.3 * out0);
  sim.stepDays(700);
  assert.ok(gdpRatio(sim, jp) > 0.985);
  assert.ok(sim.cities.damage[tokyo] < dmg0 * 0.4);
  assert.ok(K.displaced[jp] < 0.1 * out0);
  assert.ok(sim.query('society.recovery', 'status', { country: jp }).gap < 0.02);
});

test('recovery: the same share of destruction takes longer in a weak state', { skip }, () => {
  const sim = mk(3, { aiGovernments: false });
  const rich = country(sim, 'DEU'), poor = country(sim, 'COD');
  const a = sim.world.countryCities[rich][0], b = sim.world.countryCities[poor][0];
  const ev = sim.events.create('earthquake', { lat: 0, lon: 0 });
  sim.impact.city(ev, 'landslide', a, 0.3, { lethality: 0 }); sim.impact.city(ev, 'landslide', b, 0.3, { lethality: 0 });
  sim.stepDays(240);
  assert.ok(sim.cities.damage[b] > sim.cities.damage[a] + 0.02, `${sim.cities.damage[b]} vs ${sim.cities.damage[a]}`);
});

test('economy: health measures and sickness cost output, and it returns when they end', { skip }, () => {
  const sim = mk(2), K = sim.countries;
  const it = country(sim, 'ITA');
  K.npi[it] = 0.8; K.travel[it] = 0.2; K.epiPrev[it] = 0.03;
  sim.stepDays(60);
  const low = gdpRatio(sim, it);
  assert.ok(low < 0.88 && low > 0.6, `GDP ${low}`);
  assert.ok(K.labor[it] < 0.95 && K.airTraffic[it] < 0.6);
  assert.ok(events(sim, 'economic_crisis').some((e) => e.params.country === it));
  // trading partners feel it, the far side of the world hardly
  const near = 1 - K.trade[country(sim, 'SVN')], far = 1 - K.trade[country(sim, 'FJI')];
  assert.ok(near > far, `${near} vs ${far}`);
  K.npi[it] = 0; K.travel[it] = 1; K.epiPrev[it] = 0;
  sim.stepDays(300);
  assert.ok(gdpRatio(sim, it) > 0.98);
  for (const e of events(sim, 'economic_crisis')) assert.equal(e.phase, 'ended');
});

test('economy: a volcanic winter ruins harvests months later and hits poor countries hardest', { skip }, () => {
  const sim = mk(4), K = sim.countries;
  const ev = sim.events.create('volcanic_eruption', { lat: -8.2, lon: 118, severity: 0.9, params: { vei: 8 } });
  sim.globals.aerosolCooling = 5; sim.globals.sunlight = 0.75;
  sim.stepDays(5);
  assert.ok(sum(K.agri) / K.agri.length > 0.98, 'nothing is missing in the shops yet');
  sim.stepDays(240);
  assert.ok(sim.globals.foodPriceIndex > 1.8, `price ${sim.globals.foodPriceIndex}`);
  const poor = K.food[country(sim, 'BGD')], rich = K.food[country(sim, 'DEU')];
  assert.ok(poor < rich, `${poor} vs ${rich}`);
  const crises = events(sim, 'food_crisis');
  assert.ok(crises.length >= 3);
  assert.ok(crises.some((e) => e.causeId === ev.id));
  assert.ok(K.stability[country(sim, 'BGD')] < sim.politics(country(sim, 'BGD')).stability - 0.05);
  assert.deepEqual(badNumbers(sim), []);
});

test('economy: a spawned supply disruption lowers trade nearby first and ends', { skip }, () => {
  const sim = mk(6);
  const ev = sim.spawn('supply_chain_disruption', { sector: 'shipping', severity: 0.8, durationDays: 40, radiusKm: 2500 }, { lat: 31.2, lon: 121.5 });
  assert.ok(ev);
  sim.stepDays(15);
  const K = sim.countries;
  assert.ok(K.trade[country(sim, 'KOR')] < 0.9);
  assert.ok(K.trade[country(sim, 'CHL')] > K.trade[country(sim, 'KOR')]);
  assert.ok(sim.globals.tradeIndex < 0.99);
  sim.stepDays(130);
  assert.equal(ev.phase, 'ended');
  assert.ok(sim.globals.tradeIndex > 0.99);
  assert.equal(sim.spawn('food_crisis', {}, { lat: 0, lon: 0 }), null, 'other crises only emerge from the state');
});

test('society: trust and stability start from and return to the political values; war weighs on trade', { skip }, () => {
  const sim = mk(1), k = country(sim, 'UKR'), gps = sim.world.countries[k].gpsId, K = sim.countries;
  assert.ok(Math.abs(K.trust[k] - sim.politics(k).trust) < 1e-6);
  sim.command('link:political', { countries: { [gps]: { governance: 0.5, trust: 0.33, stability: 0.44, health: 0.5, infra: 0.4, war: 0.8 } } });
  sim.step(1);
  assert.ok(Math.abs(K.trust[k] - 0.33) < 1e-6 && Math.abs(K.stability[k] - 0.44) < 1e-6);
  sim.stepDays(60);
  assert.ok(K.trade[k] < 0.8 && K.stability[k] < 0.44);
});

/** A cyclone announced three days ahead that then strikes Luzon. */
function cyclone({ ai = false, act = null, seed = 9 }) {
  const sim = mk(seed, { aiGovernments: ai }), world = sim.world;
  sim.stepDays(1);
  const ev = sim.events.create('tropical_cyclone', { lat: 14, lon: 128, severity: 0.8, phase: 'forecast', radiusKm: 300, params: { category: 5, maxWindMs: 65, radiusKm: 300 } });
  const list = [];
  world.forCitiesWithin(14.6, 121, 250, (c) => list.push(c));
  ev.threats = list.slice(0, 40).map((c) => ({ city: c, eta: sim.tick + 72, level: 0.8, hazard: 'wind' }));
  if (act) act(sim, ev);
  sim.step(72);
  sim.events.setPhase(ev, 'peak');
  ev.lat = 14.6; ev.lon = 121;
  sim.impact.area(ev, 'wind', 14.6, 121, 250, (d) => 62 - d / 8);
  sim.impact.area(ev, 'surge', 14.6, 121, 90, (d) => 4 - d / 30, { exposure: 0.2 });
  sim.step(12);
  ev.threats = [];
  sim.events.setPhase(ev, 'recovery');
  return { sim, ev, list };
}

test('response: evacuating the threatened cities lowers the death toll of the same storm', { skip }, () => {
  const passive = cyclone({});
  const active = cyclone({ act: (sim, ev) => { for (const t of ev.threats) sim.command('crisis:evacuate', { city: t.city, fraction: 0.8 }); } });
  assert.ok(passive.ev.impact.deaths > 100);
  assert.ok(active.ev.impact.deaths < 0.7 * passive.ev.impact.deaths, `${active.ev.impact.deaths} vs ${passive.ev.impact.deaths}`);
  const c = active.list[0], C = active.sim.cities;
  assert.ok(C.evacuated[c] > 0.3 * C.pop[c] && C.alert[c] === 3);
  active.sim.stepDays(60);
  assert.equal(C.evacuated[c], 0, 'people come home');
  assert.equal(C.alert[c], 0);
});

test('response: AI governments warn, evacuate and rebuild; without them the same storm is worse', { skip }, () => {
  const off = cyclone({ ai: false }), on = cyclone({ ai: true });
  assert.ok(on.ev.impact.deaths < off.ev.impact.deaths);
  const k = country(on.sim, 'PHL');
  on.sim.stepDays(20); off.sim.stepDays(20);
  assert.ok(on.sim.countries.power[k] >= off.sim.countries.power[k]);
  assert.ok(gdpRatio(on.sim, k) > gdpRatio(off.sim, k));
  assert.equal(sum(off.sim.countries.aid), 0);
  assert.ok(on.sim.countries.aid[k] > 0, 'aid arrives after an appeal');
  assert.ok(on.sim.countries.trust[k] > off.sim.countries.trust[k]);
});

test('response: better governed states react sooner', { skip }, () => {
  const first = (iso) => {
    const sim = mk(3), c = sim.world.countryCities[country(sim, iso)][0], x = sim.world.cities[c];
    const ev = sim.events.create('tropical_cyclone', { lat: x.lat, lon: x.lon + 8, phase: 'forecast', severity: 0.7 });
    ev.threats = [{ city: c, eta: sim.tick + 80, level: 0.9, hazard: 'wind' }];
    for (let h = 1; h < 80; h++) { sim.step(1); if (sim.cities.alert[c] >= 2) return h; }
    return 99;
  };
  assert.ok(first('JPN') < first('MDG'));
});

test('response: the AI leaves the player alone', { skip }, () => {
  const world = mk().world, ph = world.byIso3.PHL;
  const p = mk(9, { player: { kind: 'country', id: ph } });
  const c = world.countryCities[ph][0], x = world.cities[c];
  const threaten = (sim) => { const ev = sim.events.create('tropical_cyclone', { lat: x.lat, lon: x.lon, phase: 'forecast', severity: 0.7 }); ev.threats = [{ city: c, eta: sim.tick + 60, level: 0.9, hazard: 'wind' }]; sim.step(40); return sim.cities.alert[c]; };
  assert.equal(threaten(p), 0);
  assert.equal(threaten(mk(9, { player: { kind: 'city', id: c } })), 0);
  assert.equal(threaten(mk(9, { player: { kind: 'org', id: 0 } })), 3);
});

test('response: a false alarm costs trust', { skip }, () => {
  const run = (go) => {
    const sim = mk(1, { aiGovernments: false }), k = country(sim, 'HUN'), c = city(sim, 'Budapest');
    if (go) sim.command('crisis:evacuate', { city: c, fraction: 0.9 });
    sim.stepDays(25);
    return sim.countries.trust[k];
  };
  assert.ok(run(true) < run(false) - 0.01);
});

test('player: the command catalogue is complete, bilingual and every command works', { skip }, () => {
  const sim = mk(1), k = country(sim, 'TUR'), c = sim.world.countryCities[k][0];
  quake(sim, sim.world.cities[c].lat, sim.world.cities[c].lon, 7.8);
  sim.stepDays(1);
  const roles = { country: 0, city: 0, org: 0 };
  for (const role of Object.keys(roles)) roles[role] = sim.query(RESPONSE, 'commands', { role }).length;
  assert.ok(roles.country >= 7 && roles.city >= 3 && roles.org >= 1, JSON.stringify(roles));
  const catalogue = ['crisis.response', 'society.recovery', 'infrastructure.grid'].flatMap((id) => sim.query(id, 'commands'));
  for (const a of catalogue) {
    for (const t of [a.label, a.describe]) assert.ok(t.hu && t.en, a.type);
    assert.ok(['city', 'country', 'event', 'global'].includes(a.target));
    const payload = { [a.target]: a.target === 'city' ? c : k };
    for (const n of Object.keys(a.params)) {
      const p = a.params[n];
      assert.ok(p.label.hu && p.label.en && ['number', 'enum', 'bool'].includes(p.kind), `${a.type}.${n}`);
      if (p.kind === 'enum') assert.ok(p.options.includes(p.default));
      payload[n] = p.default;
    }
    const res = sim.exec(a.type, payload);
    assert.equal(res.ok, true, `${a.type}: ${JSON.stringify(res)}`);
    assert.equal(sim.exec(a.type, { ...payload, [a.target]: -1 }).ok, false, `${a.type} rejects a bad target`);
    assert.equal(sim.exec(a.type, {}).ok, false);
  }
  sim.step(24);
  assert.deepEqual(badNumbers(sim), []);
});

test('player: money is conserved, limited and shared with other modules', { skip }, () => {
  const sim = mk(1, { aiGovernments: false }), k = country(sim, 'CHL'), K = sim.countries;
  const b = K.budget[k];
  assert.deepEqual(sim.exec('crisis:spend', { country: k, usd: 1e8, purpose: 'health' }), { ok: true, paidUsd: 1e8 });
  assert.ok(Math.abs(b - K.budget[k] - 1e8) < 1);
  assert.equal(sim.exec('crisis:spend', { country: k, usd: 1e14 }).paidUsd, b - 1e8);
  assert.equal(sim.exec('crisis:spend', { country: k, usd: 1e6 }).ok, false);
  assert.equal(sim.exec('crisis:appropriate', { country: k, gdpPct: 5 }).ok, true);
  assert.equal(sim.exec('crisis:appropriate', { country: k, gdpPct: 5 }).ok, false, 'debt limit');
  const org = mk(1, { player: { kind: 'org', id: 0 } }), h = country(org, 'HTI');
  const res = org.exec('crisis:sendAid', { country: h, usd: 5e8 });
  assert.ok(res.ok && res.arrivedUsd > 0 && org.countries.aid[h] === res.arrivedUsd);
  assert.ok(org.query(RESPONSE, 'appeals').fundUsd < 3e9);
});

test('society: deterministic, restorable mid-crisis, values in range', { skip }, () => {
  const make = () => {
    const sim = cyclone({ ai: true, seed: 21 }).sim;
    quake(sim, 35.4, 139.6, 9);
    sim.spawn('supply_chain_disruption', {}, {});
    sim.globals.aerosolCooling = 2;
    return sim;
  };
  const a = make(), b = make();
  a.stepDays(15); b.stepDays(15);
  assert.equal(a.hash(), b.hash());
  const r = restore(a.serialize());
  a.stepDays(75); r.stepDays(75);
  assert.equal(r.hash(), a.hash());
  assert.deepEqual(badNumbers(a), []);
  assert.deepEqual(outOfRange(a), []);
});
