/**
 * A kitalált település megjelenítő rétege: tiszta, csak olvasó függvények, amelyek egy-egy képernyő minden adatát kész, magyar feliratú egyszerű objektumként adják (terv: D 9.3, 10; lead.md L9.14).
 *
 * Alapelvek:
 *  - Állapotot nem ír, nem sorsol, nem tárol; ugyanarra az állapotra ugyanazt adja, betöltés után is. A visszaadott objektum egyszerű JSON (hiányzó adatnál a mező is hiányzik), az állapot belső tömbjeire nem mutat.
 *  - Minden nézet viseli a modul jelvényét, tájékoztatóját és forrásszövegét (`mod`), minden érték az eredetét (`Val.s`, `Val.p`): a szereposztásból való, amíg a nyitó értékkel egyezik (`kindOf`, `provText`), különben szimulált; a környezetnél dokumentált, becsült, feltevés vagy szimulált.
 *  - A szereplők a `Who`, a pártok a `Party` alakban állnak; a kitalált szereplő és párt `fic` jelölésű. A nézet egyetlen valós személyt sem nevez meg.
 *  - 18 év alatti lakónál (`kid`) csak iskola, család, barátság és lakóhely szerepel. Ezért külön alakja van (`KidRow`, `KidCard`), és mutató, vagyon, vonás, munka vagy közéleti adat soha nem kerül mellé.
 *  - A választás várható eredményét a nézet nem számolja: az a valódi szavazás sorsolását fedné fel. A játékos esélyei a `chancesOf` értékei.
 *  - Modul nélküli világban minden függvény `null`.
 */
import type { PartyId, World } from '../world/types.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { dexp, sigmoid } from '../core/dmath.ts';
import { DOMAINS, type OfficeKey, type UsState } from './types.ts';
import { getQ } from './cols.ts';
import { countyCols, districtCols, leanCountyStatus, leanShare, leanYears, legSeats, placeCol, placeCount, placeIsOverlay, placeNames, placeTierCount, stInfo, stateChamberRow } from './data.ts';
import { bodySeats } from './seats.ts';
import { officeKind } from './rules.ts';
import { int } from './log.ts';
import { planAt } from './plan.ts';
import { OF, RUNG, STATEWIDE, STATEWIDE_SO, kindOf as officeKindOf } from './office.ts';
import { current, label } from './parties.ts';
import { raceOf } from './race.ts';
import { keys, r4, type Basis } from './util.ts';
import { polSrc } from './congress.ts';
import { countyName } from './view.ts';
import { budBasis } from './states.ts';
import {
  ADULT, FIC_KINDS, OLD_NAME, SECTORS, T, TRAITS, ageOf, ficText, hasRole, idsOf, inPublic, mayHold, num, numId, pct, signOf, posOf, tiesOf, trait,
  type Ctx, type FicEntry, type FicState, type Fid, type Firm, type Hid, type House, type Movement, type Res, type Rid, type Sector, type TownOffice,
} from './fiction-types.ts';
import { NEUTRAL_HU, castOf, ficOf, kindOf, provText, sourcesOf, type CastFile, type FirmRow, type ResRow } from './fiction-data.ts';
import { guardianOf, homeOf, hyAt, influenceOf, relationOf, type Option } from './fiction-life.ts';
import { gapsOf, jobsOf, nearTown, popOf, priceOf, quartersOf, shareTable } from './fiction-eco.ts';
import { ALONE, APPOINTED, AREA_HU, ELECTED, ITEM_HU, PRESSURE, agenda, officeHu, officeWeight, permitsOf, pupilMoney, schoolQ, yearIncome } from './fiction-town.ts';
import { CHANNELS, envBase } from './fiction-env.ts';
import { districts, engineOfficeHu, lastDay, nextTown, townRule } from './fiction-bridge.ts';
import { ROW, ctxLive, ficAbout } from './fiction.ts';
import { UNITS, effect, myWindow } from './fiction-cmd.ts';

// ---------------------------------------------------------------- közös alakok
/** Egy érték eredete: a sorozat nyomán, a modulhoz írt szereposztás, feltevés, szimulált, dokumentált, becsült. */
export type Src = 'series' | 'cast' | 'assumption' | 'simulated' | 'documented' | 'estimated';
export const SRC_HU: Readonly<Record<Src, string>> = { series: 'a sorozat nyomán', cast: 'a modulhoz írt, kitalált adat', assumption: 'modellfeltevés', simulated: 'szimuláció', documented: 'dokumentált adat', estimated: 'modellbecslés' };
/** Megjeleníthető érték: felirat, nyers érték, kész szöveg, eredet és az eredet szövege. */
export interface Val<X extends number | string = number> { hu: string; v: X; t: string; s: Src; p: string }
/** A modul jelölései: minden nézeten ott állnak. */
export interface Mark { id: string; hu: string; badge: string; notice: string; grade: string; sandbox?: 1 }
/** Kitalált szereplő. `ini`: kezdőbetűk (18 év alatt mindig ez áll kép helyett); `kid`: 18 év alatti; `gone`: már nincs a névsorban (archívum vagy annál régebbi). */
export interface Who { i: Rid; n: string; ini: string; fic: 1; mark: string; s: Src; age?: number; kid?: 1; gone?: 1 }
/** Párt; `fic`: a modul pártja; `s`: magának a pártnak az eredete (a lakó tagsága mindig szimulált). A '' azonosító a független. */
export interface Party { id: PartyId | ''; n: string; ab: string; col: string; s: Src; fic?: 1; mark?: string }
/** Tisztség: kulcs, név, és hogy a településé-e. */
export interface Office { of: string; hu: string; town?: 1 }
export interface FirmRef { b: Fid; n: string; gone?: 1 }
interface View { mod: Mark }

/** Egy nézet közös bemenete. */
interface X { w: World; us: UsState; S: FicState; id: string; C: CastFile; day: number; mark: string; mod: Mark; readonly c: Ctx; /** betöltött évek, lakónként egyszer számolva */ age: Map<Rid, number>; /** egy lakó jelölése egy nézeten belül egyszer készül el (a nézet több helyén ugyanaz az objektum áll) */ who: Map<Rid, Who> }
const begin = (w: World): X | null => {
  const us = w.us, S = us?.x?.fiction; if (!us || !S || !S.base.length) return null; const mod = markOf(S.id, S), C = castOf(S.id); let c: Ctx | undefined;
  return { w, us, S, id: S.id, C, day: w.day, mark: mod.badge, mod, age: new Map(), who: new Map(), get c() { return (c ??= ctxLive(w, S)); } };
};
const markOf = (id: string, S?: FicState): Mark => { const d = ficOf(id); return { id, hu: d.hu, badge: d.badge, notice: d.notice, grade: d.grade, ...(S?.sb ? { sandbox: 1 as const } : {}) }; };

const val = <V extends number | string>(hu: string, v: V, t: string, s: Src = 'simulated', p: string = SRC_HU[s]): Val<V> => ({ hu, v, t, s, p });
/** Szimulált szám; a nyers érték négy tizedesre kerekített. */
const sim = (hu: string, v: number, t: string): Val => val(hu, r4(v), t);
/** Egy cella eredete és szövege; a szereposztás fájljának tiszta függvénye, ezért megőrizhető. */
const ORIGIN = new Map<string, { s: Src; p: string }>();
function origin(id: string, col: string, key?: string): { s: Src; p: string } { const k = `${id}|${col}|${key ?? ''}`; let o = ORIGIN.get(k); if (!o) ORIGIN.set(k, (o = { s: kindOf(id, col, key), p: provText(id, col, key) })); return o; }
/** A szereposztás egy cellájának értéke, az eredetével. */
const own = <V extends number | string>(x: X, hu: string, v: V, t: string, col: string, key?: string): Val<V> => { const o = origin(x.id, col, key); return val(hu, v, t, o.s, o.p); };
/** A nyitó értékkel egyező adat eredete a szereposztásé, a megváltozotté a szimulációé. */
const still = <V extends number | string>(x: X, same: boolean, hu: string, v: V, t: string, col: string, key?: string): Val<V> => (same ? own(x, hu, v, t, col, key) : val(hu, v, t));
const money = (k: number): string => `${int(k)} ezer dollár`;
const share = (v: number): string => pct(v);
const idx = (v: number): string => num(v, 2);
const date = (d: number): string => fmtDate(d);
const FROM_BASIS: Readonly<Record<Basis, Src>> = { doc: 'documented', est: 'estimated', asm: 'assumption', sim: 'simulated' };
const SECTOR_HU: readonly string[] = ['kivitelre termelő ipar', 'építés', 'üzletek', 'szolgáltatás', 'média', 'ingatlan'];
const EDU_HU: readonly string[] = ['középiskola nélkül', 'középiskola', 'kétéves képzés', 'alapképzés', 'mesterképzés vagy magasabb'];
const TRAIT_HU: Readonly<Record<(typeof TRAITS)[number], string>> = { amb: 'törekvés', loy: 'lojalitás', cha: 'megnyerő fellépés', com: 'felkészültség', int: 'feddhetetlenség', neg: 'tárgyalókészség', lea: 'vezetői készség', soc: 'társaságkedvelés', risk: 'kockázatvállalás', dil: 'szorgalom', fam: 'családi kötődés', civ: 'közösségi érzék', biz: 'üzleti érzék', cre: 'kreativitás' };
const AXIS_HU = ['gazdaság', 'társadalom', 'rend', 'nemzet'], PART_HU = ['vagyon', 'munkahelyek', 'tisztségek', 'helyi sajtó', 'kapcsolatok'];
/** A kérés öt családja: a szereposztás fájljának első öt családsora (mindkét fájlban a fő családok állnak elöl). Csak jelölés a rendezéshez. */
const MAIN = 5;
/** A nyitó üresedés: ehhez mérve 1 a nyitó lakásállomány (azonos a fiction-eco.ts értékével). */
const VAC0 = 0.055;

/** A szereposztás sora, ha a lakó onnan való: a nyitó azonosítók a fájl sorrendjét követik (fiction-open.ts). */
const rowOf = (x: X, i: Rid): ResRow | undefined => { const r = x.S.r[i], q = x.C.res[numId(i) - 1]; return q && (r ? r.org === 'c' : x.S.a.some((o) => o.i === i && o.n === q[1])) ? q : undefined; };
const firmRowOf = (x: X, b: Fid): FirmRow | undefined => (x.S.b[b] && x.S.b[b].org !== 'c' ? undefined : x.C.firm[numId(b) - 1]);
const famRowOf = (x: X, h: Hid): [string, string] | undefined => x.C.fam[numId(h) - 1];
const initials = (n: string): string => n.split(/[ -]/).filter((s) => /^\p{L}/u.test(s)).map((s) => s[0].toUpperCase()).slice(0, 3).join('');
/** Élő lakó betöltött évei; −1, ha nincs a névsorban. */
function years(x: X, i: Rid): number { let a = x.age.get(i); if (a === undefined) { const r = x.S.r[i]; x.age.set(i, (a = r ? ageOf(r, x.day) : -1)); } return a; }
const isKid = (x: X, i: Rid): boolean => { const a = years(x, i); return a >= 0 && a < ADULT; };
const who = (x: X, i: Rid): Who => { let v = x.who.get(i); if (!v) x.who.set(i, (v = whoOf(x, i))); return v; };
function whoOf(x: X, i: Rid): Who {
  const r = x.S.r[i], q = rowOf(x, i), s: Src = q ? origin(x.id, 'res.n', q[0]).s : 'simulated', m = { fic: 1 as const, mark: x.mark, s };
  if (!r) { const o = x.S.a.find((a) => a.i === i), n = o?.n ?? OLD_NAME; return { i, n, ini: o ? initials(n) : '', ...m, gone: 1 }; }
  const age = years(x, i); return { i, n: r.n, ini: initials(r.n), ...m, age, ...(age < ADULT ? { kid: 1 as const } : {}) };
}
const many = (x: X, L: readonly Rid[]): Who[] => L.map((i) => who(x, i));
function partyRef(x: X, id: PartyId | ''): Party {
  const l = label(x.us, id), p = x.us.par.find((q) => q.id === id); return { id, n: l.n, ab: l.s, col: l.col, s: p?.real ? 'documented' : 'simulated', ...(p?.fic ? { fic: 1 as const, mark: x.mark } : {}) };
}
const officeRef = (of: string): Office => (isTown(of) ? { of, hu: officeHu(of), town: 1 } : { of, hu: engineOfficeHu(of) });
const isTown = (of: string): boolean => /^F(?:[MJPH]$|[CS]-)/.test(of);
/** Cég a kulcsa szerint; a megszűnt cég nevét csak a szereposztás őrzi. */
const firmRef = (x: X, b: Fid): FirmRef => { const f = x.S.b[b]; return f ? { b, n: f.n } : { b, n: x.C.firm[numId(b) - 1]?.[1] ?? 'azóta megszűnt cég', gone: 1 }; };
/** Egy tulajdonrész és a tulajdonlás eredete (cégek, sajtó, családok, személyi lap közösen): a tulajdonos személye a szereposztásé, a hányad száma a sorozatnál feltevés; bármelyik változása után a szimulációé. */
function stakeOf(x: X, b: Fid, i: Rid | 'x', v: number): { q: Val; own: Val<string> } {
  const c = firmRowOf(x, b), o = c?.[3].find(([k]) => (k === 'x' ? i === 'x' : i !== 'x' && rowOf(x, i)?.[0] === k)), t = i === 'x' ? 'külső tulajdonos' : 'tulajdonos'; return { q: still(x, !!o && Math.abs(o[1] / 100 - v) < 1e-3, 'tulajdonrész', v, share(v), 'firm.share', c?.[0]), own: still(x, !!o, 'tulajdonos', t, t, 'firm.own', c?.[0]) };
}
const placeText = (loc: number): string => (loc < 0 ? 'a település' : placeNames()[loc]);
function placeOf(x: X, i: Rid): Val<string> { const r = x.S.r[i], q = rowOf(x, i), away = r.loc >= 0; return still(x, !!q && (q[9] === '' ? !away : away && (q[9] === '*' || q[9] === placeText(r.loc))), 'lakóhely', placeText(r.loc), placeText(r.loc), 'res.place', q?.[0]); }
const famName = (x: X, h: Hid): Val<string> | undefined => { const q = famRowOf(x, h), n = q?.[1] ?? x.S.h[h]?.n; return n === undefined ? undefined : still(x, !!q, 'család', n, n, 'fam.n', q?.[0]); };
/** Hiányzó mező nélküli objektum. */
const opt = <K extends string, V>(k: K, v: V | undefined): { [P in K]?: V } => (v === undefined ? {} : { [k]: v } as { [P in K]?: V });

// ---------------------------------------------------------------- a település lapja
export interface QuarterRow { n: Val<string>; share: Val; pop: Val; inc: Val; own: Val; price: Val }
export interface NearRow { n: Val<string>; km: Val; pop: Val; price: Val; tax: Val }
export interface TownSheet extends View { n: Val<string>; county: Val<string>; state: Val<string>; day: number; date: string; anchor: Val<string>; pop: Val; share: Val; countyPop: Val; grad: Val; ages: Val[]; quarters: QuarterRow[]; near: NearRow[]; mayor?: Who; districts: Val<string>[]; counts: Val[]; about: string[]; sources: { title: string; rev: number; url: string }[] }
function nearRows(x: X): NearRow[] {
  const y = ymd(x.day).y; return x.C.near.map(([key, , km], i) => { const q = nearTown(x.us, x.S, i, y); return { n: own(x, 'szomszéd település', q.n, q.n, 'near.n', key), km: own(x, 'távolság', km, `${km} km`, 'near.km', key), pop: sim('népesség', q.pop, `${int(q.pop)} fő`), price: sim('lakásár a szokásos szinthez képest', q.P, idx(q.P)), tax: sim('ingatlanadó', q.tau, pct(q.tau, 2)) }; });
}
function quarterRows(x: X): QuarterRow[] {
  const n = popOf(x.S); return quartersOf(x.S).map((q) => ({ n: own(x, 'negyed', q.n, q.n, 'quarter.n', q.n), share: own(x, 'a lakosság aránya', q.share, share(q.share), 'quarter.share', q.n), pop: sim('népesség', q.share * n, `${int(q.share * n)} fő`), inc: own(x, 'jövedelmi szorzó', q.inc, idx(q.inc), 'quarter.inc', q.n), own: sim('saját lakásban élők', q.own, share(q.own)), price: sim('lakásár az országos jövedelmi szinthez képest', q.price, idx(q.price)) }));
}
export function townSheet(w: World): TownSheet | null {
  const x = begin(w); if (!x) return null; const { S, C } = x, K = countyCols(), h = S.o.host, st = stInfo(K.st[h]), n = popOf(S), cp = K.pop25[h] * (x.us.cty.pg ? dexp(getQ('cty.pg', x.us.cty.pg, h)) : 1), d = districts(w, S), at = S.of.FM?.h;
  const G = S.z.age, ages = G.map((v, i) => { const hu = i === G.length - 1 ? `${5 * i} éves kortól` : `${5 * i}–${5 * i + 4} éves`; return sim(hu, v, `${int(v)} fő`); }), D: Val<string>[] = []; if (d.cd > 0) D.push(val('kongresszusi körzet', `${st.usps}-${d.cd}`, `${st.usps}-${d.cd}`, planAt(x.us, w.day).base === 1 || (planAt(x.us, w.day).by[K.st[h]]?.[2] ?? 0) <= ymd(x.us.d0).y ? 'documented' : 'simulated')); for (const [k, hu, i] of [['su', 'a tagállami felsőház körzete', d.su], ['sl', 'a tagállami alsóház körzete', d.sl]] as const) if (i >= 0) { const l = districtCols(k).label[i]; D.push(val(hu, l, l, 'documented')); }
  return {
    mod: x.mod, n: own(x, 'település', C.town.n, x.mod.hu, 'town.n'), county: val('befogadó megye', countyName(h), countyName(h), 'documented'), state: val('tagállam', st.hu, st.hu, 'documented'), day: w.day, date: date(w.day), anchor: own(x, 'a nyitó helyzet napja', date(S.an), date(S.an), 'town.anchor'),
    pop: sim('népesség', n, `${int(n)} fő`), share: sim('a megye lakosságának aránya', S.z.sh, pct(S.z.sh, 2)), countyPop: sim('a megye népessége', cp, `${int(cp)} fő`), grad: sim('diplomások aránya', S.z.grad, share(S.z.grad)), ages, quarters: quarterRows(x), near: nearRows(x), ...(at ? { mayor: who(x, at) } : {}),
    districts: D, counts: [sim('névvel követett lakó', keys(S.r).length, `${keys(S.r).length} fő`), sim('névvel követett cég', keys(S.b).length, String(keys(S.b).length)), sim('korábbi lakó az archívumban', S.a.length, `${S.a.length} fő`)],
    about: ficAbout(x.id, S), sources: sourcesOf(x.id).map(({ title, rev, url }) => ({ title, rev, url })),
  };
}

// ---------------------------------------------------------------- lakók
/** Szűrők a lakók listájához; a `role`, `party`, valamint az ismertség és a vagyon szerinti rend csak nagykorúakra értelmezett: 18 év alatti lakó ilyenkor nem szerepel. */
export interface ResidentFilter { q?: string; fam?: Hid; at?: 'town' | 'away'; group?: 'adult' | 'kid'; role?: 'office' | 'cand' | 'public' | 'owner' | 'list'; party?: PartyId | ''; by?: 'name' | 'age' | 'known' | 'wealth' }
export interface KidRow { kid: 1; who: Who; fam?: Val<string>; school: Val<string>; home: Val<string> }
export interface AdultRow { who: Who; fam?: Val<string>; home: Val<string>; work: Val<string>; offices: Office[]; runs: Office[]; party?: Party; list?: string; kn: Val; tr: Val; w: Val; public?: 1; me?: 1 }
export interface ResidentList extends View { rows: (AdultRow | KidRow)[]; all: number; groups: { h: Hid; n: string }[] }
const seatsOf = (S: FicState, i: Rid): TownOffice[] => keys(S.of).filter((o) => S.of[o].h === i), runsOf = (S: FicState, i: Rid): TownOffice[] => keys(S.cd).filter((o) => S.cd[o].some((k) => k.r === i));
const listOf = (S: FicState, i: Rid): Movement | undefined => S.mv.find((m) => m.h === i || m.m.includes(i));
const officesOf = (x: X, i: Rid): Office[] => { const e = x.S.r[i].ek; return [...seatsOf(x.S, i), ...(e ? [e] : [])].map(officeRef); };
const sought = (x: X, i: Rid): Office[] => { const e = x.S.r[i].run; return [...runsOf(x.S, i), ...(e ? [e] : [])].map(officeRef); };
/** A lakó pártja: a motor személyéé; személy nélkül még nem választott (hiányzik). */
const partyId = (x: X, i: Rid): PartyId | '' | undefined => { const p = x.S.r[i].pid; return p === undefined ? undefined : x.us.ppl.a[p]?.p; };
function workOf(x: X, i: Rid): Val<string> {
  const r = x.S.r[i], q = rowOf(x, i), j = r.j, t = j === undefined ? (r.st === 'r' ? 'nyugdíjas' : r.st === 'u' ? 'felsőoktatásban tanul' : r.st === 's' ? 'középiskolás' : 'nincs állása') : j === 'p' ? 'közszolgálat' : j[0] === 'b' ? firmRef(x, j).n : `más munkaadó: ${SECTOR_HU[Number(j.slice(1))]}`;
  const o = q?.[10], w0 = o === undefined ? undefined : o === '' ? 'nincs állása' : o === 'r' ? 'nyugdíjas' : o === 'p' ? 'közszolgálat' : o[0] === 'x' ? `más munkaadó: ${SECTOR_HU[Number(o.slice(1))]}` : x.C.firm.find((f) => f[0] === o)?.[1]; return still(x, w0 === t, 'munka', t, t, 'res.job', q?.[0]);
}
function schoolOf(x: X, i: Rid): Val<string> {
  const r = x.S.r[i], a = years(x, i), s = r.loc < 0 && r.sc !== undefined ? x.C.school[r.sc] : undefined; if (s) return own(x, 'iskola', s[0], s[0], 'school.n', s[0]);
  const t = a < 6 ? 'még nem iskolás' : a < 14 ? 'általános iskolás' : 'középiskolás'; return val('iskola', t, t);
}
const kidRow = (x: X, i: Rid): KidRow => ({ kid: 1, who: who(x, i), ...opt('fam', famName(x, x.S.r[i].fam)), school: schoolOf(x, i), home: placeOf(x, i) });
function adultRow(x: X, i: Rid): AdultRow {
  const { S } = x, r = S.r[i], pa = partyId(x, i), m = listOf(S, i); return {
    who: who(x, i), ...opt('fam', famName(x, r.fam)), home: placeOf(x, i), work: workOf(x, i), offices: officesOf(x, i), runs: sought(x, i), ...(pa !== undefined ? { party: partyRef(x, pa) } : {}), ...(m ? { list: m.n } : {}),
    kn: sim('helyi ismertség', r.kn, share(r.kn)), tr: sim('bizalom', r.tr, share(r.tr)), w: sim('nettó vagyon', r.w, money(r.w)), ...(inPublic(x.us, S, i) ? { public: 1 as const } : {}), ...(S.me === i ? { me: 1 as const } : {}),
  };
}
const ownsAny = (S: FicState, i: Rid): boolean => { for (const b in S.b) if (S.b[b].o.some((o) => o[0] === i)) return true; return false; };
export function residents(w: World, f: ResidentFilter = {}): ResidentList | null {
  const x = begin(w); if (!x) return null; const { S } = x, by = f.by ?? 'name', grown = f.role !== undefined || f.party !== undefined || by === 'known' || by === 'wealth', q = f.q?.trim().toLowerCase(), ids = idsOf(S.r);
  const ok = (i: Rid): boolean => {
    const r = S.r[i], kid = isKid(x, i); if ((q && !r.n.toLowerCase().includes(q)) || (f.fam !== undefined && r.fam !== f.fam) || (f.at && (f.at === 'town') !== r.loc < 0) || (f.group && (f.group === 'kid') !== kid) || (kid && grown)) return false; if (f.party !== undefined && partyId(x, i) !== f.party) return false;
    switch (f.role) { case 'office': return r.ek !== undefined || seatsOf(S, i).length > 0; case 'cand': return r.run !== undefined || runsOf(S, i).length > 0; case 'public': return inPublic(x.us, S, i); case 'owner': return ownsAny(S, i); case 'list': return listOf(S, i) !== undefined; default: return true; }
  };
  const L = ids.filter(ok), name = (a: Rid, b: Rid): number => (S.r[a].n < S.r[b].n ? -1 : S.r[a].n > S.r[b].n ? 1 : numId(a) - numId(b)), key = (i: Rid): number => (by === 'age' ? S.r[i].b : by === 'known' ? -S.r[i].kn : by === 'wealth' ? -S.r[i].w : 0);
  const fam = [...new Set(ids.map((i) => S.r[i].fam))].map((h) => ({ h, n: famName(x, h)?.v })).filter((g): g is { h: Hid; n: string } => g.n !== undefined).sort((a, b) => numId(a.h) - numId(b.h));
  return { mod: x.mod, rows: L.sort((a, b) => key(a) - key(b) || name(a, b)).map((i) => (isKid(x, i) ? kidRow(x, i) : adultRow(x, i))), all: ids.length, groups: fam };
}

export interface KidTie { who: Who; hu: 'család' | 'barátság' }
export interface KidFamily { fam?: Val<string>; parents: Who[]; steps: Who[]; siblings: Who[]; grand: Who[]; guardian?: Who; household: Who[] }
/** 18 év alatti lakó lapja: iskola, család, barátság, lakóhely. */
export interface KidCard extends View { kid: 1; who: Who; born: Val<string>; school: Val<string>; home: Val<string>; family: KidFamily; friends: KidTie[]; events: ChronicleRow[] }
export interface TieRow { who: Who; kinds: string[]; v: Val }
export interface StationRow { d: number; date: string; t: string; s: Src; pre?: 1 }
export interface AdultFamily { fam?: Val<string>; partner?: Who; pair?: Val<string>; parents: Who[]; steps: Who[]; siblings: Who[]; children: Who[]; grand: Who[]; wards: Who[] }
export interface AdultCard extends View {
  who: Who; sx: 0 | 1; born: Val<string>; edu: Val<string>; study?: Val<string>; work: Val<string>; state: Val<string>; w: Val; shares: { firm: FirmRef; q: Val; own: Val<string>; value: Val }[]; housing: Val<string>[]; home: Val<string>; offices: Office[]; runs: Office[]; public: Val<string>;
  party?: Party; current?: string; list?: { n: string; head: Who }; kn: Val; tr: Val; fame?: Val; traitsHu: string; traits: Val[]; pos: Val[]; stations: StationRow[]; family: AdultFamily; ties: TieRow[]; events: ChronicleRow[]; me?: 1;
}
/** Volt lakó: név, család, évszámok, legfeljebb három állomás; aki 18 éves kora előtt került ki, annál csak a név és a család. */
export interface GoneCard extends View { gone: 1; who: Who; fam?: Val<string>; years?: Val<string>; born?: Val<string>; stations: StationRow[]; children: Who[] }
export type ResidentCard = KidCard | AdultCard | GoneCard;

const siblings = (S: FicState, i: Rid): Rid[] => { const pa = S.r[i].pa ?? []; return pa.length ? idsOf(S.r).filter((k) => k !== i && S.r[k].pa?.some((p) => pa.includes(p))) : []; };
const kidsOf = (S: FicState, i: Rid): Rid[] => idsOf(S.r).filter((k) => S.r[k].pa?.includes(i));
/** Közvetlen vagy két nemzedéken belüli rokonság a tárolt mezőkből, a nevelőcsaláddal. */
function family(S: FicState, a: Rid, b: Rid): boolean { const p = S.r[a], q = S.r[b]; if (!p || !q) return false; if (p.fam === q.fam || p.pr === b || p.gd === b || q.gd === a) return true; const A = [a, ...(p.pa ?? []), ...(p.gp ?? []), ...(p.sp ?? [])], B = [b, ...(q.pa ?? []), ...(q.gp ?? []), ...(q.sp ?? [])]; return A.some((i) => B.includes(i)); }
const EV_HU: Readonly<Record<string, string>> = { K: 'nyitó helyzet', E: 'megválasztották', A: 'kinevezték', X: 'távozott', F: 'céget alapított', B: 'tulajdonrészt szerzett', Z: 'a tulajdonrésze megszűnt', D: 'végzettséget szerzett', M: 'elköltözött', H: 'hazatért a településre', R: 'nyugdíjba ment', P: 'belépett a közéletbe', V: 'visszatért a közéletbe' };
function stations(x: X, car: Res['car']): StationRow[] {
  return car.map(([d, ev, of]) => { const o = of === undefined ? '' : ev === 'D' ? EDU_HU[Number(of)] : ev === 'M' ? placeText(Number(of)) : /^b\d+$/.test(of) ? firmRef(x, of).n : officeRef(of).hu, k = of !== undefined && ev === 'K' ? (/^b/.test(of) ? 'firm.own' : 'office') : undefined, key = k === 'office' ? bodyKey(of!) : k ? firmRowOf(x, of!)?.[0] : undefined;
    return { d, date: date(d), t: EV_HU[ev] + (o ? `: ${o}` : ''), s: k && d === x.S.an && (k !== 'office' || x.C.office[of!] !== undefined) ? origin(x.id, k, key).s : 'simulated', ...(d < x.S.d0 ? { pre: 1 as const } : {}) }; });
}
const bodyKey = (of: string): string => of.slice(0, 2);
const born = (x: X, i: Rid): Val<string> => { const q = rowOf(x, i), y = String(ymd(x.S.r[i].b).y); return still(x, !!q, 'születési év', y, y, 'res.b', q?.[0]); };
/** A semleges vonás jele: a 63 lépéses skálán nincs pontos közép, a kiírás ezért 0,50. */
const MID = signOf(0.5);
const REL_HU = { friend: 'barát', rival: 'vetélytárs', ally: 'szövetséges', mentor: 'mentori kapcsolat' } as const;
/** Egy kapcsolat olvasott fajtái; ha valamelyik fél 18 év alatti, csak család vagy barátság. */
function tieHu(x: X, a: Rid, b: Rid, kd: string): string[] {
  const fam = family(x.S, a, b); if (isKid(x, a) || isKid(x, b)) return [fam ? 'család' : 'barátság'];
  const o: string[] = fam ? ['család'] : []; if (kd.includes('p')) o.push('pár'); if (kd.includes('c')) o.push('társtulajdonos'); if (kd.includes('s')) o.push('iskolai barátság'); for (const k of relationOf(x.c, a, b)) o.push(REL_HU[k]); return o.length ? o : ['ismeretség'];
}
/** Egy lakó lapja; ismeretlen azonosítóra `null`. */
export function residentCard(w: World, i: Rid): ResidentCard | null {
  const x = begin(w); if (!x) return null; const { S } = x, r = Object.hasOwn(S.r, i) ? S.r[i] : undefined; if (!r) return goneCard(x, i);
  const parents = many(x, r.pa ?? []), steps = many(x, r.sp ?? []), grand = many(x, r.gp ?? []), sib = many(x, siblings(S, i)), fam = famName(x, r.fam);
  if (isKid(x, i)) {
    const h = homeOf(S, i), g = guardianOf(x.c, i), house = h ? [h, ...(S.r[h].pr !== undefined && S.r[S.r[h].pr!]?.loc === S.r[h].loc ? [S.r[h].pr!] : []), ...idsOf(S.r).filter((k) => k !== i && isKid(x, k) && homeOf(S, k) === h)] : [];
    return {
      mod: x.mod, kid: 1, who: who(x, i), born: born(x, i), school: schoolOf(x, i), home: placeOf(x, i), family: { ...opt('fam', fam), parents, steps, siblings: sib, grand, ...(g ? { guardian: who(x, g) } : {}), household: many(x, house) },
      friends: tiesOf(S, i).filter(([k, t]) => S.r[k] && t[1] >= 0).sort((a, b) => b[1][1] - a[1][1]).map(([k]) => ({ who: who(x, k), hu: family(S, i, k) ? 'család' : 'barátság' })), events: entries(x, { who: i }),
    };
  }
  const q = rowOf(x, i), pa = partyId(x, i), p = r.pid === undefined ? undefined : x.us.ppl.a[r.pid], m = listOf(S, i), cu = p?.cu !== undefined && p.p !== '' ? current(x.us, p.p, p.cu)?.n : undefined, Q = x.C.town.quarters[r.q], pos = posOf(x.us, r);
  const trow = TRAITS.map((k, n) => { const v = r4(trait(x.us, r, T[k])), same = !!q && (q[5] ? q[5][n] === r.g[n] : n < 7); return same && q[5] && q[5][n] === MID && ficOf(x.id).own === 'series' ? val(TRAIT_HU[k], 0.5, idx(0.5), 'assumption', NEUTRAL_HU) : still(x, same, TRAIT_HU[k], v, idx(v), 'res.g', q?.[0]); });
  const state = r.st === 's' ? 'középiskolás' : r.st === 'u' ? 'felsőoktatásban tanul' : r.st === 'r' ? 'nyugdíjas' : 'munkaképes korú felnőtt', pub = hasRole(S, i) ? 'közéleti szerepe van' : inPublic(x.us, S, i) ? 'részt vesz a közéletben' : r.pv !== undefined ? `kikerült a közéletből (${date(r.pv)})` : 'nem vesz részt a közéletben';
  return {
    mod: x.mod, who: who(x, i), sx: r.sx, born: born(x, i), edu: still(x, q?.[7] === r.edu, 'végzettség', EDU_HU[r.edu], EDU_HU[r.edu], 'res.edu', q?.[0]), ...(r.until !== undefined ? { study: val('a tanulmányok vége', date(r.until), date(r.until)) } : {}), work: workOf(x, i), state: val('élethelyzet', state, state), w: sim('nettó vagyon', r.w, money(r.w)),
    shares: idsOf(S.b).flatMap((b) => S.b[b].o.filter((o) => o[0] === i).map(([, v]) => { const eq = v * Math.max(0, S.b[b].k - S.b[b].d); return { firm: firmRef(x, b), ...stakeOf(x, b, i, v), value: sim('a rész saját tőkéje', eq, money(eq)) }; })),
    housing: [...(r.loc < 0 ? [still(x, q?.[8] === r.q, 'negyed', Q[0], Q[0], 'res.q', q?.[0])] : []), val('lakás', r.own ? 'saját' : 'nem saját', r.own ? 'saját lakásban él' : 'nem saját lakásban él')], home: placeOf(x, i), offices: officesOf(x, i), runs: sought(x, i), public: val('közélet', pub, pub),
    ...(pa !== undefined ? { party: partyRef(x, pa) } : {}), ...opt('current', cu), ...(m ? { list: { n: m.n, head: who(x, m.h) } } : {}), kn: sim('helyi ismertség', r.kn, share(r.kn)), tr: sim('bizalom', r.tr, share(r.tr)), ...(p ? { fame: sim('ismertség a településen túl', p.fame, share(p.fame)) } : {}),
    traitsHu: q ? ficOf(x.id).traits : 'sorsolt jellemrajz (fikció)', traits: trow, pos: pos.map((v, k) => sim(`saját irány: ${AXIS_HU[k]}`, v, `${idx(v)} (0 bal, 1 jobb)`)), stations: stations(x, r.car),
    family: { ...opt('fam', fam), ...(r.pr !== undefined ? { partner: who(x, r.pr), pair: pairOf(x, i) } : {}), parents, steps, siblings: sib, children: many(x, kidsOf(S, i)), grand, wards: many(x, idsOf(S.r).filter((k) => S.r[k].gd === i)) },
    ties: tiesOf(S, i).filter(([k]) => S.r[k]).sort((a, b) => b[1][1] - a[1][1]).map(([k, t]) => ({ who: who(x, k), kinds: tieHu(x, i, k, t[0]), v: sim('a kapcsolat erőssége', t[1], idx(t[1])) })), events: entries(x, { who: i }), ...(S.me === i ? { me: 1 as const } : {}),
  };
}
function pairOf(x: X, i: Rid): Val<string> { const r = x.S.r[i], a = rowOf(x, i), b = rowOf(x, r.pr!), t = r.pk === 2 ? 'házasság' : 'élettársi kapcsolat'; return still(x, !!a && !!b && x.C.pair.some((p) => p[2] === r.pk && ((p[0] === a[0] && p[1] === b[0]) || (p[0] === b[0] && p[1] === a[0]))), 'párkapcsolat', t, t, 'pair'); }
function goneCard(x: X, i: Rid): GoneCard | null {
  const o = x.S.a.find((a) => a.i === i); if (!o) return null; const y = ymd(o.b).y, grown = ageOf(o, o.d ?? x.day) >= ADULT, t = o.d !== undefined ? `${y}–${ymd(o.d).y}` : `született: ${y}`;
  return { mod: x.mod, gone: 1, who: who(x, i), ...opt('fam', famName(x, o.fam)), ...(grown ? { years: o.d === undefined && rowOf(x, i) ? own(x, 'évszámok', t, t, 'res.b', rowOf(x, i)![0]) : val('évszámok', t, t), born: still(x, !!rowOf(x, i), 'születési év', String(y), String(y), 'res.b', rowOf(x, i)?.[0]) } : {}), stations: grown ? stations(x, o.car) : [], children: many(x, kidsOf(x.S, i)) };
}
/** Az archívum: elhunyt vagy a névsorból kikerült lakók, a legutóbbi elöl. */
export function archive(w: World): (View & { rows: { who: Who; fam?: Val<string> }[] }) | null { const x = begin(w); return x && { mod: x.mod, rows: [...x.S.a].reverse().map((o) => ({ who: who(x, o.i), ...opt('fam', famName(x, o.fam)) })) }; }

// ---------------------------------------------------------------- családok
export interface FamilyRow { h: Hid; n: Val<string>; main?: 1; rank?: number; inf: Val; parts: Val[]; now: Val; nowParts: Val[]; peak?: Val; since?: string; fading?: string; over?: Series; members: Who[]; unnamed?: Val; wealth: Val; firms: { firm: FirmRef; q: Val }[]; offices: { who: Who; office: Office }[]; events: ChronicleRow[] }
/** `over`: a mindenkori első és második család befolyása évente; a család saját évi sora a `FamilyRow.over` (a rangsorba kerülésétől, legfeljebb 40 év). `unnamed`: a névsorból kikerült, névtelenül tovább élő családtagok vagyona, amely a befolyásba beleszámít. */
export interface FamilyView extends View { rows: FamilyRow[]; over: Series[]; note: string }
/** A megjelenítendő családok: a rangsoroltak, és a szereposztás fő családjai akkor is, ha már nincsenek köztük. */
function houses(x: X): Hid[] {
  const { S } = x, rank = keys(S.h).sort((a, b) => S.h[b].inf - S.h[a].inf || numId(a) - numId(b)); for (let k = 0; k < Math.min(MAIN, x.C.fam.length); k++) if (!rank.includes('h' + (k + 1))) rank.push('h' + (k + 1)); return rank;
}
export function families(w: World): FamilyView | null {
  const x = begin(w); if (!x) return null; const { S } = x, L = new Map(influenceOf(x.c, { share: shareTable(S), office: officeWeight }).map((z) => [z.h, z])), house = entries(x, { kinds: ['house'] });
  return {
    mod: x.mod, over: seriesOf(x).filter((s) => s.k === 'inf1' || s.k === 'inf2'), note: 'A befolyás a település lakóihoz viszonyított arány: öt rész súlyozott összege. A súlyok modellfeltevések; az évente számolt érték fokozatosan követi a mai helyzetet.',
    rows: houses(x).map((h) => {
      const H = S.h[h], z = L.get(h), M = idsOf(S.r).filter((i) => S.r[i].fam === h), rank = keys(S.h).filter((k) => S.h[k].inf > (H?.inf ?? 0) || (S.h[k].inf === H?.inf && numId(k) < numId(h))).length + 1, part = (P: readonly number[] | undefined): Val[] => PART_HU.map((hu, k) => sim(hu, P?.[k] ?? 0, share(P?.[k] ?? 0)));
      const firms = idsOf(S.b).flatMap((b) => { let q = 0; const L1 = S.b[b].o.filter(([i]) => i !== 'x' && M.includes(i)); for (const o of L1) q += o[1]; return q > 0 ? [{ firm: firmRef(x, b), q: L1.length === 1 ? stakeOf(x, b, L1[0][0], L1[0][1]).q : sim('tulajdonrész', q, share(q)) }] : []; });
      return {
        h, n: famName(x, h) ?? val('család', OLD_NAME, OLD_NAME), ...(numId(h) <= MAIN ? { main: 1 as const } : {}), ...(H ? { rank } : {}), inf: sim('befolyás', H?.inf ?? 0, share(H?.inf ?? 0)), parts: part(H?.pt), now: sim('befolyás a mai állapotból számolva', z?.I ?? 0, share(z?.I ?? 0)), nowParts: part(z?.pt),
        ...(H ? { peak: sim('eddigi legnagyobb befolyás', H.pk, share(H.pk)), since: date(H.since) } : {}), ...(H?.low !== undefined ? { fading: date(H.low) } : {}), ...opt('over', H && overOf(x, H)), ...(H?.bg?.[0] ? { unnamed: sim('névtelenül tovább élő családtagok vagyona', H.bg[0], money(H.bg[0])) } : {}), members: many(x, M), wealth: sim('vagyon a cégrészekkel', z?.w ?? 0, money(z?.w ?? 0)), firms,
        offices: M.filter((i) => !isKid(x, i)).flatMap((i) => officesOf(x, i).map((office) => ({ who: who(x, i), office }))), events: house.filter((e) => { const i = e.who[0]?.i, f = i === undefined ? undefined : S.r[i]?.fam ?? S.a.find((o) => o.i === i)?.fam; return f === h; }),
      };
    }),
  };
}

/** Egy család befolyása évente (`House.hy`: két jel egy január). */
function overOf(x: X, H: House): Series | undefined {
  const n = (H.hy?.length ?? 0) >> 1, last = x.S.y[x.S.y.length - 1]?.[0]; if (!n || last === undefined) return undefined; const pts = Array.from({ length: n }, (_, k): [number, number] => [last - n + 1 + k, r4(hyAt(H.hy!, k))]); return { k: 'inf', hu: 'Befolyás', unit: '%', fmt: 'pct', pts, last: share(pts[n - 1][1]), pre: ymd(x.S.d0).y, s: 'simulated', p: SRC_HU.simulated };
}

// ---------------------------------------------------------------- kapcsolatok
export interface FamilyPair { a: Hid; b: Hid; an: string; bn: string; main?: 1; v: Val; ties: Val; friends: number; rivals: number; allies: number; couples: { a: Who; b: Who }[]; firms: FirmRef[]; top: { a: Who; b: Who; kinds: string[]; v: Val }[] }
export interface NetEdge { a: Rid; b: Rid; kinds: string[]; v: number }
export interface RelationView extends View { families: { h: Hid; n: Val<string>; main?: 1 }[]; pairs: FamilyPair[]; people: { nodes: { who: Who; fam?: string }[]; edges: NetEdge[] } }
/** A családok páronkénti viszonya (a nagykorú tagok kapcsolatainak ismertséggel súlyozott átlaga, mint a `houseTie`), és a lakók kapcsolati hálója. `fam`: csak ennek a családnak a kapcsolatai a hálóban. */
export function relations(w: World, f: { fam?: Hid } = {}): RelationView | null {
  const x = begin(w); if (!x) return null; const { S } = x, H = houses(x), main = new Set(H), M = new Map<string, { s: number; t: number; n: number; fr: number; ri: number; al: number; L: [Rid, Rid, string[], number][] }>(), key = (a: Hid, b: Hid): string => (numId(a) < numId(b) ? a + '|' + b : b + '|' + a), nm = (h: Hid): string => famName(x, h)?.v ?? OLD_NAME;
  const nodes = new Set<Rid>(), edges: NetEdge[] = [];
  for (const k of keys(S.t)) {
    const [a, b] = k.split('|'), p = S.r[a], q = S.r[b], t = S.t[k]; if (!p || !q) continue; const kid = isKid(x, a) || isKid(x, b); if (kid && t[1] < 0) continue; const kinds = tieHu(x, a, b, t[0]);
    if (f.fam === undefined || p.fam === f.fam || q.fam === f.fam) { nodes.add(a); nodes.add(b); edges.push({ a, b, kinds, v: t[1] }); } if (kid || p.fam === q.fam || !main.has(p.fam) || !main.has(q.fam)) continue;
    const z = key(p.fam, q.fam); let m = M.get(z); if (!m) M.set(z, (m = { s: 0, t: 0, n: 0, fr: 0, ri: 0, al: 0, L: [] })); const u = 0.02 + p.kn + q.kn; m.s += u * t[1]; m.t += u; m.n++; if (kinds.includes(REL_HU.friend)) m.fr++; if (kinds.includes(REL_HU.rival)) m.ri++; if (kinds.includes(REL_HU.ally)) m.al++; m.L.push([a, b, kinds, t[1]]);
  }
  // párok és közös cégek családpáronként, egy-egy bejárásból
  const wed = new Map<string, { a: Who; b: Who }[]>(), co = new Map<string, FirmRef[]>(), add = <V>(o: Map<string, V[]>, k: string, v: V): void => { const L = o.get(k); if (L) L.push(v); else o.set(k, [v]); };
  for (const i of idsOf(S.r)) { const p = S.r[i], q = p.pr === undefined ? undefined : S.r[p.pr]; if (q && numId(p.fam) < numId(q.fam)) add(wed, p.fam + '|' + q.fam, { a: who(x, i), b: who(x, p.pr!) }); }
  for (const b of idsOf(S.b)) { const L = [...new Set(S.b[b].o.flatMap(([i]) => (i !== 'x' && S.r[i] ? [S.r[i].fam] : [])))].sort((p, q) => numId(p) - numId(q)); L.forEach((p, k) => { for (const q of L.slice(k + 1)) add(co, p + '|' + q, firmRef(x, b)); }); }
  const pairs: FamilyPair[] = []; for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) {
    const z = key(H[i], H[j]), [a, b] = z.split('|'), m = M.get(z), couples = wed.get(z) ?? [], firms = co.get(z) ?? []; if (!m && !couples.length && !firms.length && (numId(a) > MAIN || numId(b) > MAIN)) continue;
    const v = m && m.t > 0 ? r4(m.s / m.t) : 0; pairs.push({ a, b, an: nm(a), bn: nm(b), ...(numId(a) <= MAIN && numId(b) <= MAIN ? { main: 1 as const } : {}), v: sim('a két család viszonya', v, m ? idx(v) : 'nincs ismert kapcsolat'), ties: sim('kapcsolatok száma', m?.n ?? 0, String(m?.n ?? 0)), friends: m?.fr ?? 0, rivals: m?.ri ?? 0, allies: m?.al ?? 0, couples, firms, top: (m?.L ?? []).sort((p, q) => Math.abs(q[3]) - Math.abs(p[3])).slice(0, 3).map(([p, q, kinds, s]) => ({ a: who(x, p), b: who(x, q), kinds, v: sim('a kapcsolat erőssége', s, idx(s)) })) });
  }
  return { mod: x.mod, families: H.map((h) => ({ h, n: famName(x, h) ?? val('család', OLD_NAME, OLD_NAME), ...(numId(h) <= MAIN ? { main: 1 as const } : {}) })), pairs, people: { nodes: [...nodes].sort((a, b) => numId(a) - numId(b)).map((i) => ({ who: who(x, i), ...opt('fam', famName(x, S.r[i].fam)?.v) })), edges } };
}

// ---------------------------------------------------------------- cégek és gazdaság
export interface FirmRowView { b: Fid; n: Val<string>; sector: Val<string>; owners: { who?: Who; hu: string; q: Val; own: Val<string> }[]; staff: Val; k: Val; d: Val; z: Val; m: Val; since: string; home: Val<string>; market?: Val; known: Who[]; seeking?: Val; press?: 1 }
export interface FirmView extends View { rows: FirmRowView[]; sectors: { hu: string; firms: number; staff: Val; gap: Val; posts: Val }[]; work: Val[]; events: ChronicleRow[] }
export function firms(w: World, f: { s?: Sector } = {}): FirmView | null {
  const x = begin(w); if (!x) return null; const { S } = x, G = gapsOf(S), near = (q: Firm): boolean => q.loc < 0, sum = SECTORS.map((_, s) => { let n = 0; for (const b in S.b) if (near(S.b[b]) && S.b[b].s === s) n += S.b[b].e; return n; });
  const rows = idsOf(S.b).filter((b) => f.s === undefined || S.b[b].s === f.s).sort((a, b) => S.b[b].e - S.b[a].e || numId(a) - numId(b)).map((b): FirmRowView => {
    const q = S.b[b], c = firmRowOf(x, b), key = c?.[0];
    return {
      b, n: still(x, !!c, 'cég', q.n, q.n, 'firm.n', key), sector: still(x, !!c, 'ágazat', SECTORS[q.s], SECTOR_HU[q.s], 'firm.s', key), owners: q.o.map(([i, v]) => ({ ...(i === 'x' ? {} : { who: who(x, i) }), hu: i === 'x' ? 'külső tulajdonos' : who(x, i).n, ...stakeOf(x, b, i, v) })),
      staff: sim('létszám', q.e, `${int(q.e)} fő`), k: sim('tőke', q.k, money(q.k)), d: sim('adósság', q.d, money(q.d)), z: sim('minőség', q.z, idx(q.z)), m: sim('eredményhányad', q.m, share(q.m)), since: date(q.since), home: still(x, !!c, 'székhely', placeText(q.loc), placeText(q.loc), 'firm.place', key), ...(near(q) && sum[q.s] > 0 ? { market: sim('a névvel követett helyi cégek állásaiból az ágazatban', q.e / sum[q.s], share(q.e / sum[q.s])) } : {}),
      known: many(x, idsOf(S.r).filter((i) => S.r[i].j === b && !isKid(x, i))), ...(S.c['es:' + b] !== undefined || S.due?.s.some((o) => o[0] === b) ? { seeking: sim('vevőt kereső hányad', S.c['eq:' + b] ?? S.due!.s.reduce((a, o) => a + (o[0] === b ? o[1] : 0), 0), 'eladó tulajdonrész') } : {}), ...(S.m.f === b ? { press: 1 as const } : {}),
    };
  });
  const E = S.e, jobs = jobsOf(S); return {
    mod: x.mod, rows, sectors: SECTOR_HU.map((hu, s) => ({ hu, firms: idsOf(S.b).filter((b) => near(S.b[b]) && S.b[b].s === s).length, staff: sim('létszám', sum[s], `${int(sum[s])} fő`), gap: sim('névvel követett cég által ki nem szolgált kereslet', G[s], share(G[s])), posts: sim('nyitott helyek a névvel követett keresőknek', S.c['job.' + s] ?? 0, num(S.c['job.' + s] ?? 0)) })),
    work: [sim('munkanélküliség', E.un, share(E.un)), sim('a munkanélküliség tízéves átlaga', E.ub, share(E.ub)), sim('jövedelem az országos szinthez képest', E.inc, idx(E.inc)), sim('állás a névvel követett helyi cégeknél', jobs, `${int(jobs)} fő`)], events: entries(x, { kinds: ['firm.new', 'firm.end', 'firm.sale', 'firm.grow', 'firm.cut'] }),
  };
}

// ---------------------------------------------------------------- lakhatás
export interface HousingView extends View { rows: Val[]; quarters: QuarterRow[]; near: NearRow[]; permits: Val; series: Series[]; events: ChronicleRow[] }
export function housing(w: World): HousingView | null {
  const x = begin(w); if (!x) return null; const { S } = x, E = S.e, P = priceOf(S), A = idsOf(S.r).filter((i) => S.r[i].loc < 0 && !isKid(x, i)), o = A.filter((i) => S.r[i].own).length, p = permitsOf(S);
  return {
    mod: x.mod, rows: [sim('a lakásár és a helyi jövedelem aránya (1: szokásos)', E.P, idx(E.P)), sim('lakásár az országos jövedelmi szinthez képest', P.rel, idx(P.rel)), sim('reál lakásár a nyitó naphoz képest', P.real, idx(P.real)), sim('a lakásár évi üteme a jövedelemhez képest', dexp(12 * E.dp) - 1, share(dexp(12 * E.dp) - 1)), sim('üres lakások aránya', E.vac, share(E.vac)), sim('lakásállomány a nyitó naphoz képest', E.H * (1 - VAC0), idx(E.H * (1 - VAC0))), sim('saját lakásban élő, névvel követett helyi felnőttek', A.length ? o / A.length : 0, `${o} / ${A.length} fő`)],
    quarters: quarterRows(x), near: nearRows(x), permits: sim('építési engedélyek a szokásoshoz képest', p, idx(p)), series: seriesOf(x).filter((s) => s.k === 'P' || s.k === 'real'), events: entries(x, { kinds: ['homes', 'pop'] }),
  };
}

// ---------------------------------------------------------------- költségvetés, iskola, biztonság, sajtó
/** Egy napirendi ügy neve; ismeretlen kulcsnál általános szöveg. */
export const itemHu = (k: string): string => ITEM_HU[k] ?? 'egyéb testületi ügy';
export interface AgendaRow { k: string; hu: string; body: 'council' | 'board'; bodyHu: string; p?: Val; due?: 1 }
/** `due`: a mai nyomása eléri a napirendi küszöböt; `p` az évente egyszer kötelező költségvetésnél hiányzik. */
const agendaRows = (x: X, body?: AgendaRow['body']): AgendaRow[] => agenda(x.c).filter((a) => !body || a.body === body).sort((a, b) => b.p - a.p).map((a) => ({ k: a.k, hu: itemHu(a.k), body: a.body, bodyHu: a.body === 'council' ? 'tanács' : 'iskolaszék', p: sim('az ügy sürgőssége', a.p, idx(a.p)), ...(a.p >= PRESSURE ? { due: 1 as const } : {}) }));
export interface BudgetView extends View { rows: Val[]; areas: { hu: string; share: Val; ql: Val }[]; rules: Val[]; agenda: AgendaRow[]; votes: { who: Who; hu: string }[]; series: Series[]; events: ChronicleRow[] }
export function budget(w: World): BudgetView | null {
  const x = begin(w); if (!x) return null; const { S } = x, g = S.g, inc = yearIncome(x.c), m = g.x, rel = (v: number): string => `az évi bevétel ${pct(v / inc)}-a`;
  return {
    mod: x.mod, rows: [sim('ingatlanadó', g.tau, pct(g.tau, 2)), sim('évi bevétel a nyitó évhez képest', inc, share(inc)), ...(m ? [sim('megszavazott működési kiadás a nyitó évi bevételhez képest', m.op, share(m.op))] : []), sim('tartalék', g.res, rel(g.res)), sim('adósság', g.debt, rel(g.debt)), sim('a településvezetés megítélése', g.ap, `${num(g.ap)} a 100-as skálán`), ...(m?.owe ? [sim('késő tagállami támogatás', m.owe, rel(m.owe))] : [])],
    areas: AREA_HU.map((hu, k) => ({ hu, share: sim('a működési kiadás aránya', g.sp[k], share(g.sp[k])), ql: sim('a szolgáltatás minősége', g.ql[k], idx(g.ql[k])) })), rules: [sim('építési engedélyek szorzója', g.ord[0] ?? 1, idx(g.ord[0] ?? 1)), sim('a vállalkozási szabályok szigora', g.ord[1] ?? 0.5, `${idx(g.ord[1] ?? 0.5)} (0,5 a szokásos)`), sim('közös szolgáltatási szerződés a megyével', g.ord[2] ?? 0, g.ord[2] ? 'van' : 'nincs')],
    agenda: agendaRows(x, 'council'), votes: keys(m?.vt ?? {}).filter((i) => S.r[i]).map((i) => ({ who: who(x, i), hu: m!.vt[i] ? 'igen' : 'nem' })), series: seriesOf(x).filter((s) => ['tau', 'income', 'reserve'].includes(s.k)), events: entries(x, { kinds: ['council', 'budget', 'tax', 'ref'] }),
  };
}
export interface SchoolView extends View { rows: { n: Val<string>; open: boolean; pupils: Val; q: Val; levy: Val; ten: Val }[]; all: Val[]; head?: Who; board: OfficeRow[]; agenda: AgendaRow[]; series: Series[]; events: ChronicleRow[] }
export function schools(w: World): SchoolView | null {
  const x = begin(w); if (!x) return null; const { S } = x, m = pupilMoney(x.c), q = schoolQ(S), h = S.of.FH?.h; return {
    mod: x.mod, rows: S.s.map((s, k) => { const n = x.C.school[k]?.[0] ?? `${k + 1}. iskola`; return { n: own(x, 'iskola', n, n, 'school.n', n), open: s.open === 1, pupils: sim('tanulók', s.n, `${int(s.n)} fő`), q: sim('minőség', s.q, idx(s.q)), levy: sim('helyi iskolaadó a nyitó szinthez képest', s.lv, share(s.lv)), ten: sim('feszültség', s.ten, idx(s.ten)) }; }),
    all: [sim('tanulónkénti pénz a nyitó szinthez képest', m, share(m)), sim('iskolai minőség a tanulókkal súlyozva', q, idx(q))], ...(h ? { head: who(x, h) } : {}), board: ELECTED.filter((o) => o[1] === 'S').map((o) => officeRow(x, o)), agenda: agendaRows(x, 'board'), series: seriesOf(x).filter((s) => s.k === 'school'), events: entries(x, { kinds: ['board'] }),
  };
}
export interface SafetyView extends View { rows: Val[]; chief?: Who; judge?: Who; series: Series[] }
/** Összesített mutatók: a modulban nincsenek egyedi ügyek és érintettek. */
export function safety(w: World): SafetyView | null {
  const x = begin(w); if (!x) return null; const { S } = x, c = S.of.FP?.h, j = S.of.FJ?.h; return { mod: x.mod, rows: [sim('közbiztonsági mutató', S.q.q, idx(S.q.q)), sim('a települési bíróság terhe', S.q.load, share(S.q.load)), sim('a rendőrség minősége', S.g.ql[0], idx(S.g.ql[0])), sim('a rendőrség aránya a működési kiadásban', S.g.sp[0], share(S.g.sp[0]))], ...(c ? { chief: who(x, c) } : {}), ...(j ? { judge: who(x, j) } : {}), series: seriesOf(x).filter((s) => s.k === 'safety') };
}
/** `events`: a helyi lapot kiadó cég bejegyzései. */
export interface PressView extends View { firm?: FirmRef; owners: { who?: Who; hu: string; q: Val; own: Val<string> }[]; rows: Val[]; known: { who: Who; kn: Val; tr: Val }[]; events: ChronicleRow[] }
export function press(w: World): PressView | null {
  const x = begin(w); if (!x) return null; const { S } = x, f = S.m.f ? S.b[S.m.f] : undefined, n = S.g.x?.nws ?? 0;
  return {
    mod: x.mod, ...(f ? { firm: firmRef(x, S.m.f) } : {}), owners: (f?.o ?? []).map(([i, v]) => ({ ...(i === 'x' ? {} : { who: who(x, i) }), hu: i === 'x' ? 'külső tulajdonos' : who(x, i).n, ...stakeOf(x, S.m.f, i, v) })), rows: [sim('a helyi sajtó elérése', S.m.reach, share(S.m.reach)), sim('figyelem a helyi ügyek iránt', S.m.att, share(S.m.att)), sim('a helyi hírek mérlege', n, `${idx(n)} (−1 kedvezőtlen, 1 kedvező)`)],
    known: idsOf(S.r).filter((i) => S.r[i].loc < 0 && !isKid(x, i)).sort((a, b) => S.r[b].kn - S.r[a].kn || numId(a) - numId(b)).slice(0, 10).map((i) => ({ who: who(x, i), kn: sim('helyi ismertség', S.r[i].kn, share(S.r[i].kn)), tr: sim('bizalom', S.r[i].tr, share(S.r[i].tr)) })), events: f ? entries(x, { firm: S.m.f }) : [],
  };
}

// ---------------------------------------------------------------- tisztségek és választások
const BY_HU = { el: 'választás', app: 'kinevezés', start: 'nyitó helyzet', user: 'homokozó-beavatkozás' } as const;
export interface OfficeRow { of: TownOffice; hu: string; elected?: 1; who?: Who; party?: Party; list?: string; by: string; s: Src; p: string; since: string; until?: string; m?: Val; next?: string; cands?: number }
function officeRow(x: X, of: TownOffice): OfficeRow {
  const { S } = x, s = S.of[of], h = s.h, el = ELECTED.includes(of), pa = h ? partyId(x, h) : undefined, l = h ? listOf(S, h) : undefined, g = S.cal.find((c) => c[1] === 'gen' && c[2].startsWith(of + '|')), key = x.C.office[of], cast = h !== '' && s.by === 'start' && key !== undefined && rowOf(x, h)?.[0] === key;
  return { of, hu: officeHu(of), ...(el ? { elected: 1 as const } : {}), ...(h ? { who: who(x, h) } : {}), ...(pa !== undefined ? { party: partyRef(x, pa) } : {}), ...(l ? { list: l.n } : {}), by: h ? BY_HU[s.by] : 'betöltetlen', ...(cast ? origin(x.id, 'office', bodyKey(of)) : { s: 'simulated' as const, p: SRC_HU.simulated }), since: date(s.since), ...(s.until > 0 ? { until: date(s.until) } : {}), ...(h && s.m !== undefined ? { m: sim('különbség a választáson', s.m, s.m === 1 ? 'ellenjelölt nélkül' : `${num(100 * s.m)} százalékpont`) } : {}), ...(g ? { next: date(g[0]) } : {}), ...(S.cd[of] ? { cands: S.cd[of].length } : {}) };
}
export interface OfficeView extends View { rows: OfficeRow[]; above: { who: Who; office: Office; rung: number }[]; rules: Val<string>[]; events: ChronicleRow[] }
/** A település tisztségei, és a településen túli tisztséget viselő lakók (rang szerint). */
export function offices(w: World): OfficeView | null {
  const x = begin(w); if (!x) return null; const { S } = x, R = townRule(w, S, 'FM'), B = townRule(w, S, 'FS-0'), kind = (r: typeof R): string => (r.part ? (r.prim ? 'pártjelöltekkel, előválasztással' : 'pártjelöltekkel, előválasztás nélkül') : 'pártonkívüli jelöltekkel');
  return { mod: x.mod, rows: [...ELECTED, ...APPOINTED].filter((o) => S.of[o]).map((o) => officeRow(x, o)), above: idsOf(S.r).filter((i) => S.r[i].ek).map((i) => ({ who: who(x, i), office: officeRef(S.r[i].ek!), rung: RUNG[officeKindOf(S.r[i].ek!)] })).sort((a, b) => b.rung - a.rung), rules: [val('a polgármester választása', kind(R), kind(R)), val('az iskolaszék választása', kind(B), kind(B)), val('a polgármester visszahívása', R.recall ? 'lehetséges' : 'nem lehetséges', R.recall ? 'lehetséges' : 'nem lehetséges')], events: entries(x, { kinds: ['seat', 'vacate', 'appoint', 'career'] }) };
}
const REF_HU: Readonly<Record<string, string>> = { tax: 'magasabb ingatlanadó', levy: 'magasabb helyi iskolaadó', bond: 'fejlesztési kötvény', recall: 'a polgármester visszahívása' };
export interface CalendarRow { d: number; date: string; k: 'file' | 'vote' | 'seat' | 'budget' | 'ref' | 'app'; hu: string; of?: Office; who?: Who; cands?: number }
/** `rows`: a már kiírt tételek; `later`: a még ki nem írt rendes választások napja a mai szabályok szerint. */
export interface CalendarView extends View { rows: CalendarRow[]; later: { d: number; date: string; of: Office[] }[] }
export function electionCalendar(w: World): CalendarView | null {
  const x = begin(w); if (!x) return null; const { S } = x, G = new Map<number, Office[]>(); for (const of of ELECTED) { if (S.cal.some((c) => c[1] === 'gen' && c[2].startsWith(of + '|'))) continue; const d = nextTown(w, S, of, x.day).day; if (d > 0) { const L = G.get(d); if (L) L.push(officeRef(of)); else G.set(d, [officeRef(of)]); } }
  return { mod: x.mod, later: [...G].sort((a, b) => a[0] - b[0]).map(([d, of]) => ({ d, date: date(d), of })), rows: S.cal.map(([d, k, key]): CalendarRow => {
    const [a, b] = key.split('|'), at = { d, date: date(d) }; if (k === 'gen') { const of = a === 'P' ? b : a; return { ...at, k: a === 'P' ? 'file' : 'vote', hu: a === 'P' ? 'a jelentkezés zárása' : 'választás', of: officeRef(of), cands: S.cd[of]?.length ?? 0 }; }
    if (k === 'seat') return { ...at, k, hu: 'hivatalba lépés', of: officeRef(a), who: who(x, b) }; if (k === 'budget') return { ...at, k, hu: 'költségvetési szavazás' }; if (k === 'ref') return { ...at, k, hu: `helyi népszavazás: ${REF_HU[a] ?? 'helyi kérdés'}`, ...(a === 'recall' && S.r[b] ? { who: who(x, b) } : {}) }; return { ...at, k: 'app', hu: 'kinevezési nap', of: officeRef(a) };
  }) };
}
const STAGE_HU: Readonly<Record<string, string>> = { field: 'jelöltállítás', prim: 'előválasztás', prun: 'az előválasztás második fordulója', gen: 'általános választás', run: 'második forduló', rec: 'újraszámlálás', done: 'lezárult' };
export interface CandRow { who: Who; party: Party; list?: string; inc?: 1; kn: Val; tr: Val; m: Val; me?: 1 }
export interface CandidateView extends View { races: { office: Office; day?: string; file?: string; rows: CandRow[] }[]; above: { who: Who; office: Office; party?: Party; day?: string; stage: string }[] }
/** Folyamatban lévő jelöltségek: a település választásai és a lakók indulásai a településen túl. Más jelöltet az utóbbinál a nézet nem sorol fel: a versenyt a motor saját lapja mutatja. */
export function candidates(w: World): CandidateView | null {
  const x = begin(w); if (!x) return null; const { S } = x, on = (k: string): string | undefined => { const g = S.cal.find((c) => c[1] === 'gen' && c[2].startsWith(k)); return g ? date(g[0]) : undefined; };
  return {
    mod: x.mod, races: ELECTED.filter((of) => S.cd[of] || on(of + '|')).map((of) => ({ office: officeRef(of), ...opt('day', on(of + '|')), ...opt('file', on('P|' + of)), rows: (S.cd[of] ?? []).map((k): CandRow => { const r = S.r[k.r], l = k.mv === undefined ? undefined : S.mv.find((m) => m.i === k.mv); return { who: who(x, k.r), party: partyRef(x, k.pa), ...(l ? { list: l.n } : {}), ...(k.inc ? { inc: 1 as const } : {}), kn: sim('helyi ismertség', r.kn, share(r.kn)), tr: sim('bizalom', r.tr, share(r.tr)), m: sim('kampánypénz', k.m, idx(k.m)), ...(S.me === k.r ? { me: 1 as const } : {}) }; }) })),
    above: idsOf(S.r).filter((i) => S.r[i].run).map((i) => { const of = S.r[i].run!, q = of === 'P' ? undefined : raceOf(x.us, of), pa = partyId(x, i); return { who: who(x, i), office: officeRef(of), ...(pa !== undefined ? { party: partyRef(x, pa) } : {}), ...(q ? { day: date(q.day) } : {}), stage: q ? STAGE_HU[q.stg] : 'elnökjelölési küzdelem' }; }),
  };
}
export interface ResultRow { d: number; date: string; hu: string; of?: Office; pres?: 1; rows: { who?: Who; party?: Party; v: Val; county?: Val }[]; to?: Val; m?: Val; alone?: string; note: string[]; pre?: 1 }
/** `past`: a befogadó megye elnökválasztási eredményei az adatcsomagból (a két nagy párt szavazataiból). */
export interface ResultView extends View { rows: ResultRow[]; past: { y: number; rows: { party: Party; v: Val }[] }[] }
/** Eredmények, a legutóbbi elöl. Az elnökválasztásnál a település aránya a megyéé mellett áll; a megyeit az eredmény sora őrzi (korábbi mentésnél a motor legutóbbi megyei adata). */
export function results(w: World): ResultView | null {
  const x = begin(w); if (!x) return null; const { S, us } = x, h = S.o.host, last = us.el.ec?.d, top = us.env.top;
  const rows = [...S.el].reverse().map((e): ResultRow => {
    const pres = e.of === 'P', q = pres && last === e.d && us.el.cm ? getQ('el.cm', us.el.cm, h) : undefined, cty = (p: string): Val | undefined => { const v = e.c !== undefined ? (p === e.s[0][0] ? e.c : 1 - e.c) : q === undefined || !Number.isFinite(q) || !(p === top[0] || p === top[1]) ? undefined : (1 + (p === top[0] ? q : -q)) / 2; return v === undefined ? undefined : sim('a megyében', v, share(v)); }, said = S.L.find((l) => l.d === e.d && (pres ? l.k === 'vote' : l.k === 'elect' && l.r?.[0] === e.s[0]?.[0] && l.t.includes(officeHu(e.of)) && !l.t.startsWith('Elő'))), lone = !pres && e.s.length < 2;
    return { d: e.d, date: date(e.d), hu: pres ? 'elnökválasztás a településen' : officeHu(e.of), ...(pres ? { pres: 1 as const } : { of: officeRef(e.of) }), rows: e.s.map(([i, v]) => ({ ...(pres ? { party: partyRef(x, i) } : i ? { who: who(x, i) } : {}), v: sim(pres ? 'a településen' : 'szavazatarány', v, share(v)), ...(pres ? opt('county', cty(i)) : {}) })), ...(lone ? { alone: ALONE } : { to: sim('részvétel', e.to, share(e.to)), m: sim('különbség', e.m, `${num(100 * e.m)} százalékpont`) }), note: said ? ficText(S, said).slice(1) : [], ...(e.d < S.d0 ? { pre: 1 as const } : {}) };
  });
  const code = (c: string): PartyId | undefined => us.par.find((p) => p.code === c)?.id, D = code('D'), R = code('R'), past: ResultView['past'] = []; if (D !== undefined && R !== undefined) for (const y of leanYears()) { const v = leanShare('cty', y)[h], st = leanCountyStatus(h, y); if (!Number.isFinite(v) || st === 'none') continue; const s: Src = st === 'doc' ? 'documented' : 'estimated'; past.push({ y, rows: [{ party: partyRef(x, D), v: val('a megyében', r4(v), share(v), s) }, { party: partyRef(x, R), v: val('a megyében', r4(1 - v), share(1 - v), s) }] }); }
  return { mod: x.mod, rows, past };
}
export interface PartyView extends View { lists: { n: string; head: Who; members: Who[]; since: string; seats: Val; dry: Val; reach?: Val; pos: Val[]; party?: Party; s: Src }[]; parties: { party: Party; members: Who[]; seats: number }[]; lean: { party: Party; town: Val; county: Val }[]; events: ChronicleRow[] }
/** Helyi listák, a közéletben tevékeny lakók pártok szerint, és a település várható kétpárti megoszlása a megyéé mellett. */
export function parties(w: World): PartyView | null {
  const x = begin(w); if (!x) return null; const { S, us } = x, seats = (L: readonly Rid[]): number => ELECTED.filter((o) => S.of[o]?.h && L.includes(S.of[o].h)).length, G = new Map<PartyId | '', Rid[]>(); for (const i of idsOf(S.r)) { if (isKid(x, i)) continue; const p = partyId(x, i); if (p !== undefined) { const a = G.get(p); if (a) a.push(i); else G.set(p, [i]); } }
  const top = us.env.top, m = x.c.env.margin.v, dl = top[0] === S.z.top[0] ? S.z.dl : top[0] === S.z.top[1] ? -S.z.dl : 0, t = sigmoid(m + dl), c = sigmoid(m), off = 'modellfeltevés: a nyitó eltérést sorsolás adta, azóta a szimuláció mozgatja';
  return {
    mod: x.mod, lists: S.mv.map((l) => { const n = seats(l.m); return { n: l.n, head: who(x, l.h), members: many(x, l.m), since: date(l.since), seats: sim('betöltött települési hely', n, String(n)), dry: sim('egymást követő választás hely nélkül', l.w, String(l.w)), ...(l.og !== undefined ? { reach: sim('a településen kívüli szervezet kiépültsége', l.og, share(l.og)) } : {}), pos: l.pos.map((v, k) => sim(`irány: ${AXIS_HU[k]}`, v, `${idx(v)} (0 bal, 1 jobb)`)), ...(l.pa ? { party: partyRef(x, l.pa) } : {}), s: 'simulated' as const }; }),
    parties: [...G].map(([p, L]) => ({ party: partyRef(x, p), members: many(x, L), seats: seats(L) })).sort((a, b) => b.members.length - a.members.length || (a.party.id < b.party.id ? -1 : 1)), lean: top.map((p, k) => ({ party: partyRef(x, p), town: val('várható arány a településen', r4(k ? 1 - t : t), share(k ? 1 - t : t), 'assumption', off), county: sim('várható arány a megyében', k ? 1 - c : c, share(k ? 1 - c : c)) })), events: entries(x, { kinds: ['list', 'party'] }),
  };
}

// ---------------------------------------------------------------- krónika
export interface ChronicleFilter { kinds?: readonly string[]; who?: Rid; firm?: Fid; fam?: Hid; from?: number; to?: number; pre?: boolean; user?: boolean; q?: string; n?: number }
export interface ChronicleRow { d: number; date: string; k: string; kind: string; t: string; why: string[]; who: Who[]; firms: FirmRef[]; src: string; s: Src; pre?: 1; user?: 1 }
/** A szűrt bejegyzések, a legfrissebb elöl. 18 év alatti lakót megnevező sor csak gyermek érkezéséről vagy költözésről szólhat: a krónika írója mást nem enged be, és itt sem jelenhetne meg. */
function entries(x: X, f: ChronicleFilter): ChronicleRow[] {
  const { S } = x, famOf = (i: Rid): Hid | undefined => S.r[i]?.fam ?? S.a.find((o) => o.i === i)?.fam, q = f.q?.trim().toLowerCase(), o: ChronicleRow[] = [];
  const row = (e: FicEntry, [t, ...why]: string[]): ChronicleRow => ({ d: e.d, date: date(e.d), k: e.k, kind: FIC_KINDS[e.k]?.hu ?? 'egyéb esemény', t, why, who: many(x, e.r ?? []), firms: (e.b ?? []).map((b) => firmRef(x, b)), src: e.src === 'user' ? 'a játékos beavatkozása' : e.pre ? 'szimulált előtörténet' : 'szimulált esemény', s: 'simulated', ...(e.pre ? { pre: 1 as const } : {}), ...(e.src === 'user' ? { user: 1 as const } : {}) });
  for (const e of S.L) {
    if (FIC_KINDS[e.k]?.kid !== 1 && e.r?.some((i) => isKid(x, i))) continue;
    if ((f.kinds && !f.kinds.includes(e.k)) || (f.who !== undefined && !e.r?.includes(f.who)) || (f.firm !== undefined && !e.b?.includes(f.firm)) || (f.fam !== undefined && !e.r?.some((i) => famOf(i) === f.fam)) || (f.from !== undefined && e.d < f.from) || (f.to !== undefined && e.d > f.to) || (f.pre !== undefined && f.pre !== (e.pre === 1)) || (f.user !== undefined && f.user !== (e.src === 'user'))) continue;
    const L = ficText(S, e); if (q && !L.some((s) => s.toLowerCase().includes(q))) continue; o.push(row(e, L));
  }
  o.reverse().sort((a, b) => b.d - a.d); return f.n === undefined ? o : o.slice(0, f.n);
}
export interface ChronicleView extends View { rows: ChronicleRow[]; all: number; kinds: { k: string; hu: string; n: number }[] }
/** A krónika a modul legfeljebb negyven, súly szerint megőrzött bejegyzése; `kinds`: a benne előforduló fajták a szűrőhöz. */
export function chronicle(w: World, f: ChronicleFilter = {}): ChronicleView | null { const x = begin(w); if (!x) return null; const L = x.S.L; return { mod: x.mod, rows: entries(x, f), all: L.length, kinds: Object.keys(FIC_KINDS).map((k) => ({ k, hu: FIC_KINDS[k].hu, n: L.filter((e) => e.k === k).length })).filter((k) => k.n > 0) }; }

// ---------------------------------------------------------------- évi sorok
/** Egy grafikonsor: `pts` [év, érték]; `pre`: eddig az évig (vele együtt) szimulált előtörténet; `fmt`: a tengely formája. */
export interface Series { k: string; hu: string; unit: string; fmt: 'int' | 'pct' | 'num'; pts: [number, number][]; last: string; pre: number; s: Src; p: string }
const COL: Readonly<Record<string, [string, string, Series['fmt'], number]>> = {
  pop: ['Népesség', 'fő', 'int', 0], un: ['Munkanélküliség', '%', 'pct', 1], P: ['A lakásár és a helyi jövedelem aránya', '1: szokásos', 'num', 2], real: ['Reál lakásár', 'a nyitó naphoz képest', 'num', 2], firms: ['Névvel követett helyi cégek', 'cég', 'int', 0], closed: ['Megszűnt cégek az előző sor óta', 'cég', 'int', 0], tau: ['Ingatlanadó', '%', 'pct', 2],
  school: ['Iskolai minőség', '0–1', 'num', 2], safety: ['Közbiztonsági mutató', '0–1', 'num', 2], income: ['A település évi bevétele', 'a nyitó évhez képest', 'num', 2], reserve: ['Tartalék', 'a nyitó évi bevételhez képest', 'pct', 1], inf1: ['Az első család befolyása', '%', 'pct', 1], inf2: ['A második család befolyása', '%', 'pct', 1],
};
function seriesOf(x: X): Series[] {
  const { S } = x, pre = ymd(S.d0).y, txt = (v: number, f: Series['fmt'], d: number): string => (f === 'int' ? int(v) : f === 'pct' ? pct(v, d) : num(v, d));
  return ROW.slice(1).map((k, n) => { const [hu, unit, fmt, d] = COL[k], pts = S.y.map((r): [number, number] => [r[0], r[n + 1]]), l = pts[pts.length - 1]; return { k, hu, unit, fmt, pts, last: l ? txt(l[1], fmt, d) : '', pre, s: 'simulated', p: SRC_HU.simulated }; });
}
export function yearSeries(w: World): (View & { series: Series[] }) | null { const x = begin(w); return x && { mod: x.mod, series: seriesOf(x) }; }

// ---------------------------------------------------------------- környezet
export interface EnvRow { k: string; hu: string; level: 'county' | 'state' | 'fed' | 'nation'; now: Val; start?: Val; change?: Val; fx: string }
const POL: Readonly<Record<string, [string, EnvRow['level'], string]>> = {
  taxF: ['szövetségi adópolitika', 'fed', 'a cégek nyereségadója, a helyi jövedelem és a cégtulajdonosok közéleti kedve'], taxS: ['tagállami adópolitika', 'state', 'a cégtulajdonosok közéleti kedve'], eduF: ['szövetségi oktatáspolitika', 'fed', 'az iskolák szövetségi pénze és a szülők közéleti kedve'], eduS: ['tagállami oktatáspolitika', 'state', 'az iskolák tagállami pénze, a továbbtanulás esélye és a szülők közéleti kedve'],
  labF: ['szövetségi munkaügyi politika', 'fed', 'a cégek állandó költsége és a munkavállalók közéleti kedve'], welF: ['szövetségi jóléti politika', 'fed', 'a helyi jövedelem'], jusS: ['tagállami igazságügyi politika', 'state', 'a települési bíróság terhe'], cor: ['tagállami társaságiadó-bevétel a GDP arányában', 'state', 'a cégek nyereségadója'], hou: ['országos lakhatási helyzet (0–1, a magasabb a jobb)', 'nation', 'a lakásárak célszintje'],
};
/** A szövetségi csatornák szakpolitikai területe, az eredetjelzéshez. */
const FED_DOM: Readonly<Record<string, number>> = { taxF: DOMAINS.indexOf('tax'), eduF: DOMAINS.indexOf('edu'), labF: DOMAINS.indexOf('labor'), welF: DOMAINS.indexOf('welfare') };
export interface EnvView extends View { rows: EnvRow[]; since: string; policy: ChronicleRow[] }
/**
 * Amit a település ma a megyétől, a tagállamtól és az országtól kap. `start`: a kezdőnapi élő érték, a felépítéskor rögzítve; ahol nincs rögzítve (korábbi mentés), a mező hiányzik.
 * A felépítés óta nem változott szakpolitikai szint modellfeltevés, a megváltozott szimulált; a társasági adó eredetét a tagállami költségvetés adja.
 */
/** A tagállami költségvetés kezdőnapi adata dokumentált-e; a kezdő költségvetési évben ezt a motor eredetjelzése mondja meg, később a csomag ugyanazon sora. */
const budDoc = (us: UsState, st: number): boolean => budBasis({ ...us, st: us.st.map((s, i) => (i === st ? { ...s, bud: { ...s.bud, fy: 0 } } : s)) }, st, 'tax') === 'doc';
export function environment(w: World): EnvView | null {
  const x = begin(w); if (!x) return null; const { S, us } = x, e = x.c.env, e0 = S.e0?.map((v) => ({ v, k: 'sim' as const })) ?? [], now = envBase(w, S), st = countyCols().st[S.o.host], from = (k: 'doc' | 'est' | 'sim'): Src => FROM_BASIS[k], yes = (b: boolean): string => (b ? 'igen' : 'nem');
  const eco = (k: string, hu: string, level: EnvRow['level'], v: number, s0: { v: number; k: 'doc' | 'est' | 'sim' } | undefined, fx: string, t = share, hs: Src = 'simulated'): EnvRow => ({ k, hu, level, now: val('jelenleg', r4(v), t(v), hs), ...(s0 ? { start: val('a kezdőnapon', r4(s0.v), t(s0.v), from(s0.k)) } : {}), fx });
  const two = (m: number): string => `${share(sigmoid(m))} (${label(us, us.env.top[0]).s})`;
  const pol = CHANNELS.map((k, i): EnvRow => {
    const [hu, level, fx] = POL[k], v = now[i], b = S.base[i], d = v - b, t = k === 'cor' ? (q: number): string => pct(q, 2) : idx, src: Src = k === 'cor' ? FROM_BASIS[budBasis(us, st, 'tax')] : k === 'hou' ? 'simulated' : k.endsWith('F') ? FROM_BASIS[polSrc(us, FED_DOM[k])] : r4(d) === 0 ? 'assumption' : 'simulated';
    return { k, hu, level, now: val('jelenleg', r4(v), k === 'cor' || k === 'hou' ? t(v) : `${t(v)} (0 bal, 1 jobb)`, src), start: val('a kezdőnapon', r4(b), t(b), k === 'cor' ? (budDoc(us, st) ? 'documented' : 'estimated') : 'assumption'), change: sim('változás a kezdőnap óta', d, k === 'cor' ? pct(d, 2) : idx(d)), fx };
  });
  return {
    mod: x.mod, since: date(S.d0), rows: [
      eco('g', 'gazdasági növekedés a tagállamban', 'state', e.g.v, e0[0], 'a helyi cégek kereslete, a cégalapítás és a megszűnés esélye', share, from(e.g.k)), eco('u', 'munkanélküliség a tagállamban', 'state', e.u.v, e0[1], 'a helyi munkanélküliség és a költözések', share, from(e.u.k)), eco('rinc', 'a reáljövedelem növekedése', 'state', e.rinc.v, e0[2], 'a reálértéken számolt lakásár', share, from(e.rinc.k)),
      eco('mig', 'vándorlási egyenleg a tagállamban', 'state', e.mig, undefined, 'az egy főre jutó reáljövedelem növekedése', (v) => `${num(v)} ezrelék évente`), ...pol, eco('aid', 'az önkormányzati támogatás változása', 'state', e.aid, undefined, 'a település és az iskolák tagállami támogatása'), eco('late', 'késik a tagállami költségvetés', 'state', e.late ? 1 : 0, undefined, 'a tagállami támogatás és az iskolai pénz később érkezik', (v) => yes(v === 1)),
      eco('capped', 'tagállami korlát a helyi adóemelésre', 'state', e.capped ? 1 : 0, undefined, 'az ingatlanadó és az iskolaadó népszavazás nélküli emelése', (v) => yes(v === 1)), eco('shut', 'szövetségi leállás', 'fed', e.shut ? 1 : 0, undefined, 'az iskolák szövetségi pénze és a helyi kereslet', (v) => yes(v === 1)), eco('margin', 'a megye várható kétpárti megoszlása', 'county', e.margin.v, e0[3], 'a települési pártjelöltes választások, az indulási döntések és az elnökválasztás helyi eredménye', two, from(e.margin.k)),
    ], policy: entries(x, { kinds: ['policy', 'region', 'vote'] }),
  };
}

// ---------------------------------------------------------------- a játékos lakója
/** A félévenkénti lehetőségek neve (a felület a most nem nyitottakat is ezzel sorolja fel). */
export const OPTION_HU: Readonly<Record<Option, string>> = { found: 'cégalapítás', public: 'belépés a közéletbe', move: 'elköltözés egy nagyvárosba', back: 'hazatérés a településre', pair: 'párkapcsolat kezdése', marry: 'házasságkötés', split: 'különválás', child: 'gyermekvállalás', more: 'továbbtanulás munka mellett', again: 'a középiskola befejezése', retire: 'nyugdíjba vonulás' };
const EFFORT_HU = ['munka', 'tanulás', 'kapcsolatok', 'települési ügyek', 'kampány'];
export interface MyView extends View { alive: boolean; who: Who; card?: AdultCard; window?: { from: string; open: boolean; list: { i: Option; hu: string; own?: 1; p: Val; sim: Val; year: Val }[] }; last?: { date: string; hu: string; ok: boolean; p: Val }; effort: { total: number; free: number; rows: { hu: string; n: number; fx: Val }[] }; seat?: Office; /** településen túli tisztség, és hogy a játékos bejelentette-e az újraindulást */ above?: { office: Office; again: boolean }; /** a párt megválaszolatlan felkérése: `fic-run` vállalja, `fic-quit` vagy a hallgatás visszautasítja */ asked?: { office: Office; until?: string }; votes: (AgendaRow & { said?: 'igen' | 'nem' })[]; filings: { office: Office; until: string; cands: number }[]; met?: string }
/** A párt megválaszolatlan felkérése: a tisztség és a válasz utolsó napja. */
function askedOf(x: X, i: Rid): { office: Office; until?: string } | undefined {
  const a = x.S.ask; if (a === undefined) return undefined; if (a.startsWith('P@')) { const n = x.us.el.nom.find((q) => 'P@' + q.y === a && q.pa === partyId(x, i)); return { office: officeRef('P'), ...(n ? { until: date((n.cal[0]?.[0] ?? n.conv) - 1) } : {}) }; }
  const q = x.us.el.races.find((r) => r.id === a); return q && { office: officeRef(q.of), until: date(lastDay(q)) };
}
/** A játékos saját lakója: a félévenkénti választási ablak a `chancesOf` esélyeivel (`own`: csak a lakón múlik), a heti idő, a testületi ügyek és a nyitott jelentkezések. `null`, ha nincs kiválasztott lakó. */
export function mine(w: World): MyView | null {
  const x = begin(w), i = x?.S.me; if (!x || i === undefined) return null; const { S } = x, r = S.r[i], my = S.my, e = my?.e ?? EFFORT_HU.map(() => 1), l = my?.l, W = r ? myWindow(w) : null, card = r ? residentCard(w, i) : null, hu = (o: string): string => (Object.hasOwn(OPTION_HU, o) ? OPTION_HU[o as Option] : 'nem élt a választással');
  const seat = r ? seatsOf(S, i).find((o) => ELECTED.includes(o) && o !== 'FJ') : undefined, body = seat && (seat[1] === 'S' ? 'board' : 'council'), v = my?.v, said = (k: string): { said?: 'igen' | 'nem' } => (v?.[k] === undefined ? {} : { said: v[k] ? 'igen' : 'nem' }), used = e.reduce((a, b) => a + b, 0);
  const bill: AgendaRow[] = body === 'council' ? [{ k: 'budget', hu: itemHu('budget'), body, bodyHu: 'tanács' }] : [];
  return {
    mod: x.mod, alive: !!r, who: who(x, i), ...(card && 'traits' in card ? { card } : {}), ...(W ? { window: { from: date(W.from), open: W.open, list: W.list.map((o) => ({ i: o.i, hu: OPTION_HU[o.i], ...(o.own ? { own: 1 as const } : {}), p: sim('az esélye, ha ezt választod', o.p, o.own ? 'saját döntés: biztosan megtörténik' : share(o.p)), sim: sim('a szimuláció esélye erre a félévre', o.sim, share(o.sim)), year: sim('évi ütem', o.h, share(o.h)) })) } } : {}), ...(l && l[1] ? { last: { date: date(l[0]), hu: hu(l[1]), ok: l[2] === 1, p: sim('az esélye', l[3], share(l[3])) } } : {}),
    effort: { total: UNITS, free: UNITS - used, rows: EFFORT_HU.map((h, k) => ({ hu: h, n: e[k], fx: sim('hatás a semlegeshez képest', effect(e[k]), num(effect(e[k]), 2)) })) }, ...(seat ? { seat: officeRef(seat) } : {}), ...(r?.ek ? { above: { office: officeRef(r.ek), again: S.re !== undefined } } : {}), ...opt('asked', r && askedOf(x, i)), votes: body ? [...bill, ...agendaRows(x, body)].map((a) => ({ ...a, ...said(a.k) })) : [],
    filings: r && mayHold(S, i, 'office', w.day) === null ? S.cal.filter((q) => q[1] === 'gen' && q[2].startsWith('P|')).map((q) => { const of = q[2].slice(2); return { office: officeRef(of), until: date(q[0]), cands: S.cd[of]?.length ?? 0 }; }) : [], ...(my?.t !== undefined ? { met: date(my.t) } : {}),
  };
}

// ---------------------------------------------------------------- hivatkozások a felülethez
/** A település neve és a befogadó megye a térképi kulcsával. */
export interface LinkView extends View { n: string; county: Val<string>; key: string }
export function links(w: World): LinkView | null {
  const x = begin(w); if (!x) return null; const h = x.S.o.host, n = countyName(h); return { mod: x.mod, n: x.C.town.n, county: val('befogadó megye', n, n, 'documented'), key: 'cty:' + h };
}
/** Elköltözéskor választható nagyvárosok a tagállamukkal, népesség szerinti sorrendben (a `fic-move` parancs szabálya szerint). */
export function cities(w: World): (View & { rows: { loc: number; n: string; st: string }[] }) | null {
  const x = begin(w); if (!x) return null; const N = placeNames(), st = placeCol('st'), rows: { loc: number; n: string; st: string }[] = []; for (let i = 0, n = Math.min(placeCount(), placeTierCount(1)); i < n; i++) if (!placeIsOverlay(i)) rows.push({ loc: i, n: N[i], st: stInfo(st[i]).hu }); return { mod: x.mod, rows };
}
/** A játékos lakójának lakóhelyén szóba jövő, településen túli, választott tisztségek; hogy egyikért most indulhat-e, azt a parancs dönti el. Máshol élő lakónál a választókerülethez kötött helyek nélkül; saját lakó nélkül üres. */
export function reach(w: World): (View & { rows: Office[] }) | null {
  const x = begin(w), i = x?.S.me, r = i === undefined ? undefined : x?.S.r[i]; if (!x) return null; if (!r) return { mod: x.mod, rows: [] }; const here = r.loc < 0, cty = here ? x.S.o.host : placeCol('cty')[r.loc], st = here ? countyCols().st[cty] : placeCol('st')[r.loc], o: OfficeKey[] = [];
  for (let k = 0, n = bodySeats('CB', cty).n; k < n; k++) o.push(OF.board(cty, k)); for (const k of ['CE', 'DA', 'SH'] as const) o.push(OF.cty(k, cty));
  if (here) { const d = districts(w, x.S); for (const [k, at] of [['L', d.sl], ['U', d.su]] as const) { const row = stateChamberRow(st, k); if (row >= 0 && at >= 0) legSeats(row).forEach((s, n) => { if (s.district === at) o.push(OF.leg(st, k, n)); }); } if (d.cd > 0) o.push(OF.house(st, d.cd)); }
  for (const k of [...STATEWIDE, ...STATEWIDE_SO]) o.push(OF.st(k, st)); for (const s of x.us.fed.sen) if (s.st === st) o.push(OF.sen(st, s.cl));
  return { mod: x.mod, rows: [...o.filter((of) => officeKind(w, of) === 'el'), OF.P].map(officeRef) };
}
