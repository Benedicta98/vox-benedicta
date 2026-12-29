/**
 * Politikusportrék a Wikimedia Commonsról: licenc és szerző rögzítése, bélyegkép letöltése.
 *   node tools/data/portraits.mjs && node tools/data/portraits-atlas.mjs
 * Csak szabad licencű (Commons) képet használ; a képen a vágáson és átméretezésen kívül semmi nem változik.
 * Kimenet: <gyorsítótár>/img/<azonosító>.jpg és <gyorsítótár>/portraits-meta.json (a portraits-atlas.mjs ebből készít atlaszt és forrásjegyzéket).
 */
import fs from 'node:fs'; import path from 'node:path';
import { cached, cacheDir, UA, chunks } from './wikidata.mjs';

const hu = JSON.parse(fs.readFileSync('data/people/hu.json', 'utf8')), world = JSON.parse(fs.readFileSync('data/people/world.json', 'utf8'));
const want = new Map(); for (const [set, l] of [['hu', hu.people], ['w', world.people]]) for (const p of l) if (p.img && !want.has(p.q)) want.set(p.q, { q: p.q, n: p.n, set, file: p.img.replace(/_/g, ' ') });
const dir = path.join(cacheDir, 'img'); fs.mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), text = (h) => (h ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
/** Szabad licencek a Commons licencneve alapján. Az Európai Parlament licence kimarad: az csak a teljes kép átvételét engedi, a kivágást nem. */
const FREE = /^(cc[ -]?by|cc[ -]?0|cc-zero|public domain|pd|gfdl|attribution|ogl|godl|kogl type 1|licence ouverte|kopimi|no restrictions|copyrighted free use|fal|wtfpl|mit|geograph)/i;

/** Udvarias letöltés: a kiszolgáló által kért várakozást (Retry-After) betartja, és legfeljebb ötször próbálkozik. */
async function get(url) { for (let i = 0; ; i++) { const r = await fetch(url, { headers: { 'User-Agent': UA } }); if (r.ok || i >= 4 || ![429, 500, 502, 503, 504].includes(r.status)) return r; await sleep(Math.max(2000 * (i + 1), (+r.headers.get('retry-after') || 0) * 1000 + 500)); } }
const info = new Map();
for (const c of chunks([...want.values()], 40)) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiurlwidth=330&iiextmetadatafilter=LicenseShortName%7CLicenseUrl%7CArtist%7CCredit%7CAttributionRequired%7CCopyrighted&titles=' + encodeURIComponent(c.map((x) => 'File:' + x.file).join('|'));
  const j = await cached('commons:' + url, async () => { const r = await get(url); if (!r.ok) throw new Error('Commons HTTP ' + r.status); await sleep(400); return r.json(); });
  const norm = new Map((j.query.normalized ?? []).map((n) => [n.from, n.to]));
  for (const x of c) { const t = norm.get('File:' + x.file) ?? 'File:' + x.file, pg = j.query.pages.find((p) => p.title === t), ii = pg?.imageinfo?.[0]; if (ii) info.set(x.q, { ...ii, title: pg.title }); }
}
// személyazonosság: a Commons szerkezeti adata („ábrázolja”, P180) megerősíti-e, hogy a képen az adott személy látható
const dep = new Map();
for (const c of chunks([...want.values()].filter((x) => info.has(x.q)), 40)) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=wbgetentities&format=json&sites=commonswiki&props=claims%7Cinfo&titles=' + encodeURIComponent(c.map((x) => 'File:' + x.file).join('|'));
  let j; try { j = await cached('commons-dep:' + url, async () => { const r = await get(url); if (!r.ok) throw new Error('Commons HTTP ' + r.status); await sleep(400); return r.json(); }); } catch (e) { console.log('az „ábrázolja” adat nem kérdezhető le:', e.message); continue; }
  const byTitle = new Map(Object.values(j.entities ?? {}).map((e) => [(e.title ?? '').replace(/_/g, ' '), ((e.statements ?? e.claims ?? {}).P180 ?? []).map((s) => s.mainsnak?.datavalue?.value?.id).filter(Boolean)]));
  for (const x of c) { const t = (info.get(x.q)?.title ?? 'File:' + x.file).replace(/_/g, ' '); if (byTitle.has(t)) dep.set(x.q, byTitle.get(t)); }
}
// ahol az „ábrázolja” adat nem a személyt nevezi meg: csak akkor zárjuk ki a képet, ha egy másik embert nevez meg (a műfaj, a helyszín vagy a ruházat megjelölése nem kizáró ok)
const others = new Set(); for (const [q, d] of dep) if (d.length && !d.includes(q)) for (const id of d) if (id !== 'Q5') others.add(id);
const human = new Set();
for (const c of chunks([...others].sort(), 45)) {
  const url = 'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=' + c.join('%7C');
  let j; try { j = await cached('wd-human:' + url, async () => { const r = await get(url); if (!r.ok) throw new Error('Wikidata HTTP ' + r.status); await sleep(400); return r.json(); }); } catch (e) { console.log('a megnevezett elemek típusa nem kérdezhető le:', e.message); for (const id of c) human.add(id); continue; }
  for (const [id, e] of Object.entries(j.entities ?? {})) if ((e.claims?.P31 ?? []).some((x) => x.mainsnak?.datavalue?.value?.id === 'Q5')) human.add(id);
}
const meta = [], skipped = [];
for (const x of want.values()) {
  const ii = info.get(x.q), m = ii?.extmetadata ?? {}, lic = text(m.LicenseShortName?.value), d = dep.get(x.q) ?? [];
  { const o = d.filter((id) => human.has(id)); if (!d.includes(x.q) && o.length) { skipped.push(`${x.n}: a Commons szerint a kép más személyt ábrázol (${o.slice(0, 3).join(', ')})`); continue; } }
  if (!ii || !/^image\/(jpeg|png|webp|tiff)$/.test(ii.mime) || !ii.thumburl || !lic || !FREE.test(lic) || Math.min(ii.width, ii.height) < 120) { skipped.push(`${x.n}: ${!ii ? 'nincs ilyen fájl' : !lic ? 'nincs licencadat' : !FREE.test(lic) ? 'licenc: ' + lic : ii.mime + ' ' + ii.width + '×' + ii.height}`); continue; }
  const f = path.join(dir, x.q + '.jpg');
  if (!fs.existsSync(f) || fs.statSync(f).size < 500) { const r = await get(ii.thumburl), ok = r.ok; if (ok) { fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); await sleep(250); } if (!ok) { skipped.push(`${x.n}: a kép nem tölthető le`); continue; } }
  meta.push({ q: x.q, n: x.n, set: x.set, file: x.file, dep: d.includes(x.q) ? 1 : 0, w: ii.width, h: ii.height, author: text(m.Artist?.value) || text(m.Credit?.value) || 'ismeretlen', lic, licUrl: m.LicenseUrl?.value ?? '', page: ii.descriptionurl });
}
fs.writeFileSync(path.join(cacheDir, 'portraits-meta.json'), JSON.stringify(meta));
const by = {}; for (const m of meta) by[m.lic] = (by[m.lic] ?? 0) + 1;
console.log('kért kép:', want.size, '| letöltve:', meta.length, '| kihagyva:', skipped.length); console.log('licencek:', JSON.stringify(by)); console.log('a Commons „ábrázolja” adata megerősíti:', meta.filter((m) => m.dep).length, '| csak a Wikidata arcképe:', meta.filter((m) => !m.dep).length);
fs.writeFileSync(path.join(cacheDir, 'portraits-skipped.txt'), skipped.join('\n')); console.log(skipped.slice(0, 12).join('\n'));
