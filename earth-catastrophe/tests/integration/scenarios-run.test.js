// Every scenario of the pack, played with the real module set on the real world: nothing is
// skipped, every scripted event appears, the run stays numerically healthy and reproducible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultModules } from '../../sim/index.js';
import { TICKS_PER_DAY } from '../../sim/core/engine.js';
import { SCENARIOS, applyScenario, resolveVariant, validateScenario } from '../../sim/scenarios/index.js';
import { hasRealWorld, realWorld } from '../helpers.js';

const skip = hasRealWorld() ? false : 'the world data pack has not been built';

const allEvents = (sim) => [...sim.events.active, ...sim.events.archive].filter(Boolean);
function healthy(sim, tag) {
  for (const [name, col] of Object.entries(sim.countries)) {
    if (!(col instanceof Float32Array || col instanceof Float64Array)) continue;
    for (let i = 0; i < col.length; i++) assert.ok(Number.isFinite(col[i]), `${tag}: countries.${name}[${i}] is not finite`);
  }
  for (const [name, col] of Object.entries(sim.cities)) {
    if (!(col instanceof Float32Array || col instanceof Float64Array)) continue;
    for (let i = 0; i < col.length; i++) assert.ok(Number.isFinite(col[i]), `${tag}: cities.${name}[${i}] is not finite`);
  }
}

test('scenarios: every definition and variant validates against the real modules', { skip }, () => {
  const world = realWorld(), modules = defaultModules();
  const problems = [];
  for (const s of SCENARIOS) {
    problems.push(...validateScenario(s, { world, modules }));
    for (const v of s.variants || []) {
      const r = resolveVariant(s, v.id);
      problems.push(...validateScenario({ ...s, steps: r.steps, config: r.config }, { world, modules }).map((p) => `[${v.id}] ${p}`));
    }
  }
  assert.deepEqual(problems, []);
});

test('scenarios: each one plays through its script with the real module set', { skip }, () => {
  const world = realWorld();
  for (const def of SCENARIOS) {
    const sim = applyScenario(def, { world, modules: defaultModules() });
    assert.deepEqual(sim.scenario.skipped, [], `${def.id}: nothing may be skipped`);
    const steps = resolveVariant(def, null).steps;
    const last = steps.reduce((m, s) => Math.max(m, s.day), 0);
    const failed = [];
    let applied = 0;
    const off = sim.on('command:applied', ({ command, result }) => {
      if (command.by !== 'scenario') return;
      applied++;
      if (!result || result.ok === false) failed.push(`${command.type}${command.payload.eventType ? ' ' + command.payload.eventType : ''}: ${(result && result.error) || 'refused'}`);
    });
    sim.step(Math.ceil(last + 2) * TICKS_PER_DAY);
    off();
    assert.deepEqual(failed, [], `${def.id}: scripted commands must be accepted`);
    assert.equal(applied, steps.filter((x) => x.spawn || x.command || x.config).length, `${def.id}: every step ran`);
    healthy(sim, def.id);
    const events = allEvents(sim);
    for (const s of steps) {
      if (!s.spawn) continue;
      assert.ok(events.some((e) => e.type === s.spawn), `${def.id}: no "${s.spawn}" event after its scripted start`);
    }
    if (def.player) assert.ok(sim.config.player, `${def.id}: player role`);
  }
});

test('scenarios: a scripted run is reproducible, and variants change the outcome', { skip }, () => {
  const world = realWorld();
  const def = SCENARIOS.find((s) => s.id === 'hist-2005-katrina');
  const run = (variantId) => {
    const sim = applyScenario(def, { world, modules: defaultModules(), variantId });
    sim.step(8 * TICKS_PER_DAY);
    const storm = allEvents(sim).find((e) => e.type === 'tropical_cyclone');
    return { hash: sim.hash(), deaths: storm ? storm.impact.deaths : -1 };
  };
  const a = run(null), b = run(null), early = run('early-evacuation');
  assert.equal(a.hash, b.hash);
  assert.ok(a.deaths > 0, 'the storm causes casualties');
  assert.ok(early.deaths < a.deaths, `early evacuation saves lives (${Math.round(early.deaths)} vs ${Math.round(a.deaths)})`);
});
