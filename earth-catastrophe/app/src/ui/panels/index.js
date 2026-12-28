// Panel registry: loads every panel module and lets it register with the shell.
//
// A panel module exports `register(shell, ctx)` (calls shell.registerPanel one or more
// times) and may export `onReady(shell, ctx, opts)` (runs once after the first frame; opts
// are the URL query options). Modules are loaded defensively — a missing or broken panel
// is reported in the console and the rest of the interface still starts.
//
// Dock layout (slot 'left'), by group:
//   1  act        toolbox (10), crisis (20)
//   2  situation  events (10), layers (20), weather (30), geology (40), epidemic (50),
//                 society (60), infrastructure (70)
//   3  record     archive (10), compare (20), assistant (30)
//   4  system     scenarios (10), settings (20)
// Fixed slots: inspector ('right'), timeline ('bottom'), news ('pip').

const MODULES = [
  'toolbox', 'crisis', 'events', 'layers', 'weather', 'geology', 'epidemic', 'society', 'infrastructure', 'inspector',
  'timeline', 'news', 'archive', 'compare', 'assistant', 'scenarios', 'settings',
];

const loaded = [];

export async function registerPanels(shell, ctx) {
  const mods = await Promise.all(MODULES.map(async (name) => {
    try {
      return { name, mod: await import(`./${name}.js`) };
    } catch (err) {
      console.warn(`[panels] "${name}" not available:`, err && err.message);
      return { name, mod: null };
    }
  }));
  for (const { name, mod } of mods) {
    if (!mod || typeof mod.register !== 'function') continue;
    try {
      mod.register(shell, ctx);
      loaded.push({ name, mod });
    } catch (err) {
      console.error(`[panels] "${name}" failed to register`, err);
    }
  }
}

export function onReady(shell, ctx, opts) {
  for (const { name, mod } of loaded) {
    if (typeof mod.onReady !== 'function') continue;
    try { mod.onReady(shell, ctx, opts || {}); } catch (err) { console.error(`[panels] "${name}" onReady failed`, err); }
  }
}
