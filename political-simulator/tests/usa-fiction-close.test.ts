/**
 * A kitalált település modul harmadik bírálati körének regressziós próbái: ismételt indulás visszalépés után, a párt felkérése a játékos lakójához, a játékossal élő pár költözése, begépelt nevek, a megjelenítő eredetjelzései és kezdőértékei,
 * a névsor összevonása és a befolyás, a megyei szerződés ára, valamint azoknak a mechanizmusoknak az előjele, amelyek megfordítását korábban egyetlen próba sem vette észre. Szereplő neve csak a nevek próbájában áll.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { initUs, usExec, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { encQ, decQ } from '../src/usa/cols.ts';
import { keys } from '../src/usa/util.ts';
import { countyCols, placeCol } from '../src/usa/data.ts';
import { person as personOf, setParty } from '../src/usa/people.ts';
import { enter, open, raceOf, withdraw } from '../src/usa/race.ts';
import { nextRegular } from '../src/usa/rules.ts';
import { seat, vacate as vacateSeat } from '../src/usa/seats.ts';
import { demand } from '../src/usa/voters.ts';
import { FCAPS, FIC_KINDS, T, ageOf, edgesOf, hasRole, num, putResult, setTie, signOf, theHu, type FicState, type Movement, type Res, type Rid } from '../src/usa/fiction-types.ts';
import { FICTIONS, castOf, typedName } from '../src/usa/fiction-data.ts';
import { foldPeople, hyAt, influenceOf, influenceYear, optionsOf, tiesMonth } from '../src/usa/fiction-life.ts';
import { cityPull, countyCost, ecoMonth, shareTable } from '../src/usa/fiction-eco.ts';
import { agenda, officeTable, townMonth } from '../src/usa/fiction-town.ts';
import { appeal, districts, enterRace, heldBy, listReach, person, seekYear, syncPeople } from '../src/usa/fiction-bridge.ts';
import { ctxLive, ficAbout } from '../src/usa/fiction.ts';
import * as V from '../src/usa/fiction-view.ts';
import { ctxOf, miniTown, monthDays, openTown, goTown } from './usa-fiction-kit.ts';

setStrict(true);
const IDS = keys(FICTIONS), town = (w: World): FicState => w.us!.x!.fiction!, load = (s: string): World => { const w = JSON.parse(s) as World; usLoad(w); return w; }, made = new Map<string, string>();
function world(id = IDS[0], shift = 0): World { const k = id + shift; let s = made.get(k); if (!s) { const w = newGame({ seed: 'zaras', mode: 'observer', country: 'HUN' }); initUs(w, { fic: { id, ...(shift ? { shift } : {}) } }); made.set(k, (s = JSON.stringify(w))); } return load(s); }
/** Helyben élő, szerep nélküli, dolgozó felnőtt. */
const free = (w: World, lo = 30, hi = 50): Rid => { const S = town(w), i = keys(S.r).find((k) => { const r = S.r[k]; return r.loc < 0 && r.st === 'a' && !r.ek && !r.run && !hasRole(S, k) && ageOf(r, w.day) >= lo && ageOf(r, w.day) <= hi; }); assert.ok(i, 'nincs megfelelő lakó'); return i; };
const to = (w: World, day: number): void => { while (w.day < day) labStep(w); }, state = (w: World): string => JSON.stringify(w);
/** Nyitott képviselőházi verseny, amelybe a motor a lakót jelöltnek vette fel. */
function drafted(amb: number): { w: World; S: FicState; i: Rid; of: string; pid: string } {
  const w = world(); to(w, dayOf(2028, 2, 10)); const S = town(w), i = free(w), pid = person(w, S, i)!, p = personOf(w.us!, pid)!; if (!p.p) setParty(w, pid, w.us!.env.top[0], ['1 próba'], undefined, 1); p.g = signOf(amb) + p.g.slice(1);
  const of = `H:${w.us!.st[countyCols().st[S.o.host]].id}-${districts(w, S).cd}`; enter(w, raceOf(w.us!, of) ?? open(w, of, nextRegular(w, of, w.day), { force: 1 })!, pid, p.p); return { w, S, i, of, pid };
}
const row = (w: World, of: string, pid: string): { out?: number } => raceOf(w.us!, of)!.c.find((c) => c.p === pid)!;

// ---------------------------------------------------------------- a motor versenyei
test('visszalépés után ugyanabba a versenybe nincs újabb indulás: a parancs szöveget ad, és az állapot nem változik; a megismételt évi döntés nem áll le', () => {
  const { w, S, i, of, pid } = drafted(0.5), q = raceOf(w.us!, of)!; withdraw(w, q, pid, ['1 próba']); S.me = i; const b = state(w); assert.match(usExec(w, { c: 'fic-run', of })!, /már visszalépett/); assert.equal(state(w), b); delete S.me; const b2 = state(w); assert.match(enterRace(w, S, i, of)!, /már visszalépett/); assert.equal(state(w), b2);
  // a lakó saját döntéséből indul, a motor visszalépteti, majd egy szabályváltozás megismétli az évi döntést
  const r = S.r[i], p = personOf(w.us!, pid)!; r.w = 3000; r.car.push([w.day, 'E', 'FM']); delete r.pv; p.g = signOf(1) + p.g.slice(1); p.q = 1; for (let k = 0; k < 3; k++) { seekYear(w, ctxLive(w, S)); const at = r.run; if (!at || at === 'P') break; const z = raceOf(w.us!, at)!; withdraw(w, z, pid, ['állása 5,0% a párt 3 jelöltje között']); delete r.run; } assert.ok((S.c['br.above'] ?? 0) > 0, 'a próba lakója indult'); S.redo = 1; labStep(w); assert.deepEqual(validate(w), []);
});

test('felkérés: a párt jelöltjeként kiválasztott lakó helyett a játékos válaszol; hallgatásnál a zárás előtt visszalép', () => {
  for (const amb of [0, 1]) {
    const { w, i, of, pid } = drafted(amb), S = town(w); assert.equal(usExec(w, { c: 'fic-me', r: i }), null); const id = raceOf(w.us!, of)!.id; assert.equal(S.ask, id); assert.ok(S.L.some((l) => l.d === w.day && /felkérését kapta/.test(l.t))); const M = V.mine(w)!.asked!; assert.equal(M.office.of, of); assert.ok(M.until);
    to(w, dayOf(2028, 4, 3)); assert.equal(row(w, of, pid).out, undefined, 'a havi lépés nem dönt: ' + amb); assert.equal(S.r[i].run, undefined); assert.equal(S.ask, id); assert.deepEqual(validate(w), []); const s = state(w);
    const yes = load(s); assert.equal(usExec(yes, { c: 'fic-run', of }), null); assert.equal(town(yes).r[i].run, of); assert.equal(town(yes).ask, undefined); assert.equal(row(yes, of, pid).out, undefined); assert.match(usExec(yes, { c: 'fic-run', of })!, /már jelölt/);
    const no = load(s); assert.equal(usExec(no, { c: 'fic-quit' }), null); assert.equal(row(no, of, pid).out, no.day); assert.equal(town(no).ask, undefined); const b = state(no); assert.match(usExec(no, { c: 'fic-quit' })!, /most nem jelölt/); assert.match(usExec(no, { c: 'fic-run', of })!, /már visszalépett/); assert.equal(state(no), b);
    const pd = raceOf(w.us!, of)!.pd!; to(w, pd - 2); assert.equal(row(w, of, pid).out, undefined); to(w, pd - 1); assert.equal(row(w, of, pid).out, pd - 1, 'válasz nélkül a zárás előtti napon'); assert.equal(S.ask, undefined); assert.ok(S.L.some((l) => l.d === pd - 1 && /nem vállalta pártja felkérését/.test(l.t))); assert.deepEqual(validate(w), []);
    to(yes, pd + 1); assert.equal(row(yes, of, pid).out, undefined); const c = state(yes); assert.match(usExec(yes, { c: 'fic-quit' })!, /lezárult/); assert.equal(state(yes), c);
  }
});

test('a játékos lakója nélkül a felkérésre a lakó maga válaszol a havi lépésben', () => { const { w, S, i, of, pid } = drafted(0); S.r[i].w = 5; syncPeople(w, ctxLive(w, S), 'now'); assert.equal(row(w, of, pid).out, w.day); assert.equal(S.ask, undefined); });

test('települési jelöltségtől a jelentkezés zárásáig lehet visszalépni', () => {
  const w = world(), S = town(w), of = S.cal.find((x) => x[1] === 'gen' && x[2].startsWith('P|FC') && x[0] > w.day + 5)![2].slice(2), i = free(w); assert.equal(usExec(w, { c: 'fic-me', r: i }), null); assert.equal(usExec(w, { c: 'fic-run', of }), null); assert.ok(S.cd[of].some((k) => k.r === i)); assert.equal(usExec(w, { c: 'fic-quit' }), null); assert.ok(!(S.cd[of] ?? []).some((k) => k.r === i)); assert.deepEqual(validate(w), []);
  assert.equal(usExec(w, { c: 'fic-run', of }), null, 'a zárásig újra indulhat'); S.cal = S.cal.filter((x) => x[2] !== 'P|' + of); assert.match(usExec(w, { c: 'fic-quit' })!, /lezárult/);
});

test('elnök a játékos lakója: bejelentés nélkül visszalép, és egyedüli jelöltként sem kerül vissza a versenybe: a pártja új indulókat állít', () => {
  const w = world(); to(w, dayOf(2029, 2, 5)); const S = town(w), us = w.us!, i = free(w, 36, 50); assert.equal(usExec(w, { c: 'fic-me', r: i }), null); const pid = person(w, S, i)!, p = personOf(us, pid)!; setParty(w, pid, us.fed.pres.p, ['1 próba'], undefined, 1);
  vacateSeat(w, 'VP', 'resign', { why: ['1 próba'] }); seat(w, 'VP', pid, p.p, { by: 'app', why: ['1 próba'] }); vacateSeat(w, 'P', 'resign', { why: ['1 próba'] }); assert.equal(us.fed.pres.h, pid); to(w, dayOf(2032, 1, 5)); assert.equal(p.of, 'P', 'a próba elnöke hivatalban'); const n = us.el.nom.find((x) => x.pa === p.p && x.stg !== 'done')!; n.c = n.c.filter((c) => c.p === pid); assert.equal(n.c.length, 1, 'egyedüli jelölt'); to(w, dayOf(2032, 2, 3)); assert.equal(S.c['br.stay0'], 1);
  // a visszalépés a játékos döntése (itt: a hallgatása): a motor a kiürült mezőnybe sem veszi vissza (primaries.ts: refill), a párt más jelölteket állít
  assert.ok(n.c.some((c) => c.p === pid && c.out !== undefined), 'a lakó a mezőny kiszállt tagja'); assert.ok(n.c.some((c) => c.p !== pid && c.out === undefined), 'a pártnak van más, versenyben lévő jelöltje');
  to(w, dayOf(2032, 7, 1)); assert.ok(n.c.some((c) => c.p === pid && c.out !== undefined), 'fél évvel később sem jelölt'); assert.ok(!S.L.some((l) => /a visszalépése ellenére/.test(l.t))); assert.deepEqual(validate(w).filter((m) => m.startsWith('fiction')), []);
});

// ---------------------------------------------------------------- a játékos parancsai
test('a játékossal együtt élő pár félévi köre nem költözteti el, és nem hozza haza a játékos lakóját', () => {
  for (const id of IDS) {
    const w = world(id), S = town(w), L = keys(S.r).filter((i) => { const r = S.r[i], p = r.pr === undefined ? undefined : S.r[r.pr]; return p && p.loc === r.loc && r.st === 'a' && p.st !== 'u' && !hasRole(S, i) && !hasRole(S, r.pr!); }); assert.ok(L.length > 1, id); let n = 0;
    for (const i of L) { const m = S.r[i].pr!, has = (): boolean => optionsOf(ctxLive(w, S), m, {}).some((o) => o[0] === 'move' || o[0] === 'back'); delete S.me; if (!has()) continue; n++; S.me = i; assert.equal(has(), false, i); assert.ok(optionsOf(ctxLive(w, S), i, {}).some((o) => o[0] === 'move' || o[0] === 'back'), 'a játékosé a lépés'); } assert.ok(n > 0, id); delete S.me;
  }
});

test('heti idő: a negatív nulla nullaként kerül az állapotba', () => { const w = world(), S = town(w); usExec(w, { c: 'fic-me', r: free(w) }); assert.equal(usExec(w, { c: 'fic-effort', work: -0, study: -0, ties: 2, town: -0, camp: -0 }), null); assert.ok(S.my!.e.every((v) => !Object.is(v, -0))); assert.deepEqual(validate(w), []); });

test('begépelt nevek: sorrend, írásjel, ékezet, középső név, egybeírás és rag nem jelent kibúvót; hétköznapi cégnév megmarad', () => {
  const id = 'riverdale', J = 'Jason ' + 'Blossom', [a, b] = J.split(' '), who = castOf(id).res.map((r) => r[1]), D = 'Donald', U = 'Trump';
  for (const n of [J, J.toUpperCase(), J.toLowerCase(), `${b} ${a}`, `${b}, ${a}`, 'Jásón ' + b, `${a} Q. ${b}`, `${a} Quentin ${b}`, `${a}-${b} Quinn`, `${a}’s ${b}`, `${a}${b}`, `${b} ${a}ék Köre`]) assert.equal(typedName(id, n, who), 'out', n);
  for (const n of [`${U} ${D}`, `${U}, ${D} Műhely`, `${D}.${U} Műhely`, `${D}-${U} Quinn`, `${D} & ${U} Bolt`, `Dónáld ${U}`, `${D}${U} Kör`, `${U} ${D} John`, 'Hochul Kathy Lista', `${D} ${U}ék boltja`]) assert.equal(typedName(id, n, who), 'real', n);
  const r = who.find((n) => n.split(' ').length === 2)!, [g, f] = r.split(' '); for (const n of [r, `${f} ${g} Bolt`, `${g}-${f} Bolt`, r.toLowerCase() + ' bolt']) assert.equal(typedName(id, n, who), 'res', n);
  const w = world(id), S = town(w), firm = (n: string): string | null => usExec(w, { c: 'sb-fic-firm', do: 'new', s: 3, n, k: 200 }); while (keys(S.b).length > FCAPS.firms - 4) { const b = keys(S.b).at(-1)!; assert.equal(usExec(w, { c: 'sb-fic-firm', do: 'close', b }), null); }
  for (const n of [`${b} ${a} Műhely`, 'South' + 'side Serpents', 'Black ' + 'Hood Bar', 'Murder Farm', `${U} ${D} Műhely`, `${f} ${g} Bolt`]) { const s = state(w), e = firm(n); assert.ok(e, n); assert.ok(!/helyőrző|szótő/.test(e), e); assert.equal(state(w), s); } assert.match(firm(r + ' Bolt')!, /személy nevét/);
  for (const n of ['Drogéria', 'Kultúra Kör', 'Első Utcai Műhely', 'Heroine Books']) assert.equal(firm(n), null, n);
  for (const i of keys(S.r).filter((k) => S.r[k].org === 'g' && !hasRole(S, k) && S.r[k].pid === undefined && !S.r[k].pr).slice(0, 4)) delete S.r[i]; for (const n of [`${U} ${D}`, 'Jásón ' + b, `${a} Q. ${b}`, `${f} ${g}`]) assert.ok(usExec(w, { c: 'fic-new', n, sx: 0, b: dayOf(1990, 5, 5) }), n);
});

// ---------------------------------------------------------------- megjelenítés
test('kezdőértékek és eredetjelzések: a kezdőnapon a jelenlegi és a kezdő érték azonos; az előtörténet éve az eltolásé; semleges vonás, tulajdoni hányad', () => {
  for (const id of IDS) { const w = world(id), E = V.environment(w)!; for (const r of E.rows) if (r.start) { assert.equal(r.now.t.split(' (0 bal')[0], r.start.t, r.k); if (r.k === 'cor') assert.equal(r.now.s, r.start.s); } for (const k of ['g', 'u', 'rinc', 'margin']) assert.ok(E.rows.find((r) => r.k === k)!.start, k); }
  const y = (w: World): string | undefined => V.townSheet(w)!.about.find((s) => /előtörténet/.test(s)); for (const sh of [-20, 0, 20]) { const w = world(IDS[0], sh), S = town(w), t = y(w)!; if (S.an >= S.d0) assert.ok(/nem tartozik előtörténet/.test(t), t); else assert.ok(t.includes(theHu(`${ymd(S.an).y}. évtől`)), t); } assert.ok(ficAbout(IDS[0]).some((s) => s.includes('a 2016. évtől')));
  assert.equal(theHu('1956. évtől'), 'az 1956. évtől'); assert.equal(theHu('2016. évtől'), 'a 2016. évtől'); assert.equal(theHu('15. hely'), 'a 15. hely'); assert.equal(theHu('5 fő'), 'az 5 fő'); assert.equal(num(-0.001, 2), '0,00'); assert.equal(num(-0.5), '−0,5');
  const w = world('riverdale'), S = town(w), C = castOf('riverdale'), mid = signOf(0.5), k = C.res.findIndex((r) => r[5].includes(mid) && S.r['n' + (C.res.indexOf(r) + 1)]), card = V.residentCard(w, 'n' + (k + 1)) as V.AdultCard; if ('traits' in card) { const n = C.res[k][5].indexOf(mid); assert.equal(card.traits[n].t, '0,50'); assert.match(card.traits[n].p, /semleges/); assert.ok(card.traits.some((x) => !/semleges/.test(x.p))); }
  const F = V.firms(w)!.rows, half = F.find((r) => r.owners.length === 2 && r.owners.every((o) => o.who && o.q.s === 'assumption')); assert.ok(half, 'kétfős cég: a hányad feltevés'); assert.ok(half.owners.every((o) => o.own.s === 'series')); const P = V.press(w)!; assert.deepEqual(P.owners.map((o) => [o.q.s, o.own.s]), F.find((r) => r.press)!.owners.map((o) => [o.q.s, o.own.s])); assert.ok(F.every((r) => r.sector.s !== 'series')); assert.equal(V.townSheet(w)!.districts[0].s, 'documented');
});

test('a krónika minden eseményfajtáját ír valamelyik mechanizmus', () => { const dir = new URL('../src/usa/', import.meta.url), src = readdirSync(dir).filter((f) => /^fiction.*\.ts$/.test(f) && f !== 'fiction-types.ts' && f !== 'fiction-view.ts').map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n'); for (const k of keys(FIC_KINDS)) assert.ok(new RegExp(`\\bk: (?:[^,]*\\? )?'${k.replace('.', '\\.')}'|: '${k}', t:`).test(src) || (['move', 'back'].includes(k) && /say\(c, \{ k: o,/.test(src)), k); });

test('eredmények: a helyi választások nem szorítják ki az utolsó négy elnökválasztást; a befolyás évi sora két jelben visszaadja az értéket', () => {
  const S = miniTown(12).S; S.el = []; for (let y = 0; y < 30; y++) for (const of of ['FM', 'FC-0', 'FS-1', ...(y % 4 === 0 ? ['P'] : [])]) putResult(S, { d: 1000 + 365 * y, of, s: [], to: 0, m: 0 }); assert.equal(S.el.length, FCAPS.el); assert.equal(S.el.filter((e) => e.of === 'P').length, 4); assert.equal(S.el.at(-1)!.d, 1000 + 365 * 29); assert.ok(S.el.every((e, i) => i === 0 || e.d >= S.el[i - 1].d));
  const w = world(), Z = town(w), R = V.families(w)!.rows.filter((r) => r.over); assert.ok(R.length > 3); for (const r of R) { const H = Z.h[r.h], n = H.hy!.length / 2; assert.ok(Math.abs(hyAt(H.hy!, n - 1) - H.inf) < 2e-4); assert.equal(r.over!.pts.at(-1)![0], Z.y.at(-1)![0]); assert.equal(r.over!.pts.length, n); }
});

// ---------------------------------------------------------------- a névsor összevonása
test('összevonás és befolyás: a névtelenné vált családtag vagyona és kapcsolatai a családéi maradnak, a befolyás nem változik', () => {
  const o = openTown(IDS[1], 'hatter'); goTown(o, 12); const S = o.o.S, c = ctxOf(o.o.us, S, o.day), I = (): Map<string, number> => new Map(influenceOf(c, { share: shareTable(S), office: officeTable(S, o.o.us) }).map((z) => [z.h, z.I]));
  const h = keys(S.h)[0], tpl = keys(S.r).find((i) => S.r[i].fam === h && ageOf(S.r[i], c.day) >= 25)!, add = (fam: string, w: number): Rid => { const i = 'n' + S.nr++; S.r[i] = { ...S.r[tpl], n: 'Próba Tag' + i, fam, w, kn: 0, org: 'g', car: [], st: 'r', b: c.day - 80 * 366 }; for (const k of ['pr', 'pk', 'pa', 'gp', 'pid', 'ek', 'j', 'own', 'pv', 'gd', 'sp'] as const) delete S.r[i][k]; return i; };
  const rich = add(h, 900), other = keys(S.r).find((i) => S.r[i].fam !== h && S.h[S.r[i].fam] && ageOf(S.r[i], c.day) >= 25)!; setTie(S, rich, other, 0.8); while (keys(S.r).length <= FCAPS.fold + 1) add('h' + S.nh++, 0); const a = I(), w0 = S.r[rich].w; foldPeople(c); assert.equal(S.r[rich], undefined, 'kikerült a névsorból'); assert.ok(S.h[h].bg![0] >= w0 - 1e-6); const b = I(); for (const k of keys(S.h)) assert.ok(Math.abs(b.get(k)! - a.get(k)!) < 0.004, `${k}: ${a.get(k)} → ${b.get(k)}`);
  // a névtelen rész évente fogy, és a vagyont kétszer nem számolja
  const g = S.h[h].bg![0]; influenceYear(ctxOf(o.o.us, S, dayOf(c.y + 1, 1, 1)), { share: shareTable(S), office: officeTable(S, o.o.us) }); assert.ok(S.h[h].bg![0] < g && S.h[h].bg![0] > 0.9 * g);
});

// ---------------------------------------------------------------- mechanizmusok előjele
test('indulási döntés előjelei: az elégedetlenség indulásra késztet; a le nem járó hely kockáztatása kevesebbet nyom; a lista külső támogatottsága a harmadik erő iránti kereslettel nő', () => {
  const w = world(), S = town(w), us = w.us!, r = S.r[free(w)], civ = { ...r, g: r.g.slice(0, T.civ) + signOf(0.9) + r.g.slice(T.civ + 1) } as Res; assert.ok(appeal(us, civ, 'FC', 0.5, 1) - appeal(us, civ, 'FC', 0.5, 0) > 0.2);
  const end = dayOf(ymd(w.day).y + 1, 1, 1), x = { ...r }; delete x.ek; S.of['FC-0'].until = end - 5; const full = heldBy(S, x, 'FC-0', end); S.of['FC-0'].until = end + 900; const part = heldBy(S, x, 'FC-0', end); assert.ok(part > 0 && part < 0.8 * full, `${part} ${full}`);
  const m: Movement = { i: 1, n: 'Próba', h: free(w), pos: [0.5, 0.5, 0.5, 0.5], m: [free(w)], since: w.day, w: 0 }, q = us.x!.voters!.q, at = (v: number): { d: number; has: number } => { for (const k in q) q[k] = v; return { d: demand(us), has: listReach(w, S, m, 1).has }; }, lo = at(0.1), hi = at(0.9); assert.ok(hi.d > lo.d); assert.ok(hi.has > 1.2 * lo.has, `${lo.has} ${hi.has}`);
});

test('település előjelei: a túlterhelt bíróság rontja a megítélést; a megyei szerződés jó helyzetű megyével olcsóbb', () => {
  const ap = (l: number): number => { const o = miniTown(30, { seed: 'biro' }), S = o.S; for (const d of monthDays(S.an, 12)) { S.q.load = l; townMonth(ctxOf(o.us, S, d), { rev: 1 }); } return S.g.ap; }; assert.ok(ap(0.95) < ap(0.4) - 0.5, `${ap(0.95)} ${ap(0.4)}`);
  const w = world(), S = town(w), us = w.us!, h = S.o.host, f = decQ('cty.fis', us.cty.fis), price = (v: number): number => { f[h] = v; us.cty.fis = encQ('cty.fis', f); return countyCost(us, S); }, need = (v: number): number => { price(v); S.g.ord[2] = 0; return agenda(ctxLive(w, S)).find((a) => a.k === 'deal')!.p; };
  assert.ok(price(0.8) < 1 && price(-0.8) > 1); assert.equal(countyCost(us, S, true), 1); S.g.x!.op = 0.7; assert.ok(need(0.8) > need(0) && need(0) > need(-0.8), 'a szerződés napirendi nyomása'); const ql = (v: number): number => { const z = load(state(w)), Z = town(z); const g = decQ('cty.fis', z.us!.cty.fis); g[h] = v; z.us!.cty.fis = encQ('cty.fis', g); Z.g.ord[2] = 1; for (let k = 0; k < 6; k++) townMonth(ctxLive(z, Z), { rev: 1 }); return Z.g.ql[3]; }; assert.ok(ql(0.8) > ql(-0.8), 'azonos pénzből jobb igazgatás');
});

test('térség előjelei: a szomszéd nagyvárosok munkanélkülisége a helyi jövedelmet, növekedésük a helyi keresletet csökkenti', () => {
  const go = (du: number, dg: number): { inc: number; shops: number } => {
    const w = world(IDS[0]), S = town(w), us = w.us!, host = countyCols().st[S.o.host], near = [...new Set(cityPull(S).map((i) => placeCol('st')[i]))].filter((s) => s !== host); if (!near.length) { S.o = { ...S.o, host: NEAR }; } const sts = [...new Set(cityPull(S).map((i) => placeCol('st')[i]))].filter((s) => s !== countyCols().st[S.o.host]); assert.ok(sts.length, 'van más tagállambeli vonzó város'); for (const s of sts) { us.st[s].eco.u += du; us.st[s].eco.g += dg; }
    const c = ctxLive(w, S), x = { founders: [], shares: [], permits: 1, tau: S.g.tau }; let out = ecoMonth(c, x); for (let k = 0; k < 5; k++) out = ecoMonth(c, x); return { inc: S.e.inc, shops: out.rev };
  }; const a = go(0, 0), b = go(0.05, 0), d = go(0, 0.03); assert.ok(b.inc < a.inc - 0.001, `${b.inc} ${a.inc}`); assert.ok(d.shops < a.shops, `${d.shops} ${a.shops}`);
});
/** Olyan megye, amelynek két vonzó nagyvárosa más tagállamban van: a csomagból keresve. */
const NEAR = ((): number => { const C = countyCols(), st = placeCol('st'); for (let i = 0; i < C.st.length; i++) { const L = cityPull({ o: { host: i } } as FicState); if (L.every((p) => st[p] !== C.st[i])) return i; } return 0; })();

test('kapcsolatok: a társaságkedvelő lakók kapcsolatai erősebbek', () => { const go = (v: number): number => { const o = miniTown(40, { seed: 'tars', kids: 0 }), S = o.S; for (const i in S.r) S.r[i].g = S.r[i].g.slice(0, T.soc) + signOf(v) + S.r[i].g.slice(T.soc + 1); for (const d of monthDays(S.an, 36)) tiesMonth(ctxOf(o.us, S, d)); let s = 0; for (const e of edgesOf(S).values()) s += e.e[1]; return s / Math.max(1, edgesOf(S).size); }; assert.ok(go(0.95) > go(0.05) + 0.03, `${go(0.95)} ${go(0.05)}`); });
