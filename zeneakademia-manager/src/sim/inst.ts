/**
 * Intézmények felépítése a kezdőnapra: dokumentált adatok (név, város, alapítás éve, vezető, oktatók, egykori hallgatók) és
 * a játékmodell kiinduló értékei (létszám, pedagógiai kultúra, presztízs, termek, pénzügyek). Az utóbbiak modellfeltevések:
 * a felület és a dokumentáció külön jelöli őket, és a szimuláció az első naptól elmozdítja.
 */
import { type Rng, clamp, dexp } from '../engine/index.ts';
import { type RealInst, type RealPerson, REAL_INSTS, leaderIn, pupilsOf, rosterIn } from '../data/db.ts';
import { AR, DEPTS, MAJOR_HU, NAR, NPD, PD, PROG_YEARS, SK, c01, type DeptDef, type Major, type Prog } from './dims.ts';
import { deptFor, liveDepts, rngOf, teachersOf, studentsOf, influence } from './core.ts';
import { econOf } from './context.ts';
import { addReal, audition, enroll, makeStudent, makeTeacher } from './people.ts';
import { ABROAD } from './names.ts';
import type { Dept, Inst, Infra, MWorld, P, Policy } from './types.ts';

/** A játékmodell kiinduló értékei intézményenként. Mind modellfeltevés (est), nem dokumentált adat. */
export interface InstModel { id: string; short: string; /** hallgatói létszám ma */ size: number; prestige: number; priv?: boolean; /** pedagógiai kultúra (PDIMS sorrendje) */ pos: number[]; halls: [string, number][]; depts: string; /** a külföldi hallgatók aránya ma */ intl: number }
const BASE = 'key str wnd voc cnd cmp mus ped chm';
export const MODELS: InstModel[] = [
  { id: 'lfze', short: 'Zeneakadémia', size: 850, prestige: 0.72, pos: [0.3, 0.36, 0.3, 0.3, 0.4, 0.72, 0.45, 0.38, 0.4, 0.5], halls: [['Nagyterem', 1000], ['Solti Terem', 300]], depts: BASE + ' chu flk jaz ear', intl: 0.18 },
  { id: 'mdw', short: 'mdw Bécs', size: 3000, prestige: 0.82, pos: [0.36, 0.36, 0.36, 0.32, 0.46, 0.6, 0.62, 0.42, 0.42, 0.58], halls: [['Hangversenyterem', 500], ['Kamaraterem', 200]], depts: BASE + ' chu jaz ear', intl: 0.42 },
  { id: 'moz', short: 'Mozarteum', size: 1700, prestige: 0.74, pos: [0.34, 0.38, 0.38, 0.34, 0.46, 0.62, 0.66, 0.42, 0.42, 0.56], halls: [['Nagyterem', 800], ['Kamaraterem', 200]], depts: BASE + ' chu ear', intl: 0.5 },
  { id: 'ram', short: 'RAM London', size: 800, prestige: 0.82, pos: [0.46, 0.46, 0.5, 0.42, 0.52, 0.76, 0.76, 0.56, 0.56, 0.56], halls: [['Hangversenyterem', 400], ['Kamaraterem', 150]], depts: BASE + ' jaz ear', intl: 0.5 },
  { id: 'rcm', short: 'RCM London', size: 900, prestige: 0.82, pos: [0.44, 0.46, 0.5, 0.4, 0.52, 0.76, 0.76, 0.56, 0.54, 0.56], halls: [['Hangversenyterem', 450], ['Kamaraterem', 150]], depts: BASE + ' ear', intl: 0.5 },
  { id: 'juil', short: 'Juilliard', size: 850, prestige: 0.92, priv: true, pos: [0.46, 0.42, 0.46, 0.38, 0.34, 0.92, 0.78, 0.58, 0.52, 0.4], halls: [['Hangversenyterem', 900], ['Kamaraterem', 250]], depts: BASE + ' jaz ear', intl: 0.35 },
  { id: 'curtis', short: 'Curtis', size: 160, prestige: 0.9, priv: true, pos: [0.32, 0.4, 0.32, 0.28, 0.22, 0.98, 0.72, 0.42, 0.36, 0.36], halls: [['Hangversenyterem', 250]], depts: 'key str wnd voc cnd cmp', intl: 0.4 },
  { id: 'cnsmdp', short: 'Párizsi Conservatoire', size: 1300, prestige: 0.86, pos: [0.42, 0.32, 0.3, 0.42, 0.32, 0.9, 0.52, 0.46, 0.4, 0.4], halls: [['Hangversenyterem', 400], ['Kamaraterem', 200]], depts: BASE + ' jaz ear', intl: 0.2 },
  { id: 'mosc', short: 'Moszkvai Konzervatórium', size: 1500, prestige: 0.84, pos: [0.2, 0.26, 0.2, 0.22, 0.22, 0.86, 0.36, 0.26, 0.26, 0.3], halls: [['Nagyterem', 1700], ['Kisterem', 430]], depts: BASE, intl: 0.12 },
  { id: 'hmt', short: 'HMT Lipcse', size: 1200, prestige: 0.68, pos: [0.36, 0.4, 0.42, 0.36, 0.5, 0.58, 0.52, 0.44, 0.46, 0.62], halls: [['Nagyterem', 430], ['Kamaraterem', 150]], depts: BASE + ' chu jaz ear', intl: 0.3 },
  { id: 'udk', short: 'UdK Berlin', size: 1500, prestige: 0.74, pos: [0.56, 0.5, 0.56, 0.54, 0.6, 0.6, 0.62, 0.56, 0.6, 0.66], halls: [['Hangversenyterem', 1000], ['Kamaraterem', 200]], depts: BASE + ' chu jaz ear', intl: 0.35 },
  { id: 'siba', short: 'Sibelius-akadémia', size: 1400, prestige: 0.76, pos: [0.6, 0.6, 0.66, 0.62, 0.72, 0.6, 0.6, 0.72, 0.7, 0.72], halls: [['Hangversenyterem', 700], ['Kamaraterem', 250]], depts: BASE + ' chu flk jaz ear', intl: 0.15 },
  { id: 'chopin', short: 'Chopin Egyetem', size: 1000, prestige: 0.66, pos: [0.28, 0.32, 0.28, 0.28, 0.34, 0.72, 0.4, 0.36, 0.36, 0.44], halls: [['Hangversenyterem', 480], ['Kamaraterem', 150]], depts: BASE + ' chu jaz', intl: 0.1 },
  { id: 'hamu', short: 'HAMU Prága', size: 420, prestige: 0.62, pos: [0.34, 0.36, 0.34, 0.32, 0.42, 0.66, 0.42, 0.38, 0.4, 0.5], halls: [['Hangversenyterem', 200]], depts: BASE + ' jaz', intl: 0.14 },
  { id: 'nec', short: 'NEC Boston', size: 800, prestige: 0.76, priv: true, pos: [0.52, 0.5, 0.54, 0.56, 0.56, 0.72, 0.72, 0.56, 0.58, 0.52], halls: [['Hangversenyterem', 1000], ['Kamaraterem', 250]], depts: BASE + ' jaz ear', intl: 0.4 },
  { id: 'geidai', short: 'Tokiói Művészeti Egyetem', size: 1200, prestige: 0.7, pos: [0.34, 0.34, 0.26, 0.34, 0.36, 0.84, 0.36, 0.52, 0.38, 0.36], halls: [['Hangversenyterem', 1100]], depts: BASE + ' flk ear', intl: 0.06 },
];
export const modelOf = (id: string): InstModel | undefined => MODELS.find((x) => x.id === id);
/** A létszám becslése az intézmény korából: az alapítástól fokozatosan éri el a mai méretet. */
export const sizeAt = (X: InstModel, founded: number, y: number): number => Math.max(24, Math.round(X.size * clamp(0.06 + 0.94 * (1 - dexp(-(y - founded) / 35)), 0.06, 1)));
/** A pedagógiai kultúra korábbi kezdőpontokon hagyományosabb: a mai becslés eltolása a kezdőév távolsága szerint. */
export function eraPos(pos: readonly number[], y: number): number[] {
  const d = clamp((2026 - y) / 150, 0, 1), w = [0.2, 0.2, 0.2, 0.2, 0.2, 0, 0.15, 0.32, 0.2, 0.15];
  return pos.map((x, k) => Math.round(c01(x - w[k] * d) * 1000) / 1000);
}
/** Kiinduló szabályok a pedagógiai profilból: a kultúra és a tanterv így a kezdőnapon összhangban van. */
/** A vezetői megbízás korszakonként: a 20. század közepéig hosszú, sokszor megújított megbízások, később rövidebb ciklusok (modellfeltevés). */
export const termsAt = (year: number): { term: number; maxTerms: number } => (year < 1945 ? { term: 6, maxTerms: 4 } : year < 1990 ? { term: 5, maxTerms: 3 } : { term: 4, maxTerms: 2 });
export function policyFrom(pos: readonly number[], iso: string, priv: boolean, seats: number, year = 2026): Policy {
  const g = pos[PD.integ] - 0.5, k = pos[PD.creat], b = pos[PD.breadth] - 0.5, a = pos[PD.auton] - 0.5, cur = new Array(NAR).fill(0);
  cur[AR.main] = 0.34 - 0.06 * g - 0.05 * (k - 0.5); cur[AR.chamber] = 0.1 + 0.08 * b; cur[AR.orch] = 0.1; cur[AR.theory] = 0.14; cur[AR.history] = 0.1;
  cur[AR.improv] = 0.02 + 0.12 * Math.max(0, k - 0.3); cur[AR.comp] = 0.02 + 0.07 * Math.max(0, k - 0.3); cur[AR.pedag] = 0.06 + 0.06 * b; cur[AR.free] = Math.max(0.02, 0.06 + 0.1 * a);
  const s = cur.reduce((x, y) => x + y, 0), w = [0.46 - 0.12 * k, 0.34, 0.12, 0.08 + 0.12 * k], ws = w.reduce((x, y) => x + y, 0), E = econOf(iso), t = pos[PD.tech], al = [0.2, 0.3, 0.06 + 0.14 * t, 0.1, 0.18, 0.06 + 0.1 * pos[PD.intl]], als = al.reduce((x, y) => x + y, 0);
  return { cur: cur.map((x) => Math.round((x / s) * 1000) / 1000), lesson: Math.round((60 + 40 * pos[PD.select]) / 5) * 5,
    adm: { thr: Math.round((0.37 + 0.19 * pos[PD.select]) * 1000) / 1000, w: w.map((x) => Math.round((x / ws) * 100) / 100), intl: Math.round((0.04 + 0.5 * pos[PD.intl]) * 100) / 100, fee: priv ? 0.9 : E.state > 0.8 ? 0.15 : 0.6, seats },
    exam: { strict: Math.round(clamp(0.3 + 0.5 * pos[PD.select] * (1 - 0.5 * a), 0.1, 0.95) * 100) / 100, jury: 0.2, dipl: [pos[PD.breadth] > 0.6, k > 0.6, false] },
    mc: Math.round(2 + 10 * pos[PD.intl]), exch: Math.round((0.01 + 0.1 * pos[PD.intl]) * 100) / 100, tuition: E.fee, schol: priv ? 0.14 : 0.05, pay: 1, alloc: al.map((x) => Math.round((x / als) * 100) / 100), methods: {}, ...termsAt(year),  };
}
function makeInfra(X: InstModel, size: number, y: number, r: Rng): Infra {
  const sc = clamp(size / X.size, 0.15, 1), old = clamp((2026 - y) / 150, 0, 1);
  return { halls: X.halls.slice(0, sc < 0.3 ? 1 : X.halls.length).map(([name, seats]) => ({ name, seats: Math.round(seats * (sc < 0.3 ? 0.4 : 1)), cond: Math.round(r.range(0.6, 0.85) * 100) / 100 })),
    rooms: Math.max(4, Math.round(size / 7.5)), roomCond: Math.round(r.range(0.55, 0.8) * 100) / 100, instrN: Math.round(r.range(0.85, 1.05) * 100) / 100, instr: Math.round(r.range(0.55, 0.78) * 100) / 100,
    lib: Math.round(clamp(r.range(0.5, 0.75) - 0.2 * old, 0.15, 1) * 100) / 100, digital: Math.round(clamp(y < 1985 ? 0 : (y - 1985) / 60 + r.range(0, 0.15), 0, 0.75) * 100) / 100, build: Math.round(r.range(0.55, 0.8) * 100) / 100, projects: [] };
}
/** Tanszékek a kezdőnapra: az alapkészletből azok, amelyek a kezdőévben már jellemzők és elég hallgatójuk van; a többiek szakjai a kar első tanszékéhez kerülnek. */
export function makeDepts(ids: string[], pos: readonly number[], y: number, size: number, founded: number): Dept[] {
  const out: Dept[] = [], defs = DEPTS.filter((d) => ids.includes(d.id) && (d.from ?? 0) <= y), orphans: DeptDef[] = [];
  for (const d of defs) { if (d.id === 'chm' ? size >= 250 : d.share * size >= 9 || d.id === 'key') out.push({ id: d.id, name: d.name, majors: [...d.majors], fac: d.fac, head: null, share: d.share, pos: lean(pos, d), founded: Math.max(founded, d.from ?? founded) }); else orphans.push(d); }
  for (const d of orphans) { const host = out.find((x) => x.fac === d.fac) ?? out[0]; host.majors.push(...d.majors.filter((x) => !host.majors.includes(x))); host.share += d.share; }
  const s = out.reduce((a, d) => a + d.share, 0) || 1; for (const d of out) d.share = Math.round((d.share / s) * 1000) / 1000;
  return out;
}
export const lean = (pos: readonly number[], d: Pick<DeptDef, 'lean'>): number[] => pos.map((x, k) => Math.round(c01(x + ((d.lean as Record<string, number>)[Object.keys(PD)[k]] ?? 0)) * 1000) / 1000);
const emptyBudget = () => ({ state: 0, tuition: 0, found: 0, donors: 0, concerts: 0, grants: 0, other: 0, pay: 0, admin: 0, schol: 0, instr: 0, maint: 0, digital: 0, library: 0, prod: 0, intl: 0, invest: 0, interest: 0 });
export { emptyBudget };

/** Egy dokumentált intézmény váza a kezdőnapra (emberek nélkül). */
export function makeInst(m: MWorld, R: RealInst, X: InstModel, y: number, focus: boolean): Inst {
  const r = rngOf(m, 'build:' + X.id), size = sizeAt(X, R.founded, y), pos = eraPos(X.pos, y), E = econOf(R.iso);
  const nS = focus ? Math.min(size, 900) : clamp(Math.round(size * 0.12), Math.min(size, 36), 150), staff = Math.max(6, Math.round(size / 5.6)), nT = focus ? Math.min(staff, 230) : clamp(Math.round(staff * 0.3), Math.min(staff, 14), 64);
  const young = y - R.founded < 25 ? 0.1 : 0, seats = Math.round(size / 3.1);
  const i: Inst = { id: X.id, name: R.n, short: X.short, city: R.city, iso: R.iso, founded: R.founded, q: R.q, est: true, ...(X.priv ? { priv: true } : {}), ws: size / nS, wt: staff / nT,
    rector: null, rectorSince: m.day, rectorTerms: 1, nextRector: 0, vices: { edu: null, art: null, intl: null }, deans: {}, depts: makeDepts(X.depts.split(' '), pos, y, size, R.founded), senate: [], senateUntil: 0,
    pol: policyFrom(pos, R.iso, !!X.priv, seats, y), infra: makeInfra(X, size, y, r), fin: { cash: 0, debt: 0, endow: 0, cur: emptyBudget(), last: null, hist: [] },
    pos: [...pos], pos0: [...pos], schools: [], partners: [], prestige: Math.round(clamp(X.prestige - young, 0.2, 0.97) * 1000) / 1000, quality: Math.round((0.58 + 0.15 * clamp(X.prestige - young, 0.2, 0.97)) * 1000) / 1000, ssat: 0.62, tsat: 0.62, adminQ: { study: 0.6, fin: 0.6 }, norm: 0, wage: E.wage, cur: E.cur,
    proposals: [], elections: [], ser: {}, serFrom: y, students: [], teachers: [], seq: 1, acc: {} };
  i.pol.adm.intl = Math.round(clamp(X.intl * (y < 1950 ? 0.4 : y < 1990 ? 0.6 : 1), 0.02, 0.7) * 100) / 100;
  for (const f of new Set(i.depts.map((d) => d.fac))) i.deans[f] = null;
  return i;
}
/** Külföldi vagy hazai származás sorsolása az intézmény nemzetközi arányából. */
export function homeOf(r: Rng, i: Inst, share: number): string { if (!r.bool(share)) return i.iso; const l = ABROAD.filter((x) => x !== i.iso); return r.pick(l); }
const pickMajor = (r: Rng, d: Dept): Major => (d.majors.length ? r.weighted(d.majors, (x) => (['piano', 'violin', 'voice', 'cello', 'flute', 'clarinet'].includes(x) ? 3 : ['viola', 'trumpet', 'horn', 'organ', 'perc', 'oboe', 'guitar', 'conducting', 'choir', 'composition', 'musicology', 'pedagogy'].includes(x) ? 1.6 : 1))! : 'piano');
export { pickMajor };
/** A tanszék, amelyhez a szak tartozik; ha az intézményben nincs ilyen, a legközelebbi (azonos kar, különben az első). */
export function deptForMajor(i: Inst, major: Major): Dept { const d = deptFor(i, major); if (d) return d; const def = DEPTS.find((x) => x.majors.includes(major)), l = liveDepts(i); return l.find((x) => x.fac === def?.fac) ?? l[0]; }

/** Ennyi tanítási hónapot végzett el a hallgató a mostani képzése előtt (alapképzés: 3 év, mesterképzés: további 2 év). */
export const PRIOR: Record<Prog, number> = { BA: 0, MA: 30, DLA: 50 };
/**
 * A kezdő névsor: a dokumentált oktatók és hallgatók (az adott évre érvényes vagy becsült időszakkal), a hiányzók generált szereplők.
 * A vezető a dokumentált rektor vagy igazgató, ha a forrás megnevezi; különben a legnagyobb tekintélyű oktató.
 */
export function populate(m: MWorld, i: Inst, R: RealInst, y: number, focus: boolean): { realT: number; realS: number; leader: RealPerson | null } {
  const r = rngOf(m, 'build:' + i.id), nT = Math.round((sizeAt(modelOf(i.id)!, R.founded, y) / 5.6) / i.wt), nS = Math.round(sizeAt(modelOf(i.id)!, R.founded, y) / i.ws), ro = rosterIn(R, y), L = leaderIn(R, y);
  const byFame = (a: { p: RealPerson }, b: { p: RealPerson }): number => (b.p.sl ?? 0) - (a.p.sl ?? 0) || (a.p.q < b.p.q ? -1 : 1);
  const realT = ro.teachers.sort(byFame).slice(0, focus ? nT : Math.max(3, Math.round(nT * 0.6))), realS = ro.students.sort(byFame).slice(0, focus ? Math.round(nS * 0.3) : Math.round(nS * 0.25));
  if (L && !realT.some((x) => x.p.q === L.p.q)) realT.unshift({ p: L.p, s: { from: y, to: y, dated: true, est: false } });
  const put = (p: P): void => { const d = deptForMajor(i, p.major); p.dept = d.id; if (!d.majors.includes(p.major) && d.majors.length) p.major = p.q ? p.major : d.majors[0]; (p.kind === 'teacher' ? i.teachers : i.students).push(p.id); };
  // egy valós személy egyszer szerepel a világban: akit a források ugyanarra az évre két intézményhez (vagy oktatóként és hallgatóként is) kötnek,
  // az ott marad, ahová előbb került (a kiemelt intézmény névsora készül el elsőként)
  const have = new Set(Object.values(m.people).map((p) => p.q).filter(Boolean)), fresh = (q: string): boolean => (have.has(q) ? false : (have.add(q), true));
  for (const x of realT) if (fresh(x.p.q)) put(addReal(m, x.p, i, 'teacher', y, pupilsOf(x.p.q).length, R.iso));
  for (const x of realS) if (fresh(x.p.q)) put(addReal(m, x.p, i, 'student', y, 0, R.iso));
  // generált oktatók: tanszékenként a hallgatói arány szerint; a kamarazene tanszék tagjai más tanszékek oktatói közül kerülnek ki
  const depts = liveDepts(i), need = Math.max(0, nT - i.teachers.length);
  for (let k = 0; k < need; k++) {
    const cnt = (d: Dept): number => i.teachers.filter((id) => m.people[id].dept === d.id).length, d = depts.filter((x) => x.share > 0).sort((a, b) => cnt(a) / a.share - cnt(b) / b.share)[0] ?? depts[0];
    const p = makeTeacher(m, r, i, pickMajor(r, d), y, homeOf(r, i, i.pol.adm.intl * 0.5), r.int(28, 66), d.pos); p.dept = d.id; i.teachers.push(p.id);
  }
  const chm = depts.find((d) => d.id === 'chm'); if (chm) for (const p of teachersOf(m, i).filter((p) => !p.q && p.sk[SK.ens] > 0.62 && ['key', 'str', 'wnd'].includes(p.dept ?? '')).slice(0, Math.max(2, Math.round(nT * 0.05)))) p.dept = 'chm';
  // generált hallgatók: a mester- és doktori hallgatók is alapképzésről indulnak, a korábbi éveik hozadékát a világépítés bemelegítő lépése adja meg
  const progs: Prog[] = ['BA', 'MA', 'DLA'];
  for (let k = i.students.length; k < nS; k++) {
    const d = r.weighted(depts, (x) => x.share) ?? depts[0], prog = r.weighted(progs, (x) => (x === 'BA' ? 0.56 : x === 'MA' ? 0.36 : y < 1990 ? 0.01 : 0.08))!, yr = r.int(1, PROG_YEARS[prog]);
    // a kezdő hallgatók is felvételin jutottak be: több jelentkezőből a legjobb meghallgatás marad (a túljelentkezés a presztízzsel nő)
    let best: P | null = null, bs = -1; for (let c = 0, n = clamp(Math.round(1.5 + 5 * i.prestige * i.prestige), 1, 7); c < n; c++) { const q = makeStudent(m, r, i, pickMajor(r, d), 'BA', y - (yr - 1) - PRIOR[prog] / 10, homeOf(r, i, i.pol.adm.intl), false), sc = audition(i, q) + r.n(0, 0.035); if (sc > bs) { bs = sc; best = q; } }
    const p = enroll(m, r, best!); p.dept = d.id; const s = p.s!; s.prog = prog; s.year = yr; s.since = m.day - 365 * (yr - 1); s.credits = 60 * (yr - 1); s.gpa = Math.round(r.range(3.2, 4.8) * 10) / 10; s.fee = r.bool(i.pol.adm.fee * (p.home !== i.iso ? 1.6 : 0.7)); s.schol = s.fee ? 0 : Math.round(r.range(0.2, 0.9) * 100) / 100;
    i.students.push(p.id);
  }
  for (const p of studentsOf(m, i)) if (!p.dept) p.dept = deptForMajor(i, p.major).id;
  // vezetés
  const T = teachersOf(m, i), top = (l: P[], f: (p: P) => number): P | undefined => [...l].sort((a, b) => f(b) - f(a) || (a.id < b.id ? -1 : 1))[0];
  const lead = (p: P): number => p.sk[SK.lead] * 0.5 + p.fame * 0.3 + (p.t!.rank >= 3 ? 0.2 : 0) + (p.born < y - 40 ? 0.05 : 0);
  // Csak a dokumentált vezető lehet valós személy a kezdőnapon. Ahol a forrás nem nevez meg vezetőt, ott generált szereplő tölti be a tisztséget:
  // a program nem állít valós személyről olyan kinevezést, amelyet a forrás nem igazol. (A kezdés után a szimuláció bárkit megválaszthat.)
  const G = T.filter((p) => !p.q); if (!G.length) { const d = depts[0], p = makeTeacher(m, r, i, pickMajor(r, d), y, i.iso, r.int(50, 60), d.pos); p.dept = d.id; i.teachers.push(p.id); G.push(p); T.push(p); }
  const rector = (L && T.find((p) => p.q === L.p.q)) || top(G, lead);
  if (rector) { rector.t!.office = 'rector'; rector.t!.rank = 3; i.rector = rector.id; i.rectorSince = m.day - 365 * (L ? Math.max(0, y - (+String(L.r[2]).slice(0, 4) || y)) : r.int(0, 3)); i.rectorTerms = y - (+String(L?.r[2] ?? y).slice(0, 4) || y) > i.pol.term ? 2 : 1; }
  for (const d of depts) { const h = top(G.filter((p) => p.dept === d.id && !p.t!.office), lead); if (h) { h.t!.office = 'head'; h.t!.of = d.id; if (h.t!.rank < 2) h.t!.rank = 2; d.head = h.id; } }
  for (const f of Object.keys(i.deans)) { const c = top(G.filter((p) => !p.t!.office && deptForMajor(i, p.major).fac === f && p.t!.rank >= 2), lead) ?? top(G.filter((p) => !p.t!.office), lead); if (c) { c.t!.office = 'dean'; c.t!.of = f; i.deans[f] = c.id; } }
  for (const v of Object.keys(i.vices)) { if (T.length < 12 && v !== 'edu') continue; const c = top(G.filter((p) => !p.t!.office && p.t!.rank >= 2), (p) => lead(p) + (v === 'art' ? p.fame * 0.3 : v === 'intl' ? p.sk[SK.net] * 0.3 : p.sk[SK.ped] * 0.3)); if (c) { c.t!.office = 'vice'; c.t!.of = v; i.vices[v] = c.id; } }
  for (const p of T) p.fame = Math.round(Math.max(p.fame, p.t!.office === 'rector' ? 0.3 : 0) * 1000) / 1000;
  void influence; void MAJOR_HU; void NPD;
  return { realT: realT.length, realS: realS.length, leader: L?.p ?? null };
}
export const realInstsAt = (y: number): typeof REAL_INSTS => REAL_INSTS.filter((x) => x.founded <= y && modelOf(x.id));
