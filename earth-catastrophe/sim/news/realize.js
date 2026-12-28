// Realisation: a language-free story record → a broadcast item in one language.
//
// render = { id, kind, programme, kicker, headline, lead, body[], lowerThird, ticker, label,
//            disclaimer, channel, dateline, mapFocus, eventId, cards[], lines[], cast[] }
//   lines   what is said and by whom: { speaker, text, say, screen, title, cards, place }
//   cast    the people of this item: { id, post, name, role, sex, age, look, host }

import { SPEECH_CHARS_PER_SEC } from '../foundation/contract.js';
import * as HU from './realize-hu.js';
import * as EN from './realize-en.js';
import { pick, fmtDateline, fmtDec, fmtNum, money, pctInt, tidy } from './format.js';
import { CHANNEL, LABEL, DISCLAIMER, TAGLINE, PROGRAMMES, KICKERS, staff } from './channel.js';
import { speakable } from './speech.js';

export const PACKS = { hu: HU, en: EN };
const langOf = (l) => (l === 'en' ? 'en' : 'hu');

export function channelInfo(lang) {
  const l = langOf(lang);
  return { name: CHANNEL, tagline: TAGLINE[l], label: LABEL[l], disclaimer: DISCLAIMER[l] };
}

/** Context the language packs work in. base = { world, startEpochMs, seed }. */
export function makeContext(base, lang, key = '') {
  return {
    world: base.world, lang, staff: staff(base.seed, lang),
    /** epoch ms of a tick */
    at: (tick) => base.startEpochMs + tick * 3600000,
    /** deterministic variety, keyed by the story */
    v: (slot, list) => pick(list, `${key}/${slot}`),
    v2: (slot, list) => pick(list, `${base.seed}/${slot}`),
  };
}

const LINE_PLACE = { reporter: 'field', spokes: 'press' };

/** Number cards: exact figures of the fact record, [{ label, value, note }]. */
export function cardsOf(story, lang) {
  const l = langOf(lang), C = PACKS[l].CARD, f = story.facts || {}, p = f.p || {}, out = [];
  const n0 = (x) => fmtNum(x, l, 0), pc = (x) => `${pctInt(x)}%`;
  const add = (cond, key, value, note = '') => { if (cond) out.push({ label: C[key], value, note }); };
  if (f.epi) {
    const e = f.epi;
    add(true, 'cases', n0(e.totalCases)); add(true, 'active', n0(e.activeCases)); add(true, 'deaths', n0(e.totalDeaths));
    add(e.rEff > 0, 'rEff', fmtDec(e.rEff, l, 2)); add(true, 'hosp', pc(e.hospRatio), C.ofCap); add(true, 'vacc', `${fmtDec(e.vaccinated * 100, l, 1)}%`); add(true, 'npi', n0(e.anyNpi));
    return out;
  }
  if (f.m) {
    add(true, 'deaths', n0(f.m.deaths + f.m.deathsEpi)); add(true, 'events', n0(f.startedN)); add(f.m.displacedNow >= 1, 'displaced', n0(f.m.displacedNow));
    add(f.m.lossUsd >= 1, 'loss', money(f.m.lossUsd, l)); add(f.m.infectious >= 1, 'infectious', n0(f.m.infectious)); add(true, 'activeEvents', n0(f.activeN));
    return out;
  }
  if (story.kind === 'weather') {
    if (f.events[0]) out.push(...cardsOf({ kind: 'live_map', facts: f.events[0] }, l).slice(0, 1));
    for (const t of [...f.hot, ...f.cold]) out.push({ label: PACKS[l].city({ world: story._world }, t.city) || C.temp, value: `${fmtDec(t.temp, l, 1)} °C`, note: `${t.anom > 0 ? '+' : ''}${fmtDec(t.anom, l, 1)} °C` });
    return out;
  }
  if (f.sub === 'indicator') { add(true, 'activeEvents', n0(f.g.activeEvents)); add(true, 'deaths', n0(f.g.deaths + f.g.deathsEpi)); add(true, 'trade', pc(f.g.trade), C.ofNormal); add(true, 'air', pc(f.g.air), C.ofNormal); return out; }
  if (f.sub === 'country' || f.sub === 'restored') {
    add(true, 'hosp', pc(f.hospRatio), C.ofCap); add(true, 'power', pc(f.power)); add(true, 'water', pc(f.water)); add(true, 'food', pc(f.food)); add(true, 'gdp', pc(f.gdpRatio), C.ofNormal); add(f.displaced >= 1, 'displaced', n0(f.displaced));
    return out;
  }
  if (f.cityState) {
    const x = f.cityState;
    add(true, 'damage', pc(x.damage)); add(true, 'deaths', n0(x.cityDeaths)); add(true, 'power', pc(x.power)); add(true, 'water', pc(x.water)); add(x.displaced >= 1, 'displaced', n0(x.displaced)); add(x.evacuated >= 1, 'evacuated', n0(x.evacuated));
    return out;
  }
  if (f.state) {
    const x = f.state;
    add(true, 'deaths', n0(x.eventDeaths)); add(x.hospRatio >= 0.005, 'hosp', pc(x.hospRatio), C.ofCap); add(true, 'power', pc(x.power)); add(true, 'water', pc(x.water)); add(true, 'budget', money(x.budget, l)); add(x.evacuated >= 1, 'evacuated', n0(x.evacuated));
    return out;
  }
  if (f.chain) {
    add(true, 'chain', n0(f.chain.n)); add(true, 'deaths', n0(f.chain.deaths)); add(true, 'displaced', n0(f.chain.displaced)); add(true, 'loss', money(f.chain.lossUsd, l)); add(true, 'trade', pc(f.g.trade), C.ofNormal);
    return out;
  }
  const main = {
    earthquake: ['magnitude', p.magnitude, (v) => fmtNum(v, l, 1)], tropical_cyclone: ['wind', p.maxWindMs, (v) => `${n0(v * 3.6)} km/h`], volcanic_eruption: ['vei', p.vei, n0], tsunami: ['runup', p.maxRunupM, (v) => `${fmtDec(v, l, 1)} m`],
    flood: ['depthM', p.depthM, (v) => `${fmtDec(v, l, 1)} m`], wildfire: ['area', p.areaKm2, (v) => `${n0(v)} km²`], drought: ['area', p.areaKm2, (v) => `${n0(v)} km²`], epidemic: ['cases', p.totalCases, n0],
    blackout: ['people', p.peopleAffected, n0], comms_outage: ['people', p.peopleAffected, n0], water_crisis: ['people', p.peopleAffected, n0], health_system_overload: ['hosp', p.loadRatio, pc],
  }[f.type];
  if (main && main[1] > 0) add(true, main[0], main[2](main[1]));
  add(f.deaths !== undefined, 'deaths', n0(f.deaths)); add(f.injured >= 1, 'injured', n0(f.injured)); add(f.displaced >= 1, 'displaced', n0(f.displaced));
  add(f.lossUsd >= 1e6, 'loss', money(f.lossUsd, l)); add(f.citiesHit >= 1, 'cities', n0(f.citiesHit));
  return out;
}

/** Joins sentences into spoken paragraphs of at most ~max characters. */
function paragraphs(list, max = 230) {
  const out = [];
  for (const t of list) {
    const last = out.length - 1;
    if (last >= 0 && out[last].length + t.length < max) out[last] += ` ${t}`;
    else out.push(t);
  }
  return out;
}

/** The people who speak in `lines`, in order of appearance. */
export function castFor(ids, pack, c, country) {
  const out = [];
  for (const id of ids) {
    if (out.some((x) => x.id === id)) continue;
    if (id === 'spokes') out.push({ id, post: 'official', ...pack.spokes(c, country), sex: 0, age: 50, look: 700 + Math.max(0, country) * 7, host: false });
    else out.push({ ...c.staff[id], post: id.startsWith('analyst') ? 'analyst' : id });
  }
  return out;
}

/** What is said on a line, ready for a player. */
export function line(speaker, text, lang, extra = {}) {
  return { speaker, text, say: speakable(text, lang), screen: 'title', title: '', cards: [], place: LINE_PLACE[speaker] || 'studio', ...extra };
}

export function speechSeconds(text) {
  return Math.round((Math.max(2.4, text.length / SPEECH_CHARS_PER_SEC + 0.7)) * 100) / 100;
}

/** Realises one story. base = { world, startEpochMs, seed }. */
export function renderStory(story, lang, base) {
  const l = langOf(lang), pack = PACKS[l], c = makeContext(base, l, story.key), f = story.facts || {};
  const r = pack.kinds[story.kind](story, f, c);
  const body = r.body.filter(Boolean).map(tidy);
  const cards = cardsOf({ ...story, _world: base.world }, l);
  const script = r.script || [
    { who: story.kind === 'breaking' ? 'anchor' : 'second', text: r.lead },
    ...paragraphs(body.filter((x) => x !== r.lead)).map((text, i) => ({ who: (i % 2 === 0) === (story.kind === 'breaking') ? 'second' : 'anchor', text })),
  ];
  const lines = script.map((x, i) => line(x.who, tidy(x.text), l, {
    screen: story.kind === 'live_map' || (story.kind === 'weather' && i > 0) ? 'map' : i > 0 && i % 3 === 1 && cards.length ? 'cards' : 'title',
    title: i === 0 ? r.headline : '',
    cards: i % 3 === 1 ? cards.slice(0, 4) : [],
  }));
  const country = f.state ? f.state.country : story.country;
  const programme = PROGRAMMES[story.kind][l];
  const headline = tidy(r.headline);
  return {
    id: story.id, kind: story.kind, channel: CHANNEL, programme, kicker: KICKERS[story.kind][l],
    headline, lead: tidy(r.lead), body,
    lowerThird: f.type && story.eventId >= 0 && story.kind !== 'field_report' ? pack.label(c, f) : headline,
    ticker: headline,
    label: LABEL[l], disclaimer: DISCLAIMER[l],
    dateline: fmtDateline(c.at(story.tick), l),
    mapFocus: story.map ? { ...story.map } : null, eventId: story.eventId,
    cards, lines, cast: castFor(lines.map((x) => x.speaker), pack, c, country),
  };
}

export function indicatorLines(g, lang) {
  return PACKS[langOf(lang)].indicators(g);
}
