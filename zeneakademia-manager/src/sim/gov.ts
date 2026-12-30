/**
 * Intézményi vezetés: szenátus, javaslatok és szavazás, rektorválasztás, dékánok és tanszékvezetők, a tanszéki szerkezet átalakítása.
 *
 * Egy javaslat irányát a pedagógiai térben ugyanaz a képlet adja, amely az intézményi profilt számolja (profile.ts): a szabályok
 * tervezett és mostani állapotából következő hely különbsége. A szavazó aszerint dönt, hogy a változás a saját álláspontja felé
 * viszi-e az intézményt, mibe kerül, kit érint, és ki terjesztette elő. Valós személy a tanszéke vonala szerint szavaz (átlátható
 * szabály, nem jellemrajz), és a szavazata a szimuláció eseménye, nem dokumentált tény.
 */
import { clamp, num as huNum } from '../engine/index.ts';
import { AREA_HU, AREAS, DEPTS, FACS, MAJOR_HU, NPD, PD, PDIM, PDIMS, SK, TR, capFirst, headForm, headOf, plabel, viceTitle, type Major } from './dims.ts';
import { acc, addStat, ageOf, chron, deptOf, dropPerson, fit, headcount, influence, inst, leaveInst, liveDepts, liveInsts, note, posOf, relOf, rngOf, shiftRel, studentsOf, teachersOf, uid, yearOf } from './core.ts';
import { available, mpos } from './methods.ts';
import { methodMix, polPos, teacherMean, updateProfile, voterPos } from './profile.ts';
import { PROJECTS, opBase, projectNeed, startProject } from './finance.ts';
import { deptForMajor, homeOf, lean, pickMajor } from './inst.ts';
import { makeTeacher } from './people.ts';
import { relation } from './context.ts';
import { CROSS_HU, apOf, eraShare, knownCount, wantCross, wantShare, type Topic } from './adims.ts';
import { instView, viewOf } from './prof.ts';
import type { Dept, Election, Inst, MWorld, P, Policy, Project, Proposal } from './types.ts';

type D = Record<string, unknown>;
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
const num = (x: unknown, d = 0): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

// ---------------------------------------------------------------- szenátus
/**
 * A szenátus összetétele: hivatalból a rektor, a rektorhelyettesek, a dékánok és a tanszékvezetők; mellettük választott oktatók
 * (a keret negyede, legalább kettő) és hallgatói küldöttek (a keret ötöde, legalább egy). A keret az oktatói kar méretével nő.
 */
const senateFrame = (m: MWorld, i: Inst): { T: P[]; nEl: number; nStu: number } => { const T = teachersOf(m, i).filter((t) => t.t!.rank < 4 && !t.t!.guest), size = clamp(Math.round(7 + T.length / 9), 7, 31); return { T, nEl: Math.max(2, Math.round(size / 4)), nStu: Math.max(1, Math.round(size / 5)) }; };
/** A hallgatói küldöttek: a vezetői és kapcsolati készségük szerint legalkalmasabb, nem részképzésen lévő hallgatók. */
const delegates = (m: MWorld, i: Inst, n: number, skip: ReadonlySet<string>): P[] => (n <= 0 ? [] : studentsOf(m, i).filter((s) => !s.s!.exch && !skip.has(s.id)).sort((a, b) => (b.sk[SK.lead] + b.sk[SK.net] + (b.you ? 0.2 : 0)) - (a.sk[SK.lead] + a.sk[SK.net] + (a.you ? 0.2 : 0)) || (a.id < b.id ? -1 : 1)).slice(0, n));
/** A végzett vagy távozott hallgatói küldöttek helyére új küldött kerül (a hallgatói önkormányzat évközben is pótolja a helyeit). */
export function refillDelegates(m: MWorld, i: Inst): void { const have = new Set(i.senate), cur = i.senate.filter((id) => m.people[id]?.kind === 'student').length; for (const s of delegates(m, i, senateFrame(m, i).nStu - cur, have)) i.senate.push(s.id); }
export function formSenate(m: MWorld, i: Inst, quiet = false): void {
  const r = rngOf(m, 'gov:' + i.id), { T, nEl, nStu } = senateFrame(m, i), S = new Set<string>();
  for (const t of T) { delete t.t!.senator; if (t.t!.office) S.add(t.id); }
  const pool = T.filter((t) => !S.has(t.id)); let el = 0;
  while (el < nEl && pool.length) { const t = r.weighted(pool, (t) => (0.15 + influence(t)) * (t.t!.rank >= 1 ? 1 : 0.4)); if (!t) break; S.add(t.id); pool.splice(pool.indexOf(t), 1); el++; }
  const st = delegates(m, i, nStu, S);
  for (const s of st) S.add(s.id);
  i.senate = [...S]; for (const id of i.senate) { const p = m.people[id]; if (p?.t) p.t.senator = true; }
  i.senateUntil = m.day + 365 * 3;
  if (!quiet && i.id === m.focus) chron(m, 'elect', `Megalakult ${i.short} új szenátusa: ${i.senate.length} tag, közülük ${st.length} hallgatói küldött.`, { inst: i.id, w: 0.4 });
}
export const senators = (m: MWorld, i: Inst): P[] => i.senate.map((id) => m.people[id]).filter((p) => p && p.inst === i.id && (p.kind === 'teacher' || p.kind === 'student'));

// ---------------------------------------------------------------- javaslatok
/** A szabályzatot módosító javaslatfajták: a változás a szabályzat másolatán is elvégezhető, így az iránya előre kiszámolható. */
function mutate(P: Policy, kind: string, d: D): boolean {
  switch (kind) {
    case 'cur': { const f = num(d.from, -1), t = num(d.to, -1), v = clamp(num(d.v, 0.02), 0.005, 0.08); if (f < 0 || t < 0 || f === t || !AREAS[f] || !AREAS[t]) return false; const min = f === 0 ? 0.18 : 0.01; if (P.cur[f] - v < min || P.cur[t] + v > 0.55) return false; P.cur[f] = r3(P.cur[f] - v); P.cur[t] = r3(P.cur[t] + v); return true; }
    case 'adm': { const a = P.adm; if (d.thr !== undefined) a.thr = r3(clamp(num(d.thr), 0.25, 0.8)); if (d.intl !== undefined) a.intl = r3(clamp(num(d.intl), 0, 0.8)); if (d.fee !== undefined) a.fee = r3(clamp(num(d.fee), 0, 1)); if (d.seats !== undefined) a.seats = Math.round(clamp(num(d.seats), 5, 3000));
      if (Array.isArray(d.w) && d.w.length === 4) { const w = (d.w as unknown[]).map((x) => Math.max(0.02, num(x))), s = w.reduce((x, y) => x + y, 0); a.w = w.map((x) => r3(x / s)); } return true; }
    case 'exam': { const e = P.exam; if (d.strict !== undefined) e.strict = r3(clamp(num(d.strict), 0.05, 0.95)); if (d.jury !== undefined) e.jury = r3(clamp(num(d.jury), 0, 1)); if (Array.isArray(d.dipl) && d.dipl.length === 3) e.dipl = [!!d.dipl[0], !!d.dipl[1], !!d.dipl[2]]; return true; }
    case 'lesson': P.lesson = Math.round(clamp(num(d.v, P.lesson), 30, 120) / 5) * 5; return true;
    case 'mc': P.mc = Math.round(clamp(num(d.v, P.mc), 0, 40)); return true;
    case 'exch': P.exch = r3(clamp(num(d.v, P.exch), 0, 0.4)); return true;
    case 'method': { const id = String(d.id ?? ''); if (!id) return false; const l = Math.round(clamp(num(d.level, 1), 0, 2)); if (l) P.methods[id] = l; else delete P.methods[id]; return true; }
    case 'pay': P.pay = r3(clamp(num(d.v, P.pay), 0.7, 1.6)); return true;
    case 'tuition': P.tuition = r3(Math.max(0, num(d.v, P.tuition))); return true;
    case 'schol': P.schol = r3(clamp(num(d.v, P.schol), 0, 0.6)); return true;
    case 'alloc': { if (!Array.isArray(d.v) || d.v.length !== 6) return false; const a = (d.v as unknown[]).map((x) => Math.max(0.02, num(x))), s = a.reduce((x, y) => x + y, 0); P.alloc = a.map((x) => r3(x / s)); return true; }
    case 'rep': { const R = (P.rep ??= { pop: 0, film: 0, cross: 0 }); if (d.pop !== undefined) R.pop = r3(clamp(num(d.pop), 0, 0.3)); if (d.film !== undefined) R.film = r3(clamp(num(d.film), 0, 0.3)); if (d.cross !== undefined) R.cross = Math.round(clamp(num(d.cross), 0, 2)); return true; }
    case 'term': P.term = Math.round(clamp(num(d.term, P.term), 2, 8)); P.maxTerms = Math.round(clamp(num(d.maxTerms, P.maxTerms), 1, 5)); return true;
    default: return false;
  }
}
const POLICY_KINDS = new Set(['cur', 'adm', 'exam', 'lesson', 'mc', 'exch', 'method', 'pay', 'tuition', 'schol', 'alloc', 'term', 'rep']);
const RECTOR_KINDS = new Set(['pay', 'tuition', 'schol', 'alloc', 'project', 'mc']);
export const levelOf = (kind: string): Proposal['level'] => (kind === 'deptcur' || kind === 'deptmethod' ? 'dept' : RECTOR_KINDS.has(kind) ? 'rector' : 'senate');
const pc = (x: number): string => `${Math.round(x * 100)}%`;
/** A javaslat címe, iránya a pedagógiai térben és éves költsége. Érvénytelen javaslatnál null. */
export function describe(m: MWorld, i: Inst, kind: string, d: D): { title: string; shift: number[]; cost: number } | null {
  const P = i.pol, zero = new Array(NPD).fill(0), base = opBase(m, i); let title = '', shift = zero, cost = 0;
  if (POLICY_KINDS.has(kind)) {
    const P2 = clone(P); if (!mutate(P2, kind, d)) return null; const mix = methodMix(m, i), mean = teacherMean(m, i), a = polPos(P, mix, mean, i.infra.digital), b = polPos(P2, mix, mean, i.infra.digital); shift = b.map((x, k) => r3(x - a[k]));
    switch (kind) {
      case 'cur': title = `Tantervmódosítás: ${AREA_HU[AREAS[num(d.to)]].toLowerCase()} +${Math.round(num(d.v, 0.02) * 100)} százalékpont, a(z) ${AREA_HU[AREAS[num(d.from)]].toLowerCase()} rovására`; break;
      case 'adm': title = d.thr !== undefined ? `Felvételi ponthatár: ${pc(P.adm.thr)} → ${pc(P2.adm.thr)}` : d.intl !== undefined ? `Külföldi hallgatók megcélzott aránya: ${pc(P.adm.intl)} → ${pc(P2.adm.intl)}` : d.fee !== undefined ? `Költségtérítéses helyek aránya: ${pc(P.adm.fee)} → ${pc(P2.adm.fee)}` : d.seats !== undefined ? `Felvehető létszám: ${P.adm.seats} → ${P2.adm.seats} fő évente` : `A felvételi részek súlyozása: technika ${pc(P2.adm.w[0])}, zeneiség ${pc(P2.adm.w[1])}, elmélet ${pc(P2.adm.w[2])}, kreativitás ${pc(P2.adm.w[3])}`;
        if (d.seats !== undefined) cost = (P2.adm.seats - P.adm.seats) * 3 * i.norm * -0.2; break;
      case 'exam': title = d.dipl ? `A diplomakoncert kötelező részei: ${['kamaramű', 'saját mű vagy rögtönzés', 'tanítási bemutató'].filter((_, k) => P2.exam.dipl[k]).join(', ') || 'csak szólóműsor'}` : d.strict !== undefined ? `A vizsgák szigora: ${pc(P.exam.strict)} → ${pc(P2.exam.strict)}` : `Külső zsűritagok aránya: ${pc(P.exam.jury)} → ${pc(P2.exam.jury)}`; if (d.jury !== undefined) cost = (P2.exam.jury - P.exam.jury) * 0.01 * base; break;
      case 'lesson': title = `Heti egyéni óra: ${P.lesson} → ${P2.lesson} perc`; cost = ((P2.lesson - P.lesson) / P.lesson) * 0.45 * base; shift = shift.slice(); shift[PD.select] += (P2.lesson - P.lesson) / 400; break;
      case 'mc': title = `Mesterkurzusok száma: ${P.mc} → ${P2.mc} évente`; cost = (P2.mc - P.mc) * 0.0016 * base; break;
      case 'exch': title = `Részképzésre mehet a hallgatók ${pc(P2.exch)}-a (eddig ${pc(P.exch)})`; cost = (P2.exch - P.exch) * 0.12 * base; break;
      case 'method': { const x = m.methods[String(d.id)]; if (!x) return null; const l = P2.methods[x.id] ?? 0, mp = mpos(x); title = l === 2 ? `Módszer bevezetése: ${x.name}` : l === 1 ? `Kísérleti program: ${x.name}` : `A(z) ${x.name} intézményi támogatásának megszüntetése`;
        shift = zero.map((_, k) => (k <= PD.breadth || k === PD.tech ? r3((mp[k] - i.pos[k]) * 0.25 * (l - (P.methods[x.id] ?? 0)) / 2) : 0)); shift[PD.reform] = 0.03 * (l - (P.methods[x.id] ?? 0)); cost = l > (P.methods[x.id] ?? 0) ? 0.004 * base * l : 0; break; }
      case 'pay': title = `Oktatói bérszint: ${pc(P.pay)} → ${pc(P2.pay)} (az országos oktatói átlaghoz mérve)`; cost = ((P2.pay - P.pay) / P.pay) * 0.62 * base; break;
      case 'tuition': title = `Tandíj: ${fmtM(P.tuition, i)} → ${fmtM(P2.tuition, i)} évente`; cost = -(P2.tuition - P.tuition) * studentsOf(m, i).filter((s) => s.s!.fee).length * i.ws; break;
      case 'schol': title = `Ösztöndíjkeret: a működési alap ${pc(P.schol)}-a → ${pc(P2.schol)}-a`; cost = (P2.schol - P.schol) * base; break;
      case 'alloc': title = `A szabad keret új felosztása: hangszerek ${pc(P2.alloc[0])}, karbantartás ${pc(P2.alloc[1])}, digitális ${pc(P2.alloc[2])}, könyvtár ${pc(P2.alloc[3])}, koncertélet ${pc(P2.alloc[4])}, nemzetközi ${pc(P2.alloc[5])}`; break;
      case 'rep': title = d.pop !== undefined ? `Populáris művek (pop, rock, elektronikus zene) aránya a hangverseny- és vizsgaműsorokban: ${pc(P.rep.pop)} → ${pc(P2.rep.pop)}` : d.film !== undefined ? `Filmzene aránya a hangverseny- és vizsgaműsorokban: ${pc(P.rep.film)} → ${pc(P2.rep.film)}` : `Műfajközi projektek támogatása: ${CROSS_HU[P.rep.cross]} → ${CROSS_HU[P2.rep.cross]}`;
        if (P2.rep.pop === P.rep.pop && P2.rep.film === P.rep.film && P2.rep.cross === P.rep.cross) return null; cost = (P2.rep.cross - P.rep.cross) * 0.002 * base; break;
      case 'term': title = `Rektori megbízás: ${P2.term} év, legfeljebb ${P2.maxTerms} ciklus`; shift = zero.slice(); shift[PD.colleg] = 0.02 * (P.term - P2.term) + 0.02 * (P.maxTerms - P2.maxTerms); break;
    }
    return { title, shift, cost: r3(cost) };
  }
  switch (kind) {
    case 'dept.new': { const majors = (Array.isArray(d.majors) ? d.majors : []) as Major[], name = String(d.name ?? '').trim(); if (!name || liveDepts(i).some((x) => x.name === name)) return null; const def = DEPTS.find((x) => x.id === d.def); if (def && liveDepts(i).some((x) => x.id === def.id)) return null;
      const l = def?.lean as Record<string, number> | undefined; return { title: `Új tanszék alapítása: ${name}${majors.length ? ` (${majors.map((x) => MAJOR_HU[x]).join(', ')})` : ''}`, shift: zero.map((_, k) => r3((l?.[PDIMS[k]] ?? 0) * 0.2 + (k === PD.reform ? 0.02 : 0))), cost: r3(0.012 * base) }; }
    case 'dept.merge': { const a = deptOf(i, String(d.a)), b = deptOf(i, String(d.b)); if (!a || !b || a === b) return null; return { title: `Tanszékek összevonása: ${a.name} és ${b.name}`, shift: zero, cost: r3(-0.004 * base) }; }
    case 'dept.close': { const a = deptOf(i, String(d.id)); if (!a || liveDepts(i).length < 3) return null; return { title: `Tanszék megszüntetése: ${a.name}`, shift: zero.map((_, k) => r3((i.pos[k] - a.pos[k]) * 0.1)), cost: r3(-0.008 * base) }; }
    case 'partner': { const o = inst(m, String(d.with)); if (!o || o.id === i.id || o.closed || i.partners.some((p) => p.with === o.id && p.kind === (d.kind === 'joint' ? 'joint' : 'exchange'))) return null; const s = zero.slice(); s[PD.intl] = 0.03; return { title: `${d.kind === 'joint' ? 'Közös képzés' : 'Csereprogram'}: ${o.name} (${o.city})`, shift: s, cost: r3((d.kind === 'joint' ? 0.006 : 0.003) * base) }; }
    case 'project': { const k = String(d.kind) as Project['kind'], X = PROJECTS[k]; if (!X || i.infra.projects.some((p) => p.kind === k)) return null; const s = zero.slice(); if (k === 'digital') s[PD.tech] = 0.04; return { title: `Beruházás: ${X.name.toLowerCase()}`, shift: s, cost: r3((X.cost * base) / (X.months / 12) * 0.7) }; }
    case 'deptcur': { const a = deptOf(i, String(d.dept)), f = num(d.from, -1), t = num(d.to, -1); if (!a || !AREAS[f] || !AREAS[t] || f === t) return null; return { title: `${a.name}: tanszéki tantervi eltérés – több ${AREA_HU[AREAS[t]].toLowerCase()}, kevesebb ${AREA_HU[AREAS[f]].toLowerCase()}`, shift: zero, cost: 0 }; }
    case 'deptmethod': { const a = deptOf(i, String(d.dept)), x = m.methods[String(d.id)]; if (!a || !x) return null; return { title: `${a.name}: a tanszék támogatott módszere – ${x.name}`, shift: zero, cost: 0 }; }
    default: return null;
  }
}
/** Magyar számalak a motor formázójával: nem függ a futtató környezet nyelvi adataitól, ezért a krónika szövege mindenütt azonos. A záró ,0 elmarad. */
const hu = (x: number, d = 0): string => (d ? huNum(x, d).replace(/,0+$/, '') : huNum(x));
export const fmtM = (v: number, i: Inst): string => { const a = Math.abs(v); return `${a >= 100 ? hu(Math.round(v)) + ' millió' : a >= 1 ? hu(Math.round(v * 10) / 10, 1) + ' millió' : a >= 0.1 ? hu(Math.round(v * 1000)) + ' ezer' : a >= 0.001 ? hu(Math.round(v * 1e4) / 10, 1) + ' ezer' : hu(Math.round(v * 1e6))} ${i.cur}`; };
/** Az indoklás: az előterjesztő álláspontjából a legnagyobb eltérés iránya (modellszöveg). */
function whyOf(m: MWorld, i: Inst, by: P | null, shift: number[], cost: number): string {
  let k = -1, best = 0.004; for (let j = 0; j < NPD; j++) if (Math.abs(shift[j]) > best) { best = Math.abs(shift[j]); k = j; }
  const dir = k >= 0 ? `Az intézmény a(z) „${PDIM[PDIMS[k]].name.toLowerCase()}” tengelyen ${shift[k] > 0 ? PDIM[PDIMS[k]].hi : PDIM[PDIMS[k]].lo} irányba mozdulna.` : '';
  return [dir, cost > 0 ? `Éves többletköltség: ${fmtM(cost, i)}.` : cost < 0 ? `Éves megtakarítás vagy többletbevétel: ${fmtM(-cost, i)}.` : ''].filter(Boolean).join(' ') || (by ? 'Szervezeti javaslat.' : '');
}
/** Javaslat benyújtása. A szavazásra jogosultak a szinttől függnek: szenátus, rektor vagy a tanszék oktatói. */
export function propose(m: MWorld, i: Inst, kind: string, data: D, by: P | null, days = 0): Proposal | null {
  const x = describe(m, i, kind, data); if (!x) return null; if (i.proposals.some((p) => p.state === 'open' && p.kind === kind && JSON.stringify(p.data) === JSON.stringify(data))) return null;
  const r = rngOf(m, 'gov:' + i.id), pr: Proposal = { id: uid(m, 'v'), inst: i.id, kind, by: by?.id ?? null, day: m.day, due: m.day + (days || r.int(18, 40)), title: x.title, why: whyOf(m, i, by, x.shift, x.cost), data, shift: x.shift, cost: x.cost, state: 'open', level: levelOf(kind) };
  const pl = m.player ? m.people[m.player.id] : null; if (pl && pl.inst === i.id && votersOf(m, i, pr).some((v) => v.id === pl.id) && pl.id !== by?.id) pr.mine = true;
  i.proposals.push(pr); if (i.proposals.length > 90) i.proposals = i.proposals.filter((p) => p.state === 'open').concat(i.proposals.filter((p) => p.state !== 'open').slice(-70)).sort((a, b) => a.day - b.day);
  return pr;
}
export function votersOf(m: MWorld, i: Inst, pr: Proposal): P[] {
  if (pr.level === 'rector') { const r = m.people[i.rector ?? '']; return r ? [r] : senators(m, i); }
  if (pr.level === 'dept') return teachersOf(m, i).filter((t) => t.dept === pr.data.dept && t.t!.rank < 4);
  return senators(m, i);
}
/** Egy szavazó viszonya a javaslathoz (pozitív: támogatja). */
export function stance(m: MWorld, i: Inst, pr: Proposal, v: P, base: number, noise = 0): number {
  const pos = voterPos(m, v), by = pr.by ? m.people[pr.by] : null, d = pr.data, stu = v.kind === 'student'; let u = 0, mag = 0;
  for (let k = 0; k < NPD; k++) { u += pr.shift[k] * (pos[k] - i.pos[k]); mag += Math.abs(pr.shift[k]); } u *= 9;
  u -= 2.5 * (pr.cost / Math.max(1e-9, base)) * (i.fin.austerity ? 2 : 1) * (stu ? 0.4 : 1);
  if (mag > 0.01) u += 0.07 * (pos[PD.reform] - 0.55);
  // a fennálló rend tehetetlensége: a változtatásnak kell meggyőznie a testületet, nem a megszokottnak (a hagyománytisztelő szavazónál erősebben)
  if (!['pay', 'schol', 'project', 'partner'].includes(pr.kind)) u -= 0.022 + (v.q || stu ? 0 : 0.08 * (v.tr[TR.trad] - 0.5));
  switch (pr.kind) {
    case 'pay': u += (stu ? 0 : 6) * (num(d.v) - i.pol.pay); break;
    case 'tuition': u += (stu ? -1.2 : 0.15) * ((num(d.v) - i.pol.tuition) / Math.max(1e-9, i.pol.tuition || 1)); break;
    case 'schol': u += (stu ? 5 : 0.5) * (num(d.v) - i.pol.schol); break;
    case 'lesson': u += (stu ? 0.012 : -0.004) * (num(d.v) - i.pol.lesson); break;
    case 'dept.close': if (v.dept === d.id) u -= 0.9; break;
    case 'dept.merge': if (v.dept === d.a || v.dept === d.b) u -= 0.25; else u += 0.03; break;
    case 'dept.new': if (Array.isArray(d.majors) && (d.majors as string[]).includes(v.major)) u += 0.35; else u += 0.02; break;
    case 'method': if (v.t?.method === d.id) u += 0.3 * (num(d.level) > (i.pol.methods[String(d.id)] ?? 0) ? 1 : -1); break;
    case 'project': u += 0.12 + 0.3 * Math.max(0, projectNeed(m, i).find((x) => x.kind === d.kind)?.need ?? 0); break;
    case 'partner': { const o = inst(m, String(d.with)); if (o) u += 0.1 + 0.15 * (o.prestige - i.prestige) + 0.001 * relation(m, i.iso, o.iso) + 0.2 * (pos[PD.intl] - 0.5); break; }
    case 'exch': u += stu ? 2 * (num(d.v) - i.pol.exch) : 0; break;
    case 'deptcur': case 'deptmethod': { const x = pr.kind === 'deptmethod' ? m.methods[String(d.id)] : null; u += x ? 0.6 * (0.35 - Math.sqrt(mpos(x).slice(0, 5).reduce((a, c, k) => a + (c - pos[k]) * (c - pos[k]), 0) / 5)) : 0.3 * (pos[PD.creat] - 0.5) * ([5, 6].includes(num(d.to)) ? 1 : -1) + 0.3 * (pos[PD.breadth] - 0.5) * ([1, 7].includes(num(d.to)) ? 1 : 0); break; }
  }
  // műfaji kérdés: a szavazó szakmai profilja dönt; akinek a kérdésben nincs ismert álláspontja, nem szavaz (NaN)
  const gt = genreTopic(pr); if (gt) { const x = viewOf(v, gt.t); if (x == null) { if (gt.must) return NaN; } else u += genreU(i, pr, gt.t, x); }
  if (by) { u += 0.003 * relOf(v, by); if (by.id === i.rector && v.id !== by.id) u += 0.13 * (1 - i.pos[PD.colleg]); else if (v.id !== by.id) u += 0.05 * influence(by); if (by.id === v.id) u += 1; }
  return u + noise;
}
/** Műfaji kérdés-e a javaslat, és ha igen, melyik; `must`: akinek nincs ismert álláspontja, az nem szavaz (a régebbi műfajoknál – jazz, régizene – csak a többi szempont dönt). */
export function genreTopic(pr: { kind: string; data: D }): { t: Topic; must: boolean } | null {
  if (pr.kind === 'rep') return { t: pr.data.pop !== undefined ? 'pop' : pr.data.film !== undefined ? 'film' : 'cross', must: true };
  if (pr.kind === 'dept.new') { const mj = (Array.isArray(pr.data.majors) ? pr.data.majors : []) as string[], g = DEPTS.find((x) => x.id === pr.data.def)?.genre ?? (['pop', 'film', 'jazz', 'early'] as const).find((k) => mj.includes(k)); return g ? { t: g, must: g === 'pop' || g === 'film' } : null; }
  if (pr.kind === 'method' || pr.kind === 'deptmethod') return pr.data.id === 'hip' ? { t: 'early', must: false } : null;
  return null;
}
/** A műfaji álláspont (0…1) hatása a szavazatra: aki a mostaninál nagyobb arányt tartana helyesnek, a növelést támogatja, a csökkentést ellenzi, és fordítva. */
function genreU(i: Inst, pr: { kind: string; data: D }, t: Topic, x: number): number {
  const d = pr.data, R = i.pol.rep;
  if (pr.kind === 'rep') {
    if (t === 'cross') { const nv = num(d.cross, R.cross), dir = Math.sign(nv - R.cross); return 0.3 * dir * (wantCross(x) - (nv + R.cross) / 2); }
    const cur = t === 'pop' ? R.pop : R.film, nv = num(t === 'pop' ? d.pop : d.film, cur), dir = Math.sign(nv - cur); return dir * (7 * (wantShare(x) - (cur + nv) / 2) - 0.5 * Math.max(0, 0.4 - x));
  }
  if (pr.kind === 'dept.new') return (t === 'pop' || t === 'film' ? 1.4 : 0.8) * (x - 0.5);
  return 0.8 * (x - 0.5) * (pr.kind === 'method' && num(d.level, 1) < (i.pol.methods[String(d.id)] ?? 0) ? -1 : 1);
}
/** A lejárt javaslatok szavazása és végrehajtása (naponta fut, de csak lejáratkor dolgozik). */
export function resolveProposals(m: MWorld): void {
  for (const i of Object.values(m.insts)) {
    if (i.closed || !i.proposals.length) continue;
    for (const pr of i.proposals) { if (pr.state !== 'open' || pr.due > m.day) continue; decide(m, i, pr); }
  }
}
export function decide(m: MWorld, i: Inst, pr: Proposal): void {
  const r = rngOf(m, 'gov:' + i.id), V = votersOf(m, i, pr), base = opBase(m, i), roll: Record<string, number> = pr.roll ?? {}, pl = m.player, by = pr.by ? m.people[pr.by] : null, unk: string[] = []; let yes = 0, no = 0, abs = 0;
  for (const v of V) {
    let x: number; if (v.you && pl && !pl.auto) x = roll[v.id] ?? (pr.by === v.id ? 1 : 0); else { const u = stance(m, i, pr, v, base, r.n(0, 0.06)); if (Number.isNaN(u)) { unk.push(v.id); continue; } x = u > 0.03 ? 1 : u < -0.03 ? -1 : 0; }
    roll[v.id] = x; if (x > 0) yes++; else if (x < 0) no++; else abs++;
  }
  pr.votes = unk.length ? [yes, no, abs, unk.length] : [yes, no, abs]; pr.roll = roll; if (unk.length) pr.unk = unk; delete pr.mine;
  if (genreTopic(pr)) { addStat(m, 'genreVotes'); addStat(m, 'genreAbsent', unk.length); }
  // a szavazásban részt nem vevők (nincs ismert álláspontjuk) nem számítanak sem igennek, sem nemnek, és a szükséges támogatás alapjába sem
  const pass = pr.level === 'rector' ? yes > 0 : yes > no && yes >= Math.max(1, Math.ceil((V.length - unk.length) / 3)), focus = i.id === m.focus;
  if (pass && genreTopic(pr)) addStat(m, 'genrePassed');
  pr.state = pass ? 'passed' : 'failed';
  const who = pr.level === 'rector' ? 'a rektor' : pr.level === 'dept' ? 'a tanszék' : 'a szenátus', tally = pr.level === 'rector' ? '' : ` (${yes} igen, ${no} nem, ${abs} tartózkodás${unk.length ? `; ${unk.length} tag nem szavazott, mert a kérdésben nincs ismert álláspontja` : ''})`;
  if (pass) {
    apply(m, i, pr); acc(i, 'reforms'); addStat(m, 'reforms');
    // az elfogadott változás után a támogatók elégedettebbek, az ellenzők kevésbé; az előterjesztő és a szavazók viszonya is mozdul
    for (const v of V) { if (roll[v.id]) v.sat = clamp(v.sat + 0.012 * roll[v.id], 0.03, 0.97); if (by && by.id !== v.id && roll[v.id]) shiftRel(v, by, 3 * roll[v.id]); }
    const big = pr.kind.startsWith('dept.') || pr.kind === 'method' || pr.kind === 'term' || Math.abs(pr.shift.reduce((a, b) => a + Math.abs(b), 0)) > 0.05;
    chron(m, pr.kind.startsWith('dept.') ? 'dept' : pr.kind === 'project' ? 'infra' : pr.kind === 'partner' ? 'intl' : ['pay', 'tuition', 'schol', 'alloc'].includes(pr.kind) ? 'fin' : 'reform', `${i.short}: ${who} elfogadta – ${pr.title}${tally}.${by && pr.level !== 'rector' ? ` Előterjesztő: ${by.name}.` : ''}`, { inst: i.id, who: [pr.by], w: focus ? (big ? 0.62 : 0.45) : big ? 0.42 : 0.2 });
  } else {
    acc(i, 'rejected'); for (const v of V) if (by && by.id !== v.id && roll[v.id] < 0) shiftRel(v, by, -2);
    if (focus || pr.kind.startsWith('dept.')) chron(m, 'reform', `${i.short}: ${who} elutasította – ${pr.title}${tally}.`, { inst: i.id, who: [pr.by], w: focus ? 0.4 : 0.2 });
    if (by && !by.q) by.sat = clamp(by.sat - 0.03, 0.03, 0.97);
  }
  if (by?.you && pl) pl.log.push({ day: m.day, text: `${pass ? 'Elfogadták' : 'Elutasították'} a javaslatodat: ${pr.title}${tally}.` });
}
function apply(m: MWorld, i: Inst, pr: Proposal): void {
  const d = pr.data;
  if (POLICY_KINDS.has(pr.kind)) { mutate(i.pol, pr.kind, d); if (pr.kind === 'method' && num(d.level) > 0) { const x = m.methods[String(d.id)]; if (x && !available(m, x, yearOf(m))) x.since = Math.min(x.since, yearOf(m)); } updateProfile(m, i); return; }
  switch (pr.kind) {
    case 'dept.new': newDept(m, i, String(d.name), (d.majors ?? []) as Major[], d.def ? String(d.def) : undefined); break;
    case 'dept.merge': mergeDepts(m, i, String(d.a), String(d.b), d.name ? String(d.name) : undefined); break;
    case 'dept.close': closeDept(m, i, String(d.id)); break;
    case 'partner': if (!i.partners.some((p) => p.with === String(d.with) && p.kind === (d.kind === 'joint' ? 'joint' : 'exchange'))) i.partners.push({ with: String(d.with), kind: d.kind === 'joint' ? 'joint' : 'exchange', since: yearOf(m), v: 0.3 }); { const o = inst(m, String(d.with)); if (o && !o.partners.some((p) => p.with === i.id && p.kind === (d.kind === 'joint' ? 'joint' : 'exchange'))) o.partners.push({ with: i.id, kind: d.kind === 'joint' ? 'joint' : 'exchange', since: yearOf(m), v: 0.3 }); } break;
    case 'project': startProject(m, i, String(d.kind) as Project['kind'], true); break;
    case 'deptcur': { const a = deptOf(i, String(d.dept)); if (a) { const c = a.cur ?? new Array(AREAS.length).fill(0), v = clamp(num(d.v, 0.03), 0.01, 0.06); c[num(d.from)] = r3(clamp(c[num(d.from)] - v, -0.15, 0.15)); c[num(d.to)] = r3(clamp(c[num(d.to)] + v, -0.15, 0.15)); a.cur = c; } break; }
    case 'deptmethod': { const a = deptOf(i, String(d.dept)); if (a) a.method = String(d.id); break; }
  }
}

// ---------------------------------------------------------------- homokozó: a szabályos út megkerülése
/**
 * Homokozó: egy javaslatfajta azonnali életbe léptetése szavazás nélkül. Ugyanazt a végrehajtást használja, mint az elfogadott
 * javaslat, ezért a hatása azonos; a visszaadott cím a szabályos javaslaté. Érvénytelen adatnál null.
 */
export function enact(m: MWorld, i: Inst, kind: string, data: D): string | null {
  const x = describe(m, i, kind, data); if (!x) return null;
  apply(m, i, { id: '', inst: i.id, kind, by: null, day: m.day, due: m.day, title: x.title, why: '', data, shift: x.shift, cost: x.cost, state: 'passed', level: levelOf(kind) });
  acc(i, 'reforms'); addStat(m, 'reforms'); return x.title;
}
/** Homokozó: egy napirenden lévő javaslat eldöntése szavazás nélkül. A lezárt javaslaton megmarad, hogy beavatkozás döntötte el. */
export function force(m: MWorld, i: Inst, pr: Proposal, pass: boolean): boolean {
  if (pr.state !== 'open') return false; pr.state = pass ? 'passed' : 'failed'; pr.due = m.day; pr.forced = true; delete pr.mine;
  if (pass) { apply(m, i, pr); acc(i, 'reforms'); addStat(m, 'reforms'); } else acc(i, 'rejected'); return true;
}
/**
 * Homokozó: közvetlen kinevezés választás nélkül. Az `of` rektorhelyettesnél a terület, dékánnál a kar, tanszékvezetőnél a tanszék
 * azonosítója. A kinevezett az intézmény oktatója; dékán a kar, tanszékvezető a tanszék oktatója lehet. A visszaadott szöveg a tisztség neve.
 */
export function install(m: MWorld, i: Inst, office: 'rector' | 'vice' | 'dean' | 'head', of: string, who: P): string | null {
  if (who.inst !== i.id || who.kind !== 'teacher' || !who.t || who.t.guest || who.t.rank >= 4) return null;
  const out = (id: string | null | undefined, text: string): void => { const q = m.people[id ?? '']; if (q?.t && q.id !== who.id) { delete q.t.office; delete q.t.of; note(m, q, text); } };
  if (office === 'rector') {
    if (i.rector === who.id) return null; const adj = headForm(i, 'adj'); out(i.rector, `Megszűnt a${/^[aáeéiíoóöőuúüű]/.test(adj) ? 'z' : ''} ${adj} megbízatása (${i.short}).`);
    setOffice(i, who, 'rector'); i.rector = who.id; i.rectorSince = m.day; i.rectorTerms = 1; i.nextRector = m.day + 365 * i.pol.term; who.t.rank = 3; note(m, who, `${capFirst(headForm(i, 'va'))} nevezték ki (${i.short}).`);
    pushElection(i, { day: m.day, office: 'rector', cands: [{ id: who.id, name: who.name, votes: [0], prog: plabel(voterPos(m, who)) }], winner: who.id, note: 'Homokozó-beavatkozás: kinevezés választás nélkül.' });
    addStat(m, 'rectorChanges'); acc(i, 'rectorChange'); return headOf(i);
  }
  if (i.rector === who.id) return null;
  if (office === 'vice') { if (!(of in i.vices) || i.vices[of] === who.id) return null; out(i.vices[of], `Megszűnt a rektorhelyettesi megbízatása (${i.short}).`); setOffice(i, who, 'vice', of); i.vices[of] = who.id; note(m, who, `${capFirst(viceTitle(i, of))} lett (${i.short}).`); return viceTitle(i, of); }
  if (office === 'dean') {
    const ids = new Set(liveDepts(i).filter((d) => d.fac === of).map((d) => d.id)); if (!ids.size || !ids.has(who.dept ?? '') || i.deans[of] === who.id) return null;
    out(i.deans[of], `Megszűnt a dékáni megbízatása (${i.short}).`); setOffice(i, who, 'dean', of); i.deans[of] = who.id; note(m, who, `Dékán lett: ${FACS[of] ?? of} (${i.short}).`); addStat(m, 'deanChanges'); return `dékán (${FACS[of] ?? of})`;
  }
  const d = deptOf(i, of); if (!d || d.closed || who.dept !== d.id || d.head === who.id) return null;
  out(d.head, `Megszűnt a tanszékvezetői megbízatása (${i.short}).`); setOffice(i, who, 'head', d.id); d.head = who.id; if (who.t.rank < 2) who.t.rank = 2; note(m, who, `Tanszékvezető lett: ${d.name} (${i.short}).`); addStat(m, 'headChanges'); return `tanszékvezető (${d.name})`;
}

// ---------------------------------------------------------------- a gép javaslatai
/** A lehetséges szabályzatmódosítások egy adott pillanatban (a gépi előterjesztők ezek közül választanak). */
export function options(m: MWorld, i: Inst): { kind: string; data: D }[] {
  const P = i.pol, o: { kind: string; data: D }[] = [], y = yearOf(m);
  for (const to of [5, 6, 1, 7, 8, 3, 4, 0, 2]) for (const from of [0, 2, 3, 4, 8, 1]) if (from !== to) o.push({ kind: 'cur', data: { from, to, v: 0.02 } });
  for (const s of [-0.02, 0.02]) o.push({ kind: 'adm', data: { thr: r3(P.adm.thr + s) } });
  for (const s of [-0.04, 0.04]) o.push({ kind: 'adm', data: { intl: r3(clamp(P.adm.intl + s, 0, 0.8)) } });
  o.push({ kind: 'adm', data: { w: [P.adm.w[0] - 0.05, P.adm.w[1], P.adm.w[2], P.adm.w[3] + 0.05] } }, { kind: 'adm', data: { w: [P.adm.w[0] + 0.05, P.adm.w[1], P.adm.w[2], Math.max(0.02, P.adm.w[3] - 0.05)] } });
  for (const s of [-0.08, 0.08]) o.push({ kind: 'exam', data: { strict: r3(P.exam.strict + s) } });
  for (let k = 0; k < 3; k++) { const dp = [...P.exam.dipl]; dp[k] = !dp[k]; o.push({ kind: 'exam', data: { dipl: dp } }); }
  for (const s of [-5, 5]) o.push({ kind: 'lesson', data: { v: P.lesson + s } });
  for (const s of [-2, 2]) o.push({ kind: 'mc', data: { v: P.mc + s } });
  for (const s of [-0.02, 0.02]) o.push({ kind: 'exch', data: { v: r3(P.exch + s) } });
  for (const x of Object.values(m.methods)) { const l = P.methods[x.id] ?? 0; if (x.id === 'master') continue; if (l < 2 && (available(m, x, y) || l > 0)) o.push({ kind: 'method', data: { id: x.id, level: l + 1 } }); if (l > 0) o.push({ kind: 'method', data: { id: x.id, level: l - 1 } }); }
  return o;
}
/** A javaslat tárgya: ami ugyanarról a szabályról szól, az egy ügy (a ponthatár emelése és csökkentése ugyanaz a tárgy). */
export const topicOf = (kind: string, data: D): string => (kind === 'cur' ? `cur:${[num(data.from), num(data.to)].sort((a, b) => a - b).join('-')}` : kind === 'method' ? `method:${String(data.id)}` : kind === 'adm' || kind === 'exam' || kind === 'rep' ? `${kind}:${Object.keys(data)[0]}` : kind === 'deptcur' || kind === 'deptmethod' ? `${kind}:${String(data.dept)}` : kind);
/** A legjobb elérhető szabályzatmódosítás egy adott célálláspont felé: az előterjesztő ezt nyújtja be. */
export function bestOption(m: MWorld, i: Inst, target: readonly number[], by: P, skip?: Set<string>): { kind: string; data: D } | null {
  const r = rngOf(m, 'gov:' + i.id), base = opBase(m, i), mix = methodMix(m, i), mean = teacherMean(m, i), a = polPos(i.pol, mix, mean, i.infra.digital); let best: { kind: string; data: D } | null = null, bg = 0.0035;
  // hűlési idő: a frissen eldöntött ügyet a szenátus nem tárgyalja újra (elfogadott döntés után öt, elutasított után három évig), és évente legfeljebb egy tantervmódosítás kerül napirendre
  const cool = new Set(i.proposals.filter((p) => m.day - p.day < 365 * (p.state === 'failed' ? 3 : 5)).map((p) => topicOf(p.kind, p.data))), curBusy = i.proposals.some((p) => p.kind === 'cur' && m.day - p.day < 330);
  for (const o of options(m, i)) {
    const key = o.kind + JSON.stringify(o.data); if (cool.has(topicOf(o.kind, o.data)) || skip?.has(key) || (o.kind === 'cur' && curBusy)) continue; let g = 0, cost = 0;
    if (o.kind === 'method') { const x = m.methods[String(o.data.id)], l = num(o.data.level), cur = i.pol.methods[x.id] ?? 0, near = 1 - 2.2 * Math.sqrt(mpos(x).slice(0, 5).reduce((s, c, k) => s + (c - target[k]) * (c - target[k]), 0) / 5); const many = Object.values(i.pol.methods).filter((v) => v > 0).length >= 4 && cur === 0; g = (l > cur ? 0.05 * (near - (l === 2 ? 0.6 : 0.45)) - (many ? 0.02 : 0) : 0.05 * (0.3 - near)) - (l > cur && x.need > by.sk[SK.ped] + 0.1 ? 0.02 : 0); cost = l > cur ? 0.004 * base * l : 0; }
    else { const P2 = clone(i.pol); if (!mutate(P2, o.kind, o.data)) continue; const b = polPos(P2, mix, mean, i.infra.digital); for (let k = 0; k < NPD; k++) g += (b[k] - a[k]) * (target[k] - i.pos[k]); const ds = describe(m, i, o.kind, o.data); cost = ds?.cost ?? 0; }
    g -= (0.4 * Math.max(0, cost)) / base * (i.fin.austerity ? 3 : 1); g += r.n(0, 0.0015);
    if (g > bg) { bg = g; best = o; }
  }
  return best;
}
/** Havi lépés: egy befolyásos szenátor (vagy egy pedagógiai iskola vezetője) javaslatot tesz arra a változásra, amely a leginkább a saját álláspontja felé viszi az intézményt. */
export function aiProposals(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'gov:' + i.id); if (i.proposals.filter((p) => p.state === 'open').length >= 3) return;
  if (!r.bool(0.035 + 0.15 * i.pos[PD.reform])) return;
  const S = senators(m, i).filter((p) => p.kind === 'teacher' && !p.you); if (!S.length) return;
  const heads = new Set(i.schools.map((s) => s.head)), by = r.weighted(S, (p) => (0.1 + influence(p)) * (p.q ? (p.id === i.rector || knownCount(apOf(p)) >= 3 ? 0.5 : 0) : 0.5 + p.tr[TR.innov] + 0.5 * p.tr[TR.amb]) * (heads.has(p.id) ? 2 : 1)); if (!by) return;
  const best = bestOption(m, i, posOf(m, by), by); if (best) propose(m, i, best.kind, best.data, by);
}
/**
 * Műfaji javaslatok (havonta, kis eséllyel): egy szenátor, akinek a kérdésben ismert és a hatályos szabálytól eltérő álláspontja van, előterjeszti
 * a populáris vagy a filmzenei művek arányának növelését vagy csökkentését, a műfajközi projektek támogatásának változtatását, illetve – ha az
 * intézmény műsorában a műfaj már jelen van – új könnyűzenei vagy film- és médiazenei tanszék alapítását. Akinek nincs ismert álláspontja, nem terjeszt elő.
 */
export function aiGenre(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'genre:' + i.id), y = yearOf(m); if (!r.bool(0.03) || i.proposals.filter((p) => p.state === 'open').length >= 3) return;
  const S = senators(m, i).filter((p) => p.kind === 'teacher' && !p.you); if (!S.length) return;
  const cool = new Set(i.proposals.filter((p) => m.day - p.day < 365 * (p.state === 'failed' ? 3 : 4)).map((p) => topicOf(p.kind, p.data))), L = liveDepts(i), cands: { by: P; w: number; kind: string; data: D }[] = [];
  for (const p of S) {
    const inf = 0.1 + influence(p);
    for (const t of ['pop', 'film'] as const) { if (eraShare(y, t) <= 0 || cool.has('rep:' + t)) continue; const x = viewOf(p, t); if (x == null) continue; const cur = i.pol.rep[t], gap = wantShare(x) - cur;
      if (gap > 0.015 && cur < 0.3) cands.push({ by: p, w: inf * gap * 8, kind: 'rep', data: { [t]: r3(cur + 0.02) } });
      else if (cur > 0 && (gap < -0.015 || x < 0.35)) cands.push({ by: p, w: inf * (8 * Math.max(0.02, -gap) + 0.4 * Math.max(0, 0.35 - x)), kind: 'rep', data: { [t]: r3(Math.max(0, cur - 0.02)) } }); }
    if (y >= 1900 && !cool.has('rep:cross')) { const x = viewOf(p, 'cross'); if (x != null) { const w = wantCross(x), cur = i.pol.rep.cross; if (w !== cur) cands.push({ by: p, w: inf * 0.25 * Math.abs(w - cur), kind: 'rep', data: { cross: cur + Math.sign(w - cur) } }); } }
    if (!cool.has('dept.new')) for (const def of DEPTS) { if ((def.genre !== 'pop' && def.genre !== 'film') || (def.from ?? 0) > y || L.some((d) => d.id === def.id || def.majors.every((mj) => d.majors.includes(mj))) || headcount(i) * def.share < 9) continue;
      const x = viewOf(p, def.genre); if (x != null && x > 0.68 && i.pol.rep[def.genre] >= 0.04) cands.push({ by: p, w: inf * (x - 0.6), kind: 'dept.new', data: { name: def.name, majors: def.majors, def: def.id } }); }
  }
  const c = r.weighted(cands, (c) => c.w); if (c) propose(m, i, c.kind, c.data, c.by);
}
/** Éves szerkezeti javaslatok: új tanszék egy megerősödött terület számára, a kiürült tanszékek összevonása. */
export function aiStructure(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'gov:' + i.id), y = yearOf(m), L = liveDepts(i), rec = m.people[i.rector ?? '']; if (!rec || rec.you && m.player && !m.player.auto) return;
  // új tanszék: a korszakban már jellemző terület, amely felé az intézmény profilja nyitott
  // a dokumentált szerkezetű intézménynél az a terület sem hiányzik, amelyet dokumentált egység visz (más néven vagy több egységre bontva)
  const miss = DEPTS.filter((d) => (d.from ?? 0) <= y && d.majors.length && !L.some((x) => x.id === d.id || (x.doc && x.id.replace(/\d+$/, '') === d.id)) && !d.majors.every((mj) => L.some((x) => x.doc && x.majors.includes(mj))) && headcount(i) * d.share >= 9 && d.genre !== 'pop' && d.genre !== 'film');
  for (const d of miss) { const l = d.lean as Record<string, number>, pull = Object.entries(l).reduce((a, [k, v]) => a + v * (i.pos[PD[k as keyof typeof PD]] - 0.42), 0), gv = d.genre ? instView(m, i, d.genre) : null; if (r.bool(clamp(0.05 + 0.5 * pull + 0.1 * (i.pos[PD.reform] - 0.4) + (gv == null ? 0 : 0.3 * (gv - 0.5)), 0.01, 0.3))) { propose(m, i, 'dept.new', { name: d.name, majors: d.majors, def: d.id }, rec); return; } }
  // nagy tanszék kettéválása: ha egy szak sok oktatót és hallgatót gyűjtött
  if (r.bool(0.05)) { const big = L.filter((d) => d.majors.length >= 3 && teachersOf(m, i).filter((t) => t.dept === d.id).length >= 14)[0]; if (big) { const cnt = (mj: Major): number => teachersOf(m, i).filter((t) => t.dept === big.id && t.major === mj).length, mj = [...big.majors].sort((a, b) => cnt(b) - cnt(a))[0]; if (cnt(mj) >= 6) { propose(m, i, 'dept.new', { name: `${MAJOR_HU[mj][0].toUpperCase()}${MAJOR_HU[mj].slice(1)} Tanszék`, majors: [mj] }, m.people[big.head ?? ''] ?? rec); return; } } }
  // összevonás: két oktatónál kevesebb maradt
  for (const d of L) { if (d.id === 'chm') continue; const n = teachersOf(m, i).filter((t) => t.dept === d.id).length; if (n < 2 && d.share < 0.035 && L.length > 3 && r.bool(0.4)) { const host = L.find((x) => x.fac === d.fac && x.id !== d.id && x.id !== 'chm') ?? L.find((x) => x.id !== d.id && x.id !== 'chm'); if (host) { propose(m, i, 'dept.merge', { a: host.id, b: d.id }, rec); return; } } }
  // megszorítás idején: a legkisebb tanszék megszüntetése kerülhet napirendre
  if (i.fin.austerity && y - i.fin.austerity >= 2 && r.bool(0.25) && L.length > 5) { const small = [...L].filter((d) => d.id !== 'key' && d.id !== 'str' && !(d.doc && (d.majors.includes('piano') || d.majors.includes('violin')))).sort((a, b) => a.share - b.share)[0]; if (small && small.share < 0.05) propose(m, i, 'dept.close', { id: small.id }, rec); }
}

// ---------------------------------------------------------------- tanszéki szerkezet
function renorm(i: Inst): void { const L = liveDepts(i), s = L.reduce((a, d) => a + d.share, 0) || 1; for (const d of L) d.share = r3(d.share / s); }
function moveMembers(m: MWorld, i: Inst, pick: (p: P) => boolean, to: Dept): void { for (const id of [...i.teachers, ...i.students]) { const p = m.people[id]; if (p && pick(p)) { if (p.t?.office === 'head' && p.t.of !== to.id) { const old = i.depts.find((d) => d.head === p.id); if (old) old.head = null; delete p.t.office; delete p.t.of; } p.dept = to.id; } } }
export function newDept(m: MWorld, i: Inst, name: string, majors: Major[], defId?: string): Dept {
  const def = DEPTS.find((x) => x.id === defId), y = yearOf(m), r = rngOf(m, 'gov:' + i.id), src = liveDepts(i).filter((d) => d.majors.some((x) => majors.includes(x)));
  let share = 0; for (const s of src) { const k = s.majors.filter((x) => majors.includes(x)).length / s.majors.length; s.majors = s.majors.filter((x) => !majors.includes(x)); share += s.share * k * 0.9; s.share *= 1 - k * 0.9; }
  if (!src.length) share = def?.share ?? 0.03;
  const id = def && !i.depts.some((d) => d.id === def.id) ? def.id : uid(m, 'd'), d: Dept = { id, name, majors: [...majors], fac: def?.fac ?? src[0]?.fac ?? 'open', head: null, share: Math.max(0.015, share), pos: def ? lean(i.pos, def) : (src[0]?.pos ?? i.pos).slice(), founded: y, ...(src.length ? { from: src.map((s) => s.id) } : {}) };
  i.depts.push(d); if (!(d.fac in i.deans)) i.deans[d.fac] = null; renorm(i);
  moveMembers(m, i, (p) => majors.includes(p.major), d);
  // ha a területnek még nincs oktatója, az alapításhoz kívülről érkeznek
  const have = teachersOf(m, i).filter((t) => t.dept === d.id).length; for (let k = have; k < 2 && majors.length; k++) { const t = makeTeacher(m, r, i, pickMajor(r, d), y, homeOf(r, i, 0.3), r.int(32, 50), d.pos, 0.12); t.dept = d.id; t.t!.since = m.day; t.t!.rankSince = m.day; t.t!.mexp = 24; i.teachers.push(t.id); note(m, t, `Az új ${name} alapító oktatója (${i.short}).`); }
  acc(i, 'deptNew'); addStat(m, 'deptNew'); return d;
}
export function mergeDepts(m: MWorld, i: Inst, aId: string, bId: string, name?: string): Dept | null {
  const a = deptOf(i, aId), b = deptOf(i, bId); if (!a || !b || a === b) return null; const na = teachersOf(m, i).filter((t) => t.dept === a.id).length + 1, nb = teachersOf(m, i).filter((t) => t.dept === b.id).length + 1;
  a.pos = a.pos.map((x, k) => r3((x * na + b.pos[k] * nb) / (na + nb))); a.majors = [...a.majors, ...b.majors.filter((x) => !a.majors.includes(x))]; a.share += b.share; a.from = [...(a.from ?? []), b.id]; if (name) a.name = name;
  const bh = m.people[b.head ?? '']; b.closed = yearOf(m); b.head = null; if (bh?.t) { delete bh.t.office; delete bh.t.of; }
  moveMembers(m, i, (p) => p.dept === b.id, a); renorm(i); acc(i, 'deptMerge'); addStat(m, 'deptMerge'); return a;
}
export function closeDept(m: MWorld, i: Inst, id: string): void {
  const a = deptOf(i, id); if (!a) return; const L = liveDepts(i).filter((d) => d.id !== a.id), host = L.find((d) => d.fac === a.fac && d.id !== 'chm') ?? L[0]; if (!host) return;
  const h = m.people[a.head ?? '']; a.closed = yearOf(m); a.head = null; if (h?.t) { delete h.t.office; delete h.t.of; }
  // a szakok megszűnnek: a bent lévő hallgatók a befogadó tanszéken fejezik be, új felvétel nincs
  moveMembers(m, i, (p) => p.dept === a.id, host); for (const t of teachersOf(m, i)) if (t.dept === host.id && a.majors.includes(t.major) && !t.q) t.sat = Math.max(0.03, t.sat - 0.2);
  renorm(i); acc(i, 'deptClose'); addStat(m, 'deptClose');
}

// ---------------------------------------------------------------- választások, kinevezések
const eligible = (m: MWorld, t: P): boolean => !!t.t && t.t.rank < 4 && !t.t.guest && ageOf(m, t) < 67;
const pushElection = (i: Inst, e: Election): void => { i.elections.push(e); if (i.elections.length > 80) i.elections.splice(0, i.elections.length - 80); };
function setOffice(i: Inst, p: P, office: 'rector' | 'vice' | 'dean' | 'head', of?: string): void {
  // egy személy egy tisztséget tölt be: a korábbi megszűnik
  if (p.t!.office === 'head') for (const d of i.depts) if (d.head === p.id) d.head = null; if (p.t!.office === 'dean') for (const k in i.deans) if (i.deans[k] === p.id) i.deans[k] = null; if (p.t!.office === 'vice') for (const k in i.vices) if (i.vices[k] === p.id) i.vices[k] = null; if (p.t!.office === 'rector' && office !== 'rector') i.rector = null;
  p.t!.office = office; if (of) p.t!.of = of; else delete p.t!.of; p.t!.senator = true; if (!i.senate.includes(p.id)) i.senate.push(p.id); if (office !== 'head' && p.t!.rank < 2) p.t!.rank = 2;
}
/** Egy jelölt vonzereje egy szavazó szemében: szakmai közelség, tekintély, vezetői képesség, személyes viszony. */
const support = (m: MWorld, v: P, c: P, vp: number[]): number => 1.3 * fit(vp, voterPos(m, c)) + 0.55 * influence(c) + 0.35 * c.sk[SK.lead] + 0.004 * relOf(v, c) + (v.dept && v.dept === c.dept ? 0.1 : 0) + (c.home === v.home ? 0.12 : 0) + (v.id === c.id ? 2 : 0);
/** Szavazás fordulókban: ha senki sem szerez többséget, az első két jelölt között második forduló dönt. */
function ballot(m: MWorld, i: Inst, V: P[], C: P[], bonus: (c: P) => number): { winner: P | null; rounds: Record<string, number[]> } {
  const r = rngOf(m, 'gov:' + i.id), rounds: Record<string, number[]> = Object.fromEntries(C.map((c) => [c.id, []])); let cur = C;
  for (let k = 0; k < 2 && cur.length; k++) {
    const n: Record<string, number> = Object.fromEntries(cur.map((c) => [c.id, 0]));
    for (const v of V) { const vp = voterPos(m, v); let best = cur[0], bu = -9; for (const c of cur) { const u = support(m, v, c, vp) + bonus(c) + r.n(0, 0.12); if (u > bu) { bu = u; best = c; } } n[best.id]++; }
    for (const c of C) rounds[c.id].push(n[c.id] ?? 0);
    const s = [...cur].sort((a, b) => n[b.id] - n[a.id] || influence(b) - influence(a) || (a.id < b.id ? -1 : 1)); if (n[s[0].id] * 2 > V.length || s.length <= 2 || k === 1) return { winner: s[0], rounds };
    cur = s.slice(0, 2);
  }
  return { winner: cur[0] ?? null, rounds };
}
/** Kik indulnak a rektori tisztségért: a hivatalban lévő (ha újraválasztható), vezetők és tekintélyes professzorok, valamint a pályázó játékos. */
export function rectorCandidates(m: MWorld, i: Inst): P[] {
  const T = teachersOf(m, i).filter((t) => eligible(m, t) && t.t!.rank >= 2), inc = m.people[i.rector ?? ''], pl = m.player, r = rngOf(m, 'gov:' + i.id), out: P[] = [];
  if (inc && eligible(m, inc) && i.rectorTerms < i.pol.maxTerms && (inc.you ? pl?.apps.some((a) => a.kind === 'rector' && a.inst === i.id) : inc.q || inc.sat > 0.35)) out.push(inc);
  const run = T.filter((t) => t.id !== inc?.id && !t.you && (t.t!.office ? (t.q ? t.t!.office !== 'head' || r.bool(0.3) : t.tr[TR.amb] > 0.45 || r.bool(0.25)) : !t.q && t.t!.rank === 3 && t.tr[TR.amb] > 0.7 && t.sk[SK.lead] > 0.5 && r.bool(0.4)));
  run.sort((a, b) => influence(b) + b.sk[SK.lead] - influence(a) - a.sk[SK.lead] || (a.id < b.id ? -1 : 1)); out.push(...run.slice(0, 4 - out.length));
  if (pl) { const me = m.people[pl.id]; if (me?.t && me.kind === 'teacher' && me.t.rank >= 2 && pl.apps.some((a) => a.kind === 'rector' && a.inst === i.id) && !out.includes(me)) out.push(me); }
  if (!out.length) { const any = teachersOf(m, i).filter((t) => eligible(m, t)).sort((a, b) => influence(b) + b.sk[SK.lead] - influence(a) - a.sk[SK.lead] || (a.id < b.id ? -1 : 1)); out.push(...any.slice(0, 2)); }
  return out;
}
/** Rektorválasztás. Alacsony autonómia mellett a fenntartó felülbírálhatja a szenátus döntését. */
export function rectorElection(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'gov:' + i.id), C = rectorCandidates(m, i), V = senators(m, i), inc = m.people[i.rector ?? ''], ctx = m.ctx[i.iso], focus = i.id === m.focus, pl = m.player;
  i.nextRector = m.day + 365 * i.pol.term; if (!C.length) return;
  const { winner, rounds } = ballot(m, i, V.length ? V : teachersOf(m, i), C, (c) => (c.id === inc?.id ? 0.25 * (i.tsat - 0.5) * 2 + 0.1 : 0)); if (!winner) return;
  let w = winner, over = false;
  if (ctx && ctx.auton < 0.35 && C.length > 1 && r.bool(clamp((0.38 - ctx.auton) * 2.2, 0, 0.8))) { const pref = [...C].sort((a, b) => (b.sk[SK.lead] + 0.6 * (1 - voterPos(m, b)[PD.colleg]) + 0.4 * (1 - voterPos(m, b)[PD.reform])) - (a.sk[SK.lead] + 0.6 * (1 - voterPos(m, a)[PD.colleg]) + 0.4 * (1 - voterPos(m, a)[PD.reform])) || (a.id < b.id ? -1 : 1))[0]; if (pref.id !== w.id) { w = pref; over = true; } }
  const e: Election = { day: m.day, office: 'rector', cands: C.map((c) => ({ id: c.id, name: c.name, votes: rounds[c.id], prog: plabel(voterPos(m, c)) })), winner: w.id, ...(over ? { override: true, note: 'A fenntartó nem a szenátus jelöltjét nevezte ki.' } : {}) };
  pushElection(i, e); addStat(m, 'rectorElections'); if (over) addStat(m, 'overrides');
  const same = inc?.id === w.id, tally = C.map((c) => `${c.name} ${rounds[c.id].join('→')}`).join(', ');
  if (same) { i.rectorTerms++; note(m, w, `Újraválasztották rektornak (${i.short}).`); }
  else {
    if (inc?.t) { delete inc.t.office; delete inc.t.of; note(m, inc, `Lejárt a rektori megbízatása (${i.short}).`); }
    setOffice(i, w, 'rector'); i.rector = w.id; i.rectorSince = m.day; i.rectorTerms = 1; w.t!.rank = 3; w.fame = clamp(w.fame + 0.04, 0, 1); note(m, w, `${capFirst(headForm(i, 'va'))} választották (${i.short}).`); addStat(m, 'rectorChanges'); acc(i, 'rectorChange');
    appointVices(m, i, true);
  }
  for (const c of C) if (c.id !== w.id && !c.q) c.sat = clamp(c.sat - 0.05, 0.03, 0.97);
  if (over) { for (const t of teachersOf(m, i)) if (!t.q) t.sat = clamp(t.sat - 0.05, 0.03, 0.97); i.tsat = Math.max(0.05, i.tsat - 0.05); }
  chron(m, 'elect', `${capFirst(headOf(i))}választás – ${i.name}: ${same ? `a szenátus újraválasztotta ${w.name} ${headForm(i, 'acc')}` : `az új ${headOf(i)} ${w.name}`} (program: ${plabel(voterPos(m, w))}). Szavazatok: ${tally}.${over ? ' A fenntartó felülbírálta a szenátus döntését.' : ''}`, { inst: i.id, who: [w.id], w: focus ? 0.9 : 0.62 });
  if (pl) { pl.apps = pl.apps.filter((a) => !(a.kind === 'rector' && a.inst === i.id)); const me = m.people[pl.id]; if (me && C.includes(me)) pl.log.push({ day: m.day, text: w.id === me.id ? `Megválasztottak ${i.short} ${headForm(i, 'nak')}.` : `A${/^[aáeéiíoóöőuúüű]/.test(headOf(i)) ? 'z' : ''} ${headOf(i)}választáson ${w.name} nyert (${tally}).` }); }
}
/** A rektor megnevezi a helyetteseit: a hozzá közel álló, rátermett oktatók közül (a játékos rektor maga dönt, lásd player.ts). */
export function appointVices(m: MWorld, i: Inst, fresh: boolean): void {
  const rec = m.people[i.rector ?? '']; if (!rec) return; const T = teachersOf(m, i), rp = voterPos(m, rec), manual = rec.you && m.player && !m.player.auto;
  for (const k of Object.keys(i.vices)) {
    const cur = m.people[i.vices[k] ?? '']; if (cur && !fresh) continue; if (manual) continue; if (T.length < 12 && k !== 'edu') { if (cur?.t) { delete cur.t.office; delete cur.t.of; } i.vices[k] = null; continue; }
    const C = T.filter((t) => eligible(m, t) && t.t!.rank >= 2 && (!t.t!.office || t.id === cur?.id) && !t.you), sc = (t: P): number => 0.8 * fit(rp, voterPos(m, t)) + 0.5 * t.sk[SK.lead] + (k === 'art' ? 0.5 * t.fame : k === 'intl' ? 0.5 * t.sk[SK.net] : 0.5 * t.sk[SK.ped]) + 0.003 * relOf(rec, t);
    const c = [...C].sort((a, b) => sc(b) - sc(a) || (a.id < b.id ? -1 : 1))[0]; if (!c || c.id === cur?.id) continue;
    if (cur?.t) { delete cur.t.office; delete cur.t.of; } setOffice(i, c, 'vice', k); i.vices[k] = c.id; note(m, c, `${capFirst(viceTitle(i, k))} lett (${i.short}).`);
  }
}
export const VICE_HU: Record<string, string> = { edu: 'Oktatási rektorhelyettes', art: 'Művészeti rektorhelyettes', intl: 'Nemzetközi rektorhelyettes' };
/** Havi lépés: a megüresedett dékáni és tanszékvezetői tisztségek betöltése az érintett oktatók szavazatával; a rektori szék megüresedésekor előrehozott választás. */
export function fillOffices(m: MWorld, i: Inst): void {
  const T = teachersOf(m, i), pl = m.player, me = pl ? m.people[pl.id] : null, focus = i.id === m.focus;
  if (!i.rector && i.nextRector > m.day + 45) i.nextRector = m.day + 30; // a napsorszám 1970 előtt negatív: nullával nem vethető össze
  for (const d of liveDepts(i)) {
    if (d.head && m.people[d.head]?.inst === i.id) continue; d.head = null;
    const mem = T.filter((t) => t.dept === d.id), V = mem.filter((t) => t.t!.rank < 4); let C = mem.filter((t) => eligible(m, t) && t.t!.rank >= 1 && !t.t!.office && !t.you); if (!C.length) C = mem.filter((t) => eligible(m, t) && !t.t!.office && !t.you);
    if (me && me.inst === i.id && me.dept === d.id && me.t && !me.t.office && pl!.apps.some((a) => a.kind === 'head' && a.of === d.id)) C.push(me);
    C = C.sort((a, b) => influence(b) + b.sk[SK.lead] - influence(a) - a.sk[SK.lead] || (a.id < b.id ? -1 : 1)).slice(0, 3).concat(C.filter((c) => c.you)).filter((c, k, l) => l.indexOf(c) === k); if (!C.length) continue;
    const { winner, rounds } = ballot(m, i, V.length ? V : C, C, () => 0); if (!winner) continue;
    setOffice(i, winner, 'head', d.id); d.head = winner.id; if (winner.t!.rank < 2 && ageOf(m, winner) >= 36) winner.t!.rank = 2; note(m, winner, `Tanszékvezető lett: ${d.name} (${i.short}).`); addStat(m, 'headChanges');
    if (focus) { pushElection(i, { day: m.day, office: 'head', of: d.name, cands: C.map((c) => ({ id: c.id, name: c.name, votes: rounds[c.id], prog: plabel(voterPos(m, c)) })), winner: winner.id }); chron(m, 'lead', `${d.name}: az új tanszékvezető ${winner.name}.`, { inst: i.id, who: [winner.id], w: 0.42 }); }
    if (pl && me && C.includes(me)) { pl.apps = pl.apps.filter((a) => !(a.kind === 'head' && a.of === d.id)); pl.log.push({ day: m.day, text: winner.id === me.id ? `Megválasztottak a(z) ${d.name} vezetőjének.` : `A(z) ${d.name} vezetője ${winner.name} lett.` }); }
  }
  for (const f of Object.keys(i.deans)) {
    const L = liveDepts(i).filter((d) => d.fac === f); if (!L.length) { const old = m.people[i.deans[f] ?? '']; if (old?.t?.office === 'dean') { delete old.t.office; delete old.t.of; } delete i.deans[f]; continue; }
    if (i.deans[f] && m.people[i.deans[f]!]?.inst === i.id) continue; i.deans[f] = null; if (T.length < 16) continue;
    const ids = new Set(L.map((d) => d.id)), mem = T.filter((t) => ids.has(t.dept ?? '')), V = mem.filter((t) => t.t!.rank < 4); let C = mem.filter((t) => eligible(m, t) && t.t!.rank >= 2 && t.t!.office !== 'rector' && t.t!.office !== 'vice' && t.t!.office !== 'dean' && !t.you);
    if (me && me.inst === i.id && ids.has(me.dept ?? '') && me.t && me.t.rank >= 2 && pl!.apps.some((a) => a.kind === 'dean' && a.of === f)) C.push(me);
    C = C.sort((a, b) => influence(b) + b.sk[SK.lead] - influence(a) - a.sk[SK.lead] || (a.id < b.id ? -1 : 1)).slice(0, 3).concat(C.filter((c) => c.you)).filter((c, k, l) => l.indexOf(c) === k); if (!C.length) continue;
    const { winner, rounds } = ballot(m, i, V.length ? V : C, C, () => 0); if (!winner) continue;
    setOffice(i, winner, 'dean', f); i.deans[f] = winner.id; note(m, winner, `Dékán lett: ${FACS[f] ?? f} (${i.short}).`); addStat(m, 'deanChanges');
    if (focus) { pushElection(i, { day: m.day, office: 'dean', of: FACS[f] ?? f, cands: C.map((c) => ({ id: c.id, name: c.name, votes: rounds[c.id], prog: plabel(voterPos(m, c)) })), winner: winner.id }); chron(m, 'lead', `${FACS[f] ?? f}: az új dékán ${winner.name}.`, { inst: i.id, who: [winner.id], w: 0.5 }); }
    if (pl && me && C.includes(me)) { pl.apps = pl.apps.filter((a) => !(a.kind === 'dean' && a.of === f)); pl.log.push({ day: m.day, text: winner.id === me.id ? `Megválasztottak a(z) ${FACS[f] ?? f} dékánjának.` : `A(z) ${FACS[f] ?? f} dékánja ${winner.name} lett.` }); }
  }
  appointVices(m, i, false);
}
/** A rektor kinevez egy rektorhelyettest (a játékos rektor parancsa). */
export function appoint(m: MWorld, i: Inst, k: string, who: P): boolean {
  if (!(k in i.vices) || who.inst !== i.id || !who.t || who.t.rank >= 4 || who.t.office === 'rector') return false; const cur = m.people[i.vices[k] ?? ''];
  if (cur?.t) { delete cur.t.office; delete cur.t.of; } setOffice(i, who, 'vice', k); i.vices[k] = who.id; note(m, who, `${capFirst(viceTitle(i, k))} lett (${i.short}).`);
  chron(m, 'lead', `${i.short}: az új ${viceTitle(i, k)} ${who.name}.`, { inst: i.id, who: [who.id], w: i.id === m.focus ? 0.45 : 0.25 }); return true;
}
/**
 * Kihívás egy tanszékvezetői vagy dékáni tisztségért: az érintett oktatók szavaznak a hivatalban lévő és a kihívó között.
 * (A gépi szereplők csak megüresedett tisztségért indulnak; a kihívás a játékos eszköze.)
 */
export function contest(m: MWorld, i: Inst, office: 'head' | 'dean', of: string, ch: P): { ok: boolean; won: boolean; text: string } {
  const T = teachersOf(m, i); let V: P[], inc: P | undefined, label: string;
  if (office === 'head') { const d = deptOf(i, of); if (!d || ch.dept !== d.id) return { ok: false, won: false, text: 'Csak a saját tanszéked vezetésére pályázhatsz.' }; V = T.filter((t) => t.dept === d.id && t.t!.rank < 4); inc = m.people[d.head ?? '']; label = d.name; }
  else { const ids = new Set(liveDepts(i).filter((d) => d.fac === of).map((d) => d.id)); if (!ids.size || !ids.has(ch.dept ?? '') || ch.t!.rank < 2) return { ok: false, won: false, text: 'Dékánnak a saját karodon, legalább docensként pályázhatsz.' }; V = T.filter((t) => ids.has(t.dept ?? '') && t.t!.rank < 4); inc = m.people[i.deans[of] ?? '']; label = FACS[of] ?? of; }
  if (inc?.id === ch.id) return { ok: false, won: false, text: 'Ezt a tisztséget most is te töltöd be.' };
  const C = inc && inc.inst === i.id ? [inc, ch] : [ch], { winner, rounds } = ballot(m, i, V.length ? V : C, C, (c) => (c.id === inc?.id ? 0.12 : 0)); if (!winner) return { ok: false, won: false, text: 'A szavazás érvénytelen.' };
  pushElection(i, { day: m.day, office, of: label, cands: C.map((c) => ({ id: c.id, name: c.name, votes: rounds[c.id], prog: plabel(voterPos(m, c)) })), winner: winner.id });
  const tally = C.map((c) => `${c.name} ${rounds[c.id][0]}`).join(', ');
  if (winner.id !== ch.id) { ch.sat = clamp(ch.sat - 0.04, 0.03, 0.97); if (inc) shiftRel(ch, inc, -15); return { ok: true, won: false, text: `${label}: a szavazáson alulmaradtál (${tally}).` }; }
  if (inc?.t) { delete inc.t.office; delete inc.t.of; shiftRel(ch, inc, -20); }
  setOffice(i, ch, office, of); if (office === 'head') { deptOf(i, of)!.head = ch.id; if (ch.t!.rank < 2) ch.t!.rank = 2; } else i.deans[of] = ch.id;
  note(m, ch, `${office === 'head' ? 'Tanszékvezető' : 'Dékán'} lett: ${label} (${i.short}).`); addStat(m, office === 'head' ? 'headChanges' : 'deanChanges');
  chron(m, 'lead', `${label}: az új ${office === 'head' ? 'tanszékvezető' : 'dékán'} ${ch.name} (${tally}).`, { inst: i.id, who: [ch.id], w: 0.5 }); return { ok: true, won: true, text: `${label}: megválasztottak (${tally}).` };
}
/** A vezetés havi lépése minden intézményben. */
export function govMonth(m: MWorld, teaching: boolean): void {
  for (const i of liveInsts(m)) {
    fillOffices(m, i); if (i.senateUntil <= m.day || i.senate.length < 3) formSenate(m, i);
    i.senate = i.senate.filter((id) => { const p = m.people[id]; return p && p.inst === i.id && (p.kind === 'teacher' || p.kind === 'student'); }); refillDelegates(m, i);
    if (teaching) { aiProposals(m, i); aiGenre(m, i); }
  }
}
/** Napi lépés: lejárt javaslatok, esedékes rektorválasztások. */
export function govDay(m: MWorld): void {
  resolveProposals(m);
  for (const i of Object.values(m.insts)) if (!i.closed && i.nextRector <= m.day && i.founded <= yearOf(m)) rectorElection(m, i);
}
/** Az intézmény megszűnése: a hallgatók nagy része más intézményben folytatja, az oktatók a felvételi piacra kerülnek. */
export function closeInst(m: MWorld, i: Inst, why: string): void {
  const r = rngOf(m, 'gov:' + i.id), others = liveInsts(m).filter((o) => o.id !== i.id), y = yearOf(m);
  for (const s of studentsOf(m, i)) {
    const o = others.length && (s.q || s.you || r.bool(0.7)) ? r.weighted(others, (o) => (o.iso === i.iso ? 3 : 1) * (0.3 + o.prestige)) : null; leaveInst(m, s);
    if (o) { s.inst = o.id; s.dept = deptForMajor(o, s.major).id; s.s!.teacher = null; o.students.push(s.id); note(m, s, `${i.short} megszűnése után ${o.short} hallgatója lett.`); }
    else if (s.q || s.you) { s.kind = 'alum'; s.a = { path: 'left', since: m.day, success: 0.3, from: i.id, deg: s.s!.prog, peak: 0.3 }; delete s.s; } else dropPerson(m, s);
  }
  for (const t of teachersOf(m, i)) { leaveInst(m, t); t.kind = 'alum'; t.a = { path: 'academic', since: m.day, success: 0.5, from: null, deg: 'DLA', peak: 0.5 }; note(m, t, `${i.short} megszűnt; új állást keres.`); }
  i.closed = y; i.rector = null; i.senate = []; i.proposals.forEach((p) => { if (p.state === 'open') p.state = 'withdrawn'; });
  for (const o of others) o.partners = o.partners.filter((p) => p.with !== i.id);
  chron(m, 'found', `${i.name} megszűnt: ${why}.`, { inst: i.id, w: 0.9 }); addStat(m, 'closed');
}
