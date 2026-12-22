/**
 * A walk through the running website in a real browser: node tests/walk.cjs [address]
 * Needs `npm run preview` (with .dev.vars) and Playwright. It leaves nothing behind.
 */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const B = process.argv[2] ?? 'http://localhost:8788';
const PASSWORD = readFileSync(join(__dirname, '../.dev.vars'), 'utf8').match(/^STUDIO_PASSWORD\s*=\s*"?([^"\n]+)/m)[1];
const troubles = [];

(async () => {
  const browser = await chromium.launch();
  // Calm motion: without a graphics card the living background would only slow the walk down.
  const open = async (path, options = {}) => {
    const page = await (
      await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: 'hu', reducedMotion: 'reduce', ...options })
    ).newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => troubles.push(`${path}: ${e.message}`));
    // Not signed in (401) and a sleeping learning server (503) are answers, not mistakes.
    const answer = (m) => /\/irz\/api\//.test(m.location().url) && /status of (401|503)/.test(m.text());
    page.on('console', (m) => m.type() === 'error' && !answer(m) && troubles.push(`${path}: ${m.text()}`));
    await page.goto(B + path);
    return page;
  };
  const step = async (name, work) => {
    await work();
    console.log('ok  ' + name);
  };

  await Promise.all([
    step('the four ways in, from the header', async () => {
      const p = await open('/hu/');
      const button = p.locator('.irz-button');
      await button.click();
      const links = await p.locator('#irz-menu a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
      assert.deepEqual(links, ['/irz/?lang=hu', '/irz/belepes?lang=hu', '/irz/csatlakozas?lang=hu', '/hu/education/apply/', '/hu/education/irz/']);
      await p.keyboard.press('Escape');
      await p.locator('#irz-menu').waitFor({ state: 'detached' });
      assert.ok(await button.evaluate((e) => e === document.activeElement));
      assert.equal(await p.locator('.world-tile').count(), 5);
      for (let i = 0; i < 4; i++) await p.locator('.scene-controls button').last().click();
      assert.equal(await p.locator('.hero-copy h1').innerText(), 'Education');
    }),

    step('four perspectives on eight bars', async () => {
      const p = await open('/hu/education/irz/');
      const panel = p.locator('#workshop-panel');
      const sheet = panel.locator('.edu-wide');
      await panel.locator('.edu-play').click();
      await sheet.locator('.edu-line').waitFor({ state: 'attached' });
      const at = () => sheet.locator('.edu-line').getAttribute('d');
      const before = await at();
      await p.waitForTimeout(900);
      assert.notEqual(await at(), before, 'the line moves with the music');
      await panel.locator('.edu-play').click();
      await sheet.locator('.edu-line').waitFor({ state: 'detached' });
      await panel.getByRole('button', { name: 'Harmóniaváz' }).click();
      assert.match(await sheet.locator('img').getAttribute('src'), /frame-wide/);

      await p.locator('#tab-PLAY').focus();
      await p.keyboard.press('ArrowRight');
      assert.equal(await p.locator('#tab-COMPOSE').getAttribute('aria-selected'), 'true');
      await panel.getByRole('button', { name: 'Am' }).click();
      assert.match(await sheet.locator('.edu-mark.strong').innerHTML(), /Am/);

      await p.locator('#tab-IMPROVISE').click();
      const key = panel.locator('.edu-keys button').first();
      await key.focus();
      await p.keyboard.down('a');
      assert.equal(await panel.locator('[data-held]').count(), 1);
      await p.keyboard.up('a');
      assert.equal(await panel.locator('[data-held]').count(), 0);

      await p.locator('#tab-LISTEN').click();
      await panel.locator('.edu-play').click();
      await panel.getByRole('button', { name: '3–4. ütem' }).click();
      await panel.getByText('Igen, ez volt az').waitFor();
      await panel.getByRole('button', { name: 'Másik kérdés' }).click();
      await panel.getByText('Melyik szint szólt?').waitFor();
    }),

    step('map, path of the day, screens', async () => {
      const p = await open('/en/education/irz/');
      await p.getByRole('button', { name: /First Loss/ }).click();
      assert.equal(await p.locator('.edu-map-side h3').innerText(), 'First Loss');
      await p.getByRole('button', { name: 'Chain of suspensions' }).click();
      assert.equal(await p.locator('.edu-thread.lit').count(), 1);
      const day = p.locator('.edu-day');
      await day.getByRole('button', { name: '10 min' }).click();
      assert.match(await day.locator('.lab-displayline').innerText(), /10 min/i);
      const first = await day.locator('.edu-steps li').first().innerText();
      await day.locator('.edu-steps button').first().click();
      assert.notEqual(await day.locator('.edu-steps li').first().innerText(), first);
      await p.locator('#views').getByRole('button', { name: 'Phone' }).click();
      assert.equal(await p.locator('#views .edu-phones img').count(), 3);
      const broken = await p.evaluate(async () => {
        const all = [...document.images].map((i) => i.currentSrc || i.src);
        return (await Promise.all(all.map(async (u) => [u, (await fetch(u)).ok]))).filter(([, ok]) => !ok);
      });
      assert.deepEqual(broken, []);
    }),

    step('an application arrives in the studio and can be deleted', async () => {
      const p = await open('/hu/education/apply/');
      const name = `Próba Jelentkező ${Date.now() % 100000}`;
      await p.fill('#name', name);
      await p.fill('#email', 'proba@pelda.hu');
      await p.selectOption('#experience', 'keyboard');
      await p.selectOption('#organ', 'home');
      await p.fill('#message', 'Bach kis prelúdiumait szeretném érteni és játszani.');
      await p.click('button[type=submit]');
      assert.equal(await p.locator('.kb-confirmation').count(), 0, 'nothing is sent without consent');
      await p.check('input[name=consent]');
      const [sent] = await Promise.all([p.waitForResponse((r) => r.url().endsWith('/api/apply')), p.click('button[type=submit]')]);
      assert.notEqual(sent.status(), 429, 'four in a quarter of an hour is the limit: wait a little, then walk again');
      const reference = await p.locator('.kb-receipt strong').innerText();
      assert.match(reference, /^[0-9A-F]{8}$/);

      const s = await open('/hu/admin/?tab=messages');
      await s.fill('input[type=password]', PASSWORD);
      await s.keyboard.press('Enter');
      const row = s.locator('.studio-messages li', { hasText: name });
      await row.getByText(reference).waitFor();
      await row.getByRole('button', { name: 'Lezárom' }).click();
      await row.waitFor({ state: 'detached' });
      await s.getByRole('button', { name: /^Mind/ }).click();
      s.once('dialog', (d) => d.accept());
      await row.getByRole('button', { name: 'Törlés' }).click();
      await row.waitFor({ state: 'detached' });
      for (const tab of ['Fotótár', 'Videótár', 'Repertoár']) await s.getByRole('button', { name: tab, exact: true }).click();
      await s.getByRole('button', { name: 'Kilépés' }).click();
      await s.locator('input[type=password]').waitFor();
    }),

    step('the platform asks who is there', async () => {
      const p = await open('/irz/belepes?lang=en');
      // The sign-in, or the word that its server is just waking up.
      await p.locator('input[type=email], .busy p').first().waitFor();
      assert.equal(await p.locator('nav.nav').count(), 0);
    }),
  ]);
  await browser.close();
  assert.deepEqual(troubles, []);
  console.log('No errors in the browser.');
})().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
