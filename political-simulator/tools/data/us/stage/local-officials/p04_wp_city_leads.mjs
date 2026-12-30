// Fetch the lead section (section 0 = infobox + intro) of the English Wikipedia article of every unit in the universe.
// Titles come from the Wikidata sitelinks (raw/local-officials/wikidata/city_base_*.json), ordered by 2025 population (largest first).
// 50 titles per request (the edge rate limit on the shared address is tight), cached; already cached chunks of any earlier run are reused.
// -> raw/local-officials/wikipedia/cityleads*_NN.json ; stage/_wp_city_leads.json  {qid: {title, revid, timestamp, wikitext}}
// usage: NODE_USE_ENV_PROXY=1 node p04_wp_city_leads.mjs [maxChunks]
import fs from 'node:fs'; import { wp, RAW, STAGE, chunks, simplify } from './wd.mjs';
const t2q = new Map();
for (const f of fs.readdirSync(RAW + '/wikidata').filter((x) => /^city_base_\d+\.json$/.test(x))) for (const r of simplify(JSON.parse(fs.readFileSync(`${RAW}/wikidata/${f}`, 'utf8')))) if (r.enwiki) t2q.set(r.enwiki, r.item);
const u = fs.readFileSync(STAGE + '/_universe_step1.csv', 'utf8').trim().split('\n').map((l) => l.split(',')); const qi = u[0].indexOf('qid');
const order = new Map(u.slice(1).map((r, i) => [r[qi], i]));
const out = {};
const take = (d) => { const norm = new Map((d.query.normalized ?? []).map((x) => [x.to, x.from])); for (const p of d.query.pages) { const rev = p.revisions?.[0]; const qid = t2q.get(p.title) ?? t2q.get(norm.get(p.title)); if (!rev || !qid) { console.log('no content/qid for', p.title); continue; } out[qid] = { title: p.title, revid: rev.revid, timestamp: rev.timestamp, wikitext: rev.slots.main.content }; } };
for (const f of fs.readdirSync(RAW + '/wikipedia').filter((x) => /^cityleads.*\.json$/.test(x))) take(JSON.parse(fs.readFileSync(`${RAW}/wikipedia/${f}`, 'utf8')));
const titles = [...t2q.keys()].filter((t) => !out[t2q.get(t)]).sort((a, b) => order.get(t2q.get(a)) - order.get(t2q.get(b)));
console.log('cached', Object.keys(out).length, 'to fetch', titles.length);
let n = 0; const max = Number(process.argv[2] ?? 99);
for (const c of chunks(titles, 50)) {
  if (n >= max) break;
  const d = await wp(`cityleads50_${c[0].replace(/[^A-Za-z0-9]+/g, '_')}`, { action: 'query', prop: 'revisions', rvprop: 'content|timestamp|ids', rvslots: 'main', rvsection: '0', titles: c.join('|') });
  if (d.continue) console.log('CONTINUE needed in chunk', n);
  take(d); n++; console.log('chunk', n, 'items', Object.keys(out).length);
  fs.writeFileSync(STAGE + '/_wp_city_leads.json', JSON.stringify(out));
}
fs.writeFileSync(STAGE + '/_wp_city_leads.json', JSON.stringify(out)); console.log('done', Object.keys(out).length);
