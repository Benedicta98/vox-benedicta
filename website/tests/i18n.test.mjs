// The two languages, watched from three sides: how dates and numbers are written, what the source says in one
// language only, and what the finished pages really show. Run after `npm run portal`.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';
import { date, list, number, quote, range } from '../src/i18n/format.js';
import { ALLOWED } from './lib/allowed.mjs';
import { language, texts } from './lib/language.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'out');
const walk = (dir, keep) =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f), keep) : keep(f) ? [join(dir, f)] : []));
const pages = (lang) => walk(join(out, lang), (f) => f === 'index.html').filter((f) => !f.includes(`${lang}/admin/`));
const address = (file) => '/' + relative(out, file).replace(/index\.html$/, '');

test('dates, numbers, lists and quotations are written as each language writes them', () => {
  assert.equal(date('hu', '2025-11-03'), '2025. november 3.');
  assert.equal(date('en', '2025-11-03'), '3 November 2025');
  assert.equal(date('hu', '2025-11'), '2025. november');
  assert.equal(date('en', '2025-11'), 'November 2025');
  assert.equal(range('hu', '2025-11-03', '2025-11-06'), '2025. november 3–6.');
  assert.equal(range('en', '2025-11-03', '2025-11-06'), '3–6 November 2025');
  assert.equal(range('hu', '2025-11-28', '2025-12-02'), '2025. november 28. – december 2.');
  assert.equal(range('en', '2025-11-28', '2025-12-02'), '28 November – 2 December 2025');
  assert.equal(range('hu', '2009', '2019'), '2009–2019');
  assert.equal(number('hu', 1234.5, 1), '1234,5');
  assert.equal(number('hu', 12345), '12\u00a0345');
  assert.equal(number('en', 12345.5, 1), '12,345.5');
  assert.equal(list('hu', ['a', 'b', 'c']), 'a, b és c');
  assert.equal(list('en', ['a', 'b', 'c']), 'a, b and c');
  assert.equal(quote('hu', 'x'), '„x”');
  assert.equal(quote('en', 'x'), '“x”');
});

test('every word of the interface exists in both languages', async () => {
  const { UI } = await import('../src/i18n/ui.js');
  const leaves = [];
  const visit = (v, path) => {
    if (v && typeof v === 'object' && Object.keys(v).length === 2 && ['hu', 'en'].every((l) => l in v && typeof v[l] !== 'object'))
      return leaves.push([path, v]);
    assert.ok(v && typeof v === 'object', `${path} is neither a pair nor a group`);
    for (const [k, x] of Object.entries(v)) visit(x, path ? `${path}.${k}` : k);
  };
  visit(UI, '');
  assert.ok(leaves.length > 20);
  for (const [path, pair] of leaves)
    for (const lang of ['hu', 'en']) {
      const said = typeof pair[lang] === 'function' ? pair[lang](3, 'x') : pair[lang];
      assert.ok(typeof said === 'string' && said.trim(), `${path}.${lang} says nothing`);
      // The names in braces are for whoever fills them in, not for the reader.
      const heard = language(said.replace(/\{\w+\}/g, ''));
      assert.ok(!heard || heard === lang || ALLOWED.some((a) => said.includes(a)), `${path}.${lang} sounds ${heard}: ${said}`);
    }
});

// What a person reads or hears must come from a pair, never from a word typed into the markup.
test('no component carries a sentence in one language only', async () => {
  const files = ['src/components', 'src/app', 'src/motion'].flatMap((d) => walk(join(root, d), (f) => f.endsWith('.jsx')));
  const spoken = new Set(['aria-label', 'alt', 'title', 'placeholder', 'aria-description', 'aria-roledescription', 'label']);
  const found = [];
  for (const file of files) {
    const { ast } = await prettier.__debug.parse(readFileSync(file, 'utf8'), { parser: 'babel', filepath: file });
    const visit = (node) => {
      if (!node || typeof node.type !== 'string') return;
      const here = `${relative(root, file)}:${node.loc?.start.line}`;
      if (node.type === 'JSXText' && /\p{L}{2}/u.test(node.value) && !ALLOWED.includes(node.value.trim()))
        found.push(`${here} text “${node.value.trim().slice(0, 60)}”`);
      if (
        node.type === 'JSXAttribute' &&
        spoken.has(node.name.name) &&
        node.value?.type === 'StringLiteral' &&
        /\p{L}{2}/u.test(node.value.value) &&
        !ALLOWED.includes(node.value.value)
      )
        found.push(`${here} ${node.name.name}="${node.value.value.slice(0, 60)}"`);
      for (const key in node) {
        const v = node[key];
        if (Array.isArray(v)) v.forEach(visit);
        else if (v && typeof v === 'object' && key !== 'loc') visit(v);
      }
    };
    visit(ast.program);
  }
  assert.deepEqual(found, []);
});

test('the two versions have the same pages, and each knows its own language and the other one', () => {
  const list = { hu: pages('hu').map(address), en: pages('en').map(address) };
  assert.deepEqual(
    list.hu.map((a) => a.slice(3)),
    list.en.map((a) => a.slice(3)),
  );
  for (const lang of ['hu', 'en'])
    for (const file of pages(lang)) {
      const html = readFileSync(file, 'utf8');
      const path = address(file);
      const twin = path.replace(/^\/(hu|en)/, lang === 'hu' ? '/en' : '/hu');
      assert.match(html, new RegExp(`<html[^>]* lang="${lang}"`), `${path} lang`);
      const alternate = (l) => html.match(new RegExp(`<link rel="alternate" hrefLang="${l}" href="([^"]+)"`, 'i'))?.[1];
      assert.ok(alternate(lang)?.endsWith(path), `${path} names itself as ${lang}`);
      assert.ok(alternate(lang === 'hu' ? 'en' : 'hu')?.endsWith(twin), `${path} names its twin`);
      assert.ok(alternate('x-default'), `${path} has a default`);
      assert.ok(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1].endsWith(path), `${path} canonical`);
      assert.match(html, new RegExp(`property="og:locale" content="${lang === 'hu' ? 'hu_HU' : 'en_GB'}"`), `${path} og:locale`);
      assert.match(html, new RegExp(`property="og:locale:alternate" content="${lang === 'hu' ? 'en_GB' : 'hu_HU'}"`), `${path} og:locale:alternate`);
      assert.match(html, new RegExp(`property="og:site_name" content="${lang === 'hu' ? 'Kis Benedek' : 'Benedek Kis'}"`), `${path} og:site_name`);
      assert.ok(existsSync(join(out, twin, 'index.html')), `${twin} exists`);
    }
});

test('no page says a sentence in the other language, and the name stands in the right order', () => {
  const wrong = new Map();
  for (const lang of ['hu', 'en'])
    for (const file of pages(lang))
      for (const { where, text } of texts(readFileSync(file, 'utf8'))) {
        if (ALLOWED.some((a) => text.includes(a))) continue;
        const heard = language(text);
        const order = lang === 'en' ? /\bKis Benedek\b/.test(text) : /\bBenedek Kis\b/.test(text);
        if ((heard && heard !== lang) || order) wrong.set(`${lang} ${where}: ${text.slice(0, 120)}`, address(file));
      }
  assert.deepEqual([...wrong].map(([what, page]) => `${page} ${what}`).slice(0, 40), []);
});
