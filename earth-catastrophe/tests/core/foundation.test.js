// The kernel shared with the Global Political Simulator: same generator, same maths, same calendar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Simulation } from '../../sim/core/engine.js';
import { RngStream, seedStreamState, streamKey } from '../../sim/core/rng.js';
import * as D from '../../sim/core/dmath.js';
import { Rng, seedState, parseDay, iso, stateHash, SHOCK_KEYS, NEWS_TOPICS, CHANNEL, GPS_COUNTRY } from '../../sim/foundation/index.js';
import { syntheticWorld } from './helpers.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

test('foundation: an Earth stream is the political simulator stream "earth:<name>" of the same seed', () => {
  const mine = new RngStream(seedStreamState('vilag-7', 'geology.earthquake'));
  const theirs = new Rng(seedState('vilag-7/earth:geology.earthquake')); // rngOf(w, 'earth:geology.earthquake')
  for (let i = 0; i < 50; i++) assert.equal(mine.next(), theirs.f());
  assert.equal(new RngStream(seedStreamState(7, 'x')).next(), new Rng(seedState('7/earth:x')).f(), 'numeric seeds are written in decimal');
  assert.equal(streamKey('x'), 'earth:x');
});

test('foundation: both method families work on a stream', () => {
  const r = new RngStream(seedStreamState('m', 's'));
  for (let i = 0; i < 200; i++) {
    const a = r.int(6); assert.ok(a >= 0 && a < 6 && Number.isInteger(a));
    const b = r.int(2, 9); assert.ok(b >= 2 && b <= 9 && Number.isInteger(b));
    const k = r.weighted([0, 3, 1]); assert.ok(k === 1 || k === 2);
    assert.ok(['b', 'c'].includes(r.weighted(['a', 'b', 'c'], (x) => (x === 'a' ? 0 : 1))));
    assert.ok(r.poisson(3) >= 0 && r.exp(2) >= 0);
    const p = r.powerLaw(1, 100, 1.2); assert.ok(p >= 1 && p <= 100.0001);
  }
  let s = 0, s2 = 0; const n = 20000;
  for (let i = 0; i < n; i++) { const x = r.normal(5, 2); s += x; s2 += x * x; }
  const mean = s / n, sd = Math.sqrt(s2 / n - mean * mean);
  assert.ok(Math.abs(mean - 5) < 0.06 && Math.abs(sd - 2) < 0.06, `normal(5,2) gave mean ${mean}, sd ${sd}`);
});

test('foundation: the simulation stores its streams as plain arrays under earth:<name> and counts days like the political simulator', () => {
  const sim = Simulation.create({ world: syntheticWorld(), seed: 'abc', startDate: '2031-03-05T00:00:00Z' });
  sim.rng('demo').next();
  assert.deepEqual(Object.keys(sim.state.rng), ['earth:demo']);
  assert.ok(Array.isArray(sim.state.rng['earth:demo']) && sim.state.rng['earth:demo'].length === 4);
  assert.equal(sim.state.seed, 'abc');
  assert.equal(sim.day, parseDay('2031-03-05'));
  sim.step(49);
  assert.equal(sim.day, parseDay('2031-03-07'));
  assert.equal(iso(sim.day), '2031-03-07');
  assert.ok(Math.abs(sim.elapsedDays - 49 / 24) < 1e-12);
});

test('dmath: trigonometry and logarithms agree with the platform to 1e-12', () => {
  const close = (a, b, what, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
  for (let i = -2000; i <= 2000; i++) {
    const x = i * 0.0137;
    close(D.dsin(x), Math.sin(x), `sin(${x})`);
    close(D.dcos(x), Math.cos(x), `cos(${x})`);
    close(D.datan(x), Math.atan(x), `atan(${x})`);
    close(D.dexp(x / 3), Math.exp(x / 3), `exp(${x / 3})`);
  }
  for (let i = -100; i <= 100; i++) {
    const x = i / 100;
    close(D.dasin(x), Math.asin(x), `asin(${x})`, 1e-9);
    close(D.dacos(x), Math.acos(x), `acos(${x})`, 1e-9);
    for (let j = -5; j <= 5; j++) close(D.datan2(x, j / 5), Math.atan2(x, j / 5), `atan2(${x},${j / 5})`);
  }
  for (const x of [1e-9, 0.003, 0.5, 1, 2, 10, 12345.678, 9e15]) {
    close(D.dlog(x), Math.log(x), `log(${x})`);
    close(D.dlog10(x), Math.log10(x), `log10(${x})`);
    close(D.dcbrt(x), Math.cbrt(x), `cbrt(${x})`);
    close(D.dpow(x, 0.37), Math.pow(x, 0.37), `pow(${x})`);
  }
  close(D.dsin(1e5 + 0.5), Math.sin(1e5 + 0.5), 'sin of a large angle', 1e-10);
  assert.equal(D.dcbrt(-8) < 0, true);
  assert.equal(D.dhypot(3, 4), 5);
});

test('foundation: the shared vocabulary is present', () => {
  for (const k of ['supply', 'demand', 'health', 'infra', 'trust', 'confidence']) assert.ok(SHOCK_KEYS.includes(k), k);
  assert.ok(NEWS_TOPICS.includes('disaster'));
  assert.equal(CHANNEL, 'Meridián');
  assert.equal(GPS_COUNTRY.get('HUN').hu, 'Magyarország');
  assert.equal(stateHash({ b: 1, a: [1, 2] }), stateHash({ a: [1, 2], b: 1 }));
});

test('foundation: sim/foundation matches the political simulator it was generated from', async (t) => {
  const { locateSource, generate, diffAgainstDisk } = await import('../../tools/sync-foundation.js');
  const src = locateSource();
  if (!src) return t.skip('the political simulator is not reachable from this checkout');
  assert.deepEqual(diffAgainstDisk(generate(src)), [], `sim/foundation is out of date against ${src.where}; run: node tools/sync-foundation.js`);
});

// ---- determinism lint -----------------------------------------------------------------------

const BANNED = /\bMath\.(exp|expm1|log|log1p|log2|log10|pow|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|cbrt|hypot|random)\b|\*\*/g;

function jsFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'foundation') jsFiles(p, out); } else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}
/** Removes comments, string and template literals and regex-free of code structure; good enough for the lint. */
function codeOnly(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, "''")
    .replace(/`(?:\\.|[^`\\])*`/g, '``');
}

test('lint: simulation code uses only deterministic maths (no Math.exp/log/pow/sin…, no **, no Math.random)', () => {
  const bad = [];
  for (const file of jsFiles(join(ROOT, 'sim'))) {
    const code = codeOnly(readFileSync(file, 'utf8'));
    const hits = code.match(BANNED);
    if (hits) bad.push(`${relative(ROOT, file)}: ${[...new Set(hits)].join(', ')}`);
  }
  assert.deepEqual(bad, [], 'use sim/core/dmath.js (dexp, dlog, dpow, dsin, dcos, datan2 …) instead:\n' + bad.join('\n'));
});
