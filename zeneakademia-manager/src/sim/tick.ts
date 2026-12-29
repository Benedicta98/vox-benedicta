/**
 * A zenei világ léptetője: egy hívás egy nap. A legtöbb nap csendes (lejáró javaslatok, esedékes választások); a munka nagy része
 * a hónap első napján és a tanév rögzített napjain történik. A tanévrend egységes modellnaptár (egyszerűsítés: minden ország
 * intézményei ugyanazt a ritmust követik).
 *
 *   január 20.   félévi vizsgák                    augusztus 20.  az oktatói kar éves mozgásai, szerkezeti javaslatok
 *   június 15.   év végi vizsgák                   augusztus 31.  költségvetési évzárás, idősorok
 *   június 30.   diplomakoncertek, pályakezdés     szeptember 1.  tanévkezdés: tanárválasztás, részképzés, repertoártrend
 *   július 10.   felvételi                         október 15.    nemzetközi versenyek
 *                                                  november 15.   rangsor, országos visszahatás
 */
import { ymd } from '../engine/index.ts';
import { acc, liveInsts, trimChron, yearOf } from './core.ts';
import { stepOwnContext } from './context.ts';
import { admissions, assignTeachers, closeYear, developMonth, exams, type Grad } from './edu.ts';
import { startCareers, stepCareers } from './career.ts';
import { staffYear } from './staff.ts';
import { closeBudget, expenseOf, financeMonth } from './finance.ts';
import { aiStructure, closeInst, govDay, govMonth } from './gov.ts';
import { artsMonth, competitions, trendYear } from './arts.ts';
import { aiPartners, exchangeStart, feedbackYear, intlMonth, mobility, rankings } from './intl.ts';
import { eventsMonth } from './events.ts';
import { afterGraduation, playerMonth } from './player.ts';
import { setFocus } from './found.ts';
import { recordYear } from './series.ts';
import type { MWorld } from './types.ts';

const r3 = (x: number): number => Math.round(x * 1000) / 1000;
/** Egy nap. */
export function tick(m: MWorld): void {
  m.day++; const t = ymd(m.day); govDay(m);
  if (t.d === 1) month(m, t.m);
  if (t.m === 1 && t.d === 20) for (const i of liveInsts(m)) exams(m, i);
  else if (t.m === 6 && t.d === 15) for (const i of liveInsts(m)) exams(m, i);
  else if (t.m === 6 && t.d === 30) graduation(m);
  else if (t.m === 7 && t.d === 10) admissions(m);
  else if (t.m === 8 && t.d === 20) { staffYear(m); for (const i of liveInsts(m)) { aiStructure(m, i); aiPartners(m, i); } }
  else if (t.m === 8 && t.d === 31) budgetClose(m);
  else if (t.m === 9 && t.d === 1) { for (const i of liveInsts(m)) assignTeachers(m, i); exchangeStart(m); trendYear(m); }
  else if (t.m === 10 && t.d === 15) competitions(m);
  else if (t.m === 11 && t.d === 15) { rankings(m); feedbackYear(m); }
}
function month(m: MWorld, mo: number): void {
  const teaching = mo >= 9 || mo <= 6, L = liveInsts(m);
  stepOwnContext(m);
  for (const i of L) { if (teaching) { if (mo !== 9) assignTeachers(m, i); developMonth(m, i); } financeMonth(m, i); }
  if (teaching) artsMonth(m);
  intlMonth(m); govMonth(m, teaching); eventsMonth(m); playerMonth(m); trimChron(m);
  if (m.insts[m.focus]?.closed) { const next = m.rank.find(([id]) => m.insts[id] && !m.insts[id].closed); if (next) setFocus(m, next[0]); }
}
function graduation(m: MWorld): void {
  let grads: Grad[] = [];
  for (const i of liveInsts(m)) { const g = closeYear(m, i); grads = grads.concat(g); if (i.acc.dipl) i.quality = r3(0.6 * i.quality + 0.4 * ((i.acc.diplQ ?? 0) / i.acc.dipl)); }
  const rest = mobility(m, grads); startCareers(m, rest); afterGraduation(m, rest); stepCareers(m);
}
function budgetClose(m: MWorld): void {
  const pl = m.player, L = liveInsts(m);
  for (const i of L) {
    closeBudget(m, i, !(pl && !pl.auto && i.rector === pl.id));
    // a tartósan fizetésképtelen magánintézmény megszűnik (állami intézményt a fenntartó konszolidál)
    const exp = i.fin.last ? expenseOf(i.fin.last) : 1; if (i.priv && i.fin.debt > 0.9 * exp) acc(i, 'deep'); else i.acc.deep = 0;
    if (i.priv && (i.acc.deep ?? 0) >= 3 && liveInsts(m).length > 2) closeInst(m, i, 'három éven át fizetésképtelen volt');
  }
  recordYear(m); void yearOf;
}
/** Több nap léptetése. Megáll, ha a játékosnak döntenie kell (és kérte a megállást); a ténylegesen léptetett napok számát adja vissza. */
export function advance(m: MWorld, days: number, stop = true): number {
  let n = 0; const pl = m.player;
  for (; n < days; n++) { if (stop && pl && !pl.auto && m.settings.pause && (pl.inbox.length || pending(m))) break; tick(m); }
  return n;
}
/** Van-e a játékosra váró szavazás, amely három napon belül lejár. */
export function pending(m: MWorld): boolean {
  const pl = m.player, p = pl ? m.people[pl.id] : null, i = p?.inst ? m.insts[p.inst] : null; if (!pl || !p || !i) return false;
  return i.proposals.some((x) => x.state === 'open' && x.mine && x.due - m.day <= 3 && x.roll?.[p.id] === undefined);
}
