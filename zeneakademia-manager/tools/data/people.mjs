/**
 * A Zeneakadémia Manager dokumentált személyi és intézményi adatbázisa a Wikidatából (CC0).
 *   NODE_USE_ENV_PROXY=1 node tools/data/people.mjs          (a zeneakademia-manager könyvtárból)
 * Kimenet:
 *   data/inst/institutions.json – a tizenhat zenei felsőoktatási intézmény törzsadatai (alapítás, hely, honlap, létszám)
 *   data/people/lfze.json       – mindenki, akit a Wikidata a Liszt Ferenc Zeneművészeti Egyetemhez köt (ott tanult: P69, ott dolgozott: P108)
 *   data/people/intl.json       – a tizenöt külföldi intézmény tanárai (P108) és legismertebb növendékei (P69, intézményenként a TOP legtöbb wikiszócikkel rendelkező)
 * Csak dokumentált tényt ment: név, dátumok, nem, foglalkozás és hangszer, tanulmányok, munkahelyek, tisztségek, díjak,
 * tanár–tanítvány kapcsolatok, tagságok, műfajok. Tulajdonságot, értékelést, játékmechanikai értéket nem.
 * Nem nyilvános hallgatói adatot nem gyűjt: csak az kerül be, akinek nyilvános Wikidata-eleme van.
 * A Wikidatából hiányzó intézményvezetői sorokat a MANUAL tábla pótolja, „manual” jelöléssel (lásd docs/ADATFORRASOK.md).
 * A közös Wikidata-segéd (gyorsítótár, udvarias ütemezés) a GPS-é: political-simulator/tools/data/wikidata.mjs.
 * A lekérdezések szigorúan egymás után futnak, mindig konkrét elemhez horgonyozva; a GPS_CACHE könyvtár megőrzi az eredményt a futások között.
 */
import fs from 'node:fs';
import { sparql, chunks, LABEL } from '../../../political-simulator/tools/data/wikidata.mjs';

/** TOP: intézményenként ennyi növendék kerül a nemzetközi fájlba (220-ról csökkentve, hogy az intl.json 1,1 MB alatt maradjon); CH: egy lekérdezés ennyi elemre vonatkozik. */
const today = new Date().toISOString().slice(0, 10), LFZE = 'Q847099', TOP = 115, CH = 150;
const V = (l) => l.map((x) => 'wd:' + x).join(' '), isQ = (s) => /^Q\d+$/.test(s ?? ''), num = (q) => +q.slice(1), byQ = (a, b) => num(a) - num(b);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), uniq = (l) => [...new Set(l)], cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** Lekérdezés türelmes ismétléssel: a segéd rövid próbálkozásai után fél–két perc várakozás, legfeljebb négyszer. */
async function ask(q) { for (let i = 0; ; i++) { try { return await sparql(q); } catch (e) { if (i >= 4) throw e; const w = 30 * (i + 1); console.warn(`  Wikidata: ${String(e.message).slice(0, 90)} – várakozás ${w} mp`); await sleep(w * 1000); } } }
const each = async (ids, make) => { const out = []; for (const c of chunks(ids, CH)) out.push(...await ask(make(V(c)))); return out; };
const group = (rows, k) => { const m = new Map(); for (const r of rows) { if (!m.has(r[k])) m.set(r[k], []); m.get(r[k]).push(r); } return m; };

/**
 * A tizenhat intézmény: [azonosító, Wikidata-elem, ISO-kód, város eleme, beállítások].
 * alt: ugyanannak az intézménynek másik Wikidata-eleme (a személyek mindkettőnél számítanak);
 * altMusic: a másik elem tágabb intézmény (a prágai AMU színház- és filmművészeti karai is), ezért onnan csak a zenei pályájúak számítanak;
 * mixed: az elem más művészeti ágakat is felölel (színház, tánc, film, képzőművészet), ezért a nemzetközi fájlba innen csak a zenei pályájúak kerülnek.
 */
const MIX = { mixed: true };
const INST = [
  ['lfze', LFZE, 'HUN', 'Q1781'], ['mdw', 'Q686522', 'AUT', 'Q1741', MIX], ['moz', 'Q871369', 'AUT', 'Q34713', MIX], ['ram', 'Q1144673', 'GBR', 'Q84'], ['rcm', 'Q304985', 'GBR', 'Q84'],
  ['juil', 'Q503246', 'USA', 'Q60', MIX], ['curtis', 'Q60450', 'USA', 'Q1345'], ['cnsmdp', 'Q463055', 'FRA', 'Q90', { alt: ['Q2994538'], ...MIX }], ['mosc', 'Q215539', 'RUS', 'Q649'],
  ['hmt', 'Q312578', 'DEU', 'Q2079', MIX], ['udk', 'Q55038', 'DEU', 'Q64', MIX], ['siba', 'Q518851', 'FIN', 'Q1757'], ['chopin', 'Q1340262', 'POL', 'Q270'],
  ['hamu', 'Q12020877', 'CZE', 'Q1085', { alt: ['Q414221'], altMusic: true, ...MIX }], ['nec', 'Q1347162', 'USA', 'Q100'], ['geidai', 'Q1153515', 'JPN', 'Q1490', MIX],
].map(([id, q, iso, city, o]) => ({ id, q, iso, city, alt: [], ...o }));
const LISTED = INST.flatMap((i) => [i.q, ...i.alt]), instOf = new Map(INST.flatMap((i) => [i.q, ...i.alt].map((q) => [q, i])));
/** Az intézmény elemén rögzített vezetők: rektor (P1075), igazgató (P1037), elnök (P488). */
const HEAD = { P1075: 'rektor', P1037: 'igazgató', P488: 'elnök' };
/**
 * Kézi sorok: az intézmény vezetői 1875-től. A Wikidata egyetlen rektori állítást tartalmaz (Vigh Andrea, 2013-tól), a többit ez a tábla pótolja.
 * [név, tisztség, kezdő év, záró év, {born: születési év az azonos nevűek megkülönböztetésére, approx: közelítő évszám}]
 */
/**
 * Kézi sorok: az intézmény vezetői a magyar Wikipédia „Liszt Ferenc Zeneművészeti Egyetem” szócikkének „Igazgatók, főigazgatók és rektorok” listája szerint.
 * A névsor és az évszámok a listából valók; a tisztség megnevezése a szócikk szövegét követi, ahol az megadja, másutt a lista címének megfelelő korszakos megnevezés.
 * Liszt Ferenc elnöksége (1875–1886) a szócikk történeti fejezetéből való. Jelölések: born – születési év a személy azonosításához; closes – a Wikidata záró dátum nélküli
 * sorát zárja le; nowd – a személynek nincs azonosítható Wikidata-eleme, ezért kézi személyként kerül a fájlba (csak a listában közölt adatokkal).
 */
const MANUAL = [
  ['Liszt Ferenc', 'elnök', '1875', '1886'], ['Erkel Ferenc', 'igazgató', '1875', '1887'], ['Mihalovich Ödön', 'igazgató', '1887', '1919'], ['Dohnányi Ernő', 'főigazgató', '1919', '1919'],
  ['Hubay Jenő', 'főigazgató', '1919', '1934'], ['Dohnányi Ernő', 'főigazgató', '1934', '1943'], ['Zathureczky Ede', 'igazgató', '1943', '1957'],
  ['Szabolcsi Bence', 'az igazgatótanács elnöke', '1957', '1958'], ['Szabó Ferenc', 'az igazgatótanács tagja', '1957', '1958', { born: 1902 }], ['Kadosa Pál', 'az igazgatótanács tagja', '1957', '1958'],
  ['Szabó Ferenc', 'főigazgató', '1958', '1967', { born: 1902 }], ['Kovács Dénes', 'rektor', '1967', '1980', { born: 1930 }], ['Ujfalussy József', 'rektor', '1980', '1988'], ['Soproni József', 'rektor', '1988', '1994'],
  ['Lantos István', 'rektor', '1994', '1997', { born: 1949 }], ['Falvai Sándor', 'rektor', '1997', '2004', { born: 1949 }], ['Batta András', 'rektor', '2004', '2013', { born: 1953 }],
  ['Vigh Andrea', 'rektor', '2013', '2023', { born: 1962, closes: true }], ['Kutnyánszky Csaba', 'rektori feladatokkal megbízott rektorhelyettes', '2023', '2025'],
  ['Farkas Gábor', 'rektor', '2025', null, { nowd: 'hu-farkas-gabor-zongoramuvesz', x: 0, occ: ['zongoraművész'], maj: ['piano'] }],
];
const MANUAL_URL = 'https://hu.wikipedia.org/wiki/Liszt_Ferenc_Zeneművészeti_Egyetem';
const MANUAL_SRC = 'kézi sor: a magyar Wikipédia „Liszt Ferenc Zeneművészeti Egyetem” szócikkének vezetőlistája szerint (lekérdezve: 2026-12-29)';

// ---- dátumok: napra pontos érték éééé-hh-nn, évre vagy hónapra pontos éééé; az évnél durvább (évtized, század) kimarad ----
const DATE = /^\d{4}-\d\d-\d\d$/;
const dt = (v, prec) => (!DATE.test(v ?? '') ? null : +prec >= 11 ? v : +prec >= 9 ? v.slice(0, 4) : null);
/** Több érték közül a legpontosabb, azon belül a legkorábbi. */
const best = (rows, k, pk) => rows.filter((r) => dt(r[k], r[pk])).map((r) => [Math.min(11, +r[pk]) >= 11 ? 1 : 0, dt(r[k], r[pk])]).sort((a, b) => b[0] - a[0] || cmp(a[1], b[1]))[0]?.[1];
let reversed = 0;
/** Egy állítás időszaka: kezdet (P580), vég (P582); ha egyik sincs, az időpont (P585) mindkettő; tanulmánynál a kezdet utáni időpont a vég (az oklevél éve). */
function span(rs, edu) {
  const pick = (k, pk, last) => { const v = uniq(rs.map((r) => dt(r[k], r[pk])).filter(Boolean)).sort(); return v.length ? (last ? v.at(-1) : v[0]) : null; };
  const t = pick('t', 'tp'); let s = pick('s', 'sp'), e = pick('e', 'ep', true);
  if (!s && !e) s = e = t; else if (edu && s && !e && t && t.slice(0, 4) >= s.slice(0, 4)) e = t;
  if (s && e && s.slice(0, 4) > e.slice(0, 4)) { s = e = null; reversed++; }
  return [s, e];
}

// ---- szakkódok az angol foglalkozás- és hangszernevekből: [kód, minta, kizáró minta] ----
const NOTVOICE = /sax|horn|trombon|tuba|drum|guitar|viol|clarinet|flute|recorder|banjo|player|bassoon|oboe|trumpet|cornet|double|contrabass|ukulele|electric|upright|string|figured|keyboard|actor|actress|acting|voice-over/;
const MAJ = [
  ['piano', /pian(o|ist)/, /maker|builder|tuner|technician|manufactur/], ['organ', /\borgan(ist)?\b/, /builder|maker|donor/], ['harpsichord', /harpsichord|clavichord/, /maker|builder/],
  ['harp', /\bharp(ist|er)?\b/, /jew|mouth|maker|glass/], ['guitar', /guitar|\blut(e|enist|ist)\b/, /maker|luthier/], ['accordion', /accordion|bandoneon/], ['cimbalom', /cimbal/],
  ['violin', /\bviolin(ist)?\b|\bfiddler?\b|concertmaster/, /maker|luthier/], ['viola', /\bviol(a|ist)\b/, /gamba|amore|maker/], ['cello', /cell(o|ist)\b/, /maker/],
  ['bass', /double.?bass|contrabass(?!oon)|\bbassist\b|\bbass player\b/], ['flute', /\bfl(a)?ut(e|ist)\b|piccolo/, /maker/], ['oboe', /\bobo(e|ist)\b|english horn|cor anglais/],
  ['clarinet', /clarinet/], ['bassoon', /bassoon/], ['sax', /saxophon/], ['horn', /\bhornist\b|\bhorn player\b|french horn|natural horn|^horn$/], ['trumpet', /trumpet/], ['trombone', /trombon/],
  ['tuba', /\btub(a|ist)\b|euphonium/], ['perc', /percussion|drummer|timpan|\bdrums?\b|drum kit|vibraphon|marimba|xylophon/],
  ['voice', /sing(er|ing)|sopran|\btenor\b|bariton|mezzo|contralto|\balto\b|vocal|countertenor|\bvoice\b|\bbasso?\b|chorister/, NOTVOICE],
  ['choir', /choir ?(master|director|conductor|leader)|chorus ?master|choral (conductor|director)/], ['conducting', /\bconduct(or|ing)\b|kapellmeister|music director|bandmaster/, /choral|choir|chorus|train|tram|bus|ticket/],
  ['composition', /compos(er|ition)|songwriter|arranger|orchestrator/, /typeset|chess/], ['musicology', /musicolog|music histor|music critic|music theor|music scholar/],
  ['church', /\bcantor\b|\bkantor\b|hazzan|church musi|precentor/], ['folk', /folk[ -]?(musician|singer|music)/], ['jazz', /jazz/],
  ['early', /early music|\bviol\b|viola da gamba|gambist|recorder player|recorderist|^recorder$|baroque/], ['pedagogy', /teacher|educator|pedagog|professor|lecturer/],
];
const codesOf = (label, instr) => { const s = (label ?? '').toLowerCase(); return instr && s === 'bass' ? ['bass'] : MAJ.filter(([, re, not]) => re.test(s) && !(not && not.test(s))).map(([c]) => c); };
/** A szakkódok magyar megfelelői – kizárólag a magyar leírásban való említés helyének megkereséséhez (rendezéshez), besoroláshoz nem. */
const HU = { piano: /zongor/, organ: /orgon/, harpsichord: /csembal/, harp: /hárf/, guitar: /gitár|lantművész|lantos/, accordion: /harmonik/, cimbalom: /cimbalm|cimbalom/, violin: /(?<!mély)heged/, viola: /brácsa|mélyheged/,
  cello: /gordonka|csell/, bass: /bőgő/, flute: /fuvol/, oboe: /obo[aá]/, clarinet: /klarinét/, bassoon: /fagott/, sax: /szaxofon/, horn: /kürt/, trumpet: /trombit/, trombone: /harson/, tuba: /tub[aá]/, perc: /ütőhangszer|ütős|dobos/,
  voice: /énekes|szoprán|tenor|bariton|basszus|mezzo|\balt\b/, choir: /karnagy|karvezet|kórusvezet|karigazgat/, conducting: /karmester|dirigens/, composition: /zeneszerz|dalszerz|hangszerel/,
  musicology: /zenetudós|zenetörtén|zenekritik|zeneesztét|népzenekutat|zeneelmél|zeneíró/, church: /kántor|egyházzen/, folk: /népzenész|népdalénekes|népi ének/, jazz: /dzsessz|jazz/, early: /régizene|barokk/, pedagogy: /pedagógus|tanár|oktató|professzor/ };
/**
 * Szakkódok sorrendje. A SPARQL-végpont nem adja vissza az állítások lapon látható sorrendjét, ezért a sorrend rögzített szabályt követ:
 * elöl azok a kódok, amelyeket az elem magyar vagy angol leírása is említ, az említés sorrendjében (az a leírás vezet, amelyik több kódot említ, egyezésnél a magyar;
 * a másik a kimaradtakat rendezi), utánuk a foglalkozások (P106), majd a hangszerek (P1303) az elemszám növekvő rendjében; a pedagógia a végére kerül, hacsak nem az egyetlen.
 * A leírás csak rendez: kódot nem ad hozzá, és a fájlokba nem kerül be.
 */
function majors(L, desc) {
  const base = uniq([...L.o.flatMap((x) => codesOf(x.en)), ...L.i.flatMap((x) => codesOf(x.en, true))]), [en, hu] = (desc ?? []).map((d) => (d ?? '').toLowerCase());
  const pe = base.map((c) => (en ?? '').search(MAJ.find((m) => m[0] === c)[1])), ph = base.map((c) => (hu ?? '').search(HU[c])), n = (l) => l.filter((i) => i >= 0).length, [a, b] = n(ph) >= n(pe) ? [ph, pe] : [pe, ph];
  const l = base.map((c, i) => [a[i] >= 0 ? a[i] : b[i] >= 0 ? 1e4 + b[i] : 1e8 + i, c]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  return l.length > 1 && l.includes('pedagogy') ? [...l.filter((c) => c !== 'pedagogy'), 'pedagogy'] : l;
}

// ---- lekérdezések ----
const Q_LIST = (prop, q) => `SELECT DISTINCT ?p ?sl WHERE { ?p wdt:${prop} wd:${q} ; wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl }`;
const Q_CORE = (v) => `SELECT ?p ?hu ?en ?mul ?desc ?dhu ?sex ?sl ?b ?bp ?d ?dp WHERE { VALUES ?p { ${v} } ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl . OPTIONAL { ?p rdfs:label ?hu . FILTER(LANG(?hu) = "hu") } OPTIONAL { ?p rdfs:label ?en . FILTER(LANG(?en) = "en") } OPTIONAL { ?p rdfs:label ?mul . FILTER(LANG(?mul) = "mul") } OPTIONAL { ?p schema:description ?desc . FILTER(LANG(?desc) = "en") } OPTIONAL { ?p schema:description ?dhu . FILTER(LANG(?dhu) = "hu") } OPTIONAL { ?p wdt:P21 ?sex } OPTIONAL { ?p p:P569 ?bs . ?bs a wikibase:BestRank ; psv:P569 ?bv . ?bv wikibase:timeValue ?b ; wikibase:timePrecision ?bp } OPTIONAL { ?p p:P570 ?ds . ?ds a wikibase:BestRank ; psv:P570 ?dv . ?dv wikibase:timeValue ?d ; wikibase:timePrecision ?dp } }`;
const KIND = { o: 'P106', i: 'P1303', g: 'P136', m: 'P463' };
const Q_LAB = (kinds) => (v) => `SELECT ?p ?k ?o ?en ?hu WHERE { VALUES ?p { ${v} } ${[...kinds].map((k) => `{ ?p wdt:${KIND[k]} ?o . BIND("${k}" AS ?k) }`).join(' UNION ')} OPTIONAL { ?o rdfs:label ?en . FILTER(LANG(?en) = "en") } OPTIONAL { ?o rdfs:label ?hu . FILTER(LANG(?hu) = "hu") } }`;
const QUAL = 'OPTIONAL { ?st pqv:P580 ?sv . ?sv wikibase:timeValue ?s ; wikibase:timePrecision ?sp } OPTIONAL { ?st pqv:P582 ?ev . ?ev wikibase:timeValue ?e ; wikibase:timePrecision ?ep }', POINT = 'OPTIONAL { ?st pqv:P585 ?tv . ?tv wikibase:timeValue ?t ; wikibase:timePrecision ?tp }';
const LIVE = 'wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank)', only = (l) => (l ? `VALUES ?org { ${V(l)} } ` : '');
const Q_EDU = (l) => (v) => `SELECT ?p ?st ?org ?s ?sp ?e ?ep ?t ?tp ?degLabel ?majLabel WHERE { VALUES ?p { ${v} } ${only(l)}?p p:P69 ?st . ?st ps:P69 ?org ; ${LIVE} ${QUAL} ${POINT} OPTIONAL { ?st pq:P512 ?deg } OPTIONAL { ?st pq:P812 ?maj } ${LABEL} }`;
const Q_EMP = (l) => (v) => `SELECT ?p ?st ?org ?s ?sp ?e ?ep ?t ?tp ?r1Label ?r2Label ?r3Label WHERE { VALUES ?p { ${v} } ${only(l)}?p p:P108 ?st . ?st ps:P108 ?org ; ${LIVE} ${QUAL} ${POINT} OPTIONAL { ?st pq:P39 ?r1 } OPTIONAL { ?st pq:P794 ?r2 } OPTIONAL { ?st pq:P2868 ?r3 } ${LABEL} }`;
const OF = 'pq:P642|pq:P108|pq:P1001|pq:P2389';
const Q_POS = (l) => (v) => `SELECT ?p ?st ?pos ?posLabel ?s ?sp ?e ?ep ?org WHERE { VALUES ?p { ${v} } ${only(l)}?p p:P39 ?st . ?st ps:P39 ?pos ; ${LIVE} ${l ? `?st ${OF} ?org .` : `OPTIONAL { ?st ${OF} ?org }`} ${QUAL} ${LABEL} }`;
const Q_AWD = (v) => `SELECT ?p ?st ?a ?aLabel ?t ?asl WHERE { VALUES ?p { ${v} } ?p p:P166 ?st . ?st ps:P166 ?a ; ${LIVE} OPTIONAL { ?st pq:P585 ?t } OPTIONAL { ?a wikibase:sitelinks ?asl } ${LABEL} }`;
const Q_STU = (v) => `SELECT ?p ?t WHERE { VALUES ?p { ${v} } { ?p wdt:P1066 ?t } UNION { ?t wdt:P802 ?p } }`;
const Q_ORG = (v) => `SELECT ?o ?oLabel WHERE { VALUES ?o { ${v} } SERVICE wikibase:label { bd:serviceParam wikibase:language "hu,en,mul,de,fr,it,es,pl,cs,ru,nl,sv,fi". } }`;
/** Tartalék név annak, akinek nincs magyar, angol vagy többnyelvű (mul) címkéje: az első latin betűs címke ebben a nyelvi sorrendben. */
const Q_ALT = (v) => `SELECT ?p ?alt WHERE { VALUES ?p { ${v} } SERVICE wikibase:label { bd:serviceParam wikibase:language "de,fr,pl,cs,fi,sv,it,es,nl,da,nb,pt,ro,sk,sl,hr,et,lv,lt,tr,ca,eo,la". ?p rdfs:label ?alt } }`;
const lab = (s) => (!s || isQ(s) || /^http/.test(s) || /^t\d+$/.test(s) ? null : s);

// ---- a személy törzsadatai és címkéi (memóriában gyűjtve, hogy senkit ne kérdezzünk le kétszer) ----
const CORE = new Map(), LAB = new Map();
async function loadCore(ids) {
  const need = uniq(ids).filter((q) => isQ(q) && !CORE.has(q)).sort(byQ); if (!need.length) return;
  for (const [q, rs] of group(await each(need, Q_CORE), 'p')) {
    const r = rs[0], n = r.hu ?? r.en ?? r.mul, en = r.en ?? r.mul, sex = uniq(rs.map((x) => x.sex).filter(Boolean)).sort()[0];
    CORE.set(q, { q, n, ...(en && en !== n ? { en } : {}), b: best(rs, 'b', 'bp'), d: best(rs, 'd', 'dp'), x: sex === 'Q6581072' ? 1 : sex === 'Q6581097' ? 0 : undefined, sl: +r.sl, desc: [r.desc, r.dhu] });
  }
  const bare = need.filter((q) => CORE.get(q) && !CORE.get(q).n); if (bare.length) for (const r of await each(bare, Q_ALT)) if (lab(r.alt)) CORE.get(r.p).n = r.alt;
  for (const q of need) if (!CORE.has(q)) CORE.set(q, null);
}
async function loadLab(ids, kinds) {
  const need = uniq(ids).filter((q) => isQ(q) && !(LAB.has(q) && (LAB.get(q).full || kinds.length < 4))).sort(byQ); if (!need.length) return;
  for (const q of need) LAB.set(q, { o: [], i: [], g: [], m: [], full: kinds.length === 4 });
  for (const r of await each(need, Q_LAB(kinds))) if (isQ(r.o) && !LAB.get(r.p)[r.k].some((x) => x.q === r.o)) LAB.get(r.p)[r.k].push({ q: r.o, en: r.en, hu: r.hu ?? r.en });
  for (const q of need) for (const k of 'oigm') LAB.get(q)[k].sort((a, b) => byQ(a.q, b.q));
}
const majOf = (q) => majors(LAB.get(q), CORE.get(q)?.desc);
/**
 * Zenei pályájú-e (a több művészeti ágat felölelő intézmények szűréséhez): van a pedagógián kívüli szakkódja, vagy a foglalkozása kifejezetten zenei.
 * Akinek színészi, táncos, filmes vagy képzőművészeti foglalkozása is van, annál a puszta „zenész” vagy „énekes” megjelölés nem elég:
 * hangszeres, zeneszerzői, karmesteri vagy zenetudományi kód, illetve operaénekesi foglalkozás kell.
 */
const STAGE = /\bact(or|ress)\b|comedian|\bdanc|choreograph|\bmodel\b|film director|screenwriter|painter|sculptor|architect|photographer|designer|illustrator/, OPERA = /opera|sopran|\btenor\b|bariton|mezzo|contralto|countertenor|\bbasso?\b|lied|oratorio|classical/;
const isMusic = (q) => { const L = LAB.get(q); if (!L) return false; const occ = L.o.map((x) => (x.en ?? '').toLowerCase()), codes = uniq([...L.o.flatMap((x) => codesOf(x.en)), ...L.i.flatMap((x) => codesOf(x.en, true))]).filter((c) => c !== 'pedagogy');
  return occ.some((s) => STAGE.test(s)) ? codes.some((c) => c !== 'voice') || occ.some((s) => OPERA.test(s) && codesOf(s).includes('voice')) : codes.length > 0 || occ.some((s) => /\bmusic(ian)?\b|opera|répétiteur|accompanist|instrumentalist/.test(s)); };

// ---- 1. intézmények: névsorok, törzsadatok ----
console.log('1. intézményi névsorok');
const ROLL = new Map(); // elem → { edu: Map(q → wikiszócikkek száma), emp: … }
for (const q of LISTED) { const r = { edu: new Map(), emp: new Map() }; for (const [k, prop] of [['edu', 'P69'], ['emp', 'P108']]) for (const x of await ask(Q_LIST(prop, q))) if (isQ(x.p)) r[k].set(x.p, +x.sl); ROLL.set(q, r); }
const heads = (await ask(`SELECT ?i ?prop ?p ?s ?sp ?e ?ep WHERE { VALUES ?i { ${V(LISTED)} } VALUES (?prop ?pp ?ps) { ${Object.keys(HEAD).map((p) => `("${p}" p:${p} ps:${p})`).join(' ')} } ?i ?pp ?st . ?st ?ps ?p . ?p wdt:P31 wd:Q5 . ${QUAL} }`)).filter((x) => isQ(x.p));
// a tágabb intézmény (altMusic) névsorából csak a zenei pályájúak számítanak
for (const I of INST) if (I.altMusic) for (const a of I.alt) { const r = ROLL.get(a); await loadLab([...r.edu.keys(), ...r.emp.keys()], 'oi'); for (const k of ['edu', 'emp']) for (const q of [...r[k].keys()]) if (!isMusic(q)) r[k].delete(q); }
const roll = (I, k) => { const m = new Map(); for (const q of [I.q, ...I.alt]) for (const [p, sl] of ROLL.get(q)[k]) m.set(p, sl); return m; };

const facts = await ask(`SELECT ?i ?k ?v ?t WHERE { VALUES ?i { ${V(LISTED)} } { ?i p:P571 ?st . ?st ps:P571 ?v . BIND("founded" AS ?k) } UNION { ?i wdt:P625 ?v . BIND("coord" AS ?k) } UNION { ?i wdt:P856 ?v . BIND("web" AS ?k) } UNION { ?i p:P2196 ?st . ?st ps:P2196 ?v . BIND("students" AS ?k) OPTIONAL { ?st pq:P585 ?t } } UNION { ?i p:P1128 ?st . ?st ps:P1128 ?v . BIND("staff" AS ?k) OPTIONAL { ?st pq:P585 ?t } } }`);
const names = await ask(`SELECT ?i ?hu ?en WHERE { VALUES ?i { ${V(uniq([...LISTED, ...INST.map((i) => i.city)]))} } OPTIONAL { ?i rdfs:label ?hu . FILTER(LANG(?hu) = "hu") } OPTIONAL { ?i rdfs:label ?en . FILTER(LANG(?en) = "en") } }`);
const located = await ask(`SELECT ?i ?c WHERE { VALUES ?i { ${V(LISTED)} } VALUES ?c { ${V(uniq(INST.map((i) => i.city)))} } ?i (wdt:P131|wdt:P159|wdt:P276)/wdt:P131* ?c }`);
const nameOf = (q) => names.find((x) => x.i === q) ?? {};
/** A legfrissebb létszámadat: a legkésőbbi évé (azonos éven belül a legnagyobb); dátum nélküli érték csak akkor, ha nincs keltezett. */
const latest = (q, k) => facts.filter((x) => x.i === q && x.k === k && /^\d+$/.test(x.v)).map((x) => [DATE.test(x.t ?? '') ? +x.t.slice(0, 4) : null, +x.v]).sort((a, b) => (b[0] ?? 0) - (a[0] ?? 0) || b[1] - a[1])[0] ?? [null, null];
const institutions = INST.map((I) => {
  const own = [I.q, ...I.alt], f = (k) => own.map((q) => facts.filter((x) => x.i === q && x.k === k).map((x) => x.v).sort()).find((l) => l.length) ?? [];
  const pt = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(f('coord')[0] ?? ''), num0 = I.altMusic ? [I.q] : own, [sy, sn] = num0.map((q) => latest(q, 'students')).find((x) => x[1] != null) ?? [null, null], staff = num0.map((q) => latest(q, 'staff')).find((x) => x[1] != null)?.[1] ?? null;
  const n = nameOf(I.q), c = nameOf(I.city), ok = located.some((x) => own.includes(x.i) && x.c === I.city), founded = f('founded').filter((v) => DATE.test(v)).map((v) => +v.slice(0, 4)).sort((a, b) => a - b)[0] ?? null;
  return { id: I.id, q: I.q, ...(I.alt.length ? { alt: I.alt } : {}), n: n.hu ?? n.en, en: n.en ?? n.hu, city: c.hu ?? c.en, cityEn: c.en ?? c.hu, ...(ok ? {} : { cityManual: true }), iso: I.iso, founded, lat: pt ? +(+pt[2]).toFixed(4) : null, lon: pt ? +(+pt[1]).toFixed(4) : null, web: f('web')[0] ?? null, students: sn, studentsYear: sy, staff, people: { edu: roll(I, 'edu').size, emp: roll(I, 'emp').size } };
});

// ---- 2. a Liszt Ferenc Zeneművészeti Egyetem személyi köre ----
console.log('2. LFZE: törzsadatok');
const I0 = INST[0], lfzeIds = new Set([...roll(I0, 'edu').keys(), ...roll(I0, 'emp').keys(), ...heads.filter((h) => h.i === LFZE).map((h) => h.p)]);
await loadCore([...lfzeIds]);
// kézi sorok azonosítása: előbb az LFZE-hez kötött személyek magyar címkéje, aztán pontos címke szerinti keresés a zenei foglalkozású emberek között
const manualHit = [];
{ const music = (q) => majOf(q).length > 0, fit = (q, hint) => CORE.get(q) && (!hint?.born || CORE.get(q).b?.slice(0, 4) === String(hint.born));
  const found = MANUAL.map(([name, , , , hint]) => (hint?.nowd ? [] : [...lfzeIds].filter((q) => CORE.get(q)?.n === name && fit(q, hint))));
  const rest = uniq(MANUAL.filter((m, i) => !m[4]?.nowd && found[i].length !== 1).map((m) => m[0]));
  const cand = rest.length ? await ask(`SELECT ?p ?n WHERE { VALUES ?n { ${rest.map((n) => `"${n}"@hu`).join(' ')} } ?p rdfs:label ?n ; wdt:P31 wd:Q5 }`) : [];
  await loadCore([...lfzeIds, ...cand.map((x) => x.p)]); await loadLab([...lfzeIds, ...cand.map((x) => x.p)].sort(byQ), 'oigm');
  MANUAL.forEach(([name, , , , hint], i) => {
    if (hint?.nowd) { manualHit.push(null); return; }
    let hit = found[i];
    if (hit.length !== 1) hit = uniq([...found[i], ...cand.filter((x) => x.n === name).map((x) => x.p)]).filter((q) => fit(q, hint) && music(q));
    if (hit.length > 1 && hit.some((q) => lfzeIds.has(q))) hit = hit.filter((q) => lfzeIds.has(q));
    manualHit.push(hit.length === 1 ? hit[0] : null); if (hit.length === 1) lfzeIds.add(hit[0]);
  }); }
const lfzeList = [...lfzeIds].filter((q) => CORE.get(q)?.n).sort(byQ), inLfze = new Set(lfzeList);
console.log('   személyek:', lfzeList.length, '| címke nélkül kimaradt:', lfzeIds.size - lfzeList.length);

/** Egy személyi kör o-sorai. only: csak ezekre az intézményekre mutató tanulmány, munkahely és tisztség (a nemzetközi fájlhoz). */
async function records(ids, { only: l, awards, teacherOk }) {
  const R = new Map(ids.map((q) => [q, { edu: [], emp: [], pos: [], awd: [], stu: [], mem: [] }])), key = (r) => JSON.stringify(r), add = (q, k, rec) => { const a = R.get(q)?.[k]; if (a && !a.some((x) => key(x) === key(rec))) a.push(rec); };
  const join = (rs, k) => uniq(rs.map((r) => lab(r[k])).filter(Boolean)).sort((a, b) => a.localeCompare(b, 'hu')).join(', ');
  for (const [, rs] of group((await each(ids, Q_EDU(l))).filter((r) => isQ(r.org)), 'st')) { const deg = join(rs, 'degLabel'), maj = join(rs, 'majLabel'), meta = { ...(deg ? { deg } : {}), ...(maj ? { maj } : {}) }; add(rs[0].p, 'edu', ['edu', rs[0].org, ...span(rs, true), ...(deg || maj ? [meta] : [])]); }
  for (const [, rs] of group((await each(ids, Q_EMP(l))).filter((r) => isQ(r.org)), 'st')) { const role = join(rs, 'r1Label') || join(rs, 'r2Label') || join(rs, 'r3Label'); add(rs[0].p, 'emp', ['emp', rs[0].org, ...span(rs), ...(role ? [{ role }] : [])]); }
  for (const [, rs] of group((await each(ids, Q_POS(l))).filter((r) => lab(r.posLabel)), 'st')) { const ofs = uniq(rs.map((r) => r.org).filter(isQ)).sort(byQ), of = ofs.find((q) => instOf.has(q)) ?? ofs[0]; add(rs[0].p, 'pos', ['pos', rs[0].posLabel, ...span(rs), ...(of ? [{ of }] : [])]); }
  for (const [, rs] of group(heads.filter((h) => R.has(h.p) && (!l || l.includes(h.i))), 'p')) for (const [, hs] of group(rs, 'i')) for (const [prop, ps] of group(hs, 'prop')) { const starts = uniq(ps.map((r) => r.s ?? '')); for (const s0 of starts) add(rs[0].p, 'pos', ['pos', HEAD[prop], ...span(ps.filter((r) => (r.s ?? '') === s0)), { of: hs[0].i }]); }
  const aw = group((await each(ids, Q_AWD)).filter((r) => lab(r.aLabel)), 'p');
  for (const [q, rs] of aw) { let list = uniq(rs.map((r) => key([r.aLabel, DATE.test(r.t ?? '') ? r.t.slice(0, 4) : null, +(r.asl ?? 0)]))).map((s) => JSON.parse(s)); list = list.filter((a) => a[1] || !list.some((b) => b[0] === a[0] && b[1]));
    if (awards) list = list.sort((a, b) => b[2] - a[2] || cmp(a[1] ?? '9', b[1] ?? '9') || a[0].localeCompare(b[0], 'hu')).filter((a, i, all) => all.findIndex((b) => b[0] === a[0]) === i).slice(0, awards); for (const [n, y] of list) add(q, 'awd', ['awd', n, y]); }
  const st = (await each(ids, Q_STU)).filter((r) => isQ(r.t) && r.t !== r.p); if (!teacherOk) await loadCore(st.map((r) => r.t));
  for (const r of st) if (teacherOk ? teacherOk(r.t) : CORE.get(r.t)?.n) add(r.p, 'stu', ['stu', r.t]);
  // ugyanaz a tisztség két forrásból (a személy P39 állítása és az intézmény elemén rögzített vezető): a nyitott végű sor kimarad, ha van azonos évben kezdődő lezárt
  for (const o of R.values()) o.pos = o.pos.filter((r) => r[3] || !o.pos.some((x) => x !== r && x[3] && x[1] === r[1] && x[4]?.of === r[4]?.of && (x[2] ?? '').slice(0, 4) === (r[2] ?? '').slice(0, 4)));
  const dk = (r) => r[2] ?? r[3] ?? '9999';
  for (const o of R.values()) { o.edu.sort((a, b) => cmp(dk(a), dk(b)) || byQ(a[1], b[1])); o.emp.sort((a, b) => cmp(dk(a), dk(b)) || byQ(a[1], b[1])); o.pos.sort((a, b) => cmp(dk(a), dk(b)) || a[1].localeCompare(b[1], 'hu')); o.awd.sort((a, b) => cmp(a[2] ?? '9999', b[2] ?? '9999') || a[1].localeCompare(b[1], 'hu')); o.stu.sort((a, b) => byQ(a[1], b[1])); }
  return R;
}
const orgLabels = async (ids) => Object.fromEntries((await each(uniq(ids).sort(byQ), Q_ORG)).filter((r) => lab(r.oLabel)).map((r) => [r.o, r.oLabel]).sort((a, b) => byQ(a[0], b[0])));

console.log('   pálya: tanulmányok, munkahelyek, tisztségek, díjak, tanárok');
await loadLab(lfzeList, 'oigm');
const R1 = await records(lfzeList, {});
// kézi sorok és a hozzájuk tartozó ellenőrző tábla
const manualTable = MANUAL.map(([name, title, from, to, hint], i) => {
  const q = manualHit[i], ok = !!q && inLfze.has(q), row = { name, title, from, to, q: ok ? q : null, nowd: !!hint?.nowd, closed: false };
  if (!ok) return row;
  const o = R1.get(q), open = (r, t, org) => !r[3] && t === title && org === LFZE && (r[2] ?? '').slice(0, 4) === from;
  if (hint?.closes) {
    // a Wikidata nyitott végű sora megmarad (a pontos kezdőnappal), csak a záró évet kapja meg a kézi forrásból
    for (const r of o.pos) if (open(r, r[1], r[4]?.of)) { r[3] = to; r[4] = { ...r[4], endManual: true, src: MANUAL_SRC }; row.closed = true; }
    // ugyanez a tény munkahelyi sorként (a tisztség megnevezésével): a munkaviszony nyitva marad, a tisztség vége kerül mellé
    for (const r of o.emp) if (open(r, r[4]?.role, r[1])) r[4] = { ...r[4], roleTo: to, endManual: true, src: MANUAL_SRC };
  }
  if (!row.closed) o.pos.push(['pos', title, from, to, { of: LFZE, manual: true, y: true, src: MANUAL_SRC, ...(hint?.approx ? { approx: true } : {}) }]);
  return row;
});
for (const o of R1.values()) o.pos.sort((a, b) => cmp(a[2] ?? a[3] ?? '9999', b[2] ?? b[3] ?? '9999') || a[1].localeCompare(b[1], 'hu'));
const orgs1 = await orgLabels([...R1.values()].flatMap((o) => [...o.edu, ...o.emp].map((r) => r[1]).concat(o.pos.map((r) => r[4]?.of).filter(Boolean))));
let unlabeled = 0; for (const o of R1.values()) for (const k of ['edu', 'emp']) { const n = o[k].length; o[k] = o[k].filter((r) => orgs1[r[1]]); unlabeled += n - o[k].length; }
for (const o of R1.values()) for (const r of o.pos) if (r[4]?.of && !orgs1[r[4].of]) { delete r[4].of; if (!Object.keys(r[4]).length) r.pop(); }
const hu = (l, n) => uniq(l.map((x) => x.hu).filter(Boolean)).slice(0, n);
/** A foglalkozások a szakkódok sorrendjében, a szakkód nélküliek a végén. */
const occOf = (q) => { const m = majOf(q), rank = (x) => Math.min(99, ...codesOf(x.en).map((c) => m.indexOf(c))); return [...LAB.get(q).o].sort((a, b) => rank(a) - rank(b) || byQ(a.q, b.q)); };
const personOf = (q, o, full) => { const c = CORE.get(q), L = LAB.get(q), occ = hu(occOf(q), 6), gen = hu(L.g, 4), mem = hu(L.m, 5).map((m) => ['mem', m]);
  return { q, n: c.n, ...(c.en ? { en: c.en } : {}), ...(c.b ? { b: c.b } : {}), ...(c.d ? { d: c.d } : {}), ...(c.x === undefined ? {} : { x: c.x }), sl: c.sl, maj: majOf(q), ...(full ? { occ } : {}), ...(full && gen.length ? { gen } : {}), o: [...o.edu, ...o.emp, ...o.pos, ...o.awd, ...o.stu, ...(full ? mem : [])] }; };
const people1 = lfzeList.map((q) => personOf(q, R1.get(q), true));
const manualPeople = MANUAL.filter((m) => m[4]?.nowd).map(([name, title, from, to, h]) => ({ q: h.nowd, n: name, x: h.x, sl: 0, maj: h.maj, occ: h.occ, nowd: true, o: [['pos', title, from, to, { of: LFZE, manual: true, y: true, src: MANUAL_SRC }]] }));
people1.push(...manualPeople);
const others = Object.fromEntries(uniq(people1.flatMap((p) => p.o.filter((r) => r[0] === 'stu').map((r) => r[1]))).filter((q) => !inLfze.has(q)).sort(byQ).map((q) => { const c = CORE.get(q); return [q, { n: c.n, ...(c.b ? { b: c.b.slice(0, 4) } : {}), ...(c.d ? { d: c.d.slice(0, 4) } : {}) }]; }));

// ---- 3. a külföldi intézmények: a tanárok, a legtöbb wikiszócikkel rendelkező növendékek és az intézmény elemén rögzített vezetők ----
// (a vegyes – mixed – intézményekből csak a zenei pályájúak; aki az LFZE-körben már szerepel, itt nem ismétlődik)
console.log('3. nemzetközi kör: válogatás');
const pick = new Set();
for (const I of INST.slice(1)) {
  const emp = [...roll(I, 'emp').keys()].sort(byQ); await loadCore(emp); await loadLab(emp, 'oi');
  const ok = (q) => !I.mixed || isMusic(q), named = emp.filter((q) => CORE.get(q)?.n), teachers = named.filter(ok), edu = [...roll(I, 'edu')].sort((a, b) => b[1] - a[1] || byQ(a[0], b[0])).map((x) => x[0]), top = [];
  for (const c of chunks(edu, CH)) { if (top.length >= TOP) break; await loadCore(c); await loadLab(c, 'oi'); for (const q of c) if (top.length < TOP && !inLfze.has(q) && CORE.get(q)?.n && ok(q)) top.push(q); }
  const hd = heads.filter((h) => [I.q, ...I.alt].includes(h.i)).map((h) => h.p); await loadCore(hd); await loadLab(hd, 'oi');
  for (const q of [...teachers, ...top, ...hd.filter((q) => CORE.get(q)?.n)]) if (!inLfze.has(q)) pick.add(q);
  console.log(`   ${I.id.padEnd(7)} tanár ${String(teachers.length).padStart(4)} (kimaradt: latin betűs címke nélkül ${emp.length - named.length}, nem zenei pályájú ${named.length - teachers.length}) | növendék ${top.length}`);
}
const intlList = [...pick].sort(byQ), inIntl = new Set(intlList);
console.log('   személyek:', intlList.length, '– pálya');
const R2 = await records(intlList, { only: LISTED, awards: 3, teacherOk: (q) => inLfze.has(q) || inIntl.has(q) });
const people2 = intlList.map((q) => personOf(q, R2.get(q), false));
const orgs2 = Object.fromEntries(LISTED.map((q) => [q, nameOf(q).hu ?? nameOf(q).en]));

// ---- 4. kiírás: személyenként egy sor, rögzített kulcssorrend ----
const rows = (l) => '[\n' + l.map((x) => '    ' + JSON.stringify(x)).join(',\n') + '\n  ]', table = (o) => '{\n' + Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n  }';
const count = (people) => { const c = { people: people.length, edu: 0, emp: 0, stu: 0, awd: 0, pos: 0 }; for (const p of people) for (const r of p.o) if (r[0] in c) c[r[0]]++; return c; };
const write = (file, head, tail) => { fs.mkdirSync(file.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(file, '{\n' + [...Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`), ...Object.entries(tail).map(([k, v]) => `  ${JSON.stringify(k)}: ${v}`)].join(',\n') + '\n}\n'); return Math.round(fs.statSync(file).size / 1024); };
const SRC = { status: 'dokumentált', source: 'Wikidata (CC0)', url: 'https://www.wikidata.org/', retrieved: today };
const kb1 = write('data/people/lfze.json', { ...SRC, inst: LFZE, note: 'Mindenki, akit a Wikidata a Liszt Ferenc Zeneművészeti Egyetemhez köt (ott tanult: P69, ott dolgozott: P108), továbbá az intézmény kézi sorokkal pótolt vezetői. Dokumentált tények: név, dátumok, nem, foglalkozás, hangszer, tanulmányok, munkahelyek, tisztségek, díjak, tanár–tanítvány kapcsolatok, tagságok, műfajok. A „maj” szakkód a foglalkozás- és hangszernevekből képzett besorolás. Személyiségjegy, értékelés, játékmechanikai érték nincs benne; nem nyilvános hallgatói adat sincs: csak nyilvános Wikidata-elemmel rendelkező személyek szerepelnek. A „manual” jelölésű tisztségsorok és az „endManual” jelölésű záró évek nem a Wikidatából származnak: forrásuk a magyar Wikipédia Liszt Ferenc Zeneművészeti Egyetem szócikkének vezetőlistája (a sor „src” mezője szerint). A „nowd” jelölésű személynek nincs azonosítható Wikidata-eleme: róla csak a listában közölt adat szerepel.', counts: count(people1) }, { orgs: table(orgs1), others: table(others), people: rows(people1) });
const kb2 = write('data/people/intl.json', { ...SRC, note: `A tizenöt külföldi intézmény tanárai (P108), intézményenként a ${TOP} legtöbb wikiszócikkel rendelkező növendék (P69) és az intézmény elemén rögzített vezetők. A több művészeti ágat felölelő intézményekből (mdw, moz, juil, cnsmdp, hmt, udk, hamu, geidai) csak a zenei pályájúak; latin betűs címke nélküli személy nem szerepel. Aki az lfze.json-ban szerepel, itt nem ismétlődik. Az o-sorok csak a felsorolt intézményekre mutató tanulmányokat, munkahelyeket és tisztségeket, a fájlokban szereplő tanárokat és legfeljebb három (a legtöbb wikiszócikkel rendelkező, egymástól különböző) díjat tartalmazzák. Az „orgs” az intézmények elemeit nevezi meg; a másodlagos elemeket (alt) az institutions.json rendeli az intézményhez. Csak nyilvános Wikidata-elemmel rendelkező személyek szerepelnek.`, counts: count(people2) }, { orgs: table(orgs2), people: rows(people2) });
const kb3 = write('data/inst/institutions.json', { status: 'dokumentált', source: 'Wikidata (CC0)', url: 'https://www.wikidata.org/', retrieved: today, note: 'Törzsadatok a Wikidatából: címke, alapítás (P571, a legkorábbi év), koordináta (P625), honlap (P856), hallgatói létszám (P2196, a legfrissebb keltezett érték) és alkalmazotti létszám (P1128). Az „iso” és a város rögzített; „cityManual”, ha a Wikidata helymegjelölése a várost nem igazolja. A „people” a Wikidatában az intézményhez kötött emberek száma (edu: P69, emp: P108), a másodlagos elemmel (alt) együtt; a prágai akadémia tágabb eleméből csak a zenei pályájúak.' }, { list: rows(institutions) });

// ---- 5. ellenőrzés és összesítés ----
const fail = []; for (const [name, people, orgs, known] of [['lfze', people1, orgs1, (q) => inLfze.has(q) || q in others], ['intl', people2, orgs2, (q) => inLfze.has(q) || inIntl.has(q)]]) {
  if (new Set(people.map((p) => p.q)).size !== people.length) fail.push(name + ': ismétlődő személy');
  for (const p of people) { for (const v of [p.b, p.d]) if (v && !/^\d{4}(-\d\d-\d\d)?$/.test(v)) fail.push(`${name} ${p.q}: dátum ${v}`);
    for (const r of p.o) { if ((r[0] === 'edu' || r[0] === 'emp') && !orgs[r[1]]) fail.push(`${name} ${p.q}: névtelen szervezet ${r[1]}`); if (r[0] === 'stu' && !known(r[1])) fail.push(`${name} ${p.q}: ismeretlen tanár ${r[1]}`); if (r[0] !== 'stu' && r[0] !== 'mem' && r[0] !== 'awd') for (const v of [r[2], r[3]]) if (v && !/^\d{4}(-\d\d-\d\d)?$/.test(v)) fail.push(`${name} ${p.q}: dátum ${v}`); } } }
if (fail.length) { console.error(fail.slice(0, 20).join('\n')); throw new Error('ellenőrzés: ' + fail.length + ' hiba'); }
const dated = (people, k, qs) => { const l = people.flatMap((p) => p.o.filter((r) => r[0] === k && (!qs || qs.includes(r[1])))); return [l.length, l.filter((r) => r[2] || r[3]).length]; };
console.log('\nintézmények:'); for (const i of institutions) { const qs = [i.q, ...(i.alt ?? [])], all = [...people1, ...people2], e = dated(all, 'edu', qs), m = dated(all, 'emp', qs); console.log(`  ${i.id.padEnd(7)} ${i.q.padEnd(9)} ${String(i.founded).padEnd(5)} ${i.iso} | Wikidata: tanult ${String(i.people.edu).padStart(4)}, dolgozott ${String(i.people.emp).padStart(3)} | a fájlokban: tanulmány ${String(e[0]).padStart(4)} (keltezett ${String(e[1]).padStart(3)}), munkahely ${String(m[0]).padStart(3)} (keltezett ${String(m[1]).padStart(3)}) | ${i.n}${i.cityManual ? ' | város: kézi' : ''}`); }
for (const [name, people, kb] of [['lfze.json', people1, kb1], ['intl.json', people2, kb2]]) { const c = count(people), e = dated(people, 'edu'), m = dated(people, 'emp'); console.log(`${name}: ${kb} KB | személy ${c.people} | tanulmány ${c.edu} (keltezett ${e[1]}) | munkahely ${c.emp} (keltezett ${m[1]}) | tisztség ${c.pos} | díj ${c.awd} | tanár–tanítvány ${c.stu} | szakkód nélkül ${people.filter((p) => !p.maj.length).length} | születési dátummal ${people.filter((p) => p.b).length}`); }
{ const e = dated(people1, 'edu', [LFZE]), m = dated(people1, 'emp', [LFZE]); console.log(`LFZE-sorok: tanulmány ${e[0]} (keltezett ${e[1]}), munkahely ${m[0]} (keltezett ${m[1]}) | más tanárok (others) ${Object.keys(others).length} | szervezetek ${Object.keys(orgs1).length} | névtelen szervezet miatt kimaradt sor ${unlabeled} | fordított időszak miatt dátum nélkül ${reversed}`); }
console.log(`institutions.json: ${kb3} KB | intézmény ${institutions.length}`);
console.log('\nkézi sorok (forrás: ' + MANUAL_URL + '):'); for (const m of manualTable) console.log(`  ${m.name.padEnd(18)} ${m.title.slice(0, 26).padEnd(26)} ${m.from}–${m.to ?? ''}${m.closed ? ' (Wikidata-sor lezárva)' : ''}`.padEnd(78) + (m.nowd ? 'kézi személy, Wikidata-elem nélkül' : m.q ? `${m.q}  ${CORE.get(m.q).n}${CORE.get(m.q).b ? ' (' + CORE.get(m.q).b.slice(0, 4) + (CORE.get(m.q).d ? '–' + CORE.get(m.q).d.slice(0, 4) : '') + ')' : ''}` : 'nem azonosított'));
const missing = manualTable.filter((m) => !m.q && !m.nowd); if (missing.length) console.warn('nem azonosított:', missing.map((m) => m.name).join(', '));
