/**
 * A kitalált település modul közös alapja: az állapot típusai (`us.x.fiction`), méretkorlátok, a krónika egyetlen írója (`ficLog`), a rokonság, a kapcsolatok, az életkor és a jogosultság
 * (`mayHold`) közös függvényei, a környezet felülete (`Env`), valamint a modul fájljai között átadott kimenetek és függvényalakok.
 *
 * Alapelvek:
 *  - Minden, ami az `us.x.fiction` alatt áll, kitalált. Az állapot egyszerű JSON: nincs `null`, `undefined`, `-0`; a tárolt törtek négy tizedesre kerekítettek.
 *  - Azonosítók: lakó `n<k>`, cég `b<k>`, család (leszármazás) `h<k>`. Az `f<k>` alak a motor személyeié, itt azonosítónak nem használható.
 *  - 18 év alatti lakónak csak iskolája, családja, barátsága és lakóhelye van; ezt a `mayHold` és a `ficLog` is érvényesíti.
 *  - A fájl a motor moduljait nem importálja, és az adatcsomagot sem olvassa. A valós nevek próbáját ezért kívülről kapja (`setNameGuard`): a `fiction-data.ts` betöltéskor beköti a `realkeys.ts` függvényét.
 *    Bekötetlen próbával a `ficLog` minden módban hibát dob, tehát ellenőrizetlen szöveg nem kerülhet a krónikába.
 *  - `Res.org` csak a névsor összevonásában (`FoldPeople`) és a megjelenítőben olvasható.
 */
import type { PartyId, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { ymd, dayOf } from '../core/calendar.ts';
import { dexp } from '../core/dmath.ts';
import { A64, clamp, get1, keys, r4 } from './util.ts';
import { isStrict } from './guard.ts';
import type { OfficeKey, Pid, UsState } from './types.ts';

/** Arány százalékban a modul szövegeihez: valódi mínuszjellel, a nullára kerekített értéknél előjel nélkül (a motor `pct` függvénye kötőjelet ír, és „-0,0%”-ot is ad). */
export const pct = (x: number, d = 1): string => { const s = Math.abs(x * 100).toFixed(d).replace('.', ','); return (x < 0 && /[1-9]/.test(s) ? '−' : '') + s + '%'; };
/** Szám tizedesvesszővel és valódi mínuszjellel; a nullára kerekített értéknél előjel nélkül (a motor `num` függvénye ilyenkor „−0,00”-t ír). A modul minden szövege ezt használja. */
export const num = (x: number, d = 1): string => { const s = Math.abs(x).toFixed(d).replace('.', ','); return (x < 0 && /[1-9]/.test(s) ? '−' : '') + s; };
/** Határozott névelő a következő szó vagy szám hangzása szerint (egy, öt, ezer- és ezerkilencszáz- kezdetű számnál „az”). */
export const theHu = (s: string): string => (/^[aáeéiíoóöőuúüű]/i.test(s) || /^(?:5|1(?:\d{3})?(?!\d))/.test(s) ? 'az ' : 'a ') + s;

// ---------------------------------------------------------------- állandók (modellfeltevés)
/** Méretkorlátok (modellfeltevés): lakók, az összevonás küszöbe, archívum, kapcsolatok összesen és fejenként, cégek, családok, helyi listák, krónika (ebből előtörténet), eredmények, évi sorok, bájt. */
export const FCAPS = { res: 64, fold: 60, old: 60, ties: 180, per: 8, firms: 24, houses: 12, lists: 3, log: 40, pre: 15, el: 16, rows: 40, bytes: 54000 } as const;
/** Pályaállomások száma lakónként és archív bejegyzésenként (modellfeltevés). */
export const CAR_MAX = 6, CAR_OLD = 3;
/** Nagykorúság, és a párkapcsolat legkisebb kora (modellfeltevés: D 6.1 mindkét féltől legalább 20 évet kér). */
export const ADULT = 18, PARTNER_AGE = 20;
/** A krónika szövegkorlátja (jel) és az okok legnagyobb száma; az emlékezet időállandója év (modellfeltevés). */
export const LOG_CHARS = 160, LOG_WHY = 4, LOG_TAU = 15;
/** Tényleges szakmai felkészültség az életkorral: kezdőszint, kezdőkor, a teljes szintig tartó évek (modellfeltevés). */
const COMP_LO = 0.55, COMP_FROM = 14, COMP_YEARS = 11;
/** A gyermek vonásai: a szülők átlagának súlya, a szórás, a széle (modellfeltevés). */
const KID_PAR = 0.35, KID_SD = 0.18, KID_EDGE = 0.05;
/** A becsült okhoz fűzött jelölés. */
export const EST_MARK = ' (modellbecslés)';
/** A 14 vonás sorrendje a `Res.g` jeleiben: az első hét a motor vonásvektora, a másik hét a modulé. */
export const TRAITS = ['amb', 'loy', 'cha', 'com', 'int', 'neg', 'lea', 'soc', 'risk', 'dil', 'fam', 'civ', 'biz', 'cre'] as const;
export type Trait = (typeof TRAITS)[number];
/** A vonás sorszáma a neve szerint: `trait(us, r, T.risk)`. */
export const T: Readonly<Record<Trait, number>> = { amb: 0, loy: 1, cha: 2, com: 3, int: 4, neg: 5, lea: 6, soc: 7, risk: 8, dil: 9, fam: 10, civ: 11, biz: 12, cre: 13 };
/** Az ágazatok neve a szereposztás fájljában, a `Sector` sorszáma szerint. */
export const SECTORS = ['export', 'building', 'shops', 'services', 'media', 'property'] as const;

// ---------------------------------------------------------------- az állapot
declare module './types.ts' { interface UsExt { fiction?: FicState } }
export type Rid = string; export type Fid = string; export type Hid = string;   // n<k>, b<k>, h<k>
export type TownOffice = string;   // FM polgármester · FC-0…5 tanács · FS-0…4 iskolaszék · FJ bíró · FP rendőrfőnök · FH igazgató
export type Sector = 0 | 1 | 2 | 3 | 4 | 5;  // kivitel, építés, üzletek, szolgáltatás, média, ingatlan

export interface FicState {
  v: 1; id: string; dv: number;                      // formátum, modul, a szereposztás fájljának változata
  o: { host: number; shift: number };                // a felépítéskor rögzül
  px: { pl: number; sd: number; face: number };      // helyettes sorok az időpontokhoz, szabályokhoz, körzetekhez; nem írjuk és nem mutatjuk őket (sd −1: nincs iskolakörzet a csomagban)
  an: number; d0: number; nr: number; nb: number; nh: number;   // a nyitó helyzet napja, a kezdőnap; a következő lakó-, cég- és családsorszám
  r: Record<Rid, Res>;                               // élő, névvel követett lakók (korlát 64)
  a: Old[];                                          // archívum (korlát 60)
  t: Record<string, [string, number, number?]>;      // 'n1|n7' (a kisebb sorszám elöl) → [tárolt fajták, erősség, a nap, amikor mindketten nagykorúak lettek], korlát 180
  h: Record<Hid, House>;                             // rangsorolt családok (korlát 12)
  b: Record<Fid, Firm>;                              // névvel követett cégek (korlát 24)
  g: Town; s: School[]; e: Eco; m: Media; q: Safety; z: Pop;
  of: Record<TownOffice, Seat>; cd: Record<TownOffice, Cand[]>;
  mv: Movement[];                                    // helyi listák (korlát 3)
  cal: [number, 'gen' | 'seat' | 'budget' | 'ref' | 'app', string][];   // saját időpontok, rendezve
  el: TownResult[];                                  // korlát 16
  y: number[][];                                     // évi sorok, az utolsó 40
  L: FicEntry[];                                     // krónika, korlát 40, súly szerint megtartva
  base: number[];                                    // a csatornák értéke a felépítés végén
  c: Record<string, number>;                         // számlálók a laborhoz
  me?: Rid; sb?: 1;
}
/**
 * Névvel követett lakó. `j`: munkahely: cégazonosító (`b3`), `x<ágazat>` más munkaadó, `p` közszolgálat; hiányzik: tanuló, nyugdíjas vagy nincs állása.
 * `car`: [nap, esemény, tárgy]; esemény: `K` kezdőállapot, `E` megválasztották, `A` kinevezték, `X` távozott, `F` céget alapított, `B` céget vett át, `Z` cége megszűnt vagy eladta, `D` diploma, `M` elköltözött, `H` hazatért, `R` nyugdíj, `P` belépett a közéletbe, `V` visszatért a közéletbe.
 */
export interface Res {
  n: string; sx: 0 | 1; b: number;                   // név, nem, születésnap
  g: string;                                         // 14 jel: vonások
  o: string;                                         // 7 jel: saját irány (4) és stílus (3); '' a nagykorúságig
  fam: Hid; pa?: Rid[]; gp?: Rid[];                  // szülők és nagyszülők: az azonosítók az archív bejegyzés törlése után is összevethetők
  gd?: Rid; pr?: Rid; pk?: 1 | 2;                    // árva gyámja; élettárs vagy házastárs; 1 élettársi kapcsolat, 2 házasság
  sp?: Rid[];                                        // nevelő- és mostohaszülők: egy szülő (vagy a gyám) minden egykori és mostani párja, aki nem szülő; velük és gyermekeikkel nincs párkapcsolat
  loc: number; q: 0 | 1;                             // −1 a település, különben a csomag településsora; negyed
  st: 's' | 'u' | 'a' | 'r'; sc?: 0 | 1; edu: 0 | 1 | 2 | 3 | 4; until?: number;   // tanuló, felsőoktatásban, felnőtt, nyugdíjas; a helyi iskola sorszáma; végzettség; a tanulmányok vége
  j?: string; w: number; own?: 1;                    // munkahely; nettó vagyon (ezer dollár, a felépítés napjának árain); saját lakás
  kn: number; tr: number;                            // ismertség és bizalom a településen 0…1
  pv?: number;                                       // a nap, amikor kikerült a közéletből (vereség, a megbízás vége, lemondás); a visszatérés, új jelöltség vagy tisztség törli
  ls?: number;                                       // máshol élőnél a legutóbbi életpálya-lépés vagy az elköltözés napja (hiányzik: a nyitó nap)
  pid?: Pid; ek?: OfficeKey; car: [number, string, string?][];   // a motor személye; utolsó ismert motorbeli tisztsége; állomások (korlát 6)
  org: 'c' | 'g';                                    // szereposztásból vagy sorsolva
}
export interface Old { i: Rid; n: string; b: number; d?: number; fam: Hid; pa?: Rid[]; pid?: Pid; car: [number, string, string?][] }  // legfeljebb 3 állomás
/**
 * `pt`: a befolyás öt része: vagyon, munkahelyek, tisztségek, média, kapcsolatok; `pk`: eddigi legnagyobb érték; `low`: a küszöb alá kerülés napja.
 * `bg`: a névsorból összevonással kikerült, tehát névtelenül tovább élő családtagok vagyona (ezer dollár) és más családokhoz fűződő kapcsolatainak összege; `hy`: a januári befolyás két jelben évente, az utolsó sor az `S.y` utolsó sorának éve.
 */
export interface House { n: string; inf: number; pt: number[]; pk: number; since: number; low?: number; bg?: [number, number]; hy?: string }
/** `o`: tulajdonosok és hányaduk (összegük 1; `x`: külső tulajdonos); létszám, tőke, adósság (ezer dollár), minőség 0…1, eredményhányad; `loc` −1: a településen. */
export interface Firm { n: string; s: Sector; o: [Rid | 'x', number][]; e: number; k: number; d: number; z: number; m: number; since: number; loc: number; org: 'c' | 'g' }
/** `until` 0: határozatlan idejű megbízás; `h` '' : betöltetlen. */
export interface Seat { h: Rid | ''; since: number; until: number; by: 'el' | 'app' | 'start' | 'user'; m?: number }
export interface Cand { r: Rid; pa: PartyId | ''; mv?: number; m: number; inc?: 1 }
export interface Town { tau: number; res: number; debt: number; sp: number[]; ql: number[]; ap: number; ord: number[] }
export interface School { n: number; q: number; lv: number; ten: number; open: 0 | 1 }
export interface Eco { inc: number; un: number; ub: number; P: number; H: number; vac: number; av: number; dp: number }
export interface Media { f: Fid | ''; reach: number; att: number }
export interface Safety { q: number; load: number }
export interface Pop { sh: number; age: number[]; grad: number; dl: number; top: [PartyId, PartyId] }
export interface Movement { i: number; n: string; h: Rid; pos: number[]; m: Rid[]; since: number; w: number; pa?: PartyId; /** a településen kívüli szervezet kiépültsége (0…1); hiányzik, amíg nincs */ og?: number }
/** `c`: elnökválasztásnál az első helyen álló párt aránya a megyében (a két vezető párt szavazataiból). */
export interface TownResult { d: number; of: string; s: [Rid | PartyId | '', number][]; to: number; m: number; c?: number }
export interface FicEntry { d: number; k: string; t: string; why: string[]; r?: Rid[]; b?: Fid[]; wt: number; pre?: 1; src: 'sim' | 'user' }

// ---------------------------------------------------------------- a környezet
/** Érték és adatállapota: dokumentált, modellbecslés, szimulált. */
export interface EnvVal { v: number; k: 'doc' | 'est' | 'sim' }
export interface TownVote { id: string; v: number; pa: PartyId | ''; pos?: readonly number[]; inc?: 1 }
export interface Env {
  /** az év; növekedés, munkanélküliség és évi változása, országos lakásár-változás, reáljövedelem növekedése */
  y: number; g: EnvVal; u: EnvVal; hou: EnvVal; rinc: EnvVal;
  /** szakpolitika 0 bal … 1 jobb, változás a felépítéshez (`S.base`) képest: szövetségi és tagállami adó, oktatás, munkaügy, jólét, tagállami igazságügy */
  taxF: number; taxS: number; eduF: number; eduS: number; labF: number; welF: number; jusS: number;
  /** tagállami társaságiadó-teher és önkormányzati támogatás változása; késedelmes tagállami költségvetés; helyi adókorlát; szövetségi leállás; vándorlás (ezrelék/év) */
  cor: number; aid: number; late: boolean; capped: boolean; shut: boolean; mig: number;
  /** a befogadó megye log-esélye a pártpár első tagja javára */
  margin: EnvVal;
  /** a megye mostani pártpárja; ha a két hely felcserélődött, a politikai eltérés (`S.z.dl`) előjele fordul; hiányzik: a tárolt pár marad */
  top?: [PartyId, PartyId];
  vote(of: TownOffice, c: TownVote[], key: string, day: number): { s: number[]; to: number };
}
/** Egy lépés közös bemenete; lépésenként egyszer készül. `pre`: előtörténet (a kezdőnap előtti lépés). */
export interface Ctx { us: UsState; S: FicState; day: number; y: number; m: number; env: Env; pre: boolean }
/** Világ létrehozásakor adható beállítás: a szereposztás azonosítója, a befogadó megye FIPS-kódja, a nyitó helyzet eltolása években. */
export interface FicOpts { id: string; host?: string; shift?: number }

// ---------------------------------------------------------------- a fájlok között átadott kimenetek és függvényalakok
// életpálya (fiction-life.ts)
export interface LifeOut { founders: { r: Rid; s: Sector; k: number }[]; public: Rid[]; dead: Rid[]; moved: Rid[]; spend: number }
export type ResidentInit = Partial<Res> & { b: number; sx?: 0 | 1 };
export type NewResident = (c: Ctx, key: string, o: ResidentInit) => Rid | null;
export type LifeMonth = (c: Ctx, posts: number[]) => LifeOut;
export type OnDeath = (c: Ctx, rid: Rid) => { shares: [Fid, number][] };
export type CtxStep = (c: Ctx) => void;                                  // tiesMonth, influenceYear, driftYear, foldPeople, popMonth, council
export type GuardianOf = (c: Ctx, child: Rid) => Rid | '';
// gazdaság (fiction-eco.ts)
/** `owed`: a `shares` hányadaiból melyiknek a vételára illet kiskorú örököst (az öröklés kimenete); hiányzik: nincs ilyen. */
export interface EcoIn { founders: LifeOut['founders']; shares: [Fid, number][]; owed?: [Fid, number, Rid][]; permits: number; tau: number }
export interface EcoOut { posts: number[]; newFounder: { s: Sector; k: number; key: string }[]; closed: Fid[]; lost: number; rev: number }
export type EcoMonth = (c: Ctx, x: EcoIn) => EcoOut;
export type ShareOf = (S: FicState, h: Hid) => { wealth: number; jobs: number; media: number };
export type AddFirm = (c: Ctx, o: { n: string; s: Sector; own: [Rid | 'x', number][]; k: number }) => Fid | null;
export type CloseFirm = (c: Ctx, b: Fid, why: string[]) => void;
// település (fiction-town.ts)
export type NextTown = (of: TownOffice, after: number) => { day: number; start: number };
export type TownDay = (c: Ctx, kind: FicState['cal'][number][1], key: string) => void;
export type TownMonth = (c: Ctx, x: { rev: number }) => void;
export type DatesYear = (c: Ctx, next: NextTown) => void;
export type Declare = (c: Ctx, rid: Rid, of: TownOffice) => string | null;
export type Vacate = (c: Ctx, of: TownOffice, why: string[]) => void;
export type SetSeat = (c: Ctx, of: TownOffice, rid: Rid | '', by: Seat['by'], until: number) => void;
export type OfficeWeight = (S: FicState, us: UsState, h: Hid) => number;
// híd a motorhoz (fiction-bridge.ts); csak ez, az összekötő és a parancsok kapnak `World`-öt
export interface SyncOut { won: [Rid, OfficeKey][]; lost: Rid[]; dead: Rid[]; drafted: Rid[] }
export type ProxyOf = (S: FicState, us: UsState, of: TownOffice) => OfficeKey;
export type PersonOf = (w: World, S: FicState, rid: Rid) => Pid | null;
export type SyncPeople = (w: World, c: Ctx) => SyncOut;

// ---------------------------------------------------------------- pályaállomások
/**
 * Pályaállomás írása; a modul minden fájlja ezt használja. Tele listánál előbb a lakóhely, a tanulmány vagy a nyugdíj állomása enged helyet, azután a legrégebbi olyan sor, amely nem az első, nem választás és nem a közéleti belépés
 * (a `P` állomásból tudja az életpálya, hogy a lakó már belépett a közéletbe), végül a második sor.
 */
export function station(r: Res | undefined, day: number, ev: string, of?: string): void {
  if (!r) return;
  if (r.car.length >= CAR_MAX) { let i = r.car.findIndex((x) => 'MHDR'.includes(x[1])); if (i < 0) i = r.car.findIndex((x, k) => k > 0 && x[1] !== 'E' && x[1] !== 'P'); if (i < 0) i = 1; r.car.splice(i, 1); }
  r.car.push(of === undefined ? [day, ev] : [day, ev, of]);
}

// ---------------------------------------------------------------- életkor, felkészültség, vonások
/** Betöltött évek száma az adott napon (a születésnap előtt eggyel kevesebb; születés előtt negatív). */
export function ageOf(r: Pick<Res, 'b'>, day: number): number {
  return Math.floor((ymdNo(day) - ymdNo(r.b)) / 10000);
}
/** A nap naptári száma (ééééhhnn), a nap tiszta függvénye: a lakók születésnapja minden lépésben újra kell. */
const DAYS = new Map<number, number>();
function ymdNo(day: number): number { let v = DAYS.get(day); if (v === undefined) { if (DAYS.size > 4000) DAYS.clear(); const t = ymd(day); DAYS.set(day, (v = t.y * 10000 + t.m * 100 + t.d)); } return v; }
/** A 18. születésnap. (Február 29-i születésnél a nem szökőévi március 1.) */
export function adultDay(r: Pick<Res, 'b'>): number { const a = ymd(r.b); return dayOf(a.y + ADULT, a.m, a.d); }
/** Tényleges szakmai felkészültség: a tárolt hajlam a 25. évig fokozatosan érvényesül; mindenkire ugyanaz a képlet. */
export const compEff = (comp: number, age: number): number => comp * clamp(COMP_LO + (1 - COMP_LO) * (age - COMP_FROM) / COMP_YEARS, COMP_LO, 1);
/** Vonásérték (0…1) egy jelben. */
export const signOf = (x: number): string => A64[Math.round(clamp(x, 0, 1) * 63)];
/** Az első hét vonást és az irányt a motor személye viszi, amint van ilyen; a modul hét vonása mindig a lakóé. */
export function trait(us: UsState, r: Res, k: number): number {
  const p = k < 7 && r.pid !== undefined ? us.ppl.a[r.pid] : undefined; return get1(p ? p.g : r.g, k) / 63;
}
const last7 = (us: UsState, r: Res, from: number, n: number): number[] => {
  const p = r.pid !== undefined ? us.ppl.a[r.pid] : undefined, g = p ? p.g.slice(7) : r.o, o: number[] = [];
  for (let i = 0; i < n; i++) o.push(g.length === 7 ? get1(g, from + i) / 63 : 0.5); return o;
};
/** Saját irány (4 tengely, 0…1); amíg nincs kisorsolva: 0,5. */
export const posOf = (us: UsState, r: Res): number[] => last7(us, r, 0, 4);
/** Saját stílus (3 érték, 0…1). */
export const styOf = (us: UsState, r: Res): number[] => last7(us, r, 4, 3);
/** Gyermek vonásai (14 jel) a szülők jeleiből; a hiányzó vagy üres szülői jelsor 0,5-nek számít. Az `rng` 14 normális sorsolást ad. */
export function childSigns(rng: Rng, parents: readonly string[]): string {
  const p = parents.filter((g) => g.length === 14); let s = '';
  for (let k = 0; k < 14; k++) {
    let m = 0.5; if (p.length) { m = 0; for (const g of p) m += get1(g, k) / 63 / p.length; }
    s += signOf(clamp(KID_PAR * m + (1 - KID_PAR) * rng.n(0.5, KID_SD), KID_EDGE, 1 - KID_EDGE));
  }
  return s;
}

// ---------------------------------------------------------------- kapcsolatok
/** Az azonosító sorszáma (`n12` → 12). */
export function numId(id: string): number { let v = 0; for (let i = 1; i < id.length; i++) v = v * 10 + id.charCodeAt(i) - 48; return v; }
// Segédadatok a tárakhoz (lakók, cégek, kapcsolatok). Soha nem kerülnek az állapotba: a tárhoz (`S.r`, `S.b`, `S.t`) kötött gyorsítótárak, amelyek betöltött vagy másolt világnál üresen indulnak.
// Érvényesség: a modul eseménykezelői és parancsai közben (`within`) a tárak kulcsait kizárólag a modul írja, és minden írója jelzi (`touchIds`, `putTie`, `cutTie`), ezért ott az első ellenőrzés a kezelő végéig szól.
// Kezelőn és parancson kívül (megjelenítő, mérőprogram, teszt) minden kérés újra összeveti a tárat a segédadattal, így a közvetlen írás sem ad elavult eredményt.
let RUN = 0, DEPTH = 0;
/** Egy eseménykezelő futtatása: a tárak segédadatai a végéig újbóli összevetés nélkül érvényesek. Egymásba ágyazható. */
export function within<X>(f: () => X): X { if (DEPTH++ === 0) RUN++; try { return f(); } finally { DEPTH--; } }
/** Az utoljára lefutott kezelő vagy parancs sorszáma, 0, amíg egy is fut: a modul állapotát csak azok írják, ezért azonos, nem nulla szám mellett az állapot nem változott. */
export const runNo = (): number => (DEPTH > 0 ? 0 : RUN);
/** A személyt létrehozó vagy törlő függvények jelzése, ha kezelőn kívül hívták őket (teszt, mérőprogram). */
export const wrote = (): void => { if (DEPTH === 0) RUN++; };
interface Ids { raw: readonly string[]; ids: readonly string[]; at: number; res?: Res[] }
const IDS = new WeakMap<object, Ids>();
function idsIn(o: object): Ids {
  const h = IDS.get(o); if (h && DEPTH > 0 && h.at === RUN) return h;
  const k = Object.keys(o); if (h && h.raw.length === k.length) { let i = 0; while (i < k.length && k[i] === h.raw[i]) i++; if (i === k.length) { h.at = RUN; delete h.res; return h; } }
  const n: Ids = { raw: k, ids: keys(o), at: RUN }; IDS.set(o, n); return n;
}
/** Egy tár kulcsai a `keys` rendjében. A visszaadott tömb közös: a hívó nem módosíthatja; kulcs felvétele vagy törlése után új tömb készül, a régi változatlan marad. */
export const idsOf = (o: object): readonly string[] => idsIn(o).ids;
/** Egy tár kulcsai a felvétel sorrendjében (a `for … in` rendje); a tömb közös, mint az `idsOf`-é. */
export const rawOf = (o: object): readonly string[] => idsIn(o).raw;
/** A lakók az `idsOf(S.r)` sorrendjében, egyetlen kereséssel: a havi lépés több tucatszor járja be a névsort. A tömb közös, mint a kulcsoké. */
export function resOf(S: FicState): readonly Res[] {
  const h = idsIn(S.r); if (h.res) return h.res; const o: Res[] = []; for (const i of h.ids) o.push(S.r[i]); return (h.res = o);
}
/** A tár (lakók, cégek) egy kulcsának felvétele vagy törlése után hívandó. */
export function touchIds(o: object): void { const h = IDS.get(o); if (h) h.at = 0; }
/** A kapcsolat kulcsa: a kisebb sorszámú lakó áll elöl. */
export const tieKey = (a: Rid, b: Rid): string => ((a.length === b.length ? a < b : a.length < b.length) ? a + '|' + b : b + '|' + a); // a sorszámok rendje: rövidebb szám kisebb, egyforma hosszúnál a jelek rendje
/** Egy kapcsolat felbontva: a két lakó és sorszámuk, a kulcs, a tárolt sor. */
export interface Edge { a: Rid; b: Rid; x: number; y: number; k: string; e: FicState['t'][string] }
const EDGES = new WeakMap<object, { at: number; m: Map<string, Edge> }>();
/** A lakó szövege mezőnévként előállítva: így a névsor keresése gyorsabb. */
const edgeOf = (k: string, e: Edge['e']): Edge => { const i = k.indexOf('|'), [a, b] = Object.keys({ [k.slice(0, i)]: 0, [k.slice(i + 1)]: 0 }); return { a, b, x: numId(a), y: numId(b), k, e }; };
/** Minden kapcsolat a tár sorrendjében, kulcs szerint. A térkép közös, és a `putTie`, `cutTie` helyben vezeti (bejárás közbeni törlés is szabad); a hívó közvetlenül nem módosíthatja. */
export function edgesOf(S: FicState): ReadonlyMap<string, Edge> {
  const t = S.t, h = EDGES.get(t); if (h && DEPTH > 0 && h.at === RUN) return h.m; const ks = Object.keys(t), old = h?.m, m = new Map<string, Edge>();
  for (const k of ks) { const q = old?.get(k); if (q) { q.e = t[k]; m.set(k, q); } else m.set(k, edgeOf(k, t[k])); } EDGES.set(t, { at: RUN, m }); return m;
}
/** Kapcsolat sorának írása, illetve törlése a tárból és a felbontott listából: a modul minden fájlja ezt használja. */
export function putTie(S: FicState, k: string, e: Edge['e']): void { S.t[k] = e; const m = EDGES.get(S.t)?.m; if (!m) return; const q = m.get(k); if (q) q.e = e; else m.set(k, edgeOf(k, e)); }
export function cutTie(S: FicState, k: string): void { delete S.t[k]; EDGES.get(S.t)?.m.delete(k); }
/** Kapcsolat erőssége −1…1; 0, ha nincs. */
export const getTie = (S: FicState, a: Rid, b: Rid): number => S.t[tieKey(a, b)]?.[1] ?? 0;
/** Tárolt fajták: `p` pár, `c` társtulajdonos, `s` iskolai barátság; '' ha nincs. */
export const tieKinds = (S: FicState, a: Rid, b: Rid): string => S.t[tieKey(a, b)]?.[0] ?? '';
/** A lakó kapcsolatai (a másik fél, a tárolt sor), a kulcsok rendjében. */
export function tiesOf(S: FicState, a: Rid): [Rid, FicState['t'][string]][] {
  const o: [Rid, FicState['t'][string]][] = [];
  const L: Edge[] = []; for (const q of edgesOf(S).values()) if (q.a === a || q.b === a) L.push(q); L.sort((p, q) => (p.k < q.k ? -1 : 1)); for (const q of L) o.push([q.a === a ? q.b : q.a, q.e]);
  return o;
}
/**
 * Kapcsolat írása (−1…1 közé vágva, kerekítve). `kind`: a tárolt fajták teljes új jelsora; ha hiányzik, a meglévő marad. `since`: a nap, amikor mindketten nagykorúak lettek; ha hiányzik, a meglévő marad.
 * Nulla erősségű, fajta nélküli kapcsolat törlődik. Új kapcsolatnál a fejenkénti és a teljes korlátot itt tartjuk: a leggyengébb fajta nélküli kapcsolat enged helyet; ha az új a gyengébb, nem kerül be.
 * A kiskorúak szabályát (nem negatív, új kapcsolat csak kiskorúak között) a hívó tartja, mert a napot ő ismeri.
 */
export function setTie(S: FicState, a: Rid, b: Rid, v: number, kind?: string, since?: number): void {
  if (a === b) return; const k = tieKey(a, b), old = S.t[k], x = r4(clamp(v, -1, 1)), kd = kind ?? old?.[0] ?? '', day = since ?? old?.[2];
  if (x === 0 && kd === '') { cutTie(S, k); return; }
  if (!old) { const out = [weakest(S, a, x, kd), weakest(S, b, x, kd), weakest(S, '', x, kd)]; if (out.includes(null)) return; if (out[0] || out[1]) out[2] = ''; for (const o of out) if (o) cutTie(S, o); }
  putTie(S, k, day === undefined ? [kd, x] : [kd, x, day]);
}
/** Új kapcsolat helye (`id` '' : a teljes tár): '' = van hely; kulcs = ennek kell törlődnie; `null` = az új nem fér be. */
function weakest(S: FicState, id: Rid | '', v: number, kd: string): string | null {
  let n = 0, w = Infinity, at = '';
  const m = edgesOf(S); if (id === '' && m.size < FCAPS.ties) return '';
  for (const q of m.values()) {
    if (id !== '' && q.a !== id && q.b !== id) continue;
    n++; if (q.e[0] !== '') continue; const d = Math.abs(q.e[1]); if (d < w || (d === w && q.k < at)) { w = d; at = q.k; } // egyenlőségnél a kisebb kulcs
  }
  if (n < (id === '' ? FCAPS.ties : FCAPS.per)) return '';
  return at === '' || (kd === '' && w >= Math.abs(v)) ? null : at;
}

// ---------------------------------------------------------------- rokonság
const paOf = (S: FicState, i: Rid): readonly Rid[] => S.r[i]?.pa ?? S.a.find((o) => o.i === i)?.pa ?? [];
/** A lakó, a szülei és a nagyszülei. A tárolt `gp` az archívum törlése után is teljes. */
function near(S: FicState, i: Rid): Set<Rid> {
  const o = new Set<Rid>([i]), pa = paOf(S, i); for (const p of pa) { o.add(p); for (const g of paOf(S, p)) o.add(g); }
  for (const g of S.r[i]?.gp ?? []) o.add(g); return o;
}
/** Rokonok-e: közös azonosító két nemzedéken belül, vagy egyikük a másik felmenője (távolabbi felmenőt az ismert szülői láncon keres). */
export const kin = (S: FicState, a: Rid, b: Rid): boolean => a === b || kinTo(S, a)(b);
/** Ugyanez egy lakóhoz mérve sok másikra: a saját felmenőit egyszer keresi ki. A visszaadott függvény a pillanatnyi állapotra szól. */
export function kinTo(S: FicState, a: Rid): (b: Rid) => boolean {
  const A = near(S, a); return (b) => { if (a === b) return true; const B = near(S, b); for (const i of B) if (A.has(i)) return true; return above(S, a, B) || above(S, b, A); };
}
/** Eléri-e a felmenői lánc a `who` lakót az `of` halmazból indulva. */
function above(S: FicState, who: Rid, of: ReadonlySet<Rid>): boolean {
  let seen: Set<Rid> | undefined; const q = [...of]; // a halmaz másolata csak az első új felmenőnél készül el
  for (let i = 0; i < q.length; i++) for (const L of [paOf(S, q[i]), S.r[q[i]]?.gp]) if (L) for (const p of L) { if (p === who) return true; if (!(seen ?? of).has(p)) { (seen ??= new Set(of)).add(p); q.push(p); } }
  return false;
}

// ---------------------------------------------------------------- jogosultság
export type HoldKind = 'job' | 'firm' | 'office' | 'cand' | 'partner' | 'list' | 'pid';
const HOLD_HU: Record<HoldKind, string> = { job: 'munkát', firm: 'céget', office: 'tisztséget', cand: 'jelöltséget', partner: 'párkapcsolatot', list: 'listatagságot', pid: 'közéleti pályát' };
/** Vállalhatja-e a lakó: `null` = igen, különben magyar szöveg. Ugyanez a függvény dönt a szimulációban és a parancsoknál. A motor személyazonosítója vagy ismeretlen azonosító soha nem felel meg. */
export function mayHold(S: FicState, rid: Rid, kind: HoldKind, day: number): string | null {
  const r = Object.hasOwn(S.r, rid) ? S.r[rid] : undefined; if (!r) return 'Nincs ilyen élő, névvel követett lakó.';
  const age = ageOf(r, day), min = kind === 'partner' ? PARTNER_AGE : ADULT;
  if (age < min) return `${min} éves kor alatt nem vállalhat ${HOLD_HU[kind]}.`;
  if (kind === 'office' && r.loc >= 0) return 'Települési tisztséget csak helyben élő lakó viselhet.';
  return null;
}

// ---------------------------------------------------------------- közéleti helyzet
/** Van-e a lakónak folyamatban lévő közéleti szerepe: tisztség, megválasztás hivatalba lépés előtt, jelöltség, listatagság, településen túli tisztség. */
export function hasRole(S: FicState, rid: Rid): boolean {
  for (const o in S.of) if (S.of[o].h === rid) return true; for (const o in S.cd) for (const k of S.cd[o]) if (k.r === rid) return true; for (const x of S.cal) if (x[1] === 'seat' && x[2].split('|')[1] === rid) return true;
  return S.r[rid]?.ek !== undefined || S.mv.some((m) => m.h === rid || m.m.includes(rid));
}
/**
 * Részt vesz-e a lakó a közéletben, vagyis dönthet-e újabb indulásról: szerepe van, vagy belépett, és azóta nem került ki (`Res.pv`), és a motor személye sem vonult vissza.
 * Aki kikerült, az életpálya `public` eseményével térhet vissza (fiction-life.ts). Az indulási döntés (híd) ezt a függvényt kérdezi.
 */
export function inPublic(us: UsState, S: FicState, rid: Rid): boolean { const r = S.r[rid]; return r !== undefined && (hasRole(S, rid) || entered(us, r)); }
/** Ugyanez a helyi szerepek (tisztség, jelöltség, lista) nélkül: belépett, és azóta nem került ki, vagy a településen túl visel tisztséget. */
export function entered(us: UsState, r: Res): boolean {
  if (r.ek !== undefined) return true; if (r.pv !== undefined) return false;
  if (r.pid !== undefined) return us.ppl.a[r.pid] !== undefined && us.ppl.a[r.pid].out === undefined; return r.car.some((x) => x[1] === 'P' || ('KEA'.includes(x[1]) && x[2]?.[0] === 'F'));
}
/** Volt-e már közéleti szereplő. */
export const wasPublic = (r: Res): boolean => r.pv !== undefined || r.pid !== undefined || r.car.some((x) => x[1] === 'P');

// ---------------------------------------------------------------- krónika
/** A krónika eseményfajtáinak zárt listája; `kid`: 18 év alatti lakó is szerepelhet benne (gyermek érkezése, költözés). Csak olyan fajta áll itt, amelyet valamelyik mechanizmus ír. */
export const FIC_KINDS: Readonly<Record<string, { hu: string; kid?: 1 }>> = {
  birth: { hu: 'Gyermek érkezése', kid: 1 }, move: { hu: 'Költözés', kid: 1 }, back: { hu: 'Hazatérés', kid: 1 },
  couple: { hu: 'Élettársi kapcsolat' }, marry: { hu: 'Házasság' }, split: { hu: 'Különválás' }, study: { hu: 'Továbbtanulás' }, degree: { hu: 'Diploma' }, retire: { hu: 'Nyugdíj' }, death: { hu: 'Haláleset' }, heir: { hu: 'Öröklés' },
  tie: { hu: 'Kapcsolatok' }, house: { hu: 'Családok befolyása' },
  'firm.new': { hu: 'Cégalapítás' }, 'firm.end': { hu: 'Cég megszűnése' }, 'firm.sale': { hu: 'Cég eladása' }, 'firm.grow': { hu: 'Cég bővülése' }, 'firm.cut': { hu: 'Leépítés' },
  eco: { hu: 'Gazdaság' }, homes: { hu: 'Lakáspiac' }, pop: { hu: 'Népesség' },
  public: { hu: 'Belépés a közéletbe' }, run: { hu: 'Indulás választáson' }, elect: { hu: 'Választás' }, seat: { hu: 'Tisztségváltás' }, vacate: { hu: 'Megüresedett tisztség' }, appoint: { hu: 'Kinevezés' }, career: { hu: 'Tisztség a településen túl' },
  party: { hu: 'Pártválasztás' }, list: { hu: 'Helyi lista' }, council: { hu: 'Tanácsi döntés' }, budget: { hu: 'Költségvetés' }, tax: { hu: 'Helyi adó' }, ref: { hu: 'Helyi népszavazás' },
  board: { hu: 'Iskolaszéki döntés' }, vote: { hu: 'Országos választás helyi eredménye' },
  policy: { hu: 'Szövetségi vagy tagállami döntés hatása' }, region: { hu: 'Megye és térség' }, box: { hu: 'Homokozó-beavatkozás' },
};
/** Tiltott szótövek (szó eleji egyezés): a modul semmilyen szövege nem érinthet bűncselekményt, erőszakot, egészségi állapotot. */
export const FIC_BAD = /(?<![a-záéíóöőúüű])(?:gyilk|bűn|drog(?!éri)|kábítószer|bandá|banda|öngyilk|szekt[aá]|terhes|börtön)/i;
export interface FicLogIn { d: number; k: string; t: string; why: (string | [string, EnvVal])[]; r?: Rid[]; b?: Fid[]; wt: number; pre?: 1; src?: 'user' }

let nameGuard: ((text: string) => string | null) | null = null;
/** A valós nevek próbájának bekötése (`realNameIn` alakú függvény: a talált név vagy `null`). */
export const setNameGuard = (f: (text: string) => string | null): void => { nameGuard = f; };
const whyText = (x: string | [string, EnvVal]): string => (typeof x === 'string' ? x : x[1].k === 'est' ? x[0] + EST_MARK : x[0]);

/** Áll-e az összefűzött szövegben élő vagy archivált lakó neve. Az A–Z betűvel kezdődő nevek közül csak azt keresi, amelynek a kezdőbetűje előfordul (a szövegekben kevés a nagybetű). */
function nameIn(S: FicState, all: string): boolean {
  const c = all.replace(NOT_CAP, ''), hit = (n: string): boolean => { const k = n.charCodeAt(0); return (!(k >= 65 && k <= 90) || c.includes(n[0])) && all.includes(n); };
  for (const r of resOf(S)) if (hit(r.n)) return true; for (const o of S.a) if (hit(o.n)) return true; return false;
}
const NOT_CAP = /[^A-Z]+/g;
/** Hibátlan-e a bejegyzés minden szövege: a próbák egyszer futnak a szövegek elválasztójellel összefűzött sorára (az elválasztó sem névnek, sem szótőnek nem része). Hamisnál a szövegenkénti próba mondja meg az okot. */
function clean(x: FicLogIn, L: readonly string[], s: string): boolean {
  for (const t of L) if (t.length > LOG_CHARS) return false; if (nameGuard!(s) !== null || FIC_BAD.test(s)) return false;
  if (s.includes('{')) for (const h of s.matchAll(/\{([^}]*)\}/g)) { const p = /^r(\d+)$/.exec(h[1]); if (!p || x.r?.[Number(p[1])] === undefined) return false; } return true;
}
/** Miért nem írható be a bejegyzés; `null`: beírható. */
export function ficLogBad(S: FicState, x: FicLogIn): string | null {
  if (!nameGuard) throw new Error('ficLog: a valós nevek próbája nincs bekötve (setNameGuard; a fiction-data.ts betöltése beköti)');
  if (!Object.hasOwn(FIC_KINDS, x.k)) return 'ismeretlen eseményfajta: ' + x.k;
  if (!Number.isInteger(x.d) || !(x.wt > 0 && x.wt < Infinity)) return 'hibás nap vagy súly';
  if (x.why.length < 1 || x.why.length > LOG_WHY) return `${x.why.length} ok (1–${LOG_WHY} lehet)`;
  const why = x.why.map(whyText); for (const c of why) if (!/\d/.test(c)) return 'szám nélküli ok: ' + c;
  if (!x.t.trim()) return 'üres szöveg';
  const T1 = [x.t, ...why], all = T1.join('\u0001'), named = nameIn(S, all);
  if (named || !clean(x, T1, all)) for (const s of T1) {
    if (s.length > LOG_CHARS) return `${s.length} jel (legfeljebb ${LOG_CHARS})`;
    const n = nameGuard(s); if (n !== null) return 'valós személy neve: ' + n;
    const m = FIC_BAD.exec(s); if (m) return 'tiltott szótő: ' + m[0];
    // a cégeknek nincs archívuma: a megszűnt cég helyőrzője feloldhatatlan maradna, ezért a cég a nevével áll a szövegben
    for (const h of s.matchAll(/\{([^}]*)\}/g)) { const p = /^r(\d+)$/.exec(h[1]); if (!p || x.r?.[Number(p[1])] === undefined) return 'feloldhatatlan helyőrző: ' + h[0]; }
    if (named) { for (const i of rawOf(S.r)) if (s.includes(S.r[i].n)) return 'lakó neve helyőrző helyett'; for (const o of S.a) if (s.includes(o.n)) return 'lakó neve helyőrző helyett'; }
  }
  if (!FIC_KINDS[x.k].kid) for (const i of x.r ?? []) { const b = S.r[i]?.b ?? S.a.find((o) => o.i === i)?.b; if (b !== undefined && ageOf({ b }, x.d) < ADULT) return '18 év alatti lakó ilyen bejegyzésben nem szerepelhet'; }
  return null;
}
/**
 * A krónika egyetlen írója. Az ok szöveg, vagy [szöveg, környezeti érték]: becsült értéknél maga teszi hozzá a „(modellbecslés)” jelölést. A szövegben a lakó `{r0}`; a cég a nevével áll, mert megszűnése után nincs honnan feloldani (a `b` lista csak az élő cégre mutató hivatkozás).
 * Szabálysértésnél a tesztek szigorú módjában hibát dob, játékban eldobja a bejegyzést és növeli a `c.logBad` számlálót. Visszatérés: a bejegyzés benne van-e a krónikában
 * (hamis akkor is, ha a megtelt krónikából ő szorult ki).
 */
export function ficLog(S: FicState, x: FicLogIn): boolean {
  const bad = ficLogBad(S, x); if (bad !== null) { if (isStrict()) throw new Error('ficLog: ' + bad); S.c.logBad = (S.c.logBad ?? 0) + 1; return false; }
  const e: FicEntry = { d: x.d, k: x.k, t: x.t, why: x.why.map(whyText), wt: r4(x.wt), src: x.src ?? 'sim' };
  if (x.r?.length) e.r = [...x.r]; if (x.b?.length) e.b = [...x.b]; if (x.pre) e.pre = 1;
  S.L.push(e); if (e.pre && S.L.reduce((n, l) => n + (l.pre ?? 0), 0) > FCAPS.pre) drop(S, x.d, true); if (S.L.length > FCAPS.log) drop(S, x.d, false);
  return S.L.includes(e);
}
/** Választási eredmény felvétele. A korlát fölött a legrégebbi sor esik ki, de az utolsó `EL_PRES` elnökválasztás sora megmarad: a helyi választások évente több sort adnak, és különben kiszorítanák. */
export function putResult(S: FicState, x: TownResult): void {
  S.el.push(x); if (S.el.length <= FCAPS.el) return; let keep = EL_PRES, at = 0; const pres = new Set<TownResult>(); for (let i = S.el.length - 1; i >= 0 && keep > 0; i--) if (S.el[i].of === 'P') { pres.add(S.el[i]); keep--; } while (pres.has(S.el[at])) at++; S.el.splice(at, 1);
}
const EL_PRES = 4;
/** Egy archívumból is kikerült lakó neve a megjelenítésben. */
export const OLD_NAME = '(régebbi családtag)';
/** Egy bejegyzés szövege és okai a helyőrzők feloldásával. */
export function ficText(S: FicState, e: FicEntry): string[] {
  return [e.t, ...e.why].map((s) => s.replace(/\{r(\d+)\}/g, (h, n: string) => { const i = e.r?.[Number(n)]; return i === undefined ? h : S.r[i]?.n ?? S.a.find((o) => o.i === i)?.n ?? OLD_NAME; }));
}
/** A legkisebb `súly · e^(−kor/15 év)` értékű bejegyzés törlése (egyenlőségnél a legrégebben beírt). */
function drop(S: FicState, day: number, pre: boolean): void {
  let at = -1, lo = Infinity; S.L.forEach((l, i) => { if (pre && !l.pre) return; const v = l.wt * dexp((l.d - day) / (365.25 * LOG_TAU)); if (v < lo) { lo = v; at = i; } });
  if (at >= 0) S.L.splice(at, 1);
}
