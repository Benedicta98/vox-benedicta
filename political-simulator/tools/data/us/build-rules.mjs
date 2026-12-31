#!/usr/bin/env node
// Az amerikai adatcsomag szabálytáblája: data/usa/rules.json (tulajdonos: `rules`).
// Bemenet: a felderítők előkészített táblái (stage/state-rules-government, stage/state-rules-elections,
// stage/local-officials/state_local_rules.csv, stage/executive-courts-ec) és a 2025–2026-os kutatási jegyzetek.
// A szöveges értékekből rövid kódok és számok lesznek; minden cella bizonyítási betűt (o megnyitott hivatalos forrás,
// c másodlagos forrás erősíti meg, u nem igazolt = modellfeltevés) és forrásazonosítót kap. Amit nem lehet kódolni,
// az kimarad, és a futás végi jelentés felsorolja. Futtatás: node tools/data/us/build-rules.mjs
import fs from 'node:fs';
import path from 'node:path';
import { STAGE, csv, spine, write, must, encInts, encStrs, RESEARCH } from './codec.mjs';

const NOTE = JSON.parse(fs.readFileSync(path.join(RESEARCH, 'facts-2026-notes.json'), 'utf8')); // a kutatási jegyzetek felhasznált tényei
const J = (f) => JSON.parse(fs.readFileSync(path.join(STAGE, f), 'utf8'));
const SP = spine().st, N = SP.length, USPS = SP.map((s) => s.usps);
const IDX = Object.fromEntries(USPS.map((u, i) => [u, i]));
must(N === 56, 'a gerinc nem 56 egység');
const S50 = USPS.filter((u, i) => +SP[i].fips <= 56 && u !== 'DC');
must(S50.length === 50, 'nem 50 tagállam');
const TERR = USPS.filter((u, i) => +SP[i].fips > 56);

// ------------------------------------------------------------------ források
const SRC = new Map();
const src = (id, pub, title, url, got, lic, kind) => { must(!SRC.has(id), 'kettős forrás ' + id); SRC.set(id, { id, pub, title, url, got, lic, kind }); };
const PD = 'közkincs (szövetségi kormányzati mű)';
const FACT = 'csak tények, szöveg nélkül';
const CC = 'CC BY-SA 4.0 (csak tények)';
const GOT = '2026-12-30';
const isOfficial = (id) => { const r = SRC.get(id); must(r, 'ismeretlen forrás ' + id); return r.kind === 'official'; };

const GJ = J('state-rules-government/state_rules.json'), G = GJ.states, GS = GJ.meta.sources;
src('bos21', 'The Council of State Governments', GS.bos21.title, GS.bos21.url, GOT, FACT, 'official');
src('nga26', GS.nga26.publisher, GS.nga26.title, 'https://www.nga.org/governors/elections/', GOT, FACT, 'official');
src('stc25', GS.stc25.publisher, GS.stc25.title, 'https://www2.census.gov/programs-surveys/stc/', GOT, PD, 'official');
src('asfin', GS.asfin.publisher, GS.asfin.title, 'https://www2.census.gov/programs-surveys/state/', GOT, PD, 'official');
src('tiger26', GS.tiger26.publisher, GS.tiger26.title, 'https://www2.census.gov/geo/tiger/', GOT, PD, 'official');
src('osmeta', 'Open States / Plural Policy', 'Open States metadata (openstates-core)', 'https://raw.githubusercontent.com/openstates/openstates-core/', GOT, 'MIT', 'tertiary');
src('wpcmp', 'Wikipedia', 'Comparison of U.S. state and territory governments', GS.wpcmp.url, GOT, CC, 'tertiary');
src('wptl', 'Wikipedia', 'Term limits in the United States', GS.wptl.url, GOT, CC, 'tertiary');
src('wsG', 'keresési összefoglalók (KFF, CBPP, Tax Foundation, Ballotpedia, tagállami oldalak)', 'state-rules-government: web search log', '', GOT, FACT, 'tertiary');

const EJ = J('state-rules-elections/state_election_rules.json'), ES = EJ.states;
const WPID = new Map();
Object.keys(EJ.sources).filter((k) => k.startsWith('wp:')).sort().forEach((k, i) => WPID.set(k, 'wp' + String(i + 1).padStart(2, '0')));
for (const [id, r] of Object.entries(EJ.sources)) {
  if (id === 'bg' || /^ws\d+$/.test(id)) continue;
  if (id.startsWith('wp:')) { src(WPID.get(id), 'Wikipedia', id.slice(3).replace(/@\d+$/, ''), r.url, (r.fetched ?? GOT).slice(0, 10), CC, 'tertiary'); continue; }
  must(r.kind === 'official', 'váratlan forrásfajta: ' + id);
  if (id.startsWith('crs-')) src(id, 'Congressional Research Service', r.publisher.replace(/^Congressional Research Service, /, '').replace(/, via api\.congress\.gov$/, ''), r.url, GOT, PD, 'official');
  else if (id.startsWith('nara-')) src(id, 'National Archives (NARA)', 'Electoral College: ' + id.slice(5), r.url, GOT, PD, 'official');
  else if (id === 'fec-pdates') src(id, 'Federal Election Commission', 'Presidential and congressional primary dates 2012–2026', 'https://www.fec.gov/resources/cms-content/documents/', GOT, PD, 'official');
  else must(false, 'kezeletlen forrás: ' + id);
}
src('wsE', 'keresési összefoglalók (NCSL, Ballotpedia, tagállami hivatalok)', 'state-rules-elections: web search notes 2026-12-30', '', GOT, FACT, 'tertiary');
src('isd12', 'U.S. Census Bureau', 'Individual State Descriptions: 2012 (G12-CG-ISD)', 'https://www2.census.gov/govs/cog/2012isd.pdf', GOT, PD, 'official');
src('cog92', 'U.S. Census Bureau', '1992 Census of Governments, Vol. 1 No. 2, Popularly Elected Officials, Appendix A', 'https://www2.census.gov/programs-surveys/apes/tables/gc92-1-2.pdf', GOT, PD, 'official');
src('wpSh', 'Wikipedia', 'Sheriff (United States)', 'https://en.wikipedia.org/w/index.php?oldid=1391909666', '2026-12-16', CC, 'tertiary');
src('wpDa', 'Wikipedia', 'District attorney', 'https://en.wikipedia.org/w/index.php?oldid=1385003200', '2026-11-11', CC, 'tertiary');
src('wpCe', 'Wikipedia', 'County executive', 'https://en.wikipedia.org/w/index.php?oldid=1391713648', '2026-12-15', CC, 'tertiary');
src('const', 'National Archives (NARA)', 'Constitution of the United States: transcription', 'https://www.archives.gov/founding-docs/constitution-transcript', GOT, PD, 'official');
src('amend', 'National Archives (NARA)', 'Constitution: Amendments 11–27', 'https://www.archives.gov/founding-docs/amendments-11-27', GOT, PD, 'official');
src('usc3', 'National Archives (NARA)', 'Electoral College provisions: 3 U.S.C. ch. 1 as amended by the Electoral Count Reform Act of 2022', 'https://www.archives.gov/electoral-college/provisions', GOT, PD, 'official');
src('naraEC', 'National Archives (NARA)', 'Electoral College: allocation, electors', 'https://www.archives.gov/electoral-college/allocation', GOT, PD, 'official');
src('senate', 'U.S. Senate', 'Powers and procedures pages; veto, cloture and impeachment counts', 'https://www.senate.gov/about/powers-procedures.htm', GOT, PD, 'official');
src('crsGap', 'Congressional Research Service', 'RS20348 Federal Funding Gaps: A Brief Overview, v49 (2026-05-26), summary', 'https://api.congress.gov/v3/crsreport/RS20348', GOT, PD, 'official');
src('omb27', 'Office of Management and Budget', 'Historical Tables FY2027: introduction and Table 7.3 (statutory debt limits)', 'https://www.whitehouse.gov/omb/information-resources/budget/historical-tables/', GOT, PD, 'official');
src('cen20', 'U.S. Census Bureau', '2020 Census apportionment table', 'https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/', GOT, PD, 'official');
src('cl', 'unitedstates/congress-legislators', 'legislators-current, legislators-historical (YAML): terms of the non-voting members of the House', 'https://github.com/unitedstates/congress-legislators', GOT, 'CC0-1.0', 'academic');
src('scotus', 'Supreme Court of the United States', 'Members of the Court', 'https://www.supremecourt.gov/about/members_text.aspx', GOT, PD, 'official');
src('wpShut', 'Wikipedia', 'Government shutdowns in the United States', 'https://en.wikipedia.org/w/index.php?oldid=1393098669', GOT, CC, 'tertiary');
src('wpNom', 'Wikipedia', 'Democratic and Republican Party presidential primaries 2012–2024 (7 pages)', 'https://en.wikipedia.org/wiki/United_States_presidential_primary', GOT, CC, 'tertiary');
src('rs26', 'GPS kutatási jegyzet (Wikipedia, Ballotpedia, AP, NCSL alapján)', 'facts-states-2026, facts-federal-2026: 2025–2026 changes', 'https://en.wikipedia.org/wiki/2026_United_States_ballot_measures', GOT, CC, 'tertiary');

// a kétes cellák javításának forrásai (README-fixes.md)
src('wpARGA', 'Wikipedia', 'Arkansas General Assembly', 'https://en.wikipedia.org/w/index.php?oldid=1391436605', GOT, CC, 'tertiary');
src('wpSDL', 'Wikipedia', 'South Dakota Legislature', 'https://en.wikipedia.org/w/index.php?oldid=1388752279', GOT, CC, 'tertiary');
src('wpNDS', 'Wikipedia', 'North Dakota Senate', 'https://en.wikipedia.org/w/index.php?oldid=1389445713', GOT, CC, 'tertiary');
src('wpNYS', 'Wikipedia', 'New York State Senate', 'https://en.wikipedia.org/w/index.php?oldid=1392710105', GOT, CC, 'tertiary');
src('wpORSPI', 'Wikipedia', 'Oregon Superintendent of Public Instruction', 'https://en.wikipedia.org/w/index.php?oldid=1390213502', GOT, CC, 'tertiary');
src('wpMPAG', 'Wikipedia', 'Attorney General of the Northern Mariana Islands', 'https://en.wikipedia.org/w/index.php?oldid=1373633988', GOT, CC, 'tertiary');
src('wpMS20', 'Wikipedia', '2020 Mississippi elections', 'https://en.wikipedia.org/w/index.php?oldid=1385026928', GOT, CC, 'tertiary');
src('wsF', 'keresési összefoglalók (Ballotpedia, NCSL, Justia, tagállami oldalak)', 'pack-fixes: web search notes 2026-12-30', '', GOT, FACT, 'tertiary');
// a történelmi tisztségviselői tábla által cáfolt cellák forrásai (README-fixes.md, második rész)
src('wpFLA8', 'Wikipedia', '1998 Florida Amendment 8', 'https://en.wikipedia.org/w/index.php?oldid=1386375971', '2026-12-31', CC, 'tertiary');
src('wpFLDOE', 'Wikipedia', 'Florida Department of Education', 'https://en.wikipedia.org/w/index.php?oldid=1377843862', '2026-12-31', CC, 'tertiary');
src('wpFLCFO', 'Wikipedia', 'Chief Financial Officer of Florida', 'https://en.wikipedia.org/w/index.php?oldid=1390154614', '2026-12-31', CC, 'tertiary');
src('wpMNT', 'Wikipedia', 'Minnesota State Treasurer', 'https://en.wikipedia.org/w/index.php?oldid=1375782148', '2026-12-31', CC, 'tertiary');
src('wpMNA2', 'Wikipedia', '1998 Minnesota Amendment 2', 'https://en.wikipedia.org/w/index.php?oldid=1382551126', '2026-12-31', CC, 'tertiary');
src('wpGUAG', 'Wikipedia', 'Attorney General of Guam', 'https://en.wikipedia.org/w/index.php?oldid=1383625652', '2026-12-31', CC, 'tertiary');
src('wpGUM', 'Wikipedia', 'Douglas Moylan', 'https://en.wikipedia.org/w/index.php?oldid=1386399068', '2026-12-31', CC, 'tertiary');
src('wpDCAG', 'Wikipedia', 'Attorney General for the District of Columbia', 'https://en.wikipedia.org/w/index.php?oldid=1373621505', '2026-12-31', CC, 'tertiary');
src('wpNJLG', 'Wikipedia', 'Lieutenant Governor of New Jersey', 'https://en.wikipedia.org/w/index.php?oldid=1386843485', '2026-12-31', CC, 'tertiary');
src('wpINSPI', 'Wikipedia', 'Indiana Superintendent of Public Instruction', 'https://en.wikipedia.org/w/index.php?oldid=1390889553', '2026-12-31', CC, 'tertiary');
src('wsH', 'keresési összefoglalók (Florida alkotmánya, legiscan, Ballotpedia News, Chalkbeat)', 'hist-offices: web search notes 2026-12-31', '', '2026-12-31', FACT, 'tertiary');

// ------------------------------------------------------------------ kulcsok és cellák
const FR = ['1/2', '3/5', '2/3', '3/4'];
const KD = {}, KEYS = [], cells = {};
function def(k, t, dom) { must(!KD[k], 'kettős kulcs ' + k); KD[k] = { t, dom: dom ? new Set(dom) : null }; KEYS.push(k); cells[k] = new Array(N).fill(null); }
const uncoded = [];   // [tagállam, kulcs, nyers érték]
const footCoded = []; // lábjegyzetből kódolt cellák: [tagállam, kulcs, kód]
const conflicts = []; // forrásütközések: [tagállam, kulcs, választott, másik]
const applied = [];   // 2025–2026-os felülírások: [tagállam, kulcs, új érték, forrás]
const partial = [];   // részben kódolt cellák (a cella egy része kimaradt): [tagállam, kulcs, nyers érték]
function checkVal(k, v, who) {
  const d = KD[k]; must(d, 'ismeretlen kulcs ' + k);
  if (d.t === 'n') must(typeof v === 'number' && Number.isFinite(v), `nem szám: ${k} ${who} ${v}`);
  else if (d.t === 'b') must(v === 0 || v === 1, `nem igen/nem érték: ${k} ${who} ${v}`);
  else { must(typeof v === 'string' && v !== '' && !v.includes('|'), `rossz kód: ${k} ${who} ${v}`); if (d.dom) must(d.dom.has(v), `tartományon kívüli kód: ${k} ${who} ${v}`); }
}
/** `s`: az ELSŐ forrás az, amelyik az értéket kimondja – az olvasó (`ruleGrade`, `ruleCell().grade`) eszerint minősít; a többi csak ellenőrzés vagy részadat. */
function put(k, st, v, p, s, a) {
  must(st >= 0 && st < N, 'rossz tagállam: ' + k); checkVal(k, v, USPS[st]);
  must(p === 'o' || p === 'c' || p === 'u', `rossz bizonyítási betű: ${k} ${USPS[st]}`);
  for (const id of s) must(SRC.has(id), 'ismeretlen forrás: ' + id);
  if (p === 'o') must(s.some(isOfficial), `o betű hivatalos forrás nélkül: ${k} ${USPS[st]}`);
  cells[k][st] = { v, p, s: [...s], a: Number(a) || 2026 };
}
const NA = { na: 1 };
/** Az alkotmány szövegéből vett cellák évjárata: a 27. alkotmánykiegészítést 1992. május 7-én ratifikálták (a NARA megnyitott oldala szerint), a szöveg azóta változatlan. */
const CONST_ASOF = 1992;
const fn = (s) => String(s).replace(/\s*\((?:[a-z]{1,3}|a-\d+)\)/g, '').trim();
const yn = (v) => { const t = fn(v).toLowerCase(); return t.startsWith('yes') ? 1 : t.startsWith('no') ? 0 : undefined; };
function frac(v) {
  const t = fn(v).toLowerCase();
  if (/^(2\/3|two-thirds)/.test(t)) return '2/3'; if (/^(3\/5|three-fifths)/.test(t)) return '3/5';
  if (/^(3\/4|three-fourths)/.test(t)) return '3/4'; if (/^(majority|constitutional majority)/.test(t)) return '1/2'; return undefined;
}
const gsrc = (c) => [...new Set(c.s.map((x) => (x === 'ws' ? 'wsG' : x)).filter((x) => x !== 'bg'))];
const gproof = (c) => (c.p === 'unverified' ? 'u' : c.p === 'confirmed' ? 'c' : isOfficial(gsrc(c)[0]) ? 'o' : 'c');
/** Egy kormányzati kulcs minden cellájának kódolása: a `parse` undefined eredménye „nem kódolható”, a null „kimarad”. */
function fromG(key, gkey, parse) {
  for (let i = 0; i < N; i++) {
    const st = USPS[i], c = G[st]?.[gkey]; if (!c) continue;
    const r = parse(String(c.v), c, st);
    if (r === undefined) { uncoded.push([st, key, String(c.v).slice(0, 70)]); continue; }
    if (r === null) continue; if (r === NA) { cells[key][i] = NA; continue; }
    put(key, i, r, gproof(c), gsrc(c), c.asof);
  }
}
const num = (v) => { const t = fn(v); return /^-?\d+(\.\d+)?$/.test(t) ? +t : undefined; };

// --- jogállás
def('status', 'e', ['s', 'd', 't']); def('status.cong', 'e', ['v', 'd', 'r', '0']); def('status.pres', 'b');
fromG('status', 'kind', (v) => ({ state: 's', 'federal district': 'd', territory: 't' })[v]);
for (let i = 0; i < N; i++) {
  const st = USPS[i], kind = cells.status[i]?.v; must(kind, 'hiányzó jogállás: ' + st);
  if (kind === 's') { put('status.cong', i, 'v', 'o', ['const'], CONST_ASOF); put('status.pres', i, 1, 'o', ['const'], CONST_ASOF); continue; }
  const c = G[st]['status.congress'], p = G[st]['status.president']; must(c && p, 'hiányzó jogállási cella: ' + st);
  put('status.cong', i, /Resident Commissioner/.test(c.v) ? 'r' : /non-voting Delegate/.test(c.v) ? 'd' : must(false, 'jogállás: ' + c.v), 'u', [], 2026);
  if (st === 'DC') { must(/^3 electors/.test(p.v), 'DC elektorai'); put('status.pres', i, 1, 'o', ['amend'], CONST_ASOF); }
  else { must(/^no electors/.test(p.v), 'terület elektorai: ' + p.v); put('status.pres', i, 0, 'u', [], 2026); }
}

// --- kormányzó
def('gov.title', 'e', ['g', 'm']); def('gov.term', 'n'); def('gov.limit', 'e', ['0', '1c', '2c', '2a', '2in12', '2in16', '2u']);
def('gov.cycle', 'e', ['m', 'p', 'ob', 'oa', 'e2']); def('gov.lg', 'b'); def('gov.lg.elect', 'e', ['j', 's', 'x', 'n']);
def('gov.succ', 'e', ['lg', 'ps', 'ss', 'sp']); def('gov.budget', 'e', ['f', 's']);
for (let i = 0; i < N; i++) {
  const c = G[USPS[i]]['gov.title'];
  if (c) { must(c.v === 'Mayor', 'cím: ' + c.v); put('gov.title', i, 'm', gproof(c), gsrc(c), c.asof); }
  else if (G[USPS[i]]['gov.term_years']) { const t = G[USPS[i]]['gov.term_years']; put('gov.title', i, 'g', gproof(t), gsrc(t), t.asof); }
}
fromG('gov.term', 'gov.term_years', num);
const GL = { 'two consecutive terms, re-eligible after four years': '2c', none: '0', 'two terms, absolute (lifetime)': '2a', 'two terms; eight years out of any twelve': '2in12',
  'two terms; eight years out of any sixteen': '2in16', 2: '2u', 'one term, re-eligible after four years (no consecutive terms)': '1c' };
fromG('gov.limit', 'gov.term_limit', (v) => GL[v]);
fromG('gov.cycle', 'gov.election_cycle', (v) => (/^midterm years/.test(v) ? 'm' : /^presidential years/.test(v) ? 'p' : /^odd years before/.test(v) ? 'ob' : /^odd years after/.test(v) ? 'oa' : /^every two years/.test(v) ? 'e2' : undefined));
fromG('gov.lg', 'gov.lg_exists', yn);
const titled = (st) => /additional title/.test(G[st]['gov.successor']?.note ?? '');
fromG('gov.lg.elect', 'gov.lg_election', (v, c, st) => (titled(st) ? 'x' : /^joint ticket/.test(v) ? 'j' : v === 'elected separately' ? 's' : v === 'no lieutenant governor' ? 'n' : undefined));
for (const st of ['TN', 'WV']) must(cells['gov.lg.elect'][IDX[st]].v === 'x', 'a szenátusi elnök címe: ' + st);
fromG('gov.succ', 'gov.successor', (v) => (/^Lieutenant Governor/.test(v) ? 'lg' : /^President of the Senate/.test(v) ? 'ps' : /^Secretary of State/.test(v) ? 'ss' : /^Speaker of the Senate/.test(v) ? 'sp' : undefined));
fromG('gov.budget', 'gov.budget_power', (v) => (v === 'full responsibility' ? 'f' : v === 'shared' ? 's' : undefined));

// --- vétó (a napok a Book of the States 3.16 táblájának oszlophelyzetéből: ülésszak alatt; utána törvény lesz; utána elhal)
def('veto.item', 'b'); def('veto.item.amt', 'b'); def('veto.item.lang', 'b'); def('veto.amend', 'b');
def('veto.days', 'n'); def('veto.days.adj', 'n'); def('veto.pocket', 'b'); def('veto.pocket.days', 'n');
def('veto.override', 'e', FR); def('veto.override.base', 'e', ['e', 'p']);
fromG('veto.item', 'gov.veto.item_veto', yn); fromG('veto.item.amt', 'gov.veto.item_amounts', yn);
fromG('veto.item.lang', 'gov.veto.item_language', yn); fromG('veto.amend', 'gov.veto.amendatory', yn);
{
  const BR = J('state-rules-government/bos2021/bos2021_rows.json')['3.16'].rows, FN316 = J('state-rules-government/bos2021/bos2021_footnotes.json')['3.16'];
  const one = (cell) => { if (cell === undefined) return null; const ns = [...fn(cell).matchAll(/(\d+)\s*[AP]?/g)].map((m) => +m[1]); if (!ns.length) return undefined; return ns.every((x) => x === ns[0]) ? ns[0] : undefined; };
  for (let i = 0; i < N; i++) {
    const st = USPS[i], row = (BR[st] ?? []).find((r) => r.pos.length >= 3 && r.pos[2] >= 80 && r.pos[2] <= 95); if (!row) continue;
    const at = (lo, hi) => { const j = row.pos.findIndex((p) => p >= lo && p < hi); return j < 0 ? undefined : row.cells[j]; };
    const c3 = one(at(80, 100)), c4 = one(at(105, 136)), c5 = one(at(140, 160));
    must(typeof c3 === 'number', 'vétónapok: ' + st);
    const stage = parseInt(G[st]['gov.veto.days'].v, 10); must(stage === c3, `vétónapok eltérnek a előkészített értéktől: ${st} ${c3} ${stage}`);
    put('veto.days', i, c3, 'o', ['bos21'], 2021);
    if (typeof c4 === 'number') put('veto.days.adj', i, c4, 'o', ['bos21'], 2021); else if (c4 === undefined) uncoded.push([st, 'veto.days.adj', at(105, 136)]);
    if (typeof c5 === 'number') { put('veto.pocket', i, 1, 'o', ['bos21'], 2021); put('veto.pocket.days', i, c5, 'o', ['bos21'], 2021); }
    else if (c5 === null) { if (c4 !== null) put('veto.pocket', i, 0, 'o', ['bos21'], 2021); } // egyik ülésszak utáni oszlop sincs kitöltve (NJ, MP): nincs adat
    else { // csak lábjegyzet áll az „elhal” oszlopban: ha a szövege szerint a javaslat aláírás nélkül is törvény lesz, nincs zsebvétó
      const raw = at(140, 160), m = raw.match(/^\(([a-z]+)\)$/), text = m ? FN316[m[1]] ?? '' : '';
      if (/enacted if not signed|become law without the signature|become effective without signature/.test(text)) { put('veto.pocket', i, 0, 'o', ['bos21'], 2021); footCoded.push([st, 'veto.pocket', 0]); }
      else uncoded.push([st, 'veto.pocket', raw]);
    }
  }
}
const BOS = J('state-rules-government/bos2021/bos2021_state_rules.json').states;
fromG('veto.override', 'leg.veto_override', (v, c, st) => { if (st === 'GU') { must(/^10 votes/.test(v) && G.GU['leg.upper.seats'].v === 15, 'Guam felülbírálás'); return '2/3'; } return frac(v); });
fromG('veto.override.base', 'leg.veto_override', (v, c, st) => (/present/.test(v) ? 'p' : /elected|membership|constitutional majority/i.test(v) ? 'e' : /elected/.test(BOS[st]?.veto_override_44 ?? '') ? 'e' : undefined));

// --- törvényhozás
def('leg.name', 'e', ['l', 'ga', 'gc', 'la', 'c']); def('leg.u.name', 'e', ['s', 'l', 'c']); def('leg.l.name', 'e', ['h', 'a', 'd', 'ga']);
def('leg.uni', 'b'); def('leg.np', 'b'); def('leg.u.seats', 'n'); def('leg.l.seats', 'n'); def('leg.u.dist', 'n'); def('leg.l.dist', 'n');
def('leg.u.term', 'n'); def('leg.l.term', 'n'); def('leg.u.term2', 'b');
def('leg.u.stagger', 'e', ['h', 'e2', 'p', 'm', 'ob', '244', 'a244', 'o244']); def('leg.l.stagger', 'e', ['e2', 'm', 'ob', 'o2', 'h', 'p']);
// c: egymást követő ciklusok; t: összesen ennyi ciklus; y: évben megadott korlát, a két házban együtt; hogy kihagyás után vissza lehet-e térni, a `leg.limit.ret` mondja meg
const TLD = ['0', 't2', 't3', 't4', 't6', 'c2', 'c3', 'c4', 'y12', 'y16'];
def('leg.limit.u', 'e', TLD); def('leg.limit.l', 'e', TLD); def('leg.limit.ret', 'b');
def('leg.session', 'e', ['a', 'b', 'o']); def('leg.sess.days', 'n'); def('leg.sess.days2', 'n'); def('leg.sess.unit', 'e', ['c', 'l']);
def('leg.budget.vote', 'e', FR); def('leg.tax.super', 'e', ['0', ...FR]); def('leg.u.mmd', 'x'); def('leg.l.mmd', 'x');
fromG('leg.name', 'leg.name', (v) => (/General Assembly$/.test(v) ? 'ga' : /General Court$/.test(v) ? 'gc' : /Legislative Assembly/.test(v) ? 'la' : /Legislature$/.test(v) ? 'l' : /^Council/.test(v) ? 'c' : undefined));
fromG('leg.u.name', 'leg.upper.name', (v) => (v === 'Senate' ? 's' : v === 'Legislature' ? 'l' : /^Council/.test(v) ? 'c' : undefined));
fromG('leg.l.name', 'leg.lower.name', (v) => ({ 'House of Representatives': 'h', Assembly: 'a', 'House of Delegates': 'd', 'General Assembly': 'ga' })[fn(v)]);
fromG('leg.uni', 'leg.unicameral', yn);
for (let i = 0; i < N; i++) { const c = G[USPS[i]]['leg.nonpartisan'], b = G[USPS[i]]['leg.unicameral']; if (c) { must(c.v === 'yes', 'pártonkívüli törvényhozás'); put('leg.np', i, 1, gproof(c), gsrc(c), c.asof); } else if (b) put('leg.np', i, 0, gproof(b), gsrc(b), b.asof); }
const intv = (v) => (/^\d+$/.test(String(v)) ? +v : undefined);
fromG('leg.u.seats', 'leg.upper.seats', intv); fromG('leg.l.seats', 'leg.lower.seats', intv);
fromG('leg.u.dist', 'leg.upper.districts', intv); fromG('leg.l.dist', 'leg.lower.districts', intv);
fromG('leg.u.term', 'leg.upper.term_years', num); fromG('leg.l.term', 'leg.lower.term_years', num);
{ // Illinois: a tábla csak lábjegyzetet ad (3.3/a): négy- és kétéves ciklusok tízévenként
  const f = J('state-rules-government/bos2021/bos2021_footnotes.json')['3.3'].a;
  must(/terms of four years, four years and two years/.test(f) && !cells['leg.u.term'][IDX.IL], 'Illinois szenátusi ciklus');
  put('leg.u.term', IDX.IL, 4, 'o', ['bos21'], 2021); footCoded.push(['IL', 'leg.u.term', 4]);
  put('leg.u.term2', IDX.IL, 1, 'o', ['bos21'], 2021);
  for (let i = 0; i < N; i++) {
    const st = USPS[i], c = G[st]['leg.upper.term_years']; if (!c) continue;
    if (/2 year|2-year/.test(c.note ?? '') && /reapportionment|ten year cycle/.test(c.note ?? '')) put('leg.u.term2', i, 1, 'o', ['bos21'], 2021);
    else if ((c.alt ?? []).some((a) => a.v === '2 or 4' && a.s === 'wpcmp')) put('leg.u.term2', i, 1, 'c', ['wpcmp'], 2026);
  }
}
// A körzet-újrarajzoláshoz kötött tízéves, 2-4-4 éves ciklus (Book of the States 3.3 lábjegyzetei; a 6.2 tábla sora ilyenkor nem megbízható):
// Illinois három csoportban (244), New Jersey minden hely együtt, páratlan években (o244), Minnesota minden hely együtt, páros években (a244).
const stag = (v, c, st) => (/2-4-4/.test(c.note ?? '') ? { IL: '244', MN: 'a244', NJ: 'o244' }[st] : /^staggered/.test(v) ? 'h' : /^all seats every two years/.test(v) ? 'e2' : /presidential years/.test(v) ? 'p' : /midterm years/.test(v) ? 'm'
  : v === 'odd-year elections (2023)' ? 'ob' : v === 'odd-year elections (2021, 2023, 2025)' ? 'o2' : undefined);
fromG('leg.u.stagger', 'leg.upper.election_pattern', stag); fromG('leg.l.stagger', 'leg.lower.election_pattern', stag);
{ // Minnesota: a könyv 3.3 táblája nem jelzi a kétéves ciklust, a 6.2 tábla sora (2024: 67 hely) nem megbízható; a „2 vagy 4 év” a Wikipedia összehasonlító táblájából való,
  // az évek rendje (2-re, 6-ra és 0-ra végződő évek) nem igazolt forrásból: modellfeltevés (u)
  const c = G.MN['leg.upper.term_years']; must((c.alt ?? []).some((a) => a.v === '2 or 4' && a.s === 'wpcmp') && /^all seats together in presidential years/.test(G.MN['leg.upper.election_pattern'].v), 'Minnesota szenátusi ciklusa');
  put('leg.u.stagger', IDX.MN, 'a244', 'u', ['wpcmp'], 2026); conflicts.push(['MN', 'leg.u.stagger', 'a244', 'p']);
}
const TLM = { none: '0', 'Two terms': 't2', 'Three terms': 't3', 'Four terms': 't4', 'Six terms': 't6', 'Two consecutive terms': 'c2', 'Three consecutive terms': 'c3', 'Four consecutive terms': 'c4',
  'Eight years (Two terms)': 't2', '12 years in either house, combined': 'y12', '12 consecutive years in either house, combined': 'y12' };
fromG('leg.limit.u', 'leg.upper.term_limit', (v) => TLM[v]); fromG('leg.limit.l', 'leg.lower.term_limit', (v) => TLM[v]); fromG('leg.limit.ret', 'leg.term_limit_return', yn);
const SESSF = { ME: 'b', NC: 'b', DC: 'b', GU: 'a' };
fromG('leg.session', 'leg.session', (v, c, st) => { if (v === 'annual') return 'a'; if (/^annual meetings within/.test(v)) return 'b'; if (/^biennial/.test(v)) return 'o';
  if (/^see note/.test(v) && SESSF[st]) { footCoded.push([st, 'leg.session', SESSF[st]]); return SESSF[st]; } return undefined; });
/** Az ülésszak hosszának korlátja: d a páratlan évi (vagy általános) napok száma, d2 a páros évi, u az egység (C naptári, L ülésnap), part: a cella egy része kimaradt. */
function sessLimit(v, c, st) {
  const t = fn(v), note = c?.note ?? ''; if (t === 'None') return { d: 0 };
  if (st === 'AK' && /^121 C; 90 Statutory$/.test(t) && /Length of session is 121 calendar days, 90 by statute/.test(note)) return { d: 121, u: 'C', part: 1 };
  if (st === 'MS' && t === '125 C; 90 C' && /90 C sessions every year, except the first year of a gubernatorial administration/.test(note)) return { d: 90, u: 'C', part: 1 };
  if (st === 'AR' && t === '60 C; 30C' && /Even year fiscal session/.test(note)) return { d: 60, d2: 30, u: 'C', foot: 1 };
  { const q = note.match(/maximum of (\d+) calendar days for an odd-year regular session and a maximum of (\d+) calendar days for an even-year regular session/); if (st === 'OR' && t === '' && q) return { d: +q[1], d2: +q[2], u: 'C', foot: 1 }; }
  let m = t.match(/^(\d+) ?([CL])$/); if (m) return { d: +m[1], u: m[2] };
  m = t.match(/^(\d+) L in (?:\d+ C|the biennium)$/); if (m) return { d: +m[1], u: 'L', part: 1 };
  m = t.match(/^(\d+) ([CL]); (\d+) ([CL])$/); if (m && m[1] === m[3] && m[2] === m[4]) return { d: +m[1], u: m[2], part: 1 };
  const by = {}; let part = 0;
  for (const seg of t.split(';').map((x) => x.trim())) {
    const q = seg.match(/^(odd|even|biennium)-(None|(\d+) ?([CL])( in \d+ C| or [A-Z][a-z]+\.? \d+)?)$/); if (!q) return undefined;
    if (q[1] === 'biennium') { part = 1; continue; }
    by[q[1]] = q[2] === 'None' ? { d: 0 } : { d: +q[3], u: q[4] }; if (q[5]) part = 1;
  }
  if (!by.odd || !by.even) return undefined;
  const u = by.odd.u ?? by.even.u; if ((by.odd.u ?? u) !== u || (by.even.u ?? u) !== u) return undefined;
  return { d: by.odd.d, d2: by.even.d, u, part };
}
fromG('leg.sess.days', 'leg.session_length_limit', (v, c, st) => { const r = sessLimit(v, c, st); if (r?.part) partial.push([st, 'leg.sess.days', v]); if (r?.foot) footCoded.push([st, 'leg.sess.days', `${r.d}/${r.d2}`]); return r ? r.d : undefined; });
fromG('leg.sess.days2', 'leg.session_length_limit', (v, c, st) => { const r = sessLimit(v, c, st); return !r ? null : r.d2 === undefined ? NA : r.d2; });
fromG('leg.sess.unit', 'leg.session_length_limit', (v, c, st) => { const r = sessLimit(v, c, st); return r?.u ? r.u.toLowerCase() : null; });
fromG('leg.budget.vote', 'leg.budget_vote', frac);
// az adóemelés minősített többsége: a tört a kód; a zárójeles hatókör (mely adókra, mely ülésszakban érvényes) nincs kódolva, az ilyen cella részben kódolt
fromG('leg.tax.super', 'leg.tax_supermajority', (v, c, st) => { const r = /^2\/3/.test(v) ? '2/3' : /^3\/5/.test(v) ? '3/5' : /^3\/4/.test(v) ? '3/4' : undefined; if (r && /\(/.test(v)) partial.push([st, 'leg.tax.super', v]); return r; });
const mmd = (v) => (/^\d+x\d+( \d+x\d+)*$/.test(v) ? v : undefined);
fromG('leg.u.mmd', 'leg.upper.multi_member', mmd); fromG('leg.l.mmd', 'leg.lower.multi_member', mmd);
// Ahol a helyek és a körzetek dokumentált száma megegyezik, ott minden körzet egymandátumos: a szerkezet (N körzet x 1 hely) a két számból következik.
// A levezetett cella a két forráscella gyengébb betűjét, közös forrásait és korábbi évjáratát kapja. Az előkészített többmandátumos cellák helyösszegét a jelentés ellenőrzi.
const smdDerived = { u: 0, l: 0 }, mmdOdd = [];
for (const h of ['u', 'l']) for (let i = 0; i < N; i++) {
  const seats = cells[`leg.${h}.seats`][i], dist = cells[`leg.${h}.dist`][i], cur = cells[`leg.${h}.mmd`][i];
  if (!seats || seats === NA) continue;
  if (cur) {
    const parts = cur.v.split(' ').map((x) => x.split('x').map(Number)), sum = parts.reduce((a, [n, m]) => a + n * m, 0);
    if (sum !== seats.v) mmdOdd.push(`${USPS[i]} leg.${h}.mmd ${cur.v}: ${sum} hely, a létszámcella ${seats.v}`);
    continue;
  }
  if (!dist || dist === NA || dist.v !== seats.v) continue;
  const rank = { o: 2, c: 1, u: 0 }, pr = rank[seats.p] <= rank[dist.p] ? seats.p : dist.p;
  put(`leg.${h}.mmd`, i, `${dist.v}x1`, pr, [...new Set([...seats.s, ...dist.s])], Math.min(seats.a, dist.a)); smdDerived[h]++;
}

// --- választott tagállami tisztségek
const EXEC = { 'exec.ag': 'exec.ag', 'exec.sos': 'exec.sos', 'exec.treas': 'exec.treasurer', 'exec.aud': 'exec.auditor', 'exec.comp': 'exec.comptroller', 'exec.edu': 'exec.education',
  'exec.agri': 'exec.agriculture', 'exec.ins': 'exec.insurance', 'exec.labor': 'exec.labor', 'exec.util': 'exec.utility' };
for (const [k, gk] of Object.entries(EXEC)) { def(k, 'e', ['e', 'l', 'a', 'x']);
  fromG(k, gk, (v) => (v === 'elected' ? 'e' : v === 'elected by legislature' ? 'l' : /^not elected \((N\.O\.|N\/A)\)/.test(v) ? 'x' : /^not elected/.test(v) ? 'a' : undefined)); }

// --- bíróságok
const CS = ['gn', 'gnl', 'gne', 'gl', 'ge', 'gu', 'np', 'pe', 'la', 're', 'jn', 'cs'];
def('court.seats', 'n'); def('court.crim', 'n'); def('court.term', 'n'); def('court.tenure', 'e', ['t', 'a', 'l', 'i']);
def('court.sel', 'e', CS); def('court.ret', 'e', CS); def('court.vac', 'e', CS); def('court.basis', 'e', ['sw', 'ds', 'm']);
def('court.cj', 'e', ['c', 'e', 's', 'g', 'j', 'l']); def('court.retire', 'n'); def('jud.ret', 'e', ['0', 'a', 'b']); def('jud.ret.pct', 'n');
fromG('court.seats', 'court.seats', (v) => { const m = v.match(/^(\d+)( \+ \d+)?$/); return m ? +m[1] : undefined; });
fromG('court.crim', 'court.seats', (v) => { const m = v.match(/^\d+(?: \+ (\d+))?$/); return m ? +(m[1] ?? 0) : undefined; });
fromG('court.term', 'court.term_years', (v) => { const t = fn(v); if (t === 'To age 70' || t === 'Life') return 0; const m = t.match(/^(\d+)( \+ \d+|\/To age 70)?$/); return m ? +m[1] : undefined; });
fromG('court.tenure', 'court.term_years', (v) => { const t = fn(v); return t === 'To age 70' ? 'a' : t === 'Life' ? 'l' : /\/To age 70$/.test(t) ? 'i' : /^\d+( \+ \d+)?$/.test(t) ? 't' : undefined; });
function csel(v) {
  const t = v.toLowerCase();
  if (t.startsWith('gubernatorial appointment from judicial nominating commission')) return 'gn';
  if (t.startsWith('gubernatorial appointment from nominating commission with consent')) return 'gnl';
  if (t.startsWith('gubernatorial appointment from nominating commission with approval')) return 'gne';
  if (t.startsWith('gubernatorial appointment with consent of the legislature')) return 'gl';
  if (t.startsWith('gubernatorial appointment with approval of elected executive council')) return 'ge';
  if (t === 'gubernatorial appointment') return 'gu';
  if (t.startsWith('non-partisan election')) return 'np'; if (t.startsWith('partisan election')) return 'pe';
  if (t.startsWith('legislative appointment')) return 'la'; if (t.startsWith('retention election')) return 're';
  if (t.startsWith('judicial nominating commission appoints')) return 'jn'; if (t.startsWith('court selection')) return 'cs';
  return undefined;
}
fromG('court.sel', 'court.selection', csel); fromG('court.ret', 'court.retention', csel); fromG('court.vac', 'court.vacancy', csel);
fromG('court.basis', 'court.basis', (v) => { const t = fn(v); return t === 'SW' ? 'sw' : t === 'DS' ? 'ds' : / and /.test(t) ? 'm' : undefined; });
fromG('court.cj', 'court.chief_justice', (v) => { const t = fn(v).toLowerCase();
  if (t === 'by court' || t.startsWith('by supreme and district court judges')) return 'c'; if (/popular election|^partisan election|^non-partisan/.test(t)) return 'e';
  if (/seniority/.test(t)) return 's'; if (/^gubernatorial appointment|^appointed by governor/.test(t)) return 'g';
  if (/^judicial nominating commission/.test(t)) return 'j'; if (/^legislative appointment/.test(t)) return 'l'; return undefined; });
fromG('court.retire', 'court.retirement_age', (v) => { if (v === 'none' || v === 'none listed') return 0; const m = v.match(/^(?:Must be under )?(\d{2})\b/); return m ? +m[1] : undefined; });

// --- alkotmány, módosítás, alkotmányozó gyűlés
def('const.year', 'n'); def('const.amends', 'n');
def('amend.vote', 'e', [...FR, 'x']); def('amend.sessions', 'e', ['0', '1', 'a']); def('amend.ratify', 'e', ['m', 'e', 'eg', 'p55', 'p60', 'p67', 'n', 'me60']);
def('init.con', 'e', ['0', 'd', 'i', 'b', 'o']); def('init.stat', 'e', ['0', 'd', 'i', 'b']); def('ref.veto', 'b'); def('ref.leg', 'b'); def('ref.con', 'b'); def('recall', 'b');
def('conv', 'b'); def('conv.vote', 'e', FR); def('conv.pop', 'e', ['0', 'm', 'e', 'p67', 'me60']); def('conv.period', 'n'); def('conv.q', 'n');
fromG('const.year', 'const.adopted_year', num); fromG('const.amends', 'const.amendments_adopted', num);
const AVF = { CT: ['3/4', /Three-fourths vote in each house at one session, or majority/], HI: ['2/3', /Two-thirds vote in each house at one session, or majority/], NJ: ['3/5', /Three-fifths of all members of each house at one session, or majority/],
  OR: ['1/2', /Majority vote to amend constitution/], TN: ['2/3', /two-?thirds of members elected to both houses, second passage/], VT: ['x', /Two-thirds vote in the senate and majority vote in the house on first passage/] };
fromG('amend.vote', 'amend.leg_vote', (v, c, st) => { const r = frac(v); if (r) return r; const f = AVF[st]; if (f && f[1].test(c.note ?? '')) { footCoded.push([st, 'amend.vote', f[0]]); return f[0]; } return undefined; });
fromG('amend.sessions', 'amend.two_sessions', (v, c, st) => { const t = fn(v); if (t === 'No') return '0'; if (t === 'Yes') return '1';
  if (t === '' && /at one session, or majority/.test(c.note ?? '')) { footCoded.push([st, 'amend.sessions', 'a']); return 'a'; } return undefined; });
fromG('amend.ratify', 'amend.ratification', (v, c, st) => { const t = fn(v);
  if (/^Majority vote on amendment/.test(t)) return 'm';
  if (/^Majority vote in election/.test(t)) { if (/voting for governor/.test(c.note ?? '')) { footCoded.push([st, 'amend.ratify', 'eg']); return 'eg'; } return 'e'; }
  if (/^55% vote/.test(t)) return 'p55'; if (/^3\/5 vote/.test(t)) return 'p60'; if (/^2\/3 vote/.test(t)) return 'p67'; if (t === 'Not required') return 'n';
  if (st === 'HI' && /at least 50 percent of the total votes cast at the election/.test(c.note ?? '')) { footCoded.push([st, 'amend.ratify', 'e']); return 'e'; }
  if (st === 'IL' && /Majority voting in election or three-fifths voting on amendment/.test(c.note ?? '')) { footCoded.push([st, 'amend.ratify', 'me60']); return 'me60'; }
  return undefined; });
fromG('conv', 'conv.provision', yn);
{ // a (d) lábjegyzet államonként adja meg a törvényhozási szavazatarányt (ezekben az államokban nem kell népszavazás az összehíváshoz)
  const D = /two-thirds of the members elected to each house in Georgia, Louisiana, South Carolina and Virginia; two-thirds concurrent vote of both branches in Maine; three-fourths of all members of each house in South Dakota/;
  const FD = { GA: '2/3', LA: '2/3', SC: '2/3', VA: '2/3', ME: '2/3', SD: '3/4' };
  fromG('conv.vote', 'conv.leg_vote_to_call', (v, c, st) => { const r = frac(v); if (r) return r; if (fn(v) === '' && FD[st] && D.test(c.note ?? '')) { footCoded.push([st, 'conv.vote', FD[st]]); return FD[st]; } return undefined; });
  fromG('conv.pop', 'conv.popular_vote_to_call', (v, c, st) => { const t = fn(v); if (t !== v && (t === 'MP' || t === 'ME')) partial.push([st, 'conv.pop', v]);
    if (t === 'MP') return 'm'; if (t === 'ME') return 'e'; if (t === 'No') return '0'; if (t === '2/3') return 'p67';
    if (st === 'IL' && /Majority voting in the election, or three-fifths voting on the question/.test(c.note ?? '')) { footCoded.push([st, 'conv.pop', 'me60']); return 'me60'; } return undefined; });
}
fromG('conv.period', 'conv.periodic_question', (v) => { const t = fn(v); if (t === 'No') return 0; const m = t.match(/^(\d+) years/); return m ? +m[1] : undefined; });
fromG('conv.q', 'conv.periodic_question', (v) => { const m = fn(v).match(/; (\d{4})$/); return m ? +m[1] : null; });

// --- költségvetés, adók, Medicaid
def('fy.start', 'n'); def('budget.cycle', 'e', ['a', 'b']); def('budget.bal', 'b');
def('tax.inc', 'b'); def('tax.sales', 'b'); def('tax.corp', 'b'); def('tax.inc.top', 'n'); def('tax.sales.rate', 'n'); def('tax.corp.top', 'n'); def('medicaid', 'b');
fromG('fy.start', 'budget.fiscal_year_begins', (v) => ({ 'July 1': 7, 'Oct. 1': 10, 'April 1': 4, 'Sept. 1': 9 })[v]);
fromG('budget.cycle', 'budget.cycle', (v) => (/^annual/.test(v) ? 'a' : /^biennial/.test(v) ? 'b' : undefined));
fromG('budget.bal', 'budget.balanced_requirement', yn);
fromG('tax.inc', 'tax.income.collected_fy2025', yn); fromG('tax.sales', 'tax.sales.collected_fy2025', yn); fromG('tax.corp', 'tax.corporate.collected_fy2025', yn);
const rate = (v) => { const t = fn(v); if (/^No (state|corporate) income tax$/.test(t) || t === 'none') return 0; const m = t.match(/^(?:[\d.]+ - )?([\d.]+)$/); return m ? +m[1] : undefined; };
fromG('tax.inc.top', 'tax.income.rate_2021', rate); fromG('tax.sales.rate', 'tax.sales.rate_2021', rate); fromG('tax.corp.top', 'tax.corporate.rate_2021', rate);
fromG('medicaid', 'medicaid.expansion', (v) => (v === 'adopted' ? 1 : v === 'not adopted' ? 0 : undefined));

// ------------------------------------------------------------------ korábbi értékek (változáslista)
const H = [];
const dnum = (x) => { if (x === 0) return 0; const m = String(x).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/); must(m, 'rossz dátum: ' + x); return +m[1] * 10000 + +(m[2] ?? 0) * 100 + +(m[3] ?? 0); };
/** A `key` értéke a [from, to) időszakban `v` volt (a null: a korábbi érték nem dokumentált); a `to` után a következő sor vagy a cella érvényes. */
function hist(key, st, from, to, v, p, s) {
  if (v !== null) checkVal(key, v, st + ' (korábbi)'); must(IDX[st] !== undefined, 'tagállam: ' + st);
  const f = dnum(from), t = dnum(to); must(t > f, `fordított időszak: ${key} ${st}`); for (const id of s) must(SRC.has(id), 'ismeretlen forrás: ' + id);
  if (p === 'o') must(s.some(isOfficial), `o betű hivatalos forrás nélkül: ${key} ${st}`);
  H.push({ k: key, st: IDX[st], f, t, v, p, s: [...s] });
}
/** Újabb forrás felülírja a cellát; a régi cellát visszaadja, hogy a változáslistába kerülhessen. */
function supersede(key, st, v, p, s, a, why) { const old = cells[key][IDX[st]]; must(old, `nincs mit felülírni: ${key} ${st}`); put(key, IDX[st], v, p, s, a); applied.push([st, key, v, why]); return old; }
/** Két évjárat közti eltérés (a változás napja nem ismert): a régi érték az `y` év végéig dokumentált, utána a mai cella évjáratának kezdetéig nincs dokumentált érték.
 *  Ezek a határok szerkesztett évjárathatárok, ezért teljes dátumok (január 1.), nem „ismeretlen napú” évszámok. */
function asOf(key, st, y, old) { hist(key, st, 0, `${y + 1}-01-01`, old.v, old.p, old.s); const now = cells[key][IDX[st]].a; must(now > y + 1, `évjárat: ${key} ${st}`); hist(key, st, `${y + 1}-01-01`, `${now}-01-01`, null, 'u', []); }
{ // a Book of the States 2021 óta dokumentáltan megváltozott cellák
  // Wyoming helyszámai (30 és 60, a 2022-ben választott törvényhozástól 31 és 62): a dátumozott táblából, lent
  for (const [gk, n] of [['leg.upper.seats', 30], ['leg.lower.seats', 60]]) must((G.WY[gk].alt ?? []).some((a) => a.s === 'bos21' && a.v === n), 'Wyoming helyszámai');
  must(/BOS 2021 showed no limit/.test(G.ND['gov.term_limit'].note) && G.ND['gov.term_limit'].asof === '2026', 'Észak-Dakota korlátja'); asOf('gov.limit', 'ND', 2021, { v: '0', p: 'o', s: ['bos21'] });
  // Arizona: az első kormányzóhelyettest 2026. november 3-án választották közös jelöléssel, 2027 januárjában lép hivatalba
  must(/first elected on a joint ticket on 3 Nov 2026/.test(G.AZ['gov.lg_exists'].note), 'Arizona kormányzóhelyettese');
  hist('gov.lg', 'AZ', 0, '2026-11-03', 0, 'o', ['bos21']); hist('gov.lg.elect', 'AZ', 0, '2026-11-03', 'n', 'o', ['bos21']); hist('gov.succ', 'AZ', 0, '2027-01', 'ss', 'o', ['bos21']);
  must(/first used in 2018/.test(G.SC['gov.lg_election'].note), 'Dél-Karolina közös jelölése'); hist('gov.lg.elect', 'SC', 0, 2018, 's', 'u', []);
  for (const [key, gk, sts] of [['tax.inc.top', 'tax.income.rate_2026', ['IN', 'MT', 'NC']], ['tax.corp.top', 'tax.corporate.rate_2026', ['NJ', 'NC']]]) for (const st of sts) {
    const c = G[st][gk], m = String(c.v).match(/^([\d.]+) \(/); must(m && c.asof === '2026', 'adókulcs 2026: ' + st);
    const old = supersede(key, st, +m[1], gproof(c), gsrc(c), c.asof, 'adókulcs 2026 (keresési összefoglaló)'); asOf(key, st, 2021, old);
  }
  // Indiana oktatási vezetője 2021-01-11 óta kinevezett: az előkészített táblában és a dátumozott sorokban
  must(cells['exec.edu'][IDX.IN].v === 'a', 'Indiana oktatási vezetője');
}

// ------------------------------------------------------------------ választási szabályok (50 tagállam és DC)
// az `o` betűhöz az ELSŐ forrásnak kell hivatalosnak lennie (ő mondja ki az értéket); az ellenőrzésre használt hivatalos forrás nem teszi azzá
const esrc = (ids) => [...new Set(ids.map((x) => (/^ws\d+$/.test(x) ? 'wsE' : WPID.get(x) ?? x)).filter((x) => x !== 'bg'))];
const eproof = (p, ids) => (p === 'unverified' ? 'u' : p === 'confirmed' ? 'c' : isOfficial(esrc(ids)[0]) ? 'o' : 'c');
const easof = (ids) => (ids.includes('crs-IF11907') ? 2024 : 2026);
function fromE(key, item, parse) {
  for (const st of Object.keys(ES)) {
    const c = ES[st][item]; must(c && typeof c === 'object', `hiányzó választási cella: ${st} ${item}`);
    const r = parse(c.v, c, st);
    if (r === undefined) { uncoded.push([st, key, JSON.stringify(c.v).slice(0, 70)]); continue; }
    if (r === null) continue; if (r === NA) { cells[key][IDX[st]] = NA; continue; }
    put(key, IDX[st], r, eproof(c.p, c.s), esrc(c.s), easof(c.s));
  }
}
must(Object.keys(ES).length === 51, 'a választási tábla nem 51 egység');
const PT = { open: 'o', closed: 'c', closed_party_may_admit_unaffiliated: 'm', semi_closed: 's', top_two: 't2', top_four_rcv_general: 't4', majority_vote_all_candidates: 'j' };
const PTD = ['o', 'c', 'm', 's', 't2', 't4', 'j', 'b', 'pp', 'po'];
def('ec.alloc', 'e', ['w', 'd']); def('npv', 'b'); def('prim.type', 'e', PTD); def('prim.type.sen', 'e', PTD); def('prim.type.house', 'e', PTD); def('prim.reg', 'b');
def('prim.runoff', 'n'); def('gen.runoff', 'n'); def('gen.runoff.scope', 'e', ['sw', 'all']); def('gen.runoff.wk', 'n'); def('rcv', 'e', ['0', 's', 'x', 'b']);
def('prim.month.mid', 'n'); def('prim.month.pres', 'n');
def('recount.auto', 'e', ['0', 't', 'm', 'v']); def('recount.pct', 'n'); def('recount.req', 'e', ['0', 'a', 'm', 'x']); def('recount.req.pct', 'n');
def('sen.vac', 'e', ['a', 'x', 's']); def('sen.vac.party', 'e', ['0', 'p', 'l', 'r']); def('leg.vac', 'e', ['s', 'g', 'c', 'p', 'k', 'h']);
def('red.cong', 'e', ['l', 'c', '1']); def('red.leg', 'e', ['l', 'c']); def('red.mid', 'e', ['0', 'tl', 'tb', 'jl', 'jc']);
def('avr', 'b'); def('sdr', 'b'); def('mail', 'e', ['a', 'g', 'n']); def('early', 'e', ['y', 'n', 'x']); def('vid', 'e', ['0', 'n', 'p', 'sn', 'sp', 'pr']); def('odd', 'e', ['0', 'g', 'b']);
const bool = (v) => (v === true ? 1 : v === false ? 0 : undefined);
fromE('ec.alloc', 'ec_allocation', (v) => ({ winner_take_all: 'w', district: 'd' })[v]);
fromE('npv', 'npvic', bool);
fromE('prim.type', 'primary_type', (v) => PT[v]);
for (const k of ['prim.type.sen', 'prim.type.house']) fromE(k, 'primary_type', (v, c, st) => (st === 'LA' ? null : PT[v])); // Louisiana szövetségi tisztségei külön, a változásrekordokból
fromE('prim.reg', 'party_registration', bool);
fromE('prim.runoff', 'primary_runoff', (v) => (v === null ? 0 : typeof v.threshold_pct === 'number' ? v.threshold_pct : undefined));
fromE('gen.runoff', 'general_runoff', (v) => (v === null ? 0 : typeof v.threshold_pct === 'number' ? v.threshold_pct : undefined));
/** A pótválasztás köre: `sw` csak az egész tagállamban választott tagállami tisztségek, `all` a törvényhozási és a kongresszusi helyek is. */
fromE('gen.runoff.scope', 'general_runoff', (v) => (v === null ? null : /^statewide state offices .*not U\.S\. Senate/.test(v.scope) ? 'sw' : /^(all offices|congressional, state executive and state legislative)/.test(v.scope) ? 'all' : undefined));
fromE('gen.runoff.wk', 'general_runoff', (v) => (v && typeof v.weeks_after === 'number' ? v.weeks_after : null));
fromE('rcv', 'rcv', (v) => ({ statewide: 's', special_elections_only: 'x', banned: 'b', none_statewide: '0' })[v]);
fromE('recount.auto', 'recount_automatic', (v) => (v === null ? '0' : v.tie_only ? 't' : typeof v.margin_pct === 'number' ? 'm' : 'v'));
fromE('recount.pct', 'recount_automatic', (v) => (v && !v.tie_only && typeof v.margin_pct === 'number' ? v.margin_pct : null));
/** A kérhető újraszámlálás szövegének kódja: 0 nincs, a feltétel nélkül kérhető, m csak szoros eredménynél, x más módon korlátozott.
 *  Több küszöb esetén az egész tagállamra kiterjedő (szövetségi) választásoké számít; a szavazatszámban adott feltétel, a költségviselés és a kezdeményezők köre nincs kódolva. */
function recountReq(v) {
  if (v === null) return null; if (v === 'Not available') return { c: '0' }; if (!/^Available/.test(v)) return undefined;
  if (/^Available (through the Supreme Court|by court order only|for local races only)$|^Available, unless /.test(v)) return { c: 'x' };
  const m = v.match(/^Available, if difference (?:is )?less than (.*)$/); if (!m) return { c: /margin dependent/.test(v) ? 'm' : 'a' };
  const parts = [...m[1].matchAll(/([\d.]+)%(.*?)(?=[\d.]+%|$)/g)].map((x) => ({ pct: +x[1], tail: x[2] })); if (!parts.length) return { c: 'm' };
  const pick = parts.find((x) => /statewide|state and federal/.test(x.tail)) ?? parts[0];
  return { c: 'm', pct: pick.pct, part: parts.length > 1 || /votes|non-binding/.test(m[1]) };
}
fromE('recount.req', 'recount_requested', (v) => { const r = recountReq(v); return r ? r.c : r; });
fromE('recount.req.pct', 'recount_requested', (v, c, st) => { const r = recountReq(v); if (r?.part) partial.push([st, 'recount.req.pct', v.slice(0, 110)]); return r && typeof r.pct === 'number' ? r.pct : null; });
// az előválasztás hónapja az utolsó dokumentált félidős (2026) és elnökválasztási (2024) ciklusban; az FEC-táblával később egyeztetve
{ const mon = (x) => { const m = String(x ?? '').match(/^\d{4}-(\d{2})-\d{2}$/); return m ? +m[1] : /^n\/a/.test(String(x ?? 'n/a')) ? null : undefined; };
  for (const [key, y] of [['prim.month.mid', '2026'], ['prim.month.pres', '2024']]) {
    fromE(key, 'congressional_primary', (v) => mon(v.by_year[y]));
    for (const [st, rec] of Object.entries(EJ.territories)) { const c = rec.congressional_primary, r = mon(c.v.by_year[y]); must(r !== undefined && IDX[st] !== undefined, `területi előválasztás: ${st}`);
      if (r === null) cells[key][IDX[st]] = NA; else put(key, IDX[st], r, eproof(c.p, c.s), esrc(c.s), +y); } // a területeken az „n/a” azt jelenti, hogy nincs előválasztás (nem értelmezhető)
  }
  for (const k of ['prim.month.mid', 'prim.month.pres']) for (const c of cells[k]) if (c && !c.na) c.a = k === 'prim.month.mid' ? 2026 : 2024;
}
const SVM = { appointment_until_next_general: 'a', appointment_then_expedited_special: 'x', special_election_only: 's' };
fromE('sen.vac', 'senate_vacancy', (v) => (v === 'not_applicable' ? NA : SVM[v.method]));
fromE('sen.vac.party', 'senate_vacancy', (v) => { if (v === 'not_applicable') return NA; const t = v.same_party; return t === null ? '0' : /list of three/.test(t) ? 'l' : /^same party as/.test(t) ? 'p' : /registered voter of the predecessor's party/.test(t) ? 'r' : undefined; });
fromE('leg.vac', 'legislative_vacancy', (v) => ({ special_election: 's', appointment_governor: 'g', appointment_county_board: 'c', appointment_party: 'p', appointment_chamber_caucus: 'k', hybrid_county_body_then_election: 'h' })[v]);
fromE('red.cong', 'redistricting_congressional', (v) => (v === 'not_applicable' ? NA : { legislature: 'l', commission: 'c', single_district: '1' }[v]));
fromE('red.leg', 'redistricting_legislative', (v) => (v === 'not_applicable' ? NA : { legislature: 'l', commission: 'c' }[v]));
fromE('red.mid', 'mid_decade_redistricting', (v) => { const t = v.constitutional_text_prohibits, r = v.court_ruling_prohibits; must(!(t && r), 'kettős tilalom');
  if (t) return /^congressional and legislative/.test(t) ? 'tb' : t === 'legislative' ? 'tl' : undefined; if (r) return /^legislative/.test(r) ? 'jl' : /^congressional/.test(r) ? 'jc' : undefined; return '0'; });
fromE('avr', 'automatic_voter_registration', bool); fromE('sdr', 'same_day_registration', bool);
fromE('mail', 'mail_voting', (v) => ({ all_mail: 'a', all_mail_general_elections: 'g', not_all_mail: 'n' })[v]);
fromE('early', 'early_voting', (v) => ({ available: 'y', none: 'n', excuse_required_or_none: 'x' })[v]);
fromE('vid', 'voter_id', (v) => ({ strict_photo: 'sp', strict_non_photo: 'sn', photo_requested: 'p', non_photo: 'n', none: '0', photo_required_from_2026_amendment: 'pr' })[v]);
fromE('odd', 'odd_year_state_elections', (v) => (v === null ? '0' : v.legislature === true ? 'b' : v.legislature === false ? 'g' : undefined));
fromE('jud.ret', 'judicial_retention_elections', (v) => (v === null ? '0' : v.appellate && v.trial ? 'b' : v.appellate ? 'a' : undefined));
fromE('jud.ret.pct', 'judicial_retention_elections', (v) => { const m = v && v.note.match(/^(\d+)% 'yes' votes needed/); return m ? +m[1] : null; });
fromE('ref.con', 'legislative_referral_constitutional', yn);

// kezdeményezés, népszavazás, visszahívás: a Wikipedia (2026) és a Book of the States (2021) együtt; egyezésnél o, eltérésnél az újabb érték c betűvel
{
  const bos = (st, k) => { const c = G[st]?.[k]; return c ? yn(c.v) : undefined; };
  const pair = (st, d, i, both) => { const a = bos(st, d), b = bos(st, i); return a === undefined || b === undefined ? undefined : a && b ? both : a ? 'd' : b ? 'i' : '0'; };
  const SPEC = [
    ['init.stat', 'initiative_statute', (v) => ({ direct: 'd', indirect: 'i', both: 'b', none: '0' })[v], (st) => pair(st, 'dd.initiative_statute_direct', 'dd.initiative_statute_indirect', 'b')],
    ['init.con', 'initiative_constitutional', (v) => ({ direct: 'd', indirect: 'i', obsolete: 'o', none: '0' })[v], (st) => pair(st, 'dd.initiative_const_direct', 'dd.initiative_const_indirect', 'b')],
    ['ref.veto', 'veto_referendum', yn, (st) => bos(st, 'dd.referendum_citizen')],
    ['ref.leg', 'legislative_referral_statute', yn, (st) => bos(st, 'dd.referendum_legislative')],
    ['recall', 'recall_state_officials', bool, (st) => bos(st, 'dd.recall')],
  ];
  for (const [key, item, ep, gp] of SPEC) for (let i = 0; i < N; i++) {
    const st = USPS[i], c = ES[st]?.[item], ev = c ? ep(c.v) : undefined, gv = gp(st);
    if (c && ev === undefined) { uncoded.push([st, key, JSON.stringify(c.v)]); continue; }
    if (ev !== undefined && gv !== undefined && ev === gv) put(key, i, ev, 'o', ['bos21', ...esrc(c.s)], 2026); // a könyv önállóan is ezt az értéket mondja ki: ő az első forrás (a minőség az első szerint áll)
    else if (key === 'recall' && gv !== undefined) { put(key, i, gv, 'o', ['bos21'], 2021); if (ev !== undefined && ev !== gv) conflicts.push([st, key, gv, ev]); }
    else if (ev !== undefined) { put(key, i, ev, eproof(c.p, c.s), esrc(c.s), 2026); if (gv !== undefined) conflicts.push([st, key, ev, gv]); }
    else if (gv !== undefined) put(key, i, gv, 'o', ['bos21'], 2021);
  }
}

// --- a választási tábla dátumozott változásai
const cdate = (x) => { const m = String(x).match(/^(\d{4}(?:-\d{2}){0,2})/); must(m, 'rossz változásdátum: ' + x); return m[1]; };
function chg(st, item, from, re) {
  const r = (ES[st][item].ch ?? []).find((x) => String(x.from) === String(from) && (!re || re.test(typeof x.v === 'string' ? x.v : JSON.stringify(x.v))));
  must(r, `hiányzó változásrekord: ${st} ${item} ${from}`); return r;
}
const cp = (r) => eproof(r.p, r.s), cs = (r) => esrc(r.s);
for (const st of Object.keys(ES)) {
  // egyszerű igen/nem tételek: a csatlakozás vagy bevezetés előtt az érték 0
  for (const [key, item] of [['npv', 'npvic'], ['avr', 'automatic_voter_registration'], ['sdr', 'same_day_registration']]) {
    const c = ES[st][item], ch = (c.ch ?? []).filter((r) => r.v === true); if (!ch.length) continue;
    must(c.v === true && ch.length === 1, `váratlan változáslista: ${st} ${item}`);
    const amb = / and \d{4}$/.test(String(ch[0].from)); hist(key, st, 0, cdate(ch[0].from), 0, amb ? 'c' : cp(ch[0]), cs(ch[0]));
  }
  const rc = (ES[st].rcv.ch ?? []).filter((r) => ['banned', 'statewide', 'special_elections_only'].includes(r.v));
  if (rc.length) { must(rc.length === 1 && rc[0].v === ES[st].rcv.v, `váratlan RCV-változás: ${st}`); hist('rcv', st, 0, cdate(rc[0].from), '0', cp(rc[0]), cs(rc[0])); }
  const ml = (ES[st].mail_voting.ch ?? []); if (ml.length) { must(ml.length === 1 && ml[0].v === 'all_mail', `váratlan levélszavazási változás: ${st}`); hist('mail', st, 0, cdate(ml[0].from), 'n', cp(ml[0]), cs(ml[0])); }
}
{
  let r, q;
  for (const [st, y] of [['ME', 1972], ['NE', 1992]]) { r = chg(st, 'ec_allocation', y); hist('ec.alloc', st, 0, y, null, cp(r), cs(r)); }
  // előválasztás fajtája (a rekordok „to” éve még a régi rendszer utolsó éve)
  r = chg('AK', 'primary_type', 2000, /blanket primary struck down/); chg('AK', 'primary_type', 2022, /^top_four/);
  hist('prim.type', 'AK', 0, 2000, 'b', cp(r), cs(r)); hist('prim.type', 'AK', 2000, 2022, 'pp', cp(r), cs(r));
  r = chg('CA', 'primary_type', 2000, /blanket primary struck down/); q = chg('CA', 'primary_type', 1998, /^blanket$/); chg('CA', 'primary_type', 2011, /^top_two$/);
  must(/blanket primary used 1998 and 2000; before that closed/.test(q.n) && String(q.to) === '2000', 'Kalifornia 1998 előtt');
  hist('prim.type', 'CA', 0, 1998, 'c', 'u', []); hist('prim.type', 'CA', 1998, '2001-01-01', 'b', cp(q), cs(q)); hist('prim.type', 'CA', '2001-01-01', 2011, 'pp', cp(r), cs(r));
  r = chg('CO', 'primary_type', 2018); hist('prim.type', 'CO', 0, 2018, null, cp(r), cs(r));
  r = chg('ID', 'primary_type', 2011); must(/before that open \(unverified\)/.test(r.n), 'Idaho'); hist('prim.type', 'ID', 0, 2011, 'o', 'u', []);
  r = chg('ME', 'primary_type', 2024); must(/effective 2024; before that closed/.test(r.n), 'Maine'); hist('prim.type', 'ME', 0, 2024, 'c', 'u', []);
  r = chg('NC', 'primary_type', 2024); must(/previously at party option/.test(r.n), 'Észak-Karolina'); hist('prim.type', 'NC', 0, 2024, 'm', cp(r), cs(r));
  r = chg('NM', 'primary_type', 2025); must(/previously closed/.test(r.n), 'Új-Mexikó'); hist('prim.type', 'NM', 0, 2025, 'c', cp(r), cs(r));
  r = chg('WY', 'primary_type', 2023); must(/previously partially open/.test(r.n), 'Wyoming'); hist('prim.type', 'WY', 0, 2023, 'po', cp(r), cs(r));
  r = chg('WA', 'primary_type', 1935, /^blanket$/); q = chg('WA', 'primary_type', 2004, /^open/); chg('WA', 'primary_type', 2008, /^top_two$/); must(String(r.to) === '2003' && String(q.to) === '2007', 'Washington');
  hist('prim.type', 'WA', 0, 1935, null, cp(r), cs(r)); hist('prim.type', 'WA', 1935, 2004, 'b', cp(r), cs(r)); hist('prim.type', 'WA', 2004, 2008, 'o', cp(q), cs(q));
  r = chg('LA', 'primary_type', 1975); hist('prim.type', 'LA', 0, 1975, null, cp(r), cs(r));
  for (const k of ['prim.type.sen', 'prim.type.house']) for (const h of H.filter((x) => x.k === 'prim.type' && USPS[x.st] !== 'LA')) H.push({ ...h, k, s: [...h.s] });
  // Louisiana szövetségi tisztségei: 1978-tól nyílt többségi előválasztás, 2008–2010 zárt pártelőválasztás, 2012-től ismét a többségi rendszer;
  // a 2024-es törvény 2026-tól pártelőválasztást ír elő (a párton kívüliek is szavazhatnak). A képviselőházi helyeknél 2026-ban kivételesen
  // még a többségi rendszer volt (Louisiana v. Callais); hogy 2028-ban visszatér-e a pártelőválasztás, nincs megállapítva, ezért a törvény szerinti érték u betűt kap.
  r = chg('LA', 'primary_type', 2026, /party primaries open to unaffiliated voters for U\.S\. Senate.*U\.S\. House kept the open majority-vote primary in 2026/);
  { const la = NOTE.louisianaPrimaries; must(la.from === 2026 && la.senate === 'closed party primary' && la.house === la.senate && la.house2028 === 'not established', 'Louisiana előválasztási törvénye'); }
  put('prim.type.sen', IDX.LA, 's', 'c', cs(r), 2026); put('prim.type.house', IDX.LA, 's', 'u', ['rs26'], 2026);
  applied.push(['LA', 'prim.type.sen', 's', 'a 2026-os változásrekord'], ['LA', 'prim.type.house', 's', 'a 2024-es törvény szerinti érték; 2026-ban kivétel volt']);
  for (const k of ['prim.type.sen', 'prim.type.house']) {
    q = chg('LA', 'primary_type', 1978); hist(k, 'LA', 0, 1978, null, cp(q), cs(q)); hist(k, 'LA', 1978, 2008, 'j', cp(q), cs(q));
    q = chg('LA', 'primary_type', 2008, /closed party primaries for congressional races only/); must(String(q.to) === '2010', 'Louisiana 2008–2010'); hist(k, 'LA', 2008, 2012, 'c', cp(q), cs(q));
    q = chg('LA', 'primary_type', 2012);
    if (k === 'prim.type.sen') hist(k, 'LA', 2012, 2026, 'j', cp(q), cs(q)); else hist(k, 'LA', 2012, '2027-01-01', 'j', 'c', [...new Set([...cs(q), ...cs(r)])]);
  }
  // pótválasztási küszöbök
  r = chg('NC', 'primary_runoff', 1989); chg('NC', 'primary_runoff', 2018); must(r.v.threshold_pct === 40 && String(r.to) === '2017' && /before 1989: 50%/.test(r.n), 'Észak-Karolina küszöbe');
  hist('prim.runoff', 'NC', 0, 1989, 50, 'u', []); hist('prim.runoff', 'NC', 1989, 2018, 40, cp(r), cs(r));
  r = chg('GA', 'general_runoff', 1994); must(r.v.threshold_pct === 45 && String(r.to) === '2005' && /lowered to 45%.*exact first year unverified/.test(r.n), 'Georgia küszöbe');
  hist('gen.runoff', 'GA', 0, 1994, 50, 'u', cs(r)); hist('gen.runoff', 'GA', 1994, 2005, 45, cp(r), cs(r));
  r = chg('GA', 'general_runoff', 2021); must(/previously nine weeks/.test(ES.GA.general_runoff.n), 'Georgia hetei'); hist('gen.runoff.wk', 'GA', 0, 2021, 9, cp(r), cs(r));
  r = chg('MS', 'general_runoff', '2023-11'); hist('gen.runoff', 'MS', 0, '2023-11', 0, 'u', cs(r));
  // szenátusi megüresedés
  r = chg('MA', 'senate_vacancy', '2009-09'); must(/2004-2009 special election only \(unverified\)/.test(r.n), 'Massachusetts megüresedés');
  hist('sen.vac', 'MA', 0, 2004, null, cp(r), cs(r)); hist('sen.vac', 'MA', 2004, '2009-09', 's', 'u', []);
  r = chg('KY', 'senate_vacancy', 2024); must(/2021 law: appointment from a same-party list; 2024 law: special election only/.test(r.n), 'Kentucky');
  hist('sen.vac', 'KY', 0, 2024, 'a', 'u', []); hist('sen.vac.party', 'KY', 0, 2021, null, 'u', []); hist('sen.vac.party', 'KY', 2021, 2024, 'l', 'u', []);
  r = chg('OK', 'senate_vacancy', 2021); hist('sen.vac.party', 'OK', 0, 2021, null, cp(r), cs(r));
  // Oregon: a CRS 2024. júliusi állapota csak időközi választás; a Wikipedia szerint 2025-ben visszaállt a kinevezés (az újabbat vesszük, c betűvel)
  r = chg('OR', 'senate_vacancy', 2025); must(r.v.method === 'appointment_then_expedited_special' && /^same party/.test(r.v.same_party) && cells['sen.vac'][IDX.OR].v === 's', 'Oregon');
  { const o1 = supersede('sen.vac', 'OR', 'x', 'c', cs(r), 2026, 'Wikipedia: 2025-ös törvény'), o2 = supersede('sen.vac.party', 'OR', 'p', 'c', cs(r), 2026, 'Wikipedia: 2025-ös törvény');
    hist('sen.vac', 'OR', 0, 2025, o1.v, o1.p, o1.s); hist('sen.vac.party', 'OR', 0, 2025, o2.v, o2.p, o2.s); conflicts.push(['OR', 'sen.vac', 'x', 's']); }
  // bizottsági körzetrajzolás bevezetése: előtte a törvényhozás rajzolt (feltevés: u)
  for (const [st, y] of [['CA', 2010], ['CO', 2018], ['MI', 2018], ['NY', 2014], ['VA', 2020]]) {
    r = chg(st, 'redistricting_congressional', y, /commission/); must(cells['red.cong'][IDX[st]].v === 'c', 'bizottság: ' + st); hist('red.cong', st, 0, y, 'l', 'u', cs(r));
    if (cells['red.leg'][IDX[st]].v === 'c' && /egislative/.test(r.v)) { const m = st === 'CA' ? r.v.match(/legislative districts (\d{4})/) : null; hist('red.leg', st, 0, m ? +m[1] : y, 'l', 'u', cs(r)); }
  }
  // Nevada: a 2026-ban másodszor is megszavazott alkotmánymódosítás előtt nem volt igazolványkötelezettség
  r = chg('NV', 'voter_id', '2026-11-03'); must(/no ID requirement before/.test(ES.NV.voter_id.n), 'Nevada'); hist('vid', 'NV', 0, '2026-11-03', '0', 'c', cs(r));
  // Massachusetts: a 2026-os népszavazás elfogadta az aznapi regisztrációt (a hatálybalépés napja nincs dokumentálva)
  r = chg('MA', 'same_day_registration', '2026-11-03', /approved/); must(cells.sdr[IDX.MA].v === 0, 'Massachusetts');
  { const o = supersede('sdr', 'MA', 1, 'c', [...new Set([...cs(r), 'rs26'])], 2026, 'Question 4, 2026-11-03'); hist('sdr', 'MA', 0, '2026-11-03', 0, o.p, o.s); }
}

// ------------------------------------------------------------------ helyi szabályok (50 tagállam és DC; 1992-es és 2012-es állapot, ahol a betű o)
const L = csv(path.join(STAGE, 'local-officials/state_local_rules.csv')); must(L.length === 51, 'a helyi szabálytábla nem 51 sor');
def('cty.unit', 'e', ['c', 'b', 'p', 'x', '0']);
const CB = { 'board of county commissioners': 'bcc', 'board of supervisors': 'bos', 'county commission': 'cc', none: '0', 'county council': 'ccl', assembly: 'asm', 'quorum court': 'qc', 'levy court': 'lc', 'county board': 'cb',
  'board of commissioners': 'bc', 'fiscal court': 'fc', 'police jury': 'pj', 'county board of commissioners': 'cbc', 'board of chosen freeholders': 'bcf', 'county legislative body': 'clb', 'commissioners court': 'ct',
  'assistant judges': 'aj', 'county board of supervisors': 'cbs' };
def('cty.body', 'e', Object.values(CB)); def('cty.exec', 'e', ['a', 's', '0', 'n']);
def('sheriff.sel', 'e', ['e', 'x', '0']); def('sheriff.term', 'n');
def('da.title', 'e', ['da', 'dag', 'pa', 'ca', 'cpa', 'cp', 'sa', 'sta', 'ag', 'cwa', 'cs']); def('da.sel', 'e', ['e', 's', 'a', 'm']); def('da.term', 'n'); def('da.unit', 'e', ['c', 'j', 'r', 's', 'd', 'm']);
def('sb.sel', 'e', ['e', 'x', 'm', 'a']); const PART = ['n', 'p', 'mn', 'mp', 'm']; def('sb.part', 'e', PART); def('muni.part', 'e', PART); def('muni.time', 'e', ['o', 'e', 'v']);
def('twp.n', 'n'); def('sd.n', 'n'); def('sd.dep', 'n');
/** A helyi tábla bizonyítási szövege → betű, források, évjárat. */
function lproof(t) {
  const s = []; let a = 2026;
  const off = /^O(?!-consistent)/.test(t), wk = /W \(/.test(t) || /^W/.test(t);
  if (/ISD 2012/.test(t) && off) { s.push('isd12'); a = 2012; } if (/COG 1992/.test(t) && off) { s.push('cog92'); a = 1992; }
  if (/Sheriff article/.test(t)) s.push('wpSh'); if (/District attorney article/.test(t)) s.push('wpDa'); if (/County executive table/.test(t)) s.push('wpCe');
  if (/^O-consistent/.test(t)) { s.push('cog92'); return { p: 'c', s, a: 2026 }; }
  return { p: off ? 'o' : wk || /W-consistent/.test(t) ? 'c' : 'u', s, a };
}
function putL(key, st, v, proofText, raw) { if (v === undefined) { uncoded.push([st, key, String(raw).slice(0, 70)]); return; } if (v === null) return; if (v === NA) { cells[key][IDX[st]] = NA; return; } const q = lproof(proofText); if (/W-consistent/.test(proofText)) q.s.push('wpCe'); put(key, IDX[st], v, q.p, q.s, q.a); }
const partc = (t) => (/^(nonpartisan|no party label)/.test(t) ? 'n' : /^partisan/.test(t) ? 'p' : /^mostly nonpartisan/.test(t) ? 'mn' : /^mostly partisan/.test(t) ? 'mp' : /^(mixed|optional)/.test(t) ? 'm' : t === 'n/a' ? NA : undefined);
const DAT = [['District attorney general', 'dag'], ['District attorney', 'da'], ['Prosecuting attorney', 'pa'], ['County attorney', 'ca'], ['County and prosecuting attorney', 'cpa'], ['County prosecutor', 'cp'],
  ["State's attorney", 'sa'], ['State attorney', 'sta'], ['Attorney General', 'ag'], ["Commonwealth's attorney", 'cwa'], ['Circuit solicitor', 'cs']];
for (const r of L) {
  const st = r.st; must(IDX[st] !== undefined, 'helyi tábla tagállama: ' + st);
  putL('cty.unit', st, { County: 'c', 'County (no government)': 'x', Borough: 'b', Parish: 'p', none: '0' }[r.county_unit], r.county_body_proof, r.county_unit);
  putL('cty.body', st, CB[r.county_body.split(' / ')[0]], r.county_body_proof, r.county_body);
  putL('cty.exec', st, /^(no county government|Mayor of the District)/.test(r.county_executive) ? 'n' : /^all /.test(r.county_executive) ? 'a' : r.county_executive_wp ? 's' : /^none/.test(r.county_executive) ? '0' : undefined, r.county_executive_proof, r.county_executive);
  const sh = r.sheriff_selection === 'elected' || r.sheriff_selection === 'elected (no arrest powers)' ? 'e' : /^elected \(/.test(r.sheriff_selection) ? 'x' : /^none/.test(r.sheriff_selection) ? '0' : undefined;
  putL('sheriff.sel', st, sh, r.sheriff_proof, r.sheriff_selection);
  if (sh === '0') { must(r.sheriff_term_years === '', 'seriff ciklusa: ' + st); cells['sheriff.term'][IDX[st]] = NA; } else putL('sheriff.term', st, intv(r.sheriff_term_years), r.sheriff_proof, r.sheriff_term_years);
  putL('da.title', st, (DAT.find(([n]) => r.prosecutor_title.startsWith(n)) ?? [])[1], r.prosecutor_title_proof, r.prosecutor_title);
  const ds = r.prosecutor_selection;
  putL('da.sel', st, ds === 'elected' ? 'e' : ds === 'state attorney general prosecutes' ? 's' : /^appointed/.test(ds) ? 'a' : /\/ appointed|U\.S\. Attorney federal appointee/.test(ds) ? 'm' : undefined, r.prosecutor_selection_proof, ds);
  putL('da.term', st, r.prosecutor_term_years === '' ? null : intv(r.prosecutor_term_years), r.prosecutor_term_proof, r.prosecutor_term_years);
  const du = r.prosecutor_unit;
  putL('da.unit', st, /^county or multi-county/.test(du) ? 'm' : /^county/.test(du) ? 'c' : /^judicial district/.test(du) ? 'j' : /^(judicial circuit|circuit court district)/.test(du) ? 'r' : /^state/.test(du) ? 's' : /^(prosecutorial )?district/.test(du) ? 'd' : undefined, r.prosecutor_unit_proof, du);
  const sb = r.school_board_selection;
  putL('sb.sel', st, sb === 'elected' ? 'e' : /^single statewide school system/.test(sb) ? 'a' : /^mixed|\/ appointed|mayoral control$/.test(sb) ? 'm' : /^(elected|mostly elected)/.test(sb) ? 'x' : undefined, r.school_board_proof, sb);
  putL('sb.part', st, partc(r.school_board_partisan), r.school_board_partisan_proof, r.school_board_partisan);
  putL('muni.part', st, partc(r.municipal_partisan), r.municipal_partisan_proof, r.municipal_partisan);
  const mt = r.municipal_election_timing;
  putL('muni.time', st, /^November of odd years/.test(mt) ? 'o' : /^(November of even years|even years|(mostly )?consolidated with state(wide)? elections in even years)/.test(mt) ? 'e' : 'v', r.municipal_timing_proof, mt);
  for (const [k, c] of [['twp.n', 'township_govs_2012'], ['sd.n', 'school_district_govs_2012'], ['sd.dep', 'dependent_school_systems_2012']]) putL(k, st, intv(r[c]), r.township_proof, r[c]);
}

// ------------------------------------------------------------------ 2025–2026-os kutatási jegyzetek: népszavazások és új térképek
const mdy = (t) => { const m = t.match(/^([A-Z][a-z]{2}) (\d{1,2}) (\d{4})$/); must(m, 'rossz dátum: ' + t); const mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m[1]); must(mo >= 0, 'hónap: ' + t); return +m[3] * 10000 + (mo + 1) * 100 + +m[2]; };
const BMCSV = csv(path.join(RESEARCH, 'facts-states-2026.ballot-measures-2026.csv')); must(BMCSV.length === 164, 'a népszavazási tábla nem 164 sor');
const THEME = [[/^electoral system/, 'es'], [/^campaign finance/, 'cf'], [/^citizenship voting/, 'cv'], [/^offices/, 'of'], [/^voter ID/, 'vi'], [/^recall/, 'rc'], [/^redistricting/, 'rd'], [/^ballot-measure rules/, 'bm'],
  [/^judicial elections/, 'je'], [/^judicial appointments/, 'ja'], [/^judicial selection/, 'js'], [/^judiciary/, 'ju'], [/^initiative process/, 'ip'], [/^amendment process/, 'ap'], [/^legislative supermajority/, 'ts'],
  [/^governor powers/, 'gp'], [/^term limits/, 'tl'], [/^transparency/, 'tr'], [/^primary system/, 'ps'], [/^voter registration/, 'vr'], [/^constitutional convention/, 'cc'], [/^legislature/, 'lg'], [/^voting rights restoration/, 'vt']];
const BMRULE = { 'LA|Amendment 4': ['gov.limit', '2a'], 'NM|Constitutional Amendment 1': ['veto.pocket', 0], 'IA|Amendment 1': ['leg.tax.super', '2/3'], 'MA|Question 4': ['sdr', 1], 'NV|Question 7': ['vid', 'pr'] };
const BM = [];
{
  for (const { abbr: st, date, theme, measure: name, status, yes_pct: yes, origin } of NOTE.institutionalMeasures2026) {
    const row = BMCSV.find((x) => x.abbr === st && x.measure === name);
    must(row, 'a népszavazás nincs a teljes táblában: ' + name); must(row.status === status && row.yes_pct === yes && row.date === date, 'eltérő népszavazási adat: ' + name);
    const th = (THEME.find(([re]) => re.test(theme)) ?? [])[1]; must(th, 'ismeretlen téma: ' + theme);
    const og = /^Legislat/.test(origin) ? 'L' : origin === 'Citizens' ? 'C' : /^Automatic/.test(origin) ? 'A' : origin === 'Veto Referendum' ? 'V' : must(false, 'eredet: ' + origin);
    const full = SP[IDX[st]].name; must(name.startsWith(full + ' '), 'a név nem a tagállammal kezdődik: ' + name);
    const nm = name.slice(full.length + 1).split(',')[0].trim(), rule = BMRULE[st + '|' + nm];
    BM.push({ st: IDX[st], d: mdy(date), th, nm, ok: status === 'Approved' ? 1 : 0, yes: +yes, og, rk: rule ? rule[0] : '', rv: rule ? String(rule[1]) : '' });
  }
  must(BM.length === 53, 'az intézményi népszavazások száma: ' + BM.length);
  must(Object.keys(BMRULE).every((k) => BM.some((x) => USPS[x.st] + '|' + x.nm === k && x.ok === 1 && x.rk)), 'hiányzó szabályváltoztató népszavazás');
  // a szabálycellát módosító, elfogadott népszavazások (a hatálybalépés napja nincs dokumentálva: a szavazás napjával számolunk)
  const day = (k) => { const x = BM.find((y) => USPS[y.st] + '|' + y.nm === k); return `${Math.floor(x.d / 10000)}-${String(Math.floor(x.d / 100) % 100).padStart(2, '0')}-${String(x.d % 100).padStart(2, '0')}`; };
  let o = supersede('gov.limit', 'LA', '2a', 'c', ['rs26'], 2026, 'Amendment 4, 2026-11-03'); must(o.v === '2c', 'Louisiana korábbi korlátja'); hist('gov.limit', 'LA', 0, day('LA|Amendment 4'), o.v, o.p, o.s);
  o = supersede('veto.pocket', 'NM', 0, 'c', ['rs26'], 2026, 'Constitutional Amendment 1, 2026-11-03'); must(o.v === 1, 'Új-Mexikó zsebvétója'); hist('veto.pocket', 'NM', 0, day('NM|Constitutional Amendment 1'), 1, o.p, o.s);
  hist('veto.pocket.days', 'NM', 0, day('NM|Constitutional Amendment 1'), cells['veto.pocket.days'][IDX.NM].v, 'o', ['bos21']); cells['veto.pocket.days'][IDX.NM] = NA;
  must(!cells['leg.tax.super'][IDX.IA], 'Iowa'); put('leg.tax.super', IDX.IA, '2/3', 'c', ['rs26'], 2026); applied.push(['IA', 'leg.tax.super', '2/3', 'Amendment 1, 2026-11-03']);
  must(NOTE.institutionalMeasures2026.some((x) => x.measure === 'Iowa Amendment 1, Two-Thirds Legislative Vote Requirement for Income Tax Increase Bills Amendment'), 'Iowa módosításának tárgya'); partial.push(['IA', 'leg.tax.super', '2/3 (income tax increase bills)']); hist('leg.tax.super', 'IA', 0, day('IA|Amendment 1'), '0', 'u', []);
  must(cells.sdr[IDX.MA].v === 1 && cells.vid[IDX.NV].v === 'pr', 'Massachusetts és Nevada');
  // az RCV-tilalmak 19. tagja: Iowa (2025) csak a kutatási jegyzetben szerepel (Ballotpedia), a Wikipedia 18 államot nevez meg
  must(NOTE.rcvBan.IA.year === 2025 && cells.rcv[IDX.IA].v === '0', 'Iowa RCV-tilalma');
  o = supersede('rcv', 'IA', 'b', 'c', ['rs26'], 2026, 'kutatási jegyzet: 19 tiltó állam (Ballotpedia)'); hist('rcv', 'IA', 0, 2025, '0', o.p, o.s); conflicts.push(['IA', 'rcv', 'b', '0']);
}
const MAPS = [], MAPTRY = [];
{
  const R = csv(path.join(RESEARCH, 'facts-states-2026.redistricting.csv'));
  for (const r of R) {
    if (!/^[A-Z]{2}$/.test(r.abbr)) continue; const st = r.abbr, d = ES[st].mid_decade_redistricting.v.redrawn_2025_2026;
    if (/^new map in effect/.test(r.category)) { must(d, 'új térkép dátum nélkül: ' + st);
      const why = r.category === 'new map in effect' ? 'l' : /approved by voters/.test(r.category) ? 'v' : /constitutionally required redraw/.test(r.category) ? 'r' : /court-imposed/.test(r.category) ? 'j'
        : /Supreme Court struck the old one/.test(r.category) ? 's' : /court injunction lifted/.test(r.category) ? 'i' : must(false, 'új térkép oka: ' + r.category);
      MAPS.push({ st: IDX[st], d: dnum(d), by: /commission/i.test(r.map_used_nov2026) ? 'C' : /court-ordered/.test(r.map_used_nov2026) ? 'J' : 'L', why }); continue; }
    must(!d, 'újrarajzolt térkép a kudarcok között: ' + st);
    const c = /rejected by voters/.test(r.category) ? 'r' : /voided/.test(r.category) ? 'v' : /failed in legislature|stalled/.test(r.category) ? 'f' : /amendment approved/.test(r.category) ? 'a' : /court/.test(r.category) ? 'j' : /ballot measure failed/.test(r.category) ? 'b' : undefined;
    must(c, 'ismeretlen kimenet: ' + r.category); MAPTRY.push({ st: IDX[st], c });
  }
  MAPS.sort((a, b) => a.d - b.d || a.st - b.st); MAPTRY.sort((a, b) => a.st - b.st);
  must(MAPS.map((m) => USPS[m.st]).sort().join(' ') === 'AL CA FL LA NC OH TN TX UT', 'a kilenc új térkép');
  must(Object.keys(ES).filter((st) => ES[st].mid_decade_redistricting.v.redrawn_2025_2026).length === 9, 'kilenc újrarajzolás az előkészített táblában');
}

// ------------------------------------------------------------------ dátumozott korábbi értékek (README-fixes.md): kamarai létszámok, törvényhozási cikluskorlátok, tisztségek
{
  const R = csv(path.join(STAGE, 'state-rules-government/dated_fixes.csv')); must(R.length === 57, 'a dátumozott javítások táblája nem 57 sor: ' + R.length);
  for (const r of R) { const t = KD[r.key]?.t; must(t, 'ismeretlen kulcs a dátumozott javításokban: ' + r.key); hist(r.key, r.st, r.from === '0' ? 0 : r.from, r.to, r.value === '' ? null : t === 'n' || t === 'b' ? +r.value : r.value, r.proof, r.src.split(' ')); }
  // a mississippi pótválasztás köre a 2020-as alkotmánymódosítás szavazólapszövegéből
  put('gen.runoff.scope', IDX.MS, 'sw', 'c', ['wpMS20', ...cells['gen.runoff'][IDX.MS].s], 2026);
  // a szomszédos létszámsorok értéke különbözik, és a körzetszerkezet helyösszege minden korábbi sorban a létszám
  for (const h of ['u', 'l']) for (const x of H.filter((y) => y.k === `leg.${h}.seats`)) {
    const next = H.find((y) => y.k === x.k && y.st === x.st && y.f === x.t)?.v ?? cells[x.k][x.st].v; must(next !== x.v, 'változás nélküli létszámsor: ' + USPS[x.st]);
    const m = H.find((y) => y.k === `leg.${h}.mmd` && y.st === x.st && y.f === x.f); must(m && m.v.split(' ').reduce((a, q) => a + q.split('x').reduce((b, z) => b * +z, 1), 0) === x.v, 'a körzetszerkezet nem adja ki a korábbi létszámot: ' + USPS[x.st]);
  }
}

// ------------------------------------------------------------------ nem értelmezhető cellák
for (let i = 0; i < N; i++) {
  const st = USPS[i], set = (keys) => { for (const k of keys) if (!cells[k][i]) cells[k][i] = NA; };
  if (cells['leg.uni'][i]?.v === 1) set(['leg.l.name', 'leg.l.seats', 'leg.l.dist', 'leg.l.term', 'leg.l.stagger', 'leg.limit.l', 'leg.l.mmd']);
  if (cells.status[i].v === 't') set(['ec.alloc', 'npv', 'sen.vac', 'sen.vac.party', 'red.cong']);
  if (cells['gov.lg'][i]?.v === 0) must(cells['gov.lg.elect'][i]?.v === 'n', 'kormányzóhelyettes nélkül: ' + st);
  if (!cells['leg.limit.ret'][i] && cells['leg.limit.u'][i]?.v === '0' && (cells['leg.limit.l'][i]?.na || cells['leg.limit.l'][i]?.v === '0')) cells['leg.limit.ret'][i] = NA;
  // függő kulcsok: ahol a főszabály kizárja, ott a részletnek nincs értelme
  const dep = (main, test, key) => { const c = cells[main][i]; if (c && !c.na && test(c.v) && !cells[key][i]) cells[key][i] = NA; };
  dep('veto.pocket', (v) => v === 0, 'veto.pocket.days'); dep('gen.runoff', (v) => v === 0, 'gen.runoff.wk'); dep('gen.runoff', (v) => v === 0, 'gen.runoff.scope'); dep('recount.auto', (v) => v !== 'm', 'recount.pct'); dep('recount.req', (v) => v !== 'm', 'recount.req.pct');
  dep('jud.ret', (v) => v === '0', 'jud.ret.pct'); dep('conv.period', (v) => v === 0, 'conv.q'); dep('leg.sess.days', (v) => v === 0, 'leg.sess.unit');
}

// ------------------------------------------------------------------ szövetségi szabályok
const IR = J('executive-courts-ec/institutional_rules.json').rules, ir = Object.fromEntries(IR.map((r) => [r.id, r]));
must(IR.length === 52, 'nem 52 szövetségi szabály');
const irSrc = (r) => { const f = r.cached_file ?? ''; return /founding\/const/.test(f) ? 'const' : /founding\/amend/.test(f) ? 'amend' : /ec\/provisions/.test(f) ? 'usc3' : /ec\/(allocation|electors)/.test(f) ? 'naraEC' : /\/senate\//.test(f) ? 'senate'
  : /funding_gaps_crs/.test(f) ? 'crsGap' : /hist_intro/.test(f) ? 'omb27' : { house_size_435: 'cen20', scotus_size_9: 'scotus', debt_limit: 'omb27', appropriations_calendar: 'crsGap' }[r.id]; };
for (const r of IR) must(irSrc(r) && (r.primary_text_opened || !r.cached_file), 'szövetségi szabály forrása: ' + r.id);
const FD = {}, FKEYS = [], F = {};
function fdef(k, t, dom) { must(!FD[k], 'kettős szövetségi kulcs ' + k); FD[k] = { t, dom: dom ? new Set(dom) : null }; FKEYS.push(k); }
function fcheck(k, v) { const d = FD[k]; must(d, 'ismeretlen szövetségi kulcs ' + k); if (d.t === 'n') must(typeof v === 'number', 'nem szám: ' + k); else if (d.t === 'b') must(v === 0 || v === 1, 'nem igen/nem érték: ' + k); else { must(typeof v === 'string' && v !== '' && !v.includes('|'), 'rossz kód: ' + k); if (d.dom) must(d.dom.has(v), `tartományon kívüli kód: ${k} ${v}`); } }
/** Szövetségi szabály: az érték az előkészített szabályszövegből ellenőrzött (`re` illeszkedik a `rules` első elemére). */
function fed(k, t, dom, v, rules, re, opt = {}) {
  fdef(k, t, dom); fcheck(k, v); const rs = rules.map((id) => { must(ir[id], 'ismeretlen szabály: ' + id); return ir[id]; });
  if (re) must(re.test(rs[0].rule), `a szabályszöveg nem igazolja: ${k} (${rules[0]})`);
  const s = opt.s ?? [...new Set(rs.map(irSrc))], p = opt.p ?? (rs.length && rs.every((r) => r.primary_text_opened) ? 'o' : 'c');
  if (p === 'o') must(s.some(isOfficial), 'o betű hivatalos forrás nélkül: ' + k);
  F[k] = { v, p, s, a: p === 'o' && s.length > 0 && s.every((id) => id === 'const' || id === 'amend') ? CONST_ASOF : 2026, r: rules };
}
const FH = [];
function fhist(k, from, to, v, p, s) { if (v !== null) fcheck(k, v); const f = dnum(from), t = dnum(to); must(t > f, 'fordított időszak: ' + k); FH.push({ k, f, t, v, p, s }); }
fed('states', 'n', null, S50.length, ['senate_size'], /100 Senators with 50 states/);
fed('house.size', 'n', null, 435, ['house_size_435'], /435 voting seats/, { p: 'c' });
fed('house.size.law', 'n', null, 1929, ['house_size_435'], /fixed by the Reapportionment Act of 1929/, { p: 'c' });
fdef('house.size.act', 'n'); F['house.size.act'] = { v: 1911, p: 'u', s: [], a: 2026, r: [] }; // a 435 fős létszámot először megállapító 1911-es törvény: nincs az előkészített forrásokban
fed('house.deleg', 'n', null, 6, ['house_size_435'], /six non-voting members/, { p: 'c' }); must(spine().del.length === 6, 'hat küldött');
fed('house.term', 'n', null, 2, ['house_terms'], /every second year/);
fed('senate.size', 'n', null, 100, ['senate_size'], /100 Senators/);
fed('senate.term', 'n', null, 6, ['senate_size'], /six-year terms/);
fed('senate.classes', 'n', null, 3, ['senate_size'], /one third up every two years/);
fed('senate.vac', 'e', ['g'], 'g', ['senate_17th'], /temporary appointments if the state legislature allows/);
fed('vp.tie', 'b', null, 1, ['vp_tiebreak'], /votes only to break a tie/);
fed('quorum', 'e', FR, '1/2', ['quorum'], /A majority of each House is a quorum/);
fed('expel', 'e', FR, '2/3', ['expel'], /expel a member with two thirds/);
fed('pres.term', 'n', null, 4, ['ec_election_day'], /every fourth year/);
fed('pres.limit', 'n', null, 2, ['a22'], /more than twice/);
fed('pres.start', 'x', null, '01-20', ['a20_terms'], /presidential terms end at noon on 20 January/);
fed('cong.start', 'x', null, '01-03', ['a20_terms'], /congressional terms at noon on 3 January/);
fed('veto.override', 'e', FR, '2/3', ['veto'], /two thirds of each House repass it/);
fed('veto.days', 'n', null, 10, ['veto'], /ten days \(Sundays excepted\)/);
fed('veto.pocket', 'b', null, 1, ['veto'], /pocket veto/);
fed('impeach.house', 'e', FR, '1/2', ['house_impeach_majority', 'house_impeach'], /simple majority/);
fed('impeach.senate', 'e', FR, '2/3', ['senate_trial'], /two thirds of Members present/);
fed('confirm', 'e', FR, '1/2', ['advice_consent'], /simple majority to confirm/);
fed('treaty', 'e', FR, '2/3', ['advice_consent'], /treaties need two thirds of Senators present/);
fed('cloture.leg', 'e', FR, '3/5', ['cloture_60'], /three fifths of all Senators duly chosen and sworn \(60 of 100\) since 1975; two thirds of those voting from 1917 to 1975/);
fed('cloture.nom', 'e', FR, '1/2', ['cloture_nominations', 'cloture_nominations_2013_2017'], /simple majority ends debate on nominations/);
fed('cloture.sc', 'e', FR, '1/2', ['cloture_nominations_2013_2017'], /2013: simple-majority cloture for lower-court judicial nominees; 2017: extended to Supreme Court nominees/);
fed('reconcile', 'e', FR, '1/2', ['appropriations_calendar'], /reconciliation bills pass the Senate by simple majority/, { p: 'u', s: [] });
fed('approps.n', 'n', null, 12, ['appropriations_calendar', 'funding_gap_count'], /Twelve regular appropriations bills/, { p: 'c', s: ['crsGap'] });
fed('budget.due', 'x', null, 'feb-mon1', ['appropriations_calendar'], /first Monday in February/, { p: 'u', s: [] });
fed('fy.start', 'n', null, 10, ['fiscal_year'], /runs 1 October - 30 September \(since FY1977; 1 July - 30 June before/);
fed('amend.prop', 'e', FR, '2/3', ['amendment_process'], /proposed by two thirds of both Houses/);
fed('amend.conv', 'e', FR, '2/3', ['amendment_process'], /convention called by two thirds of state legislatures/);
fed('amend.ratify', 'e', FR, '3/4', ['amendment_process'], /ratified by three fourths of the states/);
fed('amendments', 'n', null, 27, ['a27'], /^27th Amendment/);
fed('a25.vp', 'e', FR, '1/2', ['a25_2'], /confirmed by a majority of both Houses/);
fed('a25.4', 'e', FR, '2/3', ['a25_4'], /two thirds of both Houses are needed/);
fed('ec.size', 'n', null, 538, ['ec_538'], /538 electors, 270 to win/);
fed('ec.maj', 'n', null, 270, ['ec_538'], /538 electors, 270 to win/);
fed('ec.dc', 'n', null, 3, ['ec_23rd'], /never more than the least populous state \(3\)/);
fed('ec.cont.h', 'e', ['st'], 'st', ['ec_12th'], /the House chooses among the top three, voting by state \(one vote each, quorum two thirds of states, majority of all states to elect\)/);
fed('ec.cont.top', 'n', null, 3, ['ec_12th'], /top three/);
fed('ec.cont.quorum', 'e', FR, '2/3', ['ec_12th'], /quorum two thirds of states/);
fed('ec.cont.vp', 'n', null, 2, ['ec_12th'], /the Senate chooses the Vice President from the top two/);
fed('ec.day', 'x', null, 'nov-tue-after-mon1', ['ec_election_day'], /Tuesday after the first Monday in November/);
fed('ec.meet', 'x', null, 'dec-tue-after-wed2', ['ec_electors_meet'], /first Tuesday after the second Wednesday in December/);
fed('ec.cert', 'n', null, 6, ['ec_ascertainment'], /no later than six days before the electors meet/);
fed('ec.count', 'x', null, '01-06', ['ec_count'], /joint session on 6 January/);
fed('ec.object', 'e', [...FR, '1/5', '1m'], '1/5', ['ec_objections'], /one fifth of the Senators and one fifth of the House/);
fed('ec.bind', 'e', ['b'], 'b', ['faithless_electors'], /states may bind them/);
fed('scotus.size', 'n', null, 9, ['scotus_size_9'], /^Nine justices/, { p: 'c' });
fed('scotus.quorum', 'n', null, 6, ['scotus_size_9'], /six are a quorum/, { p: 'u', s: [] });
fed('judges.tenure', 'e', ['l'], 'l', ['judges_tenure'], /hold office during good behaviour/);
fed('debt.limit', 'n', null, 41104, ['debt_limit'], /raised to \$41,104 billion on 4 July 2025/, { p: 'o', s: ['omb27'] });
fdef('debt.susp', 'b'); F['debt.susp'] = { v: 0, p: 'o', s: ['omb27'], a: 2026, r: ['debt_limit'] };
{ // a kezdőpont finanszírozási állapota a kutatási jegyzetből
  const fu = NOTE.funding; must(fu.fiscalYear === 2027 && fu.shutdown === false && fu.status === 'continuing resolution' && fu.until === '2027-03-19' && fu.signed === '2026-12-12', 'a 2027-es pénzügyi év finanszírozása');
  fdef('fund.fy', 'n'); F['fund.fy'] = { v: 2027, p: 'c', s: ['rs26'], a: 2026, r: [] };
  fdef('fund.status', 'e', ['ok', 'cr', 'lapse']); F['fund.status'] = { v: 'cr', p: 'c', s: ['rs26'], a: 2026, r: [] };
  fdef('fund.until', 'x'); F['fund.until'] = { v: '2027-03-19', p: 'c', s: ['rs26'], a: 2026, r: [] };
}
{ // a választási tábla szövetségi cellái
  const fe = EJ.federal, hv = fe.house_vacancies, dd = fe.democratic_delegate_rules, rr = fe.republican_delegate_rules, nv = fe.npvic_total;
  const fput = (k, t, dom, v, c) => { fdef(k, t, dom); fcheck(k, v); F[k] = { v, p: eproof(c.p, c.s), s: esrc(c.s), a: 2026, r: [] }; };
  must(/^special election only/.test(hv.v), 'képviselőházi megüresedés'); fput('house.vac', 'e', ['s'], 's', hv);
  must(dd.v.allocation === 'proportional' && dd.v.threshold_pct === 15 && /barred from the first ballot since the 25 Aug 2018 reform/.test(dd.v.automatic_delegates), 'demokrata küldöttszabályok');
  fput('dnc.alloc', 'e', ['p', 'w', 'm', 'x'], 'p', dd); fput('dnc.thr', 'n', null, 15, dd); fput('dnc.auto1', 'b', null, 0, dd);
  must(/^state parties choose/.test(rr.v.allocation), 'republikánus küldöttszabályok'); fput('rnc.alloc', 'e', ['p', 'w', 'm', 'x'], 'x', rr);
  must(nv.v.members === 19 && nv.v.electoral_votes === 222 && nv.v.needed === 270, 'NPVIC összesítő');
  fput('npv.members', 'n', null, 19, nv); fput('npv.ev', 'n', null, 222, nv); fput('npv.need', 'n', null, 270, nv);
  fhist('dnc.auto1', 0, '2018-08-25', 1, 'c', esrc(dd.s));
}
// vitalezárás: 1917–1975 a szavazók kétharmada, 1975-től a szenátorok háromötöde; a kinevezéseknél 2013-tól (legfelsőbb bírósági jelölteknél 2017-től) egyszerű többség
fhist('cloture.leg', 0, 1917, null, 'o', ['senate']); fhist('cloture.leg', 1917, 1975, '2/3', 'o', ['senate']);
fhist('cloture.nom', 0, 1975, null, 'c', ['senate']); fhist('cloture.nom', 1975, 2013, '3/5', 'c', ['senate']);
{ // a szenátusi szöveg a 2017-es változást Gorsuch jelöléséhez köti; a bírák táblája szerint 2017. február 1-jén jelölték és április 7-én erősítették meg,
  // a vitalezárás és a végszavazás között legfeljebb 30 óra telhet el: a határ hónap pontosságú (2017. április)
  const g = J('executive-courts-ec/justices.json'), list = Array.isArray(g) ? g : g.justices, go = list.find((x) => x.last === 'Gorsuch');
  must(go && go.nominated === '2017-02-01' && go.confirmed === '2017-04-07' && /deployed the nuclear option to lower the cloture threshold for Supreme Court nominees/.test(ir.cloture_nominations_2013_2017.verbatim), 'Gorsuch megerősítése');
  fhist('cloture.sc', 0, 1975, null, 'c', ['senate']); fhist('cloture.sc', 1975, '2017-04', '3/5', 'c', ['senate', 'scotus']);
}
fhist('fy.start', 0, '1976-10-01', 7, 'o', ['omb27']);
must(/fixed by the Reapportionment Act of 1929/.test(ir.house_size_435.rule), 'a képviselőház létszámtörvénye'); fhist('house.size', 0, 1929, null, 'c', ['cen20']);
must(/nine since 1869/.test(ir.judges_tenure.rule), 'kilenc bíró 1869 óta'); fhist('scotus.size', 0, 1869, null, 'c', ['const']);
must(/Electoral Count Reform Act of 2022/.test(ir.ec_election_day.citation), 'ECRA 2022'); fhist('ec.object', 0, 2022, '1m', 'u', []);
// az elektorok ülésnapja a 2022-es törvény előtt a december második szerdáját követő hétfő volt: az előkészített táblákban nincs benne (háttértudás: u)
fhist('ec.meet', 0, 2022, 'dec-mon-after-wed2', 'u', []);
// Az elektori testület létszámát, a szükséges többséget és a négyéves ciklust a NARA választásonkénti táblái minden választásra rögzítik:
// ezeknek a celláknak az évjárata az első olyan választás éve, amelytől az érték megszakítás nélkül a mai.
const NARA_SINCE = {};
{
  const E = J('executive-courts-ec/ec_elections.json').elections.slice().sort((a, b) => a.year - b.year);
  must(E.length === 60 && E[E.length - 1].year === 2024, 'a NARA választási táblája');
  const since = (ok) => { let y = 0; E.forEach((e, i) => { if (ok(e, E[i - 1])) { if (!y) y = e.year; } else y = 0; }); must(y > 0, 'a NARA táblája nem igazolja a mai értéket'); return y; };
  NARA_SINCE['ec.size'] = since((e) => e.nara_total === F['ec.size'].v && e.electors_total === F['ec.size'].v);
  NARA_SINCE['ec.maj'] = since((e) => e.majority === F['ec.maj'].v);
  NARA_SINCE['pres.term'] = since((e, prev) => !!prev && e.year - prev.year === F['pres.term'].v);
  for (const k of ['ec.size', 'ec.maj', 'pres.term']) { must(F[k].p === 'o', 'NARA-évjárat csak megnyitott cellára: ' + k); F[k].a = NARA_SINCE[k]; if (!F[k].s.includes('naraEC')) F[k].s = [...F[k].s, 'naraEC']; }
}
// A Ház szavazati jog nélküli tagjai: a kongresszusi tagnyilvántartás ciklusai szerint 1981 és 2009 között öt egységnek volt küldötte vagy állandó biztosa,
// az Északi-Mariana-szigetek első küldöttjének ciklusa 2009. január 6-án kezdődött.
const DELEG = {};
{
  const T = csv(path.join(STAGE, 'congress/terms.csv')).filter((r) => r.type === 'rep' && TERR.concat('DC').includes(r.state));
  must(T.length > 100, 'kevés küldötti ciklus a tagnyilvántartásban');
  const seated = (d) => [...new Set(T.filter((r) => r.start <= d && d < r.end).map((r) => r.state))].sort().join(' ');
  const first = (st) => T.filter((r) => r.state === st).map((r) => r.start).sort()[0];
  DELEG.mp = first('MP'); DELEG.five = first('AS');
  must(DELEG.mp === '2009-01-06' && DELEG.five === '1981-01-05', 'a küldöttek első ciklusai: ' + DELEG.mp + ' ' + DELEG.five);
  for (let y = 1981; y <= 2008; y++) must(seated(y + '-07-01') === 'AS DC GU PR VI', 'öt szavazati jog nélküli tag: ' + y);
  for (let y = 2009; y <= 2026; y++) must(seated(y + '-07-01') === 'AS DC GU MP PR VI', 'hat szavazati jog nélküli tag: ' + y);
  must(seated(DELEG.mp) === 'AS DC GU MP PR VI' && !T.some((r) => r.state === 'MP' && r.start < DELEG.mp), 'az Északi-Mariana-szigetek küldöttje');
  fhist('house.deleg', 0, DELEG.five, null, 'c', ['cl']); fhist('house.deleg', DELEG.five, DELEG.mp, 5, 'c', ['cl']);
  hist('status.cong', 'MP', 0, DELEG.mp, '0', 'c', ['cl']);
}
// az elnöki utódlás rendje (3 U.S.C. §19)
const SUCC = ['vp', 'spk', 'ppt', 'state', 'treas', 'def', 'ag', 'int', 'agri', 'comm', 'labor', 'hhs', 'hud', 'dot', 'energy', 'edu', 'va', 'dhs'];
{
  const names = ['Secretary of State', 'Secretary of the Treasury', 'Secretary of Defense', 'Attorney General', 'Secretary of the Interior', 'Secretary of Agriculture', 'Secretary of Commerce', 'Secretary of Labor',
    'Secretary of Health and Human Services', 'Secretary of Housing and Urban Development', 'Secretary of Transportation', 'Secretary of Energy', 'Secretary of Education', 'Secretary of Veterans Affairs', 'Secretary of Homeland Security'];
  const t = ir.succession_cabinet.verbatim; let at = -1; for (const n of names) { const j = t.indexOf(n, at + 1); must(j > at, 'utódlási sorrend: ' + n); at = j; }
  must(names.length + 3 === SUCC.length && /the Speaker of the House .*then the President pro tempore/.test(ir.succession_speaker.rule), 'utódlási rend');
}

// ------------------------------------------------------------------ szövetségi sorok: vétók, vitalezárás, vádemelések, leállások, adósságplafon
const X = path.join(STAGE, 'executive-courts-ec');
const VETO = csv(path.join(X, 'vetoes_by_president.csv')), CLOT = csv(path.join(X, 'cloture_by_congress.csv')), IMP = csv(path.join(X, 'impeachment_trials.csv'));
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
must(VETO.length === 47 && sum(VETO, (r) => +r.regular) === 1534 && sum(VETO, (r) => +r.pocket) === 1066 && sum(VETO, (r) => +r.total) === 2600 && sum(VETO, (r) => +r.overridden) === 113, 'vétóösszegek');
must(CLOT.length === 55 && +CLOT[0].congress === 65 && CLOT.every((r, i) => +r.congress === 65 + i) && sum(CLOT, (r) => +r.motions_filed) === 3224 && sum(CLOT, (r) => +r.votes_on_cloture) === 2656 && sum(CLOT, (r) => +r.cloture_invoked) === 1890, 'vitalezárási összegek');
const IMPR = IMP.map((r) => { const y = r.final_senate_action.match(/(\d{4})\s*$/); must(y, 'vádemelés éve: ' + r.final_senate_action);
  const o = r.position === 'President' ? 'P' : r.position === 'Senator' ? 'S' : /^(Judge|Justice)$/.test(r.position) ? 'J' : /^Secretary/.test(r.position) ? 'C' : must(false, 'tisztség: ' + r.position);
  const res = /^Guilty/.test(r.result) ? 'g' : r.result === 'Not guilty' ? 'a' : /^Resigned/.test(r.result) ? 'r' : /dismissed/.test(r.result) ? 'd' : must(false, 'eredmény: ' + r.result); return { y: +y[1], o, res }; });
must(IMPR.length === 22 && IMPR.filter((x) => x.res === 'g').length === 8 && IMPR.filter((x) => x.o === 'P').length === 4, 'vádemelési eljárások');
const ymd = (y, m, d) => y * 10000 + m * 100 + d, utc = (n) => Date.UTC(Math.floor(n / 10000), Math.floor(n / 100) % 100 - 1, n % 100) / 864e5;
const GAPS = [];
{
  const t = J('executive-courts-ec/funding_gaps_crs_summary.json'); must(t.version === 49 && /Since FY1977, 23 funding gaps have occurred/.test(t.summary), 'CRS összefoglaló');
  const chk = (re) => must(re.test(t.summary), 'a CRS-összefoglaló nem igazolja: ' + re);
  // sor: [pénzügyi év, első nap előirányzat nélkül, a lezárás napja, teljes napok, az érintett rendes előirányzati törvények száma a 12-ből (-1: a forrás nem közli)]
  chk(/Two funding gaps occurred in FY1996, amounting to 5 days and 21 days/); GAPS.push([1996, 0, 0, 5, -1], [1996, 0, 0, 21, -1]);
  chk(/beginning of FY2014 \(October 1, 2013\), none of the regular appropriations bills had been enacted, so a government-wide funding gap occurred\. It concluded on October 17, 2013, after lasting 16 full days/); GAPS.push([2014, ymd(2013, 10, 1), ymd(2013, 10, 17), 16, 12]);
  chk(/a CR covering all of the regular appropriations bills expired on January 19, 2018\. It concluded on January 22, 2018, after lasting two full days/); GAPS.push([2018, ymd(2018, 1, 20), ymd(2018, 1, 22), 2, 12]);
  chk(/funded in 7 of the 12 regular appropriations bills expired on December 21, 2018\. It concluded on January 25, 2019, after lasting 34 full days/); GAPS.push([2019, ymd(2018, 12, 22), ymd(2019, 1, 25), 34, 7]);
  chk(/None of the regular appropriations bills had been enacted by September 30, 2025, so a government-wide funding gap began on October 1\. It concluded on November 12, 2025, after lasting 42 full days/); GAPS.push([2026, ymd(2025, 10, 1), ymd(2025, 11, 12), 42, 12]);
  chk(/funded in six regular appropriations bills lasted three full days beginning January 31, 2026/); GAPS.push([2026, ymd(2026, 1, 31), ymd(2026, 2, 3), 3, 6]);
  chk(/funded in the regular appropriations act for the Department of Homeland Security began on February 14, 2026, and concluded on April 30, 2026, after lasting 75 full days/); GAPS.push([2026, ymd(2026, 2, 14), ymd(2026, 4, 30), 75, 1]);
  for (const g of GAPS) if (g[1]) must(utc(g[2]) - utc(g[1]) === g[3], 'a leállás napjai nem egyeznek a dátumokkal: ' + g);
}
const SHUT = [];
{
  const seen = new Set();
  for (const r of csv(path.join(X, 'shutdowns_wikipedia.csv'))) { const k = r.year_label + '|' + r.days; if (seen.has(k)) continue; seen.add(k); const y = r.year_label.match(/^(\d{4})/); must(y, 'leállás éve');
    const fu = r.employees_furloughed.replace(/,/g, ''); SHUT.push([+y[1], +r.days, /^All/.test(r.agencies_affected) ? 'a' : 'p', /^\d+$/.test(fu) ? +fu : -1]); }
  must(SHUT.length === 13 && SHUT[SHUT.length - 1][1] === 76 && SHUT.some((s) => s[0] === 2025 && s[1] === 43), 'Wikipedia-leállások');
}
const DEBT = [];
{
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const pd = (t) => { const m = t.match(/([A-Z][a-z]+) (\d{1,2}), (\d{4})/); if (!m) return 0; const mo = MON.indexOf(m[1]); must(mo >= 0, 'hónap: ' + t); return ymd(+m[3], mo + 1, +m[2]); };
  const DR = csv(path.join(X, 'debt_limit_history.csv')); must(DR.length === 128, 'az adósságplafon-tábla nem 128 sor');
  for (const r of DR) {
    const d = pd(r.date), t = r.description; must(d, 'adósságplafon dátuma: ' + r.date);
    let eff = 0, until = 0, lim;
    if (r.limit_bn === '') {
      if (/during the periods:$/.test(t)) continue; // fejléc: az értékeket a következő sorok adják
      if (/^Suspended the existing debt limit/.test(t)) { const m = t.match(/through ([A-Z][a-z]+ \d{1,2}, \d{4})/); must(m, 'felfüggesztés: ' + t); until = pd(m[1]); lim = -1; }
      else if (/^Temporarily exempted from limit/.test(t)) lim = -2;
      else must(false, 'adósságplafon-sor érték nélkül: ' + t);
    } else {
      must(Number.isFinite(+r.limit_bn) && +r.limit_bn > 0, 'adósságplafon: ' + r.limit_bn); lim = Math.round(+r.limit_bn * 10);
      const m = t.match(/^Effective (after )?([A-Z][a-z]+ \d{1,2}, \d{4})/) ?? t.match(/(?:beginning|terminated) ()([A-Z][a-z]+ \d{1,2}, \d{4})/) ?? t.match(/^\(\d\) ending ()([A-Z][a-z]+ \d{1,2}, \d{4})/);
      if (m) { eff = pd(m[2]); if (m[1]) { const x = new Date((utc(eff) + 1) * 864e5); eff = ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); } if (eff === d) eff = 0; }
    }
    DEBT.push({ d, eff, lim, until });
  }
  const last = DEBT[DEBT.length - 1];
  must(DEBT.length === 124 && DEBT.filter((x) => x.lim === -1).length === 8 && DEBT.filter((x) => x.lim === -2).length === 2 && last.d === 20250704 && last.lim === 411040 && DEBT.every((x, i) => i === 0 || x.d >= DEBT[i - 1].d), 'adósságplafon-történet');
  must(F['debt.limit'].v * 10 === last.lim, 'az adósságplafon a szabály és a tábla szerint');
  // a 2025. január 2-án visszaállított és a 2025. július 4-én megemelt plafon (a történelmi kezdőpontokhoz)
  must(DEBT.some((x) => x.eff === 20250102 && x.lim === 361040) && DEBT.some((x) => x.lim === -1 && x.d === 20230603 && x.until === 20250101), 'a 2023–2025-ös felfüggesztés');
}

// ------------------------------------------------------------------ jelölési naptár és előválasztási napok
const FECROWS = csv(path.join(STAGE, 'state-rules-elections/fec_primary_dates_2012_2026.csv')); must(FECROWS.length === 670, 'az FEC-tábla nem 670 sor');
const md4 = (iso) => { if (!iso) return 0; const m = iso.match(/^\d{4}-(\d{2})-(\d{2})$/); must(m, 'rossz FEC-dátum: ' + iso); return +m[1] * 100 + +m[2]; };
/** Egy FEC-cella pártonkénti első dátuma (hhnn): a dátum utáni címke dönti el a pártot, a „4/9-4/16” tartományból a kezdőnap számít. */
function partyDates(raw) {
  const out = { D: 0, R: 0, first: 0 }, s = String(raw ?? ''), re = /(-?)(\d{1,2})\/(\d{1,2})/g, toks = []; let m;
  while ((m = re.exec(s))) toks.push({ range: m[1] === '-', d: +m[2] * 100 + +m[3], at: m.index, end: re.lastIndex });
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].range) continue; let j = i + 1; while (j < toks.length && toks[j].range) j++;
    const label = s.slice(toks[i].end, j < toks.length ? toks[j].at : s.length), isD = /Democrat/i.test(label), isR = /Republican/i.test(label);
    out.first ||= toks[i].d; if (isD || !isR) out.D ||= toks[i].d; if (isR || !isD) out.R ||= toks[i].d;
  }
  return out;
}
const CY = [2012, 2014, 2016, 2018, 2020, 2022, 2024, 2026], PY = [2012, 2016, 2020, 2024];
const fecc = { p: [], r: [], x: [] }, fecp = { pd: [], pr: [], cd: [], cr: [] }, fecRow = new Map();
for (const r of FECROWS) { must(IDX[r.state] !== undefined, 'FEC-tagállam: ' + r.state); fecRow.set(`${r.year}|${r.table}|${r.state}`, r); }
for (const y of CY) for (let i = 0; i < N; i++) {
  const r = fecRow.get(`${y}|cong|${USPS[i]}`); if (!r) { fecc.p.push(-1); fecc.r.push(-1); continue; }
  must(r.second_col_kind === 'runoff', 'FEC második oszlop');
  // a nyers cellákhoz lábjegyzetszám tapad („5/83”), ezért az előkészített ISO-dátum az érték; az egyszerű cellákat a nyers szöveggel is egyeztetjük
  const p = md4(r.primary_date), q = md4(r.second_date);
  for (const [raw, d] of [[r.primary_raw, p], [r.second_raw, q]]) { const m = String(raw).match(/^(\d{1,2})\/(\d{1,2})$/); if (m && +m[2] <= 31) must(+m[1] * 100 + +m[2] === d, `FEC-dátum eltér: ${y} ${r.state} ${raw}`); }
  fecc.p.push(p); fecc.r.push(q);
  // több dátumú cellák („6/28 (U.S. Senate) ; 8/23 (U.S. House)”): a további dátum és a hatóköre (H képviselőház, D a körzetek egy része)
  const extra = (raw, kind) => String(raw).split(';').slice(1).forEach((part) => { const m = part.match(/^\s*(\d{1,2})\/(\d{1,2})\s*\((.*)\)\s*$/); if (!m) return;
    const sc = /House|^H$/.test(m[3]) ? 'H' : /^CDs /.test(m[3]) ? 'D' : must(false, 'FEC hatókör: ' + part); fecc.x.push([y, i, kind, +m[1] * 100 + +m[2], sc]); });
  extra(r.primary_raw, 0); extra(r.second_raw, 1);
}
must(fecc.x.length === 5, 'a több dátumú FEC-cellák száma: ' + fecc.x.length);
for (const y of PY) for (let i = 0; i < N; i++) {
  const r = fecRow.get(`${y}|pres|${USPS[i]}`); must(r && r.second_col_kind === 'caucus', `hiányzó FEC elnöki sor: ${y} ${USPS[i]}`);
  const a = partyDates(r.primary_raw), b = partyDates(r.second_raw);
  must(a.first === md4(r.primary_date) && b.first === md4(r.second_date), `FEC elnöki dátum eltér: ${y} ${r.state}`);
  fecp.pd.push(a.D); fecp.pr.push(a.R); fecp.cd.push(b.D); fecp.cr.push(b.R);
}
const NOM = [];
{
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const AL = { Proportional: 'p', 'Winner-take-all': 'w', 'Winner-take-most': 'm', '(No allocation)': 'n', 'Direct Elec.': 'd', 'N/A': '-', '': '-' };
  const rows = csv(path.join(STAGE, 'state-rules-elections/pres_nominating_contests_wikipedia.csv')); must(rows.length === 364, 'a jelölési tábla nem 364 sor');
  for (const r of rows) {
    // a dátum „March 5”, „Mar 1–8” (a kezdőnap számít) vagy „Cancelled” / „TBD” (nincs nap: 0)
    const m = r.date_text.match(/^([A-Z][a-z]{2})[a-z]* (\d{1,2})/), mo = m ? MON.findIndex((x) => x.startsWith(m[1])) : -1; must(mo >= 0 || /^(Cancelled|TBD)$/.test(r.date_text), 'jelölési dátum: ' + r.date_text);
    const st = r.state === 'DA' ? N : IDX[r.state]; must(st !== undefined && (r.party === 'D' || r.party === 'R') && PY.includes(+r.year), 'jelölési sor: ' + r.state);
    const t = r.contest.toLowerCase(); let k = /cancel/.test(t) ? 'X' : /caucus/.test(t) ? 'C' : /convention/.test(t) ? 'V' : /primary/.test(t) ? 'P' : '?';
    if (k === '?' && st < N) { const f = fecRow.get(`${r.year}|pres|${r.state}`), a = partyDates(f.primary_raw)[r.party], b = partyDates(f.second_raw)[r.party]; k = a && !b ? 'P' : b && !a ? 'C' : '?'; }
    const ac = /semi-closed/.test(t) ? 's' : /semi-open/.test(t) ? 'e' : /closed/.test(t) ? 'c' : /open/.test(t) ? 'o' : '-';
    must(AL[r.alloc_at_large] !== undefined && AL[r.alloc_district] !== undefined, 'elosztás: ' + r.alloc_at_large + ' / ' + r.alloc_district);
    const th = /^[\d.]+%$/.test(r.threshold) ? Math.round(parseFloat(r.threshold) * 100) : -1;
    // a 2020-as republikánus tábla csoportos sorai („50 / 40 / 172 …”): a sor a csoport első államáé, az első szám az övé
    const dm = r.delegates.match(/^(\d+)(?: \/ \d+)*$/); must(dm || r.delegates === '—N/a', 'küldöttszám: ' + r.delegates);
    NOM.push({ y: +r.year, pa: r.party, st, d: mo >= 0 ? (mo + 1) * 100 + +m[2] : 0, k, ac, del: dm ? +dm[1] : -1, al: AL[r.alloc_at_large], dl: AL[r.alloc_district], th });
  }
  NOM.sort((a, b) => a.y - b.y || (a.pa < b.pa ? -1 : a.pa > b.pa ? 1 : 0) || a.d - b.d || a.st - b.st);
  const cnt = (y, p) => NOM.filter((x) => x.y === y && x.pa === p).length;
  must(cnt(2024, 'D') === 56 && cnt(2024, 'R') === 58 && cnt(2020, 'D') === 57 && cnt(2020, 'R') === 25 && cnt(2016, 'D') === 59 && cnt(2016, 'R') === 55 && cnt(2012, 'R') === 54, 'jelölési sorok pártonként');
}
// ------------------------------------------------------------------ ellenőrzések (a katalógusok igazolt számai)
const cv = (k, st) => cells[k][IDX[st]]?.v, cnt = (k, f, list = USPS) => list.filter((st) => { const c = cells[k][IDX[st]]; return c && !c.na && f(c.v); });
const REP = [];
const norm = (x) => (typeof x === 'string' && /^[A-Z]{2}( [A-Z]{2})*$/.test(x) ? x.split(' ').sort().join(' ') : String(x)); // a tagállamlisták sorrendje nem számít
const chk = (name, got, want) => { REP.push(`${name}: ${got}`); must(norm(got) === norm(want), `${name}: ${got}, várt: ${want}`); };
const J51 = [...S50, 'DC'];
chk('győztes mindent visz (48 állam és DC)', cnt('ec.alloc', (v) => v === 'w', J51).length, 49);
chk('kerületi elektorelosztás', cnt('ec.alloc', (v) => v === 'd').join(' '), 'ME NE');
chk('NPVIC-tagok', cnt('npv', (v) => v === 1).length, 19);
{ const ev = J('executive-courts-ec/electors_by_state.json').change_points_by_state; chk('NPVIC-elektorok', cnt('npv', (v) => v === 1).reduce((s, st) => s + ev[st][ev[st].length - 1][1], 0), 222); }
chk('törvényhozási cikluskorlát (államok)', cnt('leg.limit.u', (v) => v !== '0', S50).length, 16);
chk('cikluskorlátos államok', cnt('leg.limit.u', (v) => v !== '0', S50).join(' '), 'AZ AR CA CO FL LA ME MI MO MT NE NV ND OH OK SD');
chk('visszatérés a törvényhozási cikluskorlát után', cnt('leg.limit.ret', (v) => v === 1).join(' '), 'AZ AR CO FL LA ME MT NE OH SD');
chk('csak összesített (élethosszig szóló) törvényhozási korlát', cnt('leg.limit.ret', (v) => v === 0).join(' '), 'CA MI MO NV ND OK');
chk('általános pótválasztás köre', cnt('gen.runoff.scope', () => true).map((st) => st + ' ' + cv('gen.runoff.scope', st)).join(', '), 'GA all, LA all, MS sw');
chk('félidős évben választott kormányzók', cnt('gov.cycle', (v) => v === 'm' || v === 'e2', S50).length, 36);
chk('előválasztási pótválasztás', cnt('prim.runoff', (v) => v > 0).join(' '), 'AL AR GA LA MS NC OK SC SD TX');
chk('általános pótválasztás', cnt('gen.runoff', (v) => v > 0).join(' '), 'GA LA MS');
chk('RCV-tilalom', cnt('rcv', (v) => v === 'b').length, 19);
chk('RCV az egész államban', cnt('rcv', (v) => v === 's').join(' '), 'AK DC ME');
chk('törvényhozási helyek (50 állam)', S50.reduce((s, st) => s + cv('leg.u.seats', st) + (cv('leg.l.seats', st) ?? 0), 0), 7386);
chk('felsőházi helyek (50 állam)', S50.reduce((s, st) => s + cv('leg.u.seats', st), 0), 1973);
chk('egykamarás törvényhozás', cnt('leg.uni', (v) => v === 1).join(' '), 'NE DC GU VI');
chk('tételes vétó (államok)', cnt('veto.item', (v) => v === 1, S50).length, 44);
chk('korlát nélküli kormányzók (államok)', cnt('gov.limit', (v) => v === '0', S50).join(' '), 'CT ID IL IA MA MN NH NY TX UT VT WA WI');
chk('kétéves kormányzói ciklus', cnt('gov.term', (v) => v === 2).join(' '), 'NH VT');
chk('kormányzóhelyettes nélkül', cnt('gov.lg', (v) => v === 0).join(' '), 'ME NH OR WY PR');
chk('választott seriff (államok)', cnt('sheriff.sel', (v) => v !== '0', S50).length, 46);
chk('négyéves seriffciklus (államok)', cnt('sheriff.term', (v) => v === 4, S50).length, 43);
chk('választott tagállami főügyész (államok)', cnt('exec.ag', (v) => v === 'e', S50).length, 43);
chk('automatikus regisztráció', cnt('avr', (v) => v === 1).length, 25);
chk('aznapi regisztráció (Massachusettsszel)', cnt('sdr', (v) => v === 1).length, 24);
chk('levélszavazás minden választáson', cnt('mail', (v) => v === 'a').join(' '), 'CA CO DC HI NV OR UT WA');
chk('megtartó bírói választás', cnt('jud.ret', (v) => v !== '0').length, 19);
{ // a CRS (NCSL) 2026-os összesítése: 8 állam és DC levélben szavaz, 47 állam és DC kínál előzetes szavazást, 21 állam és DC választásnapi regisztrációt
  const cr = EJ.federal.mail_and_early_voting_counts.v; must(cr.all_mail_states === 8 && cr.early_voting_states === 47 && cr.election_day_registration_states === 21, 'a CRS összesítése');
  chk('levélszavazás (a csak általános választáson is; 8 állam és DC)', cnt('mail', (v) => v === 'a' || v === 'g').length, 9);
  chk('előzetes szavazás (47 állam és DC)', cnt('early', (v) => v === 'y').length, 48);
  must(/early-voting period only, not on Election Day/.test(ES.NC.same_day_registration.n), 'Észak-Karolina regisztrációja');
  chk('választásnapi regisztráció (államok; MA 2026-os és NC előszavazási szabálya nélkül)', cnt('sdr', (v) => v === 1, S50).filter((st) => st !== 'MA' && st !== 'NC').length, 21);
}
// a népszavazási minősített többség (választási tábla) és a megerősítési küszöb (Book of the States) egyezése
{ const want = { CO: ['p55', 55], FL: ['p60', 60], IL: ['me60', 60], NH: ['p67', 66.7] }, got = Object.keys(ES).filter((st) => ES[st].ballot_measure_supermajority.v);
  chk('népszavazási minősített többség', got.join(' '), 'CO FL IL NH'); for (const st of got) must(cv('amend.ratify', st) === want[st][0] && ES[st].ballot_measure_supermajority.v.pct === want[st][1], 'megerősítési küszöb: ' + st); }
// az előválasztási hónapok az FEC-tábla utolsó ciklusaival egyeznek
for (const [key, y] of [['prim.month.mid', 2026], ['prim.month.pres', 2024]]) for (let i = 0; i < N; i++) { const c = cells[key][i], d = fecc.p[CY.indexOf(y) * N + i]; if (c && !c.na) must(d > 0 && Math.floor(d / 100) === c.v, `előválasztási hónap: ${key} ${USPS[i]}`); else must(!(d > 0), `hiányzó előválasztási hónap: ${key} ${USPS[i]}`); }
chk('NARA-évjáratok (elektorok száma, többség, elnöki ciklus)', Object.entries(NARA_SINCE).map(([k, y]) => `${k} ${y}`).join(', '), 'ec.size 1964, ec.maj 1964, pres.term 1796');
chk('a Ház szavazati jog nélküli tagjai: öt egység ettől, hat ettől', DELEG.five + ', ' + DELEG.mp, '1981-01-05, 2009-01-06');
REP.push(`a helyek és a körzetek egyező számából levezetett egymandátumos szerkezet: felsőház ${smdDerived.u}, alsóház ${smdDerived.l} egység`);
if (mmdOdd.length) REP.push('többmandátumos cellák, amelyek helyösszege eltér a létszámcellától: ' + mmdOdd.join('; '));
REP.push('előválasztási hónapok az FEC utolsó ciklusaival egyeznek: félidős ' + cnt('prim.month.mid', () => true).length + ', elnökválasztási ' + cnt('prim.month.pres', () => true).length + ' egység');
chk('egykörzetes államok', cnt('red.cong', (v) => v === '1').join(' '), 'AK DE ND SD VT WY');
chk('kongresszusi körzetbizottság', cnt('red.cong', (v) => v === 'c').length, 11);
chk('törvényi kezdeményezés', cnt('init.stat', (v) => v !== '0', J51).length, 22);
chk('alkotmányos kezdeményezés (az elavult Mississippivel)', cnt('init.con', (v) => v !== '0', J51).length, 18);
chk('visszahívás (államok)', cnt('recall', (v) => v === 1, S50).length, 19);
chk('szövetségi szabályok', IR.length, 52);
// a 2026-os népszavazások ellenőrzik a megerősítési küszöböket: 50% feletti igen mellett is elbukott módosítások
for (const b of BM.filter((x) => !x.ok && x.yes >= 50)) { const st = USPS[b.st], r = cv('amend.ratify', st); must((r === 'p55' && b.yes < 55) || (r === 'p67' && b.yes < 66.67), `küszöb nélkül elbukott népszavazás: ${st} ${b.nm}`); REP.push(`küszöb alatt maradt: ${st} ${b.nm} ${b.yes}% (${r})`); }
// a változáslista időszakai kulcsonként és tagállamonként nem fedhetik egymást, és a jelen előtt érnek véget
{ const by = new Map(); for (const h of H) { const k = h.k + '|' + h.st; (by.get(k) ?? by.set(k, []).get(k)).push(h); }
  for (const [k, a] of by) { a.sort((x, y) => x.f - y.f); for (let i = 1; i < a.length; i++) must(a[i].f >= a[i - 1].t || Math.floor(a[i].f / 10000) >= Math.floor(a[i - 1].t / 10000), 'átfedő időszakok: ' + k); must(a[a.length - 1].t <= 20270200, 'jövőbeli változás: ' + k); must(cells[k.split('|')[0]][+k.split('|')[1]], 'változás cella nélkül: ' + k); } }

// ------------------------------------------------------------------ kimenet
const ssMap = new Map(), ssList = [];
const ssIdx = (ids, a) => { const key = ids.join(',') + '@' + a; let i = ssMap.get(key); if (i === undefined) { i = ssList.length; ssMap.set(key, i); ssList.push({ ids, a }); } return i; };
ssIdx([], 0);
const stV = [], stS = []; let stP = '';
for (const k of KEYS) for (let i = 0; i < N; i++) { const c = cells[k][i]; if (!c) { stV.push(''); stP += '-'; stS.push(0); } else if (c.na) { stV.push(''); stP += 'n'; stS.push(0); } else { stV.push(String(c.v)); stP += c.p; stS.push(ssIdx(c.s, c.a)); } }
const kIdx = Object.fromEntries(KEYS.map((k, i) => [k, i])), fIdx = Object.fromEntries(FKEYS.map((k, i) => [k, i]));
H.sort((a, b) => kIdx[a.k] - kIdx[b.k] || a.st - b.st || a.f - b.f);
const hS = H.map((h) => ssIdx(h.s, 0)), fS = FKEYS.map((k) => ssIdx(F[k].s, F[k].a)), fhS = FH.map((h) => ssIdx(h.s, 0));
const tableSrc = ['fec-pdates', 'wpNom', 'omb27', 'crsGap', 'wpShut', 'senate', 'rs26', 'bos21', 'usc3', ...IR.map(irSrc)];
const used = new Set([...ssList.flatMap((x) => x.ids), ...tableSrc]);
const sources = [...SRC.values()].filter((r) => used.has(r.id)), sI = new Map(sources.map((r, i) => [r.id, i]));
const status = {};
for (const k of KEYS) { const ps = new Set(cells[k].filter((c) => c && !c.na).map((c) => (c.p === 'u' ? 'u' : 'd'))); must(ps.size > 0, 'üres kulcs: ' + k); status['st.' + k] = ps.size === 2 ? 'mixed' : ps.has('u') ? 'est' : 'doc'; }
for (const k of FKEYS) status['fed.' + k] = F[k].p === 'u' ? 'est' : 'doc';
// a változáslisták sorai saját bizonyítási betűt hordoznak (vegyes); a többi tábla oszlopai dokumentáltak (a harmadlagos forrás a forrásjegyzékben jelölt)
status['ch.v'] = 'mixed'; status['fch.v'] = 'mixed';
const docCols = (t, cols) => { for (const c of cols) status[`${t}.${c}`] = 'doc'; };
docCols('ir', ['id', 'topic', 'cit', 'op']); status.succ = 'doc';
docCols('nom', ['y', 'pa', 'st', 'd', 'k', 'ac', 'del', 'al', 'dl', 'th']); docCols('fecp', ['pd', 'pr', 'cd', 'cr']); docCols('fecc', ['p', 'r', 'x']);
docCols('debt', ['d', 'e', 'l', 'u']); status.gaps = 'doc'; status.shut = 'doc';
docCols('veto', ['f', 't', 'reg', 'pk', 'ov']); docCols('clot', ['filed', 'votes', 'inv']); docCols('imp', ['y', 'o', 'r']);
status.maps = 'doc'; status.mapTry = 'doc'; docCols('bm', ['st', 'd', 'th', 'nm', 'ok', 'yes', 'og', 'rk', 'rv']);
const out = {
  meta: { v: 1, asOf: '2026-12-30', sources, status,
    notes: ['A cellák bizonyítási betűje: o megnyitott hivatalos forrás, c másodlagos (harmadlagos) forrás erősíti meg, u nem igazolt (a játék modellfeltevésként mutatja), - nincs dokumentált adat, n nem értelmezhető.',
      'A kormányzati cellák többsége a Book of the States 2021 állapota, a helyi szabályoké 1992 (választott tisztségek) és 2012 (megyei testületek, iskolaszékek); az évjárat a forráscsoportban áll.',
      'A 2026-ban elfogadott, szabálycellát módosító népszavazások a szavazás napjától számítanak (a hatálybalépés napja nincs dokumentálva).',
      'A változáslista sorai korábbi értékek: [f, t) időszak ééééhhnn alakban; 0 = ismeretlen kezdet; 00 hónap vagy nap = a forrás csak évet vagy hónapot ad (az olvasó a megnevezett év, illetve hónap végéig a korábbi értéket adja pontatlan jelöléssel, az újat a következő év, illetve hónap első napjától); az üres érték azt jelenti, hogy a korábbi érték nincs dokumentálva.',
      'Változási sor nélküli cella az évjárata előtti napokra csak visszavetített feltevés: a forrás az évjárat állapotát rögzíti. Az alkotmány szövegéből vett cellák évjárata 1992 (a 27. kiegészítés ratifikálása); az elektori testület létszámáé, a szükséges többségé és az elnöki ciklusé az az első választás, amelytől a NARA választásonkénti táblái megszakítás nélkül a mai értéket mutatják.',
      'A leg.u.mmd és a leg.l.mmd kulcs „N x 1” értéke levezetett cella: ott áll, ahol a helyek és a körzetek dokumentált száma megegyezik, vagyis minden körzet egymandátumos.'] },
  st: { u: USPS, keys: encStrs(KEYS), t: KEYS.map((k) => KD[k].t).join(''), dom: encStrs(KEYS.map((k) => (KD[k].dom ? [...KD[k].dom].join(' ') : ''))), v: encStrs(stV), p: stP, s: encInts(stS) },
  ss: ssList.map((x) => [x.a, ...x.ids.map((id) => sI.get(id))]),
  ch: { k: encInts(H.map((h) => kIdx[h.k])), st: encInts(H.map((h) => h.st)), f: encInts(H.map((h) => h.f)), t: encInts(H.map((h) => h.t)), v: encStrs(H.map((h) => (h.v === null ? '' : String(h.v)))), p: H.map((h) => h.p).join(''), s: encInts(hS) },
  fed: { keys: encStrs(FKEYS), t: FKEYS.map((k) => FD[k].t).join(''), dom: encStrs(FKEYS.map((k) => (FD[k].dom ? [...FD[k].dom].join(' ') : ''))), v: encStrs(FKEYS.map((k) => String(F[k].v))), p: FKEYS.map((k) => F[k].p).join(''), s: encInts(fS), r: encStrs(FKEYS.map((k) => F[k].r.join(','))) },
  fch: { k: encInts(FH.map((h) => fIdx[h.k])), f: encInts(FH.map((h) => h.f)), t: encInts(FH.map((h) => h.t)), v: encStrs(FH.map((h) => (h.v === null ? '' : String(h.v)))), p: FH.map((h) => h.p).join(''), s: encInts(fhS) },
  ir: { id: encStrs(IR.map((r) => r.id)), topic: encStrs(IR.map((r) => r.topic)), cit: encStrs(IR.map((r) => r.citation)), op: IR.map((r) => (r.primary_text_opened ? '1' : '0')).join(''), s: encInts(IR.map((r) => sI.get(irSrc(r)))) },
  succ: SUCC,
  nom: { y: encInts(NOM.map((x) => x.y)), pa: NOM.map((x) => x.pa).join(''), st: encInts(NOM.map((x) => x.st)), d: encInts(NOM.map((x) => x.d)), k: NOM.map((x) => x.k).join(''), ac: NOM.map((x) => x.ac).join(''),
    del: encInts(NOM.map((x) => x.del)), al: NOM.map((x) => x.al).join(''), dl: NOM.map((x) => x.dl).join(''), th: encInts(NOM.map((x) => x.th)) },
  fecp: { y: PY, pd: encInts(fecp.pd), pr: encInts(fecp.pr), cd: encInts(fecp.cd), cr: encInts(fecp.cr) },
  fecc: { y: CY, p: encInts(fecc.p), r: encInts(fecc.r), x: fecc.x },
  debt: { d: encInts(DEBT.map((x) => x.d), { delta: true }), e: encInts(DEBT.map((x) => x.eff)), l: encInts(DEBT.map((x) => x.lim)), u: encInts(DEBT.map((x) => x.until)) },
  gaps: GAPS, shut: SHUT,
  veto: { f: encInts(VETO.map((r) => +r.from)), t: encInts(VETO.map((r) => +r.to)), reg: encInts(VETO.map((r) => +r.regular)), pk: encInts(VETO.map((r) => +r.pocket)), ov: encInts(VETO.map((r) => +r.overridden)) },
  clot: { c0: 65, filed: encInts(CLOT.map((r) => +r.motions_filed)), votes: encInts(CLOT.map((r) => +r.votes_on_cloture)), inv: encInts(CLOT.map((r) => +r.cloture_invoked)) },
  imp: { y: encInts(IMPR.map((x) => x.y)), o: IMPR.map((x) => x.o).join(''), r: IMPR.map((x) => x.res).join('') },
  maps: MAPS.map((m) => [m.st, m.d, m.by, m.why]), mapTry: MAPTRY.map((m) => [m.st, m.c]),
  bm: { st: encInts(BM.map((b) => b.st)), d: encInts(BM.map((b) => b.d)), th: encStrs(BM.map((b) => b.th)), nm: encStrs(BM.map((b) => b.nm)), ok: BM.map((b) => b.ok).join(''), yes: encInts(BM.map((b) => b.yes), { scale: 0.01 }),
    og: BM.map((b) => b.og).join(''), rk: encStrs(BM.map((b) => b.rk)), rv: encStrs(BM.map((b) => b.rv)) },
};
const bytes = write('rules.json', out, 150000);

// ------------------------------------------------------------------ jelentés
const filled = stP.replace(/[-n]/g, '').length, by = (ch) => stP.split(ch).length - 1;
console.log(`tagállami kulcsok: ${KEYS.length}; cellák: ${filled} kitöltött (o ${by('o')}, c ${by('c')}, u ${by('u')}), ${by('-')} adat nélkül, ${by('n')} nem értelmezhető; változássorok: ${H.length}`);
console.log(`szövetségi kulcsok: ${FKEYS.length} (o ${FKEYS.filter((k) => F[k].p === 'o').length}, c ${FKEYS.filter((k) => F[k].p === 'c').length}, u ${FKEYS.filter((k) => F[k].p === 'u').length}); szövetségi változássorok: ${FH.length}; források: ${sources.length}; forráscsoportok: ${ssList.length}; ${bytes} bájt`);
console.log(`jelölési sorok: ${NOM.length}; FEC kongresszusi cellák: ${fecc.p.length} (+${fecc.x.length} további dátum); népszavazások: ${BM.length}; új térképek: ${MAPS.length}; adósságplafon-sorok: ${DEBT.length}`);
for (const r of REP) console.log('  ellenőrizve – ' + r);
console.log(`felülírások (${applied.length}): ` + applied.map((a) => `${a[0]} ${a[1]}=${a[2]}`).join('; '));
console.log(`forrásütközések (${conflicts.length}): ` + conflicts.map((a) => `${a[0]} ${a[1]} ${a[2]}≠${a[3]}`).join('; '));
console.log(`lábjegyzetből kódolt cellák (${footCoded.length}): ` + footCoded.map((a) => `${a[0]} ${a[1]}=${a[2]}`).join('; '));
console.log(`részben kódolt cellák (${partial.length}): ` + partial.map((a) => `${a[0]} ${a[1]} «${a[2]}»`).join('; '));
console.log(`nem kódolható cellák (${uncoded.length}):`);
{ const g = new Map(); for (const [st, k, raw] of uncoded) (g.get(k) ?? g.set(k, []).get(k)).push(`${st} «${raw}»`); for (const [k, a] of g) console.log(`  ${k}: ${a.join('; ')}`); }
{ const miss = KEYS.map((k) => [k, USPS.filter((st, i) => !cells[k][i])]).filter(([, a]) => a.length); console.log('adat nélküli cellák kulcsonként:'); for (const [k, a] of miss) console.log(`  ${k} (${a.length}): ${a.length > 30 ? 'csak: ' + USPS.filter((st, i) => cells[k][i] && !cells[k][i].na).join(' ') : a.join(' ')}`); }
