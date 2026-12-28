import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, NewsDesk } from '../../sim/news/index.js';
import { speakable, huWords } from '../../sim/news/speech.js';
import { hasRealWorld } from '../helpers.js';
import { run, makeSim, testWorld } from './helpers.js';

const opt = { skip: hasRealWorld() ? false : 'real world pack not built' };
let cached;
const shared = () => (cached ||= run({ ticks: 200 }));

test('rundown: ordered, playable segments with cast, cards, map and ticker', opt, () => {
  const { desk, sim } = shared();
  for (const lang of ['hu', 'en']) {
    const list = desk.rundown(sim, { lang });
    assert.ok(list.length >= 5);
    assert.equal(list.at(-1).type, 'ticker');
    assert.ok(list.at(-1).items.length > 2);
    assert.ok(list.some((s) => s.type === 'cards' && s.cards.length >= 4));
    assert.ok(list.some((s) => s.story));
    assert.ok(list.some((s) => s.mapFocus));
    for (const s of list) {
      assert.match(s.label, /FIKTÍV SZIMULÁCIÓ|FICTIONAL SIMULATION/);
      if (s.type === 'ticker') continue;
      assert.ok(s.headline && s.durationSec > 0 && s.lines.length);
      for (const l of s.lines) assert.ok(l.text && l.say && s.cast.some((p) => p.id === l.speaker));
    }
  }
});

test('fresh breaking news leads the programme', opt, () => {
  const { desk, sim } = run({ ticks: 4 });
  const first = desk.rundown(sim)[0];
  assert.equal(first.kind, 'breaking');
  assert.equal(first.live, true);
});

test('a quiet planet still has a truthful programme', opt, () => {
  const world = testWorld(), sim = makeSim({ world }), desk = new NewsDesk({ world, lang: 'hu' });
  desk.attach(sim); sim.step(2); desk.update(sim);
  const list = desk.rundown(sim);
  assert.match(list[0].lines[0].text, /nincs jelentős esemény/);
  assert.equal(desk.studioShow(sim, 'breaking'), null);
});

const GENRES = ['news', 'breaking', 'election', 'debate', 'interview', 'press', 'analysis', 'speech', 'economy', 'world', 'review'];
const SETS = ['news', 'debate', 'interview', 'press', 'square', 'hq', 'parliament'];
const SCREENS = ['title', 'cards', 'bars', 'map', 'quote', 'line'];

function validate(p) {
  assert.equal(p.format, 'gps-studio'); assert.equal(p.version, 1); assert.equal(p.kind, 'program');
  assert.ok(GENRES.includes(p.genre)); assert.ok(SETS.includes(p.set));
  assert.equal(p.source.status, 'simulated'); assert.equal(p.source.permanent, true); assert.equal(p.source.names, 'fictional');
  assert.match(p.source.label, /FIKTÍV SZIMULÁCIÓ|FICTIONAL SIMULATION/);
  assert.match(p.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Array.isArray(p.parties) && Array.isArray(p.ticker) && p.title && p.channel);
  assert.ok(p.cast.length && p.cues.length);
  for (const c of p.cast) { assert.ok(c.name && c.role && ['f', 'm'].includes(c.sex) && typeof c.host === 'boolean' && c.partyId === ''); assert.ok(c.voice.id && c.voice.pitch > 60 && c.voice.pitch < 300 && c.voice.rate > 0.8 && c.voice.rate < 1.2); }
  let end = 0, cam = '';
  for (const c of p.cues) {
    assert.ok(c.t >= end - 0.011, 'cues do not overlap'); assert.ok(c.dur >= 2.4); end = c.t + c.dur;
    assert.ok(p.cast[c.speaker]); assert.equal(c.lowerName, p.cast[c.speaker].name);
    assert.ok(c.text && c.say && SCREENS.includes(c.screen));
    assert.match(c.camera, /^CAM_/); assert.notEqual(c.camera, cam); cam = c.camera;
    assert.equal(typeof c.fullscreen, 'boolean'); assert.ok(Array.isArray(c.cards));
    if (c.screen === 'map') assert.ok(c.chart && c.chart.kind === 'map' && Object.keys(c.chart.fill).length);
    if (c.screen === 'line') assert.ok(c.chart.kind === 'line' && c.chart.points.length > 1 && /^\d{4}/.test(c.chart.from));
  }
  assert.ok(p.duration >= end);
  assert.doesNotMatch(JSON.stringify(p), /undefined|NaN/);
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
}

test('studio releases of every kind are valid gps-studio v1 programmes', opt, () => {
  const { desk, sim } = shared();
  for (const lang of ['hu', 'en']) for (const kind of ['news', ...KINDS]) {
    const p = desk.studioShow(sim, kind, { lang });
    assert.ok(p, kind);
    validate(p);
  }
  assert.equal(desk.studioShow(sim, 'press_conference').set, 'press');
  assert.throws(() => desk.studioShow(sim, 'cooking'), /Unknown programme kind/);
  assert.deepEqual(desk.studioShow(sim, 'news'), desk.studioShow(sim, 'news'));
});

test('spoken Hungarian: numbers, endings, dates and signs', () => {
  assert.equal(huWords(1002), 'ezerkettő');
  assert.equal(huWords(2002), 'kétezer-kettő');
  assert.equal(huWords(350105), 'háromszázötvenezer-százöt');
  assert.equal(speakable('7,2-es erősségű földrengés', 'hu'), 'Hét egész kettes erősségű földrengés');
  assert.match(speakable('március 14-én', 'hu'), /tizennegyedikén/);
  assert.match(speakable('március 22-én', 'hu'), /huszonkettedikén/);
  assert.match(speakable('március 6-án', 'hu'), /hatodikán/);
  assert.match(speakable('a terheltség 64%', 'hu'), /hatvannégy százalék/);
  assert.doesNotMatch(shared().desk.stories.flatMap((s) => shared().desk.render(s, 'hu').lines.map((l) => l.say)).join(' '), /\d/);
});
