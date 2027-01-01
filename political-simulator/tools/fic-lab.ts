/**
 * A kitalált település modulok mérőprogramja. Kétféle futás:
 *  - `futas`: a modul önállóan, álló világgal (a kezdőnap pártjai, szabályai, helyettes sorai), ciklikus vagy állandó gazdasággal. Az indulási döntés és az időpontok a hídéi (`seekYear`, `nextTown`); a szavazás az előtörténet szavazási képlete,
 *    ezért a településen túli pálya itt hiányzik. Hangoláshoz és a kimenetek cserepróbáihoz való: egy év néhány ezredmásodperc.
 *  - `motor` (vagy tools/usa-lab.ts telepules … --fic <modul>[:megye[:eltolás]]): a teljes motorral, élő választásokkal és a településen túli tisztségekkel. A végleges számok ezek.
 *
 * Használat: node tools/fic-lab.ts futas <modul> <mag,mag,…> <évek> <fájl> [allando]     – egy folyamat, a magok egymás után; magonként egy JSON-sor a fájl végére
 *            node tools/fic-lab.ts motor <modul>[:<megye>[:<eltolás>]] <mag,…> <évek> <fájl>
 *            node tools/fic-lab.ts vilag <modul>[:<megye>[:<eltolás>]] <mag,…> <évek> <fájl> [ország=HUN]   – a világmotor valódi napi lépésével (a megadott ország a játszott; USA: amerikai megfigyelő játszma)
 *            node tools/fic-lab.ts jelentes <fájl> [<fájl>…]                              – Markdown-táblázat a korábbi futásokból
 *            node tools/fic-lab.ts csere <modul> <futások> <évek> <fájl>                  – két pár lakó teljes nyitó adatainak cseréje (terv 11.4 a)
 *            node tools/fic-lab.ts egyenlo <modul> <futások> <évek> <fájl>                – azonos nyitó adatú felnőttek (terv 11.4 b)
 *            node tools/fic-lab.ts motorcsere <modul> <futások> <évek> <fájl>             – a cserepróba a teljes motorral
 *            node tools/fic-lab.ts koltseg <modul> <mag,…> <évek>                         – a modul saját CPU-ideje a teljes motorban
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { pathToFileURL } from 'node:url';
import type { World } from '../src/world/types.ts';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { r4, keys, rngFor, usOf } from '../src/usa/util.ts';
import { setStrict } from '../src/usa/guard.ts';
import { bytes } from '../src/usa/check.ts';
import { MODS, isolate } from '../src/usa/hooks.ts';
import { initUs, usDay, usMonth, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { OF, kindOf, levelOf } from '../src/usa/office.ts';
import { getQ } from '../src/usa/cols.ts';
import { bodySeats, exists, holder } from '../src/usa/seats.ts';
import { countyCols, faceCols, facesOf, legSeats, stateChamberRow } from '../src/usa/data.ts';
import { ficOf } from '../src/usa/fiction-data.ts';
import { ADULT, FCAPS, T, adultDay, ageOf, childSigns, trait, type Ctx, type Env, type FicOpts, type FicState, type Rid } from '../src/usa/fiction-types.ts';
import { priceOf, popOf } from '../src/usa/fiction-eco.ts';
import { schoolQ, yearIncome } from '../src/usa/fiction-town.ts';
import { envDoc } from '../src/usa/fiction-env.ts';
import { districts, nextTown, seekYear, stale } from '../src/usa/fiction-bridge.ts';
import { before, ctxLive, dueItems, monthsTo, openLive, openPre, openTown, preMonth, sizeOf, stepMonth, stepYear, townBad, type Before } from '../src/usa/fiction.ts';
import { cycleEnv, stubEnv } from '../tests/usa-fiction-kit.ts';

/** Januári mérés. `offA`, `offK`, `offN`: a betöltött tisztségek aránya a nyitó napon már nagykorú, akkor kiskorú, és utána született lakóknál; `firA`…: ugyanez a névvel követett tulajdonosok cégrészeinél. */
interface Year {
  y: number; pop: number; sh: number; named: number; cast: number; minors: number; P: number; real: number; inc: number; un: number; firms: number; tau: number; res: number; debt: number; school: number; safety: number; ap: number;
  i1: number; i2: number; lead: string; houses: number; bytes: number; offA: number; offK: number; offN: number; firA: number; firK: number; firN: number; wmax: number; eq: number; jobs: number; adultW: number;
  /** a névvel követett felnőttek átlagkora és a 65 évesek és idősebbek aránya köztük; ugyanez a település korcsoportjaiból */
  age: number; old: number; tAge: number; tOld: number;
}
/** Megnézett választások: polgármesterek és a többi hely, mindegyiknél az összes és a több jelölttel eldöntött. */
interface Votes { may: number; mayC: number; oth: number; othC: number }
/** Településen túli tisztséget viselő személyek szintenként (megyei, tagállami, szövetségi): a település lakói, és a megye motor által létrehozott többi kitalált politikusa. */
interface Above { fic: [number, number, number]; cty: [number, number, number] }
export interface Run { id: string; seed: string; years: number; kind: 'motor' | 'ciklus' | 'állandó' | 'világ'; /** a `világ` futás játszott országa */ focus?: string; y0: number; ms: number; cal: number; load: number; atCap: number; votes: Votes; pub: number; cast2: number; eq0: number; jobs0: number; bad: string[]; resLow: number; pLow: number; pHigh: number; c: Record<string, number>; kinds: Record<string, number>; rows: Year[]; pres: [number, number][]; above?: Above; reach?: string[]; /** tisztségfajtánként: hely-hónapok, amikor lakó töltötte be; összes hely-hónap; a település aránya a körzet népességében */ seat?: Record<string, [number, number, number]>;
  /** minden krónikabejegyzés száma fajta és mondatkezdet szerint (azoké is, amelyek a krónikából már kiszorultak); választások tisztségfajtánként: összes, több jelöltes */
  ev: Record<string, number>; by: Record<string, [number, number]>;
  /** helyi listák: alapítás, tagállami párttá válás (0: nem) és megszűnés napja (0: él), legtöbb tag, a településen kívüli szervezet legnagyobb kiépültsége, hónapok a párttá válás helyi feltételeivel (három hely, öt tag) */
  mv: number[][]; /** január 1-jén: a teljes mély állapot bájtjai; a település és a lakók motorbeli személyei együtt; a személyek száma */ big?: [number, number, number][] }

/** A fő szál CPU-ideje ezredmásodpercben (a szemétgyűjtő és a fordító segédszálai nélkül: azok ideje a gép terhelésétől függően a többszöröse is lehet). */
const cpu = (): number => { const p = process as unknown as { threadCpuUsage?(): { user: number; system: number } }, u = p.threadCpuUsage ? p.threadCpuUsage() : process.cpuUsage(); return (u.user + u.system) / 1000; };
function year(S: FicState, day: number, c: Ctx): Year {
  const g = (b: number): number => (adultDay({ b }) <= S.an ? 0 : b <= S.an ? 1 : 2), off = [0, 0, 0], fir = [0, 0, 0]; let n = 0, m = 0, minors = 0, cast = 0, wmax = 0;
  for (const of of keys(S.of)) { const h = S.of[of].h; if (h && S.r[h]) { off[g(S.r[h].b)]++; n++; } } for (const b of keys(S.b)) for (const [i, q] of S.b[b].o) if (i !== 'x' && S.r[i]) { fir[g(S.r[i].b)] += q; m += q; }
  for (const i of keys(S.r)) { if (ageOf(S.r[i], day) < ADULT) minors++; if (S.r[i].org === 'c') cast++; if (S.r[i].w > wmax) wmax = S.r[i].w; }
  const H = keys(S.h).sort((a, b) => S.h[b].inf - S.h[a].inf || (a < b ? -1 : 1)), p = priceOf(S);
  const B = keys(S.b), sum = (f: (b: string) => number): number => B.reduce((x, b) => x + f(b), 0) / Math.max(1, B.length), A = keys(S.r).filter((i) => ageOf(S.r[i], day) >= ADULT);
  const mid = (i: number): number => (i === S.z.age.length - 1 ? 89 : 5 * i + 2.5), tw = (i: number): number => S.z.age[i] * (i < 3 ? 0 : i === 3 ? 0.4 : 1); let ta = 0, tn = 0, to = 0; S.z.age.forEach((_, i) => { tn += tw(i); ta += tw(i) * mid(i); if (i >= 13) to += tw(i); });
  return {
    age: A.reduce((x, i) => x + ageOf(S.r[i], day), 0) / Math.max(1, A.length), old: A.filter((i) => ageOf(S.r[i], day) >= 65).length / Math.max(1, A.length), tAge: ta / tn, tOld: to / tn,
    eq: sum((b) => S.b[b].k - S.b[b].d), jobs: sum((b) => S.b[b].e), adultW: A.reduce((x, i) => x + S.r[i].w, 0) / Math.max(1, A.length), y: ymd(day).y, pop: popOf(S), sh: S.z.sh, named: keys(S.r).length, cast, minors, P: S.e.P, real: p.real, inc: S.e.inc * (S.c['eco.ri'] ?? 1), un: S.e.un, firms: keys(S.b).filter((b) => S.b[b].loc < 0).length, tau: S.g.tau, res: S.g.res / yearIncome(c), debt: S.g.debt,
    school: schoolQ(S), safety: S.q.q, ap: S.g.ap, i1: H[0] ? S.h[H[0]].inf : 0, i2: H[1] ? S.h[H[1]].inf : 0, lead: H[0] ? S.h[H[0]].n : '–', houses: H.length, bytes: sizeOf(S), offA: n ? off[0] / n : 0, offK: n ? off[1] / n : 0, offN: n ? off[2] / n : 0, firA: m ? fir[0] / m : 0, firK: m ? fir[1] / m : 0, firN: m ? fir[2] / m : 0, wmax,
  };
}
/** Gépsebesség: egy rögzített egészszámos ciklus (20 millió lépés) CPU-ideje ezredmásodpercben. Nagyobb szám = lassabb gép; ehhez mérve olvasható a futás ideje. */
function calibrate(): number { const a = cpu(); let x = 1; for (let i = 0; i < 2e7; i++) x = (Math.imul(x, 31) + i) | 0; return x === 0.5 ? 0 : cpu() - a; }

/** Egy krónikabejegyzés fajtája a gyakorisági táblához: a név, a szám és a cégnév nélküli mondatkezdet; indulásnál és településen túli tisztségnél a tisztség is. */
function evKey(k: string, t: string): string { if (/^(?:firm|heir|media)/.test(k)) return k; const s = t.replace(/(?<!\{r)[−-]?\d+(?:[\u00a0 ,.]\d+)*/g, '#'); return `${k}|${(k === 'run' || k === 'career' || k === 'policy' ? s : s.split(/[:(]/)[0]).trim()}`; }
/** Egy futás havi megfigyelője; csak olvas. (A krónika tömbjének `push` művelete számlál is: az állapot tartalma ettől nem változik, mentésbe nem kerül.) */
class Watch {
  o: Run; mv = new Map<number, number[]>(); c0: Record<string, number>; last: number;
  constructor(id: string, seed: string, years: number, kind: Run['kind'], S: FicState, c: Ctx) {
    const y0 = year(S, c.day, c); this.c0 = { ...S.c }; this.last = c.day;
    this.o = { id, seed, years, kind, y0: c.y, ms: 0, cal: calibrate(), load: 0, atCap: 0, votes: { may: 0, mayC: 0, oth: 0, othC: 0 }, pub: 0, cast2: 0, eq0: y0.eq, jobs0: y0.jobs, bad: [], resLow: 1, pLow: 9, pHigh: 0, c: {}, kinds: {}, rows: [y0], pres: [], ev: {}, by: {}, mv: [] };
    const ev = this.o.ev, L = S.L; Object.defineProperty(L, 'push', { configurable: true, enumerable: false, value: (...x: FicState['L']): number => { for (const e of x) { const k = evKey(e.k, e.t); ev[k] = (ev[k] ?? 0) + 1; } return Array.prototype.push.apply(L, x); } });
  }
  month(S: FicState, c: Ctx, day: number): void {
    const o = this.o; for (const b of townBad(S, day)) if (o.bad.length < 20) o.bad.push(b); if (keys(S.b).length >= FCAPS.firms - 1) o.atCap += 1 / (12 * o.years);
    // a választási sorok közül csak a legutóbbiak maradnak meg az állapotban: havonta kell olvasni
    for (const e of S.el) if (e.d > this.last && e.d <= day && e.of !== 'P') { const v = o.votes, k = e.s.length > 1 ? 1 : 0; { const q = (o.by[e.of.slice(0, 2)] ??= [0, 0]); q[0]++; q[1] += k; } if (e.of === 'FM') { v.may++; v.mayC += k; } else { v.oth++; v.othC += k; } }
    for (const m of S.mv) { const q = this.mv.get(m.i); if (!q) this.mv.set(m.i, [m.since, m.pa ? day : 0, 0, m.m.length, m.og ?? 0, 0]); else { if (m.m.length >= 5 && keys(S.of).filter((o) => o !== 'FP' && o !== 'FH' && m.m.includes(S.of[o].h)).length >= 3) q[5]++; q[4] = Math.max(q[4], m.og ?? 0); if (m.pa && !q[1]) q[1] = day; q[3] = Math.max(q[3], m.m.length); } } for (const [i, q] of this.mv) if (!q[2] && !S.mv.some((m) => m.i === i)) q[2] = day;
    this.last = day; if (S.g.x) o.resLow = Math.min(o.resLow, S.g.res / yearIncome(c)); o.pLow = Math.min(o.pLow, S.e.P); o.pHigh = Math.max(o.pHigh, S.e.P); if (ymd(day).m === 1) o.rows.push(year(S, day, c));
  }
  end(S: FicState, ms: number): Run {
    const o = this.o; o.ms = ms / o.years; o.cal = (o.cal + calibrate()) / 2; o.load = loadavg()[0]; for (const k of keys(S.c)) if (!/^(?:gd|es|eq|ow):|^job\./.test(k)) o.c[k] = r4(S.c[k] - (this.c0[k] ?? 0)); for (const l of S.L) o.kinds[l.k] = (o.kinds[l.k] ?? 0) + 1;
    o.mv = [...this.mv.values()]; delete (S.L as { push?: unknown }).push; const n = o.votes.may + o.votes.oth; if (n !== (o.c.el ?? 0)) o.bad.push(`számláló: ${n} választási sor, ${o.c.el ?? 0} választás`); return o;
  }
}

// ---------------------------------------------------------------- a modul önállóan, álló világgal
let still: World | null = null;
/** Az álló világ: egyszer felépített kezdőállapot; a futás magja az állapoté, a világ a futás alatt nem lép. */
function stand(seed: string): World { still ??= (() => { const w = newGame({ seed: 'fic-lab', mode: 'observer', country: 'HUN' }); initUs(w); return w; })(); const us = usOf(still); if (us.x) delete us.x.fiction; us.seed = seed; return still; }
export interface Solo { w: World; S: FicState; ctx(day: number): Ctx }
/** Nyitó állapot a horgonynapon; `edit`: a nyitó adatok módosítása a helyek betöltése előtt. */
export function openSolo(id: string, seed: string, years: number, cyc = true, edit?: (S: FicState) => void): Solo {
  const w = stand(seed), S = openTown(w, { id }); edit?.(S); const p: Before = before(w, S), e = cyc ? cycleEnv(seed, S.an, 12 * years) : (): Partial<Env> => ({});
  const ctx = (day: number): Ctx => { const t = ymd(day), E = envDoc(p.us, S, day); return { us: p.us, S, day, y: t.y, m: t.m, pre: true, town: p.town, env: stubEnv({ y: t.y, ...e(day), margin: E.margin, top: E.top, vote: E.vote }) }; }; openPre(w, p); return { w, S, ctx };
}
export function monthSolo(R: Solo, day: number): Ctx { const { w, S, ctx } = R; dueItems(S, day, ctx); const c = ctx(day); stepMonth(c); if (c.m === 1) stepYear(c, { next: (of, after) => nextTown(w, S, of, after), seek: (q) => seekYear(w, q) }); return c; }
const daysOf = (S: FicState, years: number): number[] => { const t = ymd(S.an); return monthsTo(S.an, dayOf(t.y + years, t.m, 1)); };
export function measure(id: string, seed: string, years: number, cyc = true): Run {
  const R = openSolo(id, seed, years, cyc), W = new Watch(id, seed, years, cyc ? 'ciklus' : 'állandó', R.S, R.ctx(R.S.an)); let ms = 0; for (const d of daysOf(R.S, years)) { const a = cpu(), c = monthSolo(R, d); ms += cpu() - a; W.month(R.S, c, d); } return W.end(R.S, ms);
}

// ---------------------------------------------------------------- a teljes motorral
export const parseFic = (s: string): FicOpts => { const [id, host, shift] = s.split(':'); ficOf(id); return { id, ...(host ? { host } : {}), ...(shift ? { shift: Number(shift) } : {}) }; };
const RANGE: Readonly<Record<string, number>> = { L: 0, S: 1, F: 2 };
/** A település lakóinak elérhető megyei, tagállami törvényhozási és képviselőházi helyei, és a település aránya a körzet népességében. */
function homeSeats(w: World, S: FicState): [string, string, number][] {
  const st = countyCols().st[S.o.host], d = districts(w, S), F = faceCols(), n = popOf(S), o: [string, string, number][] = [], pop = (k: 'su' | 'sl', v: number): number => { let s = 0; for (const f of facesOf('st', st)) if (F[k][f] === v) s += F.pop20[f]; return n / Math.max(n, s); };
  for (let i = 0, m = bodySeats('CB', S.o.host).n; i < m; i++) o.push(['CB', OF.board(S.o.host, i), S.z.sh]); o.push(['CE', OF.cty('CE', S.o.host), S.z.sh], ['DA', OF.cty('DA', S.o.host), S.z.sh]);
  for (const k of ['L', 'U'] as const) { const row = stateChamberRow(st, k), at = k === 'U' ? d.su : d.sl; if (row >= 0 && at >= 0) legSeats(row).forEach((s, i) => { if (s.district === at) o.push([k === 'U' ? 'SU' : 'SL', OF.leg(st, k, i), pop(k === 'U' ? 'su' : 'sl', at)]); }); }
  const u = usOf(w).st[st]; if (d.cd > 0) o.push(['H', `H:${u.id}-${d.cd}`, n / 760000]); return o;
}
/**
 * Egy futás a teljes motorral. Az `ms` itt a motor és a modul együttes CPU-ideje; a modul saját idejét a `koltseg` méri. A `world` megadásával a világmotor valódi napi lépése léptet (a megadott ország a játszott),
 * ekkor az `ms` az egész világ CPU-ideje.
 */
export function engineRun(fic: FicOpts, seed: string, years: number, edit?: (w: World, S: FicState) => void, world?: string): Run {
  const w = newGame({ seed, mode: 'observer', country: world ?? 'HUN', ...(world ? { us: true, fic } : {}) }); if (world) { if (!w.us?.x?.fiction) throw new Error('a település modulja nem indult el'); } else if (edit) { initUs(w); const S = openTown(w, fic); edit(w, S); const p = before(w, S); openPre(w, p); for (const d of monthsTo(S.an, w.day)) preMonth(w, p, d, d === w.day); openLive(w, S); } else initUs(w, { fic });
  const us = usOf(w), S = us.x!.fiction!, W = new Watch(fic.id, seed, years, world ? 'világ' : 'motor', S, ctxLive(w, S)), end = dayOf(ymd(w.day).y + years, 1, 2), top = new Map<string, [number, boolean]>(), seats = new Set<string>(), held: NonNullable<Run['seat']> = {}; const big: [number, number, number][] = []; let ms = 0;
  while (w.day < end) {
    const a = cpu(); if (world) tick(w); else labStep(w); ms += cpu() - a; const t = ymd(w.day);
    for (const e of S.el) if (e.of === 'P' && e.d === w.day && us.el.ec) { const q = e.s[0][0] === us.env.top[0] ? e.s[0][1] : e.s[1][1], m = getQ('el.cm', us.el.cm!, S.o.host); W.o.pres.push([q, (1 + m) / 2]); }
    if (t.d !== 1) continue; W.month(S, ctxLive(w, S), w.day); for (const [k, of, q] of homeSeats(w, S)) { const v = (held[k] ??= [0, 0, q]), h = exists(us, of) ? holder(us, of)?.h : undefined; v[1]++; v[2] = q; if (h && us.ppl.a[h]?.fic === 1) v[0]++; }
    for (const i in us.ppl.a) { const p = us.ppl.a[i]; if (p.of === undefined || (p.fic !== 1 && p.home !== S.o.host)) continue; const k = kindOf(p.of); if (k === 'C' || k === 'J') continue; const v = RANGE[levelOf(p.of)] ?? 0, was = top.get(i); if (!was || v > was[0]) top.set(i, [v, p.fic === 1]); if (p.fic === 1) seats.add(p.of); }
    if (t.m === 1) { const P = Object.values(us.ppl.a).filter((p) => p.fic === 1); big.push([bytes(JSON.stringify(us)), sizeOf(S) + bytes(JSON.stringify(P)), P.length]); } if (t.m === 1) for (const b of validate(w)) if (W.o.bad.length < 20) W.o.bad.push(b);
  }
  const o = W.end(S, ms), A: Above = { fic: [0, 0, 0], cty: [0, 0, 0] }; if (world) o.focus = world; for (const [v, f] of top.values()) (f ? A.fic : A.cty)[v]++; o.above = A; o.seat = held; o.big = big; o.reach = [...seats]; return o;
}
/** A modul saját CPU-ideje: naponta előbb a motor a modul nélkül lép, majd a modul kezelői külön. Az értesítésekre futó ellenőrzés így kimarad, ezért a pálya a rendes futásétól eltér; az idő nagyságát nem érinti. */
function cost(fic: FicOpts, seed: string, years: number): string {
  const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w, { fic }); const rest = MODS.filter((m) => m !== 'fiction'), S = usOf(w).x!.fiction!, Y: number[] = [], L: number[] = []; let late = 0;
  try { for (let y = 1; y <= years; y++) { let ms = 0; const end = dayOf(2027 + y, 1, 1); while (w.day < end) { isolate(rest); labStep(w); isolate(['fiction']); const d = ymd(w.day).d, a = cpu(); if (d === 1) usMonth(w); usDay(w); ms += cpu() - a; if (stale(w, S)) late++; } Y.push(ms); L.push(calibrate()); } } finally { isolate(null); }
  return `${fic.id} ${seed}: ${Y.map((v) => v.toFixed(1)).join(' ')} | átlag ${mean(Y).toFixed(1)}, középső ${med(Y).toFixed(1)}, legkisebb ${Math.min(...Y).toFixed(1)} ms CPU/év; mérőhurok ${med(L).toFixed(0)} ms, terhelés ${loadavg()[0].toFixed(1)}, késve átvett állás ${late} nap`;
}

// ---------------------------------------------------------------- az eredmények függetlensége a szereplőktől (terv 11.4)
/** Két lakó teljes nyitó adatának cseréje: minden hivatkozás, család, kor, vagyon, kapcsolat átkerül; csak a név és az azonosító (tehát a sorsolások kulcsa és a rendezés helye) marad. */
export function swapRes(S: FicState, a: Rid, b: Rid): void {
  const n = [S.r[a].n, S.r[b].n], t = JSON.parse(JSON.stringify(S).replace(/"(n\d+)(?:\|(n\d+))?"/g, (_h, x: string, y?: string) => { const f = (i: string): string => (i === a ? b : i === b ? a : i); if (y === undefined) return `"${f(x)}"`; const [p, q] = [f(x), f(y)]; return Number(p.slice(1)) < Number(q.slice(1)) ? `"${p}|${q}"` : `"${q}|${p}"`; })) as FicState;
  for (const k of ['r', 't', 'of', 'b'] as const) (S as unknown as Record<string, unknown>)[k] = t[k]; S.r[a].n = n[0]; S.r[b].n = n[1];
}
/** A próba párjai szabály szerint, név nélkül: a helyben élő felnőttek közül a legerősebb és a leggyengébb (a becsvágy, vezetőkészség, karizma, felkészültség és üzleti érzék átlaga), és a két egymáshoz legközelebbi a középmezőnyből. */
export function pairsOf(R: Solo): { k: string; a: Rid; b: Rid }[] {
  const S = R.S, us = usOf(R.w), L = keys(S.r).filter((i) => S.r[i].org === 'c' && S.r[i].loc < 0 && ageOf(S.r[i], S.an) >= ADULT).map((i) => ({ i, v: [T.amb, T.lea, T.cha, T.com, T.biz].reduce((s, k) => s + trait(us, S.r[i], k), 0) / 5 })).sort((x, y) => y.v - x.v || (x.i < y.i ? -1 : 1));
  let m = 1, g = Infinity; for (let i = 1; i + 2 < L.length; i++) if (L[i].v - L[i + 1].v < g) { g = L[i].v - L[i + 1].v; m = i; } return [{ k: 'erős és gyenge', a: L[0].i, b: L[L.length - 1].i }, { k: 'hasonló', a: L[m].i, b: L[m + 1].i }];
}
const OUT = ['tisztség', 'cégalapítás', 'medián fölötti vagyon', 'vezető család', 'az első három családban'] as const;
/** Egy lakó sorsának követése: volt-e tisztsége, alapított-e céget, utolsó élő januárjában a vagyona a névvel követett felnőttek mediánja fölött volt-e; a család végső helye. */
export class Fate {
  o = [0, 0, 0, 0, 0]; fam: string; own: Set<string>; i: Rid;
  constructor(S: FicState, i: Rid) { this.i = i; this.fam = S.r[i].fam; this.own = new Set(keys(S.b).filter((b) => S.b[b].o.some((x) => x[0] === i))); this.see(S, S.an); }
  see(S: FicState, day: number): void {
    const r = S.r[this.i]; if (!r) return; if (keys(S.of).some((x) => S.of[x].h === this.i) || r.ek !== undefined) this.o[0] = 1; if (r.car.some((x) => x[1] === 'F')) this.o[1] = 1;
    if (ymd(day).m === 1) { const W = keys(S.r).filter((j) => ageOf(S.r[j], day) >= ADULT).map((j) => S.r[j].w).sort((x, y) => x - y); this.o[2] = r.w > W[W.length >> 1] ? 1 : 0; }
  }
  end(S: FicState): number[] { const H = keys(S.h).sort((a, b) => S.h[b].inf - S.h[a].inf || (a < b ? -1 : 1)), at = H.indexOf(this.fam); this.o[3] = at === 0 ? 1 : 0; this.o[4] = at >= 0 && at < 3 ? 1 : 0; return this.o; }
}
/** A cserepróba táblázata: ugyanaz a nyitó adat két azonosító alatt; n futás mindkét oldalon, eltérő magokkal. `play`: egy futás az adott szerkesztéssel, a megfigyelt lakókkal. */
function swapTable(id: string, n: number, play: (seed: string, edit: (S: FicState) => void, who: Rid[]) => number[][]): string[] {
  const P = pairsOf(openSolo(id, 'pár', 1)), out: string[] = [], z = (p: number, q: number): string => { const m = (p + q) / 2, lim = 3 * Math.sqrt((2 * m * (1 - m)) / n); return `${(100 * p).toFixed(1)} / ${(100 * q).toFixed(1)}${Math.abs(p - q) <= lim ? '' : ' **!**'} (±${(100 * lim).toFixed(1)})`; };
  const sum = (s: string, edit: (S: FicState) => void, who: Rid[]): number[][] => { const t = who.map(() => OUT.map(() => 0)); for (let i = 0; i < n; i++) play(`${s}${i}`, edit, who).forEach((r, k) => r.forEach((v, j) => { t[k][j] += v; })); return t.map((r) => r.map((v) => v / n)); };
  const A = sum('alap', () => {}, P.flatMap((p) => [p.a, p.b])); P.forEach((p, k) => { const B = sum('csere', (S) => swapRes(S, p.a, p.b), [p.a, p.b]); out.push(`| ${id}, ${p.k}: első adatsor | ${OUT.map((_, j) => z(A[2 * k][j], B[1][j])).join(' | ')} |`, `| ${id}, ${p.k}: második adatsor | ${OUT.map((_, j) => z(A[2 * k + 1][j], B[0][j])).join(' | ')} |`); console.log(out.slice(-2).join('\n')); }); return out;
}
function soloFate(id: string, years: number): (seed: string, edit: (S: FicState) => void, who: Rid[]) => number[][] { return (seed, edit, who) => { const R = openSolo(id, seed, years, true, edit), F = who.map((i) => new Fate(R.S, i)); for (const d of daysOf(R.S, years)) { monthSolo(R, d); for (const f of F) f.see(R.S, d); } return F.map((f) => f.end(R.S)); }; }
function engineFate(id: string, years: number): (seed: string, edit: (S: FicState) => void, who: Rid[]) => number[][] {
  return (seed, edit, who) => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); const S = openTown(w, { id }); edit(S); const F = who.map((i) => new Fate(S, i)), p = before(w, S); openPre(w, p); for (const d of monthsTo(S.an, w.day)) { preMonth(w, p, d, d === w.day); for (const f of F) f.see(S, d); } openLive(w, S); const end = dayOf(ymd(w.day).y + years, 1, 1); while (w.day < end) { labStep(w); if (ymd(w.day).d === 1) for (const f of F) f.see(S, w.day); } return F.map((f) => f.end(S)); };
}
/**
 * Azonos kiindulás: minden helyben élő felnőttnek ugyanaz a kora, vagyona, vonása, iránya, munkája; nincs rokonság, pár, kapcsolat, cégrész, tisztség; mindenki külön család. Csak a név, az azonosító és a futásonként sorsolt nem különbözik.
 * A vezető család gyakorisága ekkor a családok között egyenletes kell legyen; futás végén az újonnan bekerült családok nem számítanak.
 */
export function equalise(S: FicState, seed: string): Rid[] {
  const L = keys(S.r).filter((i) => S.r[i].org === 'c' && S.r[i].loc < 0 && ageOf(S.r[i], S.an) >= ADULT).slice(0, FCAPS.houses), b = dayOf(ymd(S.an).y - 35, 3, 1), R = rngFor({ seed } as never, 'fic:egyenlo', ''), g = childSigns({ n: () => 0.5 } as never, []); S.t = {}; S.h = {};
  for (const i of keys(S.r)) if (!L.includes(i)) delete S.r[i]; for (const [k, i] of L.entries()) { S.r[i] = { n: S.r[i].n, sx: R.bool() ? 1 : 0, b, g, o: g.slice(0, 7), fam: 'h' + (k + 1), loc: -1, q: 0, st: 'a', edu: 3, j: 'x3', w: 100, kn: 0.1, tr: 0.5, car: [], org: 'c' }; S.h['h' + (k + 1)] = { n: 'Család ' + (k + 1), inf: 0, pt: [0, 0, 0, 0, 0], pk: 0, since: S.an }; }
  for (const f of keys(S.b)) S.b[f].o = [['x', 1]]; for (const o of keys(S.of)) S.of[o].h = ''; return L;
}
function equalRuns(id: string, n: number, years: number): string {
  let L: Rid[] = []; const N: number[] = [], T3: number[] = []; let other = 0; for (let s = 0; s < n; s++) { const R = openSolo(id, 'egy' + s, years, true, (S) => { L = equalise(S, 'egy' + s); }), S = R.S; for (const d of daysOf(S, years)) monthSolo(R, d); const H = keys(S.h).filter((h) => Number(h.slice(1)) <= L.length).sort((a, b) => S.h[b].inf - S.h[a].inf || (a < b ? -1 : 1)); if (!H.length || S.h[H[0]].inf === 0) { other++; continue; } const k = Number(H[0].slice(1)) - 1; N[k] = (N[k] ?? 0) + 1; for (const h of H.slice(0, 3)) { const q = Number(h.slice(1)) - 1; T3[q] = (T3[q] ?? 0) + 1; } }
  const c = L.map((_, k) => N[k] ?? 0), m = (n - other) / L.length, x2 = c.reduce((s, v) => s + (v - m) ** 2 / m, 0), df = L.length - 1, t = ((x2 / df) ** (1 / 3) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df)); // Wilson–Hilferty-közelítés
  return `| ${id} | ${n} × ${years} év | ${L.length} | ${c.join(', ')} | ${other} | ${x2.toFixed(1)} (szabadságfok ${df}; 0,1%-os határ ${(df * (1 - 2 / (9 * df) + 3.09 * Math.sqrt(2 / (9 * df))) ** 3).toFixed(1)}) | ${t < 3.09 ? 'egyenletes' : '**nem egyenletes !**'} |`;
}

// ---------------------------------------------------------------- jelentés
const sorted = (a: readonly number[]): number[] => [...a].sort((x, y) => x - y), med = (a: readonly number[]): number => { const s = sorted(a), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; }, mean = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
/** Medián, zárójelben a legkisebb és a legnagyobb érték a magok között. */
const span = (a: readonly number[], d = 2, k = 1): string => `${(med(a) * k).toFixed(d)} (${(Math.min(...a) * k).toFixed(d)}–${(Math.max(...a) * k).toFixed(d)})`;
export function report(L: readonly Run[]): string {
  const G = new Map<string, Run[]>(); for (const r of L) { const k = `${r.id}|${r.years}|${r.kind}|${r.focus ?? ''}`, a = G.get(k); if (a) a.push(r); else G.set(k, [r]); }
  const cols = [...G.values()], out: string[] = [], last = (r: Run): Year => r.rows[r.rows.length - 1], c = (r: Run, k: string): number => r.c[k] ?? 0;
  /** Sáv (terv 11.15): igaz = belül van; a sávon kívüli cella félkövér, felkiáltójellel. */
  const row = (n: string, f: (R: Run[]) => string, ok?: (R: Run[]) => boolean): void => { out.push(`| ${n} | ${cols.map((R) => { const s = f(R); return !ok || ok(R) ? s : `**${s} !**`; }).join(' | ')} |`); };
  const each = (n: string, f: (r: Run) => number, d = 2, k = 1, ok?: (m: number, R: Run[]) => boolean): void => row(n, (R) => span(R.map(f), d, k), ok ? (R) => ok(med(R.map(f)), R) : undefined);
  out.push(`| Median (smallest–largest over seeds) | ${cols.map((R) => `${ficOf(R[0].id).badge.split('–')[1].trim()} ${R.length} × ${R[0].years}${R[0].kind === 'motor' ? '' : R[0].kind === 'világ' ? `, world engine (${R[0].focus ?? 'HUN'})` : R[0].kind === 'ciklus' ? ', module only' : ', module only, constant economy'}`).join(' | ')} |`, `|---|${cols.map(() => '---').join('|')}|`);
  each('Population share of the county at the end, %', (r) => last(r).sh, 2, 100); each('Population at the end', (r) => last(r).pop, 0);
  each('Named residents, mean', (r) => mean(r.rows.map((y) => y.named)), 1); each('– of these minors, mean', (r) => mean(r.rows.map((y) => y.minors)), 1); each('Newcomers refused because the list was full, per year', (r) => c(r, 'full') / r.years, 2);
  each('Mean age of named adults, mean of the years after the tenth (assumed band: within 8 years of the town)', (r) => mean(r.rows.slice(10).map((y) => y.age)), 1, 1, (m, R) => R[0].rows[0].tAge === undefined || Math.abs(m - med(R.map((r) => mean(r.rows.slice(10).map((y) => y.tAge))))) <= 8); each('– of the town\'s adults in the same years', (r) => mean(r.rows.slice(10).map((y) => y.tAge)), 1); each('Named adults aged 65 or over, %, same years', (r) => mean(r.rows.slice(10).map((y) => y.old)), 0, 100); each('– of the town\'s adults, %', (r) => mean(r.rows.slice(10).map((y) => y.tOld)), 0, 100);
  each('Children named, per year', (r) => c(r, 'ev.child') / r.years, 2); each('Births refused because the list was full, per year', (r) => c(r, 'fullKid') / r.years, 2);
  each('Offices held at the end by adults of the opening, % (limit 25 after 50 years, 0 after 100)', (r) => last(r).offA, 0, 100, (m, R) => R[0].years < 50 || m <= (R[0].years < 100 ? 0.25 : 0)); each('– by minors of the opening, %', (r) => last(r).offK, 0, 100); each('– by people born after the anchor, %', (r) => last(r).offN, 0, 100);
  each('Firm shares (named owners) held by adults of the opening, % (limit 25 after 50 years, 0 after 100)', (r) => last(r).firA, 0, 100, (m, R) => R[0].years < 50 || m <= (R[0].years < 100 ? 0.25 : 0)); each('– by minors of the opening, %', (r) => last(r).firK, 0, 100); each('– by people born after the anchor, %', (r) => last(r).firN, 0, 100);
  const share = (n: string, a: (r: Run) => number, b: (r: Run) => number, lo: number, hi: number): void => row(n, (R) => { const x = R.reduce((s, r) => s + a(r), 0), y = R.reduce((s, r) => s + b(r), 0); const p = R.map((r) => (100 * a(r)) / Math.max(1, b(r))); return `${((100 * x) / Math.max(1, y)).toFixed(1)} (${x}/${y}; runs ${Math.min(...p).toFixed(0)}–${Math.max(...p).toFixed(0)})`; }, (R) => { const x = R.reduce((s, r) => s + a(r), 0) / Math.max(1, R.reduce((s, r) => s + b(r), 0)); return x >= lo && x <= hi; });
  each('Town elections, per year', (r) => c(r, 'el') / r.years, 2); share('– races for mayor with more than one candidate, %, all runs together (band 40–70)', (r) => r.votes.mayC, (r) => r.votes.may, 0.4, 0.7); share('– other town seats with more than one candidate, %, all runs together (band 20–50)', (r) => r.votes.othC, (r) => r.votes.oth, 0.2, 0.5);
  share('– nobody stood, candidate drawn, %, all runs together (band ≤ 5)', (r) => c(r, 'drawn'), (r) => c(r, 'el'), 0, 0.05); share('Council meetings with an item, %, all runs together (band 15–40)', (r) => c(r, 'co.busy'), (r) => c(r, 'co.busy') + c(r, 'co.quiet'), 0.15, 0.4); row('– items by kind (council, then school board), all runs together', (R) => [['tax', 'co.tax'], ['shares', 'co.share'], ['land', 'co.land'], ['business', 'co.biz'], ['chief', 'co.chief'], ['contract', 'co.deal'], ['bond', 'co.bond'], ['levy', 'bo.levy'], ['principal', 'bo.head'], ['merger', 'bo.merge'], ['vetoes', 'veto']].map(([n, k]) => `${n} ${R.reduce((s, r) => s + c(r, k), 0)}`).join(', ')); each('Referendums called, per 10 years', (r) => (10 * c(r, 'ref.call')) / r.years, 2);
  each('– won by the incumbent, %', (r) => c(r, 'inc.win') / Math.max(1, c(r, 'el')), 0, 100);
  each('Changes of mayor, per 10 years', (r) => (10 * c(r, 'mayor')) / r.years, 2); each('Entries into public life, per year', (r) => c(r, 'ev.public') / r.years, 2);
  each('Returns to public life, per year', (r) => c(r, 'ev.return') / r.years, 2); each('Party changes, per 10 years', (r) => (10 * c(r, 'br.shift')) / r.years, 2); each('Local lists founded, per run', (r) => c(r, 'list.new'), 0);
  const E = cols.some((R) => R[0].above); if (E) {
    for (const [k, n] of [['CB', 'county board'], ['CE', 'county executive'], ['DA', 'prosecutor'], ['SL', 'state lower house'], ['SU', 'state upper house'], ['H', 'US House']] as const) row(`Seat-months held by a resident, %: ${n} (share of the town in the district)`, (R) => { const S = R.map((r) => r.seat?.[k]).filter((x) => x !== undefined); if (!S.length) return '–'; const p = S.map((x) => (100 * x[0]) / x[1]); return `${mean(p).toFixed(1)} (runs ${Math.min(...p).toFixed(0)}–${Math.max(...p).toFixed(0)}; town ${(100 * S[0][2]).toFixed(1)})`; });
    const A = (n: string, f: (r: Run) => number, d = 0, ok?: (m: number, R: Run[]) => boolean): void => row(n, (R) => (R[0].above ? span(R.map(f), d) : '–'), ok ? (R) => !R[0].above || ok(med(R.map(f)), R) : undefined), n3 = (v: readonly number[]): number => v[0] + v[1] + v[2];
    A('Residents who held an office above the town, per run (band 0–6 in 25 years)', (r) => n3(r.above!.fic), 0, (_m, R) => R.every((r) => n3(r.above!.fic) <= (6 * r.years) / 25)); (['county', 'state', 'federal'] as const).forEach((l, i) => A(`– highest level reached: ${l}`, (r) => r.above!.fic[i]));
    A('Other generated politicians living in the same county who held an office of county level or above, per run', (r) => n3(r.above!.cty)); (['local or county', 'state', 'federal'] as const).forEach((l, i) => A(`– highest level reached: ${l}`, (r) => r.above!.cty[i]));
    A('Attempts above the town, per 10 years', (r) => (10 * c(r, 'br.try')) / r.years, 1); row('– race could not be followed (store full), % of attempts (limit 2)', (R) => { const x = R.reduce((s, r) => s + c(r, 'br.full'), 0), y = R.reduce((s, r) => s + c(r, 'br.try'), 0); return R[0].above ? `${((100 * x) / Math.max(1, y)).toFixed(1)} (${x}/${y})` : '–'; }, (R) => R.reduce((s, r) => s + c(r, 'br.full'), 0) <= 0.02 * R.reduce((s, r) => s + c(r, 'br.try'), 0)); A('Drafted by the engine, per 10 years', (r) => (10 * c(r, 'br.draft')) / r.years, 1);
    A('Presidential elections: town minus the county\'s own result, share of the first of the two leading parties, points, mean of the run', (r) => 100 * mean(r.pres.length ? r.pres.map(([a, b]) => a - b) : [0]), 1); A('– town result of the first leading party, %, mean of the run', (r) => 100 * mean(r.pres.length ? r.pres.map(([a]) => a) : [0]), 1);
  }
  row('Runs with an office or firm share of a person born after the anchor by year 40, % (limit 90)', (R) => (R[0].years < 40 ? '–' : `${((100 * R.filter((r) => r.rows.some((y) => y.y <= r.y0 + 40 && (y.offN > 0 || y.firN > 0))).length) / R.length).toFixed(0)}`), (R) => R[0].years < 40 || R.filter((r) => r.rows.some((y) => y.y <= r.y0 + 40 && (y.offN > 0 || y.firN > 0))).length >= 0.9 * R.length);
  each('Local firms, mean', (r) => mean(r.rows.map((y) => y.firms)), 1); each('Foundings per year', (r) => c(r, 'eco.open') / r.years, 2); each('Closures per year', (r) => c(r, 'eco.close') / r.years, 2);
  each('Closure rate, % of firms a year (band 5–12)', (r) => c(r, 'eco.close') / r.years / mean(r.rows.map((y) => y.firms)), 1, 100, (m) => m >= 0.05 && m <= 0.12); each('Foundings refused by the cap, per year (P3 limit 0.5)', (r) => c(r, 'eco.cap') / r.years, 2, 1, (m) => m <= 0.5);
  each('Months with at least 23 of 24 firms, %', (r) => r.atCap, 0, 100); each('Equity per firm at the end, opening = 1', (r) => last(r).eq / r.eq0, 2); each('Jobs per firm at the end, opening = 1', (r) => last(r).jobs / r.jobs0, 2); each('Mean wealth of named adults at the end, thousand dollars', (r) => last(r).adultW, 0);
  each('Real income growth, % a year (band −1…+3)', (r) => (last(r).inc / r.rows[0].inc) ** (1 / Math.max(1, r.rows.length - 1)) - 1, 2, 100, (m) => m >= -0.01 && m <= 0.03);
  each('Price to income at the end (band of the median 0.9–1.3)', (r) => last(r).P, 3, 1, (m) => m >= 0.9 && m <= 1.3); row('– lowest and highest value of all seeds (both directions)', (R) => `${Math.min(...R.map((r) => r.pLow)).toFixed(2)} / ${Math.max(...R.map((r) => r.pHigh)).toFixed(2)}`, (R) => R.some((r) => r.pLow < 0.99) && R.some((r) => r.pHigh > 1.01));
  each('Property tax rate at the end, % (start 1.20)', (r) => last(r).tau, 2, 100); each('Reserve at the end, % of yearly income', (r) => last(r).res, 1, 100); each('– lowest month of the run, % (band ≥ −5)', (r) => r.resLow, 1, 100, (_m, R) => R.every((r) => r.resLow >= -0.05)); each('Debt at the end, share of the opening income (start 0.30)', (r) => last(r).debt, 2);
  each('School quality at the end (start 0.50)', (r) => last(r).school, 2); each('Safety index at the end (start 0.55)', (r) => last(r).safety, 2); each('Approval of the town government, mean', (r) => mean(r.rows.map((y) => y.ap)), 1);
  each('Influence of the first family, mean, %', (r) => mean(r.rows.map((y) => y.i1)), 1, 100); each('– of the second family, mean, %', (r) => mean(r.rows.map((y) => y.i2)), 1, 100); each('Changes of the leading family, per run', (r) => r.rows.reduce((n, y, i) => n + (i && y.lead !== r.rows[i - 1].lead ? 1 : 0), 0), 0);
  each('Largest fortune at the end, thousand dollars', (r) => last(r).wmax, 0); each('State bytes on 1 January, largest', (r) => Math.max(...r.rows.map((y) => y.bytes)), 0, 1, (_m, R) => R.every((r) => r.rows.every((y) => y.bytes <= 54000)));
  each('CPU ms per simulated year (engine runs: engine and module together; loaded machine)', (r) => r.ms, 1); each('Fixed calibration loop, ms CPU (larger = slower machine)', (r) => r.cal, 0); row('Load average during the runs', (R) => `${Math.min(...R.map((r) => r.load)).toFixed(0)}–${Math.max(...R.map((r) => r.load)).toFixed(0)}`); row('Violated monthly rules', (R) => String(R.reduce((n, r) => n + r.bad.length, 0)), (R) => R.every((r) => !r.bad.length));
  out.push('', '**Leading family, share of the Januaries of all seeds** (reported, no pass mark)', ''); for (const R of cols) {
    const N = new Map<string, number>(), E = new Map<string, number>(); let n = 0; for (const r of R) { for (const y of r.rows) { N.set(y.lead, (N.get(y.lead) ?? 0) + 1); n++; } const e = last(r).lead; E.set(e, (E.get(e) ?? 0) + 1); }
    const show = (m: Map<string, number>, f: (v: number) => string): string => [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 9).map(([k, v]) => `${k} ${f(v)}`).join(', ') + (m.size > 9 ? `, ${m.size - 9} more` : '');
    out.push(`- ${ficOf(R[0].id).badge.split('–')[1].trim()} ${R.length} × ${R[0].years}${R[0].kind === 'motor' ? '' : R[0].kind === 'világ' ? `, world engine (${R[0].focus ?? 'HUN'})` : R[0].kind === 'ciklus' ? ', module only' : ', module only, constant economy'}: ${show(N, (v) => ((100 * v) / n).toFixed(0) + ' %')}; at the end: ${show(E, String)}`);
  }
  for (const r of L) for (const b of r.bad) out.push(`- ${r.id}/${r.seed}: ${b}`); return out.join('\n');
}

/** Magonként egy futás, a sor azonnal a fájl végére kerül. */
export function runAll(seeds: string, file: string, f: (seed: string) => Run): void { setStrict(true); for (const s of seeds.split(',')) { const r = f(s); appendFileSync(file, JSON.stringify(r) + '\n'); console.log(`${r.id} ${r.seed} ${r.years} év: ${r.ms.toFixed(1)} ms CPU/év, terhelés ${r.load.toFixed(1)}, hiba ${r.bad.length}`); } }
export const readRuns = (files: readonly string[]): Run[] => files.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Run));
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...A] = process.argv.slice(2), n = Number(A[1]), y = Number(A[2]);
  const head = `| Nyitó adatsor, eredeti / csere utáni azonosítónál, % | ${OUT.join(' | ')} |\n|---|${OUT.map(() => '---').join('|')}|`, put = (f: string, t: string): void => appendFileSync(f, t + '\n');
  if (cmd === 'futas' && A.length >= 4) runAll(A[1], A[3], (s) => measure(A[0], s, y, A[4] !== 'allando')); else if (cmd === 'motor' && A.length >= 4) runAll(A[1], A[3], (s) => engineRun(parseFic(A[0]), s, y)); else if (cmd === 'vilag' && A.length >= 4) runAll(A[1], A[3], (s) => engineRun(parseFic(A[0]), s, y, undefined, A[4] ?? 'HUN'));
  else if (cmd === 'jelentes' && A.length) console.log(report(readRuns(A)));
  else if ((cmd === 'csere' || cmd === 'motorcsere') && A.length >= 4) { setStrict(true); const t = swapTable(A[0], n, (cmd === 'csere' ? soloFate : engineFate)(A[0], y)); put(A[3], [`${cmd}, ${n} futás oldalanként, ${y} év`, head, ...t].join('\n')); }
  else if (cmd === 'egyenlo' && A.length >= 4) { setStrict(true); const t = equalRuns(A[0], n, y); console.log(t); put(A[3], t); }
  else if (cmd === 'koltseg' && A.length >= 3) { for (const s of A[1].split(',')) console.log(cost(parseFic(A[0]), s, y)); }
  else console.log('Használat: node tools/fic-lab.ts futas | motor | vilag | jelentes | csere | egyenlo | motorcsere | koltseg … (a fájl eleji leírás szerint)');
}
