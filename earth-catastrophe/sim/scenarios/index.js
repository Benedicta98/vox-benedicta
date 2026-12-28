// Scenarios and game modes: turns a definition (definitions.js) into a ready simulation.
//
// A scenario only sets the starting configuration and queues tick-stamped commands with
// `by: 'scenario'`; everything that happens afterwards comes from the simulation modules.
// Because the steps are ordinary logged commands, a scenario run is reproducible from its
// seed, can be replayed on the timeline, and can be forked into alternative histories.

import { createSimulation } from '../index.js';
import { TICKS_PER_DAY } from '../core/engine.js';
import { EVENT_TYPES } from '../core/event-types.js';
import { SCENARIOS as DEFINITIONS } from './definitions.js';

/** Shown with every scenario that does not bring its own wording. */
export const DEFAULT_DISCLAIMER = {
  hu: 'Fiktív szimuláció. Az események a játék modelljeiből adódnak; nem előrejelzés és nem valós esemény leírása.',
  en: 'A fictional simulation. Events follow from the game\'s models; this is neither a forecast nor an account of real events.',
};

/** All scenarios, each with a disclaimer. */
export const SCENARIOS = DEFINITIONS.map((s) => (s.disclaimer ? s : { ...s, disclaimer: DEFAULT_DISCLAIMER }));

/** Game modes offered on the start screen, in display order. */
export const SCENARIO_KINDS = [
  { id: 'sandbox', label: { hu: 'Homokozó', en: 'Sandbox' }, describe: { hu: 'Szabadon indíthatsz bármilyen eseményt a Föld bármely pontján.', en: 'Trigger any event anywhere on Earth.' } },
  { id: 'crisis', label: { hu: 'Válságkezelés', en: 'Crisis management' }, describe: { hu: 'Ország, város vagy nemzetközi szervezet élén kezeled a kibontakozó válságot.', en: 'Lead a country, a city or an international organisation through an unfolding crisis.' } },
  { id: 'observer', label: { hu: 'Megfigyelő', en: 'Observer' }, describe: { hu: 'A világ magától él; te csak figyeled.', en: 'The world runs by itself; you watch.' } },
  { id: 'historical', label: { hu: 'Történelmi forgatókönyvek', en: 'Historical scenarios' }, describe: { hu: 'Dokumentált katasztrófák absztrakt, oktatási célú rekonstrukciója a mai világmodellen.', en: 'Abstract, educational reconstructions of documented disasters on today\'s world model.' } },
  { id: 'althistory', label: { hu: 'Alternatív történelem', en: 'Alternative history' }, describe: { hu: 'Mi történne, ha egy történelmi esemény ma, vagy másképp következne be?', en: 'What if a historical event happened today, or differently?' } },
];

export const scenarioById = (id) => SCENARIOS.find((s) => s.id === id) || null;

const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Finds a city by (English or Hungarian) name; prefers the given country, then the largest. Returns its index or −1. */
export function findCity(world, name, iso3) {
  const key = fold(name);
  let best = -1;
  for (let i = 0; i < world.cities.length; i++) {
    const c = world.cities[i];
    if (fold(c.name) !== key && !(c.nameHu && fold(c.nameHu) === key)) continue;
    if (iso3 && world.countries[c.country] && world.countries[c.country].iso3 === iso3) return i;
    if (best < 0 || c.pop > world.cities[best].pop) best = i;
  }
  return best;
}

/** Index of a country by ISO code or by the political simulator's id; −1 if unknown. */
export function findCountry(world, code) {
  if (world.byIso3 && world.byIso3[code] !== undefined) return world.byIso3[code];
  if (world.byGps && world.byGps[code] !== undefined) return world.byGps[code];
  return world.countries.findIndex((c) => c.iso3 === code);
}

/** The definition with a variant merged in (variant.steps replaces, variant.extraSteps appends). */
export function resolveVariant(def, variantId) {
  const v = variantId ? (def.variants || []).find((x) => x.id === variantId) : null;
  if (!v) return { ...def, variant: null };
  return {
    ...def,
    variant: v,
    config: { ...(def.config || {}), ...(v.config || {}) },
    steps: [...(v.steps || def.steps || []), ...(v.extraSteps || [])],
    focus: v.focus || def.focus,
  };
}

/** Resolves the player role of a definition to the form `config.player` uses. */
export function resolvePlayer(world, player) {
  if (!player) return null;
  if (player.kind === 'org') return { kind: 'org' };
  if (player.kind === 'country') {
    const id = findCountry(world, player.iso3);
    return id >= 0 ? { kind: 'country', id } : null;
  }
  if (player.kind === 'city') {
    const id = findCity(world, player.city, player.iso3);
    return id >= 0 ? { kind: 'city', id } : null;
  }
  return null;
}

/** Picks a fictional pathogen profile for a selector { agent?, role?, id? } from the epidemic module's list. */
export function pickPathogen(list, sel) {
  if (!Array.isArray(list) || !list.length || !sel) return null;
  if (sel.id) { const p = list.find((x) => x.id === sel.id); if (p) return p.id; }
  const score = (p) => (sel.role && p.role === sel.role ? 2 : 0) + (sel.agent && p.agent === sel.agent ? 1 : 0);
  let best = null, bestScore = 0;
  for (const p of list) { const s = score(p); if (s > bestScore) { best = p; bestScore = s; } }
  return best ? best.id : null;
}

/**
 * Checks a definition against a world and the loaded modules without starting anything.
 * @returns {string[]} problems (empty when the scenario can be played in full)
 */
export function validateScenario(def, { world, modules = [] } = {}) {
  const out = [];
  const owners = new Set(modules.map((m) => m.id));
  const commands = new Set(['spawn', 'config', 'link:political']);
  for (const m of modules) for (const c of Object.keys(m.commands || {})) commands.add(c);
  const check = (d, tag) => {
    if (d.player && !resolvePlayer(world, d.player)) out.push(`${tag}: player ${JSON.stringify(d.player)} not found in the world`);
    for (const s of d.steps || []) {
      if (!(s.day >= 0)) out.push(`${tag}: step without a valid day`);
      if (s.spawn) {
        const info = EVENT_TYPES[s.spawn];
        if (!info) out.push(`${tag}: unknown event type "${s.spawn}"`);
        else {
          if (!owners.has(info.module)) out.push(`${tag}: event type "${s.spawn}" needs module ${info.module}`);
          for (const k of Object.keys(s.params || {})) if (!info.params[k]) out.push(`${tag}: "${s.spawn}" has no parameter "${k}"`);
        }
        if (!(info && info.global) && !(Math.abs(s.lat) <= 90 && Math.abs(s.lon) <= 180)) out.push(`${tag}: "${s.spawn}" has no valid position`);
      } else if (s.command) {
        if (!commands.has(s.command)) out.push(`${tag}: command "${s.command}" is not provided by the loaded modules`);
        if (s.city && findCity(world, s.city, s.iso3) < 0) out.push(`${tag}: city "${s.city}" not found`);
        if (s.iso3 && !s.city && findCountry(world, s.iso3) < 0) out.push(`${tag}: country "${s.iso3}" not found`);
      } else if (!s.config) out.push(`${tag}: step is neither spawn, command nor config`);
    }
  };
  check(def, def.id);
  for (const v of def.variants || []) check(resolveVariant(def, v.id), `${def.id}/${v.id}`);
  return out;
}

/**
 * Starts a scenario.
 * @param {object} def       one of SCENARIOS
 * @param {object} o         { world, modules, seed, startDate, config, variantId }
 *                           seed / startDate / config given here override the definition's
 * @returns {import('../core/engine.js').Simulation}  with `sim.scenario = { id, variantId, skipped }`
 */
export function applyScenario(def, { world, modules, seed, startDate, config = {}, variantId = null } = {}) {
  const d = resolveVariant(def, variantId);
  const cfg = { ...(d.config || {}), ...config };
  const player = resolvePlayer(world, d.player);
  if (player) cfg.player = player;
  else if (d.player) cfg.player = null;
  const sim = createSimulation({
    world, modules,
    seed: seed !== undefined && seed !== null ? seed : d.seed ?? 1,
    startDate: startDate || d.startDate,
    config: cfg,
  });
  const skipped = [];
  let pathogens;
  for (const s of d.steps || []) {
    const atTick = Math.max(1, Math.round(s.day * TICKS_PER_DAY));
    const o = { atTick, by: 'scenario' };
    if (s.spawn) {
      const params = { ...(s.params || {}) };
      if (s.pathogen) {
        if (pathogens === undefined) pathogens = sim.has('epidemic.core') ? sim.query('epidemic.core', 'pathogens') : null;
        const id = pickPathogen(pathogens, s.pathogen);
        if (id) params.pathogenId = id;
      }
      const info = EVENT_TYPES[s.spawn];
      if (!info || !sim.has(info.module)) { skipped.push({ day: s.day, spawn: s.spawn, reason: 'module_missing' }); continue; }
      sim.command('spawn', { eventType: s.spawn, lat: s.lat, lon: s.lon, params, name: s.name }, o);
    } else if (s.command) {
      const payload = { ...(s.payload || {}) };
      if (s.city) {
        const id = findCity(world, s.city, s.iso3);
        if (id < 0) { skipped.push({ day: s.day, command: s.command, reason: 'city_not_found' }); continue; }
        payload.city = id;
      } else if (s.iso3) {
        const id = findCountry(world, s.iso3);
        if (id < 0) { skipped.push({ day: s.day, command: s.command, reason: 'country_not_found' }); continue; }
        payload.country = id;
      }
      sim.command(s.command, payload, o);
    } else if (s.config) {
      sim.command('config', s.config, o);
    }
  }
  /** Not part of the saved state: which scenario this run was started from. */
  sim.scenario = { id: def.id, variantId: d.variant ? d.variant.id : null, skipped };
  return sim;
}
