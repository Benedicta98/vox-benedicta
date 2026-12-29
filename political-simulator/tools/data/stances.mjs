/**
 * Valós politikusok DOKUMENTÁLT ideológiai besorolása a Wikidatából (CC0).
 *   GPS_CACHE=<gyorsítótár mappa a tárolón kívül> NODE_USE_ENV_PROXY=1 node tools/data/stances.mjs [--draft]
 * Bemenet: a három személyi adatfájl azonosítói (data/people/hu.json, data/people/world.json, data/hu/history/people.json)
 *          és a kézzel szerkeszthető megfeleltetési tábla (tools/data/ideology-map.json).
 * Kimenet: data/people/stances.json. A letöltött nyers válaszok csak a gyorsítótárba kerülnek, a tárolóba nem.
 *
 * Mit vesz át (és mit nem):
 *   - a személy saját állításai: politikai ideológia (P1142) és politikai irányultság (P1387); az elavultnak jelölt (deprecated) állítás kimarad;
 *   - pártszintű háttér (nem a személy saját álláspontja): a személy jelenlegi vagy legutóbbi pártjának (P102) ugyanezen két állítása;
 *   - más tulajdonságot nem: a „mozgalom” (P135) művészeti irányzatot, eseményt és szakpolitikai tételt is tartalmaz, értelmezés nélkül nem használható;
 *     életrajzból, állampolgárságból, korszakból vagy párttagságból a program semmit nem következtet a személy álláspontjára.
 * Időszabály: a záródátummal (P582) vagy időponttal (P585) ellátott saját állítás kimarad, ha a dátum korábbi a személy adatbázisbeli első
 *   tisztségének kezdeténél (a játékbeli pálya előtti álláspontot írna le); a többi minősítő (kezdet, vég, időpont) a kimenetben megmarad.
 * Pártszabály: az elavult P102-állítások nélkül (1) a kiemelt rangú állítás; ennek híján (2) a záródátum nélküliek közül az egyetlen párt,
 *   több párt esetén a legkésőbb kezdődő, ha mindegyiknek van kezdődátuma; (3) ha minden tagság lezárult, a legkésőbb végződő.
 *   Ha a forrás így sem dönti el (több, dátum nélküli nyitott tagság), a személy nem kap pártszintű adatot. A „független politikus” nem párt.
 * A tengelyértékek (ideology-map.json) a program modellbecslései, nem a forrás adatai. Minden előforduló tétel vagy megfeleltetést kap,
 *   vagy „tengelyérték nélkül” megmarad, vagy indoklással kimarad; ha egy tétel egyik listában sincs, a program hibával leáll (--draft: felsorolja).
 */
import fs from 'node:fs';
import { sparql as query, chunks } from './wikidata.mjs';

/** a közös lekérdező a 429-es és az 5xx válaszokat maga ismétli; itt a megszakadt kapcsolat és a csonka válasz kap még három, egyre hosszabb szünet utáni próbát */
const sparql = async (q) => { for (let i = 0; ; i++) try { return await query(q); } catch (e) { if (i >= 3) throw e; console.warn('\nújrapróbálkozás:', String(e).slice(0, 100)); await new Promise((r) => setTimeout(r, 5000 * (i + 1))); } };
const draft = process.argv.includes('--draft'), today = new Date().toISOString().slice(0, 10);
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), V = (l) => l.map((x) => 'wd:' + x).join(' '), isQ = (q) => /^Q\d+$/.test(q ?? ''), date = (s) => (/^\d{4}-\d\d-\d\d$/.test(s ?? '') ? s : undefined);
const qn = (q) => +q.slice(1), byQ = (a, b) => qn(a) - qn(b), INDEPENDENT = 'Q327591';
const HU = J('data/people/hu.json'), WORLD = J('data/people/world.json'), HIST = J('data/hu/history/people.json'), MAP = J('tools/data/ideology-map.json');
const SETS = { hu: new Set(HU.people.map((p) => p.q).filter(isQ)), world: new Set(WORLD.people.map((p) => p.q).filter(isQ)), hist: new Set(HIST.people.map((p) => p.q).filter(isQ)) };
const ids = [...new Set([...SETS.hu, ...SETS.world, ...SETS.hist])].sort(byQ);
/** a személy adatbázisbeli első tisztségének kezdete */
const first = new Map(), lo = (q, d) => { if (date(d) && (!first.has(q) || d < first.get(q))) first.set(q, d); };
for (const p of [...HU.people, ...HIST.people]) for (const r of p.o) lo(p.q, r[1]);
for (const l of Object.values(WORLD.offices)) for (const r of l) lo(r[1], r[2]);

// ---- 1. lekérdezések ----
const PROPS = '("P1142" p:P1142 ps:P1142) ("P1387" p:P1387 ps:P1387)';
const STMT = (list) => `SELECT ?x ?prop ?st ?v ?rank ?s ?e ?t ?cited WHERE { VALUES ?x { ${V(list)} } VALUES (?prop ?pp ?ps) { ${PROPS} } ?x ?pp ?st . ?st ?ps ?v ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } OPTIONAL { ?st pq:P585 ?t } BIND(EXISTS { ?st prov:wasDerivedFrom ?ref . ?ref pr:P248|pr:P854 ?src } AS ?cited) }`;
/** állításonként egy sor (a minősítők többszörözhetik a sorokat); az elavult rangú és a nem elemre mutató állítás kimarad */
function statements(rows) {
  const m = new Map();
  for (const x of rows) { if (x.rank.endsWith('DeprecatedRank') || !isQ(x.v) || !isQ(x.x)) continue; const o = m.get(x.st) ?? { x: x.x, prop: x.prop, v: x.v, pref: x.rank.endsWith('PreferredRank'), cited: x.cited === 'true' }; for (const k of ['s', 'e', 't']) if (date(x[k]) && (!o[k] || x[k] < o[k])) o[k] = x[k]; m.set(x.st, o); }
  return [...m.values()];
}
const ownRows = [], memRows = [];
for (const c of chunks(ids, 150)) {
  ownRows.push(...await sparql(STMT(c)));
  memRows.push(...await sparql(`SELECT ?x ?st ?v ?rank ?s ?e WHERE { VALUES ?x { ${V(c)} } ?x p:P102 ?st . ?st ps:P102 ?v ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } }`));
  process.stderr.write('.');
}
const depOwn = new Set(ownRows.filter((x) => x.rank.endsWith('DeprecatedRank')).map((x) => x.st)).size;
// ---- 2. a személy saját állításai ----
let early = 0; const own = new Map();
for (const s of statements(ownRows)) {
  const f = first.get(s.x); if (f && ((s.e && s.e < f) || (s.t && s.t < f))) { early++; continue; }
  (own.get(s.x) ?? own.set(s.x, []).get(s.x)).push(s);
}
// ---- 3. a személy jelenlegi vagy legutóbbi pártja ----
const mem = new Map(); for (const s of statements(memRows.map((x) => ({ ...x, prop: 'P102' })))) (mem.get(s.x) ?? mem.set(s.x, []).get(s.x)).push(s);
const pstat = { members: mem.size, preferred: 0, single: 0, latestStart: 0, latestEnd: 0, ambiguous: 0, independent: 0 }, partyOf = new Map();
for (const [q, l] of mem) {
  const one = (c) => (new Set(c.map((x) => x.v)).size === 1 ? c[0] : null), pref = l.filter((x) => x.pref), open = l.filter((x) => !x.e);
  let hit = null, how = 'ambiguous';
  if (pref.length) { hit = one(pref); if (hit) how = 'preferred'; }
  else if (open.length) {
    if ((hit = one(open))) { how = 'single'; hit = open.filter((x) => x.s).sort((a, b) => (a.s < b.s ? -1 : 1))[0] ?? hit; }
    else if (open.every((x) => x.s)) { const mx = open.map((x) => x.s).sort().pop(); if ((hit = one(open.filter((x) => x.s === mx)))) how = 'latestStart'; }
  } else { const mx = l.map((x) => x.e).sort().pop(); if ((hit = one(l.filter((x) => x.e === mx)))) how = 'latestEnd'; }
  if (hit && hit.v === INDEPENDENT) { pstat.independent++; continue; }
  pstat[how]++; if (hit) partyOf.set(q, { p: hit.v, ...(hit.s ? { s: hit.s } : {}), ...(hit.e ? { e: hit.e } : {}) });
}
// ---- 4. a pártok állításai ----
const partyIds = [...new Set([...partyOf.values()].map((x) => x.p))].sort(byQ), partyRows = [];
for (const c of chunks(partyIds, 150)) { partyRows.push(...await sparql(STMT(c))); process.stderr.write('p'); }
const depParty = new Set(partyRows.filter((x) => x.rank.endsWith('DeprecatedRank')).map((x) => x.st)).size;
const partyItems = new Map(); for (const s of statements(partyRows)) (partyItems.get(s.x) ?? partyItems.set(s.x, []).get(s.x)).push(s);
// ---- 5. címkék ----
const itemIds = [...new Set([...own.values(), ...partyItems.values()].flat().map((s) => s.v))].sort(byQ), lab = new Map(), kind = new Map();
for (const c of chunks([...itemIds, ...partyIds], 150)) { for (const r of await sparql(`SELECT ?i ?l (LANG(?l) AS ?lang) WHERE { VALUES ?i { ${V(c)} } ?i rdfs:label ?l . FILTER(LANG(?l) IN ("en", "hu", "mul")) }`)) { const o = lab.get(r.i) ?? {}; o[r.lang] = r.l; lab.set(r.i, o); } process.stderr.write('l'); }
if (draft) for (const c of chunks(itemIds, 150)) for (const r of await sparql(`SELECT ?i ?kLabel WHERE { VALUES ?i { ${V(c)} } ?i wdt:P31 ?k . SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`)) (kind.get(r.i) ?? kind.set(r.i, []).get(r.i)).push(r.kLabel);
process.stderr.write('\n');
/** a letöltött címke nem megbízható szöveg: vezérlőkarakter és HTML-jel nem kerülhet a kimenetbe */
const clean = (s) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 120) || undefined : undefined);
for (const o of lab.values()) for (const k of Object.keys(o)) o[k] = clean(o[k]);
const en = (q) => lab.get(q)?.en ?? lab.get(q)?.mul ?? lab.get(q)?.hu ?? q, huW = (q) => lab.get(q)?.hu;

// ---- 6. megfeleltetés: minden előforduló tétel pontosan egy listában (map | unmapped | skip) ----
const cnt = (m) => { const c = {}; for (const l of m.values()) for (const q of new Set(l.map((s) => s.v))) c[q] = (c[q] ?? 0) + 1; return c; };
const nOwn = cnt(own), nParty = cnt(partyItems), LISTS = ['map', 'unmapped', 'skip'], entry = (q) => MAP.map[q] ?? MAP.unmapped[q] ?? MAP.skip[q];
const where = (q) => LISTS.filter((k) => MAP[k][q]), missing = itemIds.filter((q) => where(q).length !== 1);
if (draft) {
  console.log('előforduló tételek:', itemIds.length, '| megfeleltetve', itemIds.filter((q) => MAP.map[q]).length, '| tengelyérték nélkül', itemIds.filter((q) => MAP.unmapped[q]).length, '| kihagyva', itemIds.filter((q) => MAP.skip[q]).length, '| besorolatlan vagy több listában', missing.length);
  for (const q of [...itemIds].sort((a, b) => (nOwn[b] ?? 0) + (nParty[b] ?? 0) - (nOwn[a] ?? 0) - (nParty[a] ?? 0) || byQ(a, b))) console.log([q, `személy ${nOwn[q] ?? 0}`, `párt ${nParty[q] ?? 0}`, en(q), huW(q) ?? '(nincs magyar címke)', (kind.get(q) ?? []).join(', '), where(q).join('+') || 'BESOROLATLAN', MAP.map[q] ? JSON.stringify(MAP.map[q].v) + (MAP.map[q].pop != null ? ' pop ' + MAP.map[q].pop : '') + (MAP.map[q].rad != null ? ' rad ' + MAP.map[q].rad : '') : entry(q)?.why ?? ''].join(' | '));
}
if (missing.length) { console.error('besorolatlan vagy több listában szereplő tétel (tools/data/ideology-map.json):', missing.map((q) => `${q} ${en(q)} [${where(q).join('+') || '–'}]`).join('; ')); process.exit(draft ? 0 : 1); }
for (const k of LISTS) for (const q of Object.keys(MAP[k])) if (!itemIds.includes(q)) console.warn(`a megfeleltetési tábla jelenleg nem előforduló tétele (${k}):`, q, MAP[k][q].en ?? '');
const AX = ['econ', 'soc', 'auth', 'nat'], range = (x) => x === null || (Number.isInteger(x) && x >= 0 && x <= 100), bad = [];
if (JSON.stringify(MAP.axes) !== JSON.stringify(AX)) bad.push('a tengelyek sorrendje eltér');
for (const [q, m] of Object.entries(MAP.map)) { if (!Array.isArray(m.v) || m.v.length !== AX.length || !m.v.every(range) || ![m.pop ?? null, m.rad ?? null].every(range)) bad.push(`hibás megfeleltetés: ${q}`); else if (m.v.every((x) => x === null) && m.pop == null && m.rad == null) bad.push(`üres megfeleltetés (az unmapped listába való): ${q}`); }
for (const k of ['unmapped', 'skip']) for (const [q, m] of Object.entries(MAP[k])) if (!MAP.reasons[m.why]) bad.push(`ismeretlen indok (${k}): ${q}`);
for (const q of itemIds) { const m = entry(q), w = lab.get(q)?.en; if (w ? m.en !== w : !m.en) bad.push(`az angol címke eltér a Wikidatától: ${q} „${m.en}” ≠ „${w}”`); if (!MAP.skip[q] && !huW(q) && !m.hu) bad.push(`nincs magyar címke, a táblában sem: ${q} ${m.en}`); if (!MAP.skip[q] && huW(q) && m.hu && !m.note) bad.push(`a Wikidata magyar címkéjét („${huW(q)}”) felülíró megnevezés indoklás (note) nélkül: ${q}`); }
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }

// ---- 7. kimenet ----
const item = (s) => ({ i: s.v, ...(s.prop === 'P1387' ? { a: 1 } : {}), ...(s.s ? { s: s.s } : {}), ...(s.e ? { e: s.e } : {}), ...(s.t ? { t: s.t } : {}), ...(s.cited ? { r: 1 } : {}) });
const order = (a, b) => (a.prop < b.prop ? -1 : a.prop > b.prop ? 1 : byQ(a.v, b.v)), dropped = {}, used = new Set(), why = new Set(), dup = [0, 0];
/** a kihagyott tételek nélkül; ugyanaz a tétel azonos minősítőkkel egyszer számít (a forrásban előfordul kétszer rögzített állítás, illetve ugyanaz a tétel ideológiaként és irányultságként is) */
const keep = (l, level) => {
  const m = new Map();
  for (const s of l.filter((s) => { if (!MAP.skip[s.v]) return true; (dropped[s.v] ??= [0, 0])[level]++; return false; }).sort(order)) { const k = [s.v, s.s, s.e, s.t].join('|'), o = m.get(k); if (o) { dup[level]++; if (s.cited) o.r = 1; } else { used.add(s.v); m.set(k, item(s)); } }
  return [...m.values()];
};
const people = {}; for (const q of [...own.keys()].sort(byQ)) { const l = keep(own.get(q), 0); if (l.length) people[q] = l; }
const parties = {}; for (const q of partyIds) { const l = keep(partyItems.get(q) ?? [], 1); if (l.length) parties[q] = { n: huW(q) ?? en(q), i: l }; }
const party = {}; for (const q of [...partyOf.keys()].sort(byQ)) { const x = partyOf.get(q); if (parties[x.p]) party[q] = x; }
const ideologies = {};
for (const q of [...used].sort(byQ)) {
  const m = MAP.map[q], u = MAP.unmapped[q]; if (u) why.add(u.why);
  ideologies[q] = { en: (m ?? u).en, hu: (m ?? u).hu ?? huW(q), ...((m ?? u).hu ? { own: 1 } : {}), v: m?.v ?? AX.map(() => null), ...(m?.pop != null ? { pop: m.pop } : {}), ...(m?.rad != null ? { rad: m.rad } : {}), ...(u ? { x: u.why } : {}) };
}
const excluded = {}; for (const q of Object.keys(dropped).sort(byQ)) { const w = MAP.skip[q].why; why.add(w); excluded[q] = { en: MAP.skip[q].en, ...(huW(q) ? { hu: huW(q) } : {}), why: w, n: dropped[q] }; }
const reasons = Object.fromEntries(Object.entries(MAP.reasons).filter(([k]) => why.has(k)));
const cov = (set) => ({ n: set.size, own: Object.keys(people).filter((q) => set.has(q)).length, party: Object.keys(party).filter((q) => set.has(q)).length });
const all = new Set(ids), coverage = { hu: cov(SETS.hu), world: cov(SETS.world), hist: cov(SETS.hist), all: cov(all) };
const out = {
  status: 'documented', mapping: 'estimate', source: 'Wikidata (CC0): a személyek „politikai ideológia” (P1142) és „politikai irányultság” (P1387) állításai; pártszintű háttérként a „párt” (P102) szerinti jelenlegi vagy legutóbbi párt ugyanezen állításai',
  url: 'https://www.wikidata.org', license: 'CC0 1.0', retrieved: today,
  note: 'A fájl kizárólag ideológiai besorolást tartalmaz; személyiségjegyet, értékelést, életrajzi adatot nem. A besorolás a Wikidata szerkesztőinek dokumentált besorolása, nem a személy önmeghatározása és nem a program állítása; a Wikidata hiányos és esetenként vitatható. '
    + `A személyek köre a játék három személyi adatbázisa (coverage: hu = mai magyar politikusok, world = a világ állam- és kormányfői, hist = az 1990–2010 között megválasztott Országgyűlések tagjai). Saját besorolása a személyek kis részének van (${coverage.all.own} a ${coverage.all.n} személyből); akinek nincs, az nem szerepel a „people” listában, és a program semmit nem következtet rá. `
    + 'A „party” és a „parties” pártszintű háttér: a személy Wikidata szerinti jelenlegi vagy legutóbbi pártjának mai besorolása; ez nem a személy saját álláspontja, és korábbi időpontra nem feltétlenül érvényes. '
    + 'Az „ideologies” tengelyértékei (v: gazdaság, társadalmi értékrend, szabadság és rend, nemzet és világ; 0…100, null = a tétel arról a tengelyről nem mond semmit) és a pop, rad jelzések a program modellbecslései (tools/data/ideology-map.json), nem a forrás adatai. '
    + 'Az „own: 1” jelű magyar megnevezés a programé, mert a Wikidatában nincs magyar címke, vagy az ottani nyilvánvalóan hibás. Az „x” jelű tételnek nincs tengelyértéke; az „excluded” lista azokat a tételeket sorolja fel, amelyeket a program nem vesz át, mert nem ideológiai besorolások, személyes jellemzőként olvashatók, vagy minősítő, szélsőséget jelölő címkék (n: [személyi, pártszintű] elhagyott állítás); az indokok a „reasons” táblában állnak. '
    + 'A tételek mezői: i = a Wikidata-elem, a: 1 = politikai irányultság (P1387), különben ideológia (P1142); s, e = az állítás kezdete és vége, t = időpontja; r: 1 = az állításhoz a Wikidata forráshivatkozást is rögzít.',
  axes: AX, coverage, checked: { deprecated: [depOwn, depParty], beforeCareer: early, duplicates: dup, parties: pstat },
  ideologies, reasons, excluded, people, party, parties,
};
if (draft) { console.log(JSON.stringify({ coverage, checked: out.checked }, null, 1)); process.exit(0); }
fs.writeFileSync('data/people/stances.json', JSON.stringify(out));
console.log('személyek:', ids.length, '| saját besorolással', coverage.all.own, `(mai magyar ${coverage.hu.own}/${coverage.hu.n}, világ ${coverage.world.own}/${coverage.world.n}, történelmi magyar ${coverage.hist.own}/${coverage.hist.n})`, '| pártszintű háttérrel', coverage.all.party, `(${coverage.hu.party}, ${coverage.world.party}, ${coverage.hist.party})`);
console.log('pártok:', partyIds.length, '| besorolással', Object.keys(parties).length, '| tételek', Object.keys(ideologies).length, '| megfeleltetve', Object.values(ideologies).filter((x) => !x.x).length, '| kihagyott tétel', Object.keys(excluded).length, '| korai állítás', early, '| elavult', depOwn, depParty, '| ismétlődő', dup.join(' '), '| párt kiválasztása', JSON.stringify(pstat), '|', Math.round(fs.statSync('data/people/stances.json').size / 1024), 'KB');
