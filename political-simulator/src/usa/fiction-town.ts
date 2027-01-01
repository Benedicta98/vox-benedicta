/**
 * A kitalált település közélete: tisztségek és választásaik, tanács, költségvetés, iskolák, közbiztonsági mutató, helyi sajtó, helyi listák (terv: D 6.6 településre eső része, 6.7, 6.9).
 *
 * Mezők, amelyeket csak ez a fájl ír: `S.g`, `S.s`, `S.m`, `S.q`, `S.of`, `S.cd`, `S.mv`, `S.cal`, `S.el`, a lakóknál az ismertség és a bizalom (`kn`, `tr`), a tisztséghez kötött pályaállomások,
 * valamint iskolák összevonásakor a tanulók iskolája (`Res.sc`) és a kinevezett rendőrfőnök, illetve igazgató munkahelye (`Res.j`).
 *
 * Pénz: a település költségvetésének egysége a nyitó évi bevétel (1 = a nyitó év bevétele); a jövedelmi szinthez viszonyított, tehát az országos növekedés önmagában semmit nem változtat rajta.
 * `S.g.res` tartalék és `S.g.debt` adósság ebben az egységben; `S.g.tau` az ingatlanadó kulcsa; `S.g.sp` a működési kiadás aránya négy területen (rendőrség, utak, közterek és közösségi terek, igazgatás), `S.g.ql` ezek minősége 0…1.
 * `S.g.ord` rendeletek: [építési engedélyek szorzója (1 = szokásos), vállalkozási szabályok szigora 0…1 (0,5 = szokásos), közös szolgáltatási szerződés a megyével 0/1].
 * A megye tisztségeiről, valós személyekről ez a fájl nem ír; az egyetlen kivétel a `REAL_LINES` zárt mondatlistája (D 10.3), amelyet a híd használhat.
 *
 * A motor személyei és a szavazás nem innen érhetők el: a szavazást az `env.vote`, minden mást a lépés bemenetéhez csatolt `Ctx.town` (`TownLink`) ad. Hiányzó függvénynél a modul saját, semleges megoldása lép be.
 */
import type { PartyId } from '../world/types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp, dlog, dpow, sigmoid } from '../core/dmath.ts';
import type { UsState } from './types.ts';
import { clamp, clamp01, keys, r4, rngFor } from './util.ts';
import { levelOf } from './office.ts';
import { countyCost } from './fiction-eco.ts';
import {
  ADULT, FCAPS, T, adultDay, ageOf, childSigns, compEff, ficLog, getTie, idsOf, rawOf, resOf, mayHold, num, pct, posOf, putResult, station, tiesOf, trait,
  type Cand, type Ctx, type FicLogIn, type FicState, type Hid, type Movement, type NewResident, type NextTown, type Res, type Rid, type Seat, type TownOffice, type TownVote,
} from './fiction-types.ts';

// ---------------------------------------------------------------- állandók (mind modellfeltevés)
/** Választott és kinevezett tisztségek; súlyuk a családok befolyásában, és a településen túli szintek súlya. */
export const ELECTED: readonly TownOffice[] = ['FM', 'FC-0', 'FC-1', 'FC-2', 'FC-3', 'FC-4', 'FC-5', 'FS-0', 'FS-1', 'FS-2', 'FS-3', 'FS-4', 'FJ'], APPOINTED: readonly TownOffice[] = ['FP', 'FH'];
const COUNCIL = ELECTED.slice(1, 7), BOARD = ELECTED.slice(7, 12);
const W_OFF: Readonly<Record<string, number>> = { FM: 1, FC: 0.35, FS: 0.2, FJ: 0.4 }, W_LEVEL: Readonly<Record<string, number>> = { L: 0.6, S: 0.8, F: 1 };
/** Jelentkezési határidő a választás előtt (nap), a jelöltek legnagyobb száma, megbízás hossza, ha a következő időpont nem ismert (év), választásonként megőrzött jelölt. */
const FILE_DAYS = 60, CAND_MAX = 6, TERM_YEARS = 4, KEEP_CAND = 5;
/** A szavazás modulbeli tagjai: ismertség, bizalom, kapcsolatok; a megbízás megítélésének hatása hivatalban lévőnél (a race.ts AP_GEN, AP_GEN_MAX értékével egyezik, a teszt ellenőrzi); helyi eltérés szórása; részvétel helyi sajtó nélkül. */
const V_KN = 0.8, V_TR = 0.5, V_NET = 0.15, AP_GEN = 0.008, AP_GEN_MAX = 0.15, V_SD = 0.2, TO_NOPRESS = -0.01;
/** Újraindulás: alap, törekvés, megítélés, életkor. */
const RUN_BASE = 1.4, RUN_AMB = 2, RUN_AP = 0.04, RUN_AGE = 68;
/** Kinevezés: nap a megüresedéstől, legfeljebb ennyi forduló után megbízott kerül a helyre; a pályázók pontszáma: felkészültség, feddhetetlenség, kapcsolat, szórás; kor; a kinevezettek felső korhatára. */
const APP_DAYS = 30, APP_TRIES = 2, A_COM = 1, A_INT = 0.6, A_TIE = 0.5, A_SD = 0.12, A_AGE = [30, 62], A_LAST = 68;
/** Testületi szavazás: az ügy haszna, kapcsolat az előterjesztővel, azonos párt vagy lista, a polgármester megítélése, saját gazdasági érdek; a tartózkodás feddhetetlenségi küszöbe; vétót felülíró igenek; a gazdasági irány súlya a telek- és vállalkozási ügyekben. */
const C_GAIN = 4, C_TIE = 1.2, C_SAME = 0.8, C_AP = 0.5, C_OWN = 2, C_INT = 0.5, OVERRIDE = 5, C_POS = 0.8;
/**
 * A vétó küszöbe: a testülettel való nyílt összeütközés ára a polgármester saját mérlegében. Korábban a vétó esélye a testületi igen-esély 0,5 alatti hiánya volt; mivel minden napirendre kerülő ügy haszna a nyomás miatt pozitív, és a jó
 * megítélés is az igent emelte, az idegen javaslatoknál ez az esély 600 szimulált év alatt összesen 0,2 vétót adott. Az új képlet várható gyakorisága évszázadonként néhány vétó (modellfeltevés, nincs dokumentált mérce).
 */
const V_BAR = 1.5;
/** Napirendi küszöb: ez alatt nincs ügy és nincs bejegyzés; ugyanaz az ügy ennyi nap után kerülhet újra elő (az igazgató személye és az iskolák összevonása később). */
export const PRESSURE = 0.15; const AGAIN = 360, AGAIN_HEAD = 1080, AGAIN_MERGE = 1440;
/** Nyomások szorzói: adó, kiadási arányok, telek és építés (ár, üresedés), vállalkozási szabályok, rendőrfőnök, szerződés, kötvény; iskolaszék: pénz, igazgató. A szorzók ügyenként a saját mutatójuk szokásos szórásához igazodnak, hogy ne csak az adó és a telkek kerüljenek napirendre; együtt az L7.1 sávjára hangolva (ügy az ülések 15–40%-án; feltevés, nem dokumentált adat). */
const P_TAX = 4, P_SHARE = 5, P_LAND = 3, P_VAC = 4.2, P_BIZ = 15.2, P_CHIEF = 5, P_DEAL = 2.85, P_BOND = 4.75, P_LEVY = 2, P_HEAD = 5.5;
/**
 * Iskola-összevonás: a nyomás szorzója a kisebb iskola állandóköltség-hányadának többletére (a többi szorzóhoz hasonlóan a mutató szokásos kilengéséhez igazítva), az összevonás társadalmi ára a szavazáson, és ennek többlete annál a
 * testületi tagnál, aki a kisebb iskola negyedében él. Szorzó nélkül a küszöbhöz 70 tanulónál kisebb iskola kellett volna; a legkisebb létszám 600 szimulált évben 93 volt.
 */
const P_MERGE = 4, MERGE_COST = 0.5, MERGE_HOME = 0.3;
/** Célértékek: közbiztonsági mutató és iskolai minőség (a nyitó, szokásos szint); az első változatban 0,5 és 0,45 állt, amelyet a mutatók 2400 szimulált évben sem értek el (modellfeltevés). */
const SAFE_AIM = 0.55, SCHOOL_AIM = 0.5;
/** A kinevezett vezetők szokásos felkészültsége: a pályázók közül kiválasztottaké átlagosan ennyi, ezért ehhez képest javít vagy ront a vezető a mutatón (mért érték a modellből, kerekítve). */
const HEAD_MID = 0.6;
/** Bevételi arányok a nyitó évben: ingatlanadó, támogatás, helyi forgalmi rész és díjak (összegük 1). */
const IN_PROP = 0.55, IN_AID = 0.18, IN_REST = 0.27;
/** Kiadási szükséglet területenként (összegük 1), a minőség válaszideje (év), a területek költségének ingadozása (a log szórása és időállandója években: időjárás, elhasználódás, beszállítói árak; nincs dokumentált mérce), súlya a megítélésben. */
const NEED: readonly number[] = [0.3, 0.3, 0.15, 0.25], Q_YEARS: readonly number[] = [1.5, 8, 4, 2.5], COST_SD = 0.18, COST_TAU = 5, W_QL: readonly number[] = [0.3, 0.3, 0.2, 0.2];
/** Adósság: évi kamat és törlesztés; tartalék felső és alsó határa az évi bevétel arányában, célértéke; az adóalap 1%-a a nyitó évi bevételben (a népszavazás nélküli hitel határa); egy kötvény összege és hatása az utakra; a legkisebb havi törlesztés. */
const DEBT_I = 0.035, DEBT_P = 0.06, RES_HI = 0.05, RES_LO = -0.045, RES_AIM = 0.03, DEBT_FREE = 0.458, BOND = 0.12, BOND_QL = 0.08, DEBT_MIN = 0.0002;
/** Adó: egy év alatti legnagyobb változás (log), helyi korlát melletti legnagyobb emelés, évközi változás; elutasított költségvetés csökkentése; a költségvetési szavazás napja (hónap, nap); az irány hatása a kívánt szolgáltatási szintre. */
const TAX_STEP = 0.05, TAX_CAP = 0.02, TAX_MID = 0.04, FAIL_CUT = 0.03, BUD_DAY = [11, 15], POS_WANT = 0.2, BUD_DUTY = 0.35;
/** Megítélés: szolgáltatások, adó, munkanélküliség, hírek, a bíróság terhe; válaszidő (év); új polgármesternél a semlegeshez közelítés. */
const AP_QL = 60, AP_TAX = 40, AP_UN = 80, AP_NEWS = 8, AP_LOAD = 3, AP_YEARS = 1.2, AP_NEW = 0.5;
/** Megyei szolgáltatási szerződés: az igazgatás szükséglete átlagos költségvetési helyzetű megyével (ezt a megye árszorzója, a `countyCost` módosítja), és a minőségi célja. */
const DEAL_NEED = 0.88, DEAL_QL = 0.95;
/** Iskola: a pénz összetétele (helyi, tagállami, szövetségi), politikai hatás, késedelem, beiratkozási arány, a nyitó iskolai költségvetés a település évi bevételében, válaszidő (év). */
const S_LEVY = 0.52, S_STATE = 0.4, S_FED = 0.08, S_EDUS = 0.4, S_EDUF = 0.5, S_LATE = 0.9, S_ENR = 0.985, S_SIZE = 0.5, S_YEARS = 4;
/** Iskolai minőség tagjai: igazgató, feszültség, jövedelem; betöltetlen igazgatói hely felkészültsége; feszültség: célja a pénzhiány szorzata, válaszidő (év), összevonás hatása. */
const S_HEAD = 0.25, S_TEN = 0.1, S_INC = 0.05, NO_HEAD = 0.35, TEN_GAP = 1.5, TEN_YEARS = 1, TEN_MERGE = 0.3;
/** Egy iskola állandó költsége tanulóban kifejezve, a költséghányad napirendi küszöbe (a kisebb iskolánál nagyjából 155 tanuló; az első változat 0,35-ös küszöbét a stabil népességű település iskolái nem érték el), hatása a pénz felhasználására; helyi iskolaadó: válasz a hiányra, legnagyobb lépés, népszavazás nélküli emelés (helyi korláttal). */
const S_FIX = 70, S_FIXMAX = 0.32, S_FIXEFF = 0.5, LEVY_GAIN = 1.1, LEVY_STEP = 0.08, LEVY_FREE = 0.04, LEVY_CAP = 0.02;
/** Közbiztonsági mutató: alap, rendőrség, vezető, munkanélküliség, üresedés; válaszidő (év); a bíróság terhe: a bíró felkészültsége, a tagállami igazságügyi politika teljes kilengése (szigorúbb szabály mellett több ügy jut a helyi bíróságra). */
const F_BASE = 0.55, F_POL = 0.25, F_CHIEF = 0.25, F_UN = 0.8, F_VAC = 0.15, F_YEARS = 2, VAC0 = 0.055, L_JUDGE = 0.2, L_JUS = 0.25, L_YEARS = 1, L_FREE = 0.6;
/** Sajtó: elérés, lap nélkül, átállás a hálózatra évente és legfeljebb; figyelem nyugalmi szintje, felezési ideje (hónap), lökései (verseny, hiány, cégzárás); ismertség havi növekedése, évi felejtése; tulajdonosi részrehajlás legfeljebb. */
const M_REACH = 0.7, M_NONE = 0.2, M_NET = 0.008, M_NETMAX = 0.35, M_NET0 = 2016, M_REST = 0.3, M_HALF = 3, M_RACE = 0.06, M_GAP = 0.05, M_SHUT = 0.03, KN_UP = 0.05, KN_DOWN = 0.05, M_SLANT = 0.1;
/** A bizalom évi közeledése a hivatali megítéléshez. */
const TR_YEARS = 3;
/** Népszavazás: közeli általános választás ablaka, különben a kiírás ideje (nap); alaparány és szorzók; csonk környezetben a szórás és a részvétel; visszahívás küszöbe és a kezdeményezés negyedévi esélye. */
const REF_NEAR = 200, REF_DAYS = 75, REF_TAX = 0.45, REF_LEVY = 0.5, REF_BOND = 0.52, REF_GAP = 1, REF_AP = 0.003, REF_SD = 0.05, REF_TO = 0.2, RC_AP = 25, RC_P = 0.3;
/**
 * Helyi listák. Az alapítás negyedévi esélye fokozatos: a törekvés és a vezetői készség többlete a település névvel követett felnőttjeihez mérve (középérték, lépték), és az ok: távolság a pártoktól (középérték, lépték) vagy az elvesztett
 * jelölések száma (időállandó). Feltétel a legalább `ML_TIES` egyetértő, erős kapcsolat. A csatlakozás esélye a listatagokhoz fűződő erős kapcsolatok számával nő, az irányok távolságával csökken. Végül a párttá válás feltételei.
 * Az első változat négy éles küszöböt kért egyszerre: az egyik szereposztásban 1000 év alatt egyszer sem teljesültek. Modellfeltevés, dokumentált mérce nincs.
 */
const ML_LEAD = 0.25, ML_LEAD_S = 0.07, ML_DIST = 0.18, ML_DIST_S = 0.03, ML_LOST = 2, ML_TIE = 0.35, ML_TIES = 3, ML_AGREE = 0.2, ML_AGREE_S = 0.04, ML_P = 0.1, ML_JOIN = 0.04, ML_JOIN_N = 2, ML_FAIL = 2, ML_SEATS = 3, ML_MEMB = 5, ML_MAX = 12;
/**
 * A lista településen kívüli szervezete: csak az a lista építi, amelynek a párttá váláshoz elég helye és tagja van; a teljes kiépülés időállandója (év) egy `ML_MEMB` tagú, közepes vezetőkészségű vezetővel, és a szervezet fogyása (év), ha a
 * feltételek nem állnak. Párttá akkor válhat, ha a település tagállami körzetében a várható támogatottsága eléri a jelöltállítás szintjét (`TownLink.reach`). Modellfeltevés, dokumentált mérce nincs; mérce: 25 év alatt legfeljebb minden ötödik lista (feltevés).
 */
const ML_SPREAD = 16, ML_FADE = 4;
/** Helyi listák választható nevei: semleges, a településre és személyre nem utaló alakok. */
const ML_NAMES = ['Közös Ügyek Listája', 'Településünk Listája', 'Két Negyed Listája', 'Helyi Lakók Köre', 'Szomszédok Listája', 'Főutca Kör', 'Folyóparti Kör', 'Lakossági Kerekasztal', 'Független Lakók Listája', 'Kisvárosi Lista'];

// ---------------------------------------------------------------- bővítések
/** A tisztség választási szabálya: pártjelöltes-e, van-e pártonkénti előválasztás, visszahívható-e a megválasztott. */
export interface TownRule { part: boolean; prim: boolean; recall?: boolean }
/** Kapcsolódás a modul más részeihez és a motorhoz; mindegyik elhagyható. A P5 egyszer állítja össze lépésenként. */
export interface TownLink {
  /** új, névvel követett lakó (fiction-life.ts); nélküle csak a meglévő lakók közül lehet választani */
  newResident?: NewResident;
  /** közéleti belépés jelöltségkor (a híd `person` függvénye hozza létre a motor személyét): `null` = rendben, különben magyar szöveg */
  enrol?: (c: Ctx, rid: Rid) => string | null;
  /** a lakó pártja; alapérték: a motor személyéé, személy nélkül '' */
  partyOf?: (c: Ctx, rid: Rid) => PartyId | '';
  /** a helyettes sor szabálya (`raceRules`); alapérték: polgármester és bíró pártjelöltes előválasztással, tanács pártjelöltes előválasztás nélkül, iskolaszék pártonkívüli */
  rule?: (of: TownOffice) => TownRule;
  /** népszavazási kérdés a befogadó megye szavazóival (`question`) */
  ask?: (c: Ctx, q: { base: number; key: string; day: number }) => { yes: number; to: number };
  /** a tagállamban élő pártok iránya (`statePos`); alapérték: az élő pártok országos iránya */
  parties?: (c: Ctx) => { id: PartyId; pos: readonly number[] }[];
  /** helyi listából tagállami párt (`canFound`, `found`, a tagok `setParty`); '' = nem lehetséges */
  foundState?: (c: Ctx, m: Movement) => PartyId | '';
  /** a lista várható támogatottsága a település tagállami körzetében a megadott kiépültségű szervezettel, és a jelöltállításhoz szükséges szint; hiányában a településen kívüli feltétel nem számít */
  reach?: (c: Ctx, m: Movement, spread: number) => { has: number; need: number };
}
/** A településhez tartozó kiegészítő állapot (elhagyható; az első lépés tölti ki). */
export interface TownMore {
  /** alapértékek az első lépésből: adókulcs, népesség, középiskolások, az ingatlanadón felüli saját bevétel (0: még nincs), állandóköltség-hányad, működési kiadás, adóalap */
  t0: number; p0: number; n0: number; r0: number; f0: number; o0: number; a0: number;
  /** az ingatlanadón felüli saját bevétel a kezdetihez képest; megszavazott évi működési kiadás; összes bevétel, összes kiadás, összes felvett és törlesztett hitel; ki nem fizetett támogatás; megelőlegezett iskolai pénz; hírek mérlege −1…1; az utolsó költségvetési év */
  rv: number; op: number; inn: number; out: number; bor: number; pay: number; owe: number; adv: number; nws: number; by: number;
  /** a tanulók megoszlása az iskolák között (összege 1); ügy → a legutóbbi szavazás napja; lakó → elvesztett jelölések; az utolsó tanácsi szavazás (1 igen, 0 nem); a következő lista sorszáma; a gazdaság cégmegszűnéseinek száma (`S.c` `eco.close`) az előző hónapban (a krónikából nem olvasható: onnan a kis súlyú bejegyzés kieshet) */
  ss: number[]; it: Record<string, number>; ln: Record<Rid, number>; vt: Record<Rid, 0 | 1>; nl: number; cl?: number;
  /** a négy terület költségének eltérése a szokásostól (log) */
  ks?: number[];
}
declare module './fiction-types.ts' { interface Town { x?: TownMore } interface Ctx { town?: TownLink } }

/** Valós személy által betöltött tisztségre utaló mondatok zárt listája (D 10.3): csak választási tények. */
export const REAL_LINES = ['A körzetben a hivatalban lévő képviselő {x}%-ot kapott.', 'A körzetben {x}% volt a részvétel.', '{r0} a hivatalban lévő képviselővel szemben indult; a különbség {x} százalékpont.'] as const;
/** A zárt lista egy mondata a számmal kitöltve. */
export const realLine = (i: 0 | 1 | 2, x: number): string => REAL_LINES[i].replace('{x}', num(x));

// ---------------------------------------------------------------- segédek
const popOf = (S: FicState): number => { let n = 0; for (const x of S.z.age) n += x; return n; };
const pupils = (S: FicState): number => Math.max(1, S_ENR * (0.2 * (S.z.age[2] ?? 0) + 0.6 * (S.z.age[3] ?? 0)));
const bump = (S: FicState, k: string, by = 1): void => { S.c[k] = (S.c[k] ?? 0) + by; };
const log = (c: Ctx, x: Omit<FicLogIn, 'd' | 'pre'>): boolean => ficLog(c.S, { d: c.day, ...(c.pre ? { pre: 1 as const } : {}), ...x });
const seated = (S: FicState, ofs: readonly TownOffice[]): Rid[] => { const o: Rid[] = []; for (const x of ofs) { const h = S.of[x]?.h; if (h && S.r[h] && !o.includes(h)) o.push(h); } return o; };
const at = (S: FicState, of: TownOffice): Res | undefined => (S.of[of]?.h ? S.r[S.of[of].h] : undefined);
const com = (c: Ctx, r: Res): number => compEff(trait(c.us, r, T.com), ageOf(r, c.day));
/** Nagykorú-e a napon: a naptári számítás csak a 18. születésnap néhány napos környezetében kell. */
const grown = (r: Res, day: number): boolean => { const d = day - r.b; return d > 6580 || (d > 6568 && ageOf(r, day) >= ADULT); };
const adults = (S: FicState, day: number): Rid[] => { const ids = idsOf(S.r), R = resOf(S), o: Rid[] = []; for (let k = 0; k < R.length; k++) { const r = R[k]; if (r.loc < 0 && grown(r, day)) o.push(ids[k]); } return o; };
/** A tisztség magyar megnevezése. */
export function officeHu(of: TownOffice): string {
  const n = Number(of.slice(3)) + 1; return of === 'FM' ? 'polgármester' : of === 'FJ' ? 'települési bíró' : of === 'FP' ? 'rendőrfőnök' : of === 'FH' ? 'iskolaigazgató' : of[1] === 'C' ? `a tanács ${n}. helye` : `az iskolaszék ${n}. helye`;
}
const ruleOf = (c: Ctx, of: TownOffice): TownRule => c.town?.rule?.(of) ?? { part: of[1] !== 'S', prim: of === 'FM' || of === 'FJ' };
const partyOf = (c: Ctx, rid: Rid): PartyId | '' => { if (c.town?.partyOf) return c.town.partyOf(c, rid); const p = c.S.r[rid]?.pid; return (p !== undefined ? c.us.ppl.a[p]?.p : '') ?? ''; };
const listOf = (S: FicState, rid: Rid): Movement | undefined => S.mv.find((m) => m.m.includes(rid));
/** Két irány távolsága: a négy tengely négyzetes átlagos eltérése. */
export function posDist(a: readonly number[], b: readonly number[]): number { let s = 0; for (let i = 0; i < 4; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / 4); }
/** Saját időpont felvétele a rendezett naptárba; azonos tétel csak egyszer állhat benne. */
function plan(S: FicState, day: number, kind: FicState['cal'][number][1], key: string): void {
  if (S.cal.some((x) => x[0] === day && x[1] === kind && x[2] === key)) return;
  let i = S.cal.length; while (i > 0 && (S.cal[i - 1][0] > day || (S.cal[i - 1][0] === day && S.cal[i - 1][1] + S.cal[i - 1][2] > kind + key))) i--;
  S.cal.splice(i, 0, [day, kind, key]);
}
const due = (S: FicState, kind: string, pre: string): FicState['cal'][number] | undefined => S.cal.find((x) => x[1] === kind && (x[2] === pre || x[2].startsWith(pre + '|')));

/** A tanulók megoszlása az iskolák között a létszámból. */
function splitOf(S: FicState): number[] { let n = 0; for (const s of S.s) n += s.n; return S.s.map((s) => r4(n > 0 ? s.n / n : 1 / S.s.length)); }
/** Az első lépéskor a nyitó állapotból rögzített alapértékek. */
function more(c: Ctx): TownMore {
  const S = c.S, g = S.g; if (g.x) return g.x; if (g.ord.length < 3) g.ord = [1, 0.5, 0];
  const p = Math.round(popOf(S)), op = r4(1 - g.debt * (DEBT_I + DEBT_P));
  return (g.x = { t0: g.tau, p0: p, n0: r4(pupils(S)), r0: 0, f0: r4(fixShare(S).avg), o0: op, a0: S.e.av, rv: 1, op, inn: 0, out: 0, bor: 0, pay: 0, owe: 0, adv: 0, nws: 0, by: 0, ss: splitOf(S), it: {}, ln: {}, vt: {}, nl: 1 });
}
/** Az iskolák állandóköltség-hányada: a legnagyobb nyitott egységé, és a tanulókkal súlyozott átlag. */
function fixShare(S: FicState): { max: number; at: number; avg: number } {
  let max = 0, i = -1, s = 0, n = 0; S.s.forEach((x, k) => { if (!x.open) return; const f = S_FIX / (S_FIX + x.n); if (f > max) { max = f; i = k; } s += f * x.n; n += x.n; }); return { max, at: i, avg: n > 0 ? s / n : 0 };
}
/** Évi bevétel a megadott adókulccsal, a nyitó évi bevétel egységében, és a részei. */
function income(c: Ctx, x: TownMore, tau = c.S.g.tau): { all: number; prop: number; aid: number } {
  const S = c.S, prop = IN_PROP * (tau / x.t0) * (S.e.av / x.a0), aid = IN_AID * Math.max(0, 1 + c.env.aid); return { all: prop + aid + IN_REST * x.rv, prop, aid };
}
/** Évi bevétel a jelenlegi adókulccsal (a tartalék arányaihoz és a megjelenítőnek). */
export const yearIncome = (c: Ctx): number => income(c, more(c)).all;
/** Működési szükséglet a semleges szolgáltatási szinthez. */
const needOp = (c: Ctx, x: TownMore): number => x.o0 * popOf(c.S) / x.p0 * (1 - NEED[3] * (1 - (c.S.g.ord[2] ? dealNeed(c) : 1)));
/** A szerződéses igazgatás szükséglete a saját ellátáshoz képest: jó helyzetű megyével olcsóbb. */
const dealNeed = (c: Ctx): number => clamp(DEAL_NEED * countyCost(c.us, c.S, c.pre), 0.6, 1.1);
const service = (S: FicState): number => { let s = 0; for (let i = 0; i < 4; i++) s += W_QL[i] * S.g.ql[i]; return s; };
/** A kívánt működési szinthez tartozó adókulcs (a polgármester iránya legfeljebb néhány százalékkal téríti el), és a különbség logaritmusa. */
function taxNeed(c: Ctx, x: TownMore): { tau: number; gap: number } {
  const S = c.S, m = at(S, 'FM'), I = income(c, x), want = needOp(c, x) * (1 + POS_WANT * (0.5 - (m ? posOf(c.us, m)[0] : 0.5))) + S.g.debt * (DEBT_I + DEBT_P) - (I.all - I.prop);
  const tau = clamp(S.g.tau * want / Math.max(1e-6, I.prop), 0.4 * x.t0, 3 * x.t0); return { tau, gap: dlog(tau / S.g.tau) };
}
/** Az építési engedélyek szorzója a gazdasági lépésnek (`EcoIn.permits`): a rendeletek és a szabályok szigora együtt. */
export const permitsOf = (S: FicState): number => r4((S.g.ord[0] ?? 1) * (1 - 0.3 * ((S.g.ord[1] ?? 0.5) - 0.5)));
/** A tanulónkénti pénz a nyitó szinthez viszonyítva (1 = nyitó szint): helyi, tagállami és szövetségi rész, a felhasználás hatékonyságával. */
export function pupilMoney(c: Ctx): number {
  const S = c.S, x = more(c), e = c.env, lv = S.s[0]?.lv ?? 1, levy = S_LEVY * lv * (S.e.av / x.a0) * x.n0 / pupils(S), st = S_STATE * Math.max(0, 1 + e.aid) * (1 - S_EDUS * e.eduS) * (e.late ? S_LATE : 1), fed = S_FED * (1 - S_EDUF * e.eduF);
  return Math.max(0.05, (levy + st + fed) * (1 + S_FIXEFF * (x.f0 - fixShare(S).avg)));
}
/** A tanulókkal súlyozott iskolai minőség. */
export function schoolQ(S: FicState): number { let s = 0, n = 0; for (const x of S.s) if (x.open) { s += x.q * x.n; n += x.n; } return n > 0 ? s / n : 0.5; }

// ---------------------------------------------------------------- tisztségek
/** A lakó egy szerepe véget ért: a nap a visszatérés esélyéhez kell. Amíg más szerepe van, a közéletben marad (`inPublic`). */
const leave = (c: Ctx, i: Rid): void => { const r = c.S.r[i]; if (r) r.pv = c.day; };
/**
 * Tisztség betöltése. Egy lakó egyszerre egy települési tisztséget visel: a korábbi megüresedik. Nem vállalhatót hibával utasít vissza (a hívó előbb a `mayHold`-ot kérdezi meg).
 * Üres `rid`: a hely betöltetlen lesz, a pótlást a `vacate` vagy a következő havi lépés írja ki.
 */
export function setSeat(c: Ctx, of: TownOffice, rid: Rid | '', by: Seat['by'], until: number): void {
  const S = c.S, s = S.of[of]; if (!s) throw new Error('ismeretlen települési tisztség: ' + of); if (rid !== '') { const bad = mayHold(S, rid, 'office', c.day); if (bad) throw new Error('setSeat: ' + bad); }
  const old = s.h, same = old === rid; if (!same && old) { station(S.r[old], c.day, 'X', of); leave(c, old); }
  if (rid !== '' && !same) for (const o of idsOf(S.of)) if (o !== of && S.of[o].h === rid) { S.of[o] = { ...S.of[o], h: '', since: c.day }; plan(S, c.day + APP_DAYS, 'app', o); }
  S.of[of] = { h: rid, since: same ? s.since : c.day, until, by }; if (rid === '' || same) return;
  const r = S.r[rid]; delete r.pv; station(r, c.day, by === 'app' ? 'A' : by === 'start' ? 'K' : 'E', of); if (APPOINTED.includes(of)) { r.j = 'p'; if (r.st !== 'a') r.st = 'a'; }
  if (of === 'FM') { S.g.ap = r4(S.g.ap + (50 - S.g.ap) * AP_NEW); bump(S, 'mayor'); } S.cal = S.cal.filter((x) => !(x[1] === 'app' && (x[2] === of || x[2].startsWith(of + '|'))));
}
/** Megüresedés: a hely betöltetlen lesz, a pótlás 30 napon belülre kerül a naptárba. */
export function vacate(c: Ctx, of: TownOffice, why: string[]): void {
  const S = c.S, s = S.of[of]; if (!s) throw new Error('ismeretlen települési tisztség: ' + of); const h = s.h;
  if (h) { station(S.r[h], c.day, 'X', of); leave(c, h); S.of[of] = { h: '', since: c.day, until: s.until, by: s.by }; S.cal = S.cal.filter((x) => !(x[1] === 'ref' && x[2] === 'recall|' + h)); bump(S, 'vacate'); if (why.length) log(c, { k: 'vacate', t: `Betöltetlenné vált: ${officeHu(of)}; eddigi betöltője {r0}.`, why, r: [h], wt: of === 'FM' ? 0.6 : 0.25 }); }
  if (!due(S, 'app', of)) plan(S, c.day + APP_DAYS, 'app', of);
}
/** Betölthető-e továbbra is: a kieső, elköltözött vagy a településen túli tisztséget viselő lakó helye megüresedik; a jelöltek és a listák is tisztulnak. */
function sweep(c: Ctx): void {
  const S = c.S, x = more(c);
  for (const of of idsOf(S.of)) {
    const h = S.of[of].h, r = h ? S.r[h] : undefined; if (!h) { const p = due(S, 'seat', of); if (!due(S, 'app', of) && !(p && p[0] - c.day < APP_DAYS)) plan(S, c.day + APP_DAYS, 'app', of); continue; }
    if (!r) vacate(c, of, ['a tisztség betöltője már nem szerepel a település követett lakói között (0 fő viseli a tisztséget)']);
    else if (r.loc >= 0) vacate(c, of, ['a tisztséghez helyi lakóhely kell; elköltözött lakó 0 települési tisztséget viselhet']);
    else if (r.ek) vacate(c, of, ['1 személy nem viselhet egyszerre települési és azon túli tisztséget']);
    else if (APPOINTED.includes(of) && (r.st === 'r' || ageOf(r, c.day) >= A_LAST)) vacate(c, of, [`a tisztség betöltője nyugdíjba ment, életkora ${ageOf(r, c.day)} év`]);
  }
  for (const of of keys(S.cd)) { for (const k of S.cd[of]) if (S.r[k.r] && S.r[k.r].loc >= 0) leave(c, k.r); S.cd[of] = S.cd[of].filter((k) => mayHold(S, k.r, 'cand', c.day) === null && S.r[k.r].loc < 0 && !S.r[k.r].ek); if (!S.cd[of].length) delete S.cd[of]; }
  for (const i of keys(x.ln)) if (!S.r[i]) delete x.ln[i]; for (const i of keys(x.vt)) if (!S.r[i]) delete x.vt[i];
  prune(c);
}
/** Betöltetlen helyek (a felépítés sorsolt lakókkal tölti be őket). */
export const openSeats = (S: FicState): TownOffice[] => idsOf(S.of).filter((o) => !S.of[o].h);
/** Minden üres hely betöltése a nyitó napon, sorsolt lakókkal (`by: 'start'`); a felépítés hívja. Visszaadja, ami üresen maradt. */
export function fillStart(c: Ctx, until: (of: TownOffice) => number): TownOffice[] {
  for (const of of openSeats(c.S)) { const a = applicants(c, of, c.day, true)[0], rid = a && take(c, of, a); if (rid) setSeat(c, of, rid, 'start', until(of)); } return openSeats(c.S);
}
/** A család tagjai által betöltött tisztségek súlya az összes név szerint ismert lakó tisztségeinek súlyához képest (0…1). A kinevezett rendőrfőnök és igazgató nem számít. */
export const officeWeight = (S: FicState, us: UsState, h: Hid): number => officeTable(S, us)(S, us, h);
/** Minden család súlya egyetlen bejárásból: a visszaadott függvény a pillanatnyi állapotra szól (mint a fiction-eco.ts `shareTable` függvénye). */
export function officeTable(S: FicState, us: UsState): typeof officeWeight {
  const own = new Map<Hid, number>(); let all = 0; const add = (i: Rid, w: number): void => { all += w; const h = S.r[i].fam; own.set(h, (own.get(h) ?? 0) + w); };
  for (const of of ELECTED) { const i = S.of[of]?.h; if (i && S.r[i]) add(i, W_OFF[of.slice(0, 2)]); }
  for (const i of idsOf(S.r)) { const r = S.r[i], k = r.pid !== undefined ? us.ppl.a[r.pid]?.of ?? r.ek : r.ek; if (k) add(i, W_LEVEL[levelOf(k)] ?? W_LEVEL.L); }
  return (_S, _us, h) => (all > 0 ? (own.get(h) ?? 0) / all : 0);
}

// ---------------------------------------------------------------- kinevezés
/** Az ellenjelölt nélküli győzelem oka: ilyenkor nincs szavazati különbség. */
export const ALONE = '1 jelölt volt, ellenjelölt nem indult';
interface App { r: Rid | ''; g: string; b: number; sc: number }
/** Legfeljebb két helyi lakó és egy sorsolt pályázó, pontszám szerint: felkészültség, feddhetetlenség, kapcsolat a döntéshozókkal. A sorsolt pályázó csak kinevezésekor kerül a névsorba (`take`). */
function applicants(c: Ctx, of: TownOffice, day: number, only = false): App[] {
  const S = c.S, deciders = [...seated(S, of === 'FH' || of[1] === 'S' ? BOARD : COUNCIL), ...(of === 'FP' && S.of.FM.h ? [S.of.FM.h] : [])], hold = new Set(idsOf(S.of).map((o) => S.of[o].h)), svc = APPOINTED.includes(of), L: App[] = [];
  const owner = new Set<string>(); if (svc) for (const b of rawOf(S.b)) for (const [i] of S.b[b].o) owner.add(i); for (const o in S.cd) for (const k of S.cd[o]) hold.add(k.r); for (const q of S.cal) if (q[1] === 'seat') hold.add(q[2].split('|')[1]);
  const score = (R: ReturnType<typeof rngFor>, cm: number, it: number, tie: number): number => A_COM * cm + A_INT * it + A_TIE * tie + R.n(0, A_SD);
  if (!only) for (const i of adults(S, day)) {
    const r = S.r[i], a = ageOf(r, day); if (hold.has(i) || r.ek || r.st === 'u' || i === S.me || a < A_AGE[0] || (svc && (r.st !== 'a' || a > A_AGE[1] || owner.has(i))) || (of === 'FJ' && r.edu < 3)) continue;
    let t = 0; for (const d of deciders) t += getTie(S, d, i) / deciders.length; L.push({ r: i, g: '', b: 0, sc: score(rngFor(c.us, 'fic:app', of + '/' + i, day), com(c, r), trait(c.us, r, T.int), t) + (svc && r.j === 'p' ? 0.1 : 0) });
  }
  L.sort((a, b) => b.sc - a.sc || (a.r < b.r ? -1 : 1)); L.length = Math.min(L.length, 2);
  if (c.town?.newResident) { const R = rngFor(c.us, 'fic:appnew', of, day), g = childSigns(R, []), b = day - Math.round(R.range(A_AGE[0] + 5, A_AGE[1] - 5) * 365.25), r = { g, b } as Res; L.push({ r: '', g, b, sc: score(R, compEff(trait(c.us, r, T.com), ageOf(r, day)), trait(c.us, r, T.int), 0) }); }
  return L.sort((a, b) => b.sc - a.sc || (a.r < b.r ? -1 : 1));
}
/** A pályázó azonosítója; a sorsoltnak itt készül el a lakóbejegyzése. */
function take(c: Ctx, of: TownOffice, a: App): Rid | null {
  // egy előbbi sorsolt pályázó felvétele a tele névsorból a helyi pályázót is kiszoríthatta
  if (a.r) return mayHold(c.S, a.r, 'office', c.day) === null ? a.r : null; const i = c.town?.newResident?.(c, `town/${of}/${c.day}`, { b: a.b, g: a.g, edu: of === 'FJ' ? 4 : 3, st: 'a', loc: -1, j: 'p' }) ?? null; return i !== null && mayHold(c.S, i, 'office', c.day) === null ? i : null;
}
/** Kinevezési nap: rendőrfőnök a polgármester jelölésére a tanács, igazgató az iskolaszék, megüresedett választott hely a testület döntésével. Az utolsó fordulóban a legjobb pályázó megbízottként kerül a helyre. */
function appoint(c: Ctx, of: TownOffice, tries: number): void {
  const S = c.S; if (!S.of[of] || S.of[of].h) return; const last = tries >= APP_TRIES, V = seated(S, of === 'FH' || of[1] === 'S' ? BOARD : COUNCIL), L = applicants(c, of, c.day);
  const put = (a: App, yes: number, no: number): boolean => {
    const rid = take(c, of, a); if (!rid) return false; setSeat(c, of, rid, 'app', APPOINTED.includes(of) ? 0 : S.of[of].until); bump(S, 'appoint');
    log(c, { k: 'appoint', t: `{r0} ${V.length && yes <= no ? 'megbízottként' : 'kinevezéssel'} betöltötte: ${officeHu(of)}.`, why: [`a testületben ${yes} igen és ${no} nem szavazat volt`, `${L.length} pályázó közül a felkészültsége ${num(com(c, S.r[rid]), 2)} a 0–1 közötti skálán`], r: [rid], wt: of === 'FM' ? 0.6 : APPOINTED.includes(of) ? 0.35 : 0.2 }); return true;
  };
  const res: [number, number][] = [];
  for (const a of L) {
    let yes = 0, no = 0; for (const m of V) { const p = sigmoid(C_GAIN * (a.sc - 0.75) + (a.r ? C_TIE * getTie(S, m, a.r) : 0) + 0.8); if (rngFor(c.us, 'fic:consent', `${of}/${m}/${a.r}`, c.day).f() < p) yes++; else no++; }
    if ((yes > no || !V.length) && put(a, yes, no)) return; res.push([yes, no]);
  }
  if (last) for (let i = 0; i < L.length; i++) if (put(L[i], ...res[i])) return;
  plan(S, c.day + APP_DAYS, 'app', `${of}|${Math.min(tries + 1, APP_TRIES)}`);
}

// ---------------------------------------------------------------- választások
/**
 * A választások idei időpontjai: `gen` tétel a szavazás napjára, `gen` `P|…` tétel a jelentkezés zárására, a költségvetés napja, a hivatalban lévők ciklusának vége. Újra hívható, ha a szabály vagy az időpont változik.
 * `next(of, after)` az `after` utáni első rendes választás napja és a megbízás kezdete. Ha a jelentkezés már lezárult, és a szavazás napja nem változott, a választás marad, ahogy van.
 */
export function datesYear(c: Ctx, next: NextTown): void {
  const S = c.S, end = dayOf(c.y + 1, 1, 1); more(c);
  for (const of of ELECTED) {
    const n = next(of, c.day), set = S.cal.find((x) => x[1] === 'gen' && x[2].startsWith(of + '|')); if (set && set[0] === n.day && !due(S, 'gen', 'P|' + of)) continue;
    const mine = (k: string): boolean => k.startsWith(of + '|') || k === 'P|' + of; S.cal = S.cal.filter((x) => !(x[1] === 'gen' && x[0] >= c.day && mine(x[2])));
    if (!due(S, 'seat', of) && n.start > c.day) S.of[of].until = n.start; if (!(n.day > c.day && n.day < end)) { if (n.day >= end) delete S.cd[of]; continue; }
    const m = next(of, n.day), until = m.day > n.day && m.start > n.start ? m.start : dayOf(ymd(n.start).y + TERM_YEARS, ymd(n.start).m, ymd(n.start).d);
    plan(S, n.day, 'gen', `${of}|${n.start}|${until}`); plan(S, Math.min(n.day - 1, Math.max(c.day + 1, n.day - FILE_DAYS)), 'gen', 'P|' + of);
  }
  budgetDay(c); fieldYear(c);
}
const budgetDay = (c: Ctx): void => { if (due(c.S, 'budget', '')) return; const d = dayOf(c.y, BUD_DAY[0], BUD_DAY[1]); plan(c.S, d >= c.day && more(c).by < c.y ? d : dayOf(c.y + 1, BUD_DAY[0], BUD_DAY[1]), 'budget', ''); };
/** Az idei választásokon újrainduló hivatalban lévők, és a helyi listák jelöltjei: minden tag a törekvése szerinti eséllyel vállalja, hogy a lista egy szabad helyre jelölje; a lista előbb a testületi helyekre állít jelöltet, és csak a maradék tagokból polgármestert. A többi lakó döntése a híd évi lépéséé, amely ugyanezt a `declare` függvényt hívja. */
function fieldYear(c: Ctx): void {
  const S = c.S;
  for (const of of ELECTED) {
    const h = S.of[of].h, r = h ? S.r[h] : undefined; if (!r || h === S.me || !due(S, 'gen', 'P|' + of) || due(S, 'seat', of)) continue;
    const p = sigmoid(RUN_BASE + RUN_AMB * (trait(c.us, r, T.amb) - 0.5) + RUN_AP * (S.g.ap - 50) * (of === 'FM' ? 1 : 0.5) - Math.max(0, ageOf(r, c.day) - RUN_AGE) / 4); if (rngFor(c.us, 'fic:rerun', of + '/' + h, c.y).f() < p) declare(c, h, of); // az évhez kötött sorsolás: az időpontok évközi újraszámolása ugyanazt a döntést adja
  }
  const open = [...ELECTED.slice(1), 'FM'].filter((of) => of !== 'FJ' && due(S, 'gen', 'P|' + of) && !(S.cd[of] ?? []).some((k) => k.mv !== undefined));
  for (const m of S.mv) for (const i of [...m.m].sort((a, b) => trait(c.us, S.r[b], T.lea) - trait(c.us, S.r[a], T.lea) || (a < b ? -1 : 1))) { if (!open.length) break; if (i === S.me || seated(S, ELECTED).includes(i) || rngFor(c.us, 'fic:listrun', i, c.y).f() >= sigmoid(RUN_AMB * (trait(c.us, S.r[i], T.amb) - 0.5))) continue; if (declare(c, i, open[0]) === null) open.shift(); }
}
/** Jelentkezés egy idei választott tisztségre; `null` = sikerült, különben magyar szöveg és változatlan állapot. */
export function declare(c: Ctx, rid: Rid, of: TownOffice): string | null {
  const S = c.S; if (!ELECTED.includes(of) || !S.of[of]) return 'Erre a tisztségre nem választással lehet kerülni.'; const bad = mayHold(S, rid, 'cand', c.day) ?? mayHold(S, rid, 'office', c.day); if (bad) return bad;
  const f = due(S, 'gen', 'P|' + of), r = S.r[rid], L = S.cd[of] ?? []; if (!f || f[0] < c.day) return 'Most nincs nyitott jelentkezés erre a tisztségre.';
  for (const o in S.cd) if (S.cd[o].some((k) => k.r === rid)) return 'Ezen a lakón már van folyamatban lévő jelöltség.'; if (r.ek) return 'Településen túli tisztség mellett nem indulhat helyi tisztségért.';
  if (of === 'FJ' && r.edu < 3) return 'A bírói tisztséghez főiskolai vagy egyetemi végzettség kell.'; if (L.length >= CAND_MAX) return `Erre a tisztségre legfeljebb ${CAND_MAX} jelölt indulhat.`;
  const no = c.town?.enrol?.(c, rid); if (no) return no; const m = listOf(S, rid), pa = m ? m.pa ?? '' : partyOf(c, rid), k: Cand = { r: rid, pa, m: r4(clamp01(0.05 * dlog(1 + Math.max(0, r.w)))) }; if (m) k.mv = m.i; if (S.of[of].h === rid) k.inc = 1;
  delete r.pv; (S.cd[of] ??= []).push(k); bump(S, 'cand'); if (k.inc) bump(S, 'inc.run');
  // csak a polgármesteri jelöltség kerül a krónikába; a többi helyé a választás bejegyzésében látszik
  if (of === 'FM') log(c, { k: 'run', t: `{r0} jelöltként indul: ${officeHu(of)}.`, why: [`törekvése ${num(trait(c.us, r, T.amb), 2)}, helyi ismertsége ${pct(r.kn)}`, `${S.cd[of].length}. jelölt erre a tisztségre`], r: [rid], wt: 0.3 }); return null;
}
/** Sorsolt jelölt, ha a jelentkezés zárásáig senki nem indult; ha nem vehető fel új lakó, a legalkalmasabb helyi lakó. */
function lone(c: Ctx, of: TownOffice): void { for (const a of [...applicants(c, of, c.day, true), ...applicants(c, of, c.day)]) { const i = take(c, of, a); if (!i) continue; if (c.town?.enrol?.(c, i)) continue; const m = listOf(c.S, i); c.S.cd[of] = [{ r: i, pa: m ? m.pa ?? '' : partyOf(c, i), m: 0, ...(m ? { mv: m.i } : {}) }]; bump(c.S, 'drawn'); return; } }
/**
 * A modul hozzájárulása a jelöltek hasznosságához (`TownVote.v`): ismertség, bizalom, kapcsolatok, a hivatal megítélése, a település politikai eltérése a megyétől, helyi véletlen eltérés.
 * A jelöltek országos modell szerinti erejét (`valence`) és a megye választóinak illeszkedését az `env.vote` teszi hozzá. Pártonkívüli tisztségnél a pártjelölés üres.
 */
export function townVotes(c: Ctx, of: TownOffice, L: readonly Cand[], id: string): TownVote[] {
  const S = c.S, part = ruleOf(c, of).part, all = adults(S, c.day), kn = L.reduce((a, k) => a + S.r[k.r].kn, 0) / Math.max(1, L.length); let sum = 0; for (const i of all) sum += S.r[i].kn;
  return L.map((k) => {
    const r = S.r[k.r], pa = part ? k.pa : '', mv = k.mv === undefined ? undefined : S.mv.find((m) => m.i === k.mv); let net = 0; for (const j of all) if (j !== k.r) { const t = getTie(S, k.r, j); if (t > 0) net += S.r[j].kn * t; }
    const side = pa === '' ? 0 : pa === S.z.top[0] ? 0.5 : pa === S.z.top[1] ? -0.5 : 0, v = V_KN * (r.kn - kn) + V_TR * (r.tr - 0.5) + V_NET * (sum > 0 ? net / sum : 0) + (k.inc ? clamp(AP_GEN * (S.g.ap - 50), -AP_GEN_MAX, AP_GEN_MAX) : 0) + side * S.z.dl + rngFor(c.us, 'fic:vote', `${id}|${id.includes('/p:') ? k.r : pa || k.r}`).n(0, V_SD);
    return { id: k.r, v, pa, ...(mv ? { pos: mv.pos } : { pos: posOf(c.us, r) }), ...(k.inc ? { inc: 1 as const } : {}) };
  });
}
/** A jelentkezés zárása: előválasztás pártonként, ahol a szabály kéri; üres névsornál sorsolt jelölt. */
function close(c: Ctx, of: TownOffice): void {
  const S = c.S, x = more(c), g = due(S, 'gen', of); if (!g) return; const id = `${of}@${g[0]}`, R = ruleOf(c, of);
  if (R.part && R.prim) for (const pa of [...new Set((S.cd[of] ?? []).map((k) => k.pa))].sort()) {
    const P = (S.cd[of] ?? []).filter((k) => k.pa === pa); if (pa === '' || P.length < 2) continue; const key = `${id}/p:${pa}`, res = c.env.vote(of, townVotes(c, of, P, key), key, c.day); let w = 0; res.s.forEach((s, i) => { if (s > res.s[w]) w = i; });
    S.cd[of] = S.cd[of].filter((k) => k.pa !== pa || k === P[w]); for (const k of P) if (k !== P[w]) { x.ln[k.r] = (x.ln[k.r] ?? 0) + 1; leave(c, k.r); } bump(S, 'prim');
    log(c, { k: 'elect', t: `Előválasztás (${officeHu(of)}): {r0} nyerte a párt jelölését.`, why: [`a szavazatok ${pct(res.s[w])}-át kapta ${P.length} jelölt közül`, `részvétel a párt szavazói között ${pct(res.to)}`], r: [P[w].r], wt: 0.2 });
  }
  if (!S.cd[of]?.length) lone(c, of);
}
/** Általános választás; a győztes a megbízás kezdőnapján foglalja el a helyet. */
function general(c: Ctx, of: TownOffice, start: number, until: number): void {
  const S = c.S; if (!S.cd[of]?.length) lone(c, of); const L = S.cd[of] ?? [], id = `${of}@${c.day}`; if (!L.length) return; let w = 0, s = [1], to = 0;
  if (L.length > 1) { const r = c.env.vote(of, townVotes(c, of, L, id), id, c.day); s = r.s; to = clamp01(r.to + (S.m.f === '' ? TO_NOPRESS : 0)); s.forEach((v, i) => { if (v > s[w]) w = i; }); }
  const ord = L.map((_, i) => i).sort((a, b) => s[b] - s[a] || a - b), win = L[w], m = L.length > 1 ? s[ord[0]] - s[ord[1]] : 1, now = S.of[of].h, back = win.inc === 1;
  putResult(S, { d: c.day, of, s: ord.slice(0, KEEP_CAND).map((i): [Rid, number] => [L[i].r, r4(s[i])]), to: r4(to), m: r4(m) });
  bump(S, 'el'); if (L.length > 1) bump(S, 'el.contest'); if (back) bump(S, 'inc.win'); for (const k of L) if (k !== win) leave(c, k.r); delete S.cd[of]; plan(S, Math.max(start, c.day + 1), 'seat', `${of}|${win.r}|${until}`);
  if (L.length > 1 || !back || of === 'FM') log(c, { k: 'elect', t: L.length > 1 ? `Választás (${officeHu(of)}): {r0} győzött${back ? ', megtartotta a helyet' : ''}.` : `Választás (${officeHu(of)}): {r0} egyedüli jelöltként jutott a helyre.`,
    why: L.length > 1 ? [`a szavazatok ${pct(s[w])}-át kapta, a különbség ${num(m * 100)} százalékpont`, `helyi részvétel ${pct(to)}, ${L.length} jelölt`, ...(back && of === 'FM' ? [`a településvezetés megítélése ${num(S.g.ap)} a 100-as skálán`] : [])] : [ALONE], r: [win.r], wt: of === 'FM' ? (L.length > 1 ? 0.7 : 0.4) : L.length > 1 ? (now !== win.r ? 0.3 : 0.2) : 0.08 });
  if (!S.cal.some((x) => x[1] === 'gen' && x[0] === c.day && x[2] !== `${of}|${start}|${until}` && !x[2].startsWith('P|'))) tally(c);
}
/** Hivatalba lépés a megbízás kezdőnapján; ha a győztes időközben kiesett, a hely megüresedik. */
function install(c: Ctx, of: TownOffice, rid: Rid, until: number): void {
  const S = c.S, old = S.of[of].h; if (mayHold(S, rid, 'office', c.day) !== null || S.r[rid].ek) { vacate(c, of, ['a megválasztott lakó a kezdőnapon nem felelt meg mind a 3 feltételnek (követett lakó, helyben él, nincs más tisztsége)']); return; }
  setSeat(c, of, rid, 'el', until); const e = [...S.el].reverse().find((x) => x.of === of && x.s[0]?.[0] === rid); if (e) S.of[of].m = e.m;
  if (old !== rid && of === 'FM') log(c, { k: 'seat', t: `{r0} hivatalba lépett: ${officeHu(of)}.`, why: [e && e.s.length < 2 ? ALONE : e ? `a választást ${num(e.m * 100)} százalékpont különbséggel nyerte` : 'a választást 1. helyen végezve nyerte'], r: [rid], wt: 0.55 });
}

// ---------------------------------------------------------------- testületi döntések
export interface Item { k: string; pr: number; care: number; by: Rid | ''; gain(r: Res): number; own?(i: Rid): number; act(v: Vote): void }
/** `may`: a polgármester döntő szavazata (1 igen, 0 nem) döntetlennél; `veto`: vétót emelt (akkor is, ha a tanács felülírta). */
export interface Vote { yes: number; no: number; abst: number; pass: boolean; may?: 0 | 1; veto?: 1 }
const poll = (v: Vote): string => `${v.yes} igen, ${v.no} nem${v.abst ? `, ${v.abst} tartózkodás` : ''}${v.may === undefined ? '' : `; döntetlennél a polgármester ${v.may ? 'igennel' : 'nemmel'} döntött`}${v.veto ? `; a polgármester vétót emelt${v.pass ? `, amelyet legalább ${OVERRIDE} igen szavazat felülírt` : ''}` : ''}`;
/** Egy testületi szereplő mérlege az ügyről: a haszna, kapcsolata az előterjesztővel, azonos párt vagy lista. */
function lean(c: Ctx, i: Rid, by: Rid | '', gain: number): number {
  const S = c.S, la = listOf(S, i), lb = by ? listOf(S, by) : undefined, pa = partyOf(c, i), same = by !== '' && by !== i && (la && la === lb ? true : pa !== '' && pa === partyOf(c, by));
  return C_GAIN * gain + (by && by !== i ? C_TIE * getTie(S, i, by) : 0) + (same ? C_SAME : 0);
}
/** Az igen esélye egy testületi tagnál. `own`: a saját gazdasági érdek sérelme (+) vagy haszna (−). */
export const pYes = (c: Ctx, i: Rid, by: Rid | '', gain: number, own = 0): number => sigmoid(lean(c, i, by, gain) + C_AP * (c.S.g.ap - 50) / 25 - C_OWN * own);
/** A vétó esélye más javaslatánál: a polgármester saját mérlege fordított előjellel. A jó megítélés a tagokat a településvezetés mellé húzza, a polgármesternek viszont a szembeszálláshoz ad erőt. */
export const pVeto = (c: Ctx, m: Rid, by: Rid | '', gain: number, own = 0): number => sigmoid(C_OWN * own - lean(c, m, by, gain) + C_AP * (c.S.g.ap - 50) / 25 - V_BAR);
/** Szavazás. A tanácsnál döntetlenben a polgármester dönt, és vétót emelhet, amelyet öt igen felülír. */
export function ballot(c: Ctx, V: readonly Rid[], x: Pick<Item, 'k' | 'by' | 'gain' | 'own'>, mayor: boolean, veto = mayor): Vote {
  const S = c.S, o: Vote = { yes: 0, no: 0, abst: 0, pass: false }, vt: TownMore['vt'] = {}, draw = (i: Rid, t: string): number => rngFor(c.us, 'fic:council', `${x.k}/${t}${i}`, c.day).f();
  // a játékos előre leadott szavazata (fiction-cmd.ts: fic-vote) egyetlen szavazásra szól
  const said = S.me !== undefined && (V.includes(S.me) || (mayor && S.of.FM.h === S.me)) ? S.my?.v?.[x.k] : undefined, mine = (i: Rid): 0 | 1 | undefined => (i === S.me ? said : undefined); if (said !== undefined) delete S.my!.v![x.k];
  for (const i of V) { const own = x.own?.(i) ?? 0; if (own !== 0 && trait(c.us, S.r[i], T.int) > C_INT) { o.abst++; continue; } const w = mine(i); if (w !== undefined ? w === 1 : draw(i, '') < pYes(c, i, x.by, x.gain(S.r[i]), own)) { o.yes++; vt[i] = 1; } else { o.no++; vt[i] = 0; } }
  o.pass = o.yes > o.no; if (!mayor) return o; more(c).vt = vt; const m = S.of.FM.h; if (!m || !S.r[m]) return o; const g = x.gain(S.r[m]), own = x.own?.(m) ?? 0;
  if (o.yes === o.no) { o.pass = draw(m, 'tie/') < (mine(m) ?? pYes(c, m, x.by, g, own)); o.may = o.pass ? 1 : 0; } else if (veto && o.pass && (mine(m) === 0 || (mine(m) === undefined && x.by !== m && draw(m, 'veto/') < pVeto(c, m, x.by, g, own)))) { bump(S, 'veto'); o.veto = 1; if (o.yes < OVERRIDE) o.pass = false; } return o;
}
/** Szavaztak-e egymással szemben a legutóbbi tanácsi döntésnél (1 igen, 0 nem): a kapcsolatok havi lépésének érdekellentéte olvassa. */
export function opposed(S: FicState, a: Rid, b: Rid): 0 | 1 { const v = S.g.x?.vt, x = v?.[a], y = v?.[b]; return x !== undefined && y !== undefined && x !== y ? 1 : 0; }
/** Az ügy súlya a tagok érdeklődése szerint: 0,7 + 0,6 · a hozzá tartozó vonás átlaga. */
const weigh = (c: Ctx, V: readonly Rid[], k: number): number => { let s = 0; for (const i of V) s += trait(c.us, c.S.r[i], k) / V.length; return 0.7 + 0.6 * s; };
const keen = (c: Ctx, V: readonly Rid[], k: number): Rid | '' => { let o: Rid | '' = '', b = -1; for (const i of V) { const t = trait(c.us, c.S.r[i], k); if (t > b) { b = t; o = i; } } return o; };
const owns = (S: FicState, i: Rid, sec: readonly number[]): boolean => { for (const b of rawOf(S.b)) if (S.b[b].loc < 0 && sec.includes(S.b[b].s) && S.b[b].o.some((x) => x[0] === i)) return true; return false; };
/** A legnagyobb nyomású ügy, ha eléri a küszöböt. */
function top(c: Ctx, V: readonly Rid[], L: Item[]): Item | null {
  const x = more(c); let b: Item | null = null, p = 0; for (const i of L) { if (c.day - (x.it[i.k] ?? -1e9) < (i.k === 'head' ? AGAIN_HEAD : i.k === 'merge' ? AGAIN_MERGE : AGAIN)) continue; const q = i.pr * weigh(c, V, i.care); if (q >= PRESSURE && q > p) { p = q; b = i; } } return b;
}
/** Negyedévi ülés: a tanács, majd az iskolaszék legnagyobb nyomású ügye; küszöb alatt nincs napirend és nincs bejegyzés. Utána a helyi listák és a visszahívási kezdeményezés. */
export function council(c: Ctx): void {
  const S = c.S; sweep(c); const x = more(c), V = seated(S, COUNCIL), B = seated(S, BOARD); let quiet = 1;
  const run = (W: Rid[], L: Item[], may: boolean): void => { if (!W.length) return; const i = top(c, W, L); if (!i) return; if (may) quiet = 0; x.it[i.k] = c.day; const v = ballot(c, W, i, may, may && i.k !== 'chief'); bump(S, (may ? 'co.' : 'bo.') + i.k); if (v.pass) i.act(v); else log(c, { k: may ? 'council' : 'board', t: `${may ? 'A tanács' : 'Az iskolaszék'} elvetette a javaslatot: ${ITEM_HU[i.k]}.`, why: [poll(v), `az ügy sürgőssége ${num(i.pr, 2)}, a napirendi küszöb ${num(PRESSURE, 2)}`], wt: 0.12 }); };
  run(V, items(c, V), true); run(B, boardItems(c, B), false); bump(S, quiet ? 'co.quiet' : 'co.busy'); lists(c); recall(c);
}
/** A két testület lehetséges ügyei a mai súlyozott nyomással (a küszöb: `PRESSURE`): a megjelenítőnek és a méréshez; állapotot nem módosít. */
export function agenda(c: Ctx): { k: string; body: 'council' | 'board'; p: number }[] {
  const V = seated(c.S, COUNCIL), B = seated(c.S, BOARD); return [...(V.length ? items(c, V).map((i) => ({ k: i.k, body: 'council' as const, p: r4(i.pr * weigh(c, V, i.care)) })) : []), ...(B.length ? boardItems(c, B).map((i) => ({ k: i.k, body: 'board' as const, p: r4(i.pr * weigh(c, B, i.care)) })) : [])];
}
export const ITEM_HU: Readonly<Record<string, string>> = { budget: 'a következő évi költségvetés', tax: 'az ingatlanadó kulcsának módosítása', share: 'a kiadási arányok módosítása', land: 'az építési engedélyek rendje', biz: 'a vállalkozási szabályok módosítása', chief: 'új rendőrfőnök keresése', deal: 'a megyével kötött szolgáltatási szerződés', bond: 'fejlesztési kötvény', levy: 'a helyi iskolaadó módosítása', head: 'új igazgató keresése', merge: 'a két iskola összevonása' };
export const AREA_HU: readonly string[] = ['rendőrség', 'utak', 'közösségi terek', 'igazgatás'];
/** A tanács lehetséges ügyei a mutatók és a célértékek eltéréséből. */
function items(c: Ctx, V: readonly Rid[]): Item[] {
  const S = c.S, g = S.g, x = more(c), e = S.e, L: Item[] = [], P0 = (r: Res): number => posOf(c.us, r)[0] - 0.5, F = S.of.FM.h, mk = (k: string, pr: number, care: number, by: Rid | '', gain: Item['gain'], act: Item['act'], own?: Item['own']): void => { L.push({ k, pr, care, by, gain, act, ...(own ? { own } : {}) }); };
  const tn = taxNeed(c, x), dt = clamp(0.5 * tn.gap, -TAX_MID, TAX_MID), pt = P_TAX * Math.abs(tn.gap);
  mk('tax', pt, T.biz, F, (r) => 0.5 * pt - 8 * dt * P0(r), (v) => setTax(c, dt, [poll(v), `a szolgáltatások fedezéséhez ${pct(tn.tau, 2)} kulcs kellene, a jelenlegi ${pct(g.tau, 2)}`]));
  let lo = 0, hi = 0; for (let i = 1; i < 4; i++) { if (g.ql[i] < g.ql[lo]) lo = i; if (g.ql[i] > g.ql[hi]) hi = i; } const ps = P_SHARE * Math.max(0, 0.5 - g.ql[lo]);
  if (hi !== lo && g.ql[hi] - g.ql[lo] > 0.04) mk('share', ps, T.civ, keen(c, V, T.civ), () => 0.5 * ps, (v) => { const d = Math.min(0.03, 0.25 * g.sp[hi]); g.sp[lo] = r4(g.sp[lo] + d); g.sp[hi] = r4(g.sp[hi] - d); log(c, { k: 'council', t: `A tanács ${num(d * 100)} százalékpontot csoportosított át: ${AREA_HU[hi]} → ${AREA_HU[lo]}.`, why: [poll(v), `a minőségmutatók: ${num(g.ql[lo], 2)} és ${num(g.ql[hi], 2)}`], wt: 0.25 }); });
  const lp = dlog(Math.max(0.05, e.P)), tight = P_LAND * lp - P_VAC * (e.vac - VAC0), dir = tight > 0 ? 1 : -1, pl = dir > 0 ? (g.ord[0] < 1.4 ? tight : 0) : g.ord[0] > 0.6 ? -tight : 0;
  mk('land', pl, T.biz, keen(c, V, T.biz), (r) => 0.5 * pl + C_POS * dir * P0(r), (v) => { g.ord[0] = r4(clamp(g.ord[0] + 0.15 * dir, 0.6, 1.4)); log(c, { k: 'council', t: `A tanács ${dir > 0 ? 'több' : 'kevesebb'} építési engedélyt tesz lehetővé.`, why: [poll(v), `lakásár a jövedelmi szinthez képest ${num(e.P, 2)}, üresen álló lakás ${pct(e.vac)}`], wt: 0.25 }); }, (i) => (owns(S, i, [1, 5]) ? -0.3 * dir : 0));
  const pb = P_BIZ * (e.un - e.ub), pa = P_SHARE * (0.45 - g.ql[2]), loose = pb >= pa ? 1 : -1, pz = loose > 0 ? (g.ord[1] > 0 ? pb : 0) : g.ord[1] < 1 ? pa : 0;
  mk('biz', pz, T.biz, keen(c, V, T.biz), (r) => 0.5 * pz + C_POS * loose * P0(r), (v) => { g.ord[1] = r4(clamp(g.ord[1] - 0.2 * loose, 0, 1)); log(c, { k: 'council', t: `A tanács ${loose > 0 ? 'enyhítette' : 'szigorította'} a helyi vállalkozási szabályokat.`, why: [poll(v), loose > 0 ? `munkanélküliség ${pct(e.un)}, tízéves átlaga ${pct(e.ub)}` : `a közösségi terek minősége ${num(g.ql[2], 2)}`], wt: 0.25 }); }, (i) => (owns(S, i, [1, 2, 3]) ? -0.3 * loose : 0));
  if (S.of.FP.h && c.day - S.of.FP.since > 2 * 365) { const pc = P_CHIEF * (SAFE_AIM - S.q.q); mk('chief', pc, T.civ, F, () => pc - 0.1, (v) => vacate(c, 'FP', [poll(v), `a közbiztonsági mutató ${num(S.q.q, 2)}, a célérték ${num(SAFE_AIM, 2)}`])); }
  const gap = 1 - x.op / needOp(c, x), on = g.ord[2] ? 1 : 0, pd = on ? P_SHARE * (0.44 - g.ql[3]) : P_DEAL * gap * Math.max(0, 1 - dealNeed(c)) / (1 - DEAL_NEED);
  mk('deal', pd, T.neg, F, () => 0.5 * pd + 0.05, (v) => { g.ord[2] = on ? 0 : 1; log(c, { k: 'council', t: on ? 'A tanács felmondta a megyével kötött szolgáltatási szerződést.' : 'A tanács közös szolgáltatási szerződést kötött a megyével.', why: [poll(v), on ? `az igazgatás minősége ${num(g.ql[3], 2)}` : `a működési kiadás ${pct(Math.max(0, gap))}-kal marad el a szükségestől`], wt: 0.3 }); });
  const pr = P_BOND * (0.5 - g.ql[1]); if (!due(S, 'ref', 'bond')) mk('bond', pr, T.civ, F, (r) => 0.6 * pr - 0.3 * P0(r), (v) => {
    const why = [poll(v), `az utak minősége ${num(g.ql[1], 2)}, az adósság az évi bevétel ${pct(g.debt)}-a`]; if (g.debt + BOND > DEBT_FREE * e.av / x.a0) refer(c, 'bond', BOND, 'fejlesztési kötvény', why); else { bond(c, BOND); log(c, { k: 'council', t: 'A tanács fejlesztési kötvény kibocsátásáról döntött az utak felújítására.', why, wt: 0.35 }); }
  });
  return L;
}
/** Az iskolaszék lehetséges ügyei: helyi iskolaadó, új igazgató, összevonás. */
function boardItems(c: Ctx, V: readonly Rid[]): Item[] {
  const S = c.S, m = pupilMoney(c), L: Item[] = [], lv = S.s[0]?.lv ?? 1, d = clamp(LEVY_GAIN * (1 - m), -LEVY_STEP, LEVY_STEP), p = P_LEVY * Math.abs(1 - m), P0 = (r: Res): number => posOf(c.us, r)[0] - 0.5;
  if (!due(S, 'ref', 'levy')) L.push({ k: 'levy', pr: p, care: T.fam, by: keen(c, V, T.fam), gain: (r) => 0.6 * p - 4 * d * P0(r), act: (v) => {
    const why = [poll(v), `a tanulónkénti pénz a nyitó szint ${pct(m)}-a`], free = c.env.capped ? LEVY_CAP : LEVY_FREE, step = Math.min(d, free); levy(c, lv * (1 + step)); log(c, { k: 'board', t: `Az iskolaszék ${pct(Math.abs(step))}-kal ${step > 0 ? 'emelte' : 'csökkentette'} a helyi iskolaadót.`, why, wt: 0.3 });
    if (d > free) refer(c, 'levy', r4(lv * (1 + d)), 'magasabb helyi iskolaadó', why);
  } });
  const q = schoolQ(S), ph = P_HEAD * (SCHOOL_AIM - q); if (S.of.FH.h) L.push({ k: 'head', pr: ph, care: T.lea, by: keen(c, V, T.lea), gain: () => ph, act: (v) => vacate(c, 'FH', [poll(v), `az iskolai minőségmutató ${num(q, 2)}`]) });
  const f = fixShare(S), open = S.s.filter((s) => s.open).length; if (open > 1) { const pm = P_MERGE * Math.max(0, f.max - S_FIXMAX); L.push({ k: 'merge', pr: pm, care: T.biz, by: keen(c, V, T.biz), gain: (r) => pm - MERGE_COST - (r.q === f.at ? MERGE_HOME : 0), act: (v) => merge(c, f.at, [poll(v), `a kisebb iskolában ${S.s[f.at].n} tanuló van, az állandó költség aránya ${pct(f.max)}`]) }); }
  return L;
}
/** Az iskolák összevonása (csak testületi döntés nyomán): a tanulók a másik nyitott iskolába kerülnek. */
function merge(c: Ctx, k: number, why: string[]): void {
  const S = c.S, to = S.s.findIndex((s, i) => i !== k && s.open); if (to < 0) return; const a = S.s[k], b = S.s[to], n = a.n + b.n; b.q = r4(n > 0 ? (a.q * a.n + b.q * b.n) / n : b.q); b.n = n; b.ten = r4(clamp01(b.ten + TEN_MERGE)); a.n = 0; a.open = 0; const sh = more(c).ss; sh[to] = r4(sh[to] + sh[k]); sh[k] = 0;
  for (const i of idsOf(S.r)) if (S.r[i].sc === k) S.r[i].sc = to as 0 | 1; news(c, -0.2); bump(S, 'merge'); log(c, { k: 'board', t: 'Az iskolaszék összevonta a település két iskoláját.', why, wt: 0.8 });
}
const levy = (c: Ctx, v: number): void => { for (const s of c.S.s) s.lv = r4(clamp(v, 0.3, 3)); };
const news = (c: Ctx, d: number): void => { const x = more(c); x.nws = r4(clamp(x.nws + d, -1, 1)); };
/** Kötvény: a felvett összeg azonnal az utakra megy. */
function bond(c: Ctx, a: number): void { const S = c.S, x = more(c); S.g.debt = r4(S.g.debt + a); x.bor = r4(x.bor + a); x.inn = r4(x.inn + a); x.out = r4(x.out + a); S.g.ql[1] = r4(clamp01(S.g.ql[1] + BOND_QL)); news(c, 0.15); bump(S, 'bond'); }
/** Adókulcs módosítása `d` log-változással; helyi korlátnál az emelés többlete népszavazásra megy. */
function setTax(c: Ctx, d: number, why: string[]): void {
  const S = c.S, g = S.g, old = g.tau, step = c.env.capped ? Math.min(d, TAX_CAP) : d; g.tau = r4x(old * dexp(step)); bump(S, 'tax');
  // a kiírás pontosságánál kisebb lépés nem hír
  if (pct(old, 2) !== pct(g.tau, 2)) log(c, { k: 'tax', t: `Az ingatlanadó kulcsa ${pct(old, 2)}-ról ${pct(g.tau, 2)}-ra változik.`, why, wt: 0.3 + 3 * Math.abs(step) }); if (d > step + 0.005 && !due(S, 'ref', 'tax')) refer(c, 'tax', r4x(old * dexp(d)), 'a helyi korlátnál nagyobb adóemelés', why);
}
/** Az adókulcs egy százalékos nagyságrendű szám: öt tizedesre kerekítve tárolódik, különben a kis lépések elvesznének. */
const r4x = (x: number): number => Math.round(x * 1e5) / 1e5;

// ---------------------------------------------------------------- népszavazás
function refer(c: Ctx, k: string, v: number, hu: string, why: string[]): void {
  const S = c.S, g = S.cal.find((x) => x[1] === 'gen' && !x[2].startsWith('P|') && x[0] > c.day + 30 && x[0] <= c.day + REF_NEAR), day = g ? g[0] : c.day + REF_DAYS; plan(S, day, 'ref', `${k}|${v}`); bump(S, 'ref.call');
  log(c, { k: 'ref', t: `Helyi népszavazást írtak ki: ${hu}.`, why: [...why.slice(0, 3), `a szavazás ${day - c.day} nap múlva lesz`], wt: 0.35 });
}
/** Szavazás napja: a kérdés alaparánya a szolgáltatási hiányból és a településvezetés megítéléséből következik. */
function referendum(c: Ctx, k: string, arg: string): void {
  const S = c.S, g = S.g, x = more(c), v = Number(arg), id = `fic:${k}@${c.day}`, tn = taxNeed(c, x); if (k === 'recall' && S.of.FM.h !== arg) return;
  const b = clamp((k === 'tax' ? REF_TAX + REF_GAP * tn.gap : k === 'levy' ? REF_LEVY + REF_GAP * (1 - pupilMoney(c)) - 0.8 * (v / (S.s[0]?.lv || 1) - 1) : k === 'bond' ? REF_BOND + REF_GAP * (0.5 - g.ql[1]) : 0.4) + (k === 'recall' ? -2 : 1) * REF_AP * (g.ap - 50), 0.1, 0.9);
  const R = c.town?.ask ? c.town.ask(c, { base: b, key: id, day: c.day }) : { yes: clamp01(b + rngFor(c.us, 'fic:ref', k, c.day).n(0, REF_SD)), to: REF_TO }, ok = R.yes > 0.5, why = [`igen ${pct(R.yes)}, részvétel ${pct(R.to)}`, k === 'tax' ? `a szükséges adókulcs ${pct(tn.tau, 2)}` : k === 'levy' ? `a tanulónkénti pénz a nyitó szint ${pct(pupilMoney(c))}-a` : k === 'bond' ? `az utak minősége ${num(g.ql[1], 2)}` : `a településvezetés megítélése ${num(g.ap)} a 100-as skálán`];
  const hu = k === 'tax' ? 'magasabb ingatlanadó' : k === 'levy' ? 'magasabb helyi iskolaadó' : k === 'bond' ? 'fejlesztési kötvény' : 'a polgármester visszahívása'; bump(S, ok ? 'ref.yes' : 'ref.no');
  log(c, { k: 'ref', t: `Helyi népszavazás (${ok ? 'elfogadva' : 'elutasítva'}): ${hu}.`, why, wt: k === 'recall' ? 0.7 : 0.45 }); if (!ok) return;
  if (k === 'tax') g.tau = r4x(Math.max(g.tau, v)); else if (k === 'levy') levy(c, Math.max(v, S.s[0]?.lv ?? 1)); else if (k === 'bond') bond(c, v); else if (k === 'recall') vacate(c, 'FM', why);
}
/** Visszahívási kezdeményezés, ahol a tagállam szabálya engedi, és a megítélés a küszöb alatt van. */
function recall(c: Ctx): void {
  const S = c.S, h = S.of.FM.h; if (!h || h === S.me || S.g.ap >= RC_AP || !ruleOf(c, 'FM').recall || due(S, 'ref', 'recall') || due(S, 'seat', 'FM') || c.day - S.of.FM.since < 365 || S.of.FM.until - c.day < 200) return;
  if (rngFor(c.us, 'fic:recall', h, c.day).f() < RC_P) refer(c, 'recall', 0, 'a polgármester visszahívása', [`a településvezetés megítélése ${num(S.g.ap)}, a küszöb ${RC_AP}`]); else return;
  const i = S.cal.findIndex((x) => x[1] === 'ref' && x[2] === 'recall|0'); if (i >= 0) S.cal[i][2] = 'recall|' + h;
}

// ---------------------------------------------------------------- költségvetés
/** A novemberi szavazás: a polgármester javaslata az adókulcsra, a működési kiadásra és az arányokra. Tervezett hiány nincs; elutasításkor a régi költségvetés 3%-kal kisebb összeggel marad érvényben. */
function budgetVote(c: Ctx): void {
  const S = c.S, g = S.g, x = more(c); sweep(c); x.by = c.y; const V = seated(S, COUNCIL), tn = taxNeed(c, x), d0 = due(S, 'ref', 'tax') ? 0 : clamp(0.5 * tn.gap, -TAX_STEP, TAX_STEP), d = Math.abs(d0) < 0.004 ? 0 : d0, step = c.env.capped ? Math.min(d, TAX_CAP) : d;
  const I = income(c, x, g.tau * dexp(step)), op = r4(Math.max(0.2, I.all - g.debt * (DEBT_I + DEBT_P) + 0.5 * (g.res - RES_AIM * I.all))), ch = op / x.op - 1;
  const v = ballot(c, V, { k: 'budget', by: S.of.FM.h, gain: (r) => BUD_DUTY - 8 * step * (posOf(c.us, r)[0] - 0.5) + clamp(1.5 * ch, -0.3, 0.3) }, true, false), why = [poll(v), `várható évi bevétel a nyitó szint ${pct(I.all)}-a, tartalék ${pct(g.res / I.all)}`]; bump(S, 'budget');
  if (v.pass) {
    x.op = op; let t = 0; const w = NEED.map((n, i) => n * clamp(1 + 1.5 * (0.5 - g.ql[i]), 0.6, 1.6)); for (const q of w) t += q; let rest = 1; for (let i = 0; i < 3; i++) { g.sp[i] = r4(0.5 * g.sp[i] + 0.5 * w[i] / t); rest -= g.sp[i]; } g.sp[3] = r4(rest);
    if (Math.abs(ch) >= 0.01 || d) log(c, { k: 'budget', t: `A tanács elfogadta a következő évi költségvetést: a működési kiadás ${num(Math.abs(ch) * 100) === num(0) ? 'változatlan' : `${ch >= 0 ? 'nő' : 'csökken'} (${num(Math.abs(ch) * 100)}%)`}.`, why, wt: 0.1 + clamp(3 * Math.abs(ch), 0, 0.3) }); if (d) setTax(c, d, why);
  } else { x.op = r4(x.op * (1 - FAIL_CUT)); news(c, -0.3); bump(S, 'budget.no'); log(c, { k: 'budget', t: 'A tanács elutasította a költségvetést; az előző évi marad érvényben, 3%-kal kisebb kerettel.', why, wt: 0.55 }); }
}
/** Havi pénzforgalom: bevétel, késedelmes támogatás, adósság, működés; a tartalék alsó határánál azonnali kiadáscsökkentés, felső határa fölött törlesztés, majd útfenntartás. Visszaadja a ténylegesen teljesített kiadás arányát. */
function flow(c: Ctx, x: TownMore): number {
  const S = c.S, g = S.g, I = income(c, x), e = c.env; let inn = (I.all - I.aid) / 12, out = 0; const aid = I.aid / 12;
  if (e.late) x.owe = r4(x.owe + aid); else { inn += aid + x.owe; x.owe = 0; }
  const fed = S_FED * S_SIZE * (1 - S_EDUF * e.eduF) / 12; if (e.shut) { out += fed; x.adv = r4(x.adv + fed); } else if (x.adv > 0) { inn += x.adv; x.adv = 0; }
  const pay = Math.min(g.debt, Math.max(DEBT_MIN, r4(g.debt * DEBT_P / 12))), plan = x.op / 12; out += g.debt * DEBT_I / 12 + pay; const spend = Math.max(0, Math.min(plan, g.res + inn - out - RES_LO * I.all)); out += spend;
  let r = r4(inn) - r4(out) + g.res; x.inn = r4(x.inn + r4(inn)); x.out = r4(x.out + r4(out)); x.pay = r4(x.pay + pay); g.debt = r4(g.debt - pay);
  const over = r4(Math.max(0, r - RES_HI * I.all)); let road = 0; if (over > 0) { const p = Math.min(g.debt, over); road = over - p; g.debt = r4(g.debt - p); x.pay = r4(x.pay + p); x.out = r4(x.out + over); r -= over; } g.res = r4(r);
  if (road > 0) g.ql[1] = r4(clamp01(g.ql[1] + BOND_QL * road / BOND));
  if (spend < 0.98 * plan) { x.op = r4(x.op * (1 - FAIL_CUT)); news(c, -0.15); bump(S, 'cut'); if (c.day - (x.it.cut ?? -1e9) > AGAIN) { x.it.cut = c.day; log(c, { k: 'budget', t: 'A település azonnali kiadáscsökkentésre kényszerült, mert a tartalék elérte az alsó határt.', why: [`tartalék az évi bevétel ${pct(g.res / I.all)}-a`, ...(e.late ? [`a tagállami támogatás ${pct(x.owe / IN_AID)}-a késik`] : [`évi bevétel a nyitó szint ${pct(I.all)}-a`])], wt: 0.5 }); } }
  return plan > 0 ? spend / plan : 1;
}

// ---------------------------------------------------------------- havi lépés
const qstar = (x: number): number => { const p = dpow(Math.max(0, x), 0.8); return p / (1 + p); };
/**
 * Havi lépés: tisztségek karbantartása, pénzforgalom, szolgáltatások, iskolák, biztonság, megítélés, sajtó.
 * `rev`: a gazdasági lépés kimenete (`EcoOut.rev`): ingatlanadó (`tau · av`), forgalmi rész és díjak évi üteme ugyanabban az egységben. Az adó feletti rész első értéke az alap; az adóalapot (`S.e.av`) a gazdasági lépés vezeti.
 */
export function townMonth(c: Ctx, inp: { rev: number }): void {
  const S = c.S, g = S.g, x = more(c), e = S.e; sweep(c); budgetDay(c);
  const rest = r4(Math.max(0, inp.rev - g.tau * e.av)); if (x.r0 <= 0 && rest > 0) x.r0 = rest; x.rv = x.r0 > 0 ? r4(clamp(rest / x.r0, 0, 5)) : 1;
  const f = flow(c, x), pop = popOf(S) / x.p0, R = rngFor(c.us, 'fic:cost', 'm', c.day), ks = (x.ks ??= [0, 0, 0, 0]), keep = dexp(-1 / (12 * COST_TAU)), step = COST_SD * Math.sqrt(1 - keep * keep); for (let i = 0; i < 4; i++) ks[i] = r4(ks[i] * keep + R.n(0, step));
  for (let i = 0; i < 4; i++) { const deal = i === 3 && g.ord[2] === 1, r = x.op * f * g.sp[i] / (NEED[i] * dexp(ks[i]) * x.o0 * pop * (deal ? dealNeed(c) : 1)); g.ql[i] = r4(g.ql[i] + (qstar(r) * (deal ? DEAL_QL : 1) - g.ql[i]) / (12 * Q_YEARS[i])); }
  schools(c); safety(c);
  const inA = clamp((S.q.load - L_FREE) / (1 - L_FREE), 0, 1), to = 50 + AP_QL * (service(S) - 0.5) - AP_TAX * dlog(g.tau / x.t0) - AP_UN * (e.un - e.ub) + AP_NEWS * 2 * S.m.att * x.nws - AP_LOAD * inA; g.ap = r4(clamp(g.ap + (to - g.ap) / (12 * AP_YEARS), 0, 100));
  media(c);
}
/** Tanulólétszám a korcsoportokból, minőség a pénz, az igazgató, a feszültség és a jövedelem szerint. */
function schools(c: Ctx): void {
  const S = c.S, m = pupilMoney(c), h = at(S, 'FH'), hc = h ? com(c, h) : NO_HEAD, all = Math.round(pupils(S)), sh = more(c).ss; let left = all; const last = S.s.reduce((a, s, i) => (s.open ? i : a), -1);
  S.s.forEach((s, i) => { if (!s.open) return; s.n = i === last ? left : Math.round(all * sh[i]); left -= s.n; s.ten = r4(clamp01(s.ten + (clamp01(TEN_GAP * (1 - m)) - s.ten) / (12 * TEN_YEARS)));
    const q = qstar(m) + S_HEAD * (hc - HEAD_MID) - S_TEN * s.ten + S_INC * dlog(Math.max(0.1, S.e.inc)); s.q = r4(clamp01(s.q + (q - s.q) / (12 * S_YEARS))); });
}
/** Közbiztonsági mutató és a települési bíróság terhe: összesített mutatók, ügyek és személyek nélkül. */
function safety(c: Ctx): void {
  const S = c.S, h = at(S, 'FP'), j = at(S, 'FJ'), e = S.e, t = F_BASE + F_POL * (S.g.ql[0] - 0.5) + F_CHIEF * ((h ? com(c, h) : NO_HEAD) - HEAD_MID) - F_UN * (e.un - e.ub) - F_VAC * Math.max(0, e.vac - VAC0);
  S.q.q = r4(clamp01(S.q.q + (t - S.q.q) / (12 * F_YEARS))); S.q.load = r4(clamp01(S.q.load + (1 - S.q.q - L_JUDGE * ((j ? com(c, j) : NO_HEAD) - 0.5) + L_JUS * c.env.jusS - S.q.load) / (12 * L_YEARS)));
}
/** A helyi lap elérése, a helyi ügyek iránti figyelem, és az ismertség, bizalom változása. */
function media(c: Ctx): void {
  const S = c.S, m = S.m, x = more(c); let f = m.f ? S.b[m.f] : undefined; if (!f || f.s !== 4 || f.loc >= 0) { m.f = ''; f = undefined; let e = -1; for (const b of idsOf(S.b)) if (S.b[b].s === 4 && S.b[b].loc < 0 && S.b[b].e > e) { e = S.b[b].e; m.f = b; f = S.b[b]; } }
  const r = f ? Math.max(M_NONE, M_REACH * sigmoid(4 * (f.z - 0.5)) * (1 - clamp(M_NET * (c.y - M_NET0), 0, M_NETMAX))) : M_NONE; m.reach = r4(m.reach + 0.2 * (r - m.reach));
  const keep = dexp(-0.6931 / M_HALF); let races = 0, shut = 0; for (const g of S.cal) if (g[1] === 'gen' && !g[2].startsWith('P|') && g[0] - c.day <= 90 && (S.cd[g[2].split('|')[0]]?.length ?? 0) > 1) races++; { const n = S.c['eco.close'] ?? 0; shut = Math.max(0, n - (x.cl ?? n)); x.cl = n; }
  m.att = r4(clamp01(M_REST + (m.att - M_REST) * keep + M_RACE * Math.min(3, races) + (x.nws < -0.1 ? M_GAP : 0) + M_SHUT * Math.min(3, shut))); if (shut) news(c, -0.05 * Math.min(3, shut)); x.nws = r4(x.nws * keep);
  const W: Record<Rid, number> = {}, put = (i: Rid, w: number): void => { if (S.r[i]) W[i] = Math.max(W[i] ?? 0, w); }; for (const of of idsOf(S.of)) put(S.of[of].h, of === 'FM' ? 1 : 0.4); for (const o in S.cd) for (const k of S.cd[o]) put(k.r, o === 'FM' ? 1 : 0.7); for (const l of S.mv) put(l.h, 0.5);
  const ids = idsOf(S.r), Q = resOf(S), down = 1 - KN_DOWN / 12;
  for (let k = 0; k < Q.length; k++) {
    const p = Q[k]; if (p.loc >= 0 || !grown(p, c.day)) continue; const i = ids[k], w = W[i] ?? 0; let s = 1; if (w && f) for (const [o, q] of f.o) if (o !== 'x' && o !== i && S.r[o]) s += M_SLANT * q * 2 * Math.max(0, 0.5 - trait(c.us, S.r[o], T.int)) * clamp(getTie(S, i, o), -1, 1);
    p.kn = r4(clamp01(w ? p.kn + KN_UP * m.reach * m.att * w * s * (1 - p.kn) : p.kn * down));
  }
  for (const of of ELECTED) { const p = at(S, of); if (p) p.tr = r4(clamp01(p.tr + (0.5 + (S.g.ap - 50) / 100 - p.tr) * (of === 'FM' ? 1 : 0.5) / (12 * TR_YEARS))); }
}

// ---------------------------------------------------------------- helyi listák
/** Kiesett tagok törlése; vezető nélkül a legerősebb vezetői vonású tag következik; tag nélküli lista megszűnik. */
function prune(c: Ctx): void {
  const S = c.S; for (const m of [...S.mv]) {
    m.m = m.m.filter((i) => mayHold(S, i, 'list', c.day) === null && S.r[i].loc < 0); if (!m.m.length) { endList(c, m, ['a listának 0 helyben élő tagja maradt']); continue; }
    if (!m.m.includes(m.h)) m.h = keen(c, m.m, T.lea) || m.m[0];
  }
}
function endList(c: Ctx, m: Movement, why: string[]): void { const S = c.S; S.mv = S.mv.filter((x) => x !== m); for (const o in S.cd) for (const k of S.cd[o]) if (k.mv === m.i) delete k.mv; bump(S, 'list.end'); log(c, { k: 'list', t: `Megszűnt a helyi lista: ${m.n}.`, why, wt: 0.4 }); }
/** A választás után a lista tagjai által betöltött, illetve elnyert helyek. */
function seatsOf(S: FicState, m: Movement): number { let n = 0; for (const of of ELECTED) { const p = due(S, 'seat', of), h = p ? p[2].split('|')[1] : S.of[of].h; if (h && m.m.includes(h)) n++; } return n; }
/** Választási nap vége: `Movement.w` a hely nélkül zárult, egymást követő választási napok száma; a másodiknál a lista megszűnik. Három hely és öt tag mellett tagállami párttá válhat, ha a településen kívül is van elég támogatója. */
function tally(c: Ctx): void {
  for (const m of [...c.S.mv]) {
    const n = seatsOf(c.S, m); m.w = n ? 0 : m.w + 1; if (m.w >= ML_FAIL) { endList(c, m, [`${m.w} egymást követő választáson nem szerzett helyet`]); continue; }
    if (n >= ML_SEATS && m.m.length >= ML_MEMB && !m.pa) { const z = c.town?.reach?.(c, m, m.og ?? 0); if (z && z.has < z.need) continue; const p = c.town?.foundState?.(c, m); if (p) { m.pa = p; bump(c.S, 'list.party'); log(c, { k: 'list', t: `A helyi lista tagállami párttá alakult: ${m.n}.`, why: [`${n} települési helye és ${m.m.length} tagja van`, ...(z ? [`várható támogatottsága a település tagállami körzetében ${pct(z.has)}, a jelöltállításhoz ${pct(z.need)} kell`] : [])], r: [m.h], wt: 0.9 }); } }
  }
}
const farW = (far: number): number => sigmoid((far - ML_DIST) / ML_DIST_S), lostW = (lost: number): number => 1 - dexp(-lost / ML_LOST);
/** A listaalapítás negyedévi esélye: `lead` a vezetői hajlam többlete az átlaghoz képest, `far` a legközelebbi párt távolsága, `lost` az elvesztett jelölések száma. */
export const foundP = (lead: number, far: number, lost: number): number => ML_P * sigmoid((lead - ML_LEAD) / ML_LEAD_S) * Math.max(farW(far), lostW(lost));
/** A csatlakozás negyedévi esélye: `n` erős kapcsolat a lista tagjaival, `d` a lakó és a lista irányának távolsága. */
export const joinP = (n: number, d: number): number => ML_JOIN * (1 - dexp(-n / ML_JOIN_N)) * sigmoid((ML_AGREE - d) / ML_AGREE_S);
/** Negyedévente: csatlakozás a meglévő listákhoz, majd legfeljebb egy új lista alapítása. */
function lists(c: Ctx): void {
  const S = c.S, x = more(c), A = adults(S, c.day), free = (i: Rid): boolean => !listOf(S, i) && !S.r[i].ek && i !== S.me && mayHold(S, i, 'list', c.day) === null;
  for (const m of S.mv) {
    for (const i of A) { if (m.m.length >= ML_MAX) break; if (!free(i) || partyOf(c, i) !== '' || Object.values(S.cd).some((L) => L.some((k) => k.r === i)) ) continue; let t = 0; for (const j of m.m) if (getTie(S, i, j) >= ML_TIE) t++; if (t > 0 && rngFor(c.us, 'fic:join', i, c.day).f() < joinP(t, posDist(posOf(c.us, S.r[i]), m.pos))) m.m.push(i); }
    if (!m.pa) center(c, m);
    const grow = seatsOf(S, m) >= ML_SEATS && m.m.length >= ML_MEMB, v = m.og ?? 0, to = grow ? v + (1 - v) * (1 - dexp(-(0.5 + trait(c.us, S.r[m.h], T.lea)) * (m.m.length / ML_MEMB) / (4 * ML_SPREAD))) : v * dexp(-1 / (4 * ML_FADE)); if (to >= 0.005) m.og = r4(to); else delete m.og;
  }
  if (S.mv.length >= FCAPS.lists) return; const Q = c.town?.parties ? c.town.parties(c) : c.us.par.filter((p) => p.end === undefined).map((p) => ({ id: p.id, pos: p.pos }));
  const drive = (i: Rid): number => trait(c.us, S.r[i], T.amb) + trait(c.us, S.r[i], T.lea); let mid = 0; for (const i of A) mid += drive(i) / A.length;
  for (const i of A) {
    const r = S.r[i], lead = drive(i) - mid; if (lead <= 0 || !free(i)) continue; const pos = posOf(c.us, r), far = Q.length > 0 ? Q.reduce((d, p) => Math.min(d, posDist(pos, p.pos)), 9) : 0, lost = x.ln[i] ?? 0; if (rngFor(c.us, 'fic:list', i, c.day).f() >= foundP(lead, far, lost)) continue;
    const with3 = tiesOf(S, i).filter(([j, t]) => t[1] >= ML_TIE && S.r[j] && S.r[j].loc < 0 && c.day >= adultDay(S.r[j]) && free(j) && posDist(pos, posOf(c.us, S.r[j])) <= ML_AGREE).map((t) => t[0]); if (with3.length < ML_TIES) continue;
    const names = ML_NAMES.filter((n) => !S.mv.some((m) => m.n === n)), m: Movement = { i: x.nl++, n: rngFor(c.us, 'fic:listname', i, c.day).pick(names), h: i, pos: [], m: [i, ...with3], since: c.day, w: 0 }; center(c, m); S.mv.push(m); delete x.ln[i]; bump(S, 'list.new');
    log(c, { k: 'list', t: `{r0} helyi listát alapított: ${m.n}.`, why: [`${with3.length} egyetértő kapcsolat, mindegyik legalább ${num(ML_TIE, 2)} erősségű`, lostW(lost) > farW(far) ? `${lost} elvesztett jelölés` : `iránya a legközelebbi párttól ${num(far, 2)} távolságra van`], r: [i], wt: 0.55 }); return;
  }
}
/** A lista iránya: a tagok átlaga, a vezető kétszeres súllyal. */
function center(c: Ctx, m: Movement): void { const o = [0, 0, 0, 0], L = [m.h, ...m.m]; for (const i of L) posOf(c.us, c.S.r[i]).forEach((v, k) => { o[k] += v / L.length; }); m.pos = o.map(r4); }

// ---------------------------------------------------------------- saját időpontok
/** Egy esedékes naptári tétel. A tételt akkor is törli a naptárból, ha a hívó még nem vette ki. */
export function townDay(c: Ctx, kind: FicState['cal'][number][1], key: string): void {
  const S = c.S, i = S.cal.findIndex((x) => x[0] <= c.day && x[1] === kind && x[2] === key); if (i >= 0) S.cal.splice(i, 1); const [a, b, d] = key.split('|'); sweep(c);
  if (kind === 'gen') { if (a === 'P') close(c, b); else general(c, a, Number(b), Number(d)); } else if (kind === 'seat') install(c, a, b, Number(d)); else if (kind === 'budget') { budgetVote(c); budgetDay(c); } else if (kind === 'ref') referendum(c, a, b); else appoint(c, a, Number(b ?? 0));
}
/** Minden esedékes tétel sorban (a napi kezelő hívhatja a saját ciklusa helyett). */
export function runDue(c: Ctx): void { for (let n = 0; c.S.cal.length && c.S.cal[0][0] <= c.day && n < 200; n++) townDay(c, c.S.cal[0][1], c.S.cal[0][2]); }
