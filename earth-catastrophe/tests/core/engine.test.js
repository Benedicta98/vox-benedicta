import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../../sim/core/engine.js';
import { Timeline } from '../../sim/core/timeline.js';
import { syntheticWorld, toyQuake } from './helpers.js';

const mk = (seed = 7, config = {}) => Simulation.create({ world: syntheticWorld(), modules: [toyQuake], seed, config });

test('engine: clock advances one hour per tick', () => {
  const sim = Simulation.create({ world: syntheticWorld(), modules: [], startDate: '2031-03-01T00:00:00Z' });
  sim.step(49);
  assert.equal(sim.tick, 49);
  assert.equal(sim.date.toISOString(), '2031-03-03T01:00:00.000Z');
  assert.equal(sim.hour, 1);
  assert.ok(Math.abs(sim.dayOfYear - (59 + 2 + 1 / 24)) < 1e-9);
});

test('engine: same seed → identical state; different seed → different state', () => {
  const a = mk(11), b = mk(11), c = mk(12);
  a.step(24 * 60); b.step(24 * 60); c.step(24 * 60);
  assert.equal(a.hash(), b.hash());
  assert.notEqual(a.hash(), c.hash());
  assert.ok(a.query('geology.earthquake', 'count') > 5, 'toy module produced events');
});

test('engine: stepping in pieces equals stepping at once', () => {
  const a = mk(3), b = mk(3);
  a.step(500);
  for (let i = 0; i < 50; i++) b.step(10);
  assert.equal(a.hash(), b.hash());
});

test('engine: save → JSON → restore continues identically', () => {
  const a = mk(5), b = mk(5);
  a.step(700);
  const json = JSON.stringify(a.serialize({ label: 'mid' }));
  const restored = Simulation.restore(JSON.parse(json), { world: syntheticWorld(), modules: [toyQuake] });
  assert.equal(restored.hash(), a.hash());
  restored.step(900); b.step(1600);
  assert.equal(restored.hash(), b.hash());
  assert.equal(JSON.parse(json).meta.label, 'mid');
});

test('engine: restore rejects foreign and future saves', () => {
  const a = mk(5);
  const save = a.serialize();
  assert.throws(() => Simulation.restore({ ...save, format: 'nope' }, { world: syntheticWorld(), modules: [toyQuake] }));
  assert.throws(() => Simulation.restore({ ...save, version: 999 }, { world: syntheticWorld(), modules: [toyQuake] }));
  const other = JSON.parse(JSON.stringify(save));
  other.state.world = 'deadbeef';
  assert.throws(() => Simulation.restore(other, { world: syntheticWorld(), modules: [toyQuake] }));
});

test('engine: commands apply at their tick, are logged, and reproduce', () => {
  const run = () => {
    const sim = mk(9, { naturalHazards: false });
    sim.command('toy:ping', { n: 2 }, { atTick: 5 });
    sim.command('spawn', { eventType: 'earthquake', lat: 30, lon: -5, params: { magnitude: 8 } }, { atTick: 10 });
    return sim;
  };
  const sim = run();
  sim.step(4);
  assert.equal(sim.mod('geology.earthquake').pings, 0);
  sim.step(1);
  assert.equal(sim.mod('geology.earthquake').pings, 2);
  sim.step(5);
  assert.equal(sim.events.active.length, 1);
  assert.equal(sim.events.active[0].params.magnitude, 8);
  assert.equal(sim.state.commands.log.length, 2);
  assert.ok(sim.countries.deaths.reduce((a, b) => a + b, 0) > 0);
  const again = run();
  again.step(10);
  assert.equal(again.hash(), sim.hash());
  assert.deepEqual(sim.exec('nope'), { ok: false, error: 'unknown_command' });
});

test('engine: catalogue clamps spawn parameters; unknown owners return null', () => {
  const sim = mk(1, { naturalHazards: false });
  const ev = sim.spawn('earthquake', { magnitude: 42 }, { lat: 30, lon: -5 });
  assert.equal(ev.params.magnitude, 9.6);
  assert.equal(sim.spawn('tsunami', {}, { lat: 0, lon: 0 }), null);
  assert.throws(() => Simulation.create({ world: syntheticWorld(), modules: [{ id: 'x', eventTypes: ['earthquake'] }] }));
});

test('engine: signals reach module subscribers and outside listeners', () => {
  const seenByModule = [];
  const watcher = { id: 'test.watcher', signals: { 'event:created': (sim, st, p) => seenByModule.push(p.event.id) } };
  const sim = Simulation.create({ world: syntheticWorld(), modules: [toyQuake, watcher], seed: 2, config: { naturalHazards: false } });
  const outside = [];
  sim.on('event:created', (p) => outside.push(p.event.type));
  const phases = [];
  sim.on('event:phase', (p) => phases.push(p.to));
  sim.command('spawn', { eventType: 'earthquake', lat: 30, lon: 25, params: { magnitude: 7 } });
  sim.step(5);
  assert.deepEqual(seenByModule, [1]);
  assert.deepEqual(outside, ['earthquake']);
  assert.deepEqual(phases, ['recovery']);
});

test('events: causal chains, life cycle and archive', () => {
  const sim = mk(1, { naturalHazards: false });
  const main = sim.spawn('earthquake', { magnitude: 8 }, { lat: -10, lon: -5 });
  const after = sim.spawn('earthquake', { magnitude: 6, aftershockOf: main.id }, { lat: -10.2, lon: -5.1, cause: main });
  assert.equal(after.causeId, main.id);
  assert.equal(after.rootId, main.id);
  assert.deepEqual(main.children, [after.id]);
  assert.deepEqual(sim.events.chain(after).map((e) => e.id), [main.id, after.id]);
  assert.equal(main.country, 2);
  sim.events.log(main, 'note', { v: 1 });
  sim.events.end(after);
  assert.equal(after.phase, 'ended');
  assert.equal(sim.events.active.length, 1);
  assert.equal(sim.events.get(after.id), after);
  assert.ok(Array.isArray(after.topCities));
  assert.equal(after.hits, undefined);
  assert.equal(sim.state.events.stats.earthquake.count, 2);
  // recovery ends on its own once the maximum recovery time has passed
  sim.step(24 * 1501 + 5);
  assert.equal(sim.events.active.length, 0);
});

test('metrics: daily global and weekly country series, module metrics included', () => {
  const sim = mk(4);
  sim.step(24 * 30);
  const pop = sim.metrics.series('population');
  assert.equal(pop.values.length, 31);
  assert.ok(pop.values[0] > 7e8);
  assert.ok(sim.metrics.series('toy.quakes').values.at(-1) >= 1);
  assert.equal(sim.metrics.countrySeries('deaths', 0).values.length, 5);
  assert.equal(sim.metrics.countrySnapshot('power', 24 * 14).length, 7);
  assert.equal(sim.metrics.series('nope'), null);
});

test('timeline: seeking back and forward reproduces the same history', () => {
  const sim = mk(21);
  const tl = new Timeline({ sim, keyframeDays: 5 });
  tl.advance(24 * 12);
  tl.command('toy:ping', { n: 3 });
  tl.advance(24 * 10);
  const headHash = tl.sim.hash(), head = tl.sim.tick;
  tl.seek(24 * 7 + 3);
  assert.equal(tl.sim.tick, 24 * 7 + 3);
  tl.seek(head);
  assert.equal(tl.sim.hash(), headHash);
  assert.equal(tl.sim.mod('geology.earthquake').pings, 3);
});

test('timeline: a fork diverges from its parent and runs can be compared', () => {
  const sim = mk(33, { naturalHazards: false });
  const tl = new Timeline({ sim, keyframeDays: 5 });
  tl.advance(24 * 10);
  const main = tl.current;
  tl.advance(24 * 10);
  tl.seek(24 * 10);
  // a command issued in the past forks automatically
  tl.command('spawn', { eventType: 'earthquake', lat: -10, lon: -5, params: { magnitude: 8.5 } });
  assert.notEqual(tl.current.id, main.id);
  assert.equal(tl.current.parentId, main.id);
  tl.advance(24 * 10);
  const cmp = tl.compare(['deaths']);
  assert.equal(cmp[0].branches.length, 2);
  const [a, b] = cmp[0].branches;
  assert.equal(a.final, 0);
  assert.ok(b.final > 1000, `fork deaths ${b.final}`);
  // round trip
  const restored = Timeline.restore(JSON.parse(JSON.stringify(tl.serialize())), { world: syntheticWorld(), modules: [toyQuake] });
  assert.equal(restored.branches.length, 2);
  assert.equal(restored.sim.hash(), tl.sim.hash());
  tl.switchTo(main.id);
  assert.equal(tl.sim.mod('geology.earthquake').count, 0);
});
