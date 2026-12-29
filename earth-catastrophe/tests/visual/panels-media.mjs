// Visual and behavioural check of the media panels (timeline, news, archive, compare, assistant).
//   node tools/dev-server.js 5313 &
//   node tests/visual/panels-media.mjs [desktop|phone] [scenario query]
// Screenshots go to tests/visual/out/. Exits 1 when a check fails or a panel logs an error.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');

const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const which = process.argv[2] || 'desktop';
const phone = which === 'phone';
const base = process.env.EC_URL || 'http://127.0.0.1:5313/index.html';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({
  viewport: phone ? { width: 412, height: 915 } : { width: 1440, height: 900 }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone,
});
const page = await context.newPage();
const errors = [];
let failed = 0;
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text().slice(0, 400)); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.stack || e.message}`));
const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: `${OUT}media-${which}-${name}.png` }); };
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); };
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(`${base}?seed=7`);
await page.waitForFunction(() => window.__ec && window.__ec.ready, null, { timeout: 120000 });
await wait(1500);
await shot('01-start');

// ---- a world with history: real events with real impacts, archived in part ------------------------
const seeded = await page.evaluate(() => {
  const { game } = window.__ec;
  // events start through their owning module; a type nobody owns yet is placed by hand
  const mk = (type, lat, lon, params) => {
    const sim = game.sim;
    const n = sim.events.active.length;
    game.command('spawn', { eventType: type, lat, lon, params }); // logged, so that a replay repeats it
    game.advance(1);
    return sim.events.active.slice(n).find((e) => e.type === type) || null;
  };
  window.__mk = mk;
  game.advance(24 * 3);
  mk('earthquake', 14.4, 120.9, { magnitude: 7.8, depthKm: 18, faultType: 'thrust' });
  game.advance(24 * 6);
  mk('tropical_cyclone', 18, 128, { category: 4 });
  mk('volcanic_eruption', -8.3, 115.5, { vei: 5 });
  game.advance(24 * 6);
  mk('lightning_strike', 40, -100, {});
  game.advance(24 * 28);
  mk('wildfire', 37.5, -121, {});
  game.advance(24 * 2);
  return { tick: game.sim.tick, archive: game.sim.events.archive.length, active: game.sim.events.active.length, desk: !!game.desk, assistant: !!game.assistant, stories: game.desk ? game.desk.stories.length : 0 };
});
console.log('world:', JSON.stringify(seeded));
await wait(2500);
await shot('02-timeline');

// ---- timeline ---------------------------------------------------------------------------------------
if (phone) { await page.click('.tl-toggle'); await wait(500); await shot('03-timeline-open'); }
const box = await page.locator('.tl-canvas').boundingBox();
const head = await page.evaluate(() => window.__ec.game.timeline.current.headTick);
await page.mouse.click(box.x + box.width * 0.55, box.y + 3);
await page.waitForFunction((h) => window.__ec.game.sim.tick < h && document.querySelector('.tl-progress').hidden, head, { timeout: 60000 });
const back = await page.evaluate(() => ({ tick: window.__ec.game.sim.tick, head: window.__ec.game.timeline.current.headTick, paused: window.__ec.game.paused }));
check('click on the axis seeks into the past', back.tick < head && back.head === head && back.paused, JSON.stringify(back));
await shot('04-rewound');
await page.evaluate(() => { [...document.querySelectorAll('.tl-tools button')].find((b) => b.querySelector('svg') && /Elágazt/.test(b.title)).click(); });
await wait(500);
await shot('05-fork-dialog');
await page.keyboard.press('Enter');
await wait(500);
const forked = await page.evaluate(() => ({ n: window.__ec.game.timeline.branches.length, cur: window.__ec.game.timeline.current.id }));
check('fork creates a second branch', forked.n === 2 && forked.cur === 2, JSON.stringify(forked));
await page.evaluate(() => {
  const { game } = window.__ec;
  game.command('spawn', { eventType: 'earthquake', lat: 35.4, lon: 139.4, params: { magnitude: 8.1, depthKm: 20 } });
  game.advance(24 * 25);
});
await wait(800);
await page.click('.tl-branch');
await wait(200);
await shot('06-branches');
await page.keyboard.press('Escape');

// ---- news -------------------------------------------------------------------------------------------
await page.evaluate(() => { const b = document.querySelector('.nw'); if (b.classList.contains('is-min')) document.querySelector('.nw-pill').click(); else document.querySelector('.nw-stage').click(); });
await wait(2600);
await shot('10-news-large');
const pictures = {};
for (let i = 0; i < 60 && Object.keys(pictures).length < 9; i++) {
  const p = await page.evaluate(() => document.querySelector('.nw').dataset.picture);
  if (!pictures[p]) { pictures[p] = 1; await wait(1900); await shot(`11-news-${p}`); }
  await page.evaluate(() => { const s = [...document.querySelectorAll('.nw-segs button')]; const i = s.findIndex((b) => b.classList.contains('is-now')); if (i + 1 < s.length) s[i + 1].click(); else document.querySelectorAll('.nw-controls .icon-btn')[2].click(); });
  await wait(60);
}
console.log('pictures seen:', Object.keys(pictures).join(', '));
check('fiction label visible', await page.locator('.nw-fiction').isVisible());
await page.evaluate(() => document.querySelectorAll('.nw-side .tabs button')[1].click());
await wait(300);
if (phone) await page.evaluate(() => document.querySelector('.nw-side').scrollIntoView());
await shot('12-news-stories');
await page.evaluate(() => { const r = [...document.querySelectorAll('.nw-side .nw-row')]; if (r[0]) r[Math.min(3, r.length - 1)].click(); });
await wait(300);
await shot('13-news-article');
await page.keyboard.press('Escape');
await wait(300);
check('Escape leaves the large view', await page.evaluate(() => !document.querySelector('.nw').classList.contains('is-large')));

// ---- archive -----------------------------------------------------------------------------------------
await page.evaluate(() => { const { game, shell } = window.__ec; game.switchBranch(1); shell.open('archive'); });
await wait(600);
await page.evaluate(() => { const r = document.querySelectorAll('.ar-entry > .row'); r[Math.min(1, r.length - 1)].click(); });
await shot('20-archive');
check('archive lists ended events', await page.locator('.ar-entry').count() >= 2);
await page.fill('.ar input[type=search]', 'manila');
await wait(500);
check('search narrows the list', await page.evaluate(() => /közül/.test(document.querySelector('.ar-count').textContent)), await page.textContent('.ar-count'));
await page.fill('.ar input[type=search]', '');
await page.evaluate(() => document.querySelectorAll('.ar .tabs button')[1].click());
await wait(300);
await page.evaluate(() => { const s = document.querySelector('.ar-sheet summary'); if (s) s.click(); });
await shot('21-facts');

// ---- compare -----------------------------------------------------------------------------------------
await page.evaluate(() => window.__ec.shell.open('compare'));
await wait(900);
await shot('30-compare');
check('both branches compared', await page.locator('.cp-chart').count() === 6);
await page.evaluate(() => document.querySelector('.cp-table').scrollIntoView());
await shot('31-compare-table');

// ---- assistant ----------------------------------------------------------------------------------------
await page.evaluate(() => window.__ec.shell.open('assistant'));
await wait(400);
await shot('40-assistant');
await page.evaluate(() => {
  const { game, shell } = window.__ec;
  window.__real = game.assistant;
  game.assistant = { ask: async (q) => {
    await new Promise((r) => setTimeout(r, 150));
    return { intent: 'status', text: `Kérdés: ${q}\n\nA legsúlyosabb esemény a manilai földrengés.`, blocks: [
      { type: 'chart', title: 'Áldozatok', series: [{ label: 'Áldozat', ticks: game.sim.metrics.series('deaths').ticks, values: game.sim.metrics.series('deaths').values }] },
      { type: 'table', title: 'Országok', columns: ['Ország', 'Áldozat'], rows: [['Fülöp-szigetek', 12345], ['Japán', 12]] },
      { type: 'report', title: 'Helyzetjelentés', sections: [{ title: 'Egészségügy', text: 'A kórházak terheltsége nő.' }] }],
    actions: [{ type: 'focus', label: 'Mutasd Manilát', lat: 14.6, lon: 121 }, { type: 'speed', label: 'Lassabban', index: 0, paused: true }, { type: 'newGame', label: 'Új játék', seed: 3 }], suggestions: ['És a gazdaság?', 'Mi várható?'] };
  } };
  shell.close(); shell.open('assistant');
});
await wait(400);
await page.fill('.as-input', 'Hol a legsúlyosabb a helyzet?');
await page.keyboard.press('Enter');
await wait(900);
await shot('41-assistant-reply');
const branchesBefore = await page.evaluate(() => window.__ec.game.timeline.branches.length);
await page.evaluate(() => [...document.querySelectorAll('.as-actions .btn')][2].click());
await wait(300);
check('a new game asks first', await page.evaluate((n) => !document.querySelector('#modal-host').hidden && window.__ec.game.timeline.branches.length === n, branchesBefore));
await page.keyboard.press('Escape');
await wait(200);
if (phone) await page.evaluate(() => window.__ec.shell.open('assistant'));
await page.evaluate(() => [...document.querySelectorAll('.as-actions .btn')][0].click());
await wait(300);
await page.evaluate(() => { window.__ec.game.assistant = { ask: () => { throw new Error('test'); } }; window.__ec.shell.close(); window.__ec.shell.open('assistant'); });
errors.length && console.log('errors before the deliberate one:', errors.length);
const known = errors.length;
await page.fill('.as-input', 'hiba');
await page.keyboard.press('Enter');
await wait(300);
check('a failing assistant is reported in the chat', await page.locator('.as-msg.is-failed').count() === 1);
errors.splice(known); // the panel logs that failure on purpose

// ---- language, missing services, speed -------------------------------------------------------------------
await page.evaluate(() => { const { game, shell } = window.__ec; game.assistant = null; shell.close(); shell._switchLang(); });
await wait(1200);
await shot('50-english');
await page.evaluate(() => { const { game, shell } = window.__ec; window.__desk = game.desk; game.desk = null; shell.open('assistant'); game.newGame({ seed: 5 }); });
await wait(1200);
await shot('51-no-services');
const perf = await page.evaluate(async () => {
  const { game, shell } = window.__ec;
  game.desk = window.__desk; game.desk.reset(); game.desk.attach(game.sim);
  shell.close();
  game.setSpeed(4); game.setPaused(false);
  const t0 = game.sim.tick; let frames = 0; const s = performance.now();
  await new Promise((r) => { const f = () => { frames++; if (performance.now() - s < 5000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
  game.setPaused(true);
  return { ticks: game.sim.tick - t0, fps: (frames / 5).toFixed(1) };
});
console.log('fast run:', JSON.stringify(perf));
await shot('52-after-fast-run');

console.log(`console errors: ${errors.length}`);
for (const e of [...new Set(errors)].slice(0, 12)) console.log('  -', e);
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
