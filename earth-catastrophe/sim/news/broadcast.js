// The live programme: turns the desk's playlist into ordered, ready-to-play segments.
//
// segment = {
//   type      'opening' | 'story' | 'report' | 'map' | 'programme' | 'cards' | 'closing' | 'ticker'
//   id, kind  kind = story kind ('update' for the frame segments, so a player needs no special case)
//   story     the story record, or null
//   live      true while the subject is only hours old
//   programme, kicker, headline, lowerThird, label, disclaimer
//   lines     [{ speaker, text, say, screen, title, cards, place }]   speaker = id in `cast`
//   cast      [{ id, post, name, role, sex, age, look, host }]
//   cards     [{ label, value, note }]     graphics with exact numbers
//   mapFocus  { lat, lon, altitudeKm, layer } | null
//   chart     { kind: 'line', title, unit, note, points, from } | null
//   durationSec
// }
// The last segment (type 'ticker') only carries `items`, the crawl for the whole programme.

import { iso } from '../foundation/calendar.js';
import { CHANNEL, LABEL, DISCLAIMER, PROGRAMMES } from './channel.js';
import { PACKS, makeContext, castFor, line, speechSeconds } from './realize.js';
import { globalFacts } from './facts.js';
import { fmtNum, pctInt } from './format.js';

const TYPE = { breaking: 'story', update: 'story', field_report: 'report', live_map: 'map' };

/** Daily series of the last `days` days as chart data, or null when it is flat zero. */
export function seriesChart(sim, name, title, unit, days = 60) {
  const s = sim.metrics.series(name);
  if (!s || s.values.length < 3) return null;
  const from = Math.max(0, s.values.length - days);
  const points = s.values.slice(from);
  if (!points.some((x) => x !== 0)) return null;
  return { kind: 'line', title, note: '', unit, points: points.map((x) => Math.round(x * 1e4) / 1e4), from: iso(Math.floor((sim.state.startEpochMs / 3600000 + s.ticks[from]) / 24)) };
}

export function worldCards(g, lang) {
  const C = PACKS[lang].CARD, n = (x) => fmtNum(x, lang, 0), pc = (x) => `${pctInt(x)}%`;
  return [
    { label: C.activeEvents, value: n(g.activeEvents), note: '' }, { label: C.deaths, value: n(g.deaths + g.deathsEpi), note: '' },
    { label: C.displaced, value: n(g.displaced), note: '' }, { label: C.hosp, value: pc(g.hospRatio), note: C.ofCap },
    { label: C.trade, value: pc(g.trade), note: C.ofNormal }, { label: C.air, value: pc(g.air), note: C.ofNormal },
  ];
}

export function buildRundown(desk, lang) {
  const sim = desk.sim, pack = PACKS[lang], c = makeContext(desk._base(), lang), tick = sim.tick;
  const list = desk.playlist(sim), out = [];
  const frame = (type, headline, speaker, text, extra = {}) => {
    const lines = [line(speaker, text, lang, { title: headline, cards: (extra.cards || []).slice(0, 4), screen: extra.cards ? 'cards' : 'title' })];
    out.push({
      type, id: `${type}:${tick}`, kind: 'update', story: null, live: false, programme: PROGRAMMES.update[lang], kicker: CHANNEL.toUpperCase(), headline, lowerThird: headline,
      label: LABEL[lang], disclaimer: DISCLAIMER[lang], lines, cast: castFor([speaker], pack, c, -1), cards: [], mapFocus: null, chart: null, eventId: -1, durationSec: speechSeconds(text), ...extra,
    });
  };
  const breaking = list.length > 0 && list[0].live && (list[0].kind === 'breaking' || list[0].story.priority >= 65);
  if (!breaking) frame('opening', PROGRAMMES.update[lang], 'anchor', pack.opening(c, tick, c.staff.anchor.name, list.length));
  for (const it of list) {
    const r = desk.render(it.story, lang);
    out.push({
      type: TYPE[it.kind] || 'programme', id: it.story.id, kind: it.kind, story: it.story, live: it.live, programme: r.programme, kicker: r.kicker, headline: r.headline, lowerThird: r.lowerThird,
      label: r.label, disclaimer: r.disclaimer, lines: r.lines, cast: r.cast, cards: r.cards, mapFocus: r.mapFocus, eventId: r.eventId,
      chart: it.kind === 'epi_briefing' ? seriesChart(sim, 'infectious', pack.seriesTitle.infectious, pack.CARD.perPerson) : /summary$/.test(it.kind) ? seriesChart(sim, 'deaths', pack.seriesTitle.deaths, pack.CARD.perPerson) : null,
      durationSec: Math.round(r.lines.reduce((t, x) => t + speechSeconds(x.text), 0) * 100) / 100,
    });
  }
  const g = globalFacts(sim);
  frame('cards', pack.boardTitle, 'second', pack.board(g), { cards: worldCards(g, lang) });
  frame('closing', PROGRAMMES.update[lang], 'anchor', pack.closing(c, tick));
  out.push({ type: 'ticker', id: `ticker:${tick}`, kind: 'ticker', story: null, live: false, label: LABEL[lang], disclaimer: DISCLAIMER[lang], items: desk.ticker(lang), durationSec: 0 });
  return out;
}
