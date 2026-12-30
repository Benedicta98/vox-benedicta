/**
 * Új intézmény alapítása a játékban, és a részletesség átállítása (melyik intézményt szimulálja a program teljes létszámmal).
 *
 * Képviseleti súly: a kiemelt intézményben minden hallgató és oktató külön szereplő; a többi intézményben kevesebb szereplő
 * él, és mindegyik több tényleges főt képvisel (Inst.ws, Inst.wt). Ha a játékos intézményt vált vagy újat alapít, a kiemelés
 * vele megy: az új helyen a hiányzó szereplők megszületnek, a régin a generált szereplők egy része összevonódik.
 */
import { initAp } from './prof.ts';
import { clamp } from '../engine/index.ts';
import { PROG_YEARS, SK, c01, type Major, type Prog } from './dims.ts';
import { ageOf, chron, dropPerson, erase, headcount, leaveInst, liveDepts, note, rngOf, staffcount, studentsOf, teachersOf, uid, yearOf, addStat } from './core.ts';
import { econOf } from './context.ts';
import { deptForMajor, emptyBudget, homeOf, makeDepts, pickMajor, policyFrom } from './inst.ts';
import { makeStudent, makeTeacher, formPos } from './people.ts';
import { assignTeachers } from './edu.ts';
import { calibrate } from './finance.ts';
import { formSenate } from './gov.ts';
import { updateProfile } from './profile.ts';
import { updateSchools } from './staff.ts';
import type { Inst, MWorld, P } from './types.ts';

function addStudent(m: MWorld, i: Inst, y: number): P {
  const r = rngOf(m, 'build:' + i.id), depts = liveDepts(i).filter((d) => d.share > 0), d = r.weighted(depts, (x) => x.share) ?? liveDepts(i)[0], progs: Prog[] = ['BA', 'MA', 'DLA'];
  const prog = r.weighted(progs, (x) => (x === 'BA' ? 0.56 : x === 'MA' ? 0.36 : y < 1990 ? 0.01 : 0.08))!, yr = r.int(1, PROG_YEARS[prog]), p = makeStudent(m, r, i, pickMajor(r, d), prog, y - (yr - 1), homeOf(r, i, i.pol.adm.intl)), s = p.s!;
  p.dept = d.id; s.year = yr; s.since = m.day - 365 * (yr - 1); s.credits = 60 * (yr - 1); s.gpa = Math.round(r.range(3.2, 4.8) * 10) / 10; s.fee = r.bool(i.pol.adm.fee * (p.home !== i.iso ? 1.6 : 0.7)); s.schol = s.fee ? 0 : Math.round(r.range(0.2, 0.9) * 100) / 100;
  const gain = 0.035 * (yr - 1); for (const k of [SK.tech, SK.mus, SK.theory, SK.ens]) p.sk[k] = Math.min(0.97, p.sk[k] + gain);
  i.students.push(p.id); return p;
}
function addTeacher(m: MWorld, i: Inst, y: number): P {
  const r = rngOf(m, 'build:' + i.id), depts = liveDepts(i), cnt = (id: string): number => i.teachers.filter((t) => m.people[t]?.dept === id).length, d = depts.filter((x) => x.share > 0).sort((a, b) => cnt(a.id) / a.share - cnt(b.id) / b.share)[0] ?? depts[0];
  const p = makeTeacher(m, r, i, pickMajor(r, d), y, homeOf(r, i, i.pol.adm.intl * 0.5), r.int(28, 64), d.pos); p.dept = d.id; i.teachers.push(p.id); return p;
}
/** A részletesség átállítása: teljes (minden fő külön szereplő, a felső határig) vagy képviseleti. A képviselt létszám nem változik. */
export function setDetail(m: MWorld, i: Inst, full: boolean): void {
  const y = yearOf(m), hc = Math.max(1, headcount(i)), sc = Math.max(1, staffcount(i)), r = rngOf(m, 'build:' + i.id);
  const nS = full ? Math.min(hc, 900) : clamp(Math.round(hc * 0.12), Math.min(hc, 36), 150), nT = full ? Math.min(sc, 230) : clamp(Math.round(sc * 0.3), Math.min(sc, 14), 64);
  while (i.students.length < nS) addStudent(m, i, y);
  if (i.students.length > nS) { const out = studentsOf(m, i).filter((s) => !s.q && !s.you && !i.senate.includes(s.id)); r.shuffle(out); for (const s of out.slice(0, i.students.length - nS)) dropPerson(m, s); }
  while (i.teachers.length < nT) addTeacher(m, i, y);
  if (i.teachers.length > nT) { const out = teachersOf(m, i).filter((t) => !t.q && !t.you && !t.t!.office).sort((a, b) => a.fame - b.fame || (a.id < b.id ? -1 : 1)); for (const t of out.slice(0, i.teachers.length - nT)) erase(m, t); }
  i.ws = hc / Math.max(1, i.students.length); i.wt = sc / Math.max(1, i.teachers.length);
  assignTeachers(m, i); formSenate(m, i, true); updateSchools(m, i); updateProfile(m, i);
}
/** A kiemelt intézmény megváltoztatása. */
export function setFocus(m: MWorld, id: string): void {
  const old = m.insts[m.focus], nw = m.insts[id]; if (!nw || nw.closed || id === m.focus) return;
  if (old && !old.closed) setDetail(m, old, false); m.focus = id; setDetail(m, nw, true);
}
export interface FoundOpts { name: string; short?: string; city: string; iso: string; pos?: number[]; size?: number; depts?: string[] }
/** Lehet-e intézményt alapítani: ismertség, kapcsolatok és vezetői tapasztalat kell hozzá (ebből lesz a támogatói kör). */
export function canFound(m: MWorld, p: P): { ok: boolean; why: string } {
  const age = ageOf(m, p); if (age < 30) return { ok: false, why: 'Legalább 30 évesnek kell lenned.' };
  const sc = 0.4 * p.fame + 0.35 * p.sk[SK.net] + 0.25 * p.sk[SK.lead]; return sc >= 0.42 ? { ok: true, why: '' } : { ok: false, why: `Az alapításhoz támogatói kör kell: az ismertséged, a kapcsolataid és a vezetői képességed együtt még kevés (${Math.round(sc * 100)}/42).` };
}
/**
 * Új, kis magánintézmény alapítása. Az alapító pedagógiai álláspontja lesz az intézmény vonala; az első oktatók az ő köréből
 * kerülnek ki. A kezdő vagyon a támogatói körtől származik (a kalibrálás akkorára szabja, hogy az első év egyensúlyban legyen).
 */
export function foundInst(m: MWorld, founder: P, o: FoundOpts, focus: boolean): Inst {
  const y = yearOf(m), E = econOf(o.iso), id = uid(m, 'i'), r = rngOf(m, 'build:' + id), pos = (o.pos ?? founder.pos ?? new Array(10).fill(0.5)).map((x) => c01(x)), size = clamp(Math.round(o.size ?? 40 + 160 * founder.fame), 30, 240), seats = Math.round(size / 3.1);
  const ids = o.depts ?? ['key', 'str', 'wnd', 'voc', 'cmp', 'chm', deptIdOf(founder.major)], nS = focus ? size : Math.max(24, Math.round(size * 0.3)), staff = Math.max(6, Math.round(size / 5.6)), nT = focus ? staff : Math.max(5, Math.round(staff * 0.5));
  const i: Inst = { id, name: o.name, short: o.short || o.name, city: o.city, iso: o.iso, founded: y, founder: founder.id, est: false, priv: true, ws: size / nS, wt: staff / nT,
    rector: null, rectorSince: m.day, rectorTerms: 1, nextRector: m.day + 365 * 6, vices: { edu: null, art: null, intl: null }, deans: {}, depts: makeDepts([...new Set(ids)], pos, y, size, y), senate: [], senateUntil: 0,
    pol: policyFrom(pos, o.iso, true, seats, yearOf(m)), infra: { halls: [{ name: 'Kamaraterem', seats: 120, cond: 0.8 }], rooms: Math.max(4, Math.round(size / 7.5)), roomCond: 0.75, instrN: 0.9, instr: 0.65, lib: 0.3, digital: y < 1985 ? 0 : clamp((y - 1985) / 60 + 0.1, 0, 0.7), build: 0.8, projects: [] },
    fin: { cash: 0, debt: 0, endow: 0, cur: emptyBudget(), last: null, hist: [] }, pos: [...pos], pos0: [...pos], schools: [], partners: [], prestige: Math.round(clamp(0.28 + 0.35 * founder.fame, 0.2, 0.6) * 1000) / 1000, quality: 0.6, ssat: 0.66, tsat: 0.68,
    adminQ: { study: 0.55, fin: 0.55 }, norm: 0, wage: E.wage, cur: E.cur, proposals: [], elections: [], ser: {}, serFrom: y, students: [], teachers: [], seq: 1, acc: {} };
  i.pol.term = 6; i.pol.maxTerms = 3; for (const f of new Set(i.depts.map((d) => d.fac))) i.deans[f] = null;
  m.insts[id] = i; if (!m.ctx[o.iso]) throw new Error('Ismeretlen ország: ' + o.iso);
  // az alapító lesz a rektor
  if (founder.inst) leaveInst(m, founder); const d0 = deptForMajor(i, founder.major);
  if (!founder.pos && !founder.q) founder.pos = formPos(r, founder, [], pos, null, m.trend); founder.kind = 'teacher'; delete founder.s; delete founder.a; founder.inst = id; founder.dept = d0.id;
  founder.t = { rank: 3, since: m.day, rankSince: m.day, load: 0, method: founder.t?.method ?? 'master', mexp: founder.t?.mexp ?? 24, concerts: founder.t?.concerts ?? 0, works: founder.t?.works ?? 0, grants: founder.t?.grants ?? 0, office: 'rector', senator: true };
  initAp(founder); i.teachers.push(founder.id); i.rector = founder.id; note(m, founder, `Megalapította: ${o.name} (${o.city}).`);
  // az első oktatók: az alapító köréből (álláspontjuk az övéhez közeli), fiatalabb nemzedék
  while (i.teachers.length < nT) { const t = addTeacher(m, i, y); t.born = y - r.int(28, 52); if (t.pos) t.pos = t.pos.map((x, k) => Math.round(c01(0.6 * pos[k] + 0.4 * x) * 1000) / 1000); t.t!.since = m.day; t.t!.rankSince = m.day; t.t!.mexp = 24; t.rel[founder.id] = 30; founder.rel[t.id] = 25; }
  while (i.students.length < nS) { const s = addStudent(m, i, y); s.s!.year = 1; s.s!.prog = 'BA'; s.s!.credits = 0; s.s!.since = m.day; s.born = y - 18 - r.int(0, 2); }
  const T = teachersOf(m, i).filter((t) => t.id !== founder.id), lead = (p: P): number => p.sk[SK.lead] * 0.6 + p.fame * 0.4;
  for (const d of liveDepts(i)) { const h = T.filter((p) => p.dept === d.id && !p.t!.office).sort((a, b) => lead(b) - lead(a) || (a.id < b.id ? -1 : 1))[0]; if (h) { h.t!.office = 'head'; h.t!.of = d.id; if (h.t!.rank < 2) h.t!.rank = 2; d.head = h.id; } }
  assignTeachers(m, i); calibrate(m, i); formSenate(m, i, true); updateSchools(m, i); updateProfile(m, i); i.pos0 = [...i.pos];
  m.rank.push([id, i.prestige]); addStat(m, 'founded');
  chron(m, 'found', `Új zenei felsőoktatási intézmény alakult: ${o.name} (${o.city}). Alapítója és első rektora ${founder.name}.`, { inst: id, who: [founder.id], w: 0.9 });
  return i;
}
const deptIdOf = (major: Major): string => (['voice'].includes(major) ? 'voc' : ['conducting', 'choir'].includes(major) ? 'cnd' : major === 'composition' ? 'cmp' : major === 'musicology' ? 'mus' : major === 'pedagogy' ? 'ped' : major === 'jazz' ? 'jaz' : major === 'folk' ? 'flk' : major === 'early' ? 'ear' : major === 'church' ? 'chu' : 'key');
