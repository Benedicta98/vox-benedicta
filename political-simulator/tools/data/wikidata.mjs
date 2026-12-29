/** Közös segédek a Wikidata lekérdezéséhez: gyorsítótár, udvarias ütemezés, egyszerű eredménysorok. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
/** A Wikimedia a gépi kliensektől kapcsolattartási címet kér; ez a projekt nyilvános címe (a felhasználó jóváhagyásával). */
export const UA = 'GPS-data-builder/2.0 (https://github.com/Benedicta98/vox-benedicta; open-source political simulation data tool)';
export const cacheDir = process.env.GPS_CACHE ?? path.join(process.env.TMPDIR ?? '/tmp', 'gps-wd'); fs.mkdirSync(cacheDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function cached(key, make) { const f = path.join(cacheDir, crypto.createHash('sha1').update(key).digest('hex') + '.json'); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')); const v = await make(); fs.writeFileSync(f, JSON.stringify(v)); return v; }
export async function getJson(url, tries = 4) { for (let i = 0; ; i++) { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json, application/json' } }); if (r.ok) return r.json(); if (i >= tries || ![429, 500, 502, 503, 504].includes(r.status)) throw new Error(`HTTP ${r.status}: ${url.slice(0, 120)}`); await sleep(2500 * (i + 1)); } }
/** SPARQL: minden sor egyszerű objektum; az entitások Q-azonosítóra rövidülnek, a dátumok éééé-hh-nn alakra. */
export async function sparql(q) {
  const d = await cached('sparql:' + q, async () => { const j = await getJson('https://query.wikidata.org/sparql?query=' + encodeURIComponent(q)); await sleep(700); return j; });
  return d.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.type === 'uri' && v.value.startsWith('http://www.wikidata.org/entity/') ? v.value.slice(31) : v.datatype?.endsWith('dateTime') ? v.value.slice(0, 10) : v.value])));
}
export const chunks = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
export const LABEL = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "hu,en". }';
