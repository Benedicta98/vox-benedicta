/**
 * A kitalált település lakói: új lakó, havi életpálya (iskola, továbbtanulás, munka, költözés, párkapcsolat, gyermek, nyugdíj, halálozás), gyámság, öröklés, kapcsolatok, családok befolyása, a névsor összevonása.
 *
 * Alapelvek:
 *  - Egyetlen képlet sem olvas nevet, azonosítót vagy származást; a lakó sorszáma csak azt dönti el, melyik hónapban esedékes, és melyik fél viszi a pár közös lépéseit. Bekapcsolt motornál egy kivétel van a modulon kívül: a race.ts kampánysorsolásának kulcsa a személy neve és születési éve (`key`), ezért más névvel más, de ugyanolyan eloszlású húzás jön ki. `Res.org`-ot csak a `foldPeople` és segédei olvasnak.
 *  - Sorsolás csak `rngFor(us, 'fic:…', azonosító, nap)`: lakónként és lépésenként egy forrás, kötött húzási sorrend. Állapot a modulon kívül nincs; a városlista gyorsítótára az adatcsomag tiszta függvénye.
 *  - 18 év alatt: iskola, család, barátság, költözés a háztartással. Munkát, céget, párt, közéleti belépést a `mayHold` engedélyez.
 *  - Halálozás: a motor `yearRate` függvénye (people.ts; a hivatalos népesség-előreszámítás korspecifikus rátái). Akinek motorbeli személye van, annak a halálát a motor dönti el.
 *  - Pénz: a lakók vagyonát itt a megtakarítás, a felélés és az öröklés mozgatja; a cégek osztaléka és a cégvétel a gazdaságé. A nem ismert lefelé vagy felfelé irányuló tételeket a `c.est*`, `c.fold*`, `c.new*` számlálók gyűjtik.
 *
 * Bemenetek más fájlokból (mind elhagyható; ilyenkor semleges alapérték áll): `LifeIn`, `TieIn`, `InfluenceIn`.
 * Amit a hívónak kell elvégeznie: az elhunyt tisztségének, jelöltségének, listatagságának megszüntetése (`rolesOf`) az `onDeath` ELŐTT; a gazdaság vonja le az alapító tőkéjét, és írja az `F`, `B`, `Z` állomást.
 */
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp, dlog, sigmoid } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { countyCols, placeCol, placeIsOverlay, placeTierCount, placeXY } from './data.ts';
import { ENTRY_COST, barredName, castNames, castOf } from './fiction-data.ts';
import {
  ADULT, CAR_OLD, FCAPS, LOG_TAU, PARTNER_AGE, SECTORS, T, TRAITS, adultDay, ageOf, childSigns, compEff, ficLog, getTie, idsOf, kin, mayHold, num, numId, entered, pct, posOf, setTie, cutTie, putTie, edgesOf, rawOf, resOf, kinTo, touchIds, signOf, station, tieKey, trait, wasPublic,
  type Ctx, type EnvVal, type FicLogIn, type FicState, type Fid, type Hid, type LifeOut, type OfficeWeight, type Old, type Res, type ResidentInit, type Rid, type Sector, type ShareOf, type Edge,
} from './fiction-types.ts';
import { usName, yearRate } from './people.ts';
import { isRealName } from './realkeys.ts';
import type { UsState } from './types.ts';
import { A64, clamp, clamp01, get1, keys, r4, rngFor } from './util.ts';

// ---------------------------------------------------------------- állandók (mind modellfeltevés)
/** Életesemények éves hazárdjai (modellfeltevés; a képletek a terv 6.1 szakaszából). */
const H = { found: 0.010, public: 0.006, move: 0.05, moveOld: 0.004, back: 0.03, pair: 0.09, marry: 0.25, split: 0.02, more: 0.03, again: 0.08 };
/** Gyermek éves esélye a meglévő gyermekek száma szerint; a fiatalabb fél kora; két születés közötti legkisebb idő napokban (modellfeltevés). */
const KID_H = [0.13, 0.16, 0.05, 0.02], KID_FROM = 21, KID_TO = 43, KID_GAP = 300;
/** Közéleti belépés, alapítás, második végzettség, nyugdíj korhatárai; a „fiatal” felső kora (modellfeltevés). */
const PUBLIC_FROM = 21, FOUND_TO = 70, MORE_TO = 40, RETIRE_FROM = 62, YOUNG = 30;
/** Helyi cégtulajdonos költözési és újabb alapítási hazárdjának szorzója (egy vezetett cég mellett kevesebb figyelem és tőke jut újra; a meglévő cég a bővüléssel nő); tartalékvagyon-cél a nyugdíjhoz (ezer dollár); a párkapcsolat kései szorzója (modellfeltevés). */
const OWNER_MOVE = 0.25, OWNER_FOUND = 0.25, W_TARGET = 150, PAIR_LATE = 0.15;
/** Visszatérés a közéletbe vereség vagy visszavonulás után: évi alap, a kikerülés óta eltelt idő időállandója (év), ismertség (a `kn0` szinthez képest), bizalom, nyitott hely hatása, felső korhatár (modellfeltevés, nincs dokumentált mérce). */
const RET = { h: 0.2, tau: 2, kn: 2, kn0: 0.15, tr: 1, open: 0.5, to: 75 };
/** Új pár azonos nemű feleinek aránya: 1 326 000 / 71 886 000 párkapcsolati háztartás (Census Bureau, American Community Survey 2025, „ssex-tables-2025” 1. tábla). Hogy az új párok aránya az állományéval egyezik, modellfeltevés. */
export const SAME_SEX = 0.0184;
/** A párkapcsolatok szabálya a modul leírásához (a vezető döntése, L7.4: a leírásban szerepelnie kell). */
export const PAIR_RULE_HU = 'Új párnál egyetlen sorsolás dönti el, hogy a két fél azonos nemű-e. Az esély 1,84%: ennyi az azonos nemű párok aránya az Egyesült Államok párkapcsolati háztartásai között (Census Bureau, American Community Survey, 2025). A sorsolás minden lakónál ugyanaz, a lakókról ilyen adat nincs a modulban.';
/** Ismerőssel kötött párkapcsolat esélye: s/(s+ez), ahol s a legjobb súly; egyébként a település névtelen lakói közül érkezik valaki (modellfeltevés). */
const PAIR_NEW = 3;
/** Iskola: érettségi, továbbtanulás, négyéves képzés, diploma alaplogitja; helyben tanulók aránya; hazatérés a tanulmányok végén (modellfeltevés). */
const LEAVE0 = 2.2, STUDY0 = -0.2, FOUR0 = 0.4, DEGREE0 = 1.0, STUDY_AWAY = 0.7, GRAD_BACK0 = -0.2;
/** Középiskola kezdete; a második negyed gyermekei ennyiszer gyakrabban kerülnek a második iskolába (modellfeltevés). */
const HIGH_FROM = 14, UNIT_Q = 2;
/** Éves bérjövedelem (ezer dollár) középfokú végzettséggel; ágazati szorzók, az utolsó a közszolgálat; megtakarítás és nyugdíjas felélés (modellfeltevés). */
const WAGE = 48, WAGE_S = [1.15, 1.05, 0.72, 1.0, 0.95, 1.05, 1.0], SAVE = 0.08, DRAW = 0.03;
/** Állásvesztés éves hazárdja 4,5% munkanélküliségnél; álláskeresés éves hazárdja másutt; névvel követett cég súlya a külső munkaadóhoz képest (modellfeltevés). */
const LOSS = 0.05, FIND = 2.5, FIRM_W = 1, OTHER_W = 1;
/** Az alapítás ágazati súlya (a gazdaság belépési súlyaival azonos), saját szakma szorzója, a befektetett tőke a vagyon és a belépési költség arányában (modellfeltevés). */
const FOUND_W = [1.0, 1.0, 1.6, 1.4, 0.45, 0.8], OWN_TRADE = 3, CAP_W = 0.6, CAP_LO = 0.5, CAP_HI = 1.5;
/** Saját lakás megszerzésének esélye fél évente, és a hozzá kellő vagyon (modellfeltevés). */
const HOME_P = 0.07, HOME_W = 50;
/** Sorsolt lakó: vonások szórása, irány szórása, vagyon mediánja és szórása (log), ismertség, bizalom (modellfeltevés). */
const NEW = { sd: 0.13, pos: 0.12, w: 60, wsd: 0.9, wage: 0.03, kn: 0.02, tr: 0.5 };
/** Költözési cél: a távolság eltolása km-ben (tanulás: a tagállam nagyvárosai; munka: az ország nagyvárosai) (modellfeltevés). */
const DIST0 = { study: 15, work: 100 };
/** Öröklés: a hagyaték ennyi része jut az örökösökhöz, a többi költség (modellfeltevés; terv 6.1). */
const ESTATE = 0.9;
/** Új családi kapcsolat erőssége: pár, szülő, testvér, társtulajdonos (modellfeltevés). */
const TIE0 = { pair: 0.55, parent: 0.6, sib: 0.4, own: 0.3 }, SPLIT_CUT = 0.45;
/** Kapcsolatok: hány találkozás jut egy hónapra 60 lakónál (lakónként `n`/60 eséllyel kezdeményez egyet, a többiek számától függetlenül); a cél összetevői; közeledés, zaj; éves halványulás idegennél és rokonnál; törlési határ (modellfeltevés). */
const TIE = { n: 12, a0: 0.35, like: 0.35, shared: 0.25, soc: 0.15, clash: 1.3, rate: 0.12, sd: 0.05, fade: 0.07, kin: 0.02, min: 0.05 };
/** A kapcsolatok halványulása és rendezése ennyi havonta, ekkora időre számolva (a vezető döntése, L7.2). */
const FADE_M = 3;
/** A közös színterek súlya a találkozásnál és a közösség mértéke a célban (modellfeltevés). */
const SET: Readonly<Record<string, [number, number]>> = { home: [1, 1], school: [1.5, 0.6], work: [2, 0.7], civil: [0.6, 0.4], council: [2.5, 0.6], board: [2, 0.6], list: [1.5, 1], own: [2, 0.8], rival: [1.2, 0], run: [2, 0], near: [1, 0.3] };
/** Kapcsolatok olvasott fajtái: barát, vetélytárs, szövetséges, mentor (korkülönbség) (modellfeltevés; terv 6.2). */
const READ = { friend: 0.35, rival: -0.3, ally: 0.25, mentor: 0.4, gap: 15 };
/** Befolyás: a vagyon, munkahelyek, tisztségek, média, kapcsolatok súlya; az éves közeledés; bejegyzés és kiesés küszöbe; a kiesés évei; a bejegyzendő cég létszáma; említésre méltó változás (modellfeltevés). */
const INF_W = [0.30, 0.25, 0.20, 0.10, 0.15], INF_RATE = 0.5, INF_IN = 0.03, INF_OUT = 0.01, INF_YEARS = 5, INF_STAFF = 5, INF_NEWS = 0.05;
/** A névsorból összevonással kikerült családtagok vagyona és kapcsolatai ekkora időállandóval (év) szóródnak szét: nagyjából a felnőttkor hátralévő hossza (modellfeltevés). */
const BG_TAU = 30;
/** A befolyás évi sorának hossza (év), mint az `S.y` korlátja. */
const HY_MAX = FCAPS.rows;
/** A befolyás egy januárban a `House.hy` sorából: két jel, 1/4095 pontossággal. */
export const hyAt = (s: string, k: number): number => (64 * get1(s, 2 * k) + get1(s, 2 * k + 1)) / 4095;
/** Tisztségek súlya a befolyásban: polgármester, tanács, iskolaszék, bíró (modellfeltevés; a településen túli tisztségeket a P4 `officeWeight` adja). */
const OFFICE_W: Readonly<Record<string, number>> = { FM: 1, FC: 0.35, FS: 0.2, FJ: 0.4 };
/** Vonások lassú mozgása: a januári egyjelnyi lépés esélye és a célérték, amely fölött a helyzet már nem mozdít (modellfeltevés). */
const DRIFT_P = 0.4, DRIFT_TO = 0.75;
/** Összevonás: e fölötti ismertségű, még nem nyugdíjas lakó megmarad (a szerep nélküli nyugdíjas a pályájával az archívumba kerülhet: a hajdani közszereplők évtizedekig foglalták a helyeket, és a névsor elöregedett); a rangsorolt családból megtartott 45 év alattiak; egy ismertségi sávon belül az idősebb megy előbb (különben az ismeretlenül felnövő fiatal mindig megelőzné a halványuló ismertségű időst, és a névsor elöregedne) (modellfeltevés). */
const FOLD_KN = 0.15, FOLD_KEEP = 2, FOLD_AGE = 45, FOLD_BAND = 0.05;
/** A névsor gyermekeknek fenntartott helyei: felnőtt jövevény (új pár, alapító, pályázó) ezeket nem foglalhatja el, hogy a leszármazások megújulhassanak (modellfeltevés). */
const KID_ROOM = 3;
/** A képletek viszonyítási munkanélkülisége, és a legkisebb vagyon a logaritmusban (terv 6.1). */
const U0 = 0.045, W_MIN = 5;

// ---------------------------------------------------------------- bemenetek más fájlokból
/** Havi életpálya, kiegészítő bemenet. Hiányzó mező = az itt leírt alapérték. */
export interface LifeIn {
  /** a kielégítetlen kereslet aránya ágazatonként, −1…1 (P3); alap: 0 */
  gap?: readonly number[];
  /** a település-sor munkanélkülisége (P5: az ottani tagállam értéke); alap: `env.u.v` */
  u?: (loc: number) => number;
  /** a hatályos adó-, oktatás- és munkaügyi politika 0 bal … 1 jobb (P5); alap: 0,5 + a környezet változása */
  pol?: readonly [number, number, number];
  /** a frissen nagykorú és az új lakó irányának középpontja: 4 irány, 3 stílus (P5: a megye választói); alap: 0,5 */
  pos?: readonly number[];
  /** ugyanez csak kérésre: a legtöbb hónapban nincs sem frissen nagykorú, sem új lakó */
  posAt?: () => readonly number[] | undefined;
}
/** Kapcsolatok, kiegészítő bemenet: tanácsi ellentétes szavazatok aránya és vetélkedő vételi ajánlat 0…1 (P4, P3); alap: 0. */
export interface TieIn { clash?: (a: Rid, b: Rid) => number }
/** Befolyás: a gazdaság (`shareOf`) és a település (`officeWeight`) függvénye; hiányukban helyi számítás a jelen állapotból (motorbeli tisztség nélkül). */
export interface InfluenceIn { share?: ShareOf; office?: OfficeWeight }
/** Öröklés kimenete. `shares`: gazdátlan cégrészek (a cégben ezek `x` alatt állnak az eladásig); `owed`: ezek közül melyik vételára illet kiskorú örököst. */
export interface DeathOut { shares: [Fid, number][]; owed: [Fid, number, Rid][] }
/** A havi lépés kimenete a szerződésen túl: a hónapban nyugdíjba vonultak (kinevezett tisztségüket a település szünteti meg). */
export interface LifeOutX extends LifeOut { retired: Rid[] }
export type Option = 'found' | 'public' | 'move' | 'back' | 'pair' | 'marry' | 'split' | 'child' | 'more' | 'again' | 'retire';

// ---------------------------------------------------------------- közös segédek
const no = numId;
const ageAt = ageOf;
const cnt = (S: FicState, k: string, v = 1): void => { S.c[k] = r4((S.c[k] ?? 0) + v); };
const lnw = (w: number): number => dlog(Math.max(W_MIN, w));
const add = <K, V>(m: Map<K, V[]>, k: K, v: V): void => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
const uVal = (t: string, e: EnvVal): [string, EnvVal] => [t, e];
const uText = (e: EnvVal): [string, EnvVal] => uVal('a munkanélküliség a környezetben ' + pct(e.v), e);
/** Bejegyzés; ha a megtelt krónikából úgyis azonnal kiesne, a szöveg ellenőrzése is elmarad. */
function say(c: Ctx, x: Omit<FicLogIn, 'd' | 'pre'>): void {
  const S = c.S; if (S.L.length >= FCAPS.log && S.L.every((l) => l.wt * dexp((l.d - c.day) / (365.25 * LOG_TAU)) > x.wt)) return;
  ficLog(S, c.pre ? { ...x, d: c.day, pre: 1 } : { ...x, d: c.day });
}
/** A lakó közéleti szerepei: betöltött hely, jelöltség, listatagság. Halálesetnél és elköltözésnél a hívó ebből tudja, mit kell megszüntetnie. */
export function rolesOf(S: FicState, rid: Rid): { seats: string[]; cand: string[]; lists: number[] } {
  return { seats: keys(S.of).filter((o) => S.of[o].h === rid), cand: keys(S.cd).filter((o) => S.cd[o].some((x) => x.r === rid)), lists: S.mv.filter((m) => m.h === rid || m.m.includes(rid)).map((m) => m.i) };
}
/** Közéletben tevékenyek: tisztségviselők, megválasztott, de még hivatalba nem lépett lakók, jelöltek, listatagok, a motor aktív személyei. */
function actives(c: Ctx): Set<Rid> {
  const S = c.S, o = new Set<Rid>(); for (const k of rawOf(S.of)) if (S.of[k].h) o.add(S.of[k].h); for (const x of S.cal) if (x[1] === 'seat') { const i = x[2].split('|')[1]; if (S.r[i]) o.add(i); } for (const k in S.cd) for (const x of S.cd[k]) o.add(x.r);
  for (const m of S.mv) { o.add(m.h); for (const i of m.m) o.add(i); }
  const ids = idsOf(S.r), R = resOf(S); for (let k = 0; k < R.length; k++) { const r = R[k], p = r.pid; if (p !== undefined && (r.ek !== undefined || (r.pv === undefined && c.us.ppl.a[p]?.out === undefined))) o.add(ids[k]); }
  return o;
}
/** Lépésenként egyszer készülő kimutatás; a lépés közbeni változás után a hívó mindig az élő állapotot is megnézi. */
interface Ix { ids: readonly Rid[]; age: Map<Rid, number>; tie: Map<Rid, [Rid, number][]>; own: Map<Rid, Fid[]>; readonly kids: Map<Rid, Rid[]>; act: Set<Rid>; readonly med: number; keep: Set<Rid>; dead: Set<Rid>; firmKin(rid: Rid, r: Res): boolean }
/** `due`: kinek (melyik sorszámnak) kell a kapcsolati listája (hiányában mindenkinek). A gyermeklista és a vagyon mediánja csak az első kérésnél készül el. */
function index(c: Ctx, due?: (n: number) => boolean): Ix {
  const S = c.S, ids = idsOf(S.r), age = new Map<Rid, number>(), tie: Ix['tie'] = new Map(), own: Ix['own'] = new Map(), Q = resOf(S); for (let k = 0; k < ids.length; k++) age.set(ids[k], ageAt(Q[k], c.day));
  for (const { a, b, x, y, e } of edgesOf(S).values()) { if (!due || due(x)) add(tie, a, [b, e[1]]); if (!due || due(y)) add(tie, b, [a, e[1]]); }
  for (const b of idsOf(S.b)) for (const [i] of S.b[b].o) if (i !== 'x') add(own, i, b);
  let kids: Map<Rid, Rid[]> | undefined, med = 0, up: Set<Rid> | undefined; const by = new Map<Rid, Rid>();
  return {
    // van-e a cégtulajdonosok közt közvetlen családtagja (`nearKin` minden tulajdonossal, a tulajdonosok felmenőinek egyszeri kigyűjtésével); `by`: a szülő egyik tulajdonos gyermeke, '' ha több van
    firmKin(rid, r) {
      if (!up) { up = new Set(); for (const i of own.keys()) { const y = S.r[i]; if (!y) continue; if (y.pa) for (const p of y.pa) { up.add(p); by.set(p, by.has(p) ? '' : i); } if (y.gp) for (const p of y.gp) up.add(p); } }
      const live = (i: Rid): boolean => own.has(i) && S.r[i] !== undefined; if (up.has(rid) || (r.pr !== undefined && live(r.pr))) return true;
      if (r.pa) for (const p of r.pa) { if (live(p)) return true; const i = by.get(p); if (i !== undefined && i !== rid) return true; } if (r.gp) for (const p of r.gp) if (live(p)) return true; return false;
    },
    ids, age, tie, own, act: actives(c), keep: new Set(), dead: new Set(),
    get kids() { if (!kids) { kids = new Map(); const I = idsOf(S.r), R = resOf(S); for (let k = 0; k < R.length; k++) { const L = R[k].pa; if (L) for (const p of L) add(kids, p, I[k]); } for (const o of S.a) if (o.pa) for (const p of o.pa) add(kids, p, o.i); } return kids; },
    get med() { if (!med) { const w: number[] = []; for (const i of ids) if (S.r[i] && age.get(i)! >= ADULT) w.push(S.r[i].w); w.sort((a, b) => a - b); med = Math.max(W_MIN, w.length ? w[w.length >> 1] : W_MIN); } return med; },
  };
}

// ---------------------------------------------------------------- városok
type Cities = Map<number, { i: number[]; cum: number[] }>; const CITY: Readonly<Record<'study' | 'work', Cities>> = { study: new Map(), work: new Map() };
/** Úti cél: a nagyvárosok népesség/távolság súllyal; tanuláshoz a tagállam nagyvárosai, ha van ilyen. A lista az adatcsomag tiszta függvénye. */
function city(S: FicState, kind: 'study' | 'work', u: number): number {
  const M = CITY[kind]; let q = M.get(S.o.host);
  if (!q) {
    const C = countyCols(), h = S.o.host, P = placeCol('p25'), st = placeCol('st'), xy = placeXY(), all: number[] = []; for (let i = 0; i < placeTierCount(1); i++) if (!placeIsOverlay(i)) all.push(i);
    const near = all.filter((i) => st[i] === C.st[h]), use = kind === 'study' && near.length ? near : all; q = { i: use, cum: [] }; let s = 0;
    for (const i of use) { s += P[i] / (Math.sqrt((xy.x[i] - C.x[h]) ** 2 + (xy.y[i] - C.y[h]) ** 2) + DIST0[kind]); q.cum.push(s); }
    M.set(S.o.host, q);
  }
  const C = q.cum, x = u * C[C.length - 1]; let a = 0, b = C.length - 1; while (a < b) { const m = (a + b) >> 1; if (C[m] > x) b = m; else a = m + 1; } return q.i[a];
}

// ---------------------------------------------------------------- nevek, új lakó
/** Családnév a névből (az utolsó tag; a nemzedékjelölés nem számít). */
const surname = (n: string): string => { const p = n.split(' ').filter((x) => !/^(?:[JS]r\.?|I{2,3}|IV)$/.test(x)); return p[p.length - 1]; };
const freeName = (S: FicState, n: string): boolean => { if (isRealName(n) || castNames(S.id).has(n) || barredName(S.id, n)) return false; for (const i of rawOf(S.r)) if (S.r[i].n === n) return false; for (const o of S.a) if (o.n === n) return false; for (const b of rawOf(S.b)) if (S.b[b].n.includes(n)) return false; return true; };
/** Teljesen sorsolt név: a foglalt nevek elvetésével. */
function fullName(c: Ctx, key: string, sx: 0 | 1, b: number): string {
  const st = countyCols().st[c.S.o.host], y = ymd(b).y; let n = ''; for (let k = 0; k < 40; k++) { n = usName(c.us, `fic/${key}/${k}`, { st, sx, b: y }); if (freeName(c.S, n)) return n; }
  return n;
}
/** Gyermek neve: sorsolt keresztnév a szülő családnevével, végül a két szülő kettős családnevével; ha mind foglalt, teljesen sorsolt név. */
function childName(c: Ctx, key: string, sx: 0 | 1, b: number, own: string, other: string): string {
  const st = countyCols().st[c.S.o.host], y = ymd(b).y, sn = own === other ? [own] : [own, `${own}-${other}`];
  for (const s of sn) for (let k = 0; k < 40; k++) { const n = usName(c.us, `fic/${key}/g${k}`, { st, sx, b: y }).split(' ')[0] + ' ' + s; if (freeName(c.S, n)) return n; }
  return fullName(c, key, sx, b);
}
/** Irány és stílus (7 jel) a megadott középpont körül. */
function drawPos(r: Rng, mid?: readonly number[]): string { let s = ''; for (let i = 0; i < 7; i++) s += signOf(clamp01(r.n(mid?.[i] ?? 0.5, NEW.pos))); return s; }
/** A lakó mind a 14 vonása jelként (az első hét a motor személyéé, ha van). */
const signs = (us: UsState, r: Res): string => { let s = ''; for (let k = 0; k < TRAITS.length; k++) s += signOf(trait(us, r, k)); return s; };
/** Van-e hely új lakónak (felnőttnek a `KID_ROOM` helyen kívül); ha nincs, egy összevonható lakó (vagy pár) enged helyet. `c.full`: elutasított jövevények, ebből `c.fullKid` gyermek. */
function room(c: Ctx, keep?: ReadonlySet<Rid>, kid = false): boolean {
  const S = c.S, cap = FCAPS.res - (kid ? 0 : KID_ROOM); if (idsOf(S.r).length < cap) return true; fold(c, cap - 1, keep); if (idsOf(S.r).length < cap) return true; cnt(S, 'full'); if (kid) cnt(S, 'fullKid'); return false;
}
/**
 * Új névvel követett lakó a település névtelen lakosságából. A megadott mezők érvényesek, a többi a kor és a negyed szerint sorsolódik; saját új leszármazást kap.
 * `null`: a névsor tele, és senki sem vonható össze (a `c.full` számolja). `keep`: akiket a helycsinálás nem érinthet. A `key` csak azonosít: a sorsolás a lakó új sorszámából és a napból indul.
 */
export function newResident(c: Ctx, key: string, o: ResidentInit, keep?: ReadonlySet<Rid>, mid?: readonly number[]): Rid | null {
  const S = c.S, age = ageAt(o, c.day), adult = age >= ADULT; if (!room(c, keep, !adult)) return null;
  const rid = 'n' + S.nr++, R = rngFor(c.us, 'fic:new', rid, c.day), sx = o.sx ?? (R.bool() ? 1 : 0), Q = castOf(S.id).town.quarters;
  const q = o.q ?? (R.f() < Q[0][1] ? 0 : 1), e = R.f(), g = grownSigns(R), pos = drawPos(R, mid), w = R.n(), own = R.f(), sec = R.int(0, 5);
  const edu = o.edu ?? (adult ? (e < 0.09 ? 0 : e < 0.55 ? 1 : e < 0.68 ? 2 : e < 0.89 ? 3 : 4) : 0) as Res['edu'], st = o.st ?? (!adult ? 's' : age >= 67 ? 'r' : 'a');
  const r: Res = {
    n: o.n ?? fullName(c, `${key}/${rid}`, sx, o.b), sx, b: o.b, g: o.g ?? g, o: o.o ?? (adult ? pos : ''), fam: o.fam ?? 'h' + S.nh++, loc: o.loc ?? -1, q, st, edu,
    w: o.w ?? (adult ? r4(clamp(dexp(dlog(NEW.w) + NEW.wsd * w + NEW.wage * (age - 40) + 0.25 * (edu - 1)), 2, 3000)) : 0), kn: o.kn ?? (adult ? NEW.kn : 0), tr: o.tr ?? NEW.tr, car: o.car ?? [], org: 'g',
  };
  if (r.loc >= 0) r.ls = c.day;
  if (o.w === undefined && adult) cnt(S, 'newW', r.w);
  if (o.pa?.length) r.pa = [...o.pa]; if (o.gp?.length) r.gp = [...o.gp]; if (o.sc !== undefined) r.sc = o.sc; if (o.until !== undefined) r.until = o.until; if (o.gd) r.gd = o.gd;
  if (adult) { const j = o.j ?? (st === 'a' ? 'x' + sec : undefined); if (j) r.j = j; if (o.own ?? (r.loc < 0 && own < Q[q][3] * clamp((age - 22) / 20, 0.1, 1.2))) r.own = 1; }
  S.r[rid] = r; touchIds(S.r); cnt(S, 'named'); return rid;
}
/** Felnőtt névtelen lakó vonásai (14 jel): a gyermekképlet hosszú távú szórásával. */
function grownSigns(R: Rng): string { let s = ''; for (let k = 0; k < TRAITS.length; k++) s += signOf(clamp(R.n(0.5, NEW.sd), 0.05, 0.95)); return s; }

// ---------------------------------------------------------------- háztartás, gyámság
const parentsOf = (S: FicState, r: Res): Rid[] => (r.pa ?? []).filter((p) => S.r[p] !== undefined);
/** Akinél a kiskorú lakik: a vele egy helyen élő szülő; ha ez nem dönti el, a településen élő, majd a hozzá közelebb álló; árvánál a gyám. '' : névtelen rokon háztartása. */
export function homeOf(S: FicState, child: Rid): Rid | '' {
  const r = S.r[child], P = parentsOf(S, r); if (!P.length) return r.gd !== undefined && S.r[r.gd] ? r.gd : ''; if (P.length === 1) return P[0];
  const same = P.filter((p) => S.r[p].loc === r.loc), two = same.length === 1 ? same : same.length ? same : P; if (two.length === 1) return two[0];
  const at = (p: Rid): number => (S.r[p].loc < 0 ? 10 : 0) + getTie(S, p, child); return at(two[1]) > at(two[0]) || (at(two[1]) === at(two[0]) && no(two[1]) < no(two[0])) ? two[1] : two[0];
}
/** A két szülő, ha mindketten élnek, és egy párként egy helyen laknak: ilyenkor a gyermek háztartása a párjuké, bármelyikük áll közelebb hozzá. */
function bothOf(S: FicState, r: Res): readonly [Res, Res] | undefined { const P = r.pa; if (P?.length !== 2) return undefined; const a = S.r[P[0]], b = S.r[P[1]]; return a && b && a !== b && a.pr === P[1] && b.pr === P[0] && a.loc === b.loc ? [a, b] : undefined; }
/** A 18 év alatti lakó gyámja: élő szülő, különben a legközelebbi nagykorú rokon (nagyszülő, testvér, nagynéni vagy nagybácsi), a településen élő előnyben. '' : névtelen rokon háztartása. */
export function guardianOf(c: Ctx, child: Rid): Rid | '' {
  const S = c.S, r = S.r[child]; if (!r) return ''; if (parentsOf(S, r).length) { const h = homeOf(S, child); if (h) return h; }
  const pa = r.pa ?? [], gp = r.gp ?? []; let best: Rid | '' = '', hi = -Infinity;
  for (const i of idsOf(S.r)) {
    const x = S.r[i]; if (i === child || ageAt(x, c.day) < ADULT) continue;
    const deg = gp.includes(i) ? 3 : x.pa?.some((p) => pa.includes(p)) ? 2 : x.pa?.some((p) => gp.includes(p)) ? 1 : 0; if (!deg) continue;
    const v = (x.loc < 0 ? 100 : 0) + 10 * deg + getTie(S, i, child); if (v > hi || (v === hi && no(i) < no(best))) { hi = v; best = i; }
  }
  return best;
}
/** Kiskorúak lakóhelye és gyámja a háztartás szerint; aki betölti a 18-at, annak megszűnik a gyámsága. */
function wards(c: Ctx, only?: readonly Rid[]): void {
  const S = c.S, L = only ?? idsOf(S.r), R = only ? undefined : resOf(S); for (let k = 0; k < L.length; k++) {
    const i = L[k], r = R ? R[k] : S.r[i]; if (!r) continue; if (ageAt(r, c.day) >= ADULT) { if (r.gd !== undefined) delete r.gd; continue; }
    if (r.pa?.some((p) => S.r[p] !== undefined)) { if (r.gd !== undefined) delete r.gd; } else if (r.gd === undefined || !S.r[r.gd]) { const g = guardianOf(c, i); if (g) { r.gd = g; if (S.r[g].pr !== undefined && S.r[S.r[g].pr!]) stepParents(S, g, S.r[g].pr!); } else delete r.gd; }
    const two = bothOf(S, r), h = two && two[0].q === two[1].q ? r.pa![0] : homeOf(S, i); if (h) { const p = S.r[h]; if (r.loc !== p.loc) { settle(r, p.loc, c.day); delete r.sc; } r.q = p.q; }
  }
}
/** Mostohaszülő bejegyzése: a pár egyik felének gyermekeihez (és gyámoltjaihoz) a másik fél, ha nem szülőjük. Minden új pár után, és a nyitó párokra kell hívni. */
export function stepParents(S: FicState, a: Rid, b: Rid): void {
  for (const [x, y] of [[a, b], [b, a]]) for (const i of idsOf(S.r)) { const r = S.r[i]; if (i !== y && (r.pa?.includes(x) || r.gd === x) && !r.pa?.includes(y) && !r.sp?.includes(y)) (r.sp ??= []).push(y); }
}
/** Egy háztartásban nevelkedettek vagy nevelő és neveltje: vér szerint nem rokonok, de egyikük szülője (gyámja) a másiknak, illetve a másik szülőjének párja vagy egykori párja. */
export function stepKin(S: FicState, a: Rid, b: Rid): boolean {
  const x = S.r[a], y = S.r[b]; if (!x.sp && !y.sp) return false; if (x.sp?.includes(b) || y.sp?.includes(a)) return true;
  for (const i of x.sp ?? []) if (y.pa?.includes(i) || y.sp?.includes(i)) return true; for (const i of y.sp ?? []) if (x.pa?.includes(i)) return true; return false;
}
const mate = (S: FicState, r: Res): Res | undefined => (r.pr !== undefined ? S.r[r.pr] : undefined);
/** Együtt élők: a lakó, a vele élő pár és a náluk lakó iskolások. */
function household(S: FicState, rid: Rid): Rid[] {
  const r = S.r[rid], o = [rid], m = mate(S, r); if (m && m.loc === r.loc) o.push(r.pr!);
  const n = o.length; for (const i of idsOf(S.r)) if (S.r[i].st === 's') { const h = homeOf(S, i); if (h && o.indexOf(h) >= 0 && o.indexOf(h) < n) o.push(i); }
  return o;
}
/** A háztartás vagyona: a lakó, a szülők, akikkel él, és a pár. */
function wealthOf(S: FicState, r: Res): number { let w = r.w; const m = mate(S, r); if (m) w += m.w; for (const p of parentsOf(S, r)) if (S.r[p].loc === r.loc) w += S.r[p].w; if (r.gd !== undefined && S.r[r.gd]) w += S.r[r.gd].w; return w; }

// ---------------------------------------------------------------- hazárdok
/** Párkapcsolat kezdésének szorzója életkor szerint: 20-tól 25-ig nő, 45 fölött alacsony (modellfeltevés). */
const pairAge = (a: number): number => (a < PARTNER_AGE ? 0 : a <= 45 ? Math.min(1, (a - PARTNER_AGE + 1) / 6) : a <= 75 ? PAIR_LATE : 0);
/** A pár közös lépéseit (házasság, gyermek, különválás) egyikük köre viszi: a játékosé, különben a kisebb sorszámúé. */
const leads = (S: FicState, rid: Rid): boolean => { const p = S.r[rid].pr; return p !== undefined && S.r[p] !== undefined && S.me !== p && (S.me === rid || no(rid) < no(p)); };
interface Draw { s: Sector | -1; dest: number }
/** Az ágazatok alapsúlya a hiányzó kínálattal; a havi hiánylista minden körben ugyanaz a tömb, ezért hozzá kötve megőrizhető. */
const GAPS = new WeakMap<readonly number[], number[]>();
function tradeBase(gap: readonly number[] = NO_GAP): number[] { let o = GAPS.get(gap); if (!o) GAPS.set(gap, (o = FOUND_W.map((v, s) => v * dexp(1.5 * (gap[s] ?? 0))))); return o; }
const NO_GAP: readonly number[] = [];
/** Az ágazat, amelyben a lakó céget alapítana: csak ahol a tőkéje elég; súly a hiányzó kínálat és a saját szakma szerint. */
function trade(S: FicState, r: Res, u: number, x: LifeIn): Sector | -1 {
  const mine = r.j === undefined ? -1 : r.j[0] === 'x' ? Number(r.j[1]) : S.b[r.j]?.s ?? -1, B = tradeBase(x.gap), W: number[] = []; for (let s = 0; s < B.length; s++) W.push(r.w >= CAP_LO * ENTRY_COST[s] ? B[s] * (s === mine ? OWN_TRADE : 1) : 0);
  let t = 0; for (const v of W) t += v; if (t <= 0) return -1; let z = u * t; for (let s = 0; s < 6; s++) { z -= W[s]; if (z < 0) return s as Sector; } return -1;
}
function hazards(c: Ctx, ix: Ix, rid: Rid, x: LifeIn, k: Draw): [Option, number][] {
  const S = c.S, r = S.r[rid], age = ix.age.get(rid) ?? ageAt(r, c.day), o: [Option, number][] = [], up = (r.pid !== undefined ? c.us.ppl.a[r.pid] : undefined)?.g ?? r.g, t = (n: number): number => get1(n < 7 ? up : r.g, n) / 63 - 0.5, put = (n: Option, h: number): void => { if (h > 0) o.push([n, h]); };
  if (age < ADULT || r.st === 's') return o;
  const work = r.st === 'a', home = r.loc < 0, u = c.env.u.v, uAt = (l: number): number => x.u?.(l) ?? u, own = ix.own.get(rid) ?? [], T1 = ix.tie.get(rid) ?? [], p = mate(S, r);
  if (home && work && age <= FOUND_TO && k.s >= 0) {
    const rel = ix.firmKin(rid, r) ? 1 : 0;
    put('found', (own.some((b) => S.b[b].loc < 0) ? OWNER_FOUND : 1) * H.found * dexp(2.4 * (t(T.biz) + t(T.risk) + 0.5 * t(T.amb)) + 0.25 * dlog(1 + Math.max(0, r.w) / 60) + 1.5 * (x.gap?.[k.s] ?? 0) + 0.6 * rel - 3 * (u - U0)));
  }
  if (home && r.st !== 'u' && age >= PUBLIC_FROM && !ix.act.has(rid) && !entered(c.us, r)) { // a helyi szerepet viselők mind benne vannak az `act` halmazban
    let inv = 0; for (const [i, v] of T1) if (v > inv && ix.act.has(i)) inv = v; const urge = 3 * t(T.amb) + 1.6 * t(T.civ) + 0.8 * stake(c, ix, rid, x) + 0.6 * inv;
    if (!wasPublic(r)) put('public', H.public * dexp(urge + 3 * r.kn));
    else if (age <= RET.to) put('public', RET.h * dexp(urge + RET.kn * (r.kn - RET.kn0) + RET.tr * (r.tr - 0.5) + (openSeat(S) ? RET.open : 0)) * (1 - dexp(-(c.day - (r.pv ?? c.day - 365)) / 365.25 / RET.tau)));
  }
  // a háztartás közösen költözik: párnál mindkét fél a hazárd felével indul, így a háztartás aránya nem kettőződik; a játékossal élő párnál ez a lépés a játékosé (fic-choose, fic-move)
  const both = p && p.loc === r.loc, half = both ? 0.5 : 1, tied = (i: Rid): boolean => ix.act.has(i) || S.r[i].ek !== undefined;
  if (r.st !== 'u' && !tied(rid) && !(both && (tied(r.pr!) || r.pr === S.me))) {
    if (home) {
      let v = 0, n = 0; for (const [i, w] of T1) { const y = S.r[i]; if (y && y.loc < 0) { v += w; n++; } }
      const roots = (n ? v / n : 0) + (r.own ? 0.3 : 0), local = own.some((b) => S.b[b].loc < 0) || (both && (ix.own.get(r.pr!) ?? []).some((b) => S.b[b].loc < 0));
      put('move', half * (local ? OWNER_MOVE : 1) * (H.move * dexp(-0.07 * Math.max(0, age - 22)) + H.moveOld) * dexp(16 * (S.e.un - uAt(k.dest)) + (age < YOUNG ? 1.2 * t(T.amb) : 0) - 1.5 * roots));
    } else put('back', half * H.back * dexp(1.5 * t(T.fam) + 1.2 * (kinHere(S, ix, rid) ? 1 : 0) + 10 * (uAt(r.loc) - S.e.un)));
  }
  if (!r.pr) { if (age >= PARTNER_AGE) put('pair', H.pair * dexp(t(T.soc)) * pairAge(age)); }
  else if (p && leads(S, rid)) {
    const v = getTie(S, rid, r.pr), a2 = Math.min(age, ix.age.get(r.pr) ?? ageAt(p, c.day)); if (r.pk === 1) put('marry', H.marry); put('split', H.split * dexp(-2.5 * v));
    if (both && a2 >= KID_FROM && a2 <= KID_TO) { const K = kidsOf(ix, rid, r.pr); if (K.length < KID_H.length && !K.some((i) => S.r[i] && c.day - S.r[i].b < KID_GAP)) put('child', KID_H[K.length]); }
  }
  if (work && r.until === undefined && age <= MORE_TO) { if (r.edu === 0) put('again', H.again); else if (r.edu < 4) put('more', H.more * dexp(2 * (t(T.com) + t(T.amb)))); }
  if (work && age >= RETIRE_FROM) put('retire', sigmoid((age - 66) / 2.5 + 0.3 * (lnw(r.w) - dlog(W_TARGET))) * (own.length ? 0.6 : 1));
  return o;
}
const kidsOf = (ix: Ix, a: Rid, b: Rid): Rid[] => { const o = [...(ix.kids.get(a) ?? [])]; for (const i of ix.kids.get(b) ?? []) if (!o.includes(i)) o.push(i); return o; };
/** Van-e a településen nyitott választott hely: betöltetlen, vagy az idei jelentkezésnél nem indul a hivatalban lévő. */
function openSeat(S: FicState): boolean {
  for (const o of rawOf(S.of)) if (OFFICE_W[o.slice(0, 2)] !== undefined && (!S.of[o].h || (!S.cd[o]?.some((k) => k.inc) && S.cal.some((x) => x[1] === 'gen' && x[2] === 'P|' + o)))) return true; return false;
}
/** Közvetlen család: szülő, gyermek, testvér, pár, nagyszülő. */
function nearKin(x: Res, a: Rid, y: Res, b: Rid): boolean {
  if (x.pr === b) return true; const p = x.pa, q = y.pa; if (p === undefined && q === undefined) return false;
  if (p?.includes(b) || q?.includes(a) || x.gp?.includes(b) || y.gp?.includes(a)) return true; if (p && q) for (const i of p) if (q.includes(i)) return true; return false;
}
function kinHere(S: FicState, ix: Ix, rid: Rid): boolean { const x = S.r[rid]; for (const i of ix.ids) { if (i === rid) continue; const y = S.r[i]; if (y && y.loc < 0 && nearKin(x, rid, y, i)) return true; } return false; }
/** Érintettség: a saját gazdasági irány és a hatályos politika távolsága abban, ami a lakót érinti (tulajdonos: adó, kiskorú gyermek szülője: oktatás, munkavállaló: munkaügy). */
function stake(c: Ctx, ix: Ix, rid: Rid, x: LifeIn): number {
  const S = c.S, r = S.r[rid], e = c.env, P = x.pol ?? [clamp01(0.5 + (e.taxF + e.taxS) / 2), clamp01(0.5 + (e.eduF + e.eduS) / 2), clamp01(0.5 + e.labF)], me = posOf(c.us, r)[0]; let d = 0;
  if (ix.own.has(rid)) d = Math.max(d, Math.abs(me - P[0])); if (ix.kids.get(rid)?.some((k) => S.r[k]?.st === 's')) d = Math.max(d, Math.abs(me - P[1])); if (r.j !== undefined && !ix.own.has(rid)) d = Math.max(d, Math.abs(me - P[2]));
  return d;
}
/** A lakó e napi lehetőségei éves hazárddal (a játékos választási ablakához és a méréshez). `pick`: az ágazat és az úti cél; hiányában a napi sorsolás szerinti. Állapotot nem módosít. */
export function optionsOf(c: Ctx, rid: Rid, x: LifeIn = {}, pick?: Draw): [Option, number][] { const ix = index(c), z = slotRng(c, rid); return hazards(c, ix, rid, x, pick ?? { s: trade(c.S, c.S.r[rid], z.s, x), dest: city(c.S, 'work', z.d) }); }
/** A kör húzásai kötött sorrendben: ágazat, úti cél, történik-e valami, melyik. */
function slotRng(c: Ctx, rid: Rid): { R: Rng; s: number; d: number; any: number; which: number } { const R = rngFor(c.us, 'fic:slot', rid, c.day), s = R.f(), d = R.f(), any = R.f(), which = R.f(); return { R, s, d, any, which }; }

// ---------------------------------------------------------------- a havi lépés
/** Lakóhely; a máshol élő lakó évi lépésének kezdőnapjával. */
function settle(r: Res, loc: number, day: number): void { r.loc = loc; if (loc >= 0) r.ls = day; else delete r.ls; }
/** Hány hónapnyi életpálya esedékes ma: helyben élőnek (és a játékosnak) havonta egy; a máshol élőnek évente egyszer, a sorszáma szerinti hónapban, az előző lépése óta eltelt idő (legfeljebb egy év). */
function span(c: Ctx, rid: Rid, r: Res): number { return r.loc < 0 || rid === c.S.me ? 1 : no(rid) % 12 === c.m % 12 ? clamp(Math.round((c.day - (r.ls ?? c.S.an)) / 30.44), 0, 12) : 0; }
/**
 * Havi életpálya minden lakónak: halálozás (csak jelzi: a hagyatékot és az eltávolítást az `onDeath` végzi), nagykorúság, iskola, tanulmányok vége, munka, jövedelem, és hat havonta egy kör versengő lehetőségekkel.
 * A máshol élők évente egy lépést tesznek, az eltelt idővel arányos esélyekkel; az iskola és a tanulmányok vége náluk is a saját hónapjában jön.
 * `posts`: nyitott állások ágazatonként az előző hónapból (a 6. elem elhagyható: közszolgálat). A játékos (`S.me`) körét nem sorsolja: azt a parancsok döntik el ugyanezekkel az esélyekkel.
 */
export function lifeMonth(c: Ctx, posts: number[], x: LifeIn = {}): LifeOutX {
  const S = c.S; wards(c); const ix = index(c, (n) => n % 6 === c.m % 6), out: LifeOutX = { founders: [], public: [], dead: [], moved: [], spend: 0, retired: [] };
  let seek = 0, open = 0; { const R = resOf(S); for (let k = 0; k < R.length; k++) { const r = R[k]; if (r.st === 'a' && r.j === undefined && r.loc < 0 && ix.age.get(ix.ids[k])! >= ADULT) seek++; } } for (const v of posts) open += Math.max(0, v); const offer = seek ? Math.min(1, open / seek) : 0;
  for (const rid of ix.ids) {
    const r = S.r[rid]; if (!r) continue; const age = ix.age.get(rid)!, n = span(c, rid, r), left = r.st === 's' && age >= ADULT && c.m === 7 && adultDay(r) < c.day, ends = r.until !== undefined && r.until <= c.day; if (!n && !left && !ends) { if (age >= ADULT && r.o === '') r.o = drawPos(rngFor(c.us, 'fic:pos', rid), x.pos ?? x.posAt?.()); continue; }
    const R = rngFor(c.us, 'fic:life', rid, c.day), u0 = R.f(), u1 = R.f(), u2 = R.f(), u3 = R.f(); if (n && r.loc >= 0) r.ls = c.day;
    const q = r.pid === undefined ? (yearRate(r.sx, age, c.y) * n) / 12 : 0; if (u0 < q && u0 < 1 - dexp(-q)) { out.dead.push(rid); ix.dead.add(rid); ix.keep.add(rid); continue; }
    if (age < ADULT) { if (r.st !== 's') r.st = 's'; if (r.loc < 0 && age >= HIGH_FROM && r.sc === undefined) r.sc = unit(S, r.q, u1); continue; }
    if (r.o === '') r.o = drawPos(rngFor(c.us, 'fic:pos', rid), x.pos ?? x.posAt?.());
    if (r.st === 's') { if (left) leaveSchool(c, ix, rid, R, out); continue; }
    if (ends) endStudy(c, ix, rid, R, x, out); if (!n) continue;
    work(c, ix, rid, posts, offer, u1, u2, u3, x, n); out.spend += n * money(c, r, age, n);
    if (rid !== S.me && no(rid) % 6 === c.m % 6) slot(c, ix, rid, x, out, r.loc < 0 ? 0.5 : n / 12);
  }
  out.moved = [...new Set(out.moved)].filter((i) => S.r[i]); out.spend = r4(out.spend); return out;
}
/** Középiskola kijelölése: a tanulók aránya szerint, a második negyedből nagyobb eséllyel a második iskolába; zárt iskolába senki nem kerül. */
function unit(S: FicState, q: 0 | 1, u: number): 0 | 1 { const a = S.s[0], b = S.s[1]; if (!b?.open) return 0; if (!a.open) return 1; const p = b.n / Math.max(1, a.n + b.n) / (1 + (UNIT_Q - 1) * castOf(S.id).town.quarters[1][1]); return u < (q ? UNIT_Q * p : p) ? 1 : 0; }
/** Az iskola vége és a továbbtanulás (a 18. születésnap utáni június 30-án). */
function leaveSchool(c: Ctx, ix: Ix, rid: Rid, R: Rng, out: LifeOutX): void {
  const S = c.S, r = S.r[rid], Q = r.loc < 0 && r.sc !== undefined ? S.s[r.sc]?.q ?? 0.5 : 0.5, lw = lnw(wealthOf(S, r)) - dlog(ix.med), t = (k: number): number => trait(c.us, r, k) - 0.5, a = [R.f(), R.f(), R.f(), R.f(), R.f(), R.f()];
  // az iskola hatása a közösségi érzékre: legfeljebb egy jelnyi elmozdulás
  if (a[5] < Math.abs(Q - 0.5) * 2) shift(r, T.civ, Q > 0.5 ? 1 : -1);
  delete r.sc; r.st = 'a'; r.edu = a[0] < sigmoid(LEAVE0 + 2 * t(T.dil) + 1.2 * (Q - 0.5) + 0.25 * lw) ? 1 : 0; cnt(S, r.edu ? 'grad' : 'noGrad'); if (!r.edu) return;
  if (a[1] >= sigmoid(STUDY0 + 2.2 * (t(T.com) + t(T.dil)) + 0.35 * lw + 1.2 * (Q - 0.5) - c.env.eduS + 1.5 * (c.env.u.v - U0))) return;
  const four = a[2] < sigmoid(FOUR0 + 2 * (t(T.com) + t(T.dil)) + 0.3 * lw), away = r.loc < 0 && a[3] < STUDY_AWAY; r.st = 'u'; r.until = dayOf(c.y + (four ? 4 : 2), 6, 30); cnt(S, 'study');
  if (away) { settle(r, city(S, 'study', a[4]), c.day); delete r.own; out.moved.push(rid); }
  say(c, { k: 'study', t: `{r0} továbbtanul: ${four ? 'négyéves' : 'kétéves'} képzésre jár${away ? ' egy nagyvárosban' : ''}.`, why: [`iskolájának minőségi mutatója ${num(Q, 2)}`, `szorgalma ${num(t(T.dil) + 0.5, 2)}`, uText(c.env.u)], r: [rid], wt: 0.15 + r.kn });
}
/** A tanulmányok vége: diploma; aki elköltözött tanulni, dönt a hazatérésről. Munka mellett tanulónál csak a végzettség változik. */
function endStudy(c: Ctx, ix: Ix, rid: Rid, R: Rng, x: LifeIn, out: LifeOutX): void {
  const S = c.S, r = S.r[rid], full = r.st === 'u', a = R.f(), b = R.f(), four = ymd(r.until!).y - ymd(adultDay(r)).y >= 4, t = (k: number): number => trait(c.us, r, k) - 0.5; delete r.until;
  if (a < sigmoid(DEGREE0 + 2 * t(T.dil) + 0.2 * (lnw(wealthOf(S, r)) - dlog(ix.med)))) {
    r.edu = (full ? (four ? 3 : 2) : Math.min(4, r.edu + 1)) as Res['edu']; station(r, c.day, 'D', String(r.edu)); cnt(S, 'degree');
    say(c, { k: 'degree', t: '{r0} diplomát szerzett.', why: [`szorgalma ${num(t(T.dil) + 0.5, 2)}`, `életkora ${ix.age.get(rid)} év`], r: [rid], wt: 0.15 + r.kn });
  }
  if (!full) return; r.st = 'a';
  if (r.loc >= 0 && b < sigmoid(GRAD_BACK0 + 1.5 * t(T.fam) + 0.6 * (kinHere(S, ix, rid) ? 1 : 0) + 10 * ((x.u?.(r.loc) ?? c.env.u.v) - S.e.un))) { settle(r, -1, c.day); station(r, c.day, 'H'); out.moved.push(rid); }
}
/** Munka: megszűnt cég, állásvesztés, állásajánlat. Egyenlő esély minden keresőnek; a tulajdonossal való kapcsolat az esélyt szorozza. */
function work(c: Ctx, ix: Ix, rid: Rid, posts: number[], offer: number, u1: number, u2: number, u3: number, x: LifeIn, n = 1): void {
  const S = c.S, r = S.r[rid]; if (r.st !== 'a') { if (r.j !== undefined) delete r.j; return; }
  const own = ix.own.get(rid)?.filter((b) => S.b[b] && S.b[b].loc === r.loc); if (r.j !== undefined && r.j[0] === 'b' && (!S.b[r.j] || S.b[r.j].loc !== r.loc)) delete r.j;
  if (own?.length && !(r.j !== undefined && (own.includes(r.j) || r.j === 'p'))) { r.j = own[0]; return; }
  // máshol élő: a két állapot (van, nincs állása) közti átmenet valószínűsége `n` hónap alatt
  if (r.loc >= 0 && !own?.length && r.j !== 'p' && !ix.act.has(rid)) { const l = (LOSS * (x.u?.(r.loc) ?? c.env.u.v)) / U0, k = (1 - dexp((-(l + FIND) * n) / 12)) / (l + FIND); if (r.j !== undefined) { if (u1 < l * k) { delete r.j; cnt(S, 'jobEnd'); } } else if (u1 < FIND * k) r.j = 'x' + Math.min(5, Math.floor(u2 * 6)); return; }
  if (r.j !== undefined) { const u = r.loc < 0 ? S.e.un : x.u?.(r.loc) ?? c.env.u.v; if (!own?.length && !ix.act.has(rid) && u1 < 1 - dexp(-(LOSS * u) / U0 / 12)) { delete r.j; cnt(S, 'jobEnd'); } return; }
  if (r.loc >= 0) return;
  // ágazat a nyitott helyek arányában; ágazaton belül a helyi cégek és egy külső munkaadó között, a kapcsolat szorzójával
  let t = 0; for (const v of posts) t += Math.max(0, v); if (t <= 0) return; let z = u2 * t, s = 0; for (; s < posts.length - 1; s++) { z -= Math.max(0, posts[s]); if (z < 0) break; }
  if (s >= SECTORS.length) { if (u1 < offer && !mayHold(S, rid, 'job', c.day)) r.j = 'p'; return; }
  const F: [string, number, number][] = []; for (const b of idsOf(S.b)) if (S.b[b].s === s && S.b[b].loc < 0) { let v = 0; for (const [i] of S.b[b].o) if (i !== 'x') v = Math.max(v, getTie(S, rid, i)); F.push([b, FIRM_W * (1 + 0.3 * v), v]); }
  F.push(['x' + s, OTHER_W, 0]); let sum = 0; for (const f of F) sum += f[1]; z = u3 * sum; let f = F[F.length - 1]; for (const g of F) { z -= g[1]; if (z < 0) { f = g; break; } }
  if (u1 < Math.min(1, offer * (1 + 0.3 * f[2])) && !mayHold(S, rid, 'job', c.day)) { r.j = f[0]; cnt(S, 'jobNew'); }
}
/** `n` hónap megtakarítása vagy felélése; visszatérés: az egy hónapban helyben elköltött összeg (ezer dollár). */
function money(c: Ctx, r: Res, age: number, n = 1): number {
  if (r.st === 'r') { const d = (Math.max(0, r.w) * DRAW) / 12; r.w = r4(r.w - n * d); return r.loc < 0 ? d : 0; }
  if (r.j === undefined) return 0; const s = r.j === 'p' ? 6 : r.j[0] === 'x' ? Number(r.j[1]) : c.S.b[r.j]?.s ?? 3, inc = (wage(c, r, age) * WAGE_S[s] * (r.loc < 0 ? c.S.e.inc : 1)) / 12; r.w = r4(r.w + n * SAVE * inc); return r.loc < 0 ? (1 - SAVE) * inc : 0;
}
/** Éves bér ágazati szorzó és helyi jövedelmi szint nélkül, ezer dollár. */
const wage = (c: Ctx, r: Res, age: number): number => WAGE * (1 + 0.32 * (r.edu - 1)) * dexp(0.5 * (compEff(trait(c.us, r, T.com), age) - 0.5)) * clamp(0.55 + (0.45 * (age - ADULT)) / 20, 0.55, 1);

// ---------------------------------------------------------------- a félévenkénti kör
/** Egy lehetőség végrehajtása a kör saját kódjával, a bekövetkezés sorsolása nélkül (a játékos választása, fiction-cmd.ts). `at`: a kör napja, amelyből az ágazat és az úti cél sorsolása következik; `own`: a lakó saját lépése, amelyhez nem kellett sorsolás (a krónika okához). A kimenetet a hívó viszi tovább, mint a havi lépés. */
export function takeOption(c: Ctx, rid: Rid, o: Option, x: LifeIn, at: number, own = false): LifeOutX {
  const S = c.S, ix = index(c), z = slotRng({ ...c, day: at }, rid), k: Draw = { s: trade(S, S.r[rid], z.s, x), dest: city(S, 'work', z.d) }, out: LifeOutX = { founders: [], public: [], dead: [], moved: [], spend: 0, retired: [] };
  const h = hazards(c, ix, rid, x, k).find((q) => q[0] === o)?.[1] ?? 0; if (o !== 'child') cnt(S, 'ev.' + o); act(c, ix, rid, o, k, z.R, own ? `saját döntése, amelynek szimulált esélye ${pct(1 - dexp(-h))} volna évente` : `esélye ${pct(1 - dexp(-h))} évente`, x, out); return out;
}
/** `yrs`: a kör által lefedett idő években. */
function slot(c: Ctx, ix: Ix, rid: Rid, x: LifeIn, out: LifeOutX, yrs: number): void {
  const S = c.S, r = S.r[rid], z = slotRng(c, rid), k: Draw = { s: trade(S, r, z.s, x), dest: city(S, 'work', z.d) }, O = hazards(c, ix, rid, x, k); let t = 0; for (const o of O) t += o[1];
  if (r.loc < 0 && !r.own && r.w > HOME_W && z.R.f() < HOME_P) r.own = 1;
  if (!(z.any < 1 - dexp(-t * yrs))) return; let v = z.which * t, i = 0; for (; i < O.length - 1; i++) { v -= O[i][1]; if (v < 0) break; }
  const [o, h] = O[i], per = `esélye ${pct(1 - dexp(-h))} évente`; if (o !== 'child') cnt(S, 'ev.' + o); act(c, ix, rid, o, k, z.R, per, x, out);
}
function act(c: Ctx, ix: Ix, rid: Rid, o: Option, k: Draw, R: Rng, per: string, x: LifeIn, out: LifeOutX): void {
  const S = c.S, r = S.r[rid], age = ix.age.get(rid)!, tv = (n: number): string => num(trait(c.us, r, n), 2);
  if (o === 'found') { if (mayHold(S, rid, 'firm', c.day)) return; const e = ENTRY_COST[k.s]; out.founders.push({ r: rid, s: k.s as Sector, k: r4(clamp(CAP_W * r.w, CAP_LO * e, CAP_HI * e)) }); ix.keep.add(rid); return; }
  if (o === 'public') {
    if (mayHold(S, rid, 'pid', c.day)) return; const again = wasPublic(r), gone = (c.day - (r.pv ?? c.day - 365)) / 365.25; station(r, c.day, again ? 'V' : 'P'); delete r.pv; out.public.push(rid); ix.keep.add(rid); ix.act.add(rid);
    if (again) { cnt(S, 'ev.return'); say(c, { k: 'public', t: '{r0} visszatér a helyi közéletbe.', why: [`${num(gone)} éve került ki a közéletből`, `becsvágya ${tv(T.amb)}`, `ismertsége ${pct(r.kn, 0)}, a bizalom iránta ${pct(r.tr, 0)}`, per], r: [rid], wt: 0.35 + r.kn }); return; }
    say(c, { k: 'public', t: '{r0} belép a helyi közéletbe.', why: [`becsvágya ${tv(T.amb)}`, `közösségi érzéke ${tv(T.civ)}`, `ismertsége ${pct(r.kn, 0)}`, per], r: [rid], wt: 0.4 + r.kn }); return;
  }
  if (o === 'move' || o === 'back') {
    const g = household(S, rid), to = o === 'move' ? k.dest : -1; for (const i of g) { const p = S.r[i]; settle(p, to, c.day); if (to >= 0) { delete p.j; delete p.own; delete p.sc; } else delete p.j; if (ix.age.get(i)! >= ADULT) station(p, c.day, to >= 0 ? 'M' : 'H', to >= 0 ? String(to) : undefined); out.moved.push(i); }
    const uA = to >= 0 ? S.e.un : x.u?.(to) ?? c.env.u.v, who = g.length > 1 ? '{r0} és háztartása' : '{r0}';
    say(c, { k: o, t: to >= 0 ? `${who} elköltözött a településről.` : `${who} hazatért a településre.`, why: [`életkora ${age} év`, uVal(to >= 0 ? `helyi munkanélküliség ${pct(uA)}, az úti célnál ${pct(x.u?.(to) ?? c.env.u.v)}` : `helyi munkanélküliség ${pct(S.e.un)}`, c.env.u), per], r: [rid], wt: 0.15 + r.kn }); return;
  }
  if (o === 'pair') { pair(c, ix, rid, R, per, x); return; }
  if (o === 'marry') { r.pk = S.r[r.pr!].pk = 2; say(c, { k: 'marry', t: '{r0} és {r1} összeházasodtak.', why: [`kapcsolatuk erőssége ${num(getTie(S, rid, r.pr!), 2)}`, per], r: [rid, r.pr!], wt: 0.25 + Math.max(r.kn, S.r[r.pr!].kn) }); return; }
  if (o === 'split') { split(c, ix, rid, per); return; }
  if (o === 'child') { child(c, ix, rid, r.pr!, R, per); return; }
  if (o === 'more') { r.until = dayOf(c.y + 2, c.m, 1); return; }
  if (o === 'again') { r.edu = 1; return; }
  r.st = 'r'; delete r.j; delete r.until; station(r, c.day, 'R'); out.retired.push(rid); say(c, { k: 'retire', t: '{r0} nyugdíjba vonult.', why: [`életkora ${age} év`, `vagyona ${num(r.w, 0)} ezer dollár`, per], r: [rid], wt: 0.1 + r.kn });
}
/** Az új pár nemét egyetlen húzás dönti el (`SAME_SEX`), azután a szokásos súlyok választanak; a lakóról semmilyen hajlam nem tárolódik, és a húzás semmilyen adatát nem olvassa. */
const mateSex = (r: Res, u: number): 0 | 1 => (u < SAME_SEX ? r.sx : r.sx ? 0 : 1);
/** A partner súlya csak a nagykorúként kialakult kapcsolatot számítja; iskolai kapcsolat soha nem előny. */
function adultTie(S: FicState, a: Rid, b: Rid): number { const e = S.t[tieKey(a, b)]; return !e || e[2] === undefined || e[0].includes('s') ? 0 : e[1]; }
function pair(c: Ctx, ix: Ix, rid: Rid, R: Rng, per: string, x: LifeIn): void {
  const S = c.S, r = S.r[rid]; if (mayHold(S, rid, 'partner', c.day)) return; const u = R.f(), z = R.f(), dy = R.n(0, 4), sx = mateSex(r, R.f()), C: Rid[] = [], W: number[] = []; let hi = 0, t = 0, akin: ((b: Rid) => boolean) | undefined;
  for (const i of ix.ids) { const p = S.r[i]; if (!p || i === rid || i === S.me || p.sx !== sx || p.pr || p.loc !== r.loc || ix.dead.has(i) || p.st === 's' || mayHold(S, i, 'partner', c.day) || (akin ??= kinTo(S, rid))(i) || stepKin(S, rid, i)) continue; const w = dexp(2 * adultTie(S, rid, i) - Math.abs(p.b - r.b) / 365.25 / 6); C.push(i); W.push(w); t += w; if (w > hi) hi = w; }
  let q: Rid | null = null; if (hi > 0 && u < hi / (hi + PAIR_NEW)) { let v = z * t; q = C[C.length - 1]; for (let i = 0; i < C.length; i++) { v -= W[i]; if (v < 0) { q = C[i]; break; } } }
  else { ix.keep.add(rid); const b = Math.min(r.b + Math.round(dy * 365.25), dayOf(c.y - PARTNER_AGE, c.m, 1) - 1); q = newResident(c, 'par', { b, sx, loc: r.loc, q: r.q, st: ageAt({ b }, c.day) >= 67 ? 'r' : 'a' }, ix.keep, x.pos ?? x.posAt?.()); if (q !== null) cnt(S, 'arrive'); }
  if (q === null) return; const p = S.r[q]; r.pr = q; p.pr = rid; r.pk = p.pk = 1; stepParents(S, rid, q); if (p.own && !r.own) { r.q = p.q; r.own = 1; } else { p.q = r.q; if (r.own) p.own = 1; else delete p.own; }
  bond(S, rid, q, Math.max(TIE0.pair, getTie(S, rid, q)), 'p'); ix.keep.add(rid); ix.keep.add(q);
  say(c, { k: 'couple', t: '{r0} és {r1} élettársi kapcsolatban élnek.', why: [`kapcsolatuk erőssége ${num(getTie(S, rid, q), 2)}`, per], r: [rid, q], wt: 0.2 + Math.max(r.kn, p.kn) });
}
/** Megkülönböztetett kapcsolat (pár, szülő): ha a fejenkénti korlát kizárná, a leggyengébb nem családi kapcsolat törlődik előbb. */
function bond(S: FicState, a: Rid, b: Rid, v: number, add1: string): void {
  const k = tieKey(a, b), old = S.t[k]?.[0] ?? '', kd = old.includes(add1) ? old : old + add1, since = Math.max(adultDay(S.r[a]), adultDay(S.r[b])); setTie(S, a, b, v, kd, since); if (S.t[k]) return;
  for (const i of [a, b]) { let at = '', lo = Infinity, n = 0; for (const q of edgesOf(S).values()) { if (q.a !== i && q.b !== i) continue; n++; if (q.e[0] !== '' && q.e[0] !== 's') continue; const d = Math.abs(q.e[1]); if (d < lo || (d === lo && q.k < at)) { lo = d; at = q.k; } } if (n >= FCAPS.per && at) cutTie(S, at); }
  setTie(S, a, b, v, kd, since);
}
function split(c: Ctx, ix: Ix, rid: Rid, per: string): void {
  const S = c.S, r = S.r[rid], q = r.pr!, p = S.r[q], v = getTie(S, rid, q); unpair(S, rid); const k = S.t[tieKey(rid, q)]; if (k) setTie(S, rid, q, k[1] - SPLIT_CUT, k[0].replace('p', ''));
  // a közös lakás a vagyonosabbé marad
  if (r.own && p.own && r.loc === p.loc) delete (r.w >= p.w ? p : r).own; wards(c, kidsOf(ix, rid, q));
  say(c, { k: 'split', t: '{r0} és {r1} különváltak.', why: [`kapcsolatuk erőssége ${num(v, 2)}`, per], r: [rid, q], wt: 0.2 + Math.max(r.kn, p.kn) });
}
function unpair(S: FicState, rid: Rid): void { const r = S.r[rid], p = mate(S, r); if (p) { delete p.pr; delete p.pk; } delete r.pr; delete r.pk; }
function child(c: Ctx, ix: Ix, a: Rid, b: Rid, R: Rng, per: string): void {
  const S = c.S, A = S.r[a], B = S.r[b], first = R.bool(), back = R.int(0, 27), sx = (R.bool() ? 1 : 0) as 0 | 1, keep = new Set([...ix.keep, a, b, ...kidsOf(ix, a, b)]); if (!room(c, keep, true)) return;
  const P = first ? A : B, O = first ? B : A, born = c.day - back, gp = [...new Set([...(A.pa ?? []), ...(B.pa ?? [])])], key = 'kid' + S.nr;
  const kid = newResident(c, key, { b: born, sx, n: childName(c, key, sx, born, surname(P.n), surname(O.n)), g: childSigns(R, [signs(c.us, A), signs(c.us, B)]), fam: P.fam, pa: [a, b], gp, loc: A.loc, q: A.q, st: 's', edu: 0, w: 0, kn: 0 }, keep); if (kid === null) return; cnt(S, 'ev.child');
  const old = kidsOf(ix, a, b).filter((i) => S.r[i]); setTie(S, a, kid, TIE0.parent); setTie(S, b, kid, TIE0.parent); for (const i of old) setTie(S, i, kid, TIE0.sib); add(ix.kids, a, kid); add(ix.kids, b, kid);
  say(c, { k: 'birth', t: '{r0} és {r1} családjába gyermek érkezett: {r2}.', why: [`kapcsolatuk erőssége ${num(getTie(S, a, b), 2)}`, `eddigi gyermekeik száma ${old.length}`, per], r: [a, b, kid], wt: 0.2 + Math.max(A.kn, B.kn) });
}

// ---------------------------------------------------------------- haláleset, öröklés
/**
 * Haláleset: a hagyaték szétosztása, a cégrészek örökösei, a pár és az árvák helyzete, az archívum. A lakó ezután nincs a névsorban.
 * Pénz: a hagyaték 90%-a a páré, különben egyenlően a gyermekeké, különben a névsoron kívülre kerül. Kiskorú része a saját `w` mezőjében várja a 18. születésnapját (addig is a háztartás vagyonába számít).
 * Cégrész: csak nagykorú, aki vállalja; sorrend: pár, gyermekek, testvérek, a testvérek gyermekei. Kiskorú örökös részét a gyám vállalhatja tulajdonosként, különben eladó, és az ára a kiskorút illeti (`owed`).
 */
export function onDeath(c: Ctx, rid: Rid): DeathOut {
  const S = c.S, r = S.r[rid], out: DeathOut = { shares: [], owed: [] }; if (!r) return out; const age = ageAt(r, c.day), R = rngFor(c.us, 'fic:heir', rid, c.day), P = r.pr !== undefined && S.r[r.pr] ? r.pr : '';
  const all = idsOf(S.r).filter((i) => i !== rid).sort((a, b) => S.r[a].b - S.r[b].b || no(a) - no(b)), kids = all.filter((i) => S.r[i].pa?.includes(rid)), sibs = all.filter((i) => r.pa && S.r[i].pa?.some((p) => r.pa!.includes(p))), nie = all.filter((i) => S.r[i].pa?.some((p) => sibs.includes(p)) && !kids.includes(i));
  const w = Math.max(0, r.w), net = r4(w * ESTATE), to = P ? [P] : kids; if (r.w < 0) cnt(S, 'estDebt', r.w); cnt(S, 'estCost', w - net);
  if (to.length) { const part = r4(net / to.length); for (const i of to) S.r[i].w = r4(S.r[i].w + part); cnt(S, 'estRound', net - part * to.length); } else cnt(S, 'estOut', net);
  // a pár és a kapcsolatok
  if (P) unpair(S, rid); toOld(S, rid, c.day); delete S.r[rid]; touchIds(S.r); for (const q of edgesOf(S).values()) if (q.a === rid || q.b === rid) cutTie(S, q.k);
  wards(c, idsOf(S.r).filter((i) => S.r[i].gd === rid || kids.includes(i)));
  for (const b of idsOf(S.b)) {
    const f = S.b[b], own = f.o.find((s) => s[0] === rid); if (!own) continue; let rest = own[1]; const got: [Rid, number][] = [];
    for (const cls of [P ? [P] : [], kids, sibs, nie]) {
      if (!cls.length || rest <= 0) continue; const each = rest / cls.length, yes: Rid[] = [], sold: Rid[] = []; let free = 0;
      for (const i of cls) {
        const minor = ageAt(S.r[i], c.day) < ADULT, g = minor ? guardianOf(c, i) : i, u = R.f(), ok = g !== '' && !mayHold(S, g, 'firm', c.day) && u < sigmoid(1.5 * (trait(c.us, S.r[g], T.biz) - 0.5) + 1.5 * (trait(c.us, S.r[g], T.fam) - 0.5));
        if (ok) { yes.push(g); got.push([g, each]); } else if (minor) sold.push(i); else free += each;
      }
      for (const i of sold) { out.shares.push([b, r4(each)]); out.owed.push([b, r4(each), i]); rest -= each; }
      rest -= each * yes.length; if (free > 0 && yes.length) { for (const i of yes) got.push([i, free / yes.length]); rest -= free; } if (rest < 1e-9) rest = 0;
    }
    if (rest > 0) out.shares.push([b, r4(rest)]); heirs(S, b, rid, got);
    if (got.length) { const n = [...new Set(got.map((g) => g[0]))], top = n[0]; say(c, { k: 'heir', t: `${f.n}: {r1} tulajdonrésze {r0} kezébe került.`, why: [`az örökölt rész ${pct(got.reduce((s, g) => s + g[1], 0), 0)}`, `családi kötődése ${num(trait(c.us, S.r[top], T.fam), 2)}, üzleti érzéke ${num(trait(c.us, S.r[top], T.biz), 2)}`], r: [top, rid], b: [b], wt: 0.5 + S.r[top].kn }); for (const i of n) station(S.r[i], c.day, 'B', b); }
  }
  cnt(S, 'dead'); if (age >= ADULT) say(c, { k: 'death', t: 'Elhunyt {r0}.', why: [`életkora ${age} év`, `az ilyen korúak éves halálozási aránya ${pct(yearRate(r.sx, age, c.y))}`], r: [rid], wt: 0.3 + r.kn });
  return out;
}
/** A cég tulajdonosi listája az örökösökkel; a gazdátlan rész külső tulajdonosként (`x`) áll az eladásig, így az összeg mindig 1. */
function heirs(S: FicState, b: Fid, dead: Rid, got: readonly [Rid, number][]): void {
  const m = new Map<Rid | 'x', number>(); for (const [i, v] of S.b[b].o) if (i !== dead) m.set(i, (m.get(i) ?? 0) + v); for (const [i, v] of got) m.set(i, (m.get(i) ?? 0) + v);
  const o: [Rid | 'x', number][] = []; let s = 0; for (const [i, v] of m) if (i !== 'x') { const x = r4(v); o.push([i, x]); s += x; } const x = r4(1 - s); if (x >= 0.0005) o.push(['x', x]); else if (o.length) o[0][1] = r4(o[0][1] + x); S.b[b].o = o;
}
/** Archív bejegyzés legfeljebb három állomással: az első tisztség vagy cég, a legmagasabb tisztség, az utolsó. Túlcsordulásnál a legrégebbi olyan bejegyzés törlődik, amelynek nincs élő leszármazottja. */
function toOld(S: FicState, rid: Rid, day?: number): void {
  const r = S.r[rid], C = r.car, at = new Set<number>(), rank = (s: Res['car'][number]): number => (!'KEA'.includes(s[1]) || s[2] === undefined || s[2][0] === 'b' ? 0 : s[2][0] !== 'F' ? 5 : s[2] === 'FM' ? 4 : s[2] === 'FJ' ? 3 : s[2][1] === 'S' ? 1 : 2);
  const first = C.findIndex((s) => 'KEAFB'.includes(s[1]) && s[2] !== undefined); if (first >= 0) at.add(first); let top = -1; C.forEach((s, i) => { if (rank(s) > 0 && (top < 0 || rank(s) > rank(C[top]))) top = i; }); if (top >= 0) at.add(top); if (C.length) at.add(C.length - 1);
  const o: Old = { i: rid, n: r.n, b: r.b, fam: r.fam, car: [...at].sort((a, b) => a - b).slice(0, CAR_OLD).map((i) => C[i]) }; if (day !== undefined) o.d = day; if (r.pa) o.pa = [...r.pa]; if (r.pid !== undefined && C.some((s) => 'EA'.includes(s[1]) && s[2] !== undefined && !/^[Fb]/.test(s[2]))) o.pid = r.pid; S.a.push(o); // a motor személyére csak a településen túli tisztség viselőjénél marad hivatkozás: a többit a motor a saját korlátai szerint ritkíthatja
  while (S.a.length > FCAPS.old) {
    const up = new Set<Rid>(), q: Rid[] = [], M = new Map(S.a.map((a) => [a.i, a.pa ?? []])), push = (i: Rid): void => { if (!up.has(i)) { up.add(i); q.push(i); } }; for (const i of rawOf(S.r)) if (i !== rid) { for (const p of S.r[i].pa ?? []) push(p); for (const p of S.r[i].gp ?? []) push(p); }
    for (let i = 0; i < q.length; i++) for (const p of M.get(q[i]) ?? S.r[q[i]]?.pa ?? []) push(p); const i = S.a.findIndex((a) => !up.has(a.i)); S.a.splice(i < 0 ? 0 : i, 1);
  }
}

// ---------------------------------------------------------------- kapcsolatok
/** Két lakó kapcsolatának olvasott fajtái a mai állapotból; két kiskorúnál csak barátság. */
export function relationOf(c: Ctx, a: Rid, b: Rid): ('friend' | 'rival' | 'ally' | 'mentor')[] {
  const S = c.S, x = S.r[a], y = S.r[b], o: ReturnType<typeof relationOf> = []; if (!x || !y) return o; const v = getTie(S, a, b), A = ageAt(x, c.day), B = ageAt(y, c.day); if (v >= READ.friend) o.push('friend'); if (A < ADULT || B < ADULT) return o;
  if (v <= READ.rival) o.push('rival'); const pa = x.pid !== undefined ? c.us.ppl.a[x.pid]?.p : undefined, pb = y.pid !== undefined ? c.us.ppl.a[y.pid]?.p : undefined, list = S.mv.some((m) => [m.h, ...m.m].includes(a) && [m.h, ...m.m].includes(b));
  if (v >= READ.ally && (list || (pa !== undefined && pa !== '' && pa === pb))) o.push('ally'); if (v >= READ.mentor && Math.abs(A - B) >= READ.gap && x.j !== undefined && x.j === y.j) o.push('mentor'); return o;
}
/** Versengő cégek tulajdonosai: a helyi létszámarányok szorzatának négyszerese, legfeljebb 1. */
function rivalry(S: FicState, own: Ix['own'], a: Rid, b: Rid): number {
  let v = 0; const X = own.get(a), Y = X && own.get(b); if (!X || !Y) return 0; for (const f of X) for (const g of Y) { const F = S.b[f], G = S.b[g]; if (f === g || F.s !== G.s || F.loc >= 0 || G.loc >= 0) continue; let t = 0; for (const h of rawOf(S.b)) if (S.b[h].s === F.s && S.b[h].loc < 0) t += S.b[h].e; if (t > 0) v = Math.max(v, (4 * F.e * G.e) / (t * t)); }
  return Math.min(1, v);
}
/**
 * Havi találkozások közös színtereken, és negyedévente a többi kapcsolat halványulása.
 * Kiskorúak: egymás között csak nem negatív barátság; kiskorú és nagykorú között csak a család mozog, a korábbi iskolai barátság a 18. születésnapig változatlan, új kapcsolat nem jön létre.
 */
export function tiesMonth(c: Ctx, x: TieIn = {}): void {
  const S = c.S, ids = idsOf(S.r), Q = resOf(S), age = new Map<Rid, number>(), own: Ix['own'] = new Map(); if (ids.length < 2) return; for (let k = 0; k < ids.length; k++) age.set(ids[k], ageAt(Q[k], c.day));
  // színterek: a lakók egy bejárásából; egy lakó színtereit csak akkor állítjuk össze, ha a sorsolás őt adja
  const home = new Map<Rid, Rid[]>(), near: Rid[][] = [[], []], school: Rid[][] = [[], [], []], job = new Map<string, Rid[]>(), rival: Rid[][] = [[], [], [], [], [], []], council: Rid[] = [], board: Rid[] = [];
  // a közös lakásban élő szülőpár gyermekénél nem kell eldönteni, melyikükhöz áll közelebb: a háztartás a páré
  const hearth = (i: Rid, r: Res): Rid => { const h = age.get(i)! < ADULT ? (bothOf(S, r) ? r.pa![0] : homeOf(S, i) || i) : i, q = h === i ? r : S.r[h], p = q.pr; return p !== undefined && S.r[p]?.loc === q.loc && no(p) < no(h) ? p : h; };
  for (const b of idsOf(S.b)) { const f = S.b[b]; for (const [i] of f.o) if (i !== 'x' && S.r[i]) { add(own, i, b); if (f.loc < 0 && !rival[f.s].includes(i)) rival[f.s].push(i); } }
  let kidNear = false; // a szomszédságok tagjai nagykorúak, ha a havi életpálya lefutott
  for (let k = 0; k < ids.length; k++) { const i = ids[k], r = Q[k], a = age.get(i)!; if (a < ADULT || r.pr !== undefined || r.pa !== undefined) add(home, hearth(i, r), i); if (r.loc >= 0) continue; if (r.st === 's') { if (a >= 6) school[a < HIGH_FROM ? 2 : r.sc ?? 0].push(i); } else { near[r.q].push(i); if (a < ADULT) kidNear = true; } if (r.j !== undefined && r.j[0] !== 'x' && a >= ADULT) add(job, r.j, i); }
  for (const o of idsOf(S.of)) { const h = S.of[o].h; if (!h || !S.r[h]) continue; if (o === 'FM' || o[1] === 'C') council.push(h); else if (o === 'FH' || o[1] === 'S') board.push(h); }
  const runs = keys(S.cd), settings = (i: Rid, r: Res): Group[] => {
    const o: Group[] = [], put = (kind: string, m?: Rid[]): void => { if (m && m.length > 1 && (m === near[r.q] || m.includes(i))) o.push({ kind, m }); }; put('home', home.get(hearth(i, r)));
    if (r.loc < 0) { if (r.st === 's') put('school', school[age.get(i)! < HIGH_FROM ? 2 : r.sc ?? 0]); else put('near', near[r.q]); if (r.j !== undefined && r.j[0] !== 'x') put(r.j === 'p' ? 'civil' : 'work', job.get(r.j)); }
    put('council', council); put('board', board); for (const m of S.mv) if (m.h === i || m.m.includes(i)) put('list', [...new Set([m.h, ...m.m])].filter((q) => S.r[q])); for (const k of runs) if (S.cd[k].some((q) => q.r === i)) put('run', S.cd[k].map((q) => q.r).filter((q) => S.r[q]));
    const L = own.get(i); if (L) for (const b of L) { put('own', S.b[b].o.map((q) => q[0]).filter((q) => S.r[q])); if (S.b[b].loc < 0) put('rival', rival[S.b[b].s]); } return o;
  };
  // minden lakó a saját forrásából kezdeményez: egy tőle független lakó felvétele az ő találkozásait nem változtatja meg
  const met = new Set<string>();
  for (let n = 0; n < ids.length; n++) {
    const a = ids[n], R = rngFor(c.us, 'fic:tie', a, c.day); if (R.f() >= TIE.n / FCAPS.fold) continue; const A = Q[n], u = R.f(), z = R.f(), e = R.n(0, TIE.sd), L = settings(a, A); let t = 0; for (const g of L) t += SET[g.kind][0]; if (t <= 0) continue;
    let v = u * t, g = L[0]; for (const k of L) { g = k; v -= SET[k.kind][0]; if (v < 0) break; }
    const kind = g.kind; let b: Rid;
    if (kind === 'near' && !kidNear && age.get(a)! >= ADULT) { const m = g.m, w = m.indexOf(a), k = Math.min(m.length - 2, Math.floor(z * (m.length - 1))); b = m[k < w ? k : k + 1]; } // csupa nagykorú: mindenki más szóba jön
    else { const O = g.m.filter((b) => b !== a && mayMeet(S, age, kind, a, b)); if (!O.length) continue; b = O[Math.min(O.length - 1, Math.floor(z * O.length))]; }
    const k = tieKey(a, b); if (met.has(k)) continue; met.add(k);
    const B = S.r[b], kids = age.get(a)! < ADULT || age.get(b)! < ADULT, old = S.t[k]; const d = unlike(c.us, A, B);
    let run = 0; for (const o in S.cd) { const C = S.cd[o]; if (C.some((q) => q.r === a) && C.some((q) => q.r === b)) { run = 1; break; } } const clash = kids ? 0 : clamp01(rivalry(S, own, a, b) + run + (x.clash?.(a, b) ?? 0));
    const aim = TIE.a0 + TIE.like * (1 - 2 * d) + TIE.shared * SET[kind][1] + TIE.soc * (trait(c.us, A, T.soc) + trait(c.us, B, T.soc) - 1) - TIE.clash * clash, v0 = old?.[1] ?? 0, v1 = r4(clamp(v0 + TIE.rate * (aim - v0) + e, kids ? 0 : -1, 1));
    if (old) { old[1] = v1; if (!kids && v0 > READ.rival && v1 <= READ.rival) say(c, { k: 'tie', t: '{r0} és {r1} vetélytársak lettek.', why: [`kapcsolatuk erőssége ${num(v1, 2)}`, `érdekellentétük ${num(clash, 2)}`], r: [a, b], wt: 0.2 + Math.max(A.kn, B.kn) }); continue; }
    if (Math.abs(v1) >= TIE.min) meet(S, a, b, k, kids ? [kind === 'school' ? 's' : '', v1] : ['', v1, Math.max(adultDay(A), adultDay(B))]);
  }
  if (c.m % FADE_M === 0) upkeep(c, [...edgesOf(S).values()], age, own, met);
}
interface Group { kind: string; m: Rid[] }
/** Új kapcsolat a `setTie` korlátaival (fejenként és összesen; a leggyengébb fajta nélküli enged helyet), a kapcsolatok egyetlen bejárásával. */
function meet(S: FicState, a: Rid, b: Rid, k: string, row: Edge['e']): void {
  const E = edgesOf(S), at: (Edge | undefined)[] = [undefined, undefined, undefined], n = [0, 0, E.size], full = E.size >= FCAPS.ties, out: Edge[] = [];
  const less = (x: Edge, y: Edge | undefined): boolean => { if (!y) return true; const v = Math.abs(x.e[1]) - Math.abs(y.e[1]); return v < 0 || (v === 0 && x.k < y.k); };
  for (const q of E.values()) { const A = q.a === a || q.b === a, B = q.a === b || q.b === b; if (!A && !B && !full) continue; const free = q.e[0] === ''; if (A) { n[0]++; if (free && less(q, at[0])) at[0] = q; } if (B) { n[1]++; if (free && less(q, at[1])) at[1] = q; } if (free && full && less(q, at[2])) at[2] = q; }
  const need = (i: number): boolean => { const q = at[i]; if (!q || (row[0] === '' && Math.abs(q.e[1]) >= Math.abs(row[1]))) return false; if (!out.includes(q)) out.push(q); return true; };
  if ((n[0] >= FCAPS.per && !need(0)) || (n[1] >= FCAPS.per && !need(1)) || (!out.length && n[2] >= FCAPS.ties && !need(2))) return; for (const q of out) cutTie(S, q.k); putTie(S, k, row);
}
/** Átlagos eltérés a 14 vonásban (0…1). */
function unlike(us: UsState, a: Res, b: Res): number {
  const x = (a.pid !== undefined ? us.ppl.a[a.pid] : undefined)?.g ?? a.g, y = (b.pid !== undefined ? us.ppl.a[b.pid] : undefined)?.g ?? b.g; let d = 0; // az első hét jel a motor személyéé (types: trait)
  for (let k = 0; k < TRAITS.length; k++) d += Math.abs(get1(k < 7 ? x : a.g, k) / 63 - get1(k < 7 ? y : b.g, k) / 63); return d / TRAITS.length;
}
/** Szabad-e két lakónak e színtéren találkoznia: nagykorúak igen; kiskorúak az iskolában egy év korkülönbségig vagy a családban; kiskorú és nagykorú csak rokonként. */
function mayMeet(S: FicState, age: Map<Rid, number>, kind: string, a: Rid, b: Rid): boolean {
  const x = age.get(a)! < ADULT, y = age.get(b)! < ADULT; if (!x && !y) return true; if (kind === 'home') return S.r[a].pa?.includes(b) || S.r[b].pa?.includes(a) || kin(S, a, b); return x && y && kind === 'school' && Math.abs(S.r[a].b - S.r[b].b) <= 550;
}
/** Negyedévente: halványulás, törlés, a nagykorúság napja, a társtulajdonosi jel egyeztetése a cégekkel. */
function upkeep(c: Ctx, E: readonly Edge[], age: Map<Rid, number>, own: Ix['own'], met: ReadonlySet<string>): void {
  const S = c.S, f = dexp((-TIE.fade * FADE_M) / 12), fk = dexp((-TIE.kin * FADE_M) / 12), co = new Set<string>();
  for (const [a, L] of own) for (const b of L) for (const [i] of S.b[b].o) if (i !== 'x' && S.r[i] && no(a) < no(i)) { const k = tieKey(a, i); if (co.has(k)) continue; co.add(k); const e = S.t[k]; if (!e) setTie(S, a, i, TIE0.own, 'c', Math.max(adultDay(S.r[a]), adultDay(S.r[i]))); else if (!e[0].includes('c')) e[0] += 'c'; }
  for (const { a, b, k, e } of E) {
    const x = age.get(a), y = age.get(b); if (x === undefined || y === undefined) { cutTie(S, k); continue; }
    const A = S.r[a], B = S.r[b], fam = nearKin(A, a, B, b), kids = x < ADULT || y < ADULT; if (e[0].includes('c') && !co.has(k)) e[0] = e[0].replace('c', '');
    // ami kiskorúként kezdődött, iskolai eredetű marad: párválasztásnál soha nem számít
    if (!kids && e[2] === undefined) { if (!fam && !e[0].includes('s')) e[0] += 's'; e[2] = Math.max(adultDay(A), adultDay(B)); }
    if (met.has(k) || (kids && (x >= ADULT || y >= ADULT) && !fam)) continue; e[1] = r4(e[1] * (fam ? fk : f)); if (Math.abs(e[1]) < TIE.min && (e[0] === '' || e[0] === 's')) cutTie(S, k);
  }
}

// ---------------------------------------------------------------- családok és befolyás
export interface Influence { h: Hid; I: number; pt: number[]; w: number; j: number; o: number }
/**
 * Minden élő leszármazás e napi befolyása. A `pt` öt eleme a súlyozott rész (vagyon, munkahelyek, tisztségek, média, kapcsolatok); összegük `I`, és az összes leszármazás `I`-jének összege 1.
 * Ami senkié (külső tulajdonosok munkahelyei, közösségi lap), az nem számít bele: a részek a leszármazások összegéhez igazodnak.
 * A névsor összevonása könyvelés, nem életesemény: a névtelenné vált családtagok vagyona és kapcsolatai (`House.bg`) továbbra is a családé, ezért a befolyás nem attól függ, kit tart meg név szerint a névsor.
 */
export function influenceOf(c: Ctx, x: InfluenceIn = {}): Influence[] {
  const S = c.S, F = new Map<Hid, Influence & { v: number[] }>(); const put = (h: Hid): void => { if (!F.has(h)) F.set(h, { h, I: 0, pt: [], w: 0, j: 0, o: 0, v: [0, 0, 0, 0, 0] }); }; for (const i of idsOf(S.r)) put(S.r[i].fam); for (const h in S.h) if (S.h[h].bg) put(h);
  const L = [...F.values()].sort((a, b) => no(a.h) - no(b.h)), at = (i: Rid): Influence & { v: number[] } => F.get(S.r[i].fam)!;
  for (const i of idsOf(S.r)) at(i).w += Math.max(0, S.r[i].w); for (const h in S.h) { const g = S.h[h].bg; if (g) { const z = F.get(h)!; z.w += g[0]; z.v[4] += g[1]; } }
  for (const b of idsOf(S.b)) { const f = S.b[b]; for (const [i, s] of f.o) if (i !== 'x' && S.r[i]) { const z = at(i); z.w += s * Math.max(0, f.k - f.d); if (f.loc < 0) { z.j = Math.max(z.j, f.e); z.v[1] += s * f.e; } if (b === S.m.f) z.v[3] += s * S.m.reach; } }
  for (const o of idsOf(S.of)) { const h = S.of[o].h; if (h && S.r[h]) at(h).o += OFFICE_W[o.slice(0, 2)] ?? 0; }
  for (const k of keys(S.t)) { const [ka, kb] = k.split('|'), a = S.r[ka], b = S.r[kb], v = S.t[k][1]; if (!a || !b || a.fam === b.fam || v <= 0 || ageAt(a, c.day) < ADULT || ageAt(b, c.day) < ADULT) continue; F.get(a.fam)!.v[4] += v; F.get(b.fam)!.v[4] += v; }
  for (const z of L) { z.v[0] = z.w; z.v[2] = z.o; if (x.share) { const s = x.share(S, z.h); z.v[0] = s.wealth; z.v[1] = s.jobs; z.v[3] = s.media; } if (x.office) { z.o = x.office(S, c.us, z.h); z.v[2] = z.o; } }
  const sum = [0, 0, 0, 0, 0]; for (const z of L) z.v.forEach((v, k) => { sum[k] += Math.max(0, v); }); let W = 0; INF_W.forEach((w, k) => { if (sum[k] > 0) W += w; });
  return L.map(({ h, v, w, j, o }) => { const pt = v.map((q, k) => (sum[k] > 0 ? (INF_W[k] / W) * Math.max(0, q) / sum[k] : 0)); return { h, I: pt.reduce((a, b) => a + b, 0), pt, w, j, o }; });
}
/** Az összevont lakó vagyona és más családokhoz fűződő, nagykorúak közötti pozitív kapcsolatai a rangsorolt családjának névtelen részéhez kerülnek; a kapcsolat a másik fél családjánál is megmarad. */
function intoBg(S: FicState, i: Rid, day: number): void {
  const r = S.r[i], H1 = S.h[r.fam]; if (!H1) return; let t = 0; for (const { a, b, e } of edgesOf(S).values()) { const o = a === i ? b : b === i ? a : ''; if (o && e[1] > 0 && S.r[o] && S.r[o].fam !== r.fam && ageAt(S.r[o], day) >= ADULT && ageAt(r, day) >= ADULT) { t += e[1]; const H2 = S.h[S.r[o].fam]; if (H2) H2.bg = [H2.bg?.[0] ?? 0, r4((H2.bg?.[1] ?? 0) + e[1])]; } }
  H1.bg = [r4((H1.bg?.[0] ?? 0) + Math.max(0, r.w)), r4((H1.bg?.[1] ?? 0) + t)];
}
const PART_HU = ['vagyon', 'munkahelyek', 'tisztségek', 'helyi sajtó', 'kapcsolatok'];
const rankOf = (S: FicState): Hid[] => keys(S.h).sort((a, b) => S.h[b].inf - S.h[a].inf || no(a) - no(b));
/** Januári befolyás: közeledés a friss értékhez (az öt rész ugyanazzal az ütemmel, így az összegük mindig az `inf`), bejegyzés, kiesés, bejegyzések. A nyitó napon bejegyzett, még nem számolt családok a teljes értéket kapják. */
export function influenceYear(c: Ctx, x: InfluenceIn = {}): void {
  const S = c.S, yr = c.m === 1, fade = dexp(-1 / BG_TAU); if (yr) for (const h in S.h) { const g = S.h[h].bg; if (!g) continue; g[0] = r4(g[0] * fade); g[1] = r4(g[1] * fade); if (g[0] < 1 && g[1] < TIE.min) delete S.h[h].bg; }
  const before = rankOf(S), L = influenceOf(c, x), M = new Map(L.map((z) => [z.h, z])), was = new Map(before.map((h) => [h, { inf: S.h[h].inf, pt: S.h[h].pt, pk: S.h[h].pk }]));
  for (const h of before) { const z = M.get(h), H1 = S.h[h], I = z?.I ?? 0, open = H1.pk === 0 && H1.since === S.an; H1.inf = r4(open ? I : H1.inf + INF_RATE * (I - H1.inf)); H1.pt = H1.pt.map((v, k) => { const q = z?.pt[k] ?? 0; return r4(open ? q : v + INF_RATE * (q - v)); }); H1.pk = Math.max(H1.pk, H1.inf); if (I < INF_OUT) { H1.low ??= c.day; if (c.day - H1.low >= INF_YEARS * 365) { delete S.h[h]; cnt(S, 'houseOut'); } } else delete H1.low; }
  for (const z of [...L].sort((a, b) => b.I - a.I || no(a.h) - no(b.h))) {
    if (S.h[z.h] || z.I < INF_OUT || !(z.j >= INF_STAFF || z.o > 0 || z.I >= INF_IN)) continue; const inf = r4(INF_RATE * z.I);
    if (keys(S.h).length >= FCAPS.houses) { const lo = rankOf(S).pop()!; if (S.h[lo].inf >= inf) continue; delete S.h[lo]; cnt(S, 'houseOut'); }
    let e = ''; for (const i of idsOf(S.r)) if (S.r[i].fam === z.h && (e === '' || S.r[i].b < S.r[e].b)) e = i; if (!e) continue; S.h[z.h] = { n: surname(S.r[e].n), inf, pt: z.pt.map((v) => r4(INF_RATE * v)), pk: inf, since: c.day }; cnt(S, 'houseIn');
  }
  const after = rankOf(S); if (yr) for (const h of after) { const H1 = S.h[h], v = Math.round(clamp01(H1.inf) * 4095); H1.hy = ((H1.hy ?? '') + A64[v >> 6] + A64[v & 63]).slice(-2 * HY_MAX); }
  for (const h of after) {
    const w = was.get(h), H1 = S.h[h], ra = after.indexOf(h) + 1, rb = w ? before.indexOf(h) + 1 : 0; if (w && w.pk === 0) continue; const dv = H1.inf - (w?.inf ?? 0); if (!(w && ra < rb && ra <= 5) && Math.abs(dv) < INF_NEWS && !(!w && ra <= 5)) continue;
    let head = ''; for (const i of idsOf(S.r)) if (S.r[i].fam === h && ageAt(S.r[i], c.day) >= ADULT && (head === '' || S.r[i].kn > S.r[head].kn)) head = i; if (!head) continue;
    const ch = H1.pt.map((v, i) => (v - (w?.pt[i] ?? 0)) * (dv < 0 ? -1 : 1)); let k = 0; for (let i = 1; i < 5; i++) if (ch[i] > ch[k]) k = i;
    // ha a kiírt érték nem változott, csak a rangsorbeli hely a hír, és az oka is az
    const flat = w !== undefined && pct(w.inf) === pct(H1.inf);
    say(c, { k: 'house', t: !w ? `{r0} családja bekerült a befolyásos családok közé; helye: ${ra}.` : flat ? `{r0} családja előrébb került a befolyásos családok között; helye: ${ra}.` : `{r0} családjának befolyása ${dv >= 0 ? 'nőtt' : 'csökkent'}; helye a családok között: ${ra}.`, why: [flat ? `a rangsorban ${rb}. helyről ${ra}. helyre lépett, befolyása ${pct(H1.inf)}` : `befolyása ${pct(w?.inf ?? 0)} után ${pct(H1.inf)}`, `a legtöbbet változó rész: ${PART_HU[k]}, ${pct(w?.pt[k] ?? 0)} után ${pct(H1.pt[k])}`], r: [head], wt: 0.3 + 2 * Math.abs(dv) + (ra === 1 ? 0.3 : 0) });
  }
}
/** Két család viszonya: a nagykorú tagjaik közötti kapcsolatok ismertséggel súlyozott átlaga; 0, ha nincs ilyen. */
export function houseTie(c: Ctx, a: Hid, b: Hid): number {
  const S = c.S; let s = 0, t = 0; for (const k of keys(S.t)) { const [ka, kb] = k.split('|'), x = S.r[ka], y = S.r[kb]; if (!x || !y || !((x.fam === a && y.fam === b) || (x.fam === b && y.fam === a)) || ageAt(x, c.day) < ADULT || ageAt(y, c.day) < ADULT) continue; const w = 0.02 + x.kn + y.kn; s += w * S.t[k][1]; t += w; }
  return t > 0 ? r4(s / t) : 0;
}

// ---------------------------------------------------------------- vonások lassú mozgása
/** Egy vonás egy jelnyi (1/63) lépése; csak a modul saját hét vonásánál hívjuk. */
function shift(r: Res, k: number, d: 1 | -1): void { r.g = r.g.slice(0, k) + signOf(clamp(get1(r.g, k) + d, 0, 63) / 63) + r.g.slice(k + 1); }
/** Januári lépés a nagykorúak élethelyzete felé: tulajdonosnál az üzleti érzék, tisztségviselőnél a közösségi érzék, kiskorú gyermek szülőjénél a családi kötődés; vonásonként legfeljebb egy jel, a célérték fölött nem mozdul. */
export function driftYear(c: Ctx): void {
  const S = c.S, own = new Set<Rid>(), seat = new Set<Rid>(), par = new Set<Rid>(), ids = idsOf(S.r); for (const b of rawOf(S.b)) for (const [i] of S.b[b].o) own.add(i); for (const o of rawOf(S.of)) seat.add(S.of[o].h); for (const i of ids) if (ageAt(S.r[i], c.day) < ADULT) for (const p of S.r[i].pa ?? []) par.add(p);
  for (const i of ids) { const r = S.r[i]; if (ageAt(r, c.day) < ADULT) continue; const R = rngFor(c.us, 'fic:drift', i, c.day); for (const [k, on] of [[T.biz, own], [T.civ, seat], [T.fam, par]] as const) if (R.f() < DRIFT_P && on.has(i) && get1(r.g, k) / 63 < DRIFT_TO) shift(r, k, 1); }
}

// ---------------------------------------------------------------- a névsor összevonása
/** Januári összevonás a küszöbig (`FCAPS.fold`). */
export function foldPeople(c: Ctx): void { fold(c, FCAPS.fold); }
/** Közszereplő, tulajdonos, nyugdíj előtti ismert lakó vagy a játékos: ő és közvetlen családja (szülő, pár, gyermek) névvel marad. */
function fold(c: Ctx, to: number, keep?: ReadonlySet<Rid>): void {
  const S = c.S; let n = Object.keys(S.r).length; if (n <= to) return; const ids = idsOf(S.r), hot = actives(c); for (const b of rawOf(S.b)) for (const [i] of S.b[b].o) if (i !== 'x') hot.add(i); for (const i of ids) if ((S.r[i].kn >= FOLD_KN && S.r[i].st !== 'r') || i === S.me) hot.add(i);
  const safe = new Set(hot), fam = new Map<Hid, number>(), kn = new Map<Rid, number>(); for (const i of keep ?? []) safe.add(i);
  for (const i of ids) {
    const r = S.r[i], a = ageAt(r, c.day); if (r.org === 'c') { safe.add(i); if (r.pr) safe.add(r.pr); } if (hot.has(i)) { if (r.pr) safe.add(r.pr); for (const p of r.pa ?? []) safe.add(p); } if (r.pa?.some((p) => hot.has(p))) safe.add(i);
    if (a < FOLD_AGE && S.h[r.fam]) fam.set(r.fam, (fam.get(r.fam) ?? 0) + 1); let v = r.st === 'r' ? 0 : r.kn; if (a < ADULT) { for (const p of [...parentsOf(S, r), ...(r.gd ? [r.gd] : [])]) v = Math.max(v, S.r[p]?.kn ?? 0); } kn.set(i, v);
  }
  // összevonási sorrend: ismertségi sáv (kiskorúnál a szülőké), azon belül az idősebb előbb
  const band = (i: Rid): number => Math.floor(kn.get(i)! / FOLD_BAND), Q = ids.filter((i) => !safe.has(i)).sort((a, b) => band(a) - band(b) || S.r[a].b - S.r[b].b || no(a) - no(b));
  for (let go = true; go && n > to;) {
    go = false; for (const i of Q) {
      const r = S.r[i]; if (!r) continue; const u = r.pr !== undefined && S.r[r.pr] ? [i, r.pr] : [i]; if (u.some((k) => safe.has(k))) continue;
      // kiskorú gyermek szülője vagy gyámja nem tűnhet el a névsorból a gyermek előtt
      if (ids.some((k) => S.r[k] && (S.r[k].pa?.some((p) => u.includes(p)) || (S.r[k].gd !== undefined && u.includes(S.r[k].gd!))) && ageAt(S.r[k], c.day) < ADULT)) continue;
      const lose = new Map<Hid, number>(); for (const k of u) if (ageAt(S.r[k], c.day) < FOLD_AGE && fam.has(S.r[k].fam)) lose.set(S.r[k].fam, (lose.get(S.r[k].fam) ?? 0) + 1); if ([...lose].some(([h, x]) => fam.get(h)! - x < FOLD_KEEP)) continue;
      for (const [h, x] of lose) fam.set(h, fam.get(h)! - x); for (const k of u) intoBg(S, k, c.day); unpair(S, i); for (const k of u) { cnt(S, 'foldW', S.r[k].w); toOld(S, k); delete S.r[k]; touchIds(S.r); n--; } for (const q of edgesOf(S).values()) if (u.includes(q.a) || u.includes(q.b)) cutTie(S, q.k); cnt(S, 'fold', u.length); go = true; break;
    }
  }
}
