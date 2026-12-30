/**
 * Népesség, népszámlálás, mandátumelosztás és körzetbeosztás.
 *  - Évente: az egységek, megyék és települések népességének becslése (természetes változás, belföldi vándorlás a tagállami gazdaságból, bevándorlás).
 *  - Tízévente (a 0-ra végződő évek április 1-je): népszámlálás; a képviselőházi helyek újraosztása az egyenlő arányok módszerével (minden tagállamnak legalább egy hely);
 *    az elektorszámok ebből következnek; a tagállamok új kongresszusi beosztást fogadnak el a saját szabályuk szerint (törvényhozás, bizottság, bíróság), amely a következő
 *    Kongresszustól hatályos. Az egységes pártirányítású törvényhozás a saját javára rajzol (a mérték a szabályoktól és a bírói kontrolltól függ); per indulhat ellene.
 *  - A kongresszusi beosztás a térképi lapok fölötti hozzárendelés (legfeljebb két körzet laponként); a tagállami kamarákhoz nem készül szimulált térkép: az újrarajzolás
 *    a körzetek alapértékét tolja el (`UsChamber.ln`, jelölt modellbecslés).
 * Követelmények: népességi eltérés ≤ 0,5%, összefüggő körzetek, az egyenlő arányok módszere visszaadja a 2020-as dokumentált elosztást; egy tagállam beosztása ≤ 30 ms, egy népszámlálás ≤ 0,6 s.
 *
 * Írt mezők: `us.geo` (minden mező), `us.st[]` (`pop`, `ev`, `hs`, `evN`, `hsN`), `us.cty.pg`, `us.loc.city[].pg`, `us.loc.t2.pg`, `us.st[].leg[].ln`.
 * Események: `init`, `year`, `due:census`, `due:apport`, `due:redist`, `due:plan`, `ruling` (körzethatár-ügy), `rule` (újrarajzolási szabály változása).
 */
import type { PartyId, World } from '../world/types.ts';
import type { UsPlan, UsState } from './types.ts';
import { dayOf } from '../core/calendar.ts';
import { schedule } from './calendar.ts';
import { checker } from './check.ts';
import * as D from './data.ts';
import { note, on } from './hooks.ts';
import { usLog } from './log.ts';
import { overlap } from './plan.ts';
import { congressStart } from './rules.ts';
import { rebuildHouse } from './seats.ts';
import { todo } from './todo.ts';
import { usOf, yearOf } from './util.ts';

/** Az egyenlő arányok (Huntington–Hill) módszere: `seats` hely elosztása a népességek között, egységenként legalább `min` hellyel. Tiszta függvény. */
export function apportion(pops: readonly number[], seats: number, min = 1): number[] {
  const n = pops.map(() => min); let left = seats - min * pops.length;
  if (left < 0 || !Number.isInteger(seats) || !Number.isInteger(min) || min < 0) throw new Error(`a mandátumok nem oszthatók el: ${seats} hely, ${pops.length} egység, legalább ${min}`);
  if (left > 0 && !pops.some((p) => p > 0)) throw new Error('mandátumelosztás népesség nélkül');
  // a következő hely annak jár, ahol népesség² / (s·(s+1)) a legnagyobb; egyenlőségnél a kisebb sorszám (hely nélküli egység előbb kap)
  const q = (i: number): number => (!(pops[i] > 0) ? -1 : n[i] === 0 ? Infinity : (pops[i] * pops[i]) / (n[i] * (n[i] + 1)));
  const pr = pops.map((_, i) => q(i));
  for (; left > 0; left--) { let b = 0; for (let i = 1; i < pr.length; i++) if (pr[i] > pr[b]) b = i; n[b]++; pr[b] = q(b); }
  return n;
}
/** A következő népszámlálás éve; az egység népessége a megadott napon (becslés a legutóbbi népszámlálásból és az éves változásból). */
export function nextCensus(us: UsState): number { return us.geo.cen + 10; }
/** Az egység népessége: a kezdőnapon a legutóbbi dokumentált becslés, később a modell évente léptetett értéke (fő). */
export function popOf(us: UsState, st: number): number { return us.st[st].pop; }
/**
 * Kongresszusi beosztás rajzolása egy tagállamra `n` körzettel. `bias`: −1…1, mennyire rajzol a `pa` párt javára (0 = semleges, összefüggő és tömör körzetek);
 * az eredmény a tagállam lapjainak hozzárendelése az `UsPlan` oszlopainak megfelelő alakban. Determinisztikus a `key` szerint.
 */
export function drawPlan(w: World, st: number, n: number, o: { pa: PartyId | ''; bias: number; key: string }): { of: string; o2: string; fr: string } { return todo('census.drawPlan'); }
/** Évtized közbeni újrarajzolás kezdeményezése egy tagállamban (ahol a szabály engedi); `false`, ha nem lehetséges. */
export function redraw(w: World, st: number, k: 'cd' | 'su' | 'sl', why: string[]): boolean { return todo('census.redraw'); }
/** A beosztás torzítása egy tagállamban: a helyek várható megoszlása és a szavazatarány közti eltérés a `top[0]` javára (hatékonysági rés jellegű mérőszám). */
export function skew(w: World, plan: UsPlan, st: number): number { return todo('census.skew'); }

// ---------------------------------------------------------------- kezdőállapot
/** Körzetek száma egységenként: a dokumentált elosztás; a szavazati jog nélküli egységeké 0. */
const seats2020 = (): number[] => { const s = D.seatsByCensus(2020) ?? []; return Array.from({ length: D.NST }, (_, i) => s[i] ?? 0); };
/** A 2026-os választás új beosztásának első napja, amelytől a jelöltállítás már ezt használja (a jelöltállítás legkorábbi határidői 2025 végén, 2026 elején jártak le; modellfeltevés: 2026. január 1.). */
const NX_FROM = dayOf(2026, 1, 1);
/** Az adatcsomag legutóbbi népességbecslése, amely a kezdőnapon már ismert (július 1-jei állapot); a négy szigetterületé a 2020-as népszámlálás. */
function popAt(st: number, day: number): number {
  const s = D.stInfo(st); let v = s.pop20;
  s.pop.forEach((p, i) => { if (p > 0 && dayOf(2020 + i, 7, 1) <= day) v = p; });
  return v;
}
on('init', 'census', (w) => {
  const us = usOf(w), n = seats2020(), ap = D.apportionmentPop(2020) ?? [], ev = D.electorsByCensus(2020) ?? [], at120 = congressStart(w, 2027), made: UsPlan['by'] = {};
  // a rajzoló pártja nem szerepel az adatcsomagban: az üres párt jelentése „nincs dokumentált adat”
  for (const m of D.midDecadeMaps()) made[m.st] = [m.by, '', yearOf(m.day)];
  const old: UsPlan = { y: 2024, base: 1, n, by: {} }, cur: UsPlan = { y: 2026, base: 1, n: n.slice(), by: made };
  us.geo = { cd: us.d0 >= at120 ? cur : old, cen: 2020, cp: us.st.map((_, i) => (ap[i] > 0 ? ap[i] : D.stInfo(i).pop20)), rd: [] };
  if (us.d0 < at120 && us.d0 >= NX_FROM) { us.geo.nx = { cd: cur, from: NX_FROM }; schedule(w, at120, 'plan', '2027'); }
  us.st.forEach((u, i) => { u.pop = popAt(i, us.d0); u.hs = n[i]; u.ev = ev[i] ?? 0; delete u.hsN; delete u.evN; });
});

/** A két beosztás eltér-e a tagállamban: más a körzetek száma, vagy valamelyik régi körzet nem egészében egyetlen, azonos számú új körzet. */
function changed(us: UsState, a: UsPlan, b: UsPlan, st: number): boolean {
  if (a.n[st] !== b.n[st]) return true;
  for (let d = 1; d <= a.n[st]; d++) { const o = overlap(us, a, b, st, d); if (o.length !== 1 || o[0][0] !== d) return true; }
  return false;
}
/** Az elfogadott beosztás hatályba lépése az új Kongresszus megalakulásának napján: beosztás, helyek és elektorok száma, a képviselőházi helyek sora, értesítés a megváltozott tagállamokról. */
on('due:plan', 'census', (w) => {
  const us = usOf(w), g = us.geo, nx = g.nx; if (!nx) return;
  const old = g.cd, ch = us.st.map((_, i) => i).filter((i) => changed(us, old, nx.cd, i)), size = us.st.filter((_, i) => old.n[i] !== nx.cd.n[i]).length;
  g.cd = nx.cd; delete g.nx;
  for (let i = 0; i < us.st.length; i++) { const u = us.st[i]; u.hs = nx.cd.n[i]; if (u.evN !== undefined) u.ev = u.evN; delete u.hsN; delete u.evN; }
  rebuildHouse(w, nx.cd.n); us.vv++;
  if (ch.length) {
    const law = (k: string): number => ch.filter((i) => nx.cd.by[i]?.[0] === k).length, doc = nx.cd.base === 1;
    const why = [`új beosztás: ${law('L')} tagállamban a törvényhozás, ${law('C')} tagállamban bizottság, ${law('J')} tagállamban bíróság rajzolta`];
    if (size) why.push(`a mandátumok újraelosztása ${size} tagállam képviselőinek számát változtatta meg`);
    usLog(w, { k: 'redist', lv: 'F', u: 'us', t: `Hatályba lépett az új kongresszusi körzetbeosztás ${ch.length} tagállamban`, why, fx: [`${ch.reduce((s, i) => s + nx.cd.n[i], 0)} képviselőházi hely körzethatárai érintettek`], src: doc ? 'pend' : 'sim' });
  }
  for (const i of ch) note(w, 'plan', String(i));
});
checker('census:geo', (w, us, bad) => {
  const g = us.geo; if (!g.cen) return; // még nem épült fel a kezdőállapot
  if (g.cd.n.length !== us.st.length || g.cp.length !== us.st.length) bad('az egységenkénti listák hossza hibás');
  let ev = 0; us.st.forEach((u, i) => {
    if (u.hs !== g.cd.n[i]) bad(`${u.id}: ${u.hs} képviselőházi hely, a beosztásban ${g.cd.n[i]} körzet`);
    if (u.k === 'state' && (u.hs < 1 || u.ev !== u.hs + 2)) bad(`${u.id}: ${u.hs} hely és ${u.ev} elektor nem illik össze`);
    if (!(u.pop > 0)) bad(`${u.id}: nincs népesség`); ev += u.ev;
  });
  if (!(ev > 0)) bad('nincs elektor');
  const OK = /^[A-Za-z0-9_-]*$/, nc = D.unitCount('cty'), n2 = D.placeCount() - D.placeTierCount(1), nf = D.faceCount();
  if (us.cty.pg.length !== 2 * nc || !OK.test(us.cty.pg)) bad('cty.pg: hibás hossz vagy jel'); if (us.loc.t2.pg.length !== 2 * n2 || !OK.test(us.loc.t2.pg)) bad('t2.pg: hibás hossz vagy jel');
  for (const [k, p] of [['hatályos', g.cd], ['elfogadott', g.nx?.cd]] as const) if (p && p.base === 0) for (const [c, n, x] of [['of', 2 * nf, p.of], ['o2', 2 * nf, p.o2], ['fr', nf, p.fr]] as const) if (x?.length !== n) bad(`a ${k} beosztás ${c} oszlopának hossza ${x?.length ?? 'nincs'} (várt: ${n})`);
  if (g.nx) { if (g.nx.cd.n.length !== us.st.length) bad('az elfogadott beosztás hossza hibás'); if (!us.el.cal.some((d) => d[1] === 'plan' && d[0] >= w.day)) bad('az elfogadott beosztás hatálybalépése nincs a naptárban'); }
});
