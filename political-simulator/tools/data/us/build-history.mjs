// history.json építője: az öt történelmi kezdőnap tényei – a tagállami törvényhozások összetétele, a kongresszusi vezetők, a kormány, a kezdőnapon
// már eldöntött, de később hatályosuló („függő”) tények, a betöltetlen szövetségi helyek, valamint a tagállamok és megyék népessége 2000 óta.
// Utólagos tudás nem kerülhet a fájlba: minden előkészített oszlop és jelző sorsa itt tételesen le van írva (KEEP_*, DROP_*), ismeretlen jelzőnél az építő
// megáll. A leírás, a kihagyott értékek és a hiányok: README-history.md.
// Futtatás: node tools/data/us/build-history.mjs   (bemenet: $US_STAGE/hist/{legislatures,federal,population}/; hálózatot nem használ)
import fs from 'node:fs';
import path from 'node:path';
import { STAGE, OUT, encInts, encStrs, csv, write, must } from './codec.mjs';

const MAX = 170000, NST = 56, H = path.join(STAGE, 'hist');
// A közös adatfelület maga is olvassa ezt a fájlt: a legelső építésnél üres vázra van szükség (a betöltése semmit nem fejt vissza).
{ const f = path.join(OUT, 'history.json'); if (!fs.existsSync(f) || !JSON.parse(fs.readFileSync(f, 'utf8')).meta) fs.writeFileSync(f, JSON.stringify({ meta: { asOf: '', sources: [], status: {}, src: {}, notes: [] } })); }
const D = await import('../../../src/usa/data.ts');
const { nameForms } = await import('../../../src/usa/pack.ts');
const { parseDay } = await import('../../../src/core/calendar.ts');

const L = (f) => csv(path.join(H, 'legislatures', f)), F = (f) => csv(path.join(H, 'federal', f)), P = (f) => csv(path.join(H, 'population', f));
const FULL = /^\d{4}-\d\d-\d\d$/, PART = /^\d{4}(-\d\d(-\d\d)?)?$/;
/** Részleges dátum (év, hónap vagy nap) nem későbbi-e a napnál, a saját pontosságán. */
const upTo = (d, d0) => d <= d0.slice(0, d.length);

// ---------------------------------------------------------------------------------------------------- 1. kezdőnapok
// [nap, Kongresszus, a hatályos mandátumelosztás népszámlálása, a népességbecslés éve, az utolsó elnökválasztás]
const STARTS = [['2001-01-21', 107, 1990, 2000, 2000], ['2009-01-21', 111, 2000, 2008, 2008], ['2017-01-21', 115, 2010, 2016, 2016], ['2021-01-21', 117, 2010, 2020, 2020], ['2025-01-21', 119, 2020, 2024, 2024]];
const DAY = STARTS.map((s) => parseDay(s[0])), dIdx = (s) => { const i = STARTS.findIndex((x) => x[0] === s || x[0].slice(0, 4) === s); must(i >= 0, 'ismeretlen kezdőnap: ' + s); return i; };
STARTS.forEach((s, i) => { must(+s[0].slice(0, 4) === 1787 + 2 * s[1], 'a Kongresszus sorszáma nem illik az évhez: ' + s[0]); must(D.presYears().includes(s[4]) && D.leanYears().includes(s[4]), 'nincs elnökválasztás: ' + s[4]);
  const a = D.seatsByCensus(s[2]); must([...a].reduce((x, y) => x + (y > 0 ? y : 0), 0) === 435, 'mandátumelosztás: ' + s[2]); must(i === 0 || DAY[i] > DAY[i - 1], 'sorrend'); });

// ---------------------------------------------------------------------------------------------------- 2. személyek
// A fájl a szövetségi személytár állandó kulcsát tárolja; olvasáskor ebből lesz sorszám. Akit a csomag (még) nem ismer, annál a kulcs üres.
const unresolved = [], doubled = [];
const ALIAS = { 'Andy Card': ['Andrew Card'], 'Ron Klain': ['Ronald Klain'], 'Susie Wiles': ['Susan Wiles', 'Susan Summerall Wiles'], 'George Tenet': [], 'Michael Hayden': [], 'Peter Orszag': [], 'Reince Priebus': ['Reinhold Priebus'], 'Avril Haines': [] };
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const last = (s) => plain(s).replace(/,.*$/, '').replace(/\s+(jr|sr|ii|iii|iv)\.?$/, '').split(/[\s]+/).pop();
function person(key, name, where) {
  let gi = -1;
  if (key) { gi = D.realByKey(key); must(gi >= 0, `${where}: ismeretlen személykulcs ${key}`); }
  else {
    must(name in ALIAS, `${where}: kulcs nélküli, nem várt betöltő`);
    // többes találatnál az azonos nevű (az ehhez a poszthoz felvett) személy az érvényes; a kettőzést az építő kiírja
    const want = new Set([name, ...ALIAS[name]].map(plain)); let hit = D.fedPeople().filter((p) => nameForms(p.name).some((f) => want.has(plain(f))));
    if (hit.length > 1) { doubled.push(`${where}: ${hit.map((p) => p.row + ' ' + D.fedPersonKey(p.row)).join(', ')}`); hit = hit.filter((p) => plain(p.name) === plain(name)); }
    must(hit.length <= 1, `${where}: több azonos nevű személy`); if (!hit.length) { unresolved.push(where); return ''; } gi = hit[0].row;
  }
  const fed = D.realAt(gi).fed; must(fed === gi, `${where}: nem szövetségi személy`);
  const p = D.fedPerson(fed); must(!name || last(p.name) === last(name) || nameForms(p.name).some((f) => last(f) === last(name)), `${where}: a kulcs más nevű személyé`);
  const k = D.fedPersonKey(fed); must(D.fedRowByKey(k) === fed && !/[|;,]/.test(k), `${where}: nem egyértelmű kulcs`); return k;
}
/** A napon hivatalban lévő tag ciklusa egy helyen (`H:CA-32`, `S:CO-3`, `D:MP`); undefined = betöltetlen. */
const seatOf = (key, day) => { const m = /^([HSD]):([A-Z]{2})(?:-(\d+))?$/.exec(key); must(m, 'helykulcs: ' + key); const st = D.stIdx(m[2]); must(st >= 0, 'helykulcs: ' + key);
  return D.fedSeatsOn(day).find((t) => t.st === st && (m[1] === 'S' ? t.ch === 'S' && t.n === +m[3] : t.ch === 'H' && (m[1] === 'D' || t.n === +m[3]))); };

// ---------------------------------------------------------------------------------------------------- 3. tagállami törvényhozások
const COMP = L('composition.csv'), LSRC = new Map(L('sources.csv').map((r) => [r.id, r]));
must(COMP.length === 534, 'a kamarák sorainak száma 534');
// a jelzők közül mind a kezdőnapi állapot dokumentáltságáról szól (nem későbbi eseményről): változatlanul átvesszük, új jelzőnél megállunk
const KEEP_L = new Set(['asof_year', 'asof_month', 'asof_election', 'event_adjusted', 'single_source', 'other_detail_from_second_source', 'nonpartisan', 'disputed_second_figure', 'end_of_vacancy_not_documented', 'one_vacancy_possible', 'one_seat_is_a_nonvoting_delegate',
  'small_differences_between_sources', 'start_of_vacancy_not_documented', 'party_split_disputed', 'day_of_one_vacancy_disputed', 'seven_democrats_in_the_independent_democratic_conference', 'one_republican_outside_the_caucus', 'replacement_chosen_seating_not_documented']);
const NOTES = new Set(['majority', 'nonpartisan', 'coalition_with_all_democrats', 'power_sharing', 'majority_of_filled', 'coalition_with_republican_majority', 'plurality', 'tie', 'plurality_republican_speaker', 'tie_party_of_the_governor', 'majority_speaker_elected_across_parties', 'tie_after_vacancy',
  'coalition_with_republican_leadership', 'not_organised_on_the_start_day', 'no_majority', 'tie_power_sharing', 'control_disputed_on_the_start_day', 'tie_after_vacancy_democratic_speaker', 'coalition_of_independents_and_democrats', 'majority_of_independents']);
/** Egy dokumentált pártcímke pártkódja a saját tagállamában; `O` = nincs a csomagban megfelelő kód (a címke a `lab` oszlopban marad). */
const codeOf = (label, usps) => { if (label === 'Independent') return 'I'; if (/^(PNP|PPD|PIP|PD)$/.test(label)) return usps === 'PR' ? label : 'O'; if (label === 'Progressive') return usps === 'VT' ? 'PRG' : 'O'; if (label === 'Green') return 'G'; if (label === 'Lib') return 'L'; if (label === 'Independence') return usps === 'MN' ? 'IPM' : 'O'; return 'O'; };
for (const c of ['D', 'R', 'I', 'O', 'PNP', 'PPD', 'PIP', 'PD', 'PRG', 'G', 'L', 'IPM']) must(D.partyCode(c), 'nincs ilyen pártkód: ' + c);
const leg = [], seenL = new Set();
for (const r of COMP) {
  const w = `${r.start} ${r.usps} ${r.chamber}`, d = dIdx(r.start), st = +r.st, ch = r.chamber === 'L' ? 'L' : 'U', d0 = STARTS[d][0]; must(D.stInfo(st).usps === r.usps && ['U', 'L', 'unicameral'].includes(r.chamber), w + ': egység');
  must(!seenL.has(d + '|' + st + ch), w + ': ismételt kamara'); seenL.add(d + '|' + st + ch);
  const np = r.control_note_code === 'nonpartisan', x = {}, lab = []; let other = 0;
  must(/^\d+$/.test(r.seats) && +r.seats > 0 && NOTES.has(r.control_note_code), w + ': létszám vagy megjegyzéskód');
  if (np) must(r.dem + r.rep + r.other + r.vacant + r.control === '', w + ': pártonkívüli kamarában nincs szám');
  else {
    must(/^\d+$/.test(r.vacant) && /^\d+$/.test(r.other) && ((/^\d+$/.test(r.dem) && /^\d+$/.test(r.rep)) || (r.usps === 'PR' && r.dem + r.rep === '')), w + ': hiányzó szám');
    for (const t of r.other_detail.split(';').filter(Boolean)) { const m = /^([^:|;]+):(\d+)$/.exec(t); must(m, w + ': részletezés'); const c = codeOf(m[1], r.usps); x[c] = (x[c] ?? 0) + +m[2]; other += +m[2]; if (c === 'O') lab.push(t); }
    must(other <= +r.other, w + ': részletezés összege'); if (other < +r.other) { must(other === 0, w + ': hiányos részletezés'); x.O = +r.other; }
    must(+r.dem + +r.rep + +r.other + +r.vacant === +r.seats, w + ': a létszám nem a részek összege');
  }
  must(PART.test(r.as_of) && upTo(r.as_of, d0), w + ': a kezdőnapnál későbbi állapot'); must(/^[ctd]$/.test(r.grade), w + ': minősítés');
  must(['D', 'R', 'PNP', 'PPD', 'coalition', 'split', 'other', ''].includes(r.control), w + ': irányítás');
  const fl = r.flag.split('|').filter(Boolean); for (const f of fl) must(KEEP_L.has(f), `${w}: ismeretlen jelző ${f}`);
  const src = r.source.split(';').filter(Boolean), conf = r.confirmed_by.split(';').filter(Boolean); must(src.length > 0, w + ': nincs forrás'); for (const s of [...src, ...conf]) must(LSRC.has(s), `${w}: ismeretlen forrás ${s}`);
  if (!np) { // a megjegyzéskód nem mondhat ellent a számoknak
    const top = Math.max(+r.dem, +r.rep, ...Object.values(x)), have = { D: +r.dem, R: +r.rep, ...x }[r.control]; if (r.control_note_code.startsWith('tie')) must(+r.dem === +r.rep, w + ': döntetlennek jelölt, de a két párt nem egyenlő');
    if (r.control_note_code === 'majority') must(have * 2 > +r.seats, w + ': nincs többsége'); if (r.control_note_code === 'majority_of_filled') must(have * 2 > +r.seats - +r.vacant && have * 2 <= +r.seats, w + ': nincs többsége a betöltött helyeken'); if (r.usps === 'PR') must(have === top, w + ': nem a legnagyobb párt az irányító');
  }
  leg.push({ d, st, ch, seats: +r.seats, D: np ? 0 : +r.dem, R: np ? 0 : +r.rep, x: Object.keys(x).filter((k) => x[k] > 0).sort().map((k) => k + ':' + x[k]).join(';'), lab: lab.join(';'), vac: np ? -1 : +r.vacant, ctl: r.control, nt: r.control_note_code, as: r.as_of, g: r.grade, src, conf, f: fl.join(';') });
}
leg.sort((a, b) => a.d - b.d || a.st - b.st || (a.ch === b.ch ? 0 : a.ch === 'U' ? -1 : 1));
// teljesség: minden tagállam mindkét kamarája (Nebraska egy) mind az öt napon; a méret a szabálytáblával egyezik, a tételes kivételekkel
const SIZE_EXC = new Set(['2001-01-21 NY U', '2001-01-21 ND U', '2001-01-21 ND L', '2001-01-21 RI U', '2001-01-21 RI L', '2009-01-21 NY U']); const sizeDiff = [], terrDiff = [];
for (let d = 0; d < 5; d++) for (let st = 0; st < NST; st++) { const u = D.stInfo(st).usps, state = st < 51 && u !== 'DC', got = leg.filter((r) => r.d === d && r.st === st);
  if (state) must(got.map((r) => r.ch).join('') === (u === 'NE' ? 'U' : 'UL'), `${STARTS[d][0]} ${u}: hiányzó kamara`);
  for (const r of got) { const v = D.ruleAt(st, r.ch === 'U' ? 'leg.u.seats' : 'leg.l.seats', DAY[d])?.v, w = `${STARTS[d][0]} ${u} ${r.ch}`; if (v !== r.seats) { if (state) { must(SIZE_EXC.has(w), `${w}: a szabálytábla mérete ${v}, a dokumentált ${r.seats}`); sizeDiff.push(`${w} ${v}→${r.seats}`); } else terrDiff.push(`${w} ${v}→${r.seats}`); } } }
const gradesL = leg.reduce((o, r) => { o[r.g] = (o[r.g] ?? 0) + 1; return o; }, {}); must(gradesL.c === 190 && gradesL.t === 308 && gradesL.d === 36, 'a kamarák minősítésének megoszlása 190 c, 308 t, 36 d');
// kormányzók: az eltérések tábláján a csomag vagy a másik forrás értéke áll a közös felületen (a nyolc sor javítása a személytárak dolga)
const gov = L('governors_check.csv').map((r) => { const v = D.governorPartyAt(+r.st, parseDay(r.start)); must(v === r.pack_party || v === r.source_party, `kormányzó pártja ${r.start} ${r.usps}: ${v}`); return `${r.start.slice(0, 4)} ${r.usps} ${v}`; });

// ---------------------------------------------------------------------------------------------------- 4. források
const got = '2026-12-30', PD = 'US government work, public domain (17 U.S.C. 105)', CENSUS = 'U.S. Census Bureau';
const FSRC = new Map(F('sources.csv').map((r) => [r.id, r])), PSRC = new Map(P('sources.csv').map((r) => [r.id, r]));
const usedL = new Set(leg.flatMap((r) => [...r.src, ...r.conf])), usedF = new Set();
const src = [], push = (id, pub, title, url, lic, kind) => { must(!src.some((s) => s.id === id), 'ismételt forrás: ' + id); src.push({ id, pub, title, url, got, lic, kind }); };
const LM = { klarner: ['C. Klarner; Correlates of State Policy Project', 'State Partisan Balance Data 1937–2011, in csppData 0.2.61 (variables *_in_sess)', 'GPL-3 (R package csppData); facts only used', 'academic'], sa2002: [CENSUS, 'Statistical Abstract of the United States 2002, table 387 (figures credited to the NCSL)', PD, 'academic'],
  sa2010: [CENSUS, 'Statistical Abstract of the United States 2010, table 401 (figures credited to the NCSL)', PD, 'academic'], sa2011: [CENSUS, 'Statistical Abstract of the United States 2011, table 411 (figures credited to the NCSL)', PD, 'academic'], bos2021: ['The Council of State Governments', 'The Book of the States 2021, table 3.3', '(c) CSG; facts only used', 'official'] };
for (const id of Object.keys(LM)) { must(usedL.has(id), 'nem használt forrás: ' + id); const [pub, title, lic, kind] = LM[id]; push(id, pub, title, LSRC.get(id).url, lic, kind); }
// webes kereső összefoglalói: az oldalakat senki nem nyitotta meg; a személynevet tartalmazó hivatkozás nem kerül a csomagba
const NAMED = [/en\.wikipedia\.org\/wiki\/Jim_Tucker/, /ballotpedia\.org\/Nelie_/], CUT = [[/(\/staterelations\/2009\/01\/20\/).*$/, '$1']];
const ws = [...usedL].filter((s) => s.startsWith('ws-')).sort().map((id) => [id, LSRC.get(id).url.split(' ').filter((u) => u && !NAMED.some((n) => n.test(u))).map((u) => CUT.reduce((a, [q, v]) => a.replace(q, v), u))]);
const revs = [...usedL].filter((s) => s.startsWith('wp-')).map((s) => { const n = +s.slice(3); must(Number.isInteger(n) && LSRC.get(s).url === `https://en.wikipedia.org/w/index.php?oldid=${n}`, 'lapváltozat: ' + s); return n; }).sort((a, b) => a - b);
for (const id of usedL) must(id in LM || /^(ws|wp)-/.test(id), 'besorolatlan forrás: ' + id);
const idxL = new Map([...Object.keys(LM), ...ws.map((w) => w[0]), ...revs.map((n) => 'wp-' + n)].map((s, i) => [s, i])), nPlain = Object.keys(LM).length + ws.length;
/** A használt szövetségi források nyilvántartása: a sorokban az azonosítójuk áll. */
const fsrc = (s) => { const l = s.split(';').filter(Boolean); for (const id of l) { must(FSRC.has(id), 'ismeretlen szövetségi forrás: ' + id); usedF.add(id); } return l.join(';'); };

// ---------------------------------------------------------------------------------------------------- 5. vezetők
const LEAD = F('leadership.csv'); must(LEAD.length === 161, 'a vezetők sorainak száma 161');
// a `to` oszlop (a poszt vége) és a hozzá tartozó jelző nem kerül át; a többi elhagyott jelző a táblák egyeztetésének mellékterméke
const KEEP_V = /^(majority_by_vice_president|multiple_holders|not_on_congress_page|conflict|from=election_for_this_congress|title=.+)$/, DROP_V = /^(new_key|dates_from=.+|conflict_to|from_u)$/;
const POSTS = new Map(D.fedLeadPosts().map((p) => [p.key, p])), leaders = [], other = [];
for (const r of LEAD) {
  const d = dIdx(r.start), day = DAY[d], w = `${r.start} ${r.key} ${r.person_key}`, k = person(r.person_key, r.name, w), gi = D.fedRowByKey(k);
  must(POSTS.has(r.key) || r.key === 'dscc', w + ': ismeretlen poszt'); must(r.from === '' ? r.grade_dates === 'u' : PART.test(r.from) && upTo(r.from, r.start), w + ': kezdet a kezdőnap után'); must(/^[oct]$/.test(r.grade) && /^[octu]$/.test(r.grade_dates), w + ': minősítés');
  if (r.key === 'pos') must(D.fedVicePresidentOn(day)?.row === gi, w + ': nem az alelnök');
  else { const t = D.fedSeatsOn(day).find((x) => x.row === gi); must(t && t.ch === (r.key === 'dscc' ? 'S' : POSTS.get(r.key).ch), w + ': nem ül a megfelelő kamarában'); must(D.fedTermParty(t, day).party === r.party, w + ': más párt'); }
  const cur = D.fedLeaderOn(r.key, day);
  if (r.key === 'pos') must(cur === -1 || cur === gi, w + ': a csomagban más a betöltő'); // a csomag vezetői történetében az alelnöknek nincs sora: a személyt fent az alelnöki ciklus igazolta
  else if (r.pack_holder === 'same') must(cur === gi, w + ': a csomagban más a betöltő'); else if (r.pack_holder === 'same_post_other_holder') { must(cur >= 0 && cur !== gi, w + ': a poszt másik betöltője'); other.push(w); } else must(r.pack_holder === 'none', w + ': ' + r.pack_holder);
  const fl = r.flags.split(';').filter(Boolean); for (const f of fl) must(KEEP_V.test(f) !== DROP_V.test(f), `${w}: besorolatlan jelző ${f}`);
  const from = fl.find((f) => f.startsWith('dates_from='))?.slice(11) ?? '';
  leaders.push([d, r.key, k, r.party, r.from, r.grade, r.grade_dates, fsrc(r.source), fsrc(from), fl.filter((f) => KEEP_V.test(f)).join(';')]);
}
must(other.length === 2, 'két további betöltő van a többszemélyes posztokon'); must(DAY.map((_, d) => new Set(leaders.filter((r) => r[0] === d).map((r) => r[1])).size).join() === '28,29,31,32,34' && DAY.map((_, d) => leaders.filter((r) => r[0] === d).length).join() === '28,29,34,34,36', 'vezetői posztok és betöltők száma naponként');

// ---------------------------------------------------------------------------------------------------- 6. kormány
const CAB = F('cabinet.csv'), STATUS = { in_office: 'in', continuing: 'cont', vacant_or_acting: 'vac', not_established: 'none' }; must(CAB.length === 110, 'a kormány sorainak száma 110 (22 poszt × 5 nap)');
// `first_holder_from` (a poszt későbbi első betöltése) utólagos tudás; `unmarked_temporary_row` a forrás tördelésére vonatkozik
const KEEP_C = /^(acting|acting_u|confirmation_date_u|no_confirmation_needed|title=.+)$/, DROP_C = /^(not_in_pack|first_holder_from=.+|unmarked_temporary_row)$/;
const CPOST = new Map(D.fedCabPosts().map((p) => [p.code, p])), cab = [];
for (const r of CAB) {
  const d = dIdx(r.start), w = `${r.start} ${r.post}`, s = STATUS[r.status], held = s === 'in' || s === 'cont'; must(s && CPOST.has(r.post), w + ': poszt vagy állapot');
  must(held || r.person_key + r.name + r.in_office_since + r.confirmed === '', w + ': betöltetlen posztnál nem lehet személy');
  if (held) must(FULL.test(r.in_office_since) && r.in_office_since <= r.start && (r.confirmed === '' || (FULL.test(r.confirmed) && r.confirmed <= r.start)), w + ': kezdőnap utáni nap');
  const fl = r.flags.split(';').filter(Boolean); for (const f of fl) must(KEEP_C.test(f) !== DROP_C.test(f), `${w}: besorolatlan jelző ${f}`); must(held === false || r.person_key || fl.includes('not_in_pack'), w + ': kulcs nélküli betöltő');
  const k = held ? person(r.person_key, r.name, w) : '', out = fl.filter((f) => KEEP_C.test(f)); if (held && !k) out.unshift('not_in_pack');
  cab.push([d, r.post, s, k, r.in_office_since, r.confirmed, r.grade, r.grade_since, fsrc(r.source), out.join(';')]);
}
for (let d = 0; d < 5; d++) { const all = cab.filter((r) => r[0] === d); must(new Set(all.map((r) => r[1])).size === 22 && all.length === 22, 'mind a 22 poszt szerepel');
  const dep = all.filter((r) => CPOST.get(r[1]).rank > 0), hist = (D.fedLastConfirmedOn(DAY[d]) ?? []), a = dep.filter((r) => r[2] === 'in' && r[5]).map((r) => `${r[1]} ${D.fedRowByKey(r[3])} ${parseDay(r[5])}`).sort(), b = hist.filter((x) => x.confirmed !== null && !x.holdover && x.row >= 0).map((x) => `${x.post.code} ${x.row} ${x.confirmed}`).sort();
  must(a.join() === b.join() && a.length === [7, 7, 2, 0, 1][d], `${STARTS[d][0]}: a megerősített miniszterek eltérnek a csomag kormánytörténetétől`);
  for (const r of dep.filter((x) => x[2] === 'cont')) must(hist.some((x) => x.post.code === r[1] && x.holdover && x.row === D.fedRowByKey(r[3])), `${STARTS[d][0]} ${r[1]}: hivatalban maradó miniszter`); }

// ---------------------------------------------------------------------------------------------------- 7. betöltetlen és kétes helyek, összesítések
const SEATS = F('seats_check.csv'); must(SEATS.length === 66, 'a helyek ellenőrző táblája 66 sor');
// a jelzők új neve: a `no_seat_before_2009` későbbi eseményre utal, a többi forrásazonosítókkal zsúfolt
const SF = { no_seat_before_2009: 'no_seat', 'since=end_of_last_term': 'since_end_of_last_term', 'delegate_party_I_caucus_D_in_wp-111_pack_caucus_I': 'caucus_conflict', 'vacated_2009-01-20_in_wp-salazar_2009-01-21_in_congress-legislators': 'vacated_day_conflict', vacated_on_d0: 'vacated_on_start_day', appointed_and_sworn_on_d0: 'appointed_and_sworn_on_start_day', 'appointed_2025-01-18_sworn_on_d0': 'sworn_on_start_day' };
const seats = [];
for (const r of SEATS) {
  const d = dIdx(r.start), day = DAY[d], w = `${r.start} ${r.kind} ${r.seat || r.chamber + ' ' + r.party}`;
  if (r.kind === 'count') { // csak ellenőrzés: a csomag tagnévsora a hivatalos összesítéssel (a dokumentált kiigazítás után) egyezik
    const T = D.fedSeatsOn(day).filter((t) => (r.chamber === 'S' ? t.ch === 'S' : t.ch === 'H' && (D.stInfo(t.st).kind !== 'state') === (r.chamber === 'D'))), n = r.party === 'vacant' ? (r.chamber === 'S' ? 100 : 435) - T.length : T.filter((t) => D.fedTermParty(t, day).party === r.party).length;
    must(n === +r.pack, `${w}: ${n}, az előkészített tábla ${r.pack}`); if (r.official_opening !== '') must(+r.official_opening + +r.adjust === n, w + ': hivatalos összesítés'); continue;
  }
  must(SF[r.flags] && (r.since === '' || (FULL.test(r.since) && r.since <= r.start)), w + ': jelző vagy nap'); if (r.kind === 'vacant') must(!seatOf(r.seat, day), w + ': a csomag szerint betöltött');
  seats.push([d, r.seat, r.kind, r.person_key ? person(r.person_key, '', w) : '', r.since, r.grade, fsrc(r.source.replace('pack status.cong', '')), SF[r.flags]]);
}

// ---------------------------------------------------------------------------------------------------- 8. függő tények
const PEND = F('pending.csv'); must(PEND.length === 44, 'a függő tények sorainak száma 44');
/** Megtartott jelzők és új nevük. */
const KEEP_P = { decided_u: 'decided_u', 'decided=date_of_cited_report': 'decided_by_report', 'decided=by_this_month': 'decided_by_month', 'decided=contest_filed': 'decided_contest_filed', 'decided=announced(t)': 'decided_announced', 'decided_day=certificate_of_appointment': 'decided_certificate', published_after_start: 'published_after_start',
  undecided_on_start: 'undecided_on_start', held_only_if_no_majority: 'held_only_if_no_majority', effective_day_derived: 'effective_day_derived', 'effective=as_enacted_in_2024': 'as_enacted', 'proclamation_3-JBE-2021_seen_by_2021-01-21': 'decision_seen_by_start' };
/** Értékként tárolt jelzők: a jobb oldali mezőbe kerülnek. */
const FIELD_P = { oath: 'o', formal_appointment: 'a', appointment_effective: 'a', first_congress: 'fc', first_house_election: 'fe', first_election: 'fe', before: 'bf' };
// elhagyott jelzők: utólagos tudás (megvalósult nap, későbbi szabályváltozás, a későbbi választáson való indulás) vagy a táblák egyeztetésének mellékterméke
const DROP_P = /^(effective_day_conflict|special_election_set_after_start|effective=(oath|realised_day|first_election_in_pack|election_day_listed_on_the_page)|effective_u|page_lists_no_election|later_rule_change_after_start|pack_change_day=.+|conflict|not_in_pack_rule_table|sizes_confirmed_by=.+|credentials_in_order=.+|decided=(appointment|2024_1st_extraordinary_session_act_1))$/;
const pd = (v) => (v ? String(v).slice(0, 4) + (String(v).slice(4, 6) === '00' ? '' : '-' + String(v).slice(4, 6)) + (String(v).slice(6, 8) === '00' ? '' : '-' + String(v).slice(6, 8)) : '');
const pend = [], unkEff = [], noVal = [];
for (const r of PEND) {
  const d = dIdx(r.start), day = DAY[d], w = `${r.start} ${r.key} ${r.item}`, fl = r.flags.split(';').filter(Boolean), o = { d, k: r.kind, key: r.key }, f = [];
  for (const x of fl) { const q = x.indexOf('='), n = q < 0 ? '' : x.slice(0, q); if (KEEP_P[x]) f.push(KEEP_P[x]); else if (FIELD_P[n]) o[FIELD_P[n]] = /^\d+$/.test(x.slice(q + 1)) ? +x.slice(q + 1) : x.slice(q + 1); else must(DROP_P.test(x), `${w}: besorolatlan jelző ${x}`); }
  must(r.decided === '' || PART.test(r.decided), w + ': döntés napja'); must(r.effective === '' || (PART.test(r.effective) && r.effective > r.start.slice(0, r.effective.length)), w + ': a hatály nem a kezdőnap utáni');
  if (r.decided && !fl.includes('published_after_start')) must(upTo(r.decided, r.start), w + ': a döntés a kezdőnap utáni'); must(r.decided !== '' || fl.includes('decided_u') || r.kind === 'contested_election', w + ': nincs döntésnap');
  let eff = r.effective;
  // a hatály napja csak akkor marad, ha a döntés maga rögzítette
  if (/effective=(realised_day|first_election_in_pack|oath|election_day_listed_on_the_page)/.test(r.flags) || r.kind === 'announced_departure') eff = '';
  if (r.key === 'H:CA-32') { must(fl.includes('decided_u') && r.source === 'wp-ca32', w); eff = ''; }        // az egyetlen forrás a megtartott választást írja le, a kiírást nem idézi
  if (r.key === 'ME:rcv') { must(eff === '2018-06', w); eff = '2018'; }                                       // a forrás: „2018-tól”; a június az első tényleges alkalmazás
  let from = r.source;
  if (r.kind === 'announced_departure') from = 'wp-pa9';                                                      // a másik lap csak a távozás megvalósult napjához kellett
  if (r.kind === 'apportionment') { const c = +/\((\d{4})\)/.exec(r.item)[1]; o.cy = c; must([...D.seatsByCensus(c)].reduce((x, y) => x + (y > 0 ? y : 0), 0) === 435 && o.fc && o.fe && +r.effective.slice(0, 4) === 1787 + 2 * o.fc, w + ': mandátumelosztás'); }
  else if (r.kind === 'house_special') { must(['primary', 'general', 'first_round', 'runoff'].includes(r.item) && !seatOf(r.key, day), w + ': időközi választás betöltött helyen'); o.i = r.item; }
  else if (r.kind === 'contested_election') { must(FULL.test(r.item) && r.item < r.start && !seatOf(r.key, day), w + ': vitatott választás'); o.el = r.item; }
  else if (r.kind === 'state_rule') {
    const m = /^([A-Z]{2}):(.+)$/.exec(r.key), st = D.stIdx(m[1]), rk = m[2]; must(st >= 0 && D.ruleKeyDef(st, rk), w + ': ismeretlen szabálykulcs');
    if (r.item !== '') { must(/^\d+$/.test(r.item), w + ': érték'); o.v = +r.item; }
    else { // az elfogadott érték: a csomag azon szabályváltozása, amelynek napja a sor hatályával vagy (ha a csomag az elfogadás napját írja) a döntés napjával egyezik
      const ch = D.stRuleChanges(rk, st).sort((a, b) => a.from - b.from), i = ch.findIndex((c) => pd(c.to) !== '' && (pd(c.to) === r.effective || pd(c.to) === r.decided)), cell = D.stRuleCell(st, rk);
      const v = i < 0 ? null : i + 1 < ch.length ? ch[i + 1].v : cell.status === 'doc' ? cell.v : null; if (v === null || v === undefined) noVal.push(r.key); else o.v = v; }
  } else { must(['appointed_senator', 'senate_appointment', 'announced_departure'].includes(r.kind), w + ': ismeretlen fajta'); o.p = person(r.item, '', w); const t = seatOf(r.key, day), gi = D.fedRowByKey(o.p); must(r.kind === 'senate_appointment' ? !t : t?.row === gi, w + ': a hely betöltője'); if (o.o) must(o.o <= r.start, w + ': eskü a kezdőnap után'); }
  for (const x of ['a', 'o']) if (o[x]) must(FULL.test(o[x]) && o[x] <= r.start, w + ': nap a kezdőnap után');
  if (r.decided) o.dec = r.decided; if (eff) o.eff = eff; else if (r.kind !== 'contested_election') { f.push('effective_u'); if (r.effective) unkEff.push(`${r.start.slice(0, 4)} ${r.key}`); }
  must(new Set(f).size === f.length, w + ': ismételt jelző'); o.g = r.grade; o.s = fsrc(from); if (f.length) o.f = f.join(';'); pend.push(o);
}
must(noVal.join() === 'LA:prim.type.house', 'csak a louisianai képviselőházi előválasztás értéke ismeretlen, most: ' + noVal.join());

// a használt szövetségi források sorai: a hivatalosak és a gondozott gyűjtemény teljes sorok, a Wikipédia-lapok tömör lista (rövid név, cím, változat)
const FT = { 'census-2000-t1': [CENSUS, 'Census 2000 apportionment, table 1 (released 2000-12-28)'], 'census-2020-t1': [CENSUS, '2020 Census apportionment, table 1'], 'census-c2kbr01-07': [CENSUS, 'Congressional Apportionment, Census 2000 Brief C2KBR/01-7'], 'congress-legislators': ['unitedstates/congress-legislators', 'Members, terms and leadership roles of the U.S. Congress'],
  'sen-appointed': ['U.S. Senate', 'Appointed Senators (1913–present)'], 'sen-leaders': ['U.S. Senate', 'Majority and Minority Leaders'], 'sen-ppt': ['U.S. Senate', 'Presidents Pro Tempore'], 'sen-votes-117': ['U.S. Senate', 'Roll call votes, 117th Congress, 1st session'], 'sen-whips': ['U.S. Senate', 'Party Whips'] };
const alias = [];
for (const id of [...usedF].sort()) { const s = FSRC.get(id); let m;
  if ((m = /^https:\/\/en\.wikipedia\.org\/w\/index\.php\?title=([^&]+)&oldid=(\d+)$/.exec(s.url))) alias.push([id, decodeURIComponent(m[1]).replaceAll('_', ' '), +m[2]]);
  else if ((m = /^https:\/\/en\.wikipedia\.org\/wiki\/([^?]+)$/.exec(s.url))) alias.push([id, decodeURIComponent(m[1]).replaceAll('_', ' '), 0]);
  else if (id.startsWith('ws-')) ws.push([id, []]);
  else { let t = FT[id]; if ((m = /^clerk-(\d+)$/.exec(id))) t = ['Clerk of the U.S. House of Representatives', `Roll call 2 of the ${m[1]}th Congress (election of the Speaker)`]; if ((m = /^sen-cab-(\d+)$/.exec(id))) t = ['U.S. Senate', `Cabinet nominations of the administration that began in ${m[1]}`]; must(t && /^https:/.test(s.url), 'nincs leírás: ' + id); push(id, t[0], t[1], s.url, s.grade === 'o' ? PD : s.licence, s.grade === 'o' ? 'official' : 'academic'); } }
must(alias.every((a) => !/[|]/.test(a[1])) && new Set([...src.map((s) => s.id), ...alias.map((a) => a[0]), ...ws.map((a) => a[0])]).size === src.length + alias.length + ws.length, 'a forrásazonosítók egyediek');

// ---------------------------------------------------------------------------------------------------- 9. népesség
const cols = D.countyCols(), GE = cols.geoid ?? D.unitGeoids('cty'), cIdx = new Map([...GE].map((g, i) => [g, i])), NC = GE.length; must(NC === 3235, 'a megyék száma 3235');
const usedP = new Set(), src1 = (s, g, w) => { must((s === '') === (g === 'u'), w + ': forrás és minősítés'); for (const x of s.split('+').filter(Boolean)) { must(PSRC.has(x), w + ': ismeretlen forrás'); usedP.add(x); } };
const num = (v, w) => { must(/^\d+$/.test(v), w + ': nem szám'); return +v; };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// tagállamok: becslés 2000–2026 (hiány: −1), népszámlálás 2000, 2010, 2020
const SY = range(2000, 2026), CY = [2000, 2010, 2020], est = new Array(NST * SY.length).fill(-1), cen = new Array(NST * 3).fill(-1); let nS = 0;
for (const r of P('state.csv')) { const y = +r.year, st = +r.st, w = `tagállam ${r.usps} ${y}`; must(D.stInfo(st).usps === r.usps, w); src1(r.source, r.grade, w); nS++; if (r.grade === 'u') { must(r.pop === '' && r.kind === 'estimate', w); continue; } must(r.grade === 'o', w);
  if (r.kind === 'estimate') { must(est[st * SY.length + y - 2000] < 0, w); est[st * SY.length + y - 2000] = num(r.pop, w); } else { must(r.kind === 'census', w); cen[st * 3 + CY.indexOf(y)] = num(r.pop, w); } }
must(nS === 1668 && cen.every((v) => v > 0) && est.filter((v) => v < 0).length === 4 * 27, 'tagállami népesség: a négy szigetterületnek nincs évközi becslése, más hiány nincs');
for (const y of D.stateEstimateYears()) D.stateEstimate(y).forEach((v, st) => { const e = est[st * SY.length + y - 2000]; must(Number.isNaN(v) ? e < 0 : e === v, `tagállami becslés eltér a csomagtól: ${y} ${st}`); });
D.pop2020('st').forEach((v, st) => must(cen[st * 3 + 2] === v, 'a 2020-as népszámlálás eltér a csomagtól: ' + st));
for (const [i, y] of CY.entries()) { const a = D.apportionmentPop(y); for (let st = 0; st < 51; st++) { const v = a?.[st]; if (v > 0 && D.stInfo(st).usps !== 'DC') { const dif = v - cen[st * 3 + i]; must(dif >= 0 && dif < 130000, `a mandátumelosztás népessége (${y}, ${D.stInfo(st).usps}) és a lakónépesség eltérése ${dif}`); } } }
// megyék: az előkészített 11 év mindegyike átmegy az ellenőrzéseken, a fájlba a KEEP_Y évei kerülnek (a kezdőnap utáni nyári becslésekre a kezdőállapotnak nincs szüksége, a 2025-ös sor a units.json-ban áll);
// a minősítés és a jelző csak a kivételeknél áll
const KEEP_Y = [2000, 2008, 2010, 2016, 2020, 2024];
const cy = [], pop = new Map(), ex = new Map(); let nC = 0;
for (const r of P('county.csv')) { const y = +r.year, i = cIdx.get(r.geoid), w = `megye ${r.geoid} ${y}`; must(i !== undefined, w + ': ismeretlen megye'); if (!pop.has(y)) { cy.push(y); pop.set(y, new Array(NC).fill(-2)); } const a = pop.get(y); must(a[i] === -2, w + ': ismételt sor'); src1(r.source, r.grade, w); nC++;
  must({ '': 'o', recode: 'o', census: 'o', sum: 'd', alloc: 'd', none: 'u' }[r.flag] === r.grade, w + ': jelző és minősítés'); a[i] = r.flag === 'none' ? (must(r.pop === '', w), -1) : num(r.pop, w);
  if (r.flag) { const k = r.flag + '|' + i; if (!ex.has(k)) ex.set(k, []); ex.get(k).push(cy.indexOf(y)); } }
must(nC === 35585 && cy.join() === '2000,2001,2008,2009,2010,2016,2017,2020,2021,2024,2025' && STARTS.every((s) => KEEP_Y.includes(s[3])), 'a megyei évek');
D.countyPop2025().forEach((v, i) => must(Number.isNaN(v) ? pop.get(2025)[i] === -1 : pop.get(2025)[i] === v, 'megyei népesség 2025: ' + GE[i]));
for (const y of cy.filter((v) => v < 2020)) for (let st = 0; st < NST; st++) { const l = D.ctyOfSt(st), s = l.reduce((a, i) => a + pop.get(y)[i], 0), e = est[st * SY.length + y - 2000]; if (e > 0) must(s === e, `a megyék összege nem a tagállami becslés: ${y} ${D.stInfo(st).usps}`); }
const exT = new Map(); for (const [k, all] of ex) { const ys = all.map((j) => KEEP_Y.indexOf(cy[j])).filter((j) => j >= 0), [f, i] = k.split('|'), g = f + '|' + ys.join(','); if (!exT.has(g)) exT.set(g, []); exT.get(g).push(+i); }
const exc = [...exT].map(([g, l]) => { const [f, ys] = g.split('|'); return [f, ys.split(',').map(Number), l.sort((a, b) => a - b)]; });
// a hiányzó cella különbsége 0 (a „none” jelző mondja ki a hiányt), így nem ront a tömörségen
const run = new Array(NC).fill(0), cd = KEEP_Y.map((y) => pop.get(y).map((v, i) => { if (v < 0) return 0; const q = v - run[i]; run[i] = v; return q; })).map((a) => encInts(a));
// szavazókorúak: 2000–2025, 50 tagállam + DC + Puerto Rico; a nevező ugyanannak a fájlnak a teljes népessége
const VY = range(2000, 2025), V = P('voting_age.csv'), vst = [...new Set(V.map((r) => +r.st))].sort((a, b) => a - b), v18 = new Array(vst.length * VY.length).fill(-1), vt = v18.slice(), c18 = new Array(vst.length).fill(-1), ct = c18.slice(); must(V.length === 1404 && vst.length === 52, 'szavazókorúak: 52 egység');
for (const r of V) { const st = +r.st, i = vst.indexOf(st), y = +r.year, w = `18+ ${r.usps} ${y}`, a = num(r.pop18, w), b = num(r.pop_same_file, w); must(D.stInfo(st).usps === r.usps && a < b && a > b * 0.6, w); src1(r.source, r.grade, w);
  if (r.kind === 'census') { must(y === 2020 && r.grade === 'o' && b === cen[st * 3 + 2], w); c18[i] = a; ct[i] = b; } else { must(r.kind === 'estimate' && r.grade === 'd', w); const e = est[st * SY.length + y - 2000]; if (y < 2020) must(b === e, w + ': a fájl összege nem a tagállami becslés'); v18[i * VY.length + y - 2000] = a; vt[i * VY.length + y - 2000] = b - e; } }
must(![...v18, ...c18, ...ct].includes(-1), 'szavazókorúak: hiányzó sor');
const PT = { ag00: 'State intercensal estimates 2000–2010 by single year of age', ag20: 'State intercensal estimates 2010–2020 by age, sex, race', ag25: 'State estimates, Vintage 2025, by age, sex, race', agpr00: 'Puerto Rico intercensal estimates 2000–2010 by single year of age', agpr20: 'Puerto Rico intercensal estimates 2010–2020 by single year of age', agpr25: 'Puerto Rico municipio estimates, Vintage 2025, by age',
  co00int: 'County intercensal estimates 2000–2010 (totals; 2010 census counts)', co09: 'County estimates, Vintage 2009 (2000 census counts)', co25: 'County estimates, Vintage 2025', ctx: 'Connecticut county to county-subdivision crosswalk (2022)', nst20int: 'State intercensal estimates 2010–2020', nst26: 'State estimates, Vintage 2026',
  ia00as: '2000 census of American Samoa', ia00gu: '2000 census of Guam', ia00mp: '2000 census of the Northern Mariana Islands', ia00vi: '2000 census of the U.S. Virgin Islands', ia20as: '2020 census of American Samoa (2010 and 2020 counts)', ia20gu: '2020 census of Guam (2010 and 2020 counts)', ia20mp: '2020 census of the Northern Mariana Islands (2010 and 2020 counts)', ia20vi: '2020 census of the U.S. Virgin Islands (2010 and 2020 counts)',
  pl00ak: 'Census 2000 P.L. 94-171 redistricting file, Alaska', pl00pr: 'Census 2000 P.L. 94-171 redistricting file, Puerto Rico', pl10ak: '2010 Census P.L. 94-171 redistricting file, Alaska', pl20st: '2020 Census P.L. 94-171 redistricting files (state totals and 18+)', prm00int: 'Puerto Rico municipio intercensal estimates 2000–2010', prm20int: 'Puerto Rico municipio intercensal estimates 2010–2020', prm25: 'Puerto Rico municipio estimates, Vintage 2025', sub00int: 'Subcounty intercensal estimates 2000–2010', sub20int: 'Subcounty intercensal estimates 2010–2020' };
for (const id of [...usedP].sort()) { must(PT[id] && PSRC.get(id).grade === 'o', 'népességi forrás: ' + id); push(id, CENSUS, PT[id], PSRC.get(id).url, PD, 'official'); }

// ---------------------------------------------------------------------------------------------------- 10. kimenet
// a két tömör gyűjtő forrás a fejlécben egy-egy sor; a tételes lista a `src` táblában, olvasásuk: histSource(azonosító)
src.push({ id: 'wikipedia', pub: 'Wikipedia', title: `English Wikipedia, ${revs.length + alias.length} page revisions (list: src.wp, src.al)`, url: 'https://en.wikipedia.org/w/index.php?oldid=', got, lic: 'CC BY-SA 4.0; facts only', kind: 'tertiary' });
src.push({ id: 'websearch', pub: 'Web search summaries', title: `Notes of ${ws.length} web searches (addresses: src.ws; the pages themselves were not opened)`, url: '', got, lic: 'facts only', kind: 'tertiary' });
const dict = (a) => { const k = [...new Set(a)].sort(); return { k, v: encInts(a.map((x) => k.indexOf(x))) }; }, ii = (f) => encInts(leg.map(f)), ls = (f) => encStrs(leg.map(f)), ids = (l) => l.map((s) => idxL.get(s)).join(',');
const tab = (rows, names) => Object.fromEntries(names.map((n, j) => [n, n === 'd' ? encInts(rows.map((r) => r[0])) : encStrs(rows.map((r) => r[j]))]));
const out = {
  meta: {
    v: 1, asOf: '2026-12-30', sources: src,
    status: { start: 'doc', 'leg.seats': 'doc', 'leg.by': 'mixed', 'leg.vac': 'mixed', 'leg.ctl': 'mixed', 'leg.as': 'doc', lead: 'doc', cab: 'doc', pend: 'doc', seat: 'doc', 'pop.st': 'doc', 'pop.cen': 'doc', 'pop.cty': 'mixed', 'pop.v18': 'mixed', 'pop.vt': 'doc' },
    src: { start: ['census-c2kbr01-07'], leg: [...Object.keys(LM), 'wikipedia', 'websearch'], lead: [...src.filter((s) => /^(clerk-|sen-(leaders|ppt|whips)|congress-leg)/.test(s.id)).map((s) => s.id), 'wikipedia'], cab: [...src.filter((s) => /^sen-(cab|votes)/.test(s.id)).map((s) => s.id), 'wikipedia'],
      pend: ['census-2000-t1', 'census-2020-t1', 'census-c2kbr01-07', 'sen-appointed', 'wikipedia', 'websearch'], seat: ['congress-legislators', 'sen-appointed', 'wikipedia'],
      'pop.st': ['co00int', 'prm00int', 'nst20int', 'nst26'], 'pop.cen': ['co09', 'co00int', 'pl00pr', 'pl20st', 'prm00int', ...src.filter((s) => /^ia/.test(s.id)).map((s) => s.id)], 'pop.cty': ['co00int', 'sub00int', 'sub20int', 'co25', 'prm00int', 'prm20int', 'prm25', 'ctx', 'pl00ak', 'pl10ak', ...src.filter((s) => /^ia/.test(s.id)).map((s) => s.id)], 'pop.v18': ['ag00', 'ag20', 'ag25', 'agpr00', 'agpr20', 'agpr25', 'pl20st'], 'pop.vt': ['ag00', 'ag20', 'ag25', 'agpr00', 'agpr20', 'agpr25', 'pl20st'] },
    notes: ['Minden sor a kezdőnapon dokumentált állapotot írja le: posztok és mandátumok kezdőnap utáni vége, megvalósult későbbi napok és eldöntetlen ügyek kimenetele nincs a fájlban. Egyetlen kivétel: a 2021-es kezdőnap „pend” sorai közt a 2020-as népszámlálás szerinti mandátumelosztás, amelyet a kezdőnap után, 2021-04-26-án tettek közzé (published_after_start jelző; a döntés napja későbbi a kezdőnapnál).',
      'leg: a tagállami kamarák összetétele; O = a csomag pártkódjai közt nem szereplő címke (lab: az eredeti címkék); vac −1 = nem dokumentált (pártonkívüli kamara).',
      'lead, cab, pend, seat: a személy a szövetségi személytár állandó kulcsával szerepel; üres kulcs = a betöltő dokumentált, de nem személye a csomagnak; megbízott vezetőt a fájl nem nevez meg.',
      'pop: a népességbecslések az adott napra vonatkoznak, de a 2000–2019-es sorozatokat az évtized lezárása után adták ki; 2020-tól a tagállami sor a 2026-os, a megyei a 2025-ös kiadás, ezért a megyék összege kissé eltér.'],
  },
  start: STARTS.map((s, i) => [DAY[i], ...s.slice(1)]),
  src: { n: nPlain, wp: { r: encInts(revs, { delta: true }), t: encStrs(revs.map((n) => LSRC.get('wp-' + n).title)) }, al: alias, ws, lx: [...idxL.keys()].slice(0, nPlain) },
  leg: { n: leg.length, d: ii((r) => r.d), st: ii((r) => r.st), ch: leg.map((r) => r.ch).join(''), seats: ii((r) => r.seats), D: ii((r) => r.D), R: ii((r) => r.R), x: ls((r) => r.x), lab: ls((r) => r.lab), vac: ii((r) => r.vac), ctl: dict(leg.map((r) => r.ctl)), nt: dict(leg.map((r) => r.nt)), as: dict(leg.map((r) => r.as)), g: leg.map((r) => r.g).join(''), s: ls((r) => ids(r.src)), c: ls((r) => ids(r.conf)), f: dict(leg.map((r) => r.f)) },
  lead: tab(leaders, ['d', 'key', 'p', 'q', 'from', 'g', 'gs', 's', 'ss', 'f']), cab: tab(cab, ['d', 'post', 'st', 'p', 'from', 'conf', 'g', 'gs', 's', 'f']), pend, seat: tab(seats, ['d', 'key', 'k', 'p', 'from', 'g', 's', 'f']),
  pop: { sy: [2000, 2026], st: encInts(est, { delta: true }), cy: CY, cen: encInts(cen, { delta: true }), vy: [2000, 2025], vst: encInts(vst, { delta: true }), v18: encInts(v18, { delta: true }), vt: encInts(vt, { delta: true }), c18: encInts(c18), y: KEEP_Y, cty: cd, ex: exc },
};
// utolsó átnézés: a megtartott szabad szövegek közt nem maradhat elhagyott jelző
const txt = JSON.stringify({ ...out, meta: 0, src: 0 }); for (const bad of ['realised', 'first_election_in_pack', 'page_lists', 'pack_change', 'later_rule', 'first_holder', 'before_2009', 'conflict_to']) must(!txt.includes(bad), 'elhagyandó jelző a kimenetben: ' + bad);
const bytes = write('history.json', out, MAX);
for (const k of ['src', 'leg', 'lead', 'cab', 'pend', 'seat', 'pop', 'meta']) console.log(`  ${k}: ${Buffer.byteLength(JSON.stringify(out[k]))}`);
console.log(`kamarák: ${leg.length} sor; a szabálytábla mai mérete más: ${sizeDiff.join('; ') || 'sehol'}; területek: ${terrDiff.join('; ') || 'nincs eltérés'}`);
console.log('kormányzók a nyolc eltérő sorban: ' + gov.join(', ')); console.log('további betöltők: ' + other.join('; '));
console.log(`nem személye a csomagnak (${unresolved.length}): ${unresolved.join('; ') || '–'}`); if (doubled.length) console.log('FIGYELEM, kettőzött személy a szövetségi személytárban: ' + doubled.join('; ')); console.log(`elhagyott hatálynapok (${unkEff.length}): ${unkEff.join('; ')}`); console.log('szabályértékek: ' + pend.filter((o) => o.k === 'state_rule').map((o) => `${o.key}=${o.v ?? '?'}`).join(' '));
console.log(`ellenőrzések rendben; history.json ${bytes} bájt (keret ${MAX})`);
