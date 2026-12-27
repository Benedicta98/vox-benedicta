// The practice clock against real time. Needs no server: npm run build && node e2e/clock.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const dist = join(import.meta.dirname, '../dist'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const user = { id: 1, name: 'Anna', email: 'anna@pelda.hu', role: 'STUDENT', admin: false, prefs: { locale: 'hu', theme: 'light', game: false, welcomed: true, still: false, largeText: false, dailyMinutes: 30, aiConsent: false } };
const session = { user, setup: false, pulse: { unread: 0, questions: 0, latest: 0 }, ai: null, controller: '', contact: '', consentVersion: '1', maxUploadMb: 1 };
const lists = ['works', 'levels', 'sections', 'materials', 'threads', 'steps', 'goals', 'knowledge', 'links', 'creations', 'bridges', 'days', 'milestones', 'teachers'];
const world = { learner: { id: 1, name: 'Anna', instrument: '', aims: '', weeklyMinutes: 0, standing: [0, 0, 0, 0] }, today: 20000, ...Object.fromEntries(lists.map(k => [k, []])) };
const ok = (name, v, seen) => { console.log(`${v ? 'ok    ' : 'FAIL  '}${name}${v ? '' : `: ${seen}`}`); if (!v) process.exitCode = 1; };

const server = createServer((q, r) => { const path = q.url.split('?')[0], f = extname(path) && existsSync(join(dist, path)) ? join(dist, path) : join(dist, 'index.html'); r.writeHead(200, { 'Content-Type': types[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise(done => server.listen(0, done));
const browser = await chromium.launch();
async function bench(faked) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'hu', serviceWorkers: 'block' })).newPage(), written = [];
  if (faked) await page.clock.install();
  await page.route('**/api/**', r => { if (r.request().method() === 'PUT') written.push(r.request().postDataJSON()); const u = r.request().url(); return r.fulfill({ json: u.includes('/session') ? session : u.includes('/world') ? world : {} }); });
  await page.goto(`http://localhost:${server.address().port}/munka`);
  const clock = page.locator('button.clock'); await clock.waitFor();
  return { page, clock, written, read: async () => { const [, m, s] = /(\d+):(\d\d)/.exec(await clock.innerText()); return m * 60 + Number(s); } };
}
const near = (a, b) => Math.abs(a - b) <= 1;

await Promise.all([
  (async () => { const { page, read } = await bench(false), a = await read(), from = Date.now(); await page.waitForTimeout(12_000); const real = (Date.now() - from) / 1000, d = await read() - a; ok('runs as fast as real time', near(d, real), `${d} s instead of ${real}`); })(),
  (async () => {
    const { page, clock, written, read } = await bench(true); let a = await read();
    for (let i = 0; i < 600; i++) await page.clock.runFor(1000);
    ok('ten minutes are ten minutes', near(await read() - a, 600), await read() - a);
    await clock.click(); a = await read(); await page.clock.runFor(120_000);
    ok('a pause does not count', near(await read(), a), await read() - a);
    await clock.click(); await page.clock.fastForward(300_000); await page.clock.runFor(1000);
    ok('a sleeping screen loses nothing', near(await read() - a, 301), await read() - a);
    await page.locator('button.btn.main.wide').click(); await page.waitForTimeout(300);
    ok('the journal gets the same minutes', written.at(-1)?.minutes === 15 && written.at(-1)?.draft === false, JSON.stringify(written.at(-1)));
  })(),
]);
await browser.close(); server.close();
