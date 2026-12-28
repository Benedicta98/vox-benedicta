import test from 'node:test';
import assert from 'node:assert/strict';
import { NewsDesk, KINDS, LABEL } from '../../sim/news/index.js';
import { hasRealWorld } from '../helpers.js';
import { run, makeSim, bigPlan, textsOf, testWorld, cityId, EV } from './helpers.js';

const real = hasRealWorld();
const opt = { skip: real ? false : 'real world pack not built' };
let cached;
const shared = () => (cached ||= run({ ticks: 200 }));
const digits = (s) => s.replace(/[\u00a0\u202f ,]/g, '');

test('onset, escalation and end of an event become stories, newest last', opt, () => {
  const { desk } = shared();
  const q = desk.stories.filter((s) => s.facts.type === 'earthquake');
  assert.equal(q[0].kind, 'breaking');
  assert.ok(q.some((s) => s.kind === 'update' && s.facts.sub === 'toll'));
  assert.ok(desk.stories.some((s) => s.facts.type === 'tsunami' && s.facts.sub === 'ended'));
  assert.ok(desk.stories.some((s) => s.facts.sub === 'category'));
  for (let i = 1; i < desk.stories.length; i++) assert.ok(desk.stories[i].tick >= desk.stories[i - 1].tick);
  assert.equal(desk.latest(3).length, 3);
});

test('every programme kind is produced', opt, () => {
  const kinds = new Set(shared().desk.stories.map((s) => s.kind));
  for (const k of KINDS) assert.ok(kinds.has(k), `missing kind ${k}`);
});

test('stories hold facts, not sentences', opt, () => {
  for (const s of shared().desk.stories) {
    assert.ok(Number.isFinite(s.tick) && Number.isFinite(s.priority));
    assert.ok(!/ (közelében|near|dead|halott)/.test(JSON.stringify(s)));
  }
});

test('numbers equal the numbers of the simulation at that moment', opt, () => {
  const world = testWorld(), sim = makeSim({ world, plan: bigPlan(world) });
  const desk = new NewsDesk({ world, lang: 'hu' });
  desk.attach(sim);
  let checked = 0;
  for (let i = 0; i < 130; i++) {
    const n = desk.stories.length;
    sim.step(1); desk.update(sim);
    for (const s of desk.stories.slice(n)) {
      const ev = sim.events.get(s.eventId);
      if (!ev || s.facts.deaths === undefined || s.facts.chain || s.facts.state || s.facts.cityState) continue;
      assert.equal(s.facts.deaths, Math.round(Math.max(ev.impact.deaths, ev.type === 'epidemic' ? ev.params.totalDeaths : 0)), `${s.kind} ${s.facts.type}`);
      if (ev.type !== 'epidemic') assert.equal(s.facts.displaced, Math.round(ev.impact.displaced));
      const card = desk.render(s, 'en').cards.find((c) => c.label === 'Deaths');
      if (card) { assert.equal(Number(digits(card.value)), s.facts.deaths); checked++; }
    }
  }
  assert.ok(checked > 10);
});

test('early tolls are provisional and later stories state the revision', opt, () => {
  const { desk } = shared();
  const q = desk.stories.filter((s) => s.facts.type === 'earthquake');
  assert.match(desk.render(q[0], 'hu').body.join(' '), /első becslések|első jelentések|még változhat/i);
  const tolls = q.filter((s) => s.facts.sub === 'toll');
  assert.ok(tolls.length >= 2);
  const text = digits(desk.render(tolls[0], 'hu').body.join(' '));
  assert.ok(text.includes(String(q[0].facts.deaths)) && text.includes(String(tolls[0].facts.deaths)));
});

test('a thread follows the causal chain', opt, () => {
  const { desk, sim } = shared();
  const s = desk.stories.find((x) => x.facts.type === 'blackout');
  const quake = desk.stories.find((x) => x.facts.type === 'earthquake');
  assert.equal(s.rootId, quake.eventId);
  const rel = desk.thread(s);
  assert.ok(rel.length && rel.every((x) => x.tick <= s.tick && x !== s && x.rootId === s.rootId));
  assert.ok(rel.some((x) => x.facts.type === 'earthquake') && rel.some((x) => x.facts.type === 'tsunami'));
  assert.ok(!desk.thread(s.rootId).some((x) => x.facts.type === 'tropical_cyclone'));
  assert.match(desk.render(s, 'hu').body.join(' '), /földrengés/);
  assert.ok(sim.events.get(s.eventId).causeId === quake.eventId);
});

test('both languages render completely and carry the fictional label', opt, () => {
  const { desk } = shared();
  for (const lang of ['hu', 'en']) for (const s of desk.stories) {
    const r = desk.render(s, lang);
    assert.equal(r.label, LABEL[lang]);
    for (const k of ['kicker', 'headline', 'lead', 'lowerThird', 'programme']) assert.ok(typeof r[k] === 'string' && r[k].length > 2, `${s.kind}.${k}`);
    assert.ok(Array.isArray(r.body) && r.lines.length && r.cast.length);
    if (s.eventId >= 0) assert.ok(r.mapFocus && Number.isFinite(r.mapFocus.lat) && r.mapFocus.altitudeKm > 0);
    for (const t of textsOf(r)) assert.doesNotMatch(t, /undefined|NaN|null|\[object|Infinity|  /, t);
    for (const l of r.lines) assert.ok(r.cast.some((p) => p.id === l.speaker));
  }
  assert.equal(LABEL.hu, 'FIKTÍV SZIMULÁCIÓ');
  assert.equal(LABEL.en, 'FICTIONAL SIMULATION');
});

test('Hungarian: no case ending is glued to a name, no wrong article, no English number format', opt, () => {
  const { desk, world, sim } = shared();
  const used = new Set();
  for (const c of world.cities) used.add(c.nameHu || c.name);
  for (const c of world.countries) used.add(c.nameHu || c.name);
  const suf = /^-?(ban|ben|ba|be|ból|ből|on|en|ön|ra|re|ról|ről|nál|nél|hoz|hez|höz|tól|től|ig|nak|nek|val|vel|t|ot|et|at|öt|i|n)$/u;
  const names = [...used].filter((n) => n.length > 3);
  const texts = [...desk.stories.flatMap((s) => textsOf(desk.render(s, 'hu'))), ...desk.rundown(sim).flatMap((g) => (g.lines || []).map((l) => l.text)), ...desk.ticker('hu')];
  for (const t of new Set(texts)) {
    for (const w of t.split(/[^\p{L}\p{M}-]+/u)) {
      if (!/^\p{Lu}/u.test(w)) continue;
      for (const n of names) if (w.length > n.length && w.startsWith(n) && suf.test(w.slice(n.length)) && !used.has(w)) assert.fail(`"${w}" in: ${t}`);
    }
    assert.doesNotMatch(t, /(^|[\s(])a [aáeéiíoóöőuúüű]/iu, t);
    assert.doesNotMatch(t, /(^|[\s(])az [bcdfghjklmnpqrstvwxz]/iu, t);
    assert.doesNotMatch(t, /\d,\d{3}\b(?! )/, t);
  }
});

test('wording varies between stories of the same kind', opt, () => {
  const { desk } = shared();
  const heads = desk.stories.filter((s) => s.facts.sub === 'toll' || s.kind === 'press_conference').map((s) => desk.render(s, 'hu').headline);
  assert.ok(new Set(heads).size >= heads.length * 0.6);
});

test('same simulation, same news — whatever the frame size', opt, () => {
  const a = shared().desk, b = run({ ticks: 200 }).desk;
  assert.deepEqual(b.stories, a.stories);
  assert.deepEqual(b.stories.map((s) => b.render(s, 'hu')), a.stories.map((s) => a.render(s, 'hu')));
  const c = run({ ticks: 198, step: 6 }).desk;
  const signal = (d) => d.stories.filter((s) => s.tick <= 198 && (s.kind === 'breaking' || s.facts.sub === 'log' || s.facts.sub === 'ended')).map((s) => `${s.facts.type}/${s.facts.sub || ''}/${s.tick}`).sort();
  assert.deepEqual(signal(c), signal(a));
});

test('attaching again (seek, reload) does not repeat stories', opt, () => {
  const world = testWorld(), sim = makeSim({ world, plan: bigPlan(world) }), desk = new NewsDesk({ world, lang: 'hu' });
  desk.attach(sim);
  for (let i = 0; i < 60; i++) { sim.step(1); desk.update(sim); }
  const before = desk.stories.map((s) => s.key);
  desk.attach(sim); desk.update(sim); desk.update(sim);
  assert.deepEqual(desk.stories.map((s) => s.key), before);
  assert.equal(new Set(before).size, before.length);
});

test('serialize / restore round trip through JSON', opt, () => {
  const { desk, world, sim } = shared();
  const other = new NewsDesk({ world, lang: 'en' });
  other.restore(JSON.parse(JSON.stringify(desk.serialize())));
  other.attach(sim);
  assert.deepEqual(other.stories, desk.stories);
  const s = desk.stories[4];
  assert.deepEqual(other.render(s, 'hu'), desk.render(s, 'hu'));
  other.reset();
  assert.equal(other.stories.length, 0);
});

test('press conferences state only measures that are really in force', opt, () => {
  const world = testWorld(), A = cityId(world, 'Manila'), k = world.cityCountry[A];
  const plan = bigPlan(world), six = plan[6];
  plan[6] = (sim, r) => { six(sim, r); sim.countries.npi[k] = 0.35; };
  const { desk } = run({ plan, ticks: 40 });
  const p = desk.stories.find((s) => s.kind === 'press_conference' && s.facts.state.country === k);
  assert.ok(p);
  assert.match(desk.render(p, 'hu').body.join(' '), /35 százalék/);
  assert.doesNotMatch(desk.render(p, 'hu').body.join(' '), /kitelepít/i);
});

test('an event created and ended while nobody updates is not lost, and the desk is cheap', opt, () => {
  const { desk, sim } = shared();
  const t0 = performance.now();
  for (let i = 0; i < 2000; i++) desk.update(sim);
  assert.ok(performance.now() - t0 < 200, 'idle updates must cost next to nothing');
  assert.ok(EV(sim, sim.state.modules['test.script'].refs, 'tsunami').phase === 'ended');
});
