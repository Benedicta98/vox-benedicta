// Lead sections (infobox) of the Wikipedia articles of (a) the 150 most populous counties (2020 census, stage/census-geo/counties.csv)
// and (b) every county the 'County executive' table lists -> raw/local-officials/wikipedia/countyleads_*.json ; stage/_wp_county_leads.json
// usage: NODE_USE_ENV_PROXY=1 node p15_wp_county_leads.mjs
import fs from 'node:fs'; import { wp, RAW, STAGE, ROOT, chunks } from './wd.mjs';
const items = JSON.parse(fs.readFileSync(STAGE + '/_wd_county_items.json', 'utf8')); const byFips = new Map(items.filter((x) => x.enwiki).map((x) => [x.fips, x]));
const cl = fs.readFileSync(ROOT + '/stage/census-geo/counties.csv', 'utf8').trim().split('\n').map((l) => l.split(',')); const h = cl[0];
const top = cl.slice(1).map((r) => [r[h.indexOf('geoid')], Number(r[h.indexOf('pop2020_blocks')]) || 0]).sort((a, b) => b[1] - a[1]).slice(0, 150).map((x) => x[0]);
const ex = fs.readFileSync(STAGE + '/county_executives.csv', 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')[1]);
const fips = [...new Set([...top, ...ex])].filter((f) => byFips.has(f)); const t2f = new Map(fips.map((f) => [byFips.get(f).enwiki, f]));
const out = {};
const take = (d) => { const norm = new Map((d.query.normalized ?? []).map((x) => [x.to, x.from])); for (const p of d.query.pages) { const rev = p.revisions?.[0]; const f = t2f.get(p.title) ?? t2f.get(norm.get(p.title)); if (rev && f) out[f] = { title: p.title, revid: rev.revid, timestamp: rev.timestamp, wikitext: rev.slots.main.content }; } };
for (const f of fs.readdirSync(RAW + '/wikipedia').filter((x) => /^countyleads_.*\.json$/.test(x))) take(JSON.parse(fs.readFileSync(`${RAW}/wikipedia/${f}`, 'utf8')));
const todo = [...t2f.keys()].filter((t) => !out[t2f.get(t)]); console.log('counties', fips.length, 'cached', Object.keys(out).length, 'to fetch', todo.length);
for (const c of chunks(todo, 50)) { take(await wp(`countyleads_${c[0].replace(/[^A-Za-z0-9]+/g, '_')}`, { action: 'query', prop: 'revisions', rvprop: 'content|timestamp|ids', rvslots: 'main', rvsection: '0', titles: c.join('|') })); console.log('items', Object.keys(out).length); fs.writeFileSync(STAGE + '/_wp_county_leads.json', JSON.stringify(out)); }
fs.writeFileSync(STAGE + '/_wp_county_leads.json', JSON.stringify(out)); console.log('done', Object.keys(out).length);
