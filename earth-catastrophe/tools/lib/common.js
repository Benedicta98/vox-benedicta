// Shared helpers of the headless tools (tools/cli.js, tools/bridge-server.js):
// argument parsing, loading the world pack and the module set, spawn specs, formatting.
// Node built-ins only.

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Simulation } from '../../sim/core/engine.js';
import { EVENT_TYPES } from '../../sim/core/event-types.js';
import { World } from '../../sim/world/world.js';

export const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const DEFAULT_WORLD_PATH = fileURLToPath(new URL('../../data/world/world.json', import.meta.url));
export const DEFAULT_START = '2030-01-01T00:00:00Z';

/**
 * Minimal argument parser: `--key value`, `--key=value`, `--flag`, repeated keys and
 * several values after one key (`--spawn a b c`) are collected into arrays.
 * @returns {{ _: string[], flags: Record<string, string[]> }}
 */
export function parseArgs(argv) {
  const out = { _: [], flags: {} };
  let key = null;
  for (const tok of argv) {
    if (tok.startsWith('--') && tok.length > 2) {
      const eq = tok.indexOf('=');
      key = eq > 0 ? tok.slice(2, eq) : tok.slice(2);
      if (!out.flags[key]) out.flags[key] = [];
      if (eq > 0) out.flags[key].push(tok.slice(eq + 1));
    } else if (key) {
      out.flags[key].push(tok);
    } else {
      out._.push(tok);
    }
  }
  return out;
}

/** First value of a flag (or the default). A flag without a value yields `true`. */
export function flag(args, name, def) {
  const v = args.flags[name];
  if (!v) return def;
  return v.length ? v[0] : true;
}

export function numFlag(args, name, def) {
  const v = flag(args, name, undefined);
  if (v === undefined || v === true) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`--${name} needs a number, got "${v}"`);
  return n;
}

export function listFlag(args, name) {
  return args.flags[name] || [];
}

/** `--seed`: numbers stay numbers, anything else is used as a string seed. */
export function seedFlag(args, def) {
  const v = flag(args, 'seed', undefined);
  if (v === undefined || v === true) return def;
  const n = Number(v);
  return Number.isFinite(n) ? n : String(v);
}

/** `--config`: inline JSON or a path to a JSON file. */
export function configFlag(args) {
  const v = flag(args, 'config', undefined);
  if (v === undefined || v === true) return {};
  const text = String(v).trim().startsWith('{') ? String(v) : readFileSync(resolve(String(v)), 'utf8');
  const cfg = JSON.parse(text);
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) throw new Error('--config must be a JSON object');
  return cfg;
}

/**
 * World pack: `--world <path>`, `--world synthetic` (the small invented test world), or
 * by default data/world/world.json. If the default pack has not been built yet the
 * synthetic world is used and a warning is printed.
 * @returns {Promise<{ world: World, label: string }>}
 */
export async function loadWorldArg(arg, warn = (m) => process.stderr.write(m + '\n')) {
  const synthetic = async (label) => {
    const { makeSyntheticWorldData } = await import('../../sim/world/synthetic.js');
    return { world: new World(makeSyntheticWorldData()), label };
  };
  if (arg === 'synthetic') return synthetic('synthetic test world');
  if (!arg || arg === true || arg === 'default') {
    if (!existsSync(DEFAULT_WORLD_PATH)) {
      warn('warning: data/world/world.json not found (run `npm run geodata`) — using the synthetic test world');
      return synthetic('synthetic test world (real pack missing)');
    }
    const { loadWorld } = await import('../../sim/world/load-node.js');
    return { world: loadWorld(), label: 'data/world/world.json' };
  }
  const path = resolve(String(arg));
  return { world: new World(JSON.parse(readFileSync(path, 'utf8'))), label: path };
}

/**
 * Module set: by default `defaultModules()` from sim/index.js; `--modules none`; or
 * `--modules a.js,b.js` — ES module files whose default export (or `modules` export) is a
 * module object or an array of them (this is also how mods are loaded headless).
 */
export async function loadModulesArg(arg, warn = (m) => process.stderr.write(m + '\n')) {
  if (arg === 'none') return [];
  if (!arg || arg === true || arg === 'default') {
    const { defaultModules } = await import('../../sim/index.js');
    const mods = defaultModules();
    if (!mods.length) warn('warning: the default module set is empty — nothing will happen in this world');
    return mods;
  }
  const out = [];
  for (const p of String(arg).split(',').map((s) => s.trim()).filter(Boolean)) {
    const ns = await import(pathToFileURL(resolve(p)).href);
    const exp = ns.default ?? ns.modules;
    if (!exp) throw new Error(`${p}: expected a default export or a "modules" export`);
    for (const m of Array.isArray(exp) ? exp : [exp]) out.push(m);
  }
  return out;
}

/**
 * Parses a spawn spec:  type@place[:params][@day]
 *   place   "lat,lon" or a place name known to the world pack ("Tokyo", "Etna", "Japan")
 *   params  JSON object or key=value pairs:  {"magnitude":8.2}  |  magnitude=8.2,depthKm=20
 *   day     simulated day (fractions allowed) at which it happens; default: first tick
 * Examples:  earthquake@35.6,139.7:{"magnitude":8.2}@3     flood@Budapest:depthM=4@1.5
 */
export function parseSpawnSpec(spec, world) {
  const at = spec.indexOf('@');
  if (at <= 0) throw new Error(`Bad spawn spec "${spec}" — expected type@lat,lon[:params][@day]`);
  const eventType = spec.slice(0, at);
  if (!EVENT_TYPES[eventType]) throw new Error(`Unknown event type "${eventType}" in spawn spec (known: ${Object.keys(EVENT_TYPES).join(', ')})`);
  let rest = spec.slice(at + 1);
  let params = {}, day = 0;
  const colon = rest.indexOf(':');
  let placeStr;
  if (colon >= 0) {
    placeStr = rest.slice(0, colon);
    let p = rest.slice(colon + 1);
    if (p.startsWith('{')) {
      let depth = 0, inStr = false, end = -1;
      for (let i = 0; i < p.length; i++) {
        const ch = p[i];
        if (inStr) { if (ch === '\\') i++; else if (ch === '"') inStr = false; continue; }
        if (ch === '"') inStr = true;
        else if (ch === '{') depth++;
        else if (ch === '}' && --depth === 0) { end = i; break; }
      }
      if (end < 0) throw new Error(`Unbalanced JSON in spawn spec "${spec}"`);
      params = JSON.parse(p.slice(0, end + 1));
      p = p.slice(end + 1);
      if (p.startsWith('@')) day = Number(p.slice(1));
      else if (p) throw new Error(`Unexpected "${p}" after the parameters in spawn spec "${spec}"`);
    } else {
      const lastAt = p.lastIndexOf('@');
      if (lastAt >= 0) { day = Number(p.slice(lastAt + 1)); p = p.slice(0, lastAt); }
      for (const pair of p.split(',').filter(Boolean)) {
        const eq = pair.indexOf('=');
        if (eq <= 0) throw new Error(`Bad parameter "${pair}" in spawn spec "${spec}" (use key=value)`);
        const raw = pair.slice(eq + 1);
        const n = Number(raw);
        params[pair.slice(0, eq)] = raw === 'true' ? true : raw === 'false' ? false : raw !== '' && Number.isFinite(n) ? n : raw;
      }
    }
  } else {
    const lastAt = rest.lastIndexOf('@');
    if (lastAt >= 0) { day = Number(rest.slice(lastAt + 1)); rest = rest.slice(0, lastAt); }
    placeStr = rest;
  }
  if (!Number.isFinite(day) || day < 0) throw new Error(`Bad day in spawn spec "${spec}"`);
  let lat, lon, placeName = '';
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(placeStr);
  if (m) { lat = Number(m[1]); lon = Number(m[2]); } else {
    const place = world && world.findPlace(placeStr);
    if (!place) throw new Error(`Unknown place "${placeStr}" in spawn spec "${spec}" (use lat,lon)`);
    lat = place.lat; lon = place.lon; placeName = place.name;
  }
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 360)) throw new Error(`Coordinates out of range in spawn spec "${spec}"`);
  return { eventType, lat, lon, params, day, atTick: Math.max(1, Math.round(day * 24)), placeName };
}

/** Loads sim/scenarios on demand (it pulls in the complete module set). */
const loadScenarios = () => import('../../sim/scenarios/index.js');

/**
 * Starts a new game, optionally from a scenario.
 * @param {object} o { world, modules, seed, startDate, config, scenario: 'id' | 'id/variant', variant }
 * @returns {Promise<{ sim, initialConfig }>}
 */
export async function startGame({ world, modules, seed, startDate, config = {}, scenario, variant }) {
  let sim;
  if (scenario) {
    const { applyScenario, scenarioById, SCENARIOS } = await loadScenarios();
    const [id, v] = String(scenario).split('/');
    const variantId = variant || v || null;
    const def = scenarioById(id);
    if (!def) throw new Error(`Unknown scenario "${id}" (known: ${SCENARIOS.map((s) => s.id).join(', ')})`);
    if (variantId && !(def.variants || []).some((x) => x.id === variantId)) {
      throw new Error(`Scenario "${id}" has no variant "${variantId}" (known: ${(def.variants || []).map((x) => x.id).join(', ') || 'none'})`);
    }
    sim = applyScenario(def, { world, modules, seed, startDate, config, variantId });
  } else {
    sim = Simulation.create({ world, modules, seed: seed ?? 1, startDate: startDate || DEFAULT_START, config });
  }
  return { sim, initialConfig: JSON.parse(JSON.stringify(sim.config)) };
}

/** Scenario list for menus: [{ id, kind, title, summary, startDate, variants }]. */
export async function scenarioList() {
  const { SCENARIOS } = await loadScenarios();
  return SCENARIOS.map((s) => ({
    id: s.id, kind: s.kind, title: s.title, summary: s.summary || null, startDate: s.startDate || null, disclaimer: s.disclaimer,
    variants: (s.variants || []).map((v) => ({ id: v.id, title: v.title })),
  }));
}

/** New games for the bridge server on an already loaded world and module set. */
export function createGameFactory(world, modules) {
  return {
    create: (o = {}) => startGame({
      world, modules, scenario: o.scenario, variant: o.variant, seed: o.seed ?? undefined, startDate: o.startDate,
      config: o.config && typeof o.config === 'object' ? o.config : {},
    }),
    scenarios: scenarioList,
  };
}

/**
 * Builds a fresh simulation from the common flags:
 *   --scenario ID[/VARIANT]  --variant ID  --seed N  --start ISO  --config json|file
 *   --world path|synthetic  --modules default|none|files  --spawn spec…
 */
export async function createSimFromArgs(args, { warn } = {}) {
  const { world, label } = await loadWorldArg(flag(args, 'world'), warn);
  const modules = await loadModulesArg(flag(args, 'modules'), warn);
  const text = (name) => { const v = flag(args, name); return v && v !== true ? String(v) : undefined; };
  const { sim, initialConfig } = await startGame({
    world, modules, seed: seedFlag(args, undefined), startDate: text('start'), config: configFlag(args), scenario: text('scenario'), variant: text('variant'),
  });
  if (sim.scenario && sim.scenario.skipped.length && warn) warn(`warning: ${sim.scenario.skipped.length} scenario step(s) skipped: ${sim.scenario.skipped.map((s) => `${s.spawn || s.command} (${s.reason})`).join(', ')}`);
  const spawns = [];
  for (const spec of listFlag(args, 'spawn')) {
    const s = parseSpawnSpec(spec, world);
    sim.command('spawn', { eventType: s.eventType, lat: s.lat, lon: s.lon, params: s.params }, { atTick: s.atTick, by: 'scenario' });
    spawns.push(s);
  }
  return { sim, world, modules, worldLabel: label, initialConfig, spawns };
}

/** Loads a save file and restores it with the world/modules chosen by the flags. */
export async function restoreSimFromArgs(args, savePath, { warn } = {}) {
  let save = JSON.parse(readFileSync(resolve(savePath), 'utf8'));
  if (save && save.kind === 'save' && save.save) save = save.save; // downloaded from the bridge
  const { world, label } = await loadWorldArg(flag(args, 'world') ?? (save.meta && save.meta.worldArg), warn);
  const modules = await loadModulesArg(flag(args, 'modules') ?? (save.meta && save.meta.modulesArg), warn);
  const sim = Simulation.restore(save, { world, modules });
  if (save.meta && save.meta.scenario) sim.scenario = save.meta.scenario;
  return { sim, save, world, modules, worldLabel: label };
}

// ---- formatting ------------------------------------------------------------------------

export function fmtInt(x) {
  return Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function fmtUsd(x) {
  const a = Math.abs(x);
  if (a >= 1e12) return `$${(x / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(x / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(x / 1e6).toFixed(1)}M`;
  return `$${fmtInt(x)}`;
}

export function sumArray(arr) {
  let t = 0;
  for (let i = 0; i < arr.length; i++) t += arr[i];
  return t;
}

export function isoOf(sim, tick = sim.tick) {
  return new Date(sim.state.startEpochMs + tick * 3600000).toISOString();
}
