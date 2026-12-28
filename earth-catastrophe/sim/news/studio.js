// Releases for the external Meridián studio, in the political simulator's `gps-studio` v1
// structure (kind 'program'): source with the permanent SIMULATION label, cast, timed cues,
// screens and charts. Pure data; the same story always gives the same release.

import { STUDIO_FORMAT, STUDIO_VERSION } from '../foundation/contract.js';
import { iso } from '../foundation/calendar.js';
import { CHANNEL, LABEL, DISCLAIMER, PROGRAMMES } from './channel.js';
import { KINDS } from './planner.js';
import { speechSeconds } from './realize.js';
import { seriesChart } from './broadcast.js';
import { PACKS } from './realize.js';

/** Our programme kinds in the studio's genre vocabulary (it knows only these). */
const GENRE = {
  news: 'news', breaking: 'breaking', update: 'news', weather: 'news', live_map: 'world', epi_briefing: 'analysis', press_conference: 'press',
  studio: 'analysis', field_report: 'speech', daily_summary: 'news', weekly_summary: 'review',
};
const SET = { press_conference: 'press', studio: 'interview', field_report: 'square' };
const PLACE = { press: 'press', field: 'square', studio: 'studio' };
const r2 = (x) => Math.round(x * 100) / 100;

function camera(i, cue, prev, host) {
  if (i === 0) return 'CAM_CRANE';
  const pool = cue.fullscreen ? ['CAM_WALL', 'CAM_WIDE'] : !host ? ['CAM_ANALYST', 'CAM_TWO'] : i % 4 === 3 ? ['CAM_JIB', 'CAM_ANCHOR'] : ['CAM_ANCHOR', 'CAM_CLOSE'];
  return pool.find((x) => x !== prev) || pool[0];
}

function mapChart(desk, story, lang) {
  const w = desk.world, f = story.facts, fill = {}, pack = PACKS[lang];
  const list = new Map();
  for (const t of f.byCountry || []) list.set(t.country, t.deaths);
  if (story.country >= 0 && !list.has(story.country)) list.set(story.country, f.state ? f.state.eventDeaths : 0);
  if (!list.size) return null;
  const legend = [];
  for (const [id, n] of list) {
    fill[w.countries[id].gpsId || w.countries[id].iso3] = n > 0 ? '#c0392b' : '#d8a13a';
    legend.push({ label: pack.country({ world: w }, id), color: n > 0 ? '#c0392b' : '#d8a13a', count: n });
  }
  return { kind: 'map', title: pack.CARD.deaths, note: '', unit: '', fill, legend };
}

/** Segments that make up a programme kind. */
function segmentsFor(desk, kind, lang, story) {
  if (kind === 'news') return desk.rundown(desk.sim, { lang }).filter((s) => s.type !== 'ticker');
  const s = story || desk.latest(1, { kind })[0];
  if (!s) return [];
  const r = desk.render(s, lang), sim = desk.sim, pack = PACKS[lang];
  const chart = kind === 'epi_briefing' ? seriesChart(sim, 'infectious', pack.seriesTitle.infectious, pack.CARD.perPerson)
    : /summary$/.test(kind) ? seriesChart(sim, 'deaths', pack.seriesTitle.deaths, pack.CARD.perPerson) : null;
  return [{ ...r, story: s, chart }];
}

export function buildStudioShow(desk, kind, lang, story) {
  if (kind === 'program' || kind === 'bulletin') kind = 'news';
  if (kind !== 'news' && !KINDS.includes(kind)) throw new Error(`Unknown programme kind "${kind}"`);
  const sim = desk.sim, segs = segmentsFor(desk, kind, lang, story);
  if (!segs.length) return null;
  const cast = [], index = new Map(), cues = [];
  let t = 2, prev = '';
  for (const seg of segs) {
    for (const p of seg.cast) {
      const key = `${p.id}/${p.role}`;
      if (index.has(key)) continue;
      index.set(key, cast.length);
      cast.push({
        name: p.name, role: p.role, sex: p.sex ? 'f' : 'm', age: p.age, host: p.host, partyId: '',
        voice: { id: `${p.sex ? 'f' : 'm'}${cast.length + 1}`, pitch: Math.round((p.sex ? 218 : 124) - (p.age - 40) * (p.sex ? 0.6 : 0.45)), rate: r2(1 + ((p.look % 5) - 2) * 0.015) },
      });
    }
    const map = seg.story ? mapChart(desk, seg.story, lang) : null;
    seg.lines.forEach((l, i) => {
      const who = seg.cast.find((p) => p.id === l.speaker), speaker = index.get(`${who.id}/${who.role}`);
      let screen = l.screen, chart = null;
      if (seg.chart && i === 1) { screen = 'line'; chart = seg.chart; } else if (screen === 'map') { if (map) chart = map; else screen = 'title'; }
      const cue = {
        t: r2(t), dur: speechSeconds(l.say), speaker, text: l.text, say: l.say, lowerName: who.name, lowerRole: who.role,
        screen, title: chart ? chart.title : l.title || seg.headline, sub: i === 0 ? LABEL[lang] : '', cards: screen === 'cards' || screen === 'line' ? (l.cards.length ? l.cards : seg.cards.slice(0, 4)) : [], chart,
        fullscreen: screen !== 'title' && who.host && i > 0, camera: '', place: PLACE[l.place] || 'studio',
      };
      prev = cue.camera = camera(cues.length, cue, prev, who.host);
      cues.push(cue);
      t += cue.dur;
    });
  }
  const single = kind === 'news' ? null : segs[0];
  const tick = single ? single.story.tick : sim.tick;
  return {
    format: STUDIO_FORMAT, version: STUDIO_VERSION, kind: 'program', genre: GENRE[kind],
    source: { engine: 'earth-catastrophe', scenario: String(sim.config.mode), seed: String(sim.state.seed), status: 'simulated', label: LABEL[lang], permanent: true, names: 'fictional', publicExport: true, note: DISCLAIMER[lang] },
    channel: CHANNEL, title: single ? `${PROGRAMMES[kind][lang]}: ${single.headline}` : PROGRAMMES.update[lang],
    date: iso(Math.floor((sim.state.startEpochMs / 3600000 + tick) / 24)), duration: Math.ceil(t + 2), set: SET[kind] || 'news',
    parties: [], cast, cues, ticker: desk.ticker(lang),
  };
}

export const studioFileName = (s) => `meridian-${s.genre}-${s.date}-fiktiv.json`;
