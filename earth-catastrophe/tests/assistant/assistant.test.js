import test from 'node:test';
import assert from 'node:assert/strict';
import { Assistant } from '../../sim/assistant/index.js';
import { NewsDesk } from '../../sim/news/index.js';
import { Timeline } from '../../sim/core/timeline.js';
import { norm, findPlaces, findTick } from '../../sim/assistant/understand.js';
import { hasRealWorld } from '../helpers.js';
import { makeSim, bigPlan, testWorld, cityId } from '../news/helpers.js';

const opt = { skip: hasRealWorld() ? false : 'real world pack not built' };
const L = (hu, en) => ({ hu, en });

/** A stand-in for the response modules: only a catalogue and a recorder. */
const responseStub = {
  id: 'test.response', version: 1, cadence: 24, init: () => ({ got: [] }), step() {},
  commands: { 'crisis:evacuate': (sim, st, p) => { st.got.push(p); return { ok: true }; }, 'health:surge': (sim, st, p) => { st.got.push(p); return { ok: true }; }, 'crisis:warn': () => ({ ok: true }) },
  queries: { commands: () => [
    { type: 'crisis:evacuate', target: 'city', label: L('Kitelepítés', 'Evacuation'), describe: L('Kimenekíti a lakosság egy részét.', 'Moves part of the people out.'), costUsd: null, params: { fraction: { kind: 'number', label: L('Arány', 'Share'), min: 0, max: 1, default: 0.6 } } },
    { type: 'crisis:warn', target: 'city', label: L('Lakossági riasztás', 'Public warning'), describe: L('Riasztás.', 'Warning.'), costUsd: 0, params: { level: { kind: 'number', label: L('Szint', 'Level'), min: 0, max: 3, default: 2 } } },
    { type: 'health:surge', target: 'country', label: L('Kórházi kapacitás bővítése', 'Expand hospital capacity'), describe: L('Tábori kórházak.', 'Field hospitals.'), costUsd: 5e7, params: { beds: { kind: 'number', label: L('Ágyak', 'Beds'), min: 50, max: 1e5, default: 2000 } } },
  ] },
};
const SCENARIOS = [
  { id: 'hist-1991-pinatubo', title: L('A Pinatubo kitörése, 1991', 'Eruption of Mount Pinatubo, 1991'), summary: L('Kitörés.', 'Eruption.') },
  { id: 'hist-2010-haiti', title: L('Haiti földrengés, 2010', 'Haiti earthquake, 2010'), summary: L('Rengés.', 'Quake.') },
];

function makeGame({ ticks = 100, config } = {}) {
  const world = testWorld(), log = [];
  const timeline = new Timeline({ sim: makeSim({ world, plan: bigPlan(world), modules: [responseStub], config }) });
  const g = { lang: 'hu', scenarios: SCENARIOS, speedIndex: 1, selection: null, log, timeline, get sim() { return timeline.sim; } };
  for (const m of ['setSpeed', 'setPaused', 'focus', 'select', 'newGame']) g[m] = (...a) => { log.push([m, ...a]); };
  g.focusEvent = (ev) => log.push(['focusEvent', ev.id]);
  g.seek = (t) => { log.push(['seek', t]); timeline.seek(t); };
  g.command = (type, payload) => { log.push(['command', type, payload]); return timeline.command(type, payload); };
  g.spawn = (eventType, lat, lon, params, name) => g.command('spawn', { eventType, lat, lon, params, name });
  g.fork = (n) => { log.push(['fork']); return timeline.fork(n); };
  g.desk = new NewsDesk({ world, lang: 'hu' });
  g.desk.attach(timeline.sim);
  for (let i = 0; i < ticks; i++) { timeline.advance(1); g.desk.update(timeline.sim); }
  g.assistant = new Assistant({ game: g });
  return g;
}
let cached;
const shared = () => { cached ||= makeGame(); cached.log.length = 0; return cached; };
const digits = (s) => s.replace(/[\u00a0\u202f ,]/g, '');

const CASES = [
  ['situation', 'Mi a helyzet a világban?', 'What is happening in the world?'],
  ['situation', 'mi a helyzet japanban', 'how is Japan doing'],
  ['situation', 'Mi történik Manilában?', 'What is going on in Manila?'],
  ['situation', 'mesélj a Zefirinről', 'tell me about Zefirin'],
  ['explain', 'Miért alakult ki az áramszünet?', 'Why did the blackout happen?'],
  ['explain', 'mi okozta a szokoart', 'explain the tsunami'],
  ['numbers', 'Hány halálos áldozat van Japánban?', 'How many deaths are there in Japan?'],
  ['numbers', 'hanyan haltak meg a foldrengesben', 'how many people died in the earthquake'],
  ['numbers', 'mekkora a korhazi terheltseg a Fulop-szigeteken', 'what is the hospital load in the Philippines'],
  ['numbers', 'mekkora Magyarország GDP-je', 'what is the GDP of Hungary'],
  ['ranking', 'melyik országban van a legtöbb halott', 'which country has the most deaths'],
  ['options', 'mit tegyek most?', 'What should I do now?'],
  ['options', 'kitelepítsem Tokiót?', 'should I evacuate Tokyo?'],
  ['navigate', 'vigyél Tokióba', 'take me to Tokyo'],
  ['navigate', 'mutasd a tajfunt', 'show me the typhoon'],
  ['scenario', 'toltsd be a pinatubo forgatokonyvet', 'load the Pinatubo scenario'],
  ['scenario', 'indítsd el a 2010-es haiti földrengést', 'start the 2010 Haiti earthquake'],
  ['chart', 'rajzolj grafikont a halálos áldozatokról', 'draw a chart of deaths'],
  ['report', 'készíts jelentést', 'write a report'],
  ['compare', 'hasonlitsd ossze az idovonalakat', 'compare the timelines'],
  ['compare', 'hasonlítsd össze Japánt és Indonéziát', 'compare Japan and Indonesia'],
  ['time', 'szünet', 'pause'], ['time', 'folytasd', 'resume'], ['time', 'gyorsits', 'faster'],
  ['news', 'mik a legfrissebb hírek?', 'latest news'],
  ['help', 'súgó', 'help'], ['help', 'köszönöm', 'thank you'],
  ['numbers', 'hőmérséklet Budapesten', 'temperature in Budapest'],
  ['options', 'hogyan mentsem meg Manilát?', 'how can I save Manila?'],
  ['unknown', 'blabla füzfa', 'asdf qwer'],
];

test('intents in Hungarian (with and without accents) and English', opt, () => {
  const g = shared();
  for (const [intent, hu, en] of CASES) for (const [lang, q] of [['hu', hu], ['hu', hu.normalize('NFD').replace(/[\u0300-\u036f]/g, '')], ['en', en]]) {
    const r = g.assistant.ask(q, { lang });
    assert.equal(r.intent, intent, `${q} → ${r.intent}: ${r.text}`);
    assert.ok(r.text.length > 5);
    assert.match(r.label, /FIKTÍV SZIMULÁCIÓ|FICTIONAL SIMULATION/);
    assert.doesNotMatch(JSON.stringify(r), /undefined|NaN|\[object/, q);
    assert.ok(Array.isArray(r.blocks) && Array.isArray(r.actions) && r.suggestions.length);
    for (const a of r.actions) assert.ok(a.type && a.label, q);
  }
});

test('answers quote the numbers of the simulation', opt, () => {
  const g = shared(), sim = g.sim, k = sim.world.cityCountry[cityId(sim.world, 'Tokyo')];
  const r = g.assistant.ask('hány halott van Japánban?');
  assert.ok(digits(r.text).includes(String(Math.round(sim.countries.deaths[k]))), r.text);
  const quake = sim.events.active.find((e) => e.type === 'earthquake');
  assert.ok(digits(g.assistant.ask('how many deaths in the earthquake?', { lang: 'en' }).text).includes(String(Math.round(quake.impact.deaths))));
  assert.match(g.assistant.ask('hány halott lesz 2031. január 5-én?').text, /még nincs szimulálva/);
});

test('causal chain of the blackout leads back to the earthquake', opt, () => {
  const r = shared().assistant.ask('miért van áramszünet?');
  assert.match(r.text, /földrengés/);
  assert.equal(r.blocks[0].type, 'table');
  assert.ok(r.blocks[0].rows.length >= 3);
});

test('navigation carries coordinates and moves the camera', opt, () => {
  const g = shared(), r = g.assistant.ask('vigyél Tokióba'), c = g.sim.world.cities[cityId(g.sim.world, 'Tokyo')];
  assert.equal(r.actions[0].type, 'focus');
  assert.equal(r.actions[0].lat, c.lat);
  assert.ok(g.log.some((x) => x[0] === 'focus' && x[1] === c.lat));
  const e = g.assistant.ask('mutasd a tájfunt').actions[0];
  assert.equal(e.type, 'focusEvent');
  assert.equal(g.sim.events.get(e.id).type, 'tropical_cyclone');
});

test('questions never act; only explicit orders do', opt, () => {
  const g = makeGame({ ticks: 40 });
  for (const q of ['mit tegyek most?', 'kitelepítsem Tokiót?', 'mi lenne ha kitelepítenénk Tokiót', 'mennyibe kerül a kitelepítés Tokióban?', 'Mit tehetek Japánban?', 'lezárás Japánban', 'töltsd be a Haiti forgatókönyvet', 'ne telepítsd ki Tokiót']) {
    g.assistant.ask(q);
    assert.deepEqual(g.log, [], q);
  }
  const r = g.assistant.ask('telepítsd ki Tokió lakosságának 50 százalékát');
  assert.equal(r.intent, 'order');
  const tokyo = cityId(g.sim.world, 'Tokyo');
  assert.deepEqual(g.log, [['command', 'crisis:evacuate', { city: tokyo, fraction: 0.5 }]]);
  assert.equal(r.actions[0].executed, true);
  g.timeline.advance(1);
  assert.deepEqual(g.sim.state.modules['test.response'].got, [{ city: tokyo, fraction: 0.5 }]);
  g.log.length = 0;
  g.assistant.ask('add 5000 hospital beds in Japan', { lang: 'en' });
  assert.equal(g.log[0][2].beds, 5000);
});

test('crisis options come from the catalogue, with costs and executable actions', opt, () => {
  const g = makeGame({ ticks: 40 }), r = g.assistant.ask('Mit tegyek Japánban?');
  const warn = r.actions.find((a) => a.command === 'crisis:warn');
  assert.ok(warn, 'the cyclone threatens Tokyo');
  assert.equal(warn.payload.city, cityId(g.sim.world, 'Tokyo'));
  assert.ok(!r.actions.some((a) => a.executed));
  assert.equal(r.blocks[0].rows.length, r.actions.length);
  assert.ok(g.assistant.execute(warn));
  assert.equal(g.log[0][1], 'crisis:warn');
});

test('time control and dates', opt, () => {
  const g = makeGame({ ticks: 100 });
  g.assistant.ask('legyen a sebesség 1 nap másodpercenként');
  g.assistant.ask('ugorj a 2. napra');
  assert.deepEqual(g.log, [['setSpeed', 2], ['seek', 24]]);
  assert.equal(g.sim.tick, 24);
  assert.ok(!g.assistant.ask('jump to 2040-01-01', { lang: 'en' }).actions[0].executed);
  assert.equal(g.sim.tick, 24);
  const at = (q) => findTick(norm(q), q, g.sim);
  assert.equal(at('2030. március 20.'), 144);
  assert.equal(at('20 March 2030'), 144);
  assert.equal(at('március 20-án'), 144);
  assert.equal(at('in 3 days'), 96);
  assert.equal(at('3 nappal ezelőtt'), -48);
  assert.equal(at('jump back a week'), 24 - 168);
  assert.equal(at('mutasd Tokiót'), null);
});

test('spawning is an order in the sandbox only', opt, () => {
  const g = makeGame({ ticks: 2 });
  g.assistant.ask('indíts egy 7,5-es földrengést Lima közelében');
  assert.equal(g.log[0][2].eventType, 'earthquake');
  assert.equal(g.log[0][2].params.magnitude, 7.5);
  const c = makeGame({ ticks: 2, config: { mode: 'crisis' } });
  const r = c.assistant.ask('start a magnitude 7 earthquake near Lima', { lang: 'en' });
  assert.deepEqual(c.log, []);
  assert.equal(r.actions[0].type, 'spawn');
});

test('charts, reports and branch comparison', opt, () => {
  const g = makeGame({ ticks: 100 });
  const ch = g.assistant.ask('ábrázold a halálos áldozatokat').blocks[0];
  assert.equal(ch.type, 'chart');
  assert.deepEqual(ch.series[0].values, [...g.sim.metrics.series('deaths').values]);
  assert.equal(ch.series[0].ticks.length, ch.series[0].values.length);
  const rep = g.assistant.ask('készíts jelentést').blocks[0];
  assert.equal(rep.type, 'report');
  assert.match(rep.markdown, /FIKTÍV SZIMULÁCIÓ/);
  assert.match(g.assistant.ask('hasonlítsd össze az idővonalakat').text, /csak egy idővonal/);
  g.assistant.ask('új elágazás');
  const cmp = g.assistant.ask('hasonlítsd össze az idővonalakat');
  assert.equal(cmp.blocks[0].columns.length, 3);
  assert.equal(cmp.blocks[1].series.length, 2);
});

test('places are found in inflected text and not where there are none', opt, () => {
  const w = testWorld(), names = (q) => findPlaces(w, norm(q), q).map((p) => (p.kind === 'city' ? w.cities[p.id].name : p.kind === 'country' ? w.countries[p.id].name : 'volcano'));
  assert.deepEqual(names('Budapesttel mi van?'), ['Budapest']);
  assert.deepEqual(names('mi van a fulop-szigeteken'), ['Philippines']);
  assert.deepEqual(names('New Yorkban és Londonban'), ['New York', 'London']);
  assert.deepEqual(names('the USA and the UK'), ['United States of America', 'United Kingdom']);
  for (const q of ['vezess be 40%-os korlátozást', 'mi van most', 'hány ember van áram nélkül', 'what should I do now', 'mutasd a legnagyobb vihart', 'most of the people']) assert.deepEqual(names(q), [], q);
});

test('an external backend may rephrase, never act; failures fall back', opt, async () => {
  const g = shared(), a = g.assistant;
  const local = a.ask('mit tegyek most?');
  a.setBackend(async ({ local: l }) => { l.actions.length = 0; return { text: 'Másképp mondva.', actions: [{ type: 'command' }] }; });
  const r = await a.ask('mit tegyek most?');
  assert.equal(r.text, 'Másképp mondva.');
  assert.deepEqual(r.actions, local.actions);
  a.setBackend(() => { throw new Error('offline'); });
  assert.deepEqual(await a.ask('mit tegyek most?'), local);
  a.setBackend(null);
  assert.deepEqual(a.ask('mit tegyek most?'), local);
});
