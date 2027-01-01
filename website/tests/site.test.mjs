// What must hold for the finished site: node --test tests/  (after npm run portal)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { dayPath } from '../src/lib/dayPath.js';

const out = fileURLToPath(new URL('../out', import.meta.url));
const files = readdirSync(out, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name));
const pages = files.filter((f) => /^(hu|en)\b.*index\.html$/.test(relative(out, f)));
const name = (f) => '/' + relative(out, f).replace(/index\.html$/, '');

test('every page exists in both languages and says which one it is', () => {
  const of = (lang) =>
    pages
      .map(name)
      .filter((p) => p.startsWith(`/${lang}/`))
      .map((p) => p.slice(3))
      .sort();
  assert.ok(of('hu').length >= 33);
  assert.deepEqual(of('hu'), of('en'));
  for (const f of pages) assert.match(readFileSync(f, 'utf8'), new RegExp(`<html[^>]* lang="${name(f).slice(1, 3)}"`), name(f));
});

test('no link and no picture leads nowhere', () => {
  const lost = new Set();
  for (const f of pages)
    for (const [, raw] of readFileSync(f, 'utf8').matchAll(/(?:href|src)="(\/[^"/][^"]*)"/g)) {
      const path = decodeURI(raw.replaceAll('&amp;', '&').split(/[?#]/)[0]);
      if (/^\/(irz|api)(\/|$)/.test(path)) continue;
      if (![path, `${path}/index.html`].some((p) => existsSync(join(out, p)) && !(p === path && p.endsWith('/')))) lost.add(`${name(f)} -> ${raw}`);
    }
  assert.deepEqual([...lost], []);
});

test('the sitemap lists real pages only', () => {
  const urls = [...readFileSync(join(out, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/[^/]+([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.ok(urls.length >= 60);
  for (const u of urls) assert.ok(existsSync(join(out, u, 'index.html')), u);
});

test('the former host is not mentioned anywhere', () => {
  for (const f of files.filter((x) => /\.(html|js|css|json|txt|xml|svg|webmanifest)$/.test(x)))
    assert.doesNotMatch(readFileSync(f, 'utf8'), /chatgpt|openai\.com/i, relative(out, f));
});

test('the learning platform is inside, under its own address', () => {
  const page = readFileSync(join(out, 'irz/index.html'), 'utf8');
  for (const [, src] of page.matchAll(/(?:href|src)="(\/[^"]+)"/g)) assert.match(src, /^\/irz\//);
});

test('before its database is connected the site shows what it was built with, and nothing can be changed', async () => {
  const { withStart } = await import('../server/start.js');
  const { publicPhotos, photoFile } = await import('../server/photos.js');
  const { publicRepertoire } = await import('../server/repertoire.js');
  const ASSETS = {
    fetch: async (url) => {
      const f = join(out, url.pathname);
      return existsSync(f) ? new Response(readFileSync(f)) : new Response(null, { status: 404 });
    },
  };
  const request = new Request('https://benedekkis.pages.dev/api/media/photos');
  const env = withStart({ ASSETS }, request);
  const { photos } = await (await publicPhotos(new URL(request.url), env)).json();
  // Three new portraits stand first; the two older pictures of the artist are no longer public (db/changes).
  assert.equal(photos.length, 6);
  assert.deepEqual(
    photos.slice(0, 3).map((p) => [p.category, p.width > p.height, p.placements.includes('home'), p.placements.includes('about')]),
    [
      ['portrait', true, true, false],
      ['portrait', false, false, true],
      ['portrait', false, false, false],
    ],
  );
  assert.ok(!photos.some((p) => ['ff3c3cf4-27de-4497-9536-85edd79c5ec5', '92b24480-f421-4cbd-b234-e6e1fa6c5d25'].includes(p.id)));
  for (const p of photos) assert.equal((await photoFile(env, p.id, 'large', false)).status, 200);
  await assert.rejects(photoFile(env, 'missing', 'large', false), { status: 404 });
  assert.equal((await (await publicRepertoire(env)).json()).entries.length, 11);
  assert.throws(() => env.DB.prepare('delete from photos'), { status: 503 });
  const connected = { DB: {} };
  assert.equal(withStart(connected, request), connected);
});

test('the learning platform opens without a connection', () => {
  const files = JSON.parse(readFileSync(join(out, 'irz/sw.js'), 'utf8').match(/const FILES = (\[.*?\]);/s)[1]);
  assert.ok(files.length > 15);
  const free = JSON.parse(readFileSync(join(out, '_routes.json'), 'utf8')).exclude.map(
    (x) => new RegExp(`^${x.replaceAll('.', '\\.').replaceAll('*', '.*')}$`),
  );
  // One missing file would keep the whole worker from starting; the gateway answers for the page alone.
  for (const f of files.slice(1)) {
    assert.ok(existsSync(join(out, f)), f);
    assert.ok(
      free.some((x) => x.test(f)),
      `${f} would go through the gateway`,
    );
  }
});

test('the path of the day fits into the time', () => {
  for (const time of [10, 25, 45])
    for (const strength of [1, 2, 3]) {
      const steps = dayPath(time, strength, []);
      assert.ok(steps.length > 0);
      assert.ok(steps.reduce((n, s) => n + s.minutes, 0) <= time, `${time} ${strength}`);
    }
});

// The preview is put together from a copy of some folders (scripts/preview.mjs): a module left out of it is only
// noticed when the preview is published, so the same bundle is made here.
test('the preview carries everything its functions are made of', async () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const made = spawnSync(process.execPath, ['scripts/preview.mjs', '--dry'], { cwd: root, encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  const dir = made.stdout.trim().split('\n').at(-1);
  try {
    const entries = readdirSync(join(dir, 'functions'), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => join(f.parentPath, f.name));
    assert.ok(entries.length >= 2);
    await build({ entryPoints: entries, bundle: true, write: false, format: 'esm', platform: 'neutral', outdir: 'bundle', logLevel: 'silent' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
