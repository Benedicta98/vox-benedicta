// Open export formats: CSV metric series, GeoJSON events, NDJSON event log.
// Pure string / object builders (no I/O) so that both tools/cli.js and the browser UI can
// use them; the caller decides where the bytes go.

import { EVENT_TYPES } from '../core/event-types.js';
import { wrapLon } from '../core/geo.js';
import { eventTrack, eventView } from './protocol.js';
import { sourceOf } from './source.js';
import { q, roundTo, toPlain } from './util.js';

export const EVENT_LOG_FORMAT = 'earth-catastrophe-eventlog';

function iso(sim, tick) {
  return new Date(sim.state.startEpochMs + tick * 3600000).toISOString();
}

function csvCell(v) {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(10)));
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Global metric series as CSV: one row per simulated day.
 * Header: tick,day,date,<series names…>
 */
export function metricsCsv(sim) {
  const names = sim.metrics.names().filter((n) => sim.metrics.series(n));
  const series = names.map((n) => sim.metrics.series(n));
  const rows = series.length ? series[0].ticks.length : 0;
  const lines = [['tick', 'day', 'date', ...names].map(csvCell).join(',')];
  for (let i = 0; i < rows; i++) {
    const tick = series[0].ticks[i];
    const cells = [tick, tick / 24, iso(sim, tick)];
    for (const s of series) cells.push(s.values[i]);
    lines.push(cells.map(csvCell).join(','));
  }
  return lines.join('\n') + '\n';
}

/**
 * Per-country metric series as CSV in long form: one row per weekly sample and country.
 * Header: tick,date,country_id,iso3,name,<series names…>
 */
export function countriesCsv(sim) {
  const names = sim.metrics.countryNames();
  const countries = sim.world.countries;
  const lines = [['tick', 'date', 'country_id', 'iso3', 'name', ...names].map(csvCell).join(',')];
  const per = countries.map((c, id) => names.map((n) => sim.metrics.countrySeries(n, id)));
  const samples = per.length && per[0].length && per[0][0] ? per[0][0].ticks.length : 0;
  for (let i = 0; i < samples; i++) {
    for (let id = 0; id < countries.length; id++) {
      const tick = per[id][0].ticks[i];
      const cells = [tick, iso(sim, tick), id, countries[id].iso3, countries[id].name];
      for (const s of per[id]) cells.push(s ? s.values[i] : 0);
      lines.push(cells.map(csvCell).join(','));
    }
  }
  return lines.join('\n') + '\n';
}

/** Global series present in both runs, with the number of daily samples both have. */
function commonSeries(simA, simB) {
  const inB = new Set(simB.metrics.names());
  const list = [];
  let n = Infinity;
  for (const name of simA.metrics.names()) {
    const a = inB.has(name) ? simA.metrics.series(name) : null, b = a ? simB.metrics.series(name) : null;
    if (!a || !b) continue;
    list.push({ name, a, b });
    n = Math.min(n, a.ticks.length, b.ticks.length);
  }
  return { list, n: list.length ? n : 0 };
}

/** Compares two runs: identity, first day their daily series differ, values at the last common day, events by type. */
export function compareRuns(simA, simB) {
  const { list, n } = commonSeries(simA, simB);
  let first = null;
  for (let i = 0; i < n && !first; i++) {
    for (const s of list) if (s.a.values[i] !== s.b.values[i]) { first = { day: s.a.ticks[i] / 24, series: s.name }; break; }
  }
  const count = (sim) => { const out = {}; const st = sim.state.events.stats; for (const t of Object.keys(st)) out[t] = st[t].count; return out; };
  const side = (sim) => ({ seed: sim.state.seed, tick: sim.tick, date: iso(sim, sim.tick), hash: sim.hash(), events: sim.state.events.nextId - 1, commands: sim.state.commands.log.length });
  const a = side(simA), b = side(simB), ca = count(simA), cb = count(simB);
  return {
    a, b, identical: a.hash === b.hash, firstDifference: first,
    commonDay: n > 0 ? list[0].a.ticks[n - 1] / 24 : 0,
    metrics: n > 0 ? list.map((s) => ({ name: s.name, a: s.a.values[n - 1], b: s.b.values[n - 1] })) : [],
    eventTypes: Object.keys(EVENT_TYPES).map((type) => ({ type, a: ca[type] || 0, b: cb[type] || 0 })),
  };
}

/** Both runs side by side: tick, day, then `<series>_a`, `<series>_b` for every common series. */
export function comparisonCsv(simA, simB) {
  const { list, n } = commonSeries(simA, simB);
  const lines = [['tick', 'day', ...list.flatMap((s) => [`${s.name}_a`, `${s.name}_b`])].map(csvCell).join(',')];
  for (let i = 0; i < n; i++) {
    const t = list[0].a.ticks[i];
    lines.push([t, t / 24, ...list.flatMap((s) => [s.a.values[i], s.b.values[i]])].map(csvCell).join(','));
  }
  return lines.join('\n') + '\n';
}

/** Splits a [[lat, lon], …] track at the antimeridian and returns GeoJSON line coordinates. */
function trackGeometry(track) {
  const parts = [[]];
  let prevLon = null;
  for (const [lat, lonRaw] of track) {
    const lon = wrapLon(lonRaw);
    if (prevLon !== null && Math.abs(lon - prevLon) > 180) parts.push([]);
    parts[parts.length - 1].push([roundTo(lon, 4), roundTo(lat, 4)]);
    prevLon = lon;
  }
  const lines = parts.filter((p) => p.length >= 2);
  if (!lines.length) return null;
  return lines.length === 1 ? { type: 'LineString', coordinates: lines[0] } : { type: 'MultiLineString', coordinates: lines };
}

/**
 * All events (archived + active) as a GeoJSON FeatureCollection (RFC 7946):
 * one Point feature per event (geometry null for planet-wide events) and, where the event
 * carries a track (`ev.data.track`, e.g. a cyclone), one LineString feature for it.
 */
export function eventsGeoJson(sim, { tracks = true } = {}) {
  const countries = sim.world.countries;
  const all = [...sim.events.archive, ...sim.events.active].sort((a, b) => a.id - b.id);
  const features = [];
  for (const ev of all) {
    const info = EVENT_TYPES[ev.type];
    const global = !!(info && info.global);
    const im = ev.impact || {};
    const properties = {
      id: ev.id,
      kind: 'event',
      type: ev.type,
      category: ev.category,
      label: info ? info.label.en : ev.type,
      labelHu: info ? info.label.hu : ev.type,
      name: ev.name || '',
      status: ev.endTick >= 0 ? 'ended' : 'active',
      phase: ev.phase,
      startTick: ev.startTick,
      endTick: ev.endTick,
      startDate: iso(sim, ev.startTick),
      endDate: ev.endTick >= 0 ? iso(sim, ev.endTick) : null,
      severity: roundTo(ev.severity || 0, 4),
      radiusKm: roundTo(ev.radiusKm || 0, 2),
      causeId: ev.causeId,
      rootId: ev.rootId,
      country: ev.country >= 0 && countries[ev.country] ? countries[ev.country].iso3 : null,
      deaths: q(im.deaths || 0),
      injured: q(im.injured || 0),
      displaced: q(im.displaced || 0),
      lossUsd: q(im.lossUsd || 0),
      affected: q(im.affected || 0),
      cities: im.cities || 0,
      params: toPlain(ev.params || {}),
    };
    features.push({
      type: 'Feature',
      id: ev.id,
      geometry: global ? null : { type: 'Point', coordinates: [roundTo(wrapLon(ev.lon), 4), roundTo(ev.lat, 4)] },
      properties,
    });
    if (tracks) {
      const track = eventTrack(ev, 2000);
      const geometry = track && trackGeometry(track);
      if (geometry) {
        features.push({
          type: 'Feature',
          id: `track-${ev.id}`,
          geometry,
          properties: { id: ev.id, kind: 'track', type: ev.type, category: ev.category, name: ev.name || '', startTick: ev.startTick, endTick: ev.endTick },
        });
      }
    }
  }
  return {
    type: 'FeatureCollection',
    name: 'earth-catastrophe-events',
    source: sourceOf(sim),
    generator: { seed: sim.state.seed, tick: sim.tick, date: iso(sim, sim.tick), startDate: iso(sim, 0), fictional: true },
    features,
  };
}

/**
 * Records the event log while the simulation runs: calls `write(record)` with one plain
 * JSON object per key moment (serialise each as one NDJSON line).
 *
 *   { kind: 'header', format, v, seed, startDate, world, modules }
 *   { kind: 'created', t, date, event }           event = bridge event view
 *   { kind: 'phase',   t, date, id, type, from, to }
 *   { kind: 'log',     t, date, id, type, entry }  entry = { t, k, … } from sim.events.log
 *   { kind: 'ended',   t, date, id, type, severity, impact }
 *   { kind: 'command', t, date, seq, command, by, ok }
 *
 * @returns {() => void} call it to stop recording
 */
export function attachEventLog(sim, write) {
  write({
    kind: 'header', format: EVENT_LOG_FORMAT, v: 1, seed: sim.state.seed, startDate: iso(sim, 0),
    tick: sim.tick, world: sim.world.signature, modules: sim.modules.map((m) => m.id), source: sourceOf(sim),
  });
  const at = () => ({ t: sim.tick, date: iso(sim, sim.tick) });
  const offs = [
    sim.on('event:created', ({ event }) => write({ kind: 'created', ...at(), event: eventView(sim, event) })),
    sim.on('event:phase', ({ event, from, to }) => { if (to !== 'ended') write({ kind: 'phase', ...at(), id: event.id, type: event.type, from, to }); }),
    sim.on('event:log', ({ event, entry }) => write({ kind: 'log', ...at(), id: event.id, type: event.type, entry: toPlain(entry) })),
    sim.on('event:ended', ({ event }) => {
      const v = eventView(sim, event);
      write({ kind: 'ended', ...at(), id: event.id, type: event.type, severity: v.severity, impact: v.impact });
    }),
    sim.on('command:applied', ({ command, result }) => write({ kind: 'command', ...at(), seq: command.seq, command: command.type, by: command.by, ok: !!(result && result.ok) })),
  ];
  return () => { for (const off of offs) off(); };
}
