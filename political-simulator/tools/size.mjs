/**
 * A kész oldal mérete csoportonként, az esbuild leltárából.
 *   node tools/size.mjs [--top 20] [--base régi-leltár.json] [--save leltár.json] [--limit bájt]
 * A kiadási buildet ideiglenes mappába készíti el; a dist/ nem változik. Hibával lép ki, ha az oldal a határnál nagyobb (alapértelmezés: 13,5 millió bájt, a fejlesztés vállalt kerete;
 * a közzététel kemény korlátja 16 777 216 bájt, azt a tools/build.mjs is ellenőrzi). --base: egy korábban --save kapcsolóval eltett leltárhoz mért eltérés.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);
/** az oldal mérete a 0026f4e változatnál: a további növekedés ehhez képest látszik */
const START = 11435011;
const LIMIT = +opt('limit', 13500000), HARD = 16777216, TOP = +opt('top', 0);

/** Az első illeszkedő sor a csoport. */
const GROUPS = [
  ['adat: amerikai modell', /^data\/usa\/.*json$/], ['adat: kitalált település', /^data\/fiction\/.*json$/], ['adat: Magyarország', /^data\/hu\/.*json$/],
  ['adat: világtérkép', /^data\/geo\/.*json$/], ['adat: személyek', /^data\/people\/.*json$/], ['adat: világ, egyéb', /json$/],
  ['kép: arcképek', /portrait.*\.webp$/], ['kép: egyéb', /\.(png|webp|jpg|avif)$/], ['betűk', /\.woff2$/], ['stílus', /\.css$|^src\/ui\/css\//],
  ['kód: megjelenítő, földgömb, termek, alakok', /^src\/(render|globe|scenes|characters)\//], ['kód: tévé és hang', /^src\/(tv|audio)\//], ['kód: felület', /^src\/(ui|app|save|i18n)\//],
  ['kód: amerikai modell', /^src\/usa\//], ['kód: motor, egyéb', /^src\//],
];
const sum = (meta) => {
  const g = {}, f = {};
  for (const [file, x] of Object.entries(Object.values(meta.outputs)[0].inputs)) { const k = GROUPS.find(([, re]) => re.test(file))?.[0] ?? 'egyéb'; g[k] = (g[k] ?? 0) + x.bytesInOutput; f[file] = x.bytesInOutput; }
  return { g, f };
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gps-meret-')), out = path.join(dir, 'index.html'), metaFile = path.join(dir, 'meta.json');
const r = spawnSync(process.execPath, [path.join(root, 'tools/build.mjs'), '--out', out, '--meta', metaFile], { encoding: 'utf8' });
if (r.status) { console.error(r.stderr || r.stdout); process.exit(1); }
const bytes = fs.statSync(out).size, meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')), now = sum(meta);
fs.rmSync(dir, { recursive: true, force: true });
if (opt('save', '')) fs.writeFileSync(opt('save', ''), JSON.stringify({ bytes, outputs: meta.outputs }));
const oldMeta = opt('base', '') ? JSON.parse(fs.readFileSync(opt('base', ''), 'utf8')) : null, old = oldMeta && sum(oldMeta);
const n = (x) => x.toLocaleString('hu-HU').padStart(12), d = (a, b) => (old ? ((a - b > 0 ? '+' : '') + (a - b).toLocaleString('hu-HU')).padStart(12) : '');
const keys = [...new Set([...Object.keys(now.g), ...Object.keys(old?.g ?? {})])].sort((a, b) => (now.g[b] ?? 0) - (now.g[a] ?? 0));
for (const k of keys) console.log(k.padEnd(46) + n(now.g[k] ?? 0) + `${((100 * (now.g[k] ?? 0)) / bytes).toFixed(1)} %`.padStart(9) + d(now.g[k] ?? 0, old?.g[k] ?? 0));
console.log('kész oldal'.padEnd(46) + n(bytes) + ' '.repeat(9) + d(bytes, oldMeta?.bytes ?? 0));
console.log(`növekedés a 0026f4e változat óta: ${(bytes - START).toLocaleString('hu-HU')} bájt`);
console.log(`tartalék a vállalt keretig: ${(LIMIT - bytes).toLocaleString('hu-HU')}, a közzétételi korlátig: ${(HARD - bytes).toLocaleString('hu-HU')} bájt`);
if (TOP) { console.log('\nlegnagyobb tételek'); for (const [f, b] of Object.entries(now.f).sort((a, b) => b[1] - a[1]).slice(0, TOP)) console.log(n(b) + '  ' + f); }
if (old) { const ch = [...new Set([...Object.keys(now.f), ...Object.keys(old.f)])].map((f) => [(now.f[f] ?? 0) - (old.f[f] ?? 0), f]).filter(([x]) => x).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])); if (ch.length) { console.log('\nváltozott fájlok'); for (const [x, f] of ch.slice(0, 30)) console.log(`${x > 0 ? '+' : ''}${x}`.padStart(12) + '  ' + f); } }
if (bytes > LIMIT) { console.error(`\nAz oldal ${bytes} bájt, a keret ${LIMIT} bájt.`); process.exitCode = 1; }
