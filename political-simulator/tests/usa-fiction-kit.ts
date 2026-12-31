/**
 * Közös segédfájl a kitalált település moduljainak tesztjeihez (maga nem teszt): a motor nélküli futáshoz szükséges csonk állapot (`stubUs`), állandó környezet (`stubEnv`), a nyitó állapot csonk állapotban (`openState`)
 * és kis, szerkesztett település (`miniTown`); továbbá a modul összekapcsolt futása motor nélkül (`runTown`). `World`-öt semmi nem hoz létre.
 * A nyitó állapot (`opening`, `hostAt`) a src/usa/fiction-open.ts fájlé, a havi és évi lépés, valamint a szabályok próbája (`townBad`) a src/usa/fiction.ts fájlé; innen csak továbbadjuk őket.
 */
import type { UsState } from '../src/usa/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { clamp01, keys, r4, rngFor, softmax } from '../src/usa/util.ts';
import { SECTORS, T, adultDay, ageOf, childSigns, inPublic, mayHold, setTie, signOf, trait, type Cand, type Ctx, type Env, type EnvVal, type FicState, type Res, type Rid, type Sector, type TownOffice } from '../src/usa/fiction-types.ts';
import { BAND_WEALTH, castOf } from '../src/usa/fiction-data.ts';
import { newResident } from '../src/usa/fiction-life.ts';
import { datesYear, declare, fillStart, type TownLink } from '../src/usa/fiction-town.ts';
import { KIN_TIE, KN, OFFICES, TRUST, frame, hostAt, hostBad, opening, own7, putFirm, standing, type OpenOpts, type Opened } from '../src/usa/fiction-open.ts';
import { dueItems, rankOpen, stepMonth, stepYear, type Stage } from '../src/usa/fiction.ts';
import { dexp, dlog } from '../src/core/dmath.ts';

export { OFFICES, cityIdx, hostAt, hostBad, opening, type At, type OpenOpts, type Opened } from '../src/usa/fiction-open.ts';
export { ROW, sizeOf, townBad, type Stage } from '../src/usa/fiction.ts';

// ================================================================ C) csonkok és szerkesztett település
/** Csonk amerikai állapot: a magon, az üres személytáron és az `x` kiegészítésen kívül semmi. A `rngFor`, a `usName` és a modul saját függvényei ennyivel működnek. */
export function stubUs(seed: string): UsState { return { seed, ppl: { a: {}, n: 0 }, par: [], x: {} } as unknown as UsState; }
const val = (v: number, k: EnvVal['k'] = 'sim'): EnvVal => ({ v, k });
/** Semleges, állandó környezet; a szavazás a hasznosságok softmaxa, a részvétel állandó. Az `over` bármely mezőt felülírja. */
export function stubEnv(over: Partial<Env> = {}): Env {
  return {
    y: 2027, g: val(0.022), u: val(0.045), hou: val(0), rinc: val(0.01), taxF: 0, taxS: 0, eduF: 0, eduS: 0, labF: 0, welF: 0, jusS: 0, cor: 0, aid: 0, late: false, capped: false, shut: false, mig: 0, margin: val(0),
    vote: (_of, c) => ({ s: softmax(c.map((x) => x.v)), to: 0.25 }), ...over,
  };
}
/** Egy lépés bemenete a csonk környezettel; a környezet éve a nap éve. */
export function ctxOf(us: UsState, S: FicState, day: number, env: Partial<Env> = {}, pre = false): Ctx { const t = ymd(day); return { us, S, day, y: t.y, m: t.m, env: stubEnv({ y: t.y, ...env }), pre }; }
/** Az `S.an` utáni `n` hónap első napjai. */
export function monthDays(from: number, n: number): number[] { const t = ymd(from), o: number[] = []; for (let i = 1; i <= n; i++) { const m = t.m - 1 + i; o.push(dayOf(t.y + Math.floor(m / 12), (m % 12) + 1, 1)); } return o; }
/** Egy szereposztás nyitó állapota csonk állapotban. `fill`: az üres helyeket semleges lakók töltik be (`fillSeats`). */
export function openState(id: string, o: OpenOpts & { seed?: string; host?: string; fill?: boolean } = {}): Opened {
  const C = castOf(id), at = hostAt(o.host ?? C.town.hosts[0]), bad = hostBad(at.pop, C.town.pop); if (bad) throw new Error(bad);
  const r = opening(stubUs(o.seed ?? 'kit'), C, at, o); if (o.fill) fillSeats(r); return r;
}
/** Semleges felnőtt lakó helyfoglaló névvel; a vonások szórása 0,15. */
function plain(us: UsState, S: FicState, age: number): Rid {
  const i = 'n' + S.nr++, r = rngFor(us, 'fic:kit', i); let g = ''; for (let k = 0; k < 14; k++) g += signOf(clamp01(r.n(0.5, 0.15)));
  S.r[i] = { n: 'Lakó ' + i.slice(1), sx: r.bool() ? 1 : 0, b: dayOf(ymd(S.an).y - age, 1, 1) + r.int(0, 240), g, o: own7(us, i), fam: 'h' + S.nh++, loc: -1, q: r.bool() ? 1 : 0, st: 'a', edu: r.int(1, 4) as Res['edu'], j: 'x3', w: BAND_WEALTH[r.int(1, 4)], kn: KN.all, tr: TRUST, car: [], org: 'g' };
  return i;
}
/** Az üres választott és kinevezett helyek betöltése semleges lakókkal (a P2 `newResident` és a P4 sorsolása helyett, csak teszthez). */
export function fillSeats(o: Opened): void {
  for (const x of o.empty.splice(0)) { const i = plain(o.us, o.S, rngFor(o.us, 'fic:kit', x).int(35, 65)), r = o.S.r[i]; o.S.of[x].h = i; r.kn = KN.seat; r.car.push([o.S.an, 'K', x]); if (x === 'FP' || x === 'FH') r.j = 'p'; }
}
/**
 * Szerkesztett település `n` lakóval (12–64): egymással nem rokon felnőttek, a `kids` hányadnyi gyermek mindig két helyben élő szülővel, `firms` egyszemélyes cég ágazatonként sorban, minden tisztség betöltve.
 * Az adatcsomagot nem olvassa (megye 0, helyettes sorok 0). Az `S.id` a `kestrel` jegyzéksora, hogy a neveket kizáró lekérdezés működjön; a szereposztásból semmit nem vesz át.
 */
export function miniTown(n: number, o: { seed?: string; kids?: number; firms?: number; an?: number } = {}): Opened {
  if (!(n >= 12 && n <= 64)) throw new Error('miniTown: 12–64 lakó lehet'); const us = stubUs(o.seed ?? 'mini'), an = o.an ?? dayOf(2016, 9, 1);
  const S = frame('kestrel', 1, an, an, 0, { host: 0, pop: 350000, px: { pl: 0, sd: -1, face: 0 }, loc: () => 0, top: ['USA-0', 'USA-1'] }, 12000, 0, [0.75, 0.25]);
  const kids = Math.min(Math.round(n * (o.kids ?? 0.25)), n - 6), R = rngFor(us, 'fic:kit', 'mini'), A: Rid[] = []; for (let i = 0; i < n - kids; i++) A.push(plain(us, S, R.int(22, 75)));
  // párok: egymás utáni, legfeljebb 12 év korkülönbségű felnőttek; a gyermekek a párok között sorban, a fiatalabb szülőnél legalább 20 évvel később születnek
  const young = [...A].sort((a, b) => S.r[b].b - S.r[a].b), pairs: [Rid, Rid][] = []; for (let i = 0; i + 1 < young.length && pairs.length < Math.max(1, Math.floor(A.length / 3)); i += 2) { const [a, b] = [young[i], young[i + 1]]; if (S.r[b].b < dayOf(ymd(an).y - 34, 1, 1) && S.r[a].b - S.r[b].b < 12 * 365) pairs.push([a, b]); }
  if (!pairs.length) pairs.push([young[young.length - 1], young[young.length - 2]]);
  for (const [a, b] of pairs) { S.r[a].pr = b; S.r[b].pr = a; S.r[a].pk = S.r[b].pk = 2; S.r[b].fam = S.r[a].fam; setTie(S, a, b, KIN_TIE.pair, 'p', Math.max(adultDay(S.r[a]), adultDay(S.r[b]))); }
  for (let i = 0; i < kids; i++) {
    const [a, b] = pairs[i % pairs.length], age = Math.min(17, Math.max(0, ageOf(S.r[a], an) - 21, 0), R.int(4, 17)), k = plain(us, S, 0), r = S.r[k];
    r.b = an - Math.round((age + 0.5) * 365.25); r.g = childSigns(rngFor(us, 'fic:child', k), [S.r[a].g, S.r[b].g]); Object.assign(r, { o: '', fam: S.r[a].fam, q: S.r[a].q, st: 's', sc: R.bool(0.25) ? 1 : 0, edu: 0, w: 0, kn: 0, pa: [a, b] }); delete r.j;
    if (kids <= pairs.length * 4) { setTie(S, a, k, KIN_TIE.parent); setTie(S, b, k, KIN_TIE.parent); }
  }
  for (let i = 0; i < Math.min(o.firms ?? 6, A.length, 24); i++) { const s = (i % SECTORS.length) as Sector, b = putFirm(S, 'Cég ' + (i + 1), s, [[A[i], 1]], R.int(5, 40), 3, -1); S.b[b].org = 'g'; S.r[A[i]].j = b; S.h[S.r[A[i]].fam] ??= { n: 'Család ' + S.r[A[i]].fam.slice(1), inf: 0, pt: [0, 0, 0, 0, 0], pk: 0, since: an }; }
  OFFICES.forEach((x, i) => { S.of[x].h = A[(A.length - 1 - (i % A.length))]; }); standing(S); us.x = { fiction: S };
  return { us, S, id: {}, fid: {}, hid: {}, empty: [] };
}

// ================================================================ D) a modul összekapcsolt futása motor nélkül
/** Indulási döntés a híd (`seekYear`) helyett: tisztségek rangja és költsége, a képlet súlyai a terv 6.6 szakaszából; csak a motor nélküli futáshoz (modellfeltevés). */
export const SEEK = { rank: { FM: 1, FC: 0.35, FS: 0.2, FJ: 0.4 } as Readonly<Record<string, number>>, cost: { FM: 0.5, FC: 0.2, FS: 0.1, FJ: 0.3 } as Readonly<Record<string, number>>, amb: 1.2, win: 0.8, civ: 0.4, mean: 0.4, sd: 0.3, old: 72 };
/** Csonk választási naptár: polgármester, bíró és páros tanácsi hely négyévente együtt, páratlan tanácsi hely két évvel később, iskolaszék háromévente eltolva; november 6., kezdés január 1-jén. A valódi időpontokat a híd adja. */
const votesIn = (of: TownOffice, y: number): boolean => (of === 'FM' || of === 'FJ' ? y % 4 === 1 : of[1] === 'C' ? y % 4 === (Number(of.slice(3)) % 2 ? 3 : 1) : (y + Number(of.slice(3))) % 3 === 0);
export const nextStub = (of: TownOffice, after: number): { day: number; start: number } => { for (let y = ymd(after).y; ; y++) { const day = dayOf(y, 11, 6); if (votesIn(of, y) && day > after) return { day, start: dayOf(y + 1, 1, 1) }; } };
/**
 * Csonk indulási döntés: a közéletben részt vevő lakó (`inPublic`) az idei nyitott tisztségek közül a legnagyobb hasznosságút választja, és ha ez átlépi a sorsolt küszöböt, a szabályos jelentkezéssel (`declare`) indul.
 * A hivatalban lévők és a listatagok indulását a `datesYear` már eldöntötte.
 */
export function seekStub(c: Ctx): void {
  const S = c.S, open = keys(S.of).filter((of) => S.cal.some((x) => x[1] === 'gen' && x[2] === 'P|' + of)); if (!open.length) return;
  const seat = new Map<Rid, TownOffice>(); for (const of of keys(S.of)) if (S.of[of].h) seat.set(S.of[of].h, of);
  for (const i of keys(S.r)) {
    const r = S.r[i]; if (r.loc >= 0 || r.st === 's' || r.st === 'u' || i === S.me || mayHold(S, i, 'cand', c.day) !== null || ageOf(r, c.day) > SEEK.old || !inPublic(c.us, S, i)) continue;
    if (Object.values(S.cd).some((L) => L.some((k) => k.r === i))) continue; const R = rngFor(c.us, 'fic:seek', i, c.day), bar = R.n(SEEK.mean, SEEK.sd), t = (k: number): number => trait(c.us, r, k), now = seat.get(i), hold = now ? SEEK.rank[now.slice(0, 2)] ?? 0.4 : 0; let best = -Infinity, at = '';
    for (const of of open) {
      const g = of.slice(0, 2), L: Cand[] = S.cd[of] ?? []; if (of === now || (SEEK.rank[g] ?? 0) <= hold || L.length >= 6) continue; let kn = 0; for (const k of L) kn += S.r[k.r].kn / L.length;
      const p = L.length ? clamp01(dexp(0.8 * (r.kn - kn)) / (1 + L.length)) : 1, u = SEEK.amb * t(T.amb) * SEEK.rank[g] + SEEK.win * dlog(Math.max(0.01, p)) + SEEK.civ * t(T.civ) * (1 - S.g.ap / 100) - SEEK.cost[g] * (1 - dlog(1 + Math.max(0, r.w)) / 10) - hold * (1 - t(T.risk)); if (u > best) { best = u; at = of; }
    }
    if (at && best > bar) declare(c, i, at);
  }
}
export interface TownRunOpts { env?: Partial<Env> | ((day: number) => Partial<Env>); host?: string; each?: (s: Stage) => void; link?: TownLink }
/** Az összekapcsolt futás: az állapot, a beállítások, az utolsó lépés napja. Két hónap között egyetlen érték megy át az állapoton kívüli mezőkből, a nyitott állások száma; ezért az is az állapotban áll: `S.c` `job.<ágazat>`. */
export interface TownRun { o: Opened; x: TownRunOpts; day: number }
const link: TownLink = { newResident };
/** Egy nap bemenete a futás környezetével és a modul saját kapcsolódásaival. */
const stepCtx = (T1: TownRun, day: number): Ctx => { const e = T1.x.env, c = ctxOf(T1.o.us, T1.o.S, day, typeof e === 'function' ? e(day) : e); c.town = T1.x.link ?? link; return c; };
/** Nyitó állapot: betöltött helyek, az első választási időpontok, a nyitó befolyási rangsor. */
export function openTown(id: string, seed: string, x: TownRunOpts = {}): TownRun {
  const T1: TownRun = { o: openState(id, { seed, ...(x.host ? { host: x.host } : {}) }), x, day: 0 }, S = T1.o.S; T1.day = S.an; const c = stepCtx(T1, S.an);
  T1.o.empty = fillStart(c, (of) => S.of[of].until); datesYear(c, nextStub); rankOpen(c); x.each?.({ name: 'open', c }); return T1;
}
/** Egy hónap: a hónap elsejéig esedékes tételek a saját napjukon, majd a havi, januárban az évi lépés (build.md 3. szakaszának rendje). */
export function monthTown(T1: TownRun, day: number): void {
  const S = T1.o.S, make = (d: number): Ctx => stepCtx(T1, d), tell = T1.x.each; T1.day = day; dueItems(S, day, make, tell); const c = make(day); stepMonth(c, undefined, { tell }); if (c.m === 1) stepYear(c, { next: nextStub, seek: seekStub, tell }); tell?.({ name: 'month', c });
}
/** `years` év összekapcsolt futása egy szereposztás nyitó állapotából. */
export function runTown(id: string, seed: string, years: number, x: TownRunOpts = {}): TownRun { const T1 = openTown(id, seed, x); goTown(T1, 12 * years); return T1; }
/** A futás folytatása `n` hónappal. */
export function goTown(T1: TownRun, n: number): TownRun { for (const d of monthDays(T1.day, n)) monthTown(T1, d); return T1; }
/** Üzleti ciklus a hosszú futásokhoz: átlagosan nyolcévente egy másfél éves visszaesés (modellfeltevés; azonos a gazdaság önálló próbájáéval). A visszaadott függvény a nap tiszta függvénye; az időszakon kívül a semleges környezet áll. */
export function cycleEnv(seed: string, from: number, months: number): (day: number) => Partial<Env> {
  const r = rngFor(stubUs(seed), 'fic:test', 'cycle'), M = new Map<number, Partial<Env>>(); let g = 0.022, u = 0.045, cyc = 0;
  for (const d of monthDays(from, months)) { const x = r.f(); if (cyc > 0) cyc--; else if (x < 1 / 96) cyc = 18; g += ((cyc ? -0.02 : 0.026) - g) / 4; u += ((cyc ? 0.075 : 0.043) - u) / 10; M.set(d, { g: val(r4(g)), u: val(r4(u)) }); }
  return (day) => { const t = ymd(day); return M.get(dayOf(t.y, t.m, 1)) ?? {}; };
}
