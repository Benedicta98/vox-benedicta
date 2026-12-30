/**
 * Az oktatói kar éves élete: nyugdíjazás, előléptetés, távozás és átigazolás, felvétel, módszerválasztás, az álláspontok lassú
 * elmozdulása, szakmai viszonyok, pedagógiai iskolák (áramlatok). A generációváltás itt történik: a végzettek közül kerülnek ki
 * az új oktatók, akik a mestereik vonalát viszik tovább, a saját elvárásaikkal módosítva.
 *
 * Valós személyek: ugyanazok a szabályok érvényesek rájuk (előléptetés, nyugdíj, átigazolás), de jellemük semleges, saját
 * álláspontjuk nincs, személyes viszonyuk egymással nincs, és a program nem rendel hozzájuk halálesetet.
 */
import { AD, affinity, apOf, knownCount, wantShare } from './adims.ts';
import { initAp, profilesYear, viewOf } from './prof.ts';
import { clamp, dexp } from '../engine/index.ts';
import { MAJOR_HU, NPD, PD, RANKS, SK, TR, c01, headForm, headOf, pdist, plabel } from './dims.ts';
import { acc, ageOf, chron, deptOf, dropPerson, fit, headcount, influence, inst, leaveInst, liveDepts, liveInsts, note, posOf, prefOf, pruneRel, relOf, rngOf, shiftRel, staffcount, teachersOf, uid, yearOf } from './core.ts';
import { available, mpos } from './methods.ts';
import { relation, richOf } from './context.ts';
import { formPos, makeTeacher } from './people.ts';
import { deptForMajor, homeOf, pickMajor } from './inst.ts';
import { capacity } from './edu.ts';
import { surname } from './names.ts';
import { updateProfile } from './profile.ts';
import type { Dept, Inst, MWorld, P, School } from './types.ts';

/** Reálbér egy oktatónak az intézményben, az ország árszintjéhez mérve (1 = az országos oktatói átlag). */
export const payLevel = (i: Inst): number => i.pol.pay * (i.fin.austerity ? 0.96 : 1);
/** Az oktató elégedettségének célértéke: bér, terhelés, az intézmény vonalának közelsége, a vezetés stílusa, feltételek. */
export function teacherSatTarget(m: MWorld, i: Inst, t: P): number {
  const pos = posOf(m, t), near = t.q ? 0.7 : fit(pos, i.pos), ld = clamp(t.t!.load / Math.max(1, capacity(m, i, t)), 0, 2), ctx = m.ctx[i.iso];
  return clamp(0.5 + 0.3 * (payLevel(i) - 1) + 0.22 * (near - 0.6) - 0.14 * Math.max(0, ld - 1) + 0.1 * (i.infra.instr - 0.6) + 0.08 * (i.infra.build - 0.6) + 0.1 * ((ctx?.auton ?? 0.6) - 0.5) + (t.q ? 0 : 0.1 * (i.pos[PD.colleg] - 0.5) * (t.tr[TR.coop] - 0.3)) + (t.t!.office ? 0.06 : 0) + 0.06 * (i.prestige - 0.6) - genreGap(i, t), 0.03, 0.97);
}
/** A műsorpolitika és az oktató ismert műfaji álláspontja közti távolság elégedetlenséget okoz; akinek a kérdésben nincs ismert álláspontja, annál nincs hatása. */
function genreGap(i: Inst, t: P): number { const a = apOf(t), R = i.pol.rep; if (!a || !R) return 0; let g = 0; for (const k of ['pop', 'film'] as const) { const x = viewOf(t, k); if (x != null) g += 0.5 * Math.abs(wantShare(x) - R[k]); } return g; }
/** Egy végzett vagy külső jelölt oktatóvá válik: fokozatot kap, és (ha generált) kialakul a saját álláspontja a mesterei nyomán. */
export function toTeacher(m: MWorld, p: P, i: Inst, d: Dept): void {
  const r = rngOf(m, 'staff:' + i.id), age = ageOf(m, p); if (p.inst) leaveInst(m, p);
  if (!p.q && !p.pos) { const ms = (p.masters ?? []).map((id) => m.people[id]).filter((x) => x?.pos).map((x) => x.pos!); p.pos = formPos(r, p, ms, d.pos, prefOf(p), m.trend); }
  p.kind = 'teacher'; p.inst = i.id; p.dept = d.id; delete p.s; delete p.a;
  p.t = { rank: age < 33 ? 0 : age < 42 ? 1 : p.fame > 0.45 ? 3 : 2, since: m.day, rankSince: m.day, load: 0, method: p.t?.method ?? 'master', mexp: p.t?.mexp ?? 12, concerts: p.t?.concerts ?? 0, works: p.t?.works ?? 0, grants: p.t?.grants ?? 0 };
  initAp(p); i.teachers.push(p.id); note(m, p, `${RANKS[p.t.rank]} lett (${i.short}, ${MAJOR_HU[p.major]}).`);
}
const retire = (m: MWorld, i: Inst, t: P, why: string): void => {
  const was = t.t!.office; note(m, t, `${why} (${i.short}).`);
  if (was === 'rector') chron(m, 'lead', `${t.name} ${why.replace(/^./, (c) => c.toLowerCase())}; ${i.short} ${headForm(i, 'adj')} tisztsége megüresedett.`, { inst: i.id, who: [t.id], w: 0.7 });
  dropPerson(m, t, why);
};
/** Az év végi személyi mozgások egy intézményben; visszaadja a megüresedett helyek számát tanszékenként. */
function movements(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'staff:' + i.id), y = yearOf(m), profs = teachersOf(m, i).filter((t) => t.t!.rank === 3).length, T = teachersOf(m, i);
  for (const t of T) {
    const a = ageOf(m, t), tt = t.t!;
    t.sat = Math.round((t.sat + (teacherSatTarget(m, i, t) - t.sat) / 2.5) * 1000) / 1000;
    // nyugdíj: 65 év felett egyre valószínűbb, 70 évesen kötelező; a professzorból emeritus lehet, aki még tanít néhány évig
    if (tt.rank === 4) { if (a >= 76 || r.bool(0.18)) retire(m, i, t, 'Végleg visszavonult a tanítástól'); continue; }
    if (t.you) { if (a >= 72) note(m, t, 'A nyugdíjkorhatár elérése után is hivatalban maradt (a játékos karaktere).'); }
    else if (a >= 70 || (a >= 65 && !tt.office && r.bool(0.22)) || (a >= 62 && t.sat < 0.35 && r.bool(0.3))) {
      if (tt.rank === 3 && (t.fame > 0.3 || r.bool(0.4)) && a < 75) { const was = tt.office; if (was === 'rector') chron(m, 'lead', `${t.name} a korhatár elérésével távozik a${/^[aáeéiíoóöőuúüű]/.test(headOf(i)) ? 'z' : ''} ${headForm(i, 'adj')} tisztségből.`, { inst: i.id, who: [t.id], w: 0.7 }); leaveOffices(m, i, t); tt.rank = 4; tt.rankSince = m.day; note(m, t, `Professor emeritus (${i.short}).`); }
      else retire(m, i, t, 'Nyugdíjba vonult');
      acc(i, 'retired'); continue;
    }
    // haláleset csak generált szereplőnél
    if (!t.q && !t.you && r.bool(0.0006 * dexp((a - 30) / 11))) { retire(m, i, t, 'Elhunyt'); acc(i, 'retired'); continue; }
    // előléptetés: idő a fokozatban és érdem
    const yrs = (m.day - tt.rankSince) / 365, merit = 0.4 * t.fame + 0.35 * t.sk[SK.ped] + 0.15 * Math.min(1, tt.grants / 4) + 0.1 * t.sk[SK.ai];
    if (tt.rank < 3 && yrs >= [4, 5, 6][tt.rank] && merit > [0.3, 0.38, 0.48][tt.rank] && (tt.rank < 2 || profs < T.length * 0.38) && r.bool(0.45)) { tt.rank++; tt.rankSince = m.day; note(m, t, `Előléptették: ${RANKS[tt.rank]} (${i.short}).`); acc(i, 'promoted'); }
    // pályaelhagyás: tartósan elégedetlen fiatal oktató
    if (!t.q && !t.you && !tt.office && t.sat < 0.28 && a < 50 && r.bool(0.18)) { note(m, t, `Elhagyta a felsőoktatást (${i.short}).`); dropPerson(m, t, 'más pályára lépett'); acc(i, 'left'); }
  }
  void y;
}
export function leaveOffices(m: MWorld, i: Inst, t: P): void {
  if (i.rector === t.id) i.rector = null; for (const k in i.vices) if (i.vices[k] === t.id) i.vices[k] = null; for (const k in i.deans) if (i.deans[k] === t.id) i.deans[k] = null; for (const d of i.depts) if (d.head === t.id) d.head = null;
  i.senate = i.senate.filter((x) => x !== t.id); if (t.t) { delete t.t.office; delete t.t.of; delete t.t.senator; } void m;
}
/** Mennyire vonzó egy intézmény egy oktatónak: bér az ország bérszintjén, presztízs, szakmai közelség, hazai kötődés, az országok viszonya. */
export function appeal(m: MWorld, i: Inst, t: P): number {
  return 0.42 * payLevel(i) * richOf(i.iso) + 0.5 * i.prestige + 0.3 * (t.q ? 0.6 : fit(posOf(m, t), i.pos)) + (t.home === i.iso ? 0.22 : 0) + 0.0015 * relation(m, t.home, i.iso) + 0.1 * (m.ctx[i.iso]?.open ?? 0.6) + 0.08 * (m.ctx[i.iso]?.freedom ?? 0.6);
}
/** Felvétel a megüresedett és az új helyekre: saját és idegen végzettek, más intézmények oktatói (átigazolás), külső jelöltek. */
function hire(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'staff:' + i.id), y = yearOf(m), depts = liveDepts(i), S = headcount(i), ratio = 5.6 * Math.sqrt(85 / i.pol.lesson), want = Math.round((S / ratio) / i.wt), have = teachersOf(m, i).filter((t) => t.t!.rank < 4).length;
  let open = want - have; if (i.fin.austerity) open = Math.min(open, Math.max(0, Math.round((want - have) * 0.3))); if (open <= 0) return;
  open = Math.min(open, Math.max(2, Math.round(want * 0.14)));
  const alumni = Object.values(m.people).filter((p) => p.kind === 'alum' && p.a && !p.you && ageOf(m, p) < 56 && ageOf(m, p) >= 26 && (p.a.path === 'academic' || (p.fame > 0.3 && p.sk[SK.ped] > 0.45) || (p.a.success > 0.7 && p.sk[SK.ped] > 0.5)));
  for (let k = 0; k < open; k++) {
    const cnt = (d: Dept): number => teachersOf(m, i).filter((t) => t.dept === d.id).length, stu = (d: Dept): number => i.students.filter((id) => m.people[id]?.dept === d.id).length;
    const d = depts.filter((x) => x.share > 0 || x.id === 'chm').sort((a, b) => (cnt(a) + 0.5) / (stu(a) + 2) - (cnt(b) + 0.5) / (stu(b) + 2))[0] ?? depts[0], head = m.people[d.head ?? ''] ?? m.people[i.rector ?? ''], hp = head ? posOf(m, head) : d.pos;
    const majors = new Set(d.majors), cands: { p: P | null; u: number; from?: Inst }[] = [];
    for (const p of alumni) { if (p.kind !== 'alum' || (majors.size && !majors.has(p.major))) continue; const pos = p.pos ?? formPos(r, p, [], d.pos, prefOf(p), m.trend); cands.push({ p, u: 0.4 * (0.5 * p.sk[SK.ped] + 0.5 * p.sk[SK.mus]) + 0.25 * p.fame + 0.3 * fit(pos, hp) + (p.a!.from === i.id ? 0.08 : 0) + (p.home === i.iso ? 0.06 : 0.06 * i.pos[PD.intl]) + r.n(0, 0.05) }); }
    // átigazolás más intézményből: akit a mostani helye kevésbé vonz
    if (r.bool(0.35)) for (const o of liveInsts(m)) { if (o.id === i.id) continue; for (const t of teachersOf(m, o)) { if (t.you || t.t!.office === 'rector' || t.t!.rank === 4 || (majors.size && !majors.has(t.major)) || ageOf(m, t) > 60) continue; const gain = appeal(m, i, t) - appeal(m, o, t) - 0.12 + 0.25 * (0.5 - t.sat); if (gain > 0 && r.bool(0.25)) cands.push({ p: t, from: o, u: 0.4 * (0.5 * t.sk[SK.ped] + 0.5 * t.sk[SK.mus]) + 0.3 * t.fame + 0.3 * (t.q ? 0.6 : fit(posOf(m, t), hp)) + 0.04 + r.n(0, 0.05) }); } }
    cands.push({ p: null, u: 0.52 + r.n(0, 0.06) }, { p: null, u: 0.5 + r.n(0, 0.06) });
    cands.sort((a, b) => b.u - a.u); const c = cands[0];
    if (!c.p) { const t = makeTeacher(m, r, i, majors.size ? pickMajor(r, d) : 'piano', y, homeOf(r, i, i.pol.adm.intl * 0.5), r.int(28, 48), d.pos, 0.15); t.dept = d.id; t.t!.since = m.day; t.t!.rankSince = m.day; t.t!.mexp = 24; i.teachers.push(t.id); acc(i, 'hired'); continue; }
    if (c.from) { const o = c.from, was = c.p.t!.office; leaveInst(m, c.p); c.p.inst = i.id; c.p.dept = d.id; c.p.t!.since = m.day; i.teachers.push(c.p.id); c.p.sat = 0.7; acc(i, 'hired'); acc(i, 'transferIn'); acc(o, 'transferOut'); m.stats.transfers = (m.stats.transfers ?? 0) + 1;
      note(m, c.p, `Átigazolt: ${o.short} → ${i.short}.`); if (c.p.fame > 0.35 || i.id === m.focus || o.id === m.focus) chron(m, 'intl', `${c.p.name} (${MAJOR_HU[c.p.major]}) ${o.short} oktatói karából ${i.short} tanára lett${was ? '; korábbi tisztsége megüresedett' : ''}.`, { inst: i.id, who: [c.p.id], w: c.p.fame > 0.5 ? 0.6 : 0.4 }); }
    else { toTeacher(m, c.p, i, d); acc(i, 'hired'); acc(i, 'hiredAlum'); const ix = alumni.indexOf(c.p); if (ix >= 0) alumni.splice(ix, 1); }
  }
}
/** Módszerválasztás: a saját állásponthoz közeli, az intézmény és a tanszék által támogatott, a tanár felkészültségéhez mért módszer; a váltásnak tehetetlensége van. */
/**
 * Valós oktató módszere: a tanszéke többségi gyakorlata. Egyetlen kivétel: ha a dokumentált szakmai profilja egyértelműen (legalább 70 ponttal) a történetileg
 * informált előadásmód mellett áll, a módszere a historikus előadói gyakorlat. Más módszert a program valós személyhez nem rendel: abból például, hogy valaki
 * hangversenyen rögtönöz, nem következik, hogy rögtönzésközpontú módszerrel tanít.
 */
export const DOC_METHOD_MIN = 0.7;
export function docMethod(t: P): 'hip' | null { const h = t.q ? t.ap?.[AD.hip] ?? 0 : 0; return h >= DOC_METHOD_MIN ? 'hip' : null; }
export function chooseMethods(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'staff:' + i.id), y = yearOf(m), ms = Object.values(m.methods).filter((x) => available(m, x, y) || (i.pol.methods[x.id] ?? 0) > 0), T = teachersOf(m, i);
  for (const t of T) {
    if (t.q) continue; const tt = t.t!, pos = posOf(m, t), d = deptOf(i, t.dept), cur = tt.method;
    const u = (x: typeof ms[number]): number => { const sup = i.pol.methods[x.id] ?? 0, dsup = d?.method === x.id ? 0.12 : 0, lack = Math.max(0, x.need - t.sk[SK.ped]); return 1.2 * (1 - pdist(pos, mpos(x)) * 1.6) + (sup === 2 ? 0.18 : sup === 1 ? 0.08 : 0) + dsup - 1.2 * lack + (x.id === cur ? 0.2 + 0.25 * (t.tr[TR.trad] - 0.3) : 0) + (x.id === 'hip' && t.ap?.[AD.hip] != null ? 0.3 * (t.ap[AD.hip]! - 0.5) : x.id === 'impro' && t.ap?.[AD.improv] != null ? 0.3 * (t.ap[AD.improv]! - 0.5) : 0) + (x.pos[5] > 0.75 ? 0.3 * (i.infra.digital - 0.5) : 0); };
    let best = m.methods[cur] ?? m.methods.master, bu = u(best); for (const x of ms) { const v = u(x) + r.n(0, 0.03); if (v > bu) { best = x; bu = v; } }
    if (best.id !== cur && (t.you ? false : r.bool(0.5))) { tt.method = best.id; tt.mexp = 0; note(m, t, `Új módszerre tért át: ${best.name}.`); acc(i, 'methodSwitch'); }
  }
  // Valós személyről a program nem állít módszertani választást: nála a tanszék generált oktatóinak többségi gyakorlata érvényes
  // (ennek híján az intézményé), átállási veszteség nélkül.
  const modal = (L: P[]): string | null => { const c: Record<string, number> = {}; for (const t of L) c[t.t!.method] = (c[t.t!.method] ?? 0) + 1; const e = Object.entries(c).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]; return e ? e[0] : null; };
  const G = T.filter((t) => !t.q), all = modal(G) ?? 'master', by = new Map<string, string>();
  for (const t of T) { if (!t.q) continue; const k = t.dept ?? ''; if (!by.has(k)) by.set(k, modal(G.filter((x) => x.dept === t.dept)) ?? all); const dm = docMethod(t), mth = dm && ms.some((x) => x.id === dm) ? dm : by.get(k)!; if (t.t!.method !== mth) { t.t!.method = mth; t.t!.mexp = Math.max(t.t!.mexp ?? 0, 24); } }
}
/** Az álláspontok lassú elmozdulása (csak generált oktatóknál): a tanszéki társak, az intézményi szabályok és a jó eredmények felé. */
function driftPositions(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'staff:' + i.id);
  for (const d of liveDepts(i)) {
    const T = teachersOf(m, i).filter((t) => t.dept === d.id); if (!T.length) continue;
    const mean = new Array(NPD).fill(0); let w = 0; for (const t of T) { const k = 0.2 + influence(t), p = posOf(m, t); for (let j = 0; j < NPD; j++) mean[j] += k * p[j]; w += k; } for (let j = 0; j < NPD; j++) mean[j] /= w;
    for (const t of T) { if (t.q || !t.pos) continue; const open = 0.03 + 0.07 * t.tr[TR.coop] * (1 - 0.5 * t.tr[TR.trad]); for (let j = 0; j < NPD; j++) t.pos[j] = Math.round(c01(t.pos[j] + open * (mean[j] - t.pos[j]) + 0.03 * (i.pos[j] - t.pos[j]) + r.n(0, 0.012)) * 1000) / 1000; }
    // a tanszék vonala: a generált tagok befolyással súlyozott átlaga felé mozdul; valós személyek a vonalon állnak, ezért nem térítik el
    const G = T.filter((t) => (!t.q && t.pos) || (t.q && knownCount(t.ap) >= 3)); if (G.length) { const gm = new Array(NPD).fill(0); let gw = 0; for (const t of G) { const k = 0.2 + influence(t), tp = posOf(m, t); for (let j = 0; j < NPD; j++) gm[j] += k * tp[j]; gw += k; } const share = G.length / T.length; for (let j = 0; j < NPD; j++) d.pos[j] = Math.round(c01(d.pos[j] + 0.35 * share * (gm[j] / gw - d.pos[j])) * 1000) / 1000; }
  }
}
/** Szakmai viszonyok egy tanszéken belül: a közeli álláspont és a közös munka közelít, a távoli álláspont és a rivalizálás távolít. Két valós személy között nincs viszony. */
function relations(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'staff:' + i.id);
  for (const d of liveDepts(i)) {
    const T = teachersOf(m, i).filter((t) => t.dept === d.id);
    for (const a of T) {
      if (a.q && r.bool(0.5)) continue; const n = Math.min(3, T.length - 1);
      for (let k = 0; k < n; k++) { const b = r.pick(T); if (b.id === a.id || (a.q && b.q)) continue; const dist = pdist(posOf(m, a), posOf(m, b)), coop = ((a.q ? 0.5 : a.tr[TR.coop]) + (b.q ? 0.5 : b.tr[TR.coop])) / 2, rival = a.t!.rank === b.t!.rank && !a.q && !b.q && a.tr[TR.amb] > 0.65 && b.tr[TR.amb] > 0.65 ? 5 : 0; const aff = affinity(apOf(a), apOf(b)); shiftRel(a, b, (0.28 - dist) * 30 * (0.6 + coop) + (aff == null ? 0 : 12 * (aff - 0.6)) - rival + r.n(0, 3)); }
      pruneRel(m, a);
    }
  }
}
const SCHOOL_COL = 4;
/**
 * Pedagógiai iskolák (áramlatok): az intézmény generált oktatóinak csoportjai a pedagógiai térben (csoportosítás a befolyásos, egymástól távol
 * álló oktatók körül, néhány finomító lépéssel). Valós személy nem tagja és nem vezetője iskolának: róla a program nem állít pedagógiai
 * hovatartozást; ő a tanszéke vonalán áll.
 */
export function updateSchools(m: MWorld, i: Inst): void {
  const G = teachersOf(m, i).filter((t) => !t.q && t.pos && t.t!.rank < 4), old = i.schools; for (const t of teachersOf(m, i)) delete t.t!.school;
  if (G.length < 6) { i.schools = []; return; }
  const k = clamp(Math.round(G.length / 10), 2, SCHOOL_COL), byInf = [...G].sort((a, b) => influence(b) - influence(a) || (a.id < b.id ? -1 : 1)), cand = byInf.slice(0, Math.max(k, Math.ceil(G.length * 0.4)));
  // magok: a legnagyobb befolyású oktató, majd azok, akik befolyásosak és a már kiválasztottaktól a legtávolabb állnak
  const seeds: P[] = [cand[0]];
  while (seeds.length < k) { let best: P | null = null, bv = 0.05; for (const t of cand) { if (seeds.includes(t)) continue; const v = Math.min(...seeds.map((s) => pdist(s.pos!, t.pos!))) * (0.5 + influence(t)); if (v > bv) { bv = v; best = t; } } if (!best) break; seeds.push(best); }
  let cent = seeds.map((s) => s.pos!.slice()), groups: P[][] = [];
  const assign = (heads?: P[]): void => { groups = cent.map(() => []); for (const t of G) { let bi = 0, bd = 9; cent.forEach((c, j) => { const dd = pdist(c, t.pos!) - (heads?.[j] ? 0.0008 * relOf(t, heads[j]) : 0); if (dd < bd) { bd = dd; bi = j; } }); groups[bi].push(t); } };
  const centre = (g: P[], fall: number[]): number[] => { if (!g.length) return fall; const c = new Array(NPD).fill(0); for (const t of g) for (let j = 0; j < NPD; j++) c[j] += t.pos![j] / g.length; return c; };
  for (let it = 0; it < 3; it++) { assign(); cent = groups.map((g, j) => centre(g, cent[j])); }
  // a túl kicsi csoport nem iskola: tagjai a legközelebbi áramlathoz tartoznak
  const min = Math.max(2, Math.round(G.length * 0.06)); cent = cent.filter((_, j) => groups[j].length >= min); if (!cent.length) { i.schools = []; return; }
  assign(); const heads = groups.map((g) => [...g].sort((a, b) => influence(b) - influence(a) || (a.id < b.id ? -1 : 1))[0]); assign(heads);
  const out: School[] = [], y = yearOf(m), top = (g: P[]): P => [...g].sort((a, b) => influence(b) - influence(a) || (a.id < b.id ? -1 : 1))[0], lead = new Set(groups.filter((g) => g.length >= 2).map((g) => top(g).id));
  groups.forEach((g, j) => {
    if (g.length < 2) return; const pos = centre(g, cent[j]), head = top(g), share = Math.round((g.length / G.length) * 1000) / 1000;
    // folytonosság: ugyanaz a vezető ugyanazt az iskolát vezeti tovább; vezető nélkül maradt iskolát a hozzá legközelebb álló csoport visz tovább a régi néven
    const prev = old.find((s) => s.head === head.id) ?? old.find((s) => !lead.has(s.head ?? '') && pdist(s.pos, pos) < 0.07 && !out.some((o) => o.id === s.id)), name = prev?.name ?? schoolName(head, [...out.map((o) => o.name), ...old.map((o) => o.name)]);
    const sc: School = { id: prev?.id ?? uid(m, 's'), name, head: head.id, pos: pos.map((x) => Math.round(x * 1000) / 1000), share, since: prev?.since ?? y, hist: [...(prev?.hist ?? []), Math.round(share * 100)].slice(-60) };
    for (const t of g) t.t!.school = sc.id; out.push(sc);
    if (!prev && old.length && i.id === m.focus && g.length >= 4) chron(m, 'reform', `Új pedagógiai iskola körvonalazódik ${i.short} oktatói között: ${name} (${plabel(pos)}), ${head.name} körül, ${g.length} oktatóval.`, { inst: i.id, who: [head.id], w: 0.5 });
  });
  i.schools = out.sort((a, b) => b.share - a.share);
}
/** Az iskola neve a vezetőjéről (az iskola élén mindig generált szereplő áll); a jellegét a profilból képzett címke írja le. */
function schoolName(head: P, taken: string[]): string {
  const base = `${surname(head.name, head.home)}-kör`; if (!taken.includes(base)) return base; const full = `${head.name} köre`; let n = full; for (let k = 2; taken.includes(n); k++) n = `${full} (${k}.)`; return n;
}
/** Az oktatói kar éves lépése minden intézményben (augusztus végén, a tanévkezdés előtt). */
export function staffYear(m: MWorld): void {
  const L = liveInsts(m);
  for (const i of L) movements(m, i);
  for (const i of [...L].sort((a, b) => b.prestige - a.prestige || (a.id < b.id ? -1 : 1))) hire(m, i);
  for (const i of L) { profilesYear(m, i); chooseMethods(m, i); driftPositions(m, i); relations(m, i); updateSchools(m, i); updateProfile(m, i); }
  void staffcount; void inst; void deptForMajor;
}
