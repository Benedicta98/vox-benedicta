/**
 * A beépített országadatok frissítése a Világbank nyílt adataiból. Csak azonos vagy újabb évű értéket vesz át.
 *   node tools/data/worldbank.mjs
 */
import fs from 'node:fs';
import { FIELDS, fetchWorldBank, validate } from '../../src/data/packages.ts';
const { ok, errors } = validate(await fetchWorldBank((i, n, what) => { if (what) console.log(`${i + 1}/${n} ${what}`); }));
if (!ok) throw new Error(errors.slice(0, 5).join(' '));
const f = 'data/world/countries.json', d = JSON.parse(fs.readFileSync(f, 'utf8')), by = new Map(d.rows.map((r) => [r.id, r])); let n = 0;
for (const q of ok.patches) { const [, id, k] = q.path.split('/'), r = by.get(id); if (!r) continue; const old = r[k]; if (FIELDS[k].list) r[k] = [[q.year, q.v], ...(old ?? []).filter((x) => x[0] !== q.year)].sort((a, b) => b[0] - a[0]).slice(0, 3); else if (!old || q.year >= old[0]) r[k] = [q.year, q.v]; else continue; n++; }
d.update = { title: ok.source.title, url: ok.source.url, version: ok.version, values: n };
fs.writeFileSync(f, JSON.stringify(d)); console.log('frissített érték:', n, '| kiadás:', ok.version);
