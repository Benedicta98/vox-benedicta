// Compartment kernel, profiles and mobility network on their own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompartments, countryTotal, stepDay, reconcile, finalSize } from '../../sim/modules/epidemic/seir.js';
import { PATHOGENS, selectPathogen, pathogen, describePathogen } from '../../sim/modules/epidemic/pathogens.js';
import { buildMobility } from '../../sim/modules/epidemic/mobility.js';
import { gammaMean1 } from '../../sim/modules/epidemic/shared.js';
import { RngStream, seedStreamState } from '../../sim/core/rng.js';
import { syntheticWorld } from '../helpers.js';

const rng = (s = 'k') => new RngStream(seedStreamState('kernel', s));

function closed(N, r0, days, over = {}) {
  const a = createCompartments(1);
  a.S[0] = N * 0.8 - 1000; a.S[1] = N * 0.2; a.I[0] = 1000;
  const p = { pE: 1 / 3, pI: 1 / 5, pH: 1 / 8, wane: 0, vwane: 0, resuscept: 0.7, resevere: 0.3, burst: 9, hosp: [0.02, 0.1], ...over };
  const one = (v) => new Float64Array([v]);
  const c = {
    pop: one(N), beta: one(r0 / 5), reach: null, ext: one(0), fate0: one(0.1), fate1: one(0.2), sev: new Float64Array([1, 1]), rng: rng(),
    newC: one(0), newD: one(0), inf: one(0), exp: one(0), hosp: one(0), loc: one(0),
  };
  let cases = 1000, deaths = 0, worst = 0;
  const daily = [];
  for (let d = 0; d < days; d++) {
    stepDay(a, p, c);
    cases += c.newC[0]; deaths += c.newD[0]; daily.push(c.newC[0]);
    c.pop[0] -= c.newD[0];
    worst = Math.max(worst, Math.abs(countryTotal(a, 0) + deaths - N) / N);
    for (const k of Object.keys(a)) for (const v of a[k]) assert.ok(v >= 0 && Number.isFinite(v), `${k}=${v}`);
  }
  return { cases, deaths, worst, daily };
}

test('kernel: people are conserved and the final size matches theory', () => {
  const r = closed(1e8, 2, 500);
  assert.ok(r.worst < 1e-9, `lost share ${r.worst}`);
  assert.ok(Math.abs(r.cases / 1e8 - finalSize(2)) < 0.02, `attack rate ${r.cases / 1e8} vs ${finalSize(2)}`);
  assert.ok(r.deaths > 0);
});

test('kernel: no large epidemic below the threshold, small numbers can die out', () => {
  assert.ok(closed(1e8, 0.8, 300).cases < 1e4);
  assert.equal(closed(1e8, 0.8, 400).daily.at(-1), 0);
});

test('kernel: waning protection brings later waves', () => {
  const { daily } = closed(1e8, 2.5, 1200, { wane: 1 / 300 });
  const trough = Math.min(...daily.slice(100, 400));
  assert.ok(Math.max(...daily.slice(200)) > 3 * trough, 'a second rise after the first trough');
});

test('kernel: reconcile follows a population change', () => {
  const a = createCompartments(2);
  a.S[0] = 60; a.R[1] = 40; a.I[2] = 5;
  reconcile(a, new Float64Array([50, 10]), new Float64Array([0.2, 0.2]));
  assert.ok(Math.abs(countryTotal(a, 0) - 50) < 1e-9 && Math.abs(countryTotal(a, 1) - 10) < 1e-9);
});

test('random clustering factor has mean 1', () => {
  const r = rng('g');
  for (const shape of [0.4, 1, 3]) {
    let s = 0;
    for (let i = 0; i < 40000; i++) s += gammaMean1(r, shape);
    assert.ok(Math.abs(s / 40000 - 1) < 0.04, `shape ${shape}: ${s / 40000}`);
  }
});

test('profiles: required roles, both agents, bilingual names, sane parameters', () => {
  for (const role of ['seasonal', 'outbreak', 'pandemic', 'severe-pandemic', 'waterborne']) assert.ok(selectPathogen({ role }), role);
  assert.equal(selectPathogen({ agent: 'bacterium', role: 'waterborne' }).id, 'silt');
  assert.equal(selectPathogen({ agent: 'bacterium', role: 'pandemic' }), null);
  assert.equal(pathogen('constructor'), null);
  for (const p of PATHOGENS) {
    const d = describePathogen(p);
    assert.ok(['virus', 'bacterium'].includes(d.agent) && d.name.hu && d.name.en && d.describe.hu && d.describe.en);
    assert.ok(p.ifr < p.hospRate && p.hospRate <= 1 && p.r0 > 1);
  }
});

test('mobility: travel is balanced, symmetric and follows traffic', () => {
  const net = buildMobility(syntheticWorld()), n = net.n;
  for (let j = 0; j < n; j++) {
    assert.equal(net.air[j * n + j], 0);
    for (let k = 0; k < n; k++) assert.ok(Math.abs(net.air[j * n + k] - net.air[k * n + j]) <= 1e-3 * (1 + net.air[j * n + k]));
  }
  assert.ok(net.from.length > 0 && net.flow.every((f) => f > 0));
});
