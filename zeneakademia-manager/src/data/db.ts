/**
 * Dokumentált valós személyek és intézmények.
 * Források, elsőbbségi sorrendben: 1. a többforrású kutatási réteg (research.ts: hivatalos intézményi lapok és dokumentumok, nyilvántartások, sajtó, lexikonok;
 * minden adat forrással, dátummal, érvényességgel és ellenőrzöttségi fokozattal); 2. kézi sorok (a Zeneakadémia vezetői a magyar Wikipédia listája szerint);
 * 3. Wikidata (CC0). Ahol a kutatási réteg megnevez valakit, ott az érvényes; a Wikidata csak ott dönt, ahol a kutatás nem talált adatot.
 * Csak tény szerepel itt: név, születési és halálozási dátum, szak, tanulmányok, alkalmazás, tisztség, díj, tanár–tanítvány kapcsolat.
 * A játékbeli paraméterek (képességek, ismertség) külön, a model.ts-ben készülnek átlátható szabályokkal, és nem tényállítások.
 * A nem nyilvános hallgatói adatok nem szerepelnek: csak az kerül ide, akinek nyilvános Wikidata-eleme van, továbbá az a vezető, akit a kézi forrás megnevez (nowd jelöléssel, csak az ott közölt adatokkal).
 */
import lfzeJson from '../../data/people/lfze.json' with { type: 'json' };
import intlJson from '../../data/people/intl.json' with { type: 'json' };
import instJson from '../../data/inst/institutions.json' with { type: 'json' };
import type { Major } from '../sim/dims.ts';
import { type RFact, type RInst, type RSection, type RSource, type RWho, liveIn, OPEN, researchLeaderIn, researchList, researchOf, sourcesOf, VERIF_HU } from './research.ts';

/** [fajta, …]: edu/emp: szervezet, kezdet, vég, meta | pos: megnevezés, kezdet, vég, meta | awd: díj, év | stu: a tanár azonosítója | mem: szervezet */
export type Rec = [string, ...unknown[]];
export interface RecMeta { of?: string; role?: string; deg?: string; maj?: string; manual?: boolean; y?: boolean; approx?: boolean; src?: string; /** a záró év kézi forrásból való (a sor többi része Wikidata) */ endManual?: boolean; /** a munkahelyi sorban megnevezett tisztség vége */ roleTo?: string;
  /** a sor a kutatási rétegből való: [intézmény, szakasz, sorszám] – ezen át érhető el a forrás, az idézet és az ellenőrzöttség */ res?: [string, RSection, number];
  /** a forrás egy időpont állapotát mutatja (például a mai névsort) */ asOf?: string; /** dokumentált szervezeti egység */ unit?: string;
  /** a fordító leképezése a játék fogalmaira (modellszabály, nem tény): oktatói fokozat, tanszéktípus, kar, rektorhelyettesi terület, a tisztség fajtája, a vezetői cím magyar köznévi alakja */ rank?: number; dept?: string; fac?: string; slot?: string; orole?: string; hu?: string; acting?: boolean; /** a vezetett egység tanszéki szintű */ top?: boolean }
export interface RealPerson { q: string; n: string; en?: string; b?: string; d?: string; x?: 0 | 1; sl?: number; maj: Major[]; occ?: string[]; gen?: string[]; /** nincs azonosítható Wikidata-eleme: kézi vagy kutatott személy, csak a forrásban közölt adatokkal */ nowd?: boolean; /** a név az eredeti írásrendszerben */ orig?: string; o: Rec[] }
export interface RealInst { id: string; q: string; n: string; en: string; city: string; cityEn?: string; iso: string; founded: number; lat?: number; lon?: number; web?: string; students: number | null; studentsYear?: number | null; staff: number | null; people: { edu: number; emp: number }; alt?: string[] }
interface PeopleFile { status: string; source: string; url: string; retrieved: string; note: string; inst?: string; counts?: Record<string, number>; orgs: Record<string, string>; others?: Record<string, { n: string; b?: string; d?: string }>; people: RealPerson[] }
interface InstFile { status: string; source: string; retrieved: string; note: string; list: RealInst[] }

export const LFZE = lfzeJson as unknown as PeopleFile;
export const INTL = intlJson as unknown as PeopleFile;
export const INST_FILE = instJson as unknown as InstFile;
export const REAL_INSTS: RealInst[] = INST_FILE.list;
export const DATA_VERSION = `wd-${LFZE.retrieved}`;

const byQ = new Map<string, RealPerson>();
for (const p of INTL.people) byQ.set(p.q, p);
for (const p of LFZE.people) byQ.set(p.q, p); // a részletes rekord az elsődleges
const instByQ = new Map<string, RealInst>();
for (const i of REAL_INSTS) { instByQ.set(i.q, i); for (const a of i.alt ?? []) instByQ.set(a, i); }
const ORGS: Record<string, string> = { ...INTL.orgs, ...LFZE.orgs };
const OTHERS: Record<string, { n: string; b?: string; d?: string }> = { ...(INTL.others ?? {}), ...(LFZE.others ?? {}) };

const meta = (r: Rec): RecMeta => (typeof r[r.length - 1] === 'object' && r[r.length - 1] !== null ? (r[r.length - 1] as RecMeta) : {});
export const recMeta = meta;
export const yearOf = (s: unknown): number | null => (typeof s === 'string' && /^\d{4}/.test(s) ? +s.slice(0, 4) : null);
const LEAD = /rektor|igazgató|elnök|director|president|principal|rector/i;
/** Vezetői megnevezés-e: a helyettes és a testületi tag nem az, kivéve a vezetői feladatokkal megbízott helyettest. A kutatási réteg vezetői sorai mindig azok, a többi tisztségviselői sora soha. */
const isLead = (t: unknown, m?: RecMeta): boolean => { if (m?.res) return m.res[1] === 'leaders'; const x = String(t); return LEAD.test(x) && (!/helyettes|tagja/i.test(x) || /feladatokkal megbízott/i.test(x)); };

// ---- a kutatási réteg beolvasztása: a forrásolt vezetők, tisztségviselők és oktatók a személyek pályájának sorai lesznek ----
/** A játékban szerepet kapó tisztségfajták; a kancellár, a gazdasági vezető, a könyvtárigazgató, a múzeum és a gyakorlóiskola vezetője nem oktató: ők csak az intézmény dokumentált adatlapján jelennek meg.
 * Ugyanígy az előkészítő tagozat, a gyakorlóiskola oktatói és a nyugalmazott (emeritus) tanárok sem kerülnek a játék névsorába. */
const TEACHING_ROLES = new Set(['vice', 'dean', 'head', 'provost']);
for (const I of researchList()) {
  const R = REAL_INSTS.find((x) => x.id === I.id); if (!R) continue;
  const who = (w: RWho, major?: Major): RealPerson => {
    let p = byQ.get(w.pid); if (!p) { p = { q: w.pid, n: w.name, ...(w.orig ? { orig: w.orig } : {}), nowd: true, maj: [], o: [] }; byQ.set(w.pid, p); } else if (w.orig && !p.orig) p.orig = w.orig;
    if (major && !p.maj.includes(major) && (p.nowd || !p.maj.length)) p.maj.push(major); return p;
  };
  const ovl = (r: Rec, f: RFact): boolean => { const a = yearOf(r[2]), b = yearOf(r[3]), s = yearOf(f.from ?? f.asOf), e = yearOf(f.to) ?? (f.asOf ? yearOf(f.asOf) : null); return a === null || s === null || ((b ?? 9999) >= s && a <= (e ?? 9999)); };
  I.leaders.forEach((f, k) => { const p = who(f);
    // ugyanarról a vezetői megbízásról a Wikidata vagy a kézi sor adata helyébe a kutatott, forrásolt sor lép
    p.o = p.o.filter((r) => !(r[0] === 'pos' && !meta(r).res && instByQ.get(String(meta(r).of)) === R && isLead(r[1]) && ovl(r, f)));
    p.o.push(['pos', f.title, f.from ?? null, f.to ?? null, { of: R.q, res: [I.id, 'leaders', k], ...(f.acting ? { acting: true } : {}), ...(f.hu ? { hu: f.hu } : {}) }]); });
  I.officers.forEach((f, k) => { if (!TEACHING_ROLES.has(f.role) || (f.role === 'head' && !f.teach)) return; const p = who(f);
    p.o.push(['pos', f.title, f.from ?? null, f.to ?? null, { of: R.q, res: [I.id, 'officers', k], orole: f.role, ...(f.asOf ? { asOf: f.asOf } : {}), ...(f.unit ? { unit: f.unit } : {}), ...(f.slot ? { slot: f.slot } : {}), ...(f.dept ? { dept: f.dept } : {}), ...(f.fac ? { fac: f.fac } : {}), ...(f.top ? { top: true } : {}) }]); });
  I.teachers.forEach((f, k) => { if (f.emer || f.pre) return; const p = who(f, f.major);
    p.o.push(['emp', R.q, f.from ?? null, f.to ?? null, { res: [I.id, 'teachers', k], ...(f.title ? { role: f.title } : {}), ...(f.asOf ? { asOf: f.asOf } : {}), ...(f.unit ? { unit: f.unit } : {}), ...(f.dept ? { dept: f.dept } : {}), ...(f.rank != null ? { rank: f.rank } : {}) }]); });
  // nevezetes növendékek: csak annál, akinek már van nyilvános adatlapja, és a tanulmányairól még nincs sor
  I.alumni.forEach((f, k) => { const p = f.q ? byQ.get(f.q) : undefined; if (p && !p.o.some((r) => r[0] === 'edu' && instByQ.get(String(r[1])) === R)) p.o.push(['edu', R.q, f.from ?? null, f.to ?? null, { res: [I.id, 'alumni', k] }]); });
}
/** A sorhoz tartozó kutatott adat (forrásokkal, idézettel), ha a sor a kutatási rétegből való. */
export function factOf(r: Rec): { I: RInst; f: RFact; sources: RSource[] } | null {
  const x = meta(r).res; if (!x) return null; const I = researchOf(x[0]), f = I ? (I[x[1]] as RFact[])[x[2]] : undefined; return I && f ? { I, f, sources: sourcesOf(I, f) } : null;
}
/** Érvényes-e a kutatott sor az adott év kezdőnapján. */
const resValid = (r: Rec, y: number): boolean => { const x = factOf(r); return !!x && liveIn(x.I, meta(r).res![1], x.f, y); };
/** A személy kutatott, az adott évben érvényes sorai az intézménynél (tisztség, beosztás, tanszék): a kezdőnapi besoroláshoz. */
export const docRows = (p: RealPerson, inst: RealInst, y: number): Rec[] => p.o.filter((r) => meta(r).res && (r[0] === 'pos' ? same(meta(r).of, inst) : r[0] === 'emp' && same(r[1], inst)) && resValid(r, y));

export const person = (q?: string | null): RealPerson | undefined => (q ? byQ.get(q) : undefined);
/** A kézi sorok forrása (a felület forrásmegjelöléséhez). */
export const MANUAL_SOURCE = { name: 'a magyar Wikipédia „Liszt Ferenc Zeneművészeti Egyetem” szócikkének vezetőlistája', url: 'https://hu.wikipedia.org/wiki/Liszt_Ferenc_Zeneművészeti_Egyetem' };
export const allPeople = (): RealPerson[] => [...byQ.values()];
export const realInst = (q?: string | null): RealInst | undefined => (q ? instByQ.get(q) : undefined);
export const realInstById = (id: string): RealInst | undefined => REAL_INSTS.find((i) => i.id === id);
/** Egy szervezet vagy iskola neve: a játék intézményeinél a saját név, egyébként a forrás címkéje. */
export const orgName = (q: string): string => instByQ.get(q)?.n ?? ORGS[q] ?? q;
/** Egy személy neve az adatbázisból (a tanár–tanítvány kapcsolatoknál a csak hivatkozott személyeké is). */
export const nameOf = (q: string): string => byQ.get(q)?.n ?? OTHERS[q]?.n ?? q;
export const bornYear = (p: RealPerson): number | null => yearOf(p.b);
export const diedYear = (p: RealPerson): number | null => yearOf(p.d);
/** Ugyanarra az intézményre mutat-e a rekord (az összevont elemek, például a régi és az új párizsi konzervatórium, egynek számítanak). */
const same = (q: unknown, inst: RealInst): boolean => q === inst.q || (inst.alt ?? []).includes(String(q));

let names: Set<string> | null = null;
/** Minden ismert valós személy neve, minden névalakkal: generált szereplő ilyen nevet nem kaphat. */
export const realNames = (): Set<string> => (names ??= new Set([...byQ.values()].flatMap((p) => [p.n, p.en].filter((x): x is string => !!x)).concat(Object.values(OTHERS).map((o) => o.n))));

export interface Span { from: number; to: number; /** a forrás évszámot ad (legalább az egyik végpontra) */ dated: boolean; /** az időszakot a szabály becsülte, mert a forrás nem közli */ est: boolean }
/**
 * Mikor tanított a személy az intézményben. Ha a forrás közli az éveket, azok érvényesek. Ha csak a tényt közli (alkalmazásban állt),
 * az időszak szabályból számított becslés: 30 éves kortól 68 éves korig, legfeljebb a halál évéig. A becslés jelölve van, és a felület kiírja.
 */
export function teachSpan(p: RealPerson, inst: RealInst): Span | null {
  const b = bornYear(p), d = diedYear(p); let best: Span | null = null;
  for (const r of p.o) {
    const emp = r[0] === 'emp' && same(r[1], inst), pos = r[0] === 'pos' && same(meta(r).of, inst); if (!emp && !pos) continue;
    const s = yearOf(r[2]), e = yearOf(r[3]), a = yearOf(meta(r).asOf); let from: number, to: number, est = false;
    if (s !== null && e !== null) { from = s; to = e; }
    else if (a !== null && e === null) { from = s ?? a; to = a + 1; } // a kutatott névsor egy időpont állapota: abban az évben és a rákövetkezőben érvényes
    else if (s !== null) { from = s; to = Math.min(d ?? 9999, meta(r).res ? s + OPEN.teachers![0] : b !== null ? b + 70 : s + 35); est = true; }
    else if (e !== null) { to = e; from = meta(r).res ? e - OPEN.teachers![1] : Math.max(b !== null ? b + 26 : e - 30, e - 40); est = true; }
    else { if (b === null) continue; from = b + 30; to = Math.min(d ?? 9999, b + 68); est = true; }
    if (to < from) continue; const dated = s !== null || e !== null;
    if (!best) best = { from, to, dated, est }; else { best = { from: Math.min(best.from, from), to: Math.max(best.to, to), dated: best.dated || dated, est: best.est && est }; }
  }
  return best;
}
/** Mikor tanult a személy az intézményben; évszám nélkül a 18–23 éves kor a becslés. */
export function studySpan(p: RealPerson, inst: RealInst): Span | null {
  const b = bornYear(p); let best: Span | null = null;
  for (const r of p.o) {
    if (r[0] !== 'edu' || !same(r[1], inst)) continue; const s = yearOf(r[2]), e = yearOf(r[3]); let from: number, to: number, est = false;
    if (s !== null && e !== null) { from = s; to = e; } else if (s !== null) { from = s; to = s + 5; est = true; } else if (e !== null) { to = e; from = e - 5; est = true; } else { if (b === null) continue; from = b + 18; to = b + 23; est = true; }
    if (!best) best = { from, to, dated: s !== null || e !== null, est }; else best = { from: Math.min(best.from, from), to: Math.max(best.to, to), dated: best.dated || s !== null || e !== null, est: best.est && est };
  }
  return best;
}
export const aliveIn = (p: RealPerson, y: number): boolean => { const b = bornYear(p), d = diedYear(p); return (b === null || b <= y) && (d === null || d >= y); };
/** Végrehajtó vezetői cím: ha ugyanarra az évre testületi elnök és rektor vagy igazgató is dokumentált, az utóbbi az intézmény vezetője. */
const EXEC = /rektor|igazgató|director|principal|rector/i;
/** Ennyi évig fogadható el a kezdőnapon érvényes tényként egy záró dátum nélküli vezetői bejegyzés (két szokásos négyéves ciklus). A régebbi lezáratlan adat a forrás lekérdezéskori állapotát tükrözi, nem a kezdőnapét: az ilyen intézmény élére generált szereplő kerül. */
export const OPEN_MAX = 8;
/** A játszmák kezdőnapja az adott évben (hónap-nap): szeptember 1. A napra pontos kezdetű tisztség csak akkor számít, ha eddig a napig megkezdődött. */
export const START_MD = '09-01';
/** Az intézmény dokumentált vezetője az adott év kezdőnapján (rektor, igazgató, elnök), ha a forrás vagy a kézi sor megnevezi. */
export function leaderIn(inst: RealInst, y: number, md: string = START_MD): { p: RealPerson; r: Rec } | null {
  // 1. a kutatási réteg (hivatalos és keresztellenőrzött források) dönt, ha megnevez vezetőt erre a napra
  const rl = researchLeaderIn(inst.id, y, md);
  if (rl) { const p = byQ.get(rl.f.pid), r = p?.o.find((x) => { const z = meta(x).res; return !!z && z[0] === inst.id && z[1] === 'leaders' && z[2] === rl.i; }); if (p && r) return { p, r }; }
  // 2. kézi sor vagy Wikidata
  let best: { p: RealPerson; r: Rec; s: number } | null = null;
  for (const p of byQ.values()) for (const r of p.o) {
    if (r[0] !== 'pos' || meta(r).res || !same(meta(r).of, inst) || !isLead(r[1])) continue;
    const s = yearOf(r[2]), e = yearOf(r[3]); if (s === null || s > y || (e !== null && e < y)) continue; if (e === null && diedYear(p) !== null && diedYear(p)! < y) continue;
    if (s === y && typeof r[2] === 'string' && r[2].length >= 10 && r[2].slice(5) > md) continue; // az év későbbi napján kezdődik
    if (e === null && y - s > OPEN_MAX) continue; // lezáratlan, régi bejegyzés: a forrás valószínűleg nem követte a váltást
    const k = s + (EXEC.test(String(r[1])) ? 10000 : 0); if (!best || k > best.s) best = { p, r, s: k };
  }
  return best ? { p: best.p, r: best.r } : null;
}
/** A legutóbbi záró dátum nélküli vezetői bejegyzés, amelyet a játék a kora miatt már nem tekint érvényesnek az adott évben (csak tájékoztatásul, a felületnek). */
export function staleLeaderIn(inst: RealInst, y: number): { p: RealPerson; r: Rec } | null {
  if (leaderIn(inst, y)) return null; let best: { p: RealPerson; r: Rec; s: number } | null = null;
  for (const p of byQ.values()) for (const r of p.o) {
    if (r[0] !== 'pos' || meta(r).res || !same(meta(r).of, inst) || !isLead(r[1])) continue;
    const s = yearOf(r[2]); if (s === null || s > y || yearOf(r[3]) !== null || y - s <= OPEN_MAX || (diedYear(p) !== null && diedYear(p)! < y)) continue;
    if (!best || s > best.s) best = { p, r, s };
  }
  return best ? { p: best.p, r: best.r } : null;
}
/** Az intézmény dokumentált vezetőinek sora időrendben. */
export function leadersOf(inst: RealInst): { p: RealPerson; r: Rec }[] {
  const l: { p: RealPerson; r: Rec }[] = [];
  for (const p of byQ.values()) for (const r of p.o) if (r[0] === 'pos' && same(meta(r).of, inst) && isLead(r[1], meta(r))) l.push({ p, r });
  return l.sort((a, b) => (yearOf(a.r[2]) ?? 0) - (yearOf(b.r[2]) ?? 0));
}
const span = (a: unknown, b: unknown): string => { const s = typeof a === 'string' ? a.slice(0, 4) : '', e = typeof b === 'string' ? b.slice(0, 4) : ''; return s || e ? `${s}–${e}` : 'évszám nélkül'; };
/** Egy pályaállomás olvasható leírása: [megnevezés, időszak, forrás]. */
export function describeRec(r: Rec): [string, string, string] {
  const m = meta(r), x = factOf(r), src = x ? `${[...new Set(x.sources.map((s) => s.pub))].join('; ')} (${VERIF_HU[x.f.v]})` : m.manual ? 'kézi sor (magyar Wikipédia)' : m.endManual ? 'Wikidata; a záró év kézi sor (magyar Wikipédia)' : 'Wikidata';
  if (x && m.asOf && !r[2] && !r[3]) { const what = r[0] === 'emp' ? `${m.role ? m.role + ': ' : 'oktató: '}${orgName(String(r[1]))}${m.unit ? `, ${m.unit}` : ''}` : `${String(r[1])}${m.unit ? `, ${m.unit}` : ''}${m.of ? ` (${orgName(m.of)})` : ''}`; return [what, `${m.asOf} állapota`, src]; }
  switch (r[0]) {
    case 'edu': return [`tanulmányok: ${orgName(String(r[1]))}${m.maj ? ` (${m.maj})` : ''}${m.deg ? `, ${m.deg}` : ''}`, span(r[2], r[3]), src];
    case 'emp': return [`${m.role ? m.role + (m.roleTo ? ` (a tisztség ${m.roleTo}-ig)` : '') + ': ' : 'alkalmazásban: '}${orgName(String(r[1]))}${m.unit ? `, ${m.unit}` : ''}`, span(r[2], r[3]), src];
    case 'pos': return [`${String(r[1])}${m.acting ? ' (megbízott)' : ''}${m.unit ? `, ${m.unit}` : ''}${m.of ? ` (${orgName(m.of)})` : ''}`, span(r[2], r[3]) + (m.approx ? ' (közelítő)' : ''), src];
    case 'awd': return [String(r[1]), r[2] ? String(r[2]).slice(0, 4) : 'évszám nélkül', src];
    case 'stu': return [`tanára: ${nameOf(String(r[1]))}`, '', src];
    case 'mem': return [`tag: ${String(r[1])}`, '', src];
    default: return [String(r[1] ?? ''), '', src];
  }
}
/** A személy dokumentált pályája az adott évig (történelmi kezdőpontnál a későbbi pálya nem jelenhet meg tényként). */
export const recordsUntil = (p: RealPerson, y: number): Rec[] => p.o.filter((r) => { if (r[0] === 'stu' || r[0] === 'mem') return true; const s = yearOf(r[2]) ?? yearOf(meta(r).asOf); return s === null ? r[0] !== 'awd' : s <= y; });
/** A személy dokumentált tanárai és tanítványai (a teljes adatbázisból). */
export const teachersOf = (p: RealPerson): string[] => p.o.filter((r) => r[0] === 'stu').map((r) => String(r[1]));
let pupils: Map<string, string[]> | null = null;
export function pupilsOf(q: string): string[] { if (!pupils) { pupils = new Map(); for (const p of byQ.values()) for (const t of teachersOf(p)) { const l = pupils.get(t) ?? []; l.push(p.q); pupils.set(t, l); } } return pupils.get(q) ?? []; }
/** Kik tartoznak dokumentáltan az intézményhez az adott évben: oktatók és hallgatók az időszak jelölésével. */
export function rosterIn(inst: RealInst, y: number): { teachers: { p: RealPerson; s: Span; /** a kutatási réteg erre az évre dokumentálja */ doc?: boolean }[]; students: { p: RealPerson; s: Span }[] } {
  const teachers: { p: RealPerson; s: Span; doc?: boolean }[] = [], students: { p: RealPerson; s: Span }[] = [];
  for (const p of byQ.values()) {
    // születési év nélkül csak az kerülhet a névsorba, akit a kutatási réteg erre az évre az intézmény oktatójaként vagy tisztségviselőjeként dokumentál
    const b = bornYear(p), doc = docRows(p, inst, y).length > 0; if (!aliveIn(p, y) || (b === null && !doc)) continue; const age = b !== null ? y - b : null;
    const t = teachSpan(p, inst); if (t && t.from <= y && t.to >= y && (age === null ? doc : age >= 22 && age <= 78)) { teachers.push({ p, s: t, ...(doc ? { doc: true } : {}) }); continue; }
    if (age === null) continue;
    const s = studySpan(p, inst); if (s && s.from <= y && s.to >= y && age >= 14 && age <= 32) students.push({ p, s });
  }
  return { teachers, students };
}
