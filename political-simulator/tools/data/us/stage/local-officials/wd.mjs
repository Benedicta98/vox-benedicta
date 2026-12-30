// Wikidata SPARQL + MediaWiki API helpers for the local-officials family. Named on-disk cache under RAW (never re-downloads).
// Usage: NODE_USE_ENV_PROXY=1 node wd.mjs <name> <query-file.rq>   or import { q, wp } from './wd.mjs'
import fs from 'node:fs'; import path from 'node:path';
const src = fs.readFileSync('/home/user/vox-benedicta/political-simulator/tools/data/wikidata.mjs', 'utf8');
export const UA = /export const UA = '([^']+)'/.exec(src)[1]; // exactly the project's Wikimedia User-Agent
export const ROOT = '/tmp/claude-0/s/897627055868/scratchpad/us';
export const RAW = ROOT + '/raw/local-officials';
export const STAGE = ROOT + '/stage/local-officials';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const simplify = (d) => d.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.type === 'uri' && v.value.startsWith('http://www.wikidata.org/entity/') ? v.value.slice(31) : v.datatype?.endsWith('dateTime') ? v.value.slice(0, 10) : v.value])));
export async function q(name, query) {
  const f = path.join(RAW, 'wikidata', name + '.json');
  if (!fs.existsSync(f)) {
    for (let i = 0; ; i++) {
      const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(query) });
      if (r.ok) { fs.writeFileSync(f, await r.text()); fs.writeFileSync(path.join(RAW, 'wikidata', name + '.rq'), query); await sleep(1200); break; }
      if (i >= 4 || ![429, 500, 502, 503, 504].includes(r.status)) throw new Error(`HTTP ${r.status} ${name}: ${(await r.text()).slice(0, 300)}`);
      await sleep(6000 * (i + 1));
    }
  }
  return simplify(JSON.parse(fs.readFileSync(f, 'utf8')));
}
/** MediaWiki API (en.wikipedia.org) GET with named cache; params is an object. */
export async function wp(name, params) {
  const f = path.join(RAW, 'wikipedia', name + '.json');
  if (!fs.existsSync(f)) {
    const u = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
    for (let i = 0; ; i++) {
      let r; try { r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(90000) }); } catch (e) { console.error('fetch error', name, String(e).slice(0, 80)); if (i >= 20) throw e; await sleep(10000); continue; }
      if (r.ok) { const t = await r.text(); if (t.includes('"code":"maxlag"') || t.includes('"code":"ratelimited"')) { console.error('maxlag/ratelimited', name); await sleep(8000); if (i < 20) continue; throw new Error('maxlag ' + name); } fs.writeFileSync(f, t); await sleep(1500); break; }
      if (i >= 20 || ![429, 500, 502, 503, 504].includes(r.status)) throw new Error(`HTTP ${r.status} ${name}`);
      // the Wikimedia edge rate-limits the shared outbound address: honour Retry-After (seconds), add jitter
      const ra = Number(r.headers.get('retry-after')) || 10; console.error('HTTP', r.status, 'retry-after', ra, name); await sleep((ra + 1 + Math.random() * 4) * 1000);
    }
  }
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
export const LABEL = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }';
export const chunks = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
if (process.argv[1]?.endsWith('wd.mjs') && process.argv[2]) { const rows = await q(process.argv[2], fs.readFileSync(process.argv[3], 'utf8')); console.log(rows.length); console.log(rows.slice(0, 15)); }
