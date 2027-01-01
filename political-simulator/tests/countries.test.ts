/** Országmodulok: a 14 ország naptára, kormányalakítási és -buktatási szabályai, választási rendszere, 12 éves futása és a hírszövegek intézménynevei. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { dayOf, iso, parseDay, weekday, ymd } from '../src/core/calendar.ts';
import { MODULES, MODULE_IDS } from '../src/institutions/modules/index.ts';
import { addMonths, blockedKinds, canCitizenReferendum, canDissolve, canJudicialReview, canNoConfidence, formationRule, headTermEnds, headVoteDay, localize, nextRegular, snapDay, term } from '../src/institutions/rules.ts';
import { archiveOf, startRow, govEstimated } from '../src/world/archive.ts';
import { govDerived, overdueVote } from '../src/world/build.ts';
import { GOVERNING, NEWER, NOT_HELD } from '../src/world/known.ts';
import { blockedCommand, collegeElection } from '../src/institutions/country.ts';
import { exec } from '../src/game/commands.ts';
import { upcoming } from '../src/politics/calendar.ts';
import { moduleStatus } from '../src/institutions/status.ts';
import { CORRECTIONS, COUNTRIES, FIXED, ROW } from '../src/world/data.ts';
import { SCENARIOS } from '../src/institutions/modules/hungary.ts';
import { HIST_SCENARIOS } from '../src/institutions/modules/hu-history.ts';
import { govOf } from '../src/polity/regime.ts';
import { D } from '../src/polity/dims.ts';
import type { Country, ElectionRecord, World } from '../src/world/types.ts';

/** A jogszabályokból kézzel felvett elvárások (a modulfájloktól függetlenül leírva): a legutóbbi dokumentált választás utáni rendes választás napja és hétnapja, a választási rendszer, a házak létszáma, a kormányalakítás és -buktatás szabálya. */
interface Want { next: string; wd: number; kind: string; lower: number; term: number; upper: [number, boolean] | null; inv: string; nc: string; defeat: string; by: string; head: string; pm: string; early: string }
const WANT: Record<string, Want> = {
  USA: { next: '2028-11-07', wd: 2, kind: 'fptp', lower: 435, term: 24, upper: [100, true], inv: 'none', nc: 'none', defeat: 'formation', by: 'college', head: 'elnök', pm: 'elnök', early: 'none' },
  GBR: { next: '2029-06-28', wd: 4, kind: 'fptp', lower: 650, term: 60, upper: [0, false], inv: 'none', nc: 'simple', defeat: 'dissolve_or_resign', by: 'hereditary', head: 'király', pm: 'miniszterelnök', early: 'pm' },
  DEU: { next: '2029-02-25', wd: 0, kind: 'mmp', lower: 630, term: 48, upper: [69, false], inv: 'all', nc: 'constructive', defeat: 'formation', by: 'assembly', head: 'szövetségi elnök', pm: 'kancellár', early: 'deadlock' },
  FRA: { next: '2029-07-01', wd: 0, kind: 'tworound', lower: 577, term: 60, upper: [348, false], inv: 'none', nc: 'simple', defeat: 'formation', by: 'direct', head: 'köztársasági elnök', pm: 'miniszterelnök', early: 'head' },
  ITA: { next: '2027-09-19', wd: 0, kind: 'parallel', lower: 400, term: 60, upper: [205, true], inv: 'present', nc: 'simple', defeat: 'formation', by: 'assembly', head: 'köztársasági elnök', pm: 'miniszterelnök', early: 'deadlock' },
  ESP: { next: '2030-11-24', wd: 0, kind: 'pr_regional', lower: 350, term: 48, upper: [265, true], inv: 'present', nc: 'constructive', defeat: 'formation', by: 'hereditary', head: 'király', pm: 'miniszterelnök', early: 'pm' },
  POL: { next: '2027-10-10', wd: 0, kind: 'pr_regional', lower: 460, term: 48, upper: [100, true], inv: 'present', nc: 'constructive', defeat: 'formation', by: 'direct', head: 'köztársasági elnök', pm: 'miniszterelnök', early: 'deadlock' },
  AUT: { next: '2029-09-23', wd: 0, kind: 'pr', lower: 183, term: 60, upper: [60, false], inv: 'none', nc: 'simple', defeat: 'formation', by: 'direct', head: 'szövetségi elnök', pm: 'kancellár', early: 'pm' },
  ROU: { next: '2028-11-26', wd: 0, kind: 'pr', lower: 331, term: 48, upper: [136, true], inv: 'all', nc: 'simple', defeat: 'formation', by: 'direct', head: 'államelnök', pm: 'miniszterelnök', early: 'deadlock' },
  SVK: { next: '2027-09-25', wd: 6, kind: 'pr', lower: 150, term: 48, upper: null, inv: 'present', nc: 'simple', defeat: 'formation', by: 'direct', head: 'köztársasági elnök', pm: 'miniszterelnök', early: 'deadlock' },
  CZE: { next: '2029-09-29', wd: 6, kind: 'pr_regional', lower: 200, term: 48, upper: [81, true], inv: 'present', nc: 'simple', defeat: 'formation', by: 'direct', head: 'köztársasági elnök', pm: 'miniszterelnök', early: 'deadlock' },
  CAN: { next: '2029-10-15', wd: 1, kind: 'fptp', lower: 343, term: 48, upper: [105, false], inv: 'none', nc: 'simple', defeat: 'dissolve_or_resign', by: 'hereditary', head: 'király', pm: 'miniszterelnök', early: 'pm' },
  JPN: { next: '2030-02-03', wd: 0, kind: 'parallel', lower: 465, term: 48, upper: [248, true], inv: 'present', nc: 'simple', defeat: 'dissolve_or_resign', by: 'hereditary', head: 'császár', pm: 'miniszterelnök', early: 'pm' },
  AUS: { next: '2028-04-29', wd: 6, kind: 'irv', lower: 150, term: 36, upper: [76, true], inv: 'none', nc: 'simple', defeat: 'dissolve_or_resign', by: 'hereditary', head: 'király', pm: 'miniszterelnök', early: 'pm' },
};
const IDS = (process.env.ORSZAGOK ? process.env.ORSZAGOK.split(',') : Object.keys(WANT));
/** a hónap n-edik adott hétnapja, a modul kódjától függetlenül számolva */
const nth = (y: number, m: number, wd: number, k: number): number => { let d = dayOf(y, m, 1); while (weekday(d) !== wd) d++; return d + 7 * (k - 1); };
const usDay = (y: number): number => nth(y, 11, 1, 1) + 1, caDay = (y: number): number => nth(y, 10, 1, 3);
const sum = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);
let base: World | null = null; const hun = (): World => (base ??= newGame({ seed: 'orszagok', mode: 'observer', country: 'HUN' }));

test('országmodulok: mind a 14 ország megvan, forrásokkal, és egyik sem magyar szabályokat kap', () => {
  assert.deepEqual([...MODULE_IDS].sort(), Object.keys(WANT).sort());
  for (const id of MODULE_IDS) { const M = MODULES[id]; assert.equal(M.id, id); assert.ok(M.sources.length >= 2, `${id}: kevés forrás`); for (const s of M.sources) { assert.ok(s.ref.length > 8, `${id}: üres hivatkozás`); assert.ok(['megnyitva', 'megerősítve', 'megjelölve'].includes(s.proof)); if (s.proof === 'megnyitva') assert.ok(s.url, `${id}: megnyitott forrás cím nélkül`); } assert.ok(Array.isArray(M.unverified) && Array.isArray(M.model) && M.missing.length > 0, `${id}: a hiányok listája üres`); }
  assert.equal(hun().countries.HUN.inst.rules, undefined, 'Magyarország nem országmodulból kapja a szabályait');
});

for (const id of IDS) test(`${id}: naptár, választási rendszer, házak, kormányalakítás és -buktatás a szabály szerint`, () => {
  const w = hun(), c = w.countries[id], i = c.inst, R = i.rules!, W = WANT[id], f = formationRule(c);
  assert.ok(R, 'nincs szabály'); assert.equal(iso(c.nextElection), W.next); assert.equal(weekday(c.nextElection), W.wd); assert.equal(R.cal.weekday, W.wd); assert.equal(R.cal.early, W.early);
  assert.equal(i.electoral.kind, W.kind); assert.equal(i.lower.seats, W.lower); assert.equal(i.lower.termMonths, W.term); assert.equal(sum(Object.fromEntries(c.parties.map((p) => [p.id, p.seats]))), W.lower, 'a pártok mandátumösszege');
  if (!W.upper) assert.equal(i.upper, null); else { assert.equal(i.upper!.elected, W.upper[1]); if (W.upper[0]) assert.equal(i.upper!.seats, W.upper[0]); assert.equal(!!c.upper, W.upper[1]); if (c.upper) { assert.equal(sum(c.upper.seats), W.upper[0]); assert.equal(c.upper.est, true, 'a kezdő felsőházi összetétel becslésként jelölt'); } }
  assert.equal(f.investiture, W.inv); assert.equal(f.noConfidence, W.nc); assert.equal(f.onDefeat, W.defeat); assert.equal(canNoConfidence(c), W.nc !== 'none'); assert.equal(blockedKinds(c).includes('confidence'), W.nc === 'none');
  assert.equal(canCitizenReferendum(c), false); assert.equal(blockedKinds(c).includes('courtcase'), !canJudicialReview(c));
  assert.equal(R.head.by, W.by); assert.equal(i.head.title, W.head); assert.equal(term(c, 'head'), W.head); assert.equal(i.pmTitle, W.pm); assert.equal(term(c, 'pm'), W.pm); assert.equal(term(c, 'lower'), i.lower.name); assert.notEqual(term(c, 'lower'), 'Országgyűlés'); assert.notEqual(term(c, 'currency'), 'forint');
  // a rendes választások sora: hétnap és a megbízatás hossza
  let d = c.lastElection; const tm = i.lower.termMonths;
  for (let k = 0; k < 6; k++) { const nx = nextRegular(c, d); assert.equal(weekday(nx), W.wd, `${iso(nx)} hétnapja`); assert.ok(nx > d);
    if (id === 'USA') { const y = ymd(nx).y; assert.equal(y % 2, 0); assert.equal(nx, usDay(y)); }
    else if (id === 'CAN') { assert.equal(nx, caDay(ymd(d).y + 4)); }
    else if (id === 'DEU') { const from = d + 30; assert.ok(nx >= addMonths(from, 46) - 1 && nx <= addMonths(from, 48), `${iso(nx)} a 46–48. hónapon kívül`); }
    else { const lim = addMonths(d, tm); assert.ok(nx <= lim && lim - nx < 7, `${iso(nx)} nem a megbízatás utolsó hetében`); }
    d = nx; }
  // előrehozott választás napja: a szabály hétnapján, az ablakon belül (ahol van feloszlatás)
  if (W.early !== 'none') { const s = snapDay(R, w.day); assert.equal(weekday(s), W.wd); assert.ok(s - w.day >= R.cal.snap[0] - 6 && s - w.day <= R.cal.snap[1] + 6, `${s - w.day} nap`); }
  // államfőválasztás napja
  if (W.by === 'direct' || W.by === 'assembly') { assert.ok(c.headUntil && c.headUntil > w.day, 'nincs megbízatási határidő'); const v = headVoteDay(R, c.headUntil!, w.day); assert.ok(v < c.headUntil! && c.headUntil! - v >= R.head.lead && c.headUntil! - v < R.head.lead + 7); if (W.by === 'direct') assert.equal(weekday(v), R.head.weekday); }
  else if (W.by === 'hereditary') assert.equal(c.headUntil, undefined);
  if (id === 'FRA') { const v = headVoteDay(R, c.headUntil!, w.day), lead = c.headUntil! - v; assert.ok(lead >= 20 && lead <= 35, `az első forduló ${lead} nappal a megbízatás vége előtt`); }
  if (id === 'USA') { assert.equal(iso(c.headUntil!), '2029-01-20'); assert.equal(c.headTerms, 2, 'a hivatalban lévő elnök második megbízatása (2017–2021 és 2025–)'); }
  // a modullap nem kaphat „részletes” besorolást
  const st = moduleStatus(id, '2027-01-01'); assert.notEqual(st.grade, 'detailed'); for (const k of ['history', 'people', 'local']) assert.equal(st.items.find((x) => x.k === k)!.level, 'none'); for (const k of ['rules2', 'head', 'form']) assert.equal(st.items.find((x) => x.k === k)!.level, 'part'); assert.equal(st.items.find((x) => x.k === 'cal')!.level, R.cal.rule === 'fixed_date' ? 'ok' : 'part'); assert.ok(st.items.every((x) => !/undefined|NaN/.test(x.text)));
});

test('intézménynevek: a hírszöveg az ország saját intézményeit nevezi meg, a csere idempotens', () => {
  const w = hun(), S = ['Az Országgyűlés elfogadta a törvényt.', 'A köztársasági elnök aláírta; a köztársasági elnököt bírálják.', 'A miniszterelnök bejelentette, a miniszterelnöki hivatal közölte.', 'Gyengült a forint, a forintot védik.', 'Az Alkotmánybírósághoz fordultak. Az Alkotmánybíróság döntött.', 'Kilépett egy országgyűlési képviselő.', 'Az Országgyűlésben vita volt az Országgyűlés feloszlatásáról.'];
  const L = (id: string, s: string): string => localize(s, w.countries[id]);
  assert.equal(L('DEU', S[0]), 'A Bundestag elfogadta a törvényt.'); assert.equal(L('DEU', S[2]), 'A kancellár bejelentette, a kancellári hivatal közölte.'); assert.equal(L('DEU', S[4]), 'A Szövetségi Alkotmánybírósághoz fordultak. A Szövetségi Alkotmánybíróság döntött.'); assert.equal(L('DEU', S[3]), 'Gyengült az euró, az eurót védik.');
  assert.equal(L('USA', S[1]), 'Az elnök aláírta; az elnököt bírálják.'); assert.equal(L('USA', S[4]), 'A Legfelsőbb Bírósághoz fordultak. A Legfelsőbb Bíróság döntött.'); assert.equal(L('USA', S[6]), 'A Képviselőházban vita volt a Képviselőház feloszlatásáról.');
  assert.equal(L('GBR', S[1]), 'A király aláírta; a királyt bírálják.'); assert.equal(L('GBR', S[3]), 'Gyengült a font, a fontot védik.'); assert.equal(L('CAN', S[1]), 'A főkormányzó aláírta; a főkormányzót bírálják.'); assert.equal(L('FRA', S[4]), 'Az Alkotmánytanácshoz fordultak. Az Alkotmánytanács döntött.'); assert.equal(L('POL', S[3]), 'Gyengült a zloty, a zlotyt védik.'); assert.equal(L('JPN', S[5]), 'Kilépett egy képviselő.');
  for (const id of MODULE_IDS) for (const s of S) { const a = L(id, s); assert.equal(L(id, a), a, `${id}: nem idempotens: ${s}`); assert.ok(!/Országgyűlés|országgyűlési|forint/.test(a), `${id}: ${a}`); }
  for (const s of S) assert.equal(localize(s, w.countries.HUN), s, 'a magyar szöveg változatlan');
});

/** 12 éves megfigyelő játék egy országban; a saját ország híreit és a választásokat gyűjti */
function play(id: string, years = 12): { w: World; own: { day: number; title: string; body: string; topic: string }[]; heads: { day: number; actor: string }[]; govs: number[]; special: Set<string> } {
  const w = newGame({ seed: 'orszag' + id, mode: 'observer', country: id }), n = w.nation, seen = new Set<string>(), own: { day: number; title: string; body: string; topic: string }[] = [], heads: { day: number; actor: string }[] = [], govs: number[] = [], special = new Set<string>();
  let h = n.president.actor, g = n.government?.no;
  for (let d = 0; d < Math.round(365.25 * years); d++) { tick(w);
    for (let k = n.news.length - 1; k >= 0 && k >= n.news.length - 80; k--) { const x = n.news[k]; if (seen.has(x.id)) continue; seen.add(x.id); if (!x.country || x.country === id) own.push(x); }
    for (let k = n.bills.length - 1; k >= 0 && k >= n.bills.length - 12; k--) if (n.bills[k].special) special.add(n.bills[k].special!);
    if (n.president.actor !== h) { h = n.president.actor; heads.push({ day: w.day, actor: h }); } if (n.government?.no !== g) { g = n.government?.no; govs.push(w.day); } }
  // a hírek szövege a nap végén kapja meg végső alakját: a gyűjtött tételek ugyanazok az objektumok
  return { w, own, heads, govs, special };
}
const HU_ONLY = /Országgyűlés|országgyűlési|forint|vármegy|Kúria|Alaptörvény|Sándor-palot|főpolgármester|Nemzeti Választási|kétharmados többséget szerzett|200 000 aláírás|kétszázezer aláírás/;

for (const id of IDS) test(`${id}: 12 éves játék hiba nélkül, a választások a szabály szerinti napokon, magyar intézménynevek nélkül`, () => {
  const { w, own, heads, govs, special } = play(id), n = w.nation, c = w.countries[id], i = c.inst, R = i.rules!, W = WANT[id], end = w.day;
  const par = n.elections.filter((e) => e.kind === 'parliament' && e.simulated), pres = n.elections.filter((e) => e.kind === 'president' && e.simulated);
  assert.ok(par.length >= Math.floor(144 / W.term) - 1, `kevés választás: ${par.length}`);
  let prev = par.length && n.elections.find((e) => e.kind === 'parliament' && !e.simulated)?.day || parseDay(W.next) - 1;
  assert.equal(iso(par[0].day), W.early === 'none' || par[0].day === parseDay(W.next) ? W.next : iso(par[0].day));
  for (const e of par) { assert.equal(weekday(e.day), W.wd, `${iso(e.day)} hétnapja`); if (id === 'USA') assert.equal(e.day, usDay(ymd(e.day).y)); else if (id === 'CAN') assert.ok(e.day <= caDay(ymd(prev).y + 4), `${iso(e.day)} a rögzített nap után`); else if (prev < e.day && prev > w.start - 3000) assert.ok(e.day <= addMonths(prev, W.term) + (id === 'DEU' ? 45 : 0), `${iso(e.day)} túl a megbízatáson (${iso(prev)} után)`); prev = e.day; }
  if (id === 'USA') { assert.deepEqual(par.map((e) => ymd(e.day).y), [2028, 2030, 2032, 2034, 2036, 2038]); assert.deepEqual(pres.map((e) => ymd(e.day).y), [2028, 2032, 2036]); for (const e of pres) { assert.equal(e.day, usDay(ymd(e.day).y)); assert.equal(sum(e.seats), 538, 'elektori szavazatok'); } for (const h of heads) { const t = ymd(h.day); assert.ok((t.m === 1 && t.d === 20 && t.y % 4 === 1) || own.some((x) => x.day === h.day && /tölti ki az elnöki megbízatást/.test(x.title)), `elnökváltás ${iso(h.day)}`); } assert.ok(!own.some((x) => /izalmatlansági/.test(x.title + x.body)), 'elnöki rendszerben nincs bizalmatlansági indítvány'); assert.equal(n.actors[n.government!.pm].role, 'elnök'); }
  if (W.by === 'direct') { assert.ok(pres.length >= 1, 'nem volt közvetlen államfőválasztás'); for (const e of pres) assert.equal(weekday(e.day), R.head.weekday, `államfőválasztás ${iso(e.day)}`); assert.ok(heads.length >= 1 || archiveOf(w, id).some((x) => x.kind === 'head')); }
  if (W.by === 'assembly') assert.ok(archiveOf(w, id).filter((x) => x.kind === 'head').length >= 1, 'a választógyűlés nem ült össze');
  if (W.by === 'hereditary') { assert.equal(pres.length, 0); assert.ok(n.president.until > end + 20000); assert.equal(n.actors[n.president.actor].role.replace(/^volt /, ''), W.head); }
  // kormányalakítás és -buktatás: beiktatási szavazás csak ott, ahol az ország szabálya előírja; elnöki rendszerben bizalmi kérdés sincs
  assert.ok(govs.length >= 1, 'nem alakult új kormány'); assert.equal(special.has('investiture'), W.inv !== 'none', `beiktatási szavazás (${[...special].join(', ')})`);
  if (W.inv === 'none' && W.by !== 'college') assert.ok(own.some((x) => /^Kinevezte /.test(x.title)), 'a kormányfő kinevezéséről nem jelent meg hír');
  if (W.nc === 'none') assert.ok(!special.has('noconfidence') && !special.has('confidence'), 'bizalmi szavazás elnöki rendszerben');
  assert.ok(!n.elections.some((e) => e.kind === 'local'), 'kitalált naptárú helyi választás');
  assert.ok(!own.some((x) => x.topic === 'politics' && /népszavazás/i.test(x.title) && /aláírás/.test(x.body)), 'magyar szabályú népszavazási kezdeményezés');
  const bad = own.filter((x) => HU_ONLY.test(x.title + ' ' + x.body) || (W.head !== 'köztársasági elnök' && /öztársasági elnök/.test(x.title + ' ' + x.body)) || (W.pm !== 'miniszterelnök' && /(?<![a-záéíóöőúüű-])[Mm]iniszterelnök(?![a-záéíóöőúüű-])/.test(x.title + ' ' + x.body)) || (!/lkotmánybíróság/.test(R.t.court) && /lkotmánybíróság/.test(x.title + ' ' + x.body)));
  assert.deepEqual(bad.slice(0, 3).map((x) => `${iso(x.day)} ${x.title} — ${x.body}`.slice(0, 200)), []);
  // archívum és felsőház
  const arch = archiveOf(w, id); assert.equal(arch.filter((x) => x.kind === 'lower' && x.sim).length, par.length); for (const x of arch.filter((x) => x.kind === 'lower' && x.sim && x.day < end - 120)) assert.ok(x.gov || /nem alakult kormány/.test(x.note ?? ''), `${iso(x.day)}: a választás utáni kormány hiányzik az archívumból`);
  if (W.upper?.[1]) { assert.equal(sum(c.upper!.seats), W.upper[0]); assert.ok(arch.some((x) => x.kind === 'upper'), 'nem volt felsőházi választás'); }
  if (id === 'CZE' || id === 'JPN') for (const x of arch.filter((x) => x.kind === 'upper')) { const t = ymd(x.day); assert.equal(weekday(x.day), id === 'CZE' ? 6 : 0); assert.equal(t.m, id === 'CZE' ? 10 : 7); assert.equal(t.y % (id === 'CZE' ? 2 : 3), 0); }
  // a naptár a szabály szerinti következő napot mutatja
  const up = upcoming(w); assert.ok(up.some((u) => u.kind === 'parliament' && weekday(u.day) === W.wd)); assert.ok(!up.some((u) => u.kind === 'local'));
});

test('elnöki megüresedés a félidős választás előtt: a megbízatás nem jár le, a félidős választás nem lesz elnökválasztás; a ciklus végén igen', () => {
  const w = newGame({ seed: 'megüresedés', mode: 'observer', country: 'USA' }), n = w.nation, ids = n.parties.filter((p) => p.active).map((p) => p.id), rec = { id: 'e0', day: w.day, list: Object.fromEntries(ids.map((p, i) => [p, i ? 0.2 : 0.5])), turnout: 0.6 } as unknown as ElectionRecord, k = n.elections.length;
  n.effect.cmTermEnd = w.day + 800; n.president.until = w.day + 45; n.actors[n.president.actor].active = false; assert.equal(headTermEnds(w), w.day + 800); assert.equal(collegeElection(w, rec), false); assert.equal(n.elections.length, k); w.countries.USA.nextElection = w.day + 32; assert.ok(!upcoming(w)[0].withHead, 'a naptár sem jelez elnökválasztást');
  n.effect.cmTermEnd = n.president.until = w.day + 75; assert.equal(collegeElection(w, rec), true); assert.equal(n.elections[k].kind, 'president'); assert.equal(upcoming(w)[0].withHead, true);
  const de = newGame({ seed: 'megüresedés', mode: 'observer', country: 'DEU' }); assert.equal(headTermEnds(de), de.nation.president.until);
});

test('játékosparancsok: amit az ország szabálya nem enged meg, azt a játék indoklással elutasítja', () => {
  const g = (id: string): World => newGame({ seed: 'parancs' + id, mode: 'observer', country: id });
  const us = g('USA'), gb = g('GBR'), de = g('DEU'), fr = g('FRA'), hu = g('HUN');
  assert.match(blockedCommand(us, 'snap'), /rögzített/); assert.match(blockedCommand(us, 'noconf'), /Elnöki rendszerben/); assert.match(blockedCommand(us, 'confidence'), /Elnöki rendszerben/);
  assert.equal(blockedCommand(gb, 'snap'), ''); assert.equal(blockedCommand(gb, 'noconf'), ''); assert.match(blockedCommand(de, 'snap'), /válság után/); assert.equal(blockedCommand(de, 'confidence'), ''); assert.match(blockedCommand(fr, 'snap'), /köztársasági elnök dönt/);
  for (const k of ['snap', 'noconf', 'confidence', 'decide']) assert.equal(blockedCommand(hu, k), '', 'Magyarországon a modul nem szól bele');
  assert.equal(exec(us, { k: 'snap' } as Parameters<typeof exec>[1]).ok, false); assert.equal(canDissolve(us), false); assert.equal(canDissolve(gb), true); assert.equal(canDissolve(hu), true);
});

test('a világ választásai magyar játék közben: szabály szerinti napok, archívum, hírek, azonos magból azonos eredmény', () => {
  const run = (): World => { const w = newGame({ seed: 'vilagvalasztas', mode: 'observer', country: 'HUN' }); for (let d = 0; d < 365 * 7; d++) tick(w); return w; };
  const w = run(), n = w.nation;
  for (const id of MODULE_IDS) { const W = WANT[id], a = archiveOf(w, id), low = a.filter((x) => x.kind === 'lower' && x.sim);
    assert.ok(low.length >= 1, `${id}: nem volt választás`); for (const x of low) { assert.equal(weekday(x.day), W.wd, `${id} ${iso(x.day)}`); assert.ok(x.seats && x.seats.length > 0 && x.gov, `${id}: hiányos archívumsor`); }
    if (id !== 'ESP') assert.equal(iso(low[0].day) <= W.next, true, `${id}: az első választás ${iso(low[0].day)}`);
    if (W.by === 'direct' || W.by === 'assembly' || W.by === 'college') assert.ok(a.some((x) => x.kind === 'head'), `${id}: nem volt államfőválasztás`); else assert.ok(!a.some((x) => x.kind === 'head'));
    assert.ok(n.news.some((x) => x.country === id) || low.every((x) => x.day < w.day - 900), `${id}: a választásról nem jelent meg hír`); }
  assert.deepEqual(archiveOf(w, 'USA').filter((x) => x.kind === 'lower' && x.sim).map((x) => iso(x.day)), ['2028-11-07', '2030-11-05', '2032-11-02']); assert.deepEqual(archiveOf(w, 'USA').filter((x) => x.kind === 'head').map((x) => iso(x.day)), ['2028-11-07', '2032-11-02']);
  assert.equal(JSON.stringify(run().archive), JSON.stringify(w.archive), 'a világ választásai nem determinisztikusak');
  assert.equal(JSON.parse(JSON.stringify(w)).archive.USA.length, w.archive!.USA.length, 'az archívum egyszerű JSON');
});

test('korábbi kezdőnap: a naptár a szabályból indul, a nem korhű összetétel jelölve van, a világ választásai lefutnak', (t) => {
  const sc = SCENARIOS.find((x) => x.start < '2025-01-01'); if (!sc) return t.skip('nincs korábbi kezdőnap a forgatókönyvek között');
  const w = newGame({ seed: 'korabbi', mode: 'observer', country: 'HUN', scenario: sc.id }), us = w.countries.USA, y = ymd(w.day).y, nov = (yy: number): number => { let d = parseDay(`${yy}-11-01`); while (weekday(d) !== 1) d++; return d + 1; };
  const first = [y, y + 1, y + 2].map((k) => k % 2 === 0 ? nov(k) : 0).find((d) => d > w.day)!;
  assert.equal(iso(us.nextElection), iso(first), 'az Egyesült Államok első választása a rögzített napon'); assert.equal(iso(us.headUntil!).slice(5), '01-20');
  for (const id of MODULE_IDS) { const c = w.countries[id], R = c.inst.rules!; assert.ok(c.nextElection > w.day, `${id}: a következő választás a kezdőnap után van`); assert.equal(weekday(c.nextElection), R.cal.weekday, `${id}: a választás hétnapja`); const r0 = archiveOf(w, id)[0]; assert.ok(r0.day <= w.day); if (!r0.sim && /nem korhű/.test(r0.note ?? '')) assert.equal(r0.est, true, `${id}: a nem korhű kezdősor jelölése`); }
  for (let d = 0; d < 365 * 3; d++) tick(w);
  const rows = archiveOf(w, 'USA').filter((x) => x.sim && x.kind === 'lower'); assert.ok(rows.length >= 1, 'nem volt képviselőházi választás'); for (const x of rows) { const q = ymd(x.day); assert.equal(q.y % 2, 0); assert.equal(q.m, 11); assert.equal(weekday(x.day), 2); }
  JSON.stringify(w);
});

test('régi mentés: a modul nélküli állapot betölthető, a szabályok az első napon pótlódnak', () => {
  for (const id of ['GBR', 'USA', 'HUN']) {
    const w0 = newGame({ seed: 'regi' + id, mode: 'observer', country: id }); delete w0.archive;
    for (const c of Object.values(w0.countries) as Country[]) { delete c.inst.rules; delete c.upper; delete c.headUntil; delete c.headTerms; delete c.headParty; delete c.headElect; }
    const w = JSON.parse(JSON.stringify(w0)) as World; for (let d = 0; d < 365 * 3; d++) tick(w);
    for (const m of MODULE_IDS) { assert.ok(w.countries[m].inst.rules, `${id}: ${m} szabályai nem pótlódtak`); assert.equal(weekday(w.countries[m].nextElection), WANT[m].wd, `${id}: ${m} következő választása`); }
    assert.equal(w.countries.HUN.inst.rules, undefined);
  }
});

test('Magyarország nem játszott sora ugyanabból a kezdőpontból épül, mint a játszott: azonos pártok, mandátumok, kormánypártok és napok minden magyar kezdőnapon', () => {
  for (const sc of [...SCENARIOS, ...HIST_SCENARIOS]) {
    const own = newGame({ seed: 'sor', mode: 'observer', country: 'HUN', scenario: sc.id }), far = newGame({ seed: 'sor', mode: 'observer', country: 'DEU', startDay: parseDay(sc.start) }), a = own.countries.HUN, b = far.countries.HUN;
    const rows = (c: Country): [string, string, number, boolean][] => c.parties.map((p) => [p.id, p.short, p.seats, p.inGov]);
    assert.deepEqual(rows(b), rows(a), sc.id); assert.deepEqual(b.parties.filter((p) => p.inGov).map((p) => p.id).sort(), [...own.nation.government!.parties].sort(), `${sc.id}: kormánypártok`);
    assert.equal(b.parties.reduce((s, p) => s + p.seats, 0), b.inst.lower.seats, `${sc.id}: a mandátumok összege a ház létszáma`); assert.equal(b.inst.lower.seats, a.inst.lower.seats, sc.id); assert.equal(b.inst.electoral.smcSeats + b.inst.electoral.listSeats, b.inst.lower.seats, sc.id);
    assert.equal(iso(b.lastElection), sc.lastElection, sc.id); assert.equal(iso(b.nextElection), sc.electionDay, sc.id); assert.equal(iso(b.govSince), sc.govSince, sc.id); assert.ok(Math.abs(b.parties.reduce((s, p) => s + p.support, 0) - 1) < 1e-9, sc.id);
    // a kormánypártok elkötelezettsége ugyanabból a profilból jön; a dokumentált intézményi mutatók a két világban azonosak
    for (const p of b.parties.filter((q) => q.inGov)) { const q = own.nation.parties.find((x) => x.id === p.id)!; assert.equal(p.ideo!.v[D.dem], q.ideo!.v[D.dem], `${sc.id}: ${p.short}`); assert.equal(p.ideo!.v[D.law], q.ideo!.v[D.law], `${sc.id}: ${p.short}`); }
    assert.deepEqual(b.pol!.i, a.pol!.i, sc.id); if (b.leaderQ) assert.equal(b.leader, a.leader, `${sc.id}: a megnevezett kormányfő`);
  }
});
test('Magyarország nem játszott sora a 2027-es kezdőnapon: a 2026-os választás eredménye, és a rezsimmodell a tényleges kormányoldal elkötelezettségét olvassa', () => {
  const obs = (id: string): World => newGame({ seed: 'sor27', mode: 'observer', country: id }), w = obs('BRA'), c = w.countries.HUN, h = obs('HUN'), G = govOf(w, c), H = govOf(h, h.countries.HUN);
  assert.deepEqual(c.parties.map((p) => [p.id, p.seats]), [['TISZA', 141], ['FIDESZ', 52], ['MH', 6], ['DK', 0], ['MKKP', 0]]); assert.deepEqual(c.parties.filter((p) => p.inGov).map((p) => p.id), ['TISZA']);
  assert.equal(G.names, H.names); assert.equal(G.dem, H.dem); assert.equal(G.law, H.law); assert.equal(G.share, H.share); assert.equal(G.tenure, H.tenure);
  const x = archiveOf(w, 'HUN')[0]; assert.equal(iso(x.day), '2026-04-12'); assert.equal(x.gov, 'Tisza'); assert.equal(x.leader, c.leader); assert.equal(x.est, undefined);
  // az első magyar kezdőpont előtt az általános országadat marad; közvélemény-kutatásból induló támogatottsághoz nem tartozik mandátumszorzó
  const old = newGame({ seed: 'sor', mode: 'observer', country: 'DEU', startDay: parseDay('1989-01-01') }).countries.HUN; assert.ok(old.parties.every((p) => /^(HUN-\d+|EGYEB)$/.test(p.id)));
  const poll = newGame({ seed: 'sor', mode: 'observer', country: 'DEU', startDay: parseDay('2026-01-05') }).countries.HUN; assert.ok(poll.parties.every((p) => p.bias === undefined));
});
test('Magyarország nem játszott sora a kezdőnapon hivatalban lévő kormányt írja le, a kezdőpontok napjai között is', () => {
  const row = (day: string): Country => newGame({ seed: 'sor', mode: 'observer', country: 'DEU', startDay: parseDay(day) }).countries.HUN, gov = (c: Country): string => c.parties.filter((p) => p.inGov).map((p) => p.id).join('+');
  // a 2026-os kormány 2026. május 12-én lépett hivatalba: onnantól a sor ezt írja le, noha a kezdőpontja 2027. január 1-jei
  const may = row('2026-06-01'); assert.equal(gov(may), 'TISZA'); assert.equal(iso(may.lastElection), '2026-04-12'); assert.equal(iso(may.govSince), '2026-05-12'); assert.equal(may.parties.reduce((s, p) => s + p.seats, 0), may.inst.lower.seats);
  // a választás és a kormányalakítás között még az előző kormány van hivatalban
  const apr = row('2026-05-01'); assert.equal(gov(apr), 'FIDESZ'); assert.equal(iso(apr.govSince), '2022-05-24');
  // ugyanazt a kormányt két kezdőpont is leírja: a kezdőnapnál nem későbbiek közül a legkésőbbi számít
  const y25 = row('2025-06-01'), y26 = row('2026-02-01'); assert.equal(gov(y25), 'FIDESZ'); assert.equal(gov(y26), 'FIDESZ'); assert.ok(y25.parties.every((p) => p.bias !== undefined), 'a 2022-es kezdőpont választási eredményből indul'); assert.ok(y26.parties.every((p) => p.bias === undefined), 'a 2026. januári közvélemény-kutatásból');
  // kormányváltás cikluson belül nincs a kezdőpontok között; a megnevezett kormányfő a sor kormányához tartozó, a kezdőnapra dokumentált személy
  for (const c of [may, apr, y25]) if (c.leaderQ) assert.ok(c.leader.length > 0);
});
test('elavult lehet: ahol a betöltött adat saját menetrendje szerint a kezdőnap előtt újabb választás volt esedékes, a kezdő sor nem állítja, hogy az összetétel a kezdőnapon érvényes', () => {
  const w = newGame({ seed: 'elavult', mode: 'observer', country: 'DEU' }), start = w.start, VALID = 'a kezdőnapon érvényes, dokumentált összetétel'; let held = 0, newer = 0;
  for (const id of Object.keys(w.countries)) {
    const c = w.countries[id], x = archiveOf(w, id)[0], due = overdueVote(id, start), stale = due !== null && c.lastElection < due - 45;
    if (!stale) continue;
    assert.notEqual(x.note, VALID, id); const st = moduleStatus(id, iso(start)).items.find((i) => i.k === 'result')!;
    if (NOT_HELD[id]) { held++; assert.match(x.note!, /^a legutóbbi megtartott választás dokumentált összetétele; az esedékes .*választást .*(nem tartották meg|elhalasztották)/, id); assert.equal(x.est, undefined, id); assert.match(st.text, /^A legutóbbi megtartott választás eredménye; /, id); }
    else if (NEWER[id]) { newer++; assert.match(x.note!, c.parties.some((p) => p.documented) ? /^elavult összetétel: / : /^becsült összetétel: /, id); assert.equal(x.est, true, id); }
    else if (c.parties.some((p) => p.documented)) { assert.match(x.note!, /^elavult lehet: a betöltött adat szerint \d{4}\. [a-záéíóöőúüű]+ táján újabb választás volt esedékes; annak megtartásáról és eredményéről nincs betöltött adat/, id); assert.equal(x.est, true, id); assert.match(st.text, /^Elavult lehet: /, id); }
  }
  assert.equal(held, Object.keys(NOT_HELD).length); assert.ok(newer >= 3, `újabb, nem ellenőrizhető eredmény: ${newer}`);
  // amíg a kezdőnapon még nem dokumentált, hogy a választást nem tartották meg, az általános megjegyzés áll: Haitiban a halasztás 2026. október 28-i
  const early = parseDay('2026-09-20'), hti = startRow(w.countries.HTI, early); assert.match(hti.note!, /^elavult lehet: a betöltött adat szerint 2026\. augusztus/); assert.equal(hti.est, true); assert.match(moduleStatus('HTI', '2026-09-20').items.find((i) => i.k === 'result')!.text, /^Elavult lehet: /);
  // Magyarország sora a 2026-os választás eredménye: nem elavult; korábbi kezdőnapnál a később esedékes választás nem számít; a bizonytalan szöveg nem állítja, hogy a választást megtartották
  assert.equal(archiveOf(w, 'HUN')[0].note, VALID); assert.equal(archiveOf(w, 'HUN')[0].est, undefined); assert.equal(overdueVote('EGY', parseDay('2025-06-01')), null); assert.notEqual(overdueVote('EGY', start), null); assert.equal(overdueVote('CHL', start), null);
  for (const id of Object.keys(w.countries)) { const note = archiveOf(w, id)[0].note ?? ''; if (/^elavult lehet/.test(note)) assert.doesNotMatch(note, /választást tartottak|megtartották/, id); }
});
test('a levezetett kormányoldal becslésként jelölt: kézzel rögzített vagy keltezett kormányösszetétel nélkül a kezdő sor nem állít dokumentált kormányt', () => {
  const w = newGame({ seed: 'becsles', mode: 'observer', country: 'DEU' }); let est = 0, doc = 0;
  for (const id of Object.keys(w.countries)) {
    const c = w.countries[id], x = archiveOf(w, id)[0], rec = !!GOVERNING[id] && c.parties.some((p) => GOVERNING[id].test(p.short) || GOVERNING[id].test(p.name));
    assert.equal(!!x.govEst, govDerived(c), id); assert.equal(govEstimated(w, c), !!x.govEst, id); if (rec) assert.equal(x.govEst, undefined, `${id}: kézzel rögzített kormányösszetétel`);
    if (x.govEst) est++; else doc++;
  }
  assert.ok(est > 100 && doc >= 40, `becsült: ${est}, rögzített: ${doc}`);
  // Magyarország sora a keltezett kezdőpont kormányát hordozza; az Egyesült Államoké és Oroszországé kézzel rögzített
  for (const id of ['HUN', 'USA', 'RUS']) assert.equal(archiveOf(w, id)[0].govEst, undefined, id);
  // a jelölés addig áll, amíg a kezdőnapi kormány van hivatalban, és nem volt szimulált választás
  const c = w.countries.EGY; assert.equal(govEstimated(w, c), true); const no = c.govNo; c.govNo = no + 1; assert.equal(govEstimated(w, c), false); c.govNo = no; const le = c.lastElection; c.lastElection = w.start + 10; assert.equal(govEstimated(w, c), false); c.lastElection = le;
});
test('az országadatok forrásolt javításai mind érvényesülnek: a forrás a rögzített régi értéket tartalmazza, minden sornak van oka és forrása', () => {
  const raw = new Map((JSON.parse(fs.readFileSync(new URL('../data/world/countries.json', import.meta.url), 'utf8')).rows as { id: string }[]).map((r) => [r.id, r as unknown as Record<string, unknown>])), at = (o: unknown, f: string): unknown => f.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | null | undefined)?.[k], o) ?? null;
  assert.ok(CORRECTIONS.length >= 60); assert.equal(FIXED, CORRECTIONS.length, 'a megváltozott forrás miatt felül kell vizsgálni a data/world/corrections.json sorait'); assert.equal(new Set(CORRECTIONS.map((x) => `${x.id}/${x.field}`)).size, CORRECTIONS.length);
  for (const x of CORRECTIONS) { assert.deepEqual(at(raw.get(x.id), x.field), x.was, `${x.id} ${x.field}: a letöltött fájl érintetlen`); assert.deepEqual(at(ROW.get(x.id), x.field), x.now, `${x.id} ${x.field}`); assert.ok(x.why.length > 10 && /^(parline:([A-Z]{2}-[LU]C01-E\d{8}|chambers\/[A-Z]{2}-[LU]C01)|factbook:|számítás:)/.test(x.src), `${x.id} ${x.field}: ${x.src}`); }
  // sorszámként bekerült dátum nem marad, és egyik kamara sem a másik választási napját viseli
  for (const r of COUNTRIES) for (const c of [r.lower, r.upper]) assert.doesNotMatch(c?.last ?? '', /^\d{5}$/, r.id);
  for (const id of ['BIH', 'CMR', 'COD', 'COG', 'FRA', 'GAB', 'IRL', 'JPN', 'LSO', 'MDG', 'OMN', 'UZB', 'ZAF']) { const old = raw.get(id)!; assert.notEqual(ROW.get(id)!.lower!.last, at(old, 'lower.last'), id); assert.notEqual(ROW.get(id)!.upper!.last, at(old, 'upper.last'), id); }
});
