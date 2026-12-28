// How a newer version reaches a device that still holds the old one. Needs no server: npm run build && node e2e/update.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const dist = join(import.meta.dirname, '../dist'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const user = { id: 1, name: 'Anna', email: 'anna@pelda.hu', role: 'STUDENT', admin: false, prefs: { locale: 'hu', theme: 'light', game: false, welcomed: true, still: false, largeText: false, dailyMinutes: 30, aiConsent: false } };
const session = { user, setup: false, pulse: { unread: 0, questions: 0, latest: 0 }, ai: null, controller: '', contact: '', consentVersion: '1', maxUploadMb: 1 };
const lists = ['works', 'levels', 'sections', 'materials', 'threads', 'steps', 'goals', 'knowledge', 'links', 'creations', 'bridges', 'days', 'milestones', 'teachers'];
const world = { learner: { id: 1, name: 'Anna', instrument: '', aims: '', weeklyMinutes: 0, standing: [0, 0, 0, 0] }, today: 20000, ...Object.fromEntries(lists.map(k => [k, []])) };
const ok = (name, v, seen) => { console.log(`${v ? 'ok    ' : 'FAIL  '}${name}${v ? '' : `: ${seen}`}`); if (!v) process.exitCode = 1; };
const browser = await chromium.launch();

/** A device with the app on it, and a host that can put out a newer version: the same files under another version mark. */
async function device(faked) {
  const host = { newer: '', slow: 0 };
  const server = createServer(async (q, r) => {
    const path = q.url.split('?')[0];
    if (path.startsWith('/api/')) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify(path === '/api/session' ? session : path === '/api/world/me' ? world : path.endsWith('/today') ? { plans: [], minutes: 30, adjust: null } : path === '/api/pulse' ? session.pulse : [])); }
    const f = extname(path) ? join(dist, path) : join(dist, 'index.html');
    if (!existsSync(f)) { r.writeHead(404); return r.end(); }
    let body = readFileSync(f);
    if (host.newer && path === '/sw.js') { await new Promise(done => setTimeout(done, host.slow)); body = body.toString().replace(/const VERSION = "/, '$&' + host.newer); }
    if (host.newer && !extname(path)) body = body.toString().replace('<head>', `<head><meta name="newer" content="${host.newer}">`);
    r.writeHead(200, { 'Content-Type': types[extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }); r.end(body);
  });
  await new Promise(done => server.listen(0, done));
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'hu' })).newPage();
  page.on('pageerror', e => ok('no page errors', false, e.message));
  if (faked) await page.clock.install();
  await page.goto(`http://localhost:${server.address().port}/`); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForSelector('nav');
  return { page, host, server, newer: () => page.evaluate(() => document.querySelector('meta[name=newer]')?.content ?? ''), notice: page.locator('.notice button') };
}

await Promise.all([
  (async () => {
    const { page, host, server, newer, notice } = await device(false); host.newer = 'b';
    await page.reload(); await page.waitForSelector('meta[name=newer]', { state: 'attached', timeout: 10_000 }).catch(() => {});
    ok('a page just opened and not yet touched takes the newer version by itself', await newer() === 'b' && await notice.count() === 0, 'still the old one');
    host.newer = 'c'; await page.reload(); await notice.waitFor({ timeout: 10_000 }).catch(() => {});
    ok('but not twice within a minute', await notice.count() === 1 && await newer() === 'b', await newer());
    server.close();
  })(),
  (async () => {
    const { page, host, server, newer, notice } = await device(false); host.newer = 'b'; host.slow = 1500;
    await page.reload(); await page.waitForSelector('nav'); await page.mouse.click(195, 300);
    await notice.waitFor({ timeout: 10_000 }).catch(() => {});
    ok('a page somebody has touched is left alone and offers the newer version', await notice.count() === 1 && await newer() === '', 'no offer, or swapped under the hands');
    await Promise.all([page.waitForEvent('load'), notice.click()]); await page.waitForSelector('nav');
    ok('one press brings it', await newer() === 'b' && await notice.count() === 0, 'still the old one');
    server.close();
  })(),
  (async () => {
    const { page, host, server, newer, notice } = await device(true); await page.clock.fastForward(60_000); host.newer = 'b';
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await notice.waitFor({ timeout: 10_000 }).catch(() => {});
    ok('a page that has been open for a while is left alone too', await notice.count() === 1 && await newer() === '', 'no offer, or swapped under the hands');
    server.close();
  })(),
]);
await browser.close();
