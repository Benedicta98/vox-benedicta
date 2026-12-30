// Resolve labels the label service left as bare QIDs (people without an English label): take any label (mul/en-*/other language) via SPARQL.
// usage: NODE_USE_ENV_PROXY=1 node p02b_labels.mjs   -> stage/_wd_labels_fix.json {qid: label}
import fs from 'node:fs'; import { q, chunks, STAGE } from './wd.mjs';
const ids = fs.readFileSync(STAGE + '/_wd_qids_nolabel.txt', 'utf8').trim().split('\n').filter(Boolean); const out = {}; let i = 0;
for (const c of chunks(ids, 150)) for (const r of await q(`labels_fix_${String(i++).padStart(2, '0')}`, `SELECT ?p ?l (LANG(?l) AS ?lang) WHERE { VALUES ?p { ${c.map((x) => 'wd:' + x).join(' ')} } ?p rdfs:label ?l . FILTER(LANG(?l) IN ("mul","en","en-us","en-gb","en-ca","es","de","fr","nl","it","pt")) }`)) { const pr = ['en', 'mul', 'en-us', 'en-gb', 'en-ca'].indexOf(r.lang); if (!out[r.p] || (pr >= 0 && pr < out[r.p][1])) out[r.p] = [r.l, pr < 0 ? 9 : pr]; }
fs.writeFileSync(STAGE + '/_wd_labels_fix.json', JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v[0]])))); console.log('asked', ids.length, 'resolved', Object.keys(out).length);
