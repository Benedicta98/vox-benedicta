import fs from 'node:fs'; import { q, LABEL } from './wd.mjs';
const r = await q('fix_unmatched', fs.readFileSync(new URL('./q_fix.rq', import.meta.url), 'utf8')); for (const x of r) console.log(JSON.stringify(x));
const r2 = await q('fix_labels', `SELECT DISTINCT ?item ?itemLabel ?fips ?pop ?stateLabel WHERE { VALUES ?l {"Louisville"@en "Honolulu"@en "Lexington"@en "Macon"@en "St. George"@en "Fulshear"@en "Celina"@en "Methuen"@en "Milford"@en} ?item rdfs:label ?l ; wdt:P17 wd:Q30 ; wdt:P1082 ?pop . FILTER(?pop>15000) OPTIONAL{?item wdt:P774 ?fips} OPTIONAL{?item wdt:P131+ ?state . ?state wdt:P31 wd:Q35657} ${LABEL} }`);
for (const x of r2) console.log(JSON.stringify(x));
