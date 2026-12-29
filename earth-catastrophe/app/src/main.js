// Boot sequence of the browser preview: load the world pack, start a game, create the
// views, mount the shell and the panels, then run the frame loop.
//
// Optional pieces (globe, local view, news desk, assistant, scenarios, panels) are loaded
// defensively: if one is missing or fails, the rest of the game still starts and the
// failure is reported in the console and on screen.

import { World } from '../../sim/world/world.js';
import { Game } from './game.js';
import { Shell } from './ui/shell.js';
import { setLang, registerStrings, t } from './i18n.js';

registerStrings('boot', {
  hu: {
    world: 'Világadatok betöltése…', modules: 'Szimulációs modulok indítása…', globe: 'Földgömb felépítése…',
    resume: 'Az előző futás visszajátszása…', resumeFailed: 'Az előző futást nem sikerült visszaállítani, új játék indult.', resumeLong: 'Az előző futás túl hosszú volt az önműködő visszaállításhoz, új játék indult. A mentéseid megmaradtak.',
    ui: 'Kezelőfelület…', failed: 'Az indítás nem sikerült: {msg}', missing: 'Hiányzó összetevő: {name}',
    noWebgl: 'A 3D megjelenítés nem indult el ezen az eszközön (WebGL nem érhető el). A szimuláció és a panelek működnek.',
    synthetic: 'A valós világadatcsomag nem érhető el, ezért egyszerűsített tesztvilág töltődött be.',
  },
  en: {
    world: 'Loading world data…', modules: 'Starting simulation modules…', globe: 'Building the globe…',
    resume: 'Replaying the previous run…', resumeFailed: 'The previous run could not be restored; a new game was started.', resumeLong: 'The previous run was too long to restore automatically; a new game was started. Your saves are kept.',
    ui: 'Interface…', failed: 'Start-up failed: {msg}', missing: 'Missing component: {name}',
    noWebgl: '3D rendering could not start on this device (WebGL unavailable). The simulation and panels still work.',
    synthetic: 'The real world data pack is not available, so a simplified test world was loaded.',
  },
});

const $ = (id) => document.getElementById(id);

function progress(key, fraction) {
  const s = $('boot-status'), b = $('boot-bar');
  if (s) s.textContent = t(key);
  if (b) b.style.width = `${Math.round(fraction * 100)}%`;
}

/** Dynamic import that reports instead of throwing. */
async function optional(path, name) {
  try {
    return await import(path);
  } catch (err) {
    console.warn(`[boot] optional component "${name}" not available:`, err && err.message);
    return null;
  }
}

function readOptions() {
  const q = new URLSearchParams(location.search);
  const opt = {};
  for (const [k, v] of q) opt[k] = v;
  return opt;
}

// A republished page reloads for everyone who has it open; the host keeps what snapshot() returned.
const RESUME_MAX_TICKS = 24 * 365 * 3;

async function boot(saved = {}) {
  const opts = readOptions();
  let lang = opts.lang === 'en' ? 'en' : 'hu';
  try {
    const stored = localStorage.getItem('ec.lang');
    if (!opts.lang && (stored === 'en' || stored === 'hu')) lang = stored;
  } catch { /* storage may be blocked */ }
  setLang(lang);

  progress('boot.world', 0.1);
  // The real data pack is built by tools/geodata. Without it (fresh checkout, or ?world=synthetic)
  // the small synthetic test world is used so the game still starts.
  let worldData = null;
  const notes = [];
  if (opts.world !== 'synthetic') {
    try {
      const res = await fetch('./data/world/world.json');
      if (res.ok) worldData = await res.json();
    } catch (err) {
      console.warn('[boot] world.json could not be loaded:', err && err.message);
    }
  }
  if (!worldData) {
    const { makeSyntheticWorldData } = await import('../../sim/world/synthetic.js');
    worldData = makeSyntheticWorldData();
    if (opts.world !== 'synthetic') notes.push(t('boot.synthetic'));
  }
  const world = new World(worldData);

  progress('boot.modules', 0.35);
  const [news, assistant, scenarios] = await Promise.all([
    optional('../../sim/news/index.js', 'news desk'),
    optional('../../sim/assistant/index.js', 'assistant'),
    optional('../../sim/scenarios/index.js', 'scenarios'),
  ]);
  const game = new Game({
    world,
    lang,
    observers: { NewsDesk: news && news.NewsDesk, Assistant: assistant && assistant.Assistant },
    scenarios: (scenarios && scenarios.SCENARIOS) || [],
    applyScenario: scenarios && scenarios.applyScenario,
  });
  game.on('lang', ({ lang: l }) => { try { localStorage.setItem('ec.lang', l); } catch { /* ignore */ } });
  const fresh = () => game.newGame({
    seed: opts.seed !== undefined ? opts.seed : opts.scenario ? undefined : 2030,
    scenarioId: opts.scenario || null,
    variantId: opts.variant || null,
    config: opts.mode ? { mode: opts.mode } : {},
  });
  const resumable = saved && saved.v === 1 && saved.seed !== undefined && Number.isFinite(saved.start) && saved.tick >= 0;
  if (resumable && saved.tick <= RESUME_MAX_TICKS) {
    try {
      game.resume(saved);
      while (game.sim.tick < saved.tick) {
        game.advance(Math.min(24 * 5, saved.tick - game.sim.tick));
        progress('boot.resume', 0.35 + 0.2 * (game.sim.tick / Math.max(1, saved.tick)));
        await new Promise((r) => setTimeout(r));
      }
    } catch (err) {
      console.warn('[boot] the previous run could not be resumed:', err && err.message);
      notes.push(t('boot.resumeFailed'));
      fresh();
    }
  } else {
    if (resumable) notes.push(t('boot.resumeLong'));
    fresh();
  }
  try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => game.resumeData()); } catch { /* no host */ }

  progress('boot.globe', 0.55);
  const ctx = { game, world, globe: null, local: null };
  const globeMod = await optional('./globe/index.js', 'globe');
  if (globeMod && globeMod.GlobeView) {
    try {
      ctx.globe = new globeMod.GlobeView($('globe-host'), { world, assetsBase: './app/assets/' });
      await ctx.globe.ready;
      ctx.globe.setSimulation(game.sim);
    } catch (err) {
      console.error('[boot] globe failed', err);
      ctx.globe = null;
      notes.push(t('boot.noWebgl'));
    }
  } else notes.push(t('boot.missing', { name: 'globe' }));

  const localMod = await optional('./cinematic/index.js', 'local view');
  if (localMod && localMod.LocalView) {
    try {
      ctx.local = new localMod.LocalView($('local-host'), { world, assetsBase: './app/assets/' });
    } catch (err) {
      console.error('[boot] local view failed', err);
      ctx.local = null;
    }
  }

  progress('boot.ui', 0.8);
  const shell = new Shell($('app'), ctx);
  const panels = await optional('./ui/panels/index.js', 'panels');
  if (panels && panels.registerPanels) await panels.registerPanels(shell, shell.ctx);

  wire(game, shell.ctx);
  for (const n of notes) shell.toast(n, 'warn');

  // frame loop
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(250, now - last);
    last = now;
    try {
      game.frame(dt);
      if (game.view === 'local' && ctx.local && ctx.local.isOpen) ctx.local.update(dt);
      else if (ctx.globe) ctx.globe.update(dt);
    } catch (err) {
      console.error('[frame]', err);
      game.setPaused(true);
      shell.toast(String(err && err.message ? err.message : err), 'bad');
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.addEventListener('resize', () => {
    if (ctx.globe) ctx.globe.resize();
    if (ctx.local && ctx.local.isOpen) ctx.local.resize();
  });

  // For automated checks and debugging.
  window.__ec = { game, shell, world, globe: ctx.globe, local: ctx.local, ready: true };
  progress('boot.ui', 1);
  $('boot').classList.add('is-done');
  setTimeout(() => { const b = $('boot'); if (b) b.remove(); }, 700);

  if (opts.panel) shell.open(opts.panel);
  if (opts.autoplay) game.setPaused(false);
  if (panels && panels.onReady) panels.onReady(shell, shell.ctx, opts);
}

/** Connects game events to the views. */
function wire(game, ctx) {
  const { globe, local } = ctx;
  const globeHost = $('globe-host'), localHost = $('local-host');

  game.on('sim', ({ sim }) => {
    if (globe) globe.setSimulation(sim);
    if (local && local.isOpen) local.setSimulation(sim);
  });
  game.on('layer', ({ layer }) => { if (globe) globe.setLayer(layer); });
  game.on('focus', (f) => {
    if (globe) globe.flyTo({ lat: f.lat, lon: f.lon, altitudeKm: f.altitudeKm });
  });
  game.on('select', ({ selection }) => { if (globe && globe.setSelection) globe.setSelection(selection); });

  if (globe) {
    globe.onPick = (pick) => {
      if (!pick) { game.select(null); return; }
      game.select(pick);
    };
  }

  const showLocal = () => {
    if (!local) { game.toast(t('boot.missing', { name: 'local view' }), 'warn'); game.view = 'globe'; game.emit('view', { view: 'globe' }); return; }
    const sel = game.selection;
    let lat, lon, eventId, cityId;
    if (sel) {
      lat = sel.lat; lon = sel.lon;
      if (sel.kind === 'event') eventId = sel.id;
      if (sel.kind === 'city') cityId = sel.id;
    } else if (globe && globe.getCamera) {
      const c = globe.getCamera();
      lat = c.lat; lon = c.lon;
    } else { lat = 0; lon = 0; }
    localHost.hidden = false;
    globeHost.hidden = true;
    local.open({ sim: game.sim, lat, lon, eventId, cityId });
    local.resize();
  };
  const hideLocal = () => {
    if (local && local.isOpen) local.close();
    localHost.hidden = true;
    globeHost.hidden = false;
    if (globe) globe.resize();
  };
  game.on('view', ({ view }) => (view === 'local' ? showLocal() : hideLocal()));
  if (local) local.onExit = () => game.setView('globe');
}

let started = false;
function start(saved) {
  if (started) return;
  started = true;
  boot(saved || {}).catch((err) => {
    console.error('[boot] failed', err);
    const s = $('boot-status');
    if (s) s.textContent = t('boot.failed', { msg: err && err.message ? err.message : String(err) });
  });
}
const hot = window.claude && window.claude.hot;
if (hot && hot.ready) {
  hot.ready(start);
  setTimeout(() => start(hot.data), 4000); // never wait for the host forever
} else {
  start(hot && hot.data);
}
