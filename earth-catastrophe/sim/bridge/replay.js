// Re-simulation helpers: get a simulation positioned at an earlier tick of a run, from a
// save file or from a Timeline, without touching the original. The engine is
// deterministic, so a run is fully described by (world, modules, seed, start date, initial
// config, command log) — all of which a save carries, except the initial config, which
// tools/cli.js stores in `save.meta.initialConfig`.
//
// Pure: no I/O.

import { Simulation } from '../core/engine.js';
import { haversineKm } from '../core/geo.js';
import { sceneDescriptor } from './scene.js';

/**
 * Re-runs the history recorded in a save from tick 0 up to `toTick` (default: the save's
 * own tick) and returns the simulation at that tick.
 * @param {object} save   from sim.serialize()
 * @param {object} o      { world, modules, toTick, initialConfig }
 *   initialConfig: the config the run was created with. Default: save.meta.initialConfig,
 *   else the save's current config (exact unless `config` commands changed keys that
 *   matter before they were applied).
 */
export function replaySave(save, { world, modules = [], toTick, initialConfig } = {}) {
  if (!save || !save.state) throw new Error('replaySave: not a save');
  const st = save.state;
  const config = initialConfig || (save.meta && save.meta.initialConfig) || st.config || {};
  const sim = Simulation.create({ world, modules, seed: st.seed, startDate: st.startEpochMs, config: JSON.parse(JSON.stringify(config)) });
  const commands = [...(st.commands.log || []), ...(st.commands.pending || [])];
  for (const cmd of commands) sim._requeue(cmd);
  sim.scenario = scenarioOf(save);
  const target = Math.max(0, Math.floor(toTick ?? st.tick));
  if (target > 0) sim.step(target);
  return sim;
}

/** The scenario a save was started from, as tools/lib/common.js records it in `save.meta.scenario`. */
export function scenarioOf(save) {
  return (save && save.meta && save.meta.scenario) || undefined;
}

/**
 * Checks that a save can be reproduced from scratch: replays it to its own tick and
 * compares state hashes.
 * @returns {{ ok: boolean, tick: number, expected: string, actual: string }}
 */
export function verifySave(save, { world, modules = [], initialConfig } = {}) {
  const original = Simulation.restore(save, { world, modules });
  const replayed = replaySave(save, { world, modules, initialConfig, toTick: original.tick });
  const expected = original.hash(), actual = replayed.hash();
  return { ok: expected === actual, tick: original.tick, expected, actual };
}

/**
 * A private simulation at `tick` on the timeline's current branch (nearest earlier
 * keyframe + replay, like Timeline.seek, but the timeline itself is left alone).
 */
export function simAtTick(timeline, tick) {
  const b = timeline.current;
  tick = Math.max(0, Math.floor(tick));
  let kf = b.keyframes[0];
  for (const k of b.keyframes) if (k.tick <= tick) kf = k;
  if (kf.tick > tick) throw new Error(`simAtTick: tick ${tick} is before this branch's first keyframe (${kf.tick})`);
  const sim = Simulation.restore(kf.save, { world: timeline.world, modules: timeline.modules });
  for (const c of b.future) if (c.issued >= kf.tick) sim._requeue(c);
  sim.scenario = timeline.sim.scenario;
  if (tick > sim.tick) sim.step(tick - sim.tick);
  return sim;
}

/** Hazards seen by what they do to a place, not at their reference point: the scene goes to the worst-hit city. */
const STRIKES_ELSEWHERE = new Set(['earthquake', 'tsunami', 'tropical_cyclone']);

/**
 * Default time window and place for a scene about one event, read from a state in which
 * the event exists (active or archived).
 *
 * Place: the event's reference point — or the worst-hit city, always for earthquakes, cyclones
 * and tsunamis (scene radius then ≤ 60 km). Other scenes grow to hold that city if it is near.
 * Time: from a few hours before the event starts to its end, capped at `maxTicks`.
 * @param {object} o { leadTicks = 6, maxTicks = 240, radiusKm, centre = 'auto' | 'event' | 'city' }
 */
export function sceneWindow(sim, eventId, o = {}) {
  const ev = sim.events.get(eventId);
  if (!ev) throw new Error(`No event ${eventId} in this simulation state`);
  const lead = Math.max(0, Math.floor(o.leadTicks ?? 6));
  const maxTicks = Math.max(2, Math.floor(o.maxTicks ?? 240));
  const fromTick = Math.max(0, ev.startTick - lead);
  const last = ev.endTick >= 0 ? ev.endTick : sim.tick;
  let toTick = Math.min(last, fromTick + maxTicks);
  if (toTick <= fromTick + 1) toTick = fromTick + Math.min(maxTicks, 48);
  let radiusKm = o.radiusKm ?? (ev.radiusKm > 0 ? Math.min(3000, Math.max(25, ev.radiusKm * 1.25)) : 120);

  let lat = ev.lat, lon = ev.lon;
  const centre = o.centre || 'auto';
  if (centre !== 'event') {
    const city = worstHitCity(sim, ev);
    if (city >= 0) {
      const c = sim.world.cities[city];
      const d = haversineKm(lat, lon, c.lat, c.lon);
      const strikesElsewhere = STRIKES_ELSEWHERE.has(ev.type);
      // Ash or smoke may do its worst very far away; the event itself is still what the scene is about.
      const near = d <= Math.max(100, 2 * (ev.radiusKm || 0));
      if (!strikesElsewhere && centre !== 'city' && near && o.radiusKm === undefined) {
        radiusKm = Math.max(radiusKm, Math.min(120, 1.2 * d)); // volcano or fire and the city in one picture
      } else if (centre === 'city' || strikesElsewhere || (near && d > 0.5 * radiusKm)) {
        lat = c.lat; lon = c.lon;
        if (strikesElsewhere && o.radiusKm === undefined) radiusKm = Math.min(radiusKm, 60);
      }
    }
  }
  return { eventId, lat, lon, radiusKm, fromTick, toTick };
}

/** City with the most deaths from the event (then the highest intensity), or -1. */
function worstHitCity(sim, ev) {
  if (ev.topCities && ev.topCities.length) return ev.topCities[0].id;
  let best = -1, bestDeaths = -1, bestI = -1;
  const deaths = ev.cityDeaths || {};
  for (const hazard of Object.keys(ev.hits || {})) {
    if (hazard === 'infra') continue;
    const rec = ev.hits[hazard];
    for (const cid of Object.keys(rec)) {
      const id = +cid, d = deaths[cid] || 0, I = rec[cid];
      if (d > bestDeaths || (d === bestDeaths && (I > bestI || (I === bestI && id < best)))) { best = id; bestDeaths = d; bestI = I; }
    }
  }
  return best;
}

/**
 * Scene descriptor for an event of a saved run: finds the event in the save, re-simulates
 * the run from the beginning to the start of the window and samples it.
 * @param {object} save
 * @param {object} o { world, modules, eventId, lat, lon, radiusKm, fromTick, toTick, sampleEvery, … (see sceneDescriptor) }
 */
export function sceneFromSave(save, o = {}) {
  const { world, modules = [], initialConfig, ...opts } = o;
  let win = {};
  if (Number.isInteger(opts.eventId)) {
    const end = Simulation.restore(save, { world, modules });
    win = sceneWindow(end, opts.eventId, opts);
  }
  const merged = { ...win, ...definedOnly(opts) };
  if (merged.fromTick === undefined) merged.fromTick = Math.max(0, save.state.tick - 72);
  if (merged.toTick === undefined) merged.toTick = merged.fromTick + 72;
  const sim = replaySave(save, { world, modules, initialConfig, toTick: merged.fromTick });
  return sceneDescriptor(sim, { ...merged, mutate: true });
}

/** Scene descriptor for an event on the timeline's current branch. */
export function sceneFromTimeline(timeline, o = {}) {
  let win = {};
  if (Number.isInteger(o.eventId) && timeline.sim.events.get(o.eventId)) win = sceneWindow(timeline.sim, o.eventId, o);
  const merged = { ...win, ...definedOnly(o) };
  if (merged.fromTick === undefined) merged.fromTick = Math.max(0, timeline.sim.tick - 72);
  if (merged.toTick === undefined) merged.toTick = merged.fromTick + 72;
  const sim = simAtTick(timeline, merged.fromTick);
  return sceneDescriptor(sim, { ...merged, mutate: true });
}

function definedOnly(obj) {
  const out = {};
  for (const k of Object.keys(obj)) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}
