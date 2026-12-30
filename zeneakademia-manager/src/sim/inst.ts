/**
 * Intézmények felépítése a kezdőnapra: dokumentált adatok (név, város, alapítás éve, vezető, oktatók, egykori hallgatók) és
 * a játékmodell kiinduló értékei (létszám, pedagógiai kultúra, presztízs, termek, pénzügyek). Az utóbbiak modellfeltevések:
 * a felület és a dokumentáció külön jelöli őket, és a szimuláció az első naptól elmozdítja.
 */
import { type Rng, clamp, dexp, ymd } from '../engine/index.ts';
import { type RealInst, type RealPerson, type RecMeta, REAL_INSTS, docRows, leaderIn, person, pupilsOf, recMeta, rosterIn } from '../data/db.ts';
import { type RUnit, factYear, figureNear, foundedLater, headTitleIn, musicStart, nameIn, sizeAnchors, structureIn } from '../data/research.ts';
import { AR, DEPTS, MAJOR_HU, NAR, NPD, PD, PROG_YEARS, SK, c01, type DeptDef, type Major, type Prog } from './dims.ts';
import { deptFor, liveDepts, rngOf, teachersOf, studentsOf, influence } from './core.ts';
import { econOf } from './context.ts';
import { repDefault } from './adims.ts';
import { addReal, audition, enroll, mainMajor, makeStudent, makeTeacher } from './people.ts';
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
/** Korszaktényező a dokumentált létszám nélküli időszakok becsléséhez: a zenei felsőoktatás a 20. században sokszorosára nőtt, ezért a 19. századi intézmény az életkorától függetlenül is kisebb, mint a mai (1875: 0,35; 2000-től 1). */
const era = (y: number): number => clamp(0.35 + (0.65 * (y - 1875)) / 125, 0.3, 1);
const growth = (founded: number, y: number): number => clamp(0.06 + 0.94 * (1 - dexp(-(y - founded) / 35)), 0.06, 1);
/**
 * A hallgatói létszám a kezdőévben. Dokumentált létszámadat (kutatási réteg) nélkül becslés az intézmény korából: az alapítástól fokozatosan éri el a mai, becsült méretet.
 * Ahol van dokumentált létszám, a növekedési görbe átmegy a dokumentált értékeken; két dokumentált év között a kettő közti arányos átmenet érvényes.
 */
export function sizeAt(X: InstModel, founded: number, y: number): number {
  const f0 = Math.max(founded, musicStart(X.id) ?? founded), A = sizeAnchors(X.id, X.size).filter((a) => a.year >= founded && a.value > 0), gr = (t: number): number => growth(f0, t) * era(t);
  if (!A.length) return Math.max(24, Math.round(X.size * gr(y)));
  const hi = A.findIndex((a) => a.year >= y), g = (a: { year: number; value: number }): number => (a.value * gr(y)) / gr(a.year);
  // az első támpont előtt és az utolsó után a növekedési görbe arányával; két támpont között egyenes arányú átmenettel
  const v = hi === 0 ? g(A[0]) : hi < 0 ? g(A[A.length - 1]) : A[hi - 1].value + ((A[hi].value - A[hi - 1].value) * (y - A[hi - 1].year)) / (A[hi].year - A[hi - 1].year);
  return Math.max(24, Math.round(v));
}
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
    mc: Math.round(2 + 10 * pos[PD.intl]), exch: Math.round((0.01 + 0.1 * pos[PD.intl]) * 100) / 100, tuition: E.fee, schol: priv ? 0.14 : 0.05, pay: 1, alloc: al.map((x) => Math.round((x / als) * 100) / 100), methods: {}, ...termsAt(year), rep: repDefault(year) };
}
function makeInfra(X: InstModel, size: number, y: number, r: Rng): Infra {
  const sc = clamp(size / X.size, 0.15, 1), old = clamp((2026 - y) / 150, 0, 1);
  return { halls: X.halls.slice(0, sc < 0.3 ? 1 : X.halls.length).map(([name, seats]) => ({ name, seats: Math.round(seats * (sc < 0.3 ? 0.4 : 1)), cond: Math.round(r.range(0.6, 0.85) * 100) / 100 })),
    rooms: Math.max(4, Math.round(size / 7.5)), roomCond: Math.round(r.range(0.55, 0.8) * 100) / 100, instrN: Math.round(r.range(0.85, 1.05) * 100) / 100, instr: Math.round(r.range(0.55, 0.78) * 100) / 100,
    lib: Math.round(clamp(r.range(0.5, 0.75) - 0.2 * old, 0.15, 1) * 100) / 100, digital: Math.round(clamp(y < 1985 ? 0 : (y - 1985) / 60 + r.range(0, 0.15), 0, 0.75) * 100) / 100, build: Math.round(r.range(0.55, 0.8) * 100) / 100, projects: [] };
}
/** Tanszékek a kezdőnapra: az alapkészletből azok, amelyek a kezdőévben már jellemzők és elég hallgatójuk van; a többiek szakjai a kar első tanszékéhez kerülnek. */
/**
 * A tanszékek a kezdőnapon. Ahol a kutatási réteg az adott évre dokumentált szervezeti egységeket ad (units), ott azok a tanszékek: a nevük a dokumentált név,
 * a szakjaik a dokumentált szakterületből képzett szakok (a szűkebb egység választ előbb). A felvételi helyekből való részesedés, a kar és a pedagógiai irány
 * modellérték: a szakok sablonbeli súlyából és a megfelelő tanszéktípusból adódik. Amit dokumentált egység nem fed le, azt a játék sablontanszékei viszik.
 */
const GENRE_MAJ = new Set<Major>(['early', 'jazz', 'church', 'folk']), GENRE_T = new Set(['ear', 'jaz', 'chu', 'flk']), facOfType = (t?: string): string | undefined => DEPTS.find((d) => d.id === t)?.fac;
export function makeDepts(ids: string[], pos: readonly number[], y: number, size: number, founded: number, units: RUnit[] = [], minShare = 0, full = false): Dept[] {
  const out: Dept[] = [], defs = DEPTS.filter((d) => ids.includes(d.id) && (d.from ?? 0) <= y), orphans: [DeptDef, Major[], number][] = [], taken = new Set<Major>();
  const w = new Map<Major, number>(), owner = new Map<Major, string>(); for (const d of DEPTS) { const tot = d.majors.reduce((a, x) => a + MAJ_POP(x), 0); for (const mj of d.majors) { w.set(mj, (d.share * MAJ_POP(mj)) / tot); owner.set(mj, d.id); } }
  const small = (share: number): boolean => share * size < 9 || share < minShare, typeOf = (d: Dept): string => d.id.replace(/\d+$/, '');
  if (units.length) {
    // 1. minden szak ahhoz a saját tanszéktípusához tartozó dokumentált egységhez kerül, amelyik megnevezi (több ilyen közül a szűkebb profilúhoz)
    const got = new Map<RUnit, Major[]>(units.map((u) => [u, []])), lost = new Map<RUnit, RUnit>(), own = (u: RUnit): Major[] => u.majors.filter((x) => owner.get(x) === u.dept);
    // (a műfaji szakot az a tanszék is viheti, amelyik a műfaji csoportot befogadja; teljes dokumentált szerkezetnél a több tanszéktípust átfogó, széles egység viszi azt a szakot is, amelyet a típusa szerinti egység nem nevez meg)
    for (const mj of w.keys()) { let c = units.filter((u) => u.majors.includes(mj) && u.dept === owner.get(mj)); let broad = false; if (!c.length && (GENRE_MAJ.has(mj) || full)) { c = units.filter((u) => u.majors.includes(mj) && (GENRE_MAJ.has(mj) || facOfType(u.dept) === facOfType(owner.get(mj)) || !!u.hints?.includes(owner.get(mj)!))); broad = true; } if (!c.length) continue; const win = c.reduce((a, b) => ((broad ? b.majors.length > a.majors.length : own(b).length < own(a).length) ? b : a)); got.get(win)!.push(mj); taken.add(mj); for (const u of c) if (u !== win && !lost.has(u)) lost.set(u, win); }
    // 2. amelyik egységnek jutott szak, tanszék lesz; a túl kicsi a típusa legnagyobb dokumentált tanszékébe olvad; amelyiknek nem jutott (párhuzamos, azonos szakú egység), annak a neve a nyertesével együtt szerepel
    const made = new Map<RUnit, Dept>();
    for (const u of units) { const def = DEPTS.find((d) => d.id === u.dept), mj = got.get(u)!; if (!def || (def.id === 'chm' ? out.some((d) => d.id === 'chm') || size < 250 : !mj.length)) continue;
      let id = def.id, n = 1; while (out.some((d) => d.id === id)) id = def.id + ++n;
      const d: Dept = { id, name: u.name, majors: [...mj], fac: def.fac, head: null, share: mj.reduce((a, x) => a + (w.get(x) ?? 0), 0), pos: lean(pos, def), founded: Math.max(founded, Math.min(y, factYear(u.from) ?? founded)), doc: true }; out.push(d); made.set(u, d); }
    for (const [u, win] of lost) { const d = made.get(win); if (d && !made.has(u) && u.dept === win.dept && own(u).length === own(win).length && own(u).every((x) => win.majors.includes(x)) && !d.name.includes(' / ')) d.name = `${d.name} / ${u.name}`; }
    for (const d of out.filter((x) => x.id !== 'chm' && small(x.share))) { const host = out.filter((x) => x !== d && x.id !== 'chm' && !small(x.share) && typeOf(x) === typeOf(d)).sort((a, b) => b.share - a.share)[0] ?? out.filter((x) => x !== d && x.id !== 'chm' && !small(x.share) && x.fac === d.fac).sort((a, b) => b.share - a.share)[0];
      if (!host) continue; host.majors.push(...d.majors); host.share += d.share; out.splice(out.indexOf(d), 1);
      // a beolvadó dokumentált egység neve a befogadóéval együtt szerepel (legfeljebb három név, hogy a tanszék neve olvasható maradjon)
      if (d.doc && host.doc && host.name.split(' / ').length < 3 && !host.name.split(' / ').includes(d.name)) host.name = `${host.name} / ${d.name}`; }
  }
  // 3. amit dokumentált egység nem fed le: a típus dokumentált tanszékéhez kerül, ha van ilyen; különben a játék sablontanszéke viszi
  for (const d of defs) {
    const rem = d.majors.filter((x) => !taken.has(x)), share = rem.reduce((a, x) => a + (w.get(x) ?? 0), 0);
    if (d.id === 'chm') { if (size >= 250 && !out.some((x) => x.id === 'chm')) out.push({ id: d.id, name: d.name, majors: [], fac: d.fac, head: null, share: 0, pos: lean(pos, d), founded }); continue; }
    if (!rem.length) continue;
    // (műfaji tanszék nem fogad be más szakot, és műfaji szak sem kerül más típusú tanszékhez: a régizene nem a jazz tanszéké)
    const host = out.filter((x) => x.doc && typeOf(x) === d.id).sort((a, b) => b.share - a.share)[0] ?? (full && !GENRE_T.has(d.id) ? out.filter((x) => x.doc && x.fac === d.fac && x.id !== 'chm' && !GENRE_T.has(typeOf(x))).sort((a, b) => b.share - a.share)[0] : undefined);
    if (host) { host.majors.push(...rem); host.share += share; continue; }
    if (share * size >= 9 || (d.id === 'key' && (rem.includes('piano') || !out.length))) out.push({ id: out.some((x) => x.id === d.id) ? d.id + 'x' : d.id, name: d.name, majors: rem, fac: d.fac, head: null, share, pos: lean(pos, d), founded: Math.max(founded, d.from ?? founded) }); else orphans.push([d, rem, share]);
  }
  if (!out.length && orphans.length) { const [d, rem, share] = orphans.shift()!; out.push({ id: d.id, name: d.name, majors: rem, fac: d.fac, head: null, share, pos: lean(pos, d), founded }); }
  for (const [d, rem, share] of orphans) { const plainD = (x: Dept): boolean => x.id !== 'chm' && !GENRE_T.has(x.id.replace(/\d+$/, '')), host = out.find((x) => x.fac === d.fac && plainD(x)) ?? out.find(plainD) ?? out.find((x) => x.fac === d.fac && x.id !== 'chm') ?? out.find((x) => x.id !== 'chm') ?? out[0]; host.majors.push(...rem.filter((x) => !host.majors.includes(x))); host.share += share; }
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
  const young = y - R.founded < 25 ? 0.1 : 0, seats = Math.round(size / 3.1), later = foundedLater(X.id, y), S = structureIn(X.id, y);
  const i: Inst = { id: X.id, name: R.n, short: X.short, city: R.city, iso: R.iso, founded: R.founded, q: R.q, est: true, ...(X.priv ? { priv: true } : {}), ws: size / nS, wt: staff / nT,
    rector: null, rectorSince: m.day, rectorTerms: 1, nextRector: 0, vices: { edu: null, art: null, intl: null }, deans: {}, depts: makeDepts(X.depts.split(' ').filter((d) => !later.has(d)), pos, y, size, R.founded, S.units, focus ? 0 : 1.2 / nT, S.full), senate: [], senateUntil: 0,
    pol: policyFrom(pos, R.iso, !!X.priv, seats, y), infra: makeInfra(X, size, y, r), fin: { cash: 0, debt: 0, endow: 0, cur: emptyBudget(), last: null, hist: [] },
    pos: [...pos], pos0: [...pos], schools: [], partners: [], prestige: Math.round(clamp(X.prestige - young, 0.2, 0.97) * 1000) / 1000, quality: Math.round((0.58 + 0.15 * clamp(X.prestige - young, 0.2, 0.97)) * 1000) / 1000, ssat: 0.62, tsat: 0.62, adminQ: { study: 0.6, fin: 0.6 }, norm: 0, wage: E.wage, cur: E.cur,
    proposals: [], elections: [], ser: {}, serFrom: y, students: [], teachers: [], seq: 1, acc: {} };
  // dokumentált adatok a kutatási rétegből: a külföldi hallgatók aránya (ha a kezdőév közelében ismert), a korabeli név és a vezető korabeli megnevezése
  const fi = figureNear(X.id, 'intl_share_pct', y, 6);
  i.pol.adm.intl = Math.round(clamp(fi ? fi.value / 100 : X.intl * (y < 1950 ? 0.4 : y < 1990 ? 0.6 : 1), 0.02, 0.7) * 100) / 100;
  const dn = nameIn(X.id, y); if (dn && dn.to && /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}]+$/u.test(dn.name)) i.name = dn.name; // a korábbi, latin betűs név; a mai név a magyar megnevezés marad
  const ht = headTitleIn(X.id, y); if (ht && ht !== 'rektor') i.head = ht;
  for (const f of new Set(i.depts.map((d) => d.fac))) i.deans[f] = null;
  return i;
}
/** Külföldi vagy hazai származás sorsolása az intézmény nemzetközi arányából. */
export function homeOf(r: Rng, i: Inst, share: number): string { if (!r.bool(share)) return i.iso; const l = ABROAD.filter((x) => x !== i.iso); return r.pick(l); }
/** A szakok egymáshoz mért népszerűsége egy tanszéken belül (modellérték): a zongora, a hegedű, az ének a legnépesebb szakok. */
const MAJ_POP = (x: Major): number => (['piano', 'violin', 'voice', 'cello', 'flute', 'clarinet'].includes(x) ? 3 : ['viola', 'trumpet', 'horn', 'organ', 'perc', 'oboe', 'guitar', 'conducting', 'choir', 'composition', 'musicology', 'pedagogy'].includes(x) ? 1.6 : 1);
const pickMajor = (r: Rng, d: Dept): Major => (d.majors.length ? r.weighted(d.majors, MAJ_POP)! : 'piano');
export { pickMajor };
/** A tanszék, amelyhez a szak tartozik; ha az intézményben nincs ilyen, a legközelebbi (azonos kar, különben az első). */
export function deptForMajor(i: Inst, major: Major): Dept { const d = deptFor(i, major); if (d) return d; const def = DEPTS.find((x) => x.majors.includes(major)), l = liveDepts(i); return l.find((x) => x.fac === def?.fac) ?? l[0]; }

/** Ennyi tanítási hónapot végzett el a hallgató a mostani képzése előtt (alapképzés: 3 év, mesterképzés: további 2 év). */
export const PRIOR: Record<Prog, number> = { BA: 0, MA: 30, DLA: 50 };
/**
 * A kezdő névsor: a dokumentált oktatók és hallgatók (az adott évre érvényes vagy becsült időszakkal), a hiányzók generált szereplők.
 * A vezető a dokumentált rektor vagy igazgató, ha a forrás megnevezi; különben a legnagyobb tekintélyű oktató.
 */
/** A játék tanszéke a megnevezett dokumentált egység-e (a két párhuzamos egységből összevont tanszék mindkét nevére igaz). */
const sameUnit = (d: Dept, unit: string): boolean => !!d.doc && d.name.split(' / ').some((n) => n.toLowerCase() === unit.toLowerCase());
export function populate(m: MWorld, i: Inst, R: RealInst, y: number, focus: boolean, reserved?: Map<string, string>): { realT: number; realS: number; leader: RealPerson | null } {
  const r = rngOf(m, 'build:' + i.id), nT = Math.round((sizeAt(modelOf(i.id)!, R.founded, y) / 5.6) / i.wt), nS = Math.round(sizeAt(modelOf(i.id)!, R.founded, y) / i.ws), sd = ymd(m.day), ro = rosterIn(R, y), L = leaderIn(R, y, `${String(sd.m).padStart(2, '0')}-${String(sd.d).padStart(2, '0')}`);
  const byFame = (a: { p: RealPerson }, b: { p: RealPerson }): number => (b.p.sl ?? 0) - (a.p.sl ?? 0) || (a.p.q < b.p.q ? -1 : 1);
  // a kutatási rétegben erre az évre dokumentált oktatók és tisztségviselők kerülnek előre (a magasabb beosztásúak elöl), utánuk a Wikidata-alapú névsor az ismertség szerint
  const docs = (rp: RealPerson): RecMeta[] => docRows(rp, R, y).map(recMeta), rankOf = (rp: RealPerson): number | undefined => { const l = docs(rp); if (!l.length) return undefined; const k = Math.max(-1, ...l.map((x) => (x.orole ? Math.max(2, x.rank ?? 2) : x.rank ?? -1))); return k < 0 ? undefined : k; };
  const order = (a: { p: RealPerson; doc?: boolean }, b: { p: RealPerson; doc?: boolean }): number => (b.doc ? 1 : 0) - (a.doc ? 1 : 0) || (a.doc && b.doc ? (docs(b.p).some((x) => x.orole) ? 1 : 0) - (docs(a.p).some((x) => x.orole) ? 1 : 0) || (rankOf(b.p) ?? 1) - (rankOf(a.p) ?? 1) : 0) || byFame(a, b);
  const cand = ro.teachers.sort(order), limit = focus ? nT : Math.max(3, Math.round(nT * 0.6)), realS = ro.students.sort(byFame).slice(0, focus ? Math.round(nS * 0.3) : Math.round(nS * 0.25));
  // a dokumentált vezető mindig a névsor élén áll (a keret és a létszámhatár őt nem zárhatja ki)
  if (L) { const k = cand.findIndex((x) => x.p.q === L.p.q); cand.unshift(k >= 0 ? cand.splice(k, 1)[0] : { p: L.p, s: { from: y, to: y, dated: true, est: false } }); }
  const docDept = (rp: RealPerson): Dept | undefined => { const L = liveDepts(i); for (const x of docs(rp)) { const d = (x.unit ? L.find((z) => sameUnit(z, x.unit!)) : undefined) ?? (x.dept ? L.find((z) => z.id === x.dept) ?? L.find((z) => z.doc && z.id.replace(/\d+$/, '') === x.dept) : undefined); if (d) return d; } return undefined; };
  const put = (p: P, rp?: RealPerson): void => { const dd = rp ? docDept(rp) : undefined; if (dd && rp && !rp.maj.length && dd.majors.length) p.major = dd.majors[0]; const d = dd ?? deptForMajor(i, p.major); p.dept = d.id; if (!d.majors.includes(p.major) && d.majors.length) p.major = p.q ? p.major : d.majors[0]; (p.kind === 'teacher' ? i.teachers : i.students).push(p.id); };
  // A névsor tanszékenként a hallgatói arányhoz mért keretig telik meg valós oktatókkal (a tisztségviselők a kereten felül is bekerülnek): a források a híres tanszékeket
  // sokkal bővebben dokumentálják, és a keret nélkül a kevésbé dokumentált tanszékek oktató nélkül maradnának. A keretből kimaradt dokumentált oktató az adatlapon olvasható.
  const quota = (d: Dept): number => (d.id === 'chm' ? Math.max(2, Math.round(nT * 0.06)) : Math.max(1, Math.ceil(nT * d.share))), cnt = new Map<string, number>(), realT: typeof cand = [];
  for (const x of cand) { if (realT.length >= limit) break; const dd = docDept(x.p), d = dd ?? deptForMajor(i, mainMajor(x.p)), n = cnt.get(d.id) ?? 0, officer = (!!L && x.p.q === L.p.q) || docs(x.p).some((z) => !!z.orole && ['vice', 'provost', 'dean', 'head'].includes(z.orole));
    // akinek a forrás sem tanszékét, sem a játék szakjaihoz köthető szakterületét nem adja meg (például nyelvtanár), az nem sorolható be: az adatlapon marad
    if (!officer && (n >= quota(d) || (x.doc && !dd && !x.p.maj.length))) continue; cnt.set(d.id, n + 1); realT.push(x); }
  // egy valós személy egyszer szerepel a világban: akit a források ugyanarra az évre két intézményhez (vagy oktatóként és hallgatóként is) kötnek,
  // az ott marad, ahová előbb került (a kiemelt intézmény névsora készül el elsőként). Kivétel az intézmény dokumentált vezetője: őt a saját intézménye kapja meg
  // (reserved), akkor is, ha egy korábban felépülő intézmény névsorában oktatóként szintén szerepel.
  const have = new Set(Object.values(m.people).map((p) => p.q).filter(Boolean)), fresh = (q: string): boolean => (have.has(q) || (reserved?.get(q) ?? i.id) !== i.id ? false : (have.add(q), true));
  for (const x of realT) if (fresh(x.p.q)) put(addReal(m, x.p, i, 'teacher', y, pupilsOf(x.p.q).length, R.iso, { rank: L && x.p.q === L.p.q ? 3 : rankOf(x.p) }), x.p);
  for (const x of realS) if (fresh(x.p.q)) put(addReal(m, x.p, i, 'student', y, 0, R.iso));
  // generált oktatók: tanszékenként a hallgatói arány szerint; a kamarazene tanszék tagjai más tanszékek oktatói közül kerülnek ki
  const depts = liveDepts(i), need = Math.max(0, nT - i.teachers.length);
  for (let k = 0; k < need; k++) {
    const cnt = (d: Dept): number => i.teachers.filter((id) => m.people[id].dept === d.id).length, d = depts.filter((x) => x.share > 0).sort((a, b) => cnt(a) / a.share - cnt(b) / b.share)[0] ?? depts[0];
    const p = makeTeacher(m, r, i, pickMajor(r, d), y, homeOf(r, i, i.pol.adm.intl * 0.5), r.int(28, 66), d.pos); p.dept = d.id; i.teachers.push(p.id);
  }
  // hallgatót fogadó tanszék sem maradhat oktató nélkül: ha a létszámkeretet a dokumentált oktatók kitöltik, és egy tanszékre a források senkit sem neveznek meg, oda generált oktató kerül
  for (const d of depts) if (d.share > 0 && !i.teachers.some((id) => m.people[id].dept === d.id)) for (let k = 0; k < Math.max(1, Math.min(3, Math.round(nT * d.share))); k++) { const p = makeTeacher(m, r, i, pickMajor(r, d), y, homeOf(r, i, i.pol.adm.intl * 0.5), r.int(30, 62), d.pos); p.dept = d.id; i.teachers.push(p.id); }
  // a kamarazene tanszék nem maradhat oktató nélkül: ha a névsor csupa valós oktató (akiket a program nem helyez át), generált kamarazene-tanár kerül oda
  { const c = depts.find((d) => d.id === 'chm'), ins = depts.filter((d) => d.fac === 'inst' && d.id !== 'chm' && d.majors.length); if (c && ins.length && !teachersOf(m, i).some((p) => p.dept === 'chm' || (!p.q && ins.some((d) => d.id === p.dept)))) for (let k = 0; k < 2; k++) { const d = ins[k % ins.length], p = makeTeacher(m, r, i, pickMajor(r, d), y, homeOf(r, i, i.pol.adm.intl * 0.5), r.int(30, 60), d.pos); p.dept = 'chm'; i.teachers.push(p.id); } }
  const chm = depts.find((d) => d.id === 'chm'), instr = new Set(depts.filter((d) => d.fac === 'inst' && d.id !== 'chm').map((d) => d.id)); if (chm) for (const p of teachersOf(m, i).filter((p) => !p.q && p.sk[SK.ens] > 0.62 && instr.has(p.dept ?? '')).slice(0, Math.max(0, Math.max(2, Math.round(nT * 0.05)) - teachersOf(m, i).filter((p) => p.dept === 'chm').length))) p.dept = 'chm';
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
  // Csak dokumentált tisztségviselő lehet valós személy a kezdőnapon. Ahol a forrás nem nevez meg vezetőt, ott generált szereplő tölti be a tisztséget:
  // a program nem állít valós személyről olyan kinevezést, amelyet a forrás nem igazol. (A kezdés után a szimuláció bárkit megválaszthat.)
  const G = T.filter((p) => !p.q); if (!G.length && !(L && T.some((p) => p.q === L.p.q))) { const d = depts[0], p = makeTeacher(m, r, i, pickMajor(r, d), y, i.iso, r.int(50, 60), d.pos); p.dept = d.id; i.teachers.push(p.id); G.push(p); T.push(p); }
  const rector = (L && T.find((p) => p.q === L.p.q)) || top(G, lead);
  // a vezető megnevezése a dokumentált vezető korabeli címe (magyar köznévi alakban); megbízott vezetőnél az intézmény legutóbbi rendes vezetői címe marad
  const lm = L ? recMeta(L.r) : null; if (lm?.hu && !lm.acting) { if (lm.hu === 'rektor') delete i.head; else i.head = lm.hu; }
  if (rector) { rector.t!.office = 'rector'; rector.t!.rank = 3; i.rector = rector.id; i.rectorSince = m.day - 365 * (L ? Math.max(0, y - (+String(L.r[2]).slice(0, 4) || y)) : r.int(0, 3)); i.rectorTerms = y - (+String(L?.r[2] ?? y).slice(0, 4) || y) > i.pol.term ? 2 : 1; }
  // a kutatási réteg erre az évre megnevezett rektorhelyettesei, dékánjai és tanszékvezetői: a rektorhelyettes a címéből képzett területet kapja (ha az nem állapítható meg, a még szabad területet),
  // a dékán a karát (a terület és a kar a játék modelljének fogalma), a tanszékvezető pedig csak azt a tanszéket, amelyik a játékban is a dokumentált nevén szerepel:
  // egy alcsoport vagy egy más nevű egység vezetőjéből a program nem csinál tanszékvezetőt. A dokumentált cím a személy adatlapján olvasható.
  const offs = new Map<string, RecMeta[]>(); for (const p of T) { const rp = p.q ? person(p.q) : undefined, l = rp ? docs(rp).filter((x) => x.orole) : []; if (l.length) offs.set(p.id, l); }
  const docP = (ok: (x: RecMeta) => boolean): P | undefined => T.find((p) => !p.t!.office && (offs.get(p.id) ?? []).some(ok)), isVice = (x: RecMeta): boolean => x.orole === 'vice' || x.orole === 'provost';
  for (const pass of [0, 1]) for (const v of Object.keys(i.vices)) { if (i.vices[v]) continue; const c = docP((x) => isVice(x) && (pass ? !x.slot || !(x.slot in i.vices) || !!i.vices[x.slot] : x.slot === v)); if (c) { c.t!.office = 'vice'; c.t!.of = v; if (c.t!.rank < 2) c.t!.rank = 2; i.vices[v] = c.id; } }
  for (const f of Object.keys(i.deans)) { const c = docP((x) => x.orole === 'dean' && x.fac === f); if (c) { c.t!.office = 'dean'; c.t!.of = f; if (c.t!.rank < 2) c.t!.rank = 2; i.deans[f] = c.id; } }
  for (const d of depts) { const c = docP((x) => x.orole === 'head' && !!x.unit && sameUnit(d, x.unit)); if (c) { c.t!.office = 'head'; c.t!.of = d.id; c.dept = d.id; if (c.t!.rank < 2) c.t!.rank = 2; d.head = c.id; } }
  for (const d of depts) { if (d.head) continue; const h = top(G.filter((p) => p.dept === d.id && !p.t!.office), lead); if (h) { h.t!.office = 'head'; h.t!.of = d.id; if (h.t!.rank < 2) h.t!.rank = 2; d.head = h.id; } }
  for (const f of Object.keys(i.deans)) { if (i.deans[f]) continue; const c = top(G.filter((p) => !p.t!.office && deptForMajor(i, p.major).fac === f && p.t!.rank >= 2), lead) ?? top(G.filter((p) => !p.t!.office), lead); if (c) { c.t!.office = 'dean'; c.t!.of = f; i.deans[f] = c.id; } }
  for (const v of Object.keys(i.vices)) { if (i.vices[v] || (T.length < 12 && v !== 'edu')) continue; const c = top(G.filter((p) => !p.t!.office && p.t!.rank >= 2), (p) => lead(p) + (v === 'art' ? p.fame * 0.3 : v === 'intl' ? p.sk[SK.net] * 0.3 : p.sk[SK.ped] * 0.3)); if (c) { c.t!.office = 'vice'; c.t!.of = v; i.vices[v] = c.id; } }
  for (const p of T) p.fame = Math.round(Math.max(p.fame, p.t!.office === 'rector' ? 0.3 : 0) * 1000) / 1000;
  void influence; void MAJOR_HU; void NPD;
  return { realT: realT.length, realS: realS.length, leader: L?.p ?? null };
}
export const realInstsAt = (y: number): typeof REAL_INSTS => REAL_INSTS.filter((x) => x.founded <= y && modelOf(x.id));
