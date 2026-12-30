// Wikidata: US counties and equivalents (items with P882 = FIPS 6-4 county code): head of government (P6), office (P1313), legislative body (P194)
// -> raw/local-officials/wikidata/county_*.json ; stage/_wd_county_*.json
// usage: NODE_USE_ENV_PROXY=1 node p07_wd_counties.mjs
import fs from 'node:fs'; import { q, LABEL, STAGE } from './wd.mjs';
const all = await q('county_items', `SELECT ?item ?itemLabel ?fips ?enwiki WHERE { ?item wdt:P882 ?fips . OPTIONAL { ?art schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?enwiki } ${LABEL} }`);
const p6 = await q('county_p6', `SELECT ?item ?fips ?person ?personLabel ?rank ?start ?end ?personEnwiki ?party ?partyLabel WHERE { ?item wdt:P882 ?fips ; p:P6 ?st . ?st ps:P6 ?person ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
  OPTIONAL { ?a schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?personEnwiki } OPTIONAL { ?person wdt:P102 ?party } ${LABEL} }`);
const off = await q('county_p1313_p194', `SELECT ?item ?fips ?office ?officeLabel ?body ?bodyLabel ?seats WHERE { ?item wdt:P882 ?fips . { ?item wdt:P1313 ?office } UNION { ?item wdt:P194 ?body . OPTIONAL { ?body wdt:P1342 ?seats } } ${LABEL} }`);
const offices = [...new Set(off.map((o) => o.office).filter(Boolean))];
const use = {}; for (const o of off) if (o.office) (use[o.office] ??= new Set()).add(o.item);
const own = offices.filter((o) => use[o].size === 1);
const holders = own.length ? await q('county_office_holders', `SELECT ?office ?person ?personLabel ?rank ?start ?end ?personEnwiki ?party ?partyLabel WHERE { VALUES ?office { ${own.map((x) => 'wd:' + x).join(' ')} } ?person p:P39 ?st . ?st ps:P39 ?office ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
  OPTIONAL { ?a schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?personEnwiki } OPTIONAL { ?person wdt:P102 ?party } ${LABEL} }`) : [];
console.log('county items', all.length, 'distinct', new Set(all.map((x) => x.item)).size, '| P6 rows', p6.length, 'counties with P6', new Set(p6.map((x) => x.item)).size, '| office/body rows', off.length, 'own offices', own.length, 'holders', holders.length);
for (const [n, d] of Object.entries({ items: all, p6, off, holders })) fs.writeFileSync(`${STAGE}/_wd_county_${n}.json`, JSON.stringify(d));
