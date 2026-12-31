// hist-fed.json építője: a szövetségi költségvetés és adósságplafon állapota, valamint a kongresszusi bizottságok (vezetők, arányok, névsorok, nevek) az öt
// történelmi kezdőnapon; a költségvetésnél ellenőrző napként 2027-01-01 is. Az előkészített táblák minden jelzőjének sorsa itt tételesen le van írva
// (megtartott kód vagy null = elhagyva); ismeretlen jelzőnél az építő megáll. Szabad szöveg nem kerül a fájlba. Leírás, hiányok: README-hist-fed.md.
// Futtatás: node tools/data/us/build-hist-fed.mjs   (bemenet: $US_STAGE/hist2/{fiscal,committees}/; hálózatot nem használ)
import path from 'node:path';
import { STAGE, encInts, encStrs, csv, write, must } from './codec.mjs';
import { parseDay } from '../../../src/core/calendar.ts';
import * as FD from '../../../src/usa/pack-people-fed.ts';
import { debtLimitAt, fundingGaps, fedRuleAt } from '../../../src/usa/pack-rules.ts';
import { histStarts } from '../../../src/usa/pack-history.ts';

const MAX = 90000, F = (f) => csv(path.join(STAGE, 'hist2/fiscal', f)), C = (f) => csv(path.join(STAGE, 'hist2/committees', f));
const DATE = /^\d{4}-\d\d-\d\d$/, PL = /^\d{2,3}-\d{1,3}$/, split = (s) => s.split(';').filter(Boolean), nat = (s, w) => { must(/^\d+$/.test(s), w + ': nem szám: ' + s); return +s; };
/** Jelzők leképezése a zárt kódlistára; ismeretlen jelző hiba. */
const mapFlags = (s, M, w) => [...new Set(split(s).map((f) => { const k = f in M ? f : f.replace(/=.*$/, ''); must(k in M, `${w}: ismeretlen jelző ${f}`); return M[k]; }).filter((x) => x !== null))];

// ---------------------------------------------------------------------------------------------------- 1. napok
const START = [['2001-01-21', 107], ['2009-01-21', 111], ['2017-01-21', 115], ['2021-01-21', 117], ['2025-01-21', 119]], CONTROL = ['2027-01-01', 119], ALL = [...START, CONTROL];
must(histStarts().map((s) => s.iso + s.congress).join() === START.map((s) => s.join('')).join(), 'a kezdőnapok a history.json napjai');
const dIdx = (iso) => { const i = ALL.findIndex((s) => s[0] === iso); must(i >= 0, 'ismeretlen nap: ' + iso); return i; };

// ---------------------------------------------------------------------------------------------------- 2. források
// A Wikipédia-lapváltozatok azonosítója mindkét előkészített készletben egységesen wp-<változat>; a többi forrás a fejlécben teljes sor.
const PD = 'US government work, public domain (17 U.S.C. 105)', NARA = 'National Archives, Office of the Federal Register', CRS = 'Library of Congress, Congressional Research Service', OMB = 'Office of Management and Budget';
const FS = new Map(F('sources.csv').map((r) => [r.id, r])), CS = new Map(C('sources.csv').map((r) => [r.id, r]));
const KIND = { hres: 'H. Res.', sres: 'S. Res.', hr: 'H.R.' }, wiki = new Map(), full = new Map(), oldid = (url) => { const m = /[?&]oldid=(\d+)$/.exec(url); must(m, 'nem rögzített lapváltozat: ' + url); return +m[1]; };
const cgTitle = (url) => { const m = /\/bill\/(\d+)\/(hres|sres|hr)\/(\d+)(\/summaries)?$/.exec(url); must(m, 'törvényjavaslat címe: ' + url); return `${KIND[m[2]]} ${m[3]}, ${m[1]}th Congress (api.congress.gov)`; };
const FT = { ap11: [OMB, 'Budget FY2027, Analytical Perspectives, ch. 11: Federal Borrowing and Debt'], omb72: [OMB, 'Historical Tables FY2027, table 7.2: debt subject to limit'], omb73: [OMB, 'Historical Tables FY2027, table 7.3: statutory limits on federal debt'], wh1520: ['The White House', 'Congressional Bill H.R. 1520 Signed into Law'] };
function source(id0, T) {
  const id = id0.split('@')[0], r = T.get(id); must(r, 'ismeretlen forrás: ' + id0); const got = r.fetched ?? r.date; must(DATE.test(got) && r.url.startsWith('https://'), 'forrás: ' + id);
  if (r.url.startsWith('https://en.wikipedia.org/')) { const rev = oldid(r.url), title = (T === FS ? path.basename(r.file, '.json').replace(/_$/, '').replaceAll('_', ' ').replace('Appropriations bill United States', 'Appropriations bill (United States)') : r.title.replace(/ \(article;.*$/, '')).replace("Veterans, Affairs", "Veterans' Affairs"); must(r.grade === 't' && (!wiki.has(rev) || wiki.get(rev) === title), 'lapváltozat: ' + id + ' ' + title); wiki.set(rev, title); return 'wp-' + rev; }
  let pub, title, lic = PD, kind = 'official';
  if (id.startsWith('ofr')) { const m = /^ofr(\d+)([ab])$/.exec(id); [pub, title] = [NARA, `List of public laws, ${m[1]}th Congress, ${m[2] === 'a' ? 'first' : 'second'} session`]; }
  else if (id.startsWith('cg') && id !== 'cgl-hist') [pub, title] = [CRS, cgTitle(r.url)];
  else if (FT[id]) [pub, title] = FT[id];
  else if (id === 'sen-chairs') [pub, title] = ['U.S. Senate Historical Office', 'Chairmen of Senate Standing Committees, 1789–present']; else if (id === 'cgl-hist') [pub, title, lic, kind] = ['unitedstates/congress-legislators', 'committees-historical.yaml', 'CC0-1.0', 'academic'];
  else must(false, 'leíratlan forrás: ' + id);
  must(r.grade === (kind === 'official' ? 'o' : 'c'), 'a forrás minősége: ' + id); full.set(id, { id, pub, title, url: r.url, got, lic, kind }); return id;
}
const srcs = (s, T) => [...new Set(split(s).map((x) => source(x, T)))];

// ---------------------------------------------------------------------------------------------------- 3. költségvetés és adósságplafon
const FIELD = { regular_total: 'regularTotal', regular_enacted: 'regularEnacted', fund_status: 'fund', crs_enacted_fy: 'crCount', cr_pl: 'crPl', cr_enacted: 'crEnacted', cr_until: 'crUntil', full_year_pl: 'fullYearPl', full_year_enacted: 'fullYear', debt_status: 'debt', debt_limit_bn: 'debtLimitBn', debt_susp_until: 'debtSuspUntil',
  debt_pl: 'debtPl', debt_effective: 'debtEffective', debt_subject_bn: 'debtSubjectBn', debt_subject_asof: 'debtSubjectAsOf', extraordinary_measures: 'extraordinary' };
const DAYF = new Set(['crEnacted', 'crUntil', 'fullYear', 'debtSuspUntil', 'debtEffective', 'debtSubjectAsOf']), NUMF = new Set(['regularTotal', 'regularEnacted', 'crCount', 'debtLimitBn', 'debtSubjectBn']), PLF = new Set(['crPl', 'fullYearPl', 'debtPl']);
// a 2025-ös rendkívüli intézkedésekről a forrás nap nélkül, későbbi időpontot is említve szól: az érték ismeretlen, a megjegyzés nem kerül át
const FF = { count_of_acts: 'count_of_acts', single_source: 'single_source', fiscal_year_end: 'fiscal_year_end', same_publisher: 'same_publisher', no_act_in_official_lists: 'no_act_listed', not_documented: 'not_documented', conflict: 'conflict', unverified: 'not_documented', source_says_from_january_2025_until_july_2025_without_a_day: null };
const cells = F('fiscal_cells.csv'); must(cells.length === 100, 'a költségvetési cellák száma 100');
const fis = ALL.map(([iso, congress]) => {
  const y = iso.slice(0, 4), o = { d: dIdx(iso), v: {}, g: {}, s: {}, f: {} }, seen = new Set();
  for (const r of cells.filter((c) => c.start === y)) {
    const w = `${y} ${r.field}`; must(!seen.has(r.field), w + ': ismételt cella'); seen.add(r.field);
    if (r.field === 'd0') { must(r.value === iso, w); continue; } if (r.field === 'congress') { must(+r.value === congress, w); continue; }
    if (r.field === 'fy') { must(+r.value === +y, w); o.fy = +y; continue; }
    const k = FIELD[r.field]; must(k && r.value !== '' && 'octdu'.includes(r.grade), w + ': ismeretlen mező');
    let v = r.value; if (DAYF.has(k)) must(DATE.test(v), w); else if (NUMF.has(k)) { v = +v; must(Number.isFinite(v) && v >= 0, w); } else if (PLF.has(k)) must(PL.test(v), w);
    if (k === 'fund') must(['ok', 'cr', 'lapse'].includes(v), w); if (k === 'debt') { v = { limit: 'limit', suspended: 'susp' }[v]; must(v, w); } if (k === 'extraordinary') must(v === 'u' && r.grade === 'u', w + ': egyik napra sem dokumentált');
    o.v[k] = v; o.g[k] = r.grade; const s = k === 'extraordinary' ? [] : srcs(r.sources, FS); must(k === 'extraordinary' || s.length, w + ': nincs forrás'); if (s.length) o.s[k] = s; const f = mapFlags(r.flag, FF, w); if (f.length) o.f[k] = f;
  }
  const v = o.v, day = parseDay(iso); for (const k of ['regularTotal', 'regularEnacted', 'fund', 'crCount', 'debt', 'debtPl', 'debtEffective', 'debtSubjectBn', 'debtSubjectAsOf', 'extraordinary']) must(k in v, `${y}: hiányzó ${k}`); must(o.fy === +y, y + ': pénzügyi év');
  must((v.fund === 'cr') === ('crUntil' in v) && (v.fund === 'cr') === ('crPl' in v && 'crEnacted' in v), y + ': ideiglenes finanszírozás'); must((v.fund === 'ok') === ('fullYear' in v && 'fullYearPl' in v) && (v.fund === 'ok') === (v.regularEnacted === v.regularTotal) && v.regularEnacted <= v.regularTotal, y + ': rendes törvények');
  must((v.debt === 'limit') === ('debtLimitBn' in v) && (v.debt === 'susp') === ('debtSuspUntil' in v), y + ': plafon'); if (v.crUntil) must(parseDay(v.crUntil) >= day, y + ': lejárt finanszírozás'); if (v.debtSuspUntil) must(parseDay(v.debtSuspUntil) >= day, y + ': lejárt felfüggesztés');
  for (const k of ['crEnacted', 'fullYear', 'debtEffective', 'debtSubjectAsOf']) if (v[k]) must(parseDay(v[k]) <= day, `${y} ${k}: a kezdőnapnál későbbi`);
  return o;
});
// egyezés a csomag meglévő tábláival: 6 nap × 5, és az ellenőrző napon a szabálytábla három cellája
let nPack = 0; const same = (w, a, b) => { nPack++; must(a === b, `eltérés a csomagtól: ${w}: ${a} – ${b}`); };
for (const o of fis) { const iso = ALL[o.d][0], day = parseDay(iso), p = debtLimitAt(day), G = fundingGaps(); same(iso + ' felfüggesztve', o.v.debt === 'susp', p.suspended); same(iso + ' plafon', o.v.debtLimitBn ?? null, p.limit); same(iso + ' felfüggesztés vége', o.v.debtSuspUntil ? parseDay(o.v.debtSuspUntil) : null, p.until);
  same(iso + ' hézag', o.v.fund === 'lapse', G.some((g) => g.from !== null && g.from <= day && day < g.to)); same(iso + ' korábbi hézag az évben', 0, G.filter((g) => g.fy === o.fy && (g.from === null || g.from < day)).length); }
{ const o = fis[5], t = parseDay(CONTROL[0]); same('fund.fy', o.fy, fedRuleAt('fund.fy', t).v); same('fund.status', o.v.fund, fedRuleAt('fund.status', t).v); same('fund.until', o.v.crUntil, fedRuleAt('fund.until', t).v); } must(nPack === 33, 'összevetések száma 33');

const LK = ['regular', 'omnibus', 'cr', 'cr+regular', 'debt_limit'];
const law = F('fiscal_laws.csv').map((r) => { const d = ALL.findIndex((s) => s[0].startsWith(r.start)), w = 'P.L. ' + r.pl; must(d >= 0 && PL.test(r.pl) && LK.includes(r.kind) && DATE.test(r.enacted) && r.enacted <= ALL[d][0] && /^H\.(R|J\. Res)\. \d+$/.test(r.bill), w); must(r.expires === '' ? r.expires_grade === '' : DATE.test(r.expires) && 'odt'.includes(r.expires_grade) && r.expires > r.enacted, w + ': lejárat');
  const o = { d, pl: r.pl, k: r.kind, b: r.bill, t: r.title, e: r.enacted, g: r.grade, s: srcs(r.sources, FS) }; if (r.expires) { o.x = r.expires; o.xg = r.expires_grade; } const f = mapFlags(r.flag, FF, w); if (f.length) o.f = f; return o; });
must(law.length === 30 && new Set(law.map((l) => l.pl)).size === 30, '30 törvény');
for (const o of fis) { const L = law.filter((l) => l.d === o.d), by = (pl) => L.find((l) => l.pl === pl), w = ALL[o.d][0]; for (const [p, e, x] of [['crPl', 'crEnacted', 'crUntil'], ['fullYearPl', 'fullYear', '']]) if (o.v[p]) { const l = by(o.v[p]); must(l && l.e === o.v[e] && (!x || l.x === o.v[x]), `${w}: ${p} törvénysora`); } const q = by(o.v.debtPl); must(q && q.k === 'debt_limit' && q.e <= o.v.debtEffective, w + ': az adósságplafon törvénye'); if (o.v.debtSuspUntil) must(q.x === o.v.debtSuspUntil, w + ': felfüggesztés vége'); }
const FP = { single_source: 'single_source', whole_government: 'whole_government', only_full_year_acts: 'only_full_year_acts' };
const pend = F('pending.csv').map((r) => { const d = dIdx(r.d0), w = `${r.d0} ${r.kind}`; must(['cr_expiry', 'debt_suspension_end', 'fiscal_year_end'].includes(r.kind) && DATE.test(r.last_day) && r.last_day > r.d0 && DATE.test(r.decided) && r.decided <= r.d0 && parseDay(r.first_day_after) === parseDay(r.last_day) + 1, w);
  must(law.some((l) => l.d === d && l.pl === r.pl && l.e === r.decided), w + ': nincs törvénysora'); const v = fis[d].v; if (r.kind !== 'fiscal_year_end') must(r.last_day === (r.kind === 'cr_expiry' ? v.crUntil : v.debtSuspUntil), w + ': határidő'); const o = { d, k: r.kind, l: r.last_day, pl: r.pl, e: r.decided, g: r.grade, s: srcs(r.sources, FS) }, f = mapFlags(r.flag, FP, w); if (f.length) o.f = f; return o; });
must(pend.length === 11, '11 függő határidő'); for (const o of fis) { const P = pend.filter((p) => p.d === o.d).map((p) => p.k); must(P.includes('cr_expiry') === (o.v.fund === 'cr') && P.includes('debt_suspension_end') === (o.v.debt === 'susp'), ALL[o.d][0] + ': függő határidők'); }

// ---------------------------------------------------------------------------------------------------- 4. bizottságok
const CONG = [107, 111, 115, 117, 119], known = new Map(FD.fedCommittees().map((k) => [k.code, k]));
const codes = C('committees.csv').map((r) => { const p = known.get(r.code), w = 'bizottság ' + r.code; must(['H', 'S'].includes(r.chamber) && ['standing', 'select'].includes(r.type), w); if (r.pack_code === 'new') must(!p && r.code === 'GW00', w + ': új kód'); else must(p && r.pack_code === r.code && p.ch === r.chamber && p.en === r.name_pack && p.type === (r.type === 'standing' ? 0 : 1), w + ': eltér a csomagtól');
  must(CONG.some((c) => r['name_' + c]), w + ': nincs neve'); return { code: r.code, ch: r.chamber, type: r.type, pack: p ? r.code : '', nm: CONG.map((c) => r['name_' + c]) }; }).sort((a, b) => (a.ch === b.ch ? 0 : a.ch < b.ch ? -1 : 1));
must(codes.length === 43, '43 bizottság'); source('cgl-hist', CS); const cIdx = new Map(codes.map((c, i) => [c.code, i]));
const seatMap = START.map(([iso]) => new Map(FD.fedSeatsOn(parseDay(iso)).map((t) => [t.row, t])));
const keys = new Set();
/** A tag állandó kulcsa; a személynek a csomagban kell lennie, a napon az adott kamarában ülve, az előkészített párttal. */
function member(r, d, w) {
  must(/^[A-Z]\d{6}$/.test(r.bioguide) && r.person_key === 'r' + r.bioguide, w + ': kulcs'); const row = FD.fedRowByKey(r.bioguide); must(row >= 0, `${w}: nem személye a csomagnak: ${r.bioguide}`);
  const t = seatMap[d].get(row); must(t && t.ch === r.chamber, `${w}: a napon nem tagja a kamarának: ${r.bioguide}`); const p = FD.fedTermParty(t, parseDay(START[d][0])); must(p.party === r.party, `${w}: a hely pártja ${p.party}, az előkészített ${r.party}`); keys.add(r.bioguide); return p;
}
const order = (a, b) => a.d - b.d || cIdx.get(a.code) - cIdx.get(b.code), base = (r) => { const d = dIdx(r.day), w = `${r.day} ${r.code}`; must(d < 5 && +r.congress === START[d][1] && cIdx.has(r.code) && codes[cIdx.get(r.code)].ch === r.chamber && codes[cIdx.get(r.code)].nm[d] !== '', w + ': sor'); return [d, w]; };

const RF = { counted_from_roster: 'counted', same_in_later_revision: 'confirmed', no_later_revision_to_compare: 'not_compared', corrected_from_later_revision: 'from_later_page', infobox_differs: 'infobox_differs', not_yet_organised: 'not_yet_organised', vacant_counts_members_who_left_the_senate: 'vacant_left_senate', roster_after_resolution_of_start_day: 'after_resolution', seats_not_documented: 'equal', unverified: 'roster_incomplete', not_documented: null, no_complete_roster_dated_by_start_day: 'no_roster', chair_and_ranking_member_only: 'no_roster',
  // későbbi tudás, későbbi szám vagy munkajegyzet: elhagyva
  'organising_resolution_2021-02-03': null, seats_filled_after_start_day: null, pack_ratio_2026: null, differs_from_roster_of_whole_congress: null, later_revision_differs: null, dated_roster_count: null, roster_lists_1_former_member: null, corrected_departed_member_listed_with_successor: null };
const ratio = C('committee_ratio.csv').map((r) => {
  const [d, w] = base(r); let maj = -1, min = -1, mv = -1, nv = -1, kind = 'u', g = 'u', s = srcs(r.source, CS), fl = mapFlags(r.flags, RF, w); must(['D', 'R'].includes(r.maj_party), w + ': többség');
  if (r.status === 'adopted' || r.status === 'carried_over_from_116th') { must(r.grade === 't' && s.length, w); [maj, min, mv, nv] = [r.maj, r.min, r.maj_vacant, r.min_vacant].map((x) => nat(x, w)); must(maj >= min && maj > 0 && min > 0 && mv < maj && nv < min, w + ': arány'); kind = 'doc'; g = 't'; if (r.status !== 'adopted') { must(r.day === '2021-01-21' && r.chamber === 'S' && r.maj_party === 'R', w + ': átvett arány'); fl.unshift('carried_over'); } }
  else {
    must(['partial', 'u', 'equal'].includes(r.status) && (r.status === 'equal') === fl.includes('equal'), w + ': állapot'); const keep = ['equal', 'not_yet_organised', 'no_roster', 'roster_incomplete']; fl = fl.filter((f) => keep.includes(f)); if (r.status !== 'equal') s = [];
    if (r.later_ratio) { const m = /^(\d+):(\d+)$/.exec(r.later_ratio), at = /@(\d{4}-\d\d-\d\d)$/.exec(r.later_source); must(m && at && r.status !== 'equal', w + ': későbbi szám'); maj = +m[1]; min = +m[2]; must(maj >= min && min > 0, w); kind = 'est'; g = 'd'; s = srcs(r.later_source, CS); fl.push(at[1] < r.day ? 'former_congress_count' : 'later_count'); }
  }
  return { d, code: r.code, kind, q: r.maj_party, maj, min, mv, nv, g, s, f: fl, status: r.status };
}).sort(order);
must(ratio.length === 206 && new Set(ratio.map((r) => r.d + r.code)).size === 206, '206 arány'); const cnt = (k) => START.map((_, d) => ratio.filter((r) => r.d === d && r.kind === k).length).join();
must(cnt('doc') === '0,26,29,19,23' && cnt('est') === '0,13,12,2,0' && cnt('u') === '40,3,0,20,19', `arányok megoszlása: ${cnt('doc')} | ${cnt('est')} | ${cnt('u')}`);
codes.forEach((c, i) => c.nm.forEach((n, d) => must((n !== '') === ratio.some((r) => r.d === d && cIdx.get(r.code) === i), `${c.code}: név és arány ${d}`)));
const majOf = new Map(ratio.map((r) => [r.d + r.code, r.q]));

const LF = { wikipedia_pages_only: 'wikipedia_only', single_source: 'single_source', conflict: 'conflict', committee_listed_in_resolution: 'in_resolution', not_named_in_s_res_7: 'not_in_resolution', noon: 'since_noon', 'day=organising_resolution': 'since_organising', 'day=election_resolution': 'since_election', 'day=election_of_majority_members': 'since_election', 'day=change_of_chairs': 'since_change_of_chairs',
  start_day_not_documented: 'since_day_u', since_not_documented: 'since_u', since_unverified: 'since_u', since_conflict: 'since_conflict', leadership_table_overlaps: 'since_conflict', leadership_table_start: 'since_conflict', infobox_since: 'since_conflict', acting_from_2017_in_leadership_table: 'since_conflict', changed_by_resolution_of_start_day: 'changed_on_day', acting_on_congress_page: 'interim_on_one_page',
  not_yet_organised: 'not_yet_organised', carried_over_from_116th: 'carried_over', committee_not_yet_reappointed: 'not_reappointed', designated_by_party_not_yet_elected_by_house: 'designated_not_elected', shown_vacant_in_dated_page: 'vacant_on_page', unverified: 'unverified',
  acting: 'acting_not_stored',
  // kezdőnap utáni nap, illetve munkajegyzet: elhagyva
  'organising_resolution_2021-02-03': null, 'house_elected_minority_members_2001-01-31': null, corrected_since: null, corrected_holder: null, 'chair_vacant_2001-01-03_to_2001-01-20': null };
const OPEN = new Set(['ED00', 'FA00', 'II00']), leftOpen = [];
const lead = C('committee_leaders.csv').map((r) => {
  const [d, w0] = base(r), w = w0 + ' ' + r.role, role = { chair: 'chair', ranking: 'rank' }[r.role], o = { d, code: r.code, role, st: 'held', p: '', q: '', from: '', pr: '', g: r.grade, gs: 'u', n: nat(r.n_sources, w), s: srcs(r.sources, CS), f: mapFlags(r.flags, LF, w) }; must(role, w);
  if (r.status === 'vacant') { must(r.person_key + r.name + r.party + r.since === '' && r.grade === 't', w); o.st = 'vacant'; return o; }
  // a forrás a napra megbízott elnököt nevez meg: a csomag megbízottat nem tárol
  if (o.f.includes('acting_not_stored')) { must(r.day === '2021-01-21' && r.code === 'SLIN00' && role === 'chair', w + ': nem várt megbízott'); return { ...o, st: 'u', g: 'u', n: 0, s: [], f: ['holder_u', ...o.f.filter((f) => f !== 'conflict')] }; }
  must(r.status === 'held', w + ': állapot'); const p = member(r, d, w), maj = majOf.get(d + r.code); must(p.caucus === r.caucus, w + ': frakció'); must((p.caucus === maj) === (role === 'chair'), w + ': oldal'); if (r.day === '2021-01-21' && r.chamber === 'S') must(o.f.includes('carried_over'), w + ': átvett tisztség jelzője');
  if (r.grade === 'u') { // a képviselőház 2001-es kisebbségi vezetői: csak a 2001 előtt kezdődött szolgálat marad
    must(r.day === '2001-01-21' && r.chamber === 'H' && role === 'rank' && o.f.includes('unverified'), w + ': nem várt minősítés');
    if (!(r.since !== '' && r.since < '2001')) { must(OPEN.has(r.code) && r.since === '2001' && r.since_precision === 'year', w + ': nyitva hagyott tisztség'); leftOpen.push(r.code); return { ...o, st: 'u', n: 0, s: [], f: ['holder_u', ...o.f.filter((f) => f === 'designated_not_elected')] }; }
  }
  must(r.since_precision === { 0: '', 4: 'year', 10: 'day' }[r.since.length] && /^(\d{4}(-\d\d-\d\d)?)?$/.test(r.since) && r.since <= r.day.slice(0, r.since.length) && (r.since === '') === (r.since_grade === 'u'), w + ': kezdet');
  Object.assign(o, { p: r.bioguide, q: r.party, from: r.since, pr: { 0: '', 4: 'y', 10: 'd' }[r.since.length], gs: r.since_grade, ss: srcs(r.since_source, CS) }); if (!r.since) o.f = o.f.map((f) => (f === 'unverified' ? 'since_u' : f)).filter((f, i, a) => a.indexOf(f) === i); return o;
}).sort((a, b) => order(a, b) || (a.role < b.role ? -1 : a.role > b.role ? 1 : 0));
must(lead.length === 412 && new Set(lead.map((l) => l.d + l.code + l.role)).size === 412 && lead.length === 2 * ratio.length, '412 tisztség'); must(leftOpen.sort().join() === 'ED00,FA00,II00' && lead.filter((l) => l.g === 'u' && l.st === 'held').length === 13 && lead.filter((l) => l.st === 'vacant').length === 5, 'nyitva hagyott, nem igazolt és betöltetlen tisztségek');

// névsorok oldalanként; a rang a felsorolás sorszáma. A 2009-es SO00 többségi oldala nem kerül be (valószínűleg az előző Kongresszusé).
const MF = { partial_roster: 'part', roster_after_resolution_of_start_day: 'after', probably_not_updated_from_the_110th_congress: 'former', role_corrected: null }, grp = new Map(); let nM = 0, nDrop = 0; const sideExc = [];
for (const r of C('committee_members.csv')) { nM++; const [d, w] = base(r), side = { maj: 0, min: 1 }[r.side]; must(side !== undefined && r.grade === 't' && DATE.test(r.roster_date), w); const f = mapFlags(r.flags, MF, w); if (f.includes('former')) { must(r.day === '2009-01-21' && r.code === 'SO00' && side === 0, w); nDrop++; continue; }
  const p = member(r, d, `${w} ${r.bioguide}`), k = `${d}|${r.code}|${side}`; if ((p.caucus === majOf.get(d + r.code)) !== (side === 0)) sideExc.push(`${START[d][0]} ${r.code} ${r.bioguide}`);
  if (!grp.has(k)) grp.set(k, { d, code: r.code, side, date: r.roster_date, src: srcs(r.source, CS), part: f.includes('part'), after: f.includes('after'), m: [], vice: [] }); const G = grp.get(k);
  must(G.date === r.roster_date && G.src.join() === srcs(r.source, CS).join() && G.part === f.includes('part') && G.after === f.includes('after') && +r.rank === G.m.length + 1 && !G.m.includes(r.bioguide), `${w} ${r.bioguide}: egységes oldal, folytonos rang`); G.m.push(r.bioguide); must(['chair', 'vice_chair', 'member', 'ranking', 'vice_ranking'].includes(r.role), w); if (r.role.startsWith('vice')) G.vice.push(G.m.length - 1);
  if (r.role === 'chair' || r.role === 'ranking') { const l = lead.find((x) => x.d === d && x.code === r.code && x.role === (r.role === 'chair' ? 'chair' : 'rank')); must(l.p === r.bioguide, w + ': a névsor vezetője más'); } }
must(nM === 3172 && nDrop === 5 && sideExc.join() === '2009-01-21 II00 S001177', `névsorok: ${nM}, ${nDrop}, ${sideExc}`); const rost = [...grp.values()].sort((a, b) => order(a, b) || a.side - b.side);
for (const g of rost) { must((g.date > START[g.d][0]) === (g.date > '2009-01-21' && g.d === 1), g.code + ': a névsor napja'); if (g.date > START[g.d][0]) { must(g.after || g.part, `${START[g.d][0]} ${g.code}: későbbi névsor jelzője`); g.date = ''; } }
// arányok és névsorok: tagok + üres helyek = dokumentált arány, a később kiegészített lapokról vett arányok tételes kivételével
const diff = []; for (const r of ratio.filter((x) => x.kind === 'doc')) for (const side of [0, 1]) { const g = grp.get(`${r.d}|${r.code}|${side}`); if (!g) continue; const n = g.m.length + (side ? r.nv : r.mv); if (n !== (side ? r.min : r.maj)) { must(r.f.includes('from_later_page') && g.part, `${START[r.d][0]} ${r.code}: arány és névsor`); diff.push(`${START[r.d][0].slice(0, 4)} ${r.code} ${side} ${n}/${side ? r.min : r.maj}`); } }
must(diff.join('; ') === '2009 IF00 1 21/23; 2017 FA00 0 25/26; 2017 WM00 1 15/16; 2017 IG00 0 10/13', 'arány és névsor eltérései: ' + diff.join('; '));
for (const l of lead) if (l.p) { const g = grp.get(`${l.d}|${l.code}|${l.role === 'chair' ? 0 : 1}`); if (g) must(g.m.includes(l.p), `${START[l.d][0]} ${l.code} ${l.role}: a vezető nincs a névsorban`); }

// ---------------------------------------------------------------------------------------------------- 5. kimenet
const revs = [...wiki.keys()].sort((a, b) => a - b), titles = [...new Set(revs.map((r) => wiki.get(r)))].sort(), src = [...full.values()].sort((a, b) => (a.id < b.id ? -1 : 1)), sid = new Map([...src.map((s) => s.id), ...revs.map((r) => 'wp-' + r)].map((x, i) => [x, i])), ids = (l) => l.map((x) => { must(sid.has(x), 'forrás: ' + x); return sid.get(x); }).join(',');
src.push({ id: 'wikipedia', pub: 'Wikipedia', title: `English Wikipedia, ${revs.length} page revisions (list: src.r, src.t)`, url: 'https://en.wikipedia.org/w/index.php?oldid=', got: '2026-12-31', lic: 'CC BY-SA 4.0; facts only', kind: 'tertiary' });
const K = [...keys].sort(), kI = new Map(K.map((k, i) => [k, i])), dict = (a) => { const k = [...new Set(a)].sort(); return { k, v: encInts(a.map((x) => k.indexOf(x))) }; }, 
  // egy oszlop forrásai: amelyekre a sorai hivatkoznak; a lapváltozatok a gyűjtősorral
  usedIn = (l) => { const S = new Set(l.flat()); return [...src.filter((s) => S.has(s.id)).map((s) => s.id), ...([...S].some((x) => x.startsWith('wp-')) ? ['wikipedia'] : [])]; };
const out = {
  meta: { v: 1, asOf: '2026-12-31', sources: src,
    status: { fis: 'mixed', law: 'mixed', pend: 'mixed', lead: 'doc', 'lead.from': 'mixed', ratio: 'mixed', mem: 'doc', code: 'doc' },
    src: { fis: usedIn(fis.flatMap((o) => Object.values(o.s))), law: usedIn(law.map((l) => l.s)), pend: usedIn(pend.map((l) => l.s)), lead: usedIn(lead.map((l) => l.s)), 'lead.from': usedIn(lead.map((l) => l.ss ?? [])), ratio: usedIn(ratio.map((r) => r.s)), mem: usedIn(rost.map((g) => g.src)), code: ['cgl-hist', 'wikipedia'] },
    notes: ['fis, law, pend: a kezdőnapon dokumentált költségvetési helyzet; a hatodik nap (2027-01-01) ellenőrző sor. A rendkívüli intézkedések alkalmazása egyik napra sem dokumentált.',
      'lead, ratio, mem: a bizottságok a kezdőnapon; 2021-ben a Szenátus vezetői és arányai az előző Kongresszuséi. Üres kulcs = betöltetlen vagy nem dokumentált tisztség.',
      'ratio: kind est = más időpontú lapváltozat névsorából számolt becslés; −1 = nem dokumentált szám.', 'mem: 2001-re nincs névsor, 2021-re csak a képviselőházi szabálybizottságé.'] },
  days: ALL.map((s) => [parseDay(s[0]), s[1]]), src: { r: encInts(revs, { delta: true }), t: dict(revs.map((r) => wiki.get(r))) }, keys: K.join(''),
  fis, law, pend, code: codes.map((c) => [c.code, c.ch, c.type === 'standing' ? 0 : 1, c.pack, ...c.nm.map((n, i) => (n === '' ? 0 : i && n === c.nm[i - 1] ? 1 : n))]),
  lead: { n: lead.length, d: encInts(lead.map((l) => l.d)), c: encInts(lead.map((l) => cIdx.get(l.code)), { delta: true }), st: lead.map((l) => l.st[0]).join(''), p: encInts(lead.map((l) => (l.p ? kI.get(l.p) : -1))), q: dict(lead.map((l) => l.q)), from: encStrs(lead.map((l) => l.from)), g: lead.map((l) => l.g).join(''), gs: lead.map((l) => l.gs).join(''), k: encInts(lead.map((l) => l.n)), s: encStrs(lead.map((l) => ids(l.s))), ss: encStrs(lead.map((l) => ids(l.ss ?? []))), f: dict(lead.map((l) => l.f.join(';'))) },
  ratio: { n: ratio.length, d: encInts(ratio.map((r) => r.d)), c: encInts(ratio.map((r) => cIdx.get(r.code)), { delta: true }), k: ratio.map((r) => r.kind[0]).join(''), q: ratio.map((r) => r.q).join(''), v: encInts(ratio.flatMap((r) => [r.maj, r.min, r.mv, r.nv])), g: ratio.map((r) => r.g).join(''), s: encStrs(ratio.map((r) => ids(r.s))), f: dict(ratio.map((r) => r.f.join(';'))) },
  mem: { d: encInts(rost.map((g) => g.d)), c: encInts(rost.map((g) => cIdx.get(g.code)), { delta: true }), side: rost.map((g) => g.side).join(''), n: encInts(rost.map((g) => g.m.length)), at: encStrs(rost.map((g) => g.date)), s: encStrs(rost.map((g) => ids(g.src))), part: rost.map((g) => +g.part).join(''), aft: rost.map((g) => +g.after).join(''), p: encInts(rost.flatMap((g) => g.m.map((k) => kI.get(k)))), vice: encInts((() => { const o = []; let at = 0; for (const g of rost) { for (const v of g.vice) o.push(at + v); at += g.m.length; } return o; })(), { delta: true }) },
};
// utolsó átnézés: az elhagyott jelzők és a napokhoz képest későbbi dátumok nem maradhatnak az adatrészben
const text = JSON.stringify({ ...out, meta: 0 }); for (const bad of ['2021-02-03', '2001-01-31', 'from_116th', '2026=', 'differs=', 'whole_congress', 'filled_after', 'provides', 'stopgap']) must(!text.includes(bad), 'elhagyandó szöveg a kimenetben: ' + bad);
const bytes = write('hist-fed.json', out, MAX); for (const k of Object.keys(out)) console.log(`  ${k}: ${Buffer.byteLength(JSON.stringify(out[k]))}`);
console.log(`csomagegyezés: ${nPack}; tisztségek: ${lead.length} (betöltött ${lead.filter((l) => l.st === 'held').length}); arányok: ${ratio.length} (doc ${cnt('doc')} | est ${cnt('est')} | u ${cnt('u')}); névsor: ${rost.reduce((a, g) => a + g.m.length, 0)} sor, ${rost.length} oldal; személyek: ${K.length}`);
console.log('arány és névsor eltérései: ' + diff.join('; ')); console.log(`ellenőrzések rendben; hist-fed.json ${bytes} bájt (keret ${MAX})`);
