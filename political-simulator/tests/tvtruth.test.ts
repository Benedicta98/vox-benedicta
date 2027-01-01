/**
 * A tévéműsorok állításai az állapothoz mérve: ki kormányzott a választás napján, mikori a gazdasági adat, ki a legerősebb párt, mi volt az elakadás oka,
 * mit árulhat el a hírsáv. Ahol az állapotban nincs érték, ott a műsor „nincs adat”-ot mond vagy hallgat.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayOf, fmtDate, ymd } from '../src/core/calendar.ts';
import { newGame, type NewGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import * as hu from '../src/i18n/hungarian.ts';
import { Broadcast } from '../src/tv/director.ts';
import { LocalDesk } from '../src/tv/local-desk.ts';
import { govProgram, program, reviewProgram, worldProgram } from '../src/tv/programs.ts';
import { analysisProgram, breakingProgram, NightDesk, type Gfx, type Program, tickerOf } from '../src/tv/rundown.ts';
import { brief, sayClause, sayWhy } from '../src/tv/spoken.ts';
import { houseGfx } from '../src/tv/world-show.ts';
import * as strip from '../src/ui/breaking.ts';
import type { App } from '../src/app/app.ts';
import { mergeParties } from '../src/politics/merge.ts';
import { leaderAt } from '../src/tv/then.ts';
import { homeLine } from '../src/world/chronicle.ts';
import type { Actor, ElectionRecord, News, World } from '../src/world/types.ts';

const start = (o: Partial<NewGame>): World => newGame({ seed: 'igaz', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12', ...o } as NewGame);
const run = (w: World, until: number): World => { while (w.day < until) tick(w); return w; };
const copy = <T>(x: T): T => structuredClone(x);
const say = (p: Program | null): string => (p?.lines ?? []).map((l) => l.text).join('\n');
const gfx = <K extends Gfx['k']>(p: Program, k: K): Extract<Gfx, { k: K }>[] => p.lines.flatMap((l) => (l.g?.k === k ? [l.g as Extract<Gfx, { k: K }>] : []));
/** egy választási műsor összes kitöltő mondata */
function fillers(D: NightDesk | LocalDesk): { text: string; g?: Gfx }[] {
  const F = D as unknown as { filler(s?: unknown): { text: string; g?: Gfx }; state(): unknown }, o: { text: string; g?: Gfx }[] = [];
  for (let i = 0; i < 60; i++) { const l = F.filler(F.state()); if (/Maradjanak velünk/.test(l.text)) break; o.push(l); } return o;
}
/** két kitalált szereplő, akire a műsor név szerint hivatkozhat */
function two(w: World): [Actor, Actor] { const l = Object.values(w.nation.actors).filter((a) => a.active && a.kind === 'politician').slice(0, 2); for (const a of l) delete a.q; return [l[0], l[1]]; }

// ---------- közös világok: egyszer készülnek el, a tesztek másolaton dolgoznak ----------
const H = start({}), H20 = copy(run(H, H.start + 20)), H125 = copy(run(H, H.start + 125)), H380 = run(H, dayOf(2028, 1, 15));
const E0 = start({ scenario: 'hu-2026-01', seed: 'ej' } as Partial<NewGame>); { const d = E0.countries.HUN.nextElection; while (E0.day <= d) tick(E0); }
const last = (w: World): ElectionRecord => w.nation.elections.filter((x) => x.kind === 'parliament').at(-1)!;

test('napok és évszámok toldaléka a kiejtés szerint', () => {
  assert.deepEqual([1, 2, 3, 10, 12, 20, 22, 25, 30, 31].map(hu.onDay), ['1-jén', '2-án', '3-án', '10-én', '12-én', '20-án', '22-én', '25-én', '30-án', '31-én']);
  assert.deepEqual([2000, 2024, 2026, 2030, 2100].map(hu.inYear), ['2000-ben', '2024-ben', '2026-ban', '2030-ban', '2100-ban']);
  assert.deepEqual([2000, 2023, 2024, 2025, 2026, 2030, 2040, 2060, 2100].map((y) => hu.ofYear(y)), ['2000-es', '2023-as', '2024-es', '2025-ös', '2026-os', '2030-as', '2040-es', '2060-as', '2100-as']);
  assert.deepEqual([2026, 2027, 2040, 2060, 2100].map((y) => hu.sinceYear(y)), ['2026-tól', '2027-től', '2040-től', '2060-tól', '2100-tól']);
});
test('okmondat: a mérőszám kihagyása után nem marad gazdátlan vagy értelmét vesztett töredék', () => {
  for (const s of ['a gazdasági elit és technokraták hűsége 40/100, súlya 23%', 'a vezetés szorítása 31/100, irányvonala középutas', 'elégedettség: 46/100', 'a kormány megítélése (elégedettség 53/100)', 'az irányvonal elmozdulása: 40/100 → 52/100 (0: keményvonalas, 100: reformpárti)', 'a pártrendszer átjárhatósága: 86/100', 'az ország elégedettsége 48/100, ami az időközi választáson a kormánypártok jelöltjeinek esélyét rontotta', 'együttes súlyuk 28%', 'Gazdasági minisztérium: a tárca mért teljesítménye 0,46 (a mérce 0,50)', 'szociális szárny (új): a párthoz való hűsége 32/100, súlya 24%']) assert.equal(sayClause(s), '', s);
  /* ami önmagában is állítás, az megmarad */
  for (const [s, t] of [['a törés előtti rend a mérce: a választások tisztasága akkor 40/100 volt', 'a törés előtti rend a mérce'], ['a vezetés szorítása gyenge (37/100)', 'a vezetés szorítása gyenge'], ['elégedetlenség (39/100)', 'elégedetlenség'], ['megingott stabilitás (50/100; az intézményi bizalomból következő szint 53/100)', 'megingott stabilitás'], ['a kormányoldal elkötelezettsége a hatalmi korlátok iránt 90/100: a megnyitás folytatódhat', 'a megnyitás folytatódhat'], ['a kiváló áramlat (derékhad) súlya a pártban 45%, hűsége 0,17', 'a kiváló áramlat súlya a pártban 45%']]) assert.equal(sayClause(s), t);
  assert.equal(sayWhy('a tárca mért teljesítménye 0,37: a kormány tárcái közül a legalacsonyabb (a csere mércéje 0,42); a kormányfő bizalma megrendült'), 'a kormányfő bizalma megrendült');
  assert.equal(brief({ title: 'Katonai hatalomátvétel Egyiptomban', body: 'Okok: a hadsereg hűsége 39/100, súlya 20%; a vezetés szorítása gyenge (37/100). Következmények: felfüggesztett parlament.' }).text, 'Katonai hatalomátvétel Egyiptomban. Az ok: a vezetés szorítása gyenge. A következmény: felfüggesztett parlament.');
});
test('„Elakadt …”: az ok az, ami megakasztotta, nem a kezdeményezés indítéka; a népszavazás tényezői nem a döntés okai', () => {
  const t = brief({ title: 'Elakadt Argentínában: igazságügyi reform', body: 'Okok: a kormányoldal (A, B) a fennállónál erősebb korlátokat fogad el: elkötelezettsége 87/100, az intézmények átlagos szintje 91/100; a korábbi reform sikere lendületet adott; a szükséges minősített többség hiánya. Következmények: a reform lekerül a napirendről.' }).text;
  assert.equal(t, 'Elakadt Argentínában: igazságügyi reform. Az ok: a szükséges minősített többség hiánya. A kezdeményezés háttere: a kormányoldal a fennállónál erősebb korlátokat fogad el. A következmény: a reform lekerül a napirendről.');
  const v = brief({ title: 'Thaiföld köztársaság lesz: a népszavazáson 50,3% támogatta az államforma-váltást', body: 'Okok: a korona elfogadottsága a modellben 30/100; a kormány megítélése (elégedettség 40/100); a változtatással szembeni óvatosság és a kampány alakulása. Következmények: az uralkodói tisztség megszűnik.' }).text;
  assert.ok(!/Az ok:/.test(v) && v.includes('A szavazásra hatott: a változtatással szembeni óvatosság és a kampány alakulása.'), v);
});
test('Világtükör: a legerősebb párt az, amelyiknek a legtöbb helye van, akkor is, ha a játékban alakult; holtverseny és adathiány kimondva', () => {
  const w = copy(H125), D = w.countries.DEU; w.nation.news = []; D.lastElection = w.day - 20; const base = D.parties[0], text = (): string => worldProgram(w).lines.find((l) => l.geo === 'DEU' && /szavaztak/.test(l.text))!.text;
  D.parties = [{ ...base, id: 'DEU-90', name: 'Régi Párt', short: 'RP', seats: 200, documented: true }, { ...base, id: 'DEU-91', name: 'Új Párt', short: 'ÚP', seats: 300, documented: false, inGov: false }, { ...base, id: 'DEU-92', name: 'Others', short: 'Egyéb', seats: 400, rest: 1, inGov: false }] as typeof D.parties;
  assert.match(text(), /A legerősebb párt az ÚP, 300 hellyel/); assert.equal((houseGfx(D) as Extract<Gfx, { k: 'seats' }>).rows[0][0], 'ÚP', 'az ábra első sora és a mondat ugyanaz');
  D.parties[0].seats = 300; assert.match(text(), /holtverseny van: RP és ÚP, egyaránt 300 hellyel/); D.parties = [D.parties[2]]; assert.match(text(), /pártjairól nincs adat/);
});
test('Évkönyv: a kezdőnap előtti évről nincs műsor; az év közben indult játszma megmondja, mikor kezdődik a krónika', () => {
  for (const country of ['HUN', 'DEU']) { const w = country === 'HUN' ? H20 : run(start({ country }), dayOf(2027, 1, 8)); assert.equal(reviewProgram(w), null, `${country}: ${say(reviewProgram(w)).slice(0, 200)}`); assert.equal(program(w, 'review'), null); }
  const w = start({ scenario: 'hu-2022-05', seed: 'kozep' } as Partial<NewGame>); assert.ok(ymd(w.start).m > 1); run(w, dayOf(ymd(w.start).y + 1, 1, 10)); const p = reviewProgram(w)!, t = say(p);
  assert.match(t, /A krónika a játék kezdőnapján, .+ indul/); assert.ok(t.includes(fmtDate(w.start).replace(/\d+\.$/, '')), t); assert.ok(!/csendes év volt|Új kormány nem alakult|A folytonosság éve/.test(t), t);
});
test('Évkönyv: januárban is megvan az év minden mért adata, és az évzáró érték ugyanaz, mint a világkrónikában', () => {
  assert.equal(ymd(H380.day).m, 1); const p = reviewProgram(H380)!, y = ymd(H380.day).y - 1, t = say(p), end = (k: string): number => homeLine(H380, k).find((x) => x[0] === y)![1]; assert.equal(p.title, `Évkönyv ${y}`);
  const c = gfx(p, 'cmp').find((g) => g.unit === '%')!; assert.ok(c, 'a pártok támogatottsága hiányzik'); for (const r of c.rows) { const P = H380.nation.parties.find((q) => q.short === r[0])!; assert.equal(r[3], end('p:' + P.id), r[0]); }
  const e = gfx(p, 'lines').find((g) => /gazdasága/.test(g.title))!; assert.ok(e, 'a gazdasági rész hiányzik'); assert.deepEqual(e.series.map((s) => s.v.at(-1)), ['growth', 'infl', 'unemp'].map(end)); assert.equal(e.from, dayOf(y, 2, 1), 'az első minta napja február elseje');
  assert.ok(t.includes(`december elején ${hu.num(end('approval'), 0)} százalék`), t); assert.match(t, /A következő országgyűlési választásig/);
  const q = copy(H380); q.nation.id = q.focus = 'GBR'; q.nation.chron = []; assert.match(say(reviewProgram(q)), /A következő parlamenti választásig/, 'az országgyűlés a magyar parlament neve');
});
test('Súlypont: a változás időtáv a meglévő havi minták száma, nem „egy év”', () => {
  const t = say(analysisProgram(H125)), n = H125.nation.series.v.approval.length; assert.equal(n, 4); assert.ok(!/Egy év alatt|Egy éve/.test(t), t); assert.match(t, new RegExp(`A kormány elfogadottsága \\d+ százalék\\. ${n - 1} hónap`));
  assert.match(say(analysisProgram(H380)), /A kormány elfogadottsága \d+ százalék\. (1[01] hónap|Egy év)/);
});
test('Kormány és kinevezések: a tagadó mondat csak egy év után hangzik el, a később kinevezett miniszter nem „alakulás óta” tölti be a helyét', () => {
  const g0 = H20.nation.government!; assert.ok(H20.day - g0.since < 365); assert.ok(!/Az elmúlt évben nem alakult új kormány/.test(say(govProgram(H20))));
  const w = copy(H380), n = w.nation, g = n.government!; assert.ok(w.day - g.since > 365); assert.match(say(govProgram(w)), /Az elmúlt évben nem alakult új kormány/);
  const pm = n.actors[g.pm].name; g.no = 2; g.since = w.day - 100; for (const m of g.ministers) m.since = g.since; n.chron = [...(n.chron ?? []), { day: g.since, kind: 'gov', text: `Megalakult ${pm} kormánya`, actors: [g.pm] }]; assert.match(say(govProgram(w)), /Mindannyian a mostani kormány megalakulása óta/);
  g.ministers[0].since = g.since + 60; const t = say(govProgram(w)); assert.ok(!/Mindannyian/.test(t), t); assert.match(t, /Közülük 1 a kormány megalakulása után került a tárcája élére/);
  /* újraalakult kormány változatlan miniszterekkel: nincs „Közülük 0” */
  for (const m of g.ministers) m.since = g.since - 700; const s = say(govProgram(w)); assert.ok(!/Közülük 0|Mindannyian/.test(s), s); assert.ok(s.includes(`${g.ministers.length} minisztere van. Mind ${hu.theW(String(g.ministers.length))} miniszter már az új kormány megalakulása előtt is ugyanezt a tárcát vezette.`), s);
});
/** egy lezárt kabinet ciklus közbeni kormányfőváltással, és utána a mostani kormány */
function handover(w: World, s0: number, mid: number, s1: number): [Actor, Actor] {
  const n = w.nation, [a, b] = two(w), g = n.government!; /* nem az első kormány: az első, a kezdőnapon kitalált vezetővel induló kabinet a játék kezdő állapota, annak a hivatali ideje a kezdőnaptól számít (world/chronicle.ts) */ n.govs = [{ no: 2, pm: b.name, actor: b.id, parties: [n.parties[0].short], since: s0, until: s1 }]; g.no = 3; g.since = s1; g.pm = b.id; n.chron = [{ day: mid, kind: 'pm', text: `${b.name} az új kormányfő, elődje ${a.name}`, actors: [b.id, a.id] }, { day: s1, kind: 'gov', text: `Megalakult ${b.name} kormánya`, actors: [b.id] }]; return [a, b];
}
test('Korábbi kormányok: a kabinet minden kormányfője szerepel, nem csak az utolsó', () => {
  const w = copy(H380), d = w.day, [a, b] = handover(w, d - 900, d - 500, d - 60), p = govProgram(w)!, r = gfx(p, 'bars').find((g) => /hivatali ideje/.test(g.title))!;
  assert.equal(r.rows[0][0], `${a.name} → ${b.name}, ${ymd(d - 900).y}`); assert.ok(say(p).includes(`kormányfői: ${a.name}, majd ${b.name}`), say(p));
});
test('A választás éjszakája: a hivatalban lévő kormány az, amelyik a választás napjáig kormányzott', () => {
  const e = last(E0), g = E0.nation.government!, live = fillers(new NightDesk(E0, e)).find((l) => l.text.startsWith('A választásig hivatalban lévő kormány'))!; assert.ok(live, 'élő adásban a még hivatalban lévő kormányról szól');
  assert.ok(live.text.includes(`${E0.nation.actors[g.pm].name} kabinetje ${hu.num((e.day - g.since) / 365.25, 1).replace(/,0$/, '')} évet`), live.text); for (const p of g.parties) assert.ok(live.text.includes(E0.nation.parties.find((q) => q.id === p)!.short), live.text);
  const w = copy(E0); w.day = e.day + 400; const [a, b] = handover(w, e.day - 1400, e.day - 300, e.day + 20), t = fillers(new NightDesk(w, e)).map((l) => l.text).join('\n'); assert.ok(t.includes(`${a.name}, majd ${b.name} kabinetje 3,8 évet`), t);
  /* az önkormányzati éjszaka is a választás napjának kormányát nevezi meg; a tört éveket nem kerekíti fel egyre */
  const q = copy(E0), G = q.nation.government!; G.since = q.day - 60; q.nation.govs = [{ no: 1, pm: 'Lezárt Kabinet', actor: 'x', parties: [], since: q.day - 1500, until: q.day - 60 }]; G.no = 2; const L = Object.create(LocalDesk.prototype) as LocalDesk; Object.assign(L, { w: q, e: { ...e, kind: 'local' }, N: { st: { log: [] }, real: true }, said: new Set(), pen: { r: { int: () => 0 } }, turn: 0 });
  const said = (['a', 'b', 'c', 'd'].map(() => (L as unknown as { filler(s: unknown): { text: string } }).filler({ called: [], mayors: {}, done: 0, total: 1 })).map((x) => x.text)).find((x) => x.startsWith('Az országos háttér'))!; assert.ok(said.includes(q.nation.actors[G.pm].name) && !said.includes('Lezárt Kabinet') && said.includes('2 hónapja'), said);
  Object.assign(L, { N: { st: { log: [] }, real: false }, said: new Set(), turn: 0 }); for (let i = 0; i < 4; i++) { const l = (L as unknown as { filler(s: unknown): unknown }).filler({ called: [], mayors: {}, done: 0, total: 1 }); assert.ok(!JSON.stringify(l).includes(q.nation.actors[G.pm].name), 'a nevek nélküli kiadásban a kormányfő sem szerepel'); }
});
test('Régi választás ismétlése: akkori gazdaság, akkori pártelnök; a mai fő ügyek és témák nem hangzanak el', () => {
  const w = copy(E0), e = last(w), n = w.nation, win = Object.entries(e.seats).sort((x, y) => y[1] - x[1])[0][0], P = n.parties.find((p) => p.id === win)!, [a, b] = two(w); w.day = e.day + 400; a.party = b.party = P.id; P.leader = b.id; b.role = 'miniszterelnök';
  n.chron = [{ day: e.day + 200, kind: 'leader', party: P.id, text: `${P.short}: ${b.name} az új pártelnök, elődje ${a.name}`, actors: [b.id, a.id] }]; Object.assign(w.countries.HUN.eco, { growth: 0.123, infl: 0.234, unemp: 0.345 });
  const D = new NightDesk(w, e), v = D.winner()!, t = fillers(D).map((l) => l.text).join('\n'), i = 2; /* január 1-jén indult: a harmadik minta április elsejei */ assert.equal(ymd(e.day).m, 4);
  assert.equal(v.name, a.name, 'a győztes nevében az akkori elnök beszél'); assert.equal(v.role, `pártelnök · ${P.short}`); assert.ok(!/12,3%|23,4%|34,5%/.test(t), t); for (const k of ['growth', 'infl', 'unemp']) assert.ok(t.includes(hu.pct(n.series.v[k][i])), `${k}: ${t}`);
  assert.ok(!/leginkább foglalkoztató|fő témája/.test(t), t); assert.ok(!/23,4%/.test(D.prog.ticker.join()), 'a hírcsík mutatói is az akkoriak'); assert.ok(D.prog.ticker.at(-1)!.includes(hu.pct(n.series.v.infl[i])));
  delete n.actors[a.id]; const X = new NightDesk(w, e); assert.equal(X.winner(), null, 'ha az elnök adatlapja már törlődött, nincs beszéd'); let k = 0; for (; k < 200; k++) { const l = X.next(1); if (!l) break; assert.notEqual(l.set, 'hq'); } assert.ok(k > 5);
});
test('A győztes beszéde: a párt irányváltása nem elnökváltás, a megnevezett váltás viszont igen', () => {
  const w = copy(E0), e = last(w), n = w.nation, win = Object.entries(e.seats).sort((x, y) => y[1] - x[1])[0][0], P = n.parties.find((p) => p.id === win)!, [a, b] = two(w); w.day = e.day; a.party = b.party = P.id; P.leader = a.id;
  const turn = (day: number): NonNullable<World['nation']['chron']>[number] => ({ day, kind: 'leader', party: P.id, text: `${P.short} irányváltása: középutas → konzervatív` }), speech = (x: World): number => { const D = new NightDesk(x, last(x)); let k = 0; for (let i = 0; i < 300; i++) { const l = D.next(1); if (!l) break; if (l.set === 'hq') k++; } return k; };
  n.chron = [turn(e.day - 500)]; assert.equal(leaderAt(w, P, e.day)?.id, a.id); assert.equal(new NightDesk(w, e).winner()?.name, a.name, 'az élő adásban a hivatalban lévő elnök beszél'); assert.equal(speech(w), 1);
  /* később elnökváltás és újabb irányváltás: a régi éjszakán a régi elnök beszél, a váltás után az új */
  w.day = e.day + 900; P.leader = b.id; n.chron = [turn(e.day - 500), turn(e.day + 30), { day: e.day + 200, kind: 'leader', party: P.id, text: `${P.short}: ${b.name} az új pártelnök, elődje ${a.name}`, actors: [b.id, a.id] }, turn(e.day + 300)];
  assert.equal(leaderAt(w, P, e.day)?.id, a.id); assert.equal(leaderAt(w, P, e.day + 200)?.id, b.id); assert.equal(speech(w), 1); n.chron = [{ day: e.day + 10, kind: 'founded', party: P.id, text: 'Megalakult', actors: [b.id] }]; assert.equal(leaderAt(w, P, e.day), undefined, 'az alapítás előtt nem volt elnöke');
});
test('Összevont párt: az előző eredménye a tagpártoké együtt, mint a változás és a második hely mondatában', () => {
  const w = start({ seed: 'egy', mode: 'sandbox' } as Partial<NewGame>), n = w.nation, B = last(w), old = copy(B), [x, y] = Object.entries(B.list).filter(([p]) => n.parties.some((q) => q.id === p && q.active && !q.rest)).sort((p, q) => q[1] - p[1]).slice(1, 3).map((p) => p[0]); w.day += 30;
  assert.ok(mergeParties(w, { ids: [x, y], name: 'Közös Párt', short: 'Közös' }).ok); const K = n.parties.find((p) => p.short === 'Közös')!.id, gone = K === x ? y : x, e: ElectionRecord = { ...copy(B), id: 'uj', day: w.day, simulated: true }; delete e.list[gone]; delete e.seats[gone]; e.names[K] = ['Közös', '#888888']; n.elections.push(e);
  const of = (): { text: string; g?: Gfx } => fillers(new NightDesk(w, e)).find((l) => /(pártot|pártra|párt): Közös\./.test(l.text))!, both = hu.pct(old.list[x] + old.list[y], 1), a = of(); assert.ok(a.text.includes(`a legutóbbi választáson együtt a listás szavazatok ${both}-át szerezték meg`), a.text); assert.ok(JSON.stringify(a.g).includes(both));
  B.list = {}; const b = of(), seats = hu.num(old.seats[x] + old.seats[y]); assert.ok(b.text.includes(`együtt ${seats} mandátumot szereztek`) && b.text.includes('nincs adat'), b.text); let all = ''; const D = new NightDesk(w, e); for (let i = 0; i < 300; i++) { const l = D.next(1); if (!l) break; all += l.text + '\n'; } assert.ok(!/a legutóbbi választáson \d+ helyet/.test(all) || all.includes(`a legutóbbi választáson ${seats} helyet`), all);
});
test('Hiányzó szavazatarány nem állítás, és a gyűjtősor nem párt', () => {
  const w = copy(E0), n = w.nation, e = last(w), B = n.elections.filter((x) => x.kind === 'parliament' && x.day < e.day).at(-1)!, P = n.parties.find((p) => (e.list[p.id] ?? 0) > 0.05 && B.seats[p.id])!; B.list = {};
  n.parties.push({ ...copy(P), id: 'EGYEB', name: 'Egyéb', short: 'Egyéb', rest: 1 }); e.list.EGYEB = 0.3; e.names.EGYEB = B.names.EGYEB = ['Egyéb', '#888888']; B.seats.EGYEB = 900; e.seats.EGYEB = 20;
  const l = fillers(new NightDesk(w, e)), t = l.map((x) => x.text).join('\n'), own = l.find((x) => x.text.includes(`: ${P.short}. A párt`))!; assert.ok(own && own.text.includes(`${B.seats[P.id]} mandátum után`) && own.text.includes('nincs adat'), own?.text); assert.ok(!/eredmény nélkül vágott neki/.test(t), t); assert.ok(!/(pártot|pártra|párt): Egyéb/.test(t), t);
  const was = l.find((x) => x.text.startsWith('Idézzük fel az előzményt'))!; assert.ok(!/\d{4}-b[ae]n Egyéb/.test(was.text), was.text); assert.equal((was.g as Extract<Gfx, { k: 'seats' }>).rows.at(-1)![0], 'Egyéb'); assert.match(was.text, /2022-ben/);
  assert.ok(!/Egyéb/.test(tickerOf(w).join())); const D = new NightDesk(w, e); let all = ''; for (let i = 0; i < 300; i++) { const q = D.next(1); if (!q) break; all += q.text + '\n'; } assert.ok(!/A második helyen az Egyéb|végeredmény! Egyéb/.test(all), all);
});
test('Rendkívüli adás külföldi hírről: az ország tárolt adatai, a hazai kormányról semmi kitalált', () => {
  const w = copy(H125), c = w.countries.UKR; for (const [i, tone] of [-0.6, 0, 0.6].entries()) for (const id of ['a', 'b', 'c', 'd']) {
    const x: News = { id: `k${i}${id}`, day: w.day, topic: 'world', title: 'Ukrajna új kormánya felfüggeszti a csatlakozási folyamatot', body: 'A tárgyalások leállnak.', w: 0.8, actors: [], country: 'UKR', tone, data: { issue: 'europe' } }, t = say(breakingProgram(w, x));
    assert.ok(!/próbatétel|Rossz hír|lendületet|Kedvező fordulat|döntik el|Korai volna|Az ellenzék már reagált|A felelős tárca/.test(t), t); assert.ok(t.includes(hu.pct(c.eco.growth)) && t.includes(hu.num(c.demo.pop, 1)), t);
  }
  const t = say(breakingProgram(w, { id: 'h1', day: w.day, topic: 'economy', title: 'Próba', body: 'Próba.', w: 0.8, actors: [], tone: -0.6 })); assert.ok(!/próbatétel|Rossz hír/.test(t)); assert.ok(t.includes(`A kormány elfogadottsága most ${hu.num(w.nation.approval, 0)} százalék`), t);
});

// ---------- hírsáv ----------
const put = (w: World, id: string, day: number, k: number, o: Partial<News> = {}): void => { w.nation.news.push({ id, day, topic: 'economy', title: id, body: '', w: k, actors: [], tone: 0, ...o }); };
const fake = (w: World, o: Record<string, unknown> = {}): App => ({ w, settings: { strip: true }, stage: { place: 'globe', loading: null, tv: null, failed: '', quality: 'mid' }, screen: 'world', paused: null, speed: 3, meta: { shows: [] }, ui: {}, v: (k: string, d: unknown) => (o.ui as Record<string, unknown> | undefined)?.[k] ?? d, redraw: () => {}, ...o }) as unknown as App;
test('Hírsáv: korábbi mentés betöltése után tiszta lappal indul, pedig a játszma azonosítója ugyanaz', () => {
  const s = strip.fresh(), late = copy(H125); assert.equal(strip.step(s, late, 1000), ''); late.day += 5; put(late, 'kesoi', late.day, 0.9); assert.equal(strip.step(s, late, 2000), 'kesoi');
  const early = copy(H20); assert.equal(early.id, late.id); assert.equal(strip.step(s, early, 3000), '', 'a másik idővonal híre nem marad kint'); early.day += 3; put(early, 'kesoi', early.day, 0.9); assert.equal(strip.step(s, early, 4000), 'kesoi', 'az azonos sorszámú új hír megjelenik');
});
test('Hírsáv: a választás utáni politikai hír nem árulja el az eredményt, amíg a játékos meg nem nyitotta', () => {
  const w = copy(E0), e = last(w), from = e.day - 1; w.day = e.day + 2; w.nation.news = []; put(w, 'partner', e.day, 0.7, { topic: 'politics', title: 'Kovács Anna partnert keres a kormányzáshoz' }); put(w, 'vihar', e.day, 0.65, { topic: 'disaster' });
  assert.equal(strip.candidate(w, from, new Set())?.id, 'vihar'); const open = new Set([e.id]); assert.equal(strip.candidate(w, from, new Set(), open)?.id, 'partner'); w.day = e.day + 40; put(w, 'kesobb', e.day + 38, 0.7, { topic: 'politics' }); assert.equal(strip.candidate(w, from, new Set())?.id, 'kesobb');
});
test('Hírsor: a rendes hírcsík sem árulja el a meg nem nyitott eredményt; megnyitás után az eredményhír is megjelenik', () => {
  const w = copy(E0), e = last(w); w.day = e.day; w.nation.news = []; put(w, 'eredmeny', e.day, 1, { topic: 'election', title: 'Megtartotta első helyét', data: { election: e.id } }); put(w, 'partner', e.day, 0.7, { topic: 'politics' }); put(w, 'vihar', e.day, 0.6, { topic: 'disaster' }); put(w, 'ep', e.day, 0.8, { topic: 'election', data: { election: 'ep1' } });
  w.nation.elections.push({ ...copy(e), id: 'ep1', kind: 'ep' }, { ...copy(e), id: 'on1', kind: 'local', local: {} as ElectionRecord['local'] }); put(w, 'varosok', e.day, 0.86, { topic: 'election', data: { election: 'on1' } }); const line = (o: Record<string, unknown> = {}): string => w.nation.news.filter((x) => !strip.spoils(fake(w, o), x)).map((x) => x.id).join();
  assert.equal(line(), 'vihar,ep', 'zárt eredménynél csak az marad, ami nem árul el semmit'); assert.equal(line({ ui: { elId: 'on1' } }), 'vihar,ep,varosok', 'az önkormányzati eredményt külön kell megnyitni'); assert.equal(line({ meta: { shows: [{ id: 'el-' + e.id }] } }), 'eredmeny,partner,vihar,ep,varosok'); assert.equal(line(), 'eredmeny,partner,vihar,ep,varosok', 'a megnyitás megmarad');
  const src = readFileSync(new URL('../src/ui/shell.ts', import.meta.url), 'utf8'); assert.match(src, /news\.slice\(-30\)\]\.filter\(\(x\) => [^)]*!spoils\(a, x\)\)/, 'a színpad hírsora ezt a szabályt használja');
});
test('Hírsáv: a világkrónikán nem fogyaszt el hírt; a dátum látszik; álló időnél a régi hír eltűnik', () => {
  const w = copy(H125); assert.equal(strip.stripOn(fake(w)), false); w.day += 2; put(w, 'nagy', w.day, 0.9, { title: 'Nagy hír' }); assert.equal(strip.stripOn(fake(w, { screen: 'chronicle' })), false, 'a csúszka mögött nem látszana'); const a = fake(w); assert.equal(strip.stripOn(a), true, 'a következő képernyőn megjelenik');
  assert.ok(JSON.stringify(strip.strip(a)).includes(fmtDate(w.day, 'hu', true)), 'a sávon ott a hír napja'); w.day += 200; assert.equal(strip.stripOn(fake(w)), true, 'futó időben a tartási ideig kint marad'); assert.equal(strip.stripOn(fake(w, { speed: 0 })), false, 'megálláskor a régi hír nem „rendkívüli”');
});

test('Filmszerű betét: domborzati kép, és az adás végén a földgömb a korábbi állásában marad', () => {
  const G = { ready: true, selCountry: 'HUN' as string | null, goal: { lon: 19, lat: 38, dist: 3.3 }, themeGoal: 1, oevk: true, fov: 30, dirty: false, light: { aim: () => {} }, frame: () => ({ lon: 20, lat: 41, dist: 1.1 }), paint(f: unknown) { this.themeGoal = f ? 1 : 0; }, select(c: string | null) { this.selCountry = c; }, fly(lon: number, lat: number, dist: number) { this.goal = { lon, lat, dist }; }, draw: () => true }, goal = { ...G.goal };
  const B = new Broadcast({ gl: { canvas: { clientWidth: 800, clientHeight: 500 } }, w: 800, h: 500 } as never, { ambience: () => {} } as never, H20, { id: 'x', kind: 'world', title: '', day: 0, set: 'news', cast: [], lines: [], ticker: [], refs: [] }, { troupe: { owns: () => new Set() } as never, studio: null });
  B.geo = 'ALB'; B.idx = 1; assert.equal(B.film(G as never, 0, 0.016), true); assert.equal(G.themeGoal, 0, 'a játékos térképrétegéhez az adásban nincs jelmagyarázat'); assert.equal(G.oevk, false); assert.ok(G.goal.dist < 2); const flown = G.goal;
  B.geo = 'SRB'; B.idx = 2; B.film(G as never, 1, 0.016); B.dispose(); assert.deepEqual(G.goal, goal); assert.notEqual(G.goal, flown); assert.equal(G.selCountry, 'HUN'); assert.equal(G.themeGoal, 1); assert.equal(G.oevk, true);
});
