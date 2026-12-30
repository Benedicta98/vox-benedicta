// Coverage probe: current holders (open P39 statement) of offices that are, or are subclasses/instances of, the generic Wikidata
// positions sheriff (Q578478), district attorney (Q653368), state's attorney (Q10726370), county attorney (Q5177784),
// county executive (Q2998914), county judge (Q28130049), county commissioner (Q21266746). One light query per root, cached.
// -> stage/wd_sheriff_da_holders.csv     usage: NODE_USE_ENV_PROXY=1 node p19_wd_sheriff_da.mjs
import fs from 'node:fs'; import { q, LABEL, STAGE } from './wd.mjs';
const ROOTS = { Q578478: 'sheriff', Q653368: 'district attorney', Q10726370: "state's attorney", Q5177784: 'county attorney', Q2998914: 'county executive', Q28130049: 'county judge', Q21266746: 'county commissioner' };
const all = [];
for (const [id, name] of Object.entries(ROOTS)) {
  let rows = [];
  try { rows = await q(`holders_${id}`, `SELECT ?office ?officeLabel ?person ?personLabel ?start ?jurLabel ?jurFips ?partyLabel ?country WHERE { { ?office wdt:P279* wd:${id} } UNION { ?office wdt:P31 wd:${id} } ?st ps:P39 ?office . ?person p:P39 ?st . FILTER NOT EXISTS { ?st pq:P582 ?e } FILTER NOT EXISTS { ?person wdt:P570 ?d }
    OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?person wdt:P27 ?country } OPTIONAL { ?office wdt:P1001 ?jur . OPTIONAL { ?jur wdt:P882 ?jurFips } } OPTIONAL { ?person wdt:P102 ?party } ${LABEL} }`); } catch (e) { console.log(name, 'FAILED', String(e).slice(0, 100)); continue; }
  rows = rows.filter((r) => !r.country || r.country === 'Q30');
  const people = new Set(rows.map((r) => r.person));
  console.log(name, 'living holders without end date:', people.size, '| start>=2019:', new Set(rows.filter((r) => (r.start ?? '') >= '2019').map((r) => r.person)).size, '| office tied to a county FIPS:', new Set(rows.filter((r) => r.jurFips).map((r) => r.person)).size);
  for (const r of rows) all.push([name, r.office, r.officeLabel, r.person, r.personLabel, r.start, r.jurLabel, r.jurFips, r.partyLabel]);
}
const esc = (v) => /[",\n]/.test(v ?? '') ? '"' + v.replace(/"/g, '""') + '"' : (v ?? '');
fs.writeFileSync(STAGE + '/wd_sheriff_da_holders.csv', 'root,office,office_label,person,person_label,start,jurisdiction,jurisdiction_fips,party\n' + all.map((r) => r.map(esc).join(',')).join('\n') + '\n'); console.log('rows', all.length);
