// Governors of the 50 states + DC mayor + 5 territories from Wikidata (P39 with P580/P582), plus person details.
import fs from 'node:fs'; import { q, LABEL } from './wd.mjs';
const states = await q('states', fs.readFileSync(new URL('./q_states.rq', import.meta.url), 'utf8'));
const pos = [...new Set(states.map((s) => s.govpos).filter(Boolean))];
console.log('states', new Set(states.map((s) => s.st)).size, 'governor positions', pos.length, 'without govpos:', states.filter((s) => !s.govpos).map((s) => s.stLabel));
const rows = await q('governors_p39', `SELECT ?p ?pLabel ?pos ?s ?e ?party ?partyLabel ?repl ?by ?series ?elected WHERE { VALUES ?pos { ${pos.map((x) => 'wd:' + x).join(' ')} } ?p p:P39 ?stm . ?stm ps:P39 ?pos . ?p wdt:P31 wd:Q5 . OPTIONAL { ?stm pq:P580 ?s } OPTIONAL { ?stm pq:P582 ?e } OPTIONAL { ?stm pq:P102 ?party } OPTIONAL { ?stm pq:P1365 ?repl } OPTIONAL { ?stm pq:P1366 ?by } OPTIONAL { ?stm pq:P1545 ?series } OPTIONAL { ?stm pq:P2715 ?elected } FILTER(!BOUND(?e) || ?e >= "1985-01-01T00:00:00Z"^^xsd:dateTime) ${LABEL} }`);
console.log('statements', rows.length, 'people', new Set(rows.map((r) => r.p)).size, 'no start', rows.filter((r) => !r.s).length, 'no end', rows.filter((r) => !r.e).length);
const ids = [...new Set(rows.map((r) => r.p))];
const det = [];
for (let i = 0; i < ids.length; i += 150) det.push(...await q('governors_people_' + i / 150, `SELECT ?p ?pLabel ?born ?died ?sex ?party ?partyLabel ?ps ?pe ?enwiki WHERE { VALUES ?p { ${ids.slice(i, i + 150).map((x) => 'wd:' + x).join(' ')} } OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P570 ?died } OPTIONAL { ?p wdt:P21 ?sex } OPTIONAL { ?p p:P102 ?pst . ?pst ps:P102 ?party . OPTIONAL { ?pst pq:P580 ?ps } OPTIONAL { ?pst pq:P582 ?pe } } OPTIONAL { ?enwiki schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> } ${LABEL} }`));
console.log('detail rows', det.length);
