import test from 'node:test';
import assert from 'node:assert/strict';
import { make, restore, id, skip, sum, badNumbers, pandemic, realWorld, CORE, POLICY, HEALTH } from './helpers.js';

const reached = (sim) => sim.countries.epiCases.filter((c) => c > 100).length;

/** Number of separate waves in a daily series: rises to a peak after falling below half of the last one. */
function countWaves(daily, floor) {
  const s = [];
  for (let i = 0, x = 0; i < daily.length; i++) { x += (daily[i] - x) / 14; s.push(x); }
  let waves = 0, peak = 0, low = 0, rising = true;
  for (const v of s) {
    if (rising) { if (v > peak) peak = v; else if (v < 0.6 * peak && peak > floor) { waves++; rising = false; low = v; } }
    else { if (v < low) low = v; if (v > 1.6 * low && v > floor) { rising = true; peak = v; } }
  }
  return waves + (rising && peak > floor ? 1 : 0);
}

test('pandemic: worldwide spread, waves, measures, overload, conservation and an end', { skip }, () => {
  const sim = make(21), K = sim.countries, W = realWorld();
  const pop0 = Float64Array.from(K.pop);
  sim.stepDays(2);
  const ev = pandemic(sim);
  assert.equal(ev.params.agent, 'virus');
  assert.equal(ev.country, id('CHN'));
  const big = ['CHN', 'IND', 'USA', 'BRA', 'DEU'].map(id), daily = big.map(() => []), last = big.map((k) => K.epiCases[k]);
  let measures = 0, scopes = new Set(), sawThreats = false;
  const overloaded = new Set();
  sim.on('epi:scope', (p) => scopes.add(p.scope));
  for (let d = 0; d < 730; d++) {
    sim.stepDays(1);
    big.forEach((k, i) => { daily[i].push(K.epiCases[k] - last[i]); last[i] = K.epiCases[k]; });
    if (ev.threats.length) {
      sawThreats = true;
      for (let i = 1; i < ev.threats.length; i++) assert.ok(ev.threats[i].eta >= ev.threats[i - 1].eta);
      assert.ok(ev.threats.length <= 40 && ev.threats.every((t) => W.cities[t.city] && t.level > 0 && t.level <= 1));
    }
    if (d === 149) assert.ok(reached(sim) >= 15, `${reached(sim)} countries after 150 days`);
    if (d % 10 === 0) {
      measures = Math.max(measures, K.npi.filter((x) => x > 0.05).length);
      for (let k = 0; k < K.pop.length; k++) {
        if (K.hospLoad[k] > K.hospCap[k] * 1.05) overloaded.add(k);
        // conservation: people = compartments, and nobody leaves except by a recorded death
        assert.ok(Math.abs(K.pop[k] + K.deaths[k] + K.deathsEpi[k] - pop0[k]) <= 1e-6 * pop0[k] + 1e-6, W.countries[k].iso3);
        const c = sim.query(CORE, 'country', { country: k }).pathogens[0];
        if (c) assert.ok(Math.abs(c.S + c.W + c.E + c.I + c.H + c.R + c.V - K.pop[k]) <= 1e-9 * K.pop[k] + 1e-6, W.countries[k].iso3);
      }
    }
  }
  big.forEach((k, i) => assert.ok(countWaves(daily[i], K.pop[k] * 2e-5) >= 2, `${W.countries[k].iso3}: ${countWaves(daily[i], K.pop[k] * 2e-5)} waves`));
  assert.ok(measures >= 5 && overloaded.size > 0 && sawThreats && scopes.has('pandemic'), `${measures} ${overloaded.size}`);
  assert.ok([...sim.events.active, ...sim.events.archive].some((e) => e.type === 'health_system_overload' && e.causeId === ev.id && e.params.cause === 'epidemic'));
  assert.ok(ev.params.wave >= 2);
  assert.equal(ev.phase, 'ended');
  assert.ok(['endemic', 'ended'].includes(ev.data.outcome) && ev.data.curve.length > 50);
  const dead = sum(K.deathsEpi);
  assert.ok(dead > 1e6 && dead < 1e8, `deaths ${dead}`);
  assert.ok(Math.abs(ev.params.totalDeaths - ev.impact.deaths) < 1 && ev.params.totalDeaths <= dead + 1);
  assert.ok(sum(K.vaccinated.map((v, k) => v * K.pop[k])) > 1e9, 'vaccination campaigns ran');
  assert.deepEqual(badNumbers(sim), []);
});

test('pandemic: strict measures and early vaccination save most lives; doing nothing costs most', { skip }, () => {
  const run = (config, act) => {
    const sim = make(33, config);
    pandemic(sim);
    sim.stepDays(20);
    if (act) for (let k = 0; k < sim.countries.pop.length; k++) {
      assert.ok(sim.exec('epi:setPolicy', { country: k, npi: 0.8, travel: 0.2, vaccination: 1, response: 1 }).ok);
    }
    sim.stepDays(20);
    if (act) assert.ok(sim.exec('epi:fundVaccine', { boost: 1, days: 700 }).ok);
    sim.stepDays(460);
    return { deaths: sum(sim.countries.deathsEpi), npi: sum(sim.countries.npi), vax: sum(sim.countries.vaccinated) };
  };
  const nothing = run({ aiGovernments: false }), ai = run({}), strict = run({ aiGovernments: false }, true);
  assert.equal(nothing.npi, 0);
  assert.equal(nothing.vax, 0, 'no campaign without a government or player acting');
  assert.ok(strict.deaths < 0.3 * nothing.deaths, `strict ${strict.deaths} vs none ${nothing.deaths}`);
  assert.ok(ai.deaths < 0.85 * nothing.deaths, `AI ${ai.deaths} vs none ${nothing.deaths}`);
});

test('pandemic: same seed gives the same world, another seed another one; restore continues exactly', { skip }, () => {
  const run = (seed) => { const s = make(seed, { naturalHazards: true }); pandemic(s); s.stepDays(100); return s; };
  const a = run(7), b = run(7);
  assert.equal(a.hash(), b.hash());
  assert.notEqual(run(8).hash(), a.hash());
  const c = restore(a.serialize());
  assert.equal(c.hash(), a.hash());
  // other simulations run in between: nothing may leak through shared static data
  run(9);
  a.spawn('epidemic', { role: 'outbreak' }, {}); c.spawn('epidemic', { role: 'outbreak' }, {});
  a.stepDays(90); c.stepDays(90);
  assert.equal(c.hash(), a.hash());
});

test('pandemic: closed borders delay arrival', { skip }, () => {
  const arrival = (travel) => {
    const sim = make(5, { aiGovernments: false }), k = id('NZL');
    if (travel < 1) sim.exec('epi:setPolicy', { country: k, travel });
    sim.stepDays(10);
    pandemic(sim);
    let d = 0;
    while (sim.countries.epiCases[k] < 1000 && d < 400) { sim.stepDays(1); d++; }
    return d;
  };
  const open = arrival(1), shut = arrival(0);
  assert.ok(shut > open + 14, `${shut} vs ${open} days`);
});

test('policy: the AI leaves the player\'s country alone, commands are validated, compliance wears off', { skip }, () => {
  const k = id('HUN'), sim = make(6, { player: { kind: 'country', id: k } });
  pandemic(sim);
  for (const p of [{}, { country: 9999, npi: 1 }, { country: k }, { country: k, npi: 'x' }, { country: k, npi: NaN }, { country: k, priority: 'z' }]) assert.equal(sim.exec('epi:setPolicy', p).ok, false);
  sim.stepDays(150);
  assert.equal(sim.countries.npi[k], 0);
  assert.equal(sim.countries.travel[k], 1);
  assert.ok(sim.countries.npi[id('AUT')] > 0.05);
  const before = sim.query(POLICY, 'country', { country: k }).compliance;
  sim.command('epi:setPolicy', { country: k, npi: 0.7, travel: 0.4 });
  sim.stepDays(120);
  assert.ok(Math.abs(sim.countries.npi[k] - 0.7) < 1e-6 && Math.abs(sim.countries.travel[k] - 0.4) < 1e-6);
  assert.ok(sim.query(POLICY, 'country', { country: k }).compliance < before);
  assert.ok(sim.exec('epi:setPolicy', { country: k, auto: true }).ok);
  sim.stepDays(30);
  assert.equal(sim.countries.npi[k], 0);
});

test('queries: catalogue shape, bilingual labels, history', { skip }, () => {
  const sim = make(8);
  assert.ok(sim.query(CORE, 'pathogens').length >= 3);
  const commands = [CORE, POLICY, HEALTH].flatMap((m) => sim.query(m, 'commands'));
  assert.deepEqual(commands.map((c) => c.type).sort(), ['epi:fundVaccine', 'epi:setPolicy', 'health:surge']);
  for (const c of commands) for (const o of [c, ...Object.values(c.params)]) assert.ok(o.label.hu && o.label.en);
  pandemic(sim);
  sim.stepDays(130);
  const h = sim.query(CORE, 'history', { country: id('CHN') });
  assert.equal(h.cases.length, 120);
  assert.ok(h.cases.at(-1) > 0);
  const routes = sim.query(CORE, 'routes', { event: sim.events.ofType('epidemic')[0].id });
  assert.ok(routes.length > 5 && routes.every((r) => r.from !== r.to));
  assert.equal(sim.query(CORE, 'status')[0].role, 'pandemic');
});

test('performance: at most 0.25 ms per tick over a year with a pandemic', { skip }, () => {
  const sim = make(10, { naturalHazards: true });
  sim.stepDays(5);
  pandemic(sim);
  sim.profile = {};
  sim.stepDays(365);
  const ms = Object.values(sim.profile).reduce((a, b) => a + b, 0) / (365 * 24);
  console.log(`    ${ms.toFixed(4)} ms per tick`);
  assert.ok(ms < 0.25, `${ms} ms per tick`);
  assert.ok(JSON.stringify(sim.serialize().state.modules).length < 1.5e6, 'module state stays small');
});
