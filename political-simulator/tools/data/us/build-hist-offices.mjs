// hist-offices.json építője: a tagállamok választott végrehajtó tisztségviselői és a 982 legnagyobb település polgármesterei az öt történelmi
// kezdőnapon, a hozzájuk tartozó új személyekkel (leírás: README-hist-offices.md, olvasó: src/usa/pack-hist-offices.ts).
// Futtatás: node tools/data/us/build-hist-offices.mjs   (bemenet: $US_STAGE/hist2/{officers,mayors}; előbb a people-state.json és a rules.json épül fel,
// mert a személykulcsok és a szabálycellák azokkal egyeznek)
import path from 'node:path';
import { STAGE, encInts, encStrs, csv, spine, write, must } from './codec.mjs';
const D = await import('../../../src/usa/data.ts');
const { nameKey } = await import('../../../src/usa/namekey.ts');
const { parseDay, iso } = await import('../../../src/core/calendar.ts');

const MAX = 330000, H2 = path.join(STAGE, 'hist2'), rd = (f) => csv(path.join(H2, f));
const MAY = rd('mayors/mayors.csv'), OFF = rd('officers/officers.csv'), USPS = spine().st.map((s) => s.usps);
const DAYS = D.histStarts().map((s) => s.iso), KINDS = ['LG', 'AG', 'SS', 'TR', 'AU', 'SP'], NC = 982, NST = 56;
const HEADS = D.cityHeads();
must(DAYS.length === 5 && MAY.length === 5 * NC && OFF.length === 5 * NST * 6 && HEADS.length === NC, 'a két tábla rácsa');

// ---- jelzők: az előkészített táblák jelzői zárt kódlistára képezve (magyar szövegük: HIST_OFFICES_FLAG_HU)
const FLAG = {
  // közös
  single_source: 'single_source', since_conflict: 'since_conflict', conflict: 'conflict', party_conflict: 'party_conflict', nonpartisan_office: 'nonpartisan_office',
  // polgármesterek
  since_undocumented: 'since_undocumented', infobox_snapshot: 'infobox_snapshot', unverified: 'unverified', ambiguous_dates: 'ambiguous_dates', end_undocumented: 'end_undocumented', since_day_differs: 'since_day_differs',
  pack_key_by_article: 'person_by_article', year_precision: 'year_precision', open_wikidata_claim_only: 'open_claim_only', long_wikidata_claim_only: 'open_claim_only', corrected: 'corrected', acting: 'acting_not_stored',
  overlap_in_WL: 'overlapping_dates', overlap_in_WD: 'overlapping_dates', overlap_in_BIO: 'overlapping_dates', vacant_in_dated_article: 'article_not_confirmed', party_from_dated_label: 'party_dated', listed_nonpartisan: 'nonpartisan_office',
  changeover_day_derived: 'since_derived', four_year_term_read_back: 'since_derived', one_year_term_of_the_calendar_year: 'since_derived', party_corrected: 'corrected', conflict_unresolved: 'conflict', party_undetermined: 'party_conflict',
  since_is_election_day: 'since_is_election_day', listed_as_mayor_by_the_city: 'corrected',
  'article_not_confirmed=another_name_within_130_days': 'article_not_confirmed', 'article_not_confirmed=another_name_within_30_days': 'article_not_confirmed', 'article_not_confirmed=name_in_one_revision_only': 'article_not_confirmed',
  'article_not_confirmed=no_name_in_the_revision_of_the_start_day': 'article_not_confirmed', 'article_not_confirmed=start_day_revision_not_fetched': 'article_not_confirmed', 'article_not_confirmed=stated_term_ended_before_the_start_day': 'article_not_confirmed',
  // a kezdőnapnál későbbi lapváltozat tartalmát elárulná: elhagyva
  named_in_the_later_article: '',
  // tisztségviselők
  rule_value_not_dated: 'rule_value_not_dated', wikidata_undated: 'wikidata_undated', chosen_by_legislature: 'chosen_by_legislature', no_rule_cell: 'no_rule_cell', status_from_source: 'status_from_source', ex_officio_senate_president: 'ex_officio', ex_officio: 'ex_officio',
  office_vacant_duties_performed_by_acting_person: 'vacant_with_acting', start_day_unknown: 'start_day_unknown', merged_into_TR: 'merged_into_tr', party_checked_by_hand: 'party_checked', since_unverified: 'since_unverified',
  since_from_year_table: 'year_table', year_table_only: 'year_table', end_year_only: 'end_undocumented', party_unmapped: 'party_label', 'after_predecessor_end_2001-01-03': 'start_day_unknown', 'before_successor_start_2009-09-04': 'end_undocumented',
  'elected_office_ended_2021-01-11': 'elective_office_ended',
};
const flags = (s, sep) => [...new Set(s.split(sep).filter(Boolean).map((f) => { must(f in FLAG, 'ismeretlen jelző: ' + f); return FLAG[f]; }).filter(Boolean))].sort().join(';');

// ---- személyek: a meglévők a csomag kulcsával, az újak saját táblában. A közös névsor meglévő része a két személytár: ami utána áll, azt ez a fájl adja hozzá
const BASE = D.fedPersonCount() + D.statePersonCount() - D.realMerged().length;
const known = (key) => { const g = D.realByKey(key); return g >= 0 && g < BASE ? g : -1; };
const seen = new Map();   // előkészített kulcs → { names, q, offs, st }
/** Az előkészített kulcs személye. A 2027-es várostábla javított sora (Odessa) azóta a csomagban nevezi meg a 2025-ös betöltőt: ugyanaz a hivatal, ugyanaz a listasor. */
const SAME = { 'm4853388-cal-hendrick': HEADS.findIndex((h) => h.geoid === '4853388') };
function ref(key0, name, qid, code, st, since, alt = '') {
  let key = key0;
  if (key0 in SAME) { const p = HEADS[SAME[key0]].person; must(D.statePerson(p).name === name, 'azonos személy: ' + key0); key = 'r' + D.realKey(D.giOfState(p)); }
  let e = seen.get(key); if (!e) seen.set(key, (e = { names: new Map(), alt: new Set(), q: '', offs: [], st, old: key[0] === 'r' && known(key.slice(1)) >= 0 }));
  e.names.set(name, (e.names.get(name) ?? 0) + 1); if (alt) e.alt.add(alt); if (qid && !e.old) { must(!e.q || e.q === qid, 'egy kulcs két azonosítóval: ' + key); e.q = qid; }
  e.offs.push({ code, day: since[1] === '' ? 0 : since[0], st }); return key;
}
/** A forrás névalakja a szokásos szórendben („Vezetéknév, Keresztnév” megfordítva, a zárójeles becenév idézőjelben); csak a valós nevek szűrőjéhez kell. */
const spelled = (s) => { const m = /^([^,]+), (?!(?:Jr|Sr|I+|IV)\b)([^,]+)$/.exec(s); return (m ? m[2] + ' ' + m[1] : s).replace(/\(([^)]+)\)/g, '"$1"').trim(); };
const VAR = new Map(rd('mayors/name_variants.csv').map((r) => [r.day + r.geoid + r.person_key, r.variant])); let nVar = 0;
/** Dátum a dokumentált pontossággal: [az időszak első napja, d/m/y vagy üres]. */
const since = (s) => (s === '' ? [0, ''] : s.length === 10 ? [parseDay(s), 'd'] : s.length === 7 ? [parseDay(s + '-01'), 'm'] : (must(/^\d{4}$/.test(s), 'dátum: ' + s), [parseDay(s + '-01-01'), 'y']));

// ---- források: Wikipédia-lapváltozatok sorszámmal, a többi rövid jellel
const LX = ['wd-p6', 'wd-p39', 'pack-rules', 'pack-2027'], revs = new Set();
const mayorSrc = (s) => { const o = [];
  for (const t of s.split(' | ')) { if (!t) continue;
    if (/^WD:|\+ WD:/.test(t)) o.push(/#P6\//.test(t) ? 'wd-p6' : 'wd-p39'); if (/^P27:/.test(t)) o.push('pack-2027');
    const ids = [...t.matchAll(/(?:@|\+ )(\d{8,10})\b/g)].map((m) => +m[1]); must(ids.length || /^(WD|P27):/.test(t), 'forrás lapváltozat nélkül: ' + t); o.push(...ids); }
  return [...new Set(o)]; };
const offSrc = (s) => [...new Set(s.split(';').filter(Boolean).map((t) => { if (t.startsWith('wp:')) return +t.slice(3); if (t.startsWith('wd:')) return 'wd-p39'; must(t.startsWith('pack:'), 'forrás: ' + t); return 'pack-rules'; }))];

// ---- sorok
const wdQ = (r) => r.wikidata, PARTY = ['', 'D', 'R', 'I', 'NP', 'G', 'L', 'IPM', 'PRG', 'PNP', 'PPD', 'O'];
let acting = 0;
const M = MAY.map((r, k) => {
  const d = Math.floor(k / NC), row = k % NC; must(r.day === DAYS[d] && +r.city_row === row && r.geoid === HEADS[row].geoid && +r.st === HEADS[row].st && (r.status === 'held' || r.status === 'u'), 'polgármesteri sor: ' + r.day + ' ' + r.geoid);
  // megbízott vezetőt a csomag nem nevez meg: a cella nem dokumentált betöltő
  const act = r.flags.split(' ').includes('acting'); if (act) { must(r.status === 'held', 'megbízott'); acting++; }
  if (r.status === 'u' || act) return { p: '', par: '', s: [0, ''], g: 'u', gs: '', n: 0, t: '', f: act ? 'acting_not_stored' : flags(r.flags, ' '), src: [] };
  const s = since(r.since); must(s[0] <= parseDay(r.day) && (s[1] !== '' || r.since_grade === 'u'), 'kezdet a kezdőnap után: ' + r.city); must(PARTY.includes(r.party), 'párt: ' + r.party);
  // négy sorban áll nem igazolt kezdet: az érték megmarad `u` minősítéssel
  let f = flags(r.flags, ' '); if (s[1] && r.since_grade === 'u') f = f.replace('since_undocumented', 'since_unverified');
  const variant = VAR.get(r.day + r.geoid + r.person_key) ?? ''; if (variant) nVar++;
  const src = mayorSrc(r.sources); src.forEach((x) => typeof x === 'number' && revs.add(x));
  return { p: ref(r.person_key, r.name, wdQ(r), 'M:' + r.geoid, +r.st, s, variant), par: r.party, s, g: r.grade, gs: s[1] ? r.since_grade : '', n: +r.n_sources, t: r.office_title, f, src };
});
must(acting === 10, 'megbízott polgármesterek: ' + acting); must(nVar === VAR.size, 'névváltozat gazda nélkül');
const OST = { held: 'h', vacant: 'v', appointed: 'a', no_office: 'x', u: 'u' }, CODE = { LG: 'LO', AG: 'AO', SS: 'SO', TR: 'TO', AU: 'UO', SP: 'EO' }, RK = ['', 'gov.lg', 'gov.lg.elect', 'exec.ag', 'exec.sos', 'exec.treas', 'exec.aud', 'exec.comp', 'exec.edu'];
const O = OFF.map((r, k) => {
  const d = Math.floor(k / (NST * 6)), st = Math.floor(k / 6) % NST, kind = KINDS[k % 6]; must(r.day === DAYS[d] && +r.st === st && r.usps === USPS[st] && r.office === kind && OST[r.status], 'tisztségi sor: ' + r.day + ' ' + r.usps + ' ' + r.office);
  const s = since(r.since), held = r.status === 'held'; must(s[0] <= parseDay(r.day) && s[1] === r.since_prec && (held || r.name === ''), 'kezdet: ' + r.usps + ' ' + r.office);
  let par = r.party, f = flags(r.flags, ';'); if (/party_unmapped/.test(r.flags)) { must(par === '' && /^Covenant/.test(r.party_label), 'kód nélküli párt'); par = 'O'; } must(PARTY.includes(par) && (held || par === ''), 'párt: ' + par);
  const src = r.status === 'u' ? [] : offSrc(r.sources); src.forEach((x) => typeof x === 'number' && revs.add(x));
  return { p: held ? ref(r.person_key, r.name, r.qid, `${CODE[kind]}:${r.usps}`, st, s, r.name_in_source === r.name ? '' : spelled(r.name_in_source)) : '', st: OST[r.status], par, af: r.affiliation, s, g: r.grade, gs: s[1] ? r.since_grade || 't' : '', n: +r.n_sources, rk: r.rule_key, f, src };
});

// ---- pártok: ha az idézett életrajz évszámos pártadatot közöl, a kezdőnap pártja csak olyan lehet, amelyet az a napra ad (mayors/party_dated.csv, officers/party_dated.csv: stage/hist2/fixes/review.py)
let nDated = 0; for (const [file, at] of [['mayors/party_dated.csv', (r) => { const k = DAYS.indexOf(r.day) * NC + HEADS.findIndex((h) => h.geoid === r.unit); must(MAY[k].geoid === r.unit && MAY[k].person_key === r.person_key && MAY[k].party === r.after, 'pártadat sora'); return M[k]; }], ['officers/party_dated.csv', (r) => O[DAYS.indexOf(r.day) * NST * 6 + USPS.indexOf(r.unit) * 6 + KINDS.indexOf(r.office)]]]) for (const r of rd(file)) {
  const c = at(r), cov = r.covers.split(' ').filter(Boolean), w = `${r.day} ${r.unit} ${r.office}`; if (!c.p) continue; nDated++; const f = c.f.split(';');
  if (c.par === '' || c.par === 'NP' || c.par === 'O') { must(r.after === '' || r.after === c.par, 'párt: ' + w); if (r.before && c.par === '') must(f.includes('party_conflict'), 'eldöntetlen párt jelzője: ' + w); continue; }
  if (r.note) must(r.office !== 'mayor' && f.includes('party_conflict'), 'a kezdőnap évében változó párt: ' + w); else must(cov.includes(c.par) || r.no_years.split(' ').includes(c.par) || (c.par === 'IPM' && cov.includes('*')), `a keltezett életrajz más pártot ad: ${w} ${c.par} – ${cov}`);
}

// ---- új személyek kulcsa: Wikidata-azonosító, ennek hiányában a csomag ujjlenyomatos kulcsa (data.ts: realKey)
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const nk = (name) => nameKey(name) || name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const order = [];   // az első előfordulás sorrendje, városonként és tagállamonként haladva, hogy a szomszédos cellák hivatkozásainak különbsége kicsi legyen
for (let row = 0; row < NC; row++) for (let d = 0; d < 5; d++) order.push(M[d * NC + row].p); for (let i = 0; i < NST * 6; i++) for (let d = 0; d < 5; d++) order.push(O[d * NST * 6 + i].p);
const NEW = [], OLD = [], idx = new Map(), used = new Set(), alias = [], oldAlias = []; let packQ = new Set();
for (let g = 0; g < BASE; g++) if (D.realAt(g).wikidata) packQ.add(D.realAt(g).wikidata);
for (const r of [...MAY.map((r) => [r.key_type, r.wikidata]), ...OFF.map((r) => [r.key_kind, r.qid])]) if (r[0].startsWith('pack') && r[1]) packQ.add(r[1]);   // a csomag személyeinek a kutatásban dokumentált azonosítói is
for (const key of order) { if (!key || idx.has(key)) continue; const e = seen.get(key);
  if (e.old) { const k = key.slice(1), base = nk(D.realAt(known(k)).name), other = [...new Set([...e.names.keys(), ...e.alt])].filter((n) => nk(n) !== base).sort(); if (other.length) oldAlias.push([OLD.length, ...other]); idx.set(key, -1 - OLD.length); OLD.push(k); continue; }
  const names = [...e.names.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || (a[0] < b[0] ? -1 : 1)).map((x) => x[0]); must(names.every((n) => n.trim() === n && n.length > 3 && n.includes(' ') && !/[|\d(]/.test(n)), 'név: ' + names[0]);
  let k; if (key[0] === 'r') { must(/^rQ\d+$/.test(key) && key === 'r' + e.q && !packQ.has(e.q), 'ismeretlen kulcsú személy: ' + key); k = e.q; }
  else { must(!e.q, 'ideiglenes kulcs azonosítóval: ' + key); const o = [...e.offs].sort((a, b) => (a.day === 0 ? 1 : 0) - (b.day === 0 ? 1 : 0) || a.day - b.day || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))[0]; k = 'x' + fnv(`${nk(names[0])}|0|${o.code}@${o.day}|${USPS[o.st]}`); }
  must(!used.has(k) && known(k) < 0, 'ütköző kulcs: ' + k); used.add(k); idx.set(key, NEW.length); const nks = new Set(names.map(nk)), more = [...names.slice(1), ...[...e.alt].filter((n) => !nks.has(nk(n))).sort()]; if (more.length) alias.push([NEW.length, ...more]); NEW.push({ n: names[0], k, st: e.st });
}
const pi = (key) => (key === '' ? -1 : idx.get(key) >= 0 ? idx.get(key) : NEW.length - 1 - idx.get(key));

// ---- ellenőrzések
const keyOf = (i) => (i < NEW.length ? NEW[i].k : OLD[i - NEW.length]);
for (const d of DAYS.keys()) { // egy személy egy napon egy hivatalban
  const at = new Map(); for (const [c, l] of [...M.slice(d * NC, d * NC + NC).map((c, i) => [c, MAY[i].geoid]), ...O.slice(d * 336, d * 336 + 336).map((c, i) => [c, OFF[i].usps + ' ' + OFF[i].office])]) if (c.p) { must(!at.has(c.p), `két hivatal egy napon: ${DAYS[d]} ${c.p} ${at.get(c.p)}, ${l}`); at.set(c.p, l); }
}
// a szabálytábla minden cellája ugyanazt mondja a kezdőnapokon, mint a tisztségviselői tábla
let rules = 0; O.forEach((c, k) => { if (c.st === 'u') return; const day = parseDay(OFF[k].day), st = Math.floor(k / 6) % NST, v = (key) => D.ruleAt(st, key, day).v, w = `${OFF[k].day} ${USPS[st]} ${OFF[k].office}`; rules++;
  if (k % 6 === 0) { const e = v('gov.lg') !== 1 ? 'x' : v('gov.lg.elect') === 'x' ? 'a' : v('gov.lg.elect') === 'n' ? 'x' : 'h'; must(e === (c.st === 'v' ? 'h' : c.st), `${w}: ${e} ${c.st}`); }
  else { const e = { e: 'h', a: 'a', l: 'a', x: 'x' }[v(c.rk)]; must(e === (c.st === 'v' ? 'h' : c.st), `${w}: ${c.rk} ${v(c.rk)} ${c.st}`); } });
// a 2025-ös betöltők és a mai tábla: aki a kezdőnap előtt óta van hivatalban, ugyanaz a személy
const d25 = parseDay(DAYS[4]);
/** `now`: a mai tábla sorai [megnevezés, személy, kezdet, pontosság 0–3]; `cell`: a 2025-ös kezdőnap cellája. A rövidebb pontosságú dátum egyezik, ha az időszak első napja azonos. */
function compare(what, now) {
  const diff = []; let same = 0, day = 0, coarse = 0;
  for (const [w, person, start, prec, c] of now) { if (person < 0 || start < 0 || start > d25 || !c.p) continue;
    must(keyOf(pi(c.p)) === D.realKey(D.giOfState(person)), `a mai tábla vezetője a 2025-ös kezdőnapon más személy: ${w}`); same++;
    const cut = (d, q) => iso(d).slice(0, { d: 10, m: 7, y: 4 }[q]), q = ['d', 'm', 'y'][prec], h = c.s[1] || 'd', len = Math.min(cut(start, q).length, cut(c.s[0], h).length);
    if (c.s[1] && start === c.s[0] && q === h) day++; else if (c.s[1] && cut(start, q).slice(0, len) === cut(c.s[0], h).slice(0, len)) coarse++; else diff.push(`${w}: ma ${cut(start, q)}, a kezdőnapi táblában ${c.s[1] ? cut(c.s[0], h) : 'nincs'}`); }
  console.log(`${what}: ${same} azonos személy, ${day} azonos kezdet, ${coarse} eltérő pontosságú, de összeférő; eltérés ${diff.length}: ${diff.join('; ')}`); return [same, day, coarse, diff.length];
}
const offNow = compare('a 2025-ös kezdőnap óta hivatalban lévő tisztségviselők', D.stateOfficers().map((o) => [`${USPS[o.st]} ${o.kind}`, o.person, o.start, o.startPrecision, O[4 * NST * 6 + o.st * 6 + ['L', 'A', 'S', 'T', 'U'].indexOf(o.kind)]]));
const mayNow = compare('a 2025-ös kezdőnap óta hivatalban lévő polgármesterek', HEADS.map((h, row) => [h.geoid, h.person, h.start, h.startPrecision, M[4 * NC + row]]));
must(offNow[0] === 143 && offNow[1] >= 138 && mayNow[0] === 359, 'a mai táblával közös személyek száma: ' + offNow + ' / ' + mayNow);

// ---- kimenet
const REV = [...revs].sort((a, b) => a - b), CH = MAY.slice(0, NC).map((r) => r.chosen_by_source), chr = CH.map((s) => (s ? +s.replace('wp:', '') : 0)), RI = new Map(REV.map((r, i) => [r, i + LX.length]));
MAY.forEach((r, k) => must(r.chosen_by_now === MAY[k % NC].chosen_by_now && r.chosen_by_source === MAY[k % NC].chosen_by_source, 'a mai választási mód naponként eltér'));
const sid = (x) => (typeof x === 'number' ? RI.get(x) : LX.indexOf(x)), dict = (a) => { const k = [...new Set(a)].sort(); return { k, v: encInts(a.map((x) => k.indexOf(x))) }; };
const src = (R) => encInts(R.flatMap((c) => { const s = c.src.map(sid).sort((a, b) => a - b); return [s.length, ...s.map((x, i) => (i ? x - s[i - 1] : x))]; })), ch = (R, f) => R.map(f).join(''), AF = ['', 'D', 'R', 'I'];
const byDay = (R, n) => DAYS.map((_, d) => R.slice(d * n, d * n + n));   // naponként külön tábla: egy nap lekérdezése csak a saját sorait fejti vissza
const table = (R) => { const nz = R.filter((c) => c.s[1]); return { p: encInts(R.map((c) => pi(c.p)), { delta: true }), q: ch(R, (c) => PARTY.indexOf(c.par).toString(36)), s: encInts(nz.map((c) => c.s[0])), sp: ch(R, (c) => c.s[1] || '-'), g: ch(R, (c) => c.g), gs: ch(nz, (c) => c.gs), n: ch(R, (c) => c.n), f: dict(R.map((c) => c.f)), src: src(R) }; };
const PEND = rd('officers/pending.csv').map((r) => { must(r.decided <= r.day && known(r.person_key.slice(1)) >= 0, 'függő tény'); const f = { 'appointed subject to confirmation': 'subject_to_confirmation', 'announced intention, in the event of a vacancy': 'announced_intention' }[r.flag]; must(f, 'függő tény jelzője'); return [DAYS.indexOf(r.day), +r.st, KINDS.indexOf(r.office), r.person_key.slice(1), r.party, parseDay(r.decided), r.grade, 'wp-' + r.source.slice(3), f]; });
const WP = 'https://en.wikipedia.org/w/index.php?oldid=', CC = 'CC BY-SA 4.0 (csak tények)', GOT = '2026-12-31';
const out = {
  meta: {
    v: 1, asOf: GOT,
    sources: [
      { id: 'wikipedia', pub: 'Wikipedia (en)', title: 'Office lists, biographies, election and place articles, by revision', url: WP, got: GOT, lic: CC, kind: 'tertiary' },
      { id: 'wd-p6', pub: 'Wikidata', title: 'Head of government statements (P6) of the places', url: 'https://www.wikidata.org/', got: GOT, lic: 'CC0 1.0', kind: 'tertiary' },
      { id: 'wd-p39', pub: 'Wikidata', title: 'Position held statements (P39) of the persons', url: 'https://www.wikidata.org/', got: GOT, lic: 'CC0 1.0', kind: 'tertiary' },
      { id: 'pack-rules', pub: 'The Council of State Governments', title: 'The rule table of this pack (rules.json: Book of the States 2021 and its corrections)', url: 'https://bookofthestates.org/', got: GOT, lic: 'csak tények', kind: 'academic' },
      { id: 'pack-2027', pub: 'Wikipedia and Wikidata', title: 'The present-day mayor table of this pack (people-state.json: city)', url: 'https://www.wikidata.org/', got: GOT, lic: 'CC0 1.0, ' + CC, kind: 'tertiary' },
    ],
    status: { off: 'doc', may: 'doc', 'may.ch': 'doc', ppl: 'doc', pend: 'doc' },
    src: { off: ['wikipedia', 'wd-p39', 'pack-rules'], may: ['wikipedia', 'wd-p6', 'wd-p39', 'pack-2027'], 'may.ch': ['wikipedia'], ppl: ['wikipedia', 'wd-p39'], pend: ['wikipedia'] },
    notes: [
      'A táblák a kezdőnapon dokumentált betöltőt mutatják; a megbízatás vége nincs tárolva. Ismeretlen betöltő: u. Megbízott vezetőt a fájl nem nevez meg.',
      'A kezdet a dokumentált pontossággal áll (nap, hónap, év); a hiányos dátum nem egészíthető ki, a hiányzó kezdetből cikluskorlát nem számolható.',
      'A polgármester választásának módja (may.ch) a mai állapot, nem a kezdőnapé.',
      'A két elnevezés nélküli személytárból hiányzó betöltők saját táblában állnak (ppl); a meglévő személyek sorszáma nem változik.',
    ],
  },
  day: DAYS.map((d) => parseDay(d)), par: PARTY, lx: LX, rev: encInts(REV, { delta: true }),
  ppl: { n: encStrs(NEW.map((p) => p.n)), q: encInts(NEW.map((p) => (p.k[0] === 'Q' ? +p.k.slice(1) : 0))), h: NEW.filter((p) => p.k[0] === 'x').map((p) => p.k.slice(1)).join(''), st: encInts(NEW.map((p) => p.st)), al: [...alias, ...oldAlias.map(([i, ...n]) => [NEW.length + i, ...n])], old: encStrs(OLD) },
  may: { d: byDay(M, NC).map((R) => ({ ...table(R), t: dict(R.map((c) => c.t)) })), ch: MAY.slice(0, NC).map((r) => { const c = { '': '-', direct: 'd', council: 'c', council_yearly: 'y' }[r.chosen_by_now]; must(c, 'választási mód'); return c; }).join(''), cr: encInts(chr) },
  off: { rk: RK, d: byDay(O, NST * 6).map((R) => ({ ...table(R), st: ch(R, (c) => c.st), af: ch(R, (c) => AF.indexOf(c.af)), rv: ch(R, (c) => RK.indexOf(c.rk)), lab: R.flatMap((c, i) => (c.par === 'O' ? [[i, 'Covenant']] : [])) })) },
  pend: PEND,
};
for (const c of O) must(AF.includes(c.af) && RK.includes(c.rk), 'kód: ' + c.af + c.rk);
{ // közel azonos nevek: nincs összevonás, csak számbavétel
  const m = new Map(); for (let g = 0; g < BASE; g++) { const k = nk(D.realAt(g).name); m.set(k, [...(m.get(k) ?? []), g]); } const own = new Map(); for (const p of NEW) { const k = nk(p.n) + '|' + p.st; own.set(k, (own.get(k) ?? 0) + 1); }
  console.log(`évszámos pártadat: ${nDated} sor; személyek: ${NEW.length} új (${NEW.filter((p) => p.k[0] === 'Q').length} Wikidata-azonosítóval), ${OLD.length} meglévő; azonos névkulcs a csomag valamely személyével: ${NEW.filter((p) => m.has(nk(p.n))).length}; új személyek egymás közt azonos névkulccsal, egy tagállamban: ${[...own.values()].filter((n) => n > 1).length}`);
}
const n = (R, f) => R.filter(f).length; console.log(`tisztségek: betöltött ${n(O, (c) => c.st === 'h')}, betöltetlen ${n(O, (c) => c.st === 'v')}, nem választott ${n(O, (c) => c.st === 'a')}, nincs ${n(O, (c) => c.st === 'x')}, ismeretlen ${n(O, (c) => c.st === 'u')}; szabálycellával egyezik: ${rules}; polgármesterek: ${n(M, (c) => c.p)} betöltött, ${n(M, (c) => !c.p)} ismeretlen; lapváltozatok: ${REV.length}`);
if (process.argv.includes('--sizes')) for (const t of ['ppl', 'may', 'off']) console.log(t, JSON.stringify(out[t]).length, Object.entries(out[t]).map(([k, v]) => k + ' ' + JSON.stringify(v).length).join(', '));
write('hist-offices.json', out, MAX);
