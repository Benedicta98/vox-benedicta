/**
 * Valós politikusok időben verziózott adatbázisa a Wikidatából (CC0).
 *   NODE_USE_ENV_PROXY=1 node tools/data/people.mjs
 * Kimenet: data/people/hu.json (magyar képviselők, kormánytagok, államfők, pártelnökök) és data/people/world.json (állam- és kormányfők).
 * Csak dokumentált tényt ment: név, születési dátum, tisztség és annak ideje. Tulajdonságot, értékelést nem.
 */
import { applyManual } from './world-manual.mjs';
import fs from 'node:fs';
import { sparql, chunks, cached, LABEL } from './wikidata.mjs';

const today = new Date().toISOString().slice(0, 10), V = (l) => l.map((x) => 'wd:' + x).join(' ');
const TERMS = { Q50357345: ['2014', '2014-05-06', '2018-05-07'], Q53342462: ['2018', '2018-05-08', '2022-05-01'], Q111389391: ['2022', '2022-05-02', '2026-05-08'], Q138412026: ['2026', '2026-05-09', null] };
const GROUP = { Fidesz: 'FIDESZ', 'Kereszténydemokrata Néppárt': 'KDNP', Jobbik: 'JOBBIK', 'Magyar Szocialista Párt': 'MSZP', 'Lehet Más a Politika': 'LMP', 'Párbeszéd – A Zöldek Pártja': 'PM', 'Demokratikus Koalíció': 'DK', 'Momentum Mozgalom': 'MOM', 'Mi Hazánk Mozgalom': 'MH', 'Tisztelet és Szabadság Párt': 'TISZA', 'független politikus': 'FUGG', 'Együtt – a Korszakváltók Pártja': 'EGYUTT', 'Magyar Kétfarkú Kutya Párt': 'MKKP', 'Magyar Liberális Párt': 'LIB' };
const COUNTY = { Budapesti: 'BU', Baranya: 'BA', 'Bács-Kiskun': 'BK', Békés: 'BE', 'Borsod-Abaúj-Zemplén': 'BZ', Csongrád: 'CS', 'Csongrád-Csanád': 'CS', Fejér: 'FE', 'Győr-Moson-Sopron': 'GS', 'Hajdú-Bihar': 'HB', Heves: 'HE', 'Jász-Nagykun-Szolnok': 'JN', 'Komárom-Esztergom': 'KE', Nógrád: 'NO', Pest: 'PE', Somogy: 'SO', 'Szabolcs-Szatmár-Bereg': 'SZ', Tolna: 'TO', Vas: 'VA', Veszprém: 'VE', Zala: 'ZA' };
const district = (l) => { const m = /^(.+?)(?: megyei| vármegyei)? (\d+)\. sz\./.exec(l ?? ''); const c = m && COUNTY[m[1]]; return c ? c + String(m[2]).padStart(2, '0') : null; };
const date = (s) => (/^\d{4}-\d\d-\d\d$/.test(s ?? '') ? s : null), blank = (s) => !s || /^http/.test(s) || /^t\d+$/.test(s);

// ---- 1. országgyűlési képviselők, négy ciklus ----
const mpRows = await sparql(`SELECT ?p ?term ?s ?e ?distLabel ?grpLabel ?partyLabel ?causeLabel WHERE { VALUES ?term { ${V(Object.keys(TERMS))} } ?p p:P39 ?st . ?st ps:P39 wd:Q17590876 ; pq:P2937 ?term . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } OPTIONAL { ?st pq:P768 ?dist } OPTIONAL { ?st pq:P4100 ?grp } OPTIONAL { ?st pq:P102 ?party } OPTIONAL { ?st pq:P1534 ?cause } ${LABEL} }`);
// ---- 2. országos tisztségek (Magyarországra vonatkozó pozíciók) ----
const jur = await sparql(`SELECT ?p ?pos ?posLabel ?s ?e WHERE { ?p p:P39 ?st . ?st ps:P39 ?pos . ?pos wdt:P1001|wdt:P17 wd:Q28 . FILTER(?pos NOT IN (wd:Q17590876, wd:Q2922332, wd:Q115492874)) OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } FILTER(!BOUND(?e) || ?e >= "2014-01-01T00:00:00Z"^^xsd:dateTime) FILTER(BOUND(?s) && ?s >= "1998-01-01T00:00:00Z"^^xsd:dateTime) ${LABEL} }`);
const kindOf = (q, l) => (q === 'Q3315094' ? 'pm' : q === 'Q520765' ? 'pres' : q === 'Q468879' ? 'spk' : q === 'Q383291' ? 'lmayor' : /Nemzeti Bank elnöke/.test(l) ? 'cb' : /legfőbb ügyész/.test(l) ? 'pg' : /Alkotmánybíróságának elnöke/.test(l) ? 'cc' : /Kúria elnöke/.test(l) ? 'sc' : /Számvevőszék.*elnök/.test(l) ? 'sao' : /miniszterelnök-helyettes/.test(l) ? 'dpm' : /miniszter(e)?$/.test(l) && !/helyettes|biztos/.test(l) ? 'min' : null);
const title = (l) => l.replace(/^Magyarország /, '').replace(/minisztere$/, 'miniszter').replace(/^(.)/, (c) => c.toLowerCase()).replace(/^miniszterelnökséget/, 'Miniszterelnökséget').replace(/^miniszterelnöki Kabinetirodát/, 'Miniszterelnöki Kabinetirodát');
// ---- 3. pártelnökök: a párt elemének P488 állítása és az általános „pártelnök” tisztség ----
const PARTY = { Q387006: 'FIDESZ', Q277879: 'KDNP', Q633442: 'JOBBIK', Q753223: 'MSZP', Q54801: 'LMP', Q15177537: 'PM', Q847504: 'DK', Q28563736: 'MOM', Q55443054: 'MH', Q125418097: 'TISZA', Q832920: 'MKKP' };
const chairs = await sparql(`SELECT ?party ?p ?s ?e WHERE { VALUES ?party { ${V(Object.keys(PARTY))} } ?party p:P488 ?st . ?st ps:P488 ?p . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } }`);
const chairs2 = await sparql(`SELECT ?party ?p ?posLabel ?s ?e WHERE { VALUES ?party { ${V(Object.keys(PARTY))} } ?p p:P39 ?st . ?st ps:P39 ?pos ; pq:P642|pq:P1001|pq:P2389|pq:P108 ?party . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } ${LABEL} }`);
/**
 * Sajtóforrásból ellenőrzött pártelnöki adatok ott, ahol a Wikidata hiányos vagy csak évre pontos.
 * [név, párt, kezdet, vég, {co: társelnök, src: forrás, approx: a záródátum közelítő, note}]
 */
const CURATED = [
  ['Dobrev Klára', 'DK', '2025-06-02', '2026-06-08', { src: 'https://444.hu/2025/06/02/nahat-dobrev-klarat-valasztottak-a-dk-uj-elnokenek', approx: true, note: 'A 2026. áprilisi választás után lemondott; utódját 2026. június 8-án választották meg.' }],
  ['Varju László', 'DK', '2026-06-08', null, { src: 'https://444.hu/2026/06/08/varju-laszlo-lett-a-dk-uj-elnoke' }],
  ['Tóth Bertalan', 'MSZP', '2020-09-19', '2022-10-22', { co: true, src: 'https://hvg.hu/gazdasag/20200919_kunhalmi_agnes_toth_bertalan_mszp_tarselnok_2022_es_valasztas_europai_unio' }],
  ['Kunhalmi Ágnes', 'MSZP', '2020-09-19', '2024-06-30', { co: true, src: 'https://444.hu/2024/06/22/lemondott-kunhalmi', approx: true, note: '2024 júniusának végén mondott le.' }],
  ['Komjáthi Imre', 'MSZP', '2022-10-22', '2024-06-30', { co: true, src: 'https://telex.hu/belfold/2022/10/22/mszp-tisztujitas-kunhalmi-agnes-komjathi-imre', approx: true, note: '2024 júniusának végén mondott le.' }],
  ['Komjáthi Imre', 'MSZP', '2024-10-19', null, { src: 'https://infostart.hu/belfold/2024/10/19/az-mszp-uj-elnoke-megkezdte-a-part-2026-os-kampanyat' }],
  ['Adorján Béla', 'JOBBIK', '2024-06-29', null, { src: 'https://telex.hu/belfold/2024/06/29/jobbik-gyongyosi-marton-adorjan-bela' }],
  ['Keresztes László Lóránt', 'LMP', '2018-05-26', '2019-11-23', { co: true, src: 'https://infostart.hu/sport/2018/05/26/uj-tarselnoke-van-az-lmp-nek', approx: true, note: '2019. május 26-án a vezetőséggel együtt lemondott; az új társelnököt 2019. november 23-án választották meg.' }],
  ['Kanász-Nagy Máté', 'LMP', '2020-08-30', '2022-08-27', { co: true, src: 'https://hvg.hu/itthon/20220827_Schmuck_Erzsebet_es_Ungar_Peter_lett_az_LMP_tarselnoke' }],
  ['Ungár Péter', 'LMP', '2022-08-27', null, { co: true, src: 'https://telex.hu/belfold/2022/08/27/lmp-tisztujitas-eredmeny-ungar-peter' }],
  ['Schmuck Erzsébet', 'LMP', null, '2024-08-25', { co: true, src: 'https://telex.hu/belfold/2024/08/25/lmp-keresztes-laszlo-lorant-kilepes-ungar-peter-schmuck-erzsebet', approx: true, note: '2024 augusztusában kilépett a pártból.' }],
  ['Gelencsér Ferenc', 'MOM', '2022-05-29', '2024-01-28', { src: 'https://telex.hu/belfold/2024/01/28/momentum-tisztujitas-donath-anna-visszater-elnok-valasztasok' }],
  ['Donáth Anna', 'MOM', '2024-01-28', '2024-06-10', { src: 'https://444.hu/2024/06/10/a-momentum-elnoksege-is-lemond' }],
  ['Tompos Márton', 'MOM', '2024-07-07', null, { src: 'https://444.hu/2024/07/07/tompos-marton-a-momentum-uj-elnoke' }],
];
/** Közjogi tisztség, amelyet a Wikidata nem tartalmaz: [név, fajta, kezdet, vég, forrás] */
const OFFICES = [['Sulyok Tamás', 'cc', '2016-11-22', '2024-03-05', 'https://telex.hu/belfold/2024/02/27/sulyok-tamas-koztarsasagi-elnok-alkotmanybiro-kazai-viktor-zoltan-elemzes']];
const curNames = [...new Set([...CURATED.map((m) => m[0]), ...OFFICES.map((m) => m[0])])];
const manual = await sparql(`SELECT ?p ?pLabel WHERE { VALUES ?n { ${curNames.map((m) => `"${m}"@hu`).join(' ')} } ?p rdfs:label ?n ; wdt:P31 wd:Q5 ; wdt:P27 wd:Q28 . ${LABEL} }`);

// ---- személyek és teljes pályájuk ----
const ids = [...new Set([...mpRows.map((x) => x.p), ...jur.filter((x) => kindOf(x.pos, x.posLabel)).map((x) => x.p), ...chairs.map((x) => x.p), ...chairs2.filter((x) => /elnök$/.test(x.posLabel) && !/al|helyettes/.test(x.posLabel)).map((x) => x.p), ...manual.map((x) => x.p)])].filter((q) => /^Q\d+$/.test(q));
const det = [], career = [];
for (const c of chunks(ids, 120)) {
  det.push(...await sparql(`SELECT ?p ?pLabel ?born ?died ?sex ?img ?wiki WHERE { VALUES ?p { ${V(c)} } ?p wdt:P31 wd:Q5 . OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P570 ?died } OPTIONAL { ?p wdt:P21 ?sex } OPTIONAL { ?p wdt:P18 ?img } OPTIONAL { ?wiki schema:about ?p ; schema:isPartOf <https://hu.wikipedia.org/> } ${LABEL} }`));
  career.push(...await sparql(`SELECT ?p ?pos ?posLabel ?s ?e ?ofLabel WHERE { VALUES ?p { ${V(c)} } ?p p:P39 ?st . ?st ps:P39 ?pos . FILTER(?pos != wd:Q17590876) OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } OPTIONAL { ?st pq:P642|pq:P1001|pq:P2389|pq:P108 ?of } ${LABEL} }`));
}
const P = new Map();
for (const d of det) { const o = P.get(d.p) ?? { q: d.p, n: d.pLabel, o: [] }; if (date(d.born) && (!o.b || d.born < o.b)) o.b = d.born; if (date(d.died)) o.d = d.died; if (d.sex) o.x = d.sex === 'Q6581072' ? 1 : 0; if (d.img && !o.img) o.img = decodeURIComponent(d.img.split('/Special:FilePath/')[1] ?? ''); if (d.wiki) o.wiki = decodeURIComponent(d.wiki.split('/wiki/')[1]); P.set(d.p, o); }
const key = (a) => JSON.stringify(a), add = (q, rec) => { const o = P.get(q); if (o && !o.o.some((x) => key(x) === key(rec))) o.o.push(rec); };

for (const x of mpRows) { const [t, a, b] = TERMS[x.term], s = date(x.s), e = date(x.e); add(x.p, ['mp', s && s > a ? s : a, e && (!b || e < b) ? e : b, t, GROUP[x.grpLabel] ?? GROUP[x.partyLabel] ?? null, district(x.distLabel), blank(x.causeLabel) ? undefined : x.causeLabel].filter((v, i) => i < 6 || v !== undefined)); }
for (const x of jur) { const k = kindOf(x.pos, x.posLabel); if (k && date(x.s)) add(x.p, k === 'min' || k === 'dpm' ? [k, x.s, date(x.e), title(x.posLabel)] : [k, x.s, date(x.e)]); }
for (const x of chairs) if (date(x.s)) add(x.p, ['lead', x.s, date(x.e), PARTY[x.party]]);
for (const x of chairs2) if (/elnök$/.test(x.posLabel) && !/al|helyettes/.test(x.posLabel) && date(x.s)) { const o = P.get(x.p), same = o?.o.find((r) => r[0] === 'lead' && r[3] === PARTY[x.party] && Math.abs(Date.parse(r[1]) - Date.parse(x.s)) < 400 * 864e5); if (same) { if (x.s.slice(5) !== '01-01') same[1] = x.s; if (date(x.e) && (!same[2] || date(x.e).slice(5) !== '01-01')) same[2] = date(x.e); } else add(x.p, ['lead', x.s, date(x.e), PARTY[x.party]]); }
for (const [name, party, from, to, meta] of CURATED) {
  let hit = manual.filter((x) => x.pLabel === name).map((x) => x.p).filter((q) => P.has(q));
  if (hit.length > 1) hit = hit.filter((q) => P.get(q).o.some((r) => r[0] === 'mp' || r[0] === 'lead'));
  if (hit.length > 1) { console.warn('kézi sor nem azonosítható egyértelműen:', name, hit.join(',')); continue; }
  if (!hit.length) { const q = 'M-' + name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z]+/g, '-').toLowerCase(); if (!P.has(q)) P.set(q, { q, n: name, o: [] }); hit = [q]; }
  const o = P.get(hit[0]), near = (r) => r[0] === 'lead' && r[3] === party && (from ? Math.abs(Date.parse(r[1]) - Date.parse(from)) < 400 * 864e5 : !r[2] || r[2] > to);
  const old = o.o.find(near), rec = ['lead', from ?? old?.[1], to, party, { ...meta, manual: true, ...(from ? {} : { y: true }) }];
  if (!rec[1]) { console.warn('kézi sor kezdet nélkül:', name); continue; }
  if (old) o.o.splice(o.o.indexOf(old), 1); o.o.push(rec);
}
for (const [name, kind, from, to, src] of OFFICES) { const hit = manual.filter((x) => x.pLabel === name).map((x) => x.p).filter((q) => P.has(q) && P.get(q).o.length); if (hit.length !== 1) { console.warn('közjogi sor nem azonosítható:', name, hit.length); continue; } add(hit[0], [kind, from, to, { src, manual: true }]); }
for (const o of P.values()) for (const r of o.o) if (r[0] === 'lead' && !r[4]?.manual && (r[1].endsWith('-01-01') || r[2]?.endsWith('-01-01'))) r[4] = { ...(r[4] ?? {}), y: true };
// a pálya többi, időponttal dokumentált állomása (államtitkár, EP-képviselő, polgármester, jegybankelnök …)
const seen = new Set();
const VAGUE = /^(alelnök|pártelnök|elnök|szóvivő|frakcióvezető|államtitkár|kormánybiztos|egyetemi oktató|tag|igazgató|főigazgató|képviselő|tanácsadó)$/;
for (const x of career) { if (kindOf(x.pos, x.posLabel) || !date(x.s) || blank(x.posLabel) || /^Q\d+$/.test(x.posLabel)) continue; const of = blank(x.ofLabel) || /^Q\d+$/.test(x.ofLabel ?? '') ? '' : x.ofLabel; if (!of && VAGUE.test(x.posLabel)) continue; const k = [x.p, x.pos, x.s].join('|'); if (seen.has(k)) continue; seen.add(k); if (/elnök$/.test(x.posLabel) && PARTY_NAME(of)) continue; add(x.p, ['oth', x.s, date(x.e), of && !x.posLabel.includes(of) ? `${x.posLabel} (${of})` : x.posLabel]); }
function PARTY_NAME(s) { return Object.keys(GROUP).includes(s); }

const people = [...P.values()].filter((p) => p.o.length && !/^Q\d+$/.test(p.n)).map((p) => ({ ...p, o: p.o.sort((a, b) => (a[1] ?? '') < (b[1] ?? '') ? -1 : 1) })).sort((a, b) => a.n.localeCompare(b.n, 'hu'));
// ---- hivatalos ellenőrzés: az NVI egyéni győztesei (2022, 2026) ----
const NVI = { 2022: ['04022333', '04161400'], 2026: ['04112100', '05071600'] }, checks = {};
const nvi = (y, dir, n) => cached(`nvi:${y}:${n}`, async () => { const r = await fetch(`https://vtr.valasztas.hu/ogy${y}/data/${NVI[y][dir === 'ver' ? 0 : 1]}/${dir}/${n}.json`); if (!r.ok) throw new Error(`NVI ${y} ${n}: HTTP ${r.status}`); return r.json(); });
const tok = (s) => s.toLocaleUpperCase('hu').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\bDR\.?\s*/g, '').replace(/[.,-]/g, ' ').split(/\s+/).filter(Boolean);
const same = (a, b) => { const A = tok(a), B = tok(b), c = A.filter((t) => B.includes(t)).length; return c >= 2 && (c === A.length || c === B.length); };
const proper = (s) => s.toLocaleLowerCase('hu').replace(/(^|[\s.-])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('hu'));
const NVIP = (s) => (/^FIDESZ/.test(s) ? 'FIDESZ' : /^TISZA/.test(s) ? 'TISZA' : /^MI HAZÁNK/.test(s) ? 'MH' : null);
for (const y of Object.keys(NVI)) {
  const adat = (await nvi(y, 'ver', 'OevkAdatok')).list, jel = new Map((await nvi(y, 'ver', 'EgyeniJeloltek')).list.map((x) => [x.ej_id, x])), jkv = (await nvi(y, 'szavossz', 'OevkJkv')).list;
  const reg = new Map(adat.map((a) => [a.maz, COUNTY[proper(a.maz_nev.replace(/ (vármegye|megye|főváros)$/i, '')).replace(/^Budapest$/, 'Budapesti')] ?? COUNTY[Object.keys(COUNTY).find((k) => tok(k).join() === tok(a.maz_nev.replace(/ (vármegye|megye|főváros)$/i, '')).join())]]));
  const [t0, t1] = Object.values(TERMS).find((t) => t[0] === y).slice(1), term = (p) => p.o.filter((r) => r[0] === 'mp' && r[3] === y), c = { districts: jkv.length, matched: 0, moved: [], alias: [], added: [] };
  for (const o of jkv) {
    const code = reg.get(o.maz) + o.evk, w = jel.get(o.egyeni_jkv.tetelek.find((t) => t.mandatum === 1).ej_id), here = people.filter((p) => term(p).some((r) => r[5] === code));
    let p = here.find((q) => same(q.n, w.neve));
    if (p) c.matched++;
    else if ((p = people.find((q) => same(q.n, w.neve) && term(q).length))) { for (const r of term(p)) r[5] = code; c.moved.push(`${p.n}: ${code}`); }
    else if (here.length === 1 && !people.some((q) => same(q.n, w.neve))) { p = here[0]; p.an = proper(w.neve); c.alias.push(`${p.n} = ${p.an}`); }
    else { p = people.find((q) => same(q.n, w.neve)); if (!p) { p = { q: 'NVI-' + w.kpn_id, n: proper(w.neve), o: [] }; people.push(p); } const prev = p.o.filter((r) => r[0] === 'mp').pop(); p.o.push(['mp', t0, t1, y, NVIP(w.jlcs_nev) && prev?.[4] && ['FIDESZ', 'KDNP'].includes(prev[4]) ? prev[4] : NVIP(w.jlcs_nev), code, { src: 'nvi' }]); c.added.push(`${p.n}: ${code}`); }
    // a körzetben tévesen szereplő más képviselő listásnak számít
    for (const q of here) if (q !== p) for (const r of term(q)) if (r[5] === code) r[5] = null;
  }
  checks[y] = c; console.log('NVI', y, '| egyezik', c.matched, '| körzet javítva', c.moved.join('; ') || '–', '| hivatalos névvel', c.alias.join('; ') || '–', '| hivatalos adatból pótolva', c.added.join('; ') || '–');
}
people.sort((a, b) => a.n.localeCompare(b.n, 'hu'));
// a forrásban hibásan rögzített (a kezdeténél korábban végződő) időszak nem kerül be
let bad = 0; for (const o of people) for (let i = o.o.length - 1; i >= 0; i--) if (o.o[i][2] && o.o[i][1] > o.o[i][2]) { o.o.splice(i, 1); bad++; } if (bad) console.warn('kihagyott, fordított időszakú sor:', bad);
// hivatalos ellenőrzés nélküli ciklus (2014, 2018): ha két képviselő ugyanarra a körzetre van rögzítve, az marad, akit a 2022-es hivatalos adat is ott mutat;
// a másik a saját 2022-es (hivatalosan ellenőrzött) körzetébe kerül, ha az abban a ciklusban szabad, különben körzet nélkül marad
{ const ov = (a, b) => a[1] <= (b[2] ?? '9999') && b[1] <= (a[2] ?? '9999'), d22 = (o) => o.o.find((r) => r[0] === 'mp' && r[3] === '2022' && r[5])?.[5];
  for (const term of ['2014', '2018']) { const rows = []; for (const o of people) for (const r of o.o) if (r[0] === 'mp' && r[3] === term && r[5]) rows.push({ o, r });
    for (const x of rows) for (const y of rows) { if (x === y || x.r[5] !== y.r[5] || !x.r[5] || !ov(x.r, y.r)) continue; const keep = d22(x.o) === x.r[5] ? x : d22(y.o) === y.r[5] ? y : null, move = keep === x ? y : keep === y ? x : null; if (!move) { console.warn('körzetütközés, nem feloldható:', term, x.o.n, y.o.n, x.r[5]); continue; }
      const to = d22(move.o), free = to && !rows.some((z) => z !== move && z.r[5] === to && ov(z.r, move.r)); console.warn(`körzet javítva (${term}):`, move.o.n, move.r[5], '→', free ? to : 'ismeretlen'); move.r[5] = free ? to : null; move.r[6] = { ...(move.r[6] ?? {}), fix: 'coll' }; } } }
// ---- ellenőrzés: a négy játékbeli kezdőnapon hivatalban lévők ----
const at = (d, k) => people.filter((p) => p.o.some((r) => r[0] === k && r[1] <= d && (!r[2] || r[2] > d)));
for (const d of ['2018-05-18', '2022-05-24', '2026-01-05', '2027-01-01']) {
  const mp = at(d, 'mp'), g = {}; for (const p of mp) { const r = p.o.find((r) => r[0] === 'mp' && r[1] <= d && (!r[2] || r[2] > d)); g[r[4] ?? '?'] = (g[r[4] ?? '?'] ?? 0) + 1; }
  console.log(d, '| képviselő', mp.length, JSON.stringify(g), '| kormányfő', at(d, 'pm').map((p) => p.n).join('/'), '| államfő', at(d, 'pres').map((p) => p.n).join('/'), '| miniszter', at(d, 'min').length, '| jegybank', at(d, 'cb').map((p) => p.n).join('/'), '| legfőbb ügyész', at(d, 'pg').map((p) => p.n).join('/'), '| AB', at(d, 'cc').map((p) => p.n).join('/'), '| pártelnökök', people.flatMap((p) => p.o.filter((r) => r[0] === 'lead' && r[1] <= d && (!r[2] || r[2] > d)).map((r) => `${r[3]}:${p.n}${r[4]?.y ? '~' : ''}`)).join(', '));
}
fs.writeFileSync('data/people/hu.json', JSON.stringify({ status: 'documented', source: 'Wikidata (CC0)', url: 'https://www.wikidata.org', retrieved: today, note: 'Dokumentált tények: név, születési dátum, tisztség és ideje. A körzeti mandátumok 2022-re és 2026-ra az NVI hivatalos eredményével egyeztetve; a pártelnöki adatok egy része sajtóforrásból (src).', terms: Object.fromEntries(Object.values(TERMS).map(([t, a, b]) => [t, [a, b]])), checks, people }));
console.log('magyar személyek:', people.length, '| születési dátummal', people.filter((p) => p.b).length, '| képpel', people.filter((p) => p.img).length, '|', Math.round(fs.statSync('data/people/hu.json').size / 1024), 'KB');

// ---- a világ állam- és kormányfői ----
const hd = await sparql(`SELECT ?iso ?k ?p ?s ?e WHERE { ?c wdt:P298 ?iso . { ?c p:P35 ?st . ?st ps:P35 ?p . BIND("hos" AS ?k) } UNION { ?c p:P6 ?st . ?st ps:P6 ?p . BIND("hog" AS ?k) } OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } FILTER(!BOUND(?e) || ?e >= "2017-01-01T00:00:00Z"^^xsd:dateTime) }`);
const wid = [...new Set(hd.filter((x) => date(x.s) && /^Q\d+$/.test(x.p)).map((x) => x.p))], wdet = [];
for (const c of chunks(wid, 150)) wdet.push(...await sparql(`SELECT ?p ?pLabel ?en ?born ?sex ?img WHERE { VALUES ?p { ${V(c)} } ?p wdt:P31 wd:Q5 . OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P21 ?sex } OPTIONAL { ?p wdt:P18 ?img } OPTIONAL { ?p rdfs:label ?en . FILTER(LANG(?en) = "en") } SERVICE wikibase:label { bd:serviceParam wikibase:language "hu,en,mul". } }`));
// a Wikidata a személynevek egy részét a többnyelvű (mul) címkében tárolja: a magyar és az angol után ez a tartalék
const W = new Map(); for (const d of wdet) { const o = W.get(d.p) ?? { q: d.p, n: d.pLabel }; if (d.en && d.en !== o.n) o.en = d.en; if (date(d.born) && (!o.b || d.born < o.b)) o.b = d.born; if (d.sex) o.x = d.sex === 'Q6581072' ? 1 : 0; if (d.img && !o.img) o.img = decodeURIComponent(d.img.split('/Special:FilePath/')[1] ?? ''); W.set(d.p, o); }
const offices = {}; for (const x of hd) if (date(x.s) && !(date(x.e) && x.e < x.s) && W.has(x.p) && !/^Q\d+$/.test(W.get(x.p).n)) { const l = (offices[x.iso] ??= []); if (!l.some((r) => r[0] === x.k && r[1] === x.p && r[2] === x.s)) l.push([x.k, x.p, x.s, date(x.e)]); }
for (const l of Object.values(offices)) l.sort((a, b) => (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
// ügyvivők: a Wikidata nem különbözteti meg az ideiglenesen (hivatalból) eljáró tisztségviselőt; a sajtóforrásból ellenőrzött esetek jelölést kapnak
const ACTING = [
  ['SRB', 'hos', '2026-09-27', 'a Nemzetgyűlés elnökeként az államfő lemondása után', 'https://www.b92.net/english/politics/271404/vucic-hands-over-presidential-duties-to-ana-brnabic-photosvideo/vest'],
  ['SRB', 'hos', '2026-11-19', 'a Nemzetgyűlés elnökeként; az elnökválasztást 2026. december 27-re írták ki', 'https://n1info.rs/english/news/serbian-parliament-speaker-cupic-calls-presidential-election-for-december-27/'],
];
for (const [iso, k, s, note, src] of ACTING) { const r = (offices[iso] ?? []).find((x) => x[0] === k && x[2] === s); if (r) r[4] = { act: 1, note, src }; else console.warn('ügyvivő bejegyzés nem található:', iso, k, s); }
// kézi, forrásolt javítások (késő vagy hiányzó Wikidata-állítások)
applyManual(offices, W);
const used = new Set(Object.values(offices).flat().map((r) => r[1]));
fs.writeFileSync('data/people/world.json', JSON.stringify({ status: 'documented', source: 'Wikidata (CC0): államfő (P35) és kormányfő (P6) állítások kezdő- és záródátummal', url: 'https://www.wikidata.org', retrieved: today, offices, people: [...W.values()].filter((p) => used.has(p.q)).sort((a, b) => a.q.localeCompare(b.q)) }));
console.log('világ: országok', Object.keys(offices).length, '| személyek', used.size, '| képpel', [...W.values()].filter((p) => used.has(p.q) && p.img).length, '|', Math.round(fs.statSync('data/people/world.json').size / 1024), 'KB');
