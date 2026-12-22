// Every form once, as a person would use it. Same preparation as lesson.mjs.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const B = process.env.IRZ_URL ?? 'http://localhost:8080', PW = 'Prelúdium és menüett 32', tmp = mkdtempSync(join(tmpdir(), 'irz-')), tag = Math.random().toString(36).slice(2, 7);
if (!/localhost|127\.0\.0\.1/.test(B)) throw new Error('Only against a development server.');
const errors = new Set(), ok = (n, v) => { console.log((v ? 'ok    ' : 'FAIL  ') + n); if (!v) process.exitCode = 1; };
const seen = (p, text, timeout = 5000) => p.waitForSelector('text=' + text, { timeout }).then(() => true, () => false);
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
async function open(url = B) { const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'hu-HU', timezoneId: 'Europe/Budapest', permissions: ['microphone'], acceptDownloads: true }), p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errors.add(e.message)); await p.goto(url); return p; }
async function signIn(email, password = PW) { const p = await open(); await p.fill('input[type=email]', email); await p.fill('input[type=password]', password); await p.click('button.main'); await p.waitForFunction(() => !document.querySelector('.door')); return p; }
const api = (p, path) => p.evaluate(u => fetch(u).then(r => r.json()), new URL(B).pathname.replace(/\/$/, '') + '/api' + path);
/** Fills the open dialog by the names of its fields, presses its main button and waits until it is gone. */
async function form(p, values, press = true) {
  for (const [name, v] of Object.entries(values)) { const f = p.locator('dialog').last().getByLabel(name, { exact: false }).first(), kind = await f.evaluate(e => e.tagName + ':' + e.type); if (kind.startsWith('SELECT')) await f.selectOption(v); else if (kind.endsWith('file')) await f.setInputFiles(v); else if (kind.endsWith('checkbox')) await f.setChecked(v); else await f.fill(String(v)); }
  if (press) { await p.locator('dialog').last().locator('footer button.main').click(); await p.waitForSelector('dialog', { state: 'detached' }); }
}
const button = (p, name, root = p) => root.getByRole('button', { name, exact: false }).first().click();

async function teacher() {
  const p = await signIn('tanar@pelda.hu'), me = (await api(p, '/session')).user.id, title = 'Próbamű ' + tag;
  const lib = await api(p, '/world/me'), xml = lib.materials.find(m => m.format === 'MUSICXML'), file = join(tmp, 'kotta.musicxml');
  writeFileSync(file, await p.evaluate(u => fetch(u).then(r => r.text()), `${new URL(B).pathname.replace(/\/$/, '')}/api/materials/${xml.id}/xml`));
  await p.goto(B + '/konyvtar'); await button(p, 'Új mű'); await form(p, { 'Szerző': 'Próba Szerző', 'Cím': title, 'Ütemek száma': 32 }); await p.waitForURL(/\/mu\/|\/konyvtar/); await p.waitForTimeout(300);
  if (!/mu\/\d+/.test(p.url())) await p.click('text=' + title);
  await seen(p, title); const work = Number(p.url().match(/mu\/(\d+)/)[1]); ok('library: a new work', true);
  await button(p, 'Feltöltés'); await p.locator('dialog input[type=file]').setInputFiles(file); await form(p, { 'Cím': 'Próbakotta' }); ok('a score is uploaded', await seen(p, 'Próbakotta'));
  await button(p, 'Javaslat'); await p.waitForTimeout(900); const advice = await p.locator('dialog').innerText().catch(() => p.innerText('main')); ok('levels are suggested with reasons: ' + advice.replace(/\s+/g, ' ').slice(0, 90), /szint/i.test(advice));
  if (await p.locator('dialog').count()) { const take = p.locator('dialog button.main'); if (await take.count()) await take.click(); else await button(p, 'Bezárás'); await p.waitForSelector('dialog', { state: 'detached' }); }
  await button(p, 'Új szint'); await form(p, { 'Cím': 'Csak a basszus' }); ok('a level is added', await seen(p, 'Csak a basszus'));
  await button(p, 'Rész megnevezése'); await p.locator('dialog input').first().fill('Bevezetés'); const n = p.locator('dialog input[type=number]'); await n.nth(0).fill('1'); await n.nth(1).fill('8'); await form(p, {}); ok('a part gets its name', await seen(p, 'Bevezetés'));
  await button(p, 'Új gondolat'); await p.locator('dialog input').first().fill('Lelépő basszus ' + tag); await form(p, {}); ok('a musical idea is noted', await seen(p, 'Lelépő basszus ' + tag));
  await button(p, 'Új szál'); await button(p, 'Vázlat készítése'); await p.waitForTimeout(700); await form(p, { 'A szál címe': 'Basszusút ' + tag }); ok('a thread is made from the draft', await seen(p, 'Basszusút ' + tag));
  // handing over
  const bence = (await api(p, '/desk')).students.find(s => s.learner.name === 'Próba Bence').learner.id;
  await p.goto(B + '/tanitvany/' + bence); await button(p, 'Átadás a könyvtárból'); await p.waitForTimeout(300); await p.locator('dialog').getByText(title).first().click(); await p.waitForTimeout(200); await button(p, 'Átadom', p.locator('dialog')); await p.waitForSelector('dialog', { state: 'detached' });
  const his = await api(p, '/world/' + bence), copy = his.works.find(w => w.title === title); ok('the student gets a copy with everything', copy && copy.id !== work && his.levels.some(l => l.workId === copy.id && l.name === 'Csak a basszus') && his.threads.some(t => t.workId === copy.id) && his.materials.some(m => m.workId === copy.id) && his.sections.some(s => s.workId === copy.id));
  // notes save themselves
  await p.goto(B + `/tanitvany/${bence}?ful=notes`); await p.fill('main textarea', 'Jegyzet ' + tag); await p.waitForTimeout(1800); await p.reload(); await p.waitForSelector('main textarea'); await p.waitForTimeout(500); ok('notes save themselves', (await p.inputValue('main textarea')).includes(tag));
  // a voice message
  await p.goto(B + `/tanitvany/${bence}?ful=talk`); await p.waitForTimeout(400); await button(p, 'Hangüzenet'); await p.waitForTimeout(1100); await p.locator('button:has-text("Leállítom"), button[aria-label*="Leállítom"]').first().click(); await p.waitForTimeout(400); await button(p, 'Küldés'); await p.waitForTimeout(900); ok('a voice message is sent', (await api(p, `/world/${bence}/messages`)).some(m => m.hasAudio));
  // pause and back
  await p.goto(B + '/tanitvany/' + bence); await button(p, 'Hozzáférés szüneteltetése'); await p.locator('dialog footer button').last().click(); await p.waitForSelector('dialog', { state: 'detached' });
  const q = await open(); await q.fill('input[type=email]', 'bence@pelda.hu'); await q.fill('input[type=password]', PW); await q.click('button.main'); ok('a paused student cannot sign in', await seen(q, 'most szünetel'));
  await button(p, 'Hozzáférés visszaadása'); await p.waitForTimeout(500); await q.click('button.main'); ok('and can again', await q.waitForFunction(() => !document.querySelector('.door'), null, { timeout: 5000 }).then(() => true, () => false));
}

async function student() {
  const p = await signIn('anna@pelda.hu');
  await button(p, 'Új cél'); await form(p, { 'Mit szeretnél?': 'Cél ' + tag }); ok('a goal is set', await seen(p, 'Cél ' + tag));
  await button(p, 'Megvan: Cél ' + tag); await p.waitForTimeout(600); ok('and reached', (await api(p, '/world/me')).goals.find(g => g.title === 'Cél ' + tag)?.status === 'DONE');
  await p.goto(B + '/naplo'); await button(p, 'Új bejegyzés'); await form(p, { 'Mi történt?': 'Titok ' + tag, 'Csak én látom': true }); await seen(p, 'Titok ' + tag);
  const t = await signIn('tanar@pelda.hu'), anna = (await api(p, '/session')).user.id; ok('a private entry stays private', !JSON.stringify(await api(t, `/world/${anna}/journal`)).includes('Titok ' + tag) && JSON.stringify(await api(p, '/world/me/journal')).includes('Titok ' + tag));
  const work = (await api(p, '/world/me')).works.find(w => w.title === 'Menuet').id;
  await p.goto(B + '/mu/' + work); await button(p, 'Hozzáadás'); await p.waitForTimeout(200); await p.locator('dialog').getByLabel('Cím', { exact: false }).first().fill('Dallamom ' + tag); await form(p, {}); ok('own music is kept', await seen(p, 'Dallamom ' + tag));
  await p.locator('.bars b').nth(2).click(); await p.locator('.bars b').nth(5).click(); await p.waitForTimeout(200); ok('a place is chosen by tapping', await seen(p, '3–6. ütem'));
  await p.goto(B + '/beallitasok'); const [d] = await Promise.all([p.waitForEvent('download'), p.locator('text=Minden adatom letöltése').click()]); ok('all data can be taken along', readFileSync(await d.path()).subarray(0, 2).toString() === 'PK');
  await p.click('text=Sötét'); await p.waitForTimeout(300); ok('dark theme', await p.evaluate(() => document.documentElement.dataset.theme === 'dark')); await p.click('text=Az eszköz szerint');
}

async function leaving() {
  const t = await signIn('tanar@pelda.hu'); await t.goto(B + '/tanitvanyok'); await button(t, 'Tanítvány meghívása'); await t.fill('dialog input >> nth=0', 'Próba Elek'); const mail = `elek${Date.now()}@pelda.hu`; await t.fill('dialog input[type=email]', mail); await t.click('dialog button.main');
  const p = await open(await t.locator('dialog input[readonly]').inputValue()); await p.fill('input[type=password]', 'egy hosszú mondat 7'); await p.locator('input[type=checkbox]').first().check(); await p.click('button.main'); await button(p, 'Kezdjük'); ok('an empty start invites to add a work', await seen(p, 'Itt fog kezdődni a napod'));
  await p.goto(B + '/muvek'); await button(p, 'Új mű'); await form(p, { 'Cím': 'Altató', 'Ütemek száma': 16 }); ok('a student adds a work of their own', (await api(p, '/world/me')).works.some(w => w.title === 'Altató'));
  await p.goto(B + '/'); ok('and today has a plan for it', await seen(p, 'Kezdem'));
  await p.goto(B + '/beallitasok'); await button(p, 'Jelszó módosítása'); await p.fill('dialog input >> nth=0', 'egy hosszú mondat 7'); await p.fill('dialog input >> nth=1', 'egy másik mondat 8'); await p.click('dialog button.main'); await p.waitForSelector('dialog', { state: 'detached' });
  const again = await signIn(mail, 'egy másik mondat 8'); ok('the new password works', !!(await api(again, '/session')).user);
  await button(p, 'Fiókom törlése'); await p.fill('dialog input', 'egy másik mondat 8'); await p.locator('dialog footer button').last().click(); ok('the account is gone', await p.waitForSelector('.door', { timeout: 6000 }).then(() => true, () => false) && !(await api(again, '/session')).user);
}

await Promise.all([teacher, student, leaving].map(f => f().catch(e => ok(`${f.name} stopped: ${e.message.slice(0, 500)}`, false))));
await browser.close();
ok('no page errors ' + [...errors].join(' | '), errors.size === 0);
