// node wd_statements.mjs <outdir> <wiki index> <office_titles.json> <positions_by_jurisdiction.json> : P39 statements per office position, one query per office kind and chunk
import fs from 'node:fs';
const [out, ixf, otf, pjf] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function sparql(name, q) {
  const f = `${out}/${name}.json`; if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let i = 0; i < 12; i++) { await sleep(i ? 5000 * (i + 1) : 1500); const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(q) });
    if (r.ok) { const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); fs.writeFileSync(`${out}/${name}.rq`, q); return j; } console.log(name, r.status); await r.text(); }
  throw new Error('gave up ' + name);
}
const ix = new Map(fs.readFileSync(ixf, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.asked, r]));
const O = JSON.parse(fs.readFileSync(otf, 'utf8'));
const QST = { Q1166: 'MI', Q11703: 'VI', Q1204: 'IL', Q1207: 'ND', Q1211: 'SD', Q1212: 'MT', Q1214: 'WY', Q1221: 'ID', Q1223: 'WA', Q1227: 'NV', Q1261: 'CO', Q1370: 'VA', Q1371: 'WV', Q1384: 'NY', Q1387: 'RI', Q1391: 'MD', Q1393: 'DE', Q1397: 'OH', Q1400: 'PA', Q1408: 'NJ', Q1415: 'IN', Q1428: 'GA', Q1439: 'TX', Q1454: 'NC', Q1456: 'SC', Q1494: 'MS', Q1509: 'TN', Q1522: 'NM', Q1527: 'MN', Q1537: 'WI', Q1546: 'IA', Q1553: 'NE', Q1558: 'KS', Q1581: 'MO', Q1588: 'LA', Q1603: 'KY', Q1612: 'AR', Q1649: 'OK', Q16551: 'VT', Q16635: 'GU', Q16641: 'AS', Q16644: 'MP', Q173: 'AL', Q61: 'DC', Q771: 'MA', Q779: 'CT', Q782: 'HI', Q797: 'AK', Q812: 'FL', Q816: 'AZ', Q824: 'OR', Q829: 'UT', Q99: 'CA' };
const RX = { LG: /^(list of )?lieutenant governors? of/i, AG: /^(?!.*(assistant|deputy)).*attorneys? general/i, SS: /^(?!.*assistant).*secretar(y|ies) of (the )?(state|commonwealth)/i, TR: /treasurer|chief financial officer/i, AU: /auditor|comptroller|controller/i, SP: /superintendent/i };
const map = {}; const put = (q, k, why) => { if (!/^Q\d+$/.test(q) || ['Q7603902', 'Q7603657'].includes(q)) return; (map[q] ??= []).includes(k) || map[q].push(k); };
for (const [k, T] of Object.entries(O)) for (const t of T) { const r = ix.get(t); if (r?.qid) put(r.qid, k); }
{ const r = ix.get('Attorney General for the District of Columbia'); if (r?.qid) put(r.qid, 'DC:AG'); }
for (const b of JSON.parse(fs.readFileSync(pjf, 'utf8')).results.bindings) { const st = QST[b.st.value.split('/').pop()], l = b.posLabel.value; if (!st || /colonial/i.test(l)) continue; for (const [o, rx] of Object.entries(RX)) if (rx.test(l) && !(o === 'TR' && /comptroller/i.test(l))) put(b.pos.value.split('/').pop(), st + ':' + o); }
fs.writeFileSync(out + '/_positions.json', JSON.stringify(map, null, 0));
const byKind = {}; for (const [q, ks] of Object.entries(map)) (byKind[ks[0].split(':')[1]] ??= []).push(q);
for (const [o, Q] of Object.entries(byKind)) for (let i = 0; i < Q.length; i += 60) {
  const j = await sparql(`p39_${o}_${i / 60}`, `SELECT ?p ?pLabel ?pos ?s ?sprec ?e ?eprec ?rank ?party ?partyLabel ?of ?born ?article WHERE { VALUES ?pos { ${Q.slice(i, i + 60).map((q) => 'wd:' + q).join(' ')} } ?p p:P39 ?stm . ?stm ps:P39 ?pos ; wikibase:rank ?rank . ?p wdt:P31 wd:Q5 . OPTIONAL { ?stm pqv:P580 [ wikibase:timeValue ?s ; wikibase:timePrecision ?sprec ] } OPTIONAL { ?stm pqv:P582 [ wikibase:timeValue ?e ; wikibase:timePrecision ?eprec ] } OPTIONAL { ?stm pq:P4100|pq:P102 ?party } OPTIONAL { ?stm pq:P642 ?of } OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?article schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> } FILTER(!BOUND(?e) || ?e >= "1995-01-01T00:00:00Z"^^xsd:dateTime) FILTER(!BOUND(?s) || ?s < "2027-01-01T00:00:00Z"^^xsd:dateTime) SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`);
  console.log(o, i, Q.length, j.results.bindings.length);
}
