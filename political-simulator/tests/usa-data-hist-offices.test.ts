import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { cpus, loadavg } from 'node:os';
import { iso, parseDay } from '../src/core/calendar.ts';
import { nameKey } from '../src/usa/namekey.ts';
import { nameForms } from '../src/usa/pack.ts';
import { HIST_OFFICES_FLAG_HU, histMayorCells, histOfficeNames, histOfficePeople, histOfficerCells, histOfficerPendingCells, histOfficesCoverage, histOfficesMeta, histOfficesSource, histOfficesSourcesOf, mayorChosenBy, mayorChosenBySource } from '../src/usa/pack-hist-offices.ts';
import { histStarts } from '../src/usa/pack-history.ts';
import * as D from '../src/usa/data.ts';

const DAYS = histStarts().map((s) => s.day), file = readFileSync(new URL('../data/usa/hist-offices.json', import.meta.url), 'utf8');
// a közös névsor alapja a két régi személytár; az új személyek ezek után következnek
const BASE = D.fedPersonCount() + D.statePersonCount() - D.realMerged().length, NEW = new Map(histOfficePeople().map((p) => [p.key, p]));
const nameOf = (key: string): string => { const p = NEW.get(key); if (p) return p.name; const g = D.realByKey(key); assert.ok(g >= 0 && g < BASE, 'feloldatlan kulcs: ' + key); return D.realAt(g).name; };
const mayor = (y: number, geoid: string) => histMayorCells(DAYS[y])[D.cityHeads().findIndex((c) => c.geoid === geoid)], officer = (y: number, st: string, kind: string) => histOfficerCells(DAYS[y]).find((o) => o.st === D.stIdx(st) && o.kind === kind)!;

test('fejléc, keret, források, jelzők; más napra nincs sor', () => {
  assert.ok(Buffer.byteLength(file) <= 330000); assert.ok(!file.includes('\n') && !/\/tmp\/|\/home\//.test(file));
  const m = histOfficesMeta(), ids = new Set(m.sources.map((s) => s.id)); assert.equal(m.asOf, '2026-12-31');
  for (const s of m.sources) assert.ok(s.pub && s.title && s.lic && s.url.startsWith('https://') && ['official', 'academic', 'tertiary'].includes(s.kind), s.id);
  for (const c of Object.keys(m.status)) { assert.equal(m.status[c], 'doc'); const l = histOfficesSourcesOf(c + '.x'); assert.ok(l.length && l.every((x) => ids.has(x)), c); }
  assert.equal(histOfficesSource('nincs'), null); assert.equal(histOfficesSource('wp-1389527053')!.url, 'https://en.wikipedia.org/w/index.php?oldid=1389527053');
  for (const f of [histMayorCells, histOfficerCells, histOfficerPendingCells]) { assert.equal(f(DAYS[0] + 1).length, 0); assert.equal(f(D.START_DAY).length, 0); }
  const used = new Set<string>(); for (const d of DAYS) for (const c of [...histMayorCells(d), ...histOfficerCells(d), ...histOfficerPendingCells(d)]) { for (const f of c.flag) { assert.ok(HIST_OFFICES_FLAG_HU[f]?.length > 5, f); used.add(f); } for (const s of c.src) assert.ok(histOfficesSource(s), s); }
  assert.deepEqual(Object.keys(HIST_OFFICES_FLAG_HU).filter((k) => !used.has(k)), []);
});

test('teljes rács: minden cella megvan, vagy kifejezetten ismeretlen; a kezdetek a kezdőnapig dokumentáltak, a pontosságuk megmarad', () => {
  for (const d of DAYS) {
    const M = histMayorCells(d), O = histOfficerCells(d); assert.deepEqual(M.map((c) => c.row), [...Array(982).keys()]); assert.deepEqual(O.map((c) => c.st + c.kind), [...Array(56).keys()].flatMap((s) => ['LG', 'AG', 'SS', 'TR', 'AU', 'SP'].map((k) => s + k)));
    const holds = new Set<string>();
    for (const c of [...M, ...O]) {
      const held = c.status === 'held'; assert.equal(held, c.key !== ''); if (held) { assert.ok(nameOf(c.key).includes(' ')); assert.ok(!holds.has(c.key), 'két hivatal egy napon: ' + c.key); holds.add(c.key); }
      assert.equal(c.since.length, { d: 10, m: 7, y: 4, '': 0 }[c.sincePrec]); assert.ok(c.since <= iso(d)); assert.equal(c.since === '', c.gradeSince === ''); assert.ok(c.party === '' || (held && D.partyCode(c.party)), c.party);
      if (!held) assert.equal(c.party, ''); assert.ok('octdu'.includes(c.grade) && (c.gradeSince === '' || 'tdu'.includes(c.gradeSince))); if (c.status === 'u') assert.deepEqual([c.grade, c.since, c.n, c.src.length], ['u', '', 0, 0]); else assert.ok(c.src.length >= 1 && c.n >= 1);
    }
    for (const c of O) { if (c.since && c.status !== 'held') assert.equal(c.status, 'vacant'); assert.equal(c.status === 'u', c.flag.includes('no_rule_cell')); assert.equal(c.attributed !== '', c.party === 'NP' && c.attributed !== ''); if (c.lab) assert.equal(c.party, 'O'); }
    for (const c of M) assert.equal(c.title === '' || c.status === 'held', true);
  }
});

test('lefedettség: a kutatási összesítő számai, a tíz megbízott vezető nélkül', () => {
  // officers/coverage.csv és mayors/coverage.csv (held + acting = két forrás + egy forrás)
  const C = DAYS.map(histOfficesCoverage); assert.deepEqual(C.map((c) => c.officers), [[211, 1, 111, 8], [207, 2, 113, 9], [209, 2, 112, 8], [209, 1, 113, 8], [208, 2, 113, 8]].map(([held, vacant, appointed, none]) => ({ held, vacant, appointed, none, u: 5 })));
  const acting = DAYS.map((d) => histMayorCells(d).filter((c) => c.flag.includes('acting_not_stored')).length); assert.deepEqual(acting, [0, 2, 1, 3, 4]);
  assert.deepEqual(C.map((c, i) => c.mayors.held + acting[i]), [415, 745, 813, 820, 817]); assert.deepEqual(C.map((c, i) => c.mayors.u - acting[i]), [567, 237, 169, 162, 165]);
  assert.deepEqual(C.map((c, i) => c.mayors.top150u - histMayorCells(DAYS[i]).filter((x) => x.row < 150 && x.flag.includes('acting_not_stored')).length), [17, 4, 3, 5, 3]);
  assert.deepEqual(histOfficesCoverage(1), { officers: { held: 0, vacant: 0, appointed: 0, none: 0, u: 0 }, mayors: { held: 0, u: 0, top150u: 0 } });
});

test('kézzel ellenőrzött sorok', () => {
  const ny = mayor(0, '3651000'); assert.deepEqual([nameOf(ny.key), ny.party, ny.since, ny.n, ny.title], ['Rudy Giuliani', 'R', '1994-01-01', 4, 'polgármester']);
  const bo = mayor(1, '2507000'); assert.deepEqual([nameOf(bo.key), bo.since, bo.sincePrec], ['Thomas Menino', '1993', 'y']); assert.equal(mayor(1, '3755000').since, '2001-12');
  assert.deepEqual(officer(0, 'NJ', 'LG').status, 'none'); assert.deepEqual([officer(0, 'FL', 'SS').key, officer(0, 'FL', 'SP').key, officer(0, 'FL', 'AU').rule], ['H001035', 'C001111', 'exec.comp']); assert.equal(officer(1, 'FL', 'AU').status, 'none');
  const vill = officer(1, 'MP', 'LG'); assert.deepEqual([nameOf(vill.key), vill.party, vill.lab], ['Timothy Villagomez', 'O', 'Covenant']); const gu = officer(2, 'GU', 'AG'); assert.equal(gu.party, 'NP');
  // betöltetlen tisztség: nincs megnevezett személy
  assert.deepEqual(DAYS.flatMap((d) => histOfficerCells(d).filter((c) => c.status === 'vacant').map((c) => `${iso(d).slice(0, 4)} ${D.stInfo(c.st).usps} ${c.kind} ${c.since}`.trim())), ['2001 ID LG 2001-01-03', '2009 AZ SS 2009-01-21', '2009 NY LG', '2017 CA AG', '2017 LA TR', '2021 CA SS', '2025 FL AG', '2025 OH LG 2025-01-21']);
  assert.deepEqual(DAYS.flatMap((d) => histOfficerPendingCells(d).map((p) => [D.stInfo(p.st).usps, p.kind, nameOf(p.key), iso(p.decided), p.flag[0]])), [['CA', 'SS', 'Shirley Weber', '2020-12-22', 'subject_to_confirmation'], ['FL', 'AG', 'James Uthmeier', '2025-01-16', 'announced_intention']]);
  // a mai választási mód: 140 közvetlen, 25 testületi, 15 évente változó
  const n: Record<string, number> = {}; for (let i = 0; i < 982; i++) { const c = mayorChosenBy(i); n[c] = (n[c] ?? 0) + 1; assert.equal(c === '', mayorChosenBySource(i) === ''); if (c) assert.ok(histOfficesSource(mayorChosenBySource(i))); } assert.deepEqual(n, { '': 802, voters: 140, council: 25, council_yearly: 15 });
});

test('új személyek: kulcsképzés, egyediség, névalakok; a meglévő sorszámok változatlanok', () => {
  const L = histOfficePeople(), keys = new Set(L.map((p) => p.key)), names = new Set(histOfficeNames()); assert.equal(L.length, 2344); assert.equal(keys.size, L.length); assert.equal(L.filter((p) => p.wikidata).length, 1283);
  const packQ = new Set<string>(), packK = new Set<string>(); for (let g = 0; g < BASE; g++) { packK.add(D.realKey(g)); if (D.realAt(g).wikidata) packQ.add(D.realAt(g).wikidata); }
  const used = new Set(DAYS.flatMap((d) => [...histMayorCells(d), ...histOfficerCells(d)].map((c) => c.key))), pack = new Set([...D.realNames(), ...names].map(nameKey));
  L.forEach((p, i) => { assert.equal(p.row, i); assert.match(p.key, /^(Q\d+|x[0-9a-f]{8})$/); assert.ok(!packK.has(p.key) && !packQ.has(p.key), p.key); assert.equal(p.wikidata, p.key[0] === 'Q' ? p.key : ''); assert.ok(p.name.trim() === p.name && p.name.length > 3 && !/[\d(|]/.test(p.name) && p.st >= 0 && p.st < 56, p.name); assert.doesNotMatch(p.name, /^(mayor|dr|hon|rev|mr|mrs|ms|the honorable)\b\.?\s/i); for (const f of nameForms(p.name)) assert.ok(names.has(f), f); assert.ok(used.has(p.key), 'hivatal nélküli személy: ' + p.name); if (nameKey(p.name)) assert.ok(pack.has(nameKey(p.name))); });
  // a hash-kulcs a csomag képzése szerint: névkulcs|0|tisztség@nap|egység
  const fnv = (s: string): string => { let h = 0x811c9dc5; for (const c of Buffer.from(s, 'latin1')) { h ^= c; h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }, ben = officer(0, 'MS', 'TR'); assert.equal(ben.key, 'x' + fnv(`marshall bennett|0|TO:MS@${parseDay('1988-01-01')}|MS`));
  assert.deepEqual([D.fedPersonCount(), D.statePersonCount(), BASE], [2310, 9050, 11217]); assert.equal(D.realKey(BASE - 3), 'x' + D.realKey(BASE - 3).slice(1)); assert.deepEqual([D.realAt(BASE - 2).name, D.realAt(BASE - 1).name], ['Cal Hendrick', 'Sarah Chapman']);
});

test('pártok: az életrajz évszámos pártadata a kezdőnapra, nem a későbbi állapot', () => {
  const at = (y: number, geoid: string, party: string, flag = 'party_dated'): void => { const c = mayor(y, geoid); assert.equal(c.party, party, `${y} ${geoid}`); assert.ok(c.flag.includes(flag), `${y} ${geoid} ${c.flag}`); };
  for (const y of [1, 2]) { at(y, '4419180', 'R'); at(y, '2555745', 'D'); } for (const y of [1, 2, 3]) at(y, '3539380', 'D'); for (const y of [2, 3]) at(y, '2684000', 'I');
  at(2, '5584250', 'R'); at(2, '1207875', 'R'); at(3, '1207875', 'I'); at(4, '2622000', 'I'); at(0, '3240000', 'D'); at(1, '3651000', 'I'); at(1, '1245000', 'D');
  // a váltás évszáma a kezdőnap éve, napja nincs: a párt nem dokumentált
  for (const [y, g] of [[1, '3240000'], [3, '3251800'], [3, '4269000'], [3, '5584250']] as const) at(y, g, '', 'party_conflict');
  let n = 0; for (const d of DAYS) n += histMayorCells(d).filter((c) => c.flag.includes('party_dated')).length; assert.equal(n, 16);
});

test('névalakok: a források írásmódjai is a valós nevek között vannak', () => {
  const S = new Set(D.realNames().map((n) => nameKey(n) || n)); for (const n of ['Allan Lance', 'George B. "Jeb" Spaulding', 'James D. "Buddy" Caldwell', 'Lera Catharine Cox', 'Salo Ale', 'Don McCay', 'Don McKay', 'Marilyn Howard']) assert.ok(S.has(nameKey(n) || n), n);
});

test('egyezés a mai táblával: aki a 2025-ös kezdőnap óta van hivatalban, ugyanaz a személy', () => {
  const d = DAYS[4], O = histOfficerCells(d), M = histMayorCells(d); let n = 0; const diff: string[] = [];
  for (const o of D.stateOfficers()) { if (o.start < 0 || o.start > d) continue; const c = O[o.st * 6 + ['L', 'A', 'S', 'T', 'U'].indexOf(o.kind)]; if (!c.key) continue; assert.equal(c.key, D.realKey(D.giOfState(o.person))); n++; if (c.since !== iso(o.start).slice(0, c.since.length)) diff.push(`${D.stInfo(o.st).usps} ${o.kind}`); }
  assert.equal(n, 143); assert.deepEqual(diff.sort(), ['CA S', 'MP A', 'MS A', 'MS S', 'ND A']);
  let m = 0; D.cityHeads().forEach((h, i) => { if (h.person < 0 || h.start < 0 || h.start > d || !M[i].key) return; assert.equal(M[i].key, D.realKey(D.giOfState(h.person)), h.geoid); m++; }); assert.equal(m, 359);
});

test('egyezés a szabálytáblával: minden tisztségviselői cella minden kezdőnapon', () => {
  let n = 0; for (const d of DAYS) for (const c of histOfficerCells(d)) { if (c.status === 'u') continue; const v = (k: string) => D.ruleAt(c.st, k, d)!.v, s = c.status === 'vacant' ? 'held' : c.status, w = `${iso(d)} ${D.stInfo(c.st).usps} ${c.kind}`; n++;
    if (c.kind === 'LG') { const e = v('gov.lg') !== 1 || v('gov.lg.elect') === 'n' ? 'none' : v('gov.lg.elect') === 'x' ? 'appointed' : 'held'; assert.equal(s, e, w); assert.ok(c.rule.startsWith('gov.lg')); }
    else assert.equal(s, { e: 'held', a: 'appointed', l: 'appointed', x: 'none' }[v(c.rule) as 'e'], w); }
  assert.equal(n, 1655);
});

test('nincs szabad szöveg, élő személyről szóló jegyzet vagy kezdőnap utáni kezdet az adatrészben', () => {
  const o = JSON.parse(file) as { meta: unknown; ppl: { n: { d: string } } }, rest = JSON.stringify({ ...o, meta: 0, ppl: { ...o.ppl, n: 0 } }); for (const f of Object.values(HIST_OFFICES_FLAG_HU)) assert.doesNotMatch(f, /130 nap|következő hónap|később/); assert.doesNotMatch(rest, /other_name_soon|later_article|vacant_in_dated/); assert.doesNotMatch(rest, /resign|died|death|convict|arrest|wife|husband|widow|son of|2025-02-17|2021-01-29/i);
  for (const p of histOfficePeople()) assert.doesNotMatch(p.name, /acting|interim|vacant|unknown/i);
  // megbízott vezető és eldöntetlen jelölt nincs a betöltők között
  assert.equal(mayor(4, '0653000').status, 'u'); assert.equal(mayor(4, '3611000').status, 'u'); assert.equal(mayor(3, '0600884').status, 'u');
});

test('lusta visszafejtés: a betöltés semmit nem fejt vissza, az első hívások gyorsak', () => {
  const code = `const o = globalThis.atob; let n = 0; globalThis.atob = (x) => { n++; return o(x); }; const H = await import(${JSON.stringify(new URL('../src/usa/pack-hist-offices.ts', import.meta.url).href)}); const at = n, t = {};
    for (const f of ['histMayorCells', 'histOfficerCells', 'histOfficePeople']) { const c = process.cpuUsage(); H[f](${DAYS[4]}); const e = process.cpuUsage(c); t[f] = (e.user + e.system) / 1000; } console.log(JSON.stringify({ at, t }));`;
  // processzoridő, legfeljebb tizenöt futás legjobbja: terhelt gépen a hidegindítás ideje erősen szór (mért értékek: README-hist-offices.md 6. rész)
  const best: Record<string, number> = {}; for (let k = 0; k < 15 && (k < 3 || Object.values(best).some((x) => x > 10)); k++) { const p = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }); assert.equal(p.status, 0, p.stderr); const r = JSON.parse(p.stdout) as { at: number; t: Record<string, number> }; assert.equal(r.at, 0); for (const f of Object.keys(r.t)) best[f] = Math.min(best[f] ?? 1e9, r.t[f]); }
  // a határ 10 ms; ha a gép minden magjára egynél több futó folyamat jut, a processzoridő is nyúlik (a hívás idejének nagy része a frissen betöltött adat utáni szemétgyűjtés): akkor 15 ms
  const limit = loadavg()[0] > cpus().length ? 15 : 10; for (const f of Object.keys(best)) assert.ok(best[f] <= limit, `${f}: ${best[f].toFixed(1)} ms`);
});
