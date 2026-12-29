// Opens every strategic panel in headless Chromium, checks for errors, overflow and leaked
// raw keys, and takes screenshots. Usage (dev server running):
//   node tests/visual/panels-strategic.mjs [port] [d|m|all] [lang] [panel,panel…]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const [port = '5312', which = 'all', lang = 'hu', only = ''] = process.argv.slice(2);
const PANELS = only ? only.split(',').filter((x) => x !== 'flows' && x !== 'inspector') : ['toolbox', 'crisis', 'events', 'layers', 'weather', 'geology', 'epidemic', 'society', 'infrastructure', 'scenarios', 'settings'];
const SIZES = { d: { width: 1440, height: 900 }, m: { width: 412, height: 915 } };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;

for (const size of which === 'all' ? ['d', 'm'] : [which]) {
  const page = await browser.newPage({ viewport: SIZES[size], deviceScaleFactor: 1, hasTouch: size === 'm', isMobile: size === 'm' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror ${e.stack || e.message}`));
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver|404|optional component/.test(m.text())) errors.push(`${m.type()} ${m.text()}`); });
  if (process.env.NO_GLOBE) await page.route('**/app/src/globe/index.js', (r) => r.abort());
  await page.goto(`http://localhost:${port}/index.html?seed=7`);
  await page.waitForFunction(() => window.__ec && window.__ec.ready, null, { timeout: 90000 });
  const ids = await page.evaluate(async (lang) => {
    const { game, world } = window.__ec;
    const { setLang } = await import('/app/src/i18n.js');
    if (lang !== 'hu') { setLang(lang); game.setLang(lang); }
    game.setPaused ? game.setPaused(true) : (game.paused = true);
    const sim = game.sim, city = (n) => world.cities.find((c) => c.name === n) || world.cities[0];
    const spawn = (type, c, params) => game.command('spawn', { eventType: type, lat: c.lat, lon: c.lon, params });
    spawn('earthquake', city('Tokyo'), { magnitude: 8.3 });
    spawn('epidemic', city('Lagos'), {});
    spawn('volcanic_eruption', city('Naples'), {});
    spawn('tropical_cyclone', { lat: 17, lon: -68 }, {});
    spawn('blackout', city('São Paulo'), {});
    for (let i = 0; i < 24 * 25; i++) sim.step();
    spawn('earthquake', city('Lima'), { magnitude: 7.9 });
    spawn('tropical_cyclone', { lat: 17, lon: 128 }, {});
    for (let i = 0; i < 30; i++) sim.step();
    return { events: sim.events.active.map((e) => `${e.id}:${e.type}:${e.phase}`), big: sim.events.active.slice().sort((a, b) => b.severity - a.severity)[0]?.id, jp: world.countries.findIndex((c) => c.iso3 === 'JPN'), tokyo: city('Tokyo').id };
  }, lang);
  console.log(size, 'tick state', ids.events.length, 'events');
  await page.evaluate(() => { const g = window.__ec.game; g.setPaused ? g.setPaused(false) : (g.paused = false); });
  const inspect = async (name, sel) => {
    await page.waitForTimeout(900);
    const r = await page.evaluate((sel) => {
      const root = document.querySelector(sel);
      if (!root) return { missing: true };
      const out = { overflow: [], raw: [], height: root.scrollHeight };
      const b = root.getBoundingClientRect();
      for (const el of root.querySelectorAll('*')) {
        const q = el.getBoundingClientRect();
        if (q.width && (q.right > b.right + 1 || q.left < b.left - 1)) out.overflow.push(`${el.tagName}.${el.className}`.slice(0, 80));
      }
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const s = w.currentNode.data; if (/\b[a-z]+\.[a-zA-Z][\w.]+\b/.test(s) && !/https?:|\.hu|\.org|\.gov|\.com/.test(s) || /undefined|NaN|\bnull\b|\[object/.test(s) || /^[a-z]+(_[a-z]+)+$/.test(s.trim())) out.raw.push(s.slice(0, 80)); }
      return out;
    }, sel);
    if (r.missing || r.overflow.length || r.raw.length) { bad++; console.log('  !!', name, JSON.stringify({ ...r, overflow: (r.overflow || []).slice(0, 5) })); }
    await page.screenshot({ path: `${OUT}ps-${size}-${lang}-${name}.png` });
    return r;
  };
  for (const id of PANELS) {
    await page.evaluate((id) => { const { shell, game } = window.__ec; game.select(null); shell.open(id); }, id);
    await inspect(id, '#sheet-left .sheet-body');
    await page.evaluate(() => { const b = document.querySelector('#sheet-left .sheet-body'); if (b) b.scrollTop = b.clientHeight * 0.9; });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}ps-${size}-${lang}-${id}-2.png` });
  }
  if (!only || only.includes('inspector')) {
    for (const [name, sel] of [['city', { kind: 'city', id: ids.tokyo }], ['country', { kind: 'country', id: ids.jp }], ['event', { kind: 'event', id: ids.big }], ['volcano', { kind: 'volcano', id: 0 }], ['point', { kind: 'point', lat: 47.2, lon: 19.3 }]]) {
      await page.evaluate(([s]) => { const { shell, game, world } = window.__ec; shell.close(); const o = s.kind === 'city' ? world.cities[s.id] : s.kind === 'country' ? world.countries[s.id] : s.kind === 'volcano' ? world.volcanoes[s.id] : s.kind === 'event' ? game.sim.events.get(s.id) : s; game.select({ ...s, lat: s.lat ?? o.lat, lon: s.lon ?? o.lon }); }, [sel]);
      await inspect(`inspector-${name}`, '#sheet-right .sheet-body');
    }
  }
  if (!only || only.includes('flows')) {
    // role, orders, event detail, chains, toolbox form + placement, scenario detail, saves
    const step = async (name, fn, arg, sel = '#sheet-left .sheet-body') => { await page.evaluate(fn, arg); await inspect(name, sel); };
    await page.evaluate(() => { const { game } = window.__ec; game.select(null); game.setPaused(true); });
    await step('role-country', async (jp) => { const { game, shell } = window.__ec; game.command('config', { player: { kind: 'country', id: jp }, mode: 'crisis' }); game.sim.step(); game.setPaused(false); shell.close(); shell.open('crisis'); }, ids.jp);
    for (let i = 1; i < 4; i++) {
      const more = await page.evaluate((i) => { const b = document.querySelectorAll('#sheet-left .tabs button')[i]; if (b) b.click(); return !!b; }, i);
      if (!more) break;
      await inspect(`role-tab${i}`, '#sheet-left .sheet-body');
      const pressed = i === 1 && await page.evaluate(() => { const b = [...document.querySelectorAll('.ps-cmd-head .btn')].find((x) => !x.disabled); if (b) b.click(); return !!b; });
      if (pressed) await inspect('role-ordered', '#sheet-left .sheet-body');
    }
    await step('event-detail', (id) => { const { game, shell } = window.__ec; const ev = game.sim.events.active.filter((e) => e.type === 'earthquake').sort((a, b) => b.severity - a.severity)[0] || game.sim.events.get(id); shell.open('events'); game.focusEvent(ev); }, ids.big);
    for (let i = 1; i < 3; i++) await step(`events-tab${i}`, (i) => { const b = document.querySelectorAll('#sheet-left .tabs button')[i]; if (b) b.click(); }, i);
    await step('form', () => { const { game, shell } = window.__ec; game.select(null); shell.open('toolbox'); const b = document.querySelectorAll('#sheet-left .ps-tile')[0]; if (b) b.click(); });
    await page.evaluate(() => { const b = document.querySelector('#sheet-left .sheet-body'); b.scrollTop = 500; });
    await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}ps-${size}-${lang}-form-2.png` });
    const n0 = await page.evaluate(() => window.__ec.game.sim.state.commands.seq);
    await page.evaluate(() => { const b = [...document.querySelectorAll('#sheet-left .btn--primary')][0]; b.click(); });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}ps-${size}-${lang}-placing.png` });
    const at = size === 'm' ? [230, 420] : [800, 420];
    if (size === 'm') await page.touchscreen.tap(...at); else await page.mouse.click(...at);
    await page.waitForTimeout(700);
    if (!process.env.NO_GLOBE) console.log('  placed by tap:', await page.evaluate((n) => window.__ec.game.sim.state.commands.seq > n, n0));
    await step('scenario-detail', () => { const { shell } = window.__ec; window.__ec.game.select(null); shell.open('scenarios'); const c = document.querySelectorAll('.ps-chips .ps-chip')[1]; if (c) c.click(); const k = document.querySelector('.ps-card'); if (k) k.click(); });
    await step('scenario-free', () => { document.querySelector('#sheet-left .ps-form-head .icon-btn')?.click(); const c = document.querySelectorAll('.ps-chips .ps-chip'); c[c.length - 1].click(); });
    await page.evaluate(() => { const { game, shell } = window.__ec; game.setPaused(true); shell.open('settings'); [...document.querySelectorAll('#sheet-left .btn--primary')].find((b) => b.querySelector('svg'))?.click(); });
    await page.waitForTimeout(3000);
    await page.evaluate(() => { const b = document.querySelector('.ps-text'); b.scrollIntoView({ block: 'center' }); b.parentElement.querySelector('.btn').click(); });
    await page.waitForFunction(() => document.querySelector('.ps-text').value.length > 1000, null, { timeout: 60000 });
    await inspect('settings-saved', '#sheet-left .sheet-body');
    console.log('  save text:', await page.evaluate(() => { const v = document.querySelector('.ps-text').value; try { return `${v.length} characters, starts ${v.slice(0, 12)}`; } catch (e) { return `unreadable (${v.length})`; } }));
    // round trip: run on, load the text, and the clock must be back where the text was made
    const t1 = await page.evaluate(() => window.__ec.game.sim.tick);
    await page.evaluate(() => { const { game } = window.__ec; for (let i = 0; i < 48; i++) game.sim.step(); const b = document.querySelector('.ps-text'); b.parentElement.querySelectorAll('.btn')[2].click(); });
    await page.waitForFunction(() => document.querySelector('#modal-host .btn--primary'), null, { timeout: 60000 });
    await page.evaluate(() => document.querySelector('#modal-host .btn--primary').click());
    const back = await page.waitForFunction((t1) => window.__ec.game.sim.tick === t1, t1, { timeout: 60000 }).then(() => true, () => false);
    if (!back) bad++;
    console.log('  loaded from text at the same hour:', back, await page.evaluate((t1) => [t1, window.__ec.game.sim.tick, window.__ec.game.paused], t1));
    // start a scenario
    await page.evaluate(() => { const { shell } = window.__ec; shell.open('scenarios'); document.querySelectorAll('.ps-chips .ps-chip')[0].click(); document.querySelector('.ps-card').click(); document.querySelector('.ps-start .btn').click(); });
    await page.waitForFunction(() => document.querySelector('#modal-host .btn--primary'), null, { timeout: 60000 });
    await page.evaluate(() => document.querySelector('#modal-host .btn--primary').click());
    await page.waitForTimeout(5000);
    console.log('  scenario running:', await page.evaluate(() => { const g = window.__ec.game; return `${g.scenario && g.scenario.id}, tick ${g.sim.tick}, player ${JSON.stringify(g.sim.config.player)}`; }));
    await page.evaluate(() => { const { shell } = window.__ec; if (!shell.isOpen('crisis')) shell.open('crisis'); });
    await inspect('scenario-running', '#sheet-left .sheet-body');
  }
  const mine = [...new Set(errors)];
  console.log(size, 'console errors/warnings:', mine.length); for (const e of mine.slice(0, 20)) console.log('   ', e.slice(0, 500));
  bad += mine.length;
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} findings` : 'clean');
