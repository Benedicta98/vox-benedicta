#!/usr/bin/env node
// Collects the files the browser preview needs and checks that it is self-contained.
//
//   node tools/build.js            # check + write dist/manifest.json (list of runtime files)
//   node tools/build.js --copy     # also copy them into dist/ (a static site: serve dist/ with any web server)
//
// There is no bundling or minifying: the preview runs straight from the ES modules. The build
// only decides WHICH files belong to the running game (no tests, tools, docs, Unreal project,
// development harnesses) and verifies that every relative import, stylesheet and data file
// they refer to exists inside that set.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

/** Runtime roots: [path, filter]. */
const INCLUDE = [
  ['index.html', () => true],
  ['app/src', (p) => p.endsWith('.js')],
  ['app/styles', (p) => p.endsWith('.css')],
  ['app/vendor', () => true],
  ['app/assets', () => true],
  ['sim', (p) => p.endsWith('.js') || p.endsWith('.json')],
  ['data/world/world.json', () => true],
  ['data/world/world.meta.json', () => true],   // source and licence register shown in the settings panel
];

function walk(abs, out) {
  const st = statSync(abs);
  if (st.isFile()) { out.push(abs); return; }
  for (const name of readdirSync(abs).sort()) {
    if (name.startsWith('.')) continue;
    walk(join(abs, name), out);
  }
}

export function collect() {
  const files = [];
  for (const [p, keep] of INCLUDE) {
    const abs = join(ROOT, p);
    if (!existsSync(abs)) continue;
    const found = [];
    walk(abs, found);
    for (const f of found) if (keep(f)) files.push(f);
  }
  return files.map((abs) => ({ abs, as: relative(ROOT, abs).split(sep).join('/'), bytes: statSync(abs).size }));
}

/** Relative references of a JS / CSS / HTML file that must resolve inside the runtime set. */
function references(file, text) {
  const refs = [];
  const add = (spec) => { if (spec && (spec.startsWith('./') || spec.startsWith('../'))) refs.push(spec.split(/[?#]/)[0]); };
  if (file.endsWith('.js')) {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
    for (const m of code.matchAll(/\b(?:import|export)\s+(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/g)) add(m[1]);
    for (const m of code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) add(m[1]);
  } else if (file.endsWith('.css')) {
    for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) add(m[1]);
    for (const m of text.matchAll(/@import\s+['"]([^'"]+)['"]/g)) add(m[1]);
  } else if (file.endsWith('.html')) {
    for (const m of text.matchAll(/\b(?:src|href)\s*=\s*"([^"]+)"/g)) add(m[1]);
    for (const m of text.matchAll(/"three[^"]*"\s*:\s*"([^"]+)"/g)) add(m[1]);
  }
  return refs;
}

export function check(files) {
  const have = new Set(files.map((f) => f.as));
  const problems = [];
  for (const f of files) {
    if (!/\.(js|css|html)$/.test(f.as) || f.as.startsWith('app/vendor/')) continue;
    const text = readFileSync(f.abs, 'utf8');
    const base = f.as.endsWith('.html') ? '.' : posix.dirname(f.as);
    for (const ref of references(f.as, text)) {
      const target = posix.normalize(posix.join(base, ref));
      if (target.endsWith('/')) continue;
      if (!have.has(target)) problems.push(`${f.as} → ${ref} (missing ${target})`);
    }
  }
  return problems;
}

function main() {
  const copy = process.argv.includes('--copy');
  const files = collect();
  const problems = check(files);
  const total = files.reduce((s, f) => s + f.bytes, 0);
  mkdirSync(DIST, { recursive: true });
  writeFileSync(join(DIST, 'manifest.json'), JSON.stringify({ files: files.map((f) => ({ as: f.as, bytes: f.bytes })), totalBytes: total, problems }, null, 1) + '\n');
  if (copy) {
    for (const d of ['app', 'sim', 'data']) rmSync(join(DIST, d), { recursive: true, force: true });
    for (const f of files) {
      const to = join(DIST, f.as);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(f.abs, to);
    }
  }
  const biggest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((f) => `${f.as} ${(f.bytes / 1048576).toFixed(1)} MB`);
  console.log(`${files.length} runtime files, ${(total / 1048576).toFixed(1)} MB${copy ? ' → dist/' : ''}`);
  console.log(`largest: ${biggest.join(', ')}`);
  if (problems.length) {
    console.error(`${problems.length} unresolved reference(s):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
