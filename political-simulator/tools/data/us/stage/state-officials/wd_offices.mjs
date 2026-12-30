// All Wikidata P39 statements for state-level offices (governor, lt. governor, AG, SoS, treasurer, auditor, chief justice, speaker, senate president / pro tem)
// -> stage/wd_office_statements.csv and a coverage matrix for the game's start dates.
import fs from 'node:fs'; import { q, LABEL } from './wd.mjs';
const STAGE = '/tmp/claude-0/s/897627055868/scratchpad/us/stage/state-officials/';
const inv = JSON.parse(fs.readFileSync(STAGE + 'wd_positions_inventory.json', 'utf8'));
const states = await q('states', '');
const abbr = Object.fromEntries(states.map((s) => [s.st, (s.iso ?? 'US-DC').slice(3)]));
const KINDS = ['gov', 'ltgov', 'ag', 'sos', 'treasurer', 'auditor', 'cj', 'speaker', 'senpres'];
const pos = inv.filter((r) => KINDS.includes(r.kind) && !/Colonial|House of Commons|Speaker of the (North Carolina|Tennessee) Senate|Speaker Pro Tempore|Speaker pro tempore|Vice Speaker|Vice President/.test(r.posLabel));
const meta = Object.fromEntries(pos.map((r) => [r.pos, r]));
const ids = pos.map((r) => r.pos), rows = [];
for (let i = 0; i < ids.length; i += 60) rows.push(...await q('office_statements_' + i / 60, `SELECT ?p ?pLabel ?pos ?s ?e ?sprec ?eprec ?party ?born ?died ?sex WHERE { VALUES ?pos { ${ids.slice(i, i + 60).map((x) => 'wd:' + x).join(' ')} } ?p p:P39 ?stm . ?stm ps:P39 ?pos . ?p wdt:P31 wd:Q5 . OPTIONAL { ?stm pqv:P580 [ wikibase:timeValue ?s ; wikibase:timePrecision ?sprec ] } OPTIONAL { ?stm pqv:P582 [ wikibase:timeValue ?e ; wikibase:timePrecision ?eprec ] } OPTIONAL { ?stm pq:P102 ?party } OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P570 ?died } OPTIONAL { ?p wdt:P21 ?sex } FILTER(!BOUND(?e) || ?e >= "1985-01-01T00:00:00Z"^^xsd:dateTime) ${LABEL} }`));
// dedupe (multiple born/party values multiply rows)
const seen = new Map();
for (const r of rows) { const k = [r.p, r.pos, r.s ?? '', r.e ?? ''].join('|'); if (!seen.has(k)) seen.set(k, { ...r, st: abbr[meta[r.pos].st], kind: /Pro Tempore|pro tempore/.test(meta[r.pos].posLabel) ? 'senprotem' : meta[r.pos].kind, posLabel: meta[r.pos].posLabel }); }
const all = [...seen.values()];
// Items whose English label was removed in favour of the default-for-all-languages label ("mul") come back as bare QIDs from the label service: fetch mul labels.
const nolabel = [...new Set(all.filter((r) => r.pLabel === r.p).map((r) => r.p))];
for (let i = 0; i < nolabel.length; i += 200) { const l = await q('office_mul_labels_' + i / 200, `SELECT ?p ?l WHERE { VALUES ?p { ${nolabel.slice(i, i + 200).map((x) => 'wd:' + x).join(' ')} } ?p rdfs:label ?l . FILTER(LANG(?l) IN ("mul", "en", "es")) }`); const m = Object.fromEntries(l.map((x) => [x.p, x.l])); for (const r of all) if (r.pLabel === r.p && m[r.p]) r.pLabel = m[r.p]; }
console.log('labels patched from mul:', nolabel.length, 'still unlabeled:', all.filter((r) => r.pLabel === r.p).length);
const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
const cols = ['st', 'kind', 'pos', 'posLabel', 'p', 'pLabel', 's', 'sprec', 'e', 'eprec', 'party', 'born', 'died', 'sex'];
fs.writeFileSync(STAGE + 'wd_office_statements.csv', cols.join(',') + '\n' + all.sort((a, b) => (a.st + a.kind + (a.s ?? '')).localeCompare(b.st + b.kind + (b.s ?? ''))).map((r) => cols.map((c) => esc(r[c])).join(',')).join('\n') + '\n');
console.log('statements', all.length, 'people', new Set(all.map((r) => r.p)).size);
const DATES = ['1993-01-25', '2001-01-25', '2009-01-25', '2017-01-25', '2021-01-25', '2025-01-25', '2026-12-30'];
const kinds = [...new Set(all.map((r) => r.kind))];
console.log('coverage = jurisdictions (of 56: 50 states + DC + 5 territories) with exactly one holder on the date / with 2+ holders; day-precision start dates only count (precision 11)');
for (const k of kinds) { const jur = new Set(all.filter((r) => r.kind === k).map((r) => r.st)); console.log(k.padEnd(10), 'jurisdictions with a position item:', jur.size, '| ' + DATES.map((d) => { let one = 0, many = 0; for (const st of jur) { const h = new Set(all.filter((r) => r.kind === k && r.st === st && r.s && r.s <= d && (!r.e || r.e > d)).map((r) => r.p)); if (h.size === 1) one++; else if (h.size > 1) many++; } return `${d.slice(0, 4)}:${one}/${many}`; }).join(' ')); }
console.log('year-only precision starts:', all.filter((r) => r.sprec && +r.sprec < 11).length, 'missing start:', all.filter((r) => !r.s).length);
