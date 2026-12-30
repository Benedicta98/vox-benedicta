// Wikidata SPARQL helper for the state-officials family. Named on-disk cache: RAW/wikidata/<name>.json (+ .rq with the query).
// Usage: NODE_USE_ENV_PROXY=1 node wd.mjs <name> <query-file.rq>   or import { q } from './wd.mjs'
import fs from 'node:fs'; import path from 'node:path';
const src = fs.readFileSync('/home/user/vox-benedicta/political-simulator/tools/data/wikidata.mjs', 'utf8');
export const UA = /export const UA = '([^']+)'/.exec(src)[1]; // exactly the project's Wikimedia User-Agent
export const RAW = '/tmp/claude-0/s/897627055868/scratchpad/us/raw/state-officials/wikidata';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function q(name, query) {
  const f = path.join(RAW, name + '.json');
  if (!fs.existsSync(f)) {
    for (let i = 0; ; i++) {
      const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(query) });
      if (r.ok) { fs.writeFileSync(f, await r.text()); fs.writeFileSync(path.join(RAW, name + '.rq'), query); await sleep(1000); break; }
      if (i >= 4 || ![429, 500, 502, 503, 504].includes(r.status)) throw new Error(`HTTP ${r.status} ${name}: ${(await r.text()).slice(0, 300)}`);
      await sleep(5000 * (i + 1));
    }
  }
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  return d.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.type === 'uri' && v.value.startsWith('http://www.wikidata.org/entity/') ? v.value.slice(31) : v.datatype?.endsWith('dateTime') ? v.value.slice(0, 10) : v.value])));
}
export const LABEL = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }';
if (process.argv[1].endsWith('wd.mjs') && process.argv[2]) { const rows = await q(process.argv[2], fs.readFileSync(process.argv[3], 'utf8')); console.log(rows.length); console.log(rows.slice(0, 15)); }
