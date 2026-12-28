/**
 * Politikusportrék a Wikimedia Commonsról: licenc és szerző rögzítése, bélyegkép letöltése.
 *   NODE_USE_ENV_PROXY=1 node tools/data/portraits.mjs && python3 tools/data/portraits.py
 * Csak szabad licencű (Commons) képet használ; a képen a vágáson és átméretezésen kívül semmi nem változik.
 * Kimenet: <gyorsítótár>/img/<azonosító>.jpg és <gyorsítótár>/portraits-meta.json (a .py ebből készít atlaszt és forrásjegyzéket).
 */
import fs from 'node:fs'; import path from 'node:path';
import { cached, cacheDir, UA, chunks } from './wikidata.mjs';

const hu = JSON.parse(fs.readFileSync('data/people/hu.json', 'utf8')), world = JSON.parse(fs.readFileSync('data/people/world.json', 'utf8'));
const want = new Map(); for (const [set, l] of [['hu', hu.people], ['w', world.people]]) for (const p of l) if (p.img && !want.has(p.q)) want.set(p.q, { q: p.q, n: p.n, set, file: p.img.replace(/_/g, ' ') });
const dir = path.join(cacheDir, 'img'); fs.mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), text = (h) => (h ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
const FREE = /^(cc[ -]?by|cc[ -]?0|cc-zero|public domain|pd|gfdl|attribution|ogl|kopimi|no restrictions|copyrighted free use|fal|wtfpl|mit|geograph)/i;

const info = new Map();
for (const c of chunks([...want.values()], 40)) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiurlwidth=330&iiextmetadatafilter=LicenseShortName%7CLicenseUrl%7CArtist%7CCredit%7CAttributionRequired%7CCopyrighted&titles=' + encodeURIComponent(c.map((x) => 'File:' + x.file).join('|'));
  const j = await cached('commons:' + url, async () => { const r = await fetch(url, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error('Commons HTTP ' + r.status); await sleep(300); return r.json(); });
  const norm = new Map((j.query.normalized ?? []).map((n) => [n.from, n.to]));
  for (const x of c) { const t = norm.get('File:' + x.file) ?? 'File:' + x.file, pg = j.query.pages.find((p) => p.title === t), ii = pg?.imageinfo?.[0]; if (ii) info.set(x.q, ii); }
}
const meta = [], skipped = [];
for (const x of want.values()) {
  const ii = info.get(x.q), m = ii?.extmetadata ?? {}, lic = text(m.LicenseShortName?.value);
  if (!ii || !/^image\/(jpeg|png|webp|tiff)$/.test(ii.mime) || !ii.thumburl || !lic || !FREE.test(lic) || Math.min(ii.width, ii.height) < 120) { skipped.push(`${x.n}: ${!ii ? 'nincs ilyen fájl' : !lic ? 'nincs licencadat' : !FREE.test(lic) ? 'licenc: ' + lic : ii.mime + ' ' + ii.width + '×' + ii.height}`); continue; }
  const f = path.join(dir, x.q + '.jpg');
  if (!fs.existsSync(f) || fs.statSync(f).size < 500) { let ok = false; for (let i = 0; i < 4 && !ok; i++) { const r = await fetch(ii.thumburl, { headers: { 'User-Agent': UA } }); if (r.ok) { fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); ok = true; await sleep(120); } else await sleep(2000 * (i + 1)); } if (!ok) { skipped.push(`${x.n}: a kép nem tölthető le`); continue; } }
  meta.push({ q: x.q, n: x.n, set: x.set, file: x.file, author: text(m.Artist?.value) || text(m.Credit?.value) || 'ismeretlen', lic, licUrl: m.LicenseUrl?.value ?? '', page: ii.descriptionurl });
}
fs.writeFileSync(path.join(cacheDir, 'portraits-meta.json'), JSON.stringify(meta));
const by = {}; for (const m of meta) by[m.lic] = (by[m.lic] ?? 0) + 1;
console.log('kért kép:', want.size, '| letöltve:', meta.length, '| kihagyva:', skipped.length); console.log('licencek:', JSON.stringify(by)); console.log(skipped.slice(0, 30).join('\n'));
