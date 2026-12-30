// Választási történet: data/usa/elections.json építője (gazda: hist).
// Futtatás az alkalmazás könyvtárából:  node tools/data/us/build-elections.mjs
// Bemenet: a stage/election-results, stage/executive-courts-ec, stage/census-people könyvtár és a research/ 2026-os táblái.
// A kimenet bájtra megismételhető; minden kemény ellenőrzés `must`, hibás fájl nem íródik ki.
// A forrásokban talált hibák kezelése a README-elections.md „Adathibák” részében van felsorolva.
import fs from 'node:fs';
import path from 'node:path';
import { STAGE, RAW, encInts, encStrs, csv, spine, write, must, RESEARCH as RS } from './codec.mjs';

const ER = path.join(STAGE, 'election-results'), EC = path.join(STAGE, 'executive-courts-ec'), CP = path.join(STAGE, 'census-people');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const num = (x) => (x === '' || x == null ? 0 : +x);
const sum = (a) => a.reduce((s, x) => s + x, 0);
const range = (a, b, step = 1) => { const o = []; for (let x = a; x <= b; x += step) o.push(x); return o; };
const report = [], notes = [], say = (s) => report.push(s);

const SP = spine(), ST = SP.st, N51 = 51;
must(ST.length === 56 && ST[8].usps === 'DC' && ST[50].usps === 'WY' && ST[51].usps === 'AS', 'a tagállami gerinc sorrendje megváltozott');
const IX = new Map(ST.map((s, i) => [s.usps, i])), IXN = new Map(ST.map((s, i) => [s.name, i]));
const si = (usps) => { const i = IX.get(usps); must(i !== undefined, 'ismeretlen tagállamkód: ' + usps); return i; };
const sn = (name) => { const i = IXN.get(name); must(i !== undefined, 'ismeretlen tagállamnév: ' + name); return i; };

// ---------------------------------------------------------------- 1. Elektori kollégium 1789–2024 (NARA)
const ecFull = J(path.join(EC, 'ec_results_nara_full.json')), ecMeta = new Map(J(path.join(EC, 'ec_elections.json')).elections.map((e) => [e.year, e]));
const cleanName = (n) => n.replace(/\*+$/, '').trim().replace(/^Othes$/, 'Others');
// a NARA-táblák „Others”, „Other”, „Other #2” oszlopa nem személy: egyetlen „*” jelöltbe olvad
const candName = (raw) => (/^Others?( #\d+)?$/.test(cleanName(raw)) ? '*' : cleanName(raw));
const PARTY = { F: 'F', Federalist: 'F', Independent: 'I', 'Democratic-Republican': 'DR', 'D-R': 'DR', 'Independent D-R': 'IDR', 'Federalist/Independent D-R': 'F/IDR',
  'National Republican': 'NR', Whig: 'W', D: 'D', R: 'R', 'D-P': 'D/P', P: 'P' };
const bare = (n) => cleanName(n).replace(/,? (Jr\.|Sr\.|II|III)$/, '');
function findCand(names, target) {
  const t = bare(target), b = names.map(bare), i = b.indexOf(t); if (i >= 0) return i;
  const last = t.split(' ').pop(), hit = b.map((n, k) => (n.split(' ').pop() === last ? k : -1)).filter((k) => k >= 0);
  return hit.length === 1 ? hit[0] : -1;
}
const ec = { y: [], n: [], maj: [], cast: [], sys: '', by: '', win: [], cn: [], vn: [], sn: [] };
const cNames = [], cParty = [], cEv = [], vNames = [], vEv = [], sS = [], sA = [], sK = [], sC = [], sV = [], sVK = [], sVC = [], sVV = [], ecFix = [];
const ecYear = new Map(); // ellenőrzésekhez: év → { names, party, evs, st: Map(usps → { ev, m }) }
const ecWarn = [];
for (const E of ecFull) {
  const M = ecMeta.get(E.year); must(M, 'nincs összesítő az elektori évhez: ' + E.year);
  const dbl = E.states.some((s) => s.votes && s.votes.PVP), office = dbl ? 'PVP' : 'P';
  must(dbl === /pre-12th/.test(M.ballot_system), 'szavazási rend: ' + E.year);
  const names = [], evs = [], idx = new Map();
  const add = (raw, v) => { const n = candName(raw); let i = idx.get(n); if (i === undefined) { i = names.length; names.push(n); evs.push(0); idx.set(n, i); } evs[i] += v; return i; };
  for (const c of E.candidates) if (c.office === office) add(c.name, num(c.total));
  // alelnökjelöltek (1804-től külön szavazás)
  const vNm = [], vTot = [], vIdx = new Map();
  for (const c of E.candidates) if (c.office === 'VP') { const n = candName(c.name); let i = vIdx.get(n); if (i === undefined) { i = vNm.length; vNm.push(n); vTot.push(0); vIdx.set(n, i); } vTot[i] += num(c.total); }
  const stSum = names.map(() => 0), vSum = vNm.map(() => 0), st = new Map(); let sumEv = 0;
  const rows = E.states.slice().sort((a, b) => si(a.state) - si(b.state));
  for (const s of rows) {
    must(!st.has(s.state), 'kétszer szereplő állam: ' + E.year + ' ' + s.state);
    const m = new Map();
    for (const [raw, v] of Object.entries((s.votes && s.votes[office]) || {})) { if (!v) continue; const i = idx.get(candName(raw)); must(i !== undefined, `ismeretlen jelölt: ${E.year} ${raw}`); m.set(i, (m.get(i) ?? 0) + v); }
    const ent = [...m.entries()].sort((a, b) => a[0] - b[0]);
    sS.push(si(s.state)); sA.push(s.ev); sK.push(ent.length); for (const [i, v] of ent) { sC.push(i); sV.push(v); stSum[i] += v; }
    must(sum(ent.map((e) => e[1])) <= (dbl ? 2 : 1) * s.ev, `több szavazat, mint elektor: ${E.year} ${s.state}`);
    const vm = new Map();
    for (const [raw, v] of Object.entries((s.votes && s.votes.VP) || {})) { if (!v) continue; const i = vIdx.get(candName(raw)); must(i !== undefined, `ismeretlen alelnökjelölt: ${E.year} ${raw}`); vm.set(i, (vm.get(i) ?? 0) + v); }
    const vent = [...vm.entries()].sort((a, b) => a[0] - b[0]); sVK.push(vent.length); for (const [i, v] of vent) { sVC.push(i); sVV.push(v); vSum[i] += v; }
    must(sum(vent.map((e) => e[1])) <= s.ev, `több alelnöki szavazat, mint elektor: ${E.year} ${s.state}`);
    sumEv += s.ev; st.set(s.state, { ev: s.ev, m }); if (s.corrected) ecFix.push(E.year, si(s.state));
  }
  must(sumEv === M.electors_total, `elektorok összege ${E.year}: ${sumEv} ≠ ${M.electors_total}`);
  names.forEach((n, i) => must(stSum[i] === evs[i], `jelölt összege ${E.year} ${n}: ${stSum[i]} ≠ ${evs[i]}`));
  const party = names.map(() => '');
  for (const [nm, p] of [[M.nara_president, M.nara_president_party], [M.nara_main_opponent, M.nara_main_opponent_party]]) {
    if (!nm || !p || p === 'None') continue; const i = findCand(names, nm);
    if (i < 0) { ecWarn.push(`${E.year} ${nm}`); continue; } must(p in PARTY, 'ismeretlen NARA-pártjelölés: ' + p); party[i] = PARTY[p];
  }
  const w = findCand(names, M.elected_president); must(w >= 0, 'a megválasztott elnök nincs a jelöltek között: ' + E.year);
  const by = /House/.test(M.decided_by) ? 'H' : /Commission/.test(M.decided_by) ? 'C' : 'E';
  ec.y.push(E.year); ec.n.push(M.electors_total); ec.maj.push(M.majority); ec.cast.push(sum(evs)); ec.sys += dbl ? '2' : '1'; ec.by += by; ec.win.push(w);
  ec.cn.push(names.length); ec.sn.push(rows.length); cNames.push(...names); cParty.push(...party); cEv.push(...evs);
  vNm.forEach((n, i) => must(vSum[i] === vTot[i], `alelnökjelölt összege ${E.year} ${n}: ${vSum[i]} ≠ ${vTot[i]}`)); must(dbl === (vNm.length === 0), 'alelnökjelöltek: ' + E.year);
  ec.vn.push(vNm.length); vNames.push(...vNm); vEv.push(...vTot);
  // 1832-ben a NARA a leadott 286 szavazat többségét (144) adja meg, nem a 288 kinevezett elektorét
  must(sum(evs) <= (dbl ? 2 : 1) * M.electors_total && (M.majority === Math.floor(M.electors_total / 2) + 1 || (E.year === 1832 && M.majority === Math.floor(M.nara_total / 2) + 1)), 'elektori összesítő: ' + E.year);
  ecYear.set(E.year, { names, party, evs, st });
}
must(ec.y.length === 60 && ec.y[0] === 1789 && ec.y[59] === 2024 && sS.length === 2356, 'elektori évek vagy sorok száma');
must(ec.y.every((y, i) => y < 1964 || ec.n[i] === 538), 'az elektori kollégium 1964 óta 538 fős');
must([...ec.by].map((c, i) => (c === 'E' ? '' : c + ec.y[i])).filter(Boolean).join() === 'H1800,H1824,C1876', 'a nem a kollégiumban eldőlt választások');
const evOf = (y, re) => { const e = ecYear.get(y); return sum(e.names.map((n, i) => (re.test(n) ? e.evs[i] : 0))); };
must(evOf(2024, /Trump/) === 312 && evOf(2024, /Harris/) === 226, 'elektori eredmény 2024');
must(evOf(2020, /Biden/) === 306 && evOf(2020, /Trump/) === 232, 'elektori eredmény 2020');
must(evOf(2016, /Trump/) === 304 && evOf(2016, /Clinton/) === 227 && evOf(2016, /^\*$/) === 7, 'elektori eredmény 2016');
const AK = { 'split vice-presidential vote': 'vs', 'split presidential vote': 'ps', 'no votes counted': 'nc', 'votes cast != electors': 'ne', 'contested votes (shown in parentheses by NARA)': 'ct' };
const anom = csv(path.join(EC, 'ec_anomalies_from_nara.csv')).map((r) => { must(r.kind in AK, 'ismeretlen eltéréstípus: ' + r.kind); return [+r.year, si(r.state), AK[r.kind]]; })
  .sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));
say(`elektori kollégium: 60 választás, ${sS.length} állami sor, ${sV.length} elnöki és ${sVV.length} alelnöki szavazattétel, ${cNames.length} elnökjelölt-sor, ${anom.length} eltérés; párt nélküli fő ellenfél: ${ecWarn.join('; ') || '–'}`);

// elektorok népszámlálási (helykiosztási) időszakonként: az időszak utolsó választásának létszámai
const eb = J(path.join(EC, 'electors_by_state.json')).by_apportionment_census, eaC = Object.keys(eb).map(Number).sort((a, b) => a - b);
const ea = { c: eaC, el: [], tot: [] }, eaFlat = [];
for (const c of eaC) {
  const v = eb[c], row = new Array(N51).fill(0), last = v.elections[v.elections.length - 1];
  for (const [u, n] of Object.entries(v.electors)) row[si(u)] = n ?? 0;
  for (const [u, vv] of Object.entries(v.varies_within_period ?? {})) row[si(u)] = vv[last] ?? 0; // az időszakon belül változó államoknál az utolsó választás értéke
  must(sum(row) === v.total_last_election, 'elektorok összege időszakonként: ' + c);
  for (const [u, s] of ecYear.get(last).st) must(row[si(u)] === s.ev || s.ev === 0, `elektorszám ${c}/${last} ${u}`);
  ea.el.push(v.elections[0], last); ea.tot.push(v.total_last_election); eaFlat.push(...row);
}

// ---------------------------------------------------------------- 2. Helykiosztás
const seatRows = csv(path.join(CP, 'apportionment_seats_1789_2010.csv')), yk = Object.keys(seatRows[0]).find((k) => k.startsWith('apportionment_year'));
const appC = [...new Set(seatRows.map((r) => +r[yk]))].sort((a, b) => a - b); appC.push(2020);
const seats = new Map(appC.map((c) => [c, new Array(N51).fill(0)])), usTot = new Map();
for (const r of seatRows) { if (r.name === 'United States') { usTot.set(+r[yk], num(r.seats)); continue; } const i = sn(r.name); must(i < N51, 'terület a helykiosztásban'); seats.get(+r[yk])[i] = num(r.seats); }
const pop20 = new Array(N51).fill(0); let usPop20 = 0;
for (const r of csv(path.join(CP, 'apportionment_2020.csv'))) { if (/Total/.test(r.name)) { usPop20 = +r.apportionment_pop_2020; continue; } const i = sn(r.name); seats.get(2020)[i] = +r.seats_2020; pop20[i] = +r.apportionment_pop_2020; }
// a Ház létszáma a kiosztás idején, az évtized közben felvett államok helyeivel együtt (1950: 437 Alaszka és Hawaii miatt, 1959–62)
const HOUSE_SIZE = { 1789: 65, 1790: 106, 1800: 142, 1810: 186, 1820: 213, 1830: 242, 1840: 232, 1850: 237, 1860: 243, 1870: 293, 1880: 332, 1890: 357, 1900: 391, 1950: 437 };
for (const c of appC) { const s = sum(seats.get(c)); must(s === (HOUSE_SIZE[c] ?? 435), `helyek összege ${c}: ${s}`); must(c === 2020 || usTot.get(c) === s, 'országos sor: ' + c); must(seats.get(c)[8] === 0, 'DC-nek nincs helye'); }
must(seats.get(1920).every((v, i) => v === seats.get(1910)[i]), '1920-ban nem volt új kiosztás');
const popC = range(1910, 2020, 10), pops = new Map(popC.map((c) => [c, new Array(N51).fill(0)])), popSeatGaps = [];
for (const r of csv(path.join(CP, 'apportionment_pop_seats_1910_2020.csv'))) {
  if (!IXN.has(r.name)) { must(/United States|Total/.test(r.name), 'ismeretlen sor a népességtáblában: ' + r.name); continue; }
  const i = sn(r.name), c = +r.census_year; pops.get(c)[i] = num(r.apportionment_pop);
  if (r.seats === '') { if (seats.get(c)[i]) popSeatGaps.push(c + ST[i].usps); } else must(+r.seats === seats.get(c)[i], `helyek a két táblában ${c} ${r.name}`);
}
must(popSeatGaps.sort().join() === '1910AZ,1910NM,1950AK,1950HI', 'a felvétel utáni négy cella: ' + popSeatGaps.join());
must(pops.get(2020).every((v, i) => v === pop20[i]) && sum(pop20) === usPop20 && usPop20 === 331108434, '2020-as kiosztási népesség');

/** Huntington–Hill (egyenlő arányok módszere): `a` elsőbbsége nagyobb-e `b`-énél; döntetlen-közelben egész számokkal, pontosan. */
function before(pa, na, pb, nb) {
  const va = pa / Math.sqrt(na * (na + 1)), vb = pb / Math.sqrt(nb * (nb + 1));
  if (Math.abs(va - vb) > 1e-9 * Math.max(va, vb)) return va > vb;
  return BigInt(pa) * BigInt(pa) * BigInt(nb) * BigInt(nb + 1) > BigInt(pb) * BigInt(pb) * BigInt(na) * BigInt(na + 1);
}
function hh(pop, total) {
  const ids = []; pop.forEach((p, i) => { if (p > 0) ids.push(i); });
  const n = pop.map((p) => (p > 0 ? 1 : 0)), order = [];
  for (let k = ids.length; k < total; k++) { let b = -1; for (const i of ids) if (b < 0 || before(pop[i], n[i], pop[b], n[b])) b = i; n[b]++; order.push(b); }
  return { n, order };
}
const prio = csv(path.join(CP, 'apportionment_priority_values_2020.csv'));
must(prio.length === 395 && +prio[0].house_seat === 51 && +prio[394].house_seat === 445, 'a 2020-as elsőbbségi lista 51–445');
{ const { n, order } = hh(pop20, 445), cnt = new Array(N51).fill(1);
  prio.forEach((r, k) => { const i = sn(r.state); cnt[i]++; must(order[k] === i && +r.state_seat === cnt[i], `elsőbbségi sorrend, ${r.house_seat}. hely`);
    const v = pop20[i] / Math.sqrt(cnt[i] * (cnt[i] - 1)); must(Math.abs(v - +r.priority_value) < 1e-6 * v, 'elsőbbségi érték: ' + r.house_seat); });
  must(n.length === N51, 'hh');
  must(hh(pop20, 435).n.every((v, i) => v === seats.get(2020)[i]), 'a Huntington–Hill-számítás nem adja vissza a 2020-as hivatalos kiosztást'); }
const hhOk = popC.filter((c) => c !== 1920 && (() => { const p = pops.get(c), tot = sum(seats.get(c).map((s, i) => (p[i] > 0 ? s : 0))); return hh(p, tot).n.every((v, i) => p[i] === 0 || v === seats.get(c)[i]); })());
must(range(1940, 2020, 10).every((c) => hhOk.includes(c)), 'Huntington–Hill 1940–2020: ' + hhOk.join());
say(`helykiosztás: ${appC.length} oszlop (1789–2020), népesség ${popC.length} népszámlálásra; a Huntington–Hill-számítás a hivatalos kiosztást adja: ${hhOk.join(', ')}; 2020-as elsőbbségi sorrend 51–445 egyezik`);
const eaBad = []; eaC.forEach((c, k) => { for (let i = 0; i < N51; i++) { const e = eaFlat[k * N51 + i], s = seats.get(c)[i]; if (i === 8 ? e !== (c >= 1960 ? 3 : 0) : e !== (s ? s + 2 : 0)) eaBad.push(c + ST[i].usps); } });
must(!eaBad.some((x) => +x.slice(0, 4) >= 1910), 'elektor = képviselő + 2 (1910-től): ' + eaBad.join());
say(`elektorok időszakonként: ${eaC.length} időszak; „helyek + 2”-től eltérő cella 1910 előtt: ${eaBad.length} (${eaBad.join(' ')})`);

// ---------------------------------------------------------------- 3. Elnökválasztás államonként 1976–2024
const presY = range(1976, 2024, 4), pres = { d: [], r: [], t: [], o3: [], o3n: [] }, presNames = [''], presSrc = [];
const presRows = new Map(csv(path.join(ER, 'state_president_1976_2024.csv')).map((r) => [r.year + r.state, r]));
// névjavítások: kis- és nagybetű; 1988 NJ: a nyers fájl névmezője fordított sorrendű („Herberg G., Lewin”), a vezetéknév a nyers sorból való (lent ellenőrizve)
const NAMEFIX = { Macbride: 'MacBride', Larouche: 'LaRouche', 'Herberg G.': 'Lewin' }, JUNK = new Set(['Other', 'Scattered', 'Scattering', 'Candidates', 'Designated']);
const natPres = new Map(); let presJunk = 0;
// (g) adathiba-őr és javítás: az egyetemi kiadás (1976–2000) szakaszolt állami összege a nyers fájl `totalvotes` mezője, amely
//   – Nebraska 2000-es sorában elírt (967 019 a jelöltsorok 697 019-es összege helyett),
//   – New York (1992, 1996, 2000), Massachusetts (2000) és Nevada (2000) soraiban az üres és érvénytelen szavazólapokat is tartalmazza
//     („Blank Vote”, „Blank Vote/Scattering”, „Over Vote” sorok; ugyanez a címke Iowa és Wisconsin 1992-es szórványsorán is áll).
// Az összes szavazat ezért a nyers jelöltsorok összege e sorok nélkül; az eltérő állam–évek listája rögzített (a levont szavazatokat a `fx` lista őrzi).
const RAWP = path.join(RAW, 'election-results/medsl-github/constituency-returns_1976-2016-president.csv');
must(fs.existsSync(RAWP), 'hiányzik a nyers egyetemi elnökválasztási fájl: ' + RAWP);
const medslSum = new Map(), medslBlank = new Map(), medslTv = new Map(), presAdj = []; let lewin = 0;
for (const r of csv(RAWP)) {
  if (+r.year > 2000) continue; const k = r.year + r.state_po, v = /^\d+$/.test(r.candidatevotes) ? +r.candidatevotes : 0;
  if (k === '1988NJ' && r.candidate.trim() === 'Herberg G., Lewin') lewin = v;
  medslSum.set(k, (medslSum.get(k) ?? 0) + v); medslTv.set(k, +r.totalvotes);
  if (/^(Blank Vote|Blank Vote\/Scattering|Over Vote)$/i.test(r.candidate.trim())) medslBlank.set(k, (medslBlank.get(k) ?? 0) + v);
}
for (const y of presY) {
  const src = new Set(), nat = { d: 0, r: 0, t: 0 };
  for (let i = 0; i < N51; i++) {
    const r = presRows.get(y + ST[i].usps); must(r, `hiányzó elnökválasztási sor: ${y} ${ST[i].usps}`);
    const d = +r.dem, rp = +r.rep; let t = +r.total; must(d + rp + num(r.third) + num(r.other) === t && d > 0 && rp > 0, `elnökválasztási összeg: ${y} ${ST[i].usps}`);
    let nm = r.third_name.replace(/^Mc([a-z])/, (m, c) => 'Mc' + c.toUpperCase()); nm = NAMEFIX[nm] ?? nm;
    const ok = /^[A-Z][A-Za-z]+$/.test(nm) && !JUNK.has(nm) && num(r.third) > 0; if (!ok && r.third_name) presJunk++;
    if (r.source !== 'FEC') {
      const k = y + ST[i].usps, sumAll = medslSum.get(k), t2 = sumAll - (medslBlank.get(k) ?? 0);
      must(sumAll !== undefined && t === Math.max(medslTv.get(k), sumAll), `a szakaszolt összeg nem a nyers fájl összege: ${k}`);
      must(t2 <= t && t2 >= d + rp + (ok ? +r.third : 0), `javított elnökválasztási összeg: ${k}`);
      if (t2 !== t) presAdj.push([y, i, t - t2]); t = t2;
    }
    let k = 0; if (ok) { k = presNames.indexOf(nm); if (k < 0) { k = presNames.length; presNames.push(nm); } }
    pres.d.push(d); pres.r.push(rp); pres.t.push(t); pres.o3.push(ok ? +r.third : 0); pres.o3n.push(k);
    src.add(r.source); nat.d += d; nat.r += rp; nat.t += t;
    // a népszavazás állami győztese és az elektorok többsége ugyanahhoz a párthoz tartozik
    const e = ecYear.get(y), s = e.st.get(ST[i].usps), top = [...s.m.entries()].sort((a, b) => b[1] - a[1])[0][0];
    must(e.party[top] === (d > rp ? 'D' : 'R'), `népszavazat és elektorok: ${y} ${ST[i].usps}`);
  }
  must(src.size === 1, 'évenként egy forrás: ' + y); presSrc.push([...src][0] === 'FEC' ? 'fec' : 'medsl'); natPres.set(y, nat);
}
must(presRows.size === 663, 'elnökválasztási sorok száma');
must(lewin === 9953 && +presRows.get('1988NJ').third === 9953 && presRows.get('1988NJ').third_name === 'Herberg G.', '1988 NJ harmadik jelöltjének nyers sora');
must(presAdj.map(([y, i, v]) => `${y}${ST[i].usps}:${v}`).join() === '1992IA:741,1992NY:152951,1992WI:961,1996NY:123000,2000MA:31022,2000NE:270000,2000NV:456,2000NY:138216', 'az elnökválasztási összegek javításai: ' + presAdj.map(([y, i, v]) => `${y}${ST[i].usps}:${v}`).join());
// a javított országos összegek rögzítve (1976 változatlan)
must(natPres.get(1992).t === 104445127 && natPres.get(1996).t === 96266818 && natPres.get(2000).t === 105424288 && natPres.get(1976).t === 81601344, 'javított országos elnökválasztási összegek');
must(natPres.get(2024).d === 75017613 && natPres.get(2024).r === 77302580 && natPres.get(2020).d === 81283501 && natPres.get(2020).r === 74223975
  && natPres.get(2016).d === 65853514 && natPres.get(2016).r === 62984828, 'országos elnökválasztási összegek (FEC)');
say(`elnökválasztás: 13 év × 51 egység; ${presNames.length - 1} nevesített harmadik jelölt, ${presJunk} sorban a harmadik oszlop nem személy, ${pres.o3.filter((v) => v === 0).length - presJunk} sorban nincs harmadik sor; forrás évenként: ${presSrc.join(' ')}`);
say(`  az egyetemi kiadás összegeiből levont üres/érvénytelen szavazólapok és elírás: ${presAdj.map(([y, i, v]) => `${y} ${ST[i].usps} −${v}`).join(', ')}`);

// ---------------------------------------------------------------- 4. Képviselőház 1976–2024
const sitH = new Map(), sitS = new Map();
for (const m of csv(path.join(ER, 'sitting_members_on_election_day_1976_2024.csv'))) { const k = m.year + '|' + m.state, t = m.chamber === 'H' ? sitH : sitS; if (!t.has(k)) t.set(k, []); t.get(k).push(m); }
const pcls = (p) => (p.startsWith('Democrat') ? 'D' : p.startsWith('Republican') ? 'R' : 'O');
const race = (r, fb) => ({ y: +r.year, st: r.state, di: r.district, sp: r.special === '1', name: r.winner, w: r.winner_party, raw: r.winner_party_raw, d: num(r.dem_votes), r: num(r.rep_votes), o: num(r.other_votes),
  t: num(r.total_votes), pct: num(r.winner_pct), mar: num(r.margin_pct), nov: r.no_vote_reported === '1', run: r.decided_by_runoff === '1', maj: r.major_contested === '1',
  held: r.seat_held_by || (fb === true && r.inc_running === '1' ? r.inc_party : ''), flip0: r.flip, incRan: r.inc_running === '1', incWon: r.inc_won === '1', incName: r.inc_name ?? '', src: r.source, fix: '', add: false, exc: false });
const hReg = csv(path.join(ER, 'house_races_1976_2024.csv')).filter((r) => r.special === '0' && r.territory === '0').map((r) => race(r, false));
const YEARS = range(1976, 2024, 2);
// (a) adathiba-őr: az egyhangú, szavazatszám nélküli versenyek nem lehetnek „1/1” szavazattal kódolva
for (const r of hReg) { must(r.nov ? r.t === 0 : r.t > 1, `egyhangú verseny 1/1 kódolással: ${r.y} ${r.st}-${r.di}`); must(r.d + r.r + r.o === r.t, `szavazatösszeg: ${r.y} ${r.st}-${r.di}`); must('DRO'.includes(r.w) && r.w, 'pártkód'); }
// (c) az egyetemi forrás (MEDSL, 1976–2000) hibás pártcímkéi: a nyertes pártját a választás napján és a két évvel később hivatalban lévő képviselők névsora dönti el
const norm = (x) => x.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const p = d.slice(); d[0] = i; for (let j = 1; j <= b.length; j++) d[j] = Math.min(p[j] + 1, d[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)); }
  return d[b.length];
}
function findSit(tab, y, st, dist, winner) {
  const toks = winner.replace(/\(.*?\)|".*?"/g, '').split(/[\s,]+/).map(norm).filter(Boolean), wn = norm(winner);
  let out = (tab.get(y + '|' + st) ?? []).filter((m) => { const ln = norm(m.last); return ln && (wn.includes(ln) || (ln.length >= 5 && toks.some((t) => lev(ln, t) <= 1))); });
  if (out.length > 1) { const same = out.filter((m) => m.district === dist); if (same.length) out = same; }
  if (out.length > 1) { const fi = out.filter((m) => { const f = norm(m.first); return (f.slice(0, 1) && f.slice(0, 1) === wn.slice(0, 1)) || wn.includes(f.slice(0, 3)); }); if (fi.length) out = fi; }
  return out;
}
// a javított sor szavazatmegosztása: a nyertes szavazatai (a nyertes aránya × összes) a helyes párthoz, a két nagy párt maradéka a másikhoz
function resplit(r, to) {
  r.w = to; if (!r.t) return;
  const w0 = (r.pct * r.t) / 100; let w = Math.round(w0); for (const v of [r.d + r.r, r.d, r.r]) if (Math.abs(w0 - v) <= Math.max(2, r.t * 6e-5)) { w = v; break; }
  const T = Math.min(w, r.d + r.r), X = r.d + r.r - T; if (to === 'D') { r.d = T; r.r = X; } else { r.r = T; r.d = X; }
  r.maj = r.d > 0 && r.r > 0;
}
const hFix = [];
for (const r of hReg) {
  if (r.src !== 'MEDSL' || r.w === 'O') continue;
  const ev = [...findSit(sitH, r.y, r.st, r.di, r.name), ...findSit(sitH, r.y + 2, r.st, r.di, r.name)], cl = new Set(ev.map((m) => pcls(m.party))), opp = r.w === 'D' ? 'R' : 'D';
  if (ev.length && cl.size === 1 && cl.has(opp)) { hFix.push(`${r.y} ${r.st}-${r.di} ${r.w}>${opp}`); resplit(r, opp); r.fix = 'c'; }
}
must(hFix.length === 27, 'a MEDSL-pártcímkék javításainak száma: ' + hFix.length);
// (d) a FEC 2006-os táblájában az azonos napi időközi választás sorai a rendes választáséival összeolvadtak (TX-22, NJ-13): a rendes választás blokkja a FEC körzeti összegéig tart
const fecC = csv(path.join(ER, 'fec_congress_candidates_2002_2022.csv')), fecT = csv(path.join(ER, 'fec_congress_candidates_2002_2022_totals.csv'));
const fecTot = (y, st, raw) => { const t = fecT.filter((c) => +c.year === y && c.state === st && c.district_raw.trim() === raw && c.general_votes !== ''); must(t.length === 1, `FEC-összeg: ${y} ${st} ${raw}`); return Math.round(+t[0].general_votes); };
const fecVotes = (y, st, off, di, name) => fecC.filter((c) => +c.year === y && c.state === st && c.office === off && (off === 'S' || c.district === di) && c.name === name && c.general_votes !== '').map((c) => +c.general_votes);
for (const [st, di, exp] of [['TX', '22', 'D'], ['NJ', '13', 'D']]) {
  const r = hReg.find((x) => x.y === 2006 && x.st === st && x.di === di), tot = fecTot(2006, st, di), rows = [];
  must(r.t === tot + fecTot(2006, st, di + '*'), `2006 ${st}-${di}: a kiinduló sor a két választás összege`);
  let s = 0; for (const c of fecC.filter((c) => +c.year === 2006 && c.state === st && c.office === 'H' && c.district === di && c.general_votes !== '')) { rows.push(c); s += +c.general_votes; if (s >= tot) break; }
  must(s === tot, `2006 ${st}-${di}: a rendes választás blokkja`);
  const cls = (c) => (c.party === 'DEM' ? 'D' : c.party === 'REP' ? 'R' : 'O'), top = rows.slice().sort((a, b) => +b.general_votes - +a.general_votes);
  r.d = sum(rows.filter((c) => cls(c) === 'D').map((c) => +c.general_votes)); r.r = sum(rows.filter((c) => cls(c) === 'R').map((c) => +c.general_votes)); r.t = tot; r.o = tot - r.d - r.r;
  r.w = cls(top[0]); r.name = top[0].name; r.raw = top[0].party; r.pct = (100 * +top[0].general_votes) / tot; r.mar = (100 * (+top[0].general_votes - +top[1].general_votes)) / tot; r.maj = r.d > 0 && r.r > 0; r.fix = 'f';
  must(r.w === exp, `2006 ${st}-${di} nyertese`);
}
{ // (e) 2024 ME-02: a Clerk-táblában a rangsorolásos számlálás „Continuing Ballots” sora a nyertes szavazataihoz adódott; a folytatódó szavazólapok száma a két döntős szavazatainak összege, ebből a nyertesé pontosan visszaszámolható
  const r = hReg.find((x) => x.y === 2024 && x.st === 'ME' && x.di === '02');
  must(r.raw === 'Democrat+Continuing Ballots' && r.w === 'D' && r.o === 0 && r.t === r.d + r.r && (r.d - r.r) % 2 === 0, '2024 ME-02: a kiinduló sor');
  r.d = (r.d - r.r) / 2; r.t = r.d + r.r; r.pct = (100 * r.d) / r.t; r.mar = (100 * (r.d - r.r)) / r.t; r.raw = 'Democrat'; r.run = true; r.fix = 'f';
  must(r.d === 197151 && r.r === 194445 && !hReg.some((x) => /Continuing|Exhausted/.test(x.raw)), '2024 ME-02: a javított sor'); }
// (b) adathiba-őr a javítások után: megkettőzött szavazatok (az egyik egyetemi kiadás 2018-as kaliforniai sorai): az állam képviselőházi szavazatösszege nem haladhatja meg a szomszédos elnökválasztásét
for (const y of YEARS) for (let i = 0; i < N51; i++) {
  const hv = sum(hReg.filter((r) => r.y === y && r.st === ST[i].usps).map((r) => r.t)); if (!hv) continue;
  const pv = Math.max(...[y, y - 2, y + 2].filter((p) => presY.includes(p)).map((p) => pres.t[presY.indexOf(p) * N51 + i]));
  must(hv <= 1.1 * pv, `megkettőzött szavazatok gyanúja: ${y} ${ST[i].usps} (${hv} > ${pv})`);
}
{ const ca = hReg.find((r) => r.y === 2018 && r.st === 'CA' && r.di === '01'); must(ca.r === 160046 && ca.d === 131548 && ca.t === 291594, 'Kalifornia 1. körzet, 2018: hivatalos, nem kettőzött szavazatok'); }
// (f) adathiba-őr: FEC-forrású sor összege nem haladhatja meg a FEC saját körzeti összesítő sorát (összeolvadt időközi választás vagy hibás cella jele)
const fecDist = new Map(), fecSen = new Map(), fecSenSp = new Map(); let fecChecked = 0;
for (const c of fecT) {
  if (c.general_votes === '') continue; const raw = c.district_raw.trim(), m = raw.match(/^(\d+)/);
  // az azonos napi időközi választás („UNEXPIRED TERM”, „*”) összege külön sor: a rendes választás mércéje csak a rendes sor lehet
  if (m && /District Votes/.test(c.label) && !/UNEXPIRED|\*/i.test(raw) && !/Unexpired|Write-Ins for All/i.test(c.label)) { const k = `${+c.year}|${c.state}|${String(+m[1]).padStart(2, '0')}`; must(!fecDist.has(k), 'kettős FEC körzeti összeg: ' + k); fecDist.set(k, +c.general_votes); }
  if (/^S/i.test(raw)) { const k = `${+c.year}|${c.state}`, t = /UNEXPIRED/i.test(raw) ? fecSenSp : fecSen; must(!t.has(k), 'kettős FEC szenátusi összeg: ' + k); t.set(k, +c.general_votes); }
}
const fecRatio = [];
for (const r of hReg) { const t = fecDist.get(`${r.y}|${r.st}|${r.di}`); if (r.src !== 'FEC' || !t) continue; fecChecked++; must(r.t <= 1.02 * t, `a sor összege nagyobb a FEC körzeti összegénél: ${r.y} ${r.st}-${r.di}`); if (r.t > 0 && !r.run) fecRatio.push([r.t / t, `${r.y} ${r.st}-${r.di}`]); }
must(fecChecked > 4700, 'a FEC körzeti összegeivel összevetett sorok száma: ' + fecChecked);
{ fecRatio.sort((a, b) => a[0] - b[0]); const lt = (x) => fecRatio.filter((q) => q[0] < x).length;
  say(`képviselőház: a sor összege (felsorolt jelöltek) a FEC körzeti összegéhez képest ${fecRatio.length} (nem pótfordulós) sorból ${lt(0.999)} sorban kisebb 99,9 %-nál, ${lt(0.99)} sorban 99 %-nál, ${lt(0.95)} sorban 95 %-nál; legkisebb: ${fecRatio.slice(0, 4).map((q) => `${q[1]} ${(100 * q[0]).toFixed(1)} %`).join(', ')}; a sorok összege együtt a FEC-összegek ${(100 * sum(hReg.filter((r) => r.src === 'FEC' && fecDist.get(`${r.y}|${r.st}|${r.di}`) && r.t > 0 && !r.run).map((r) => r.t)) / sum(hReg.filter((r) => r.src === 'FEC' && fecDist.get(`${r.y}|${r.st}|${r.di}`) && r.t > 0 && !r.run).map((r) => fecDist.get(`${r.y}|${r.st}|${r.di}`)))).toFixed(2)} %-a`);
  const fq = hReg.filter((r) => r.src === 'FEC' && fecDist.get(`${r.y}|${r.st}|${r.di}`) && r.t > 0 && !r.run), all = sum(fq.map((r) => r.t)) / sum(fq.map((r) => fecDist.get(`${r.y}|${r.st}|${r.di}`)));
  must(lt(0.8) === 0 && fecRatio[0][1] === '2020 WA-10' && Math.abs(fecRatio[0][0] - 0.849) < 0.001 && all > 0.999 && all <= 1, 'a felsorolt jelöltek összege a FEC körzeti összegéhez képest: ' + fecRatio[0][1] + ' ' + all); }
// (j) a körzetenkénti ablak (2012–2024) tételes javításai egy második forrásból: a FEC-tábla pártcímke- és cellahibái, illetve a Clerk-tábla szakaszolási hibái.
//     A helyes érték forrása 2018–2024-re a Clerk hivatalos táblája (clerk_congress_candidates_<év>.csv), 2012-re az egyetemi kiadás nyers képviselőházi fájlja (a Clerk adataiból).
//     Csak ott javít, ahol a két forrás eltérése egy nagy párt arányát legalább 2 ponttal mozdítja; a többi ismert eltérés a README-ben áll, ott a FEC értéke marad.
const RAWH = path.join(RAW, 'election-results/medsl-github/constituency-returns_1976-2018-house.csv'), RAWS = path.join(RAW, 'election-results/medsl-github/constituency-returns_1976-2018-senate.csv');
must(fs.existsSync(RAWH) && fs.existsSync(RAWS), 'hiányzik a nyers egyetemi képviselőházi vagy szenátusi fájl: ' + RAWH);
const medslH = csv(RAWH).filter((x) => +x.year >= 2012), medslS = csv(RAWS).filter((x) => +x.year >= 2008);
// összevetés az egyetemi kiadás nyers jelöltsoraival (2012, 2014): jelöltenként összevont pártlisták, a beírt és szórvány sorok nélkül; visszaadja a 2 pontnál nagyobb aránykülönbségű sorokat
function medslCheck(rows, raw, off) {
  const by = new Map(), out = []; let n = 0;
  for (const x of raw) {
    if ((x.year !== '2012' && x.year !== '2014') || x.stage !== 'gen' || x.special === 'TRUE' || x.writein === 'TRUE' || !/^\d+$/.test(x.candidatevotes)) continue;
    const nm = x.candidate.trim().toLowerCase(); if (/^(|other|scatter(ing)?|write-?ins?|blank.*|void.*|over ?votes?|under ?votes?|none of the(se)? candidates?)$/.test(nm)) continue;
    const k = `${x.year}|${x.state_po}|${off === 'H' ? String(+x.district).padStart(2, '0') : ''}`; if (!by.has(k)) by.set(k, new Map());
    const c = by.get(k); if (!c.has(nm)) c.set(nm, { v: 0, p: new Set() }); c.get(nm).v += +x.candidatevotes; c.get(nm).p.add(/^democrat/.test(x.party) ? 'D' : /^republican/.test(x.party) ? 'R' : 'O');
  }
  for (const r of rows) {
    if ((r.y !== 2012 && r.y !== 2014) || r.src !== 'FEC' || !r.t || r.run || r.sp || r.add) continue;
    const c = [...(by.get(`${r.y}|${r.st}|${r.di}`) ?? new Map()).values()], ct = sum(c.map((x) => x.v)); if (!ct) continue; n++;
    const cd = sum(c.filter((x) => x.p.has('D')).map((x) => x.v)), cr = sum(c.filter((x) => !x.p.has('D') && x.p.has('R')).map((x) => x.v));
    if (Math.abs(r.d / r.t - cd / ct) >= 0.02 || Math.abs(r.r / r.t - cr / ct) >= 0.02) out.push(`${r.y} ${r.st}${off === 'H' ? '-' + r.di : ''}`);
  }
  return [out, n];
}
const clerkCache = new Map();
const clerk = (y, st, off, di) => { if (!clerkCache.has(y)) clerkCache.set(y, csv(path.join(ER, `clerk_congress_candidates_${y}.csv`)));
  return clerkCache.get(y).filter((c) => c.state === st && c.office === off && (off === 'S' || c.district === di) && c.kind === 'candidate' && c.term !== 'unexpired' && /^\d+$/.test(c.votes)); };
const ccls = (c) => (/^Democrat/.test(c.party) ? 'D' : /^(Republican|GOP$)/.test(c.party) || /, Republican$/.test(c.name) ? 'R' : 'O');
// a sor pártonkénti szavazatai a Clerk jelöltsoraiból; a jelöltek összege változatlan (ugyanazok a jelöltek, más pártbesorolás)
function fromClerk(r, off, before, after, why) {
  const c = clerk(r.y, r.st, off, r.di), v = (q) => sum(c.filter((x) => ccls(x) === q).map((x) => +x.votes));
  must([r.d, r.r, r.o].join() === before.join() && sum(c.map((x) => +x.votes)) === r.t, `${r.y} ${r.st}-${r.di}: a kiinduló sor (${why})`);
  r.d = v('D'); r.r = v('R'); r.o = r.t - r.d - r.r; r.maj = r.d > 0 && r.r > 0; r.fix = 'k';
  must([r.d, r.r, r.o].join() === after.join(), `${r.y} ${r.st}-${r.di}: a javított sor (${why})`);
}
const hFind = (y, st, di) => { const a = hReg.filter((x) => x.y === y && x.st === st && x.di === di); must(a.length === 1, `képviselőházi sor: ${y} ${st}-${di}`); return a[0]; };
// Alaszka 2018, 2020: a demokrata előválasztás győztese pártonkívüliként szerepel a FEC táblájában („D(UND)”, „N(D)/D”), a Clerk táblájában demokrata
fromClerk(hFind(2018, 'AK', '00'), 'H', [0, 149779, 131199], [131199, 149779, 0], 'a demokrata jelölt címkéje');
fromClerk(hFind(2020, 'AK', '00'), 'H', [0, 192126, 159856], [159856, 192126, 0], 'a demokrata jelölt címkéje');
// 2018 WI-04: a FEC táblájában a republikánus (Rogers) és a független (Raymond) jelölt szavazatai fel vannak cserélve
fromClerk(hFind(2018, 'WI', '04'), 'H', [206487, 7170, 59091], [206487, 59091, 7170], 'felcserélt cellák');
// 2022 CA-02: a FEC táblája a republikánus jelöltet (Brower) demokrataként jelöli
fromClerk(hFind(2022, 'CA', '02'), 'H', [308749, 0, 0], [229720, 79029, 0], 'hibás pártcímke');
// 2024 VT: a Clerk-tábla szakaszolt sorában a republikánus jelölt neve mögé csúszott a pártja („Mark Coester, Republican”), a pártmezőben a második jelölő szervezet áll
fromClerk(hFind(2024, 'VT', '00'), 'H', [218398, 0, 131289], [218398, 104451, 26838], 'a név mezőbe csúszott pártnév');
{ // 2024 NY-05: a republikánus jelölt további pártlistáinak sora (5 840) önálló jelöltként szakaszolódott („Conservative”)
  const r = hFind(2024, 'NY', '05'), c = clerk(2024, 'NY', 'H', '05');
  must(r.d === 168425 && r.r === 56689 && r.o === 5840 && c.length === 3 && c[0].name === 'Paul King' && c[0].party === 'Republican' && c[1].name === 'Conservative' && +c[1].votes === 5840 && ccls(c[2]) === 'D', '2024 NY-05: a kiinduló sor');
  r.r += 5840; r.o = 0; r.mar = (100 * (r.d - r.r)) / r.t; r.fix = 'k'; }
{ // 2018 ME-02: a FEC táblája az első kör szavazatait közli, amelyben a vesztes vezetett; a rangsorolásos számlálás zárókörét a Clerk táblája adja (jelző: 8)
  const r = hFind(2018, 'ME', '02'), c = clerk(2018, 'ME', 'H', '02');
  must(r.w === 'D' && r.d === 132013 && r.r === 134184 && r.t === 289624 && c.length === 2 && ccls(c[0]) === 'D' && +c[0].votes === 142440 && ccls(c[1]) === 'R' && +c[1].votes === 138931, '2018 ME-02: a kiinduló sor');
  r.d = 142440; r.r = 138931; r.o = 0; r.t = r.d + r.r; r.pct = (100 * r.d) / r.t; r.mar = (100 * (r.d - r.r)) / r.t; r.run = true; r.fix = 'k'; }
{ // 2012 NM-02: a FEC táblájában a győztes szavazata 113 180 (összesen 205 515), az egyetemi kiadásban (a Clerk adataiból) 133 180 (összesen 225 515)
  const q = medslH.filter((x) => x.year === '2012' && x.state_po === 'NM' && +x.district === 2 && x.stage === 'gen'), r = hFind(2012, 'NM', '02'), v = (re) => q.filter((x) => re.test(x.party)).map((x) => +x.candidatevotes);
  must(r.d === 92162 && r.r === 113180 && r.o === 173 && r.t === 205515 && q.length === 3 && v(/^republican$/).join() === '133180' && v(/^democrat$/).join() === '92162' && q.every((x) => +x.totalvotes === 225515), '2012 NM-02: a kiinduló sor');
  r.r = 133180; r.t = r.d + r.r + r.o; r.pct = (100 * r.r) / r.t; r.mar = (100 * (r.r - r.d)) / r.t; r.fix = 'k'; must(r.t === 225515, '2012 NM-02: a javított összeg'); }
{ // 2014 IN-03: a FEC táblájában Stutzman (R) 102 889 és Wise (libertárius) 6 133, az egyetemi kiadásban 97 892 és 11 130 – az összeg azonos (148 793)
  const q = medslH.filter((x) => x.year === '2014' && x.state_po === 'IN' && +x.district === 3 && x.stage === 'gen'), r = hFind(2014, 'IN', '03'), v = (re) => q.filter((x) => re.test(x.party)).map((x) => +x.candidatevotes);
  must(r.d === 39771 && r.r === 102889 && r.o === 6133 && r.t === 148793 && q.length === 3 && v(/^republican$/).join() === '97892' && v(/^democrat$/).join() === '39771' && v(/^libertarian$/).join() === '11130', '2014 IN-03: a kiinduló sor');
  r.r = 97892; r.o = 11130; r.pct = (100 * r.r) / r.t; r.mar = (100 * (r.r - r.d)) / r.t; r.fix = 'k'; }
// (k) rendszeres összevetés a Clerk tábláival (2016–2022, a FEC-alapú sorok): a D és az R arány legfeljebb 2 ponttal térhet el a Clerk jelöltsoraiból számolttól.
//     A megmaradó eltérések tételesen megvizsgált, rögzített kivételek: mindegyik a Clerk-tábla szakaszolási hibája (a FEC értéke a helyes), lásd README.
function clerkCheck(rows, off) {
  const out = []; let n = 0;
  for (const r of rows) {
    if (r.y < 2016 || r.y > 2022 || r.src !== 'FEC' || !r.t || r.run || r.sp || r.add) continue;
    const c = clerk(r.y, r.st, off, r.di), ct = sum(c.map((x) => +x.votes)); if (!ct) continue; n++;
    const cd = sum(c.filter((x) => ccls(x) === 'D').map((x) => +x.votes)), cr = sum(c.filter((x) => ccls(x) === 'R').map((x) => +x.votes));
    if (Math.abs(r.d / r.t - cd / ct) >= 0.02 || Math.abs(r.r / r.t - cr / ct) >= 0.02) out.push(`${r.y} ${r.st}${off === 'H' ? '-' + r.di : ''}`);
  }
  return [out, n];
}
{ const [bad, n] = clerkCheck(hReg, 'H'); say(`képviselőház 2016–2022: ${n} sor összevetve a Clerk tábláival; 2 pontnál nagyobb aránykülönbség: ${bad.join(', ') || '–'}`);
  must(n > 1650 && bad.join() === '2016 OH-08,2018 NC-09,2020 VA-02,2022 ME-02', 'a Clerk-táblától eltérő képviselőházi sorok: ' + bad.join());
  const [bad2, n2] = medslCheck(hReg, medslH, 'H'); say(`képviselőház 2012–2014: ${n2} sor összevetve az egyetemi kiadás nyers soraival; 2 pontnál nagyobb aránykülönbség: ${bad2.join(', ') || '–'}`);
  must(n2 > 800 && bad2.join() === '2012 MD-01', 'az egyetemi kiadástól eltérő képviselőházi sorok: ' + bad2.join()); }
// (h) a szakaszolt névsor a ciklus végi pártot közli; a nyers névsor `party_affiliations` mezője szerint 1976–2024 között egyetlen képviselőházi helyen
//     tér el ettől a választás napi párt: 2020 MI-10 (a képviselő 2020-12-13-ig republikánus, utána független) – a hely birtokosa a választás napján R
{ const r = hReg.find((x) => x.y === 2020 && x.st === 'MI' && x.di === '10'), m = (sitH.get('2020|MI') ?? []).filter((x) => x.district === '10');
  must(r.held === 'O' && r.w === 'R' && r.flip0 === '1' && m.length === 1 && m[0].bioguide === 'M001201' && m[0].party === 'Independent' && m[0].term_start === '2019-01-03', '2020 MI-10: a kiinduló sor');
  r.held = 'R'; r.fix = 'h'; }
// (l) egyetlen képviselős államok: a névsor Montana (1994, 1996) és Dél-Dakota (1988–1992) egyetlen helyét '01' körzetként közli, a versenysor '00'-ként, ezért a szakaszolt sorban üres
//     az előző birtokos; ha az államnak a választás napján pontosan egy képviselője volt, ő a birtokos (egy pártváltás pótlódik: 1996 MT)
{ const al = []; for (const r of hReg) { const ms = sitH.get(r.y + '|' + r.st) ?? []; if (r.di !== '00' || r.held || ms.length !== 1) continue; r.held = pcls(ms[0].party); r.fix = 'h'; al.push(`${r.y}${r.st}${r.held}${r.w}`); }
  must(al.sort().join() === '1988SDDD,1990SDDD,1992SDDD,1994MTDD,1996MTDR', 'egykörzetes államok pótolt birtokosai: ' + al.join()); }
// (m) 1980 PA-01: a nyertes (Foglietta) nem a demokraták jelöltje volt. Az egyetemi kiadás pártmezője „foglietta (democrat)” (saját listanév), a demokrata jelölt a másik sor (Myers);
//     a képviselő első ciklusának pártja a névsorban (congress-legislators) független, a demokraták közé 1983-tól számít. A 27 címkejavítás szabálya ezt nem fogja meg, mert ott csak D/R csere van.
{ const r = hFind(1980, 'PA', '01'), q = csv(RAWH).filter((x) => x.year === '1980' && x.state_po === 'PA' && +x.district === 1 && x.stage === 'gen'), v = (re) => q.filter((x) => re.test(x.party)).map((x) => +x.candidatevotes), nx = (sitH.get('1982|PA') ?? []).filter((m) => m.district === '01');
  must(r.w === 'D' && r.d === 111693 && r.r === 37893 && r.t === 155451 && v(/^foglietta \(democrat\)$/).join() === '58737' && v(/^democrat$/).join() === '52956' && nx.length === 1 && nx[0].last === 'Foglietta' && nx[0].party === 'Independent' && nx[0].term_start === '1981-01-05', '1980 PA-01: a kiinduló sor');
  r.w = 'O'; r.d = 52956; r.o += 58737; r.raw = 'independent'; r.fix = 'c'; must(r.d + r.r + r.o === r.t, '1980 PA-01: a javított sor'); }
for (const r of hReg) { if (r.y === 2018 && r.st === 'NC' && r.di === '09') r.exc = true; r.flip = !!r.held && r.held !== r.w; }
must(hReg.filter((r) => r.exc).length === 1, 'NC-09 2018');
{ const bad = hReg.filter((r) => !r.fix && (r.flip0 === '' ? !!r.held : (r.flip0 === '1') !== r.flip)); must(bad.length === 0, 'a pártváltás (flip) oszlop értelmezése: ' + bad.length);
  const mj = hReg.filter((r) => !r.fix && r.t > 0 && r.maj !== (r.d > 0 && r.r > 0)); say(`képviselőház: a „mindkét nagy párt indult” jelző és a szavazatoszlopok eltérése ${mj.length} sorban (a forrás jelzője marad)`); }
// a javított mandátumszámok rögzített értékei (D, R, egyéb); a katalógus a 1994-es (204–230–1) és a 2006-os (233–202) hivatalos eredményt idézi
const H_LOCK = { 1976: [292, 143, 0], 1978: [277, 158, 0], 1980: [242, 192, 1], 1982: [269, 166, 0], 1984: [253, 182, 0], 1986: [258, 177, 0], 1988: [260, 175, 0], 1990: [267, 167, 1], 1992: [258, 176, 1],
  1994: [204, 230, 1], 1996: [207, 226, 2], 1998: [211, 223, 1], 2000: [212, 221, 2], 2002: [205, 229, 1], 2004: [202, 232, 1], 2006: [233, 202, 0], 2008: [257, 178, 0], 2010: [193, 242, 0],
  2012: [201, 234, 0], 2014: [188, 247, 0], 2016: [194, 241, 0], 2018: [235, 200, 0], 2020: [222, 213, 0], 2022: [213, 222, 0], 2024: [215, 220, 0] };
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
function aggregate(rows, years) {
  const A = { y: years, n: [], sp: [], so: [], D: [], R: [], O: [], vd: [], vr: [], vo: [], vt: [], nov: [], ir: [], iw: [], fl: [], nm: [], m5: [], m10: [], m20: [], med: [] };
  for (const y of years) {
    const q = rows.filter((r) => r.y === y), v = q.filter((r) => r.t > 0), k = q.filter((r) => !r.add);
    A.n.push(q.length); A.sp.push(q.filter((r) => r.sp).length); A.so.push(q.filter((r) => r.add).length);
    for (const p of 'DRO') A[p].push(q.filter((r) => r.w === p).length);
    A.vd.push(sum(v.map((r) => r.d))); A.vr.push(sum(v.map((r) => r.r))); A.vo.push(sum(v.map((r) => r.o))); A.vt.push(sum(v.map((r) => r.t)));
    A.nov.push(k.filter((r) => r.nov).length); A.ir.push(k.filter((r) => r.incRan).length); A.iw.push(k.filter((r) => r.incRan && r.incWon).length);
    A.fl.push(q.filter((r) => r.flip).length); A.nm.push(k.filter((r) => !r.maj).length);
    A.m5.push(v.filter((r) => r.mar < 5).length); A.m10.push(v.filter((r) => r.mar < 10).length); A.m20.push(v.filter((r) => r.mar > 20).length); A.med.push(Math.round(10 * median(v.map((r) => r.mar))));
  }
  return A;
}
// (i) a hivatalban lévők jelzői. Meghatározás: a választás napján ülő képviselő az általános választás (pótfordulós sorban a pótforduló) érdemi jelöltje;
//     az előválasztáson kiesett képviselő, aki az általános választáson beírással vagy kispárti listán a szavazatok 10 %-a alatt maradt, nem számít indulónak.
//     Forrás: 2002–2022 a FEC „(I)” jelzője, a névsor (a választás napján ülő képviselők) alapján tételesen javítva; 1976–2000 és 2024 a szakaszolás névegyeztetése az állam ülő képviselőivel (becslés).
const incFix = [];
const eDay = (y) => { const d = new Date(Date.UTC(y, 10, 1)).getUTCDay(); return `${y}-11-${String(2 + ((8 - d) % 7)).padStart(2, '0')}`; };   // a választás napja: november első hétfője utáni kedd
must(eDay(2024) === '2024-11-05' && eDay(2022) === '2022-11-08' && eDay(1988) === '1988-11-08' && eDay(1976) === '1976-11-02' && eDay(2010) === '2010-11-02', 'a választás napja');
{ const fecH = (y, st, di) => fecC.filter((c) => +c.year === y && c.office === 'H' && c.state === st && c.district === di && !c.term);
  const gv = (c) => (/^\d+$/.test(c.general_votes) ? +c.general_votes : 0), inGen = (c) => /^\d+$/.test(c.general_votes) || c.general_unopposed === '1';
  const flagged = (y, st, di) => [...new Set(fecH(y, st, di).filter((c) => c.incumbent === '1' && inGen(c)).map((c) => c.name))];
  const sits = (y, st, last, di, first) => (sitH.get(y + '|' + st) ?? []).filter((m) => m.last === last && (!di || m.district === di) && (!first || m.first === first));
  // 1. 2002: a FEC táblája New York összevont (több pártlistás) jelöltsorain közli a jelzőt; a szakaszolt versenysorokból ezért 28 körzet jelzője kimaradt
  const ny = [];
  for (const r of hReg) { if (r.y !== 2002) continue; const f = flagged(2002, r.st, r.di), ran = f.length > 0, won = f.includes(r.name);
    must((!r.incRan || ran) && (!r.incWon || won), `2002 ${r.st}-${r.di}: a FEC jelzője`);
    if (ran !== r.incRan || won !== r.incWon) { must(r.st === 'NY', '2002: összevont sor New Yorkon kívül'); ny.push(r.di + (won ? '' : '-')); r.incRan = ran; r.incWon = won; } }
  must(ny.length === 28 && ny.filter((x) => x.endsWith('-')).join() === '01-', '2002 NY: az összevont sorok jelzői: ' + ny.join());
  // 2. ülő képviselő, akit a FEC táblája nem jelöl (a ciklus közbeni időközi választás győztese vagy más számú körzetből induló képviselő), és nyert
  for (const [y, st, di, last, sd, first] of [[2002, 'TX', '32', 'Sessions', '05'], [2002, 'VT', '00', 'Sanders', '00'], [2006, 'CA', '50', 'Bilbray', '50'], [2008, 'MD', '04', 'Edwards', '04'], [2008, 'MS', '01', 'Childers', '01'],
    [2010, 'FL', '21', 'Diaz-Balart', '25', 'Mario'], [2016, 'OH', '08', 'Davidson', '08'], [2018, 'OH', '12', 'Balderson', '12'], [2018, 'PA', '02', 'Boyle', '13'], [2018, 'TX', '27', 'Cloud', '27'],
    [2020, 'CA', '25', 'Garcia', '25'], [2020, 'MD', '07', 'Mfume', '07'], [2020, 'NY', '27', 'Jacobs', '27']]) {
    const r = hFind(y, st, di), m = sits(y, st, last, sd, first);
    must(!r.incRan && !r.incWon && flagged(y, st, di).length === 0 && r.name.startsWith(last + ', ') && m.length === 1 && m[0].first[0] === r.name.slice(last.length + 2)[0], `nem jelzett ülő képviselő: ${y} ${st}-${di}`);
    r.incRan = r.incWon = true; incFix.push(`${y} ${st}-${di}`); }
  { // 3. ülő képviselő, akit a FEC táblája nem jelöl, és veszített: 2008 LA-06 (Cazayoux, a 2008. májusi időközi választás győztese)
    const r = hFind(2008, 'LA', '06'), c = fecH(2008, 'LA', '06').filter((x) => x.name.startsWith('Cazayoux') && inGen(x));
    must(!r.incRan && flagged(2008, 'LA', '06').length === 0 && c.length >= 1 && sits(2008, 'LA', 'Cazayoux', '06').length === 1 && r.name.startsWith('Cassidy'), '2008 LA-06'); r.incRan = true; r.incWon = false; incFix.push('2008 LA-06'); }
  { // 4. hibás jelző: 2016 FL-26 (a jelzett Garcia volt képviselő; az ülő Curbelo nyert), 2016 NH-01 (a jelzett Shea-Porter volt képviselő; az ülő Guinta veszített),
    //    2022 PA-12 (a jelzett republikánus jelölt a nem induló demokrata képviselő névrokona), 2002 HI-02 (a jelzett jelölt a választás napján nem szerepel az ülő képviselők névsorában)
    let r = hFind(2016, 'FL', '26');
    must(r.incRan && !r.incWon && flagged(2016, 'FL', '26').join() === 'Garcia, Joe' && sits(2016, 'FL', 'Garcia').length === 0 && sits(2016, 'FL', 'Curbelo', '26').length === 1 && r.name.startsWith('Curbelo,'), '2016 FL-26'); r.incWon = true;
    r = hFind(2016, 'NH', '01');
    must(r.incRan && r.incWon && flagged(2016, 'NH', '01').join() === 'Shea-Porter, Carol' && sits(2016, 'NH', 'Shea-Porter').length === 0 && sits(2016, 'NH', 'Guinta', '01').length === 1
      && fecH(2016, 'NH', '01').some((x) => x.name === 'Guinta, Frank' && gv(x) === 157176) && r.name.startsWith('Shea-Porter,'), '2016 NH-01'); r.incWon = false;
    r = hFind(2022, 'PA', '12'); const f = fecH(2022, 'PA', '12').filter((x) => x.incumbent === '1' && inGen(x)), m = sits(2022, 'PA', 'Doyle');
    must(r.incRan && !r.incWon && f.length === 1 && f[0].name === 'Doyle, Mike' && f[0].party === 'R' && m.length === 1 && pcls(m[0].party) === 'D' && m[0].district === '18', '2022 PA-12'); r.incRan = false;
    r = hFind(2002, 'HI', '02'); must(r.incRan && r.incWon && flagged(2002, 'HI', '02').join() === r.name && r.name.startsWith('Mink,') && sits(2002, 'HI', 'Mink').length === 0, '2002 HI-02'); r.incRan = r.incWon = false;
    incFix.push('2002 HI-02', '2016 FL-26', '2016 NH-01', '2022 PA-12'); }
  // 5. az előválasztáson (Louisianában a novemberi első fordulóban) kiesett képviselők: a jelzett jelölt a szavazatok 10 %-a alatt maradt, illetve nem jutott a pótfordulóba
  const low = [], out = [];
  for (const r of hReg) { if (r.y < 2002 || r.y > 2022 || !r.incRan || r.incWon || !r.t) continue;
    const rows = fecH(r.y, r.st, r.di).filter((c) => c.incumbent === '1'); if (!rows.length) continue;
    if (r.run && r.st !== 'ME') { if (!rows.some((c) => /^\d+$/.test(c.ge_runoff_votes))) { out.push(`${r.y} ${r.st}-${r.di}`); r.incRan = false; } }
    else if (Math.max(sum(rows.filter((c) => c.combined_row !== '1').map(gv)), ...rows.filter((c) => c.combined_row === '1').map(gv)) < 0.1 * r.t) { low.push(`${r.y} ${r.st}-${r.di}`); r.incRan = false; } }
  must(low.join() === '2014 MI-11,2016 KS-01,2018 NY-14' && out.join() === '2014 LA-05', `az előválasztáson kiesett képviselők: ${low.join()} / ${out.join()}`);
  incFix.push(...low, ...out); incFix.sort();
  // 6. a névsor próbája: a két évvel későbbi névsorban a helyet a ciklus elejétől betöltő tag a választás napján is ülő képviselő volt-e (azonosítás: Bioguide-azonosító).
  //    1976–2000 (a szakaszolás névegyeztetése): ez dönt arról, hogy ülő tag nyert-e – pótolja az elírt vagy más névalak miatt fel nem ismert képviselőket, és kiszűri a névrokon utódokat (nyílt hely).
  //    Kivétel az a négy hely, ahol a névsor egy ciklus közben belépett tag mandátumát is a ciklus elejétől számítja (a forrás nyertese és a két évvel későbbi birtokos más személy).
  //    2002–2022 (a FEC jelzője a fenti javításokkal): csak ellenőrzés, eltérés nélkül.
  //    Ülő képviselő az, akinek a mandátuma a választás napja előtt kezdődött: az aznapi időközi választás győztese (akit a névsor a választás napjától számít) nem az.
  const elected = (y, st, di) => { const n = sitH.get(y + 2 + '|' + st) ?? [], e = n.filter((m) => (m.district === di || (di === '00' && n.length === 1)) && m.term_start.startsWith(y + 1 + '-01')); return e.length === 1 ? e[0] : null; };
  const reelected = (y, st, bio) => (sitH.get(y + 2 + '|' + st) ?? []).some((m) => m.bioguide === bio && m.term_start.startsWith(y + 1 + '-01'));
  const plus = [], minus = [], kept = [], namesake = [], late = [], KEEP = new Set(['1978 CA-11', '1978 WI-06', '1980 MD-05', '1986 CA-05']);
  const sameDay = [];
  for (const r of hReg) { const tag = `${r.y} ${r.st}-${r.di}`;
    if (r.y === 2024) { const seat = (sitH.get('2024|' + r.st) ?? []).filter((m) => m.district === r.di); if (r.incRan && seat.length && seat.every((m) => m.term_start >= eDay(2024))) { sameDay.push(tag); r.incRan = r.incWon = false; } continue; }
    const e = elected(r.y, r.st, r.di), sat = !!e && (sitH.get(r.y + '|' + r.st) ?? []).some((m) => m.bioguide === e.bioguide && m.term_start < eDay(r.y));
    if (r.y > 2000) { if (e && sat !== (r.incRan && r.incWon)) late.push(tag); continue; }
    if (e && sat && !(r.incRan && r.incWon)) { plus.push(tag); r.incRan = r.incWon = true; }
    else if (e && !sat && r.incWon) { if (KEEP.has(tag)) kept.push(tag); else { minus.push(tag); r.incRan = r.incWon = false; } }
    if (r.incRan && !r.incWon) { // „indult és veszített”: ha a névvel egyező ülő képviselőt ugyanakkor megválasztották, a jelölt csak névrokon
      const nm = norm(r.incName.replace(/,?\s+(jr\.?|sr\.?|ii|iii|iv|m\.?d\.?)\s*$/i, '')), ms = sitH.get(r.y + '|' + r.st) ?? [], seat = ms.filter((m) => m.district === r.di && nm.endsWith(norm(m.last)));
      const c = seat.length ? seat : ms.filter((m) => nm.endsWith(norm(m.last)) && norm(m.first)[0] === nm[0]);
      if (c.length && c.every((m) => reelected(r.y, r.st, m.bioguide))) namesake.push(tag); } }
  must(minus.join() === '1978 MD-06,1982 OR-02,1982 WV-01,1984 NJ-13,1986 NC-10,1988 TN-02,1990 NJ-01,1990 OH-01,1992 NC-01,1992 NY-08,1996 AR-03,1996 TN-09,1998 CA-41,1998 TX-20,2000 MO-01' && kept.join() === [...KEEP].join() && namesake.join() === '1980 TX-04,1982 MN-06,1994 KY-03' && late.join() === '' && sameDay.join() === '2024 WI-08',
    `a névsor próbája: − ${minus.join()} | kivétel ${kept.join()} | névrokon ${namesake.join()} | 2002–2022 ${late.join()} | aznapi ${sameDay.join()}`);
  // 7. 1976–2000: tételesen megvizsgált sorok, amelyeket a névsor próbája nem lát (vesztes ülő képviselő, illetve olyan hely, amelynek két évvel később más a birtokosa); a jelöltek nevei és szavazatai az egyetemi kiadás nyers soraiból
  const medslE = new Map(); for (const x of csv(RAWH)) { if (+x.year > 2000 || x.stage !== 'gen' || x.special === 'TRUE' || !/^\d+$/.test(x.candidatevotes)) continue; const k = `${x.year} ${x.state_po}-${String(+x.district).padStart(2, '0')}`; if (!medslE.has(k)) medslE.set(k, new Map()); const m = medslE.get(k), n = norm(x.candidate); m.set(n, (m.get(n) ?? 0) + +x.candidatevotes); }
  const cand = (tag, name) => { const v = medslE.get(tag)?.get(norm(name)); must(v > 0, `nincs ilyen jelölt a nyers sorokban: ${tag} ${name}`); return v; };
  const at = (tag) => hFind(+tag.slice(0, 4), tag.slice(5, 7), tag.slice(8)), sitBio = (tag, bio) => (sitH.get(tag.slice(0, 7).replace(' ', '|')) ?? []).filter((m) => m.bioguide === bio);
  // 7a. ülő képviselő, akit a szakaszolás elírás vagy más névalak miatt nem ismert fel: Clancy („Claney”), Hinson („Henson”), Green (a névsorban Sedgwick; 1990-ben „Bill Green” néven nyert), Long (a névsorban későbbi nevén), Hoagland („Hoadland”)
  const unseen = [['1976 OH-02', 'Donald D. Claney', 'C000409', false], ['1980 MS-04', 'Jon C. Henson', 'H000641', true], ['1992 NY-14', 'Bill Green', 'G000417', false], ['1994 IN-04', 'Jill L. Long', 'L000420', false], ['1994 NE-02', 'Peter Hoadland', 'H000652', false]];
  for (const [tag, name, bio, won] of unseen) { const r = at(tag), m = sitBio(tag, bio); must(!r.incRan && !r.incWon && m.length === 1 && cand(tag, name) >= 0.3 * r.t && (norm(r.name) === norm(name)) === won && (!won || pcls(m[0].party) === r.w), 'fel nem ismert ülő képviselő: ' + tag); r.incRan = true; r.incWon = won; }
  // 7b. a jelzett vesztes jelölt nem az ülő képviselő, csak névrokona: más keresztnév (TX-04, KY-03, NM-02, MO-06), illetve más párt (NC-09, NY-19); a helyen ülő képviselő nem indult: nyílt hely.
  //     1982 MN-06 marad: ott ülő képviselő (Arlen Erdahl) veszített, a forrás a keresztnevéhez más képviselő családnevét írja („Arlen Stangeland”)
  const kin = [['1980 NM-02', 'Dorothy Runnels', 'R000510'], ['1980 TX-04', 'John Wright', 'W000763'], ['1984 NC-09', 'D. G. Martin', 'M000183'], ['1994 KY-03', 'Richard Lewis', 'L000293'], ['1994 NY-19', 'Hamilton Fish, Jr.', 'F000141'], ['2000 MO-06', 'Steve Danner', 'D000046']];
  const row0 = new Map(csv(path.join(ER, 'house_races_1976_2024.csv')).filter((x) => x.special === '0').map((x) => [`${x.year} ${x.state}-${x.district}`, x]));
  for (const [tag, name, bio] of kin) { const r = at(tag), m = sitBio(tag, bio); must(r.incRan && !r.incWon && r.incName === name && m.length === 1 && (norm(m[0].first).slice(0, 3) !== norm(name).slice(0, 3) || row0.get(tag).inc_party !== pcls(m[0].party)), 'névrokon jelölt: ' + tag); r.incRan = false; }
  { const r = at('1982 MN-06'), m = sitBio('1982 MN-06', 'E000198'); must(r.incRan && !r.incWon && r.incName === 'Arlen Stangeland' && m.length === 1 && m[0].last === 'Erdahl' && m[0].first === 'Arlen', '1982 MN-06'); }
  // 7c. a (i) meghatározás szerint a szavazatok 10 %-a alatt maradt képviselő nem számít indulónak (ugyanaz a szabály, mint 2002–2022-ben az 5. pontban)
  const lowE = []; for (const r of hReg) { if (r.y > 2000 || !r.incRan || r.incWon || !r.t) continue; const tag = `${r.y} ${r.st}-${r.di}`; if (cand(tag, r.incName || unseen.find((u) => u[0] === tag)[1]) < 0.1 * r.t) { lowE.push(tag); r.incRan = false; } }
  must(lowE.join() === '1994 NY-04,2000 NY-01', '1976–2000: 10 % alatt maradt ülő képviselők: ' + lowE.join());
  const early = range(1976, 2000, 2).map((y) => { const q = hReg.filter((r) => r.y === y); return `${q.filter((r) => r.incRan).length}/${q.filter((r) => r.incRan && r.incWon).length}`; }).join(' ');
  say(`képviselőház, hivatalban lévők 1976–2000 a névsor próbájával: ${early}; fel nem ismert győztes képviselő pótolva: ${plus.length} (${plus.join(', ')}); névrokon utód vagy aznapi időközi választás győztese (nyílt hely): ${minus.join(', ')}, 2024 WI-08`);
  say(`  tételes javítás 1976–2000: fel nem ismert ülő képviselő ${unseen.map((u) => u[0]).join(', ')}; névrokon jelölt (nyílt hely) ${kin.map((u) => u[0]).join(', ')}; 10 % alatt maradt ${lowE.join(', ')}`);
  must(plus.length === 57 && early === '383/371 377/358 395/362 378/355 409/393 391/385 410/403 406/391 344/325 383/349 382/361 401/395 400/394', 'a hivatalban lévők számai 1976–2000: ' + plus.length + ' ' + early);
  const tally = range(2002, 2022, 2).map((y) => { const q = hReg.filter((r) => r.y === y); return `${q.filter((r) => r.incRan).length}/${q.filter((r) => r.incRan && r.incWon).length}`; }).join(' ');
  say(`képviselőház, hivatalban lévők (indult/nyert) 2002–2022: ${tally}; 2002-ben 28 New York-i körzet jelzője az összevont sorokból, tételes javítás: ${incFix.join(', ')}`);
  must(tally === '385/381 400/395 402/380 399/380 393/339 373/351 387/374 388/380 371/342 386/373 367/360', 'a hivatalban lévők számai: ' + tally); }
// belső következetesség a javítások után: a nyertes pártjának szavazata nem lehet kisebb a nyertes saját szavazatánál (pártcímkehiba jele)
const partyOk = (r) => !r.t || (r.w === 'D' ? r.d : r.w === 'R' ? r.r : r.o) >= (r.pct * r.t) / 100 - Math.max(2, r.t * 6e-5);
for (const r of hReg) must(partyOk(r), `a nyertes pártjának szavazata kisebb a nyertesénél: ${r.y} ${r.st}-${r.di}`);
const hAgg = aggregate(hReg, YEARS);
// körzeti kilengés: a kétpárti demokrata arány változása az előző általános választáshoz képest azokban a körzetekben, ahol mindkét alkalommal mindkét nagy párt indult
// (azonos állam és körzetszám; az újraosztás utáni első választáson – 1982, 1992, … – és 1976-ban nem számítható; az évtized közbeni átrajzolásokat nem szűri, ezért becslés)
{ hAgg.swn = []; hAgg.sw = []; hAgg.swm = []; let prev = new Map();
  for (const y of YEARS) {
    const cur = new Map(); for (const r of hReg) if (r.y === y && r.maj && r.t > 0 && r.d + r.r > 0) cur.set(r.st + r.di, (100 * r.d) / (r.d + r.r));
    const sw = y % 10 === 2 ? [] : [...cur].filter(([k]) => prev.has(k)).map(([k, v]) => v - prev.get(k)), m = sw.length ? sum(sw) / sw.length : 0;
    hAgg.swn.push(sw.length); hAgg.swm.push(Math.round(10 * m)); hAgg.sw.push(sw.length ? Math.round(10 * Math.sqrt(sum(sw.map((x) => (x - m) ** 2)) / sw.length)) : 0); prev = cur;
  } }
YEARS.forEach((y, k) => { must(hAgg.n[k] === 435, 'a Ház 435 helye: ' + y); must([hAgg.D[k], hAgg.R[k], hAgg.O[k]].join() === H_LOCK[y].join(), `képviselőházi mandátumok ${y}: ${hAgg.D[k]}/${hAgg.R[k]}/${hAgg.O[k]}`); });
delete hAgg.n; delete hAgg.sp; delete hAgg.so;
// körzetenkénti tábla 2012–2024: államonként (FIPS) és körzetszám szerint
const HY = range(2012, 2024, 2), hs = { w: '', h: '', f: '', d: [], r: [], t: [] };
const flag = (r) => String.fromCharCode(48 + (r.incRan ? 1 : 0) + (r.incRan && r.incWon ? 2 : 0) + (r.nov ? 4 : 0) + (r.run ? 8 : 0) + (r.maj ? 0 : 16) + (r.exc || r.sp ? 32 : 0));
const share = (v, t) => (t ? Math.round((1000 * v) / t) : 0);
for (const y of HY) {
  const q = hReg.filter((r) => r.y === y).sort((a, b) => si(a.st) - si(b.st) || +a.di - +b.di), ap = seats.get(y >= 2022 ? 2020 : 2010), cnt = new Array(N51).fill(0);
  q.forEach((r) => { const i = si(r.st); cnt[i]++; must(ap[i] === 1 ? r.di === '00' : +r.di === cnt[i], `körzetszám ${y} ${r.st}-${r.di}`); });
  must(cnt.every((c, i) => c === ap[i]), 'körzetek száma államonként: ' + y);
  if (y >= 2022) must(q.map((r) => ST[si(r.st)].fips + r.di).join() === SP.cd120.join(), 'a körzetsorrend a gerinc cd120 listája: ' + y);
  for (const r of q) { hs.w += r.w; hs.h += r.held || '-'; hs.f += flag(r); hs.d.push(share(r.d, r.t)); hs.r.push(share(r.r, r.t)); hs.t.push(r.t); }
}
must(hs.w.length === 7 * 435, 'körzetenkénti sorok');
// rangsorolásos választások, amelyeknél a forrás (FEC, Clerk) csak az első kör szavazatait közli: a nyertes 50 % alatt áll, a döntő kör számai nincsenek az előkészített forrásokban
const FR = hReg.filter((r) => r.t > 0 && !r.run && r.pct < 50 && ((r.st === 'ME' && r.y >= 2018) || (r.st === 'AK' && r.y >= 2022))), frKey = (r) => `${r.y} ${r.st}-${r.di}`;
must(FR.map(frKey).sort().join() === '2022 AK-00,2022 ME-02,2024 AK-00', 'első körös szavazatszámú rangsorolásos sorok: ' + FR.map(frKey).join());
const frRows = FR.map((r) => [r.y, si(r.st), +r.di]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
say('képviselőház 2012–2024: a nyertes pártjának szavazata kisebb a másik nagy pártéénál (rangsorolásos vagy többjelöltes verseny): ' + (hReg.filter((r) => r.y >= 2012 && r.t > 0 && ((r.w === 'D' && r.d < r.r) || (r.w === 'R' && r.r < r.d))).map((r) => `${r.y} ${r.st}-${r.di}`).join(', ') || '–'));
say(`képviselőház: ${hReg.length} rendes verseny; ${hFix.length} MEDSL-pártcímke javítva, 2 FEC-sor (2006 TX-22, NJ-13) szétválasztva, 2024 ME-02 a rangsorolásos összesítőből visszaszámolva, 9 sor a Clerk táblájából vagy az egyetemi kiadásból javítva (2012 NM-02, 2014 IN-03, 2018 AK, ME-02, WI-04, 2020 AK, 2022 CA-02, 2024 NY-05, VT); szavazatszám nélküli verseny összesen ${hReg.filter((r) => r.nov).length}`);
say('  javított pártcímkék: ' + hFix.join(', '));

// ---------------------------------------------------------------- 5. Szenátus 1976–2024
const sAll = csv(path.join(ER, 'senate_races_1976_2024.csv')).map((r) => race(r, true)); // a betöltetlen „előző birtokos” mezőt az induló hivatalban lévő pártja pótolja
for (const r of sAll) must(r.nov ? r.t === 0 : r.t > 1, `szenátusi verseny 1/1 kódolással: ${r.y} ${r.st}`);
const regClass = (y) => [1, 2, 3][((y - 1976) / 2) % 3], CLASS_SIZE = { 1: 33, 2: 33, 3: 34 }, reflag = [], added = [];
for (const y of YEARS) {
  const c = regClass(y), has = new Set();
  for (const [k, ms] of sitS) if (k.startsWith(y + '|') && ms.some((m) => +m.senate_class === c)) has.add(k.slice(5));
  must(has.size === CLASS_SIZE[c], `a ${c}. osztály mérete ${y}: ${has.size}`);
  // rendesnek kódolt verseny olyan államban, ahol abban az évben nincs rendes választás: időközi
  for (const r of sAll) if (r.y === y && !r.sp && !has.has(r.st)) { r.sp = true; r.fix = 's'; reflag.push(y + r.st); }
  // hiányzó rendes választás: a nyertes pártja a két évvel későbbi névsorból, szavazatszám nélkül
  const got = new Set(sAll.filter((r) => r.y === y && !r.sp).map((r) => r.st));
  for (const st of [...has].sort()) if (!got.has(st)) {
    const nx = (sitS.get(y + 2 + '|' + st) ?? []).filter((m) => +m.senate_class === c && m.term_start >= `${y}-11-01` && m.term_start <= `${y + 1}-02-28`), pv = (sitS.get(y + '|' + st) ?? []).filter((m) => +m.senate_class === c);
    must(nx.length === 1 && pv.length === 1, `hiányzó szenátusi verseny nem pótolható: ${y} ${st}`);
    const r = race({ year: y, state: st, district: '', special: '0', winner: nx[0].first + ' ' + nx[0].last, winner_party: pcls(nx[0].party), winner_party_raw: nx[0].party, no_vote_reported: '1', major_contested: '1', seat_held_by: pcls(pv[0].party), source: 'sitting' });
    r.add = true; r.fix = 'a'; sAll.push(r); added.push(y + st + r.w);
  }
}
must(reflag.join() === '2002MO,2020AZ' && added.join() === '1980NDR,1986NCD', `szenátusi átsorolás és pótlás: ${reflag.join()} / ${added.join()}`);
const sGet = (y, st, sp) => { const a = sAll.filter((r) => r.y === y && r.st === st && r.sp === sp && !r.add); must(a.length === 1, `szenátusi sor: ${y} ${st}`); return a[0]; };
const sitOne = (y, st, last) => { const a = (sitS.get(y + '|' + st) ?? []).filter((m) => m.last === last); must(a.length >= 1, `nincs a névsorban: ${y} ${st} ${last}`); return a[0]; };
{ // 1978 WY: a forrásban a két jelölt szavazatai fel vannak cserélve; a hivatalba lépő szenátor Simpson (R)
  const r = sGet(1978, 'WY', false), s = sitOne(1980, 'WY', 'Simpson');
  must(r.w === 'D' && r.d === 82908 && r.r === 50456 && pcls(s.party) === 'R' && s.term_start.startsWith('1979-01') && !(sitS.get('1980|WY') ?? []).some((m) => m.last === 'Whitaker'), '1978 WY');
  r.w = 'R'; [r.d, r.r] = [r.r, r.d]; r.name = s.first + ' ' + s.last; r.fix = 'c'; }
{ // 1984 KY: mindkét jelölt demokrata címkét kapott; McConnell (R) szavazatai a nyertes arányából
  const r = sGet(1984, 'KY', false), s = sitOne(1986, 'KY', 'McConnell');
  must(r.w === 'D' && r.d === 639721 + 644990 && r.r === 0 && pcls(s.party) === 'R' && Math.abs((r.pct * r.t) / 100 - 644990) < r.t * 6e-5, '1984 KY');
  r.w = 'R'; r.d = 639721; r.r = 644990; r.maj = true; r.fix = 'c'; }
{ // 2004 WA: a FEC-táblában egy előválasztási jelölt sorába hibás (5,5 milliós) érték került; a helyes összeg a FEC „Senate Votes” sora
  const r = sGet(2004, 'WA', false), tot = fecTot(2004, 'WA', 'S'), m = fecVotes(2004, 'WA', 'S', '', 'Murray, Patty');
  must(m.length === 1 && tot === 2818651 && r.t > 2 * tot && r.r === 1204584 && tot - m[0] - r.r === r.o, '2004 WA');
  r.name = 'Murray, Patty'; r.d = m[0]; r.t = tot; r.pct = (100 * r.d) / tot; r.mar = (100 * (r.d - r.r)) / tot; r.fix = 'f'; }
{ // 2006 CT: Lieberman a demokrata előválasztás elvesztése után saját listán (Connecticut for Lieberman) nyert: egyéb
  const r = sGet(2006, 'CT', false), s = sitOne(2008, 'CT', 'Lieberman'), l = fecVotes(2006, 'CT', 'S', '', 'Lieberman, Joseph');
  must(r.w === 'D' && r.raw === 'DEM/CFL*' && pcls(s.party) === 'O' && l.length === 1 && l[0] < r.d && Math.abs((r.pct * r.t) / 100 - l[0]) < r.t * 6e-5, '2006 CT');
  r.w = 'O'; r.d -= l[0]; r.o += l[0]; r.fix = 'c'; }
{ // 2012 VT: Sanders független (a FEC címkéje „D/IND”: a demokrata jelölést megnyerte, de nem fogadta el)
  const r = sGet(2012, 'VT', false), s = sitOne(2014, 'VT', 'Sanders');
  must(r.w === 'D' && r.raw === 'D/IND' && pcls(s.party) === 'O' && r.held === 'O', '2012 VT');
  r.w = 'O'; r.o += r.d; r.d = 0; r.maj = false; r.fix = 'c'; }
{ // 2010 AK: a beírással győztes Murkowski megtámadott, de érvényesnek számolt szavazatai (8 160) a FEC táblájában külön sorban állnak, a szakaszolt sorban az „egyéb” oszlopba kerültek
  const r = sGet(2010, 'AK', false), ch = fecC.filter((c) => +c.year === 2010 && c.state === 'AK' && c.office === 'S' && c.fec_id === 'S4AK00099' && c.general_votes !== ''), m = fecVotes(2010, 'AK', 'S', '', 'Miller, Joe');
  must(r.w === 'R' && r.raw === 'REP/W***' && r.t === 257538 && r.r === 183791 && r.o === 13702 && ch.length === 2 && +ch[0].general_votes === 92931 && ch[1].party === 'W (Challenged Counted)' && +ch[1].general_votes === 8160 && Math.max(...m) === 90839, '2010 AK');
  r.r += 8160; r.o -= 8160; r.pct = (100 * 101091) / r.t; r.mar = (100 * (101091 - 90839)) / r.t; r.fix = 'f'; }
// 2020 AK: a demokrata előválasztás győztese (Gross) pártonkívüliként szerepel a FEC táblájában („N(D)/D”), a Clerk táblájában demokrata
fromClerk(sGet(2020, 'AK', false), 'S', [0, 191112, 162874], [146068, 191112, 16806], 'a demokrata jelölt címkéje');
{ // Mississippi pártcímke nélküli időközi választásai (2008, 2018): a FEC táblájában a jelöltek pártja „N”, ezért a szakaszolt sorban minden szavazat „egyéb”.
  // A pártcímke az egyetemi kiadás nyers szenátusi fájljából való: 2018 Hyde-Smith „republican”, Espy „democrat”; 2008 Wicker „republican”, Musgrove „no party affiliation” (egyéb marad).
  const ms = medslS.filter((x) => x.state_po === 'MS' && x.special === 'TRUE' && (x.year === '2008' || x.year === '2018')), cls = (x) => (x === 'democrat' ? 'D' : x === 'republican' ? 'R' : 'O');
  for (const y of [2008, 2018]) {
    const r = sGet(y, 'MS', true), q = ms.filter((x) => +x.year === y), v = (c) => sum(q.filter((x) => cls(x.party) === c).map((x) => +x.candidatevotes));
    must(r.raw === 'N' && r.w === 'R' && r.d === 0 && r.r === 0 && r.o === r.t && q.length === 2 && sum(q.map((x) => +x.candidatevotes)) === r.t, `${y} MS időközi: a kiinduló sor`);
    r.d = v('D'); r.r = v('R'); r.o = r.t - r.d - r.r; r.maj = r.d > 0 && r.r > 0; r.fix = 'c';
    must(Math.abs((r.pct * r.t) / 100 - r.r) < r.t * 6e-5, `${y} MS időközi: a nyertes szavazatai`);
  }
  must(sGet(2018, 'MS', true).r === 486769 && sGet(2018, 'MS', true).d === 420819 && sGet(2008, 'MS', true).r === 683409 && sGet(2008, 'MS', true).o === 560064 && !sGet(2008, 'MS', true).maj, 'MS időközi választások'); }
{ let n = 0; const low = [];
  for (const r of sAll) { const k = `${r.y}|${r.st}`, t = r.sp ? fecSenSp.get(k) ?? fecSen.get(k) : fecSen.get(k); if (r.src !== 'FEC' || !t) continue; n++; must(r.t <= 1.02 * t, `a szenátusi sor összege nagyobb a FEC összegénél: ${r.y} ${r.st}`); if (r.t > 0) low.push([r.t / t, `${r.y} ${r.st}${r.sp ? ' (időközi)' : ''}${r.run ? '*' : ''}`]); }
  low.sort((a, b) => a[0] - b[0]); say('szenátus: a sor összege a FEC összegének 97 %-a alatt (csillag: pótforduló; 2008 MS és WY: a FEC egy összegben közli a két választást): ' + low.filter((q) => q[0] < 0.97).map((q) => `${q[1]} ${(100 * q[0]).toFixed(1)}`).join(', '));
  must(n > 360, 'a FEC szenátusi összegeivel összevetett sorok száma: ' + n); say(`FEC-összegekkel összevetve: ${fecChecked} képviselőházi és ${n} szenátusi sor (egyik sem nagyobb a hivatalos összegnél)`); }
{ const [bad, n] = clerkCheck(sAll, 'S'); say(`szenátus 2016–2022: ${n} rendes verseny összevetve a Clerk tábláival; 2 pontnál nagyobb aránykülönbség: ${bad.join(', ') || '–'}`);
  must(n > 120 && bad.join() === '', 'a Clerk-táblától eltérő szenátusi sorok: ' + bad.join());
  const [bad2, n2] = medslCheck(sAll, medslS, 'S'); say(`szenátus 2012–2014: ${n2} rendes verseny összevetve az egyetemi kiadás nyers soraival; 2 pontnál nagyobb aránykülönbség: ${bad2.join(', ') || '–'}`);
  must(n2 > 60 && bad2.join() === '', 'az egyetemi kiadástól eltérő szenátusi sorok: ' + bad2.join()); }
for (const r of sAll) r.flip = !!r.held && r.held !== r.w;
// a nyertesek pártjának ellenőrzése a névsorral (a választás napján és két évvel később); a két eltérés később pártot váltó szenátor
{ const bad = [];
  for (const r of sAll) { if (r.add) continue; const ev = [...findSit(sitS, r.y, r.st, '', r.name), ...findSit(sitS, r.y + 2, r.st, '', r.name)]; if (ev.length && !ev.some((m) => pcls(m.party) === r.w)) bad.push(r.y + r.st); }
  must(bad.join() === '1992CO,2018AZ', 'szenátusi nyertesek pártja a névsor szerint: ' + bad.join()); }
// az időközi választások osztálya (2012-től): a nem a rendes időpontban kezdett mandátumú hivatalban lévő szenátor osztálya, különben az állam másik osztálya
const REG_START = { 1: 2, 2: 4, 3: 0 };
function specialClass(y, st) {
  const ms = sitS.get(y + '|' + st) ?? [], irr = [...new Set(ms.filter((m) => !(m.term_start.slice(5, 7) === '01' && (+m.term_start.slice(0, 4) - 1) % 6 === REG_START[+m.senate_class])).map((m) => +m.senate_class))];
  if (irr.length === 1) return irr[0];
  const other = [...new Set(ms.map((m) => +m.senate_class))].filter((c) => c !== regClass(y)); must(other.length === 1, `időközi választás osztálya: ${y} ${st}`); return other[0];
}
const SY = HY, sRows = sAll.filter((r) => r.y >= 2012).sort((a, b) => a.y - b.y || si(a.st) - si(b.st) || +a.sp - +b.sp), ss = { y: [], s: [], c: '', w: '', h: '', f: '', d: [], r: [], t: [] }, spCls = [];
for (const r of sRows) {
  must(!r.add, 'pótolt sor 2012 után'); const c = r.sp ? specialClass(r.y, r.st) : regClass(r.y); if (r.sp) spCls.push(r.y + r.st + c);
  if (r.sp && !r.held) { const h = (sitS.get(r.y + '|' + r.st) ?? []).filter((m) => +m.senate_class === c); if (h.length) { r.held = pcls(h[0].party); r.flip = r.held !== r.w; } }
  ss.y.push(SY.indexOf(r.y)); ss.s.push(si(r.st)); ss.c += c; ss.w += r.w; ss.h += r.held || '-'; ss.f += flag(r); ss.d.push(share(r.d, r.t)); ss.r.push(share(r.r, r.t)); ss.t.push(r.t);
}
must(spCls.join() === '2014HI3,2014OK3,2014SC3,2018MN2,2018MS2,2020AZ3,2020GA3,2022CA3,2022OK2,2024CA1,2024NE2', 'időközi szenátusi választások osztálya: ' + spCls.join());
must(sRows.length === 244, 'szenátusi versenyek 2012–2024: ' + sRows.length);
{ // a hivatalban lévők jelzői a szenátusi sorokban (2002–2022: a FEC „(I)” jelzője) – a képviselőházi meghatározással:
  //   2002 MN: a jelzett jelölt (11 381 szavazat) a választás napján nem szerepel az ülő szenátorok névsorában, az ülő szenátor (Barkley) nem indult; 2002 NH: Smith az előválasztáson kiesett (2 396 beírt szavazat);
  //   2004 WA: a hibás szakaszolt sor (lásd fent) a nyertest sem ismerte fel hivatalban lévőként
  const low = [];
  for (const r of sAll) { if (r.y < 2002 || r.y > 2022 || !r.incRan || r.incWon || !r.t || r.run) continue;
    const rows = fecC.filter((c) => +c.year === r.y && c.office === 'S' && c.state === r.st && c.incumbent === '1' && (c.term === 'unexpired') === r.sp); if (!rows.length) continue;
    const gv = (c) => (/^\d+$/.test(c.general_votes) ? +c.general_votes : 0);
    if (Math.max(sum(rows.filter((c) => c.combined_row !== '1').map(gv)), ...rows.filter((c) => c.combined_row === '1').map(gv)) < 0.1 * r.t) { low.push(`${r.y} ${r.st}`); r.incRan = false; } }
  must(low.join() === '2002 MN,2002 NH' && sGet(2002, 'MN', false).held === 'O' && !(sitS.get('2002|MN') ?? []).some((m) => m.last === 'Wellstone'), 'szenátus: a 10 % alatti jelzett jelöltek: ' + low.join());
  const wa = sGet(2004, 'WA', false); must(wa.incRan && !wa.incWon && wa.name === 'Murray, Patty' && fecC.some((c) => +c.year === 2004 && c.office === 'S' && c.state === 'WA' && c.incumbent === '1' && c.name === 'Murray, Patty'), '2004 WA: jelző'); wa.incWon = true;
  // a névsor próbája a rendes választásokra (lásd a képviselőházi (i) 6. pontot): a két évvel később ugyanabban az osztályban a ciklus elejétől ülő szenátor a választás napján is szenátor volt-e.
  // 1976–2000: pótolja az elírt jelöltnév miatt fel nem ismert szenátorokat (1978 IL: „Perey”, 1988 RI: „Chaffee”); 2002–2022: csak ellenőrzés – egyetlen eltérés 2008 DE
  // (a forrás nyertese az ülő Biden, a két évvel későbbi birtokos kinevezett mandátuma is januárban kezdődött: a FEC jelzője marad)
  const plusS = [], lateS = [];
  for (const r of sAll) { if (r.sp || r.add || r.y > 2022) continue; const cl = regClass(r.y), tag = `${r.y} ${r.st}`;
    const e = (sitS.get(r.y + 2 + '|' + r.st) ?? []).filter((m) => +m.senate_class === cl && m.term_start.startsWith(r.y + 1 + '-01')); if (e.length !== 1) continue;
    const sat = (sitS.get(r.y + '|' + r.st) ?? []).some((m) => m.bioguide === e[0].bioguide && m.term_start < eDay(r.y));
    if (sat === (r.incRan && r.incWon)) continue;
    if (r.y > 2000) lateS.push(tag); else { must(sat, 'szenátus: nem ülő nyertes hivatalban lévőként: ' + tag); plusS.push(tag); r.incRan = r.incWon = true; } }
  must(plusS.join() === '1978 IL,1988 RI' && lateS.join() === '2008 DE', `a névsor próbája a szenátusban: ${plusS.join()} | ${lateS.join()}`);
  { // 1988 CT: az ülő Weicker a forrásban elírt néven („Weicher”) veszített
    const r = sGet(1988, 'CT', false), q = csv(RAWS).filter((x) => x.year === '1988' && x.state_po === 'CT' && x.stage === 'gen' && x.candidate.trim() === 'Lowell P. Weicher, Jr.'); must(!r.incRan && !r.incWon && r.name === 'Joe Lieberman' && sitOne(1988, 'CT', 'Weicker').senate_class === '1' && q.length >= 1 && sum(q.map((x) => +x.candidatevotes)) > 0.4 * r.t, '1988 CT'); r.incRan = true; }
  const tally = range(2002, 2024, 2).map((y) => { const q = sAll.filter((r) => r.y === y && !r.add); return `${q.filter((r) => r.incRan).length}/${q.filter((r) => r.incRan && r.incWon).length}`; }).join(' ');
  const early = range(1976, 2000, 2).map((y) => { const q = sAll.filter((r) => r.y === y && !r.add); return `${q.filter((r) => r.incRan).length}/${q.filter((r) => r.incRan && r.incWon).length}`; }).join(' ');
  say(`szenátus, hivatalban lévők (indult/nyert) 1976–2000: ${early} (a névsor próbájával pótolva: 1978 IL, 1988 RI; tételesen: 1988 CT); 2002–2024: ${tally}; tételes javítás: 2002 MN, 2002 NH, 2004 WA`);
  must(early === '25/16 22/15 26/16 30/28 29/26 28/21 27/23 32/31 27/23 26/24 20/19 29/26 29/23', 'a hivatalban lévő szenátorok számai 1976–2000: ' + early);
  must(tally === '27/24 26/25 29/23 30/25 23/21 22/21 28/23 29/27 32/27 31/26 29/29 25/22', 'a hivatalban lévő szenátorok számai: ' + tally); }
for (const r of sAll) must(partyOk(r), `a nyertes pártjának szavazata kisebb a nyertesénél: ${r.y} ${r.st} (szenátus)`);
const sAgg = aggregate(sAll, YEARS);
// a javított szenátusi győztesszámok rögzített értékei (D, R, egyéb; rendes és azonos napi időközi versenyek együtt)
const S_LOCK = { 1976: [21, 11, 1], 1978: [15, 20, 0], 1980: [12, 22, 0], 1982: [20, 13, 0], 1984: [16, 17, 0], 1986: [21, 14, 0], 1988: [19, 14, 0], 1990: [18, 17, 0], 1992: [20, 15, 0], 1994: [14, 21, 0],
  1996: [13, 21, 0], 1998: [18, 16, 0], 2000: [19, 15, 0], 2002: [12, 22, 0], 2004: [15, 19, 0], 2006: [22, 9, 2], 2008: [20, 15, 0], 2010: [13, 25, 0], 2012: [23, 8, 2], 2014: [12, 24, 0], 2016: [12, 22, 0],
  2018: [22, 11, 2], 2020: [15, 20, 0], 2022: [16, 20, 0], 2024: [18, 15, 2] };
YEARS.forEach((y, k) => { must(sAgg.n[k] - sAgg.sp[k] === CLASS_SIZE[regClass(y)] && sAgg.D[k] + sAgg.R[k] + sAgg.O[k] === sAgg.n[k], 'szenátusi versenyek száma: ' + y);
  must([sAgg.D[k], sAgg.R[k], sAgg.O[k]].join() === S_LOCK[y].join(), `szenátusi győztesek ${y}: ${sAgg.D[k]}/${sAgg.R[k]}/${sAgg.O[k]}`); });
say(`szenátus: ${sAll.length} verseny (ebből időközi ${sum(sAgg.sp)}, szavazat nélkül pótolt ${sum(sAgg.so)}); átsorolva: ${reflag.join(', ')}; pótolva: ${added.join(', ')}; javítva: 1978 WY, 1984 KY, 2004 WA, 2006 CT, 2008 MS (időközi), 2010 AK, 2012 VT, 2018 MS (időközi), 2020 AK`);
// azonosítható harmadik párti és független győztesek
const oth = [...hReg.map((r) => ['H', r]), ...sAll.map((r) => ['S', r])].filter(([, r]) => r.w === 'O').sort((a, b) => a[1].y - b[1].y || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) || si(a[1].st) - si(b[1].st))
  .map(([o, r]) => { // a FEC „Vezetéknév, Keresztnév[, Jr.]” alakja természetes sorrendbe kerül
    const m = r.src === 'FEC' ? r.name.replace(/"/g, '').match(/^([^,]+),\s*(.+?)(?:,\s*(Jr\.|Sr\.|II|III))?$/) : null;
    return { o, y: r.y, s: si(r.st), d: num(r.di), n: m ? m[2] + ' ' + m[1] + (m[3] ? ' ' + m[3] : '') : r.name, p: r.raw }; });
say(`harmadik párti/független győztesek: ${oth.length} (${oth.map((x) => x.o + x.y + ST[x.s].usps).join(' ')})`);
const incStatus = (rows) => YEARS.map((y) => (rows.filter((r) => r.y === y && !r.add).every((r) => r.src === 'FEC') ? 'd' : 'e')).join('');

// ---------------------------------------------------------------- 6. A 2026-os választás (harmadlagos forrás: Wikipédia-változatok)
const P26 = (p) => (/^(Democratic|DFL)/.test(p) ? 'D' : /^Republican/.test(p) ? 'R' : p ? 'O' : '-');
const pct = (x) => (x === '' ? 0 : Math.round(10 * parseFloat(x)));
const NOTE = JSON.parse(fs.readFileSync(path.join(RS, 'facts-2026-notes.json'), 'utf8'));
const wS = csv(path.join(ER, 'wikipedia_senate_2026.csv')), wG = csv(path.join(ER, 'wikipedia_governors_2026.csv')), wH = csv(path.join(ER, 'wikipedia_house_2026.csv'));
// a második helyezett a forrásban „Név (Párt) 48.0%” alakban áll
const RU = (x) => { const m = x.match(/^(.+) \(([^()]+)\) (\d+(?:\.\d+)?)%$/); must(m, '2026-os szenátusi második helyezett: ' + x); return { u: P26(m[2]), q: pct(m[3]) }; };
const s26 = csv(path.join(RS, 'facts-federal-2026-data/senate_2026_elections.csv')).map((r) => ({ s: sn(r.state), c: +r.seat_class, sp: r.special === 'yes', n: r.winner, w: P26(r.winner_party), p: pct(r.winner_pct), i: P26(r.incumbent_party), re: r.incumbent_reelected === 'yes', ch: r.party_change !== '', ...RU(r.runner_up) }))
  .sort((a, b) => a.s - b.s || +a.sp - +b.sp);
must(s26.length === 35 && s26.filter((r) => r.w === 'D').length === 22 && s26.filter((r) => r.w === 'R').length === 13 && s26.filter((r) => r.ch).length === 9 && s26.every((r) => r.ch === (r.w !== r.i)), '2026-os szenátusi eredmény: 22 D, 13 R');
must(s26.every((r) => r.sp || r.c === regClass(2026)) && s26.filter((r) => r.sp).length === 2, '2026-os szenátusi osztályok');
let d26 = 0; for (const r of s26) { const w = wS.filter((x) => si(x.state) === r.s && (x.special === '1') === r.sp); must(w.length === 1 && w[0].winner_party === r.w, '2026-os szenátusi sor a két forrásban: ' + ST[r.s].usps); if (Math.abs(pct(w[0].winner_pct) - r.p) > 1) d26++;
  const c2 = (w[0].candidates.split('; ')[1] ?? '').match(/\(([^()]+)\) (\d+(?:\.\d+)?)$/);
  must(c2 && P26(c2[1]) === r.u && pct(c2[2]) === r.q && r.q > 0 && r.q < r.p && r.u !== r.w && Math.abs(r.p - r.q - pct(w[0].margin_pct)) <= 1, '2026-os szenátusi második helyezett a két forrásban: ' + ST[r.s].usps); }
must(JSON.stringify(NOTE.senate2027.seats) === '{"D":54,"I":2,"R":44}' && JSON.stringify(NOTE.senate2027.votes2026) === '{"D":40746640,"R":34009707,"I":1136615}', 'a 2026-os szenátusi összesítők a kutatási jegyzetben');
const gAll = csv(path.join(RS, 'facts-states-2026.governors.csv')), KIND = { state: 's', territory: 't', federal_district_mayor: 'm' };
const g26 = gAll.filter((r) => r.election_2026 === 'yes').map((r) => ({ s: si(r.abbr), k: KIND[r.kind], n: r.winner_2026, w: P26(r.winner_party), p: pct(r.winner_pct), u: P26(r.runner_up_party), q: pct(r.runner_up_pct),
  re: r.winner_status === 'incumbent re-elected', ch: /gain/.test(r.outcome), ro: /runoff/.test(r.outcome) })).sort((a, b) => a.s - b.s); // a forrás „hivatalban lévő” oszlopa 2026 decemberi állapot (Alaszkában és Hawaiin már az új kormányzó), ezért a pártváltást az eredmény szövege adja
{ const st = g26.filter((r) => r.k === 's'), keep = gAll.filter((r) => r.kind === 'state' && r.election_2026 !== 'yes'), cnt = (p) => st.filter((r) => r.w === p).length + keep.filter((r) => P26(r.incumbent_party) === p).length;
  must(g26.length === 40 && st.length === 36 && st.filter((r) => r.w === 'D').length === 24 && st.filter((r) => r.w === 'R').length === 12 && cnt('D') === 30 && cnt('R') === 20, '2026-os kormányzóválasztás: 24 D, 12 R; utána 30 D, 20 R');
  must(g26.every((r) => r.k && r.w !== '-' && r.p > 0 && !(r.re && r.ch)), 'kormányzói sorok');
  for (const w of wG) { const r = g26.find((x) => x.s === si(w.state)); must(r && r.w === w.winner_party, '2026-os kormányzói sor a két forrásban: ' + w.state); } }
const h26 = { d: new Array(N51).fill(0), r: new Array(N51).fill(0) };
for (const r of csv(path.join(RS, 'facts-federal-2026-data/house_2026_by_state.csv'))) { const i = si(r.st); h26.d[i] = +r.dem; h26.r[i] = +r.rep; must(+r.dem + +r.rep === +r.seats && +r.seats === seats.get(2020)[i], '2026-os képviselőházi helyek: ' + r.st); }
must(sum(h26.d) === 260 && sum(h26.r) === 175, '2026-os Ház: 260 D, 175 R');
{ const c = new Map(); for (const r of wH) { if (r.special === '1' || !IX.has(r.state) || si(r.state) >= N51 || si(r.state) === 8) continue; const k = r.state + r.winner_party; c.set(k, (c.get(k) ?? 0) + 1); }
  for (let i = 0; i < N51; i++) must((c.get(ST[i].usps + 'D') ?? 0) === h26.d[i] && (c.get(ST[i].usps + 'R') ?? 0) === h26.r[i], '2026-os képviselőházi helyek a körzeti táblából: ' + ST[i].usps); }
must(NOTE.house2026.seats.D === 260 && NOTE.house2026.seats.R === 175 && JSON.stringify([NOTE.house2026.votes, NOTE.house2026.pct]) === '[{"D":67308741,"R":50342101,"I":862764},{"D":56.3,"R":42.1,"I":0.7}]' && NOTE.house2026.turnout_pct_eligible === 48.8, 'a 2026-os képviselőházi összesítők a kutatási jegyzetben');
say(`2026: szenátus 35 verseny (22 D, 13 R; a két forrás győztesaránya ${d26} sorban tér el 0,1 pontnál jobban), kormányzó ${g26.length} választás (36 állam: 24 D, 12 R), Ház 260 D / 175 R`);

// ---------------------------------------------------------------- 7. Félidős mérleg, részvétel, mércék
const midRows = csv(path.join(ER, 'midterm_seat_change_wikipedia.csv')).filter((r) => +r.year >= 1946);
const mid = { y: midRows.map((r) => +r.year), pp: midRows.map((r) => P26(r.president_party)).join(''), hc: midRows.map((r) => +r.house_change), sc: midRows.map((r) => +r.senate_change),
  hb: midRows.map((r) => +r.house_before), ha: midRows.map((r) => +r.house_after), sb: midRows.map((r) => +r.senate_before), sa: midRows.map((r) => +r.senate_after) };
const B = J(path.join(ER, 'benchmarks.json'));
{ const h = mid.hc.slice(0, 20), s = mid.sc.slice(0, 20), ms = B.midterm.summary_1946_2022, near = (x, t) => Math.abs(x - t) <= 0.0501;
  must(mid.y.length === 21 && mid.y[0] === 1946 && mid.y[20] === 2026 && mid.y.every((y, i) => y === 1946 + 4 * i), 'félidős évek');
  must(near(sum(h) / 20, ms.house_mean) && median(h) === ms.house_median && Math.min(...h) === ms.house_min && Math.max(...h) === ms.house_max && near(sum(s) / 20, ms.senate_mean) && median(s) === ms.senate_median, 'félidős összesítők a mércékkel');
  must(mid.hc[20] === -45 && mid.sc[20] === -9 && mid.ha[20] === 175 && mid.sa[20] === 44, '2026-os félidős sor'); }
// az idézett (harmadlagos) tábla ellenőrzése a csomag saját, hivatalos forrású képviselőházi győztesszámaival 1978–2026:
// a választás utáni helyszám mindenütt egyezik, kivéve 2006-ot, ahol az idézett tábla 199-et ír a megnyert 202 hely helyett;
// a 2006-os sor ezért a hivatalos eredményből áll (232 → 202, −30), a javítást az `fx` lista jelzi
{ const own = (y, p) => (y === 2026 ? { D: 260, R: 175 }[p] : hAgg[p][YEARS.indexOf(y)]), diffA = [], diffC = [];
  mid.hw = mid.y.map((y, i) => (y >= 1978 ? own(y, mid.pp[i]) - own(y - 2, mid.pp[i]) : null));
  mid.y.forEach((y, i) => { if (y < 1978) return; if (mid.ha[i] !== own(y, mid.pp[i])) diffA.push(`${y}:${mid.ha[i]}≠${own(y, mid.pp[i])}`); if (mid.hc[i] !== mid.hw[i]) diffC.push(`${y}:${mid.hc[i]}≠${mid.hw[i]}`); });
  must(diffA.join() === '2006:199≠202' && diffC.join() === '2006:-32≠-30,2010:-63≠-64', `félidős tábla a hivatalos győztesszámokkal: ${diffA.join()} | ${diffC.join()}`);
  const i = mid.y.indexOf(2006); must(mid.pp[i] === 'R' && own(2004, 'R') === 232 && sum(h26.r) === 175 && sum(h26.d) === 260, 'a 2006-os félidős sor javítása');
  mid.hb[i] = 232; mid.ha[i] = 202; mid.hc[i] = -30; mid.fx = [2006];
  // a szenátusi oszlop épségellenőrzése: az elnök pártjának nettó helyváltozása a csomag szenátusi soraiból (nyert − vesztett hely a választás napi birtokoshoz képest) legfeljebb 1-gyel tér el az idézett értéktől
  // (az eltérés oka az azonos napi rendes és időközi választás kétszeri számítása, illetve a választás utáni pártváltás)
  const sd = []; mid.y.forEach((y, k) => { if (y < 1978 || y > 2024) return; const p = mid.pp[k], q = sAll.filter((r) => r.y === y), net = q.filter((r) => r.w === p && r.held && r.held !== p).length - q.filter((r) => r.held === p && r.w !== p).length;
    must(Math.abs(net - mid.sc[k]) <= 1, `szenátusi félidős változás ${y}: idézett ${mid.sc[k]}, a sorokból ${net}`); if (net !== mid.sc[k]) sd.push(`${y}: ${mid.sc[k]} / ${net}`); });
  must(sd.length === 4, 'szenátusi félidős eltérések száma: ' + sd.join('; ')); say('félidős tábla, Szenátus: az idézett változás és a csomag soraiból számolt nettó pártváltás eltérése (idézett / számolt): ' + sd.join('; '));
  say('félidős tábla: az idézett helyszámok 1978–2026 között egyeznek a csomag győztesszámaival, kivéve 2006 (idézett 231→199, −32; hivatalos 232→202, −30: javítva) és 2010 (idézett −63 a választás előtti 256 helyhez, a győztesszámok szerint −64)'); }
// a csomag javított összesítői és a felderítő (javítatlan sorokból számolt) évenkénti mércéi: a körzeti kilengés szórása és átlaga, a 20 pontnál nagyobb különbségű versenyek száma
{ let dSd = 0, dMean = 0, dM20 = 0;
  YEARS.forEach((y, k) => { const b = B.house.by_year[y]; must((hAgg.swn[k] === 0) === (b.district_swing_sd === null), 'körzeti kilengés számíthatósága: ' + y);
    if (hAgg.swn[k]) { dSd = Math.max(dSd, Math.abs(hAgg.sw[k] / 10 - b.district_swing_sd)); dMean = Math.max(dMean, Math.abs(hAgg.swm[k] / 10 - b.district_mean_swing_dem2p)); }
    dM20 = Math.max(dM20, Math.abs(hAgg.m20[k] - b.margin_gt20_share * (435 - hAgg.nov[k]))); });
  must(dSd <= 0.25 && dMean <= 0.15 && dM20 <= 1.5, `a körzeti kilengés és a mércék eltérése: ${dSd} / ${dMean} / ${dM20}`);
  const ir = sum(hAgg.ir), iw = sum(hAgg.iw), fr = sum(YEARS.map((y, k) => hAgg.fl[k] / 435)) / YEARS.length, op = sum(YEARS.map((y, k) => (435 - hAgg.ir[k]) / 435)) / YEARS.length, hs = B.house.summary;
  must(Math.abs(iw / ir - hs.inc_reelect_rate_all) < 0.0025 && Math.abs(op - hs.open_seat_share_mean) < 0.0065 && Math.abs(fr - hs.flip_rate_mean) < 0.004, `képviselőházi összesítő mércék a javított sorokból: ${iw / ir} ${op} ${fr}`);
  say(`mércék a javított sorokból: újraválasztási arány ${(iw / ir).toFixed(4)} (mérce ${hs.inc_reelect_rate_all}), pártváltási arány ${fr.toFixed(4)} (${hs.flip_rate_mean}), nyílt helyek ${op.toFixed(4)} (${hs.open_seat_share_mean}); körzeti kilengés legnagyobb eltérése: szórás ${dSd.toFixed(2)}, átlag ${dMean.toFixed(2)} pont`); }
const tk = Object.keys(B.turnout.by_year).map(Number).sort((a, b) => a - b), tv = tk.map((y) => B.turnout.by_year[y]);
const turn = { y: tk, k: tv.map((v) => (/^pres/i.test(v.type) ? 'P' : 'M')).join(''), b: tv.map((v) => v.ballots_highest_office ?? 0), vap: tv.map((v) => v.cps_voting_age_pop_thousands ?? 0),
  p: tv.map((v) => Math.round(10 * (v.votes_per_vap_pct ?? 0))), sr: tv.map((v) => Math.round(10 * (v.cps_self_reported_voted_pct_of_vap ?? 0))), sc: tv.map((v) => Math.round(10 * (v.cps_self_reported_voted_pct_of_citizens ?? 0))) };
must(turn.b[tk.indexOf(2024)] === 155238302 && turn.p[tk.indexOf(2024)] === 596 && tk.every((y, i) => (y % 4 === 0) === (turn.k[i] === 'P')), 'részvételi sor');
// a számláló a csomag saját összege: elnökválasztási évben az állami elnöki szavazatok, félidős évben a (javított) képviselőházi szavazatok összege;
// a szakaszolt sortól 2006 (a TX-22 és NJ-13 körzetben a rendes választáshoz olvadt időközi szavazatok: 201 917), 2018 (ME-02: az első kör 289 624 szavazata helyett a zárókör 281 371 szavazata)
// és 1992, 1996, 2000 (az elnökválasztási összegekből levont üres szavazólapok és elírás) tér el
{ const own = tk.map((y) => (y % 4 === 0 ? sum(pres.t.slice(presY.indexOf(y) * N51, (presY.indexOf(y) + 1) * N51)) : hAgg.vt[YEARS.indexOf(y)]));
  const cut = new Map([[2006, 201917], [2018, 289624 - 281371]]); for (const [y, , v] of presAdj) cut.set(y, (cut.get(y) ?? 0) + v);
  must(tk.every((y, i) => turn.b[i] - own[i] === (cut.get(y) ?? 0)) && [...cut.keys()].sort().join() === '1992,1996,2000,2006,2018', 'részvételi számlálók a csomag összegeivel');
  const p = own.map((b, i) => Math.round(b / turn.vap[i])); must(tk.every((y, i) => p[i] === turn.p[i] || (cut.has(y) && p[i] <= turn.p[i] && turn.p[i] - p[i] <= 4)) && turn.vap.every((v) => v > 0), 'részvételi arányok');
  turn.b = own; turn.p = p; }
function prune(v) {
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return v.length && v.every((x) => typeof x === 'number') ? v : undefined;
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) { if (/^(by_year|_note|note)$/.test(k)) continue; const p = prune(x); if (p !== undefined && !(typeof p === 'object' && !Array.isArray(p) && !Object.keys(p).length)) o[k] = p; } return o; }
  return undefined;
}
// évenkénti mércesor oszlopos alakban: { y: [évek], kulcs: [értékek] }; a hiányzó érték null
const byYear = (o) => { const ys = Object.keys(o).map(Number).sort((a, b) => a - b), keys = [...new Set(ys.flatMap((y) => Object.keys(o[y])))], out = { y: ys }; for (const k of keys) out[k] = ys.map((y) => o[y][k] ?? null); return out; };
const bench = { house: prune(B.house.summary), senate: prune(B.senate.summary), midterm: prune(B.midterm.summary_1946_2022),
  presStates: { ...prune(B.president_states.summary), byYear: byYear(B.president_states.by_year) }, presCounties: { byYear: byYear(B.president_counties.by_year) }, turnout: prune(B.turnout.summary),
  splitTicket: prune(B.split_ticket), primaries: prune(B.primaries) };
// a képviselőházi és szenátusi összesítő mércék közül öt a csomag saját (javított) soraiból újraszámolva: a hivatalban lévők újraválasztási aránya (összesen és évenkénti szélsőértékek),
// a pártváltási arány (évenkénti átlag és szélsőértékek) és a nyílt helyek aránya (évenkénti átlag); a szakaszolt értékektől való eltérés korlátos (lásd az ellenőrzést)
{ const r4 = (x) => Math.round(1e4 * x) / 1e4, mean = (a) => sum(a) / a.length;
  const redo = (A, b, tol, lab) => { const n = (k) => (A.n ? A.n[k] : 435), so = (k) => (A.so ? A.so[k] : 0), rate = YEARS.map((y, k) => A.iw[k] / A.ir[k]), fl = YEARS.map((y, k) => A.fl[k] / n(k)), op = YEARS.map((y, k) => (n(k) - so(k) - A.ir[k]) / (n(k) - so(k)));
    const v = { inc_reelect_rate_all: r4(sum(A.iw) / sum(A.ir)), inc_reelect_rate_range: [r4(Math.min(...rate)), r4(Math.max(...rate))], flip_rate_mean: r4(mean(fl)), flip_rate_range: [r4(Math.min(...fl)), r4(Math.max(...fl))], open_seat_share_mean: r4(mean(op)) };
    const dif = Object.entries(v).map(([k, x]) => Math.max(...[x].flat().map((z, i) => Math.abs(z - [b[k]].flat()[i]))));
    say(`${lab} mércék újraszámolva: ${Object.entries(v).map(([k, x]) => `${k} ${[x].flat().join('–')} (szakaszolt: ${[b[k]].flat().join('–')})`).join('; ')}`);
    must(dif.every((d, i) => d <= tol[i]), `${lab} mércék eltérése a szakaszolt értékektől: ${dif.map((d) => d.toFixed(4)).join(' ')}`);
    Object.assign(b, v); };
  redo(hAgg, bench.house, [0.0025, 0.003, 0.004, 0.02, 0.0065], 'képviselőházi');
  redo(sAgg, bench.senate, [0.003, 0.001, 0.005, 0.002, 0.009], 'szenátusi'); }
// a többi összesítő mérce is a csomag saját, javított soraiból: különbségeloszlás, egyéb pártok aránya, a kétpárti országos kilengés szórása, félidős mérleg, részvétel, az elnökválasztás és a Szenátus eltérő győztese
{ const r2 = (x) => Math.round(100 * x) / 100, r1 = (x) => (Math.sign(x) * Math.round(10 * Math.abs(x))) / 10, r3 = (x) => Math.round(1000 * x) / 1000, mean = (a) => sum(a) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / a.length); };
  const dist = (v) => { const a = v.slice().sort((x, y) => x - y), q = (p) => r2(a[Math.min(a.length - 1, Math.floor(p * a.length))]); return { n: a.length, p10: q(0.1), p25: q(0.25), median: q(0.5), p75: q(0.75), p90: q(0.9), mean: r2(mean(a)) }; };
  const diffs = [], put = (b, k, v, tol, lab) => { const o = b[k]; must(o !== undefined, 'nincs ilyen mérce: ' + lab + '.' + k);
    for (const f of typeof v === 'object' ? Object.keys(v) : ['']) { const x = f ? v[f] : v, y = f ? o[f] : o; if (f !== 'n') must(Math.abs(x - y) <= tol, `mérce eltérése: ${lab}.${k}${f ? '.' + f : ''}: ${x} / ${y}`); if (x !== y) diffs.push(`${lab}.${k}${f ? '.' + f : ''} ${y}→${x}`); } b[k] = v; };
  for (const [rows, A, b, lab, tol] of [[hReg, hAgg, bench.house, 'house', 0.3], [sAll, sAgg, bench.senate, 'senate', 0.7]]) { const v = rows.filter((r) => r.t > 0);
    put(b, 'margin_distribution_all_years', dist(v.map((r) => r.mar)), tol, lab); put(b, 'margin_distribution_2012_2024', dist(v.filter((r) => r.y >= 2012).map((r) => r.mar)), tol, lab);
    put(b, 'other_party_vote_share_mean', r2(mean(YEARS.map((y, k) => (100 * A.vo[k]) / A.vt[k]))), 0.5, lab); }
  { const d = YEARS.map((y, k) => (100 * hAgg.vd[k]) / (hAgg.vd[k] + hAgg.vr[k])); put(bench.house, 'national_two_party_swing_sd_between_elections', r2(sd(d.slice(1).map((x, k) => x - d[k]))), 0.05, 'house'); }
  { const h = mid.hc.slice(0, 20), t = mid.sc.slice(0, 20), v = { house_mean: r1(mean(h)), house_median: median(h), house_sd: r1(sd(h)), house_min: Math.min(...h), house_max: Math.max(...h), house_loss_share: r3(h.filter((x) => x < 0).length / 20),
      senate_mean: r1(mean(t)), senate_median: median(t), senate_min: Math.min(...t), senate_max: Math.max(...t), senate_loss_share: r3(t.filter((x) => x < 0).length / 20) };
    for (const [k, x] of Object.entries(v)) put(bench.midterm, k, x, 0.11, 'midterm'); }
  { const m = (c) => mean(turn.p.filter((_, i) => turn.k[i] === c)) / 10; put(bench.turnout, 'presidential_mean_votes_per_vap', r1(m('P')), 0.11, 'turnout'); put(bench.turnout, 'midterm_mean_votes_per_vap', r1(m('M')), 0.11, 'turnout'); put(bench.turnout, 'midterm_to_presidential_ratio', r3(m('M') / m('P')), 0.003, 'turnout'); }
  for (const y of presY) { const q = sAll.filter((r) => r.y === y && !r.sp), k = presY.indexOf(y), n = q.filter((r) => r.w !== (pres.d[k * N51 + si(r.st)] > pres.r[k * N51 + si(r.st)] ? 'D' : 'R')).length;
    must(q.length === CLASS_SIZE[regClass(y)], 'rendes szenátusi versenyek: ' + y); put(bench.splitTicket.senate_vs_president_same_year, y, { senate_races: q.length, split_with_president: n, share: r3(n / q.length) }, 1, 'splitTicket'); }
  // a FEC-jelzésű hivatalban lévők közül az előválasztás után általános választási szavazat nélkül maradók száma: a szakaszolt kulcs rövidítve (az oka nincs kódolva)
  for (const o of Object.values(bench.primaries.congress_incumbents_fec)) for (const k of Object.keys(o)) if (k.startsWith('no_general_ballot_after_primary')) { const v = o[k]; delete o[k]; o.no_general_ballot_after_primary = v; }
  say('további mércék a csomag soraiból (szakaszolt→új): ' + diffs.join('; ')); }
// két együttjárási mérce az állami sorokból (a szakaszolt mércék között nincs): a szenátusi és az elnökválasztási kétpárti demokrata arány államok közötti korrelációja (félidős évben az előző elnökválasztáshoz mérve),
// illetve az állami elnökválasztási arány korrelációja a 4, 8, … évvel korábbival (51 egység, súlyozatlan)
{ const r3 = (x) => Math.round(1000 * x) / 1000, mean = (a) => sum(a) / a.length, two = (k) => range(0, N51 - 1, 1).map((i) => pres.d[k * N51 + i] / (pres.d[k * N51 + i] + pres.r[k * N51 + i]));
  const corr = (a, b) => { const ma = mean(a), mb = mean(b); return sum(a.map((x, i) => (x - ma) * (b[i] - mb))) / Math.sqrt(sum(a.map((x) => (x - ma) ** 2)) * sum(b.map((x) => (x - mb) ** 2))); };
  const share = presY.map((y, k) => two(k)), o = { y: YEARS.slice(), n: [], corr: [] }, raw = [];
  for (const y of YEARS) { const p = share[presY.indexOf(y % 4 === 0 ? y : y - 2)], q = sAll.filter((r) => r.y === y && !r.sp && !r.add && r.d > 0 && r.r > 0); o.n.push(q.length); raw.push(corr(q.map((r) => r.d / (r.d + r.r)), q.map((r) => p[si(r.st)]))); o.corr.push(r3(raw[raw.length - 1])); }
  must(o.n.every((n) => n >= 25 && n <= 34) && o.corr.every((x) => x > -1 && x < 1), 'szenátusi–elnökválasztási együttjárás: ' + o.n.join());
  const per = [[1976, 1988], [1990, 2000], [2002, 2012], [2014, 2024]]; bench.senatePresCorr = { byYear: o, periods: per.flat(), period_mean: per.map(([a, b]) => r3(mean(raw.filter((_, k) => YEARS[k] >= a && YEARS[k] <= b)))) };
  const lags = range(4, 48, 4), v = lags.map((L) => presY.flatMap((y, i) => (presY.includes(y + L) ? [corr(share[i], share[presY.indexOf(y + L)])] : [])));
  // ugyanez a főváros nélkül (50 állam): a főváros egyoldalú aránya a hosszú időközök átlagát erősen megemeli
  const DCI = si('DC'), noDC = (a) => a.filter((_, i) => i !== DCI), v50 = lags.map((L) => presY.flatMap((y, i) => (presY.includes(y + L) ? [corr(noDC(share[i]), noDC(share[presY.indexOf(y + L)]))] : [])));
  bench.presStates.lagCorr = { units: 51, mean50: v50.map((a) => r3(mean(a))), lag: lags, pairs: v.map((a) => a.length), mean: v.map((a) => r3(mean(a))), min: v.map((a) => r3(Math.min(...a))), max: v.map((a) => r3(Math.max(...a))) };
  say(`szenátusi–elnökválasztási korreláció évenként: ${YEARS.map((y, k) => `${y} ${o.corr[k]} (${o.n[k]})`).join('; ')}; időszakonként ${per.map((a, k) => a.join('–') + ' ' + bench.senatePresCorr.period_mean[k]).join('; ')}; állami korreláció ${lags.map((L, k) => `${L} év: ${bench.presStates.lagCorr.mean[k]}`).join('; ')}`); }
{ const q = bench.presStates.byYear, r2 = (x) => Math.round(100 * x) / 100, fixY = new Set(presAdj.map((a) => a[0]));
  must(q.y.join() === presY.join(), 'az elnökválasztási mércesor évei');
  // az országos arányok a javított állami táblából; a felderítő értékeitől csak a javított években (1992, 1996, 2000) térhetnek el
  q.y.forEach((y, k) => { const n = natPres.get(y), mine = { total_votes: n.t, dem_pct: r2((100 * n.d) / n.t), rep_pct: r2((100 * n.r) / n.t), other_pct: r2((100 * (n.t - n.d - n.r)) / n.t) };
    for (const [f, v] of Object.entries(mine)) { must(fixY.has(y) ? Math.abs(v - q[f][k]) <= (f === 'total_votes' ? 450000 : 0.45) : Math.abs(v - q[f][k]) <= (f === 'total_votes' ? 0 : 0.011), `elnökválasztási mérce ${f} ${y}: ${v} / ${q[f][k]}`); q[f][k] = v; }
    must(q.states_D[k] + q.states_R[k] === N51 && q.states_D[k] === range(0, N51 - 1, 1).filter((i) => pres.d[k * N51 + i] > pres.r[k * N51 + i]).length, 'az elnökválasztási mércesor a csomag állami táblájával: ' + y);
    // az állami különbségek száma (5 pont alatt, 20 pont fölött) a javított összegekkel is ugyanaz
    const mar = range(0, N51 - 1, 1).map((i) => (100 * Math.abs(pres.d[k * N51 + i] - pres.r[k * N51 + i])) / pres.t[k * N51 + i]);
    must(mar.filter((x) => x < 5).length === q.states_margin_lt5[k] && mar.filter((x) => x > 20).length === q.states_margin_gt20[k] && Math.abs(mar.slice().sort((a, b) => a - b)[25] - q.median_state_margin[k]) <= 0.011, 'állami különbségek száma és mediánja: ' + y); });
  bench.presStates.other_pct_range = [Math.min(...q.other_pct), Math.max(...q.other_pct)];
  const c = bench.presCounties.byYear; must(c.y.join() === '2000,2004,2008,2012,2016,2020,2024' && c.units.every((u) => u > 3100 && u < 3160) && c.source.every((x) => typeof x === 'string' && x.length < 40), 'megyei mércesor'); }
say(`félidős sor 1946–2026 (${mid.y.length}), részvétel ${tk[0]}–${tk[tk.length - 1]} (${tk.length} év; hiányzik: ${range(tk[0], tk[tk.length - 1], 2).filter((y) => !tk.includes(y)).join() || '–'}), mércék ${JSON.stringify(bench).length} bájt`);

// ---------------------------------------------------------------- 8. A 2026-os tagállami népszavazások
const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const BK = ['ref', 'init', 'veto', 'conv', 'auto'], TOPICS = ['tax', 'welfare', 'health', 'edu', 'labor', 'env', 'guns', 'repro', 'immig', 'justice', 'vote', 'civil', 'gov', 'fin', 'oth'];
// témakód a cím kulcsszavaiból (becslés): az első illeszkedő szabály dönt
const RULES = [['repro', /abortion|reproductive/], ['gov', /vote requirement for (constitutional amendments|ballot initiatives)|single-subject|initiative and referendum|initiated constitutional amendments|citizen-initiated|constitutional convention|plain language|publication requirements/],
  ['justice', /bail|pardon|prison|fentanyl|trafficking|crime victims|marsy|drug cartels|photo traffic enforcement|district attorney|marijuana/], ['guns', /firearm|bear arms/], ['immig', /homeland security|immigra/],
  ['vote', /voter identification|voter id\b|citizenship (voting )?requirement|citizenship voting|ranked-choice|primary elections?|voter registration|redistrict|congressional map|campaign (contribution|finance)|public financing of election|political spending|voting rights|mail-in ballots|voter list/],
  ['civil', /same-sex|marriage|equal protection|preferential treatment|discrimination|sex requirement|sex verification|sex or gender|restrooms|places of worship|prayer|star-spangled|english as official/],
  ['tax', /\btax|tabor|fees on miles|revenue limit|homestead/], ['health', /medicaid|health ?care|health centers|immunolog/], ['edu', /school|education|students|regents|teachers/],
  ['labor', /minimum wage|collective bargaining|civil service|retirement system/], ['welfare', /housing|homebuyer|veteran|senior citizen|lot size/],
  ['env', /environment|conservation|natural (gas|resources)|hunt and fish|wildfire|watershed|drinking water|nature for all/],
  ['fin', /bond (measure|issue)|economic development|budget stabilization|investment fund|trust fund|\bfund\b/],
  ['gov', /judge|judicial|justices|court|governor|gubernatorial|legislat|veto|term limits|assessor|probate|recall|vacanc|commission|county|sheriff|public records/]];
const bmRows = csv(path.join(RS, 'facts-states-2026.ballot-measures-2026.csv')).map((r, k) => {
  const i = si(r.abbr), title = r.measure.replace(/^Washington, D\.C\., /, ''), cut = title.indexOf(', ');
  let head = cut < 0 ? '' : title.slice(0, cut), body = cut < 0 ? title : title.slice(cut + 2);
  if (head.startsWith(ST[i].name + ' ')) head = head.slice(ST[i].name.length + 1);
  if (!(head.length <= 40 && head.split(' ').length <= 5 && /^([0-9]+[A-Z]?|[A-Z]{1,3}|[A-Z]{1,3}-?[0-9]+)$/.test(head.split(' ').pop()))) { head = ''; body = title; }
  const m = r.date.match(/([A-Z][a-z]{2})[a-z]*\.? (\d{1,2})/) ?? r.date.match(/^\d{4}-(\d\d)-(\d\d)/); must(m, 'népszavazás dátuma: ' + r.date);
  const mo = MON[m[1]] ?? +m[1], day = +m[2]; must(mo >= 1 && mo <= 12 && day >= 1 && day <= 31 && /2026/.test(r.date), 'népszavazás dátuma: ' + r.date);
  const kind = /^Legislat/.test(r.origin) || r.origin === 'Bond Issue' ? 'ref' : r.origin === 'Citizens' ? 'init' : r.origin === 'Veto Referendum' ? 'veto' : /^Automatic/i.test(r.origin) ? (/Constitutional Convention/.test(title) ? 'conv' : 'auto') : '';
  must(kind && (r.status === 'Approved' || r.status === 'Failed') && r.yes_pct !== '', 'népszavazási sor: ' + r.measure);
  const lc = body.toLowerCase(), topic = (RULES.find(([, re]) => re.test(lc)) ?? ['oth'])[0];
  const con = /Amendment/.test(title) || r.amends_constitution === '1' ? 1 : 0, bond = /\bBond\b/.test(title) || r.origin === 'Bond Issue' ? 2 : 0;
  return { k, s: i, dt: mo * 100 + day, kind, topic, fl: con + bond, res: r.status === 'Approved' ? 1 : 0, yes: Math.round(10 * +r.yes_pct), id: head };
}).sort((a, b) => a.s - b.s || a.k - b.k);
must(bmRows.length === 164 && bmRows.filter((r) => r.res).length === 102 && new Set(bmRows.map((r) => r.s)).size === 41, 'a 2026-os népszavazások száma (164; 102 elfogadott; 41 terület)');
{ const c = (f) => { const m = new Map(); for (const r of bmRows) m.set(f(r), (m.get(f(r)) ?? 0) + 1); return [...m.entries()].sort().map((e) => e.join(':')).join(' '); };
  say(`népszavazások: 164 sor; típus: ${c((r) => r.kind)}; téma: ${c((r) => r.topic)}; megnevezés nélkül ${bmRows.filter((r) => !r.id).length}; alkotmánymódosítás ${bmRows.filter((r) => r.fl & 1).length}; több mint 50% igen mellett elbukott: ${bmRows.filter((r) => !r.res && r.yes > 500).length}`);
  say('  megnevezések: ' + [...new Set(bmRows.map((r) => r.id.replace(/[0-9]+[A-Z]?$|[A-Z]{1,3}$/, '#')).filter(Boolean))].sort().join(' | ')); }

// ---------------------------------------------------------------- kimenet
notes.push(
  'ec: a NARA „Others/Other” oszlopa „*” néven egyetlen sor; 2016-ban 7 elektor más jelöltre szavazott (304–227–7); pártkód csak a győztesnél és a fő ellenfélnél van (a NARA jelölése szerint)',
  'ec.sa = 0: a NARA táblájában szereplő, de szavazatot nem adó vagy be nem számított állam (1864, 1868, 1872)',
  'app: az oszlopok összege az évtized közben felvett államok helyeit is tartalmazza (1950: 437); 1920-ban nem volt új kiosztás (az 1910-es sor ismétlődik)',
  'pres: 1976–2000 között az összes szavazat a nyers jelöltsorok összege az üres és érvénytelen szavazólapok sorai nélkül (New York 1992, 1996, 2000; Massachusetts, Nevada 2000; Iowa, Wisconsin 1992), Nebraska 2000-es elírt összege javítva; a levonásokat a pres.fx lista tartalmazza; New York 1976-os összege egy 143 037 szavazatos, megnevezés nélküli „Other” sort is tartalmaz, amelyről nem dokumentálható, hogy érvényes szavazat-e',
  'house/senate: az összes szavazat a felsorolt jelöltek szavazatainak összege a szórvány beírt szavazatok sorai nélkül (2002–2022 között a nem pótfordulós képviselőházi sorok együtt a FEC körzeti összegeinek 99,9 %-át adják; a legnagyobb hiány 2020 WA-10: 15 %); a D és R arány ennek ezreléke; a pótfordulóban eldőlt verseny (jelző: 8) a pótforduló szavazatait tartalmazza',
  'house: 27 MEDSL-pártcímke javítva a hivatalban lévők névsorából (1976–1998), 2006 TX-22 és NJ-13 a FEC körzeti összege szerint szétválasztva; a Clerk táblájából, illetve az egyetemi kiadásból javítva: 2012 NM-02 és 2014 IN-03 (a győztes szavazata), 2018 AK és 2020 AK (a demokrata jelölt címkéje), 2018 WI-04 (felcserélt cellák), 2022 CA-02 (pártcímke), 2024 VT és NY-05 (szakaszolási hiba); 2018 ME-02 és 2024 ME-02 a rangsorolásos számlálás zárókörének szavazataival (jelző: 8), 2022 ME-02 és 2022 AK az első kör szavazataival; 2018 NC-09 eredményét nem hitelesítették (jelző: 32); 2020 MI-10 előző birtokosa a választás napi párt szerint R (a névsor a ciklus végi pártot közli)',
  'senate: 1980 ND és 1986 NC rendes választása a forrásból hiányzik (csak a mandátum számít, szavazat nélkül); 2002 MO és 2020 AZ időközi; 1978 WY, 1984 KY, 2004 WA, 2006 CT, 2010 AK, 2012 VT, 2020 AK javítva; Mississippi pártcímke nélküli időközi választásain (2008, 2018) a pártot az egyetemi kiadás adja (2008-ban a vesztes jelölt ott is párt nélküli: egyéb)',
  'agg: 1976–2000 között a pártonkénti szavazatösszeg a forrás pártcímkéit követi (fúziós és keresztjelölések miatt becslés)',
  'inc (hagg.ir, iw; sagg.ir, iw; house.f, senate.f 1–2. bitje): hivatalban lévő az, aki a választás napján ülő tagként az általános választás (pótfordulós sorban a pótforduló) jelöltje; az előválasztáson kiesett, az általános választáson 10 % alatt maradt tag nem számít indulónak; versenyenként egy jelző (két ülő tag versenye egy indulás és egy győzelem). 2002–2022: a FEC jelzője, a választás napi névsor alapján javítva – 2002-ben 28 New York-i körzet jelzője az összevont sorokból; képviselőház: 2002 HI-02, TX-32, VT; 2006 CA-50; 2008 LA-06, MD-04, MS-01; 2010 FL-21; 2014 LA-05, MI-11; 2016 FL-26, KS-01, NH-01, OH-08; 2018 NY-14, OH-12, PA-02, TX-27; 2020 CA-25, MD-07, NY-27; 2022 PA-12; szenátus: 2002 MN, NH; 2004 WA. 1976–2000 és 2024: a jelöltek névegyeztetése az állam ülő tagjainak névsorával (becslés); 1976–2000-ben a két évvel későbbi névsor próbájával tételesen javítva (a képviselőházban 57 fel nem ismert győztes pótolva, 15 nem ülő – névrokon vagy aznapi időközi választáson nyertes – törölve, további 13 sor tételesen javítva; a szenátusban 1978 IL, 1988 RI, 1988 CT pótolva), 2024-ben WI-08 (aznapi időközi választás) javítva; az elírt nevű vesztes tagok felismerése nem teljes körűen igazolható',
  'hagg.fl, house.h: az egyetlen képviselős Montana (1994, 1996) és Dél-Dakota (1988–1992) birtokosa a névsorból pótolva; a pártváltás és az előző birtokos azonos körzetszám szerint értendő (betöltetlen hely nem számít pártváltásnak); az újraosztás utáni első választáson (1982, 1992, 2002, 2012, 2022) és az évtized közbeni átrajzolások után (pl. Pennsylvania 2018, Georgia 2024) a körzetszám más területet jelölhet, ezért a pártváltások száma ott felülbecsült',
  'hagg.sw, swm, swn: körzeti kilengés az előző választáshoz képest azonos körzetszám szerint (az évtized közbeni átrajzolást nem szűri): becslés; 1976-ban és az újraosztás utáni első választáson nem számítható (swn = 0)',
  'y26: minden 2026-os érték harmadlagos forrásból (Wikipédia-változatok) származik; a Ház demokrata szavazatösszege ugyanazon az oldalon 67 308 741 és 67 308 751 alakban is szerepel',
  'turn: a számláló elnökválasztási évben az elnöki szavazatok összege, félidős évben a képviselőházi szavazatok összege a szavazatszámmal rendelkező körzetekben (alulról becsli a részvételt); a nevező a CPS szavazókorú népessége (nem állampolgárokkal együtt); 2022-re nincs adat',
  'mid: harmadlagos forrás idézett táblája; a 2006-os képviselőházi sor a hivatalos eredményből áll (232 → 202, −30), mert az idézett tábla (231 → 199, −32) ellentmond a megnyert 202 helynek; hw: a változás a csomag saját győztesszámaiból (1978–2026)',
  'bench: kalibrációs célok, nem hivatalos statisztikák; a csomag saját, javított soraiból számolva: house, senate (a szenátusnál az időközi választásokkal együtt; az évenkénti arányok egyszerű átlaga), midterm (1946–2022), turnout, az elnökválasztási sor országos értékei, splitTicket.senate_vs_president_same_year (rendes versenyek), senatePresCorr (a szenátusi és az elnökválasztási kétpárti demokrata arány államok közötti korrelációja; félidős évben az előző elnökválasztáshoz; period_mean az évek egyszerű átlaga) és presStates.lagCorr (az állami arány korrelációja a lag évvel későbbivel); az előkészítés szakaszolt soraiból átvéve: presCounties (a 2020-as és 2024-es érték sajtóból gyűjtött forráson alapul), a tagállami szenátusi küldöttségek megosztottsága és a primaries (no_general_ballot_after_primary: a FEC-jelzésű hivatalban lévők közül az előválasztás után általános választási szavazat nélkül maradók száma, ok nélkül)',
  'bm.topic: a cím kulcsszavaiból képzett becslés; bm.id: a hivatalos megnevezés (pl. Amendment 1), ha a forrás megadja',
);
const out = {
  meta: { v: 1, asOf: '2026-12-30', sources: [
    { id: 'nara', pub: 'National Archives and Records Administration', title: 'Electoral College Results 1789–2024', url: 'https://www.archives.gov/electoral-college/results', got: '2026-12-30', lic: 'public domain (U.S. federal work)', kind: 'official' },
    { id: 'census-app', pub: 'U.S. Census Bureau', title: '2020 Census Apportionment Results; historical apportionment tables 1789–2020; 2020 priority values', url: 'https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/', got: '2026-12-30', lic: 'public domain (U.S. federal work)', kind: 'official' },
    { id: 'fec', pub: 'Federal Election Commission', title: 'Federal Elections 2002–2022 (House, Senate), Federal Elections 2004–2024 (President)', url: 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/', got: '2026-12-30', lic: 'public domain (U.S. federal work)', kind: 'official' },
    { id: 'clerk', pub: 'Clerk of the U.S. House of Representatives', title: 'Statistics of the Presidential and Congressional Election 2024', url: 'https://clerk.house.gov/member_info/electionInfo/', got: '2026-12-30', lic: 'public domain (U.S. federal work)', kind: 'official' },
    { id: 'medsl', pub: 'MIT Election Data and Science Lab', title: 'U.S. House, Senate and President constituency returns 1976–2018 (GitHub edition; source: Clerk of the House)', url: 'https://github.com/MEDSL/constituency-returns', got: '2026-12-30', lic: 'no licence file in the repository (Dataverse editions: CC0, unverified)', kind: 'academic' },
    { id: 'legislators', pub: 'unitedstates/congress-legislators', title: 'Members of Congress in office on each general election day 1976–2024 (derived)', url: 'https://github.com/unitedstates/congress-legislators', got: '2026-12-30', lic: 'CC0 1.0', kind: 'academic' },
    { id: 'cps', pub: 'U.S. Census Bureau', title: 'Current Population Survey, Voting and Registration historical time series, table A-1', url: 'https://www2.census.gov/programs-surveys/cps/tables/time-series/voting-historical-time-series/a1.xlsx', got: '2026-12-30', lic: 'public domain (U.S. federal work)', kind: 'official' },
    { id: 'wp-senate26', pub: 'Wikipedia', title: '2026 United States Senate elections (revision 1394001959)', url: 'https://en.wikipedia.org/w/index.php?title=2026_United_States_Senate_elections&oldid=1394001959', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wp-house26', pub: 'Wikipedia', title: '2026 United States House of Representatives elections (revision 1393874362)', url: 'https://en.wikipedia.org/w/index.php?title=2026_United_States_House_of_Representatives_elections&oldid=1393874362', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wp-gov26', pub: 'Wikipedia', title: '2026 United States gubernatorial elections (revision 1393674492)', url: 'https://en.wikipedia.org/w/index.php?title=2026_United_States_gubernatorial_elections&oldid=1393674492', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wp-midterm', pub: 'Wikipedia', title: 'United States midterm election (revision 1391222867)', url: 'https://en.wikipedia.org/w/index.php?title=United_States_midterm_election&oldid=1391222867', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
    { id: 'wp-ballot26', pub: 'Wikipedia', title: '2026 United States ballot measures', url: 'https://en.wikipedia.org/wiki/2026_United_States_ballot_measures', got: '2026-12-30', lic: 'CC BY-SA 4.0', kind: 'tertiary' },
  ], status: {}, notes },
  ec: { ...ec, c: encStrs(cNames), cp: encStrs(cParty), cv: encInts(cEv), v: encStrs(vNames), vv: encInts(vEv), ss: encInts(sS), sa: encInts(sA), sk: encInts(sK), sc: encInts(sC), sv: encInts(sV), svk: encInts(sVK), svc: encInts(sVC), svv: encInts(sVV),
    fix: ecFix, an: { y: encInts(anom.map((a) => a[0]), { delta: true }), s: encInts(anom.map((a) => a[1])), k: encStrs(anom.map((a) => a[2])) }, src: 'nara' },
  ea: { ...ea, e: encInts(eaFlat), src: 'nara' },
  app: { c: appC, size: appC.map((c) => sum(seats.get(c))), s: encInts(appC.flatMap((c) => seats.get(c))), pc: popC, p: encInts(popC.flatMap((c) => pops.get(c))),
    pr: encInts(prio.map((r) => sn(r.state))), pv: encInts(prio.map((r) => Math.round(+r.priority_value))), src: 'census-app' },
  pres: { y: presY, d: encInts(pres.d), r: encInts(pres.r), t: encInts(pres.t), o3: encInts(pres.o3), o3n: encInts(pres.o3n), names: presNames, fx: presAdj.flat(), src: presSrc },
  house: { y: HY, w: hs.w, h: hs.h, f: hs.f, d: encInts(hs.d), r: encInts(hs.r), t: encInts(hs.t), fr: frRows, src: HY.map((y) => (y === 2024 ? 'clerk' : 'fec')) },
  senate: { y: SY, yi: encInts(ss.y), s: encInts(ss.s), c: ss.c, w: ss.w, h: ss.h, f: ss.f, d: encInts(ss.d), r: encInts(ss.r), t: encInts(ss.t), src: SY.map((y) => (y === 2024 ? 'clerk' : 'fec')) },
  hagg: { ...hAgg, inc: incStatus(hReg), src: YEARS.map((y) => (y <= 2000 ? 'medsl' : y === 2024 ? 'clerk' : 'fec')) },
  sagg: { ...sAgg, inc: incStatus(sAll), src: YEARS.map((y) => (y <= 2000 ? 'medsl' : y === 2024 ? 'clerk' : 'fec')) },
  oth: { o: oth.map((x) => x.o).join(''), y: oth.map((x) => x.y), s: oth.map((x) => x.s), d: oth.map((x) => x.d), n: encStrs(oth.map((x) => x.n)), p: encStrs(oth.map((x) => x.p)) },
  y26: {
    sen: { s: s26.map((r) => r.s), c: s26.map((r) => r.c).join(''), w: s26.map((r) => r.w).join(''), i: s26.map((r) => r.i).join(''), p: s26.map((r) => r.p), u: s26.map((r) => r.u).join(''), q: s26.map((r) => r.q), f: s26.map((r) => (r.sp ? 1 : 0) + (r.re ? 2 : 0) + (r.ch ? 4 : 0)),
      n: encStrs(s26.map((r) => r.n)), votes: [40746640, 34009707, 1136615], comp27: [54, 44, 2], src: 'wp-senate26' },
    gov: { s: g26.map((r) => r.s), k: g26.map((r) => r.k).join(''), w: g26.map((r) => r.w).join(''), p: g26.map((r) => r.p), u: g26.map((r) => r.u).join(''), q: g26.map((r) => r.q),
      f: g26.map((r) => (r.re ? 2 : 0) + (r.ch ? 4 : 0) + (r.ro ? 8 : 0)), n: encStrs(g26.map((r) => r.n)), src: 'wp-gov26' },
    house: { d: h26.d, r: h26.r, seats: [260, 175], votes: [67308741, 50342101, 862764], share: [563, 421, 7], turnout: 488, src: 'wp-house26' },
  },
  mid: { ...mid, src: 'wp-midterm' },
  turn: { ...turn, src: 'cps' },
  bench,
  bm: { s: encInts(bmRows.map((r) => r.s)), dt: encInts(bmRows.map((r) => r.dt)), k: encInts(bmRows.map((r) => BK.indexOf(r.kind))), tp: encInts(bmRows.map((r) => TOPICS.indexOf(r.topic))), fl: encInts(bmRows.map((r) => r.fl)),
    res: bmRows.map((r) => r.res).join(''), yes: encInts(bmRows.map((r) => r.yes)), id: encStrs(bmRows.map((r) => r.id)), kinds: BK, topics: TOPICS, src: 'wp-ballot26' },
};
// státusz oszloponként: a tábla alapértéke, a felsorolt oszlopoknál felülírva (a harmadlagos forrású táblák „doc” státusza a tábla `src` azonosítójával együtt érvényes)
const ST_DEF = { bench: 'est', hagg: 'mixed', sagg: 'mixed' };
const ST_OVR = { 'pres.t': 'mixed', 'mid.hw': 'mixed', 'mid.hc': 'mixed', 'mid.hb': 'mixed', 'mid.ha': 'mixed', 'house.f': 'mixed', 'senate.c': 'mixed', 'senate.f': 'mixed', 'bm.tp': 'est', 'bm.fl': 'est', 'turn.p': 'mixed', 'hagg.sw': 'est', 'hagg.swm': 'est', 'hagg.swn': 'est', 'hagg.y': 'doc', 'sagg.y': 'doc', 'hagg.n': 'doc', 'sagg.n': 'doc', 'sagg.sp': 'doc' };
for (const [t, tab] of Object.entries(out)) {
  if (t === 'meta') continue;
  const walk = (pre, o) => { for (const [k, v] of Object.entries(o)) { if (k === 'src') continue; const key = pre + '.' + k;
    if (v && typeof v === 'object' && !Array.isArray(v) && !('e' in v && 'n' in v && 'd' in v) && (t === 'y26' || t === 'ec') && pre === t) walk(key, v); else out.meta.status[key] = ST_OVR[key] ?? ST_DEF[t] ?? 'doc'; } };
  walk(t, tab);
}
const bytes = write('elections.json', out, 230000);
for (const [k, v] of Object.entries(out)) say(`  ${k}: ${JSON.stringify(v).length} bájt`);
console.log(report.join('\n'));
console.log(`kész: elections.json ${bytes} bájt (keret 230000)`);
