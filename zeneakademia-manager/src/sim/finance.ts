/**
 * Pénzügyek és infrastruktúra. Minden összeg millió helyi pénznem, a kezdőév árszintjén (reálérték): az infláció a keretek
 * reálértékének lemaradásán és a készpénz értékvesztésén keresztül hat. A nagyságrendek modellfeltevések, nem dokumentált
 * intézményi költségvetések; a kezdőnapon a modell úgy kalibrál, hogy az intézmény egyensúlyban induljon.
 *
 * Bevételek: állami finanszírozás (normatíva), tandíj, alapítványi vagyon hozama, magántámogatók, koncertbevétel, pályázatok, egyéb.
 * Kiadások: oktatói bérek, igazgatás és üzemeltetés, ösztöndíjak, a szabad keret hat sora (hangszerek, karbantartás, digitális
 * fejlesztés, könyvtár, koncertélet, nemzetközi programok), beruházások, kamat.
 */
import { clamp, ymd } from '../engine/index.ts';
import { RANK_PAY } from './dims.ts';
import { acc, chron, headcount, rngOf, studentsOf, teachersOf, uid, yearOf } from './core.ts';
import { econOf } from './context.ts';
import type { Budget, Inst, MWorld, Project } from './types.ts';

export const INCOME: (keyof Budget)[] = ['state', 'tuition', 'found', 'donors', 'concerts', 'grants', 'other'];
export const EXPENSE: (keyof Budget)[] = ['pay', 'admin', 'schol', 'instr', 'maint', 'digital', 'library', 'prod', 'intl', 'invest', 'interest'];
export const BUDGET_HU: Record<keyof Budget, string> = { state: 'Állami finanszírozás', tuition: 'Tandíj', found: 'Alapítványi hozam', donors: 'Magántámogatók', concerts: 'Koncertbevétel', grants: 'Pályázatok', other: 'Egyéb bevétel', pay: 'Oktatói bérek', admin: 'Igazgatás, üzemeltetés', schol: 'Ösztöndíjak', instr: 'Hangszerek', maint: 'Karbantartás', digital: 'Digitális fejlesztés', library: 'Könyvtár, kottatár', prod: 'Koncertélet', intl: 'Nemzetközi programok', invest: 'Beruházások', interest: 'Kamat' };
export const ALLOC: (keyof Budget)[] = ['instr', 'maint', 'digital', 'library', 'prod', 'intl'];
/** Mennyi kell az egyes sorokra a működési alap arányában ahhoz, hogy az állapot szinten maradjon (hangszerek, karbantartás, digitális, könyvtár, koncertélet, nemzetközi). */
export const NEED = [0.045, 0.07, 0.02, 0.02, 0.035, 0.02];
const DISC = 0.2, DISC_AUST = 0.12, YIELD = 0.04;
export const emptyBudget = (): Budget => ({ state: 0, tuition: 0, found: 0, donors: 0, concerts: 0, grants: 0, other: 0, pay: 0, admin: 0, schol: 0, instr: 0, maint: 0, digital: 0, library: 0, prod: 0, intl: 0, invest: 0, interest: 0 });
export const incomeOf = (b: Budget): number => INCOME.reduce((a, k) => a + b[k], 0);
export const expenseOf = (b: Budget): number => EXPENSE.reduce((a, k) => a + b[k], 0);

/** Éves oktatói bérköltség. */
export function payroll(m: MWorld, i: Inst): number {
  let s = 0; for (const t of teachersOf(m, i)) s += RANK_PAY[t.t!.rank] * (t.t!.office === 'rector' ? 1.5 : t.t!.office ? 1.2 : 1) * (t.t!.guest ? 0.3 : 1);
  return s * i.wage * i.pol.pay * (i.fin.austerity ? 0.96 : 1) * i.wt;
}
/** Igazgatás és üzemeltetés éves költsége: a létszámmal arányos, a szolgáltatási szinttel nő. */
export const adminCost = (i: Inst): number => 0.085 * i.wage * Math.max(headcount(i), 40) * (0.7 + 0.5 * (i.adminQ.study + i.adminQ.fin) / 1.2);
/** A működési alap: bér és igazgatás. A többi sor ehhez mérten számolódik. */
export const opBase = (m: MWorld, i: Inst): number => payroll(m, i) + adminCost(i);
const hallCond = (i: Inst): number => (i.infra.halls.length ? i.infra.halls.reduce((a, h) => a + h.cond, 0) / i.infra.halls.length : 0.3);
/** Az érdeklődés egyezése a világ trendjével: az intézmény oktatóinak átlagos repertoárja mennyire esik egybe a közönség ízlésével. */
export function trendMatch(m: MWorld, i: Inst): number {
  const T = teachersOf(m, i); if (!T.length) return 0.5; const mean = new Array(m.trend.length).fill(0); for (const t of T) for (let k = 0; k < mean.length; k++) mean[k] += t.taste[k] / T.length;
  let d = 0; for (let k = 0; k < mean.length; k++) d += Math.abs(mean[k] - m.trend[k]); return clamp(1 - d, 0, 1);
}
/** A koncertélet éves terve: események száma, átlagos közönség, jegybevétel. A szabad keret koncertsora és a termek állapota határozza meg. */
export function concertPlan(m: MWorld, i: Inst, base = opBase(m, i)): { n: number; att: number; income: number; level: number } {
  const E = econOf(i.iso), ctx = m.ctx[i.iso], level = clamp(prodLevel(i, base), 0.3, 1.6), seats = i.infra.halls.length ? i.infra.halls.reduce((a, h) => a + h.seats * (0.4 + 0.6 * h.cond), 0) / i.infra.halls.length : 60;
  const n = Math.round((20 + 0.25 * headcount(i)) * level), demand = (80 + 900 * i.prestige * i.prestige * (0.6 + 0.8 * trendMatch(m, i))) * (0.7 + 0.3 * (ctx?.cultB ?? 1)) * (0.75 + 0.25 * (ctx?.freedom ?? 0.6) / 0.6) * (1 + 1.2 * (i.pol.rep?.film ?? 0) + (i.pol.rep?.pop ?? 0) + 0.03 * (i.pol.rep?.cross ?? 0)), att = Math.round(Math.min(seats * 0.92, demand));
  return { n, att, income: n * att * E.ticket * 0.35, level };
}
/** A szabad keret éves összege és a sorok aránya a szükséglethez (1 = szinten tartja az állapotot). */
export const discretionary = (i: Inst, base: number): number => base * (i.fin.austerity ? DISC_AUST : DISC);
export const spendRatio = (i: Inst, base: number, k: number): number => (i.pol.alloc[k] * discretionary(i, base)) / Math.max(1e-9, NEED[k] * base);
const prodLevel = (i: Inst, base: number): number => spendRatio(i, base, 4);
/** Magántámogatások éves szintje: az ország adományozási kultúrája, a presztízs, a végzettek sikere és a konjunktúra szerint. */
function donorsYear(m: MWorld, i: Inst, base: number): number {
  const E = econOf(i.iso), ctx = m.ctx[i.iso], alum = clamp((i.acc.alumW ?? 0) / Math.max(4, i.students.length * 0.25), 0, 1.5);
  return 0.05 * base * E.donors * (0.4 + i.prestige) * (0.6 + 0.5 * alum) * clamp(1 + 4 * ((ctx?.growth ?? 0.02) - 0.02), 0.5, 1.5) * (i.priv ? 1.4 : 1);
}
const feePayers = (m: MWorld, i: Inst): number => studentsOf(m, i).filter((s) => s.s!.fee).length * i.ws;
const stateIndex = (m: MWorld, i: Inst): number => { const c = m.ctx[i.iso]; return 0.85 * (c?.eduB ?? 1) + 0.15 * (c?.cultB ?? 1); };
/** A folyó (beruházás nélküli) éves bevétel és kiadás a pillanatnyi állapotból: a tervezéshez és a felülethez. */
export function forecast(m: MWorld, i: Inst): { inc: Budget; base: number; total: [number, number] } {
  const b = emptyBudget(), base = opBase(m, i), cp = concertPlan(m, i, base), D = discretionary(i, base);
  b.state = i.norm * headcount(i) * stateIndex(m, i); b.tuition = i.pol.tuition * feePayers(m, i); b.found = i.fin.endow * endowYield(m, i); b.donors = donorsYear(m, i, base); b.concerts = cp.income; b.other = 0.03 * base * (0.6 + 0.6 * hallCond(i));
  b.grants = grantsYear(m, i, base);
  b.pay = payroll(m, i); b.admin = adminCost(i); b.schol = i.pol.schol * base; ALLOC.forEach((k, j) => { b[k] = i.pol.alloc[j] * D; }); b.interest = i.fin.debt * 0.06;
  return { inc: b, base, total: [incomeOf(b), expenseOf(b)] };
}
const endowYield = (m: MWorld, i: Inst): number => clamp(YIELD + 0.5 * ((m.ctx[i.iso]?.growth ?? 0.02) - 0.02) - 0.3 * Math.max(0, (m.ctx[i.iso]?.infl ?? 0.03) - 0.05), 0, 0.08);
/** Nemzetközi és hazai pályázati bevétel: a nemzetközi programok szintje, a partnerségek és az oktatók pályázati eredményei szerint. */
function grantsYear(m: MWorld, i: Inst, base: number): number {
  const c = m.ctx[i.iso], part = i.partners.reduce((a, p) => a + p.v, 0);
  return base * (0.006 + 0.012 * Math.min(1.5, spendRatio(i, base, 5)) * (0.5 + (c?.open ?? 0.6)) + 0.004 * Math.min(6, part)) * (0.6 + 0.6 * i.adminQ.fin / 0.6);
}
/**
 * Kezdeti kalibrálás: az állami normatíva és az alapítványi vagyon akkora, hogy az intézmény a kezdőnapon egyensúlyban legyen.
 * Ahol a tandíj egymaga több, mint a kiadás (magánintézmények), a többlet ösztöndíjként visszajut a hallgatókhoz.
 */
export function calibrate(m: MWorld, i: Inst): void {
  const E = econOf(i.iso); i.norm = 0; i.fin.endow = 0; i.fin.debt = 0;
  let f = forecast(m, i), gap = f.total[1] - f.total[0];
  if (gap < 0) { i.pol.schol = Math.round((i.pol.schol + -gap / f.base) * 1000) / 1000; f = forecast(m, i); gap = Math.max(0, f.total[1] - f.total[0]); }
  const st = i.priv ? Math.min(E.state, 0.05) : E.state, hc = Math.max(1, headcount(i)) * stateIndex(m, i);
  i.norm = (st * gap) / hc; i.fin.endow = Math.round((((1 - st) * gap) / YIELD) * 1000) / 1000;
  // az alapítványi hozam a pillanatnyi konjunktúrától függ: a maradék rést a normatíva (magánintézménynél a vagyon) zárja
  f = forecast(m, i); const rest = f.total[1] - f.total[0]; if (st > 0.2) i.norm += rest / hc; else i.fin.endow = Math.max(0, i.fin.endow + rest / Math.max(0.01, endowYield(m, i)));
  i.norm = Math.max(0, i.norm); i.fin.cash = Math.round(f.total[1] * 0.12 * 1000) / 1000; i.fin.cur = emptyBudget(); i.fin.last = null; i.fin.hist = [];
}
/** Egy hónap pénzforgalma és az infrastruktúra állapotának változása. */
export function financeMonth(m: MWorld, i: Inst): void {
  const f = forecast(m, i), b = i.fin.cur, c = m.ctx[i.iso], r = rngOf(m, 'fin:' + i.id), mth = ymd(m.day).m, teach = mth >= 9 || mth <= 6;
  let inc = 0, exp = 0;
  for (const k of INCOME) { let v = f.inc[k] / 12; if (k === 'concerts') v = teach ? f.inc[k] / 10 : 0; if (k === 'donors') v *= clamp(1 + r.n(0, 0.25), 0.3, 2); b[k] += v; inc += v; }
  for (const k of EXPENSE) { if (k === 'invest') continue; const v = f.inc[k] / 12; b[k] += v; exp += v; }
  // beruházások: a saját rész a kiadás, a külső forrás pályázati bevételként is megjelenik
  for (const p of i.infra.projects) { if (p.left <= 0) continue; const part = p.cost / p.months; b.invest += part; exp += part; b.grants += part * p.grant; inc += part * p.grant; p.paid += part; p.left--; if (p.left <= 0) finishProject(m, i, p); }
  i.infra.projects = i.infra.projects.filter((p) => p.left > 0);
  i.fin.cash += inc - exp; const infl = (c?.infl ?? 0.03) / 12; if (i.fin.cash > 0) i.fin.cash *= 1 - Math.max(0, infl - 0.0025); if (i.fin.debt > 0) i.fin.debt *= 1 - Math.max(0, infl - 0.0025) * 0.5;
  if (i.fin.cash < 0) { i.fin.debt += -i.fin.cash; i.fin.cash = 0; } else if (i.fin.debt > 0 && i.fin.cash > f.total[1] * 0.06) { const pay = Math.min(i.fin.debt, i.fin.cash - f.total[1] * 0.06); i.fin.debt -= pay; i.fin.cash -= pay; }
  // állapot: a ráfordítás aránya felé mozdul; az elhanyagolt eszközpark romlik
  const X = i.infra, s = (k: number): number => spendRatio(i, f.base, k), tg = (x: number): number => clamp(0.2 + 0.55 * x, 0.05, 0.97), mv = (q: number, t: number, n: number): number => Math.round((q + (t - q) / n) * 10000) / 10000;
  X.instr = mv(X.instr, tg(s(0)), 40); X.instrN = mv(X.instrN, clamp(0.6 + 0.45 * s(0), 0.5, 1.15), 60);
  X.build = mv(X.build, tg(s(1)), 90); X.roomCond = mv(X.roomCond, tg(s(1)), 70); for (const h of X.halls) h.cond = mv(h.cond, tg(s(1)), 90);
  X.digital = yearOf(m) < 1985 ? 0 : mv(X.digital, clamp(0.12 + 0.5 * s(2), 0, 0.97) * clamp((yearOf(m) - 1980) / 30, 0.1, 1), 30); X.lib = mv(X.lib, clamp(0.25 + 0.5 * s(3), 0.1, 0.97), 90);
  // igazgatási egységek: a vezetők képességei, a digitális eszközök és a megszorítás szerint
  const vice = m.people[i.vices.edu ?? ''], rec = m.people[i.rector ?? ''], load = clamp(headcount(i) / Math.max(1, i.pol.adm.seats * 3.4), 0.7, 1.4);
  i.adminQ.study = mv(i.adminQ.study, clamp(0.36 + 0.3 * (vice ? 0.5 * vice.sk[6] + 0.5 * vice.sk[7] : 0.4) + 0.18 * X.digital - (i.fin.austerity ? 0.1 : 0) - 0.2 * (load - 1), 0.1, 0.95), 18);
  i.adminQ.fin = mv(i.adminQ.fin, clamp(0.38 + 0.4 * (rec ? rec.sk[7] : 0.4) + 0.1 * X.digital - (i.fin.debt > f.total[1] * 0.2 ? 0.1 : 0), 0.1, 0.95), 18);
}
export const PROJECTS: Record<Project['kind'], { name: string; cost: number; months: number; hint: string }> = {
  instr: { name: 'Hangszerbeszerzés', cost: 0.09, months: 4, hint: 'Új hangszerek: javul a hangszerpark minősége és mennyisége.' },
  library: { name: 'Könyvtár- és kottatárfejlesztés', cost: 0.05, months: 8, hint: 'Új kották, kritikai kiadások, olvasótermi helyek.' },
  digital: { name: 'Digitális beruházás', cost: 0.08, months: 10, hint: 'Stúdió, felvételi és távoktatási eszközök, digitális kottatár.' },
  rooms: { name: 'Gyakorlótermek bővítése', cost: 0.15, months: 12, hint: 'Ötödével több gyakorlóterem, felújított állapotban.' },
  hall: { name: 'Hangversenyterem felújítása', cost: 0.25, months: 18, hint: 'A legrosszabb állapotú terem teljes felújítása.' },
  building: { name: 'Épületfelújítás', cost: 0.6, months: 30, hint: 'Az épület és a gyakorlótermek teljes felújítása.' },
  newhall: { name: 'Új hangversenyterem', cost: 1, months: 36, hint: 'Új, közepes méretű terem építése.' },
};
/** Beruházás indítása. A külső forrás aránya a kulturális költségvetéstől, a nyitottságtól és a gazdasági vezetés színvonalától függ. */
export function startProject(m: MWorld, i: Inst, kind: Project['kind'], silent = false): Project | null {
  if (i.infra.projects.some((p) => p.kind === kind)) return null; const D = PROJECTS[kind], c = m.ctx[i.iso], base = opBase(m, i), r = rngOf(m, 'fin:' + i.id);
  const grant = Math.round(clamp(0.1 + 0.3 * ((c?.cultB ?? 1) - 0.7) + 0.2 * (c?.open ?? 0.6) * (kind === 'digital' || kind === 'library' ? 1 : 0.5) + 0.25 * (i.adminQ.fin - 0.5) + (kind === 'newhall' || kind === 'hall' ? 0.15 * econOf(i.iso).donors : 0) + r.n(0, 0.05), 0, 0.7) * 100) / 100;
  const p: Project = { id: uid(m, 'j'), kind, name: D.name, cost: Math.round(D.cost * base * 1000) / 1000, paid: 0, start: m.day, months: D.months, left: D.months, grant };
  i.infra.projects.push(p); acc(i, 'projects');
  if (!silent) chron(m, 'infra', `${i.short}: ${D.name.toLowerCase()} indul (${D.months} hónap${grant >= 0.2 ? `, a költség ${Math.round(grant * 100)}%-a külső forrás` : ''}).`, { inst: i.id, w: i.id === m.focus ? 0.5 : 0.3 });
  return p;
}
function finishProject(m: MWorld, i: Inst, p: Project): void {
  const X = i.infra;
  if (p.kind === 'instr') { X.instr = Math.min(0.97, X.instr + 0.2); X.instrN = Math.max(X.instrN, 1.05); }
  else if (p.kind === 'library') X.lib = Math.min(0.97, X.lib + 0.15);
  else if (p.kind === 'digital') X.digital = Math.min(0.97, X.digital + 0.25);
  else if (p.kind === 'rooms') { X.rooms = Math.round(X.rooms * 1.2) + 1; X.roomCond = Math.min(0.95, X.roomCond + 0.15); }
  else if (p.kind === 'hall') { const h = [...X.halls].sort((a, b) => a.cond - b.cond)[0]; if (h) h.cond = 0.95; }
  else if (p.kind === 'building') { X.build = 0.95; X.roomCond = Math.max(X.roomCond, 0.9); }
  else if (p.kind === 'newhall') X.halls.push({ name: X.halls.length ? `Új terem (${yearOf(m)})` : 'Hangversenyterem', seats: 400, cond: 0.97 });
  chron(m, 'infra', `${i.short}: elkészült – ${p.name.toLowerCase()}.`, { inst: i.id, w: i.id === m.focus ? 0.5 : 0.3 });
}
/** Melyik beruházásra van a legnagyobb szükség (a legrosszabb állapotú elem), és mennyire. */
export function projectNeed(m: MWorld, i: Inst): { kind: Project['kind']; need: number }[] {
  const X = i.infra, hc = headcount(i), worst = X.halls.length ? Math.min(...X.halls.map((h) => h.cond)) : 1, seats = X.halls.reduce((a, h) => a + h.seats, 0);
  const l: { kind: Project['kind']; need: number }[] = [
    { kind: 'instr', need: 0.72 - X.instr + Math.max(0, 0.95 - X.instrN) }, { kind: 'library', need: 0.6 - X.lib }, { kind: 'digital', need: yearOf(m) < 1990 ? -1 : 0.55 - X.digital },
    { kind: 'rooms', need: clamp(hc / 7.5 / Math.max(1, X.rooms) - 1, -1, 1) + 0.5 * (0.6 - X.roomCond) }, { kind: 'hall', need: 0.6 - worst }, { kind: 'building', need: 0.48 - X.build }, { kind: 'newhall', need: seats < hc * 0.5 && i.prestige > 0.7 ? 0.15 : -1 },
  ];
  return l.filter((x) => !X.projects.some((p) => p.kind === x.kind)).sort((a, b) => b.need - a.need);
}
/**
 * Költségvetési évzárás (augusztus 31.): az év lezárása, megszorítás vagy annak feloldása, állami konszolidáció; a rektor (ha nem a
 * játékos, vagy a játékos a gépre bízta) hozzáigazítja a béreket, a tandíjat és az ösztöndíjat, és többletből beruházást indít.
 */
export function closeBudget(m: MWorld, i: Inst, auto: boolean): void {
  const b = i.fin.cur, y = yearOf(m), inc = incomeOf(b), exp = expenseOf(b), bal = inc - exp, F = i.fin; F.last = b; F.cur = emptyBudget();
  const r1 = (x: number): number => Math.round(x * 1000) / 1000; F.hist.push([y, r1(inc), r1(exp), r1(bal), r1(F.cash - F.debt)]); if (F.hist.length > 80) F.hist.shift();
  const ratio = bal / Math.max(1e-9, exp), prev = F.hist.length > 1 ? F.hist[F.hist.length - 2][3] / Math.max(1e-9, F.hist[F.hist.length - 2][2]) : 0, debtR = F.debt / Math.max(1e-9, exp), focus = i.id === m.focus;
  if (!F.austerity && (debtR > 0.15 || (ratio < -0.03 && prev < -0.03))) { F.austerity = y; chron(m, 'fin', `${i.short} megszorításokat vezet be: felvételi stop az oktatói karban, a szabad keret csökkentése.`, { inst: i.id, w: focus ? 0.6 : 0.4 }); }
  else if (F.austerity && debtR < 0.04 && ratio > 0.005 && y - F.austerity >= 1) { delete F.austerity; chron(m, 'fin', `${i.short} feloldja a megszorításokat: a költségvetés egyensúlyba került.`, { inst: i.id, w: focus ? 0.5 : 0.3 }); }
  // állami konszolidáció: az adósság nagy részét átvállalja a fenntartó, cserébe szorosabb a felügyelet
  if (debtR > 0.6 && !i.priv) { F.debt *= 0.3; i.tsat = Math.max(0.05, i.tsat - 0.05); acc(i, 'bailout'); chron(m, 'fin', `Az állam konszolidálja ${i.short} adósságát; a fenntartó a gazdálkodás élére biztost nevez ki.`, { inst: i.id, w: 0.7 }); i.adminQ.fin = Math.max(i.adminQ.fin, 0.6); }
  // tartalékképzés: az éves kiadás 35%-a feletti készpénz az alapítványi vagyont gyarapítja
  if (F.debt <= 0 && F.cash > exp * 0.35) { const x = F.cash - exp * 0.35; F.cash -= x; F.endow = r1(F.endow + x); }
  if (!auto) return;
  const P = i.pol, E = econOf(i.iso), rich = F.cash > exp * 0.1 && F.debt <= 0;
  if (ratio < -0.015 || debtR > 0.1) {
    if (P.schol > 0.03 && ratio < -0.04) P.schol = r1(P.schol * 0.92);
    if (P.pay > 0.86 && (ratio < -0.05 || debtR > 0.2)) P.pay = r1(P.pay - 0.02);
    if (P.adm.fee > 0.05 && P.tuition < E.fee * 2.2) P.tuition = r1(P.tuition * 1.05);
  } else if (ratio > 0.025 && rich) {
    if (P.pay < 1.3 && (i.tsat < 0.6 || ratio > 0.05)) P.pay = r1(P.pay + 0.02); if (P.schol < 0.3 && (i.ssat < 0.6 || ratio > 0.05)) P.schol = r1(P.schol * 1.06 + 0.002);
  }
  // tartós többlet: az állami fenntartó a következő évi támogatásból visszavesz (a fel nem használt pénz nem marad az intézménynél)
  if (!i.priv && ratio > 0.06 && prev > 0.06) { i.norm = Math.round(i.norm * 0.975 * 1e6) / 1e6; if (focus) chron(m, 'fin', `${i.short} második éve zárt jelentős többlettel: a fenntartó a jövő évi normatívát 2,5%-kal csökkenti.`, { inst: i.id, w: 0.4 }); }
  // a szabad keret felosztása a legnagyobb hiány felé mozdul
  const X = i.infra, gap = [0.72 - X.instr, 0.7 - (X.build + X.roomCond) / 2, yearOf(m) < 1988 ? -0.3 : 0.55 - X.digital, 0.6 - X.lib, 0.05 * (i.pos[6] - 0.5), 0.1 * (i.pos[6] - 0.5)];
  const al = P.alloc.map((x, k) => Math.max(0.03, x + 0.05 * gap[k])), s = al.reduce((a, c) => a + c, 0); P.alloc = al.map((x) => Math.round((x / s) * 1000) / 1000);
  if (rich && F.cash > exp * 0.1 && !F.austerity && i.infra.projects.length < 3) { const n = projectNeed(m, i)[0]; if (n && n.need > 0.04 && PROJECTS[n.kind].cost * opBase(m, i) * 0.6 / PROJECTS[n.kind].months * 12 < F.cash) startProject(m, i, n.kind); }
}
