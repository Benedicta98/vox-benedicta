// Fetch Wikidata facts for the city/MCD universe (stage/local-officials/_universe_step1.csv) -> raw JSON (cached) + stage/_wd_*.json
// usage: NODE_USE_ENV_PROXY=1 node p02_wikidata.mjs
import fs from 'node:fs'; import { q, LABEL, chunks, STAGE } from './wd.mjs';
const lines = fs.readFileSync(STAGE + '/_universe_step1.csv', 'utf8').trim().split('\n'); const hdr = lines[0].split(',');
const qi = hdr.indexOf('qid'); const qids = [...new Set(lines.slice(1).map((l) => l.split(',')[qi]).filter(Boolean))];
console.log('qids', qids.length);
const V = (l) => l.map((x) => 'wd:' + x).join(' ');
const base = [], heads = [], bodies = [];
let i = 0;
for (const c of chunks(qids, 120)) {
  const n = String(i++).padStart(2, '0');
  base.push(...await q(`city_base_${n}`, `SELECT ?item ?itemLabel ?enwiki ?gnis ?fips ?parent ?parentLabel ?parentFips ?office ?officeLabel ?website WHERE { VALUES ?item { ${V(c)} }
    OPTIONAL { ?art schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?enwiki }
    OPTIONAL { ?item wdt:P590 ?gnis } OPTIONAL { ?item wdt:P774 ?fips }
    OPTIONAL { ?item wdt:P131 ?parent . OPTIONAL { ?parent wdt:P882 ?parentFips } }
    OPTIONAL { ?item wdt:P1313 ?office } OPTIONAL { ?item wdt:P856 ?website } ${LABEL} }`));
  heads.push(...await q(`city_p6_${n}`, `SELECT ?item ?person ?personLabel ?rank ?start ?end ?personEnwiki ?dob ?elected WHERE { VALUES ?item { ${V(c)} }
    ?item p:P6 ?st . ?st ps:P6 ?person ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } OPTIONAL { ?st pq:P2715 ?elected }
    OPTIONAL { ?a schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?personEnwiki } OPTIONAL { ?person wdt:P569 ?dob } ${LABEL} }`));
  bodies.push(...await q(`city_p194_${n}`, `SELECT ?item ?body ?bodyLabel ?seats ?bodyEnwiki WHERE { VALUES ?item { ${V(c)} } ?item wdt:P194 ?body . OPTIONAL { ?body wdt:P1342 ?seats }
    OPTIONAL { ?a schema:about ?body ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?bodyEnwiki } ${LABEL} }`));
}
console.log('base rows', base.length, 'p6 rows', heads.length, 'p194 rows', bodies.length);
// holders of the "office held by head of government" items (P39 statements on people) - often fresher than P6
const offices = [...new Set(base.map((b) => b.office).filter(Boolean))]; console.log('distinct offices', offices.length);
const holders = []; i = 0;
for (const c of chunks(offices, 100)) holders.push(...await q(`office_holders_${String(i++).padStart(2, '0')}`, `SELECT ?office ?person ?personLabel ?rank ?start ?end ?personEnwiki ?dob ?party ?partyLabel ?elected WHERE { VALUES ?office { ${V(c)} }
    ?person p:P39 ?st . ?st ps:P39 ?office ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } OPTIONAL { ?st pq:P4100 ?party } OPTIONAL { ?st pq:P2715 ?elected }
    OPTIONAL { ?a schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?personEnwiki } OPTIONAL { ?person wdt:P569 ?dob } ${LABEL} }`));
console.log('office holder rows', holders.length);
// parties of every person seen
const people = [...new Set([...heads, ...holders].map((h) => h.person))]; console.log('people', people.length);
const parties = []; i = 0;
for (const c of chunks(people, 200)) parties.push(...await q(`person_party_${String(i++).padStart(2, '0')}`, `SELECT ?person ?party ?partyLabel ?rank ?start ?end WHERE { VALUES ?person { ${V(c)} }
    ?person p:P102 ?st . ?st ps:P102 ?party ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } ${LABEL} }`));
console.log('party rows', parties.length);
for (const [n, d] of Object.entries({ base, heads, bodies, holders, parties })) fs.writeFileSync(`${STAGE}/_wd_${n}.json`, JSON.stringify(d));
