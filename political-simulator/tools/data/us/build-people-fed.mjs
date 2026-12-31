// people-fed.json építője: a szövetségi szint valós személyei és dokumentált tisztségeik.
//   futtatás az alkalmazás könyvtárából:  node tools/data/us/build-people-fed.mjs
// Bemenet: a `congress` és az `executive-courts-ec` család előkészített táblái (STAGE), a 2026 végi kutatási jegyzet
// (US_RESEARCH, alapértelmezés: tools/data/us/research) és egyetlen nyers fájl (RAW: a bírák Wikipédia-listája a születési évekhez).
// Kimenet: data/usa/people-fed.json (legfeljebb 340 000 bájt). A futás végén rövid jelentés: sorok, ellenőrzések, forráseltérések.
// Valós személyről csak név, születési év, nem, azonosító, párt, tisztség dátumokkal, bizottsági és vezetői poszt, dokumentált
// csoporttagság és pontszám kerül a csomagba; életrajzi szöveg, egészség, vizsgálat vagy a távozás oka soha.
import fs from 'node:fs';
import path from 'node:path';
import { encInts, encStrs, csv, spine, write, must, STAGE, RAW, RESEARCH as RES } from './codec.mjs';

const CG = path.join(STAGE, 'congress');
const EC = path.join(STAGE, 'executive-courts-ec');
const MAX = 340000;
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const report = [];
const say = (s) => { report.push(s); };

// ---------------------------------------------------------------- segédek
/** 'ÉÉÉÉ-HH-NN' → napsorszám (1970-01-01 = 0), ugyanaz a számolás, mint a játék naptárában */
function day(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? ''); must(m, 'hibás dátum: ' + iso);
  const d = Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  must(new Date(d * 86400000).toISOString().slice(0, 10) === iso, 'nem létező nap: ' + iso); return d;
}
const day0 = (iso) => (iso ? day(iso) : 0);
const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
/** '21 Jan 2025' → ISO */
function dmy(s) {
  const m = /^(\d{1,2}) ([A-Z][a-z]{2})[a-z]* (\d{4})$/.exec(s.trim()); must(m && MONTHS[m[2]], 'hibás nap: ' + s);
  return `${m[3]}-${String(MONTHS[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SUF = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);
/** névkulcs: ékezet, írásjel, idézőjeles becenév és utótag (Jr., III) nélkül */
const nkey = (name) => fold(name).replace(/"[^"]*"/g, ' ').replace(/[.,]/g, ' ').replace(/[’'`]/g, '').split(/\s+/).filter((t) => t && !SUF.has(t)).join(' ');
/** laza névkulcs: az első és az utolsó névelem */
const nkey2 = (name) => { const t = nkey(name).split(' '); return t.length < 2 ? t[0] : t[0] + ' ' + t[t.length - 1]; };
const lastKey = (name) => { const t = nkey(name).split(' '); return t[t.length - 1]; };
/** a Wikipédia-szócikk címe az egyértelműsítő zárójel nélkül */
const cleanTitle = (t) => t.replace(/\s*\([^)]*\)\s*$/, '').trim();
/** ', Jr.' → ' Jr.' */
const fixSuffix = (s) => s.replace(/,\s*(Jr\.?|Sr\.?|II|III|IV)(?=$|\s)/g, ' $1').replace(/\s+/g, ' ').trim();
const qnum = (q) => { if (!q) return 0; const m = /^Q(\d+)$/.exec(q); must(m, 'hibás Wikidata-azonosító: ' + q); return +m[1]; };
/** bioguide-azonosító egész számként: betű (A = 1 … Z = 26) × 1 000 000 + sorszám; 0 = nincs */
const bioNum = (g) => { if (!g) return 0; const m = /^([A-Z])(\d{6})$/.exec(g); must(m, 'hibás bioguide: ' + g); return (g.charCodeAt(0) - 64) * 1e6 + +m[2]; };
const tally = (a) => { const o = {}; for (const x of a) o[x] = (o[x] ?? 0) + 1; return o; };

// ---------------------------------------------------------------- közös sorrendek
const SP = spine();
const USPS = SP.st.map((s) => s.usps);
const stIdx = new Map(USPS.map((u, i) => [u, i]));
const stByName = new Map(SP.st.map((s, i) => [s.name, i]));
stByName.set('Northern Mariana Islands', stIdx.get('MP'));
const fipsOf = new Map(SP.st.map((s) => [s.usps, s.fips]));
must(SP.st.length === 56 && SP.cd120.length === 435 && SP.cd119.length === 435 && SP.del.length === 6, 'a közös sorrend mérete hibás');
const cd119Idx = new Map(SP.cd119.map((g, i) => [g, i])), cd120Idx = new Map(SP.cd120.map((g, i) => [g, i]));
const delIdx = new Map(SP.del.map((f, i) => [f, i]));
const fipsUsps = new Map(SP.st.map((s) => [s.fips, s.usps]));
const DEL_ST = SP.del.map((f) => stIdx.get(fipsUsps.get(f)));

// ---------------------------------------------------------------- pártok
// [kód, a források angol neve, magyar név]; a sorszám a csomag minden pártoszlopának értéke
const PAR = [
  ['D', 'Democrat', 'Demokrata Párt'], ['R', 'Republican', 'Republikánus Párt'], ['I', 'Independent', 'független'],
  ['PPD', 'Popular Democrat', 'Népi Demokrata Párt (Puerto Rico)'], ['L', 'Libertarian', 'Libertárius Párt'],
  ['DR', 'Democratic-Republican', 'Demokrata-Republikánus Párt'], ['W', 'Whig', 'Whig Párt'], ['F', 'Federalist', 'Föderalista Párt'],
  ['N', 'no party', 'pártonkívüli'],
];
const parIdx = (name) => { const i = PAR.findIndex((p) => p[0] === name || p[1] === name); must(i >= 0, 'ismeretlen párt: ' + name); return i; };
const PD = parIdx('D'), PR_ = parIdx('R'), PI = parIdx('I');

// ---------------------------------------------------------------- személyek
// src: 0 congress-legislators; 1 a Clerk megválasztott-listája + Wikidata; 2 Wikipédia + Wikidata (megválasztott szenátorok);
//      3 executive.yaml; 4 kormánytagok (Fehér Ház, Szenátus, kutatási jegyzet); 5 Legfelsőbb Bíróság + Wikipédia-lista
const NA = 9999;
const people = [];
const byBio = new Map();
function addPerson(o) {
  must(o.n && !o.n.includes('|') && !(o.f ?? '').includes('|'), 'hibás név: ' + o.n);
  people.push({ f: '', b: 0, x: 2, g: '', w: 0, d1: NA, d2: NA, ...o }); const r = people.length - 1;
  if (o.g) { must(!byBio.has(o.g), 'kettős bioguide: ' + o.g); byBio.set(o.g, r); }
  return r;
}
const sexOf = (g) => (g === 'M' ? 0 : g === 'F' ? 1 : 2);

// --- A: a Kongresszus tagjai 1993 óta (congress-legislators)
const pcsv = csv(path.join(CG, 'people.csv')), tcsv = csv(path.join(CG, 'terms.csv'));
must(pcsv.length === 12771 && tcsv.length === 45538, 'a congress-legislators táblák mérete megváltozott');
const pById = new Map(pcsv.map((p) => [p.bioguide, p]));
const CUT = '1993-01-03';
const terms93 = tcsv.filter((t) => t.end > CUT);
const bios93 = [...new Set(terms93.map((t) => t.bioguide))].sort();
for (const b of bios93) {
  const p = pById.get(b); must(p, 'nincs személy: ' + b);
  const formal = p.official_full || [p.first, p.middle, p.last, p.suffix].filter(Boolean).join(' ');
  const sc = p.nominate_dim1 !== '' && p.nominate_dim2 !== '';
  addPerson({ n: p.wikipedia ? cleanTitle(p.wikipedia) : formal, f: formal, b: +p.birthday.slice(0, 4) || 0, x: sexOf(p.gender), g: b, w: qnum(p.wikidata),
    d1: sc ? Math.round(+p.nominate_dim1 * 1000) : NA, d2: sc ? Math.round(+p.nominate_dim2 * 1000) : NA, src: 0 });
}
const N_LEG = people.length;
must(N_LEG === 1803, 'az 1993 óta szolgáló tagok száma: ' + N_LEG);

// --- B: a 120. Kongresszus új képviselői (a Clerk nem hivatalos megválasztott-listája; név, születés, nem: Wikipédia/Wikidata)
const h120 = json(path.join(CG, 'house_members_elect_120.json'));
const newc = json(path.join(CG, 'newcomers_120_wikidata.json')).newcomers;
const newcByBio = new Map(newc.filter((n) => n.bioguide).map((n) => [n.bioguide, n]));
for (const s of h120.seats.filter((x) => x.bioguide && !byBio.has(x.bioguide)).sort((a, b) => (a.bioguide < b.bioguide ? -1 : 1))) {
  const w = newcByBio.get(s.bioguide); must(w && w.wikipedia_page, 'nincs Wikidata-sor: ' + s.bioguide);
  addPerson({ n: cleanTitle(w.wikipedia_page), f: fixSuffix(s.name), b: w.birthday ? +w.birthday.slice(0, 4) : 0, x: sexOf(w.gender), g: s.bioguide, w: qnum(w.wikidata), src: 1 });
}
const N_NEWH = people.length - N_LEG;

// --- C: megválasztott szenátorok bioguide-azonosító nélkül (Wikipédia + Wikidata)
const s120w = json(path.join(CG, 'senate_120_wikipedia.json'));
const newcSen = new Map(newc.filter((n) => n.chamber === 'senate').map((n) => [n.wikipedia_page, n]));
const senNoBio = new Map();
for (const s of s120w.senators.filter((x) => !x.bioguide)) {
  const w = newcSen.get(s.wikipedia_page); must(w, 'nincs Wikidata-sor: ' + s.name);
  senNoBio.set(s.state_name + '|' + s.class, addPerson({ n: cleanTitle(s.wikipedia_page), b: w.birthday ? +w.birthday.slice(0, 4) : 0, x: sexOf(w.gender), w: qnum(w.wikidata), src: 2 }));
}
const N_NEWS = senNoBio.size;

// --- D: elnökök és alelnökök (executive.yaml; a közismert névalak forrása sorrendben: a fájl Wikipédia-azonosítója,
//        a congress-legislators Wikipédia-azonosítója, becenév + vezetéknév, a NARA elektori táblájának névalakja, a teljes név)
const execs = json(path.join(CG, 'json/executive.json'));
const pv = json(path.join(EC, 'presidents_vps.json'));
must(execs.length === 80 && pv.people.length === 80, 'az elnökök és alelnökök száma nem 80');
const nara = new Map();
for (const e of json(path.join(EC, 'ec_elections.json')).elections) {
  if (e.nara_president && lastKey(e.nara_president) === lastKey(e.elected_president) && !nara.has(e.elected_president)) nara.set(e.elected_president, fixSuffix(e.nara_president));
  const c = (e.candidates_vice_president ?? []).filter((x) => lastKey(x.name) === lastKey(e.elected_vice_president));
  if (c.length === 1 && !nara.has(e.elected_vice_president)) nara.set(e.elected_vice_president, fixSuffix(c[0].name));
}
const execRow = [];
execs.forEach((p, i) => {
  const nm = p.name, formal = [nm.first, nm.middle, nm.last, nm.suffix].filter(Boolean).join(' ');
  must(pv.people[i].name === (nm.official_full ?? formal) || pv.people[i].name === formal, 'eltérő elnöklista: ' + formal);
  must(JSON.stringify(pv.people[i].terms) === JSON.stringify(p.terms), 'eltérő elnöki ciklusok: ' + formal);
  const b = p.id.bioguide ?? '';
  if (b && byBio.has(b)) { execRow.push(byBio.get(b)); return; }
  const leg = b ? pById.get(b) : null;
  const common = p.id.wikipedia ? cleanTitle(p.id.wikipedia) : leg?.wikipedia ? cleanTitle(leg.wikipedia) : nm.nickname ? nm.nickname + ' ' + nm.last : nara.get(formal) ?? formal;
  execRow.push(addPerson({ n: common, f: formal, b: +p.bio.birthday.slice(0, 4), x: sexOf(p.bio.gender), g: b, w: qnum(p.id.wikidata ?? leg?.wikidata ?? ''), src: 3 }));
});
const N_EXEC = people.length - N_LEG - N_NEWH - N_NEWS;

// ---------------------------------------------------------------- kongresszusi ciklusok 1993-tól
const termRows = terms93.map((t) => {
  const p = byBio.get(t.bioguide), st = stIdx.get(t.state); must(st !== undefined, 'ismeretlen tagállam: ' + t.state);
  const sen = t.type === 'sen'; must(sen || t.type === 'rep', 'ismeretlen kamara: ' + t.type);
  const dc = sen ? +t.class : +t.district; must(Number.isInteger(dc) && dc >= (sen ? 1 : 0) && dc <= (sen ? 3 : 63), 'hibás körzet vagy osztály: ' + t.bioguide + ' ' + t.start);
  must(t.start < t.end, 'hibás ciklus: ' + t.bioguide + ' ' + t.start);
  return { p, sen: sen ? 1 : 0, st, dc, q: parIdx(t.party), s: day(t.start), e: day(t.end), how: t.how === 'appointment' ? 1 : t.how === 'special-election' ? 2 : 0,
    cau: t.caucus ? parIdx(t.caucus) : -1, aff: t.party_affiliations ? JSON.parse(t.party_affiliations) : null, raw: t };
}).sort((a, b) => a.p - b.p || a.s - b.s);
must(termRows.length === 8328, 'a ciklusok száma: ' + termRows.length);
termRows.forEach((t, i) => { t.i = i; if (i && termRows[i - 1].p === t.p) must(termRows[i - 1].e <= t.s, 'átfedő ciklusok: ' + t.raw.bioguide); });
const termsOf = new Map(); for (const t of termRows) { if (!termsOf.has(t.p)) termsOf.set(t.p, []); termsOf.get(t.p).push(t); }
/** a személy adott kamarai ciklusa az adott napon (ISO): kezdet ≤ nap < vég */
const termOn = (p, sen, iso) => { const d = day(iso); return (termsOf.get(p) ?? []).find((t) => t.sen === sen && t.s <= d && d < t.e); };
/** a ciklus pártja és frakciópártja az adott napon (a cikluson belüli pártváltásokkal) */
function partyOn(t, iso) {
  if (t.aff) for (const a of t.aff) if (a.start <= iso && iso < a.end) return [parIdx(a.party), a.caucus ? parIdx(a.caucus) : parIdx(a.party)];
  return [t.q, t.cau >= 0 ? t.cau : t.q];
}
// megszakítás nélküli szolgálat 1993 előttről: ha a személy első itt szereplő ciklusa korábbi, a csomagból kimaradó ciklusok folytatása
// (ugyanaz a kamara és tagállam, legfeljebb GAP nap hézag – a kongresszusok közti néhány napos hézag a forrás rögzítési sajátossága,
// a valódi megszakítások 217 napnál kezdődnek), akkor TP sora: [az első ciklus sorszáma, a lánc első napja]
const GAP = 31;
const TP = [];
{ const older = new Map(); for (const t of tcsv) if (t.end <= CUT && byBio.has(t.bioguide) && byBio.get(t.bioguide) < N_LEG) { if (!older.has(t.bioguide)) older.set(t.bioguide, []); older.get(t.bioguide).push(t); }
  for (const [b, l] of older) {
    const first = termsOf.get(byBio.get(b))[0]; let cur = { type: first.sen ? 'sen' : 'rep', state: USPS[first.st], start: first.raw.start };
    for (const pv of l.sort((x, y) => (x.start < y.start ? 1 : -1))) { if (pv.type === cur.type && pv.state === cur.state && day(cur.start) - day(pv.end) <= GAP && pv.end <= cur.start) cur = pv; else break; }
    if (cur.start !== first.raw.start) TP.push([first.i, day(cur.start)]);
  }
  TP.sort((x, y) => x[0] - y[0]); }
// a hézagszabály a csomagban szereplő ciklusokra is áll: a 32 és 216 nap közötti hézag hiánya adja a küszöb biztonságát
for (const [, l] of termsOf) for (let i = 1; i < l.length; i++) if (l[i].sen === l[i - 1].sen && l[i].st === l[i - 1].st) { const g = l[i].s - l[i - 1].e; must(g <= 18 || g >= 217, 'váratlan hézag két ciklus között: ' + l[i].raw.bioguide + ' ' + g); }
const TA = [];
for (const t of termRows) if (t.aff) for (const a of t.aff) TA.push([t.i, day(a.start), day(a.end), parIdx(a.party), a.caucus ? parIdx(a.caucus) : -1]);
const TH = termRows.filter((t) => t.how).map((t) => [t.i, t.how]);
const TC = termRows.filter((t) => t.cau >= 0).map((t) => [t.i, t.cau]);

// ---------------------------------------------------------------- forráseltérések gyűjtése
// [kör, hely vagy személy, mező, az első forrás értéke, a második forrás értéke]
const REC = [];
const rec = (scope, key, field, a, b) => { REC.push([scope, key, field, String(a), String(b)]); };
const PCODE = (i) => (i < 0 ? '-' : PAR[i][0]);

// ---------------------------------------------------------------- a 119. Kongresszus 2026. december 31-én
const D31 = '2026-12-31';
const h119 = json(path.join(CG, 'house_roster_119.json'));
must(h119.seats.length === 441, 'a Clerk névsora nem 441 hely');
const mkSeats = (n) => ({ p: new Array(n).fill(-1), q: new Array(n).fill(-1), c: new Array(n).fill(-1), t: new Array(n).fill(-1) });
const H119 = mkSeats(435), D119 = mkSeats(6), VAC119 = [];
const seatPos = (s, cdIdx) => {
  const f = fipsOf.get(s.state); must(f, 'ismeretlen tagállam a Clerk listáján: ' + s.state);
  if (s.voting) { const i = cdIdx.get(f + String(s.district).padStart(2, '0')); must(i !== undefined, 'nincs ilyen körzet: ' + s.seat); return ['H', i]; }
  const i = delIdx.get(f); must(i !== undefined, 'nincs ilyen küldötti hely: ' + s.seat); return ['D', i];
};
const seatName = (s) => (s.voting ? `H:${s.state}-${s.district}` : `D:${s.state}`);
const seen119 = new Set(), clerk119Bio = new Set();
for (const s of h119.seats) {
  const [kind, i] = seatPos(s, cd119Idx), tab = kind === 'H' ? H119 : D119, key = kind + i;
  must(!seen119.has(key), 'kétszer szereplő hely: ' + s.seat); seen119.add(key);
  if (s.vacant) {
    must(!s.bioguide && s.predecessor?.bioguide && s.predecessor.vacated, 'hiányos üresedés: ' + s.seat);
    const pr = byBio.get(s.predecessor.bioguide); must(pr !== undefined, 'ismeretlen előd: ' + s.seat);
    VAC119.push([kind === 'H' ? i : 435 + i, pr, day(s.predecessor.vacated)]);
    continue;
  }
  const p = byBio.get(s.bioguide); must(p !== undefined, 'ismeretlen képviselő: ' + s.seat + ' ' + s.bioguide);
  clerk119Bio.add(s.bioguide);
  tab.p[i] = p; tab.q[i] = parIdx(s.party); tab.c[i] = parIdx(s.caucus);
  // egyeztetés a congress-legislators ciklusaival
  const t = termOn(p, 0, D31);
  if (!t) { rec('H119', seatName(s), 'ciklus', 'Clerk: ' + s.name, 'congress-legislators: nincs futó ciklus'); continue; }
  tab.t[i] = t.i;
  const [tq, tc] = partyOn(t, D31);
  if (USPS[t.st] !== s.state || t.dc !== s.district) rec('H119', seatName(s), 'hely', `Clerk: ${s.state}-${s.district}`, `congress-legislators: ${USPS[t.st]}-${t.dc}`);
  if (tq !== tab.q[i]) rec('H119', seatName(s), 'párt', 'Clerk: ' + s.party, 'congress-legislators: ' + PCODE(tq));
  if (tc !== tab.c[i]) rec('H119', seatName(s), 'frakció', 'Clerk: ' + s.caucus, 'congress-legislators: ' + PCODE(tc));
  if (s.sworn && s.sworn !== t.raw.start) rec('H119', seatName(s), 'eskü napja', 'Clerk: ' + s.sworn, 'congress-legislators (cikluskezdet): ' + t.raw.start);
}
must(seen119.size === 441, 'a 119. Kongresszus helyei hiányosak');
// az elődök távozási napja (csak a nap; az ok nem kerül a csomagba)
for (const s of h119.seats) if (s.predecessor?.bioguide && s.predecessor.vacated) {
  const pr = byBio.get(s.predecessor.bioguide); if (pr === undefined) { rec('H119', seatName(s), 'előd', s.predecessor.bioguide, 'nincs a személytáblában'); continue; }
  const lt = (termsOf.get(pr) ?? []).filter((t) => !t.sen).at(-1);
  if (!lt || lt.raw.end !== s.predecessor.vacated) rec('H119', seatName(s), 'az előd távozása', 'Clerk: ' + s.predecessor.vacated, 'congress-legislators (ciklusvég): ' + (lt ? lt.raw.end : 'nincs'));
}
for (const t of termRows) if (!t.sen && t.raw.start <= D31 && D31 < t.raw.end && !clerk119Bio.has(t.raw.bioguide)) rec('H119', `${t.raw.state}-${t.dc}`, 'tag', 'Clerk: nincs a névsorban', 'congress-legislators: ' + people[t.p].n);
const cnt = (tab, f) => tab[f].reduce((o, v) => { o[v] = (o[v] ?? 0) + 1; return o; }, {});
const h119q = cnt(H119, 'q'), d119q = cnt(D119, 'q');
must(h119q[PR_] === 217 && h119q[PD] === 213 && h119q[PI] === 1 && h119q[-1] === 4, 'a Képviselőház 2026 végi összetétele nem 217 R / 213 D / 1 I / 4 üres: ' + JSON.stringify(h119q));
must(JSON.stringify(h119.clerk_party_counts_voting) === JSON.stringify({ R: 217, D: 213, I: 1, vacant: 4 }), 'a Clerk összesítője eltér');
must(d119q[PR_] === 3 && d119q[PD] === 3, 'a küldöttek megoszlása nem 3 R / 3 D');
must(H119.c.filter((c, i) => H119.q[i] === PI && c === PR_).length === 1, 'a független képviselő frakciója nem republikánus');
must(VAC119.length === 4, 'nem négy üres hely van');

// a jelenlegi megszakítás nélküli szolgálat kezdete és a szolgálati ciklusok száma: a Clerk szolgálati táblázata (Terms of Service, 2026-12-21),
// saját előkészítő tábla (tools/data/us/stage/congress/stage_fed_house_service.py). A táblázat a rendes ciklust január 3-tól, az időközi
// választáson nyert mandátumot a választás napjától számítja; a ciklustábla lánckezdete az alakuló ülés, illetve az eskü napja.
const svcStat = { same: 0, early: 0, jan3: 0, diff: 0 };
{ const svc = csv(path.join(CG, 'fed_house_service_119.csv'));
  must(svc.length === 437 && svc.filter((r) => r.section === 'R').length === 431 && svc.filter((r) => r.section === 'D').length === 5 && svc.filter((r) => r.section === 'RC').length === 1, 'a szolgálati táblázat nem 431 + 5 + 1 sor');
  for (const tab of [H119, D119]) { tab.b = new Array(tab.p.length).fill(0); tab.n = new Array(tab.p.length).fill(0); }
  const lk = (s) => fold(s).replace(/[^a-z ]/g, '').trim(), PN = { Republican: 'R', Democrat: 'D', Independent: 'I' };
  const byLast = new Map(); for (const s of h119.seats) if (!s.vacant) { const k = s.state + '|' + lk(s.last); if (!byLast.has(k)) byLast.set(k, []); byLast.get(k).push(s); }
  const tpMap = new Map(TP), isoOf = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  /** a ciklustábla szerinti lánckezdet: ugyanaz a szabály, mint az olvasó fedServiceStart függvényében */
  const chainStart = (t) => { const l = termsOf.get(t.p); let cur = t; for (let i = l.indexOf(t) - 1; i >= 0; i--) { const pv = l[i]; if (pv.sen === cur.sen && pv.st === cur.st && cur.s - pv.e <= GAP) cur = pv; else break; } return tpMap.get(cur.i) ?? cur.s; };
  const done = new Set();
  for (const r of svc) {
    let c = byLast.get(r.state + '|' + lk(r.last)) ?? [];
    if (c.length > 1) c = c.filter((s) => lk(s.first).split(' ')[0] === lk(r.first).split(' ')[0]);
    must(c.length === 1, 'a szolgálati táblázat sora nem azonosítható egyértelműen: ' + r.last + ', ' + r.first + ' (' + r.state + ')');
    const s = c[0], [kind, i] = seatPos(s, cd119Idx), tab = kind === 'H' ? H119 : D119;
    must(!done.has(s.seat), 'a szolgálati táblázatban kétszer szerepel: ' + s.seat); done.add(s.seat);
    must((r.section === 'R') === (kind === 'H'), 'a szolgálati táblázat szakasza nem illik a helyhez: ' + s.seat);
    must(PN[r.party] === s.party, 'a szolgálati táblázat pártja eltér a névsorétól: ' + s.seat);
    const b = day(r.since), n = +r.terms;
    must(Number.isInteger(n) && n >= 1 && n <= 30 && b >= day('1970-01-03') && b <= day(D31), 'hibás sor a szolgálati táblázatban: ' + s.seat);
    tab.b[i] = b; tab.n[i] = n;
    if (tab.t[i] < 0) continue;
    const d = chainStart(termRows[tab.t[i]]) - b;
    if (d === 0) svcStat.same++;
    else if (d > 0 && d <= 50) { svcStat.early++; if (r.since.slice(5) === '01-03') svcStat.jan3++; }
    else { svcStat.diff++; rec('H119', seatName(s), 'a jelenlegi szolgálat kezdete', 'Clerk (szolgálati táblázat): ' + r.since, 'congress-legislators (a cikluslánc első napja): ' + isoOf(b + d)); }
  }
  must(done.size === 437 && h119.seats.filter((s) => !s.vacant).every((s) => done.has(s.seat)), 'nem minden betöltött helynek van sora a szolgálati táblázatban');
}

const s119 = json(path.join(CG, 'senate_roster_119.json'));
must(s119.senators.length === 100, 'a Szenátus névsora nem 100 fő');
const senSeats = s119.senators.map((s) => ({ st: stIdx.get(s.state), cl: s.class, s })).sort((a, b) => a.st - b.st || a.cl - b.cl);
const S119 = { st: senSeats.map((x) => x.st), cl: senSeats.map((x) => x.cl), ...mkSeats(100) };
const senSeatIdx = new Map(senSeats.map((x, i) => [x.st + '-' + x.cl, i]));
must(senSeatIdx.size === 100, 'kétszer szereplő szenátusi hely');
for (let st = 0; st < 56; st++) { const c = senSeats.filter((x) => x.st === st).map((x) => x.cl); must(st >= 51 || USPS[st] === 'DC' ? c.length === 0 : c.length === 2 && c[0] !== c[1], 'a tagállam két helye nem két külön osztály: ' + USPS[st]); }
const clCount = tally(S119.cl); must(clCount[1] === 33 && clCount[2] === 33 && clCount[3] === 34, 'az osztályok mérete nem 33/33/34');
must(JSON.stringify(s119.class_term_expiry) === JSON.stringify({ 1: 2031, 2: 2027, 3: 2029 }), 'az osztályok lejárati éve megváltozott');
const sen119Bio = new Set();
senSeats.forEach(({ s }, i) => {
  const p = byBio.get(s.bioguide); must(p !== undefined, 'ismeretlen szenátor: ' + s.bioguide); sen119Bio.add(s.bioguide);
  S119.p[i] = p; S119.q[i] = parIdx(s.party); S119.c[i] = S119.q[i];
  const t = termOn(p, 1, D31), key = `S:${s.state}-${s.class}`;
  if (!t) { rec('S119', key, 'ciklus', 'senate.gov: ' + s.first + ' ' + s.last, 'congress-legislators: nincs futó ciklus'); return; }
  S119.t[i] = t.i; const [tq, tc] = partyOn(t, D31);
  if (USPS[t.st] !== s.state || t.dc !== s.class) rec('S119', key, 'hely', `senate.gov: ${s.state}-${s.class}`, `congress-legislators: ${USPS[t.st]}-${t.dc}`);
  if (tq !== S119.q[i]) rec('S119', key, 'párt', 'senate.gov: ' + s.party, 'congress-legislators: ' + PCODE(tq));
  S119.c[i] = tc; // a független szenátorok frakciója csak a congress-legislators adataiban szerepel
});
for (const t of termRows) if (t.sen && t.raw.start <= D31 && D31 < t.raw.end && !sen119Bio.has(t.raw.bioguide)) rec('S119', `S:${t.raw.state}-${t.dc}`, 'tag', 'senate.gov: nincs a névsorban', 'congress-legislators: ' + people[t.p].n);
const s119q = cnt(S119, 'q');
must(s119q[PR_] === 52 && s119q[PD] === 46 && s119q[PI] === 2, 'a Szenátus 2026 végi összetétele nem 52 R / 46 D / 2 I');
must(S119.c.filter((c, i) => S119.q[i] === PI && c === PD).length === 2, 'a két független szenátor frakciója nem demokrata');

// ---------------------------------------------------------------- a 120. Kongresszus a megválasztás szerint
must(h120.seats.length === 441, 'a megválasztott képviselők listája nem 441 hely');
const H120 = { p: new Array(435).fill(-1), q: new Array(435).fill(-1) }, D120 = { p: new Array(6).fill(-1), q: new Array(6).fill(-1) };
const seen120 = new Set(), clerk120 = new Map();
for (const s of h120.seats) {
  const [kind, i] = seatPos(s, cd120Idx), tab = kind === 'H' ? H120 : D120; must(!seen120.has(kind + i), 'kétszer szereplő hely: ' + s.seat); seen120.add(kind + i);
  must(!s.vacant && s.bioguide && byBio.has(s.bioguide) && s.party === s.caucus, 'hiányos megválasztott képviselő: ' + s.seat);
  tab.p[i] = byBio.get(s.bioguide); tab.q[i] = parIdx(s.party); clerk120.set(kind + i, s);
}
const h120q = cnt(H120, 'q'), d120q = cnt(D120, 'q');
must(h120q[PD] === 260 && h120q[PR_] === 175 && !(-1 in h120q), 'a megválasztott Képviselőház nem 260 D / 175 R: ' + JSON.stringify(h120q));
must(d120q[PD] === 4 && d120q[PR_] === 2, 'a megválasztott küldöttek megoszlása nem 4 D / 2 R');
must(new Set(H120.p).size === 435 && new Set(D120.p).size === 6, 'egy személy két helyen szerepel a megválasztottak között');

// Szenátus: a Wikipédia 120. kongresszusi szócikke (harmadlagos forrás); a helyek sorrendje a 119. Szenátusé
must(s120w.senators.length === 101, 'a Wikipédia szenátusi listája nem 101 sor');
const resS = csv(path.join(RES, 'facts-federal-2026-data/senate_120th_roster.csv'));
const resSen = new Map(); for (const r of resS) { const k = stByName.get(r.state) + '-' + r.seat_class; if (!resSen.has(k)) resSen.set(k, []); resSen.get(k).push(r); }
const S120 = { p: new Array(100).fill(-1), q: new Array(100).fill(-1), c: new Array(100).fill(-1) };
const sen120Rows = new Map();
for (const r of s120w.senators) { const st = stByName.get(r.state_name); must(st !== undefined, 'ismeretlen tagállam: ' + r.state_name); const k = st + '-' + r.class; must(senSeatIdx.has(k), 'nincs ilyen szenátusi hely: ' + k); if (!sen120Rows.has(k)) sen120Rows.set(k, []); sen120Rows.get(k).push(r); }
must(sen120Rows.size === 100, 'a 120. Szenátus helyei hiányosak');
let mnIn = null;
for (const [k, rows] of sen120Rows) {
  const i = senSeatIdx.get(k);
  // a hely betöltője az alakuláskor: akinek a sora nem későbbi kezdetet jelez
  const start = rows.filter((r) => !/^from /.test(r.note ?? '')); must(start.length === 1, 'nem egyértelmű hely: ' + k);
  const later = rows.filter((r) => /^from /.test(r.note ?? '')); if (later.length) { must(later.length === 1 && k === stIdx.get('MN') + '-1', 'váratlan későbbi kezdet: ' + k); mnIn = later[0]; }
  const r = start[0], p = r.bioguide ? byBio.get(r.bioguide) : senNoBio.get(r.state_name + '|' + r.class); must(p !== undefined, 'ismeretlen szenátor: ' + r.name);
  S120.p[i] = p; S120.q[i] = parIdx(r.party);
  const rr = (resSen.get(k) ?? []).filter((x) => !/^from /.test(x.note));
  if (rr.length !== 1) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'sor', 'Wikipédia (előkészített tábla): ' + r.name, 'kutatási névsor: ' + rr.length + ' sor');
  else {
    if (nkey(rr[0].senator) !== nkey(r.name)) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'név', 'előkészített tábla: ' + r.name, 'kutatási névsor: ' + rr[0].senator);
    if (rr[0].party !== r.party_label) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'pártjelölés', 'előkészített tábla: ' + r.party_label, 'kutatási névsor: ' + rr[0].party);
    S120.c[i] = parIdx(rr[0].caucus);
  }
  if (S120.c[i] < 0) S120.c[i] = S120.q[i];
  if (r.party_label !== r.party) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'pártjelölés', 'Wikipédia: ' + r.party_label, 'a csomag kódja: ' + r.party);
  // a folytató szenátorok egyeztetése a hivatalos névsorral
  if (r.in_119th_senate) { if (S119.p[i] !== p) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'folytató szenátor', 'Wikipédia: ' + r.name, 'senate.gov (119.): ' + people[S119.p[i]].n); else if (S119.q[i] !== S120.q[i]) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'párt', 'Wikipédia: ' + r.party, 'senate.gov: ' + PCODE(S119.q[i])); }
  else if (S119.p[i] === p) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'folytató szenátor', 'Wikipédia: nem tagja a 119. Szenátusnak', 'senate.gov: tagja');
}
must(mnIn && mnIn.bioguide === 'M001234', 'a minnesotai kinevezett szenátor sora hiányzik');
const s120q = cnt(S120, 'q');
must(s120q[PD] === 54 && s120q[PI] === 2 && s120q[PR_] === 44, 'a megválasztott Szenátus nem 54 D + 2 I / 44 R: ' + JSON.stringify(s120q));
must(JSON.stringify(s120w.meta.senate_party_summary_begin_2027) === JSON.stringify({ D: 54, I: 2, R: 44 }), 'a Wikipédia összesítője eltér');
must(S120.c.filter((c) => c === PD).length === 56 && S120.c.filter((c) => c === PR_).length === 44, 'a szenátusi frakciók nem 56/44');
must(new Set(S120.p).size === 100, 'egy személy két szenátusi helyen szerepel');
// a 2031-ig és 2029-ig szóló ciklusok (congress-legislators) és a 120. Szenátus névsora
for (let i = 0; i < 100; i++) if (S119.cl[i] !== 2) { const t = termOn(S120.p[i], 1, '2027-01-03'); if (!t || t.st !== S119.st[i] || t.dc !== S119.cl[i]) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'futó ciklus', 'Wikipédia: ' + people[S120.p[i]].n, 'congress-legislators: ' + (t ? 'más hely' : 'nincs 2027-01-03-án futó ciklus')); }
// a 2026-os szenátusi választások győztesei
const sen26 = csv(path.join(RES, 'facts-federal-2026-data/senate_2026_elections.csv')); must(sen26.length === 35, 'nem 35 szenátusi választás');
for (const r of sen26) { const k = stByName.get(r.state) + '-' + r.seat_class, i = senSeatIdx.get(k); must(i !== undefined, 'ismeretlen szenátusi verseny: ' + r.state);
  const pn = people[S120.p[i]]; if (![pn.n, pn.f].filter(Boolean).some((x) => nkey2(x) === nkey2(r.winner))) rec('S120', 'S:' + USPS[S119.st[i]] + '-' + S119.cl[i], 'a 2026-os győztes', 'választási tábla: ' + r.winner, '120. Szenátus: ' + pn.n); }

// a megválasztott Képviselőház: a Clerk listája ↔ a Wikipédia 120. kongresszusi névsora ↔ a 2026-os választási tábla
const resH = csv(path.join(RES, 'facts-federal-2026-data/house_120th_roster.csv')); must(resH.length === 441, 'a kutatási névsor nem 441 sor');
const res26 = csv(path.join(RES, 'facts-federal-2026-data/house_2026_districts.csv')); must(res26.length === 440, 'a választási tábla nem 440 sor');
const nameForms = (p, extra) => [people[p].n, people[p].f, extra].filter(Boolean);
/** 0: azonos; 1: csak írásmódban tér el (ékezet, középső név, utótag); 2: az első és utolsó névelem sem egyezik */
const cmpName = (p, extra, other) => { const f = nameForms(p, extra); return f.some((x) => nkey(x) === nkey(other)) ? 0 : f.some((x) => nkey2(x) === nkey2(other)) ? 1 : 2; };
const stats120 = { same: 0, form: 0, diff: 0, party: 0 };
const resHkey = (r) => { const st = stByName.get(r.state); must(st !== undefined, 'ismeretlen tagállam: ' + r.state); return r.voting === 'yes' ? 'H' + cd120Idx.get(SP.st[st].fips + (r.district === 'AL' ? '00' : r.district.padStart(2, '0'))) : 'D' + delIdx.get(SP.st[st].fips); };
const seenRes = new Set();
for (const r of resH) {
  const k = resHkey(r), s = clerk120.get(k); must(s && !seenRes.has(k), 'a kutatási névsor helye nem azonosítható: ' + r.state + ' ' + r.district); seenRes.add(k);
  const p = byBio.get(s.bioguide), c = cmpName(p, s.name, r.member);
  if (c === 0) stats120.same++; else { stats120[c === 1 ? 'form' : 'diff']++; rec('H120', seatName(s), c === 1 ? 'névalak' : 'név', 'Clerk: ' + s.name, 'Wikipédia (120. Kongresszus): ' + r.member); }
  if (r.party !== s.party) { stats120.party++; rec('H120', seatName(s), 'pártjelölés', 'Clerk: ' + s.party, 'Wikipédia (120. Kongresszus): ' + r.party); }
}
const delByName = (name) => h120.seats.filter((s) => !s.voting && lastKey(s.name) === lastKey(name));
const stats26 = { same: 0, form: 0, diff: 0, party: 0 };
for (const r of res26) {
  let s;
  if (r.voting_seat === 'yes') { const st = stIdx.get(r.st); must(st !== undefined, 'ismeretlen tagállam: ' + r.st); s = clerk120.get('H' + cd120Idx.get(SP.st[st].fips + (r.district === 'AL' ? '00' : r.district.padStart(2, '0')))); }
  else { const c = delByName(r.winner); must(c.length === 1, 'a küldött nem azonosítható: ' + r.winner); s = c[0]; }
  must(s, 'a választási tábla helye nem azonosítható: ' + r.state + ' ' + r.district);
  const p = byBio.get(s.bioguide), c = cmpName(p, s.name, r.winner);
  if (c === 0) stats26.same++; else { stats26[c === 1 ? 'form' : 'diff']++; rec('H120', seatName(s), c === 1 ? 'névalak' : 'név', 'Clerk: ' + s.name, 'Wikipédia (2026-os választás): ' + r.winner); }
  if (r.winner_party !== s.party) { stats26.party++; rec('H120', seatName(s), 'párt', 'Clerk: ' + s.party, 'Wikipédia (2026-os választás): ' + r.winner_party); }
}

// ---------------------------------------------------------------- bizottságok (119. Kongresszus)
const HU_COM = {
  AG00: 'Mezőgazdasági Bizottság', AP00: 'Előirányzati Bizottság', AS00: 'Fegyveres Erők Bizottsága', BA00: 'Pénzügyi Szolgáltatások Bizottsága', BU00: 'Költségvetési Bizottság',
  ED00: 'Oktatási és Munkaerőügyi Bizottság', FA00: 'Külügyi Bizottság', GO00: 'Felügyeleti és Kormányzati Reformbizottság', HA00: 'Házigazgatási Bizottság', HM00: 'Belbiztonsági Bizottság',
  IF00: 'Energiaügyi és Kereskedelmi Bizottság', II00: 'Természeti Erőforrások Bizottsága', JU00: 'Igazságügyi Bizottság', PW00: 'Közlekedési és Infrastruktúra-bizottság', RU00: 'Ügyrendi Bizottság',
  SM00: 'Kisvállalkozási Bizottság', SO00: 'Etikai Bizottság', SY00: 'Tudományos, Űrkutatási és Technológiai Bizottság', VR00: 'Veteránügyi Bizottság', WM00: 'Adó- és Bevételi Bizottság (Ways and Means)',
  IG00: 'Állandó Hírszerzési Különbizottság', QJ00: 'A 2021. január 6-i események fennmaradó kérdéseit vizsgáló különalbizottság',
  ZS00: 'Az Egyesült Államok és a Kínai Kommunista Párt stratégiai versenyével foglalkozó különbizottság',
  EC00: 'Közös Gazdasági Bizottság', IT00: 'Közös Adóügyi Bizottság', JL00: 'Közös Könyvtári Bizottság', JP00: 'Közös Nyomdaügyi Bizottság',
  JCSE00: 'Európai Biztonsági és Együttműködési Bizottság (Helsinki Bizottság)', JSEC00: 'Közös Gazdasági Bizottság', JSIK00: 'A beiktatási ünnepségek közös kongresszusi bizottsága (2024)',
  JSLC00: 'Közös Könyvtári Bizottság', JSPR00: 'Közös Nyomdaügyi Bizottság', JSTX00: 'Közös Adóügyi Bizottság', SCNC00: 'A Szenátus nemzetközi kábítószer-ellenőrzési csoportja',
  SLET00: 'Etikai Különbizottság', SLIA00: 'Indiánügyi Bizottság', SLIN00: 'Hírszerzési Különbizottság', SPAG00: 'Idősügyi Különbizottság',
  SSAF00: 'Mezőgazdasági, Élelmezési és Erdészeti Bizottság', SSAP00: 'Előirányzati Bizottság', SSAS00: 'Fegyveres Erők Bizottsága', SSBK00: 'Bank-, Lakás- és Városügyi Bizottság',
  SSBU00: 'Költségvetési Bizottság', SSCM00: 'Kereskedelmi, Tudományos és Közlekedési Bizottság', SSEG00: 'Energiaügyi és Természeti Erőforrások Bizottsága',
  SSEV00: 'Környezetvédelmi és Közmunkaügyi Bizottság', SSFI00: 'Pénzügyi Bizottság', SSFR00: 'Külkapcsolati Bizottság', SSGA00: 'Belbiztonsági és Kormányzati Ügyek Bizottsága',
  SSHR00: 'Egészségügyi, Oktatási, Munkaügyi és Nyugdíjbizottság', SSJU00: 'Igazságügyi Bizottság', SSRA00: 'Ügyrendi és Igazgatási Bizottság',
  SSSB00: 'Kisvállalkozási és Vállalkozásfejlesztési Bizottság', SSVA00: "Veteránügyi Bizottság",
};
const JOINT_PAIR = { EC00: 'JSEC00', IT00: 'JSTX00', JL00: 'JSLC00', JP00: 'JSPR00' };
const TYPES = { standing: 0, select: 1, 'special/select/other': 1, joint: 2, caucus: 3 };
// K sor: [kód, kamara, fajta (0 állandó, 1 külön- vagy egyéb, 2 közös, 3 csoport), angol név, magyar név, többségi helyek, kisebbségi helyek, elnök, rangidős kisebbségi tag, alelnök vagy társelnök, a közös bizottság másik kamarai fele]
// a helyarány a Képviselőházban a Clerk hivatalos aránya, a Szenátusban a felsorolt tagokból számolt (hivatalból tag nélkül); a képviselőházi rangidős kisebbségi tag a kisebbségi lista első helye
const K = [], KM = { c: [], p: [], sd: [], rk: [] };
const hc = json(path.join(CG, 'house_committees_119.json')), sc = json(path.join(CG, 'senate_committees_119.json'));
must(hc.committees.length === 27 && sc.committees.length === 27, 'a bizottságok száma megváltozott');
const rowOf = (b, what) => { if (!b) return -1; const p = byBio.get(b); must(p !== undefined, 'ismeretlen bizottsági tag: ' + what + ' ' + b); return p; };
for (const c of hc.committees) {
  must(c.type in TYPES && HU_COM[c.code], 'nincs magyar név vagy fajta: ' + c.code);
  const vice = c.members.filter((m) => /^Vice Chair/.test(m.role ?? '')).map((m) => m.bioguide);
  const ci = K.length; K.push([c.code, 'H', TYPES[c.type], c.name, HU_COM[c.code], c.ratio_majority, c.ratio_minority, rowOf(c.chair, c.code), rowOf(c.ranking_member, c.code), rowOf(vice[0], c.code), JOINT_PAIR[c.code] ?? '']);
  if (c.type !== 'joint' && (c.ratio_majority !== c.n_majority || c.ratio_minority !== c.n_minority)) rec('K119', c.code, 'helyarány', `hivatalos arány: ${c.ratio_majority}/${c.ratio_minority}`, `felsorolt tagok: ${c.n_majority}/${c.n_minority}`);
  for (const m of c.members) { must(m.side === 'majority' || m.side === 'minority', 'ismeretlen oldal: ' + c.code); KM.c.push(ci); KM.p.push(rowOf(m.bioguide, c.code)); KM.sd.push(m.side === 'majority' ? 0 : 1); KM.rk.push(m.rank); }
}
const N_KH = K.length, N_KMH = KM.c.length;
for (const c of sc.committees) {
  must(c.type in TYPES && HU_COM[c.code] && c.majority_party === 'R', 'nincs magyar név, fajta vagy többségi párt: ' + c.code);
  const pos = (re) => c.members.filter((m) => re.test(m.position)).map((m) => m.bioguide);
  const chair = pos(/^(Chairman|Cochairman)$/), vice = pos(/^Vice Chairman$/), rank = pos(/^Ranking$/);
  const act = c.members.filter((m) => m.position !== 'Ex Officio');
  const maj = act.filter((m) => m.party === 'R').length, min = act.length - maj;
  const ci = K.length; K.push([c.code, 'S', TYPES[c.type], c.name, HU_COM[c.code], maj, min, rowOf(chair[0], c.code), rowOf(rank[0], c.code), rowOf(vice[0] ?? chair[1], c.code), Object.keys(JOINT_PAIR).find((k) => JOINT_PAIR[k] === c.code) ?? '']);
  for (const m of c.members) { KM.c.push(ci); KM.p.push(rowOf(m.bioguide, c.code)); KM.sd.push(m.position === 'Ex Officio' ? 2 : m.party === 'R' ? 0 : 1); KM.rk.push(0); }
}
must(K.length === 54, 'nem 54 bizottsági sor');

// ---------------------------------------------------------------- vezetői posztok
// kulcs: a motor vezetői kulcsa, ahol van (spk, hmaj, hwh, hmin, smaj, swh, smin, ppt), kiegészítve: pos a Szenátus elnöke, hmwh és smwh a kisebbségi helyettes
// LT sor: [kulcs, kamara, pártoldal (D, R vagy üres), magyar megnevezés]
const LEAD = {
  'H|Speaker of the House': ['spk', '', 'a Képviselőház elnöke'], 'H|Majority Leader': ['hmaj', '', 'képviselőházi többségi vezető'], 'H|Majority Whip': ['hwh', '', 'képviselőházi többségi frakcióvezető-helyettes (whip)'],
  'H|Minority Leader': ['hmin', '', 'képviselőházi kisebbségi vezető'], 'H|Minority Whip': ['hmwh', '', 'képviselőházi kisebbségi frakcióvezető-helyettes (whip)'],
  'H|Republican Conference Chair': ['hrcc', 'R', 'a képviselőházi republikánus frakció (Konferencia) elnöke'], 'H|Republican Conference Vice Chair': ['hrcv', 'R', 'a képviselőházi republikánus frakció alelnöke'],
  'H|Republican Conference Secretary': ['hrcs', 'R', 'a képviselőházi republikánus frakció titkára'], 'H|Republican Policy Committee Chair': ['hrpc', 'R', 'a képviselőházi Republikánus Politikai Bizottság elnöke'],
  'H|Democratic Caucus Chair': ['hdcc', 'D', 'a képviselőházi demokrata frakció elnöke'], 'H|Democratic Caucus Vice Chair': ['hdcv', 'D', 'a képviselőházi demokrata frakció alelnöke'],
  'H|Assistant Democratic Leader': ['hdal', 'D', 'a képviselőházi demokrata vezető helyettese'], 'H|Deputy to the Speaker': ['hdts', 'D', 'a házelnök helyettese'],
  'H|DCCC Chair': ['dccc', 'D', 'a Demokrata Kongresszusi Kampánybizottság (DCCC) elnöke'], 'H|NRCC Chair': ['nrcc', 'R', 'az Országos Republikánus Kongresszusi Bizottság (NRCC) elnöke'],
  'S|President of the Senate': ['pos', '', 'a Szenátus elnöke (az alelnök)'], 'S|President Pro Tempore': ['ppt', '', 'a Szenátus ideiglenes elnöke'],
  'S|Majority Leader': ['smaj', '', 'szenátusi többségi vezető'], 'S|Majority Whip': ['swh', '', 'szenátusi többségi frakcióvezető-helyettes (whip)'],
  'S|Minority Leader': ['smin', '', 'szenátusi kisebbségi vezető'], 'S|Minority Whip': ['smwh', '', 'szenátusi kisebbségi frakcióvezető-helyettes (whip)'],
  'S|Republican Conference Chair': ['srcc', 'R', 'a szenátusi republikánus frakció (Konferencia) elnöke'], 'S|Republican Conference Vice Chair': ['srcv', 'R', 'a szenátusi republikánus frakció alelnöke'],
  'S|Republican Policy Committee Chair': ['srpc', 'R', 'a szenátusi Republikánus Politikai Bizottság elnöke'], 'S|NRSC Chair': ['nrsc', 'R', 'az Országos Republikánus Szenátusi Bizottság (NRSC) elnöke'],
  'S|Democratic Steering Committee Chair': ['sdst', 'D', 'a szenátusi demokrata Irányító Bizottság elnöke'], 'S|Democratic Policy Committee Chair': ['sdpc', 'D', 'a szenátusi demokrata Politikai Bizottság elnöke'],
  'S|Democratic Communications Committee Chair': ['sdco', 'D', 'a szenátusi demokrata Kommunikációs Bizottság elnöke'], 'S|Democratic Communications Committee Vice Chair': ['sdcw', 'D', 'a szenátusi demokrata Kommunikációs Bizottság alelnöke'],
  'S|Democratic Caucus Vice Chair': ['sdcv', 'D', 'a szenátusi demokrata frakció alelnöke'], 'S|Democratic Outreach Chair': ['sdoc', 'D', 'a szenátusi demokrata kapcsolattartás vezetője'],
  'S|Democratic Outreach Vice Chair': ['sdov', 'D', 'a szenátusi demokrata kapcsolattartás helyettes vezetője'], 'S|Democratic Caucus Secretary': ['sdse', 'D', 'a szenátusi demokrata frakció titkára'],
  'S|Democratic Caucus Deputy Secretary': ['sdds', 'D', 'a szenátusi demokrata frakció helyettes titkára'], 'S|Democratic Chief Deputy Whip': ['sdcd', 'D', 'a szenátusi demokrata frakcióvezető-helyettes első helyettese'],
  'S|Democratic House Liaison': ['sdhl', 'D', 'a szenátusi demokraták képviselőházi összekötője'], 'S|Democratic Freshman Class Representative': ['sdfr', 'D', 'az új demokrata szenátorok képviselője'],
  // a lista végén áll, mert az L sorok a poszt sorszámára mutatnak; betöltőt csak a történelmi kezdőnapok táblája (history.json) ad hozzá
  'S|DSCC Chair': ['dscc', 'D', 'a Demokrata Szenátusi Kampánybizottság (DSCC) elnöke'],
};
const LT = Object.entries(LEAD).map(([k, v]) => [v[0], k[0], v[1], v[2]]);
must(new Set(LT.map((x) => x[0])).size === LT.length, 'kétszer szereplő vezetői kulcs');
const ltIdx = new Map(Object.keys(LEAD).map((k, i) => [k, i]));
// a hivatalos oldalak megnevezése → közös megnevezés
const OFF119 = {
  'H|Speaker of the House': 'H|Speaker of the House', 'H|Majority Leader': 'H|Majority Leader', 'H|Majority Whip': 'H|Majority Whip', 'H|Republican Conference Chair': 'H|Republican Conference Chair',
  'H|Republican Policy Committee Chair': 'H|Republican Policy Committee Chair', 'H|Minority Leader': 'H|Minority Leader', 'H|Minority Whip': 'H|Minority Whip', 'H|Democratic Caucus Chair': 'H|Democratic Caucus Chair',
  'H|Democratic Caucus Vice Chair': 'H|Democratic Caucus Vice Chair',
  'S|Vice President': 'S|President of the Senate', 'S|President Pro Tempore': 'S|President Pro Tempore', 'S|Senate Majority Leader': 'S|Majority Leader', 'S|Majority Whip': 'S|Majority Whip',
  'S|Republican Conference Chair': 'S|Republican Conference Chair', 'S|Republican Policy Committee Chair': 'S|Republican Policy Committee Chair', 'S|Vice Chair of the Republican Conference': 'S|Republican Conference Vice Chair',
  'S|Republican Senatorial Committee Chair': 'S|NRSC Chair', 'S|Democratic Leader Chair of the Conference': 'S|Minority Leader', 'S|Democratic Whip': 'S|Minority Whip',
  'S|Chair of Steering & Policy Committee': 'S|Democratic Steering Committee Chair', 'S|Chair of Strategic Communications Committee': 'S|Democratic Communications Committee Chair',
  'S|Vice Chair of the Conference': 'S|Democratic Caucus Vice Chair', 'S|Chair of Outreach': 'S|Democratic Outreach Chair', 'S|Democratic Conference Secretary': 'S|Democratic Caucus Secretary',
  'S|Vice Chair of Outreach': 'S|Democratic Outreach Vice Chair', 'S|Deputy Democratic Conference Secretary': 'S|Democratic Caucus Deputy Secretary',
};
// L sor: [kongresszus, poszt (LT sorszáma), személy, állapot, forrás]; állapot: 0 hivatalban (hivatalos névsor), 1 a frakció megválasztotta, 2 bejelentett jelölt (a kamara még nem szavazott), 3 megnevezett, a megválasztás módja nem dokumentált
const L = [];
const vance = execRow[execs.findIndex((p) => p.id.bioguide === 'V000137')]; must(vance >= 0, 'az alelnök sora hiányzik');
for (const x of h119.leadership) { const k = OFF119['H|' + x.post]; must(k && byBio.has(x.bioguide), 'ismeretlen képviselőházi poszt: ' + x.post); L.push([119, ltIdx.get(k), byBio.get(x.bioguide), 0, 'clerk']); }
const sl119 = json(path.join(CG, 'senate_leadership_119.json')).leadership;
for (const x of sl119) {
  if (/^(Standing Committees|Special, Select, and Other Committees|Senate-Elected Officers & Officials)$/.test(x.section)) continue; // a bizottsági elnökök a bizottsági táblában vannak; a tisztviselők nem tagok
  const k = OFF119['S|' + x.post]; must(k, 'ismeretlen szenátusi poszt: ' + x.post);
  const p = x.post === 'Vice President' ? vance : byBio.get(x.bioguide); must(p !== undefined && (x.post !== 'Vice President' || lastKey(x.name.split(',')[0]) === 'vance'), 'ismeretlen szenátusi vezető: ' + x.name);
  L.push([119, ltIdx.get(k), p, 0, 'senate']);
}
must(L.length === 9 + 19, 'a 119. Kongresszus vezetői sorai: ' + L.length);
// a bizottsági elnökök a Szenátus vezetői oldalán ↔ a bizottsági tagságok XML-je
for (const x of sl119) if (/Committees$/.test(x.section)) { const kk = K.filter((r) => r[1] === 'S' && r[7] === byBio.get(x.bioguide)); if (!kk.length) rec('K119', x.post, 'elnök', 'vezetői oldal: ' + x.name, 'bizottsági XML: más elnök'); }

// a 120. Kongresszus bejelentett vezetői (Wikipédia, harmadlagos): a házelnök és az ideiglenes szenátusi elnök megválasztása 2027. január 3-án lesz, kimenetele nem dokumentált
const WP120 = {
  'Senate Presiding Officers|President of the Senate': ['S|President of the Senate', 0],
  'Senate Majority (Democratic) Leadership|Majority Leader and Chair of the Senate Democratic Caucus': ['S|Majority Leader', 1], 'Senate Majority (Democratic) Leadership|Majority Whip': ['S|Majority Whip', 1],
  'Senate Majority (Democratic) Leadership|Chair of the Senate Democratic Steering Committee': ['S|Democratic Steering Committee Chair', 3], 'Senate Majority (Democratic) Leadership|Chair of the Democratic Communications Committee': ['S|Democratic Communications Committee Chair', 3],
  'Senate Majority (Democratic) Leadership|Chair of the Senate Democratic Policy Committee': ['S|Democratic Policy Committee Chair', 3], 'Senate Majority (Democratic) Leadership|Vice Chair of the Senate Democratic Caucus': ['S|Democratic Caucus Vice Chair', 3],
  'Senate Majority (Democratic) Leadership|Chair of Senate Democratic Outreach': ['S|Democratic Outreach Chair', 3], 'Senate Majority (Democratic) Leadership|Secretary of the Senate Democratic Caucus': ['S|Democratic Caucus Secretary', 3],
  'Senate Majority (Democratic) Leadership|Vice Chair of Senate Democratic Outreach': ['S|Democratic Outreach Vice Chair', 3], 'Senate Majority (Democratic) Leadership|Vice Chair of the Democratic Communications Committee': ['S|Democratic Communications Committee Vice Chair', 3],
  'Senate Majority (Democratic) Leadership|Deputy Secretaries of the Senate Democratic Caucus': ['S|Democratic Caucus Deputy Secretary', 3], 'Senate Majority (Democratic) Leadership|Majority Chief Deputy Whip': ['S|Democratic Chief Deputy Whip', 3],
  'Senate Majority (Democratic) Leadership|House Liaison': ['S|Democratic House Liaison', 3], 'Senate Majority (Democratic) Leadership|Freshman Class Representative': ['S|Democratic Freshman Class Representative', 3],
  'Senate Minority (Republican) Leadership|Minority Leader': ['S|Minority Leader', 1], 'Senate Minority (Republican) Leadership|Minority Whip': ['S|Minority Whip', 1],
  'Senate Minority (Republican) Leadership|Chair of the Senate Republican Conference': ['S|Republican Conference Chair', 1], 'Senate Minority (Republican) Leadership|Chair of the Senate Republican Policy Committee': ['S|Republican Policy Committee Chair', 1],
  'Senate Minority (Republican) Leadership|Vice Chair of the Senate Republican Conference': ['S|Republican Conference Vice Chair', 1], 'Senate Minority (Republican) Leadership|Chair of the National Republican Senatorial Committee': ['S|NRSC Chair', 3],
  'House Majority (Democratic) Leadership|Majority Leader and Chair of the House Democratic Steering and Policy Committee': ['H|Majority Leader', 1], 'House Majority (Democratic) Leadership|Majority Whip': ['H|Majority Whip', 1],
  'House Majority (Democratic) Leadership|Chair of the House Democratic Caucus': ['H|Democratic Caucus Chair', 1], 'House Majority (Democratic) Leadership|Assistant Democratic Leader and Assistant Speaker': ['H|Assistant Democratic Leader', 3],
  'House Majority (Democratic) Leadership|Vice Chair of the House Democratic Caucus': ['H|Democratic Caucus Vice Chair', 1], 'House Majority (Democratic) Leadership|Chair of the Democratic Congressional Campaign Committee': ['H|DCCC Chair', 3],
  'House Majority (Democratic) Leadership|Deputy to the Speaker of the United States House of Representatives': ['H|Deputy to the Speaker', 3],
  'House Minority (Republican) Leadership|Minority Leader': ['H|Minority Leader', 1], 'House Minority (Republican) Leadership|Minority Whip': ['H|Minority Whip', 1],
  'House Minority (Republican) Leadership|Chair of the House Republican Conference': ['H|Republican Conference Chair', 1], 'House Minority (Republican) Leadership|Vice Chair of the House Republican Conference': ['H|Republican Conference Vice Chair', 3],
  'House Minority (Republican) Leadership|Secretary of the House Republican Conference': ['H|Republican Conference Secretary', 3], 'House Minority (Republican) Leadership|Chair of the National Republican Congressional Committee': ['H|NRCC Chair', 3],
};
// a 120. Kongresszus tagjai névkulcs szerint (a vezetők és a csoportlisták azonosításához)
const mem120 = [...H120.p, ...D120.p, ...S120.p];
const mem120Set = new Set(mem120), cur120has = (p) => mem120Set.has(p);
const mem120ByKey = new Map(); for (const p of mem120) for (const f of nameForms(p)) for (const k of new Set([nkey(f), nkey2(f)])) { if (!mem120ByKey.has(k)) mem120ByKey.set(k, new Set()); mem120ByKey.get(k).add(p); }
const find120 = (name) => { const a = mem120ByKey.get(nkey(name)) ?? mem120ByKey.get(nkey2(name)); return a && a.size === 1 ? [...a][0] : -1; };
// a kutatási jegyzet 2.2 táblája: a személy sorának megbízhatósági betűje (A: a frakcióválasztást független hírforrás is közli; B: csak a Wikipédia táblája nevezi meg)
const NOTE = json(path.join(RES, 'facts-2026-notes.json'));
const resLead = NOTE.leadership120.posts.flatMap((r) => { must(/^[ABC]$/.test(r.conf), 'hibás megbízhatósági betű: ' + r.post); return r.holders.map((h) => [fold(h), r.conf]); });
must(NOTE.leadership120.posts.length === 19 && resLead.length === 28, 'a kutatási jegyzet vezetői táblája nem 19 sor: ' + resLead.length);
const resLetter = (p) => { const k = fold(people[p].n), ls = new Set(resLead.filter((r) => r[0] === k).map((r) => r[1])); must(ls.size <= 1, 'ellentmondó megbízhatósági betűk: ' + people[p].n); return [...ls][0] ?? ''; };
let tbd120 = 0;
for (const x of s120w.announced_leadership) {
  if (x.holder === 'TBD') { must(/^(President pro tempore|Speaker)$/.test(x.post), 'váratlan betöltetlen poszt: ' + x.post); tbd120++; continue; }
  const m = WP120[x.section + '|' + x.post]; must(m, 'ismeretlen bejelentett poszt: ' + x.section + ' | ' + x.post);
  const names = x.holder.replace(/\{\{[^}]*\}\}/g, '').replace(/\([^)]*\)/g, '').split(/,\s*and\s+|,\s*|\s+and\s+/).map((s) => s.trim()).filter(Boolean);
  for (const nm of names) {
    const p = x.post === 'President of the Senate' ? vance : find120(nm); must(p >= 0, 'a bejelentett vezető nem azonosítható: ' + nm);
    const st = p === vance ? 0 : resLetter(p) === 'A' ? 1 : 3; must(st === m[1], 'a bejelentett vezető állapota eltér a kutatási jegyzettől: ' + nm);
    L.push([120, ltIdx.get(m[0]), p, st, 'wp120']);
  }
}
must(tbd120 === 2, 'a házelnök és az ideiglenes szenátusi elnök sora nem „TBD”');
// a házelnök-jelöltek: a kutatási jegyzet 2.2 táblája (a demokrata frakció jelölése 2026. november 18-án; a republikánus jelölt a kisebbségi vezető)
must(NOTE.leadership120.speaker.electionDay === '2027-01-03', 'a házelnök-választás napja megváltozott a kutatási jegyzetben');
for (const who of ['D', 'R']) {
  const nm = NOTE.leadership120.speaker.nominees[who], p = find120(nm); must(p >= 0 && PAR[H120.q[H120.p.indexOf(p)]][0] === who, 'a házelnök-jelölt nem azonosítható: ' + nm);
  L.push([120, ltIdx.get('H|Speaker of the House'), p, 2, 'research']);
}
must(NOTE.leadership120.presidentProTempore === 'not yet elected', 'az ideiglenes szenátusi elnökről szóló sor megváltozott');
for (const k of ['hmaj', 'hwh', 'hmin', 'hmwh', 'smaj', 'swh', 'smin', 'smwh']) must(L.filter((r) => r[0] === 120 && LT[r[1]][0] === k && r[3] === 1).length === 1, 'a 120. Kongresszus frakcióvezetői posztja hiányzik: ' + k);
must(L.filter((r) => r[0] === 120 && LT[r[1]][0] === 'spk').every((r) => r[3] === 2) && !L.some((r) => r[0] === 120 && LT[r[1]][0] === 'ppt'), 'a házelnök vagy az ideiglenes elnök megválasztottként szerepel');
// a korábbi vezetők (congress-legislators leadership_roles; hiányos: a Szenátus 2007-től, a Képviselőház 2011-től)
const LHT = [], LH = [];
for (const p of pcsv) if (p.leadership_roles && p.leadership_roles !== '[]' && byBio.has(p.bioguide)) for (const r of JSON.parse(p.leadership_roles)) {
  let ti = LHT.indexOf(r.title); if (ti < 0) { ti = LHT.length; LHT.push(r.title); }
  LH.push([ti, byBio.get(p.bioguide), day(r.start), r.end ? day(r.end) : 0, 0]);
}
LH.sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
// az előkészített tábla és a hivatalos névsor egyeztetése a ma is betöltött posztokon
// a congress-legislators megnevezése → vezetői kulcs (ahol egyértelmű; az „Assistant …” megnevezések a forrásban nem következetesek, ezek kulcs nélkül maradnak)
const LH_KEY = { 'Speaker of the House': 'spk', 'House Majority Leader': 'hmaj', 'House Majority Whip': 'hwh', 'House Minority Leader': 'hmin', 'House Minority Whip': 'hmwh',
  'Senate Majority Leader': 'smaj', 'Senate Majority Whip': 'swh', 'Senate Minority Leader': 'smin', 'Senate Minority Whip': 'smwh', 'President Pro Tempore of the Senate': 'ppt',
  'House Republican Conference Chair': 'hrcc', 'House Republican Conference Vice Chair': 'hrcv', 'House Republican Conference Secretary': 'hrcs', 'House Republican Policy Committee Chair': 'hrpc',
  'House Democratic Caucus Chair': 'hdcc', 'House Democratic Caucus Vice Chair': 'hdcv', 'Senate Republican Conference Chair': 'srcc', 'Senate Republican Conference Vice Chair': 'srcv',
  'Senate Republican Policy Committee Chair': 'srpc', 'Senate Republican Committee Chair': 'nrsc', 'Senate Democratic Steering Committee Chair': 'sdst', 'Senate Democratic Outreach Chair': 'sdoc',
  'Senate Democratic Outreach Vice Chair': 'sdov', 'Senate Democratic Conference Vice Chair': 'sdcv', 'Senate Democratic Conference Secretary': 'sdse', 'Senate Democratic Conference Deputy Secretary': 'sdds',
  'Senate Democratic Strategic Communications Committee Chair': 'sdco' };
for (const [title, key] of Object.entries(LH_KEY)) {
  must(LT.some((x) => x[0] === key) && LHT.includes(title), 'ismeretlen vezetői kulcs vagy megnevezés: ' + title);
  const open = LH.filter((r) => LHT[r[0]] === title && r[3] === 0).map((r) => r[1]).sort((x, y) => x - y), off = L.filter((r) => r[0] === 119 && LT[r[1]][0] === key).map((r) => r[2]).sort((x, y) => x - y);
  if (open.join() !== off.join()) rec('L119', title, 'betöltő', 'hivatalos névsor: ' + (off.map((p) => people[p].n).join(', ') || 'nincs ilyen poszt'), 'congress-legislators: ' + (open.map((p) => people[p].n).join(', ') || 'nincs nyitott sor'));
}
// a forrásban nyitva maradt sor lezárása, ha a személy 2026-12-31-én már nem tagja annak a kamarának: a vég az utolsó ottani ciklus vége
const lhFix = [];
for (const r of LH) if (r[3] === 0) {
  const sen = /^(Senate|President Pro Tempore)/.test(LHT[r[0]]) ? 1 : 0; must(sen || /House|Speaker/.test(LHT[r[0]]), 'a vezetői poszt kamarája nem állapítható meg: ' + LHT[r[0]]);
  if (!termOn(r[1], sen, D31)) { const lt = (termsOf.get(r[1]) ?? []).filter((t) => t.sen === sen).at(-1); must(lt && lt.e > r[2], 'a nyitott vezetői sor nem zárható le: ' + people[r[1]].n); r[3] = lt.e; r[4] = 1;
    lhFix.push(`A congress-legislators nyitva hagyott vezetői sora lezárva az utolsó képviselőházi vagy szenátusi ciklus végével: ${people[r[1]].n}, ${LHT[r[0]]}, ${lt.raw.end}.`); }
}

// ---------------------------------------------------------------- dokumentált csoporttagság (Wikipédia-listák, harmadlagos)
const CAUC = [
  ['CPC', 'Congressional Progressive Caucus', 'Kongresszusi Progresszív Csoport', 'D'], ['NDC', 'New Democrat Coalition', 'Új Demokrata Koalíció', 'D'], ['BDC', 'Blue Dog Coalition', 'Blue Dog Koalíció', 'D'],
  ['RSC', 'Republican Study Committee', 'Republikánus Tanulmányi Bizottság', 'R'], ['HFC', 'House Freedom Caucus', 'Szabadság Csoport (Freedom Caucus)', 'R'],
  ['RGG', 'Republican Governance Group', 'Republikánus Kormányzási Csoport', 'R'], ['PSC', 'Problem Solvers Caucus', 'Problémamegoldók Csoportja', ''],
];
const cauRows = csv(path.join(RES, 'facts-federal-2026-data/caucus_members_wikipedia.csv')); must(cauRows.length === 522, 'a csoportlista nem 522 sor');
// a kutatási jegyzet 6. táblájából: a 119. Kongresszusbeli létszám a Wikipédia szerint és a 120.-ra bejelentett létszám (0 = nincs adat)
// CA sor: [kód, angol név, magyar név, pártoldal, létszám a 119. Kongresszusban (Wikipédia), a 120.-ra bejelentett létszám (0 = nincs adat), a taglistát a csoport maga közzéteszi-e, a Wikipédia-szócikk változatszáma]
const CA = CAUC.map(([code, en, hu, side]) => {
  const c = NOTE.caucuses.find((x) => x.code === code); must(c && c.name === en && c.n119 > 0 && c.wikipediaRevision > 0, 'a csoport sora hiányzik a kutatási jegyzetből: ' + code);
  return [code, en, hu, side, c.n119, c.n120, c.listPublic ? 1 : 0, c.wikipediaRevision];
});
// azonosítás név szerint azok között, akiknek a 119. Kongresszus idején volt ciklusuk, vagy a 120. megválasztott tagjai;
// a kutatási tábla helymegjelölése (seat_120th) csak a többértelmű nevek feloldására és ellenőrzésre szolgál
const mem119 = [...H119.p, ...D119.p, ...S119.p].filter((p) => p >= 0);
const C119_START = day('2025-01-03');
const cauCand = new Set([...mem119, ...mem120]); for (const t of termRows) if (t.e > C119_START) cauCand.add(t.p);
const candKey = new Map(), candKey2 = new Map();
for (const p of cauCand) for (const f of nameForms(p)) for (const [m, k] of [[candKey, nkey(f)], [candKey2, nkey2(f)]]) { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(p); }
// kézzel átnézett becenevek, amelyek egyik névalakkal sem egyeznek (érték: bioguide)
const CAU_ALIAS = { 'Joe Morelle': 'M001206', 'Dave Joyce': 'J000295', 'Tom Kean Jr.': 'K000398' };
const stFull = new Map(SP.st.map((s, i) => [s.name, i]));
const CM = [], cauMiss = [], cauOut = [];
for (const r of cauRows) {
  const ci = CAUC.findIndex((c) => c[0] === r.caucus); must(ci >= 0, 'ismeretlen csoport: ' + r.caucus);
  const nm = r.member_as_listed_on_wikipedia;
  let seatP = -1;
  if (r.seat_120th) {
    const m = /^(.*)-(\d+|AL)$/.exec(r.seat_120th); must(m, 'hibás hely: ' + r.seat_120th); const st = stFull.get(m[1]) ?? stByName.get(m[1]); must(st !== undefined, 'ismeretlen tagállam: ' + m[1]);
    seatP = r.voting_member === 'no' ? D120.p[delIdx.get(SP.st[st].fips)] : H120.p[cd120Idx.get(SP.st[st].fips + (m[2] === 'AL' ? '00' : m[2].padStart(2, '0')))]; must(seatP !== undefined && seatP >= 0, 'a csoporttag helye nem azonosítható: ' + r.seat_120th);
  }
  let p = -1;
  if (CAU_ALIAS[nm]) { p = byBio.get(CAU_ALIAS[nm]); must(p !== undefined && cauCand.has(p) && lastKey(people[p].n) === lastKey(nm), 'hibás kézi azonosítás: ' + nm); }
  else { const a = candKey.get(nkey(nm)) ?? candKey2.get(nkey2(nm)); if (a && a.size === 1) p = [...a][0]; else if (a && a.has(seatP)) p = seatP; }
  if (p < 0) { cauMiss.push(r.caucus + ': ' + nm); continue; }
  if (seatP >= 0 && seatP !== p) rec('CM', r.caucus, 'a tag helye a 120. Kongresszusban', `kutatási tábla: ${r.seat_120th} (ott megválasztva: ${people[seatP].n})`, `név szerint: ${people[p].n}${cur120has(p) ? '' : ', nem tagja a 120. Kongresszusnak'}`);
  else if (seatP < 0 && cur120has(p) && H120.p.includes(p)) rec('CM', r.caucus, 'a tag helye a 120. Kongresszusban', 'kutatási tábla: nincs a 120. Képviselőház névsorában', 'név szerint: ' + people[p].n + ', megválasztott képviselő');
  if (!cur120has(p) && !mem119.includes(p)) cauOut.push(r.caucus + ': ' + people[p].n);
  CM.push([ci, p]);
}
CM.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
must(new Set(CM.map((x) => x[0] + '-' + x[1])).size === CM.length, 'kétszer szereplő csoporttag');
must(cauMiss.length === 0, 'nem azonosítható csoporttag: ' + cauMiss.join('; '));
// a listákon szereplő megválasztott új tagok (a 120. Kongresszus tagjai, akik a 119.-ben nem szolgáltak): a kutatási jegyzet táblájában közölt szám
// és a Clerk megválasztott-listájával egyeztetett szám összevetése
const served119 = new Set(termRows.filter((t) => t.e > C119_START).map((t) => t.p));
const cauElect = CAUC.map((c, ci) => CM.filter((x) => x[0] === ci && cur120has(x[1]) && !served119.has(x[1])).length);
CAUC.forEach(([code], ci) => {
  const n = NOTE.caucuses.find((x) => x.code === code).representativesElectListed; if (n === undefined) return;
  if (n !== cauElect[ci]) rec('CM', code, 'megválasztott új tagok száma a listán', 'kutatási jegyzet: ' + n, 'név szerint, a Clerk megválasztott-listájával egyeztetve: ' + cauElect[ci]);
});

// ---------------------------------------------------------------- elnökök és alelnökök 1789–2029
const EXT = [];
execs.forEach((p, i) => { for (const t of p.terms) { must(t.type === 'prez' || t.type === 'viceprez', 'ismeretlen tisztség: ' + t.type); EXT.push({ p: execRow[i], t: t.type === 'prez' ? 0 : 1, q: parIdx(t.party), s: day(t.start), e: day(t.end), h: { election: 0, succession: 1, appointment: 2 }[t.how] }); must(EXT.at(-1).h !== undefined, 'ismeretlen mód: ' + t.how); } });
EXT.sort((a, b) => a.t - b.t || a.s - b.s);
must(EXT.length === 131 && EXT.filter((x) => x.t === 0).length === 69, 'az elnöki és alelnöki ciklusok száma nem 69 + 62');
for (let i = 1; i < EXT.length; i++) if (EXT[i].t === EXT[i - 1].t) must(EXT[i - 1].e <= EXT[i].s, 'átfedő elnöki ciklus');
for (let i = 1; i < 69; i++) must(EXT[i - 1].e === EXT[i].s, 'hézag az elnökök sorában');
must(EXT[0].s === day('1789-04-30') && EXT[68].e === day('2029-01-20') && EXT[130].e === day('2029-01-20'), 'az elnöki sor nem 1789-től 2029-ig tart');
/** az elnöki ciklus az adott napon */
const presOn = (d) => EXT.find((x) => x.t === 0 && x.s <= d && d < x.e);

// ---------------------------------------------------------------- kormány
// CP sor: [kód, angol megnevezés (a törvény szerinti), magyar megnevezés, hely az utódlási sorban a minisztériumok között (0 = nincs benne), kabinetrangú, de nem minisztérium vezetője]
const CP = [
  ['DOS', 'Secretary of State', 'külügyminiszter'], ['TREAS', 'Secretary of the Treasury', 'pénzügyminiszter'], ['DOD', 'Secretary of Defense', 'védelmi miniszter'], ['DOJ', 'Attorney General', 'igazságügyi miniszter (legfőbb ügyész)'],
  ['DOI', 'Secretary of the Interior', 'belügyminiszter'], ['USDA', 'Secretary of Agriculture', 'mezőgazdasági miniszter'], ['DOC', 'Secretary of Commerce', 'kereskedelmi miniszter'], ['DOL', 'Secretary of Labor', 'munkaügyi miniszter'],
  ['HHS', 'Secretary of Health and Human Services', 'egészségügyi és szociális miniszter'], ['HUD', 'Secretary of Housing and Urban Development', 'lakásügyi és városfejlesztési miniszter'], ['DOT', 'Secretary of Transportation', 'közlekedési miniszter'],
  ['DOE', 'Secretary of Energy', 'energiaügyi miniszter'], ['ED', 'Secretary of Education', 'oktatási miniszter'], ['VA', 'Secretary of Veterans Affairs', 'veteránügyi miniszter'], ['DHS', 'Secretary of Homeland Security', 'belbiztonsági miniszter'],
  ['WHCOS', 'White House Chief of Staff', 'a Fehér Ház kabinetfőnöke'], ['EPA', 'Administrator of the Environmental Protection Agency', 'a Környezetvédelmi Ügynökség (EPA) vezetője'],
  ['OMB', 'Director of the Office of Management and Budget', 'a Költségvetési Hivatal (OMB) igazgatója'], ['DNI', 'Director of National Intelligence', 'nemzeti hírszerzési igazgató'],
  ['CIA', 'Director of the Central Intelligence Agency', 'a Központi Hírszerző Ügynökség (CIA) igazgatója'], ['USTR', 'United States Trade Representative', 'kereskedelmi főképviselő'],
  ['SBA', 'Administrator of the Small Business Administration', 'a Kisvállalkozási Hivatal (SBA) vezetője'],
].map((r, i) => [...r, i < 15 ? i + 1 : 0, i < 15 ? 0 : 1]);
const cpIdx = new Map(CP.map((r, i) => [r[1], i]));
// a források megnevezése → törvény szerinti megnevezés
const TITLE_ALIAS = { 'Secretary of War': 'Secretary of Defense', 'Secretary of Treasury': 'Secretary of the Treasury', 'Secretary of Interior': 'Secretary of the Interior', 'Secretary of Health & Human Services': 'Secretary of Health and Human Services',
  'Secretary of Housing & Urban Development': 'Secretary of Housing and Urban Development', 'Administrator of the EPA': 'Administrator of the Environmental Protection Agency', 'Director of OMB': 'Director of the Office of Management and Budget',
  'Director of the CIA': 'Director of the Central Intelligence Agency', 'US Trade Representative': 'United States Trade Representative', 'Administrator of the SBA': 'Administrator of the Small Business Administration' };
const postOf = (title) => { const i = cpIdx.get(TITLE_ALIAS[title] ?? title); must(i !== undefined, 'ismeretlen kormányposzt: ' + title); return i; };

// a kormánytagok azonosítása a személytáblával: pontos névegyezés (ékezet, középső név, utótag nélkül), egyetlen jelölttel;
// az alábbi, kézzel átnézett kivétel egészíti ki (érték: bioguide): a szenátusi tábla „Richard Cheney” névalakja az alelnök sorához tartozik
const CAB_LINK = { 'Richard Cheney': 'C000344' };
const allByKey = new Map(), allByKey2 = new Map();
const indexPerson = (r) => { for (const f of nameForms(r)) { for (const [m, k] of [[allByKey, nkey(f)], [allByKey2, nkey2(f)]]) { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(r); } } };
for (let r = 0; r < people.length; r++) indexPerson(r);
const cabLinks = [], cabLoose = [];
/** a kormánytag (vagy jelölt) személysora; új személy, ha nincs egyértelmű egyezés */
function cabPerson(rawName, srcNote) {
  const name = fixSuffix(rawName).replace(/(?<!\b(?:Jr|Sr))\.$/, ''); // a forrás elírt záró pontja lemarad, a „Jr.” pontja megmarad
  if (name in CAB_LINK && CAB_LINK[name]) { const r = byBio.get(CAB_LINK[name]); must(r !== undefined && nameForms(r).some((f) => lastKey(f) === lastKey(name)), 'hibás kézi azonosítás: ' + name); cabLinks.push(name + ' = ' + people[r].n + ' [' + CAB_LINK[name] + '] (kézi)'); return r; }
  const a = allByKey.get(nkey(name));
  if (!(name in CAB_LINK) && a && a.size === 1) { const r = [...a][0]; if (people[r].src !== 4) cabLinks.push(name + ' = ' + people[r].n + (people[r].g ? ' [' + people[r].g + ']' : '') + ' (' + srcNote + ')'); return r; }
  if (!(name in CAB_LINK)) { const b = allByKey2.get(nkey2(name)); if ((a && a.size > 1) || (b && [...b].some((r) => people[r].src !== 4))) cabLoose.push(name + ' ~ ' + [...new Set([...(a ?? []), ...(b ?? [])])].map((r) => people[r].n + (people[r].g ? ' [' + people[r].g + ']' : '')).join('; ')); }
  if (a) for (const r of a) if (people[r].src === 4 && people[r].n === name) return r;
  const r = addPerson({ n: name, src: 4, cs: srcNote }); indexPerson(r); return r;
}
// a csak kormánytagként szereplő személy kiírt forráskódja aszerint, hogy melyik forrás nevezte meg először: a Fehér Ház oldala (4),
// a Szenátus kabinetjelölési táblái (6), a Wikipédia kormányoldala a kutatási jegyzeten át (7, harmadlagos) vagy a poszt Wikipédia-oldala (8–12, harmadlagos)
const CAB_SRC = { 'Fehér Ház': 4, Szenátus: 6, 'kutatási jegyzet': 7, wpwhcos: 8, wpdci: 9, wpcia: 10, wpomb: 11, wpdni: 12 };
const srcOut = (p) => { if (p.src !== 4) return p.src; const c = CAB_SRC[p.cs]; must(c, 'ismeretlen forrás a kormánytagnál: ' + p.n); return c; };

// a hivatalban lévő kormány: a Fehér Ház oldala (21 tag) + a szenátusi megerősítések; a hivatalba lépés napja és a kabinetfőnök a kutatási jegyzet 3. táblájából (Wikipédia, harmadlagos)
const cabNow = json(path.join(EC, 'cabinet_2026-12.json')); must(cabNow.members.length === 21, 'a Fehér Ház oldalán nem 21 kormánytag szerepel');
const resCab = new Map();
for (const { office, holder, took, tookAlt, acting = '', confirmed = '', conf } of NOTE.cabinet2026) {
  must(took, 'a hivatalba lépés napja hiányzik: ' + office);
  if (tookAlt) rec('CAB', CP[postOf(office)][0], 'a hivatalba lépés napja', 'Wikipédia (Second cabinet of Donald Trump): ' + took, 'Wikipédia (Cabinet of the United States): ' + tookAlt);
  resCab.set(postOf(office), { holder, took, acting, conf: confirmed, letter: conf });
}
must(resCab.size === 22, 'a kutatási jegyzet kormánytáblája nem 22 poszt: ' + resCab.size);
// CC sor: [poszt, személy, állapot, a szenátusi megerősítés napja (0 = nincs dokumentálva), igen, nem, a hivatalba lépés napja (Wikipédia; 0 = nincs), megbízottként ettől a naptól (Wikipédia; 0 = nem volt),
//          a Fehér Ház oldalán használt megnevezés, ha eltér a törvény szerintitől, a betöltő forrása, a megerősítés napjának forrása]
// állapot: 0 a Szenátus megerősítette (dokumentált nap), 1 hivatalban van, a megerősítés napja nincs az előkészített forrásokban, 2 kinevezett, szenátusi megerősítés nélkül betölthető poszt
const CC = new Array(22).fill(null);
for (const m of cabNow.members) {
  const pi = postOf(m.title), r = resCab.get(pi); must(!CC[pi] && r, 'kétszer szereplő vagy hiányzó poszt: ' + m.title);
  const p = cabPerson(m.name, 'Fehér Ház');
  if (lastKey(r.holder) !== lastKey(m.name)) rec('CAB', CP[pi][0], 'betöltő', 'Fehér Ház: ' + m.name, 'Wikipédia (kutatási jegyzet): ' + r.holder);
  else if (nkey(r.holder) !== nkey(m.name)) rec('CAB', CP[pi][0], 'névalak', 'Fehér Ház: ' + m.name, 'Wikipédia (kutatási jegyzet): ' + r.holder);
  if (m.senate_confirmed && r.conf && r.conf !== m.senate_confirmed) rec('CAB', CP[pi][0], 'megerősítés napja', 'Szenátus: ' + m.senate_confirmed, 'Wikipédia (kutatási jegyzet): ' + r.conf);
  must((pi < 15) === (m.kind === 'executive department head') && (pi >= 15 || m.succession_rank_among_departments === pi + 1) && (pi >= 15 || m.senate_confirmed), 'a kormánytag besorolása eltér: ' + m.title);
  must(!r.took || !m.senate_confirmed || (day(r.took) - day(m.senate_confirmed) >= 0 && day(r.took) - day(m.senate_confirmed) <= 5), 'a hivatalba lépés napja nem illik a megerősítéshez: ' + m.title);
  const conf = m.senate_confirmed ?? r.conf;
  CC[pi] = [pi, p, conf ? 0 : 1, day0(conf), m.yeas ?? -1, m.nays ?? -1, day0(r.took), day0(r.acting), /War/.test(m.title) ? m.title : '', 'wh', m.senate_confirmed ? 'sencab' : r.conf ? 'wpcab' : ''];
}
{ const pi = postOf('White House Chief of Staff'), r = resCab.get(pi); must(!CC[pi] && r.letter === 'A', 'a kabinetfőnök sora megváltozott'); CC[pi] = [pi, cabPerson(r.holder, 'kutatási jegyzet'), 2, 0, -1, -1, day0(r.took), 0, '', 'wpcab', '']; }
must(CC.every(Boolean), 'hiányzó kormányposzt');

// a kormány története 1977–2026: a Szenátus kabinetjelölési táblái (csak a 15 minisztérium; távozási nap nincs a forrásban)
const cabHist = csv(path.join(EC, 'cabinet_nominations_1977_2026.csv')); must(cabHist.length === 241, 'a kabinetjelölések táblája nem 241 sor');
const ADM = [['Jimmy Carter', '1977-01-20'], ['Ronald Reagan', '1981-01-20'], ['George H. W. Bush', '1989-01-20'], ['Bill Clinton', '1993-01-20'], ['George W. Bush', '2001-01-20'], ['Barack Obama', '2009-01-20'], ['Donald J. Trump (45)', '2017-01-20'], ['Joseph R. Biden Jr.', '2021-01-20'], ['Donald J. Trump (47)', '2025-01-20']];
const admPres = ADM.map(([label, start]) => { const t = presOn(day(start)); must(t && t.s === day(start) && lastKey(people[t.p].n) === lastKey(label.replace(/\s*\(\d+\)$/, '')), 'a kormányzat elnöke nem azonosítható: ' + label); return [t.p, t.s]; });
// CH sor: [kormányzat, poszt, személy, a bejelentés napja, a szenátusi döntés napja, eredmény, igen, nem, a szavazás módja, a forrás lábjegyzetjele]
// eredmény: 1 megerősítve, 2 elutasítva, 3 visszavonva (nappal), 4 visszaküldve az elnöknek, 5 az előző kormányzat idején ugyanerre a posztra megerősítve, hivatalban maradt,
//           0 a táblában nincs megerősítés (visszavont jelölés, megbízott vagy szünetben kinevezett vezető – a forrás lábjegyzete szerint)
const CH = [], cabFix = [];
for (const r of cabHist) {
  const ai = ADM.findIndex((a) => a[0] === r.administration); must(ai >= 0, 'ismeretlen kormányzat: ' + r.administration);
  let names = [r.nominee], conf = r.confirmed;
  if (r.nominee === 'Marty Walsh Julie Su') { names = ['Marty Walsh', 'Julie Su']; cabFix.push('Biden, munkaügy: az összevont „Marty Walsh Julie Su” cella két sorra bontva; Julie Su sorában nincs dátum (az előkészített tábla csak az első sor dátumait tartalmazza)'); }
  if (conf === '3021-02-23') { must(r.nominee === 'Tom Vilsack' && r.vote_raw.startsWith('92-7'), 'váratlan 3021-es dátum'); conf = '2021-02-23'; cabFix.push('Biden, mezőgazdaság: Tom Vilsack megerősítésének napja a forrásban „Feb 23, 3021” – nyilvánvaló elírás, 2021-02-23-ra javítva (a 117. Kongresszus 63. számú név szerinti szavazása)'); }
  names.forEach((nm, j) => {
    const acting = /\(acting\)/.test(nm), p = cabPerson(nm.replace(/\s*\(acting\)/, ''), 'Szenátus');
    const cr = j ? '' : r.confirmed_raw, res = j ? 0 : /^Disapproved/.test(cr) ? 2 : /^Withdrawn/.test(cr) ? 3 : /^Returned/.test(cr) ? 4 : conf ? 1 : 0;
    const vt = j ? 0 : { 'roll call': 1, 'voice vote': 2, UC: 3, '': 0 }[r.vote_type]; must(vt !== undefined, 'ismeretlen szavazási mód: ' + r.vote_type);
    CH.push([ai, postOf(r.office), p, j ? 0 : day0(r.announced), j ? 0 : day0(conf), res, j || r.yeas === '' ? -1 : +r.yeas, j || r.nays === '' ? -1 : +r.nays, vt, (j ? '' : r.footnote) + (acting ? 'a' : '')]);
    const t = CH.at(-1); must(t[4] === 0 || (t[4] >= admPres[ai][1] - 80 && t[4] < (admPres[ai + 1]?.[1] ?? day('2029-01-20'))), 'a megerősítés napja kívül esik a kormányzat idején: ' + nm + ' ' + conf);
  });
}
for (const h of CH) if (h[5] === 0 && h[0] > 0 && CH.some((x) => x[0] === h[0] - 1 && x[1] === h[1] && x[2] === h[2] && x[5] === 1)) h[5] = 5;
must(CH.filter((x) => x[5] === 5).map((x) => people[x[2]].n).join('; ') === 'Richard Thornburgh; Lauro Cavazos Jr.; Nicholas Brady; Robert Gates', 'a hivatalban maradt miniszterek köre eltér: ' + CH.filter((x) => x[5] === 5).map((x) => people[x[2]].n).join('; '));
must(CH.length === 242 && CH.filter((x) => x[5] === 1).length === 221, 'a kormánytörténet sorai: ' + CH.length + ', megerősítve: ' + CH.filter((x) => x[5] === 1).length);
// a hivatalban lévő miniszterek megerősítése szerepel a történeti táblában is
for (const c of CC) if (c[0] < 15) must(CH.some((h) => h[0] === 8 && h[1] === c[0] && h[2] === c[1] && h[4] === c[3] && h[5] === 1), 'a hivatalban lévő miniszter hiányzik a történeti táblából: ' + CP[c[0]][0]);

// ---------------------------------------------------------------- Legfelsőbb Bíróság 1789–2026
const jus = json(path.join(EC, 'justices.json')).justices; must(jus.length === 121, 'a bírák táblája nem 121 sor');
// közismert névalak és születési év: a Wikipédia bírólistája (harmadlagos), a sorszám (wikipedia_no) szerint
const wj = json(path.join(RAW, 'executive-courts-ec/wikipedia/List_of_justices_of_the_Supreme_Court_of_the_United_States.json')).parse;
const WJ_REV = wj.revid, wjRows = new Map();
for (const chunk of wj.text.split(/<tr[\s>]/)) {
  const no = /^[^>]*>?\s*<td>(?:<b>)?(\d+)(?:<\/b>)?\s*<\/td>/.exec(chunk); if (!no) continue;
  const nm = /class="fn"><a [^>]*>([^<]+)<\/a>/.exec(chunk), yr = nm && /\((?:born\s+)?(\d{4})(?:[–-]\d{4})?\)/.exec(chunk.slice(nm.index)); // az évszám a név után áll (a képfájlok nevében is van évszám)
  if (nm && yr && !wjRows.has(+no[1])) wjRows.set(+no[1], { n: nm[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&'), b: +yr[1] });
}
must(wjRows.size === 116, 'a Wikipédia bírólistájából kiolvasott személyek száma: ' + wjRows.size);
const jusRow = new Map(), SCT = [];
const presByLast = (label, d) => { const t = presOn(d); must(t && lastKey(people[t.p].n) === lastKey(label.split(',')[0]), 'a kinevező elnök nem azonosítható: ' + label + ' ' + d); return t; };
const SEAT = (s) => { if (s === 'CJ') return 0; const m = /^AJ(\d+)$/.exec(s); must(m && +m[1] >= 1 && +m[1] <= 10, 'ismeretlen bírói hely: ' + s); return +m[1]; };
for (const j of [...jus].sort((a, b) => (a.oath < b.oath ? -1 : a.oath > b.oath ? 1 : a.wikipedia_no - b.wikipedia_no))) {
  const w = wjRows.get(j.wikipedia_no); must(w && lastKey(w.n.replace(/ II$/, '')) === lastKey(j.last), 'a bíró Wikipédia-sora nem egyezik: ' + j.name_raw);
  const formal = fixSuffix((j.given + ' ' + j.last).replace(/^(.*?),\s*(Jr\.)\s+(.*)$/, '$1 $3 $2'));
  must(day(j.oath) - day(w.b + '-07-01') > 30 * 365 && day(j.oath) - day(w.b + '-07-01') < 72 * 365, 'valószínűtlen születési év: ' + j.name_raw);
  if (!jusRow.has(j.wikipedia_no)) {
    // William Howard Taft elnök és főbíró ugyanaz a személy: a teljes név egyezik az elnökök táblájával
    const ex = execs.findIndex((p) => [p.name.first, p.name.middle, p.name.last].filter(Boolean).join(' ') === formal);
    if (ex >= 0) { must(formal === 'William Howard Taft' && people[execRow[ex]].b === w.b, 'váratlan egyezés az elnökök táblájával: ' + formal); jusRow.set(j.wikipedia_no, execRow[ex]); }
    else jusRow.set(j.wikipedia_no, addPerson({ n: w.n, f: formal, b: w.b, src: 5 }));
  }
  const nomD = j.nominated ? day(j.nominated) : day(j.oath), by = presByLast(j.appointed_by, nomD);
  SCT.push({ p: jusRow.get(j.wikipedia_no), seat: SEAT(j.seat), by: by.p, bq: by.q, o: day(j.oath), e: j.service_end ? day(j.service_end) : 0, nm: day0(j.nominated), cf: day0(j.confirmed), y: j.yeas ?? -1, n: j.nays ?? -1, om: ' abc'.indexOf(j.oath_source_mark || ' ') });
  must(SCT.at(-1).om >= 0 && (SCT.at(-1).e === 0 || SCT.at(-1).e >= SCT.at(-1).o), 'hibás bírói sor: ' + j.name_raw);
}
must(jusRow.size === 116, 'a bírák száma nem 116');
const sitting = SCT.filter((x) => x.e === 0);
must(sitting.length === 9 && sitting.filter((x) => x.seat === 0).length === 1 && new Set(sitting.map((x) => x.seat)).size === 9, 'nem kilenc hivatalban lévő bíró van kilenc külön helyen');
must(sitting.filter((x) => x.bq === PR_).length === 6 && sitting.filter((x) => x.bq === PD).length === 3, 'a hivatalban lévő bírák kinevezőinek pártja nem 6 R / 3 D');
// helyenként nincs átfedés
for (let s = 0; s <= 10; s++) { const c = SCT.filter((x) => x.seat === s); for (let i = 1; i < c.length; i++) must(c[i - 1].e !== 0 && c[i - 1].e <= c[i].o, 'átfedő bírói megbízatás a(z) ' + s + '. helyen'); }

// ---------------------------------------------------------------- függőben lévő dokumentált változások (alapértelmezett kezdet: 2027-01-01)
const rowByName = (name) => { const a = allByKey.get(nkey(name)); must(a && a.size === 1, 'a személy nem azonosítható: ' + name); return [...a][0]; };
/** Tennessee: a megüresedés napja a kormányzói beiktatás napja (a kutatási kormányzótábla és a Wikidata egyezően 2027-01-16; a people-state.json is ezt a napot hordozza). */
const TN_DAY = csv(path.join(RES, 'facts-states-2026.governors.csv')).find((r) => r.abbr === 'TN'); must(TN_DAY && TN_DAY.winner_2026 === 'Marsha Blackburn' && TN_DAY.next_term_starts === '2027-01-16', 'a tennessee-i kormányzó beiktatásának napja megváltozott');
const mnT = NOTE.transitions['S:MN-1'], tnT = NOTE.transitions['S:TN-1'];
must(mnT.holder === 'Amy Klobuchar' && mnT.vacated === '2027-01-03' && mnT.appointee === 'Kelly Morrison' && mnT.appointeeSeat === 'MN-3' && mnT.swornIn === '2027-01-04' && mnT.specialElection === '2027-11-02', 'a minnesotai változás sora megváltozott a kutatási jegyzetben');
must(tnT.holder === 'Marsha Blackburn' && tnT.vacatedExpected === '2027-01-17' && !tnT.appointee, 'a tennessee-i változás sora megváltozott a kutatási jegyzetben');
const klob = rowByName('Amy Klobuchar'), morr = byBio.get('M001234'), blac = rowByName('Marsha Blackburn');
const mnSeat = senSeatIdx.get(stIdx.get('MN') + '-1'), tnSeat = senSeatIdx.get(stIdx.get('TN') + '-1'), mn3 = cd120Idx.get(fipsOf.get('MN') + '03');
must(S120.p[mnSeat] === klob && S120.p[tnSeat] === blac && H120.p[mn3] === morr, 'a függő változások személyei nem a várt helyeken ülnek');
// PEND sor: [nap, fajta, kulcs, tisztségkulcs, művelet, személy, állapot, megbízhatóság betűje, forrás]
// állapot: doc = eldőlt és dokumentált; ann = bejelentett (harmadlagos forrás); exp = várható, de nem eldöntött (a motor szimulálhatja)
const PEND = [
  [day('2027-01-03'), 'congress', 'c120', '', 'convene', -1, 'doc', 'A', 'clerk120'],
  [day('2027-01-03'), 'seat', 's-mn1-out', 'S:MN-1', 'vacate', klob, 'ann', 'B', 'wp120'],
  [day('2027-01-04'), 'seat', 's-mn1-in', 'S:MN-1', 'appoint', morr, 'ann', 'B', 'wp120'],
  [day('2027-01-04'), 'seat', 'h-mn3-out', 'H:MN-3', 'vacate', morr, 'ann', 'B', 'wp120'],
  [day(TN_DAY.next_term_starts), 'seat', 's-tn1-out', 'S:TN-1', 'vacate', blac, 'exp', 'C', 'wp120'],
];
rec('PEND', 'S:TN-1', 'az üresedés napja', 'kormányzói beiktatás (kutatási kormányzótábla, Wikidata): ' + TN_DAY.next_term_starts, 'kutatási jegyzet a szenátusi helyekről: ' + tnT.vacatedExpected);
// a kinevezett szenátor helyére kiírt időközi választás: [szenátusi hely sorszáma, nap]
const SPEC = [[mnSeat, day('2027-11-02')]];
{ const rr = csv(path.join(RES, 'facts-federal-2026-data/house_120th_roster.csv')).find((r) => r.state === 'Minnesota' && r.district === '3'); must(rr && nkey(rr.member) === 'kelly morrison', 'MN-3 sora hiányzik');
  if (NOTE.transitions['H:MN-3'].rosterNoteUntil === '2027-01-03') rec('PEND', 'H:MN-3', 'az üresedés napja', 'Wikipédia-névsor megjegyzése: 2027-01-03-ig tag', 'kutatási jegyzet: 2027-01-04-én lép át a Szenátusba'); }

// ---------------------------------------------------------------- Puerto Rico négyéves képviselői ciklusa
// Puerto Rico képviselője (Resident Commissioner) négyéves ciklust tölt. A congress-legislators kongresszusonként rögzíti (2025-01-03 → 2027-01-03),
// a Clerk megválasztott-listája minden helyen a 2026-os választás napját közli; a kutatási jegyzet szerint a hely 2026-ban nem volt választáson.
// LONG sora: [hely (435 + a küldötti hely sorszáma), a ciklus első napja, a négyéves ciklus vége (a kezdetből számolva)]
const LONG = [];
{ const i = delIdx.get(fipsOf.get('PR')), t = termRows[D119.t[i]], s = clerk120.get('D' + i);
  must(NOTE.puertoRicoCommissioner.termYears === 4 && NOTE.puertoRicoCommissioner.electedIn2026 === false, 'a Puerto Ricó-i képviselő négyéves ciklusáról szóló mondat megváltozott a kutatási jegyzetben');
  must(D119.p[i] >= 0 && D119.p[i] === D120.p[i] && t && t.raw.start === '2025-01-03' && t.raw.end === '2027-01-03' && s && s.elected === '2026-11-03', 'a Puerto Ricó-i hely adatai megváltoztak');
  LONG.push([435 + i, t.s, day('2029-01-03')]);
  rec('H120', 'D:PR', 'a ciklus', `Clerk (megválasztott-lista): megválasztva ${s.elected}; congress-legislators: a ciklus vége ${t.raw.end}`, 'kutatási jegyzet: négyéves ciklus, a hely 2026-ban nem volt választáson (a ciklus vége 2029-01-03)'); }

// ---------------------------------------------------------------- kabinetrangú posztok betöltői a történelmi kezdőnapokon, akiknek ez a posztja máshol nem szerepel a csomagban
// CE sor: [kezdőnap, poszt, személy, a hivatalba lépés napja, a szenátusi megerősítés napja (0 = nincs dokumentálva vagy nem kell hozzá), forrás]. A személyek a személytábla VÉGÉRE kerülnek: a korábbi sorszámok nem változnak.
const N_BEFORE_CE = people.length, CE = [];
// Akit a csomag más névalakkal már ismer (érték: a meglévő sor neve): nem kap új sort, a másik névalakja a valós nevek szűrője miatt a névváltozatok közé kerül. Születési évet nem kap, mert attól az állandó kulcsa megváltozna.
// Andy Card: a szócikke (wpbio, 1387409732) szerint ugyanő volt 1992–1993-ban közlekedési miniszter; a szenátusi tábla „Andrew Card, Jr.” néven sorolja fel.
const CE_SAME = { 'Andy Card': 'Andrew Card Jr.' };
{ let h = 0x811c9dc5; for (const c of people.map((p) => p.n).join('|')) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
  must(N_BEFORE_CE === 2303 && h === 457634522, 'a személytábla korábbi sorai megváltoztak: ' + N_BEFORE_CE + ' ' + h); }
{ const rows = csv(path.join(STAGE, 'hist/federal/cabinet.csv')).filter((r) => r.flags.split(';').includes('not_in_pack')); must(rows.length === 8, 'nem nyolc kabinetrangú betöltő: ' + rows.length);
  const bio = csv(path.join(EC, 'cabinet_rank_persons.csv')); must(bio.length === 8 && bio.every((b) => /^19\d\d$/.test(b.born)), 'a nyolc betöltő születési éve');
  const SRC_CE = { 'wp-cia-dci': 'wpdci', 'wp-cia': 'wpcia', 'wp-omb': 'wpomb', 'wp-dni': 'wpdni', 'wp-whcos': 'wpwhcos' };
  for (const r of rows) {
    const pi = CP.findIndex((x) => x[0] === r.post), s = SRC_CE[r.source.split(';').find((x) => x.startsWith('wp-'))]; must(pi >= 15 && s && (r.status === 'in_office' || r.status === 'continuing') && !r.person_key, 'váratlan kabinetsor: ' + r.post + ' ' + r.start);
    const n = people.length, same = CE_SAME[r.name], hit = same ? people.map((x, i) => (x.n === same ? i : -1)).filter((i) => i >= 0) : [], b = bio.find((x) => x.name === r.name); must(b, 'nincs születési év: ' + r.name); let p;
    if (same) { must(hit.length === 1 && !people[hit[0]].f && !people[hit[0]].b, 'a más névalakkal szereplő betöltő sora megváltozott: ' + same); p = hit[0]; people[p].f = r.name; }
    else { p = cabPerson(r.name, s); must(p === n, 'a betöltő már szerepel a személytáblában: ' + r.name); people[p].b = +b.born; }
    must(day(r.in_office_since) <= day(r.start) && (!r.confirmed || day(r.confirmed) <= day(r.in_office_since)), 'a hivatalba lépés napja nem illik a kezdőnaphoz: ' + r.name);
    CE.push([day(r.start), pi, p, day(r.in_office_since), day0(r.confirmed), s]);
  } }
must(people.length === N_BEFORE_CE + 7 && CE.length === 8, 'hét új személy, nyolc betöltő');

// ---------------------------------------------------------------- a formális névalak megtartása és a hiányok
const reduce = (name) => { const t = nkey(name).split(' '); return t.length < 2 ? t[0] : t[0] + ' ' + t[t.length - 1]; };
for (const p of people) { p.a = p.f && p.f !== p.n && (p.src >= 3 || reduce(p.f) !== reduce(p.n)) ? p.f : ''; }
// DW-NOMINATE pótlása és a kongresszusonkénti Nokken–Poole-pontszám (első dimenzió) a Voteview nyers tagtáblájából, bioguide-azonosító alapján.
// Csak a képviselőházi és szenátusi sorok számítanak (az elnökök saját Voteview-sorai a támogatott szavazásokból készülnek, azok nem kellenek).
const NP = { n: new Array(people.length).fill(0), c: [], v: [] }; let vvFill = 0;
{ const lines = fs.readFileSync(path.join(RAW, 'congress/voteview/HSall_members.csv'), 'utf8').split('\n'), h = lines[0].split(','), at = (k) => h.indexOf(k), nameAt = at('bioname'), byB = new Map();
  for (const l of lines.slice(1)) { if (!l) continue; const m = /^([^"]*)"([^"]*)"(.*)$/.exec(l), f = m ? [...m[1].split(',').slice(0, nameAt), m[2], ...m[3].split(',').slice(1)] : l.split(','); must(f.length === h.length, 'hibás Voteview-sor: ' + l.slice(0, 80));
    if (f[at('chamber')] === 'President' || !f[at('bioguide_id')]) continue; const b = f[at('bioguide_id')]; if (!byB.has(b)) byB.set(b, []);
    byB.get(b).push({ c: +f[0], d1: f[at('nominate_dim1')], d2: f[at('nominate_dim2')], np: f[at('nokken_poole_dim1')], n: +f[at('nominate_number_of_votes')] || 0 }); }
  people.forEach((p, i) => { const rs = p.g ? byB.get(p.g) : null; if (!rs) return;
    if (p.d1 === NA) { const s = rs.filter((r) => r.d1 !== '' && r.d2 !== '').sort((a, b) => b.c - a.c || b.n - a.n)[0]; if (s) { p.d1 = Math.round(+s.d1 * 1000); p.d2 = Math.round(+s.d2 * 1000); vvFill++; } }
    const best = new Map(); for (const r of rs) if (r.c >= 103 && r.np !== '' && (!best.has(r.c) || r.n > best.get(r.c).n)) best.set(r.c, r);
    for (const c of [...best.keys()].sort((a, b) => a - b)) { NP.n[i]++; NP.c.push(c); NP.v.push(Math.round(+best.get(c).np * 1000)); } }); }
must(NP.v.every((v) => Math.abs(v) <= 1000) && NP.v.length > 8000, 'Nokken–Poole-pontszámok: ' + NP.v.length);
const cur119 = new Set(mem119), cur120 = new Set(mem120);
const missB = [...new Set([...cur119, ...cur120])].filter((r) => !people[r].b).sort((a, b) => a - b);
const missX = [...new Set([...cur119, ...cur120])].filter((r) => people[r].x === 2).sort((a, b) => a - b);
must([...cur119].every((r) => people[r].b > 0), 'a 119. Kongresszus egyik tagjának nincs születési éve');
must(missB.every((r) => cur120.has(r) && people[r].src === 1), 'váratlan hiányzó születési év');
for (const r of [...cur119, ...cur120]) must(people[r].b === 0 || (people[r].b >= 1930 && people[r].b <= 2002), 'valószínűtlen születési év: ' + people[r].n + ' ' + people[r].b);
for (const p of people) must(p.b === 0 || (p.b >= 1700 && p.b <= 2002), 'valószínűtlen születési év: ' + p.n);
must(people.filter((p, r) => cur119.has(r)).every((p) => p.d1 !== NA), 'a 119. Kongresszus egyik tagjának nincs DW-NOMINATE pontszáma');
for (const p of people) must((p.d1 === NA) === (p.d2 === NA) && (p.d1 === NA || (Math.abs(p.d1) <= 1000 && Math.abs(p.d2) <= 1000)), 'hibás DW-NOMINATE érték: ' + p.n);

// ---------------------------------------------------------------- kimenet
const VV_CITE = 'Lewis, Jeffrey B., Keith Poole, Howard Rosenthal, Adam Boche, Aaron Rudkin, and Luke Sonnet (2026). Voteview: Congressional Roll-Call Votes Database. https://voteview.com/';
const meta = {
  v: 1, asOf: '2026-12-30',
  sources: [
    { id: 'leg', pub: 'unitedstates/congress-legislators', title: 'legislators-current, legislators-historical, executive (YAML)', url: 'https://github.com/unitedstates/congress-legislators', got: '2026-12-30', lic: 'CC0-1.0', kind: 'academic' },
    { id: 'clerk', pub: 'Clerk of the U.S. House of Representatives', title: 'MemberData.xml, 119th Congress (published 2026-12-22); Members page', url: 'https://clerk.house.gov/xml/lists/MemberData.xml', got: '2026-12-30', lic: 'US government work, public domain', kind: 'official' },
    { id: 'clerk120', pub: 'Clerk of the U.S. House of Representatives', title: 'Unofficial list of members-elect, 120th Congress (published 2026-12-17)', url: 'https://clerk.house.gov/xml/lists/unofficial-120-member-elect-data.xml', got: '2026-12-30', lic: 'US government work, public domain', kind: 'official' },
    { id: 'clerksvc', pub: 'Clerk of the U.S. House of Representatives', title: 'Terms of Service for Members of the House of Representatives in the 119th Congress (2026-12-21)', url: 'https://clerk.house.gov/member_info/Terms_of_Service.pdf', got: '2026-12-30', lic: 'US government work, public domain', kind: 'official' },
    { id: 'senate', pub: 'U.S. Senate', title: 'senators_cfm.xml (2026-12-15), cvc_member_data.xml, committee membership XML, leadership page (119th Congress)', url: 'https://www.senate.gov/general/XML.htm', got: '2026-12-30', lic: 'US government work', kind: 'official' },
    { id: 'vv', pub: 'Voteview (UCLA)', title: 'HSall_members.csv, DW-NOMINATE', url: 'https://voteview.com/', got: '2026-12-30', lic: 'citation requested (meta.cite.vv)', kind: 'academic' },
    { id: 'wp120', pub: 'Wikipedia', title: '120th United States Congress (rev. 1394052985)', url: 'https://en.wikipedia.org/w/index.php?title=120th_United_States_Congress&oldid=1394052985', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wd', pub: 'Wikidata', title: 'date of birth (P569) and sex (P21) of the newcomers of the 120th Congress', url: 'https://www.wikidata.org/', got: '2026-12-30', lic: 'CC0-1.0', kind: 'tertiary' },
    { id: 'wpc', pub: 'Wikipedia', title: 'member lists on the pages of seven House caucuses (revision ids in CA)', url: 'https://en.wikipedia.org/w/index.php?title=Congressional_Progressive_Caucus&oldid=1390727408', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'research', pub: 'GPS research note', title: 'facts-federal-2026 (Wikipedia revisions and news reports read on 2026-12-30, each with a confidence letter)', url: 'https://en.wikipedia.org/w/index.php?title=2027_Speaker_of_the_United_States_House_of_Representatives_election&oldid=1392574301', got: '2026-12-30', lic: 'facts only', kind: 'tertiary' },
    { id: 'nara', pub: 'National Archives (NARA)', title: 'Electoral College results (name forms of presidents and vice presidents)', url: 'https://www.archives.gov/electoral-college/results', got: '2026-12-30', lic: 'US government work, public domain', kind: 'official' },
    { id: 'wh', pub: 'The White House', title: 'The Cabinet (page modified 2026-10-01)', url: 'https://www.whitehouse.gov/administration/the-cabinet/', got: '2026-12-30', lic: 'US government work, not copyright protected', kind: 'official' },
    { id: 'sencab', pub: 'U.S. Senate', title: 'Cabinet nominations, nine tables 1977-2026', url: 'https://www.senate.gov/legislative/nominations/Trump_47_cabinet.htm', got: '2026-12-30', lic: 'US government work', kind: 'official' },
    { id: 'wpcab', pub: 'Wikipedia', title: 'Second cabinet of Donald Trump (rev. 1393775997); Cabinet of the United States (rev. 1385243396)', url: 'https://en.wikipedia.org/w/index.php?title=Second_cabinet_of_Donald_Trump&oldid=1393775997', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wpwhcos', pub: 'Wikipedia', title: 'White House Chief of Staff (rev. 1392284066)', url: 'https://en.wikipedia.org/w/index.php?title=White_House_Chief_of_Staff&oldid=1392284066', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wpdci', pub: 'Wikipedia', title: 'Director of Central Intelligence (rev. 1391424196)', url: 'https://en.wikipedia.org/w/index.php?title=Director_of_Central_Intelligence&oldid=1391424196', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wpcia', pub: 'Wikipedia', title: 'Director of the Central Intelligence Agency (rev. 1390546772)', url: 'https://en.wikipedia.org/w/index.php?title=Director_of_the_Central_Intelligence_Agency&oldid=1390546772', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wpomb', pub: 'Wikipedia', title: 'Office of Management and Budget (rev. 1389727730)', url: 'https://en.wikipedia.org/w/index.php?title=Office_of_Management_and_Budget&oldid=1389727730', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wpdni', pub: 'Wikipedia', title: 'Director of National Intelligence (rev. 1392460393)', url: 'https://en.wikipedia.org/w/index.php?title=Director_of_National_Intelligence&oldid=1392460393', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wpbio', pub: 'Wikipedia', title: 'birth years of seven cabinet-rank officials, and the identity of Andy Card with Andrew Card Jr. (revisions: George Tenet 1387400554, Andrew Card 1387409732, Michael Hayden 1388048665, Peter Orszag 1383148913, Reince Priebus 1391414954, Avril Haines 1392487769, Ron Klain 1388959425, Susie Wiles 1393637181)', url: 'https://en.wikipedia.org/w/index.php?oldid=1387400554', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'senv117', pub: 'U.S. Senate', title: 'Roll call votes, 117th Congress, 1st session', url: 'https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_117_1.xml', got: '2026-12-30', lic: 'US government work', kind: 'official' },
    { id: 'scotus', pub: 'Supreme Court of the United States', title: 'Justices 1789 to Present', url: 'https://www.supremecourt.gov/about/members_text.aspx', got: '2026-12-30', lic: 'US government work', kind: 'official' },
    { id: 'sennom', pub: 'U.S. Senate', title: 'Supreme Court Nominations (1789-Present)', url: 'https://www.senate.gov/legislative/nominations/SupremeCourtNominations1789present.htm', got: '2026-12-30', lic: 'US government work', kind: 'official' },
    { id: 'wpj', pub: 'Wikipedia', title: `List of justices of the Supreme Court of the United States (rev. ${WJ_REV})`, url: `https://en.wikipedia.org/w/index.php?title=List_of_justices_of_the_Supreme_Court_of_the_United_States&oldid=${WJ_REV}`, got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  ],
  // a személysor forráskódja (P.src) → források: [azonosság és név, születési év és nem]
  psrc: [['leg', 'leg'], ['clerk120', 'wd'], ['wp120', 'wd'], ['leg', 'leg'], ['wh', ''], ['scotus', 'wpj'], ['sencab', ''], ['wpcab', ''], ['wpwhcos', 'wpbio'], ['wpdci', 'wpbio'], ['wpcia', 'wpbio'], ['wpomb', 'wpbio'], ['wpdni', 'wpbio']],
  cite: { vv: VV_CITE },
  // oszlopok állapota: doc = forrásból átvett érték; est = becslés vagy szabállyal származtatott érték; mixed = soronként eltér (a sor állapotoszlopa vagy a megjegyzés mondja meg)
  status: {
    par: 'doc', 'P.n': 'doc', 'P.a': 'doc', 'P.b': 'doc', 'P.x': 'doc', 'P.g': 'doc', 'P.w': 'doc', 'P.d1': 'est', 'P.d2': 'est', 'NP.n': 'est', 'NP.c': 'est', 'NP.v': 'est', 'P.src': 'doc',
    'T.p': 'doc', 'T.k': 'doc', 'T.s': 'doc', 'T.u': 'doc', TH: 'doc', TC: 'doc', TA: 'doc', TP: 'est',
    geo: 'doc', 'C119.H': 'doc', 'C119.D': 'doc', 'C119.S': 'doc', 'C119.vac': 'doc', 'C119.long': 'est', 'C120.H': 'doc', 'C120.D': 'doc', 'C120.S': 'doc', 'C120.sp': 'doc',
    'CL.exp': 'doc', 'CL.next': 'est', K: 'doc', 'K.ratio': 'mixed', 'K.rank': 'mixed', KM: 'doc', LT: 'doc', L: 'doc', LHT: 'doc', LH: 'doc', 'LH.end': 'mixed',
    CA: 'doc', CM: 'doc', EX: 'doc', CP: 'doc', CC: 'doc', CE: 'doc', ADM: 'doc', CH: 'doc', SC: 'doc', 'SC.seat': 'est', PEND: 'mixed', miss: 'doc', REC: 'doc', hu: 'est',
  },
  // táblánkénti forrásazonosítók (a sources lista id mezői); ahol soronként változik, ott a sor megfelelő oszlopa mondja meg
  src: {
    P: 'P.src -> psrc', 'P.d1': ['vv'], 'P.d2': ['vv'], NP: ['vv'], T: ['leg'], TH: ['leg'], TC: ['leg'], TA: ['leg'], TP: ['leg'],
    'C119.H': ['clerk', 'clerksvc', 'leg'], 'C119.D': ['clerk', 'clerksvc', 'leg'], 'C119.S': ['senate', 'leg'], 'C119.vac': ['clerk'], 'C119.long': ['leg', 'research'], 'C120.H': ['clerk120'], 'C120.D': ['clerk120'], 'C120.S': ['wp120'], 'C120.sp': ['research'],
    CL: ['senate'], K: ['clerk', 'senate'], KM: ['clerk', 'senate'], L: 'L[4]', LH: ['leg'], CA: ['research', 'wpc'], CM: ['wpc'], EX: ['leg', 'nara'], CP: ['wh', 'sencab'],
    CC: 'CC[9], CC[10]; CC[6], CC[7]: wpcab', CE: ['wpwhcos', 'wpdci', 'wpcia', 'wpomb', 'wpdni', 'senv117'], ADM: ['sencab', 'leg'], CH: ['sencab'], SC: ['scotus', 'sennom', 'leg'], PEND: 'PEND[8]',
  },
  notes: [
    'A kezdőnapon (2027-01-01) a 119. Kongresszus ül a 2026-12-31-i állapot szerint (C119); a 120. Kongresszus 2027-01-03-án alakul meg a megválasztott névsorral (C120).',
    'A házelnök és az ideiglenes szenátusi elnök megválasztása 2027-01-03-án lesz: a kimenetel nem dokumentált. Az L táblában a házelnöki poszton csak bejelentett jelöltek állnak (állapot: 2), az ideiglenes elnöknek nincs dokumentált jelöltje.',
    'A DW-NOMINATE pontszám (P.d1, P.d2) a Voteview statisztikai becslése a név szerinti szavazásokból, nem hivatalos ideológiai besorolás; megjelenítésekor a meta.cite.vv hivatkozás kötelező. A 120. Kongresszus új tagjainak nincs pontszámuk. Az NP tábla a kongresszusonkénti Nokken–Poole-pontszám első dimenziója 1993 óta (ugyancsak a Voteview becslése): személyenként n darab [kongresszus, pontszám × 1000].',
    'A 120. Szenátus névsora, a bejelentett vezetők, a csoporttagságok, az új tagok születési éve és neme, valamint a kormánytagok hivatalba lépésének napja harmadlagos forrásból (Wikipédia, Wikidata) származik; a forrás soronként jelölt.',
    'A kormány története (CH) a Szenátus kabinetjelölési tábláiból áll: csak a 15 minisztérium vezetői, a megerősítés napjával. Távozási nap, megbízott vezetők és kabinetrangú posztok nincsenek a forrásban; 1977 előtti adat nincs.',
    'CE: nyolc kabinetrangú tisztségviselő a történelmi kezdőnapokon (2001, 2009, 2017, 2021, 2025), akiknek ezt a posztját a csomag más táblája nem közli: poszt, hivatalba lépés napja, és ahol dokumentált, a szenátusi megerősítés napja. Távozási nap nincs a táblában. A posztok teljes listája a kezdőnapokra a history.json-ban van.',
    'A bírói helyek számozása (SC.seat: 0 főbíró, 1–10 társbírói helyek) a Szenátus „To Replace” oszlopának láncolásából származik, nem hivatalos számozás.',
    'Tennessee 1. osztályú szenátusi helyének megüresedése (2027-01-16, a kormányzói beiktatás napja; a szenátusi helyekről szóló jegyzet 2027-01-17-et ír) várható, de az utód nincs megnevezve: a változás állapota „exp”, a betöltést a motor szimulálja.',
    'K.ratio: a képviselőházi helyarány a Clerk hivatalos aránya (doc), a szenátusi a felsorolt tagokból számolt (est). K.rank: a szenátusi rangidős kisebbségi tag a forrás megjelölése (doc), a képviselőházi a kisebbségi lista első helye (est).',
    'LH.end: a sor ötödik eleme 1, ha a véget szabály adta (est), különben a forrás értéke (doc); 0 = a forrás letöltésekor betöltött poszt.',
    'TP: az 1993 előtt kezdődött, megszakítás nélküli szolgálat első napja a congress-legislators teljes ciklustörténetéből számolt érték (est): ugyanabban a kamarában és tagállamban egymást legfeljebb 31 nap hézaggal követő ciklusok láncának eleje. A szenátusi helyek „mióta” értékét és a ciklusokból számolt történelmi névsorok szolgálati kezdetét az olvasó ugyanezzel a szabállyal számolja; a képviselői helyeké a Clerk dokumentált értéke (C119.H.b, C119.D.b).',
    `C119.H.b, C119.D.b: a jelenlegi megszakítás nélküli képviselőházi szolgálat kezdete a Clerk szolgálati táblázata szerint (doc): a rendes ciklust január 3-tól, az időközi választáson nyert mandátumot a választás napjától számítja. A ciklustáblából számolt lánckezdet (T, TP) ${svcStat.same} helyen azonos, ${svcStat.early} helyen legfeljebb 50 nappal későbbi (az alakuló ülés vagy az eskü napja; ebből ${svcStat.jan3} helyen a táblázat január 3-át ír), ${svcStat.diff} helyen korábbi (REC). C119.H.n, C119.D.n: a szolgálati ciklusok száma ugyanott, a megszakított szolgálat korábbi ciklusaival együtt (doc). A szenátusi helyek „mióta” értéke a cikluslánc kezdete (est).`,
    'A magyar megnevezések (par, K, LT, CA, CP) saját fordítások, nem forrásadatok (hu: est).',
    'A csoportlisták (CM) a Wikipédia 2026. decemberi változatai: alapvetően a 119. Kongresszus tagságát tükrözik (időközben távozott tagokkal), de a BDC és a HFC listáján már a 120. Kongresszus megválasztott új tagjai is szerepelnek. A 120. Kongresszusra egyik csoport sem tett közzé névsort. Az RSC, a HFC és az RGG nem ad ki hivatalos taglistát (CA hetedik oszlopa 0), ezek sajtóból összeállított listák.',
    'C119.long: Puerto Rico képviselőjének (Resident Commissioner) ciklusa négyéves (a kutatási jegyzet szerint a hely 2026-ban nem volt választáson); a ciklustábla (T) a forrás kongresszusonkénti rekordját hordozza (2025-01-03 → 2027-01-03), a hely futó ciklusának vége (2029-01-03) a négyéves ciklusból számolt érték (est).',
    ...cabFix, ...lhFix,
  ],
};
const P = {
  n: encStrs(people.map((p) => p.n)), a: encStrs(people.map((p) => p.a)), b: encInts(people.map((p) => p.b)), x: encInts(people.map((p) => p.x)),
  g: encInts(people.map((p) => bioNum(p.g)), { delta: true }), w: encInts(people.map((p) => p.w)), d1: encInts(people.map((p) => p.d1)), d2: encInts(people.map((p) => p.d2)), src: encInts(people.map(srcOut)),
};
const tk = (t) => ((t.st * 64 + t.dc) * 2 + t.sen) * 16 + t.q;
const T = { p: encInts(termRows.map((t) => t.p), { delta: true }), k: encInts(termRows.map(tk), { delta: true }), s: encInts(termRows.map((t) => t.s), { delta: true }), u: encInts(termRows.map((t) => t.e - t.s)) };
const seatCols = (tab, cols) => Object.fromEntries(cols.map((c) => [c, encInts(tab[c])]));
must(JSON.stringify(SP.cd119) === JSON.stringify(SP.cd120), 'a 119. és a 120. Kongresszus körzetsorrendje eltér');
const out = {
  meta,
  // földrajzi kulcsok a közös sorrendben: a tagállamok postai kódja; a 435 körzet tagállama és száma (0 = egyetlen, tagállami körzet); a hat küldötti hely tagállama
  geo: { st: USPS, h: { st: encInts(SP.cd119.map((g) => stIdx.get(fipsUsps.get(g.slice(0, 2)))), { delta: true }), n: encInts(SP.cd119.map((g) => +g.slice(2))) }, d: DEL_ST },
  par: PAR,
  P, NP: { n: encInts(NP.n), c: encInts(NP.c, { delta: true }), v: encInts(NP.v) }, T, TH, TC, TA, TP,
  C119: { day: day(D31), H: seatCols(H119, ['p', 'q', 'c', 't', 'b', 'n']), D: seatCols(D119, ['p', 'q', 'c', 't', 'b', 'n']), S: seatCols(S119, ['st', 'cl', 'p', 'q', 'c', 't']), vac: VAC119, long: LONG },
  C120: { day: day('2027-01-03'), H: seatCols(H120, ['p', 'q']), D: seatCols(D120, ['p', 'q']), S: seatCols(S120, ['p', 'q', 'c']), sp: SPEC },
  // osztályonként: [osztály, a 119. Kongresszusban futó ciklus lejáratának éve (senate.gov), a következő rendes választás éve 2027-01-01-jén (az osztályból számolva)]
  CL: [[1, 2031, 2030], [2, 2027, 2032], [3, 2029, 2028]],
  K, KM: { c: encInts(KM.c, { delta: true }), p: encInts(KM.p), sd: encInts(KM.sd), rk: encInts(KM.rk) },
  LT, L, LHT: LHT.map((t) => [t, LH_KEY[t] ?? '']), LH,
  CA, CM: { c: encInts(CM.map((x) => x[0]), { delta: true }), p: encInts(CM.map((x) => x[1])) },
  EX: Object.fromEntries(['p', 't', 'q', 's', 'e', 'h'].map((c) => [c, encInts(EXT.map((x) => x[c]))])),
  CP, CC, CE, ADM: admPres, CH,
  SC: Object.fromEntries(['p', 'seat', 'by', 'bq', 'o', 'e', 'nm', 'cf', 'y', 'n', 'om'].map((c) => [c, encInts(SCT.map((x) => x[c]))])),
  PEND,
  miss: { b: missB, x: missX },
  REC,
};

// ---------------------------------------------------------------- záró ellenőrzések és jelentés
must(DEL_ST.join() === [stIdx.get('DC'), stIdx.get('AS'), stIdx.get('GU'), stIdx.get('MP'), stIdx.get('PR'), stIdx.get('VI')].join(), 'a küldötti helyek sorrendje eltér');
for (let i = 0; i < 435; i++) must(H119.p[i] < 0 || termRows[H119.t[i]].st === stIdx.get(fipsUsps.get(SP.cd119[i].slice(0, 2))), 'a képviselő ciklusa más tagállamé');
// a történelmi kezdőnapok névsora a ciklusokból áll elő: egy helyen egy személy, egy személy egy helyen
const hist = [];
for (const iso of ['2001-01-01', '2009-01-01', '2017-01-01', '2021-01-01', '2025-01-01', D31]) {
  const d = day(iso), act = termRows.filter((t) => t.s <= d && d < t.e);
  must(new Set(act.map((t) => `${t.sen}-${t.st}-${t.dc}`)).size === act.length && new Set(act.map((t) => t.p)).size === act.length, 'kétszer betöltött hely vagy két helyen ülő személy: ' + iso);
  const sen = act.filter((t) => t.sen).length, del = act.filter((t) => !t.sen && (t.st >= 51 || USPS[t.st] === 'DC')).length, rep = act.length - sen - del;
  must(rep >= 425 && rep <= 435 && sen >= 97 && sen <= 100 && del >= 4 && del <= 6, 'valószínűtlen névsor: ' + iso + ' ' + rep + '/' + del + '/' + sen);
  hist.push(`${iso}: ${rep} + ${del} / ${sen}`);
}
must(hist.at(-1) === `${D31}: 431 + 6 / 100`, 'a ciklusokból számolt 2026 végi névsor eltér: ' + hist.at(-1));
must(new Set([...H119.p, ...D119.p, ...S119.p].filter((p) => p >= 0)).size === 537, 'egy személy két helyen ül a 119. Kongresszusban');
for (const tab of [H119, D119, S119]) must(tab.p.every((p, i) => (p < 0) === (tab.t[i] < 0)), 'a 119. Kongresszus egy tagjának nincs futó ciklusa a ciklustáblában');
// a 0 a nap-oszlopokban hiányt jelent: valódi adat nem eshet 1970-01-01-re
must(!SCT.some((x) => x.o === 0) && !LH.some((r) => r[2] === 0) && !EXT.some((x) => x.s === 0 || x.e === 0), 'valódi nap esik a hiányt jelző 0 értékre');
for (const k of K) for (const c of [7, 8, 9]) must(k[c] < 0 || KM.p.some((p, i) => p === k[c] && K[KM.c[i]][0] === k[0]), 'a bizottsági tisztségviselő nem tagja a bizottságnak: ' + k[0]);
const bytes = write('people-fed.json', out, MAX);
const size = (o) => Buffer.byteLength(JSON.stringify(o));
say(`személyek: ${people.length} (Kongresszus 1993 óta ${N_LEG}, új képviselők ${N_NEWH}, új szenátorok ${N_NEWS}, elnökök és alelnökök ${N_EXEC}, kormánytagok ${people.filter((p) => p.src === 4).length} (a Fehér Ház oldaláról ${people.filter((p) => srcOut(p) === 4).length}, a Szenátus tábláiból ${people.filter((p) => srcOut(p) === 6).length}, a Wikipédia kormányoldaláról ${people.filter((p) => srcOut(p) === 7).length}, a történelmi kezdőnapokhoz ${people.filter((p) => srcOut(p) >= 8).length}), bírák ${people.filter((p) => p.src === 5).length})`);
say(`ciklusok: ${termRows.length}; cikluson belüli pártváltás: ${TA.length} sor; kinevezés vagy időközi választás: ${TH.length}; független tag frakciója: ${TC.length}; 1993 előtt kezdődő folyamatos szolgálat: ${TP.length}`);
say(`119. Kongresszus (2026-12-31): Képviselőház ${h119q[PR_]} R / ${h119q[PD]} D / ${h119q[PI]} I / ${h119q[-1]} üres, küldöttek ${d119q[PR_]} R / ${d119q[PD]} D; Szenátus ${s119q[PR_]} R / ${s119q[PD]} D / ${s119q[PI]} I; osztályok ${clCount[1]}/${clCount[2]}/${clCount[3]}`);
say(`a jelenlegi szolgálat kezdete (Clerk szolgálati táblázat, 437 hely) a cikluslánc kezdetéhez képest: azonos ${svcStat.same}, legfeljebb 50 nappal korábbi ${svcStat.early} (ebből január 3.: ${svcStat.jan3}), más eltérés ${svcStat.diff}`);
say(`120. Kongresszus (megválasztva): Képviselőház ${h120q[PD]} D / ${h120q[PR_]} R, küldöttek ${d120q[PD]} D / ${d120q[PR_]} R; Szenátus ${s120q[PD]} D + ${s120q[PI]} I / ${s120q[PR_]} R`);
say(`névegyeztetés, 120. Képviselőház: Wikipédia-névsor – azonos ${stats120.same}, írásmód ${stats120.form}, eltérő ${stats120.diff}, pártjelölés ${stats120.party}; választási tábla – azonos ${stats26.same}, írásmód ${stats26.form}, eltérő ${stats26.diff}, párt ${stats26.party}`);
say(`bizottságok: ${K.length} (${N_KH} képviselőházi, ${K.length - N_KH} szenátusi), tagságok: ${KM.c.length} (${N_KMH} + ${KM.c.length - N_KMH}); vezetői sorok: ${L.filter((x) => x[0] === 119).length} (119.) + ${L.filter((x) => x[0] === 120).length} (120.); korábbi vezetők: ${LH.length}`);
say(`a csoportlistákon szereplő, a 119. Kongresszusban nem szolgált megválasztott tagok: ${CA.map((c, i) => c[0] + ' ' + cauElect[i]).join(', ')}`);
say(`csoporttagság: ${CM.length} azonosított sor az ${cauRows.length}-ből; nem azonosítható: ${cauMiss.length}; a listán szerepel, de 2026-12-31-én már nem tag és a 120. Kongresszusba sem választották meg: ${cauOut.join(', ') || '–'}`);
say(`a ciklusokból számolt névsorok (képviselő + küldött / szenátor): ${hist.join('; ')}`);
say(`elnöki és alelnöki ciklusok: ${EXT.length}; kormány: ${CC.length} poszt, történet: ${CH.length} sor; bírák: ${SCT.length} sor, ${jusRow.size} személy, hivatalban ${sitting.length}`);
say(`születési év nélkül (csak megválasztott új képviselők): ${missB.map((r) => people[r].n).join(', ')}`);
say(`nem nélkül a Kongresszus tagjai közül: ${missX.map((r) => people[r].n).join(', ') || '–'}`);
say(`a formális névalak megtartva: ${people.filter((p) => p.a).length} személynél`);
say(`táblaméretek (bájt): P ${size(P)}, T ${size(T)}, C119 ${size(out.C119)}, C120 ${size(out.C120)}, K+KM ${size(K) + size(out.KM)}, L+LH ${size(L) + size(LH) + size(LT) + size(LHT)}, CA+CM ${size(CA) + size(out.CM)}, EX ${size(out.EX)}, kormány ${size(CP) + size(CC) + size(CH)}, SC ${size(out.SC)}, REC ${size(REC)}, meta ${size(meta)}`);
say(`kormánytagok azonosítása a személytáblával (${cabLinks.length}):`); for (const x of cabLinks) say('  ' + x);
say(`hasonló nevű, de nem azonosított személyek (${cabLoose.length}):`); for (const x of cabLoose) say('  ' + x);
say(`nem azonosítható csoporttagok (${cauMiss.length}): ${cauMiss.join('; ')}`);
say(`forráseltérések (${REC.length}):`); for (const r of REC) say('  ' + r.join(' | '));
say(`people-fed.json: ${bytes} bájt (keret: ${MAX})`);
console.log(report.join('\n'));
