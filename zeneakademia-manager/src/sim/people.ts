/**
 * Személyek létrehozása: generált hallgatók és oktatók, valamint valós személyek felvétele a szimulációba.
 *
 * Valós személy: a jellemvonásai mind semlegesek (0,5), saját pedagógiai álláspontja nincs (a tanszéke vonalán áll), a képességei és az
 * ismertsége pedig kizárólag a dokumentált pályájából, az itt leírt szabályokkal számolódnak (realParams). Ezek játékparaméterek,
 * nem tényállítások a személyről. A program valós személyhez nem rendel halálesetet, botrányt vagy személyes konfliktust.
 */
import { type Rng, clamp, dlog, hashString } from '../engine/index.ts';
import { type RealPerson, bornYear, recMeta, yearOf as yOf } from '../data/db.ts';
import { genAp } from './adims.ts';
import { initAp } from './prof.ts';
import { MAJOR_STYLE, NPD, NST, PD, SK, SKILLS, TR, TRAITS, c01, type Major, type Prog } from './dims.ts';
import { makeName } from './names.ts';
import { addPerson, uid } from './core.ts';
import type { Inst, MWorld, P } from './types.ts';

const g = (r: Rng, mu: number, sd: number, lo = 0.03, hi = 0.97): number => clamp(r.n(mu, sd), lo, hi);
const r2 = (x: number): number => Math.round(x * 1000) / 1000;
/** Az érdeklődés kiinduló megoszlása: a világ trendje, a szak húzása és egyéni eltérés. */
export function makeTaste(m: MWorld, r: Rng, major: Major, spread = 0.5): number[] {
  const t = m.trend.map((x) => x * (1 - spread + 2 * spread * r.f())), lean = MAJOR_STYLE[major] ?? {};
  (['early', 'classic', 'romantic', 'modern', 'contemp', 'opera', 'folk', 'jazz'] as const).forEach((s, i) => { t[i] += lean[s] ?? 0; });
  const s = t.reduce((a, b) => a + b, 0) || 1; return t.map((x) => r2(x / s));
}
const CREATIVE: Major[] = ['composition', 'jazz', 'folk', 'early', 'church', 'organ', 'pop', 'film'];
const THEORY: Major[] = ['musicology', 'composition', 'conducting', 'choir', 'pedagogy', 'church'];
/** Generált hallgató a felvételin: az adottság eloszlása az intézmény vonzerejétől függ. */
export function makeStudent(m: MWorld, r: Rng, i: Inst, major: Major, prog: Prog, year: number, home: string, attach = true): P {
  const sex = (r.bool(major === 'voice' || major === 'flute' || major === 'harp' || major === 'pedagogy' ? 0.62 : ['trumpet', 'trombone', 'tuba', 'bass', 'perc', 'conducting', 'composition'].includes(major) ? 0.24 : 0.48) ? 1 : 0) as 0 | 1;
  const talent = g(r, 0.5 + 0.2 * i.prestige, 0.13, 0.18, 0.99), adv = prog === 'BA' ? 0 : prog === 'MA' ? 0.1 : 0.17, age = (prog === 'BA' ? 18 : prog === 'MA' ? 21 : 25) + r.int(0, prog === 'DLA' ? 5 : 2);
  const sk = new Array(SKILLS.length).fill(0), perf = !['musicology', 'pedagogy', 'composition', 'film'].includes(major);
  sk[SK.tech] = perf ? g(r, 0.28 + 0.42 * talent + adv, 0.06) : g(r, 0.3 + 0.2 * talent, 0.08);
  sk[SK.mus] = g(r, 0.26 + 0.4 * talent + adv, 0.07);
  sk[SK.ai] = g(r, 0.34 + 0.12 * talent + adv * 0.8, 0.1);
  sk[SK.creat] = g(r, (CREATIVE.includes(major) ? 0.5 : 0.34) + adv * 0.5, 0.13);
  sk[SK.theory] = g(r, (THEORY.includes(major) ? 0.48 : 0.34) + adv * 0.8, 0.1);
  sk[SK.ens] = g(r, 0.3 + adv, 0.1); sk[SK.ped] = g(r, (major === 'pedagogy' ? 0.36 : 0.18) + adv * 0.6, 0.08); sk[SK.lead] = g(r, 0.3, 0.13); sk[SK.net] = g(r, 0.06 + adv * 0.5, 0.04, 0.01);
  const tr = TRAITS.map(() => g(r, 0.5, 0.17)); tr[TR.trad] = clamp(tr[TR.trad] - 0.35 * (tr[TR.innov] - 0.5), 0.03, 0.97);
  const p: P = { id: attach ? uid(m, 'p') : '', name: attach ? makeName(m, r, home, sex) : '', sex, born: year - age, home, kind: 'student', inst: i.id, dept: null, major, sk: sk.map(r2), tr: tr.map(r2), talent: r2(talent), taste: makeTaste(m, r, major), fame: 0.01, sat: 0.62, rel: {}, log: [],
    s: { prog, year: 1, since: m.day, teacher: null, credits: 0, gpa: 0, fee: false, schol: 0, stress: 0.3, comps: 0, concerts: 0, works: 0, rep: 0 } };
  return attach ? addPerson(m, p) : p;
}
/** Felvételi pontszám (0…1): a meghallgatás súlyait az intézmény felvételi szabályzata adja. */
export const audition = (i: Inst, p: P): number => { const w = i.pol.adm.w; return w[0] * p.sk[SK.tech] + w[1] * p.sk[SK.mus] + w[2] * p.sk[SK.theory] + w[3] * p.sk[SK.creat]; };
/**
 * Az egyetemi oktató szakmai alapszintje képességenként (a SKILLS sorrendjében). Mérésből származik: ekkora szinten áll be hosszú távon az oktatói kar,
 * amikor már a szimulációban végzett hallgatók legjobbjai tanítanak. A generált oktatók e körül szóródnak; a valós személyek is erről a semleges
 * alapszintről indulnak, hogy a modell ne ítélje őket se jobbnak, se gyengébbnek a kitalált szereplőknél.
 */
export const TEACH_BASE: readonly number[] = [0.85, 0.86, 0.8, 0.66, 0.76, 0.76, 0.64, 0.46, 0.42];
/** A felvételin sikeres jelentkező beiratkozik: azonosítót és nevet kap, és bekerül a világba. */
export function enroll(m: MWorld, r: Rng, p: P): P { p.id = uid(m, 'p'); p.name = makeName(m, r, p.home, p.sex); return addPerson(m, p); }
/** Generált oktató (a kiinduló kar feltöltéséhez és a külső felvételhez). `age`: életkor, `line`: a tanszék vonala, amely körül az álláspontja szór. */
export function makeTeacher(m: MWorld, r: Rng, i: Inst, major: Major, year: number, home: string, age: number, line: readonly number[], spread = 0.13): P {
  const sex = (r.bool(year < 1950 ? 0.12 : year < 1990 ? 0.28 : 0.4) ? 1 : 0) as 0 | 1, talent = g(r, 0.72 + 0.14 * i.prestige, 0.09, 0.4, 0.99), exp = clamp((age - 26) / 30, 0, 1), dt = talent - 0.83, de = exp - 0.5;
  const sk = new Array(SKILLS.length).fill(0), perf = !['musicology', 'pedagogy', 'film'].includes(major), B = TEACH_BASE;
  sk[SK.tech] = perf ? g(r, B[SK.tech] + 0.45 * dt, 0.05) : g(r, 0.5, 0.1); sk[SK.mus] = g(r, B[SK.mus] + 0.45 * dt + 0.03 * de, 0.05); sk[SK.ai] = g(r, B[SK.ai] + 0.14 * de + 0.2 * dt, 0.08);
  sk[SK.creat] = g(r, B[SK.creat] + (CREATIVE.includes(major) ? 0.12 : -0.03), 0.12); sk[SK.theory] = g(r, B[SK.theory] + (THEORY.includes(major) ? 0.08 : -0.03), 0.09); sk[SK.ens] = g(r, B[SK.ens], 0.1);
  sk[SK.ped] = g(r, B[SK.ped] + 0.16 * de, 0.12); sk[SK.lead] = g(r, B[SK.lead] + 0.12 * de, 0.15); sk[SK.net] = g(r, B[SK.net] + 0.3 * de, 0.12);
  const tr = TRAITS.map(() => g(r, 0.5, 0.17)); tr[TR.trad] = clamp(tr[TR.trad] - 0.35 * (tr[TR.innov] - 0.5) + 0.12 * (exp - 0.5), 0.03, 0.97);
  // álláspont: a tanszék vonala körül; az újító jellem a megújító, a hagyománytisztelő az őrző irányba húz
  const d = tr[TR.innov] - tr[TR.trad], pos = line.map((x, k) => c01(x + r.n(0, spread) + (k <= PD.creat || k === PD.reform || k === PD.tech ? 0.16 * d : 0)));
  const fame = clamp(0.06 + 0.5 * (talent - 0.45) * (0.4 + 0.6 * exp) + r.n(0, 0.05), 0.02, 0.9), rank = age < 32 ? 0 : age < 40 ? (r.bool(0.6) ? 1 : 0) : age < 50 ? (r.bool(0.55) ? 2 : 1) : fame > 0.3 || r.bool(0.45) ? 3 : 2;
  const p: P = { id: uid(m, 'p'), name: makeName(m, r, home, sex), sex, born: year - age, home, kind: 'teacher', inst: i.id, dept: null, major, sk: sk.map(r2), tr: tr.map(r2), talent: r2(talent), pos: pos.map(r2), taste: makeTaste(m, r, major, 0.4), fame: r2(fame), sat: 0.62, rel: {}, log: [],
    t: { rank, since: m.day - 365 * Math.min(age - 26, r.int(1, 25)), rankSince: m.day - 365 * r.int(0, 5), load: 0, method: 'master', mexp: 60, concerts: 0, works: 0, grants: 0 } };
  p.ap = genAp(p, p.pos!);
  return addPerson(m, p);
}

// ---------------------------------------------------------------- valós személyek
const PERF_MAJ = new Set<string>(['piano', 'organ', 'harpsichord', 'harp', 'guitar', 'accordion', 'cimbalom', 'violin', 'viola', 'cello', 'bass', 'flute', 'oboe', 'clarinet', 'bassoon', 'sax', 'horn', 'trumpet', 'trombone', 'tuba', 'perc', 'voice', 'jazz', 'folk', 'early', 'church']);
/** A fő szak a dokumentált foglalkozásokból: az első előadói szak, annak híján az első. */
export const mainMajor = (p: RealPerson): Major => (p.maj.find((x) => PERF_MAJ.has(x)) ?? p.maj.find((x) => x !== 'pedagogy') ?? p.maj[0] ?? 'pedagogy') as Major;
/**
 * Játékparaméterek valós személyhez az adott évig dokumentált pályából. Szabályok:
 *  - ismertség: a nyilvános ismertség mérőszáma (Wikipédia-nyelvváltozatok száma) a pálya szakaszával arányosítva, plusz az addig elnyert díjak;
 *  - képességek: az egyetemi oktató szakmai alapszintjéről (TEACH_BASE) indulnak, vagyis önmagukban nem minősítenek; az ismertséggel kissé nőnek;
 *    a zeneszerzők kreativitása, a zenetudósok és zeneszerzők elméleti tudása a dokumentált szakterület miatt kap többletet;
 *  - pedagógiai készség: a dokumentált tanítás éveivel nő, és azzal, hány dokumentált tanítványa van;
 *  - vezetői képesség: a korábban betöltött, dokumentált vezetői tisztségekkel nő.
 * Ezek játékmechanikai értékek, nem a személyről szóló állítások.
 */
export function realParams(p: RealPerson, y: number, pupils: number): { sk: number[]; fame: number } {
  const b = bornYear(p) ?? y - 45, age = y - b, stage = clamp((age - 18) / 28, 0.1, 1), sl = p.sl ?? 1;
  const awards = p.o.filter((r) => r[0] === 'awd' && (yOf(r[2]) ?? 9999) <= y).length, lead = p.o.filter((r) => r[0] === 'pos' && (yOf(r[2]) ?? yOf(recMeta(r).asOf) ?? 9999) <= y && (!!recMeta(r).res || /rektor|igazgató|elnök|vezető|dékán|director|president|principal|rector|dean/i.test(String(r[1])))).length;
  const teachY = p.o.filter((r) => r[0] === 'emp' || (r[0] === 'pos' && recMeta(r).of)).reduce((a, r) => { const s = yOf(r[2]); return s !== null && s <= y ? Math.max(a, Math.min(y, yOf(r[3]) ?? y) - s) : a; }, 0) || Math.max(0, age - 32);
  const fame = clamp((0.05 + 0.125 * dlog(1 + sl) / dlog(2) / 1.6) * stage + 0.025 * Math.min(awards, 6), 0.03, 0.97);
  const sk = new Array(SKILLS.length).fill(0.5), has = (x: string): boolean => p.maj.includes(x as Major), perf = p.maj.some((x) => PERF_MAJ.has(x)), B = TEACH_BASE;
  sk[SK.tech] = perf ? B[SK.tech] + 0.1 * fame : 0.5; sk[SK.mus] = B[SK.mus] + 0.1 * fame; sk[SK.ai] = B[SK.ai] + 0.1 * fame + (has('musicology') ? 0.06 : 0);
  sk[SK.creat] = B[SK.creat] + (has('composition') ? 0.12 + 0.1 * fame : 0) + (has('jazz') || has('folk') ? 0.08 : 0); sk[SK.theory] = B[SK.theory] + (has('musicology') || has('composition') ? 0.1 : 0) + (has('conducting') ? 0.05 : 0);
  sk[SK.ens] = B[SK.ens] + 0.08 * fame; sk[SK.ped] = B[SK.ped] - 0.06 + Math.min(0.14, 0.006 * teachY) + Math.min(0.1, 0.02 * pupils) + (has('pedagogy') ? 0.04 : 0);
  sk[SK.lead] = B[SK.lead] + Math.min(0.3, 0.12 * lead) + 0.04 * stage; sk[SK.net] = 0.3 + 0.5 * fame;
  return { sk: sk.map((x) => r2(clamp(x, 0.2, 0.96))), fame: r2(fame) };
}
/** A dokumentált műfajokból és a szakból képzett érdeklődés (nem egyéni ízlésre vonatkozó állítás: a nyilvános szakterület leképezése). */
function realTaste(m: MWorld, p: RealPerson, major: Major): number[] {
  const t = m.trend.slice(), lean = MAJOR_STYLE[major] ?? {}; (['early', 'classic', 'romantic', 'modern', 'contemp', 'opera', 'folk', 'jazz'] as const).forEach((s, i) => { t[i] += lean[s] ?? 0; });
  for (const x of p.gen ?? []) { if (/jazz/i.test(x)) t[7] += 0.5; else if (/opera/i.test(x)) t[5] += 0.4; else if (/nép|folk|világzene/i.test(x)) t[6] += 0.4; else if (/kortárs|avantg|kísérleti|elektro/i.test(x)) t[4] += 0.4; else if (/barokk|régi|reneszánsz|középkor/i.test(x)) t[0] += 0.4; else if (/romanti/i.test(x)) t[2] += 0.3; }
  const s = t.reduce((a, b) => a + b, 0) || 1; return t.map((x) => r2(x / s));
}
/**
 * Életkori feltevés annak a valós oktatónak, akinek a születési éve nem nyilvános: a dokumentált beosztáshoz tartozó jellemző életkor
 * (tanársegéd 34, adjunktus 41, docens 48, egyetemi tanár 56 év), a névből képzett, legfeljebb ±5 éves eltéréssel, hogy a névsor ne egyszerre vonuljon vissza.
 * Modellérték, nem tény: a felület „a születési év nem dokumentált” megjegyzéssel jelöli.
 */
export const ageGuess = (q: string, rank?: number): number => [34, 41, 48, 56][rank ?? 2] + (hashString(q) % 11) - 5;
/** Valós személy felvétele a világba oktatóként vagy hallgatóként. A jellem semleges; saját pedagógiai álláspont nincs. A „doc” a kutatási rétegben dokumentált beosztás (ha van). */
export function addReal(m: MWorld, rp: RealPerson, i: Inst, as: 'teacher' | 'student', year: number, pupils: number, iso: string, doc?: { rank?: number }): P {
  const old = Object.values(m.people).find((x) => x.q === rp.q); if (old) return old;
  const major = mainMajor(rp), b = bornYear(rp), par = realParams(rp, year, pupils), age = b !== null ? year - b : ageGuess(rp.q, doc?.rank);
  const p: P = { id: uid(m, 'p'), name: rp.n, sex: rp.x ?? 0, born: b ?? year - age, ...(b === null ? { ageEst: true } : {}), home: iso, q: rp.q, kind: as, inst: i.id, dept: null, major, sk: par.sk, tr: TRAITS.map(() => 0.5), talent: clamp(0.6 + 0.35 * par.fame, 0, 0.99), taste: realTaste(m, rp, major), fame: par.fame, sat: 0.62, rel: {}, log: [] };
  if (as === 'teacher') p.t = { rank: doc?.rank ?? (age < 32 ? 0 : age < 40 ? 1 : age < 48 && par.fame < 0.4 ? 2 : 3), since: m.day - 365 * Math.max(1, Math.min(age - 28, 20)), rankSince: m.day - 365 * 3, load: 0, method: 'master', mexp: 60, concerts: 0, works: 0, grants: 0 };
  else { const prog: Prog = age <= 21 ? 'BA' : age <= 24 ? 'MA' : 'DLA'; p.sk = p.sk.map((x, k) => r2(k === SK.ped || k === SK.lead || k === SK.net ? x * 0.5 : x * 0.82)); p.fame = r2(par.fame * 0.4); p.s = { prog, year: clamp(age - (prog === 'BA' ? 17 : prog === 'MA' ? 20 : 23), 1, 3), since: m.day - 300, teacher: null, credits: 0, gpa: 4.2, fee: false, schol: 0.5, stress: 0.3, comps: 0, concerts: 0, works: 0, rep: 0 }; }
  initAp(p);
  return addPerson(m, p);
}
/** A korszak ízléséből következő átlagos repertoár-elvárás (ugyanaz a képlet, mint az egyéni elvárásé a prefOf-ban, a korszak trendjére alkalmazva). */
export const canonRef = (trend: readonly number[]): number => 0.25 + 0.6 * clamp((trend[4] + trend[3] * 0.6 + trend[7] + trend[6] * 0.8 + trend[0] * 0.5) * 1.5, 0, 1);
/**
 * A saját álláspont kialakulása, amikor egy végzett tanítani kezd. A mesterek és a tanszék vonala adja a kiindulópontot; ettől az egyén a saját
 * elvárásai irányába tér el. Az eltérést a korszak átlagos elvárásához mérjük, így az új nemzedék nem sodródik magától egy irányba: a változást
 * a viták, a kiválasztódás és a repertoárdivat hozza (az utóbbi a repertoár-dimenziót lassan a korszak ízlése felé húzza).
 * `pref`: az egyén elvárásai (prefOf); null, ha nincs egyéni eltérés (például intézményalapítónál, akinek a programja maga a vonal).
 */
export function formPos(r: Rng, p: P, masters: readonly number[][], line: readonly number[], pref: readonly number[] | null, trend: readonly number[]): number[] {
  const v = new Array(NPD).fill(0.5), d = p.tr[TR.innov] - p.tr[TR.trad], ref = [canonRef(trend), 0.5, 0.5, 0.61, 0.5];
  for (let k = 0; k < NPD; k++) { const mm = masters.length ? masters.reduce((a, x) => a + x[k], 0) / masters.length : line[k]; v[k] = c01(0.5 * mm + 0.5 * line[k] + (k < 5 ? (pref ? 0.5 * (pref[k] - ref[k]) : 0) : 0.2 * d) + (k === PD.canon ? 0.15 * (ref[0] - 0.18 - line[k]) : 0) + r.n(0, 0.07)); }
  return v.map(r2);
}
export { NST };
