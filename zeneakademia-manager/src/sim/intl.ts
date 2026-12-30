/**
 * A nemzetközi zenei felsőoktatás: presztízs és rangsor, partnerségek, részképzés, hallgatói mobilitás, és az intézmények
 * összesített visszahatása az országukra (kulturális élet, oktatási színvonal, nemzetközi presztízs).
 * A rangsor a szimuláció saját mutatóiból számolt modellrangsor, nem valós felsőoktatási rangsor.
 */
import { overShare } from './adims.ts';
import { clamp } from '../engine/index.ts';
import { PD, PROG_YEARS, SK, TR } from './dims.ts';
import { acc, addStat, chron, fit, headcount, inst, leaveInst, liveInsts, note, prefOf, rngOf, studentsOf, teachersOf, yearOf } from './core.ts';
import { econOf, relation } from './context.ts';
import { audition, drift, facilities, type Grad } from './edu.ts';
import { concertPlan, spendRatio, opBase } from './finance.ts';
import { deptForMajor } from './inst.ts';
import { propose } from './gov.ts';
import type { Inst, MWorld, P } from './types.ts';

const r3 = (x: number): number => Math.round(x * 1000) / 1000, sq = (x: number): number => x * x;
/** Mennyire vonzó egy intézmény egy továbbtanulni készülő hallgatónak. */
export function studentAppeal(m: MWorld, o: Inst, p: P): number {
  const c = m.ctx[o.iso], E = econOf(o.iso), abroad = p.home !== o.iso;
  return 0.62 * o.prestige + 0.22 * fit(prefOf(p), o.pos) + (abroad ? 0.0012 * relation(m, p.home, o.iso) + 0.1 * (c?.open ?? 0.6) * Math.min(1, o.pol.adm.intl * 3) - 0.1 : 0.14) - 0.06 * clamp((o.pol.tuition / (E.fee + 1e-9)) * (abroad ? 1 : o.pol.adm.fee), 0, 2) + 0.05 * (o.ssat - 0.5);
}
/**
 * Hallgatói mobilitás a diploma után: a végzettek egy része másik intézményben tanul tovább (mesterképzés vagy doktori képzés).
 * Aki átmegy, az az új intézmény hallgatója lesz; a visszatérési érték a pályára lépők sora.
 */
export function mobility(m: MWorld, grads: Grad[]): Grad[] {
  const r = rngOf(m, 'mob'), L = liveInsts(m), out: Grad[] = [], y = yearOf(m);
  for (const g of grads) {
    const p = g.p, st = p.s!; if (g.deg === 'DLA' || p.you || (g.deg === 'MA' && y < 1990)) { out.push(g); continue; }
    const want = g.deg === 'BA' ? 0.1 + 0.3 * (p.q ? 0.5 : p.tr[TR.amb]) + 0.25 * (g.score - 0.6) : 0.02 + 0.08 * (p.q ? 0.5 : p.tr[TR.amb]) + 0.2 * Math.max(0, 0.5 * (p.sk[SK.ai] + p.sk[SK.theory]) - 0.6);
    if (!r.bool(clamp(want, 0, 0.6))) { out.push(g); continue; }
    const here = studentAppeal(m, g.inst, p), C = L.filter((o) => o.id !== g.inst.id && relation(m, p.home, o.iso) > -40 && audition(o, p) + 0.04 >= o.pol.adm.thr && headcount(o) < o.pol.adm.seats * 3.6);
    const o = r.weighted(C, (o) => sq(Math.max(0, studentAppeal(m, o, p) - here + 0.12))); if (!o) { out.push(g); continue; }
    leaveInst(m, p); p.inst = o.id; p.dept = deptForMajor(o, p.major).id; st.prog = g.deg === 'BA' ? 'MA' : 'DLA'; st.year = 1; st.credits = 0; st.rep = 0; st.teacher = null; st.since = m.day; st.fee = p.home !== o.iso ? r.bool(Math.min(0.95, 0.4 + o.pol.adm.fee)) : r.bool(o.pol.adm.fee * 0.8); st.schol = st.fee ? 0 : 0.4; delete st.exch;
    o.students.push(p.id); acc(o, 'mobIn'); acc(g.inst, 'mobOut'); addStat(m, 'mobility'); note(m, p, `Tanulmányait ${o.short} hallgatójaként folytatja (${o.city}).`);
  }
  return out;
}
/** Részképzés: tanévkezdéskor a szabályzatban megengedett arányban mennek hallgatók a partnerintézményekbe egy félévre. */
export function exchangeStart(m: MWorld): void {
  for (const i of liveInsts(m)) {
    const P = i.partners.filter((p) => { const o = inst(m, p.with); return o && !o.closed && relation(m, i.iso, o.iso) > -20; }); if (!P.length || i.pol.exch <= 0) continue;
    const r = rngOf(m, 'intl:' + i.id), S = studentsOf(m, i).filter((s) => !s.you && !s.s!.exch && (s.s!.prog !== 'BA' || s.s!.year >= 2) && s.s!.year < PROG_YEARS[s.s!.prog] + 1), n = Math.min(S.length, Math.round(i.pol.exch * i.students.length * Math.min(1, 0.4 + P.reduce((a, p) => a + p.v, 0) / 2)));
    for (let k = 0; k < n; k++) { const s = r.weighted(S, (s) => (s.s!.exch ? 0 : 0.2 + (s.q ? 0.5 : 0.5 * s.tr[TR.amb] + 0.5 * s.tr[TR.innov]))); if (!s) break; const p = r.weighted(P, (p) => 0.1 + p.v)!, o = inst(m, p.with)!; s.s!.exch = { at: o.id, until: m.day + 150 }; acc(i, 'exchOut'); acc(o, 'exchIn'); addStat(m, 'exchanges'); p.v = Math.min(1, p.v + 0.01); }
  }
}
/** Havi lépés: hazatérők a részképzésről, a partnerségek mélységének alakulása. */
export function intlMonth(m: MWorld): void {
  for (const i of liveInsts(m)) {
    for (const s of studentsOf(m, i)) { const x = s.s!.exch; if (!x || x.until > m.day) continue; const o = inst(m, x.at); delete s.s!.exch;
      s.sk[SK.ai] = clamp(s.sk[SK.ai] + 0.02, 0, 0.985); s.sk[SK.net] = clamp(s.sk[SK.net] + 0.03, 0, 0.97); s.sk[SK.ens] = clamp(s.sk[SK.ens] + 0.012, 0, 0.985); s.sat = clamp(s.sat + 0.05, 0, 0.97);
      if (o) { const T = teachersOf(m, o); if (T.length) { const mean = new Array(s.taste.length).fill(0); for (const t of T) for (let k = 0; k < mean.length; k++) mean[k] += t.taste[k] / T.length; drift(s, mean, 0.15); } note(m, s, `Egy félévet ${o.short} vendéghallgatójaként töltött (${o.city}).`); } }
    if (!i.partners.length) continue; const base = opBase(m, i), sp = Math.min(1.5, spendRatio(i, base, 5));
    for (const p of i.partners) { const o = inst(m, p.with), rel = o ? relation(m, i.iso, o.iso) : -100, t = rel < -20 ? 0 : clamp(0.15 + 0.4 * sp + 0.003 * rel + 0.2 * i.pos[PD.intl], 0, 1); p.v = r3(p.v + (t - p.v) / 24); }
    const dead = i.partners.filter((p) => p.v < 0.08 || !inst(m, p.with) || inst(m, p.with)!.closed);
    for (const p of dead) { const o = inst(m, p.with); if (o) { o.partners = o.partners.filter((x) => !(x.with === i.id && x.kind === p.kind)); chron(m, 'intl', `Megszűnt ${i.short} és ${o.short} ${p.kind === 'joint' ? 'közös képzése' : 'csereprogramja'}${relation(m, i.iso, o.iso) < -20 ? ' a két ország megromlott viszonya miatt' : ': az együttműködés kiüresedett'}.`, { inst: i.id, w: i.id === m.focus || o.id === m.focus ? 0.45 : 0.25 }); } }
    if (dead.length) i.partners = i.partners.filter((p) => !dead.includes(p));
  }
}
/** Éves lépés: új partnerség kezdeményezése (a nemzetközi rektorhelyettes vagy a rektor javaslata). */
export function aiPartners(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'intl:' + i.id), by = m.people[i.vices.intl ?? ''] ?? m.people[i.rector ?? '']; if (!by || (by.you && m.player && !m.player.auto)) return;
  if (i.partners.length >= 2 + Math.round(5 * i.pos[PD.intl]) || !r.bool(0.2 + 0.4 * i.pos[PD.intl])) return;
  const C = liveInsts(m).filter((o) => o.id !== i.id && !i.partners.some((p) => p.with === o.id) && relation(m, i.iso, o.iso) > 0 && (m.ctx[i.iso]?.open ?? 0.6) > 0.25);
  const o = r.weighted(C, (o) => sq(Math.max(0.01, 0.5 * (1 - Math.abs(o.prestige - i.prestige) * 2) + 0.3 * fit(i.pos, o.pos) + 0.003 * relation(m, i.iso, o.iso) + (o.iso !== i.iso ? 0.1 : 0)))); if (!o) return;
  propose(m, i, 'partner', { with: o.id, kind: r.bool(0.22) ? 'joint' : 'exchange' }, by);
}
/** Az intézmény teljesítménymutatója (0…1) és összetevői: ebből mozdul a presztízs. */
export function instScore(m: MWorld, i: Inst): { score: number; parts: Record<string, number> } {
  const T = teachersOf(m, i), top = [...T].sort((a, b) => b.fame - a.fame).slice(0, Math.max(3, Math.round(T.length * 0.2))), fame = top.length ? top.reduce((a, t) => a + t.fame, 0) / top.length : 0, S = studentsOf(m, i);
  // a versenyeredményt a létszám gyökéhez mérjük: a nagy intézmény több indulót küld, de ettől még nem jobb
  const L = liveInsts(m), rate = (o: Inst): number => (o.acc.compEma ?? 1.5) / Math.sqrt(Math.max(60, headcount(o)) / 1000), compAvg = Math.max(0.3, L.reduce((a, o) => a + rate(o), 0) / Math.max(1, L.length));
  const parts = {
    grad: clamp((i.quality - 0.5) / 0.3, 0, 1), alum: clamp(((i.acc.alumQ ?? 0.45) - 0.25) / 0.4, 0, 1), fame: clamp(fame / 0.55, 0, 1), comp: clamp(rate(i) / (2 * compAvg), 0, 1),
    select: clamp(((i.adm && i.adm.in ? i.adm.app / i.adm.in : 1.15 + 6.5 * i.prestige * i.prestige) - 1) / 9, 0, 1), fac: clamp(0.7 * facilities(i).all + 0.3 * i.infra.lib, 0, 1),
    intl: clamp(0.5 * Math.min(1, i.partners.reduce((a, p) => a + p.v * (p.kind === 'joint' ? 1.5 : 1), 0) / 7) + 0.5 * Math.min(1, (S.filter((s) => s.home !== i.iso).length / Math.max(1, S.length)) * 1.6), 0, 1), sat: clamp(i.ssat, 0, 1),
  };
  const score = 0.24 * parts.grad + 0.2 * parts.alum + 0.18 * parts.fame + 0.1 * parts.comp + 0.1 * parts.select + 0.08 * parts.fac + 0.06 * parts.intl + 0.04 * parts.sat;
  return { score, parts };
}
/** A mezőny középső intézményének presztízse és a teljesítménykülönbség súlya. */
const PREST_MID = 0.78, PREST_GAIN = 0.8;
/** Éves rangsor (november): a presztízs lassan a teljesítmény felé mozdul; a hírnévnek tehetetlensége van. */
export function rankings(m: MWorld): void {
  const L = liveInsts(m), old = new Map(m.rank.map(([id], k) => [id, k + 1]));
  for (const i of L) { i.acc.compEma = r3(0.7 * (i.acc.compEma ?? 1.5) + 0.3 * (i.acc.compPts ?? 0)); i.acc.compPts = 0; }
  // A presztízs viszonylagos: a teljesítménymutatót a mezőny középértékéhez mérjük, így a hírnév nem „inflálódik”, ha mindenki egyszerre javul.
  const sc = new Map(L.map((i) => [i.id, instScore(m, i).score])), old10 = L.filter((i) => yearOf(m) - i.founded >= 15), ref = (old10.length ? old10 : L).map((i) => sc.get(i.id)!).sort((a, b) => a - b), med = ref.length % 2 ? ref[ref.length >> 1] : (ref[ref.length / 2 - 1] + ref[ref.length / 2]) / 2;
  for (const i of L) { const young = yearOf(m) - i.founded < 15 ? 0.05 : 0; i.prestige = r3(clamp(i.prestige + (clamp(PREST_MID + PREST_GAIN * (sc.get(i.id)! - med) - young - 0.6 * overShare(yearOf(m), i.pol.rep ?? { pop: 0, film: 0 }), 0.1, 0.98) - i.prestige) / 9, 0.08, 0.98)); }
  m.rank = L.map((i): [string, number] => [i.id, i.prestige]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  m.rank.forEach(([id], k) => { const i = m.insts[id]; (i.ser.rank ??= []).push(k + 1); });
  const f = m.insts[m.focus], now = m.rank.findIndex((x) => x[0] === m.focus) + 1, was = old.get(m.focus);
  if (f && now && was && Math.abs(now - was) >= 2) chron(m, 'intl', `${f.short} a modellrangsorban a(z) ${was}. helyről a(z) ${now}. helyre ${now < was ? 'lépett előre' : 'csúszott vissza'} (${m.rank.length} intézmény közül).`, { inst: f.id, w: 0.5 });
  const lead = m.rank[0]; if (lead && old.size && [...old.entries()].find(([, k]) => k === 1)?.[0] !== lead[0]) chron(m, 'intl', `Új éllovas a zenei felsőoktatás modellrangsorában: ${m.insts[lead[0]].name}.`, { inst: lead[0], w: 0.5 });
  (m.ser.prestige ??= []).push(r3(L.reduce((a, i) => a + i.prestige, 0) / Math.max(1, L.length)));
}
/** Az intézmények összesített visszahatása az országukra: kulturális élet, oktatási színvonal, nemzetközi presztízs (0…1). Ez az integrációs felület másik oldala. */
export function feedbackYear(m: MWorld): void {
  const y = yearOf(m), by: Record<string, Inst[]> = {}; for (const i of liveInsts(m)) (by[i.iso] ??= []).push(i);
  for (const [iso, L] of Object.entries(by)) {
    const n = L.length, mean = (f: (i: Inst) => number): number => L.reduce((a, i) => a + f(i), 0) / n;
    const culture = clamp(mean((i) => 0.42 * Math.min(1, concertPlan(m, i).level / 1.1) + 0.2 * Math.min(1, ((i.acc.works ?? 0) + 2 * (i.acc.ensConcerts ?? 0) / 10) / Math.max(4, i.students.length * 0.06)) + 0.38 * i.prestige), 0, 1);
    const edu = clamp(mean((i) => 0.55 * clamp((i.quality - 0.45) / 0.35, 0, 1) + 0.25 * i.ssat + 0.2 * clamp((i.acc.alumQ ?? 0.45) / 0.7, 0, 1)), 0, 1);
    const prestige = clamp(0.6 * Math.max(...L.map((i) => i.prestige)) + 0.4 * mean((i) => i.prestige), 0, 1);
    const f = (m.feedback[iso] ??= { culture, edu, prestige, hist: [] }); f.culture = r3(culture); f.edu = r3(edu); f.prestige = r3(prestige); f.hist.push([y, f.culture, f.edu, f.prestige]); if (f.hist.length > 120) f.hist.shift();
  }
}
