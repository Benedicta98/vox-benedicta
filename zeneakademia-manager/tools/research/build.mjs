#!/usr/bin/env node
/**
 * A kutatási fájlok (data/research/<id>.json és részfájlok) fordítása a játék számára.
 *
 *   node tools/research/build.mjs            → data/research/index.json és docs/kutatas/lefedettseg.md
 *   node tools/research/build.mjs --force    hibás adat mellett is fordít (a hibás adat kimarad)
 *
 * Mit tesz hozzá a nyers adathoz:
 *   - ellenőrzöttségi fokozat (v): hiv – hivatalos forrás; meg – legalább két független kiadó; egy – egyetlen, nem hivatalos forrás;
 *   - gépi ellenőrzés (chk): a szó szerinti idézet megvan-e a forrás eltárolt szövegében (a pillanatkép ujjlenyomatával és napjával);
 *   - a szakterületek és szervezeti egységek leképezése a játék szakjaira és tanszéktípusaira (átlátható kulcsszavas szabály);
 *   - a személyek azonosítása: ha a név egyértelműen megfelel a Wikidata-alapú adatbázis egy személyének, a két rekord összekapcsolódik.
 * A leképezések modellszabályok, nem tények: a játék felülete a dokumentált megnevezést mutatja, a leképezés csak a mechanikát szolgálja.
 */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { ROOT } from './fetch.mjs';
import { checkFile, allIds, DIR, OFFICIAL, SECTION_NAMES, norm } from './check.mjs';
import { DEPTS } from '../../src/sim/dims.ts';
import { ADIM_HU, ADIM_IDS, TOPIC_IDS, dimValue } from './profil.mjs';
const TOPIC_HU = { pop: 'populáris zene', film: 'filmzene', cross: 'műfajközi együttműködés', jazz: 'jazz', early: 'régizene' };
void TOPIC_IDS;

const force = process.argv.includes('--force');
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const INSTS = readJson('data/inst/institutions.json').list;
/** Több művészeti ágat tanító intézmények: az egész intézményre vonatkozó létszám itt nem a zenei képzés mérete. */
const MIXED = new Set(['mdw', 'moz', 'juil', 'cnsmdp', 'hmt', 'udk', 'siba', 'hamu', 'geidai']);

// ---- szakterület → a játék szakjai (angol kulcsszavakból) ----
const GROUPS = [
  [/\bstrings?\b|string instrument|bowed/, ['violin', 'viola', 'cello', 'bass']], [/woodwind/, ['flute', 'oboe', 'clarinet', 'bassoon', 'sax']], [/\bbrass\b/, ['horn', 'trumpet', 'trombone', 'tuba']],
  [/\bwinds?\b|wind instrument/, ['flute', 'oboe', 'clarinet', 'bassoon', 'sax', 'horn', 'trumpet', 'trombone', 'tuba']], [/keyboard/, ['piano', 'organ', 'harpsichord', 'accordion']], [/plucked/, ['guitar', 'harp']],
  [/orchestral instrument/, ['violin', 'viola', 'cello', 'bass', 'flute', 'oboe', 'clarinet', 'bassoon', 'horn', 'trumpet', 'trombone', 'tuba', 'perc', 'harp']],
];
const FIELDS = [
  ['church', /church music|sacred music|liturg/], ['early', /early music|historical performance|period instrument|baroque|viola da gamba|\bviols?\b|recorder|cornett|sackbut|lute|theorbo|fortepiano/], ['jazz', /jazz|popular music|\bpop\b|\brock\b/],
  ['folk', /folk|traditional music|world music|ethnic instrument|hogaku|gugak/], ['choir', /choir|choral|chorus/], ['conducting', /conduct/], ['composition', /composition|composer|electroacoustic|electronic music|orchestration|film music|sound art/],
  ['musicology', /musicolog|music theory|\btheory\b|music history|history of music|analysis|ethnomusic|solf[eè]ge|ear training|aural|harmony|counterpoint|aesthetic|acoustic|music research/],
  ['pedagogy', /pedagog|music education|teacher training|teacher education|didactic|eurhythm|rhythmics|kod[aá]ly|instrumental teaching|school music|music teaching|music therapy/],
  ['piano', /\bpiano\b|pianist|accompan|collaborative|r[eé]p[eé]titeur|vocal coach|korrepet/], ['organ', /\borgan\b/], ['harpsichord', /harpsichord|clavichord/], ['harp', /\bharp\b/], ['guitar', /guitar/], ['accordion', /accordion|bayan|bandoneon/], ['cimbalom', /cimbalom|dulcimer/],
  ['violin', /\bviolin\b/], ['viola', /\bviola\b(?! da gamba)/], ['cello', /cello/], ['bass', /double[- ]bass|contrabass(?!oon)|string bass/], ['flute', /\bflute\b|piccolo/], ['oboe', /oboe|cor anglais|english horn/], ['clarinet', /clarinet/], ['bassoon', /bassoon/],
  ['sax', /saxophone|\bsax\b/], ['horn', /(?<!english )\bhorn\b/], ['trumpet', /trumpet/], ['trombone', /trombone/], ['tuba', /\btuba\b|euphonium/], ['perc', /percussion|timpani|\bdrum|marimba/], ['voice', /\bvoice\b|vocal(?! coach)|singing|singer|\bopera\b|\blied\b|oratorio|soprano|tenor|baritone|mezzo/],
];
export function majorsOf(text) { const t = String(text ?? '').toLowerCase(), out = []; const add = (x) => { if (!out.includes(x)) out.push(x); };
  for (const [code, re] of FIELDS) if (re.test(t)) add(code); for (const [re, l] of GROUPS) if (re.test(t)) l.forEach(add); return out; }
/**
 * Tanszéktípus (a játék tizenhárom sablontanszékének egyike) egy dokumentált egységhez.
 * 1. Ha az egység neve műfaji egységre utal (régizene, jazz, egyházzene, népzene, kamarazene), az a típusa.
 * 2. Különben azok a típusok jönnek szóba, amelyekre a név utal (több nyelven); ha a név nem árulkodó, mindegyik. Közülük az a típus, amellyel a legtöbb szak közös.
 * A szakok: a műfaji egység a saját műfaji szakját viszi (a jazz tanszék zongoratanára a jazz szakot tanítja, nem a zongora szakot); a hangszeres és az elméleti egység a műfaji szakokat nem.
 */
const GENRE = { ear: 'early', jaz: 'jazz', chu: 'church', flk: 'folk' };
// a névminták ékezet nélküli alakra vonatkoznak (a név ékezetei a vizsgálat előtt lekerülnek)
const NAME_GENRE = [['chm', /chamber music|kammermusik|kamarazene|musique de chambre|kameraln|komorn|kamarimusiikki|室内楽|камерн/], ['ear', /early music|historical performance|alte musik|musique ancienne|pratiques? musicales? historiques?|historische auffuhrungspraxis|regi[- ]?zene|stara hudba|stare hudby|muzyk[ai] dawn|vanha musiikki|vanhan musiikin|古楽|старинн/],
  ['jaz', /jazz|popular|джаз|ジャズ/], ['chu', /kirchenmusik|church music|sacred music|egyhazzene|musique sacree|koscieln|cirkevni|kirkkomusiik|教会音楽/], ['flk', /folk music|nepzene|volksmusik|kansanmusiik|ludow|lidov|邦楽|народн/]];
const NAME_TYPE = [['key', /keyboard|klavier|tasten|\bpiano|billentyu|zongora|clavier|fortepian|klaves|ピアノ|鍵盤|фортепиан/], ['str', /string|streich|orchesterinstrument|orchestral instrument|vonos|cordes|smyczk|strunn|jousi|弦|струнн|saiten|zupf/], ['wnd', /wind|brass|blaser|\bblas(?!orchester)|fuvos|vents|cuivres|\bbois\b|\bdet|dechov|puhal|管|percussion|schlag|\buto|perkus|bici\b|lyoma|打|духов|ударн/],
  ['voc', /vocal|voice|gesang|\benek|\bchant\b|opera|opern|singing|laulu|wokal|zpev|声楽|вокал|пени/], ['cnd', /conduct|dirig|dyrygent|karmester|karvezet|direction d|johtami|指揮|\bchor|choir|korus|sbormistr|дирижир|хоров/], ['cmp', /composit|komposition|zeneszerz|kompozyc|skladb|savelly|作曲|композ/],
  ['mus', /musicolog|musikwissenschaft|musical studies|theor|elmelet|zenetudomany|teori|history|histoire|geschichte|analys|楽理|истори|музыковед/], ['ped', /pedagog|padagog|education|tanarkep|didakt|kasvatus|lehramt|schulmusik|教育|педагог/]];
/** Felsőoktatás előtti vagy melletti tagozat (előkészítő, gyakorlóiskola, gyermek- és felnőttoktatás): az oktatói nem az egyetemi képzés oktatói, a játék névsorába nem kerülnek be. */
const PRE = /pre-?college|junior (department|academy|programme|program)|preparatory|music advancement|extension|evening division|community|continuing education|elokeszito|gyakorlo|szakgimnazium|szakkozepiskola|rendkivuli tehetsegek|vorbereitung|weiterbildung|fortbildung|hochbegabt|nachwuchs|jugend|young (artists|musicians|talent)|children|附属|高等学校|gymnazium|nuorisokoulutus|junior-?akatemia|ecole primaire|classes preparatoires/;
/** Ugyanez a forrás által megadott szakterületi kulcsszavak alapján (szűkebb minta: a „community music” vagy a „children's choir” egy rendes tanszék tárgya is lehet). */
const PRE_FIELD = /pre-?college|preparatory|continuing education|young talent|junior department/;
const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
/** A névben megnevezett tanszéktípusok (a műfaji csoportok nélkül), az említés sorrendjében. */
const nameHints = (name) => { const n = plain(name); return NAME_TYPE.map(([t, re]) => [t, n.search(re)]).filter((x) => x[1] >= 0).sort((a, b) => a[1] - b[1]).map((x) => x[0]); };
function unitType(name, majors) {
  const n = plain(name), g = NAME_GENRE.find(([, re]) => re.test(n))?.[0]; if (g) return g;
  // ha a név több típusra is utal (például „Dirigieren, Chor- & Blasorchesterleitung”, „Klavier | Dirigieren”), az elsőként megnevezett az egység fő profilja
  const at = new Map(NAME_TYPE.map(([t, re]) => [t, t === 'ped' && /in der musikpadagogik/.test(n) ? -1 : n.search(re)]).filter((x) => x[1] >= 0 || x[0] === 'ped' && x[1] === -1 && /in der musikpadagogik/.test(n))), hint = [...at.keys()], pool = DEPTS.filter((d) => d.majors.length && !GENRE[d.id] && (!hint.length || hint.includes(d.id)));
  const hit = pool.map((d) => [d.id, d.majors.filter((x) => majors.includes(x)).length]).filter((x) => x[1] > 0).sort((a, b) => (hint.length > 1 ? at.get(a[0]) - at.get(b[0]) : 0) || b[1] - a[1] || (a[0] === 'ped' ? -1 : b[0] === 'ped' ? 1 : 0));
  if (hit.length) return hit[0][0];
  if (hint.length === 1 && majors.length === 0) return null; // a név utal egy típusra, de a forrás nem nevez meg tanított szakot
  const gm = Object.entries(GENRE).find(([, mj]) => majors.includes(mj))?.[0]; return gm ?? null;
}
const unitMajors = (type, majors) => (type === 'chm' ? [] : GENRE[type] ? [GENRE[type]] : majors.filter((x) => !Object.values(GENRE).includes(x)));
// ---- tudományos fokozat és beosztás → a játék négy oktatói fokozata (0 tanársegéd … 3 egyetemi tanár) ----
const RANK = [ // a sorrend számít: előbb a szűkebb megnevezések (docens, adjunktus, tanársegéd), a végén az egyetemi tanár, mert a „professor” szó a többi címben is benne van
  [null, /emerit|nyugalmazott|retired|a\. ?d\.|i\. ?r\.|名誉/],
  [2, /docens|associate|доцент|docent|dozent|准教授|助教授|reader|senior lecturer|maître de conf|yliopistonlehtor|profesor nadzw|főiskolai tanár/], [1, /adjunktus|adiunkt|assistant prof|lecturer|lehtori|講師|старший преподаватель|odborný asistent|művésztanár|mestertanár|lektor|faculty/],
  [0, /tanársegéd|óraadó|instructor|teaching assistant|преподаватель|asystent|asistent|assistent|korrepetitor|accompanist|accompagnateur|助教|助手|tutor|megbízott/],
  [3, /egyetemi tanár|professor|univ\.?-?\s?prof|\bprof\.|профессор|profesor|professeur|教授|professori|chair\b|head of/],
];
const rankOf = (title) => { const t = String(title ?? '').toLowerCase(); if (!t) return undefined; for (const [r, re] of RANK) if (re.test(t)) return r; return undefined; };
const VICE = [['edu', /lehre|studien|studium|oktatás|tanulmány|education|academic|studies|teaching|enseignement|pédagog|учеб|dydakty|kształc|studijn|pedagogick|opetus|教育|教務|learning/], ['art', /kunst|künstler|művészeti|artistic|performance|concert|творч|концерт|artysty|uměleck|taiteell|演奏|programm/],
  ['intl', /international|nemzetközi|foreign|research|forschung|tudomány|науч|междунар|nauk|zagranic|zahrani|věd|tutkimus|kansainväl|研究|国際|external|development|fejleszt/]];
/** A vezetői cím magyar köznévi megfelelője (a játék szövegeihez); a dokumentált megnevezés változatlanul megmarad. */
const HEAD_HU = [['főigazgató', /főigazgató|generaldirektor|director general|general director|directeur général/], ['dékán', /dékán|\bdean\b|dekan|dekaani|doyen|декан|děkan|dziekan|学部長/], ['elnök', /elnök|president|präsident|président|学長|學長|chairman|председатель/],
  // az „igazgató” szavai előbb állnak, mert a „Direktor”, a „director” és a „директор” betűsora tartalmazza a „rektor” szót
  ['igazgató', /igazgató|dire[ck]tor|directeur|directrice|директор|dyrektor|ředitel|johtaja|校長|principal|warden|leiter|vorstand|inspektor|инспектор|kommissär/], ['rektor', /rektor|rector|ректор|rehtori|recteur/]];
const headHu = (title) => { const t = String(title).toLowerCase(); return HEAD_HU.find(([, re]) => re.test(t))?.[0]; };
/** A játék négy modellkara közül az, amelyikhez az egység szakjainak többsége tartozik. */
const facOf = (majors) => { const n = {}; for (const x of majors) { const f = DEPTS.find((d) => d.majors.includes(x))?.fac; if (f) n[f] = (n[f] ?? 0) + 1; } const l = Object.entries(n).sort((a, b) => b[1] - a[1]); return l.length && l[0][1] / majors.length >= 0.6 ? l[0][0] : undefined; };
const PARTNER = [['lfze', /liszt (ferenc )?(academy|zenem)|zeneakadémia|franz liszt academy/], ['mdw', /\bmdw\b|musik und darstellende kunst wien|performing arts vienna/], ['moz', /mozarteum/], ['ram', /royal academy of music/], ['rcm', /royal college of music/], ['juil', /juilliard/], ['curtis', /curtis institute/],
  ['cnsmdp', /cnsmd ?p|conservatoire (national supérieur )?(de musique et de danse )?de paris|paris conservatoire/], ['mosc', /moscow (state )?(tchaikovsky )?conservator|московск\S* \S*\s?консерватор|tchaikovsky conservatory/], ['hmt', /musik und theater.*leipzig|hmt leipzig|music and theatre leipzig/],
  ['udk', /universität der künste|udk berlin|berlin university of the arts/], ['siba', /sibelius/], ['chopin', /uniwersytet muzyczny fryderyka chopina|chopin university/], ['hamu', /\bhamu\b|akademie múzických umění|academy of performing arts in prague/], ['nec', /new england conservatory/], ['geidai', /tokyo university of the arts|geidai|東京藝術大学|東京芸術大学/]];

// ---- a Wikidata-alapú személyi adatbázis a névegyeztetéshez ----
const key = (n) => norm(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\b(dr|prof|univ|dla|phd|habil|mag|ao|em|sir|dame)\b\.?/g, ' ').replace(/\s+/g, ' ').trim();
const yearOf = (s) => (s != null && /^\d{4}/.test(String(s)) ? +String(s).slice(0, 4) : null);
const flip = (k) => { const t = k.split(' '); return t.length === 2 ? t[1] + ' ' + t[0] : k; };
const WD = new Map(), ALL = []; // névkulcs → [{ q, insts: Set, born, died, keys }]
{ const instQ = new Map(); for (const i of INSTS) { instQ.set(i.q, i.id); for (const a of i.alt ?? []) instQ.set(a, i.id); }
  for (const f of ['data/people/lfze.json', 'data/people/intl.json']) for (const p of readJson(f).people) {
    /* a kézi sorok személyei (nem Wikidata-azonosítóval) is ide tartoznak: a kutatott sor az ő rekordjukhoz kapcsolódik */ const insts = new Set(); for (const r of p.o) { const o = r[0] === 'pos' ? r[r.length - 1]?.of : r[1]; if (instQ.has(o)) insts.add(instQ.get(o)); }
    const rec = { q: p.q, insts, born: p.b ? +String(p.b).slice(0, 4) : null, died: p.d ? +String(p.d).slice(0, 4) : null, keys: [...new Set([p.n, p.en].filter(Boolean).map(key))] }; ALL.push(rec);
    for (const n of rec.keys) { const l = WD.get(n) ?? []; if (!l.some((x) => x.q === p.q)) l.push(rec); WD.set(n, l); }
  } }
/** Időbeli összeférés: a személy az adat érvényességekor már felnőtt volt, és még élt. */
const alive = (x, y0, y1) => (y0 == null || ((x.born == null || x.born + 16 <= y0) && (x.died == null || x.died >= y0))) && (y1 == null || x.born == null || x.born + 16 <= y1);
/**
 * Névegyeztetés a Wikidata-alapú adatbázissal. 1. Pontos egyezés (a családnév–utónév sorrend felcserélésével is): pontosan egy ilyen nevű személy van,
 * vagy pontosan egy olyan, akit a Wikidata ehhez az intézményhez köt. 2. Apai névvel vagy középső névvel írt alak (például az orosz forrásoknál): az intézményhez kötött
 * személyek között pontosan egynek azonos a családneve és azonosan kezdődik az utóneve. Mindkét esetben feltétel az időbeli összeférés; kétség esetén nincs egyezés.
 */
function matchWd(name, inst, y0, y1) {
  const k0 = key(name);
  for (const k of new Set([k0, flip(k0)])) { const l = (WD.get(k) ?? []).filter((x) => alive(x, y0, y1)); if (!l.length) continue; const here = l.filter((x) => x.insts.has(inst)); if (here.length === 1) return here[0].q; if (l.length === 1 && !here.length) return l[0].q; }
  const t = k0.split(' '); if (t.length < 3 || t[0].length < 3) return null;
  const c = ALL.filter((x) => x.insts.has(inst) && alive(x, y0, y1) && x.keys.some((w) => { const u = w.split(' '); return u.length === 2 && u[1] === t[t.length - 1] && u[0].slice(0, 2) === t[0].slice(0, 2); }));
  return c.length === 1 ? c[0].q : null;
}
/** A megjelenített név a forrás névalakja a tudományos fokozat és a megszólítás nélkül (Dr., Prof., Sir, Dame …); az idézet a forrás teljes alakját őrzi. */
const TITLES = /^(?:(?:dr|prof|professor|univ|ao|o|em|emer|mag|mmag|dipl|ing|doc|mgr|phdr|judr|mudr|rndr|ing|bc|ma|ba|msc|dla|phd|habil|hab|sir|dame|lord|lady|the rt hon|hon|rev|d\.?mus|akad|maestro|a\.? ?o|o\.? ?univ)\b\.?[ ,-]*)+/iu, TAIL = /(?:,\s*(?:dla|phd|ph\.d\.?|dr\.?|csc\.?|drsc\.?|ma|ba|msc|mba|cbe|obe|mbe|kbe|dbe|frcm|fram|hon ?ram|hon ?rcm|frco|frsa|art\.?d\.?|habil\.?|m\.?a\.?|b\.?a\.?|bakk\.?(?: art\.?)?|mag\.?(?: art\.?)?|univ\.?-?prof\.?)\b\.?)+\s*$/iu;
const cleanName = (n) => { const x = String(n).replace(/\s+/g, ' ').trim(), y = x.replace(TITLES, '').replace(TAIL, '').replace(/\s+(?:DLA|PhD|CBE|OBE|MBE|KBE|DBE|FRCM|FRAM)(?=\s|$)/g, '').trim(); return y.split(' ').length >= 2 ? y : x; };
const slug = (n) => { const a = key(n).replace(/[^a-z0-9 ]/g, '').trim().replace(/ +/g, '-'); return a.length >= 3 ? a.slice(0, 48) : 'x' + crypto.createHash('sha1').update(String(n)).digest('hex').slice(0, 10); };

/** Független kiadó: a gazdagép szerint; a Wikipédia nyelvi kiadásai egy kiadónak, az intézmény saját lapjai és dokumentumai egy kiadónak számítanak. */
const pubKey = (s, inst) => { if (!s) return '?'; if (s.kind === 'official' || s.kind === 'official-doc') return 'hivatalos:' + inst; try { const h = new URL(s.url).hostname.replace(/^www\./, ''); return /wikipedia\.org$/.test(h) ? 'wikipedia.org' : h; } catch { return norm(s.pub); } };
// ---- fordítás ----
const prev = fs.existsSync(path.join(DIR, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')) : null;
const files = allIds().filter((id) => id !== 'index'), out = { format: 'zm-research-1', built: '', insts: {} }; let failed = 0; const cover = [];
for (const inst of INSTS.map((i) => i.id)) {
  const parts = files.filter((f) => f.split('-')[0] === inst).sort(); if (!parts.length) continue;
  const I = { id: inst, researched: '', ...(MIXED.has(inst) ? { mixed: true } : {}), sources: [], gaps: [], conflicts: [] }, pids = new Map(), stat = { facts: 0, hiv: 0, meg: 0, egy: 0, chk: 0, dropped: 0 }; for (const s of SECTION_NAMES) I[s] = []; I.profiles = [];
  const old = prev?.insts?.[inst], oldChk = new Set((old ? SECTION_NAMES.flatMap((s) => (old[s] ?? []).filter((f) => f.chk).map((f) => s + '|' + (f.orig ?? f.name ?? f.what ?? '') + '|' + (f.quote ?? ''))) : []));
  const person = (name, latin, f) => { const shown = cleanName(latin || name), k = key(shown), y0 = f ? yearOf(f.from ?? f.asOf ?? f.to) : null, y1 = f ? yearOf(f.to ?? f.asOf ?? f.from) : null;
    if (!pids.has(k)) { const q = matchWd(shown, inst, y0, y1) ?? (latin ? matchWd(name, inst, y0, y1) : null); pids.set(k, q ?? `r-${inst}-${slug(shown)}`); } return pids.get(k); };
  for (const part of parts) {
    const r = checkFile(part), pre = part === inst ? '' : part.split('-')[1] + ':', d = r.data;
    if (r.err.length) { failed++; console.error(`${part}: ${r.err.length} hiba` + (force ? ' (a hibás adatok kimaradnak)' : '')); for (const e of r.err.slice(0, 12)) console.error('   ' + e); if (!force || !d) continue; }
    if (!d) continue; if (d.researched > I.researched) I.researched = d.researched;
    const S = new Map(); for (const s of d.sources ?? []) { const info = r.sources.find((x) => x.id === s.id), was = old?.sources?.find((x) => x.url === s.url);
      const rec = { id: pre + s.id, url: s.url, title: s.title, pub: s.publisher, kind: s.kind, lang: s.lang, acc: s.accessed, ...(s.published ? { date: s.published } : {}), ...(s.archiveOf ? { of: s.archiveOf } : {}), ...(info?.sha256 ? { sha: info.sha256.slice(0, 16), got: info.fetchedAt.slice(0, 10) } : was?.sha ? { sha: was.sha, got: was.got } : {}) };
      S.set(s.id, rec); I.sources.push(rec); }
    for (const g of d.gaps ?? []) I.gaps.push(String(g)); for (const c of d.conflicts ?? []) I.conflicts.push(c);
    for (const sec of SECTION_NAMES) (d[sec] ?? []).forEach((f, k) => {
      const st = r.facts.find((x) => x.sec === sec && x.i === k); if (!st || st.state === 'sémahiba' || st.state === 'eltérés') { stat.dropped++; return; }
      const src = f.src.map((x) => pre + x), kinds = f.src.map((x) => S.get(x)), pubs = new Set(kinds.map((x) => pubKey(x, inst))), v = kinds.some((x) => OFFICIAL.has(x.kind)) ? 'hiv' : pubs.size >= 2 ? 'meg' : 'egy';
      const shown = cleanName(f.nameLatin || f.name), stored = sec !== 'teachers' && sec !== 'alumni', chk = st.state === 'ok' || oldChk.has(sec + '|' + (f.name ?? f.what ?? '') + '|' + (stored ? f.quote ?? '' : ''));
      const base = { src, v, ...(pubs.size > 1 ? { ind: pubs.size } : {}), ...(chk ? { chk: true } : {}), ...(f.quote && stored ? { quote: f.quote } : {}), ...(f.note ? { note: f.note } : {}) }, per = { ...(f.from != null ? { from: String(f.from) } : {}), ...(f.to != null ? { to: String(f.to) } : {}), ...(f.asOf != null ? { asOf: String(f.asOf) } : {}) };
      const who = () => { const pid = person(f.name, f.nameLatin, f); return { pid, ...(/^Q\d+$/.test(pid) ? { q: pid } : {}), name: shown, ...(f.nameLatin && f.nameLatin !== f.name ? { orig: f.name } : {}) }; };
      let o;
      if (sec === 'names') o = { name: f.name, from: f.from == null ? null : String(f.from), to: f.to == null ? null : String(f.to) };
      else if (sec === 'leaders') o = { ...who(), title: f.title, ...(headHu(f.title) ? { hu: headHu(f.title) } : {}), from: f.from == null ? null : String(f.from), to: f.to == null ? null : String(f.to), ...(f.acting ? { acting: true } : {}) };
      else if (sec === 'officers') { const slot = f.role === 'vice' ? VICE.find(([, re]) => re.test(String(f.title).toLowerCase()))?.[0] : undefined; o = { ...who(), title: f.title, role: f.role, ...(f.unit ? { unit: f.unit } : {}), ...(slot ? { slot } : {}), ...per }; }
      else if (sec === 'units') { const raw = majorsOf((f.fieldsEn ?? []).join(', ')), type = unitType(f.name, raw), majors = type ? unitMajors(type, raw) : raw, fac = type ? DEPTS.find((d) => d.id === type)?.fac : facOf(raw);
        o = { name: f.name, kind: f.kind, ...(f.parent ? { parent: f.parent } : {}), majors, ...(type ? { dept: type } : {}), ...(fac ? { fac } : {}), ...(PRE.test(plain(f.name)) || PRE_FIELD.test(plain((f.fieldsEn ?? []).join(', '))) ? { pre: true } : {}), ...(type && nameHints(f.name).some((t) => t !== type) ? { hints: nameHints(f.name).filter((t) => t !== type) } : {}), ...per }; }
      else if (sec === 'figures') { const scope = f.scope ?? 'institution', whole = f.what === 'students' && !f.part;
        // támpont (anchor): a zenei képzés teljes hallgatói létszáma; több művészeti ágat tanító intézménynél az egész intézmény létszáma (total) csak a zenei képzés arányával átszámítva használható
        o = { what: f.what, value: f.value, ...(f.unit ? { unit: f.unit } : {}), year: f.year, scope, ...(f.part ? { part: true } : {}), ...(f.derived ? { derived: f.derived } : {}), ...(whole && (scope === 'music' || !MIXED.has(inst)) ? { anchor: true } : whole ? { total: true } : {}) }; }
      else if (sec === 'teachers') { const majors = majorsOf(f.fieldEn), rank = rankOf(f.title); o = { ...who(), ...(f.title ? { title: f.title } : {}), ...(rank != null ? { rank } : rank === null ? { emer: true } : {}), ...(majors.length ? { major: majors[0] } : {}), field: f.field ?? f.fieldEn, ...(f.unit ? { unit: f.unit } : {}), ...per }; }
      else if (sec === 'alumni') o = { ...who(), ...(majorsOf(f.fieldEn).length ? { major: majorsOf(f.fieldEn)[0] } : {}), ...per };
      else if (sec === 'programs') o = { name: f.name, level: f.level, ...(f.credits ? { credits: f.credits } : {}), ...(f.years ? { years: f.years } : {}), ...(majorsOf(f.fieldEn).length ? { majors: majorsOf(f.fieldEn) } : {}), ...per };
      else if (sec === 'methods') o = { what: f.what, kind: f.kind, ...(f.person ? { person: f.person } : {}), ...per };
      else if (sec === 'history') o = { year: f.year, ...(f.to ? { to: f.to } : {}), what: f.what, kind: f.kind };
      else { const other = PARTNER.find(([id, re]) => id !== inst && re.test(String(f.name).toLowerCase()))?.[0]; o = { name: f.name, kind: f.kind, ...(other ? { inst: other } : {}), ...per }; }
      I[sec].push({ ...o, ...base });
    });
    // szakmai profilok: a megnyilvánulások közül csak az kerül be, amelynek az idézete megvan a forrás eltárolt szövegében (vagy nincs róla pillanatkép: akkor ellenőrizetlenként)
    (d.profiles ?? []).forEach((p, pi) => {
      const shown = cleanName(p.name), pid = p.pid ?? person(p.name, null, null), st = [];
      for (const f of p.statements ?? []) { const chkd = r.facts.find((x) => x.sec === 'profiles' && x.i === `${pi}:${f.id}`); if (!chkd || chkd.state === 'sémahiba' || chkd.state === 'eltérés') { stat.dropped++; continue; }
        const kinds = f.src.map((x) => S.get(x)), pubs = new Set(kinds.map((x) => pubKey(x, inst)));
        st.push({ id: f.id, type: f.type, ...(f.date != null ? { date: String(f.date) } : {}), src: f.src.map((x) => pre + x), v: kinds.some((x) => OFFICIAL.has(x.kind)) ? 'hiv' : pubs.size >= 2 ? 'meg' : 'egy', ...(chkd.state === 'ok' ? { chk: true } : {}), quote: f.quote, ...(f.lang ? { lang: f.lang } : {}), ctx: f.context, hu: f.hu, dims: f.dims ?? {}, pubs: [...pubs] }); }
      if (!st.length) return;
      const dims = {}; for (const k of ADIM_IDS) { const x = dimValue(st.map((f) => ({ ...f, src: f.pubs })), k); if (x && p.dims?.[k]?.why) dims[k] = { v: x.v, n: x.n, own: x.own, srcs: x.srcs, solid: x.solid, grade: x.grade, st: x.st, why: p.dims[k].why, ...(p.dims[k].only ? { only: p.dims[k].only } : {}) }; }
      const ids = new Set(st.map((f) => f.id));
      I.profiles.push({ pid, ...(/^Q\d+$/.test(pid) ? { q: pid } : {}), ...(Array.isArray(p.alias) && p.alias.length ? { alias: p.alias } : {}), name: shown, st: st.map(({ pubs, ...f }) => f), dims, values: (p.values ?? []).filter((v) => v.st.every((x) => ids.has(x))).map((v) => ({ text: v.text, st: v.st })), gaps: (p.gaps ?? []).map(String) });
    });
  }
  // több részfájl ugyanazt az adatot is rögzítheti (például a tanszéket a vezetői és az oktatói kutatás is): az azonos adatok egy sorba kerülnek, a forrásaik összeadódnak
  { const RANKV = { hiv: 0, meg: 1, egy: 2 }, per = (f) => (f.asOf ? 'a' + String(f.asOf).slice(0, 4) : `${f.from ?? ''}–${f.to ?? ''}`);
    const merge = (sec, keyOf) => { const seen = new Map(), outL = []; for (const f of I[sec]) { const k = keyOf(f), a = seen.get(k); if (!a) { seen.set(k, f); outL.push(f); continue; }
      for (const x of f.src) if (!a.src.includes(x)) a.src.push(x); if (RANKV[f.v] < RANKV[a.v]) a.v = f.v; if (f.chk) a.chk = true; const pubs = new Set(a.src.map((x) => pubKey(I.sources.find((y) => y.id === x), inst))); if (pubs.size > 1) a.ind = pubs.size;
      for (const m of ['parent', 'quote', 'note', 'title', 'unit', 'rank', 'major', 'slot']) if (a[m] == null && f[m] != null) a[m] = f[m];
      if (sec === 'units') { for (const x of f.majors) if (!a.majors.includes(x)) a.majors.push(x); if (!a.dept && f.dept) { a.dept = f.dept; if (f.fac) a.fac = f.fac; } } }
      I[sec] = outL; };
    merge('units', (f) => norm(f.name.replace(/\s*\([^)]*\)\s*$/, '')) + '|' + per(f)); merge('officers', (f) => f.pid + '|' + f.role + '|' + norm(f.unit ?? '') + '|' + per(f)); merge('teachers', (f) => f.pid + '|' + per(f));
    stat.facts = 0; stat.hiv = 0; stat.meg = 0; stat.egy = 0; stat.chk = 0; for (const sec of SECTION_NAMES) for (const f of I[sec]) { stat.facts++; stat[f.v]++; if (f.chk) stat.chk++; } for (const p of I.profiles) for (const f of p.st) { stat.facts++; stat[f.v]++; if (f.chk) stat.chk++; } }
  // a műfaji alegységet (például a vonós tanszék régizenei csoportját) befogadó egység a műfaji szakot is viszi
  for (const u of I.units) { if (!u.parent || !GENRE[u.dept]) continue; const p = I.units.find((x) => x.name === u.parent); if (p && p.dept && !GENRE[p.dept] && p.dept !== 'chm' && !p.majors.includes(GENRE[u.dept])) p.majors.push(GENRE[u.dept]); }
  // tanszéki besorolás: a tisztségviselő és az oktató a megnevezett egység típusát kapja
  const unitDept = new Map(I.units.filter((u) => u.dept).map((u) => [norm(u.name), u.dept])), deptOfUnit = (n) => { if (!n) return undefined; const k = norm(n); if (unitDept.has(k)) return unitDept.get(k); for (const [u, d] of unitDept) if (u.includes(k) || k.includes(u)) return d; return undefined; };
  const unitOf = (n) => { if (!n) return undefined; const k = norm(n); return I.units.find((u) => norm(u.name) === k) ?? I.units.find((u) => norm(u.name).includes(k) || k.includes(norm(u.name))); };
  const topUnit = (u) => { if (!['department', 'institute', 'faculty'].includes(u.kind)) return false; let p = u.parent ? I.units.find((x) => x.name === u.parent) : null, n = 0; while (p && n++ < 6) { if (p.kind === 'department' || p.kind === 'institute') return false; p = p.parent ? I.units.find((x) => x.name === p.parent) : null; } return true; };
  // gyűjtőegység (alegységei vannak, vagy több tanszéktípus szakjait fogja át, például „Music Division”): az oktató tanszéktípusa ilyenkor a saját szakterületéből következik
  const kids = new Set(I.units.map((u) => u.parent).filter(Boolean).map(norm)), ownerOf = (mj) => DEPTS.find((x) => x.majors.includes(mj))?.id, container = (u) => kids.has(norm(u.name)) || new Set(u.majors.map(ownerOf)).size > 1;
  const preUnit = (u) => { let p = u, n = 0; while (p && n++ < 6) { if (p.pre) return true; p = p.parent ? I.units.find((x) => x.name === p.parent) : null; } return false; };
  for (const f of I.officers) { const d = deptOfUnit(f.unit); if (d) f.dept = d; const u = unitOf(f.unit); if (u?.fac) f.fac = u.fac; if (f.role === 'head' && u && topUnit(u)) f.top = true;
    // tanszékvezetőként csak az oktatási egység vezetője számít oktatónak (a múzeum, a kollégium, a gyakorlóiskola igazgatója nem)
    if (f.role === 'head' && u && u.dept && !preUnit(u) && ['department', 'institute', 'faculty', 'division'].includes(u.kind)) f.teach = true; }
  for (const f of I.teachers) { const u = unitOf(f.unit), byMajor = f.major ? ownerOf(f.major) : undefined, byField = NAME_GENRE.find(([, re]) => re.test(plain(f.field ?? '')))?.[0];
    const d = u?.dept && !container(u) ? u.dept : byMajor ?? byField ?? (u && !container(u) ? u.dept : undefined); if (d) f.dept = d; if (u && preUnit(u)) f.pre = true; }
  I.history.sort((a, b) => a.year - b.year); I.leaders.sort((a, b) => String(a.from ?? '0').localeCompare(String(b.from ?? '0'))); I.figures.sort((a, b) => a.year - b.year);
  I.stat = stat; out.insts[inst] = I; cover.push(I);
}
// a változat jele a legutóbbi kutatási nap és az adatok száma: ugyanabból az adatból mindig ugyanaz az index készül
out.built = `${cover.map((I) => I.researched).sort().pop() ?? 'ures'}-${cover.reduce((a, I) => a + I.stat.facts, 0)}`;
if (failed && !force) { console.error(`\n${failed} fájl hibás: a fordítás megállt (javítás után újra, vagy --force).`); process.exit(1); }
fs.writeFileSync(path.join(DIR, 'index.json'), JSON.stringify(out) + '\n');

// ---- lefedettségi jelentés ----
const HU = { names: 'név', leaders: 'vezető', officers: 'tisztségviselő', units: 'egység', figures: 'számadat', teachers: 'oktató', alumni: 'növendék', programs: 'képzés', methods: 'módszer, reform', history: 'történeti esemény', partners: 'partner' };
const KIND = { official: 'hivatalos lap', 'official-doc': 'hivatalos dokumentum', register: 'nyilvántartás', government: 'kormányzati', press: 'sajtó', journal: 'szakfolyóirat', scholarly: 'tudományos', encyclopedia: 'lexikon', archive: 'archivált lap', biography: 'életrajz', other: 'egyéb' };
const nameOf = (id) => INSTS.find((i) => i.id === id)?.n ?? id, L = [];
L.push('# A kutatási adatbázis lefedettsége', '', `Változat: ${out.built} (a \`tools/research/build.mjs\` kimenete, kézzel nem szerkesztendő).`, '',
  'Jelmagyarázat: **hiv** – legalább egy hivatalos forrás (intézményi lap vagy dokumentum, nyilvántartás, kormányzati közlés); **meg** – legalább két független kiadó; **egy** – egyetlen, nem hivatalos forrás. **Gépileg ellenőrzött**: a szó szerinti idézet megtalálható a forrás letöltött szövegében.', '',
  '| Intézmény | Forrás | Adat | hiv | meg | egy | Gépileg ellenőrzött | ' + SECTION_NAMES.map((s) => HU[s]).join(' | ') + ' |', '|---|---|---|---|---|---|---|' + SECTION_NAMES.map(() => '---').join('|') + '|');
for (const I of cover) L.push(`| ${nameOf(I.id)} | ${I.sources.length} | ${I.stat.facts} | ${I.stat.hiv} | ${I.stat.meg} | ${I.stat.egy} | ${I.stat.facts ? Math.round((100 * I.stat.chk) / I.stat.facts) : 0}% | ${SECTION_NAMES.map((s) => I[s].length).join(' | ')} |`);
const tot = (k) => cover.reduce((a, I) => a + I.stat[k], 0); L.push(`| **Összesen** | ${cover.reduce((a, I) => a + I.sources.length, 0)} | ${tot('facts')} | ${tot('hiv')} | ${tot('meg')} | ${tot('egy')} | ${tot('facts') ? Math.round((100 * tot('chk')) / tot('facts')) : 0}% | ${SECTION_NAMES.map((s) => cover.reduce((a, I) => a + I[s].length, 0)).join(' | ')} |`, '');
for (const I of cover) {
  const kinds = {}; for (const s of I.sources) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1; const cur = I.leaders.filter((l) => !l.to).slice(-1)[0];
  L.push(`## ${nameOf(I.id)} (\`${I.id}\`)`, '', `- Kutatás napja: ${I.researched}. Források: ${Object.entries(kinds).map(([k, n]) => `${KIND[k] ?? k} ${n}`).join(', ')}.`,
    `- Jelenlegi vezető a források szerint: ${cur ? `${cur.name} (${cur.title}, ${cur.from ?? '?'}–; ${cur.v === 'hiv' ? 'hivatalos forrás' : cur.v === 'meg' ? 'több független forrás' : 'egy forrás'})` : 'nem dokumentált'}. Vezetői sor: ${I.leaders.length} bejegyzés${I.leaders.length ? `, ${String(I.leaders[0].from ?? '?').slice(0, 4)}-től` : ''}.`,
    `- Kimaradt hibás adat: ${I.stat.dropped}.`, '');
  if (I.gaps.length) L.push('**Amit a kutatás nem talált meg:**', '', ...I.gaps.map((g) => `- ${g}`), '');
  if (I.conflicts.length) L.push('**Ellentmondások a források között:**', '', ...I.conflicts.map((c) => `- ${c.what}: ${typeof c.a === 'string' ? c.a : JSON.stringify(c.a)} ↔ ${typeof c.b === 'string' ? c.b : JSON.stringify(c.b)}. Döntés: ${c.resolution}`), '');
}
fs.mkdirSync(path.join(ROOT, 'docs/kutatas'), { recursive: true }); fs.writeFileSync(path.join(ROOT, 'docs/kutatas/lefedettseg.md'), L.join('\n') + '\n');

// ---- a szakmai profilok jelentése ----
const P = [], profs = cover.flatMap((I) => (I.profiles ?? []).map((p) => ({ I, p }))), md = (t) => String(t).replace(/\|/g, '\\|').replace(/\n+/g, ' ');
P.push('# Szakmai profilok: dokumentált megnyilvánulások és modellbecslés', '', `Változat: ${out.built} (a \`tools/research/build.mjs\` kimenete, kézzel nem szerkesztendő). A rendszer leírása: [\`docs/SZAKMAI-PROFILOK.md\`](../SZAKMAI-PROFILOK.md).`, '',
  'Minden sor nyilvános megnyilvánulásra hivatkozik, szó szerinti idézettel az eredeti nyelven. A magyar szöveg tartalmi összefoglaló, nem fordítás. A **modellérték** 0 és 100 közötti szám (50 a skála közepe), amelyet a program rögzített szabállyal számol a megnyilvánulásokból; nem a személy önjellemzése és nem értékítélet. Ahol nincs dokumentált megnyilvánulás, ott az érték **ismeretlen** – nem semleges és nem elutasító.', '',
  '## Áttekintés', '', '| Személy | Intézmény | Megnyilvánulás | ebből saját szavú | Ismert dimenzió | ' + ADIM_IDS.map((d) => d).join(' | ') + ' |', '|---|---|---|---|---|' + ADIM_IDS.map(() => '---').join('|') + '|');
const own = (s) => ['interjú', 'saját írás', 'előadás, mesterkurzus'].includes(s.type);
for (const { I, p } of profs) P.push(`| ${p.name} | ${nameOf(I.id)} | ${p.st.length} | ${p.st.filter(own).length} | ${Object.keys(p.dims).length}/${ADIM_IDS.length} | ${ADIM_IDS.map((d) => (p.dims[d] ? `${Math.round(p.dims[d].v * 100)}${p.dims[d].solid ? '' : '*'}` : '–')).join(' | ')} |`);
P.push('', '\\* gyenge alap: egyetlen, nem saját szavú megnyilvánulás (életrajz, tanterv, dokumentált gyakorlat). Az érték a jelentésben és az adatlapon látható, de a játék döntésben nem használja: a szereplő ebben a dimenzióban ismeretlen álláspontúnak számít.', '', 'A dimenziók rövid jele: ' + ADIM_IDS.map((d) => `\`${d}\` – ${ADIM_HU[d][0]} (0: ${ADIM_HU[d][1]}; 100: ${ADIM_HU[d][2]})`).join('; ') + '.', '');
for (const { I, p } of profs) {
  const S = new Map(I.sources.map((s) => [s.id, s])), unknown = ADIM_IDS.filter((d) => !p.dims[d]);
  P.push(`## ${p.name}`, '', `Intézmény: ${nameOf(I.id)} · azonosító: \`${p.pid}\` · ${p.st.length} megnyilvánulás, ebből ${p.st.filter(own).length} saját szavú (interjú, saját írás, mesterkurzus).`, '');
  if (p.values.length) P.push('**Nyilvánosan megfogalmazott oktatási értékrend:**', '', ...p.values.map((v) => `- ${v.text} (${v.st.join(', ')})`), '');
  if (Object.keys(p.dims).length) { P.push('| Dimenzió | Modellérték | Alap | A játék használja | Indoklás |', '|---|---|---|---|---|'); for (const d of ADIM_IDS) { const x = p.dims[d]; if (x) P.push(`| ${ADIM_HU[d][0]} | ${Math.round(x.v * 100)} | ${x.grade}; ${x.n} megnyilvánulás (${x.st.join(', ')}), ebből ${x.own} saját | ${x.solid ? (x.only ? `csak ebben a kérdésben: ${x.only.map((t) => TOPIC_HU[t]).join(', ')}` : 'igen') : 'nem (gyenge alap)'} | ${md(x.why)} |`); } P.push(''); }
  P.push(`**Ismeretlen (nincs dokumentált megnyilvánulás):** ${unknown.length ? unknown.map((d) => ADIM_HU[d][0].toLowerCase()).join('; ') : '–'}.`, '', '**Megnyilvánulások:**', '');
  for (const f of p.st) { const D = Object.entries(f.dims);
    P.push(`- **${f.id}** · ${f.type}${f.date ? ` · ${f.date}` : ''} · ${f.hu}`, `  - Szövegkörnyezet: ${f.ctx}`, `  - Idézet: „${f.quote}”`, `  - A modell így olvassa: ${D.length ? D.map(([d, v]) => `${ADIM_HU[d][0].toLowerCase()} – ${v > 0 ? ADIM_HU[d][2] : ADIM_HU[d][1]} felé${Math.abs(v) > 1 ? ', erősen' : ''}`).join('; ') : 'háttéradat, egyik dimenzióhoz sem rendeli'}.`,
      `  - Forrás: ${f.src.map((id) => { const s = S.get(id); return s ? `[${md(s.title)}](${s.url}) – ${s.pub}; lekérve: ${s.acc}` : id; }).join(' · ')}${f.chk ? ' (az idézet a letöltött szövegben gépileg visszakeresve)' : ''}`); }
  P.push('');
  if (p.gaps.length) P.push('**Amit a kutatás nem talált:**', '', ...p.gaps.map((g) => `- ${g}`), '');
}
fs.writeFileSync(path.join(ROOT, 'docs/kutatas/szakmai-profilok.md'), P.join('\n') + '\n');
console.log(`index.json: ${cover.length} intézmény, ${tot('facts')} adat (hiv ${tot('hiv')}, meg ${tot('meg')}, egy ${tot('egy')}; gépileg ellenőrzött ${tot('chk')}), ${(fs.statSync(path.join(DIR, 'index.json')).size / 1024).toFixed(0)} KB`);
for (const I of cover) console.log(`  ${I.id.padEnd(7)} ${String(I.stat.facts).padStart(5)} adat | ` + SECTION_NAMES.map((s) => `${s} ${I[s].length}`).join(', '));
