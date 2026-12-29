// End-to-end playtest of the integrated app in headless Chromium.
//   node tests/visual/play.mjs [port] [desktop|phone] [query]
// Starts its own dev server, plays a short session, saves screenshots to tests/visual/out/play-*.png
// and prints every console error. Exit code 1 if the page threw.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'tests', 'visual', 'out');
mkdirSync(OUT, { recursive: true });
const port = +(process.argv[2] || 5320);
const size = process.argv[3] === 'phone' ? { width: 412, height: 915, tag: 'phone' } : { width: 1440, height: 900, tag: 'desktop' };
const query = process.argv[4] || 'seed=7';

const server = spawn(process.execPath, [join(ROOT, 'tools', 'dev-server.js'), String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1, hasTouch: size.tag === 'phone', isMobile: size.tag === 'phone' });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (!/GPU stall|WebGL|GL Driver|swiftshader|Automatic fallback/i.test(t)) errors.push(`[${m.type()}] ${t.slice(0, 300)}`); } });
  page.on('pageerror', (e) => { failed = true; errors.push(`[pageerror] ${String(e.stack || e).slice(0, 600)}`); });
  page.on('requestfailed', (r) => errors.push(`[requestfailed] ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`[${r.status()}] ${r.url()}`); });
  const shot = async (name) => { await page.screenshot({ path: join(OUT, `play-${size.tag}-${name}.png`) }); console.log('shot', name); };
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/index.html?${query}`);
  await page.waitForFunction(() => window.__ec && window.__ec.ready, null, { timeout: 120000 });
  console.log('ready in', Date.now() - t0, 'ms');
  await page.waitForTimeout(2500);
  await shot('01-start');
  const info = await page.evaluate(() => {
    const { game, shell, globe, local } = window.__ec;
    return {
      modules: game.sim.modules.length, tick: game.sim.tick, date: game.sim.date.toISOString(), seed: game.sim.state.seed,
      globe: !!globe, local: !!local, desk: !!game.desk, assistant: !!game.assistant, scenarios: game.scenarios.length,
      panels: [...shell.panels.keys ? shell.panels.keys() : Object.keys(shell.panels || {})],
    };
  });
  console.log('info', JSON.stringify(info));
  // run 40 days at high speed
  await page.evaluate(async () => {
    const { game } = window.__ec;
    game.advance ? game.advance(24 * 40) : game.sim.step(24 * 40);
  });
  await page.waitForTimeout(1500);
  await shot('02-after-40-days');
  // a great earthquake off Sumatra, then two more days
  const ev = await page.evaluate(() => {
    const { game } = window.__ec;
    game.spawn('earthquake', 3.3, 95.8, { magnitude: 9.1, depthKm: 25, faultType: 'thrust' });
    game.advance(24 * 2);
    game.focus(3.3, 95.8, 3500);
    const evs = game.sim.events.active.map((e) => `${e.type}:${e.phase}:${Math.round(e.impact.deaths)}`);
    return { active: evs.length, big: evs.filter((x) => /earthquake|tsunami/.test(x)).slice(0, 6), stories: game.desk ? (typeof game.desk.stories === 'function' ? game.desk.stories() : game.desk.stories).length : -1 };
  });
  console.log('after quake', JSON.stringify(ev));
  await page.waitForTimeout(3500);
  await shot('03-sumatra');
  // open each registered panel in turn
  const ids = await page.evaluate(() => { const { shell } = window.__ec; return [...shell.panels.keys()]; });
  for (const id of ids) {
    const ok = await page.evaluate((pid) => { const { shell } = window.__ec; try { shell.open(pid); return true; } catch (e) { return String(e); } }, id);
    await page.waitForTimeout(700);
    await shot(`panel-${id}`);
    if (ok !== true) errors.push(`[open ${id}] ${ok}`);
    await page.evaluate((pid) => { const { shell } = window.__ec; try { shell.close(pid); } catch { /* ignore */ } }, id);
  }
  // the data-source credits must be visible in the settings panel (licence condition)
  const credits = await page.evaluate(async () => {
    const { shell } = window.__ec;
    shell.open('settings');
    await new Promise((r) => setTimeout(r, 1200));
    const rows = [...document.querySelectorAll('.credit')];
    if (rows[0]) rows[0].scrollIntoView({ block: 'start' });
    return rows.map((r) => r.querySelector('strong').textContent.slice(0, 40));
  });
  console.log('credits', credits.length, JSON.stringify(credits.slice(0, 3)));
  if (credits.length < 6) { failed = true; errors.push('[credits] data-source list missing from the settings panel'); }
  await shot('06-credits');
  await page.evaluate(() => window.__ec.shell.close('settings'));
  // local cinematic view of the hardest-hit city
  const local = await page.evaluate(() => {
    const { game, local } = window.__ec;
    if (!local) return 'no local view';
    const ev = game.sim.events.active.filter((e) => e.type === 'earthquake').sort((a, b) => b.impact.deaths - a.impact.deaths)[0];
    const city = ev && Object.entries(ev.cityDeaths).sort((a, b) => b[1] - a[1])[0];
    if (!city) return 'no city';
    const c = game.world.cities[+city[0]];
    game.select({ kind: 'city', id: c.id, lat: c.lat, lon: c.lon });
    game.setView('local');
    return `local view of ${c.name}: open=${local.isOpen}, describe=${JSON.stringify(local.describe && local.describe()).slice(0, 300)}`;
  });
  console.log(local);
  await page.waitForTimeout(5000);
  await shot('04-local');
  await page.evaluate(() => window.__ec.game.setView('global'));
  await page.waitForTimeout(1500);
  await shot('05-back');
  // a reload must bring the same run back (the host hands the page what snapshot() returned)
  const before = await page.evaluate(() => { const { game } = window.__ec; return { data: game.resumeData(), hash: game.sim.hash(), tick: game.sim.tick }; });
  const page2 = await browser.newPage({ viewport: { width: size.width, height: size.height } });
  page2.on('pageerror', (e) => { failed = true; errors.push(`[pageerror on resume] ${String(e.stack || e).slice(0, 400)}`); });
  await page2.addInitScript((data) => { window.claude = { hot: { data, ready(fn) { setTimeout(() => fn(data), 50); }, snapshot(fn) { window.__snapshot = fn; } } }; }, before.data);
  const t1 = Date.now();
  await page2.goto(`http://127.0.0.1:${port}/index.html`);
  await page2.waitForFunction(() => window.__ec && window.__ec.ready, null, { timeout: 180000 });
  const after = await page2.evaluate(() => { const { game } = window.__ec; return { hash: game.sim.hash(), tick: game.sim.tick, snap: typeof window.__snapshot === 'function' && window.__snapshot().tick, stories: game.desk.stories.length || 0 }; });
  const same = after.hash === before.hash && after.tick === before.tick && after.snap === before.tick;
  console.log(`resume: ${same ? 'identical state' : 'DIFFERENT'} at tick ${after.tick} (${before.data.orders.length} orders, ${Date.now() - t1} ms)`);
  if (!same) { failed = true; errors.push(`[resume] before ${JSON.stringify({ h: before.hash, t: before.tick })} after ${JSON.stringify(after)}`); }
  await page2.close();
} catch (e) {
  failed = true;
  errors.push(`[script] ${String(e.stack || e).slice(0, 800)}`);
} finally {
  await browser.close();
  server.kill();
}
const uniq = [...new Set(errors)];
console.log(uniq.length ? `${uniq.length} problem(s):\n  ${uniq.slice(0, 40).join('\n  ')}` : 'no console errors');
process.exit(failed ? 1 : 0);
