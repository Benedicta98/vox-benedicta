import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayOf, iso, weekday } from '../src/core/calendar.ts';
import {
  FED_RULE_KEYS, RULE_CODES_HU, RULE_FRACTION_HU, RULE_GROUPS, RULE_KEYS, RULE_UNITS, SUCCESSION_HU, clotureCounts, congressionalPrimaryDates, debtLimitAt, debtLimitHistory,
  fedRuleAt, fedRuleCell, fedRuleChanges, fedRuleKeys, fedRuleRefs, fedRuleValue, fundingGaps, impeachmentTrials, institutionalRules, isFedRuleKey, isStRuleKey, mapAttempts,
  midDecadeMaps, nominatingContests, presidentialContestDates, ruleDate, ruleFraction, ruleGrade, ruleLabel, ruleMeasures2026, ruleSource, ruleStateIndex, ruleStates, rulesMeta,
  sameWeekdayInYear, shutdowns, stRuleAt, stRuleCell, stRuleChanges, stRuleColumn, stRuleKeys, stRuleProofs, stRuleValue, successionOrder, vetoCounts,
} from '../src/usa/pack-rules.ts';
import type { FedRuleKey, RuleKeyDef, RuleValue, StRuleKey } from '../src/usa/pack-rules.ts';

const U = ruleStates();
const ix = (usps: string): number => { const i = ruleStateIndex(usps); assert.ok(i >= 0, 'nincs ilyen egység: ' + usps); return i; };
const S50 = U.filter((u) => !['DC', 'AS', 'GU', 'MP', 'PR', 'VI'].includes(u));
const val = (usps: string, key: StRuleKey): RuleValue | null => stRuleCell(ix(usps), key).v;
/** Azok az egységek (a közös sorrendben), ahol a cellának van értéke és teljesíti a feltételt; `among` szűkíti a kört. */
const where = (key: StRuleKey, ok: (v: RuleValue) => boolean, among: string[] = U): string[] => { const c = stRuleColumn(key); return among.filter((u) => { const v = c[ix(u)]; return v !== null && ok(v); }); };
const day = (s: string): number => { const [y, m, d] = s.split('-').map(Number); return dayOf(y, m, d); };
const at = (usps: string, key: StRuleKey, d: string): [RuleValue, string] => { const a = stRuleAt(ix(usps), key, day(d)); return [a.v, a.status]; };
const fat = (key: FedRuleKey, d: string): [RuleValue, string] => { const a = fedRuleAt(key, day(d)); return [a.v, a.status]; };
const d2 = (d: number | null): string | null => (d === null ? null : iso(d));
const RAW = JSON.parse(readFileSync(new URL('../data/usa/rules.json', import.meta.url), 'utf8')) as { st: { t: string; dom: { d: string } }; fed: { t: string; dom: { d: string } }; ss: number[][] };

test('amerikai szabályok: méret, fejléc, források', () => {
  const bytes = readFileSync(new URL('../data/usa/rules.json', import.meta.url)).length;
  assert.ok(bytes <= 150000, `rules.json ${bytes} bájt, a keret 150 000`);
  const m = rulesMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  assert.equal(m.sources.length, 73);
  assert.equal(new Set(m.sources.map((s) => s.id)).size, 73);
  assert.deepEqual([...new Set(m.sources.map((s) => s.kind))].sort(), ['academic', 'official', 'tertiary']); assert.equal(ruleSource('cl')?.kind, 'academic');
  assert.ok(m.sources.every((s) => s.pub.length > 2 && s.title.length > 2 && s.got >= '2026-11-01' && s.got <= '2026-12-31' && s.lic.length >= 3));
  // a keresési összefoglalóknak nincs megnyitott oldala, ezért címe sincs; minden más forrás https-címmel áll
  assert.deepEqual(m.sources.filter((s) => !s.url.startsWith('https://')).map((s) => [s.id, s.url, s.kind]), [['wsG', '', 'tertiary'], ['wsE', '', 'tertiary'], ['wsF', '', 'tertiary'], ['wsH', '', 'tertiary']]);
  // a Wikipedia és a keresési jegyzetek harmadlagos források; a Book of the States a tagállami kormányok szövetségének kiadványa
  assert.ok(m.sources.filter((s) => s.pub === 'Wikipedia' || s.id === 'rs26' || s.id.startsWith('ws')).every((s) => s.kind === 'tertiary'));
  assert.equal(ruleSource('bos21')?.kind, 'official'); assert.equal(ruleSource('crs-IF11907')?.kind, 'official'); assert.equal(ruleSource('nincs'), undefined);
  assert.ok(Object.values(m.status).every((s) => s === 'doc' || s === 'est' || s === 'mixed'));
  for (const k of stRuleKeys()) assert.ok(m.status['st.' + k], 'hiányzó státusz: st.' + k);
  for (const k of fedRuleKeys()) assert.equal(m.status['fed.' + k], fedRuleCell(k).status, 'szövetségi státusz: ' + k);
  assert.equal(Object.keys(m.status).length, 139 + 66 + 52);
  assert.equal(m.status['ch.v'], 'mixed'); assert.equal(m.status['fch.v'], 'mixed'); assert.equal(m.status['nom.del'], 'doc'); assert.equal(m.status['debt.l'], 'doc');
  // a kulcs státusza a cellák betűiből következik: csak nem igazolt cellák → est, vegyesen → mixed
  for (const k of stRuleKeys()) {
    const p = stRuleProofs(k), u = /u/.test(p), d = /[oc]/.test(p);
    assert.equal(m.status['st.' + k], u && d ? 'mixed' : u ? 'est' : 'doc', 'tagállami státusz: ' + k);
  }
  assert.equal(m.status['st.leg.vac'], 'est'); assert.equal(m.status['st.budget.bal'], 'est'); assert.equal(m.status['st.ec.alloc'], 'doc'); assert.equal(m.status['st.gen.runoff'], 'mixed');
  assert.equal(m.notes.length, 6); assert.ok(m.notes.every((n) => n.length > 20));
  // minden forráscsoport létező forrásokra mutat; a 0. csoport üres
  assert.deepEqual(RAW.ss[0], [0]);
  assert.ok(RAW.ss.every((g) => g.slice(1).every((j) => j >= 0 && j < m.sources.length)));
});

test('amerikai szabályok: egységek sorrendje', () => {
  assert.equal(RULE_UNITS, 56); assert.equal(U.length, 56);
  assert.equal(U.join(' '), 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI');
  assert.equal(ruleStateIndex('DC'), 8); assert.equal(ruleStateIndex('VI'), 55); assert.equal(ruleStateIndex('XX'), -1);
  assert.throws(() => stRuleCell(56, 'gov.term'), RangeError); assert.throws(() => stRuleValue(-1, 'gov.term'), RangeError);
  assert.deepEqual(where('status', (v) => v === 's'), S50); assert.deepEqual(where('status', (v) => v === 'd'), ['DC']); assert.deepEqual(where('status', (v) => v === 't'), ['AS', 'GU', 'MP', 'PR', 'VI']);
});

test('amerikai szabályok: a katalógus és az adat egyezése', () => {
  const check = (keys: string[], cat: Record<string, RuleKeyDef>, types: string, doms: string[], column: (k: string) => (RuleValue | null)[], name: string): void => {
    assert.deepEqual([...keys].sort(), Object.keys(cat).sort(), name + ': a katalógus és az adat kulcsai eltérnek');
    keys.forEach((k, i) => {
      const d = cat[k];
      assert.ok(d.hu.length > 3, `${name} ${k}: hiányzó megnevezés`); assert.ok(d.grp in RULE_GROUPS, `${name} ${k}: ismeretlen csoport`);
      assert.equal(d.t, types[i], `${name} ${k}: típus`);
      if (d.t === 'e') {
        assert.ok(d.dom, `${name} ${k}: hiányzó tartomány`);
        assert.deepEqual(Object.keys(d.dom).sort(), doms[i].split(' ').sort(), `${name} ${k}: a tartomány kódjai`);
        assert.ok(Object.values(d.dom).every((l) => l.length > 1), `${name} ${k}: üres címke`);
        assert.ok(String(d.def) in d.dom, `${name} ${k}: az alapérték nincs a tartományban`);
      } else { assert.equal(doms[i], '', `${name} ${k}: tartomány nem felsorolásnál`); assert.equal(d.dom, undefined); }
      if (d.t === 'n') { assert.equal(typeof d.def, 'number'); assert.equal(typeof d.unit, 'string'); }
      if (d.t === 'b') assert.ok(d.def === 0 || d.def === 1);
      if (d.t === 'x') assert.equal(typeof d.def, 'string');
      for (const v of column(k)) {
        if (v === null) continue;
        if (d.t === 'e') assert.ok(typeof v === 'string' && v in d.dom!, `${name} ${k}: tartományon kívüli érték ${v}`);
        else if (d.t === 'n') assert.ok(typeof v === 'number' && Number.isFinite(v), `${name} ${k}: nem szám`);
        else if (d.t === 'b') assert.ok(v === 0 || v === 1, `${name} ${k}: nem igen/nem`);
        else assert.ok(typeof v === 'string' && v.length > 0);
      }
    });
  };
  const sk = stRuleKeys(), fk = fedRuleKeys();
  assert.equal(sk.length, 139); assert.equal(fk.length, 66);
  check(sk, RULE_KEYS, RAW.st.t, RAW.st.dom.d.split('|'), (k) => stRuleColumn(k as StRuleKey), 'tagállami');
  check(fk, FED_RULE_KEYS, RAW.fed.t, RAW.fed.dom.d.split('|'), (k) => [fedRuleCell(k as FedRuleKey).v], 'szövetségi');
  // a szövetségi alapértékek a dokumentált mai értékek
  for (const k of fk) assert.equal(fedRuleValue(k), FED_RULE_KEYS[k].def, 'szövetségi alapérték: ' + k);
  assert.ok(isStRuleKey('gov.term') && !isStRuleKey('house.size') && isFedRuleKey('house.size') && !isFedRuleKey('gov.term'));
  // mindkét szinten létező kulcsnevek: külön névtér
  assert.deepEqual(sk.filter((k) => isFedRuleKey(k)).sort(), ['amend.ratify', 'fy.start', 'veto.days', 'veto.override', 'veto.pocket']);
  assert.throws(() => stRuleCell(0, 'house.size' as StRuleKey), /ismeretlen szabálykulcs/);
});

test('amerikai szabályok: cellák száma, bizonyítási betűk, státuszok', () => {
  const n = { o: 0, c: 0, u: 0, '-': 0, n: 0 } as Record<string, number>;
  for (const k of stRuleKeys()) { const p = stRuleProofs(k); assert.equal(p.length, 56); for (const ch of p) n[ch]++; }
  assert.deepEqual(n, { o: 4997, c: 1348, u: 368, '-': 653, n: 418 });
  assert.equal(n.o + n.c + n.u + n['-'] + n.n, 139 * 56);
  const f = { o: 0, c: 0, u: 0 } as Record<string, number>;
  for (const k of fedRuleKeys()) { const c = fedRuleCell(k); assert.ok(c.proof !== null && c.v !== null, 'szövetségi cella érték nélkül: ' + k); f[c.proof]++; }
  assert.deepEqual(f, { o: 46, c: 16, u: 4 });
  assert.deepEqual(fedRuleKeys().filter((k) => fedRuleCell(k).status === 'est').sort(), ['budget.due', 'house.size.act', 'reconcile', 'scotus.quorum']);
  // az `o` betűhöz hivatalos forrás kell; a nem igazolt cella soha nem dokumentált
  for (const k of stRuleKeys()) for (let st = 0; st < 56; st++) {
    const c = stRuleCell(st, k);
    if (c.proof === 'o') assert.equal(ruleSource(c.src[0])?.kind, 'official', `o betű hivatalos forrás nélkül: ${U[st]} ${k}`);
    if (c.proof === 'u') assert.equal(c.status, 'est'); else if (c.proof !== null) { assert.equal(c.status, 'doc'); assert.ok(c.src.length > 0, `dokumentált cella forrás nélkül: ${U[st]} ${k}`); }
    if (c.v === null) { assert.ok(c.status === 'none' || c.status === 'na'); assert.equal(c.asOf, 0); assert.equal(stRuleValue(st, k), RULE_KEYS[k].def); } else assert.ok(c.asOf >= 1992 && c.asOf <= 2027);
  }
  // cellaleírások: forrás, évjárat, állapot
  assert.deepEqual(stRuleCell(ix('NH'), 'gov.term'), { v: 2, proof: 'o', status: 'doc', asOf: 2026, src: ['bos21', 'nga26'] });
  assert.deepEqual(stRuleCell(ix('LA'), 'cty.body'), { v: 'pj', proof: 'o', status: 'doc', asOf: 2012, src: ['isd12'] });
  assert.deepEqual(stRuleCell(ix('AL'), 'status.pres'), { v: 1, proof: 'o', status: 'doc', asOf: 1992, src: ['const'] });
  assert.deepEqual(stRuleCell(ix('LA'), 'prim.type.house'), { v: 's', proof: 'u', status: 'est', asOf: 2026, src: ['rs26'] });
  assert.deepEqual(stRuleCell(ix('GU'), 'prim.type'), { v: null, proof: null, status: 'none', asOf: 0, src: [] });
  assert.deepEqual(stRuleCell(ix('NE'), 'leg.l.seats'), { v: null, proof: null, status: 'na', asOf: 0, src: [] });
  assert.deepEqual(fedRuleCell('cloture.leg'), { v: '3/5', proof: 'o', status: 'doc', asOf: 2026, src: ['senate'] });
  assert.deepEqual(fedRuleCell('pres.limit'), { v: 2, proof: 'o', status: 'doc', asOf: 1992, src: ['amend'] });
  assert.deepEqual(fedRuleRefs('cloture.leg'), ['cloture_60']); assert.deepEqual(fedRuleRefs('fund.until'), []);
  // forrásminőség a motor betűivel: hivatalos megnyitott, hivatalosra támaszkodó megerősített, csak harmadlagos, nem igazolt
  assert.equal(ruleGrade(stRuleCell(ix('AL'), 'status.pres')), 'o'); // alkotmány; a Book of the States (CSG) gondozott gyűjtemény, ezért c
  assert.equal(ruleGrade(stRuleCell(ix('NH'), 'gov.term')), 'c'); assert.equal(ruleGrade(stRuleCell(ix('GA'), 'gen.runoff')), 't'); assert.equal(ruleGrade(fedRuleCell('house.size')), 'c');
  assert.equal(ruleGrade(stRuleCell(ix('LA'), 'prim.type.house')), 'u'); assert.equal(ruleGrade(stRuleCell(ix('GU'), 'prim.type')), null);
  const grades = { o: 0, c: 0, t: 0, u: 0 } as Record<string, number>;
  for (const k of stRuleKeys()) for (let st = 0; st < 56; st++) { const g = ruleGrade(stRuleCell(st, k)); if (g !== null) grades[g]++; }
  assert.deepEqual(grades, { o: 1269, c: 3735, t: 1341, u: 368 });
  // a betű az első forrást követi: a FEC csak a pótválasztás napját közli, a küszöb a Wikipédiából való
  for (const k of ['prim.runoff', 'red.mid'] as const) for (let st = 0; st < 51; st++) { const c = stRuleCell(st, k); if (c.proof !== null && c.proof !== 'u') assert.equal(ruleGrade(c), ruleSource(c.src[0])!.kind === 'tertiary' ? 't' : 'o', `${U[st]} ${k}`); }
});

test('amerikai szabályok: a forráskatalógusok által igazolt országos számok', () => {
  const J51 = [...S50, 'DC'];
  // elektorok: 48 tagállam és a főváros a győztesnek ad mindent, Maine és Nebraska körzetenként oszt
  assert.equal(where('ec.alloc', (v) => v === 'w').length, 49); assert.deepEqual(where('ec.alloc', (v) => v === 'd'), ['ME', 'NE']);
  // az országos népszavazati megállapodás: 19 tag (18 tagállam és a főváros), 222 elektor
  assert.deepEqual(where('npv', (v) => v === 1), ['CA', 'CO', 'CT', 'DE', 'DC', 'HI', 'IL', 'ME', 'MD', 'MA', 'MN', 'NJ', 'NM', 'NY', 'OR', 'RI', 'VT', 'VA', 'WA']);
  assert.equal(fedRuleValue('npv.members'), 19); assert.equal(fedRuleValue('npv.ev'), 222); assert.equal(fedRuleValue('npv.need'), 270);
  // 16 tagállamban van törvényhozási cikluskorlát
  assert.deepEqual(where('leg.limit.u', (v) => v !== '0', S50), ['AZ', 'AR', 'CA', 'CO', 'FL', 'LA', 'ME', 'MI', 'MO', 'MT', 'NE', 'NV', 'ND', 'OH', 'OK', 'SD']);
  // 36 kormányzót választanak félidős évben (34 négyéves ciklusú, valamint New Hampshire és Vermont kétévente)
  assert.equal(where('gov.cycle', (v) => v === 'm' || v === 'e2', S50).length, 36);
  assert.deepEqual(where('gov.cycle', (v) => v === 'p', S50), ['DE', 'IN', 'MO', 'MT', 'NC', 'ND', 'UT', 'WA', 'WV']);
  assert.deepEqual(where('gov.cycle', (v) => v === 'ob'), ['KY', 'LA', 'MS']); assert.deepEqual(where('gov.cycle', (v) => v === 'oa'), ['NJ', 'VA']); assert.deepEqual(where('gov.cycle', (v) => v === 'e2'), ['NH', 'VT']);
  // második fordulók
  assert.deepEqual(where('prim.runoff', (v) => Number(v) > 0), ['AL', 'AR', 'GA', 'LA', 'MS', 'NC', 'OK', 'SC', 'SD', 'TX']);
  assert.deepEqual(where('gen.runoff', (v) => Number(v) > 0), ['GA', 'LA', 'MS']);
  // rangsoros szavazás: 19 tiltás, három egységben általános használat
  assert.equal(where('rcv', (v) => v === 'b').length, 19); assert.deepEqual(where('rcv', (v) => v === 's'), ['AK', 'DC', 'ME']); assert.deepEqual(where('rcv', (v) => v === 'x'), ['HI']);
  // törvényhozások: 7 386 hely az 50 tagállamban, ebből 1 973 felsőházi
  const seats = (k: StRuleKey): number => S50.reduce((s, u) => s + Number(val(u, k) ?? 0), 0);
  assert.equal(seats('leg.u.seats'), 1973); assert.equal(seats('leg.l.seats'), 5413); assert.equal(seats('leg.u.seats') + seats('leg.l.seats'), 7386);
  assert.deepEqual(where('leg.uni', (v) => v === 1), ['DC', 'NE', 'GU', 'VI']);
  assert.equal(where('veto.item', (v) => v === 1, S50).length, 44);
  assert.deepEqual(where('gov.limit', (v) => v === '0', S50), ['CT', 'ID', 'IL', 'IA', 'MA', 'MN', 'NH', 'NY', 'TX', 'UT', 'VT', 'WA', 'WI']);
  assert.deepEqual(where('gov.term', (v) => v === 2), ['NH', 'VT']);
  assert.deepEqual(where('gov.lg', (v) => v === 0), ['ME', 'NH', 'OR', 'WY', 'PR']);
  // helyi tisztségek
  assert.equal(where('sheriff.sel', (v) => v !== '0', S50).length, 46); assert.deepEqual(where('sheriff.sel', (v) => v === '0', S50), ['AK', 'CT', 'HI', 'RI']);
  assert.equal(where('sheriff.term', (v) => v === 4, S50).length, 43);
  assert.equal(where('exec.ag', (v) => v === 'e', S50).length, 43);
  // a szavazás rendje
  assert.equal(where('avr', (v) => v === 1).length, 25); assert.equal(where('sdr', (v) => v === 1).length, 24);
  assert.deepEqual(where('mail', (v) => v === 'a'), ['CA', 'CO', 'DC', 'HI', 'NV', 'OR', 'UT', 'WA']); assert.deepEqual(where('mail', (v) => v === 'g'), ['VT']);
  assert.equal(where('early', (v) => v === 'y').length, 48);
  assert.equal(where('jud.ret', (v) => v !== '0').length, 19);
  // körzetrajzolás és közvetlen demokrácia
  assert.deepEqual(where('red.cong', (v) => v === '1'), ['AK', 'DE', 'ND', 'SD', 'VT', 'WY']); assert.equal(where('red.cong', (v) => v === 'c').length, 11);
  assert.equal(where('init.stat', (v) => v !== '0', J51).length, 22); assert.equal(where('init.con', (v) => v !== '0', J51).length, 18);
  assert.equal(where('recall', (v) => v === 1, S50).length, 19);
  assert.deepEqual(where('amend.ratify', (v) => !['m', 'e', 'eg', 'n'].includes(String(v))), ['CO', 'FL', 'IL', 'NH']);
});

test('amerikai szabályok: kézzel ellenőrzött tagállami értékek', () => {
  assert.equal(val('VA', 'gov.limit'), '1c'); assert.equal(val('CA', 'gov.limit'), '2a'); assert.equal(val('TX', 'gov.limit'), '0');
  assert.equal(val('NE', 'leg.uni'), 1); assert.equal(val('NE', 'leg.np'), 1); assert.equal(val('NE', 'leg.u.seats'), 49); assert.equal(val('NE', 'leg.limit.u'), 'c2');
  assert.equal(val('NH', 'leg.l.seats'), 400); assert.equal(val('PA', 'leg.l.seats'), 203); assert.equal(val('MN', 'leg.u.seats'), 67); assert.equal(val('AK', 'leg.u.seats'), 20);
  assert.deepEqual([val('CA', 'leg.u.seats'), val('CA', 'leg.l.seats'), val('TX', 'leg.u.seats'), val('TX', 'leg.l.seats')], [40, 80, 31, 150]);
  assert.deepEqual(where('leg.l.term', (v) => v === 4), ['AL', 'LA', 'MD', 'MS', 'ND', 'PR']);
  assert.deepEqual(where('leg.u.term', (v) => v === 2, S50), ['AZ', 'CT', 'GA', 'ID', 'ME', 'MA', 'NH', 'NY', 'NC', 'RI', 'SD', 'VT']);
  assert.equal(val('IL', 'leg.u.stagger'), '244'); assert.equal(val('NJ', 'leg.u.stagger'), 'o244'); assert.equal(val('VA', 'leg.l.stagger'), 'o2');
  // körzetszerkezet: az egyező hely- és körzetszámból levezetett egymandátumos szerkezet, illetve az előkészített többmandátumos felsorolás
  assert.equal(val('CA', 'leg.l.mmd'), '80x1'); assert.equal(val('AZ', 'leg.l.mmd'), '30x2'); assert.equal(val('WV', 'leg.u.mmd'), '17x2'); assert.equal(val('VT', 'leg.u.mmd'), '7x1 4x2 5x3');
  assert.equal(stRuleCell(ix('ID'), 'leg.l.mmd').status, 'none');
  for (const h of ['u', 'l'] as const) for (const u of S50) {
    const m = val(u, `leg.${h}.mmd`), n = val(u, `leg.${h}.seats`);
    if (typeof m === 'string' && n !== null) assert.equal(m.split(' ').reduce((s, x) => s + Number(x.split('x')[0]) * Number(x.split('x')[1]), 0), n, `${u} ${h}: a körzetszerkezet helyösszege`);
  }
  // vétó
  assert.deepEqual(where('veto.override', (v) => v === '1/2'), ['AL', 'AR', 'IN', 'KY', 'TN', 'WV']);
  assert.deepEqual(where('veto.override', (v) => v === '3/5'), ['DE', 'IL', 'MD', 'NE', 'NC', 'OH', 'RI']);
  assert.equal(val('NM', 'veto.pocket'), 0); assert.equal(stRuleCell(ix('NM'), 'veto.pocket.days').status, 'na');
  // bíróságok
  assert.deepEqual([val('TX', 'court.seats'), val('TX', 'court.crim'), val('OK', 'court.seats'), val('OK', 'court.crim'), val('CA', 'court.seats')], [9, 9, 9, 5, 7]);
  assert.equal(val('TX', 'court.sel'), 'pe'); assert.equal(val('NM', 'jud.ret.pct'), 57); assert.equal(val('RI', 'court.tenure'), 'l');
  // választási rendszer
  assert.equal(val('AK', 'prim.type'), 't4'); assert.equal(val('CA', 'prim.type'), 't2'); assert.equal(val('WA', 'prim.type'), 't2'); assert.equal(val('LA', 'prim.type'), 'j');
  assert.equal(val('LA', 'prim.type.sen'), 's'); assert.equal(val('NY', 'prim.type'), 'c');
  assert.deepEqual([val('GA', 'gen.runoff'), val('GA', 'gen.runoff.wk'), val('NC', 'prim.runoff'), val('SD', 'prim.runoff'), val('TX', 'prim.runoff')], [50, 4, 30, 35, 50]);
  assert.equal(val('IA', 'rcv'), 'b'); assert.equal(val('NV', 'vid'), 'pr'); assert.equal(val('MA', 'sdr'), 1); assert.equal(val('LA', 'gov.limit'), '2a');
  assert.deepEqual(where('sen.vac', (v) => v === 's'), ['KY', 'ND', 'RI', 'WI']);
  assert.deepEqual([val('TX', 'prim.month.mid'), val('CA', 'prim.month.mid'), val('CA', 'prim.month.pres'), val('NH', 'prim.month.mid')], [3, 6, 3, 9]);
  // költségvetés
  assert.deepEqual(where('fy.start', (v) => v !== 7), ['AL', 'MI', 'NY', 'TX']); assert.deepEqual([val('AL', 'fy.start'), val('NY', 'fy.start'), val('TX', 'fy.start')], [10, 4, 9]);
  assert.deepEqual(where('tax.inc.top', (v) => v === 0), ['AK', 'FL', 'NV', 'SD', 'TN', 'TX', 'WA', 'WY']); assert.equal(val('CA', 'tax.inc.top'), 12.3);
  // helyi szint
  assert.equal(val('LA', 'cty.unit'), 'p'); assert.equal(val('AK', 'cty.unit'), 'b'); assert.equal(val('LA', 'cty.body'), 'pj'); assert.equal(val('TX', 'cty.body'), 'ct');
  assert.deepEqual([val('MA', 'sheriff.term'), val('NH', 'sheriff.term'), val('NJ', 'sheriff.term')], [6, 2, 3]);
  assert.deepEqual(where('da.sel', (v) => v !== 'e'), ['AK', 'CT', 'DE', 'DC', 'HI', 'NJ', 'RI']);
  // területek és a főváros
  assert.equal(val('PR', 'status.cong'), 'r'); assert.equal(val('DC', 'status.cong'), 'd'); assert.equal(stRuleCell(ix('PR'), 'status.cong').status, 'est');
  assert.equal(val('DC', 'status.pres'), 1); assert.equal(val('PR', 'status.pres'), 0); assert.equal(val('DC', 'gov.title'), 'm');
  assert.equal(stRuleCell(ix('PR'), 'ec.alloc').status, 'na'); assert.equal(stRuleCell(ix('DC'), 'gov.lg').status, 'none');
  // feliratok
  assert.equal(ruleLabel(RULE_KEYS['gov.term'], 2), '2 év'); assert.equal(ruleLabel(RULE_KEYS['tax.inc.top'], 12.3), '12,3%'); assert.equal(ruleLabel(RULE_KEYS['fy.start'], 7), '7. hónap');
  assert.equal(ruleLabel(RULE_KEYS['veto.item'], 1), 'igen'); assert.equal(ruleLabel(RULE_KEYS['veto.override'], '2/3'), 'kétharmad'); assert.equal(RULE_FRACTION_HU['3/5'], 'háromötöd');
  assert.equal(ruleLabel(FED_RULE_KEYS['ec.day'], 'nov-tue-after-mon1'), 'a november első hétfőjét követő kedd'); assert.equal(ruleLabel(FED_RULE_KEYS['pres.start'], '01-20'), 'január 20.');
  assert.equal(ruleLabel(FED_RULE_KEYS['fund.until'], '2027-03-19'), '2027. március 19.');
});

test('amerikai szabályok: tagállami változáslista és korábbi állapotok', () => {
  const ch = stRuleChanges();
  assert.equal(ch.length, 255);
  assert.ok(ch.every((r) => r.st >= 0 && r.st < 56 && isStRuleKey(r.key) && r.lo < r.hi && (r.proof === 'o' || r.proof === 'c' || r.proof === 'u')));
  // a sorok kulcsonként és egységenként időrendben állnak, átfedés nélkül; az értékek a kulcs tartományába esnek
  ch.forEach((r, i) => {
    const prev = ch[i - 1]; if (prev && prev.key === r.key && prev.st === r.st) assert.ok(prev.hi <= r.lo, `átfedő sorok: ${U[r.st]} ${r.key}`);
    const d = RULE_KEYS[r.key as StRuleKey]; if (r.v !== null && d.t === 'e') assert.ok(String(r.v) in d.dom!, `tartományon kívüli korábbi érték: ${U[r.st]} ${r.key} ${r.v}`);
    if (r.v !== null && (d.t === 'n' || d.t === 'b')) assert.equal(typeof r.v, 'number');
  });
  assert.equal(stRuleChanges('npv').length, 19); assert.equal(stRuleChanges('rcv').length, 23); assert.equal(stRuleChanges('avr').length, 25); assert.equal(stRuleChanges('sdr').length, 24);
  assert.equal(stRuleChanges('prim.type', ix('CA')).length, 3);
  // Georgia: az általános választás második fordulója (45% 1994 és 2005 között; kilenc hét 2021 előtt)
  assert.deepEqual(at('GA', 'gen.runoff', '2000-01-01'), [45, 'doc']); assert.deepEqual(at('GA', 'gen.runoff', '2009-01-01'), [50, 'doc']); assert.deepEqual(at('GA', 'gen.runoff', '1990-01-01'), [50, 'est']);
  assert.deepEqual(at('GA', 'gen.runoff.wk', '2020-12-31'), [9, 'doc']); assert.deepEqual(at('GA', 'gen.runoff.wk', '2022-01-01'), [4, 'doc']);
  // csak évre ismert változás (2021): az olvasó az év végéig a korábbi értéket adja pontatlan jelöléssel, az új értéket a következő év első napjától
  const ga = stRuleAt(ix('GA'), 'gen.runoff.wk', day('2021-01-01'));
  assert.deepEqual([ga.v, ga.status, ga.exact, ga.alt, ga.hist], [9, 'est', false, 4, true]);
  const gaOld = stRuleAt(ix('GA'), 'gen.runoff.wk', day('2020-12-31')), gaNow = stRuleCell(ix('GA'), 'gen.runoff.wk');
  assert.deepEqual(gaOld, { v: 9, status: 'doc', exact: true, alt: null, back: false, hist: true, proof: gaOld.proof, src: gaOld.src, asOf: 2020 });
  assert.ok(gaOld.proof === 'o' || gaOld.proof === 'c'); assert.ok(gaOld.src.length > 0 && gaOld.src.every((id) => ruleSource(id)));
  assert.deepEqual(stRuleAt(ix('GA'), 'gen.runoff.wk', day('2022-01-01')), { v: 4, status: 'doc', exact: true, alt: null, back: false, hist: false, proof: gaNow.proof, src: gaNow.src, asOf: gaNow.asOf });
  // az adott napi érték forrásminősége: nem igazolt sor → u; adat nélküli időszak és adat nélküli cella → nincs forrás
  assert.equal(ruleGrade(stRuleAt(ix('NC'), 'prim.runoff', day('2017-01-01'))), 'u'); assert.equal(ruleGrade(stRuleAt(ix('ID'), 'leg.limit.u', day('2001-01-21'))), null);
  assert.deepEqual(stRuleAt(ix('GU'), 'prim.type', day('2021-01-01')), { v: RULE_KEYS['prim.type'].def, status: 'none', exact: true, alt: null, back: false, hist: false, proof: null, src: [], asOf: 0 });
  for (const k of stRuleKeys()) for (let st = 0; st < 56; st++) for (const d of ['2001-01-01', '2021-01-01', '2027-01-01']) {
    const a = stRuleAt(st, k, day(d));
    assert.equal(a.proof === null, a.status === 'none' || a.status === 'na', `${U[st]} ${k} ${d}: betű és állapot`);
    assert.equal(a.asOf === 0, a.proof === null); if (a.proof === null) assert.equal(a.src.length, 0); if (a.proof === 'u') assert.equal(a.status, 'est');
  }
  // a 2025-ös kezdőnapon még a 2025 folyamán elfogadott változások előtti állapot áll (pontatlan jelöléssel)
  assert.deepEqual(at('IA', 'rcv', '2025-01-01'), ['0', 'est']); assert.deepEqual(at('IA', 'rcv', '2026-01-01'), ['b', 'doc']);
  assert.deepEqual(at('NM', 'prim.type', '2025-01-01'), ['c', 'est']); assert.deepEqual(at('OR', 'sen.vac', '2025-01-01'), ['s', 'est']); assert.deepEqual(at('OR', 'sen.vac', '2024-12-31'), ['s', 'doc']);
  assert.deepEqual(at('CA', 'mail', '2021-01-01'), ['n', 'est']); assert.deepEqual(at('CA', 'mail', '2022-01-01'), ['a', 'doc']);
  // Észak-Karolina: 40%-os küszöb 2018 előtt (nem igazolt sor)
  assert.deepEqual(at('NC', 'prim.runoff', '2017-01-01'), [40, 'est']); assert.deepEqual(at('NC', 'prim.runoff', '2021-01-01'), [30, 'doc']);
  // Louisiana: a 2026. november 3-i népszavazás előtt két egymást követő ciklus
  assert.deepEqual(at('LA', 'gov.limit', '2026-11-02'), ['2c', 'doc']); assert.deepEqual(at('LA', 'gov.limit', '2026-11-03'), ['2a', 'doc']);
  // Louisiana képviselőházi előválasztása: 2026 végéig a régi rendszer, 2027-től nem igazolt feltevés
  assert.deepEqual(at('LA', 'prim.type.house', '2026-12-31'), ['j', 'doc']); assert.deepEqual(at('LA', 'prim.type.house', '2027-01-01'), ['s', 'est']);
  assert.deepEqual(at('LA', 'prim.type.house', '2009-01-01'), ['c', 'doc']); assert.deepEqual(at('LA', 'prim.type.house', '2001-01-01'), ['j', 'doc']);
  assert.deepEqual(at('LA', 'prim.type.sen', '2017-01-01'), ['j', 'doc']); assert.deepEqual(at('LA', 'prim.type.sen', '2026-06-01'), ['j', 'est']); assert.deepEqual(at('LA', 'prim.type.sen', '2027-01-01'), ['s', 'doc']);
  // Új-Mexikó: a zsebvétó megszűnése (2026); a 20 napos határidő a korábbi állapot része
  assert.deepEqual(at('NM', 'veto.pocket', '2025-01-01'), [1, 'doc']); assert.deepEqual(at('NM', 'veto.pocket.days', '2025-01-01'), [20, 'doc']); assert.deepEqual(at('NM', 'veto.pocket', '2027-01-01'), [0, 'doc']);
  assert.equal(stRuleAt(ix('NM'), 'veto.pocket.days', day('2027-01-01')).status, 'na');
  // Arizona: kormányzóhelyettest először 2026. november 3-án választottak, 2027 januárjában lép hivatalba (a forrás csak a hónapot adja meg)
  assert.deepEqual(at('AZ', 'gov.lg', '2025-01-01'), [0, 'doc']); assert.deepEqual(at('AZ', 'gov.lg', '2026-11-03'), [1, 'doc']);
  assert.deepEqual(at('AZ', 'gov.succ', '2026-12-31'), ['ss', 'doc']); assert.deepEqual(at('AZ', 'gov.succ', '2027-01-01'), ['ss', 'est']); assert.deepEqual(at('AZ', 'gov.succ', '2027-02-01'), ['lg', 'doc']);
  assert.equal(stRuleAt(ix('AZ'), 'gov.succ', day('2027-01-01')).alt, 'lg');
  // Wyoming: 30 szenátor és 60 képviselő a 2022-ben választott törvényhozás első napjáig (2023. január első hétfője)
  assert.deepEqual(at('WY', 'leg.u.seats', '2021-01-01'), [30, 'doc']); assert.deepEqual(at('WY', 'leg.l.seats', '2021-01-01'), [60, 'doc']);
  assert.deepEqual(at('WY', 'leg.u.seats', '2023-01-01'), [30, 'doc']); assert.equal(at('WY', 'leg.u.seats', '2023-01-02')[0], 31); assert.deepEqual(at('WY', 'leg.u.seats', '2026-06-01'), [31, 'doc']);
  // előválasztási rendszerek
  assert.deepEqual(at('CA', 'prim.type', '2009-01-01'), ['pp', 'doc']); assert.deepEqual(at('CA', 'prim.type', '2017-01-01'), ['t2', 'doc']); assert.deepEqual(at('CA', 'prim.type', '1999-01-01'), ['b', 'est']);
  assert.deepEqual(at('WA', 'prim.type', '2009-01-01'), ['t2', 'doc']); assert.equal(at('WA', 'prim.type', '2005-01-01')[0], 'o'); assert.equal(at('AK', 'prim.type', '2021-01-01')[0], 'pp');
  // a megállapodáshoz csatlakozás napra pontos
  assert.deepEqual(at('MD', 'npv', '2007-04-09'), [0, 'doc']); assert.deepEqual(at('MD', 'npv', '2007-04-10'), [1, 'doc']);
  assert.deepEqual(at('VA', 'npv', '2026-04-12'), [0, 'doc']); assert.deepEqual(at('VA', 'npv', '2026-04-13'), [1, 'doc']);
  assert.deepEqual(at('ME', 'ec.alloc', '2001-01-01'), ['d', 'doc']); assert.deepEqual(at('NE', 'ec.alloc', '1990-01-01'), ['d', 'none']);
  assert.deepEqual(at('ME', 'rcv', '2017-01-01'), ['0', 'doc']); assert.deepEqual(at('ME', 'rcv', '2021-01-01'), ['s', 'doc']);
  assert.deepEqual(at('OR', 'mail', '1997-01-01'), ['n', 'doc']); assert.deepEqual(at('OR', 'mail', '2001-01-01'), ['a', 'doc']);
  // változási sor nélküli cella az évjárata előtt: a mai érték visszavetítve, modellfeltevésként
  const al = stRuleAt(ix('AL'), 'gov.term', day('2001-01-01'));
  assert.deepEqual([al.v, al.status, al.back, al.hist], [4, 'est', true, false]);
  const sh = stRuleAt(ix('AL'), 'sheriff.sel', day('2001-01-01'));
  assert.deepEqual([sh.v, sh.status, sh.back], ['e', 'doc', false]);
  // 2027 februárjától minden kulcs a mai értéket adja; az alapértelmezett kezdőnapon (2027. január 1.) egyedül Arizona utódlási rendje pontatlan;
  // a történelmi kezdőnapokon minden érték érvényes kód marad
  const starts = ['2001-01-01', '2009-01-01', '2017-01-01', '2021-01-01', '2025-01-01'].map(day), now = day('2027-02-01'), start = day('2027-01-01');
  const differ = starts.map(() => 0), inexact = starts.map(() => 0), atStart: string[] = [];
  for (const k of stRuleKeys()) for (let st = 0; st < 56; st++) {
    const a = stRuleAt(st, k, now); assert.equal(a.v, stRuleValue(st, k), `${U[st]} ${k}: a kezdőnap utáni érték nem a mai`); assert.equal(a.hist, false); assert.equal(a.exact, true);
    if (stRuleAt(st, k, start).v !== a.v) atStart.push(U[st] + ' ' + k);
    starts.forEach((d, i) => {
      const h = stRuleAt(st, k, d), def = RULE_KEYS[k];
      if (def.t === 'e') assert.ok(String(h.v) in def.dom!, `${U[st]} ${k}: érvénytelen korábbi kód`);
      if (h.v !== a.v) differ[i]++;
      if (!h.exact) inexact[i]++;
    });
  }
  assert.deepEqual(atStart, ['AZ gov.succ']);
  // ennyi cella értéke tér el a maitól az öt történelmi kezdőnapon (2001, 2009, 2017, 2021, 2025) a változáslista szerint,
  // és ennyi esik közülük csak évre vagy hónapra ismert változás évébe (2017: Vermont; 2021: kilenc; 2025: tizenegy cella)
  assert.deepEqual(differ, [195, 166, 127, 85, 26]);
  assert.deepEqual(inexact, [0, 0, 1, 8, 11]);
});

test('amerikai szabályok: szövetségi értékek és történetük', () => {
  const f = (k: FedRuleKey): RuleValue => fedRuleValue(k);
  assert.deepEqual([f('states'), f('house.size'), f('house.deleg'), f('senate.size'), f('senate.term'), f('house.term'), f('pres.term'), f('pres.limit')], [50, 435, 6, 100, 6, 2, 4, 2]);
  assert.deepEqual([f('ec.size'), f('ec.maj'), f('ec.dc'), f('ec.cont.top'), f('ec.cont.vp'), f('ec.cert'), f('ec.object')], [538, 270, 3, 3, 2, 6, '1/5']);
  assert.deepEqual([f('veto.override'), f('impeach.house'), f('impeach.senate'), f('treaty'), f('expel'), f('amend.prop'), f('amend.ratify')], ['2/3', '1/2', '2/3', '2/3', '2/3', '2/3', '3/4']);
  assert.deepEqual([f('cloture.leg'), f('cloture.nom'), f('cloture.sc'), f('scotus.size'), f('amendments'), f('approps.n'), f('fy.start')], ['3/5', '1/2', '1/2', 9, 27, 12, 10]);
  assert.deepEqual([f('debt.limit'), f('debt.susp'), f('fund.fy'), f('fund.status'), f('fund.until'), f('dnc.thr'), f('dnc.alloc'), f('rnc.alloc')], [41104, 0, 2027, 'cr', '2027-03-19', 15, 'p', 'x']);
  assert.ok(Math.abs(ruleFraction(f('cloture.leg')) * Number(f('senate.size')) - 60) < 1e-9); assert.ok(Number.isNaN(ruleFraction('1m'))); assert.ok(Number.isNaN(ruleFraction('0')));
  assert.equal(ruleFraction('2/3'), 2 / 3); assert.equal(Math.ceil(ruleFraction(f('amend.ratify')) * Number(f('states'))), 38);
  // változáslista: 1917, 1975, 2013, 2017
  assert.equal(fedRuleChanges().length, 14);
  assert.deepEqual(fat('cloture.leg', '1950-01-01'), ['2/3', 'doc']); assert.deepEqual(fat('cloture.leg', '2001-01-01'), ['3/5', 'doc']); assert.equal(fat('cloture.leg', '1900-01-01')[1], 'none');
  assert.deepEqual(fat('cloture.nom', '2009-01-01'), ['3/5', 'doc']); assert.deepEqual(fat('cloture.nom', '2013-06-01'), ['3/5', 'est']); assert.deepEqual(fat('cloture.nom', '2014-01-01'), ['1/2', 'doc']); assert.deepEqual(fat('cloture.nom', '2017-01-01'), ['1/2', 'doc']);
  assert.deepEqual(fat('cloture.sc', '2017-01-01'), ['3/5', 'doc']); assert.deepEqual(fat('cloture.sc', '2017-05-01'), ['1/2', 'doc']);
  assert.equal(fedRuleAt('cloture.sc', day('2017-04-15')).exact, false);
  assert.deepEqual(fat('fy.start', '1976-09-30'), [7, 'doc']); assert.deepEqual(fat('fy.start', '1976-10-01'), [10, 'doc']);
  assert.deepEqual(fat('dnc.auto1', '2018-08-24'), [1, 'doc']); assert.deepEqual(fat('dnc.auto1', '2018-08-25'), [0, 'doc']);
  assert.deepEqual(fat('ec.object', '2021-01-06'), ['1m', 'est']); assert.deepEqual(fat('ec.object', '2023-01-06'), ['1/5', 'doc']); assert.deepEqual(fat('ec.object', '2025-01-06'), ['1/5', 'doc']);
  assert.deepEqual(fat('ec.meet', '2020-12-01'), ['dec-mon-after-wed2', 'est']); assert.deepEqual(fat('ec.meet', '2024-12-01'), ['dec-tue-after-wed2', 'doc']);
  assert.deepEqual(fat('house.size', '2001-01-01'), [435, 'doc']); assert.equal(fat('house.size', '1920-01-01')[1], 'none');
  assert.deepEqual(fat('pres.limit', '2001-01-01'), [2, 'doc']);
  // az adósságplafon kulcsai a dokumentált történetből
  assert.deepEqual(fat('debt.limit', '2001-01-01'), [5950, 'doc']); assert.deepEqual(fat('debt.susp', '2024-06-01'), [1, 'doc']); assert.equal(fat('debt.limit', '2024-06-01')[1], 'na');
  assert.deepEqual(fat('debt.limit', '2027-01-01'), [41104, 'doc']); assert.deepEqual(fat('debt.susp', '2027-01-01'), [0, 'doc']);
  // a szövetségi adott napi érték is hordozza a betűt, a forrást és az évjáratot
  const dl = fedRuleAt('debt.limit', day('2001-01-01')), dc = fedRuleCell('debt.limit');
  assert.deepEqual([dl.proof, dl.src, dl.asOf, dl.hist], [dc.proof, dc.src, 2001, true]); assert.equal(fedRuleAt('debt.limit', day('2024-06-01')).proof, null);
  for (const k of fedRuleKeys()) for (const d of ['1900-01-01', '2001-01-01', '2021-01-01', '2027-01-01']) {
    const a = fedRuleAt(k, day(d));
    assert.equal(a.proof === null, a.status === 'none' || a.status === 'na', `${k} ${d}: betű és állapot`); assert.equal(a.asOf === 0, a.proof === null);
    if (d === '2027-01-01') { assert.equal(a.v, fedRuleValue(k), k + ': kezdőnapi szövetségi érték'); assert.equal(ruleGrade(a), ruleGrade(fedRuleCell(k))); }
  }
  // a kezdőnapi állapotot leíró kulcs korábbi napra csak visszavetítés
  // a csomag állapotnapjának pillanatképét leíró kulcsok korábbi évre nem vetíthetők vissza: nincs dokumentált adat
  const fs = fedRuleAt('fund.status', day('2021-01-01')); assert.deepEqual([fs.v, fs.status, fs.back, fs.proof, fs.asOf], ['cr', 'none', false, null, 0]);
  for (const k of ['fund.fy', 'fund.until', 'npv.members', 'npv.ev'] as const) { assert.equal(fedRuleAt(k, day('2025-01-01')).status, 'none'); assert.equal(fedRuleAt(k, day('2026-06-01')).status, 'doc'); }
  // a változási sor nélküli többi kulcs korábbi évre a mai érték visszavetítése (modellfeltevés)
  const eb = fedRuleAt('ec.bind', day('2017-01-01')); assert.deepEqual([eb.v, eb.status, eb.back], ['b', 'est', true]);
  // az elektori testület létszáma, a többség és a négyéves ciklus évjárata a NARA választásonkénti tábláiból: 1964, illetve 1796 óta változatlan
  assert.deepEqual([fedRuleCell('ec.size').asOf, fedRuleCell('ec.maj').asOf, fedRuleCell('pres.term').asOf], [1964, 1964, 1796]);
  assert.deepEqual(fedRuleCell('pres.term').src, ['usc3', 'naraEC']); assert.deepEqual(fat('ec.size', '2001-01-01'), [538, 'doc']); assert.deepEqual(fat('ec.maj', '1965-01-01'), [270, 'doc']);
  assert.deepEqual([fedRuleAt('ec.size', day('1960-01-01')).status, fedRuleAt('ec.size', day('1960-01-01')).back], ['est', true]);
  // a Ház szavazati jog nélküli tagjai: 1981 és 2009 között öten, az Északi-Mariana-szigetek küldöttjének első ciklusa 2009. január 6-án kezdődött
  assert.deepEqual(fat('house.deleg', '2001-01-01'), [5, 'doc']); assert.deepEqual(fat('house.deleg', '2009-01-05'), [5, 'doc']); assert.deepEqual(fat('house.deleg', '2009-01-06'), [6, 'doc']);
  assert.equal(fat('house.deleg', '1975-01-01')[1], 'none'); assert.deepEqual(fedRuleAt('house.deleg', day('2001-01-01')).src, ['cl']); assert.equal(ruleGrade(fedRuleAt('house.deleg', day('2001-01-01'))), 'c');
  assert.deepEqual(at('MP', 'status.cong', '2009-01-05'), ['0', 'doc']); assert.deepEqual(at('MP', 'status.cong', '2009-01-06'), ['d', 'est']); assert.deepEqual(at('GU', 'status.cong', '2001-01-01'), ['d', 'est']);
  assert.equal(ruleLabel(RULE_KEYS['status.cong'], '0'), 'nincs képviselet');
  // dátumminták
  assert.equal(iso(ruleDate(f('ec.day'), 2024)), '2024-11-05'); assert.equal(iso(ruleDate(f('ec.day'), 2026)), '2026-11-03'); assert.equal(iso(ruleDate(f('ec.day'), 2028)), '2028-11-07');
  assert.equal(iso(ruleDate(f('ec.day'), 2032)), '2032-11-02'); assert.equal(weekday(ruleDate(f('ec.day'), 2040)), 2);
  assert.equal(iso(ruleDate(f('ec.meet'), 2024)), '2024-12-17'); assert.equal(iso(ruleDate(f('ec.meet'), 2028)), '2028-12-19'); assert.equal(iso(ruleDate('dec-mon-after-wed2', 2020)), '2020-12-14');
  assert.equal(iso(ruleDate(f('ec.count'), 2029)), '2029-01-06'); assert.equal(iso(ruleDate(f('pres.start'), 2029)), '2029-01-20'); assert.equal(iso(ruleDate(f('cong.start'), 2027)), '2027-01-03');
  assert.equal(iso(ruleDate(f('budget.due'), 2026)), '2026-02-02'); assert.equal(iso(ruleDate(f('fund.until'), 1999)), '2027-03-19'); assert.ok(Number.isNaN(ruleDate('ismeretlen', 2028)));
  // az igazolás határideje hat nappal az elektorok ülése előtt (2024: december 11.)
  assert.equal(iso(ruleDate(f('ec.meet'), 2024) - Number(f('ec.cert'))), '2024-12-11');
  // a helyi naptár megegyezik a közös naptárral
  for (let d = -40000; d < 40000; d += 331) assert.equal(ruleDate(iso(d), 0), d);
  assert.equal(iso(sameWeekdayInYear(day('2024-03-05'), 2028)), '2028-03-07'); assert.equal(iso(sameWeekdayInYear(day('2026-05-30'), 2027)), '2027-05-29');
});

test('amerikai szabályok: szövetségi táblák', () => {
  const ir = institutionalRules();
  assert.equal(ir.length, 52); assert.equal(new Set(ir.map((r) => r.id)).size, 52);
  assert.deepEqual(ir.filter((r) => !r.opened).map((r) => r.id), ['house_size_435', 'scotus_size_9', 'debt_limit', 'appropriations_calendar']);
  assert.deepEqual(ir[0], { id: 'house_impeach', topic: 'impeachment', citation: 'U.S. Const. art. I, §2, cl. 5', opened: true, src: 'const' });
  assert.ok(ir.every((r) => r.citation.length > 3 && ruleSource(r.src) !== undefined));
  for (const k of fedRuleKeys()) for (const id of fedRuleRefs(k)) assert.ok(ir.some((r) => r.id === id), `ismeretlen szabályhivatkozás: ${k} ${id}`);
  assert.deepEqual(successionOrder(), ['vp', 'spk', 'ppt', 'state', 'treas', 'def', 'ag', 'int', 'agri', 'comm', 'labor', 'hhs', 'hud', 'dot', 'energy', 'edu', 'va', 'dhs']);
  assert.ok(successionOrder().every((c) => SUCCESSION_HU[c].length > 3));
  // finanszírozási hézagok (CRS): teljes napok az első és a lezáró nap különbségéből
  const gaps = fundingGaps();
  assert.equal(gaps.length, 8);
  assert.deepEqual(gaps.map((g) => [g.fy, d2(g.from), d2(g.to), g.days, g.bills]), [
    [1996, null, null, 5, null], [1996, null, null, 21, null], [2014, '2013-10-01', '2013-10-17', 16, 12], [2018, '2018-01-20', '2018-01-22', 2, 12],
    [2019, '2018-12-22', '2019-01-25', 34, 7], [2026, '2025-10-01', '2025-11-12', 42, 12], [2026, '2026-01-31', '2026-02-03', 3, 6], [2026, '2026-02-14', '2026-04-30', 75, 1]]);
  for (const g of gaps) if (g.from !== null && g.to !== null) assert.equal(g.to - g.from, g.days);
  const sh = shutdowns();
  assert.equal(sh.length, 13); assert.deepEqual(sh[0], { year: 1980, days: 1, scope: 'p', furloughed: 1600 }); assert.deepEqual(sh[10], { year: 2025, days: 43, scope: 'a', furloughed: 900000 });
  assert.deepEqual(sh[12], { year: 2026, days: 76, scope: 'p', furloughed: null }); assert.ok(sh.every((s) => s.scope in RULE_CODES_HU.shutdownScope));
  // adósságplafon (OMB 7.3 tábla)
  const debt = debtLimitHistory();
  assert.equal(debt.length, 124); assert.equal(debt.filter((s) => s.kind === 'suspended').length, 8); assert.equal(debt.filter((s) => s.kind === 'exempt').length, 2);
  assert.deepEqual({ ...debt[0], enacted: iso(debt[0].enacted) }, { enacted: '1940-06-25', effective: debt[0].enacted, kind: 'limit', limit: 49, until: null });
  assert.deepEqual({ ...debt[123], enacted: iso(debt[123].enacted) }, { enacted: '2025-07-04', effective: debt[123].enacted, kind: 'limit', limit: 41104, until: null });
  assert.ok(debt.every((s, i) => i === 0 || s.enacted >= debt[i - 1].enacted));
  assert.deepEqual(debtLimitAt(day('1930-01-01')), { limit: null, suspended: false, until: null });
  assert.deepEqual(debtLimitAt(day('2001-01-01')), { limit: 5950, suspended: false, until: null });
  assert.deepEqual(debtLimitAt(day('2009-01-01')), { limit: 11315, suspended: false, until: null });
  assert.deepEqual(debtLimitAt(day('2024-06-01')), { limit: null, suspended: true, until: day('2025-01-01') });
  assert.deepEqual(debtLimitAt(day('2025-01-02')), { limit: 36104, suspended: false, until: null });
  assert.deepEqual(debtLimitAt(day('2025-07-04')), { limit: 41104, suspended: false, until: null });
  assert.equal(debtLimitAt(day('2017-01-01')).suspended, true); assert.equal(debtLimitAt(day('2021-01-01')).suspended, true);
  // vétók, vitalezárások, vádemelési eljárások (szenátusi összesítések)
  const veto = vetoCounts(), sum = <T>(a: T[], f: (x: T) => number): number => a.reduce((s, x) => s + f(x), 0);
  assert.equal(veto.length, 47); assert.deepEqual([sum(veto, (v) => v.regular), sum(veto, (v) => v.pocket), sum(veto, (v) => v.overridden)], [1534, 1066, 113]);
  assert.deepEqual(veto[0], { from: 1789, to: 1797, regular: 2, pocket: 0, overridden: 0 }); assert.equal(veto[46].from, 2025);
  const clo = clotureCounts();
  assert.equal(clo.length, 55); assert.equal(clo[0].congress, 65); assert.equal(clo[54].congress, 119);
  assert.deepEqual([sum(clo, (c) => c.filed), sum(clo, (c) => c.votes), sum(clo, (c) => c.invoked)], [3224, 2656, 1890]);
  assert.ok(clo.every((c) => c.invoked <= c.votes));
  const imp = impeachmentTrials();
  assert.equal(imp.length, 22); assert.equal(imp.filter((t) => t.result === 'g').length, 8); assert.equal(imp.filter((t) => t.office === 'P').length, 4);
  assert.ok(imp.filter((t) => t.result === 'g').every((t) => t.office === 'J')); assert.deepEqual(imp[0], { year: 1799, office: 'S', result: 'd' }); assert.deepEqual(imp[21], { year: 2024, office: 'C', result: 'd' });
  assert.ok(imp.every((t) => t.office in RULE_CODES_HU.impeachOffice && t.result in RULE_CODES_HU.impeachResult));
});

test('amerikai szabályok: jelölési naptár és előválasztási napok', () => {
  const all = nominatingContests();
  assert.equal(all.length, 364);
  assert.deepEqual([2012, 2016, 2020, 2024].map((y) => [nominatingContests(y, 'D').length, nominatingContests(y, 'R').length]), [[0, 54], [59, 55], [57, 25], [56, 58]]);
  assert.ok(all.every((r) => r.st >= 0 && r.st <= 56 && r.kind in RULE_CODES_HU.nomKind && r.access in RULE_CODES_HU.nomAccess && r.atLarge in RULE_CODES_HU.nomAlloc && r.district in RULE_CODES_HU.nomAlloc));
  assert.ok(all.every((r) => r.day === null || iso(r.day).startsWith(String(r.year))));
  // pártonként és évenként a nap nélküli (elmaradt vagy dátum nélküli) sorok állnak elöl, utánuk a versenyek időrendben
  for (const y of [2012, 2016, 2020, 2024]) for (const p of ['D', 'R'] as const) {
    const rows = nominatingContests(y, p), days = rows.map((r) => r.day ?? -Infinity);
    assert.ok(days.every((d, i) => i === 0 || d >= days[i - 1]), `${y} ${p}: a sorok nincsenek időrendben`);
  }
  const first = (y: number, p: 'D' | 'R'): [string, string | null, string] => { const r = nominatingContests(y, p).find((x) => x.day !== null)!; return [U[r.st], d2(r.day), r.kind]; };
  assert.deepEqual(first(2024, 'R'), ['IA', '2024-01-15', 'C']); assert.deepEqual(first(2024, 'D'), ['NH', '2024-01-23', 'P']); assert.deepEqual(first(2016, 'D'), ['IA', '2016-02-01', 'C']);
  assert.deepEqual(first(2012, 'R'), ['IA', '2012-01-03', 'C']);
  // FEC: elnöki előválasztás és kaukusz
  const pres = (u: string, y: number, p: 'D' | 'R'): (string | null)[] => { const r = presidentialContestDates(ix(u), y, p); return [d2(r.primary), d2(r.caucus), r.status]; };
  assert.deepEqual(pres('NH', 2024, 'R'), ['2024-01-23', null, 'doc']); assert.deepEqual(pres('IA', 2024, 'R'), [null, '2024-01-15', 'doc']); assert.deepEqual(pres('SC', 2020, 'D'), ['2020-02-29', null, 'doc']);
  assert.deepEqual(pres('SC', 2024, 'D'), ['2024-02-03', null, 'doc']); assert.deepEqual(pres('SC', 2024, 'R'), ['2024-02-24', null, 'doc']);
  assert.deepEqual(pres('NH', 2028, 'D'), ['2028-01-25', null, 'est']); assert.deepEqual(pres('CA', 2026, 'D'), [null, null, 'none']);
  // FEC: kongresszusi előválasztás 2012–2026, a többi év az azonos fajtájú ciklus mintájából
  const cong = (u: string, y: number): (string | null)[] => { const r = congressionalPrimaryDates(ix(u), y); return [d2(r.primary), d2(r.runoff), r.status]; };
  assert.deepEqual(cong('TX', 2026), ['2026-03-03', '2026-05-26', 'doc']); assert.deepEqual(cong('TX', 2024), ['2024-03-05', '2024-05-28', 'doc']);
  assert.deepEqual(cong('TX', 2028), ['2028-03-07', '2028-05-23', 'est']); assert.deepEqual(cong('TX', 2030), ['2030-03-05', '2030-05-28', 'est']);
  assert.deepEqual(cong('CA', 2024), ['2024-03-05', null, 'doc']); assert.deepEqual(cong('CA', 2026), ['2026-06-02', null, 'doc']); assert.deepEqual(cong('GA', 2027), [null, null, 'none']);
  assert.deepEqual(cong('AS', 2026), [null, null, 'doc']); assert.deepEqual(cong('PR', 2024), ['2024-06-02', null, 'doc']);
  // Louisiana: 2026-ban pártonkénti előválasztás a szenátusi helyre, a képviselőházi helyekre a novemberi közös forduló
  const la = congressionalPrimaryDates(ix('LA'), 2026);
  assert.deepEqual([d2(la.primary), d2(la.runoff), la.status], ['2026-05-16', '2026-06-27', 'doc']);
  assert.deepEqual(la.extra.map((e) => [e.runoff, iso(e.day), e.scope]), [[false, '2026-11-03', 'H'], [true, '2026-12-12', 'H']]);
  assert.deepEqual(cong('LA', 2024), [null, null, 'doc']); assert.deepEqual(cong('LA', 2028), ['2028-05-20', '2028-06-24', 'est']);
  assert.deepEqual(congressionalPrimaryDates(ix('NY'), 2022).extra.map((e) => [e.runoff, iso(e.day), e.scope]), [[false, '2022-08-23', 'H']]);
  // a hónapkulcsok az FEC utolsó ciklusaival egyeznek
  for (const u of U) {
    const mid = val(u, 'prim.month.mid'), pr = val(u, 'prim.month.pres'), a = congressionalPrimaryDates(ix(u), 2026).primary, b = congressionalPrimaryDates(ix(u), 2024).primary;
    if (mid !== null) assert.equal(a === null ? null : Number(iso(a).slice(5, 7)), mid, u + ': félidős hónap');
    if (pr !== null) assert.equal(b === null ? null : Number(iso(b).slice(5, 7)), pr, u + ': elnökválasztási évi hónap');
  }
});

test('amerikai szabályok: új térképek és intézményi népszavazások 2025–2026', () => {
  const maps = midDecadeMaps();
  assert.deepEqual(maps.map((m) => [U[m.st], iso(m.day), m.by, m.why]), [
    ['TX', '2025-08-29', 'L', 'l'], ['NC', '2025-10-22', 'L', 'l'], ['OH', '2025-10-31', 'C', 'r'], ['CA', '2025-11-04', 'L', 'v'], ['UT', '2025-11-10', 'J', 'j'],
    ['FL', '2026-05-04', 'L', 'l'], ['TN', '2026-05-07', 'L', 'l'], ['LA', '2026-05-29', 'L', 's'], ['AL', '2026-06-02', 'L', 'i']]);
  assert.ok(maps.every((m) => m.by in RULE_CODES_HU.mapBy && m.why in RULE_CODES_HU.mapWhy));
  const tries = mapAttempts();
  assert.deepEqual(tries.map((m) => U[m.st] + ':' + m.outcome), ['AR:j', 'CO:b', 'IN:f', 'KS:f', 'MD:a', 'MO:r', 'NY:j', 'SC:f', 'VA:v', 'WI:j']);
  assert.ok(tries.every((m) => m.outcome in RULE_CODES_HU.mapTry));
  const bm = ruleMeasures2026();
  assert.equal(bm.length, 53); assert.equal(bm.filter((b) => b.passed).length, 33);
  assert.ok(bm.every((b) => b.theme in RULE_CODES_HU.measureTheme && b.origin in RULE_CODES_HU.measureOrigin && b.yes > 0 && b.yes < 100 && b.name.length > 3 && iso(b.day).startsWith('2026')));
  // a szabálycellát módosító öt elfogadott kérdés; a mai cellák már az új értéket mutatják
  const changed = bm.filter((b) => b.ruleKey !== null);
  assert.deepEqual(changed.map((b) => [U[b.st], iso(b.day), b.name, b.yes, b.origin, b.ruleKey, b.ruleValue]), [
    ['IA', '2026-11-03', 'Amendment 1', 56.23, 'L', 'leg.tax.super', '2/3'], ['LA', '2026-11-03', 'Amendment 4', 55.93, 'L', 'gov.limit', '2a'],
    ['MA', '2026-11-03', 'Question 4', 56.7, 'C', 'sdr', 1], ['NV', '2026-11-03', 'Question 7', 62.14, 'C', 'vid', 'pr'], ['NM', '2026-11-03', 'Constitutional Amendment 1', 75.08, 'L', 'veto.pocket', 0]]);
  for (const b of changed) { assert.ok(b.passed); assert.equal(stRuleValue(b.st, b.ruleKey!), b.ruleValue); assert.notEqual(stRuleAt(b.st, b.ruleKey!, b.day - 1).v, b.ruleValue); }
  // többségi igen ellenére elbukott kérdések: a megerősítési küszöb magasabb az egyszerű többségnél
  const lost = bm.filter((b) => !b.passed && b.yes >= 50);
  assert.deepEqual(lost.map((b) => [U[b.st], b.name, b.yes, val(U[b.st], 'amend.ratify')]), [['CO', 'Amendment 85', 51.15, 'p55'], ['NH', 'Abolish Office of Register of Probate Amendment', 64.77, 'p67']]);
});

test('amerikai szabályok: a javított kétes cellák (README-fixes.md)', () => {
  // törvényhozási cikluskorlátok: Arkansas tizenkét egymást követő év, Dél-Dakota négy egymást követő kétéves ciklus mindkét házban
  assert.deepEqual([val('AR', 'leg.limit.u'), val('AR', 'leg.limit.l'), val('AR', 'leg.limit.ret')], ['y12', 'y12', 1]);
  assert.deepEqual([val('SD', 'leg.limit.u'), val('SD', 'leg.limit.l'), val('SD', 'leg.limit.ret')], ['c4', 'c4', 1]);
  assert.deepEqual([val('LA', 'leg.limit.u'), val('LA', 'leg.limit.l'), val('ME', 'leg.limit.u'), val('OH', 'leg.limit.u'), val('OH', 'leg.limit.l'), val('FL', 'leg.limit.l')], ['c3', 'c3', 'c4', 'c2', 'c4', 'c4']);
  assert.deepEqual(where('leg.limit.ret', (v) => v === 0), ['CA', 'MI', 'MO', 'NV', 'ND', 'OK']); // élethosszig szóló korlát
  // a c kód egymást követő ciklust jelent, ezért kihagyás után vissza lehet térni; ahol nincs korlát, a kulcs nem értelmezhető
  for (const st of S50) { const u = String(val(st, 'leg.limit.u')), r = stRuleCell(ix(st), 'leg.limit.ret'); assert.equal(r.status === 'na', u === '0', st); if (u[0] === 'c') assert.equal(r.v, 1, st); }
  assert.equal(at('AR', 'leg.limit.l', '1990-01-01')[1], 'none'); assert.deepEqual(['2001-01-21', '2017-01-21', '2020-12-31', '2021-01-21'].map((d) => at('AR', 'leg.limit.l', d)[0]), ['t3', 'y16', 'y16', 'y12']);
  assert.deepEqual([at('ND', 'leg.limit.u', '2021-01-21'), at('MI', 'leg.limit.u', '2021-01-21'), at('CA', 'leg.limit.l', '2009-01-21')], [['0', 'doc'], ['t2', 'doc'], ['t3', 'doc']]);
  for (const st of ['ID', 'UT', 'WY']) assert.equal(at(st, 'leg.limit.u', '2001-01-21')[1], 'none', st);
  // az általános választás második fordulójának köre
  assert.deepEqual(['GA', 'LA', 'MS'].map((st) => val(st, 'gen.runoff.scope')), ['all', 'all', 'sw']); assert.equal(stRuleCell(ix('AL'), 'gen.runoff.scope').status, 'na');
  // az Északi-Mariana-szigetek főügyésze 2015. január 12. óta választott; Oregonban 2012. június 29. óta nincs választott oktatási vezető
  assert.deepEqual([at('MP', 'exec.ag', '2009-01-21')[0], at('MP', 'exec.ag', '2015-01-12')[0], val('MP', 'exec.ag')], ['a', 'e', 'e']);
  assert.deepEqual([at('OR', 'exec.edu', '2009-01-21')[0], at('OR', 'exec.edu', '2017-01-21')[0], val('OR', 'exec.edu')], ['e', 'a', 'a']);
  // a történelmi tisztségviselői táblával egyeztetett cellák (README-fixes.md, 2. rész): a változás napja előtt és a napján
  const flip = (st: string, k: StRuleKey, d: string): unknown[] => [at(st, k, iso(day(d) - 1)), at(st, k, d)];
  for (const k of ['exec.edu', 'exec.sos'] as const) assert.deepEqual(flip('FL', k, '2003-01-07'), [['e', 'doc'], ['a', 'doc']], k);
  assert.deepEqual(flip('FL', 'exec.comp', '2003-01-07'), [['e', 'doc'], ['x', 'doc']]); assert.deepEqual(flip('MN', 'exec.treas', '2003-01-06'), [['e', 'doc'], ['a', 'doc']]); assert.deepEqual(flip('GU', 'exec.ag', '2003-01-06'), [['a', 'doc'], ['e', 'doc']]);
  assert.deepEqual(flip('DC', 'exec.ag', '2015-01-02'), [['a', 'doc'], ['e', 'doc']]); assert.deepEqual(flip('IN', 'exec.edu', '2021-01-11'), [['e', 'doc'], ['a', 'doc']]);
  assert.deepEqual(flip('NJ', 'gov.lg', '2009-11-03'), [[0, 'doc'], [1, 'doc']]); assert.deepEqual(flip('NJ', 'gov.lg.elect', '2009-11-03'), [['n', 'doc'], ['j', 'doc']]); assert.deepEqual(flip('NJ', 'gov.succ', '2010-01-19'), [['ps', 'doc'], ['lg', 'doc']]);
  // Amerikai Szamoa felsőháza: négyéves megbízatás; a négyévenkénti rend nem igazolt
  assert.equal(val('AS', 'leg.u.term'), 4); assert.deepEqual([stRuleCell(ix('AS'), 'leg.u.stagger').v, stRuleCell(ix('AS'), 'leg.u.stagger').proof], ['p', 'u']);
});

test('amerikai szabályok: dátumozott kamarai létszámok', () => {
  const seats = (st: string, h: 'u' | 'l', d: string) => at(st, h === 'u' ? 'leg.u.seats' : 'leg.l.seats', d)[0];
  assert.deepEqual(['2001-01-21', '2002-12-31', '2003-01-01', '2009-01-21', '2012-12-31', '2013-01-01', '2025-01-21'].map((d) => seats('NY', 'u', d)), [61, 61, 62, 62, 62, 63, 63]);
  assert.deepEqual([seats('ND', 'u', '2001-01-21'), seats('ND', 'l', '2001-01-21'), seats('ND', 'u', '2002-12-01'), seats('ND', 'l', '2002-12-01')], [49, 98, 47, 94]);
  assert.deepEqual([seats('RI', 'u', '2003-01-06'), seats('RI', 'l', '2003-01-06'), seats('RI', 'u', '2003-01-07'), seats('RI', 'l', '2003-01-07')], [50, 100, 38, 75]);
  // a korábbi körzetszerkezet helyösszege ugyanaz, mint a korábbi létszám
  for (const st of ['NY', 'ND', 'RI', 'WY']) for (const h of ['u', 'l'] as const) for (const d of ['2001-01-21', '2009-01-21', '2017-01-21', '2025-01-21']) {
    const m = String(at(st, h === 'u' ? 'leg.u.mmd' : 'leg.l.mmd', d)[0]), n = m.split(' ').reduce((a, x) => { const [p, q] = x.split('x').map(Number); return a + p * q; }, 0); assert.equal(n, seats(st, h, d), `${st} ${h} ${d}`);
  }
});
