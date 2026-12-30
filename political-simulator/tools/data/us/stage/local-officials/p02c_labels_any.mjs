// Second pass for people still without a label: any language label, or the English Wikipedia sitelink title.
// usage: NODE_USE_ENV_PROXY=1 node p02c_labels_any.mjs  -> updates stage/_wd_labels_fix.json
import fs from 'node:fs'; import { q, chunks, STAGE } from './wd.mjs';
const ids = fs.readFileSync(STAGE + '/_wd_qids_nolabel.txt', 'utf8').trim().split('\n').filter(Boolean);
const out = JSON.parse(fs.readFileSync(STAGE + '/_wd_labels_fix.json', 'utf8')); const rest = ids.filter((x) => !out[x]); let i = 0;
for (const c of chunks(rest, 150)) for (const r of await q(`labels_any_${String(i++).padStart(2, '0')}`, `SELECT ?p (SAMPLE(?l) AS ?label) (SAMPLE(?t) AS ?title) WHERE { VALUES ?p { ${c.map((x) => 'wd:' + x).join(' ')} } OPTIONAL { ?p rdfs:label ?l } OPTIONAL { ?a schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t } } GROUP BY ?p`)) if (r.title || r.label) out[r.p] = (r.title ?? r.label).replace(/ \(.*\)$/, '');
fs.writeFileSync(STAGE + '/_wd_labels_fix.json', JSON.stringify(out)); console.log('rest', rest.length, 'total resolved', Object.keys(out).length);
