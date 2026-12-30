// Reconciled governor terms 1989-2026 for 50 states + 5 territories (+ DC mayors): Wikidata P39 statements as base, NGA as cross-check,
// three explicit patches where the cross-check showed Wikidata to be wrong/incomplete. Output: stage/governor_terms_reconciled.csv, governors_snapshots.json
import fs from 'node:fs'; import { q } from './wd.mjs';
const STAGE = '/tmp/claude-0/s/897627055868/scratchpad/us/stage/state-officials/';
const csv = (f) => { const t = fs.readFileSync(STAGE + f, 'utf8').replace(/\r/g, '').trim().split('\n'); const P = (l) => { const o = []; let c = '', qd = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (qd) { if (ch === '"' && l[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') qd = false; else c += ch; } else if (ch === '"') qd = true; else if (ch === ',') { o.push(c); c = ''; } else c += ch; } o.push(c); return o; }; const h = P(t[0]); return t.slice(1).map((l) => Object.fromEntries(P(l).map((v, i) => [h[i], v]))); };
const wd = csv('wd_office_statements.csv').filter((r) => r.kind === 'gov'), nga = csv('nga_governor_terms.csv');
// District of Columbia: the elected mayor (Q5190572) is the head of the executive; statements come from the raw governors_p39 result
for (const b of JSON.parse(fs.readFileSync('/tmp/claude-0/s/897627055868/scratchpad/us/raw/state-officials/wikidata/governors_p39.json', 'utf8')).results.bindings) if (b.pos.value.endsWith('/Q5190572') && b.s) wd.push({ st: 'DC', kind: 'gov', p: b.p.value.slice(31), pLabel: b.pLabel.value, s: b.s.value.slice(0, 10), e: b.e?.value.slice(0, 10) ?? '', party: b.party?.value.slice(31) ?? '', sprec: '11' });
const partyIds = [...new Set(wd.map((r) => r.party).filter(Boolean))];
const pl = Object.fromEntries((await q('party_labels', `SELECT ?p ?l WHERE { VALUES ?p { ${partyIds.map((x) => 'wd:' + x).join(' ')} } ?p rdfs:label ?l . FILTER(LANG(?l) = "en") }`)).map((x) => [x.p, x.l]));
const PC = (l) => !l ? '' : /New Progressive/.test(l) ? 'PNP' : /Popular Democratic/.test(l) ? 'PPD' : /^Democrat|Democratic Party$|Democratic.Farmer|Democratic-Nonpartisan|Democratic Party of/.test(l) ? 'D' : /^Republican|Republican Party/.test(l) ? 'R' : /independent/i.test(l) ? 'I' : /New Progressive/.test(l) ? 'PNP' : /Popular Democratic/.test(l) ? 'PPD' : /Alaska(n)? Independence/.test(l) ? 'AIP' : /Independence Party|Reform Party/.test(l) ? 'IPM' : /A Connecticut Party/.test(l) ? 'ACP' : /Covenant/.test(l) ? 'COV' : '?' + l;
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/-/g, ' ').replace(/[^a-z ]/g, '').split(' ').filter((x) => x && !['jr', 'sr', 'ii', 'iii'].includes(x));
const same = (a, b) => { const A = norm(a), B = norm(b); return A.length && B.length && (A.at(-1) === B.at(-1) || A.filter((x) => B.includes(x)).length >= 2 || B.includes(A.at(-1)) || A.includes(B.at(-1))); };
// Patches justified by the NGA cross-check (governors_nga_vs_wikidata.csv):
const PATCH_END = { 'PR|Q2277878|2021-01-02': '2025-01-02', 'CA|Q152451|2011-01-03': '2019-01-07' }; // Pierluisi: no end date in WD; Brown: WD end date after his successor's start
const ADD = [{ st: 'MN', p: 'Q346570', pLabel: 'Rudy Perpich', s: '1983-01-03', e: '1991-01-07', party: 'Q29552', src: 'nga' }]; // WD statement has no dates
// person-level party memberships (P102, sometimes dated) and the NGA 2026 winners (party of governors-elect)
const pp = {}; for (const f of fs.readdirSync('/tmp/claude-0/s/897627055868/scratchpad/us/raw/state-officials/wikidata').filter((x) => /^governors_people_\d+\.json$/.test(x))) for (const b of JSON.parse(fs.readFileSync('/tmp/claude-0/s/897627055868/scratchpad/us/raw/state-officials/wikidata/' + f, 'utf8')).results.bindings) { if (!b.partyLabel) continue; const k = b.p.value.slice(31); (pp[k] ??= []).push({ c: PC(b.partyLabel.value), s: b.ps?.value.slice(0, 10) ?? '', e: b.pe?.value.slice(0, 10) ?? '' }); }
const personParty = (qid, d) => { const l = (pp[qid] ?? []).filter((x) => !x.c.startsWith('?')); const dated = l.filter((x) => (x.s || x.e) && (!x.s || x.s <= d) && (!x.e || x.e > d)); if (dated.length) return [dated[0].c, 'wd-person-dated']; const u = [...new Set(l.map((x) => x.c))]; return u.length === 1 ? [u[0], 'wd-person'] : ['', 'none']; };
const partySwitches = (qid, s, e) => (pp[qid] ?? []).filter((x) => x.s && x.s > s && (!e || x.s < e) && !x.c.startsWith('?')).map((x) => `${x.s}:${x.c}`).join(' ');
const elect = Object.fromEntries(csv('nga_elections.csv').filter((r) => r.year === '2026' && r.winner).map((r) => [r.st, r]));
const rows = [];
for (const r of [...wd, ...ADD]) {
  if (!r.s || (r.sprec && +r.sprec < 11)) continue; let e = (r.e || '').slice(0, 10); const s = r.s.slice(0, 10); if (PATCH_END[`${r.st}|${r.p}|${s}`]) e = PATCH_END[`${r.st}|${r.p}|${s}`];
  if (e && e < '1989-01-01') continue;
  const score = (x) => { const A = norm(x.name), B = norm(r.pLabel); return (A.at(-1) === B.at(-1) ? 2 : 0) + A.filter((t) => B.includes(t)).length; }; const n = nga.filter((x) => x.st === r.st && score(x) >= 2).sort((a, b) => score(b) - score(a) || Math.abs(Date.parse(a.start) - Date.parse(s)) - Math.abs(Date.parse(b.start) - Date.parse(s))); const np = n[0]?.party ?? '';
  // party priority: dated person-level P102 > NGA person party (single-valued) > P39 statement qualifier > undated person-level P102; conflicts are kept for review
  const wdS = PC(pl[r.party]), ngaP = np && !/,/.test(np) ? PC(np.replace(/^Democrat$/, 'Democratic Party').replace(/^Republican$/, 'Republican Party')) : '', [ppc, pps] = personParty(r.p, s);
  let party = '', party_src = '';
  if (s > '2026-12-30' && elect[r.st] && same(elect[r.st].winner, r.pLabel)) { party = elect[r.st].winner_party; party_src = 'nga-election-2026'; }
  else if (pps === 'wd-person-dated') { party = ppc; party_src = pps; }
  else if (ngaP) { party = ngaP; party_src = wdS === ngaP ? 'nga+wd' : 'nga-person'; }
  else if (wdS) { party = wdS; party_src = 'wd-statement'; }
  else if (ppc) { party = ppc; party_src = pps; }
  const party_conflict = [wdS && wdS !== party ? 'wd-statement:' + wdS : '', ngaP && ngaP !== party ? 'nga:' + ngaP : ''].filter(Boolean).join(' ');
  rows.push({ st: r.st, qid: r.p, name: r.pLabel, start: s, end: e, party, party_src: party_src || 'none', party_switch_in_term: partySwitches(r.p, s, e), party_conflict, born: (r.born || n[0]?.born || '').slice(0, 10), born_nga: n[0]?.born ?? '', sex: r.sex === 'Q6581072' ? 'F' : r.sex === 'Q6581097' ? 'M' : '', nga_name: n[0]?.name ?? '', nga_url: n[0]?.url ?? '', src: r.src ?? (PATCH_END[`${r.st}|${r.p}|${s}`] ? 'wd+nga-end' : 'wd') });
}
rows.sort((a, b) => (a.st + a.start).localeCompare(b.st + b.start));
// PR/territorial parties: the governor's local party matters (PNP/PPD); national affiliation in the note. Known multi-party people keep '' until curated.
const cols = Object.keys(rows[0]); const esc = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
fs.writeFileSync(STAGE + 'governor_terms_reconciled.csv', cols.join(',') + '\n' + rows.map((r) => cols.map((c) => esc(r[c])).join(',')).join('\n') + '\n');
console.log('term rows', rows.length, 'people', new Set(rows.map((r) => r.qid)).size, 'no party', rows.filter((r) => !r.party).map((r) => r.st + ' ' + r.name).join('; '), '| odd party', rows.filter((r) => r.party.startsWith('?')).map((r) => r.st + ' ' + r.name + ' ' + r.party).join('; '));
console.log('party conflicts:', rows.filter((r) => r.party_conflict).map((r) => `${r.st} ${r.name} ${r.start} ${r.party}(${r.party_src}) vs ${r.party_conflict}`).join('; '));
console.log('no NGA match:', rows.filter((r) => !r.nga_name && r.st !== 'DC').map((r) => `${r.st} ${r.name} ${r.start}`).join('; '));
// continuity check: exactly one holder on the 15th of each month 1990-01..2026-12
let gaps = 0, dbl = 0; const sts = [...new Set(rows.map((r) => r.st))];
for (const st of sts) for (let y = 1990; y < 2027; y++) for (let m = 1; m <= 12; m++) { const d = `${y}-${String(m).padStart(2, '0')}-15`; const h = new Set(rows.filter((r) => r.st === st && r.start <= d && (!r.end || r.end > d)).map((r) => r.qid)); if (h.size === 0) { gaps++; if (gaps < 15) console.log('  gap', st, d); } else if (h.size > 1) { dbl++; if (dbl < 15) console.log('  double', st, d, [...h]); } }
console.log('jurisdictions (50 states + 5 territories + DC mayor)', sts.length, 'gaps', gaps, 'doubles', dbl);
const DATES = ['1993-01-20', '2001-01-20', '2009-01-20', '2017-01-20', '2021-01-20', '2025-01-20', '2026-12-30'], TERR = ['AS', 'GU', 'MP', 'PR', 'VI', 'DC'], snap = {};
const partyAt = (r, d) => r.party_switch_in_term.split(' ').filter(Boolean).map((x) => x.split(':')).filter(([a]) => a <= d).map(([, c]) => c).pop() ?? r.party;
for (const d of DATES) { const h = rows.filter((r) => r.start <= d && (!r.end || r.end > d)); snap[d] = Object.fromEntries(h.map((r) => [r.st, [r.name, partyAt(r, d), r.start, r.qid]])); const c = {}; for (const [st, v] of Object.entries(snap[d])) if (!TERR.includes(st)) c[v[1] || '?'] = (c[v[1] || '?'] ?? 0) + 1; console.log(d, 'jurisdictions', Object.keys(snap[d]).length, '50 states:', JSON.stringify(c), '| territories:', TERR.filter((t) => snap[d][t]).map((t) => t + ':' + snap[d][t][1]).join(' ')); }
fs.writeFileSync(STAGE + 'governors_snapshots.json', JSON.stringify({ source: 'Wikidata P39 (CC0), cross-checked with NGA governor pages; see governor_terms_reconciled.csv', dates: snap }));
