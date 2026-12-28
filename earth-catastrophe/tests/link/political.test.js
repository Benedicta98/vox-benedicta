// The Earth ↔ politics link on its own (no political simulator needed): feed, snapshot, joint run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../../sim/core/engine.js';
import { World } from '../../sim/world/world.js';
import { makeSyntheticWorldData } from '../../sim/world/synthetic.js';
import { SHOCK_KEYS, NEWS_TOPICS, ISSUES, parseDay } from '../../sim/foundation/index.js';
import { PoliticalFeed, EarthLink, applyFeed, politicalSnapshot, LINK_FORMAT, MIN_SHOCK, SHOCK_MODEL } from '../../sim/link/political.js';
import { gpsIdOf } from '../../sim/link/countries.js';
import { toyQuake } from '../core/helpers.js';

const GPS_IDS = ['JPN', 'HUN', 'DEU', 'USA', 'IDN', 'BRA', 'KEN'];
/** A synthetic world whose invented countries carry real political ids. */
function linkedWorld() {
  const w = new World(makeSyntheticWorldData());
  w.countries.forEach((c, i) => { c.gpsId = GPS_IDS[i]; w.byGps[GPS_IDS[i]] = i; });
  return w;
}
const mk = (world = linkedWorld(), seed = 'link') => Simulation.create({ world, modules: [toyQuake], seed, startDate: '2030-01-01T00:00:00Z', config: { naturalHazards: false } });
const createSimulation = (o) => Simulation.create(o);
const restoreSimulation = (save, o) => Simulation.restore(save, o);

/** The parts of a political World the link touches. */
function fakePolitics(day = parseDay('2030-01-01')) {
  const countries = {};
  for (const id of GPS_IDS) countries[id] = { id, eco: { trust: 0.5, infra: 0.6, human: 0.7, health: 0.55 }, stability: 0.7, demo: { pop: 50 }, shocks: [] };
  countries.KEN.eco = { trust: 0.2, infra: 0.25, human: 0.3, health: 0.2 }; countries.KEN.stability = 0.3;
  return { seed: 'joint-1', day, focus: 'HUN', countries, wars: [{ a: 'USA', b: 'BRA', since: day - 100, intensity: 0.6 }], global: { tension: 0.4, trade: 1, energy: 0 }, news: [] };
}
const host = {
  addShock: (w, key, v, hl, country, src) => w.countries[country].shocks.push({ key, v, hl, from: w.day, src }),
  news: (w, item) => { w.news.push(item); return item; },
};

test('link: country ids are translated to the political simulator', () => {
  assert.equal(gpsIdOf('HUN'), 'HUN');
  assert.equal(gpsIdOf('XKX'), 'KOS');
  assert.equal(gpsIdOf('SSD'), 'SDS');
  assert.equal(gpsIdOf('ATA'), null);
  for (const k of Object.keys(SHOCK_MODEL)) assert.ok(SHOCK_KEYS.includes(k));
});

test('link: a destructive day becomes shocks, deaths and news in the political vocabulary', () => {
  const sim = mk();
  const feed = new PoliticalFeed(sim);
  const city = sim.world.cities.reduce((best, c, i) => (c.pop > sim.world.cities[best].pop ? i : best), 0);
  const cc = sim.world.cities[city];
  const ev = sim.events.create('earthquake', { lat: cc.lat, lon: cc.lon, severity: 0.8, phase: 'forecast' });
  sim.events.setPhase(ev, 'onset');
  const hit = sim.impact.city(ev, 'shaking', city, 9.5);
  assert.ok(hit.deaths > 0 && hit.lossUsd > 0);
  sim.step(24);
  feed.sample();
  const f = feed.take();
  assert.equal(f.format, LINK_FORMAT);
  assert.equal(f.day, parseDay('2030-01-02'));
  const id = sim.world.countries[cc.country].gpsId;
  const mine = f.shocks.filter((s) => s.country === id);
  const key = (k) => mine.find((s) => s.key === k);
  assert.ok(key('supply') && key('supply').v < 0, 'destroyed capital is a negative supply shock');
  assert.ok(key('infra') && key('infra').v < 0);
  assert.ok(key('deficit') && key('deficit').v > 0, 'reconstruction widens the deficit');
  for (const s of f.shocks) {
    assert.ok(SHOCK_KEYS.includes(s.key) && Math.abs(s.v) >= MIN_SHOCK && s.hl > 0 && s.src === 'earth');
    assert.equal(s.country, id, 'only the struck country is shocked');
  }
  assert.deepEqual(f.deaths.map((d) => d.country), [id]);
  assert.ok(Math.abs(f.deaths[0].deaths - hit.deaths) <= 1);
  assert.equal(f.news.length, 1);
  const n = f.news[0];
  assert.ok(NEWS_TOPICS.includes(n.topic) && n.topic === 'disaster');
  assert.equal(n.country, id);
  assert.ok(n.w > 0.6 && n.tone < 0 && ISSUES.includes(n.data.issue));
  assert.match(n.title, /^Földrengés .+ (térségében|területén|partjainál)/);
  assert.deepEqual(f.decisions.map((d) => [d.country, d.kind]), [[id, 'disaster']]);

  // a quiet day afterwards hands over nothing new
  sim.step(24); feed.sample();
  const quiet = feed.take();
  assert.equal(quiet.shocks.filter((s) => s.key === 'supply').length, 0);
  assert.equal(quiet.news.length, 0);
  assert.equal(quiet.deaths.length, 0);

  // the end of a severe event is reported once, with the toll
  sim.events.end(ev); sim.step(24); feed.sample();
  const end = feed.take();
  assert.equal(end.news.length, 1);
  assert.equal(end.news[0].data.stage, 'end');
  assert.match(end.news[0].body, /halálos áldozatok száma/);
});

test('link: small effects are held back until they add up', () => {
  const sim = mk();
  const feed = new PoliticalFeed(sim);
  const c = 1;
  sim.countries.npi[c] = 0.5; // 0.5 × 0.0007 = 0.00035 demand per day
  let days = 0, got = null;
  while (!got && days < 10) { sim.step(24); feed.sample(); got = feed.take().shocks.find((s) => s.key === 'demand'); days++; }
  assert.equal(days, 3, 'the third day crosses the threshold');
  assert.ok(got.v < -MIN_SHOCK && got.country === GPS_IDS[c] && got.hl === 3);
});

test('link: the political snapshot reaches the modules through sim.politics()', () => {
  const sim = mk();
  const i = sim.world.byGps.KEN, j = sim.world.byGps.USA;
  const before = sim.politics(i);
  assert.equal(before.linked, false);
  assert.ok(before.governance >= 0 && before.governance <= 1);
  const snap = politicalSnapshot(fakePolitics());
  assert.equal(snap.countries.KEN.trust, 0.2);
  assert.equal(snap.countries.USA.war, 0.6);
  assert.equal(snap.countries.HUN.war, 0);
  sim.command('link:political', snap, { by: 'politics' });
  sim.step(1);
  const p = sim.politics(i);
  assert.deepEqual([p.linked, p.trust, p.stability, p.health], [true, 0.2, 0.3, 0.2]);
  assert.ok(Math.abs(p.governance - (0.4 * 0.2 + 0.3 * 0.25 + 0.3 * 0.3)) < 1e-9);
  assert.equal(sim.politics(j).war, 0.6);
  // it is part of the saved, hashed state
  const again = Simulation.restore(JSON.parse(JSON.stringify(sim.serialize())), { world: sim.world, modules: [toyQuake] });
  assert.equal(again.hash(), sim.hash());
  assert.equal(again.politics(i).trust, 0.2);
});

test('link: a joint run keeps the same day, uses the political seed and is reproducible', () => {
  const run = () => {
    const w = fakePolitics();
    const link = EarthLink.create({ w, world: linkedWorld(), modules: [toyQuake], config: { naturalHazards: false }, createSimulation, snapshotEvery: 5 });
    assert.equal(link.sim.state.seed, 'joint-1');
    const feeds = [];
    for (let d = 0; d < 12; d++) {
      w.day++;
      if (d === 3) {
        const sim = link.sim, city = 2, cc = sim.world.cities[city];
        const ev = sim.events.create('earthquake', { lat: cc.lat, lon: cc.lon, severity: 0.9, phase: 'forecast' });
        sim.events.setPhase(ev, 'onset');
        sim.impact.city(ev, 'shaking', city, 9.8);
      }
      const f = link.day(w, host);
      assert.equal(link.sim.day, w.day);
      feeds.push(f);
    }
    return { w, link, feeds };
  };
  const a = run(), b = run();
  assert.equal(a.link.sim.hash(), b.link.sim.hash());
  assert.deepEqual(a.feeds, b.feeds);
  const struck = Object.values(a.w.countries).filter((c) => c.shocks.length);
  assert.equal(struck.length, 1);
  assert.ok(struck[0].demo.pop < 50, 'deaths left the political population');
  assert.ok(a.w.news.some((n) => n.topic === 'disaster'));
  assert.ok(a.link.sim.state.commands.log.filter((c) => c.type === 'link:political').length >= 3, 'the political state is re-sent on schedule');
  assert.equal(a.link.sim.politics(a.link.sim.world.byGps.KEN).linked, true);

  // jumping several days at once merges the feeds
  a.w.day += 4;
  const merged = a.link.day(a.w, host);
  assert.equal(merged.day, a.w.day);

  // the Earth island of a joint save restores to the same state
  const island = JSON.parse(JSON.stringify(a.link.toIsland()));
  const back = EarthLink.fromIsland(island, { world: a.link.sim.world, modules: [toyQuake], restoreSimulation });
  assert.equal(back.sim.hash(), a.link.sim.hash());
  a.w.day++; const f1 = a.link.day(a.w); const w2 = { ...a.w }; const f2 = back.day(w2);
  assert.deepEqual(f2, f1);
});

test('link: applyFeed refuses foreign input and skips unknown countries', () => {
  const w = fakePolitics();
  assert.throws(() => applyFeed(w, { format: 'x' }, host));
  const r = applyFeed(w, { format: LINK_FORMAT, shocks: [{ country: 'ZZZ', key: 'supply', v: -0.01, hl: 6 }, { country: 'HUN', key: 'supply', v: -0.01, hl: 6 }], news: [], deaths: [{ country: 'ZZZ', deaths: 5 }], decisions: [] }, host);
  assert.deepEqual(r, { shocks: 1, news: 0, skipped: 1 });
});
