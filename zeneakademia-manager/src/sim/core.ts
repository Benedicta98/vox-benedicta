/** Közös segédek a szimulációhoz: véletlenfolyamok, azonosítók, krónika, személyek és intézmények elérése, viszonyok. */
import { apToPos } from './adims.ts';
import { Rng, seedState, clamp, cap, fixArt, ymd } from '../engine/index.ts';
import { NPD, PD, SK, TR, pdist } from './dims.ts';
import { usedNames } from './names.ts';
import type { Chron, ChronKind, Dept, Inst, InstId, MWorld, P, PersonId } from './types.ts';

/** Alrendszerenként saját, a mentés részét képező véletlenfolyam (a GPS `rngOf` függvényének megfelelője). */
export function rngOf(m: MWorld, stream: string): Rng { return new Rng((m.rng[stream] ??= seedState(m.seed + '/' + stream))); }
export const uid = (m: MWorld, p: string): string => p + m.seq++;
export const yearOf = (m: MWorld): number => ymd(m.day).y;
export const ymdOf = (day: number): { y: number; m: number; d: number } => ymd(day);
/** A tanév kezdő éve: szeptembertől az adott év, előtte az előző. */
export const acadYear = (m: MWorld): number => { const t = ymd(m.day); return t.m >= 9 ? t.y : t.y - 1; };
export const ageOf = (m: MWorld, p: P): number => yearOf(m) - p.born;
export const person = (m: MWorld, id: PersonId | null | undefined): P | undefined => (id ? m.people[id] : undefined);
export const inst = (m: MWorld, id: InstId | null | undefined): Inst | undefined => (id ? m.insts[id] : undefined);
export const liveInsts = (m: MWorld): Inst[] => Object.values(m.insts).filter((i) => !i.closed && i.founded <= yearOf(m));
export const teachersOf = (m: MWorld, i: Inst): P[] => i.teachers.map((id) => m.people[id]).filter((p) => p && p.kind === 'teacher');
export const studentsOf = (m: MWorld, i: Inst): P[] => i.students.map((id) => m.people[id]).filter((p) => p && p.kind === 'student');
export const deptOf = (i: Inst, id: string | null | undefined): Dept | undefined => i.depts.find((d) => d.id === id && !d.closed);
export const liveDepts = (i: Inst): Dept[] => i.depts.filter((d) => !d.closed);
export const deptFor = (i: Inst, major: string): Dept | undefined => liveDepts(i).find((d) => d.majors.includes(major as never));
/** Képviselt létszám: a szimulált személyek száma a képviseleti súllyal szorozva. */
export const headcount = (i: Inst): number => Math.round(i.students.length * i.ws);
export const staffcount = (i: Inst): number => Math.round(i.teachers.length * i.wt);

/** Bejegyzés a krónikába. A krónika minden sora a szimulációban történt; a dokumentált történet az adatbázisból, külön jelenik meg. */
export function chron(m: MWorld, kind: ChronKind, text: string, o: { inst?: InstId; who?: (PersonId | null | undefined)[]; w?: number } = {}): void {
  const c: Chron = { day: m.day, kind, text: cap(fixArt(text)), w: o.w ?? 0.5 }; if (o.inst) c.inst = o.inst; const who = (o.who ?? []).filter(Boolean) as PersonId[]; if (who.length) c.who = who;
  m.chron.push(c);
}
/** A régi, kis súlyú bejegyzések kikerülnek; a fontosak (vezetőváltás, választás, reform, alapítás) végig megmaradnak. */
export function trimChron(m: MWorld): void {
  if (m.chron.length < 2600) return; const cut = m.day - 365 * 6;
  m.chron = m.chron.filter((c) => c.w >= 0.6 || c.day > cut || (c.inst === m.focus && c.w >= 0.45 && c.day > cut - 365 * 10));
}
/** Sor a személy életpálya-naplójába (legfeljebb 14 marad). */
export function note(m: MWorld, p: P | undefined, text: string): void { if (!p) return; p.log.push([m.day, text]); if (p.log.length > 14) p.log.splice(1, p.log.length - 14); }
export const addStat = (m: MWorld, k: string, v = 1): void => { m.stats[k] = (m.stats[k] ?? 0) + v; };
export const acc = (i: Inst, k: string, v = 1): void => { i.acc[k] = (i.acc[k] ?? 0) + v; };

// ---------------------------------------------------------------- személyek kezelése
export function addPerson(m: MWorld, p: P): P { m.people[p.id] = p; usedNames(m).add(p.name); return p; }
/**
 * A személy kivezetése a szimulációból. Aki tanított, valós személy vagy a játékos karaktere, az megmarad (a tanár–tanítvány
 * leszármazás és az archívum miatt), csak lezárt állapotba kerül; a többiek rekordja törlődik, a nevük felszabadul.
 */
export function dropPerson(m: MWorld, p: P, why?: string): void {
  if (p.inst) leaveInst(m, p);
  if (why && !p.end) p.end = [m.day, why];
  if (p.t || p.q || p.you) { p.kind = 'gone'; p.rel = {}; if (p.log.length > 8) p.log.splice(0, p.log.length - 8); return; }
  delete m.people[p.id]; usedNames(m).delete(p.name);
}
/** Teljes törlés (csak generált, a történetben nyomot nem hagyó szereplőre): a rekord megszűnik, a név felszabadul. */
export function erase(m: MWorld, p: P): void { if (p.inst) leaveInst(m, p); delete m.people[p.id]; usedNames(m).delete(p.name); }
/** Kilépés az intézményből (a névsorokból, tisztségekből, szenátusból). */
export function leaveInst(m: MWorld, p: P): void {
  const i = inst(m, p.inst); if (!i) { p.inst = null; return; }
  i.students = i.students.filter((x) => x !== p.id); i.teachers = i.teachers.filter((x) => x !== p.id); i.senate = i.senate.filter((x) => x !== p.id);
  if (i.rector === p.id) i.rector = null; for (const k in i.vices) if (i.vices[k] === p.id) i.vices[k] = null; for (const k in i.deans) if (i.deans[k] === p.id) i.deans[k] = null;
  for (const d of i.depts) if (d.head === p.id) d.head = null; for (const s of i.schools) if (s.head === p.id) s.head = null;
  if (p.t) { delete p.t.office; delete p.t.of; delete p.t.senator; delete p.t.school; }
  p.inst = null; p.dept = null;
}
export const isReal = (p: P | undefined | null): boolean => !!p?.q;

// ---------------------------------------------------------------- viszonyok
/** Két szereplő viszonya −100…100. Két valós személy között a program nem tart nyilván személyes viszonyt. */
export const relOf = (a: P, b: P): number => (a.q && b.q ? 0 : a.rel[b.id] ?? 0);
export function shiftRel(a: P, b: P, v: number): void {
  if (a.id === b.id || (a.q && b.q)) return;
  a.rel[b.id] = clamp((a.rel[b.id] ?? 0) + v, -100, 100); b.rel[a.id] = clamp((b.rel[a.id] ?? 0) + v * 0.8, -100, 100);
}
/** A viszonytérkép ritkítása: szereplőnként a tizenkét legerősebb marad. */
export function pruneRel(m: MWorld, p: P): void {
  const k = Object.keys(p.rel); for (const id of k) if (!m.people[id] || m.people[id].kind === 'gone') delete p.rel[id];
  const l = Object.entries(p.rel); if (l.length <= 12) return; l.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); p.rel = Object.fromEntries(l.slice(0, 12));
}

// ---------------------------------------------------------------- pedagógiai álláspont
/** A tanszék vonala: az intézményi profil a tanszék jellegéből adódó eltolással. */
export function deptLine(i: Inst, d: Dept | undefined): number[] { return d?.pos?.length === NPD ? d.pos : i.pos; }
/** Az oktató álláspontja: generált szereplőnél saját, valós személynél a tanszéke (annak híján az intézmény) vonala. */
export function posOf(m: MWorld, p: P): number[] {
  if (!p.q && p.pos) return p.pos; const i = inst(m, p.inst), line = i ? deptLine(i, deptOf(i, p.dept)) : p.pos ?? new Array(NPD).fill(0.5);
  // valós személy: ahol a szakmai profilja ismert (dokumentált megnyilvánulásból), ott a saját értéke dönt; a többi dimenzióban a tanszék vonala
  return p.q && p.ap ? apToPos(line, p.ap) : line;
}
/** A hallgató elvárásai a képzéssel szemben, a jellemvonásaiból és az érdeklődéséből (valós személynél semleges). */
export function prefOf(p: P): number[] {
  const t = p.tr, open = clamp((p.taste[4] + p.taste[3] * 0.6 + p.taste[7] + p.taste[6] * 0.8 + p.taste[0] * 0.5) * 1.5, 0, 1), d = t[TR.innov] - t[TR.trad];
  return [clamp(0.25 + 0.6 * open, 0, 1), clamp(0.5 + 0.45 * d, 0, 1), clamp(0.5 + 0.4 * d + 0.15 * (t[TR.amb] - 0.5), 0, 1), clamp(0.2 + 0.7 * p.sk[SK.creat] + 0.2 * d, 0, 1), clamp(0.5 + 0.4 * (t[TR.coop] - t[TR.amb]), 0, 1)];
}
/** Szakmai befolyás az intézményben 0…1: ismertség, fokozat, tisztség, vezetői képesség. Az állapotból számolt érték, nem jellemvonás. */
export function influence(p: P): number {
  const t = p.t; if (!t) return 0; const off = t.office === 'rector' ? 1 : t.office === 'vice' ? 0.7 : t.office === 'dean' ? 0.6 : t.office === 'head' ? 0.5 : t.senator ? 0.3 : 0.1;
  return clamp(0.35 * p.fame + 0.25 * off + 0.2 * (Math.min(t.rank, 3) / 3) + 0.2 * p.sk[SK.lead], 0, 1);
}
export const fit = (a: readonly number[], b: readonly number[]): number => clamp(1 - 1.5 * pdist(a, b), 0, 1);
export { PD };
