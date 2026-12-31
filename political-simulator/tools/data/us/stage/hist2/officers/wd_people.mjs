// node wd_people.mjs <outdir> <people index jsonl> : all dated positions, parties, birth date, Bioguide id of the persons behind the articles
import fs from 'node:fs';
const [out, ixf] = process.argv.slice(2);
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function sparql(name, q) { const f = `${out}/${name}.json`; if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let i = 0; i < 12; i++) { await sleep(i ? 5000 * (i + 1) : 1500); const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(q) });
    if (r.ok) { const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); fs.writeFileSync(`${out}/${name}.rq`, q); return j; } console.log(name, r.status); await r.text(); } throw new Error('gave up ' + name); }
const Q = [...new Set(fs.readFileSync(ixf, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).qid).filter(Boolean))].sort(); fs.writeFileSync(out + '/_people.json', JSON.stringify(Q));
for (let i = 0; i < Q.length; i += 200) { const V = `VALUES ?p { ${Q.slice(i, i + 200).map((q) => 'wd:' + q).join(' ')} }`, n = i / 200;
  const a = await sparql('pp39_' + n, `SELECT ?p ?pos ?posLabel ?s ?sprec ?e ?eprec ?rank ?ofLabel WHERE { ${V} ?p p:P39 ?stm . ?stm ps:P39 ?pos ; wikibase:rank ?rank . OPTIONAL { ?stm pqv:P580 [ wikibase:timeValue ?s ; wikibase:timePrecision ?sprec ] } OPTIONAL { ?stm pqv:P582 [ wikibase:timeValue ?e ; wikibase:timePrecision ?eprec ] } OPTIONAL { ?stm pq:P642|pq:P1001|pq:P768 ?of } SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". } }`);
  const b = await sparql('ppid_' + n, `SELECT ?p ?pLabel ?human ?born ?bio ?party ?partyLabel ?ps ?pe WHERE { ${V} OPTIONAL { ?p wdt:P31 ?human } OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P1157 ?bio } OPTIONAL { ?p p:P102 ?m . ?m ps:P102 ?party . OPTIONAL { ?m pq:P580 ?ps } OPTIONAL { ?m pq:P582 ?pe } } SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". } }`);
  console.log(n, a.results.bindings.length, b.results.bindings.length); }
