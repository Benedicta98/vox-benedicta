// people-state.json építője: a tagállami és helyi szint valós személyei és a tagállami intézmények dokumentált összetétele.
//  - kormányzók: hivatali idők 1989-től (50 tagállam, 5 terület, a főváros polgármesterei), a 2026-12-31-i hivatalban lévők,
//    a megválasztott, de még be nem iktatott kormányzók a beiktatás napjával (a dátum státusza soronként);
//  - más tagállami tisztségviselők 2026-12-31-én (kormányzóhelyettes, főügyész, államtitkár; kincstárnok és számvevő csak ott,
//    ahol a Wikidata egyetlen, ellentmondásmentes hivatalban lévőt ad), a megválasztott utódok, ahol forrás nevezi meg őket;
//  - törvényhozások: kamaránként a helyek, a körzetek létszáma a közös körzetsorrendben (Open States körzetcímkék → TIGER GEOID),
//    helyenként a dokumentált párt és a képviselő neve, a névsor „évjárata” (leköszönő vagy már megválasztott tagok),
//    a 2027-re megválasztott összetétel (harmadlagos forrás), a dokumentált kamarai vezetők;
//  - tagállami legfelsőbb bíróságok: név, létszám, pártmegoszlás, ahol a forrás megadja, elnök;
//  - helyi szint: a legalább 50 000 lakosú 982 város és település vezetője, a megyei vezetők.
// Seriffek, ügyészek, tanácstagok és iskolaszéki tagok név szerinti listája nincs dokumentálva: a csomag nem tartalmazza őket.
// Kitalált vagy becsült személyi adat nincs a fájlban; ami a forrásokban nincs meg, az üres (lásd README-people-state.md).
// Futtatás: node tools/data/us/build-people-state.mjs   (bemenet: $US_STAGE/state-officials, $US_STAGE/local-officials,
//           $US_STAGE/census-geo, $US_STAGE/spine.json, $US_RAW/state-officials/wikipedia, a kutatási fájlok: $US_RESEARCH)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { STAGE, RAW, csv, spine, encInts, encStrs, write, must, RESEARCH as RES } from './codec.mjs';

const MAX = 340000;
const SO = path.join(STAGE, 'state-officials'), LO = path.join(STAGE, 'local-officials'), CG = path.join(STAGE, 'census-geo');
const rd = (dir, f) => csv(path.join(dir, f));
const REPORT = [];
const say = (s) => { REPORT.push(s); console.log(s); };

// ---- naptár, kódok ---------------------------------------------------------------------------------------------------
/** Napsorszám (1970-01-01 = 0), a játék naptárával azonos. */
const dnum = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5);
/** ISO dátum → [nap, pontosság]; pontosság: 0 nap, 1 hónap (a hónap első napja), 2 év (január 1.), 3 nincs dátum (nap = −1). */
function dt(s) {
  s = (s ?? '').trim(); let m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) return [dnum(+m[1], +m[2], +m[3]), 0];
  if ((m = /^(\d{4})-(\d{2})$/.exec(s))) return [dnum(+m[1], +m[2], 1), 1];
  if ((m = /^(\d{4})$/.exec(s))) return [dnum(+m[1], 1, 1), 2];
  must(s === '', 'értelmezhetetlen dátum: ' + s); return [-1, 3];
}
const day = (s) => { const [d, p] = dt(s); must(p === 0, 'napra pontos dátum kell: ' + s); return d; };
const D0 = dnum(2026, 12, 31), ELECTION = dnum(2026, 11, 3);
const year = (s) => { const m = /^(\d{4})/.exec(s ?? ''); return m ? +m[1] : 0; };
/** Születési év Wikidata-dátumból. Az előkészített tábla nem hordozza a dátum pontosságát: az évtizedre vagy századra kerekített dátum tízzel osztható év január
 *  1-jeként jelenik meg, ezért az ilyen értéket elhagyjuk (nincs dokumentált adat). A többi január 1-jei dátum éve megbízható (éves pontosság). */
const wdYear = (s) => (/^\d{3}0-01-01/.test(s) ? 0 : year(s));

/** Pártkódok; a sorszám a fájl minden pártoszlopában ugyanaz. A tömörített helyoszlopokban a `PCH` megfelelő karaktere áll. */
const PAR = ['D', 'R', 'I', 'NP', 'PNP', 'PPD', 'PIP', 'PD', 'G', 'FWD', 'L', 'AIP', 'IPM', 'DSA', 'PRG', 'O'];   // O: egyéb párt, amelynek nincs saját kódja (itt: a Covenant párt az Északi-Mariana-szigeteken)
const PCH = '0123456789abcdefghijklmnopqrstuvwxyz';
const par = (code) => { if (!code) return -1; const i = PAR.indexOf(code); must(i >= 0, 'ismeretlen pártkód: ' + code); return i; };
const parCh = (i) => (i < 0 ? '?' : PCH[i]);
const PARTY_WORD = { Democratic: 'D', 'Democratic Party': 'D', 'Democratic (DFL)': 'D', 'Democratic–Farmer–Labor': 'D', Republican: 'R', 'Republican Party': 'R', Independent: 'I',
  Nonpartisan: 'NP', 'Non-partisan': 'NP', Libertarian: 'L', 'Democratic Socialists of America': 'DSA' };
const parWord = (w) => { if (!w) return -1; must(w in PARTY_WORD, 'ismeretlen pártnév: ' + w); return par(PARTY_WORD[w]); };

// ---- sorrendek -------------------------------------------------------------------------------------------------------
const SP = spine();
const USPS = SP.st.map((s) => s.usps), FIPS = SP.st.map((s) => s.fips);
const stIdx = (u) => { const i = USPS.indexOf(u); must(i >= 0, 'ismeretlen tagállam: ' + u); return i; };
const NOT_STATE = new Set(['DC', 'AS', 'GU', 'MP', 'PR', 'VI']);
const isState = (i) => !NOT_STATE.has(USPS[i]);
must(USPS.length === 56 && USPS.filter((u) => !NOT_STATE.has(u)).length === 50, 'a közös sorrend 56 egysége');
const ctyIdx = new Map(SP.cty.map((g, i) => [g, i]));

// ---- nevek, személytár -----------------------------------------------------------------------------------------------
const fold = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Névkulcs az azonosság vizsgálatához: ékezet, írásjel, zárójeles és idézőjeles betoldás, Jr./Sr./II–IV nélkül. */
const nkey = (s) => {
  const w = fold(s).replace(/\(.*?\)/g, ' ').replace(/["“”][^"“”]*["“”]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(jr|sr|ii|iii|iv)\b/g, ' ').split(/\s+/).filter(Boolean), out = [];
  for (const t of w) { if (t.length === 1 && out.length && out[out.length - 1].one) out[out.length - 1].t += t; else out.push({ t, one: t.length === 1 }); }   // „K.C.” és „KC” ugyanaz a kulcs
  return out.map((x) => x.t).join(' ');
};
/** A felderítő szkript (p11_cities.py) névegyezési szabálya: vezetéknév és a keresztnév kezdőbetűje. */
function nk(n) {
  const t = fold(n).replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '').replace(/"[^"]*"|\([^)]*\)/g, ''); let w = t.match(/[a-z']+/g) ?? [];
  const w2 = w.filter((x) => x.length > 1); if (w2.length) w = w2; return w.length ? w[w.length - 1] + '|' + w[0][0] : null;
}
const same = (a, b) => { const x = a && nk(a), y = b && nk(b); return !!x && x === y; };
/** Megszólítás és hivatali cím a név elején: nem része a névnek (a névkulcsot és a valós nevek szűrőjét is elrontaná). */
const TITLE = /^(?:(?:Mayor|Hon|Dr|Rev|Mr|Mrs|Ms)\.?|The Honorable)\s+(?=\S+\s+\S)/i;
const titled = [];
const cleanName = (s) => { let n = s.replace(/[\u2010\u2011]/g, '-').replace(/\s+/g, ' ').trim(); while (TITLE.test(n)) { titled.push(n); n = n.replace(TITLE, ''); } return n; };

/**
 * Kézzel átnézett névazonosságok (tagállam|névkulcs): ugyanaz a név ugyanabban a tagállamban két forrástáblában, közös Wikidata-azonosító
 * nélkül. Csak az itt felsorolt egyezéseket vonja össze az építő egy személlyé (a sor `k` jelzése 2); minden más egyezést külön
 * személyként hagy és a jelentésben felsorol. Átnézve: 2026-12-30 (az összevonás oka a jelentésben és a README-ben).
 */
const REVIEWED = new Set(`AK|suzanne lafrance
NJ|brian stack
DC|janeese lewis george
DC|muriel bowser
FL|donna deegan
GA|josh mclaurin
HI|rick blangiardi
IL|napoleon harris
KS|cindy holscher
KS|kc ohaebosim
LA|monique blanco boulet
MD|brandon scott
MI|jocelyn benson
MI|winnie brinks
MP|ralph torres
NJ|shirley emehelu
RI|david morales
SC|mike reichenbach
TN|freddie o connell
TX|gina hinojosa
TX|vikki goodwin
WI|sarah godlewski
WV|randy smith
WY|eric barlow`.split('\n'));
/** Kézzel átnézett névváltozatok (tagállam|névkulcs → a személy másik táblabeli névkulcsa); az összevonás a REVIEWED listán át történik. */
const ALIAS = new Map([['NJ|brian p stack', 'NJ|brian stack']]);   // Union City polgármestere és a 33. körzet szenátora: azonos név, azonos születési év (1966) mindkét forrásban
const usedReviewed = new Set(), unreviewed = new Map();

const ROWS_BASE = 9048, ROWS_SHA = '1616ddbc239f036d';   // a személytár sorai a felülvizsgálat előtt
const PPL = [];            // { n, b, x, q, k, st, tags }
const byQ = new Map(), byKey = new Map();
const SEX = { M: 0, F: 1, X: 2, '': 3, Q6581097: 0, Q6581072: 1 };
let bornConflicts = 0;
/**
 * Személy felvétele vagy megtalálása. `q`: Wikidata-azonosító (Q-szám), `b`: születési év, `x`: nem (0 férfi, 1 nő, 2 a forrás más
 * értéket közöl, 3 a forrás nem közli). Azonosítás: közös Wikidata-azonosító (k = 1), vagy átnézett névazonosság (k = 2).
 * `fresh`: mindenképp új sor (a törvényhozási helyek tagjai egymástól különböző személyek).
 */
function person(name, st, o = {}, tag = '') {
  name = cleanName(name); must(name.length > 1 && !name.includes('|'), 'hibás személynév: ' + JSON.stringify(name));
  const q = o.q ? +String(o.q).replace(/^Q/, '') : 0; must(Number.isInteger(q) && q >= 0, 'hibás Wikidata-azonosító: ' + o.q);
  const key0 = USPS[st] + '|' + nkey(name), key = ALIAS.get(key0) ?? key0;
  let row = q && byQ.has(q) ? byQ.get(q) : -1, how = row >= 0 ? 1 : 0;
  if (row < 0 && byKey.has(key)) {
    const cand = byKey.get(key), c = PPL[cand];
    if (!(q && c.q && c.q !== q)) {
      if (REVIEWED.has(key)) { row = cand; how = 2; usedReviewed.add(key); }
      else unreviewed.set(key, (unreviewed.get(key) ?? 1) + 1);
    }
  }
  if (row < 0) { row = PPL.length; PPL.push({ n: name, b: 0, x: 3, q, k: 0, st, tags: new Set() }); if (q) byQ.set(q, row); if (!byKey.has(key)) byKey.set(key, row); }
  const c = PPL[row]; if (tag) c.tags.add(tag);
  if (how > c.k) c.k = how;
  if (!c.q && q) { c.q = q; byQ.set(q, row); }
  if (o.b) { must(o.b >= 1897 && o.b <= 2023, `valószínűtlen születési év: ${name} ${o.b}`); if (!c.b) c.b = o.b; else if (c.b !== o.b) bornConflicts++; }
  if (o.x != null && o.x !== 3 && c.x === 3) c.x = o.x;
  if (!byKey.has(key)) byKey.set(key, row);
  return row;
}
/** A személy dokumentált pártja valamely más, e fájlban szereplő tisztségéből (a megválasztott utódok pártjához). */
const knownParty = new Map();
const notePar = (p, pi) => { if (p >= 0 && pi >= 0 && !knownParty.has(p)) knownParty.set(p, pi); };

// ======================================================================================================================
// 1. Kormányzók
// ======================================================================================================================
const resGov = new Map(rd(RES, 'facts-states-2026.governors.csv').map((r) => [r.abbr, r]));
must(resGov.size === 56, 'a kutatási kormányzótábla 56 sora');
const PSRC = { 'nga-person': 'n', 'wd-person-dated': 'd', 'nga-election-2026': 'e', 'wd-person': 'w', none: '-', 'nga+wd': 'b', 'wp-list': 'l' };
const TSRC = { wd: 'w', 'wd+nga-end': 'e', nga: 'n' };
let gterms = rd(SO, 'governor_terms_reconciled.csv').map((r) => ({ st: stIdx(r.st), q: r.qid, name: r.name, s: day(r.start), e: r.end ? day(r.end) : -1,
  par: par(r.party), ps: PSRC[r.party_src], sw: r.party_switch_in_term, b: year(r.born || r.born_nga), b2: year(r.born_nga), x: SEX[r.sex], src: TSRC[r.src] }));
must(gterms.length === 406 && gterms.every((t) => t.q && t.ps && t.src && t.x != null), 'kormányzói hivatali idők: 406 sor, mind azonosítóval');
gterms.sort((a, b) => a.st - b.st || a.s - b.s || (a.e < 0 ? 1e9 : a.e) - (b.e < 0 ? 1e9 : b.e));
{ // ugyanannak a személynek egymást átfedő sorai (megbízott, majd megválasztott kormányzó) egy folyamatos hivatali idővé olvadnak
  const out = []; let merged = 0;
  for (const t of gterms) {
    const p = out.findLast((o) => o.st === t.st && o.q === t.q);
    if (p && (p.e < 0 || t.s < p.e)) { p.e = p.e < 0 || t.e < 0 ? -1 : Math.max(p.e, t.e); merged++; } else out.push(t);
  }
  gterms = out; must(merged === 1 && gterms.length === 405, `átfedő kormányzói sorok összevonása: ${merged}`);
}
{ // Északi-Mariana-szigetek: az NGA személyes oldala republikánusnak írja a hivatalban lévő kormányzót, az NGA névsora, a Wikipedia kormányzói táblája és a
  // kutatási tábla függetlennek. Három forrás egyezik egy ellen: független (ps = m); az eltérés a megjegyzésekben áll.
  const t = gterms.find((x) => x.q === 'Q108413751' && x.e < 0), ros = rd(SO, 'nga_roster.csv').find((r) => /^Northern Mariana/.test(r.jurisdiction)), wp = rd(SO, 'wp_current_officers.csv').find((r) => Object.values(r).includes('MP') && Object.values(r).includes('gov'));
  must(t && t.par === par('R') && ros.party === 'I' && Object.values(wp).includes('I') && resGov.get('MP').incumbent_party === 'Independent', 'az Északi-Mariana-szigetek kormányzójának pártja');
  t.par = par('I'); t.ps = 'm'; }
const bornYearDiff = gterms.filter((t) => t.b && t.b2 && t.b !== t.b2).length;
for (const t of gterms) {
  let b = t.b; if (!b && USPS[t.st] === 'DC' && t.e < 0) b = year(resGov.get('DC').born);   // a hivatalban lévő fővárosi polgármester születési éve a kutatási táblából
  t.p = person(t.name, t.st, { q: t.q, b, x: t.x }, 'gov');
}
const gsw = [];   // [sor, nap, párt, pontosság]: pártváltás a hivatali időn belül; a negyedik elem csak hónapra (1) vagy évre (2) pontos napnál áll
gterms.forEach((t, i) => { if (!t.sw) return; const [d, c] = t.sw.split(':'), pi = par(c), [n, prec] = dt(d); must(n > t.s && (t.e < 0 || n < t.e), 'a pártváltás napja a hivatali időn kívül: ' + t.name); if (pi !== t.par) gsw.push(prec ? [i, n, pi, prec] : [i, n, pi]); });
const partyOn = (i, d) => { let p = gterms[i].par; for (const [r, sd, pi] of gsw) if (r === i && sd <= d) p = pi; return p; };
const gcur = USPS.map((_, st) => { const r = gterms.map((t, i) => [t, i]).filter(([t]) => t.st === st && t.s <= D0 && (t.e < 0 || t.e > D0)); must(r.length === 1, `${USPS[st]}: ${r.length} kormányzó 2026-12-31-én`); return r[0][1]; });
for (const i of gcur) notePar(gterms[i].p, partyOn(i, D0));
const split = (rows) => { const c = {}; for (const pi of rows) c[PAR[pi] ?? '?'] = (c[PAR[pi] ?? '?'] ?? 0) + 1; return c; };
const cur50 = split(gcur.filter((_, st) => isState(st)).map((i) => partyOn(i, D0)));
must(cur50.D === 25 && cur50.R === 25 && Object.keys(cur50).length === 2, '2026-12-31: 50 kormányzó, 25 D / 25 R – kapott: ' + JSON.stringify(cur50));

// megválasztott kormányzók: 20 a Wikidata jövőbeli hivatali idejével, 3 terület és a főváros a kutatási táblából
const g26 = new Map(rd(SO, 'governors_2026-12-30.csv').map((r) => [r.st, r])); must(g26.size === 55, 'a 2026-12-30-i kormányzótábla 55 sora');
const DS = { A: 'i', B: 'i', C: 'r' };   // a kutatási tábla dátumjelzése: A/B forrásban szereplő nap (harmadlagos), C szabályból levezetett
const gel = [];
gterms.forEach((t, i) => { if (t.s > D0) gel.push({ st: t.st, p: t.p, par: t.par, s: t.s, ds: 'w', t: i }); });
must(gel.length === 20, 'a Wikidata 20 jövőbeli kormányzói hivatali ideje');
let resDateAgree = 0;
for (const e of gel) {
  const u = USPS[e.st], g = g26.get(u), r = resGov.get(u);
  must(g.governor_elect && same(g.governor_elect, PPL[e.p].n) && par(g.governor_elect_party) === e.par && day(g.governor_elect_start_wikidata) === e.s, `${u}: az NGA győztese és a Wikidata megválasztott kormányzója eltér`);
  must(same(r.winner_2026, PPL[e.p].n), `${u}: a kutatási tábla győztese eltér`);
  if (dt(r.next_term_starts)[0] === e.s) resDateAgree++; else say(`  figyelem: ${u} beiktatási napja a kutatási táblában ${r.next_term_starts}, a Wikidatában más`);
}
for (const [u, g] of g26) {
  if (!g.governor_elect || gel.some((e) => USPS[e.st] === u)) continue;
  const r = resGov.get(u); must(same(r.winner_2026, g.governor_elect) && r.winner_status === 'new governor', `${u}: a kutatási tábla győztese eltér az NGA-étól`);
  const st = stIdx(u), p = person(g.governor_elect, st, {}, 'gov');
  gel.push({ st, p, par: par(g.governor_elect_party), s: day(r.next_term_starts), ds: DS[r.next_term_date_confidence], t: -1 });
}
must(gel.length === 23 && gel.every((e) => e.ds), '23 megválasztott kormányzó');
{ const r = resGov.get('DC'); must(r.winner_status === 'new governor' && r.winner_2026 && !same(r.winner_2026, r.incumbent_dec2026), 'a főváros megválasztott polgármestere');
  const st = stIdx('DC'); gel.push({ st, p: person(r.winner_2026, st, {}, 'gov'), par: parWord(r.winner_party), s: day(r.next_term_starts), ds: DS[r.next_term_date_confidence], t: -1 }); }
gel.sort((a, b) => a.st - b.st);
for (const e of gel) notePar(e.p, e.par);
const after50 = split(USPS.map((_, st) => st).filter(isState).map((st) => { const e = gel.find((x) => x.st === st); return e ? e.par : partyOn(gcur[st], D0); }));
must(after50.D === 30 && after50.R === 20 && Object.keys(after50).length === 2, 'a megválasztott kormányzók beiktatása után 30 D / 20 R – kapott: ' + JSON.stringify(after50));
// újraválasztott kormányzók új ciklusának kezdete (a kutatási táblából; C = szabályból levezetett nap)
const gre = [];
for (const [u, r] of resGov) {
  if (r.winner_status !== 'incumbent re-elected') continue; const st = stIdx(u);
  must(same(r.winner_2026, PPL[gterms[gcur[st]].p].n), `${u}: az újraválasztott kormányzó nem a hivatalban lévő`);
  gre.push({ st, s: dt(r.next_term_starts.slice(0, 10))[0], ds: DS[r.next_term_date_confidence] });
}
must(gre.length === 15 && gre.every((r) => r.s > 0 && r.ds), '15 újraválasztott kormányzó');
// akinek az új ciklusa 2026-12-31-ig már megkezdődött (Hawaii), annál a futó ciklus kezdete (`cts`) mutatja; a táblában csak a jövőbeli kezdetek maradnak
const greAll = gre.length, greDone = gre.filter((r) => r.s <= D0);
for (const r of greDone) must(g26.get(USPS[r.st]).already_inaugurated === '1' || day(g26.get(USPS[r.st]).current_term_start) === r.s, `${USPS[r.st]}: a már megkezdett új ciklus napja eltér az NGA adatától`);
for (let i = gre.length - 1; i >= 0; i--) if (gre[i].s <= D0) gre.splice(i, 1);
gre.sort((a, b) => a.st - b.st);
// a futó ciklus kezdete (NGA; Kentucky, Mississippi és Tennessee napja javítva, README-fixes.md); a fővárosra nincs adat
const gcts = USPS.map((u) => (g26.has(u) ? day(g26.get(u).current_term_start) : -1));
// a futó ciklus nem kezdődhetett a hivatali időnél régebben: annyi évnél korábbi kezdet egy elmaradt újraválasztási sort jelentene
for (const [u, g] of g26) must(D0 - gcts[stIdx(u)] <= +g.term_years * 365.25 + 1, `${u}: a futó ciklus kezdete (${g.current_term_start}) régebbi a ciklus hosszánál`);
{ // egyezményes pártjelölés: Puerto Rico kormányzóinak a helyi pártja áll a táblában (a törvényhozási táblákkal azonosan), országos párt nem
  const bad = gterms.filter((t) => USPS[t.st] === 'PR' && !['PNP', 'PPD'].includes(PAR[t.par])); must(!bad.length && gsw.every(([i]) => USPS[gterms[i].st] !== 'PR'), 'Puerto Rico kormányzóinak helyi pártja: ' + bad.map((t) => t.name));
  must(gterms.filter((t) => t.par === par('O')).every((t) => USPS[t.st] === 'MP'), 'az O jel csak az Északi-Mariana-szigeteken'); }
say(`kormányzók: ${gterms.length} hivatali idő, ${new Set(gterms.map((t) => t.p)).size} személy, 56 hivatalban lévő; 50 tagállam 2026-12-31-én ${cur50.D} D / ${cur50.R} R, a beiktatások után ${after50.D} D / ${after50.R} R; ` +
  `megválasztott: ${gel.length} (ebből főváros 1; dátum: ${gel.filter((e) => e.ds === 'w').length} Wikidata, ${gel.filter((e) => e.ds === 'i').length} Wikipedia-adatlap, ${gel.filter((e) => e.ds === 'r').length} szabály); ` +
  `a Wikidata-napok közül ${resDateAgree} egyezik a kutatási táblával; újraválasztott: ${greAll} (ebből már megkezdett új ciklus ${greDone.length}: ${greDone.map((r) => USPS[r.st]).join(', ')}); születési év NGA–Wikidata eltérés: ${bornYearDiff}`);

// ======================================================================================================================
// 2. Más tagállami tisztségviselők 2026-12-31-én
// ======================================================================================================================
const OFF = [];   // { k, st, p, par, s, sp, sel, act, te, tn, ti, src, ag }
const TITLES = []; const title = (t) => { let i = TITLES.indexOf(t); if (i < 0) { i = TITLES.length; TITLES.push(t); } return i; };
const o26 = new Map(rd(SO, 'officers_2026-12-30.csv').map((r) => [r.office + '|' + r.st, r]));
const LSEL = { 'Separate election': 'e', 'Same ticket': 't', 'Same ticket in the general elections; Separate elections in the primaries': 'p',
  'Same ticket in the general elections; Separately nominated at party conventions': 'n', 'State Senate': 's' };
const SSEL = { Elected: 'e', Appointed: 'a', Legislature: 'l', Ticket: 't', 'Ticket with separate primary': 'p' };
const wpo = rd(SO, 'wp_current_officers.csv').filter((r) => r.office !== 'gov');
must(wpo.length === 161, 'a Wikipedia tisztségviselő-táblái: 49 + 56 + 56 sor');
const lgOf = new Map();
for (const r of wpo.sort((a, b) => 'ltgov ag sos'.indexOf(a.office) - 'ltgov ag sos'.indexOf(b.office) || stIdx(a.st) - stIdx(b.st))) {
  const st = stIdx(r.st), k = { ltgov: 'L', ag: 'A', sos: 'S' }[r.office];
  let name = r.name, act = 0; if (/\s+Acting$|\s*\(acting\)$/i.test(name)) { act = 1; name = name.replace(/\s+Acting$|\s*\(acting\)$/i, ''); }
  name = cleanName(name.replace(/\s*\([^)]*\)\s*$/, ''));
  let pc = r.party; if (/^New Progressive/.test(r.party_raw)) pc = 'PNP';   // összetett címkénél az első (helyi) párt számít
  const [s, sp] = dt(r.start), w = o26.get(r.office + '|' + r.st); must(w && s > 0 && s <= D0, `${r.office} ${r.st}: hiányzó sor vagy jövőbeli kezdet`);
  const ag = w.agree === '1' ? '1' : w.agree === '0' ? '0' : '-';
  let sel, ti, te = 0, tn = '-';
  if (k === 'L') { sel = LSEL[r.extra.replace(/^selection: /, '')]; ti = title('Lieutenant Governor'); }
  if (k === 'A') { sel = /^Appointed$|\(appointed\)/i.test(r.term_end) ? 'a' : /Elected by the Legislature/.test(r.term_end) ? 'l' : /Elected by State Supreme Court/.test(r.term_end) ? 'c' : 'e'; ti = title('Attorney General'); }
  if (k === 'S') { const m = /^title: (.+); type: (.+)$/.exec(r.extra); must(m, 'államtitkári sor: ' + r.extra); sel = SSEL[m[2]]; ti = title(m[1]); }
  must(sel, `${r.office} ${r.st}: ismeretlen kiválasztási mód: ${r.extra} / ${r.term_end}`);
  if (k !== 'S') { te = year((/\d{4}/.exec(r.term_end) ?? [''])[0]); tn = /term limit/i.test(r.term_end) ? 'l' : /retiring/i.test(r.term_end) ? 'r' : /defeated/i.test(r.term_end) ? 'd' : '-'; }
  let p;
  if (k === 'S' && TITLES[ti] === 'Lieutenant Governor') { p = lgOf.get(st); must(p != null && nkey(PPL[p].n) === nkey(name), `${r.st}: az államtitkári feladatot ellátó kormányzóhelyettes eltér`); }
  else p = person(name, st, ag === '1' ? { q: w.wd_qid, b: wdYear(w.wd_born) } : {}, 'off');
  if (k === 'L') lgOf.set(st, p);
  const pi = par(pc); notePar(p, pi);
  OFF.push({ k, st, p, par: pi, s, sp, sel, act, te, tn, ti, src: 'p', ag });
}
// kincstárnok, számvevő: csak a Wikidata; egyetlen, ellentmondásmentes, nyitott végű állítás kell
const wds = rd(SO, 'wd_office_statements.csv');
const WD_SKIP = { 'treasurer|NC': 'Q5210439' };   // az építő tudomása szerint elavult állítás (a tisztséget 2025 januárja óta más tölti be); a gyorsítótárból nem ellenőrizhető → a tisztség „nincs dokumentált adat”
const wdRejected = [];
{
  const groups = new Map();
  for (const r of wds) if (r.kind === 'treasurer' || r.kind === 'auditor') { const g = r.kind + '|' + r.st + '|' + r.pos; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); }
  const tableStart = new Map(OFF.map((o) => [USPS[o.st] + '|' + nkey(PPL[o.p].n), o.s]));
  const rows = [];
  for (const [g, list] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [kind, u] = g.split('|');
    const open = list.filter((r) => !r.e && r.s >= '1995' && r.s <= '2026-12-31' && +r.sprec >= 10).sort((a, b) => (a.s < b.s ? 1 : -1));
    if (!open.length) continue;
    const c = open[0], why = [];
    if (open[1] && open[1].s === c.s) why.push('két azonos kezdetű nyitott állítás');
    if (list.some((r) => r !== c && r.p === c.p && r.e && r.e >= c.s)) why.push('ugyanennek a személynek lezárt állítása is van erre az időre');
    if (wds.some((r) => r.p === c.p && r.kind !== kind && !r.e && r.s > c.s && r.s <= '2026-12-31')) why.push('a személynek későbbi, nyitott állítása van más tisztségre');
    if ((tableStart.get(u + '|' + nkey(c.pLabel)) ?? -1) > day(c.s.length === 10 ? c.s : c.s + '-01')) why.push('a Wikipedia-tábla szerint azóta más tisztséget tölt be');
    if (wds.some((r) => r.p === c.p && r.kind === kind && r.st !== u)) why.push('ugyanez a személy más tagállam azonos tisztségénél is szerepel');
    if (WD_SKIP[kind + '|' + u] === c.p) why.push('ismerten elavult állítás (kézi kizárás)');
    if (why.length) { wdRejected.push(`${u} ${c.posLabel}: ${c.pLabel} (${c.s}) – ${why.join('; ')}`); continue; }
    rows.push({ kind, u, c });
  }
  for (const { kind, u, c } of rows.sort((a, b) => (a.kind < b.kind ? 1 : a.kind > b.kind ? -1 : stIdx(a.u) - stIdx(b.u)))) {
    const st = stIdx(u), [s, sp] = dt(c.s.length === 10 && +c.sprec === 10 ? c.s.slice(0, 7) : c.s);
    const p = person(c.pLabel, st, { q: c.p, b: year(c.born), x: SEX[c.sex] ?? 3 }, 'off');
    OFF.push({ k: kind === 'treasurer' ? 'T' : 'U', st, p, par: -1, s, sp, sel: '?', act: 0, te: 0, tn: '-', ti: title(c.posLabel[0].toUpperCase() + c.posLabel.slice(1)), src: 'w', ag: '-' });
  }
}
const offCount = (k) => OFF.filter((o) => o.k === k).length;
must(offCount('L') === 49 && offCount('A') === 56 && offCount('S') === 56, 'kormányzóhelyettes 49, főügyész 56, államtitkár 56');
say(`tisztségviselők: kormányzóhelyettes ${offCount('L')}, főügyész ${offCount('A')}, államtitkár ${offCount('S')} (Wikipedia-táblák; Wikidata egyezik: ${OFF.filter((o) => o.ag === '1').length}, eltér: ${OFF.filter((o) => o.ag === '0').length}), ` +
  `kincstárnok ${offCount('T')}, számvevő ${offCount('U')} (csak Wikidata); elvetett Wikidata-állítás: ${wdRejected.length}`);
for (const w of wdRejected) say('  elvetve: ' + w);

// megválasztott vagy kijelölt utódok (2027. januári hivatalba lépés): Wikidata jövőbeli állításai és a kutatási fájl kormányzóhelyettes-listája
const INC = [];   // { k, st, p, s, ds, src }
{
  const govStart = new Map([...gel.map((e) => [e.st, e.s]), ...gre.map((e) => [e.st, e.s])]);
  const fut = wds.filter((r) => ['ltgov', 'ag', 'sos', 'treasurer', 'auditor'].includes(r.kind) && !r.e && r.s > '2026-12-31');
  const KK = { ltgov: 'L', ag: 'A', sos: 'S', treasurer: 'T', auditor: 'U' };
  const seen = new Map();
  for (const [u, r] of resGov) {
    const m = /^(.+) \(elect\)$/.exec(r.lt_governor_elect_or_current); if (!m) continue;
    const st = stIdx(u), w = fut.find((f) => f.kind === 'ltgov' && f.st === u);
    must(!w || same(w.pLabel, m[1]), `${u}: a megválasztott kormányzóhelyettes neve a két forrásban eltér`);
    const exact = w && +w.sprec === 11;
    must(exact || govStart.has(st), `${u}: nincs beiktatási nap a kormányzóhelyetteshez`);
    const p = person(w ? w.pLabel : m[1], st, w ? { q: w.p, b: year(w.born), x: SEX[w.sex] ?? 3 } : {}, 'inc');
    INC.push({ k: 'L', st, p, s: exact ? day(w.s) : govStart.get(st), ds: exact ? 'w' : 'r', src: w ? 'b' : 'i' }); seen.set('ltgov|' + u, 1);
  }
  for (const w of fut) {
    if (seen.has(w.kind + '|' + w.st)) continue; const st = stIdx(w.st), exact = +w.sprec === 11;
    must(exact || (w.kind === 'ltgov' && govStart.has(st)), `${w.st} ${w.kind}: a jövőbeli állítás napja nem pontos`);
    const p = person(w.pLabel, st, { q: w.p, b: year(w.born), x: SEX[w.sex] ?? 3 }, 'inc');
    INC.push({ k: KK[w.kind], st, p, s: exact ? day(w.s) : govStart.get(st), ds: exact ? 'w' : 'r', src: 'w' });
  }
  INC.sort((a, b) => 'LASTU'.indexOf(a.k) - 'LASTU'.indexOf(b.k) || a.st - b.st);
}
say(`megválasztott utódok (nem kormányzó): ${INC.length} (kormányzóhelyettes ${INC.filter((r) => r.k === 'L').length}; nap: ${INC.filter((r) => r.ds === 'w').length} Wikidata, ${INC.filter((r) => r.ds === 'r').length} a kormányzói beiktatás napja szabályként)`);

// ======================================================================================================================
// 3. Törvényhozások: kamarák, körzetek, helyek
// ======================================================================================================================
const nameOf = { U: new Map(rd(CG, 'sldu.csv').map((r) => [r.geoid, r.name])), L: new Map(rd(CG, 'sldl.csv').map((r) => [r.geoid, r.name])) };
const LAYER = { U: SP.sldu, L: SP.sldl };
must(SP.sldu.length === 1958 && SP.sldl.length === 4873 && SP.sldu.every((g) => nameOf.U.has(g)) && SP.sldl.every((g) => nameOf.L.has(g)), 'körzetsorrend: 1958 felsőházi és 4873 alsóházi körzet névvel');
const ORD = { first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifth: '5th', sixth: '6th', seventh: '7th', eighth: '8th', ninth: '9th', tenth: '10th' };
/** Körzetnév kulcsa a névegyeztetéshez (Massachusetts, Vermont, New Hampshire): előtag, utótag, írásjel és „and” nélkül, a számok vezető nulla nélkül. */
const dkey = (s) => fold(s).replace(/&/g, ' and ').replace(/^state (house|senate) district /, '').replace(/ (state house|senatorial) district$/, '').replace(/ district$/, '')
  .split(/[^a-z0-9]+/).filter((w) => w && w !== 'and').map((w) => ORD[w] ?? (/^\d+$/.test(w) ? String(+w) : w)).join('');
const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true });

const osc = rd(SO, 'os_chambers.csv'), osd = rd(SO, 'os_districts.csv'), legs = rd(SO, 'legislators_current.csv'), comp = rd(SO, 'chamber_composition.csv');
must(osc.length === 102 && osd.length === 6913 && legs.length === 7445 && comp.length === 102, 'Open States: 102 kamara, 6913 körzet, 7445 képviselő');
const VIN = { 'post-election (new members seated)': 'p', 'post-election (near)': 'q', 'pre-election (outgoing members)': 'o', 'no change between tables': 's', unclear: 'u', 'n/a (coalition or nonpartisan figures)': 'x' };
const resLeg = new Map(rd(RES, 'facts-states-2026.legislatures.csv').map((r) => [r.abbr + '|' + r.house, r]));
const wpLeg = new Map(rd(SO, 'wp_legislature_composition.csv').map((r) => [r.st + '|' + r.chamber, r]));
const terr = rd(SO, 'wp_territorial_legislatures.csv');
// a 2026 novemberében soros helyek száma kamaránként (Wikipedia, a 2026-os törvényhozási választások táblája)
const upTab = new Map(rd(SO, 'seats_up_2026.csv').map((r) => [r.st + '|' + r.chamber, r])); must(upTab.size === 99, 'a soros helyek táblája 99 sor');
must(resLeg.size === 99 && wpLeg.size === 99 && terr.length === 9, 'összetételi táblák: 99 + 99 + 9 sor');
const ctyName = new Map(rd(CG, 'counties.csv').map((r) => [r.statefp + '|' + fold(r.name), r.geoid]));

const CH = [];     // kamarák
const SEATP = [], SEATPAR = [];   // helyek: személy, pártkarakter
const XD = [];     // a körzetsorrendben nem szereplő körzetek (lebegő, országos listás, elnöki, törzsi)
const MAG = { U: new Array(SP.sldu.length).fill(0), L: new Array(SP.sldl.length).fill(0) };
const cw = { exact: 0, rule: 0, none: 0, exactD: 0, ruleD: 0, noneD: 0, byRule: {} };
const legKeys = new Set();
const TITLE_M = []; const mtitle = (t) => { let i = TITLE_M.indexOf(t); if (i < 0) { i = TITLE_M.length; TITLE_M.push(t); } return i; };
const order = (c) => (c === 'lower' ? 1 : 0);

/** A 2027-re megválasztott összetétel szövegének felbontása: [[párt, helyek]…], üres helyek. */
function otherParts(s) {
  const out = []; let vac = 0;
  for (const part of s.split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\d+) (ind|vac|green|Prog)\.?$/.exec(part); must(m, 'ismeretlen összetételi tag: ' + part);
    if (m[2] === 'vac') vac += +m[1]; else out.push([par({ ind: 'I', green: 'G', Prog: 'PRG' }[m[2]]), +m[1]]);
  }
  return [out, vac];
}

for (const st of USPS.map((_, i) => i)) {
  const u = USPS[st], fips = FIPS[st];
  const chambers = osc.filter((c) => c.st === u).sort((a, b) => order(a.chamber) - order(b.chamber));
  for (const c of chambers) {
    const k = c.chamber === 'lower' ? 'L' : 'U', layer = LAYER[k], nm = nameOf[k];
    const idx = []; layer.forEach((g, i) => { if (g.slice(0, 2) === fips) idx.push(i); });
    must(idx.length > 0 && idx[idx.length - 1] - idx[0] === idx.length - 1, `${u} ${c.chamber}: a körzetek nem összefüggő sorban állnak a közös sorrendben`);
    const byCode = new Map(idx.map((i) => [layer[i].slice(2), i])), byName = new Map();
    for (const i of idx) { const kk = dkey(nm.get(layer[i])); must(!byName.has(kk), `${u}: kétértelmű TIGER körzetnév: ${nm.get(layer[i])}`); byName.set(kk, i); }
    const dists = osd.filter((d) => d.st === u && d.chamber === c.chamber);
    const members = new Map();
    for (const m of legs) if (m.st === u && m.chamber === c.chamber) { if (!members.has(m.district)) members.set(m.district, []); members.get(m.district).push(m); }
    for (const d of members.keys()) must(dists.some((x) => x.district === d), `${u} ${c.chamber}: ismeretlen körzetcímke a névsorban: ${d}`);
    const hit = new Map(), extra = [];
    for (const d of dists) {
      const lab = d.district, n = +d.num_seats; let i = -1, how = '', seat = '', m;
      if (d.voting !== '1') { extra.push({ lab, n, kind: 't' }); continue; }
      if (/^\d+$/.test(lab)) { i = byCode.get(lab.padStart(3, '0')) ?? -1; how = 'x'; }
      else if ((m = /^(\d+)([A-Z])$/.exec(lab))) {
        i = byCode.get(m[1].padStart(2, '0') + m[2]) ?? -1; how = 'x';
        if (i < 0 && n === 1 && byCode.has(m[1].padStart(3, '0'))) { i = byCode.get(m[1].padStart(3, '0')); how = 's'; seat = m[2]; }   // Idaho: az A és a B a körzet két helye
      } else if (/^[A-Z]$/.test(lab)) { i = byCode.get('00' + lab) ?? -1; how = 'x'; }
      else { const kk = dkey(lab); if (byName.has(kk)) { i = byName.get(kk); how = nm.get(layer[i]) === lab ? 'x' : 'n'; } }
      if (i < 0) { extra.push({ lab, n, kind: lab === 'At-Large' ? 'a' : lab === 'Chairman' ? 'c' : u === 'NH' && k === 'L' && /^[A-Z][a-z]+ \d+$/.test(lab) ? 'f' : '' }); continue; }
      // a kód szerinti megfeleltetést a TIGER körzetnév is igazolja: a név utolsó tagja a körzet száma vagy betűjele
      if (how !== 'n') { const last = nm.get(layer[i]).split(' ').pop().replace(/^0+(?=.)/, ''), want = how === 's' ? m[1] : lab.replace(/^Ward /, ''); must(last.toUpperCase() === want.toUpperCase(), `${u} ${c.chamber}: a ${lab} címke és a TIGER név (${nm.get(layer[i])}) nem ugyanaz a körzet`); }
      if (!hit.has(i)) hit.set(i, []); hit.get(i).push({ lab, n, how, seat });
    }
    for (const x of extra) must(x.kind, `${u} ${c.chamber}: nem azonosítható körzetcímke: ${x.lab}`);
    for (const i of idx) must(hit.has(i), `${u} ${c.chamber}: a ${layer[i]} körzethez nincs Open States körzet`);
    const s0 = SEATP.length, x0 = XD.length, cnt = {}; let vac = 0, nv = 0, mem = 0;
    const seatOf = (m, voting) => {
      const pc = m.party; must(pc, `${u}: párt nélküli képviselő: ${m.name}`);
      const key = u + '|' + nkey(m.name); must(!legKeys.has(key), `${u}: azonos nevű képviselők: ${m.name}`); legKeys.add(key);
      const p = person(m.name, st, { b: year(m.birth_date), x: SEX[m.gender] }, 'leg'); const pi = par(pc); notePar(p, pi);
      SEATP.push(p); SEATPAR.push(PCH[pi]); if (voting) { cnt[pc] = (cnt[pc] ?? 0) + 1; mem++; }
    };
    const fill = (lab, n, voting) => {
      const ms = (members.get(lab) ?? []).slice().sort((a, b) => (fold(a.family || a.name) < fold(b.family || b.name) ? -1 : fold(a.family || a.name) > fold(b.family || b.name) ? 1 : a.name < b.name ? -1 : 1));
      must(ms.length <= n, `${u} ${c.chamber} ${lab}: több tag, mint hely`);
      for (const m of ms) seatOf(m, voting);
      for (let j = ms.length; j < n; j++) { SEATP.push(-1); SEATPAR.push('-'); if (voting) vac++; }
    };
    for (const i of idx) {
      const ds = hit.get(i).sort((a, b) => (a.seat < b.seat ? -1 : a.seat > b.seat ? 1 : natural(a.lab, b.lab)));
      must(ds.length === 1 || ds.every((d) => d.how === 's'), `${u} ${c.chamber}: több Open States körzet egy TIGER körzetre: ${ds.map((d) => d.lab)}`);
      for (const d of ds) {
        MAG[k][i] += d.n; fill(d.lab, d.n, true);
        const kind = d.how === 'x' ? 'exact' : 'rule'; cw[kind] += d.n; cw[kind + 'D']++;
        if (d.how !== 'x') cw.byRule[u + ' ' + c.chamber + (d.how === 's' ? ' (A/B hely)' : ' (név)')] = (cw.byRule[u + ' ' + c.chamber + (d.how === 's' ? ' (A/B hely)' : ' (név)')] ?? 0) + d.n;
      }
    }
    const KO = 'fcat';
    for (const x of extra.sort((a, b) => KO.indexOf(a.kind) - KO.indexOf(b.kind) || natural(a.lab, b.lab))) {
      let cty = -1;
      if (x.kind === 'f') { const g = ctyName.get(fips + '|' + fold(x.lab.replace(/ \d+$/, ''))); must(g && ctyIdx.has(g), `${u}: a lebegő körzet megyéje nem található: ${x.lab}`); cty = ctyIdx.get(g); }
      XD.push({ ch: CH.length, k: x.kind, lab: x.lab, n: x.n, cty });
      fill(x.lab, x.n, x.kind !== 't');
      if (x.kind === 't') nv += x.n; else { cw.none += x.n; cw.noneD++; }
    }
    const ns = SEATP.length - s0, n = ns - nv;
    const cc = comp.find((r) => r.st === u && r.chamber === c.chamber); must(cc, `${u} ${c.chamber}: nincs összetételi sor`);
    const oth = mem - (cnt.D ?? 0) - (cnt.R ?? 0);
    must(n === +cc.seats && n === +c.voting_seats && mem === +cc.members && vac === +cc.vacant && (cnt.D ?? 0) === +cc.D && (cnt.R ?? 0) === +cc.R && oth === +cc.other && nv === +(cc.nonvoting_members || 0),
      `${u} ${c.chamber}: a helyek pártmegoszlása eltér az összetételi táblától (${n}/${mem}/${vac}/${cnt.D}/${cnt.R}/${oth}/${nv} ↔ ${cc.seats}/${cc.members}/${cc.vacant}/${cc.D}/${cc.R}/${cc.other}/${cc.nonvoting_members})`);
    must(VIN[cc.vintage], 'ismeretlen évjáratjelzés: ' + cc.vintage);
    // a 2027-re megválasztott összetétel
    let e27 = null, e27v = 0, e27s = '-', up = '-', nu = -1, alt = null, coal = null;
    if (isState(st)) {
      const r = resLeg.get(u + '|' + c.chamber), w = wpLeg.get(u + '|' + c.chamber); must(r && w && +r.seats === n && +w.seats === n, `${u} ${c.chamber}: a megválasztott összetétel sora hiányzik vagy a létszám eltér`);
      const [o, v] = otherParts(r.other_2027.replace(/ind\b/g, 'ind').replace(/Prog\b/g, 'Prog')); e27 = [[0, +r.dem_2027], [1, +r.rep_2027], ...o].filter((x) => x[1] > 0); e27v = v;
      must(e27.reduce((a, x) => a + x[1], 0) + v === n, `${u} ${c.chamber}: a megválasztott összetétel nem adja ki a létszámot`);
      const lead = w.lead === 'DFL' ? 'D' : w.lead;
      if (lead === 'D' || lead === 'R') must((lead === 'D' ? +w.n1 : +w.n2) === +r.dem_2027 && (lead === 'D' ? +w.n2 : +w.n1) === +r.rep_2027, `${u} ${c.chamber}: a két összetételi tábla eltér`);
      else if (u === 'AK') coal = [+w.n1, +w.n2]; else must(u === 'VT' && +w.n1 === +r.dem_2027 && +w.n2 === +r.rep_2027, `${u} ${c.chamber}: váratlan koalíciós sor`);
      e27s = u === 'NE' ? 'a' : 'd';
      const m = /gives D (\d+) \/ R (\d+)/.exec(r.note); if (m) { alt = [+m[1], +m[2]]; e27s = 'c'; }
      up = r.regular_election_nov2026 === 'yes' ? 'y' : r.regular_election_nov2026 === 'no' ? 'n' : 'h'; must(up !== 'h' || u === 'NE', `${u}: váratlan választási jelzés`);
      const q = upTab.get(u + '|' + c.chamber); must(q && +q.total === n, `${u} ${c.chamber}: a soros helyek sora hiányzik vagy a létszám eltér`); nu = +q.up;
      must((nu > 0) === (up !== 'n') && nu <= n, `${u} ${c.chamber}: a soros helyek száma (${nu}) ellentmond a választási jelzésnek`); if (nu > 0 && nu < n) up = 'h';
    } else {
      const t = terr.find((x) => x.st === u && x.chamber === c.chamber); must(t && +t.seats === n, `${u} ${c.chamber}: a területi összetételi sor hiányzik`);
      [e27, e27v] = terrComp(t.composition); e27s = 't'; must(e27.reduce((a, x) => a + x[1], 0) + e27v === n, `${u} ${c.chamber}: a területi összetétel nem adja ki a létszámot`);
    }
    CH.push({ st, k, uni: c.unicameral === '1' || c.chamber === 'unicameral' ? 1 : 0, n, nv, d0: idx[0], nd: idx.length, s0, ns, x0, nx: XD.length - x0, vin: VIN[cc.vintage], e27, e27v, e27s, up, nu, alt, coal, nm: c.name, ti: mtitle(c.title), os: c.chamber, cnt, vac });
  }
  // területi törvényhozások névsor nélkül (Amerikai Szamoa, Guam, Északi-Mariana-szigetek, Virgin-szigetek)
  if (!chambers.length) {
    const ts = terr.filter((t) => t.st === u).sort((a, b) => order(a.chamber) - order(b.chamber)); must(ts.length > 0, `${u}: nincs törvényhozási sor`);
    for (const t of ts) { const [e27, e27v] = terrComp(t.composition); must(e27.reduce((a, x) => a + x[1], 0) + e27v === +t.seats, `${u}: a területi összetétel nem adja ki a létszámot`);
      CH.push({ st, k: t.chamber === 'lower' ? 'L' : 'U', uni: t.chamber === 'unicameral' ? 1 : 0, n: +t.seats, nv: 0, d0: -1, nd: 0, s0: SEATP.length, ns: 0, x0: XD.length, nx: 0, vin: '-', e27, e27v, e27s: 't', up: '-', nu: -1, alt: null, coal: null, nm: t.wp_name, ti: -1, os: t.chamber, cnt: {}, vac: 0 }); }
  }
}
{ // A névsor évjáratának pontosítása ott, ahol az előkészítő lépés nem döntött, vagy a pártonkénti összeg mást mutat. Távolság: |D eltérés| + |R eltérés|
  // a kutatási tábla választás előtti (dem_before, rep_before) és utáni (dem_2027, rep_2027) számaihoz képest.
  const before = JSON.stringify(CH.map((c) => c.vin)), fix = [];
  for (const c of CH) { if (!isState(c.st) || c.up === 'n' || USPS[c.st] === 'NE' || !c.ns) continue;
    const r = resLeg.get(USPS[c.st] + '|' + c.os), num = (k) => { must(/^\d+$/.test(r[k]), `${USPS[c.st]} ${c.os}: hiányzó összetételi szám: ${k}`); return +r[k]; };
    const dist = (a, b) => Math.abs((c.cnt.D ?? 0) - num(a)) + Math.abs((c.cnt.R ?? 0) - num(b)), dPre = dist('dem_before', 'rep_before'), dPost = dist('dem_2027', 'rep_2027'); c.gap = Math.abs(dPre - dPost);
    const v = 'uxs'.includes(c.vin) ? (dPre < dPost ? 'o' : dPost < dPre ? (dPost === 0 ? 'p' : 'q') : c.vin === 's' ? 's' : 'u') : c.vin === 'o' && dPost < dPre ? 'q' : 'pq'.includes(c.vin) && dPre < dPost ? 'o' : c.vin;
    if (v !== c.vin) { fix.push(`${USPS[c.st]} ${c.os}: ${c.vin} → ${v} (választás előtti eltérés ${dPre}, utáni ${dPost})`); c.vin = v; } }
  // A névsor forrása (Open States) tagállamonként frissül: ahol mindkét kamara összege egyértelmű (a két távolság legalább 5 hellyel különbözik), ott a két
  // évjárat mindig azonos (ezt ellenőrizzük). Ezért: ha a két összetétel azonos (s), a kamara az egyértelmű másik kamara évjáratát kapja (q: a
  // megválasztottak, nem saját összegből igazolva); ha a kamara saját összege csak néhány hellyel dönt, és az egyértelmű másik kamarának ellentmond, u.
  const clear = (c) => c && c.gap >= 5, pair = (c) => CH.find((x) => x.st === c.st && x !== c && clear(x)), grp = (v) => (v === 'o' ? 'o' : 'q');
  const both = CH.filter((c) => clear(c) && pair(c)); must(both.length >= 28 && both.every((c) => grp(c.vin) === grp(pair(c).vin)), 'ahol mindkét kamara összege egyértelmű, a két évjárat azonos: ' + both.length);
  for (const c of CH.filter((x) => x.gap < 5 && pair(x))) { const g = grp(pair(c).vin), v = c.vin === 's' ? g : grp(c.vin) === g ? c.vin : 'u';
    if (v !== c.vin) { fix.push(`${USPS[c.st]} ${c.os}: ${c.vin} → ${v} (a másik kamara alapján)`); c.vin = v; } }
  must(before !== JSON.stringify(CH.map((c) => c.vin)), 'az évjárat pontosítása'); say(`  a névsor évjáratának pontosítása (${fix.length}): ` + fix.join('; '));
}
/** Területi összetétel: „D 11–0, 2 ind.”, „R 8–7”, „Coal. R 5–1, 14 ind.”, „36 PNP, 13 PPD, 3 PIP, 1 PD”, „NP 21”. */
function terrComp(s) {
  const out = []; let m;
  for (const part of s.split(',').map((x) => x.trim())) {
    if ((m = /^(?:Coal\. )?([DR]) (\d+)–(\d+)$/.exec(part))) { out.push([par(m[1]), +m[2]], [par(m[1] === 'D' ? 'R' : 'D'), +m[3]]); }
    else if ((m = /^NP (\d+)$/.exec(part))) out.push([par('NP'), +m[1]]);
    else if ((m = /^(\d+) (PNP|PPD|PIP|PD)$/.exec(part))) out.push([par(m[2]), +m[1]]);
    else if ((m = /^(\d+) ind\.$/.exec(part))) out.push([par('I'), +m[1]]);
    else must(false, 'ismeretlen területi összetétel: ' + s);
  }
  return [out.filter((x) => x[1] > 0), 0];
}
// hivatalos összegek
const stCh = CH.filter((c) => isState(c.st));
{ // a részben megújuló kamarák: a 2026-ban soros helyek száma ↔ a Book of the States 2021 6.2 táblájának 2022-es oszlopa (négyéves ciklus: ugyanaz az osztály); eltérés legfeljebb egy hely (átosztás)
  const G = JSON.parse(fs.readFileSync(path.join(STAGE, 'state-rules-government/state_rules.json'), 'utf8')).states, part = stCh.filter((c) => c.up === 'h'), odd = [];
  for (const c of part) { const m = /2022:(\d+)/.exec(G[USPS[c.st]][`leg.${c.k === 'L' ? 'lower' : 'upper'}.election_pattern`]?.note ?? ''); must(m, USPS[c.st] + ': nincs osztálylétszám a könyvben'); const d = c.nu - +m[1]; must(Math.abs(d) <= 1, `${USPS[c.st]} ${c.k}: soros helyek ${c.nu}, a könyv osztálya ${m[1]}`); if (d) odd.push(`${USPS[c.st]} ${c.nu} (könyv: ${m[1]})`); }
  must(part.length === 28 && part.filter((c) => c.k === 'L').map((c) => USPS[c.st]).join() === 'ND', 'részben megújuló kamarák: 27 felsőház és Észak-Dakota alsóháza – kapott: ' + part.length);
  say(`részben megújuló kamarák 2026-ban (${part.length}): ` + part.map((c) => `${USPS[c.st]} ${c.k} ${c.nu}/${c.n}`).join(', ') + '; egy hellyel eltér a könyv osztálylétszámától: ' + odd.join(', '));
}
const seatsU = stCh.filter((c) => c.k === 'U').reduce((a, c) => a + c.n, 0), seatsL = stCh.filter((c) => c.k === 'L').reduce((a, c) => a + c.n, 0);
must(stCh.length === 99 && seatsU === 1973 && seatsL === 5413 && seatsU + seatsL === 7386, `99 kamara, 1973 + 5413 = 7386 szavazati jogú hely – kapott: ${stCh.length}, ${seatsU} + ${seatsL}`);
must(CH.find((c) => USPS[c.st] === 'NE').n === 49 && CH.filter((c) => USPS[c.st] === 'NE').length === 1, 'Nebraska egykamarás, 49 hely');
must(MAG.U.every((m) => m >= 1) && MAG.L.every((m) => m >= 1), 'minden TIGER körzetnek van helye');
must(MAG.U.reduce((a, b) => a + b, 0) + MAG.L.reduce((a, b) => a + b, 0) + cw.none + CH.reduce((a, c) => a + c.nv, 0) === SEATP.length, 'minden hely körzethez rendelve vagy felsorolva');
must(cw.exact + cw.rule + cw.none === 7386 + 13 + 81 && SEATP.length === 7386 + 13 + 81 + 4, 'helyek: 7386 tagállami + 13 fővárosi + 81 Puerto Ricó-i + 4 szavazati jog nélküli');
const e27tot = stCh.reduce((a, c) => { for (const [pi, n] of c.e27) a[PAR[pi]] = (a[PAR[pi]] ?? 0) + n; a.vac += c.e27v; return a; }, { vac: 0 });
must(Object.values(e27tot).reduce((a, b) => a + b, 0) === 7386, 'a megválasztott összetételek összege 7386');
const curTot = stCh.reduce((a, c) => { for (const [k, n] of Object.entries(c.cnt)) a[k] = (a[k] ?? 0) + n; a.vac += c.vac; return a; }, { vac: 0 });
say(`törvényhozások: ${CH.length} kamara (99 tagállami, a főváros, Puerto Rico 2, névsor nélküli területi ${CH.filter((c) => !c.ns).length}); szavazati jogú tagállami helyek ${seatsU} + ${seatsL} = ${seatsU + seatsL}; helysorok ${SEATP.length}`);
say(`  a névsor megoszlása (99 kamara, vegyes évjárat): ${JSON.stringify(curTot)}; évjárat: ${JSON.stringify(stCh.reduce((a, c) => { a[c.vin] = (a[c.vin] ?? 0) + 1; return a; }, {}))}`);
say(`  megválasztott összetétel 2027-re (harmadlagos): ${JSON.stringify(e27tot)}; eltérő második forrás: ${CH.filter((c) => c.alt).map((c) => USPS[c.st] + ' ' + c.os + ' ' + c.alt.join('–')).join(', ')}`);
say(`  körzet-megfeleltetés (helyek): pontos ${cw.exact} (${cw.exactD} körzetcímke), szabály szerint ${cw.rule} (${cw.ruleD} címke: ${Object.entries(cw.byRule).map(([k, v]) => k + ' ' + v).join(', ')}), ` +
  `TIGER körzet nélkül ${cw.none} (${cw.noneD} címke: ${['f', 'c', 'a'].map((k) => ({ f: 'New Hampshire lebegő körzetei', c: 'fővárosi tanácselnök', a: 'listás (At-Large)' }[k] + ' ' + XD.filter((x) => x.k === k).reduce((a, x) => a + x.n, 0))).join(', ')}), szavazati jog nélküli törzsi hely ${CH.reduce((a, c) => a + c.nv, 0)}`);

// kamarai vezetők: Wikidata nyitott végű állításai, ha a személy a kamara tagja és az állítás nem mond ellent a névsornak
const LEAD = [];   // { ch, r, p, s, sp, pre, m }
const leadDropped = [];
const LEAD_SKIP = { 'OH|speaker': 'Q105274279' };   // az építő tudomása szerint elavult állítás (2025 januárja óta más a házelnök); a gyorsítótárból nem ellenőrizhető
{
  const groups = new Map();
  for (const r of wds) {
    const role = r.kind === 'speaker' && /^speaker of /i.test(r.posLabel) ? 'S' : r.kind === 'senpres' && /^president of /i.test(r.posLabel) ? 'P' : r.kind === 'senprotem' && /pro tempore/i.test(r.posLabel) ? 'T' : '';
    if (!role || r.e || r.s < '2000' || +r.sprec < 10) continue;
    const g = r.st + '|' + role + '|' + r.pos; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r);
  }
  for (const [g, list] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [u, role] = g.split('|'), st = stIdx(u);
    const ci = CH.findIndex((c) => c.st === st && c.ns > 0 && (role === 'S' ? (c.k === 'L' || c.uni) : c.k === 'U'));
    if (ci < 0) { leadDropped.push(`${u} ${list[0].posLabel}: nincs ilyen kamara a névsorban`); continue; }
    const c = CH[ci], seats = []; for (let i = c.s0; i < c.s0 + c.ns; i++) if (SEATP[i] >= 0) seats.push(i);
    const big = Object.entries(c.cnt).sort((a, b) => b[1] - a[1])[0][0];
    const cur = list.filter((r) => r.s <= '2026-12-31').sort((a, b) => (a.s < b.s ? 1 : -1)), fut = list.filter((r) => r.s > '2026-12-31');
    const pick = []; if (cur.length && !(cur[1] && cur[1].s === cur[0].s)) pick.push(cur[0]); for (const f of fut) pick.push(f);
    for (const r of pick) {
      const future = r.s > '2026-12-31', label = `${u} ${r.posLabel}: ${r.pLabel} (${r.s})`;
      if (LEAD_SKIP[u + '|' + r.kind] === r.p) { leadDropped.push(label + ' – ismerten elavult állítás (kézi kizárás)'); continue; }
      const key = nkey(r.pLabel), tk = key.split(' '); let m = 'e';
      let hit = seats.filter((i) => nkey(PPL[SEATP[i]].n) === key);
      if (!hit.length) { m = 'r'; hit = seats.filter((i) => { const t = nkey(PPL[SEATP[i]].n).split(' '); return t[t.length - 1] === tk[tk.length - 1] && t.slice(0, -1).some((a) => tk.slice(0, -1).some((b) => a.length >= 3 && b.length >= 3 && a.slice(0, 3) === b.slice(0, 3))); }); }
      if (hit.length !== 1) { leadDropped.push(label + ' – nem tagja a névsor szerinti kamarának'); continue; }
      // „post”: a névsor már a 2026 novemberében megválasztott tagoké (csak ahol volt rendes választás)
      const p = SEATP[hit[0]], post = (c.vin === 'p' || c.vin === 'q') && c.up !== 'n', before = day(r.s.length === 10 && +r.sprec === 11 ? r.s : r.s.slice(0, 7) + '-01') < ELECTION;
      if (!future && post && before && PAR[PCH.indexOf(SEATPAR[hit[0]])] !== big) { leadDropped.push(label + ' – a már megválasztott tagság többsége más párté, az állítás a választás előtti'); continue; }
      const P = PPL[p], q = +r.p.slice(1);
      if (!P.q && !byQ.has(q)) { P.q = q; byQ.set(q, p); } else must(P.q === q, `${label}: a tag Wikidata-azonosítója eltér`);
      if (!P.b && wdYear(r.born)) P.b = wdYear(r.born); if (P.x === 3 && SEX[r.sex] != null) P.x = SEX[r.sex];
      P.k = Math.max(P.k, m === 'r' ? 3 : 2); P.tags.add('lead');
      const [s, sp] = dt(+r.sprec === 11 ? r.s : r.s.slice(0, 7));
      // a névsor évjárata nem dönthető el: volt választás, de a névsor összegei nem mutatják meg, hogy a leköszönő vagy a megválasztott tagoké
      const undecided = c.up !== 'n' && (c.vin === 'u' || c.vin === 'x' || c.vin === 's');
      LEAD.push({ ch: ci, r: role, p, s, sp, pre: future || !before ? '0' : undecided ? '?' : post ? '1' : '0', m });
    }
  }
  LEAD.sort((a, b) => a.ch - b.ch || 'SPT'.indexOf(a.r) - 'SPT'.indexOf(b.r) || a.s - b.s);
}
say(`kamarai vezetők (Wikidata, a kamara tagjaként azonosítva): ${LEAD.length} (házelnök ${LEAD.filter((l) => l.r === 'S').length}, szenátusi elnök ${LEAD.filter((l) => l.r === 'P').length}, ideiglenes elnök ${LEAD.filter((l) => l.r === 'T').length}; ` +
  `jövőbeli kezdet ${LEAD.filter((l) => l.s > D0).length}; a megválasztott tagság előtti állítás ${LEAD.filter((l) => l.pre === '1').length}; szabállyal egyeztetett név ${LEAD.filter((l) => l.m === 'r').length}); elvetve ${leadDropped.length}`);
for (const w of leadDropped) say('  elvetve: ' + w);

// ======================================================================================================================
// 4. Tagállami legfelsőbb bíróságok
// ======================================================================================================================
const CT = [];   // { st, nm, n, bd: [D,R,I,vac] | null, cj, cjy, cja, sel, ty, ra }
{
  const CSEL = [[/^Missouri Plan$/, 'M'], [/^Non-partisan election$/, 'N'], [/^Partisan election$/, 'P'], [/^Semipartisan election$/, 'S'], [/^Appointment by governor$/, 'G'],
    [/^Appointment by governor with the advice and consent of the senate$/, 'g'], [/^Appointment by governor with the advice and consent of the General Assembly$/, 'a'],
    [/^Appointment by governor with the advice and consent of the Commission on Judicial Appointments$/, 'c'], [/^Appointment by governor with the advice and consent of the (Governor's|Executive) Council$/, 'k'],
    [/^Appointment by (General Assembly|senate with the advice and consent of the House of Delegates)$/, 'L']];
  const wiki = fs.readFileSync(path.join(RAW, 'state-officials', 'wikipedia', 'State_supreme_court.wikitext'), 'utf8').split('\n');
  const cell = (s) => s.replace(/^\|/, '').replace(/\{\{[^}]*\}\}\|?/g, '').split('<hr>').map((x) => x.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').trim());
  const o26cj = (u) => o26.get('cj|' + u);
  const push = (st, nm, n, bdTxt, cjTxt, since, selTxt, tyTxt, raTxt, w) => {
    let bd = null;
    if (bdTxt) { bd = [0, 0, 0, 0]; for (const m of bdTxt.matchAll(/(\d+)\s*(R|D|I|Vacant)/g)) bd[{ D: 0, R: 1, I: 2, Vacant: 3 }[m[2]]] += +m[1]; must(bd.reduce((a, b) => a + b, 0) === n, `${USPS[st]} ${nm}: a pártmegoszlás (${bdTxt}) nem adja ki a létszámot (${n})`); }
    const cja = /\(acting\)/i.test(cjTxt) ? 1 : 0, cjName = cleanName(cjTxt.replace(/\s*\(acting\)/i, ''));
    const sel = (CSEL.find(([re]) => re.test(selTxt)) ?? [])[1]; must(sel, 'ismeretlen bíróválasztási mód: ' + selTxt);
    const cj = cjName ? person(cjName, st, w && w.agree === '1' ? { q: w.wd_qid, b: wdYear(w.wd_born) } : {}, 'ct') : -1;
    const ty = /^Life$/.test(tyTxt.trim()) ? -1 : +(/^\d+/.exec(tyTxt) ?? [0])[0]; must(ty !== 0 && /^(Life|\d+|\d+, then until \d+)$/.test(tyTxt.trim()), 'ismeretlen bírói megbízatási idő: ' + tyTxt);
    const ra = +(/^\d+/.exec(raTxt) ?? [0])[0]; must(ra > 0 || raTxt.trim() === '–', 'ismeretlen bírói korhatár: ' + raTxt);
    CT.push({ st, nm, n, bd, cj, cjy: year(since), cja, sel, ty, tt: /then until/.test(tyTxt) ? 1 : 0, ra });
  };
  for (const r of rd(SO, 'wp_state_supreme_courts.csv').sort((a, b) => stIdx(a.st) - stIdx(b.st))) {
    const st = stIdx(r.st);
    if (r.st === 'OK' || r.st === 'TX') {   // két legfelső fokú bíróság egy táblasorban: a nyers wikiszövegből külön-külön
      const at = wiki.findIndex((l) => l.startsWith(`|[[Supreme Court of ${r.st === 'OK' ? 'Oklahoma' : 'Texas'}]]<hr>`)); must(at > 0, r.st + ': a kettős bírósági sor nem található a wikiszövegben');
      const [nm, n, , , , bd, cj, since] = [0, 1, 2, 3, 4, 5, 6, 7].map((j) => cell(wiki[at + j]));
      must(nm.length === 2 && n.length === 2 && bd.length === 2 && cj.length === 2 && since.length === 2, r.st + ': a kettős bírósági sor szerkezete váratlan');
      for (const j of [0, 1]) push(st, nm[j], +n[j], bd[j], cj[j], since[j], r.selection, r.term_years, r.retirement_age, null);
    } else push(st, r.court, +r.members, r.partisan_breakdown, r.chief_justice, r.chief_since, r.selection, r.term_years, r.retirement_age, o26cj(r.st));
  }
  must(CT.length === 52 && CT.reduce((a, c) => a + c.n, 0) === 346, `52 bíróság – kapott: ${CT.length}, bírói helyek: ${CT.reduce((a, c) => a + c.n, 0)}`);
}
say(`legfelsőbb bíróságok: ${CT.length} (Oklahoma és Texas 2–2), bírói helyek ${CT.reduce((a, c) => a + c.n, 0)}; pártmegoszlás megadva ${CT.filter((c) => c.bd).length}, elnök megnevezve ${CT.filter((c) => c.cj >= 0).length}`);

// ======================================================================================================================
// 5. Városok és települések (legalább 50 000 lakos): a vezető
// ======================================================================================================================
/**
 * Egy várossor forrásütközésének kódja a felderítő lépés `conflict` megjegyzéséből: `-` nincs, `r` megoldott, `u` megoldatlan. Megoldott, ha a felderítő annak jelölte
 * (az eltérő név a polgármester szócikke szerint az előd), vagy ha MINDEN eltérő állítás
 *  - ugyanaz a személy más írásmóddal (azonos betűk, egy betűnyi eltérés a vezetéknévben, idézőjeles becenév, kezdőbetűk a kiírt keresztnevek helyett), vagy
 *  - nyilvánvalóan elavult: a keltezett kezdete korábbi a megnevezett vezető dokumentált kezdőnapjánál, vagy a benne megnevezett személy 1936 előtt született (ugyanaz a határ, mint a kizárásoknál).
 * Minden más eltérés megoldatlan, akkor is, ha a Wikidata állítása valószínűleg csak elmaradt a változástól: erre nincs dokumentált bizonyíték.
 */
function cityConflict(note, name, start, wd) {
  if (!note) return '-'; if (note.includes('[resolved')) return 'r';
  const L = (s) => fold(s).replace(/\b(jr|sr|ii|iii|iv)\b/g, ' ').match(/[a-z]+/g) ?? [], near = (a, b) => { if (a === b) return true; if (a.length < 6 || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d === 1; };
  const variant = (a, b) => {
    const nick = (s) => { const m = /"([^"]+)"/.exec(s); return m ? [L(m[1]).join('')] : []; }, A = L(a.replace(/"[^"]*"/g, ' ')), Z = L(b.replace(/"[^"]*"/g, ' ')); if (A.join('') === Z.join('')) return true;
    if (A.length < 2 || Z.length < 2 || !near(A.at(-1), Z.at(-1))) return false;
    const ga = A.slice(0, -1), gb = Z.slice(0, -1), ini = (x, y) => x.length > 1 && x.every((t) => t.length === 1) && x.join('') === y.map((t) => t[0]).join('');
    return ga[0] === gb[0] || nick(a).includes(gb[0]) || nick(b).includes(ga[0]) || ini(ga, gb) || ini(gb, ga);
  };
  const parts = note.split('; ').map((t) => /^(wp50|wpib|wd6|wd39): (.+?)(?: \((\d{4}-\d\d-\d\d)\))?$/.exec(t)); must(parts.every(Boolean), 'értelmezhetetlen forrásütközés: ' + note);
  return parts.every(([, src, other, day0]) => { const dob = src === 'wd6' ? wd.p6_dob : src === 'wd39' ? wd.p39_dob : ''; return variant(name, other) || (day0 && start && day0 < start.slice(0, 10) && day0.slice(0, start.length) < start) || (dob && year(dob) < 1936); }) ? 'r' : 'u';
}
const CITY = []; const CITY_INC = []; const T50 = []; const cityDropped = [];
const CITY_T = ['Mayor', 'Supervisor', 'Town Supervisor', 'Township Supervisor', 'Mayor-President', 'First Selectman'];
{
  const FORM = { 'council-manager': 'c', 'mayor-council': 'm', other: 'o', township: 't', commission: 'k', 'town-meeting': 'g', 'consolidated city-county': 'x', '': '-' };
  const SRC = { wp50: 'w', wpib: 'i', wpbio: 'b', wd6: '6', wd39: '9', '': '-' }, CONF = { high: 'h', medium: 'm', low: 'l', none: 'n' };
  const TN = { Mayor: 0, Supervisor: 1, 'Town Supervisor': 2, 'Town supervisor': 2, 'Township Supervisor': 3, 'Mayor-President': 4, 'Mayor District 1': 0, 'First selectman': 5, '': -1 };
  const cities = rd(LO, 'cities_50k_mayors.csv'), wdc = new Map(rd(LO, '_wd_city_heads.csv').map((r) => [r.geoid, r]));
  must(cities.length === 982 && new Set(cities.map((r) => r.geoid)).size === 982 && cities.filter((r) => r.kind === 'place').length === 824, '982 város és település (824 hely + 158 kisebb közigazgatási egység)');
  const top = rd(LO, 'wp_mayors_top50.csv'), resTop = new Map(rd(RES, 'facts-states-2026.mayors-top50.csv').map((r) => [+r.rank, r])); must(top.length === 50 && resTop.size === 50, 'az 50 legnagyobb város polgármesterlistája');
  const neParse = (s) => ({ y: year(s), n: /term limited/.test(s) ? 'l' : /retiring|not running/.test(s) ? 'r' : '-' });
  cities.forEach((r, row) => {
    const st = stIdx(r.usps), w = wdc.get(r.geoid); must(w && r.geoid.slice(0, 2) === FIPS[st], 'városi sor a Wikidata-tábla nélkül: ' + r.name);
    let name = r.head_name, inc = r.incoming, conf = CONF[r.confidence], drop = '';
    name = name.replace(/^\d+px \| /, '');   // képméret-maradvány az adatlapról
    const me = /^(.+?) Mayor elect - (.+)$/.exec(name); if (me) { name = me[1]; CITY_INC.push({ row, name: me[2], s: -1, src: 'i' }); }
    const sa = r.sources_agreeing.split('+');
    let q = '', dob = '';
    if (sa.includes('wd6') && same(name, w.p6_person)) { q = w.p6_qid; dob = w.p6_dob; } else if (sa.includes('wd39') && same(name, w.p39_person)) { q = w.p39_qid; dob = w.p39_dob; }
    // kizárások: a Wikidata tévesen kapcsolt vagy régi állítása az egyetlen forrás
    if (name && sa.every((x) => x.startsWith('wd'))) {
      if (r.head_party && !(r.head_party in PARTY_WORD)) drop = 'nem amerikai párt (tévesen kapcsolt Wikidata-elem)';
      else if (dob && year(dob) < 1936) drop = `születési év ${year(dob)} (régi, lezáratlan Wikidata-állítás)`;
    }
    if (drop) { cityDropped.push(`${r.name}, ${r.usps}: ${name} – ${drop}`); name = ''; conf = 'n'; }
    const has = !!name;
    const p = has ? person(name, st, { q, b: wdYear(dob) }, 'city') : -1;
    const pi = has ? parWord(r.head_party) : -1; notePar(p, pi);
    const [s, sp] = has ? dt(r.head_start) : [-1, 3];
    must(TN[r.head_title] != null && FORM[r.form_of_government] && SRC[r.head_start_source] && SRC[r.head_party_source] && conf, 'városi sor ismeretlen kóddal: ' + r.name);
    const ne = neParse(r.next_election);
    CITY.push({ g: r.geoid, kd: r.kind === 'place' ? 'p' : 'm', p, par: pi, ps: has && pi >= 0 ? SRC[r.head_party_source] : '-', s, sp, ss: has && s >= 0 ? SRC[r.head_start_source] : '-', t: has ? TN[r.head_title] : -1,
      f: FORM[r.form_of_government], fs: r.form_source === 'wp50' ? 'w' : r.form_source === 'wpib' ? 'i' : '-', nj: r.de_jure_nonpartisan === '1' ? '1' : r.de_jure_nonpartisan === '0' ? '0' : '?', ne: ne.y, nn: ne.n, c: conf, cn: cityConflict(r.conflict, name || r.head_name, r.head_start, w), wiki: r.enwiki });
    if (inc) { const m = /^(.+) \((\d{4}-\d{2}-\d{2})\)$/.exec(inc); must(m, 'értelmezhetetlen utód: ' + inc); CITY_INC.push({ row, name: m[1], s: day(m[2]), src: 'w' }); }
  });
  // az 50 legnagyobb város listája: sorrend, pártmegoszlás, választási évek; a következő választás évét a kutatási fájl négy helyen frissíti
  const cnt = {};
  for (const t of top) {
    // a lista sora ↔ a várostábla sora: a listából vett pártmegjelölésű 50 sor közül az, amelyiknek ugyanaz a polgármestere (a szócikkcím nem mindenütt egyezik)
    const tst = SP.st.find((s) => s.name === t.state); must(tst, 'a lista tagállama ismeretlen: ' + t.state);
    const cand = CITY.map((c, i) => i).filter((i) => CITY[i].ps === 'w' && CITY[i].g.slice(0, 2) === tst.fips && same(PPL[CITY[i].p].n, t.mayor));
    must(cand.length === 1 && CITY[cand[0]].kd === 'p' && !T50.some((x) => x.row === cand[0]), 'a lista városa nem azonosítható a táblában: ' + t.city);
    const row = cand[0], c = CITY[row], pi = parWord(t.party), rs = resTop.get(+t.rank);
    must(c.p >= 0 && same(PPL[c.p].n, t.mayor) && c.par === pi && c.ps === 'w' && same(rs.mayor_dec2026, t.mayor) && day(rs.took_office) === c.s, 'a lista és a várostábla eltér: ' + t.city);
    cnt[PAR[pi]] = (cnt[PAR[pi]] ?? 0) + 1;
    let el = t.elections.replace(/ \(special\)/g, 's').replace(/ \(elevated\)/g, 'e'); must(/^(\d{4}[se]?)( \d{4}[se]?)*$/.test(el), 'választási évek: ' + t.elections);
    const ne = neParse(rs.next_election); let fix = 0;
    if (ne.y !== c.ne) { fix = 1; c.ne = ne.y; c.nn = ne.n; if (/re-elected 2026-11-03/.test(rs.note)) el += ' 2026'; }
    const succ = /successor (.+?) \((D|R)\) elected 2026-11-03, takes office (\d{4}-\d{2}-\d{2})/.exec(rs.note);
    if (succ) CITY_INC.push({ row, name: succ[1], s: day(succ[3]), src: 'r', par: par(succ[2]) });
    T50.push({ row, el, fix });
  }
  must(cnt.D === 41 && cnt.R === 7 && cnt.I === 2 && Object.keys(cnt).length === 3, 'az 50 legnagyobb város polgármesterei: 41 D / 7 R / 2 I – kapott: ' + JSON.stringify(cnt));
  for (const i of CITY_INC) { const c = CITY[i.row]; i.p = person(i.name, FIPS.indexOf(c.g.slice(0, 2)), {}, 'city'); if (i.par != null) notePar(i.p, i.par); }
  CITY_INC.sort((a, b) => a.row - b.row);
  must(new Set(CITY_INC.map((i) => i.row)).size === CITY_INC.length, 'városonként legfeljebb egy megnevezett utód');
  say(`városok: ${CITY.length} sor, megnevezett vezető ${CITY.filter((c) => c.p >= 0).length}, pártmegjelölés ${CITY.filter((c) => c.par >= 0).length}, kezdőnap ${CITY.filter((c) => c.s >= 0).length}, ` +
    `megbízhatóság ${JSON.stringify(CITY.reduce((a, c) => { a[c.c] = (a[c.c] ?? 0) + 1; return a; }, {}))}; megnevezett utód ${CITY_INC.length}; 50-es lista: ${cnt.D} D / ${cnt.R} R / ${cnt.I} I, a kutatási fájl szerint frissített következő választás ${T50.filter((t) => t.fix).length}; kizárt vezető ${cityDropped.length}`);
  for (const w of cityDropped) say('  kizárva: ' + w);
  const cc = {}; for (const c of CITY) cc[c.c + c.cn] = (cc[c.c + c.cn] ?? 0) + 1; say('forrásütközés megbízhatóság szerint (- nincs, r megoldott, u megoldatlan): ' + Object.keys(cc).sort().map((k) => k + ' ' + cc[k]).join(', '));
  must(CITY.filter((c) => c.cn !== '-').length === cities.filter((r) => r.conflict).length, 'elveszett forrásütközés');
}

// ======================================================================================================================
// 6. Megyei vezetők
// ======================================================================================================================
const CX = []; const CX_T = []; const cxt = (t) => { if (!t) return -1; let i = CX_T.indexOf(t); if (i < 0) { i = CX_T.length; CX_T.push(t); } return i; };
{
  const ce = new Map(rd(LO, 'county_executives.csv').map((r) => [r.county_fips, r])), heads = rd(LO, 'counties_heads.csv');
  must(ce.size === 123 && heads.length === 237 && [...ce.keys()].every((f) => heads.some((h) => h.county_fips === f)), '123 megyei vezetői tisztség, mind a megyei adatlaptáblában');
  const STAFF = /manager|administrator|chief executive officer|executive director/i;   // kinevezett hivatalvezető: nem kerül a csomagba
  const CONF = { high: 'h', medium: 'm', low: 'l', none: 'n' }; let staff = 0;
  for (const h of heads.sort((a, b) => (a.county_fips < b.county_fips ? -1 : 1))) {
    const e = ce.get(h.county_fips), c = ctyIdx.get(h.county_fips); must(c != null, 'ismeretlen megye: ' + h.county_fips);
    if (!e && !h.head_name) continue;
    if (!e && STAFF.test(h.head_title)) { staff++; continue; }
    const st = FIPS.indexOf(h.county_fips.slice(0, 2)), has = !!h.head_name;
    const p = has ? person(h.head_name, st, {}, 'cx') : -1, pi = has ? parWord(h.head_party) : -1; notePar(p, pi);
    const [s, sp] = has ? dt(h.head_start) : [-1, 3];
    CX.push({ c, x: e ? 1 : 0, t: cxt(e ? e.executive_title : ''), ht: has ? cxt(h.head_title) : -1, p, par: pi, s, sp, cf: has ? CONF[h.confidence] : 'n' });
  }
  must(CX.filter((r) => r.x).length === 123, '123 megyei vezetői tisztség');
  say(`megyei vezetők: ${CX.length} sor (${CX.filter((r) => r.x).length} választott megyei vezetői tisztség, ebből megnevezett ${CX.filter((r) => r.x && r.p >= 0).length}; az adatlapon megnevezett más választott vezető ${CX.filter((r) => !r.x).length}; kihagyott kinevezett hivatalvezető ${staff})`);
}

// a mai várostábla öt felülvizsgált sora (README-fixes.md, második rész). Új vezető a személytár végére kerül; akit felvált, a régi sorszámán marad, mert a történelmi kezdőnapok táblája hivatkozik rá
const ROWS0 = PPL.length;
{
  const F = rd(LO, 'city_fixes.csv'); must(F.length === 5, 'az öt felülvizsgált várossor');
  for (const r of F) {
    const c = CITY.find((x) => x.g === r.geoid); must(c && c.p >= 0 && PPL[c.p].n === r.was && !CITY_INC.some((i) => CITY[i.row] === c), 'a felülvizsgált várossor eredeti vezetője eltér: ' + r.geoid);
    if (r.name !== r.was) { c.p = person(r.name, FIPS.indexOf(r.geoid.slice(0, 2)), {}, 'city'); must(c.p >= ROWS0, 'a felülvizsgált várossor új vezetője már szerepel: ' + r.name); must(c.par < 0, 'az előd pártja nem öröklődik: ' + r.geoid); if (c.t < 0) c.t = 0; }
    [c.s, c.sp] = dt(r.start); c.ss = r.start_source; c.c = { h: 'h', m: 'm' }[r.confidence]; c.cn = r.conflict; must(c.c && 'ib-'.includes(c.ss) && (c.s < 0) === (c.ss === '-') && c.s <= D0, 'a felülvizsgált várossor kódjai: ' + r.geoid);
  }
  // a korábbi sorszámok változatlansága: a 2026-12-30-i személytár neveinek ujjlenyomata
  must(ROWS0 === ROWS_BASE && createHash('sha256').update(PPL.slice(0, ROWS0).map((x) => x.n).join('|')).digest('hex').slice(0, 16) === ROWS_SHA, 'a meglévő személyek sorszáma vagy neve megváltozott');
  say(`felülvizsgált városi sorok: ${F.map((r) => r.geoid + ' ' + r.was + ' -> ' + r.name + ' ' + (r.start || 'nap nélkül')).join('; ')}; új személy ${PPL.length - ROWS0}`);
}

// nem és születési év pótlása azonos Wikidata-azonosító alapján (a tisztségállítások táblájából)
{
  const info = new Map(); for (const r of wds) if (!info.has(r.p)) info.set(r.p, r);
  let fx = 0, fb = 0; const coarse = [];
  for (const P of PPL) { const r = P.q ? info.get('Q' + P.q) : null; if (!r) continue; if (P.x === 3 && SEX[r.sex] != null && SEX[r.sex] < 2) { P.x = SEX[r.sex]; fx++; } if (!P.b && wdYear(r.born) >= 1897) { P.b = wdYear(r.born); fb++; } else if (!P.b && year(r.born) >= 1897) coarse.push(P.n); }
  say(`a Wikidata tisztségállításaiból azonosító alapján pótolva: nem ${fx}, születési év ${fb}; kerekített (tízzel osztható év január 1.) dátum elhagyva: ${coarse.join(', ') || 'nincs'}`);
}
// közel azonos nevek különböző táblákban (ugyanaz a tagállam, vezetéknév és keresztnév-kezdőbetű): kézi átnézésre kiírva, összevonás nélkül
{
  const groups = new Map();
  PPL.forEach((P, i) => { const k = nk(P.n); if (!k) return; const g = P.st + '|' + k; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); });
  const out = [];
  for (const [, rows] of groups) {
    if (rows.length < 2) continue;
    const tags = rows.map((i) => [...PPL[i].tags].sort().join('+'));
    if (rows.every((i) => PPL[i].tags.size === 1 && PPL[i].tags.has('leg'))) continue;        // képviselők egymás között: külön személyek
    if (rows.every((i) => PPL[i].tags.size === 1 && PPL[i].tags.has('gov'))) continue;        // egykori kormányzók egymás között
    out.push(USPS[PPL[rows[0]].st] + ': ' + rows.map((i, j) => `${PPL[i].n} [${tags[j]}${PPL[i].b ? ' *' + PPL[i].b : ''}]`).join(' ~ '));
  }
  say(`közel azonos nevek különböző táblákban (nem összevonva, átnézendő): ${out.length}`); for (const o of out.sort()) say('  ' + o);
}

// a megválasztott utódok pártja: csak ha a személy más, e fájlban szereplő tisztségéből dokumentált
for (const r of INC) { r.par = knownParty.get(r.p) ?? -1; }

// ======================================================================================================================
// 7. Kimenet
// ======================================================================================================================
must(PPL.every((p) => p.b === 0 || (p.b >= 1897 && p.b <= 2023)), 'születési évek tartománya');
say(`személyek: ${PPL.length} (Wikidata-azonosítóval ${PPL.filter((p) => p.q).length}, születési évvel ${PPL.filter((p) => p.b).length}, a nem megadva ${PPL.filter((p) => p.x < 2).length}, más érték ${PPL.filter((p) => p.x === 2).length}); ` +
  `több forrássor egy személyként: közös Wikidata-azonosítóval ${PPL.filter((p) => p.k === 1).length}, azonos névvel (átnézett lista vagy a kamara névsora) ${PPL.filter((p) => p.k === 2).length}, kamarai vezető névszabállyal ${PPL.filter((p) => p.k === 3).length}; ` +
  `születési év eltérése a források között ${bornConflicts}`);
const notUsed = [...REVIEWED].filter((k) => !usedReviewed.has(k));
if (notUsed.length) say('  az átnézett névazonosságok közül nem kellett (közös azonosító vagy nincs második sor): ' + notUsed.join(', '));
if (unreviewed.size) say('  ÁTNÉZETLEN névazonosság (külön személyként maradt): ' + [...unreviewed.keys()].join(', '));

const chars = (rows, f) => rows.map(f).join('');
const SRC = [
  { id: 'os', pub: 'Open States / Plural Policy', title: 'Current legislators (people CSV), 50 states, DC, PR', url: 'https://data.openstates.org/people/current/', got: '2026-12-30', lic: 'CC0 1.0', kind: 'tertiary' },
  { id: 'osm', pub: 'Open States', title: 'openstates-core district metadata (seats per district, OCD division ids)', url: 'https://github.com/openstates/openstates-core', got: '2026-12-30', lic: 'MIT', kind: 'tertiary' },
  { id: 'tiger', pub: 'U.S. Census Bureau', title: 'TIGER/Line state legislative districts (2024 lines, 2026 block equivalency files): GEOIDs and names', url: 'https://www2.census.gov/geo/tiger/', got: '2026-12-30', lic: 'public domain', kind: 'official' },
  { id: 'nga', pub: 'National Governors Association', title: 'Governor pages, former governors, 2026 elections (facts only)', url: 'https://www.nga.org/governors/', got: '2026-12-30', lic: 'facts; text not copied', kind: 'tertiary' },
  { id: 'wd', pub: 'Wikidata', title: 'Position-held statements (P39), heads of government (P6), birth dates', url: 'https://www.wikidata.org/', got: '2026-12-30', lic: 'CC0 1.0', kind: 'tertiary' },
  { id: 'wp-gov', pub: 'Wikipedia (en)', title: 'List of current United States governors, rev 1393304370', url: 'https://en.wikipedia.org/w/index.php?oldid=1393304370', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-ltgov', pub: 'Wikipedia (en)', title: 'List of current United States lieutenant governors, rev 1392077816', url: 'https://en.wikipedia.org/w/index.php?oldid=1392077816', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-ag', pub: 'Wikipedia (en)', title: 'State attorney general, rev 1392442246', url: 'https://en.wikipedia.org/w/index.php?oldid=1392442246', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-sos', pub: 'Wikipedia (en)', title: 'Secretary of state (U.S. state government), rev 1391475041', url: 'https://en.wikipedia.org/w/index.php?oldid=1391475041', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-court', pub: 'Wikipedia (en)', title: 'State supreme courts in the United States, rev 1391911532', url: 'https://en.wikipedia.org/w/index.php?oldid=1391911532', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-leg', pub: 'Wikipedia (en)', title: 'List of U.S. state legislatures, revs 1393753929 (2026-12-28) and 1380459215 (2026-10-15)', url: 'https://en.wikipedia.org/w/index.php?oldid=1393753929', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-m50', pub: 'Wikipedia (en)', title: 'List of mayors of the 50 largest cities in the United States, rev 1392127323', url: 'https://en.wikipedia.org/w/index.php?oldid=1392127323', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-cex', pub: 'Wikipedia (en)', title: 'County executive, rev 1391713648', url: 'https://en.wikipedia.org/w/index.php?oldid=1391713648', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-ib', pub: 'Wikipedia (en)', title: 'Infoboxes of city, county and mayor articles (revisions of late 2026)', url: 'https://en.wikipedia.org/', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-city', pub: 'Wikipedia (en)', title: 'Five re-checked mayors, revs: Alhambra 1393975476, 1352722226; Johnson City 1392299068, 1390469407, list 1332970232; Odessa 1393794517, 1261275984, list 1392151352; Amir Omar 1390562354, Richardson 1390051155; Vacaville 1393806694, 1391214622', url: 'https://en.wikipedia.org/w/index.php?oldid=1393806694', got: '2026-12-31', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-gpr', pub: 'Wikipedia (en)', title: 'List of governors of Puerto Rico, rev 1393047597', url: 'https://en.wikipedia.org/w/index.php?oldid=1393047597', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-gmp', pub: 'Wikipedia (en)', title: 'List of governors of the Northern Mariana Islands, rev 1391487611', url: 'https://en.wikipedia.org/w/index.php?oldid=1391487611', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-gas', pub: 'Wikipedia (en)', title: 'List of governors of American Samoa, rev 1392885831', url: 'https://en.wikipedia.org/w/index.php?oldid=1392885831', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-gky', pub: 'Wikipedia (en)', title: 'List of governors of Kentucky, rev 1392623491', url: 'https://en.wikipedia.org/w/index.php?oldid=1392623491', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-gtn', pub: 'Wikipedia (en)', title: 'List of governors of Tennessee, rev 1393771670', url: 'https://en.wikipedia.org/w/index.php?oldid=1393771670', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'wp-up26', pub: 'Wikipedia (en)', title: '2026 United States state legislative elections, rev 1393989234', url: 'https://en.wikipedia.org/w/index.php?oldid=1393989234', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  { id: 'ws-fix', pub: 'web search summaries', title: 'pack-fixes: web search notes 2026-12-30 (Pacific Island Times, Isla Public Media, Wikisource)', url: 'https://www.pacificislandtimes.com/post/cnmi-american-samoa-governors-join-republican-party', got: '2026-12-30', lic: 'facts', kind: 'tertiary' },
  { id: 'res', pub: 'project research notes', title: 'facts-states-2026: 2026 results and inauguration dates collected from Wikipedia pages and news (flags A/B/C)', url: 'research/facts-states-2026.md', got: '2026-12-30', lic: 'facts', kind: 'tertiary' },
  { id: 'cen', pub: 'U.S. Census Bureau', title: 'Vintage 2025 subcounty population estimates (the universe of units with 50,000 or more residents)', url: 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/', got: '2026-12-30', lic: 'public domain', kind: 'official' },
];
const meta = {
  v: 1, asOf: '2026-12-30', sources: SRC,
  status: {
    'ppl.n': 'doc', 'ppl.b': 'doc', 'ppl.x': 'doc', 'ppl.q': 'doc', 'ppl.k': 'est',
    'gov.t.st': 'doc', 'gov.t.p': 'doc', 'gov.t.s': 'doc', 'gov.t.e': 'doc', 'gov.t.par': 'doc', 'gov.sw': 'doc', 'gov.cur': 'doc', 'gov.cts': 'doc',
    'gov.el.p': 'doc', 'gov.el.par': 'doc', 'gov.el.s': 'mixed', 'gov.re.s': 'mixed',
    'off.p': 'doc', 'off.par': 'doc', 'off.s': 'doc', 'off.sel': 'doc', 'off.act': 'doc', 'off.te': 'doc', 'off.tn': 'doc', 'off.ti': 'doc',
    'inc.p': 'doc', 'inc.par': 'doc', 'inc.s': 'mixed',
    'ch.n': 'doc', 'ch.nv': 'doc', 'ch.vin': 'est', 'ch.e27': 'doc', 'ch.e27v': 'doc', 'ch.up': 'doc', 'ch.nu': 'doc', 'ch.alt': 'doc', 'ch.coal': 'doc', 'ch.nm': 'doc', 'ch.ti': 'doc',
    'mag.u': 'doc', 'mag.l': 'doc', 'seat.p': 'doc', 'seat.par': 'doc', 'xd.lab': 'doc', 'xd.n': 'doc', 'xd.cty': 'est',
    'lead.p': 'mixed', 'lead.s': 'doc', 'lead.pre': 'est',
    'ct.nm': 'doc', 'ct.n': 'doc', 'ct.bd': 'doc', 'ct.cj': 'doc', 'ct.cjy': 'doc', 'ct.sel': 'doc', 'ct.ty': 'doc', 'ct.ra': 'doc',
    'city.p': 'doc', 'city.par': 'doc', 'city.s': 'doc', 'city.t': 'doc', 'city.f': 'doc', 'city.nj': 'doc', 'city.ne': 'doc', 'city.c': 'est', 'city.cn': 'est', 'city.inc': 'doc', 't50.row': 'doc', 't50.el': 'doc',
    'cx.t': 'doc', 'cx.p': 'doc', 'cx.par': 'doc', 'cx.s': 'doc', 'cx.cf': 'est',
  },
  notes: [
    'Minden személyi adat harmadlagos forrásból származik (Open States, Wikidata, Wikipedia, NGA, kutatási jegyzet); hivatalos tagállami névsor nem volt elérhető. A táblák `sid` mezője sorolja fel a tábla forrásait, a soronkénti forrásjelzők (`src`, `ps`, `ss`, `ds`) a sor forrását.',
    'ppl.k (becslés): több forrássor egy személlyé vonása. 1 = közös Wikidata-azonosító; 2 = azonos névkulcs ugyanabban a tagállamban, kézzel átnézett listáról, vagy a kamarai vezető pontos neve a kamara névsorában; 3 = a kamarai vezető vezetékneve és keresztnevének eleje egyetlen tagra illik. Más névegyezést az építő nem von össze.',
    'A kulcs-, sorszám-, tartomány-, forrásjelző- és pontosságoszlopok, valamint a címszótárak státusza „doc”: a dokumentált sorokból gépiesen következnek.',
    'lead.p (vegyes): a vezető személye dokumentált (Wikidata), a kamara névsorának sorához kötése az `m` oszlop szerint e = a név pontosan egyezik (dokumentált), r = névszabály: azonos vezetéknév és a keresztnév első három betűje egyetlen tagra illik (következtetés).',
    'gov.el.s, gov.re.s, inc.s (vegyes): a `ds` oszlop soronként adja a nap státuszát: w = a Wikidata napra pontos állítása, i = Wikipedia-adatlap vagy -tábla a kutatási jegyzeten át, r = szabályból levezetett nap (a tagállam szokásos beiktatási napja; a megválasztott kormányzóhelyetteseknél a kormányzó beiktatásának napja).',
    'ch.vin (becslés): a névsor évjárata. Módszer: a névsor pártonkénti összegét az építő előtti lépés a Wikipedia törvényhozási táblájának választás előtti (2026-10-15) és utáni (2026-12-28) állapotával veti össze: p = az utánival egyezik, q = az utánihoz közelebb áll, o = az előttivel egyezik (leköszönő tagok), s = a két tábla azonos (a pártmegoszlás nem változott, ezért ahol volt választás, az összegekből nem dönthető el, hogy a névsor a leköszönő vagy a megválasztott tagoké), u = nem dönthető el, x = a tábla koalíciós vagy pártonkívüli számokat ad. Ahol 2026 novemberében nem volt rendes választás (`up` = n), a névsor a hivatalban lévő tagoké, és a jelzés csak azt mutatja, a tábla melyik állapotával egyezik.',
    'ch.e27: a 2027-re megválasztott összetétel pártonkénti összegei a Wikipedia törvényhozási táblájából és a kutatási jegyzetből (harmadlagos); az `e27s` jelzi a sor minőségét (d = a két forrás egyezik, c = a források eltérnek, a = pártonkívüli törvényhozás tagjainak pártkötődése, t = területi tábla). A megválasztott tagok neve a leköszönő évjáratú kamarákban nincs dokumentálva.',
    'xd.cty (becslés): New Hampshire lebegő körzeteinek megyéje a körzet nevéből; e körzetekhez nincs TIGER-határ.',
    'lead.pre (becslés): 1 = a vezetői állítás kezdete megelőzi a 2026-11-03-i választást, miközben a kamarában volt rendes választás és a névsor már a megválasztott tagokat mutatja (a vezetőt az előző összetétel választotta); ? = az állítás a választás előtti, és a névsor évjárata nem dönthető el (`vin` = s, u vagy x, választással); 0 = minden más eset. Az 1 jelzésű kamarában a legnagyobb párttól eltérő pártú, választás előtti vezetői állítást az építő elveti.',
    'city.c és cx.cf (becslés): a felderítő lépés megbízhatósági betűje az egyező források száma alapján (h = több forrás egyezik, m = egy Wikipedia-forrás, l = csak Wikidata vagy ellentmondó források, n = nincs megnevezett vezető).',
    'city.cn (becslés): a vezető nevének forrásütközése: - nincs, r megoldott (írásváltozat, igazolt előd, a dokumentált kezdőnapnál korábbi vagy 1936 előtt született személyre vonatkozó állítás), u megoldatlan.',
    'A polgármesterek pártmegjelölése többnyire jogilag pártonkívüli tisztséghez fűzött forrásbeli megjelölés (`ps` a forrás, `nj` a jogi pártonkívüliség – csak az 50 legnagyobb városra dokumentált –, `c` a megbízhatóság).',
    'A kincstárnoki és számvevői sorok egyetlen Wikidata-állításon alapulnak, keresztellenőrzés nélkül; pártjuk és kiválasztási módjuk nincs dokumentálva. A kamarai vezetők sorai szintén Wikidata-állítások, a kamara névsorával egyeztetve.',
    'A kormányzó pártja mindenütt a tisztségben viselt párt az adott napon: Puerto Ricóban a helyi párt (PNP, PPD), nem az országos (a forrásul szolgáló NGA két személynél az országosat közli); az Északi-Mariana-szigeteken a Covenant párt jele O (nincs saját kódja). gov.sw: a váltás napja a negyedik elem szerint hónapra (1) vagy évre (2) pontos, ilyenkor az időszak első napja áll.',
    'ch.up: h = csak a helyek egy része volt soron 2026 novemberében; ch.nu: a soros helyek száma (Wikipedia; −1 = nincs adat). Hogy mely helyek voltak soron, nincs a csomagban.',
    'Nincs dokumentált adat (a csomag nem tartalmazza): a leköszönő évjáratú kamarák megválasztott tagjai név szerint, a törvényhozási helyek betöltésének napja, a területi törvényhozások tagjai (Amerikai Szamoa, Guam, Északi-Mariana-szigetek, Virgin-szigetek), a legfelsőbb bíróságok bírái név szerint, tanfelügyelők, többségi és kisebbségi vezetők, seriffek, ügyészek, megyei és városi testületi tagok, iskolaszéki tagok.',
  ],
};
// Szerkezeti oszlopok (kulcsok, sorszámok és tartományok, soronkénti forrás-, státusz- és pontosságjelzők, címszótárak): a dokumentált
// sorokból gépiesen következnek, státuszuk ezért „doc”. A lista teljes: az építő megáll, ha egy oszlopnak nincs státusza.
for (const k of ('gov.t.ps gov.t.src gov.el.st gov.el.ds gov.el.t gov.re.st gov.re.ds off.k off.st off.sp off.src off.ag off.ttl inc.k inc.st inc.ds inc.src ' +
  'ch.st ch.k ch.uni ch.d0 ch.nd ch.s0 ch.ns ch.x0 ch.nx ch.e27s ch.ttl xd.ch xd.k lead.ch lead.r lead.sp lead.m ct.st ct.cja ct.tt ' +
  'city.g city.kd city.ps city.sp city.ss city.fs city.nn city.ttl t50.fix cx.c cx.x cx.ht cx.sp cx.ttl').split(' ')) { must(!(k in meta.status), 'kétszer megadott státusz: ' + k); meta.status[k] = 'doc'; }
for (const k of Object.keys(meta.status)) must(['doc', 'est', 'mixed'].includes(meta.status[k]), 'ismeretlen státusz: ' + k);
must(gterms.every((t) => t.s >= 0), 'minden kormányzói hivatali idő kezdete 1970 utáni (a −1 a nyitott véget jelöli)');
for (const i of CITY_INC) if (i.par == null) i.par = knownParty.get(i.p) ?? -1;
const born = (b) => (b ? b - 1960 : -64);
const out = {
  meta,
  par: PAR,
  ppl: { n: encStrs(PPL.map((p) => p.n)), b: encInts(PPL.map((p) => born(p.b))), x: chars(PPL, (p) => p.x), q: encInts(PPL.map((p) => p.q)), k: chars(PPL, (p) => p.k) },
  gov: {
    sid: ['wd', 'nga', 'wp-gov', 'wp-gpr', 'wp-gmp', 'wp-gas', 'wp-gky', 'wp-gtn', 'ws-fix', 'res'],
    t: { st: encInts(gterms.map((t) => t.st), { delta: true }), p: encInts(gterms.map((t) => t.p), { delta: true }), s: encInts(gterms.map((t) => t.s)), e: encInts(gterms.map((t) => t.e)),
      par: chars(gterms, (t) => parCh(t.par)), ps: chars(gterms, (t) => t.ps), src: chars(gterms, (t) => t.src) },
    sw: gsw, cur: gcur, cts: gcts,
    el: { st: gel.map((e) => e.st), p: gel.map((e) => e.p), par: chars(gel, (e) => parCh(e.par)), s: gel.map((e) => e.s), ds: chars(gel, (e) => e.ds), t: gel.map((e) => e.t) },
    re: { st: gre.map((e) => e.st), s: gre.map((e) => e.s), ds: chars(gre, (e) => e.ds) },
  },
  off: { sid: ['wp-ltgov', 'wp-ag', 'wp-sos', 'wd'], k: chars(OFF, (o) => o.k), st: encInts(OFF.map((o) => o.st)), p: encInts(OFF.map((o) => o.p)), par: chars(OFF, (o) => parCh(o.par)), s: encInts(OFF.map((o) => o.s)), sp: chars(OFF, (o) => o.sp),
    sel: chars(OFF, (o) => o.sel), act: chars(OFF, (o) => o.act), te: encInts(OFF.map((o) => o.te)), tn: chars(OFF, (o) => o.tn), ti: encInts(OFF.map((o) => o.ti)), src: chars(OFF, (o) => o.src), ag: chars(OFF, (o) => o.ag), ttl: TITLES },
  inc: { sid: ['res', 'wd'], k: chars(INC, (r) => r.k), st: INC.map((r) => r.st), p: INC.map((r) => r.p), par: chars(INC, (r) => parCh(r.par)), s: INC.map((r) => r.s), ds: chars(INC, (r) => r.ds), src: chars(INC, (r) => r.src) },
  ch: { sid: ['os', 'osm', 'tiger', 'wp-leg', 'wp-up26', 'res'], st: CH.map((c) => c.st), k: chars(CH, (c) => c.k), uni: chars(CH, (c) => c.uni), n: CH.map((c) => c.n), nv: CH.map((c) => c.nv), d0: CH.map((c) => c.d0), nd: CH.map((c) => c.nd), s0: CH.map((c) => c.s0), ns: CH.map((c) => c.ns),
    x0: CH.map((c) => c.x0), nx: CH.map((c) => c.nx), vin: chars(CH, (c) => c.vin), e27: CH.map((c) => c.e27), e27v: CH.map((c) => c.e27v), e27s: chars(CH, (c) => c.e27s), up: chars(CH, (c) => c.up), nu: CH.map((c) => c.nu),
    alt: Object.fromEntries(CH.map((c, i) => [i, c.alt]).filter((x) => x[1])), coal: Object.fromEntries(CH.map((c, i) => [i, c.coal]).filter((x) => x[1])), nm: encStrs(CH.map((c) => c.nm)), ti: CH.map((c) => c.ti), ttl: TITLE_M },
  mag: { u: encInts(MAG.U), l: encInts(MAG.L) },
  seat: { p: encInts(SEATP, { delta: true }), par: SEATPAR.join('') },
  xd: { ch: XD.map((x) => x.ch), k: chars(XD, (x) => x.k), lab: encStrs(XD.map((x) => x.lab)), n: XD.map((x) => x.n), cty: XD.map((x) => x.cty) },
  lead: { sid: ['wd', 'os'], ch: LEAD.map((l) => l.ch), r: chars(LEAD, (l) => l.r), p: LEAD.map((l) => l.p), s: LEAD.map((l) => l.s), sp: chars(LEAD, (l) => l.sp), pre: chars(LEAD, (l) => l.pre), m: chars(LEAD, (l) => l.m) },
  ct: { sid: ['wp-court', 'wd'], st: CT.map((c) => c.st), nm: encStrs(CT.map((c) => c.nm)), n: CT.map((c) => c.n), bd: CT.map((c) => c.bd), cj: CT.map((c) => c.cj), cjy: CT.map((c) => c.cjy), cja: chars(CT, (c) => c.cja), sel: chars(CT, (c) => c.sel),
    ty: CT.map((c) => c.ty), tt: chars(CT, (c) => c.tt), ra: CT.map((c) => c.ra) },
  city: { sid: ['cen', 'wp-m50', 'wp-ib', 'wp-city', 'wd', 'res'], g: encInts(CITY.map((c) => +c.g)), kd: chars(CITY, (c) => c.kd), p: encInts(CITY.map((c) => c.p)), par: chars(CITY, (c) => parCh(c.par)), ps: chars(CITY, (c) => c.ps), s: encInts(CITY.map((c) => c.s)), sp: chars(CITY, (c) => c.sp),
    ss: chars(CITY, (c) => c.ss), t: chars(CITY, (c) => (c.t < 0 ? '-' : c.t)), f: chars(CITY, (c) => c.f), fs: chars(CITY, (c) => c.fs), nj: chars(CITY, (c) => c.nj), ne: encInts(CITY.map((c) => c.ne)), nn: chars(CITY, (c) => c.nn), c: chars(CITY, (c) => c.c), cn: chars(CITY, (c) => c.cn),
    ttl: CITY_T, inc: CITY_INC.map((i) => [i.row, i.p, i.s, i.src, i.par]) },
  t50: { row: T50.map((t) => t.row), el: T50.map((t) => t.el), fix: chars(T50, (t) => t.fix) },
  cx: { sid: ['wp-cex', 'wp-ib', 'wd'], c: CX.map((r) => r.c), x: chars(CX, (r) => r.x), t: CX.map((r) => r.t), ht: CX.map((r) => r.ht), p: CX.map((r) => r.p), par: chars(CX, (r) => parCh(r.par)), s: CX.map((r) => r.s), sp: chars(CX, (r) => r.sp), cf: chars(CX, (r) => r.cf), ttl: CX_T },
};
for (const t of ['gov', 'off', 'inc', 'ch', 'lead', 'ct', 'city', 'cx']) for (const id of out[t].sid) must(SRC.some((x) => x.id === id), `ismeretlen forrásazonosító: ${t}.${id}`);
{ // minden oszlopnak van státusza, és minden státusz létező oszlopé
  const cols = [];
  for (const [t, v] of Object.entries(out)) { if (t === 'meta' || t === 'par') continue;
    for (const c of Object.keys(v)) { if (c === 'sid') continue; if (t === 'gov' && ['t', 'el', 're'].includes(c)) for (const d of Object.keys(v[c])) cols.push(`${t}.${c}.${d}`); else cols.push(`${t}.${c}`); } }
  const missing = cols.filter((c) => !(c in meta.status)), extra = Object.keys(meta.status).filter((c) => !cols.includes(c));
  must(!missing.length && !extra.length, `státusz nélküli oszlop: ${missing.join(' ')}; oszlop nélküli státusz: ${extra.join(' ')}`);
}
must(out.ppl.x.length === PPL.length && out.ppl.k.length === PPL.length && out.seat.par.length === SEATP.length && out.city.c.length === 982 && out.off.k.length === OFF.length, 'oszlophosszak');
const bytes = write('people-state.json', out, MAX);
say(`people-state.json: ${bytes} bájt (keret ${MAX}); minden ellenőrzés rendben`);
if (process.env.US_REPORT) fs.writeFileSync(process.env.US_REPORT, REPORT.join('\n') + '\n');
