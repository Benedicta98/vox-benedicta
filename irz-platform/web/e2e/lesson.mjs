// A whole lesson in real browsers: practise, record, ask, write without a connection, answer, invite.
//   terminal 1:  cd server && ./gradlew dev
//   terminal 2:  cd web && npm i --no-save playwright && npx playwright install chromium && node e2e/lesson.mjs
// It writes into the development database only (build/dev), never point it at a real server.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const B = process.env.IRZ_URL ?? 'http://localhost:8080', PW = 'Prelúdium és menüett 32';
// Inside the website the platform lives under /irz/.
const BASE = new URL(B).pathname.replace(/\/$/, '');
if (!/localhost|127\.0\.0\.1/.test(B)) throw new Error('Only against a development server.');
const errors = new Set();
const ok = (name, v) => { console.log((v ? 'ok    ' : 'FAIL  ') + name); if (!v) process.exitCode = 1; };
const seen = (p, text, timeout = 6000) => p.waitForSelector('text=' + text, { timeout }).then(() => true, () => false);
const watch = p => { p.on('pageerror', e => errors.add(e.message)); return p; };

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const desk = { viewport: { width: 1280, height: 850 }, locale: 'hu-HU', timezoneId: 'Europe/Budapest', permissions: ['microphone'] };
const phone = { ...desk, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark' };
async function signIn(email, options = desk) {
  const context = await browser.newContext(options), page = watch(await context.newPage());
  await page.goto(B); await page.fill('input[type=email]', email); await page.fill('input[type=password]', PW); await page.click('button.main'); await page.waitForFunction(() => !document.querySelector('.door'));
  return { context, page };
}

async function lesson() {
  const { context, page: s } = await signIn('anna@pelda.hu'), { page: t } = await signIn('tanar@pelda.hu'), tag = Math.random().toString(36).slice(2, 7);
  await s.click('button:has-text("Kezdem")'); await s.waitForSelector('.score svg', { timeout: 15000 }); ok('the plan opens the workbench with the score', true);
  await s.click('.side button:has-text("Felvétel")'); await s.waitForTimeout(1200); await s.click('.side button:has-text("Leállítom")'); await s.waitForSelector('.side audio');
  await s.click('button:has-text("Megmutatom")'); await s.waitForFunction(() => !document.querySelector('.side audio')); ok('a recording goes to the teacher', true);
  await s.click('.side button:has-text("Jól")'); await s.fill('.side textarea >> nth=0', 'Próbajegyzet ' + tag);
  await s.click('.side button:has-text("kérd") >> nth=0'); await s.fill('.side form textarea', 'Kérdés ' + tag); await s.click('.side form button:has-text("Küldés")'); await s.waitForSelector('.side form', { state: 'detached' });
  await s.click('.side button:has-text("Befejezem")'); ok('finishing offers what comes next', await seen(s, 'Bekerült a naplóba'));
  await s.goto(B + '/naplo'); ok('the entry is in the journal', await seen(s, 'Próbajegyzet ' + tag)); await s.waitForTimeout(400);

  await context.setOffline(true); await s.goto(B + '/naplo'); ok('the app opens without a connection', await seen(s, 'Próbajegyzet ' + tag));
  await s.click('text=Új bejegyzés'); await s.fill('dialog textarea >> nth=0', 'Offline ' + tag); await s.click('dialog button.main'); await s.waitForSelector('dialog', { state: 'detached' });
  await s.reload(); ok('what was written offline waits on the device', await seen(s, 'Offline ' + tag));
  await context.setOffline(false); await s.evaluate(() => dispatchEvent(new Event('online'))); await s.waitForTimeout(1200);

  await t.goto(B + '/'); ok('the teacher sees the note, the question and the entry sent later', await seen(t, 'Próbajegyzet ' + tag) && await seen(t, 'Kérdés ' + tag) && await seen(t, 'Offline ' + tag));
  const id = await t.evaluate(b => fetch(b + '/api/desk').then(r => r.json()).then(d => d.students.find(x => x.learner.name === 'Próba Anna').learner.id), BASE);
  await t.goto(B + `/tanitvany/${id}?ful=talk`); await seen(t, 'Kérdés ' + tag); ok('the recording can be played', await t.locator('audio').count() > 0);
  await t.locator('.bubble, article, li').filter({ hasText: 'Kérdés ' + tag }).last().locator('text=Válasz').first().click(); await t.fill('textarea', 'Felelet ' + tag); await t.click('button:has-text("Küldés")'); await t.waitForTimeout(500);
  await s.goto(B + '/tanarom'); ok('the answer arrives', await seen(s, 'Felelet ' + tag));

  const { page: other } = await signIn('bence@pelda.hu');
  const status = await other.evaluate(([b, i]) => Promise.all([`/api/world/${i}`, '/api/desk', `/api/students/${i}/note`].map(u => fetch(b + u).then(r => r.status))), [BASE, id]);
  ok(`another learner is refused (${status})`, status.every(x => x === 403 || x === 404));
}

async function invitation() {
  const { page: t } = await signIn('tanar@pelda.hu');
  await t.goto(B + '/tanitvanyok'); await t.click('text=Tanítvány meghívása'); await t.fill('dialog input >> nth=0', 'Próba Dóra'); await t.fill('dialog input[type=email]', `dora${Date.now()}@pelda.hu`); await t.click('dialog button.main');
  const link = await t.locator('dialog input[readonly]').inputValue();
  const page = watch(await (await browser.newContext(phone)).newPage()); await page.goto(link); await page.fill('input[type=password]', 'egy hosszú mondat 7'); await page.locator('input[type=checkbox]').first().check(); await page.click('button.main');
  ok('the invited person is in', await seen(page, 'Örülök, hogy itt vagy'));
  const late = watch(await (await browser.newContext(desk)).newPage()); await late.goto(link); await late.waitForTimeout(500); ok('the link works only once', await late.locator('input[type=password]').count() === 0);
}

async function small() {
  const { page } = await signIn('anna@pelda.hu', phone), work = await page.evaluate(b => fetch(b + '/api/world/me').then(r => r.json()).then(w => w.works[0].id), BASE), wide = [];
  for (const u of ['/', '/muvek', '/naplo', '/tanarom', '/beallitasok', `/mu/${work}`, `/mu/${work}?nezet=PLAY`]) { await page.goto(B + u); await page.waitForTimeout(500); if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) wide.push(u); }
  ok('nothing runs off the side of a phone ' + wide, wide.length === 0);
}

await Promise.all([lesson(), invitation(), small()]).catch(e => ok('stopped: ' + e.message.slice(0, 400), false));
await browser.close();
ok('no page errors ' + [...errors].join(' | '), errors.size === 0);
