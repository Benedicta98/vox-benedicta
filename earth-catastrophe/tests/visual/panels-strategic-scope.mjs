// Country-scoped dashboards, inspector orders, and translation coverage of the raw keys that
// simulation modules put into event logs, command errors and enum options.
//   node tests/visual/panels-strategic-scope.mjs [port]
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), OUT = `${ROOT}tests/visual/out/`;
const port = process.argv[2] || '5312';
const src = [];
for (const d of ['sim/modules', 'sim/core']) for (const f of readdirSync(ROOT + d, { recursive: true })) if (String(f).endsWith('.js')) src.push(readFileSync(`${ROOT}${d}/${f}`, 'utf8'));
const all = src.join('\n');
const errs = [...new Set([...all.matchAll(/error: '([a-zA-Z_]+)'/g)].map((m) => m[1]))];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver|404|optional component/.test(m.text())) console.log(m.type(), m.text().slice(0, 300)); });
await page.goto(`http://localhost:${port}/index.html?seed=7`);
await page.waitForFunction(() => window.__ec && window.__ec.ready, null, { timeout: 90000 });
const r = await page.evaluate(async (errs) => {
  const { game, world } = window.__ec;
  game.setPaused(true);
  const { t } = await import('/app/src/i18n.js');
  const { errorText } = await import('/app/src/ui/panels/crisis.js');
  const { optionLabel } = await import('/app/src/ui/panels/layers.js');
  const { EVENT_TYPES } = await import('/app/src/ui/panels/common.js');
  const c = (n) => world.cities.find((x) => x.name === n) || world.cities[0];
  for (const [k, n] of [['earthquake', 'Tokyo'], ['epidemic', 'Osaka'], ['volcanic_eruption', 'Naples'], ['flood', 'Tokyo'], ['blackout', 'Tokyo'], ['wildfire', 'Los Angeles'], ['industrial_accident', 'Osaka'], ['drought', 'Lagos']]) game.command('spawn', { eventType: k, lat: c(n).lat, lon: c(n).lon, params: {} });
  for (let i = 0; i < 24 * 20; i++) game.sim.step();
  const kinds = new Set();
  for (const e of [...game.sim.events.active, ...game.sim.events.archive]) for (const l of e.log || []) kinds.add(l.k);
  const miss = (key) => t(key) === key;
  const opts = new Set();
  for (const e of Object.values(EVENT_TYPES)) for (const s of Object.values(e.params)) if (s.options) for (const o of s.options) if (!s.optionLabels && miss(`kit.opt.${o}`)) opts.add(o);
  return { jp: world.countries.findIndex((x) => x.iso3 === 'JPN'), kinds: [...kinds].filter((k) => miss(`events.k.${k}`)), errs: errs.filter((e) => miss(`crisis.error.${e}`)), sample: errorText(errs[0]), opts: [...opts].map((o) => `${o}→${optionLabel(null, o)}`) };
}, errs);
console.log(JSON.stringify(r, null, 1));
for (const id of ['weather', 'geology', 'epidemic', 'society', 'infrastructure']) {
  await page.evaluate(([id, jp]) => { const { shell } = window.__ec; shell.open(id); const s = document.querySelector('.ps-scope select'); s.value = String(jp); s.dispatchEvent(new Event('change')); }, [id, r.jp]);
  await page.waitForTimeout(700);
  await page.evaluate(() => { document.querySelector('#sheet-left .sheet-body').scrollTop = 330; });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}ps-d-jp-${id}.png` });
}
await page.evaluate((jp) => { const { game, world } = window.__ec, o = world.countries[jp]; game.select({ kind: 'country', id: jp, lat: o.lat, lon: o.lon }); }, r.jp);
await page.waitForTimeout(700);
await page.evaluate(() => { const d = document.querySelector('.ps-measures'); d.open = true; d.scrollIntoView(); });
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}ps-d-jp-inspector.png` });
// every country and city order with its default options: accepted, or refused with a readable reason
console.log(await page.evaluate(async (jp) => {
  const { game, world } = window.__ec, { errorText } = await import('/app/src/ui/panels/crisis.js');
  const seen = [], off = game.sim.signals && game.sim.signals.on ? game.sim.signals.on('command:applied', (x) => seen.push(`${x.command.type}: ${x.result && x.result.ok === false ? `${x.result.error} = ${errorText(x.result.error)}` : 'ok'}`)) : null;
  let n = 0; for (const b of document.querySelectorAll('.ps-measures .ps-cmd-head .btn')) { b.click(); n++; }
  game.sim.step(); if (typeof off === 'function') off();
  return `${n} orders\n` + (seen.length ? seen.join('\n') : [...document.querySelectorAll('.ps-cmd-result')].map((x) => x.textContent).join('\n'));
}, r.jp));
await browser.close();
