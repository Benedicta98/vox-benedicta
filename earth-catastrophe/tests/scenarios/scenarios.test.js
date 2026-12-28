// Scenario pack: every definition is playable on the real world, and applying one only queues logged commands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_TYPES } from '../../sim/core/event-types.js';
import { TICKS_PER_DAY } from '../../sim/core/engine.js';
import { SCENARIOS, SCENARIO_KINDS, applyScenario, validateScenario, resolveVariant, resolvePlayer, pickPathogen, findCity, scenarioById } from '../../sim/scenarios/index.js';
import { hasRealWorld, realWorld } from '../helpers.js';
import { toyQuake } from '../core/helpers.js';

const skip = hasRealWorld() ? false : 'the world data pack has not been built';
/** Stand-ins for every module of the catalogue, so the data can be checked before the modules exist. */
const allOwners = () => {
  const mods = [...new Set(Object.values(EVENT_TYPES).map((e) => e.module))].map((id) => ({ id, commands: {} }));
  mods.push({ id: 'test.commands', commands: { 'crisis:warn': 1, 'crisis:evacuate': 1, 'health:surge': 1, 'epi:setPolicy': 1 } });
  return mods;
};

test('scenarios: the pack covers every game mode and has unique, bilingual entries', () => {
  const ids = new Set();
  for (const s of SCENARIOS) {
    assert.ok(!ids.has(s.id), `duplicate id ${s.id}`); ids.add(s.id);
    assert.ok(SCENARIO_KINDS.some((k) => k.id === s.kind), `${s.id}: unknown kind ${s.kind}`);
    for (const f of ['title', 'summary']) assert.ok(s[f] && s[f].hu && s[f].en, `${s.id}: ${f} needs hu and en`);
    assert.ok(s.disclaimer && s.disclaimer.hu, `${s.id}: needs the fictional-simulation disclaimer`);
    if (s.kind === 'historical') {
      assert.ok(s.facts && s.facts.length >= 3, `${s.id}: documented facts`);
      assert.ok(s.sources && s.sources.length >= 1, `${s.id}: sources`);
      assert.ok(s.year > 1800, `${s.id}: reference year`);
    }
    for (const v of s.variants || []) assert.ok(v.id && v.title.hu && v.title.en, `${s.id}: variant needs id and title`);
  }
  for (const k of SCENARIO_KINDS) assert.ok(SCENARIOS.some((s) => s.kind === k.id), `no scenario of kind ${k.id}`);
  assert.ok(SCENARIOS.filter((s) => s.kind === 'historical').length >= 8);
  assert.equal(scenarioById('hist-2011-tohoku').kind, 'historical');
});

test('scenarios: every step refers to real event types, parameters, cities and countries', { skip }, () => {
  const world = realWorld(), modules = allOwners();
  const problems = SCENARIOS.flatMap((s) => validateScenario(s, { world, modules }));
  assert.deepEqual(problems, []);
  assert.equal(world.cities[findCity(world, 'new orleans')].name, 'New Orleans');
  assert.ok(findCity(world, 'Nincs Ilyen Város') < 0);
});

test('scenarios: applying one queues scenario commands at the right ticks and sets the player', { skip }, () => {
  const world = realWorld();
  const def = scenarioById('crisis-manila');
  const sim = applyScenario(def, { world, modules: [toyQuake] });
  assert.equal(sim.state.seed, String(def.seed));
  assert.equal(sim.date.toISOString(), '2030-10-20T00:00:00.000Z');
  assert.equal(sim.config.mode, 'crisis');
  assert.deepEqual(sim.config.player, resolvePlayer(world, def.player));
  assert.equal(world.cities[sim.config.player.id].name, 'Manila');
  const pending = sim.state.commands.pending;
  assert.ok(pending.every((c) => c.by === 'scenario'));
  // the cyclone needs a module that is not loaded here → skipped and reported; the earthquake is queued
  assert.deepEqual(sim.scenario.skipped.map((x) => x.spawn), ['tropical_cyclone']);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].tick, Math.round(10.4 * TICKS_PER_DAY));
  assert.equal(pending[0].payload.eventType, 'earthquake');
  sim.step(pending[0].tick + 1);
  const scripted = [...sim.events.active, ...sim.events.archive].filter((e) => e && e.type === 'earthquake' && Math.abs(e.lat - 14.62) < 1e-6 && Math.abs(e.lon - 121.08) < 1e-6);
  assert.equal(scripted.length, 1);
  // overrides
  const other = applyScenario(def, { world, modules: [toyQuake], seed: 'sajat', config: { hazardRate: 0 } });
  assert.equal(other.state.seed, 'sajat');
  assert.equal(other.config.hazardRate, 0);
  assert.equal(other.config.mode, 'crisis');
});

test('scenarios: variants replace or extend the steps; pathogen selectors pick a fictional profile', () => {
  const k = resolveVariant(scenarioById('hist-2005-katrina'), 'early-evacuation');
  assert.equal(k.variant.id, 'early-evacuation');
  assert.ok(k.steps.some((s) => s.command === 'crisis:evacuate') && k.steps.some((s) => s.spawn === 'tropical_cyclone'));
  assert.equal(resolveVariant(scenarioById('hist-2005-katrina'), 'nincs').variant, null);
  const list = [{ id: 'a', agent: 'virus', role: 'seasonal' }, { id: 'b', agent: 'bacterium', role: 'waterborne' }, { id: 'c', agent: 'virus', role: 'pandemic' }];
  assert.equal(pickPathogen(list, { agent: 'virus', role: 'pandemic' }), 'c');
  assert.equal(pickPathogen(list, { role: 'waterborne' }), 'b');
  assert.equal(pickPathogen(list, { id: 'a' }), 'a');
  assert.equal(pickPathogen(list, { role: 'severe-pandemic', agent: 'virus' }), 'a', 'falls back to the agent type');
  assert.equal(pickPathogen(null, { role: 'pandemic' }), null);
});
