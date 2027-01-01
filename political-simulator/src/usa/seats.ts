/**
 * Helyek és megbízatások: ki milyen tisztséget tölt be, mióta és milyen úton; a megválasztottak hivatalba lépése; a pályaállomások.
 * A program minden tisztségváltozása ezen a modulon megy át (`seat`, `vacate`, `elect`, `electChamber`, `putCol`), így a napló, a pályaállomások,
 * a `doc` jelölés törlése, a számolt mutatók érvényesítése (`us.sv`) és a `seated` értesítés egy helyen történik.
 *
 * Írt mezők: `fed.pres`, `fed.vp`, `fed.cab`, `fed.hou`, `fed.del`, `fed.sen`, `fed.sc.j`; `st[].off`, `st[].so`, `st[].leg[]` (a `ln` és az `up` kivételével), `st[].tri`;
 * a `cty` tisztségoszlopai (`bd`, `ex`, `sh`, `da`, `y`, `o`, `bs`, `h`); `loc.city[].m`, `.cs`; `loc.t2` (`m`, `y`, `o`, `cb`); `loc.sb` (`p`, `y`, `o`); `loc.h`; `us.nx`; `us.sv`;
 * a személyek megbízatási mezői (`UsPerson.of`, `since`, `until`, `car`, `w`, `l`) és a valós személyek pályacsonkjai (`ppl.r`).
 * Események: `init` (összesítések és mutatók a kezdőállapotból), `due:term`, `due:sess`, `year` (a rég távozott valós személyek pályacsonkjainak törlése). (`load`: a mutatók állapothoz kötött gyorsítótára betöltés után
 * magától újraépül; a megbízatások a hivatalba lépések napján váltanak.)
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, UNKNOWN, VACANT, type OfficeKey, type Pid, type UsCabSeat, type UsChamber, type UsCity, type UsElect, type UsJustice, type UsOffice, type UsSeat, type UsSenSeat, type UsState, type UsStateUnit, type UsStation } from './types.ts';
import { ABSENT, EMPTY, FIN0, IND, NODATA, NONPART, chOf, countCh, partyAt, tally, type ColName } from './cols.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { A64, encYear, keys, partyByCode, r4, setCh, usOf, yearAt, yearOf } from './util.ts';
import { KINDS_OF, STATEWIDE, STATEWIDE_SO, USPS, isBody, parseOffice, stOf, type OfficeRef } from './office.ts';
import { WHY, isReal, pct, personEvent, setRealOffice, usLog, type LogKind } from './log.ts';
import { note, on } from './hooks.ts';
import { schedule } from './calendar.ts';
import { checker } from './check.ts';
import { congressStart, fedNum, nextRegular, officeKind, termLimit, stRule, termStart, termYears } from './rules.ts';
import {
  HOLDERS_DAY, cabinetSeats, chamberInfo, countyAreaCol, countyCols, countyHeadRows, delegateSeats, fedExecTerms, governorRows, houseSeats, legLeaders, legSeats, mayorRows, officerRows, pendingTransitions, placeCol, placeCount,
  placeIndexByGeoid, placeTierCount, realByKey, realKey, realTerms, schoolCol, schoolCount, senateSeats, stateChamberRow, stateChambers, successionOrder,
} from './data.ts';

/*
 * Kiegészítések a szerződéshez (a hívóknak):
 *  - A kezdőnapon (`w.day === us.d0`) a `seat` hiányzó helyet is létrehoz (`doc`, `pend`); VACANT személlyel dokumentáltan betöltetlen hely vehető fel (a párt ekkor az utolsó betöltőé).
 *    A kezdőnap után `doc` és (nem dokumentált nevű betöltő kivételével) `pend` forrású közvetlen ültetés hiba: a később hatályba lépő dokumentált változást a kezdőnapon az `elect` veszi fel.
 *  - Az `elect` az újraválasztott hivatalban lévőre is hívandó: a hivatalba lépés napján csak a ciklusszámláló nő, bejegyzés és értesítés nincs. VACANT személyű `pend` tétel: a dokumentált megüresedés napja.
 *  - Névvel követett tisztségben lappangó személy nem állhat (előbb people.ts: promote).
 *  - A `putCol` összetartozó oszlopokat `{p, y, o}` alakban vesz át: `cty.ex`, `cty.sh`, `cty.da`, `t2.m` (szöveggel, illetve `t2.y`, `t2.o` névvel egyetlen oszlop is cserélhető); `cty.bd` (`o` üres); `so.p` (`key`: tagállam, `o` üres);
 *    `cty.bs` (`key`: megye), `city.cs` (`key`: nagyváros), `seat.p` (az iskolaszékek teljes oszlopa, illetve `key` megadásával egy iskolakörzet helyei). A kamarák oszlopait az `electChamber` írja.
 *  - Bírói hely pártja `~`, kormánytagé a kitalált személy pártja, valós kormánytagnál UNKNOWN: a program valós személyhez itt nem rendel pártot (a kinevező elnök pártja: `UsJustice.by`).
 *  - Az összevont betöltésű helyi oszlopokban az `A` és `B` jel pártonkívüli testület tagja (types.ts: UsSeatCols) – a betöltő pártja `~`.
 */

declare module './types.ts' {
  interface UsExt {
    /** `so`: névvel nyilvántartott kincstárnokok, számvevők, oktatási vezetők (tisztségkulcs → személy); `ctl`: rögzített irányító koalíció (`<ÁL>/<kamara>`) */
    seats?: { so?: Record<OfficeKey, Pid>; ctl?: Record<string, 1> };
  }
}

/** Egy tisztség betöltése egységes alakban. `h`: személy (VACANT, UNKNOWN is lehet), lappangó betöltőnél a számolt kulcs (`lat`); `p`: párt ('' független, UNKNOWN nem dokumentált, `~` pártonkívüli tisztség). */
export interface Holder { of: OfficeKey; h: Pid; p: PartyId | ''; since: number; until?: number; by?: 'el' | 'app' | 'succ'; act?: 1; doc?: 1; lat?: 1; vac?: number }

// ---------------------------------------------------------------- helyi testületek létszáma
const once = <T>(f: () => T): (() => T) => { let v: T | undefined; return () => (v ??= f()); };
/**
 * Testületi létszámok (modellfeltevés). Az adatcsomag nem közöl testületi létszámot; a lépcsők a jellemző amerikai nagyságrendhez igazodnak: megyei testület 3–9, városi tanács 5–15, iskolaszék 5–9 hely.
 * A megyei érték felső korlátja dokumentált: a megyei önkormányzat választott tisztségviselőinek 1992-es száma (`eoC`), ennél nagyobb testület nem lehetett.
 */
const BODY_STEPS = {
  CB: [[0, 5], [250_000, 7], [750_000, 9]],
  CC: [[0, 7], [250_000, 9], [500_000, 11], [1_000_000, 13], [2_000_000, 15]],
  SB: [[0, 5], [25_000, 7], [100_000, 9]],
} as const;
/** A megyei testület helyenkénti vezetésének népességi küszöbe (types.ts: UsCounties.bs). */
const CB_MIN = 100_000;
const stepOf = (t: readonly (readonly [number, number])[], x: number): number => { let n = t[0][1]; for (const [from, v] of t) if (x >= from) n = v; return n; };
const nCity = once(() => placeTierCount(1));
const nCounty = once(() => countyCols().name.length);
/** A főváros sora a településlistában (a vezető tisztsége a `G:DC` kulcson él). */
const dcPlace = once(() => placeIndexByGeoid('1150000'));
const bodyN = once(() => {
  const c = countyCols(), eo = countyAreaCol('eoC'), p25 = placeCol('p25'), enr = schoolCol('enr');
  const CB = new Uint8Array(nCounty()), CC = new Uint8Array(nCity()), SB = new Uint8Array(schoolCount()), off = new Int32Array(SB.length + 1);
  for (let i = 0; i < CB.length; i++) if (c.gov[i] === 1 && c.pop25[i] >= CB_MIN) { const n = stepOf(BODY_STEPS.CB, c.pop25[i]); CB[i] = eo[i] > 0 ? Math.max(3, Math.min(n, eo[i])) : n; }
  for (let i = 0; i < CC.length; i++) CC[i] = stepOf(BODY_STEPS.CC, p25[i]);
  for (let i = 0; i < SB.length; i++) { SB[i] = stepOf(BODY_STEPS.SB, enr[i]); off[i + 1] = off[i] + SB[i]; }
  return { CB, CC, SB, off };
});
/**
 * Egy helyi testület helyeinek száma: megyei testület (`CB`, a megye sorszáma), városi tanács (`CC`, a település sorszáma), iskolaszék (`SB`, az iskolakörzet sorszáma).
 * A dokumentált létszám az adatcsomagból, ahol van; különben a népességből, illetve a tanulólétszámból számolt modellfeltevés (`est`: 1). Helyenként nem vezetett testületnél 0.
 */
export function bodySeats(kind: 'CB' | 'CC' | 'SB', i: number): { n: number; est?: 1 } { const n = bodyN()[kind][i] ?? 0; return n ? { n, est: 1 } : { n: 0 }; }
/** Az iskolakörzet első helyének sorszáma a `loc.sb` oszlopaiban (`schoolCount()`-ra: az összes hely száma). */
export const schoolOffset = (sd: number): number => bodyN().off[sd];

// ---------------------------------------------------------------- a tárolás térképe
type Ref = OfficeRef;
const isFict = (pid: Pid): boolean => pid.charCodeAt(0) === 102; // 'f'
const isLatent = (pid: Pid): boolean => pid.charCodeAt(0) === 126; // '~'
const named = (pid: Pid): boolean => isReal(pid) || isFict(pid);
const PACKED = new Set<string>(['TR', 'AU', 'SP', 'SU', 'SL', 'CE', 'SH', 'DA', 'CB', 'CC', 'SB']);
const COUNTY: Record<string, 'ex' | 'sh' | 'da'> = { CE: 'ex', SH: 'sh', DA: 'da' };
const isPacked = (r: Ref): boolean => PACKED.has(r.k) || (r.k === 'M' && r.i >= nCity());
/** A tényleges tisztségkulcs: a főváros polgármesterének települési kulcsa a `G:DC` kulcsra mutat. */
const canon = (of: OfficeKey): OfficeKey => (of.charCodeAt(0) === 77 && Number(of.slice(2)) === dcPlace() ? 'G:DC' : of);

/** A tagállami kamara (`undefined`, ha nincs ilyen: egykamarás törvényhozás alsóháza, területek). */
export function chamber(us: UsState, st: number, k: 'U' | 'L'): UsChamber | undefined { const u = us.st[st]; if (u) for (const c of u.leg) if (c.k === k) return c; return undefined; }

/** Egy tömörített hely értéke; `null`: a hely nem létezik. `h`: a névvel nyilvántartott betöltő. */
interface Cell { ch: string; y: number; o: string; h?: Pid; r?: string }
function cell(us: UsState, r: Ref, of: OfficeKey): Cell | null {
  switch (r.k) {
    case 'TR': case 'AU': case 'SP': { const u = us.st[r.st]; if (!u) return null; const i = STATEWIDE_SO.indexOf(r.k); return { ch: u.so.p[i], y: yearAt(u.so.y, i), o: '?', h: us.x?.seats?.so?.[of] }; }
    case 'SU': case 'SL': { const c = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L'); return !c || !(r.i >= 0 && r.i < c.n) ? null : { ch: c.p[r.i], y: yearAt(c.y, r.i), o: c.o[r.i], h: c.h[r.i], r: c.r[r.i] }; }
    case 'CE': case 'SH': case 'DA': { const k = COUNTY[r.k], ch = us.cty[k][r.i]; return ch === undefined ? null : { ch, y: yearAt(us.cty.y[k], r.i), o: us.cty.o[k][r.i], h: us.cty.h[r.i]?.[r.k] }; }
    case 'M': { const i = r.i - nCity(), ch = us.loc.t2.m[i]; return ch === undefined ? null : { ch, y: yearAt(us.loc.t2.y, i), o: us.loc.t2.o[i], h: us.loc.h[of] }; }
    case 'CB': case 'CC': case 'SB': {
      const c = r.k === 'CB' ? us.cty.bs[r.i] : r.k === 'CC' ? us.loc.city[r.i]?.cs : us.loc.sb, s = r.seat!;
      if (!c || !(s >= 0) || s >= bodySeats(r.k, r.i).n) return null;
      const i = r.k === 'SB' ? schoolOffset(r.i) + s : s, ch = c.p[i]; return ch === undefined ? null : { ch, y: yearAt(c.y, i), o: c.o[i], h: us.loc.h[of] };
    }
  }
  return null;
}
/** Egy tömörített hely pártjele (mint a `cell` `ch` mezője, a többi mező kiolvasása nélkül); `undefined`: a hely nem létezik. */
function cellCh(us: UsState, r: Ref): string | undefined {
  switch (r.k) {
    case 'TR': case 'AU': case 'SP': { const u = us.st[r.st]; return u ? u.so.p[STATEWIDE_SO.indexOf(r.k)] ?? '' : undefined; }
    case 'SU': case 'SL': { const c = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L'); return !c || !(r.i >= 0 && r.i < c.n) ? undefined : c.p[r.i] ?? ''; }
    case 'CE': case 'SH': case 'DA': return us.cty[COUNTY[r.k]][r.i];
    case 'M': return us.loc.t2.m[r.i - nCity()];
    case 'CB': case 'CC': case 'SB': { const c = r.k === 'CB' ? us.cty.bs[r.i] : r.k === 'CC' ? us.loc.city[r.i]?.cs : us.loc.sb, s = r.seat!; return !c || !(s >= 0) || s >= bodySeats(r.k, r.i).n ? undefined : c.p[r.k === 'SB' ? schoolOffset(r.i) + s : s]; }
  }
  return undefined;
}
/** A tömörített hely pártjele (az `A` és `B` tömbjelet a `holder` nem különbözteti meg); más tisztségnél `undefined`. */
export const packedCh = (us: UsState, of: OfficeKey): string | undefined => cellCh(us, parseOffice(canon(of)));
const setYr = (s: string, i: number, y: number): string => s.slice(0, 2 * i) + encYear(y) + s.slice(2 * i + 2);
function writeCell(us: UsState, r: Ref, of: OfficeKey, x: { ch: string; y: number; o: string; cu?: string; h?: Pid; r?: string }): void {
  const put = (m: Record<string, Pid>, k: string | number): void => { if (x.h) m[k] = x.h; else delete m[k]; };
  switch (r.k) {
    case 'TR': case 'AU': case 'SP': { const so = us.st[r.st].so, i = STATEWIDE_SO.indexOf(r.k); so.p = setCh(so.p, i, x.ch); so.y = setYr(so.y, i, x.y); const m = us.x?.seats?.so; if (x.h) put((ext(us).so ??= {}), of); else if (m) delete m[of]; return; }
    case 'SU': case 'SL': { const c = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L')!, i = r.i; c.p = setCh(c.p, i, x.ch); c.y = setYr(c.y, i, x.y); c.o = setCh(c.o, i, x.o); c.c = setCh(c.c, i, x.cu ?? '.'); c.r = setCh(c.r, i, x.r ?? '0'); put(c.h, i); return; }
    case 'CE': case 'SH': case 'DA': {
      const C = us.cty, k = COUNTY[r.k]; C[k] = setCh(C[k], r.i, x.ch); C.y[k] = setYr(C.y[k], r.i, x.y); C.o[k] = setCh(C.o[k], r.i, x.o);
      if (x.h) (C.h[r.i] ??= {})[r.k] = x.h; else if (C.h[r.i]) { delete C.h[r.i][r.k]; if (!Object.keys(C.h[r.i]).length) delete C.h[r.i]; } return;
    }
    case 'M': { const t = us.loc.t2, i = r.i - nCity(); t.m = setCh(t.m, i, x.ch); t.y = setYr(t.y, i, x.y); t.o = setCh(t.o, i, x.o); put(us.loc.h, of); return; }
    case 'CB': case 'CC': case 'SB': { const c = r.k === 'CB' ? us.cty.bs[r.i] : r.k === 'CC' ? us.loc.city[r.i].cs : us.loc.sb, i = r.k === 'SB' ? schoolOffset(r.i) + r.seat! : r.seat!; c.p = setCh(c.p, i, x.ch); c.y = setYr(c.y, i, x.y); c.o = setCh(c.o, i, x.o); put(us.loc.h, of); return; }
  }
}
const ext = (us: UsState): NonNullable<NonNullable<UsState['x']>['seats']> => ((us.x ??= {}).seats ??= {});

// Külön függvények a gyakran hívott `slot` és `holder` helyett: ott egy `find` nyílfüggvénye minden hívásnál környezettárgyat foglalna, akkor is, ha az ága nem fut.
function delAt(us: UsState, st: number): UsSeat | undefined { for (const d of us.fed.del) if (d.st === st) return d; return undefined; }
function postAt(us: UsState, code: string | undefined): UsState['fed']['cab'][number] | undefined { for (const x of us.fed.cab) if (x.k === code) return x; return undefined; }
/** Névvel követett tisztség tárolója (a kormánytag és a bíró kivételével). */
type Slot = UsOffice | UsSeat | UsSenSeat;
function slot(us: UsState, r: Ref): Slot | undefined {
  switch (r.k) {
    case 'P': return us.fed.pres; case 'VP': return us.fed.vp;
    case 'H': return us.fed.hou[houseIdx(us, r.st, r.i)]; case 'S': return us.fed.sen[senIdx(us, r.st, r.i)];
    case 'D': return delAt(us, r.st);
    case 'G': case 'LG': case 'AG': case 'SS': return us.st[r.st]?.off[r.k];
    case 'M': return us.loc.city[r.i]?.m;
  }
  return undefined;
}

// ---------------------------------------------------------------- számolt mutatók
/** Személy → tisztség és hely → sorszám. Csak az állapotból számolt; az `us.sv` egyezése érvényesíti, a modul írásai helyben frissítik. */
interface Cache { sv: number; office: Map<Pid, OfficeKey[]>; hou: Map<number, number>; sen: Map<number, number>; th: Tally | undefined; ts: Tally | undefined; at: [number, number, number] }
const CACHE = new WeakMap<UsState, Cache>();
function indexSeats(us: UsState, c: Cache): void { c.hou.clear(); c.sen.clear(); us.fed.hou.forEach((s, i) => c.hou.set(s.st * 100 + s.d, i)); us.fed.sen.forEach((s, i) => c.sen.set(s.st * 10 + s.cl, i)); }
/** Minden névvel nyilvántartott betöltés bejárása rögzített sorrendben (személy, tisztség). */
function eachNamed(us: UsState, f: (pid: Pid, of: OfficeKey) => void): void {
  const F = us.fed, g = (h: Pid, of: OfficeKey): void => { if (h && named(h)) f(h, of); };
  g(F.pres.h, 'P'); g(F.vp.h, 'VP'); for (const c of F.cab) g(c.h, 'C:' + c.k); F.sc.j.forEach((j, i) => g(j.h, 'J:' + i));
  for (const s of F.hou) g(s.h, `H:${USPS[s.st]}-${s.d}`); for (const s of F.del) g(s.h, 'D:' + USPS[s.st]); for (const s of F.sen) g(s.h, `S:${USPS[s.st]}-${s.cl}`);
  us.st.forEach((u, i) => {
    for (const k of STATEWIDE) if (u.off[k]) g(u.off[k].h, `${k}:${USPS[i]}`);
    for (const c of u.leg) for (const s of Object.keys(c.h)) g(c.h[+s], `${c.k === 'U' ? 'SU' : 'SL'}:${USPS[i]}-${s}`);
  });
  for (const c of Object.keys(us.cty.h)) for (const k of keys(us.cty.h[+c])) g(us.cty.h[+c][k], `${k}:${c}`);
  us.loc.city.forEach((c, i) => { if (!c.al) g(c.m.h, 'M:' + i); });
  for (const of of keys(us.loc.h)) g(us.loc.h[of], of);
  const so = us.x?.seats?.so; if (so) for (const of of keys(so)) g(so[of], of);
}
/**
 * A személy tisztségei. Kitalált személynek egyszerre egy lehet; valós személynél a dokumentált kezdőállapot több, egyidejűleg betöltött tisztséget is tartalmazhat
 * (pl. polgármester és tagállami szenátor). Az elsődleges a tisztségfajták rendjében (office.ts: KINDS_OF) az első: a sorrend így nem függ a beírás sorrendjétől.
 */
const kindRank = (of: OfficeKey): number => (KINDS_OF as readonly string[]).indexOf(parseOffice(of).k);
function addOffice(c: Cache, pid: Pid, of: OfficeKey): void {
  const a = c.office.get(pid); if (!a) { c.office.set(pid, [of]); return; }
  if (!a.includes(of)) { a.push(of); a.sort((x, y) => kindRank(x) - kindRank(y) || (x < y ? -1 : 1)); }
}
function cacheOf(us: UsState): Cache {
  let c = CACHE.get(us);
  if (c && c.sv === us.sv) return c;
  c = { sv: us.sv, office: new Map(), hou: new Map(), sen: new Map(), th: undefined, ts: undefined, at: [++STAMP, ++STAMP, ++STAMP] }; const C = c;
  indexSeats(us, c); eachNamed(us, (pid, of) => addOffice(C, pid, of));
  CACHE.set(us, c); return c;
}
/** Változás lezárása: a számláló nő, a helyben frissített mutató érvényes marad; a két szövetségi összesítés (`tallyFed`) csak a képviselőházi és szenátusi helyek változásakor számolódik újra (ülésező független tag frakcióváltását a `caucusMoved` jelzi). */
function done(us: UsState, c: Cache, r?: Ref | null): void {
  c.sv = ++us.sv; const p = r === undefined ? 7 : r ? partOf(r) : 0;
  if (p & 1) { c.at[0] = ++STAMP; c.th = c.ts = undefined; } if (p & 2) c.at[1] = ++STAMP; if (p & 4) c.at[2] = ++STAMP;
}
/** Egy hivatalban lévő független tag frakciója (`cau`) a hely pártjának változása nélkül változott (people.ts: setParty): a két szövetségi összesítés a következő kérdésnél újraszámolódik; tárolt érték nem változik. */
export function caucusMoved(us: UsState): void { const c = CACHE.get(us); if (c) c.th = c.ts = undefined; }
/** A folyamat során egyre növő, soha nem ismétlődő sorszám a részenkénti bélyegekhez. */
let STAMP = 0;
/** Melyik bélyeghez tartozik a hely (bitek): 1 képviselőházi és szenátusi hely, 2 nagyvárosi polgármester (a fővárosé a `G:DC` tükre), 4 egész tagállamra szóló, névvel követett tisztség. */
function partOf(r: Ref): number { switch (r.k) { case 'H': case 'S': return 1; case 'M': return isPacked(r) ? 0 : 2; case 'G': return USPS[r.st] === 'DC' ? 6 : 4; case 'LG': case 'AG': case 'SS': return 4; } return 0; }
/**
 * A névvel követett helyek betöltőinek (`h`, `p`) változásbélyegei: [a `fed.hou` és `fed.sen` helyei, `loc.city[].m`, `st[].off`]. Azonos bélyeg: az adott rész betöltői és pártjaik változatlanok.
 * Az `us.sv` egyezése érvényesíti (más úton történt változásnál, betöltés vagy másolás után minden bélyeg új); a visszaadott tömb helyben változik, a hívó az értékeket másolja ki.
 */
export const heldStamps = (us: UsState): readonly [number, number, number] => cacheOf(us).at;

/** A képviselőházi hely sorszáma a `fed.hou` tömbben (−1: nincs ilyen hely); a szenátusi helyé a `fed.sen` tömbben. */
export function houseIdx(us: UsState, st: number, d: number): number {
  // a kezdőállapot építése közben a hely a számláló növelése nélkül is bekerülhet: a hiányzó vagy elavult mutató helyreáll
  const m = cacheOf(us).hou, k = st * 100 + d, H = us.fed.hou, i = m.get(k); if (i !== undefined && H[i]?.st === st && H[i].d === d) return i;
  for (let j = 0; j < H.length; j++) if (H[j].st === st && H[j].d === d) { m.set(k, j); return j; } return -1;
}
export function senIdx(us: UsState, st: number, cl: number): number {
  const m = cacheOf(us).sen, k = st * 10 + cl, S = us.fed.sen, i = m.get(k); if (i !== undefined && S[i]?.st === st && S[i].cl === cl) return i;
  for (let j = 0; j < S.length; j++) if (S[j].st === st && S[j].cl === cl) { m.set(k, j); return j; } return -1;
}

// ---------------------------------------------------------------- lekérdezések
/** Létezik-e a tisztség az állapotban (pl. van-e az egységnek kormányzóhelyettese, a megyének választott seriffje). */
export function exists(us: UsState, of0: OfficeKey): boolean {
  const of = canon(of0), r = parseOffice(of);
  if (r.k === 'C') return postAt(us, r.code) !== undefined;
  if (r.k === 'J') return us.fed.sc.j[r.i] !== undefined;
  if (isPacked(r)) { const ch = cellCh(us, r); return ch !== undefined && ch !== ABSENT; }
  return slot(us, r) !== undefined;
}
/** A pártkód-karakter jelentése egy betöltő pártjaként (`A`, `B` tömbjel és `~`: pártonkívüli tisztség). */
function partyOfCh(us: UsState, ch: string): PartyId | '' {
  for (const p of us.par) if (p.ch === ch && p.end === undefined) return p.id; // a pártok jele soha nem egyezik a különleges jelekkel (types.ts: PCH)
  const x = partyAt(us, ch);
  return x.k === 'party' ? x.id : x.k === 'ind' || x.k === 'vac' ? '' : x.k === 'np' || ch === 'A' || ch === 'B' ? NONPART : UNKNOWN;
}
const realOf = (us: UsState, pid: Pid, of: OfficeKey): UsStation | undefined => { const c = us.ppl.r[pid]?.car; if (c) for (let i = c.length - 1; i >= 0; i--) if (c[i][2] === of && 'ERS'.includes(c[i][1])) return c[i]; return undefined; };
/** A tisztség betöltője; `null`, ha a tisztség nem létezik. Tömörített helynél a lappangó személy kulcsa a megválasztás évéből számolt; ha az év 0, a betöltő UNKNOWN. */
export function holder(us: UsState, of0: OfficeKey): Holder | null {
  const of = canon(of0), r = parseOffice(of);
  if (r.k === 'C') {
    const c = postAt(us, r.code); if (!c) return null;
    const out: Holder = { of, h: c.h, p: isFict(c.h) ? us.ppl.a[c.h]?.p ?? UNKNOWN : c.h ? UNKNOWN : '', since: c.since };
    if (c.h) out.by = 'app'; else out.vac = c.since; if (c.stt === 'act') out.act = 1; if (c.doc) out.doc = 1; return out;
  }
  if (r.k === 'J') { const j = us.fed.sc.j[r.i]; if (!j) return null; const out: Holder = { of, h: j.h, p: NONPART, since: j.since }; if (j.h) out.by = 'app'; else out.vac = j.since; if (j.doc) out.doc = 1; return out; }
  if (isPacked(r)) {
    const c = cell(us, r, of); if (!c || c.ch === ABSENT) return null;
    const since = c.y ? dayOf(c.y, 1, 1) : 0; if (c.ch === EMPTY) return { of, h: VACANT, p: '', since };
    const out: Holder = { of, h: c.h ?? (c.y ? `~${of}@${c.y}` : UNKNOWN), p: partyOfCh(us, c.ch), since };
    if (!c.h && c.y) out.lat = 1; if (c.h && isReal(c.h) && !realOf(us, c.h, of)) out.doc = 1; return out;
  }
  const s = slot(us, r); if (!s) return null;
  const out: Holder = { of, h: s.h, p: s.p, since: s.since }, o = s as UsOffice & UsSenSeat;
  if (o.until !== undefined) out.until = o.until; if (o.act) out.act = 1; if (s.doc) out.doc = 1;
  if (!s.h) out.vac = o.vac ?? s.since; else if (o.by) out.by = o.by; else if (r.k === 'H' || r.k === 'S' || r.k === 'D') out.by = o.app ? 'app' : 'el';
  return out;
}
/** A személy jelenlegi tisztsége ('' = nincs). Valós és tárolt kitalált személyre egyaránt; számolt mutatóból (`us.sv` érvényesíti). */
export function officeOf(us: UsState, pid: Pid): OfficeKey | '' {
  if (!pid || pid === UNKNOWN) return '';
  if (isLatent(pid)) { const at = pid.lastIndexOf('@'), of = at > 0 ? pid.slice(1, at) : ''; return of && !of.startsWith('c:') && holder(us, of)?.h === pid ? of : ''; }
  return cacheOf(us).office.get(pid)?.[0] ?? '';
}
/** Betölti-e a (valós vagy tárolt kitalált) személy a megadott tisztséget – a dokumentált egyidejű tisztségek másodikára is igaz. */
export const holds = (us: UsState, pid: Pid, of: OfficeKey): boolean => cacheOf(us).office.get(pid)?.includes(canon(of)) ?? false;
/** A `day` utáni első rendes ciklusváltás napja (0: nincs). A választás és a hivatalba lépés közötti időben is a még hátralévő váltást adja. */
function turnover(w: World, of: OfficeKey, day: number): number {
  let e = nextRegular(w, of, day - TURN_BACK);
  for (let n = 0; e > 0 && n < 12; n++) { const t = termStart(w, of, e); if (t > day) return t; const x = nextRegular(w, of, e); if (x <= e) return 0; e = x; }
  return 0;
}
/** Annak a tisztségnek a kulcsa, amelynek a ciklusához a megbízatás igazodik: választott tisztségnél önmaga, kormánytagnál az elnök, kinevezett vagy a törvényhozás által választott tagállami tisztviselőnél a kormányzó. */
function clock(w: World, of: OfficeKey): OfficeKey {
  const r = parseOffice(of); if (r.k === 'C') return 'P';
  return ['LG', 'AG', 'SS', 'TR', 'AU', 'SP'].includes(r.k) && officeKind(w, of) !== 'el' ? 'G:' + USPS[r.st] : of;
}
/** Ennyi nappal nézünk vissza a már megtartott, de még hatályba nem lépett választásért (a leghosszabb választás–beiktatás időköz az adatcsomag szabályaiban három hónap alatt van). */
const TURN_BACK = 200;
/** A megbízatás lejárta (a következő rendes ciklusváltás napja a hatályos szabályok szerint; 0 = határozatlan). */
export function termEnd(w: World, of0: OfficeKey): number {
  const us = usOf(w), of = canon(of0), r = parseOffice(of), h = holder(us, of); if (!h) return 0;
  if (r.k === 'J') { const y = fedNum(w, 'sc.term'); if (!(y > 0)) return 0; const t = ymd(h.since); return dayOf(t.y + y, t.m, Math.min(t.d, 28)); }
  if (r.k === 'S' || r.k === 'H' || r.k === 'D') { const sp = (slot(us, r) as UsSeat).sp; if (sp !== undefined && sp >= w.day) return termStart(w, of, sp); }
  if (h.until !== undefined && h.until > 0) return h.until;
  return turnover(w, clock(w, of), w.day);
}
/** Hány megszakítás nélküli ciklust töltött a jelenlegi betöltő a helyen (a cikluskorláthoz). */
export function termsServed(w: World, of0: OfficeKey): number {
  const us = usOf(w), of = canon(of0), r = parseOffice(of), h = holder(us, of); if (!h || !h.h || h.h === UNKNOWN) return 0;
  if (r.k === 'C' || r.k === 'J') return 1;
  const s = slot(us, r) as UsSeat | undefined; if (s && !isPacked(r) && s.n !== undefined && s.n > 0) return s.n;
  const Y = termYears(w, of); if (!(Y > 0)) return 1;
  if (!isPacked(r) && !(h.since > 0)) return 1; // a szolgálat kezdete nincs az adatcsomagban: csak a futó ciklus biztos
  if (isPacked(r)) return h.since ? Math.floor((yearOf(w.day) - yearOf(h.since)) / Y) + 1 : 0;
  // a futó ciklus kezdete előtt szolgált idő: a fél ciklusnál hosszabb töredék teljes ciklusnak számít (a cikluskorlátok általános szabálya szerinti egyszerűsítés)
  const end = turnover(w, of, w.day); if (!end) return 1;
  return 1 + Math.max(0, Math.round((end - Y * 365.25 - h.since) / (Y * 365.25)));
}

// ---------------------------------------------------------------- a valós személyek dokumentált pártja
/** Az adatcsomag pártkódja → a személy pártja: független → '', pártonkívüli tisztség vagy meg nem nevezett párt → UNKNOWN (a személy pártállása nincs dokumentálva). */
const PARTY_SPECIAL = { I: '', N: '', NP: '?', O: '?', '': '?' } as const;
interface Affil { p: string; st: number }
let AFF: Map<number, Affil> | null = null;
/** A valós személyek pártkódja és tagállama a tisztségtáblákból (a HOLDERS_DAY állapota és a már megválasztott utódok); az elsőként talált sor számít: előbb a szövetségi, aztán a tagállami, végül a helyi táblák. */
function affil(): Map<number, Affil> {
  if (AFF) return AFF;
  const m = new Map<number, Affil>(), add = (gi: number, p: string, st: number): void => { if (gi >= 0 && !m.has(gi)) m.set(gi, { p, st }); };
  for (const c of [119, 120] as const) { for (const s of senateSeats(c)) add(s.gi, s.party, s.st); for (const s of houseSeats(c)) add(s.gi, s.party, s.st); for (const s of delegateSeats(c)) add(s.gi, s.party, s.st); }
  for (const t of fedExecTerms()) if (t.start <= HOLDERS_DAY && t.end > HOLDERS_DAY) add(t.row, t.party, -1);
  for (const g of governorRows()) { add(g.gi, g.party, g.st); if (g.next) add(g.next.gi, g.next.party, g.st); }
  for (const o of officerRows()) add(o.gi, o.partyCode, o.st);
  chamberInfo().forEach((c, i) => { if (c.roster !== 'none') for (const s of legSeats(i)) add(s.gi, s.party, c.st); });
  for (const r of mayorRows()) { add(r.gi, r.party, r.st); if (r.next) add(r.next.gi, r.next.party, r.st); }
  const cs = countyCols().st; for (const c of countyHeadRows()) add(c.gi, c.partyCode, cs[c.county]);
  return (AFF = m);
}
/** A valós személy dokumentált pártkódja és tagállama a kezdőnapon. Korábbi kezdőnapnál, illetve a tisztségtáblákban nem szereplő személynél a kezdőnapig elkezdett utolsó dokumentált megbízatásából. */
export function realAffil(us: UsState, gi: number): Affil {
  if (us.d0 >= HOLDERS_DAY) { const a = affil().get(gi); if (a) return a; }
  // az utolsó olyan megbízatás, amelyhez párt, illetve tagállam dokumentált (kormánytagnál, bírónál a tisztség maga nem ad pártot)
  const out: Affil = { p: '', st: -1 }; let dp = -Infinity, ds = -Infinity;
  for (const t of realTerms(gi)) { const d = t.start ?? -1e9; if (d > us.d0) continue; if (t.party && d >= dp) { out.p = t.party; dp = d; } if (t.st >= 0 && d >= ds) { out.st = t.st; ds = d; } }
  return out;
}
/** A valós személy dokumentált pártja (a szimuláció nem változtatja): '' = független, UNKNOWN = nem dokumentált. */
export function realParty(us: UsState, pid: Pid): PartyId | '' { const gi = realByKey(pid.slice(1)); return gi < 0 ? UNKNOWN : partyByCode(us, realAffil(us, gi).p, PARTY_SPECIAL); }

// ---------------------------------------------------------------- hibák és ellenőrzések
export interface SeatOpts {
  /** a betöltés útja; elhagyható dokumentált kezdőállapotnál, ha az adatcsomag nem közli (ekkor a felület „nincs adat”-ot mutat) */
  by?: 'el' | 'app' | 'succ';
  /** `doc`: a kezdőnapi dokumentált állapot (nincs naplóbejegyzés és pályaállomás); `pend`: a kezdőnap előtt eldőlt változás; `sim` (alapérték); `user`: homokozó */
  src?: 'doc' | 'pend' | 'sim' | 'user';
  /** választási különbség (arány), megbízott-e, a megbízatás kezdete (alapérték: a mai nap) és lejárta */
  m?: number; act?: 1; since?: number; until?: number;
  /** okok a naplóhoz (számszerű választási és intézményi tények) */
  why?: string[];
  /** tömörített helynél az eredet jele (cols.ts: ORIGIN) és az áramlat */
  origin?: string; cu?: string;
  quiet?: 1;
  /** a dokumentált megnyert ciklusok száma (`UsSeat.n`; csak a kezdőállapotban) */
  n?: number;
}
const fail = (msg: string): never => { throw new Error('tisztségek: ' + msg); };
const failReal = (msg: string): never => { throw new Error('valós személy: ' + msg); };
function checkParty(us: UsState, p: PartyId | ''): void { if (p !== '' && p !== NONPART && p !== UNKNOWN && !us.par.some((x) => x.id === p)) fail('ismeretlen párt: ' + p); }
const partyCh = (us: UsState, p: PartyId | ''): string => (p === '' ? IND : p === NONPART ? NONPART : p === UNKNOWN ? NODATA : chOf(us, p));
/** A kamara elnöklő tagjának személye: a dokumentált vagy megválasztott elnök, ennek hiányában az ideiglenes elnök. */
const presiding = (us: UsState, st: number): Pid => { const L = chamber(us, st, 'U')?.lead; return L?.spk || L?.ppt || ''; };
/**
 * Ki következik a hivatali sorrendben az `of` tisztségre (valós személy utódlása csak így lehetséges); '' = nem határozható meg.
 *  - elnök: a törvényi sorrend (3 U.S.C. §19, az adatcsomagból): alelnök, a Képviselőház elnöke, a Szenátus ideiglenes elnöke, majd a kormánytagok; a megbízott (meg nem erősített)
 *    kormánytag kimarad. Betöltetlen vezetői hely (`fed.lead` értéke üres) átugorható; ha a vezető nincs az állapotban, a sorrend nem állapítható meg;
 *  - kormányzó: az adatcsomag első utódja (`gov.succ`); a további sorrendet a csomag nem dokumentálja. A főváros polgármesterének utódja (a tanács elnöke) az állapotban nem szerepel;
 *  - kormányzóhelyettes: csak ott, ahol a címet a szenátus elnöke viseli (`gov.lg.elect` = x);
 *  - minden más tisztségre nincs dokumentált sorrend.
 */
export function nextInLine(w: World, of0: OfficeKey): Pid {
  const us = usOf(w), of = canon(of0), r = parseOffice(of), f = us.fed, ok = (pid: Pid | undefined): Pid => (pid && pid !== UNKNOWN ? pid : '');
  if (r.k === 'P') {
    const rest = successionOrder().filter((c) => c !== 'vp' && c !== 'spk' && c !== 'ppt'), posts = cabinetSeats(); // a kormánytagok sora a csomagban is a törvényi sorrend, a maga tisztségkódjaival
    for (const c of successionOrder()) {
      if (c === 'vp') { if (f.vp.h) return ok(f.vp.h); }
      else if (c === 'spk' || c === 'ppt') { const x = f.lead[c]; if (x === undefined) return ''; if (x) return ok(x); }
      else { const code = posts[rest.indexOf(c)]?.post.code, m = f.cab.find((y) => y.k === code); if (m && m.h && m.stt === 'conf') return ok(m.h); }
    }
    return '';
  }
  if (r.k === 'G') {
    const u = us.st[r.st], v = String(stRule(w, r.st, 'gov.succ')); if (!u || u.id === 'DC') return '';
    if (v === 'ss') return ok(u.off.SS?.h);
    return v === 'lg' || u.off.LG ? ok(u.off.LG?.h) : ok(presiding(us, r.st));
  }
  if (r.k === 'LG') return String(stRule(w, r.st, 'gov.lg.elect')) === 'x' ? ok(presiding(us, r.st)) : '';
  return '';
}
/** Valós személy szimulált hivatalba lépésénél a párt nem térhet el a betöltött tisztség, ennek hiányában az adatcsomag szerinti pártjától. */
function guardRealParty(us: UsState, pid: Pid, r: Ref, of: OfficeKey, party: PartyId | ''): void {
  if (r.k === 'C' || r.k === 'J') return;
  const h = holds(us, pid, of) ? holder(us, of) : null; let p: PartyId | '' = h ? h.p : UNKNOWN;
  if (!h) { for (const x of cacheOf(us).office.get(pid) ?? []) { const q = holder(us, x)!.p; if (q !== UNKNOWN && q !== NONPART) { p = q; break; } } if (p === UNKNOWN) p = realParty(us, pid); }
  if (party !== p) failReal(`a pártja nem változhat (${of})`);
}
/** Áthúzódó képviselőházi újraindulás: elfogadott új beosztásnál a tagállamon belül megváltozhat a körzet száma (a hely ugyanaz a tisztség). */
const sameHouse = (us: UsState, cur: OfficeKey | '', of: OfficeKey): boolean => { if (!cur || !us.geo.nx) return false; const a = parseOffice(cur), b = parseOffice(of); return a.k === 'H' && b.k === 'H' && a.st === b.st; };
/** Függő dokumentált változás várja-e a személyt. */
function pendFor(us: UsState, pid: Pid): boolean { for (const e of us.nx) if (e.src === 'pend' && e.h === pid) return true; return false; }
/** Ciklushatár van-e a megadott napon (alapértelmezés: ma) a tisztségen: valós személy megbízatása csak ekkor érhet véget. */
function atBoundary(w: World, of: OfficeKey, d = w.day): boolean {
  const us = usOf(w), r = parseOffice(of);
  if (d === us.d0 || us.on === 0) return true;
  if (r.k === 'J') { const t = ymd(d); if (t.m === 6 && t.d === 30) return true; }
  else {
    const s = isPacked(r) ? undefined : (slot(us, r) as (UsSeat & UsOffice) | undefined);
    if (s && s.sp !== undefined && s.sp <= d) return true;
    if (s && s.until !== undefined && s.until <= d) return true;
    if (turnover(w, clock(w, of), d - 1) === d) return true;
  }
  // utoljára, mert a várók sora hosszú: aki a napig hivatalba lép, annak a tétele is ciklushatár
  for (const e of us.nx) if (e.d <= d && canon(e.of) === of) return true; return false;
}
/** Valós személy távozásának feltételei (a zárt eseménylista szerint); minden más hibát dob. */
function guardRealLeave(w: World, of: OfficeKey, pid: Pid, why: LeaveWhy): void {
  const us = usOf(w);
  if (why === 'dead' || why === 'resign' || why === 'removed' || why === 'recalled') failReal(`ez a távozási ok nem megengedett (${why}, ${of})`);
  if (why === 'moved') { if (w.day !== us.d0 && !pendFor(us, pid)) failReal(`másik tisztségbe csak a kezdőnap előtt eldőlt változás alapján léphet (${of})`); return; }
  // megválasztott elnök nélküli ciklusban az ügyvezető elnök csak addig szolgál, amíg egy alelnök hivatalba nem lép (3 U.S.C. §19(c)(1)); a betöltött alelnöki tisztség mellett ezért a megbízatása lejárhat
  if (of === 'P' && why === 'term' && us.fed.pres.act && us.fed.vp.h && us.el.ec && us.el.ec.stg !== 'done') return;
  if (!atBoundary(w, of)) failReal(`a megbízatása csak ciklushatáron érhet véget (${why}, ${of})`);
}

// ---------------------------------------------------------------- pályaállomások
/** Valós személynél megengedett jelek (types.ts: UsStation). */
const REAL_CODES = 'ERDPTXS', ALL_CODES = 'ERACDPNTXSWVZQF';
/** A csonkok ritkítása a korlát (CAPS.stubs) elérésekor indul, és kötegben ennyivel a korlát alá vág vissza. */
const STUB_SLACK = 40;
/** A csonkok száma a tár tárgyához kötve (új csonkot csak a `pushStation` vesz fel, törölni csak a `pruneStubs` töröl). */
const STUBS = new WeakMap<UsState['ppl']['r'], number>();
function pushStation(w: World, pid: Pid, code: string, of: OfficeKey, extra?: string | number, day = w.day): void {
  const us = usOf(w), real = isReal(pid), a = us.ppl.a[pid];
  if (!real && !a) return;
  if (real && !us.ppl.r[pid]) { const n = STUBS.get(us.ppl.r) ?? Object.keys(us.ppl.r).length; if (n >= CAPS.stubs) { pruneStubs(us); STUBS.delete(us.ppl.r); } else STUBS.set(us.ppl.r, n + 1); }
  const car = real ? (us.ppl.r[pid] ??= { car: [] }).car : a.car;
  let merged = false;
  if (code === 'R') {
    // az `R` a legutóbbi, ugyanarra a tisztségre szóló, meg nem szakított újraválasztásba olvad
    for (let i = car.length - 1; i >= 0; i--) { const s = car[i]; if (s[2] !== of || 'TXVZQAS'.includes(s[1])) break; if (s[1] === 'R') { car[i] = [day, 'R', of, (typeof s[3] === 'number' ? s[3] : 1) + 1]; merged = true; break; } }
    if (!merged) car.push([day, 'R', of, 1]);
  } else car.push(extra === undefined ? [day, code, of] : [day, code, of, extra]);
  while (car.length > CAPS.car) car.splice(1, 1);
  if (real) us.ppl.r[pid].seen = w.day;
  else if (code === 'E' || code === 'R') a.w = (a.w ?? 0) + 1; else if (code === 'D' || code === 'P') a.l = (a.l ?? 0) + 1;
}
/** A valós pályacsonkok ritkítása: előbb a távozottak, aztán a tömörített helyek betöltői, végül a polgármesterek; azonos csoportban a legrégebben érintett esik ki. A szövetségi és tagállami hivatalban lévőké megmarad. */
function pruneStubs(us: UsState): void {
  const c = cacheOf(us), rank = (id: Pid): number => { const of = c.office.get(id)?.[0]; if (!of) return pendFor(us, id) ? 3 : 0; const r = parseOffice(of); return isPacked(r) ? 1 : r.k === 'M' ? 2 : 3; };
  const all = keys(us.ppl.r).map((id) => ({ id, k: rank(id), s: us.ppl.r[id].seen ?? 0 })).filter((x) => x.k < 3).sort((a, b) => a.k - b.k || a.s - b.s || (a.id < b.id ? -1 : 1));
  for (const x of all.slice(0, Math.max(0, Object.keys(us.ppl.r).length - CAPS.stubs + STUB_SLACK))) delete us.ppl.r[x.id];
}
/** A hivatalát rég elhagyott valós személy szimulált állomásai ennyi év után törlődnek (a dokumentált pályája az adatcsomagban megmarad; a méretkorlátot szolgálja). */
const STUB_YEARS = 15;
on('year', 'seats', (w) => {
  const us = usOf(w), R = us.ppl.r, c = cacheOf(us); let n = 0;
  for (const id of Object.keys(R)) if ((R[id].seen ?? us.d0) < w.day - STUB_YEARS * 365.25 && !c.office.has(id) && !pendFor(us, id)) { delete R[id]; n++; } if (n) STUBS.delete(R);
});
/** Ennyi nappal a választás napja után vehető fel az eredménye (a második fordulók, a hitelesítés és az újraszámlálás ideje a pack szabályai szerint ezen belül van). */
const RESULT_DAYS = 90;
/** Az előválasztás legfeljebb ennyivel előzi meg az általános választást (a naptári évben a legkorábbi előválasztás márciusi). */
const PRIMARY_DAYS = 330;
/** Tartottak-e a tisztségre rendes vagy időközi választást az elmúlt `RESULT_DAYS` napban, illetve (előválasztásnál) következik-e `ahead` napon belül. */
function electedAround(w: World, of: OfficeKey, day: number, ahead = 0): boolean {
  const us = usOf(w), r = parseOffice(of), e = nextRegular(w, of, day - RESULT_DAYS - 1); if (e > 0 && e <= day + ahead) return true;
  const sp = r.k === 'H' || r.k === 'S' || r.k === 'D' ? (slot(us, r) as UsSeat | undefined)?.sp : undefined;
  return sp !== undefined && sp >= day - RESULT_DAYS && sp <= day + ahead;
}
/** Valós személy állomásának ideje: eredmény csak a tisztség tényleges választásához, távozás csak ciklushatáron, és egy ciklushoz egyetlen záró állomás tartozhat. */
function guardRealStation(w: World, pid: Pid, code: string, of: OfficeKey, day: number): void {
  if (code === 'S') failReal(`az utódlás állomását a hivatalba lépés írja (${of})`);
  if (code === 'P' ? !electedAround(w, of, day, PRIMARY_DAYS) : code === 'T' || code === 'X' ? !atBoundary(w, of, day) : !electedAround(w, of, day)) failReal(`ezen a napon nincs a tisztséghez választás vagy ciklushatár (${code}, ${of})`);
  if (code === 'T' || code === 'X') { if (usOf(w).nx.some((e) => e.h === pid && e.of === of)) failReal(`megválasztott személy megbízatása nem járhat le (${code}, ${of})`); }
  const s = lastAt(usOf(w), pid, of); if (s && s[0] > day - RECENT && 'RDPTX'.includes(s[1]) && !laterCycle(w, of, s, code, day)) failReal(`a ciklusnak már van záró állomása (${s[1]}, ${code}, ${of})`);
}
/**
 * Újabb választás ciklusához tartozik-e a `day` napi állomás, mint az előző (`s`). Rövid megbízatásnál (pl. egyéves kormányzói ciklus) vagy év eleji előválasztásnál két egymást követő ciklus állomásai `RECENT` napon
 * belül is lehetnek, ezért nem az eltelt napok, hanem a közöttük tartott választás dönt: az előválasztási vereség a rá következő választáshoz, minden más állomás a napjáig tartott utolsóhoz tartozik.
 */
function laterCycle(w: World, of: OfficeKey, s: UsStation, code: string, day: number): boolean {
  const from = s[1] === 'P' ? nextRegular(w, of, s[0] - 1) : s[0], e = code === 'P' ? nextRegular(w, of, day - 1) : nextRegular(w, of, from);
  return e > from && (code === 'P' || e <= day);
}
/** Pályaállomás felvétele (types.ts: UsStation). Valós személynél csak a megengedett jelek (E, R, D, P, T, X, S) – más jel hibát dob. Az `R` összeolvad az előzővel; `E`/`R` a győzelmek, `D`/`P` a vereségek számát növeli. */
export function station(w: World, pid: Pid, code: string, of0: OfficeKey, extra?: string | number, day?: number): void {
  const us = usOf(w), of = canon(of0);
  if (code.length !== 1 || !ALL_CODES.includes(code)) fail('ismeretlen pályaállomás: ' + code);
  if (isReal(pid)) {
    if (!REAL_CODES.includes(code)) failReal(`nem megengedett pályaállomás (${code}, ${of})`);
    const cur = officeOf(us, pid), last = us.ppl.r[pid]?.car.at(-1);
    // eredmény és távozás csak a betöltött (vagy éppen most elhagyott) tisztséghez tartozhat
    if (!holds(us, pid, of) && !sameHouse(us, cur, of) && !(cur === '' && last && last[2] === of)) failReal(`pályaállomás csak a betöltött tisztségéhez kerülhet (${code}, ${of})`);
    guardRealStation(w, pid, code, of, day ?? w.day);
  } else if (isFict(pid) && !us.ppl.a[pid]) fail('ismeretlen kitalált személy: ' + pid);
  pushStation(w, pid, code, of, extra, day);
}
/** A személy pályaállomásai (valósnál: a dokumentált pálya az adatcsomagból nem része – csak a szimuláltak). */
export function stations(us: UsState, pid: Pid): UsStation[] { return (isReal(pid) ? us.ppl.r[pid]?.car : us.ppl.a[pid]?.car) ?? []; }
/** Az utolsó, az adott tisztségre szóló állomás. */
const lastAt = (us: UsState, pid: Pid, of: OfficeKey): UsStation | undefined => { const c = stations(us, pid); for (let i = c.length - 1; i >= 0; i--) if (c[i][2] === of) return c[i]; return undefined; };
/** A választáskor a hívó által felvett állomás és a hivatalba lépés közötti legnagyobb időköz (napokban): ezen belül a hivatalba lépés nem ír újabb állomást. */
const RECENT = 450;
const recently = (w: World, pid: Pid, of: OfficeKey, codes: string): boolean => { const s = lastAt(usOf(w), pid, of); return !!s && codes.includes(s[1]) && s[0] > w.day - RECENT; };

// ---------------------------------------------------------------- írás
function link(us: UsState, c: Cache, pid: Pid, of: OfficeKey, since: number, until?: number): void {
  if (!named(pid)) return; addOffice(c, pid, of);
  const p = us.ppl.a[pid]; if (p) { p.of = of; p.since = since; if (until !== undefined) p.until = until; else delete p.until; }
}
function unlink(us: UsState, c: Cache, pid: Pid, of: OfficeKey): void {
  if (!named(pid)) return; const a = c.office.get(pid); if (a) { const b = a.filter((x) => x !== of); if (b.length) c.office.set(pid, b); else c.office.delete(pid); }
  const p = us.ppl.a[pid]; if (p && p.of === of) { delete p.of; delete p.since; delete p.until; }
}
/** A tisztség kiürítése a tárolóban (napló, állomás és értesítés nélkül). */
function clear(us: UsState, of: OfficeKey, day: number): void {
  const c = cacheOf(us), r = parseOffice(of), h = holder(us, of); if (!h) return;
  unlink(us, c, h.h, of);
  if (r.k === 'C') { const i = us.fed.cab.findIndex((x) => x.k === r.code); us.fed.cab[i] = { k: r.code!, h: VACANT, since: day, stt: 'vac' }; }
  else if (r.k === 'J') { const j = us.fed.sc.j[r.i]; j.h = VACANT; j.since = day; delete j.doc; }
  else if (isPacked(r)) {
    writeCell(us, r, of, { ch: EMPTY, y: 0, o: NODATA });
    if ((r.k === 'SU' || r.k === 'SL') && h.h) { const ch = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L')!; for (const k of keys(ch.lead ?? {})) if (ch.lead![k] === h.h) delete ch.lead![k]; }
  } else {
    const s = slot(us, r) as UsSeat & UsSenSeat & UsOffice; s.h = VACANT; s.since = day; delete s.doc; delete s.until; delete s.act; delete s.by; delete s.n; delete s.app;
    if (r.k === 'H' || r.k === 'S' || r.k === 'D') { s.vac = day; if (s.sp !== undefined && s.sp <= day) delete s.sp; }
  }
  done(us, c, r); after(us, r);
}
/** A változásból következő számolt mezők: a kamara összetétele, az egységes kormányzás jele, a főváros vezetőjének tükre. */
function after(us: UsState, r: Ref): void {
  if (r.k === 'SU' || r.k === 'SL' || r.k === 'G') recalc(us, r.st);
  if (r.k === 'G' && USPS[r.st] === 'DC') mirrorDC(us);
}
function mirrorDC(us: UsState): void { const c = us.loc.city[dcPlace()], g = us.st[stOf('DC')]?.off.G; if (c && g) c.m = { ...g }; }
/** A nagyvárosok sora: hiányában semleges alapértékkel jön létre (a betöltő és a tanács „nincs dokumentált adat”); a többi mezőt a tulajdonos modulok töltik ki. */
function ensureCities(us: UsState): void {
  const C = us.loc.city; if (C.length) return;
  for (let i = 0; i < nCity(); i++) { const c: UsCity = { m: { h: UNKNOWN, p: UNKNOWN, since: 0 }, cs: { p: '', y: '', o: '' }, fin: FIN0, pg: 0, up: 0 }; if (i === dcPlace()) c.al = 'G:DC'; C.push(c); }
  mirrorDC(us);
}
/** Üres hely létrehozása, ha a tisztség még nincs az állapotban (kezdőállapot, bővülő bíróság, új tagállami tisztség). */
function ensureSlot(w: World, of: OfficeKey, r: Ref): void {
  const us = usOf(w), start = w.day === us.d0, c = cacheOf(us), day = w.day;
  if (r.k === 'M') ensureCities(us);
  if (exists(us, of)) return;
  if (isPacked(r)) { const x = cell(us, r, of); if (!x || !start) fail('nem létező tisztség: ' + of); return; }
  const must = (ok: boolean): void => { if (!ok) fail('nem létező tisztség: ' + of); };
  if (r.k === 'J') { must(r.i === us.fed.sc.j.length); const j: UsJustice = { h: VACANT, by: '', since: day }; if (r.i === 0) j.cj = 1; us.fed.sc.j.push(j); }
  else if (r.k === 'C') { must(start && !!r.code); us.fed.cab.push({ k: r.code!, h: VACANT, since: day, stt: 'vac' }); }
  else if (r.k === 'G' || r.k === 'LG' || r.k === 'AG' || r.k === 'SS') { must(r.st >= 0 && (start || officeKind(w, of) !== 'none')); us.st[r.st].off[r.k] = { h: VACANT, p: '', since: day }; }
  else if (r.k === 'H') { must(start && r.st >= 0 && r.i >= 1); const s: UsSeat = { h: VACANT, p: '', since: day, st: r.st, d: r.i, vac: day }, H = us.fed.hou; let i = H.length; while (i > 0 && (H[i - 1].st > r.st || (H[i - 1].st === r.st && H[i - 1].d > r.i))) i--; H.splice(i, 0, s); if (i === H.length - 1) c.hou.set(r.st * 100 + r.i, i); else indexSeats(us, c); }
  else if (r.k === 'S') { must(start && r.st >= 0 && r.i >= 1 && r.i <= 3); c.sen.set(r.st * 10 + r.i, us.fed.sen.length); us.fed.sen.push({ h: VACANT, p: '', since: day, st: r.st, cl: r.i as 1 | 2 | 3, vac: day }); }
  else if (r.k === 'D') { must(start && r.st >= 0); us.fed.del.push({ h: VACANT, p: '', since: day, st: r.st, d: 1, vac: day }); }
  else must(false);
  done(us, c, r);
}
/** A betöltő beírása a tárolóba (a hely üres vagy ugyanazé a személyé). */
function fill(w: World, of: OfficeKey, r: Ref, pid: Pid, party: PartyId | '', o: SeatOpts): void {
  const us = usOf(w), c = cacheOf(us), since = o.since ?? w.day, doc = o.src === 'doc', real = isReal(pid);
  if (r.k === 'C') { const i = us.fed.cab.findIndex((x) => x.k === r.code), s: UsCabSeat = { k: r.code!, h: pid, since, stt: !pid ? 'vac' : o.act || (doc && us.fed.cab[i].stt === 'act') ? 'act' : 'conf' }; if (doc) s.doc = 1; us.fed.cab[i] = s; }
  else if (r.k === 'J') { const s: UsJustice = { h: pid, by: doc && (!party || party === UNKNOWN) ? us.fed.sc.j[r.i].by : party, since }; if (r.i === 0) s.cj = 1; if (doc) s.doc = 1; us.fed.sc.j[r.i] = s; }
  else if (isPacked(r)) {
    const y = !pid || pid === UNKNOWN ? 0 : isLatent(pid) ? Number(pid.slice(pid.lastIndexOf('@') + 1)) : since > 0 ? yearOf(since) : 0;
    const cu = isFict(pid) ? o.cu ?? us.ppl.a[pid].cu : isLatent(pid) ? o.cu : undefined;
    writeCell(us, r, of, { ch: pid ? partyCh(us, party) : EMPTY, y, o: o.origin ?? NODATA, cu, h: named(pid) ? pid : undefined, r: real ? '1' : pid === UNKNOWN ? NODATA : '0' });
  } else if (r.k === 'H' || r.k === 'S' || r.k === 'D') {
    const s = slot(us, r) as UsSeat & UsSenSeat; s.h = pid; s.p = party; s.since = since;
    // a dokumentált kezdőállapotban a hívó által a helyre írt mezők (ciklusszám, kinevezés, különbség) megmaradnak
    delete s.vac; if (!doc) { delete s.n; delete s.doc; delete s.app; }
    if (o.m !== undefined) s.m = r4(o.m); else if (!doc && o.by !== 'el') delete s.m;
    if (!doc && o.by === 'el') delete s.sp;
    if (r.k === 'S' && o.by === 'app') s.app = 1;
    if (doc) { if (o.n) s.n = o.n; } else if (o.by === 'el') s.n = 1;
    if (doc) s.doc = 1; if (!pid) s.vac = since;
  } else {
    const s: UsOffice = { h: pid, p: party, since }; if (o.until !== undefined) s.until = o.until; if (o.act) s.act = 1; if (o.by && pid && pid !== UNKNOWN) s.by = o.by; if (doc) s.doc = 1;
    if (r.k === 'P') us.fed.pres = s; else if (r.k === 'VP') us.fed.vp = s; else if (r.k === 'M') us.loc.city[r.i].m = s; else us.st[r.st].off[r.k] = s;
  }
  link(us, c, pid, of, since, o.until); done(us, c, r); after(us, r);
}

// ---------------------------------------------------------------- naplózás
/** A tisztség területi egysége a naplóban (tagállam kódja vagy helyi egység kulcsa; szövetségi végrehajtó és bírói tisztségnél nincs). */
const unitOf = (r: Ref): string | undefined => (r.st >= 0 ? USPS[r.st] : r.k === 'CE' || r.k === 'SH' || r.k === 'DA' || r.k === 'CB' ? 'cty:' + r.i : r.k === 'M' || r.k === 'CC' ? 'pl:' + r.i : undefined);
const KIND_AT: Record<string, LogKind> = { TR: 'st.off', AU: 'st.off', SP: 'st.off', LG: 'st.off', AG: 'st.off', SS: 'st.off', G: 'st.gov', SU: 'st.leg', SL: 'st.leg', CE: 'lo.county', CB: 'lo.county', SH: 'lo.sheriff', DA: 'lo.da', M: 'lo.mayor', CC: 'lo.council', SB: 'lo.school', C: 'cab', J: 'court.seat', P: 'inaug', VP: 'inaug' };
type LogSrc = 'pend' | 'sim' | 'user';
const partyList = (us: UsState, p: PartyId | ''): PartyId[] => (us.par.some((x) => x.id === p) ? [p] : []);
function logSeat(w: World, of: OfficeKey, r: Ref, pid: Pid, party: PartyId | '', o: SeatOpts, src: LogSrc): void {
  const us = usOf(w), u = unitOf(r), p = partyList(us, r.k === 'C' || r.k === 'J' ? '' : party);
  if (named(pid)) {
    const why = o.why?.length ? o.why : src === 'pend' ? [WHY.pend] : o.by === 'succ' ? [WHY.succ] : o.by === 'app' ? [o.act ? WHY.act : WHY.app] : [o.m !== undefined ? `a választási különbség ${pct(o.m)}` : WHY.el];
    const e = personEvent(w, o.by === 'succ' ? 'succ' : src === 'pend' ? 'pend' : 'seat', pid, of, { why, u, p, k: o.by === 'succ' ? 'succ' : src === 'pend' ? 'doc' : r.k === 'P' || r.k === 'VP' || r.k === 'C' || r.k === 'J' ? KIND_AT[r.k] : 'person', d: o.since ?? w.day });
    if (e) e.src = src;
  } else if (pid === UNKNOWN) usLog(w, { k: 'doc', lv: r.st >= 0 ? (r.k === 'H' || r.k === 'S' || r.k === 'D' ? 'F' : 'S') : 'L', u, o: [of], p, src: 'sim', t: '{o0}: új ciklus kezdődött; a betöltő neve nincs az adatcsomagban.', why: o.why?.length ? o.why : [WHY.unk] });
  else usLog(w, { k: KIND_AT[r.k], lv: r.st >= 0 ? 'S' : 'L', u, o: [of], p, src, t: '{o0}: új tisztségviselő lépett hivatalba.', why: o.why?.length ? o.why : [o.by === 'app' ? WHY.app : WHY.el] });
}
/**
 * A távozás oka: `term` a megbízatás lejárt (nem indult vagy nem választották újra), `limit` cikluskorlát, `lost` vereség az általános választáson, `primlost` vereség az előválasztáson,
 * `exit` semleges távozás („távozott hivatalából”), `moved` másik tisztségbe lépett; csak kitalált személynél: `dead` elhunyt, `resign` lemondott, `removed` elmozdították, `recalled` visszahívták.
 */
export type LeaveWhy = 'term' | 'limit' | 'lost' | 'primlost' | 'exit' | 'moved' | 'dead' | 'resign' | 'removed' | 'recalled';
/** A távozás bejegyzése: rögzített sablon, illetve (csak kitalált személynél) szabad szöveg és pályaállomás. */
const LEAVE: Record<LeaveWhy, { ev?: 'term' | 'limit' | 'exit'; st: string; t?: string; why: string }> = {
  term: { ev: 'term', st: 'T', why: WHY.term },
  limit: { ev: 'limit', st: 'T', why: WHY.limit },
  lost: { ev: 'term', st: 'D', why: WHY.lost },
  primlost: { ev: 'term', st: 'P', why: WHY.primlost },
  exit: { ev: 'exit', st: 'X', why: WHY.term },
  moved: { ev: 'exit', st: '', why: WHY.moved },
  dead: { st: 'Z', t: '{p0} elhunyt; a tisztség megüresedett: {o0}.', why: 'a tisztségviselő hivatali ideje alatt elhunyt' },
  resign: { st: 'Q', t: '{p0} lemondott: {o0}.', why: 'a tisztségviselő a ciklus vége előtt lemondott' },
  removed: { st: 'V', t: '{p0} tisztségéből elmozdították: {o0}.', why: 'az elmozdításról az arra jogosult testület döntött' },
  recalled: { st: 'V', t: '{p0} tisztségéből visszahívták: {o0}.', why: 'a visszahívásról a választók döntöttek' },
};
/** Az éppen most kiürített hely (csak a távozás bejegyzésének idejére; nem része az állapotnak). */
let gone: { pid: Pid; of: OfficeKey } | null = null;
setRealOffice((w, ev, pid, of0) => {
  const us = usOf(w), of = canon(of0), now = holds(us, pid, of) || sameHouse(us, officeOf(us, pid), of);
  if (ev === 'term' || ev === 'limit' || ev === 'exit') { const s = lastAt(us, pid, of); return now || (gone?.pid === pid && gone.of === of) || (s && s[0] > w.day - RECENT && 'DPTX'.includes(s[1])) ? null : 'nem ezt a tisztséget tölti vagy töltötte be'; }
  if (ev === 'seat' || ev === 'pend' || ev === 'succ') return holds(us, pid, of) ? null : 'nem ezt a tisztséget tölti be';
  if (of === 'P' || of === 'VP') return 'az elnöki választás szereplői kitaláltak';
  if (officeKind(w, of) !== 'el') return 'a tisztség nem választott';
  if (now || (ev === 'won' && us.nx.some((e) => e.of === of && e.h === pid))) return null;
  const s = lastAt(us, pid, of); return (ev === 'lost' || ev === 'primlost') && s && s[0] > w.day - RECENT ? null : 'csak a betöltött tisztségéért indulhat';
});
/** Távozás: állomás, a hely kiürítése, bejegyzés (a jogosultságot a hívó ellenőrizte). */
function leave(w: World, of: OfficeKey, h: Holder, why: LeaveWhy, src: LogSrc, o: { why?: string[]; quiet?: 1; day?: number }): void {
  const us = usOf(w), r = parseOffice(of), L = LEAVE[why], day = o.day ?? w.day;
  if (named(h.h)) {
    // a vereség állomását a választás napján a hívó veszi fel; itt csak akkor kerül be, ha hiányzik
    const mass = isReal(h.h) && isPacked(r) && !us.ppl.r[h.h];
    if (L.st && !mass && !recently(w, h.h, of, L.st === 'T' ? 'DPTX' : L.st)) pushStation(w, h.h, L.st, of, undefined, day);
  }
  clear(us, of, day);
  if (o.quiet || !h.h || h.h === UNKNOWN) return;
  const given = o.why?.length ? o.why : [src === 'pend' ? WHY.pend : L.why], u = unitOf(r), p = partyList(us, r.k === 'C' || r.k === 'J' ? '' : h.p);
  if (isReal(h.h)) gone = { pid: h.h, of };
  if (named(h.h) && L.ev) { const e = personEvent(w, L.ev, h.h, of, { why: given, u, p, d: day }); if (e) e.src = src; }
  else usLog(w, { k: why === 'recalled' && r.st >= 0 ? 'st.recall' : KIND_AT[r.k] ?? 'person', lv: /^(P|VP|C|J|H|D|S)$/.test(r.k) ? 'F' : r.st >= 0 ? 'S' : 'L', u, o: [of], p, src, d: day, t: named(h.h) ? L.t! : '{o0}: a tisztség megüresedett.', why: given, ...(named(h.h) ? { a: [h.h] } : {}) });
}

// ---------------------------------------------------------------- hivatalba lépés
/** A már betöltött tisztség újabb ciklusa: csak a számlálók és a jelölések változnak. Visszaadja, változott-e a betöltés jellege (megbízottból végleges). */
function newTerm(w: World, of: OfficeKey, r: Ref, party: PartyId | '', o: SeatOpts): boolean {
  const us = usOf(w), c = cacheOf(us), h = holder(us, of)!, pid = h.h, pend = o.src === 'pend';
  if (isReal(pid) && !pend && r.k !== 'C' && r.k !== 'J' && party !== h.p) failReal(`a pártja nem változhat (${of})`);
  let changed = false, code = h.by === 'app' && o.by === 'el' ? 'E' : 'R';
  if (r.k === 'C') { const s = us.fed.cab.find((x) => x.k === r.code)!; if (s.stt === 'act' && !o.act) { s.stt = 'conf'; code = 'C'; changed = true; } if (!pend) delete s.doc; }
  else if (r.k === 'J') { if (!pend) delete us.fed.sc.j[r.i].doc; }
  else if (!isPacked(r)) {
    const s = slot(us, r) as UsSeat & UsSenSeat & UsOffice; s.p = party; if (!pend) delete s.doc;
    if (r.k === 'H' || r.k === 'S' || r.k === 'D') { if (s.app) { delete s.app; s.n = 1; } else if (s.n) s.n++; if (o.m !== undefined) s.m = r4(o.m); delete s.sp; }
    else { if (s.act && !o.act) { delete s.act; changed = true; } if (o.by) s.by = o.by; if (o.until !== undefined) s.until = o.until; else delete s.until; link(us, c, pid, of, s.since, o.until); }
  }
  // az újraválasztás állomását a választáskor a hívó veszi fel; ha elmaradt, itt pótlódik (a kezdőnap előtti választás dokumentált tény, nem szimulált állomás)
  if (!pend && o.src !== 'doc' && (o.by === 'el' || (code === 'C' && isFict(pid))) && !recently(w, pid, of, 'ERC')) pushStation(w, pid, code, of, code === 'E' && o.m !== undefined ? Math.round(o.m * 1000) : undefined);
  done(us, c, r); after(us, r); return changed;
}
/** A személy beültetése a már üres helyre: tároló, állomás, bejegyzés. */
function install(w: World, of: OfficeKey, r: Ref, pid: Pid, party: PartyId | '', o: SeatOpts): void {
  const src = o.src ?? 'sim'; fill(w, of, r, pid, party, o);
  if (src === 'doc' || !pid) return;
  const real = isReal(pid), code = o.by === 'el' ? 'E' : o.by === 'succ' ? 'S' : (r.k === 'C' || r.k === 'J') && !o.act ? 'C' : 'A';
  // valós személy kinevezéséhez nincs megengedett állomásjel: ott a tisztség `by` / `app` jelölése őrzi az utat; a tagállami kamarák valós tagjait az `r` oszlop jelöli
  if (named(pid) && (!real || REAL_CODES.includes(code)) && !(real && (r.k === 'SU' || r.k === 'SL')) && !recently(w, pid, of, code)) pushStation(w, pid, code, of, code === 'E' && o.m !== undefined ? Math.round(o.m * 1000) : undefined, o.since ?? w.day);
  if (!o.quiet) logSeat(w, of, r, pid, party, o, src);
}
/** Ültethető-e a kitalált vagy lappangó személy a tisztségbe. */
function guardPerson(us: UsState, of: OfficeKey, r: Ref, pid: Pid): void {
  if (isFict(pid)) { const p = us.ppl.a[pid]; if (!p) fail('ismeretlen kitalált személy: ' + pid); if (p.dead !== undefined) fail('elhunyt személy nem léphet hivatalba: ' + pid); return; }
  if (isLatent(pid)) { if (!isPacked(r)) fail(`névvel követett tisztségbe csak tárolt személy kerülhet (${of}; people.ts: promote)`); if (!new RegExp(`^\\d{4}$`).test(pid.slice(of.length + 2)) || pid.slice(1, of.length + 2) !== of + '@') fail(`a lappangó kulcs nem ehhez a helyhez tartozik (${pid}, ${of})`); return; }
  if (pid !== VACANT && pid !== UNKNOWN && !isReal(pid)) fail('hibás személyazonosító: ' + pid);
}
/** A személy minden más tisztségének kiürítése (másik tisztségbe lép); a megürült tisztségek kulcsai. */
function leaveAll(us: UsState, pid: Pid, of: OfficeKey, day: number): OfficeKey[] { const a = (cacheOf(us).office.get(pid) ?? []).filter((x) => x !== of); for (const x of a) clear(us, x, day); return a; }
/**
 * Hivatalba lépés. `pid`: valós, tárolt kitalált vagy (tömörített helynél) lappangó személy; UNKNOWN is megengedett a dokumentált kezdőállapotban.
 * Ha a személy másik követett tisztséget tölt be, az megürül (ok: `moved`). Valós személy csak a zárt eseménylista szerint ültethető: dokumentált kezdőállapot (`doc`),
 * a kezdőnap előtt eldőlt változás (`pend`), a már betöltött tisztségének újabb ciklusa, vagy hivatali sorrend szerinti utódlás (`by: 'succ'`) – minden más hívás hibát dob.
 * Naplóz (log.ts: personEvent), pályaállomást ír, növeli az `us.sv` számlálót, és `seated` értesítést küld a tisztségkulccsal.
 */
export function seat(w: World, of0: OfficeKey, pid: Pid, party: PartyId | '', o: SeatOpts): void {
  const us = usOf(w), of = canon(of0), r = parseOffice(of), src = o.src ?? 'sim', start = w.day === us.d0, cur = officeOf(us, pid);
  checkParty(us, party); guardPerson(us, of, r, pid);
  if ((src === 'doc' || (src === 'pend' && pid !== UNKNOWN)) && !start) fail(`a kezdőnap után dokumentált változás csak a függő tételek közül léphet hatályba (${of}, ${src})`);
  if (pid === VACANT && src !== 'doc') fail('betöltetlen hely csak a dokumentált kezdőállapotban vehető fel (megürítés: vacate)');
  if (!o.by && src !== 'doc') fail('hiányzik a betöltés útja: ' + of);
  if (pid === UNKNOWN && src !== 'doc' && src !== 'pend') fail('nem dokumentált betöltő csak a kezdőállapotban megengedett: ' + of);
  if (isReal(pid) && src !== 'doc' && src !== 'pend') {
    if (src === 'user') failReal(`homokozóból és játékosi paranccsal nem ültethető (${of})`);
    if (o.by === 'app') failReal(`nem nevezhető ki (${of})`);
    if (o.by === 'succ') { if (nextInLine(w, of) !== pid) failReal(`utódlás csak a hivatali sorrend szerint lehetséges (${of})`); }
    else if (!holds(us, pid, of)) failReal(`csak a már betöltött tisztségének újabb ciklusára ültethető (${of})`);
    else if (r.k === 'P' || r.k === 'VP') failReal(`elnöki választáson nem szerepelhet (${of})`);
    guardRealParty(us, pid, r, of, party);
    if (o.by === 'el' && !atBoundary(w, of)) failReal(`újabb ciklusa csak ciklushatáron kezdődhet (${of})`);
  }
  ensureSlot(w, of, r);
  const prev = holder(us, of)!, note1: OfficeKey[] = [];
  if (pid && prev.h === pid) {
    if (src === 'doc' || (src === 'pend' && start)) fill(w, of, r, pid, party, o); else if (newTerm(w, of, r, party, o)) note1.push(of);
  } else {
    if (named(prev.h)) fail(`a tisztség betöltött, előbb meg kell üresednie (${of})`);
    if (cur && !(src === 'doc' && isReal(pid))) note1.push(...leaveAll(us, pid, of, w.day));
    install(w, of, r, pid, party, o); note1.push(of);
  }
  // a kezdőállapot építése közben nincs értesítés: a többi modul ekkor még nem áll készen
  if (src !== 'doc' && src !== 'pend') for (const k of note1) note(w, 'seated', k);
}
/** A tisztség megürítése. Valós személynél csak `term`, `limit`, `lost`, `primlost`, `exit`, `moved` (ez utóbbi csak függő dokumentált változásnál) megengedett. Naplóz, pályaállomást ír, `seated` értesítést küld. */
export function vacate(w: World, of0: OfficeKey, why: LeaveWhy, o: { why?: string[]; quiet?: 1; day?: number } = {}): void {
  const us = usOf(w), of = canon(of0), h = holder(us, of); if (!h) return fail('nem létező tisztség: ' + of);
  // a dokumentált átlépés miatti megüresedést ugyanaznap a hivatalba lépés is elvégezhette
  if (!h.h) { if (why === 'moved') return; fail('a tisztség már betöltetlen: ' + of); }
  const pend = isReal(h.h) && why === 'moved'; if (isReal(h.h)) guardRealLeave(w, of, h.h, why);
  leave(w, of, h, why, pend ? 'pend' : 'sim', o);
  if (!(pend && w.day === us.d0)) note(w, 'seated', of);
}
/**
 * Ugyanaz a betöltő más pártban: kitalált tisztségviselő pártváltása, pártegyesülés vagy -szakadás (people.ts, parties.ts hívja). Csak a hely pártját írja át; törli a `doc` jelölést,
 * újraszámolja a kamara és a tagállam mutatóit, és `seated` értesítést küld; állomást és bejegyzést nem készít. Valós személy helyén hibát dob.
 */
export function setSeatParty(w: World, of0: OfficeKey, party: PartyId | ''): void {
  const us = usOf(w), of = canon(of0), r = parseOffice(of), h = holder(us, of); if (!h || !h.h) return fail('nincs betöltője: ' + of);
  if (isReal(h.h)) failReal(`a pártja nem változhat (${of})`); checkParty(us, party);
  const c = cacheOf(us);
  if (r.k === 'C' || r.k === 'J') return;
  if (isPacked(r)) { const x = cell(us, r, of)!, ch = r.k === 'SU' || r.k === 'SL' ? chamber(us, r.st, r.k === 'SU' ? 'U' : 'L')! : undefined; writeCell(us, r, of, { ch: partyCh(us, party), y: x.y, o: x.o, h: x.h, r: x.r, cu: isFict(h.h) ? us.ppl.a[h.h].cu : ch?.c[r.i] }); }
  else { const s = slot(us, r)!; s.p = party; delete s.doc; }
  done(us, c, r); after(us, r); note(w, 'seated', of);
}
/** A `setSeatParty` korábbi neve. */
export const switchParty = setSeatParty;

// ---------------------------------------------------------------- megválasztottak
const nxOrder = (a: UsElect, b: UsElect): number => a.d - b.d || (a.of < b.of ? -1 : a.of > b.of ? 1 : 0);
/** Ismert-e a váró tétel tisztsége: létezik, vagy az elfogadott, még nem hatályos beosztás új képviselőházi helye. */
function knownOf(us: UsState, of: OfficeKey, d: number): boolean {
  if (isBody(of)) return of === 'B:cong' || (of.startsWith('B:leg:') && stOf(of.slice(6)) >= 0);
  if (exists(us, of)) return true; const r = parseOffice(of), g = us.geo.nx;
  return r.k === 'H' && !!g && g.from <= d && r.i >= 1 && r.i <= (g.cd.n[r.st] ?? 0);
}
/** Megválasztott vagy kinevezett, de még hivatalba nem lépett személy felvétele (`us.nx`, nap szerint rendezve), és a `term` naptári tétel ütemezése a hivatalba lépés napjára. */
export function elect(w: World, e: UsElect): void {
  const us = usOf(w), body = isBody(e.of), of = body ? e.of : canon(e.of), start = w.day === us.d0;
  if (e.src === 'pend' && !start) fail(`a kezdőnap előtt eldőlt változás csak a kezdőnapon vehető fel (${of})`);
  if (e.d < w.day) fail(`a hivatalba lépés napja elmúlt (${of})`);
  if (!knownOf(us, of, e.d)) fail('nem létező tisztség: ' + of);
  if (!body) {
    const r = parseOffice(of); checkParty(us, e.p); guardPerson(us, of, r, e.h);
    if ((e.h === VACANT || e.h === UNKNOWN) && e.src !== 'pend') fail('megnevezett személy nélkül csak dokumentált függő változás vehető fel: ' + of);
    if (isReal(e.h) && e.src !== 'pend') {
      const cur = officeOf(us, e.h);
      if (e.by === 'app') failReal(`nem nevezhető ki (${of})`);
      if (e.by === 'succ') { if (nextInLine(w, of) !== e.h) failReal(`utódlás csak a hivatali sorrend szerint lehetséges (${of})`); }
      else if (r.k === 'P' || r.k === 'VP') failReal(`elnöki választáson nem szerepelhet (${of})`);
      else if (!holds(us, e.h, of) && !sameHouse(us, cur, of)) failReal(`csak a már betöltött tisztségéért indulhat (${of})`);
      guardRealParty(us, e.h, r, of, e.p);
      if (e.by === 'el' && !start && !atBoundary(w, holds(us, e.h, of) ? of : cur, e.d)) failReal(`újabb ciklusa csak ciklushatáron kezdődhet (${of})`);
    }
  }
  // valós betöltő helyét más csak a megbízatás ciklushatárán veheti át (a függő dokumentált változás napja tény); az ügyvezető elnöké a megválasztott elnök hivatalba lépéséig tart
  if (!body && e.src !== 'pend' && !start) { const h = holder(us, of); if (h && isReal(h.h) && h.h !== e.h && !(h.act && of === 'P') && !atBoundary(w, of, e.d) && !us.nx.some((y) => y.of === of && y.d <= e.d && y.src === 'pend')) failReal(`a megbízatása csak ciklushatáron érhet véget (${of})`); }
  const x: UsElect = { d: e.d, of, h: body ? '' : e.h, p: body ? '' : e.p, by: e.by, src: e.src }; if (e.m !== undefined) x.m = r4(e.m); if (e.key !== undefined) x.key = e.key;
  // ugyanarra a napra és tisztségre szóló korábbi tétel helyére lép
  let lo = 0, hi = us.nx.length; while (lo < hi) { const m = (lo + hi) >> 1; if (nxOrder(us.nx[m], x) < 0) lo = m + 1; else hi = m; }
  us.nx.splice(lo, lo < us.nx.length && us.nx[lo].d === x.d && us.nx[lo].of === of ? 1 : 0, x); done(us, cacheOf(us), null);
  schedule(w, x.d, 'term');
}
/** A tisztségre váró megválasztott (ha van). */
export function electOf(us: UsState, of0: OfficeKey): UsElect | undefined { const of = isBody(of0) ? of0 : canon(of0); for (const e of us.nx) if (e.of === of) return e; return undefined; }

/** A távozás oka, ha a helyre más lép: a legutóbbi állomás (vereség, semleges távozás), különben a cikluskorlát vagy a megbízatás vége. Valós személynél a cikluskorlát külön állítás lenne, ezért ott `term`. */
function leaveWhy(w: World, of: OfficeKey, h: Holder): LeaveWhy {
  const us = usOf(w); if (!named(h.h)) return 'term';
  const s = lastAt(us, h.h, of); if (s && s[0] > w.day - RECENT) { if (s[1] === 'D') return 'lost'; if (s[1] === 'P') return 'primlost'; if (s[1] === 'X') return 'exit'; }
  if (isReal(h.h)) return 'term';
  const lim = termLimit(w, of); return lim > 0 && termsServed(w, of) >= lim ? 'limit' : 'term';
}
on('due:term', 'seats', (w, key) => {
  if (key !== '') return; const us = usOf(w), rows: UsElect[] = []; while (us.nx.length && us.nx[0].d <= w.day) rows.push(us.nx.shift()!);
  if (!rows.length) return;
  done(us, cacheOf(us), null);
  const cong = rows.some((e) => e.of === 'B:cong'), legs = rows.filter((e) => e.of.startsWith('B:leg:')).map((e) => stOf(e.of.slice(6))), changed: OfficeKey[] = [];
  for (const st of legs) swapChambers(w, st);
  const seats = rows.filter((e) => !isBody(e.of) && exists(us, e.of)), goes = new Map<Pid, OfficeKey>(), at = (e: UsElect): number => Math.max(e.d, us.d0);
  for (const e of seats) { if (isFict(e.h) && (!us.ppl.a[e.h] || us.ppl.a[e.h].dead !== undefined)) e.h = VACANT; if (named(e.h)) goes.set(e.h, e.of); }
  let nw = 0, flip = 0; const flipFrom: Record<string, PartyId | ''> = {};
  const aggr = (r: Ref): boolean => cong && r.k === 'H';
  // 1. kör: a helyek kiürítése (aki ma maga is máshová lép, arról nem készül távozási bejegyzés)
  for (const e of seats) {
    const r = parseOffice(e.of), h = holder(us, e.of)!; flipFrom[e.of] = h.p;
    if (h.h && h.h !== e.h) {
      const to = goes.get(h.h);
      // nem dokumentált eredmény: a korábbi betöltőről semmit nem állítunk (sem állomás, sem bejegyzés)
      if ((to !== undefined && to !== e.of) || e.h === UNKNOWN) clear(us, e.of, at(e));
      else leave(w, e.of, h, e.src === 'pend' && !e.h && pendFor(us, h.h) ? 'moved' : leaveWhy(w, e.of, h), e.src, { day: at(e), ...(aggr(r) ? { quiet: 1 as const } : {}) });
      changed.push(e.of);
    }
    if (named(e.h)) changed.push(...leaveAll(us, e.h, e.of, at(e)));
  }
  // 2. kör: hivatalba lépések (a nem dokumentált nevű betöltőkről egységenként egy bejegyzés készül)
  const unk: Record<string, OfficeKey[]> = {};
  for (const e of seats) {
    const r = parseOffice(e.of); if (!e.h) continue;
    const o: SeatOpts = { by: e.by, src: e.src, since: at(e) }; if (e.m !== undefined) o.m = e.m;
    if (e.h !== UNKNOWN && holder(us, e.of)!.h === e.h) { if (newTerm(w, e.of, r, e.p, o)) changed.push(e.of); continue; }
    if (e.h === UNKNOWN) { o.quiet = 1; if (!cong || !'HSD'.includes(r.k)) (unk[unitOf(r) ?? ''] ??= []).push(e.of); }
    if (aggr(r)) { o.quiet = 1; nw++; if (flipFrom[e.of] !== e.p) flip++; }
    install(w, e.of, r, e.h, e.p, o); changed.push(e.of);
  }
  for (const u of keys(unk)) usLog(w, { k: 'st.off', lv: stOf(u) >= 0 ? 'S' : 'L', ...(u ? { u } : {}), o: unk[u], src: 'sim', t: `${unk[u].map((_, i) => `{o${i}}`).join(', ')}: új ciklus kezdődött; a betöltő neve nincs az adatcsomagban.`, why: [WHY.unk] });
  if (nw) {
    const pend = rows.some((e) => e.of === 'B:cong' && e.src === 'pend');
    usLog(w, { k: pend ? 'doc' : 'cong.org', lv: 'F', src: pend ? 'pend' : 'sim', t: `Az új Kongresszus megalakulásával ${nw} képviselőházi helyen lépett hivatalba új tag${pend ? ' (a kezdőnap előtt eldőlt változás)' : ''}.`, why: [pend ? WHY.pend : 'a képviselőházi választás eredménye alapján', `az előzőtől eltérő párt tagja lépett be ${flip} helyen`] });
  }
  const own = (of: OfficeKey): boolean => { const r = parseOffice(of); return (cong && (r.k === 'H' || r.k === 'S' || r.k === 'D')) || ((r.k === 'SU' || r.k === 'SL') && legs.includes(r.st)); };
  for (const of of new Set(changed)) if (!own(of)) note(w, 'seated', of);
  if (cong) note(w, 'seated', 'B:cong');
  for (const st of new Set(legs)) note(w, 'seated', 'B:leg:' + USPS[st]);
});

// ---------------------------------------------------------------- tagállami kamarák
const legal = (us: UsState, o: { absent?: boolean; bloc?: boolean }): string => { let s = IND + NONPART + EMPTY + NODATA; for (const p of us.par) s += p.ch; if (o.absent) s += ABSENT; if (o.bloc) s += 'AB'; return s; };
/** A megengedett pártjelek a jel kódja szerint (munkatömb: a `checkCols` hívásonként újraírja). */
const LEGAL = new Uint8Array(128);
const ORIGINS = new Set('-cbsmeluwh?'), Y_OK = /^[A-Za-z0-9_-]*$/, O_OK = /^[-cbsmeluwh?]*$/;
/** Egy oszlophármas ellenőrzése: hossz és jelkészlet. */
function checkCols(us: UsState, what: string, x: { p: string; y: string; o?: string }, n: number, o: { absent?: boolean; bloc?: boolean } = {}): void {
  if (x.p.length !== n || x.y.length !== 2 * n || (x.o !== undefined && x.o.length !== n)) fail(`${what}: hibás oszlophossz (${x.p.length}, ${x.y.length}, ${x.o?.length ?? '-'}; várt helyek: ${n})`);
  const L = legal(us, o); LEGAL.fill(0); for (let i = 0; i < L.length; i++) LEGAL[L.charCodeAt(i) & 127] = 1;
  for (let i = 0; i < x.p.length; i++) { const c = x.p.charCodeAt(i); if (c < 128 && LEGAL[c]) continue; const ch = x.p[i]; fail(`${what}: ismeretlen pártkód (${ch})`); }
  if (!Y_OK.test(x.y)) for (const ch of x.y) if (!A64.includes(ch)) fail(`${what}: hibás évjel (${ch})`);
  if (x.o && !O_OK.test(x.o)) for (const ch of x.o) if (!ORIGINS.has(ch)) fail(`${what}: ismeretlen eredetjel (${ch})`);
}
const chKey = (st: number, k: 'U' | 'L'): string => `${USPS[st]}/${k}`;
/** Az összetételből számolt mezők: helyek kódonként, irányító pártok (ha nincs rögzített koalíció), egységes kormányzás. */
function recalc(us: UsState, st: number): void {
  const u = us.st[st]; if (!u) return;
  for (const c of u.leg) {
    const by = countCh(c.p), m: Record<string, number> = {}; for (let q = 0; q < 128; q++) if (by[q]) m[String.fromCharCode(q)] = by[q]; // a jelek rendezett sorrendjében
    c.m = m;
    if (!us.x?.seats?.ctl?.[chKey(st, c.k)]) c.ctl = majority(us, c.p);
  }
  u.tri = trifecta(u);
}
/** A többséget adó párt: a betöltött helyek több mint fele (a nem dokumentált helyek is számítanak); csupa pártonkívüli kamarában `~`. */
function majority(us: UsState, col: string): string[] {
  const t = tally(us, col), n = t.n - t.vacant; if (n > 0 && t.np === n) return [NONPART];
  for (const id of keys(t.seats)) if (2 * t.seats[id] > n) return [id];
  return [];
}
function trifecta(u: UsStateUnit): PartyId | '' {
  const g = u.off.G; if (u.k !== 'state' || !g || !g.h || !g.p || g.p === UNKNOWN || g.p === NONPART || !u.leg.length) return '';
  return u.leg.every((c) => c.ctl.length === 1 && c.ctl[0] === g.p) ? g.p : '';
}
/** Megválasztott tagállami kamara összetétele: a megalakulás napjáig a `nx` mezőben vár; a `sess` naptári tételt ütemezi. `nx.d` ≤ mai nap esetén azonnal hatályos. */
export function electChamber(w: World, st: number, k: 'U' | 'L', nx: NonNullable<UsChamber['nx']>): void {
  const us = usOf(w), u = us.st[st]; if (!u) return fail('nem létező egység: ' + st);
  const key = chKey(st, k), start = w.day === us.d0, n = nx.p.length; let ch = chamber(us, st, k);
  if (!ch && !start) fail('nem létező kamara: ' + key);
  checkCols(us, key, nx, ch ? Math.max(ch.n, 0) : n);
  if (nx.c.length !== n || nx.r.length !== n) fail(`${key}: hibás oszlophossz (áramlat, betöltésjel)`);
  for (const x of nx.r) if (x !== '0' && x !== '1' && x !== '?') fail(`${key}: hibás betöltésjel (${x})`);
  const h: Record<number, Pid> = {}, seen = new Set<Pid>();
  for (const s of Object.keys(nx.h)) {
    const i = Number(s), pid = nx.h[i]; if (!(i >= 0 && i < n) || !named(pid) || seen.has(pid)) fail(`${key}: hibás névvel nyilvántartott hely (${s})`); seen.add(pid); h[i] = pid;
    if (nx.p[i] === EMPTY) fail(`${key}: betöltetlen helyen névvel nyilvántartott tag (${s})`);
    if (isReal(pid) && ch?.h[i] === pid && ch.p[i] !== nx.p[i]) failReal(`a pártja nem változhat (${key}, ${s})`);
    if (isReal(pid)) { if (!start && ch?.h[i] !== pid) failReal(`csak a már betöltött tagállami helyének újabb ciklusára választható (${key}, ${s})`); if (nx.r[i] !== '1' || nx.c[i] !== '.') failReal(`tagállami helyén dokumentált jelölés és áramlat nélküli bejegyzés kell (${key}, ${s})`); }
    else if (!us.ppl.a[pid]) fail('ismeretlen kitalált személy: ' + pid);
  }
  // valós tag helye az új összetétellel is csak a törvényhozás ciklushatárán kerülhet máshoz
  if (ch && !start) for (const s of Object.keys(ch.h)) { const of = `${k === 'U' ? 'SU' : 'SL'}:${USPS[st]}-${s}`; if (isReal(ch.h[+s]) && h[+s] !== ch.h[+s] && turnover(w, of, nx.d - 1) !== nx.d) failReal(`a megbízatása csak ciklushatáron érhet véget (${of})`); }
  const fresh = !ch;
  if (!ch) { ch = { k, n, p: EMPTY.repeat(n), y: encYear(0).repeat(n), o: NODATA.repeat(n), c: '.'.repeat(n), r: '?'.repeat(n), h: {}, ctl: [], m: {}, up: 0 }; if (k === 'U') u.leg.unshift(ch); else u.leg.push(ch); }
  ch.nx = { d: nx.d, p: nx.p, y: nx.y, o: nx.o, c: nx.c, r: nx.r, h }; done(us, cacheOf(us), null);
  if (nx.d <= w.day) { swapChambers(w, st, k); if (!fresh && !start) note(w, 'seated', 'B:leg:' + USPS[st]); }
  else schedule(w, nx.d, 'sess', USPS[st]);
}
/** Az esedékes új összetétel hatályba léptetése egy tagállam kamaráiban. Visszaadja, történt-e csere. */
function swapChambers(w: World, st: number, only?: 'U' | 'L'): boolean {
  const us = usOf(w), u = us.st[st]; let any = false;
  for (const ch of u.leg) {
    const nx = ch.nx; if (!nx || nx.d > w.day || (only && ch.k !== only)) continue; any = true;
    const c = cacheOf(us), pre = ch.k === 'U' ? 'SU:' : 'SL:', at = (s: number): OfficeKey => `${pre}${USPS[st]}-${s}`, stays = new Set(Object.keys(nx.h).map((s) => nx.h[+s]));
    // távozók: a kitalált tag állomást kap; a valós tagnál tömeges cserénél csak a már meglévő csonk bővül (a tár korlátja miatt)
    for (const s of Object.keys(ch.h)) { const i = +s, pid = ch.h[i], of = at(i); if (nx.h[i] === pid) continue; unlink(us, c, pid, of); if (!stays.has(pid) && (isFict(pid) || us.ppl.r[pid]) && !recently(w, pid, of, 'DPTX')) pushStation(w, pid, 'T', of); }
    const p = nx.p.split(''), h: Record<number, Pid> = {}, moved: OfficeKey[] = [];
    for (const s of Object.keys(nx.h)) {
      const i = +s, pid = nx.h[i], of = at(i);
      if (isFict(pid) && (!us.ppl.a[pid] || us.ppl.a[pid].dead !== undefined)) { p[i] = EMPTY; continue; }
      h[i] = pid; const held = c.office.get(pid) ?? [];
      if (held.includes(of)) { if (isFict(pid) && !recently(w, pid, of, 'ER')) pushStation(w, pid, 'R', of); continue; }
      // a kitalált személy minden más tisztsége megürül; a valós személynek csak a másik törvényhozási helye (a dokumentált egyidejű tisztségek megmaradnak)
      for (const x of held) if (isFict(pid) || /^S[UL]:/.test(x)) moved.push(x);
      const pp = us.ppl.a[pid]; if (pp && !recently(w, pid, of, 'E')) pushStation(w, pid, 'E', of);
    }
    const nn = nx.p.length; ch.n = nn; ch.p = p.join(''); ch.y = nx.y; ch.o = nx.o; ch.c = nx.c; ch.r = nx.r; ch.h = h; delete ch.nx;
    done(us, c, null);
    for (const of of moved) { clear(us, of, w.day); if (w.day !== us.d0) note(w, 'seated', of); }
    const c2 = cacheOf(us); for (const s of Object.keys(h)) if (!holds(us, h[+s], at(+s))) link(us, c2, h[+s], at(+s), w.day);
    // a vezetők közül az marad, aki az új összetételben is tag
    if (ch.lead) { const L: Record<string, Pid> = {}; const mem = new Set(Object.keys(h).map((s) => h[+s])); for (const r of keys(ch.lead)) { const x = ch.lead[r]; if (named(x) ? mem.has(x) : officeOf(us, x) !== '') L[r] = x; } ch.lead = L; }
    const X = us.x?.seats, K = chKey(st, ch.k); if (X?.ctl) delete X.ctl[K];
    done(us, cacheOf(us), null);
  }
  if (any) recalc(us, st); return any;
}
on('due:sess', 'seats', (w, key) => { const st = stOf(key); if (st >= 0 && swapChambers(w, st)) note(w, 'seated', 'B:leg:' + key); });
function checkCtl(us: UsState, ctl: string[]): void { for (const p of ctl) if (p !== NONPART && !us.par.some((x) => x.id === p)) fail('ismeretlen párt az irányító koalícióban: ' + p); }
/** A dokumentált irányító koalíció rögzítése egy tagállami kamarában (a kezdőállapotban, ahol nem a legnagyobb párt irányít); a következő összetétel-változásig marad. */
export function setControl(w: World, st: number, k: 'U' | 'L', ctl: string[]): void {
  const us = usOf(w), ch = chamber(us, st, k); if (!ch) return fail('nem létező kamara: ' + chKey(st, k)); checkCtl(us, ctl);
  ch.ctl = [...ctl]; (ext(us).ctl ??= {})[chKey(st, k)] = 1; done(us, cacheOf(us)); recalc(us, st);
}
/** Az adatcsomag vezetői tisztségei: házelnök, a szenátus elnöke, ideiglenes szenátusi elnök. */
export const LEAD_ROLE: Record<string, 'spk' | 'ppt'> = { S: 'spk', P: 'spk', T: 'ppt' };
/**
 * Tagállami kamara vezetőjének beírása (`UsChamber.lead`: `spk`, `ppt`, `maj`, `min`); üres személy: törlés. Valós személy csak a dokumentált kezdőállapotban, illetve az adatcsomag
 * függő vezetőváltásaként; a szimulációban választott vezető mindig kitalált vagy lappangó tag.
 */
export function setLead(w: World, st: number, k: 'U' | 'L', role: 'spk' | 'ppt' | 'maj' | 'min', pid: Pid): void {
  const us = usOf(w), ch = chamber(us, st, k); if (!ch) return fail('nem létező kamara: ' + chKey(st, k));
  if (isReal(pid) && w.day === us.d0 && !legLeaders().some((l) => l.gi >= 0 && 'r' + realKey(l.gi) === pid && l.start <= w.day && LEAD_ROLE[l.role] === role && l.chamber === stateChamberRow(st, k))) failReal(`dokumentálatlan vezetői tisztség (${chKey(st, k)}, ${role})`);
  if (isReal(pid) && w.day !== us.d0 && !pendingTransitions(us.d0).some((x) => x.kind === 'leader' && x.st === st && x.gi >= 0 && x.day <= w.day && 'r' + realKey(x.gi) === pid)) failReal(`új vezetői tisztségre nem választható (${chKey(st, k)}, ${role})`);
  const L = { ...(ch.lead ?? {}) }; if (pid) L[role] = pid; else delete L[role]; ch.lead = L; done(us, cacheOf(us), null);
}

// ---------------------------------------------------------------- tömörített oszlopok
/** Egy oszlophármas cseréje után a névvel nyilvántartott betöltők közül az marad, akinek a helyén a párt és a megválasztás éve változatlan; a többiek megbízatása lejárt. */
function dropNamed(w: World, before: { of: OfficeKey; c: Cell }[]): void {
  const us = usOf(w), c = cacheOf(us);
  for (const b of before) {
    const pid = b.c.h!; unlink(us, c, pid, b.of);
    if (!recently(w, pid, b.of, 'DPTX') && (isFict(pid) || us.ppl.r[pid])) pushStation(w, pid, 'T', b.of);
  }
}
type Cols3 = { p: string; y: string; o: string };
/** Tömörített tisztségoszlop cseréje egy lépésben (tömeges választás után). A hossz és a jelkészlet ellenőrzött; `key`: megye vagy iskolakörzet a `cty.bs`, illetve nagyváros a `city.cs` oszlopoknál. */
export function putCol(w: World, col: ColName | 'cty.bs' | 'city.cs', value: string | Cols3, key?: number): void {
  const us = usOf(w), C = us.cty, L = us.loc, c = cacheOf(us), v = typeof value === 'string' ? null : value;
  const start = w.day === us.d0;
  /** Oszlophármas; egyetlen oszlop (szöveg) megadásakor a másik kettő változatlan. */
  const need = (old?: Cols3): Cols3 => v ?? (old ? { ...old, [col.endsWith('.y') ? 'y' : col.endsWith('.o') ? 'o' : 'p']: value as string } : fail(`${col}: a párt, az év és az eredet oszlopa együtt írható ({p, y, o})`));
  /** A névvel nyilvántartott helyek közül azok, amelyek a cserével más betöltőt kapnak; valós személynél ciklushatárt követel. */
  const gone = (list: OfficeKey[], next: (r: Ref) => { ch: string; y: number }): { of: OfficeKey; c: Cell }[] => {
    // a kezdőállapotban a hívó a neveket az oszlopokkal együtt írja
    const out: { of: OfficeKey; c: Cell }[] = []; if (start) return out;
    for (const of of list) { const r = parseOffice(of), x = cell(us, r, of); if (!x?.h) continue; const n = next(r); if (n.ch === x.ch && n.y === x.y) continue; if (isReal(x.h)) guardRealLeave(w, of, x.h, 'term'); out.push({ of, c: x }); }
    return out;
  };
  const localKeys = (pre: string): OfficeKey[] => Object.keys(L.h).filter((k) => k.startsWith(pre)).sort();
  /** Egy testület névvel nyilvántartott helyei, a kulcsok rendjében. */
  const bodyKeys = (pre: string, n: number): OfficeKey[] => { const o: OfficeKey[] = []; for (let i = 0; i < n; i++) { const k = pre + i; if (L.h[k] !== undefined) o.push(k); } return o.length > 1 ? o.sort() : o; };
  switch (col) {
    case 'cty.ex': case 'cty.sh': case 'cty.da': {
      const k = col.slice(4) as 'ex' | 'sh' | 'da', x = need({ p: C[k], y: C.y[k], o: C.o[k] }), K = k === 'ex' ? 'CE' : k === 'sh' ? 'SH' : 'DA', n = nCounty(); checkCols(us, col, x, n, { absent: true, bloc: true });
      const g = gone(keys(C.h).filter((i) => C.h[+i][K]).map((i) => `${K}:${i}`), (r) => ({ ch: x.p[r.i], y: yearAt(x.y, r.i) }));
      for (const b of g) { const i = parseOffice(b.of).i; delete C.h[i][K]; if (!Object.keys(C.h[i]).length) delete C.h[i]; }
      C[k] = x.p; C.y[k] = x.y; C.o[k] = x.o; dropNamed(w, g); break;
    }
    case 'cty.bd': { const p = v ? v.p : (value as string), n = nCounty(); if (p.length !== n || (v && v.y.length !== 2 * n)) fail(`${col}: hibás oszlophossz`); for (const ch of p) if (ch !== NODATA && !A64.includes(ch)) fail(`${col}: hibás jel (${ch})`); C.bd = p; if (v) C.y.bd = v.y; break; }
    case 't2.m': case 't2.y': case 't2.o': {
      const x = need({ p: L.t2.m, y: L.t2.y, o: L.t2.o }), n = placeCount() - nCity(); checkCols(us, col, x, n, { absent: true, bloc: true });
      const g = gone(localKeys('M:'), (r) => ({ ch: x.p[r.i - nCity()], y: yearAt(x.y, r.i - nCity()) })); for (const b of g) delete L.h[b.of];
      L.t2.m = x.p; L.t2.y = x.y; L.t2.o = x.o; dropNamed(w, g); break;
    }
    case 't2.cb': { const p = v ? v.p : (value as string); if (p.length !== placeCount() - nCity()) fail(`${col}: hibás oszlophossz`); for (const ch of p) if (ch !== NODATA && !A64.includes(ch)) fail(`${col}: hibás jel (${ch})`); L.t2.cb = p; break; }
    case 'cty.bs': case 'city.cs': {
      const x = need(), K = col === 'cty.bs' ? 'CB' : 'CC'; if (key === undefined || !(bodySeats(K, key).n > 0)) return fail(`${col}: ehhez az egységhez nincs helyenként vezetett testület (${key})`);
      checkCols(us, `${col}[${key}]`, x, bodySeats(K, key).n, { bloc: true }); if (K === 'CC') ensureCities(us);
      const g = gone(bodyKeys(`${K}:${key}-`, bodySeats(K, key).n), (r) => ({ ch: x.p[r.seat!], y: yearAt(x.y, r.seat!) })); for (const b of g) delete L.h[b.of];
      if (K === 'CB') C.bs[key] = { p: x.p, y: x.y, o: x.o }; else L.city[key].cs = { p: x.p, y: x.y, o: x.o }; dropNamed(w, g); break;
    }
    case 'seat.p': {
      const x = need(), all = key === undefined, a = all ? 0 : schoolOffset(key), n = all ? schoolOffset(schoolCount()) : bodySeats('SB', key).n; if (!(n > 0)) fail(`${col}: nem létező iskolakörzet (${key})`);
      checkCols(us, `iskolaszékek${all ? '' : `[${key}]`}`, x, n, { bloc: true }); if (!all && !L.sb.p) fail('iskolaszékek: előbb a teljes oszlopot kell létrehozni');
      const g = gone(all ? localKeys('SB:') : bodyKeys(`SB:${key}-`, n), (r) => { const i = schoolOffset(r.i) + r.seat! - a; return { ch: x.p[i], y: yearAt(x.y, i) }; }); for (const b of g) delete L.h[b.of];
      const cut = (s: string, t: string, m: number): string => (all ? t : s.slice(0, a * m) + t + s.slice((a + n) * m)); L.sb.p = cut(L.sb.p, x.p, 1); L.sb.y = cut(L.sb.y, x.y, 2); L.sb.o = cut(L.sb.o, x.o, 1); dropNamed(w, g); break;
    }
    case 'so.p': {
      const x = need(), u = key === undefined ? undefined : us.st[key]; if (!u) return fail('so.p: nem létező egység: ' + key); checkCols(us, `so[${USPS[key!]}]`, { p: x.p, y: x.y }, 3, { absent: true });
      const g = gone(STATEWIDE_SO.map((k) => `${k}:${USPS[key!]}`), (r) => { const i = STATEWIDE_SO.indexOf(r.k as 'TR'); return { ch: x.p[i], y: yearAt(x.y, i) }; }); for (const b of g) delete us.x!.seats!.so![b.of];
      u.so = { p: x.p, y: x.y }; dropNamed(w, g); break;
    }
    default: fail(`${col}: ezt az oszlopot nem a tisztségek modulja írja${col.startsWith('ch.') ? ' így (electChamber)' : ''}`);
  }
  done(us, c); if (start) CACHE.delete(us); // a hívó a névtárakat közvetlenül is kitölthette
}
/** Egyetlen tömörített hely átírása (időközi választás, megüresedés): pártkód, év, eredet. */
export function putSeat(w: World, of0: OfficeKey, ch: string, year: number, origin: string, o: { cu?: string; h?: Pid } = {}): void {
  const us = usOf(w), of = canon(of0), r = parseOffice(of), start = w.day === us.d0; if (!isPacked(r)) fail('nem tömörített tisztség: ' + of);
  const x = cell(us, r, of); if (!x) return fail('nem létező hely: ' + of); if (x.ch === ABSENT && !start) fail('nem létező tisztség: ' + of);
  const body = r.k === 'CB' || r.k === 'CC' || r.k === 'SB', leg = r.k === 'SU' || r.k === 'SL', L = legal(us, { absent: start && !body && !leg, bloc: r.st < 0 });
  if (ch.length !== 1 || !L.includes(ch)) fail(`${of}: ismeretlen pártkód (${ch})`); if (origin.length !== 1 || !ORIGINS.has(origin)) fail(`${of}: ismeretlen eredetjel (${origin})`);
  const h = o.h ?? ''; if (h) { if (!named(h)) fail(`${of}: csak tárolt vagy dokumentált személy nyilvántartható névvel`); guardPerson(us, of, r, h); if (ch === EMPTY || ch === ABSENT) fail(`${of}: betöltetlen helyen névvel nyilvántartott tag`); }
  if (isReal(h) && !start && x.h !== h) failReal(`csak a már betöltött helyén maradhat (${of})`);
  if (isReal(h) && x.h === h && !start && x.ch !== ch) failReal(`a pártja nem változhat (${of})`);
  const out: OfficeKey[] = [of];
  if (x.h && x.h !== h) { if (isReal(x.h)) guardRealLeave(w, of, x.h, 'term'); leave(w, of, holder(us, of)!, leaveWhy(w, of, holder(us, of)!), 'sim', { quiet: 1 }); }
  if (h && !(start && isReal(h))) out.push(...leaveAll(us, h, of, w.day));
  const c = cacheOf(us);
  writeCell(us, r, of, { ch, y: ch === EMPTY || ch === ABSENT ? 0 : year, o: origin, cu: isReal(h) ? undefined : o.cu ?? us.ppl.a[h]?.cu, h: h || undefined, r: isReal(h) ? '1' : start && !year ? NODATA : '0' });
  if (h) link(us, c, h, of, x.h === h ? us.ppl.a[h]?.since ?? w.day : w.day);
  done(us, c, r); after(us, r);
  if (isFict(h) && !start && x.h !== h && !recently(w, h, of, 'E')) pushStation(w, h, 'E', of);
  if (!start) for (const k of out) note(w, 'seated', k);
}

/**
 * A lappangó kulccsal betöltött tömörített hely nevet kap: a tárolttá vált személy (people.ts: promote) a saját helyének névvel nyilvántartott betöltője lesz, amikor a helyéért követett versenyben indul. A hely tartalma
 * nem változik (párt, megválasztás éve, eredet, áramlat), ezért állomás, bejegyzés és értesítés nem készül. A már megválasztott összetételben változatlanul szereplő tag ott is nevet kap.
 */
export function nameHolder(w: World, of0: OfficeKey, pid: Pid): void {
  const us = usOf(w), of = canon(of0), r = parseOffice(of), x = isPacked(r) ? cell(us, r, of) : undefined, p = isFict(pid) ? us.ppl.a[pid] : undefined;
  if (!x || !p || p.lk === undefined || holder(us, of)!.h !== p.lk || p.of !== undefined) return fail(`a személy nem a hely lappangó betöltője (${pid}, ${of})`);
  const c = cacheOf(us), ch = r.k === 'SU' || r.k === 'SL' ? chamber(us, r.st, r.k === 'SU' ? 'U' : 'L') : undefined, nx = ch?.nx;
  if (ch && nx && nx.h[r.i] === undefined && nx.p[r.i] === x.ch && yearAt(nx.y, r.i) === x.y) nx.h[r.i] = pid;
  writeCell(us, r, of, { ch: x.ch, y: x.y, o: x.o, cu: ch?.c[r.i], h: pid, r: x.r }); link(us, c, pid, of, dayOf(x.y, 1, 1)); done(us, c, r); after(us, r);
}

// ---------------------------------------------------------------- a szövetségi helyek szerkezete
/** A képviselőházi helyek sorának újraépítése a tagállamonkénti helyszámokhoz (új beosztás hatályba lépésekor, a hivatalba lépések előtt): a megmaradó kulcsú helyek betöltői megmaradnak, az újak üresek. */
export function rebuildHouse(w: World, n: number[]): void {
  const us = usOf(w), c = cacheOf(us), old = us.fed.hou, next: UsSeat[] = [], kept = new Set<UsSeat>();
  for (let st = 0; st < us.st.length; st++) for (let d = 1; d <= (n[st] ?? 0); d++) { const s = old[houseIdx(us, st, d)]; if (s) kept.add(s); next.push(s ?? { h: VACANT, p: '', since: w.day, st, d, vac: w.day }); }
  for (const s of old) if (!kept.has(s) && s.h) {
    const of = `H:${USPS[s.st]}-${s.d}`; if (isReal(s.h) && !atBoundary(w, of) && w.day !== congressStart(w, yearOf(w.day))) failReal(`a helye csak új Kongresszus megalakulásakor szűnhet meg (${of})`);
    unlink(us, c, s.h, of); if (!us.nx.some((e) => e.h === s.h) && !recently(w, s.h, of, 'DPTX')) pushStation(w, s.h, 'T', of);
  }
  us.fed.hou = next; indexSeats(us, c); us.nx = us.nx.filter((e) => !e.of.startsWith('H:') || knownOf(us, e.of, e.d)); done(us, c); // a megszűnt körzetbe (időközi választáson) megválasztott sora is törlődik
}
/** Új tagállam vagy megszűnő küldötti hely kezelése: szenátusi helyek hozzáfűzése (a két legkisebb osztályba), küldötti hely törlése. */
export function admitSeats(w: World, st: number): void {
  const us = usOf(w), u = us.st[st], c = cacheOf(us); if (!u) return fail('nem létező egység: ' + st);
  if (us.fed.sen.some((s) => s.st === st)) fail('az egységnek már vannak szenátusi helyei: ' + u.id);
  const n = [0, 0, 0]; for (const s of us.fed.sen) n[s.cl - 1]++;
  const cl = ([1, 2, 3] as const).slice().sort((a, b) => n[a - 1] - n[b - 1] || a - b).slice(0, 2).sort((a, b) => a - b);
  for (const k of cl) us.fed.sen.push({ h: VACANT, p: '', since: w.day, st, cl: k, vac: w.day });
  indexSeats(us, c); done(us, c);
  const i = us.fed.del.findIndex((d) => d.st === st);
  if (i >= 0) { const of = 'D:' + u.id, h = holder(us, of)!; if (h.h) leave(w, of, h, 'term', 'sim', { why: [WHY.admit] }); us.fed.del.splice(i, 1); done(us, cacheOf(us)); us.nx = us.nx.filter((e) => e.of !== of); }
  recalc(us, st); for (const k of cl) note(w, 'seated', `S:${u.id}-${k}`);
}
/** Időközi választás napjának rögzítése egy megüresedett helyen (a `UsSeat.sp` mező). */
export function setSpecial(w: World, of: OfficeKey, day: number): void {
  const us = usOf(w), r = parseOffice(of), s = r.k === 'H' || r.k === 'S' || r.k === 'D' ? (slot(us, r) as UsSeat | undefined) : undefined; if (!s) return fail('időközi választás csak kongresszusi helyre rögzíthető: ' + of);
  if (day > 0 && day < w.day) fail('az időközi választás napja elmúlt: ' + of);
  if (day > 0 && s.h && !(r.k === 'S' && us.fed.sen[senIdx(us, r.st, r.i)].app)) fail('a hely betöltött, időközi választás nem írható ki: ' + of);
  if (day > 0) s.sp = day; else delete s.sp; done(us, cacheOf(us), null);
}

// ---------------------------------------------------------------- összesítések
/** Helyek pártonként egy szövetségi kamarában; `vac`: betöltetlen helyek (az utolsó betöltő pártja szerint külön: `vacBy`). A független tagok a `''` kulcs alatt, illetve `cau`-val a frakciójuknál is megjelennek (`grp`). */
export interface Tally { seats: Record<PartyId, number>; ind: number; vac: number; vacBy: Record<PartyId, number>; grp: Record<PartyId, number>; n: number }
/** A valós független tagok dokumentált frakciója (az adatcsomagból; pártkód). */
const realCaucus = once(() => { const m = new Map<Pid, string>(); for (const c of [119, 120] as const) for (const s of [...houseSeats(c), ...delegateSeats(c), ...senateSeats(c)]) if (s.gi >= 0 && s.party === 'I' && s.caucus) m.set('r' + realKey(s.gi), s.caucus); return m; });
/** Egy független tag frakciója ('' = egyikhez sem csatlakozott). */
export function caucusOf(us: UsState, pid: Pid): PartyId | '' { if (isReal(pid)) { const code = realCaucus().get(pid); return us.par.find((p) => p.code !== undefined && p.code === code)?.id ?? ''; } return us.ppl.a[pid]?.cau ?? ''; }
export function tallyFed(us: UsState, ch: 'H' | 'S'): Tally {
  const c = cacheOf(us), k = ch === 'H' ? 'th' : 'ts'; const hit = c[k]; if (hit) return hit;
  const S: readonly (UsSeat | UsSenSeat)[] = ch === 'H' ? us.fed.hou : us.fed.sen, t: Tally = { seats: {}, ind: 0, vac: 0, vacBy: {}, grp: {}, n: S.length }, add = (o: Record<string, number>, p: string): void => { o[p] = (o[p] ?? 0) + 1; };
  for (const s of S) {
    if (!s.h) { t.vac++; if (s.p) add(t.vacBy, s.p); continue; }
    add(t.seats, s.p); if (s.p === '') { t.ind++; add(t.grp, caucusOf(us, s.h)); } else add(t.grp, s.p);
  }
  return (c[k] = t);
}
/** Kormányzók pártonként (csak a tagállamok), irányított kamarák, egységes kormányzások. */
export function tallyStates(us: UsState): { gov: Record<PartyId, number>; ch: Record<PartyId, number>; tri: Record<PartyId, number> } {
  const out = { gov: {} as Record<PartyId, number>, ch: {} as Record<PartyId, number>, tri: {} as Record<PartyId, number> }, add = (o: Record<string, number>, p: string): void => { o[p] = (o[p] ?? 0) + 1; };
  for (const u of us.st) { if (u.k !== 'state') continue; if (u.off.G?.h) add(out.gov, u.off.G.p); for (const c of u.leg) if (c.ctl.length && c.ctl[0] !== NONPART) add(out.ch, c.ctl[0]); if (u.tri) add(out.tri, u.tri); }
  return out;
}
/** Egy fajta összes létező tisztségkulcsa (névvel követett tisztségek: P, VP, C, J, H, D, S, G, LG, AG, SS, M a nagyvárosokban), opcionálisan egy tagállamra szűkítve. */
export function officesOf(us: UsState, kind: string, st?: number): OfficeKey[] {
  const F = us.fed, out: OfficeKey[] = [], ok = (s: number): boolean => st === undefined || s === st;
  switch (kind) {
    case 'P': case 'VP': return st === undefined ? [kind] : [];
    case 'C': return st === undefined ? F.cab.map((c) => 'C:' + c.k) : [];
    case 'J': return st === undefined ? F.sc.j.map((_, i) => 'J:' + i) : [];
    case 'H': for (const s of F.hou) if (ok(s.st)) out.push(`H:${USPS[s.st]}-${s.d}`); return out;
    case 'D': for (const s of F.del) if (ok(s.st)) out.push('D:' + USPS[s.st]); return out;
    case 'S': for (const s of F.sen) if (ok(s.st)) out.push(`S:${USPS[s.st]}-${s.cl}`); return out;
    case 'G': case 'LG': case 'AG': case 'SS': us.st.forEach((u, i) => { if (ok(i) && u.off[kind]) out.push(`${kind}:${USPS[i]}`); }); return out;
    case 'M': { const ps = placeCol('st'); us.loc.city.forEach((c, i) => { if (!c.al && ok(ps[i])) out.push('M:' + i); }); return out; }
  }
  return fail('nem névvel követett tisztségfajta: ' + kind);
}
/** A megyék, települések és iskolakörzetek sorszámai tagállamonként (csak az adatcsomagból). */
const inState = once(() => { const by = (a: ArrayLike<number>): number[][] => { const o: number[][] = USPS.map(() => []); for (let i = 0; i < a.length; i++) o[a[i]]?.push(i); return o; }; return { cty: by(countyCols().st), pl: by(placeCol('st')), sd: by(schoolCol('st')) }; });
/**
 * Egy tisztségfajta egy párthoz tartozó betöltői egy tagállamban, kulcsszövegek nélkül: `ix` a kulcs utolsó száma, `own` (testületeknél) a megye, település vagy iskolakörzet sorszáma; a kulcsot a `holderKey` állítja elő.
 * A kevés helyből álló, névvel követett fajtáknál `full` a kész kulcsok listája. A sorrend a `holdersIn` sorrendje.
 */
export interface HolderList { k: string; pre: string; n: number; ix: number[]; own: number[] | null; full: OfficeKey[] | null }
export const holderKey = (L: HolderList, j: number): OfficeKey => (L.full ? L.full[j] : L.own ? L.pre + L.own[j] + '-' + L.ix[j] : L.pre + L.ix[j]);
const NONE: readonly number[] = [];
// A `holdersOf` jelkereső ciklusai külön, kis függvényekben: a helyek (`n` jel az `at` helytől), egy testület helyei az egység sorszámával, illetve a felsorolt egységek, ahol a jel `x` vagy `y`.
function seatsAt(col: string, n: number, x: number, ix: number[]): void { for (let q = 0; q < n; q++) if (col.charCodeAt(q) === x) ix.push(q); }
function bodyAt(col: string, at: number, n: number, i: number, x: number, y: number, own: number[], ix: number[]): void { for (let q = 0; q < n; q++) { const c = col.charCodeAt(at + q); if (c === x || c === y) { own.push(i); ix.push(q); } } }
function listAt(col: string, units: readonly number[], x: number, y: number, ix: number[]): void { for (const i of units) { const c = col.charCodeAt(i); if (c === x || c === y) ix.push(i); } }
export function holdersOf(us: UsState, st: number, k: string, party: PartyId): HolderList {
  const F = us.fed, id = USPS[st], ix: number[] = [], full: OfficeKey[] = [], done = (pre: string, own: number[] | null = null): HolderList => ({ k, pre, n: ix.length, ix, own, full: null });
  let code = party === '' ? IND : ''; if (party !== '') for (const p of us.par) if (p.id === party) { code = p.ch; break; }
  if (!code) return done(k + ':'); const bloc = party === us.env.top[0] ? 'A' : party === us.env.top[1] ? 'B' : code; // helyi oszlopokban a tömbjel is a pártot jelöli
  const add = (s: { h: Pid; p: PartyId | '' } | undefined, of: OfficeKey): void => { if (s && s.h && s.p === party) full.push(of); };
  const x = code.charCodeAt(0), y = bloc.charCodeAt(0);
  switch (k) {
    case 'H': for (const s of F.hou) if (s.st === st) add(s, `H:${id}-${s.d}`); break;
    case 'S': for (const s of F.sen) if (s.st === st) add(s, `S:${id}-${s.cl}`); break;
    case 'D': for (const s of F.del) if (s.st === st) add(s, 'D:' + id); break;
    case 'G': case 'LG': case 'AG': case 'SS': add(us.st[st]?.off[k], `${k}:${id}`); break;
    case 'TR': case 'AU': case 'SP': if (us.st[st].so.p[STATEWIDE_SO.indexOf(k)] === code) full.push(`${k}:${id}`); break;
    case 'SU': case 'SL': { const c = chamber(us, st, k === 'SU' ? 'U' : 'L'); if (c) seatsAt(c.p, c.n, x, ix); return done(`${k}:${id}-`); }
    case 'CE': case 'SH': case 'DA': { listAt(us.cty[COUNTY[k]], inState().cty[st] ?? NONE, x, y, ix); return done(k + ':'); }
    case 'CB': { const B = us.cty.bs, own: number[] = []; for (const i of inState().cty[st] ?? []) { const b = B[i]; if (b) bodyAt(b.p, 0, b.p.length, i, x, y, own, ix); } return done('CB:', own); }
    case 'CC': { const n1 = us.loc.city.length, own: number[] = []; for (const i of inState().pl[st] ?? []) { if (i >= n1) break; const p = us.loc.city[i].cs.p; bodyAt(p, 0, p.length, i, x, y, own, ix); } return done('CC:', own); }
    case 'M': { const n1 = us.loc.city.length, n0 = nCity(), m2 = us.loc.t2.m; for (const i of inState().pl[st] ?? []) if (i < n1) { const c = us.loc.city[i]; if (!c.al && c.m.h && c.m.p === party) ix.push(i); } else if (i >= n0) { const c = m2.charCodeAt(i - n0); if (c === x || c === y) ix.push(i); } return done('M:'); }
    case 'SB': { const own: number[] = []; if (us.loc.sb.p) for (const i of inState().sd[st] ?? []) bodyAt(us.loc.sb.p, schoolOffset(i), bodySeats('SB', i).n, i, x, y, own, ix); return done('SB:', own); }
    default: fail('ismeretlen tisztségfajta: ' + k);
  }
  return { k, pre: '', n: full.length, ix, own: null, full };
}
/** A helyek alatti lépcsőfokok betöltői egy területen (a jelöltállításhoz): tisztségkulcsok a megadott fajtákból, amelyek a tagállamban (és ha megadott, a megyékben) vannak, a megadott párt színeiben.
 * A megyei szűrés a megyéhez köthető fajtákra (CE, SH, DA, CB, M, CC, SB) vonatkozik. `max` esetén a teljes lista egyenletes mintája, hogy a terület minden része képviselve legyen. */
export function holdersIn(us: UsState, st: number, kinds: readonly string[], party: PartyId, o: { cty?: readonly number[]; max?: number } = {}): OfficeKey[] {
  const out: OfficeKey[] = [], inC = o.cty ? new Set(o.cty) : null;
  for (const k of kinds) {
    const L = holdersOf(us, st, k, party), of = !inC || L.full || k === 'SU' || k === 'SL' ? null : k === 'M' || k === 'CC' ? placeCol('cty') : k === 'SB' ? schoolCol('cty') : undefined;
    for (let j = 0; j < L.n; j++) { if (inC && of !== null) { const i = L.own ? L.own[j] : L.ix[j]; if (!inC.has(of ? of[i] : i)) continue; } out.push(holderKey(L, j)); }
  }
  const m = o.max; return m === undefined || out.length <= m ? out : Array.from({ length: Math.max(0, m) }, (_, i) => out[Math.floor((i * out.length) / m)]);
}

// ---------------------------------------------------------------- események
on('init', 'seats', (w) => { const us = usOf(w); ensureCities(us); mirrorDC(us); for (let i = 0; i < us.st.length; i++) recalc(us, i); us.sv++; CACHE.delete(us); });

// ---------------------------------------------------------------- ellenőrzők
checker('seats:person', (_w, us, bad) => {
  const at = new Map<Pid, OfficeKey>();
  eachNamed(us, (pid, of) => {
    const o = at.get(pid); if (o !== undefined && !(isReal(pid) && holder(us, o)?.doc && holder(us, of)?.doc)) bad(`${pid}: két tisztségben (${o}, ${of})`); at.set(pid, of);
    if (isFict(pid) && us.ppl.a[pid]?.of !== of) bad(`${pid}: a tisztsége (${of}) nem egyezik a személy adatával (${us.ppl.a[pid]?.of ?? 'nincs'})`);
    if (!holds(us, pid, of)) bad(`${pid}: a számolt mutató eltér (${of})`);
  });
  for (const id of Object.keys(us.ppl.a)) { const of = us.ppl.a[id].of; if (of !== undefined && at.get(id) !== of) bad(`${id}: nem tölti be a tárolt tisztségét (${of})`); }
});
checker('seats:federal', (_w, us, bad) => {
  const H = us.fed.hou, S = us.fed.sen; let hs = 0; for (const u of us.st) if (u.k === 'state') hs += u.hs;
  if (H.length && hs && H.length !== hs) bad(`${H.length} képviselőházi hely (a beosztás szerint ${hs})`);
  for (let i = 1; i < H.length; i++) if (H[i].st < H[i - 1].st || (H[i].st === H[i - 1].st && H[i].d <= H[i - 1].d)) { bad(`a képviselőházi helyek sorrendje hibás (${i}.)`); break; }
  if (S.length) us.st.forEach((u, i) => { const a = S.filter((s) => s.st === i); if (u.k === 'state' ? a.length !== 2 || a[0].cl === a[1].cl : a.length) bad(`${u.id}: hibás szenátusi helyek (${a.map((s) => s.cl).join(', ')})`); });
  for (const s of [...H, ...S, ...us.fed.del]) if ((s.h === '') !== (s.vac !== undefined)) { bad(`a megüresedés napja nem egyezik a betöltéssel (${USPS[s.st]})`); break; }
});
checker('seats:parties', (_w, us, bad) => {
  const ids = new Set<string>(['', NONPART, UNKNOWN, ...us.par.map((p) => p.id)]), F = us.fed, known = (what: string, p: string): void => { if (!ids.has(p)) bad(`${what}: ismeretlen párt (${p})`); };
  known('P', F.pres.p); known('VP', F.vp.p); for (const s of F.hou) known(`H:${USPS[s.st]}-${s.d}`, s.p); for (const s of F.del) known('D:' + USPS[s.st], s.p); for (const s of F.sen) known(`S:${USPS[s.st]}-${s.cl}`, s.p);
  F.sc.j.forEach((j, i) => known('J:' + i, j.by)); for (const p of [...F.ctl.h, ...F.ctl.s]) if (p === '' || p === UNKNOWN || !ids.has(p)) bad(`szövetségi többség: ismeretlen párt (${p})`);
  if (new Set(F.cab.map((c) => c.k)).size !== F.cab.length) bad('ismétlődő kormánytisztség');
  us.loc.city.forEach((c, i) => known('M:' + i, c.m.p)); for (const e of us.nx) known('váró ' + e.of, e.p);
  us.st.forEach((u, st) => {
    for (const k of STATEWIDE) if (u.off[k]) known(`${k}:${u.id}`, u.off[k].p);
    for (const c of u.leg) {
      if (new Set(c.ctl).size !== c.ctl.length) bad(`${u.id}/${c.k}: ismétlődő irányító párt`); for (const p of c.ctl) if (p === '' || p === UNKNOWN || !ids.has(p)) bad(`${u.id}/${c.k}: ismeretlen irányító párt (${p})`);
      if (!us.x?.seats?.ctl?.[chKey(st, c.k)] && Object.keys(c.m).length && majority(us, c.p).join() !== c.ctl.join()) bad(`${u.id}/${c.k}: az irányító párt (${c.ctl.join() || 'nincs'}) nem felel meg az összetételnek`);
    }
    if (u.leg.every((c) => Object.keys(c.m).length > 0) && u.tri !== trifecta(u)) bad(`${u.id}: az egységes kormányzás jele elavult (${u.tri || 'nincs'})`);
  });
});
checker('seats:cols', (_w, us, bad) => {
  const chk = (what: string, x: { p: string; y: string; o?: string }, n: number, o: { absent?: boolean; bloc?: boolean }): void => { try { checkCols(us, what, x, n, o); } catch (e) { bad((e as Error).message); } }, C = us.cty, L = us.loc;
  for (const k of ['ex', 'sh', 'da'] as const) chk('cty.' + k, { p: C[k], y: C.y[k], o: C.o[k] }, nCounty(), { absent: true, bloc: true });
  const NQ = /^[A-Za-z0-9_?-]*$/; if (C.bd.length !== nCounty() || !NQ.test(C.bd)) bad('cty.bd: hibás hossz vagy jel');
  if (L.t2.cb.length !== placeCount() - nCity() || !NQ.test(L.t2.cb)) bad('t2.cb: hibás hossz vagy jel');
  for (const [k, s, n] of [['cty.fis', C.fis, nCounty()], ['cty.pol', C.pol, nCounty()], ['t2.fis', L.t2.fis, placeCount() - nCity()]] as const) if (s.length !== 2 * n || !NQ.test(s)) bad(`${k}: hibás hossz vagy jel`);
  for (const i of Object.keys(C.bs)) chk(`cty.bs[${i}]`, C.bs[+i], bodySeats('CB', +i).n, { bloc: true });
  L.city.forEach((c, i) => { if (c.cs.p) chk(`city.cs[${i}]`, c.cs, bodySeats('CC', i).n, { bloc: true }); });
  if (L.city.length && L.city.length !== nCity()) bad(`${L.city.length} nagyváros (az adatcsomagban ${nCity()})`);
  chk('t2.m', { p: L.t2.m, y: L.t2.y, o: L.t2.o }, placeCount() - nCity(), { absent: true, bloc: true });
  if (L.sb.p) chk('iskolaszékek', L.sb, schoolOffset(schoolCount()), { bloc: true });
  us.st.forEach((u, i) => {
    chk(`${u.id}/so`, u.so, 3, { absent: true });
    for (const c of u.leg) {
      chk(`${u.id}/${c.k}`, c, c.n, {}); if (c.nx) chk(`${u.id}/${c.k}/nx`, c.nx, c.nx.p.length, {});
      const row = stateChamberRow(i, c.k), rule = u.ru[c.k === 'U' ? 'leg.u.seats' : 'leg.l.seats'], n = rule !== undefined ? Number(rule) : row >= 0 ? stateChambers()[row].seats : c.n; if (n !== c.n) bad(`${u.id}/${c.k}: ${c.n} hely (az adatcsomagban ${n})`);
      const m = tally(us, c.p); let s = m.ind + m.np + m.vacant + m.unknown; for (const id of Object.keys(m.seats)) s += m.seats[id]; let t = 0; for (const k of Object.keys(c.m)) t += c.m[k];
      if (Object.keys(c.m).length && s !== t) bad(`${u.id}/${c.k}: elavult helyösszesítés (${t}/${s})`);
      for (const k of Object.keys(c.h)) { if (isReal(c.h[+k]) && c.r[+k] !== '1') bad(`${u.id}/${c.k}: valós tag dokumentált jelölés nélkül (hely ${k})`); if (c.p[+k] === EMPTY) bad(`${u.id}/${c.k}: névvel nyilvántartott tag üres helyen (${k})`); }
    }
  });
});
checker('seats:nx', (w, us, bad) => {
  us.nx.forEach((e, i) => {
    if (i && nxOrder(us.nx[i - 1], e) > 0) bad('a hivatalba lépésre várók sora nem rendezett: ' + e.of);
    if (us.nx.findIndex((x) => x.of === e.of && x.d === e.d) !== i) bad('két tétel ugyanarra a helyre és napra: ' + e.of);
    if (!knownOf(us, e.of, e.d)) bad('nem létező tisztségre váró megválasztott: ' + e.of);
    if (e.d < w.day) bad('elmúlt napra szóló hivatalba lépés: ' + e.of);
    if (!us.el.cal.some((d) => d[0] === e.d && d[1] === 'term')) bad('ütemezetlen hivatalba lépés: ' + e.of);
    if (isReal(e.h) && e.src !== 'pend' && e.by === 'app') bad('valós személy kinevezésre vár: ' + e.of);
  });
});
checker('seats:real', (_w, us, bad) => {
  // valós személy követett tisztségben: dokumentált kezdőállapot, függő változás (állomás vagy dokumentált kinevezés), újraválasztás vagy utódlás
  eachNamed(us, (pid, of) => {
    if (!isReal(pid)) return; const r = parseOffice(of); if (isPacked(r) || r.k === 'M') return; const h = holder(us, of)!;
    const seated = realOf(us, pid, of);
    if (!h.doc && !seated && h.by !== 'app') bad(`${of}: valós személy dokumentált alap nélkül`);
    // a választás napján írt újraválasztási állomás a hivatalba lépésig együtt áll a futó ciklus dokumentált jelölésével
    if (h.doc && (h.since > us.d0 || (seated && seated[0] > us.d0 && !us.nx.some((e) => e.h === pid && e.of === of)))) bad(`${of}: dokumentált jelölés szimulált változás után`);
  });
  // a valós betöltő helyének pártja nem térhet el az adatcsomag szerintitől
  eachNamed(us, (pid, of) => {
    if (!isReal(pid) || of.startsWith('C:') || of.startsWith('J:')) return;
    const p = holder(us, of)!.p, q = realParty(us, pid); if (p !== UNKNOWN && p !== NONPART && q !== UNKNOWN && p !== q) bad(`${of}: valós személy a dokumentálttól eltérő párttal (${p || 'független'}, dokumentált: ${q || 'független'})`);
  });
  for (const id of Object.keys(us.ppl.r)) for (const s of us.ppl.r[id].car) if (!REAL_CODES.includes(s[1])) bad(`${id}: valós személynél nem megengedett pályaállomás (${s[1]})`);
  const n = Object.keys(us.ppl.r).length; if (n > CAPS.stubs) bad(`${n} valós pályacsonk (korlát: ${CAPS.stubs})`);
});
/** A megüresedett hely betöltésének legkésőbbi ideje a kiírt időközi választás, illetve az országos választás után (napokban): a hitelesítés és a januári hivatalba lépés ezen belül megtörténik. */
const FILL_DAYS = 120;
checker('seats:vacancy', (w, us, bad) => {
  if (us.on === 0) return; const F = us.fed;
  for (const s of [...F.hou, ...F.del, ...F.sen]) {
    if (s.h || s.vac === undefined) continue; const vac = s.vac, id = `${USPS[s.st]}-${'cl' in s ? s.cl : s.d}`;
    if (s.sp !== undefined && s.sp + FILL_DAYS < w.day) bad(`${id}: a kiírt időközi választás után is betöltetlen`);
    else if (!('cl' in s) && us.el.hist.some((c) => (c.k === 'pres' || c.k === 'mid') && c.h !== undefined && c.d > vac && c.d + FILL_DAYS < w.day)) bad(`${id}: az országos választás után is betöltetlen`);
  }
});
