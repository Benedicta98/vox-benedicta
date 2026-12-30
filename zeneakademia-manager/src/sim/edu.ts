/**
 * Oktatási rendszer: tanárválasztás, havi fejlődés, vizsgák, diplomakoncert, továbbtanulás, felvételi.
 * A hallgató fejlődését a tanterv kreditarányai, a tanár felkészültsége és terhelése, a módszer, a gyakorlási lehetőségek,
 * a hallgató adottsága, szorgalma és közérzete együtt határozzák meg; a reformok ezeken a csatornákon hatnak.
 */
import { clamp, ymd } from '../engine/index.ts';
import { AR, AREAS, AREA_FX, MAJOR_HU, NAR, PROG_YEARS, SK, SKILLS, TR, type Major, type Prog } from './dims.ts';
import { acc, acadYear, addStat, chron, dropPerson, fit, headcount, inst, leaveInst, liveDepts, liveInsts, note, person, posOf, prefOf, rngOf, studentsOf, teachersOf } from './core.ts';
import { effectiveFx, mpos } from './methods.ts';
import { econOf } from './context.ts';
import { audition, enroll, makeStudent } from './people.ts';
import { deptForMajor, homeOf, pickMajor } from './inst.ts';
import type { Dept, Inst, MWorld, P } from './types.ts';

const GROUP: Major[] = ['musicology', 'pedagogy', 'composition', 'conducting', 'choir', 'film'];
/** Hány hallgatót tud egy oktató ellátni (szimulált fő): heti 18 kontaktóra, a heti egyéni óra hossza és a módszer óraigénye szerint. */
export function capacity(m: MWorld, i: Inst, t: P): number {
  const x = m.methods[t.t!.method], per = (18 * 60) / (i.pol.lesson * (x?.time ?? 1)), k = GROUP.includes(t.major) ? 2.6 : 1, off = t.t!.office === 'rector' ? 0.25 : t.t!.office ? 0.6 : t.t!.rank === 4 ? 0.4 : 1;
  return Math.max(1, (per * k * off * i.wt) / i.ws);
}
/** Tanár keresése a tanár nélküli hallgatóknak: azonos szak, szabad kapacitás, a hallgató elvárásaihoz közeli álláspont, hírnév. */
export function assignTeachers(m: MWorld, i: Inst): void {
  const T = teachersOf(m, i).filter((t) => !t.t!.guest), r = rngOf(m, 'edu:' + i.id); for (const t of T) t.t!.load = 0;
  const S = studentsOf(m, i); for (const s of S) { const t = person(m, s.s!.teacher); if (t && t.kind === 'teacher' && t.inst === i.id) t.t!.load++; else s.s!.teacher = null; }
  for (const s of S) {
    if (s.s!.teacher) continue; const pref = prefOf(s);
    let pool = T.filter((t) => t.major === s.major); if (!pool.length) pool = T.filter((t) => t.dept === s.dept); if (!pool.length) pool = T;
    const t = r.weighted(pool, (t) => { const room = capacity(m, i, t) - t.t!.load; return (room > 0 ? 1 + room * 0.3 : 0.08) * (0.4 + t.fame) * (0.5 + fit(posOf(m, t), pref)); });
    if (t) { s.s!.teacher = t.id; t.t!.load++; (s.masters ??= []).includes(t.id) || s.masters!.push(t.id); if (s.masters!.length > 3) s.masters!.shift(); }
  }
}
/** A tanszéken érvényes tanterv: az intézményi arányok a tanszéki eltéréssel, 1-re normálva. */
export function effCur(i: Inst, d: Dept | undefined): number[] {
  if (!d?.cur) return i.pol.cur; const c = i.pol.cur.map((x, k) => Math.max(0.005, x + (d.cur![k] ?? 0))), s = c.reduce((a, b) => a + b, 0); return c.map((x) => x / s);
}
/** A területek aránya képességenkénti bemenetté: mennyi idő jut az adott képességet fejlesztő munkára. */
function inputs(cur: readonly number[]): number[] { const o = new Array(SKILLS.length).fill(0); for (let a = 0; a < NAR; a++) { const f = AREA_FX[AREAS[a]]; for (let k = 0; k < o.length; k++) o[k] += cur[a] * f[k]; } return o; }
/** A gyakorlási feltételek 0…1: terem jut-e, milyen állapotban, és milyenek a hangszerek. */
export function facilities(i: Inst): { room: number; instr: number; all: number } {
  const need = headcount(i) / 7.5, room = clamp(i.infra.rooms / Math.max(1, need), 0, 1.15) * (0.55 + 0.45 * i.infra.roomCond), instr = Math.min(1, i.infra.instrN) * (0.4 + 0.6 * i.infra.instr);
  return { room: clamp(room, 0, 1), instr: clamp(instr, 0, 1), all: clamp(0.6 * room + 0.4 * instr, 0, 1) };
}
const RATE = 0.2;
/** Egy tanítási hónap: minden hallgató képességei, közérzete és terhelése változik. A nyári hónapokban nem fut. */
/** `only` és `warm`: világépítéskor a felsőbb évesek ugyanazzal a képzési modellel kapják meg az addigi évek hozadékát (lemorzsolódás és módszertapasztalat nélkül). */
export function developMonth(m: MWorld, i: Inst, only?: (s: P) => boolean, warm = false): void {
  const F = facilities(i), r = rngOf(m, 'dev:' + i.id), ctx = m.ctx[i.iso], pl = m.player, mcBoost = Math.min(0.06, i.pol.mc * 0.004);
  const curBy = new Map<string, number[]>(), inBy = new Map<string, number[]>(), tq = new Map<string, number>();
  for (const d of liveDepts(i)) { const c = effCur(i, d); curBy.set(d.id, c); inBy.set(d.id, inputs(c)); const T = teachersOf(m, i).filter((t) => t.dept === d.id); tq.set(d.id, T.length ? T.reduce((a, t) => a + t.sk[SK.ped], 0) / T.length : 0.5); }
  const all = teachersOf(m, i), instQ = all.length ? all.reduce((a, t) => a + t.sk[SK.ped], 0) / all.length : 0.5;
  let sat = 0, n = 0;
  for (const s of studentsOf(m, i)) {
    const st = s.s!; if (st.exch || (only && !only(s))) continue; const t = person(m, st.teacher), x = m.methods[t?.t?.method ?? 'master'] ?? m.methods.master, pref = prefOf(s);
    let cur = curBy.get(s.dept ?? '') ?? i.pol.cur, inp = inBy.get(s.dept ?? '') ?? inputs(cur);
    if (s.you && pl && !pl.auto) { // a játékos hallgató időbeosztása: gyakorlás, kamarazene, elmélet, alkotás, kapcsolatépítés
      const f = pl.focus, c = cur.slice(); c[AR.main] *= 0.5 + 2.5 * f[0]; c[AR.chamber] *= 0.5 + 2.5 * f[1]; c[AR.orch] *= 0.5 + 2.5 * f[1]; c[AR.theory] *= 0.5 + 2.5 * f[2]; c[AR.history] *= 0.5 + 2.5 * f[2]; c[AR.improv] *= 0.5 + 2.5 * f[3]; c[AR.comp] *= 0.5 + 2.5 * f[3]; c[AR.free] *= 0.5 + 2.5 * f[4];
      const sum = c.reduce((a, b) => a + b, 0); cur = c.map((v) => v / sum); inp = inputs(cur); s.sk[SK.net] = clamp(s.sk[SK.net] + 0.006 * f[4], 0, 0.97);
    }
    const fx = effectiveFx(x, t, i, cur), tf = t ? fit(t.q ? posOf(m, t) : mpos(x).map((v, k) => (k < 5 ? 0.5 * v + 0.5 * posOf(m, t)[k] : v)), pref) : 0.4;
    const load = t ? clamp(capacity(m, i, t) / Math.max(1, t.t!.load), 0.45, 1.1) : 0.5, lesson = Math.sqrt(i.pol.lesson / 60);
    const mainQ = t ? (0.4 + 0.6 * (0.6 * t.sk[SK.ped] + 0.4 * t.sk[SK.mus])) * (0.7 + 0.3 * tf) * load * lesson : 0.35, groupQ = 0.45 + 0.55 * (0.6 * (tq.get(s.dept ?? '') ?? instQ) + 0.4 * instQ);
    const drive = 0.55 + 0.9 * s.tr[TR.drive], well = clamp(0.62 + 0.5 * s.sat - 0.35 * st.stress, 0.4, 1.15), top = 0.3 + 0.7 * s.talent;
    for (let k = 0; k < SKILLS.length; k++) {
      const ceil = k === SK.tech || k === SK.mus ? top : k === SK.net ? 0.6 : 0.55 + 0.42 * s.talent, q = k === SK.tech ? mainQ * (0.5 + 0.5 * F.all) : k === SK.mus ? 0.7 * mainQ + 0.3 * groupQ : k === SK.theory || k === SK.ai ? groupQ * (0.8 + 0.2 * i.infra.lib) : groupQ;
      const g = RATE * inp[k] * fx[k] * q * drive * well * Math.max(0, ceil - s.sk[k]) * (1 + mcBoost);
      s.sk[k] = Math.round(clamp(s.sk[k] + g + r.n(0, 0.0012), 0.02, 0.985) * 10000) / 10000;
    }
    // terhelés és közérzet
    const sT = clamp(0.3 + 0.4 * (i.pol.exam.strict - 0.5) + x.stress + 0.25 * (0.5 - s.tr[TR.resil]) + 0.12 * (0.5 - i.pos[4]) + (st.rep ? 0.08 : 0), 0.05, 0.95); st.stress = Math.round((st.stress + (sT - st.stress) / 5) * 1000) / 1000;
    const burden = st.fee ? clamp(i.pol.tuition / (econOf(i.iso).fee * 1.6 + 1e-9), 0, 1.5) * 0.12 : 0;
    const tgt = clamp(0.5 + 0.34 * (tf - 0.55) + 0.14 * (F.all - 0.75) + 0.1 * st.schol - burden + x.well + 0.12 * (i.adminQ.study - 0.6) - 0.38 * (st.stress - 0.35) + 0.08 * (i.infra.build - 0.6) + 0.06 * ((ctx?.freedom ?? 0.6) - 0.6) + 0.06 * (load - 0.9), 0.03, 0.97);
    s.sat = Math.round((s.sat + (tgt - s.sat) / 7) * 1000) / 1000; sat += s.sat; n++;
    // lemorzsolódás: tartós elégedetlenség vagy kimerülés
    if (!warm && !s.q && !s.you && s.sat < 0.26 && r.bool(0.05)) { quit(m, i, s, 'abbahagyta a tanulmányait'); continue; }
    // a tanár hatása az érdeklődésre
    if (t && r.bool(0.25)) drift(s, t.taste, 0.02);
  }
  if (n) i.ssat = Math.round((0.7 * i.ssat + 0.3 * (sat / n)) * 1000) / 1000;
  if (!warm) for (const t of all) if (t.t) t.t.mexp = Math.min(240, (t.t.mexp ?? 0) + 1);
}
/** Az érdeklődés elmozdulása egy másik megoszlás felé (összeg 1 marad). */
export function drift(p: P, to: readonly number[], k: number): void { let s = 0; for (let j = 0; j < p.taste.length; j++) { p.taste[j] = Math.max(0.005, p.taste[j] + k * (to[j] - p.taste[j])); s += p.taste[j]; } for (let j = 0; j < p.taste.length; j++) p.taste[j] = Math.round((p.taste[j] / s) * 1000) / 1000; }
/** A vizsgán számító képességek súlya szakonként (SKILLS sorrendje). */
export function examW(major: Major): number[] {
  const w = new Array(SKILLS.length).fill(0);
  if (major === 'composition' || major === 'film') { w[SK.creat] = 0.4; w[SK.theory] = 0.25; w[SK.ai] = 0.2; w[SK.mus] = 0.15; }
  else if (major === 'musicology') { w[SK.ai] = 0.45; w[SK.theory] = 0.45; w[SK.mus] = 0.1; }
  else if (major === 'pedagogy') { w[SK.ped] = 0.4; w[SK.mus] = 0.2; w[SK.theory] = 0.2; w[SK.ens] = 0.1; w[SK.ai] = 0.1; }
  else if (major === 'conducting' || major === 'choir') { w[SK.mus] = 0.3; w[SK.lead] = 0.2; w[SK.theory] = 0.2; w[SK.ai] = 0.15; w[SK.ens] = 0.15; }
  else if (major === 'jazz' || major === 'folk' || major === 'pop') { w[SK.tech] = 0.3; w[SK.mus] = 0.25; w[SK.creat] = 0.3; w[SK.ens] = 0.15; }
  else { w[SK.tech] = 0.45; w[SK.mus] = 0.32; w[SK.theory] = 0.08; w[SK.ai] = 0.1; w[SK.ens] = 0.05; }
  return w;
}
const overall = (p: P): number => (p.s!.prog === 'BA' ? 0 : p.s!.prog === 'MA' ? 3 : 5) + p.s!.year - 1;
export const examScore = (p: P): number => { const w = examW(p.major); let s = 0; for (let k = 0; k < w.length; k++) s += w[k] * p.sk[k]; return s; };
/** A hallgató távozik az intézményből diploma nélkül. */
export function quit(m: MWorld, i: Inst, s: P, why: string): void {
  acc(i, 'drop'); note(m, s, `${why} (${i.short})`); const t = person(m, s.s?.teacher); if (t?.t) t.t.load = Math.max(0, t.t.load - 1);
  leaveInst(m, s); if (s.q || s.you) { s.kind = 'alum'; s.a = { path: 'left', since: m.day, success: 0.3, from: i.id, deg: s.s!.prog, peak: 0.3 }; delete s.s; } else dropPerson(m, s, why);
}
/** Félévi vizsga: aki megfelel, krediteket kap; aki ismételten elbukik, azt elbocsátják. A szigor a szabályzat része. */
export function exams(m: MWorld, i: Inst): void {
  const r = rngOf(m, 'exam:' + i.id); let pass = 0, n = 0;
  for (const s of studentsOf(m, i)) {
    const st = s.s!, thr = 0.335 + 0.036 * overall(s) + 0.2 * (i.pol.exam.strict - 0.5) + 0.03 * i.pol.exam.jury, sc = examScore(s) + r.n(0, 0.045) - 0.12 * Math.max(0, st.stress - 0.6); n++;
    if (sc >= thr || s.q) { pass++; st.credits += 30; const gr = clamp(2.4 + 2.6 * clamp((sc - thr) / 0.2, 0, 1), 2, 5); st.gpa = Math.round((st.gpa ? 0.7 * st.gpa + 0.3 * gr : gr) * 100) / 100; }
    else { st.rep++; st.stress = Math.min(0.95, st.stress + 0.1); s.sat = Math.max(0.03, s.sat - 0.06); st.gpa = Math.round((st.gpa ? 0.7 * st.gpa + 0.3 * 1 : 1.5) * 100) / 100; if (st.rep >= 3 && !s.you) quit(m, i, s, 'ismételt sikertelen vizsga után elbocsátották'); else if (s.you) note(m, s, 'Sikertelen félévi vizsga; a félévet meg kell ismételni.'); }
  }
  acc(i, 'examN', n); acc(i, 'examPass', pass);
}
export interface Grad { p: P; score: number; inst: Inst; deg: Prog }
/**
 * Tanévzárás: aki teljesítette az évfolyamát, továbblép; a végzősök diplomakoncertet adnak. A diplomakoncert kötelező részei
 * (kamaramű, saját mű vagy rögtönzés, tanítási bemutató) a megfelelő képességet is számon kérik. A visszatérési érték az intézményt elhagyó végzettek sora.
 */
export function closeYear(m: MWorld, i: Inst): Grad[] {
  const r = rngOf(m, 'grad:' + i.id), out: Grad[] = [], D = i.pol.exam.dipl; let honours = 0;
  for (const s of studentsOf(m, i)) {
    const st = s.s!, need = 60 * st.year; if (st.exch) continue;
    if (st.credits < need - 1) { if (st.credits < need - 61 && !s.q && !s.you) quit(m, i, s, 'nem teljesítette a tanulmányi követelményeket'); continue; }
    if (st.year < PROG_YEARS[st.prog]) { st.year++; continue; }
    // diplomakoncert
    let sc = examScore(s), parts = 1; if (D[0]) { sc += s.sk[SK.ens]; parts++; } if (D[1]) { sc += s.sk[SK.creat]; parts++; } if (D[2]) { sc += s.sk[SK.ped]; parts++; }
    sc = sc / parts + r.n(0, 0.03); const hon = sc > 0.72 && st.gpa >= 4.4; if (hon) { honours++; s.fame = clamp(s.fame + 0.02, 0, 1); }
    st.concerts++; acc(i, 'dipl'); acc(i, 'diplQ', sc); note(m, s, `${st.prog === 'DLA' ? 'Doktori fokozatot szerzett' : st.prog === 'MA' ? 'Mesterdiplomát szerzett' : 'Alapdiplomát szerzett'}${hon ? ' kitüntetéssel' : ''} (${i.short}, ${MAJOR_HU[s.major]}).`);
    // továbbtanulás ugyanitt
    const amb = s.tr[TR.amb], cont = st.prog === 'BA' ? clamp(0.5 + 0.3 * (st.gpa - 3.5) / 1.5 + 0.2 * (s.sat - 0.5), 0.1, 0.95) : st.prog === 'MA' ? clamp(0.03 + 0.14 * amb + 0.25 * Math.max(0, 0.5 * (s.sk[SK.ai] + s.sk[SK.theory]) - 0.55) + (GROUP.includes(s.major) ? 0.08 : 0), 0, 0.4) * (acadYear(m) < 1990 ? 0.2 : 1) : 0;
    if (s.you ? false : r.bool(cont)) { st.prog = st.prog === 'BA' ? 'MA' : 'DLA'; st.year = 1; st.credits = 0; st.rep = 0; acc(i, 'cont'); continue; }
    out.push({ p: s, score: sc, inst: i, deg: st.prog });
  }
  if (honours) acc(i, 'honours', honours);
  return out;
}

// ---------------------------------------------------------------- felvételi
/** A felvételi pontszám a szabályzat súlyaival: technika, zeneiség, elmélet, kreativitás. */
export { audition };
/**
 * Felvételi minden intézményben. A jelentkezők száma a presztízstől, a fiatal korosztály létszámától, az ország nyitottságától
 * és a tandíjtól függ; a jelentkezők adottsága a presztízzsel nő. A ponthatár alattiak nem kerülnek be akkor sem, ha marad hely.
 */
export function admissions(m: MWorld): void {
  const y = ymd(m.day).y;
  for (const i of liveInsts(m).sort((a, b) => b.prestige - a.prestige || (a.id < b.id ? -1 : 1))) admit(m, i, y);
}
export function admit(m: MWorld, i: Inst, y: number): void {
  const r = rngOf(m, 'adm:' + i.id), ctx = m.ctx[i.iso], E = econOf(i.iso), cap = headcount(i), free = Math.max(0, Math.round(i.pol.adm.seats * 3.1) - cap + Math.round(i.pol.adm.seats * 0.2));
  const seats = Math.max(0, Math.min(Math.round(i.pol.adm.seats / i.ws), Math.round(free / i.ws) + 2));
  const feeDrag = clamp(1 - 0.25 * (i.pol.tuition / (E.fee + 1e-9) - 1) * i.pol.adm.fee, 0.5, 1.2), ratio = clamp((1.15 + 6.5 * i.prestige * i.prestige) * (ctx?.youth ?? 1) * (0.75 + 0.5 * (ctx?.open ?? 0.6) * i.pol.adm.intl * 2) * feeDrag * (0.85 + 0.3 * i.adminQ.study) * (0.8 + 0.4 * i.ssat), 1.05, 10);
  const A = Math.min(4000, Math.round(seats * ratio)), intlShare = clamp(i.pol.adm.intl * (0.4 + 0.9 * (ctx?.open ?? 0.6)), 0, 0.85), depts = liveDepts(i).filter((d) => d.share > 0), pool: { p: P; sc: number; d: Dept }[] = [];
  for (let k = 0; k < A; k++) { const d = r.weighted(depts, (x) => x.share) ?? depts[0], prog: Prog = r.bool(0.2) ? 'MA' : 'BA', p = makeStudent(m, r, i, pickMajor(r, d), prog, y, homeOf(r, i, intlShare), false); pool.push({ p, sc: audition(i, p) + r.n(0, 0.035) + (prog === 'MA' ? -0.07 : 0), d }); }
  pool.sort((a, b) => b.sc - a.sc);
  const quota = new Map(depts.map((d) => [d.id, Math.max(1, Math.round(seats * d.share * 1.25))])); let n = 0, intl = 0, top = 0; const scholN = Math.round(seats * clamp(i.pol.schol * 6, 0.05, 0.9));
  for (const a of pool) {
    if (n >= seats) break; if (a.sc < i.pol.adm.thr) break; const q = quota.get(a.d.id) ?? 0; if (q <= 0) continue; quota.set(a.d.id, q - 1);
    const p = enroll(m, r, a.p), st = p.s!; p.dept = a.d.id; st.since = m.day + 52; st.fee = p.home !== i.iso ? r.bool(Math.min(0.95, 0.5 + i.pol.adm.fee)) : r.bool(i.pol.adm.fee * 0.8); st.schol = !st.fee && n < scholN ? Math.round(clamp(0.9 - (0.6 * n) / Math.max(1, scholN), 0.2, 0.9) * 100) / 100 : 0;
    i.students.push(p.id); n++; if (p.home !== i.iso) intl++; if (n <= 3) top += a.sc;
  }
  i.adm = { y, app: Math.round(A * i.ws), in: Math.round(n * i.ws), intl: Math.round(intl * i.ws), thr: i.pol.adm.thr }; acc(i, 'app', A * i.ws); acc(i, 'in', n * i.ws); addStat(m, 'admitted', n);
  if (i.id === m.focus) chron(m, 'staff', `Felvételi: ${Math.round(A * i.ws)} jelentkezőből ${Math.round(n * i.ws)} hallgatót vettek fel${intl ? `, közülük ${Math.round(intl * i.ws)} külföldi` : ''}.`, { inst: i.id, w: 0.3 });
  void deptForMajor; void inst;
}
