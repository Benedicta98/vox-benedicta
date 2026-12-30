// Fetch the lead section of the Wikipedia article of each mayor that the city infobox links to (or that Wikidata gives a sitelink for)
// -> raw/local-officials/wikipedia/mayorleads_*.json ; stage/_wp_mayor_leads.json {title: {revid,timestamp,wikitext}}
// usage: NODE_USE_ENV_PROXY=1 node p13_wp_mayor_leads.mjs
import fs from 'node:fs'; import { wp, RAW, STAGE, chunks } from './wd.mjs';
const csv = (f) => { const rows = []; let cur = [], cell = '', q = false; const t = fs.readFileSync(f, 'utf8'); for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; } else if (c === '"') q = true; else if (c === ',') { cur.push(cell); cell = ''; } else if (c === '\n') { cur.push(cell.replace(/\r$/, '')); rows.push(cur); cur = []; cell = ''; } else cell += c; } const h = rows.shift(); return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))); };
const titles = new Set();
for (const r of csv(STAGE + '/_wp_city_infobox.csv')) if (r.mayor_link && !/^(Mayor|City|List of|Town)/.test(r.mayor_link) && !r.mayor_link.includes(',')) titles.add(r.mayor_link.replace(/_/g, ' '));
for (const r of csv(STAGE + '/_wd_city_heads.csv')) { if (r.p6_person_enwiki) titles.add(r.p6_person_enwiki); if (r.p39_person_enwiki) titles.add(r.p39_person_enwiki); }
const out = {}; const redirects = {};
const take = (d) => { for (const x of d.query.redirects ?? []) redirects[x.from] = x.to; for (const x of d.query.normalized ?? []) redirects[x.from] = x.to; for (const p of d.query.pages) { const rev = p.revisions?.[0]; if (rev) out[p.title] = { revid: rev.revid, timestamp: rev.timestamp, wikitext: rev.slots.main.content }; } };
for (const f of fs.readdirSync(RAW + '/wikipedia').filter((x) => /^mayorleads_.*\.json$/.test(x))) take(JSON.parse(fs.readFileSync(`${RAW}/wikipedia/${f}`, 'utf8')));
const todo = [...titles].filter((t) => !out[t] && !out[redirects[t]]).sort(); console.log('titles', titles.size, 'cached', Object.keys(out).length, 'to fetch', todo.length);
let n = 0;
for (const c of chunks(todo, 50)) { take(await wp(`mayorleads_${c[0].replace(/[^A-Za-z0-9]+/g, '_')}`, { action: 'query', prop: 'revisions', rvprop: 'content|timestamp|ids', rvslots: 'main', rvsection: '0', redirects: '1', titles: c.join('|') })); console.log('chunk', ++n, Object.keys(out).length); fs.writeFileSync(STAGE + '/_wp_mayor_leads.json', JSON.stringify({ pages: out, redirects })); }
fs.writeFileSync(STAGE + '/_wp_mayor_leads.json', JSON.stringify({ pages: out, redirects })); console.log('done', Object.keys(out).length);
