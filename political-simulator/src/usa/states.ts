/**
 * Tagállami kormányzás: mind az 56 egységben a kormányzó és a törvényhozás viszonya (egységes vagy megosztott kormányzás, vétó és felülbírálás), ülésszakok, költségvetés és adórendszer
 * a kiegyensúlyozott költségvetés szabályával, szakpolitika 12 területen (köztük oktatás és egészségügy), a tagállami legfelsőbb bíróság összetétele a kiválasztási szabály szerint,
 * tagállami alkotmánymódosítások, népszavazások és választói kezdeményezések, a tagállam gazdasága az országoshoz képest.
 * A szakpolitika a kormányzó erők tagállami pártprofilja felé mozog (parties.ts: statePos) – ezért ugyanazon párt vezette tagállamok is eltérő irányba fejlődhetnek –,
 * a közhangulat pedig termosztatikusan ellene tart. A területek és a főváros jogállása szerinti korlátok érvényesek (pl. a főváros törvényeit a Kongresszus felülbírálhatja).
 *
 * Írt mezők: `us.st[].pol`, `mood`, `bud`, `eco`, `ap`, `ct`, `bm`, `am`, `lock`; `us.el.bh`. A szabályokat a rules.ts `setRule` függvényével módosítja.
 * Események: `init`, `month` (gazdaság, költségvetés, szakpolitika, megítélés), `year` (pénzügyi év, ülésszak), `seated` (`B:leg:<ÁL>`, G kulcsok), `due:ballot` (tagállami kulcsok),
 * `ruling`, `law` (szövetségi törvény hatása), `cycle`.
 *
 * Kiegészítések a szerződéshez:
 *  - `eco.g` és `eco.u` az országos értéktől vett KÜLÖNBSÉG (arány: 0,01 = 1 százalékpont), `eco.inc` az egy főre jutó jövedelem az országos arányában, `eco.mig` ezrelék/év.
 *  - Döntési szabály: a kormányzó és a kamarák vétószereplők. A szakpolitika csak akkor mozdul, ha a jelenlegi állás mindegyikük céljának ugyanazon az oldalán áll, és legfeljebb a legközelebbi célig;
 *    ha a kormányzóval szemben álló többség a vétót felül tudja bírálni, a kormányzó kimarad a vétószereplők közül.
 *  - A választási szabályok reformja mindig kifejezett döntés (törvény vagy népszavazás); a hatálya a soron lévő választás utánra kerül (`us.x.states.pr`), a cikluskorlátoké a korlát hosszával későbbre,
 *    így futó megbízatást a változás nem hosszabbít és nem rövidít meg.
 *  - A kormányzók visszahívása az elect-state.ts dolga; a megbízatások hosszát ez a modul nem módosítja.
 *  - A federalism.ts a sorrendben később áll, ezért a mozgástér alapképletét (`1 − 0,65·fed.pw`) ez a modul is kiszámolja.
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, UNKNOWN, type UsBallot, type UsState } from './types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp } from '../core/dmath.ts';
import * as D from './data.ts';
import { checker } from './check.ts';
import { IND, NODATA, NONPART, cityFin, idAt } from './cols.ts';
import { on } from './hooks.ts';
import { schedule, unschedule } from './calendar.ts';
import { count, num, pct, usLog, type LogIn } from './log.ts';
import { DC, OF, USPS, kindOf, parseOffice, stOf } from './office.ts';
import { type Basis, clamp, clamp01, dec1, enc1, expit, keys, partyByCode, r4, r4s, rngFor, usOf, usRng, yearOf } from './util.ts';
import { electionDay, ruleLabelOf, ruleOk, setRule, stNum, stRule, type StKey } from './rules.ts';
import { exists, holder, vacate } from './seats.ts';
import { isFict, person } from './people.ts';
import { live, majors, polarisation, statePos } from './parties.ts';
import { DOMAIN_AXES, demand, lean, questionYes, stateIdeal } from './voters.ts';
import { federalControl } from './elect-federal.ts';
import { measure } from './congress.ts';
import { rulingOf } from './scotus.ts';

// ---------------------------------------------------------------- saját tárolt állapot
/** Elfogadott, de még nem hatályos szabályváltozás: hatályba lépés napja, tagállam, kulcs, érték, okok, zárolás napja (ha alkotmányos). */
interface Pending { d: number; st: number; k: string; v: number | string; why: string[]; lock?: number }
export interface StatesExt {
  /** az egységek választóinak eszménypontja a négy tengelyen (56×4; évente frissül a választói modellből) */
  h: number[];
  /** a kilenc ágazat országos lökése (az ágazati növekedés eltérése a trendtől) és az egységek saját növekedési eltérése */
  f: number[]; e: number[];
  /** a tagállamok kezdőnap után kialakult vándorlási vonzereje (ezrelék/év; a kezdőnapi, elhalványuló többlet utóda) */
  va: number[];
  /** a kezdőnapi szakpolitika becslésének alapja egységenként: a dokumentált mutatóval bíró területek jelzőbitjei (`IND_DOMS` sorrendjében, egységenként egy 64-es jel) */
  ib: string;
  /** az adózás, a szociális ellátás, az egészségügy és az oktatás állása a legutóbbi költségvetéskor (56×4) */
  b: number[];
  pr: Pending[];
  /** az utolsó, a közhangulattól távolodó törvény egységenként: [terület, korábbi állás, nap] (törvény elleni népszavazáshoz; legfeljebb egységenként egy) */
  vl: Record<string, [number, number, number]>;
  /** az alkotmányozó gyűlésről szóló időszakos kérdés utolsó éve, ha a szimulációban már feltették */
  cq: Record<string, number>;
  /** a népszavazások sorszáma; a `ct` viszonyítási pártja */
  n: number; tp: PartyId;
}
declare module './types.ts' { interface UsExt { states?: StatesExt } }
function ext(us: UsState): StatesExt { const x = us.x?.states; if (!x) throw new Error('a tagállami modell nincs felépítve ebben a világban'); return x; }

const NST = 56, ND = 12, VOTE = 10, HEALTH = 2;
/** A területek megnevezése és a két pólus (0 és 1) leírása a naplóhoz és a felülethez. */
export const DOMAIN_HU: readonly { hu: string; lo: string; hi: string }[] = [
  { hu: 'adózás', lo: 'magasabb adóterhelés', hi: 'alacsonyabb adók' },
  { hu: 'szociális ellátás', lo: 'bővebb ellátások', hi: 'szűkebb ellátások' },
  { hu: 'egészségügy', lo: 'szélesebb közfedezet', hi: 'szűkebb közfedezet' },
  { hu: 'oktatás', lo: 'több közpénz az állami iskoláknak', hi: 'iskolaválasztás és szülői jogok' },
  { hu: 'munkaügy', lo: 'erősebb munkavállalói jogok', hi: 'kötetlenebb munkaerőpiac' },
  { hu: 'környezet és energia', lo: 'szigorúbb környezetvédelem', hi: 'enyhébb előírások és több kitermelés' },
  { hu: 'fegyvertartás', lo: 'szigorúbb fegyverszabályok', hi: 'szabadabb fegyvertartás' },
  { hu: 'abortusz', lo: 'szélesebb hozzáférés', hi: 'szigorúbb korlátozás' },
  { hu: 'bevándorlás', lo: 'befogadóbb szabályok', hi: 'szigorúbb szabályok' },
  { hu: 'büntetőpolitika', lo: 'enyhébb büntetések és reformok', hi: 'szigorúbb büntetések' },
  { hu: 'választási szabályok', lo: 'könnyebb részvétel', hi: 'szigorúbb ellenőrzés' },
  { hu: 'polgári jogok', lo: 'szélesebb jogvédelem', hi: 'szűkebb, hagyománykövető szabályozás' },
];
const toward = (d: number, dx: number): string => (dx < 0 ? DOMAIN_HU[d].lo : DOMAIN_HU[d].hi);
const pn = (us: UsState, id: PartyId): string => us.par.find((p) => p.id === id)?.s ?? 'független';
const name = (st: number): string => D.stInfo(st).hu;
const inState = (us: UsState, st: number): boolean => us.st[st].k === 'state';

// ================================================================ állandók (modellfeltevések)
/** A kormányzó erők célja: a párt tagállami irányának és a közhangulatnak a súlya. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a tagállami politika közvélemény-követésének irodalmi nagyságrendje (részleges alkalmazkodás). */
const W_MOOD = 0.3;
/**
 * A párt tagállami programjának igazodása a helyi választókhoz: az áramlatok helyi keverékéből adódó irányhoz ekkora szorzóval adódik hozzá az, amennyivel a tagállam választóinak álláspontja az átlagos tagállamétól eltér.
 * Ugyanaz a párt így más politikát visz egy hozzá közel és egy tőle távol álló tagállamban. Modellfeltevés; mérce (közismert, az adatcsomagban nincs sora): a pártok tagállami törvényhozási frakcióinak középértéke tagállamonként
 * jelentősen szóródik (a két párt távolságának nagyjából hatoda–negyede), és a tagállam választóinak álláspontjával jár együtt. Az 1-es szorzó a tagállami szakpolitika szórását a 100. évre egyes területeken (bevándorlás, választójog) a kezdőnapi hét tizede alá engedte.
 */
const LOCAL = 1.25;
/** A közhangulat termosztatikus válasza a közvéleménytől eltérő politikára, és havi alkalmazkodása. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a közhangulat néhány év alatt, részben ellensúlyozza a politika elmozdulását. */
const THERMO = 0.5, MOOD_RATE = 0.06;
/**
 * Folyamatos elmozdulás havonta: a végrehajtás és a rendeletek a kormányzó erők célja felé (`PUSH`), a költségek, a bírósági és közigazgatási ellenállás a közhangulat felé (`PULL`).
 * Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a tagállamok politikájának egymáshoz viszonyított sorrendje évtizedekig őrzött, egy kormányzati ciklus alatt a különbségnek legfeljebb a negyede–harmada tűnik el.
 */
const PUSH = 0.004, PULL = 0.004;
/** Jelentősebb törvények: havi hajlandóság a célhoz mért összes távolság egységére, az egy törvénnyel megtett út aránya és a naplózott törvény legkisebb elmozdulása. Modellfeltevés; mérce: évi 2–6 jelentősebb törvény tagállamonként (a megbízás célértéke; dokumentált adat nincs a csomagban). Mért érték: kb. 2. */
const LAW_K = 1.8, LAW_MIN = 0.22, LAW_VAR = 0.3, LAW_LOG = 0.012;
/** Elakadt többségi javaslat kormányzói vétója: a törvényhajlandóság ekkora része jut el a vétóig (modellfeltevés, dokumentált mérce nincs az adatcsomagban). */
const VETO_K = 0.25, VETO_LOG = 0.08;
/** A szövetségi állástól vett legnagyobb eltérés: rögzített rész és a mozgástérrel arányos rész; a mozgástér a szövetségi hatáskörrel csökken (azonos a federalism.ts alapképletével). Modellfeltevés. */
const BAND0 = 0.08, BAND1 = 0.8, ROOM_PW = 0.65, ROOM_DC = 0.7, ROOM_TERR = 0.6;
/** Szövetségi törvény kötelező ereje a tagállamokban: ennyivel közelíti a távol álló tagállamokat, szorozva a hatáskörrel és a jelentőséggel; `FED_FAR`: ennél közelebb nincs hatása. Modellfeltevés, dokumentált mérce nincs. */
const FED_PULL = 0.12, FED_FAR = 0.12;
/** A szakpolitika költségvetési hatása: az adóterhek és a kiadások arányos változása egységnyi elmozdulásra. Modellfeltevés; mérce: a tagállami adó/GDP arány kvartilisei a dokumentált 2025-ös adatban (4,4–6,2%) a két párt programjának távolságán (kb. 0,37). */
const TAX_POL = 0.9, EXP_POL = 0.25;
/** Gazdaság: a saját növekedési eltérés havi megmaradása és szórása, az ágazati lökéseké, az elvándorlás növekedési hatása. Modellfeltevés; mérce: a tagállami reál GDP-növekedés országostól vett eltérésének szórása (`stSeries('rgdp')`, 1998–2025; a teszt az adatcsomagból számolja). */
const ECO_RHO = 0.93, ECO_SD = 0.0056, SEC_RHO = 0.94, SEC_SD = [0.02, 0.05, 0.02, 0.013, 0.007, 0.01, 0.005, 0.014, 0.005], MIG_G = 0.6;
/**
 * A kezdőnapi belföldi vándorlási többlet lecsengése (felezési idő év; ugyanilyen ütemben és a kezdőnapival azonos szórással új vonzerők alakulnak ki a tagállamokban: `StatesExt.va` – a vándorlás célpontjai változnak, a
 * vándorlás nem áll le; mérce (adatcsomag): 1960–2020 között népszámlálásonként 7–19, átlagosan 13,9 képviselőházi hely cserélt tagállamot, `seatsByCensus`), a növekedési különbség és az adóterhelés hatása (ezrelék), a havi alkalmazkodás. Modellfeltevés; mérce (adatcsomag, `stSeries('pop')`): a tagállamok népességnövekedési sorrendje évtizedekig, de nem végleg őrzött. */
const MIG_HALF = 22, MIG_ECO = 120, MIG_TAX = 3, MIG_RATE = 0.05, MIG_INC = 4;
/** A jövedelemszint havi visszatérése az országos átlaghoz. Modellfeltevés; mérce (adatcsomag): a jövedelmek tagállami relatív szórása 1998 óta közel állandó (`stSeries('pci')`). */
const INC_REV = 0.0009;
/** Munkanélküliségi különbség: havi megmaradás és a növekedési eltérés hatása (modellfeltevés; mérce: a dokumentált tagállami ráták szórása kb. 0,8 százalékpont). */
const U_KEEP = 0.985, U_ECO = 0.026;
/** Adóbevételek rugalmassága a gazdaság ingadozására [jövedelem, forgalom, társasági, egyéb], és a kiadási igény GDP-arányának emelkedése, ha a gazdaság a trend (2,1%) alatt bővül. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a bevételek visszaesésben a GDP-nél jobban csökkennek. */
const ELAST = [1.6, 0.8, 2.6, 0.4], NEED_K = 0.6;
/** Költségvetés: a hiányból egyszerre felhasználható tartalékhányad, a tartalék célértéke (a kiadás arányában; modellfeltevés, az adatcsomag nem tartalmaz tartalékot), a többletből félretett rész, a naplózott megszorítás mértéke. */
const RES_USE = 0.5, RES_AIM = 0.12, RES_SAVE = 0.7, CUT_LOG = 0.025;
/** Határidőre el nem fogadott költségvetés esélye: alapérték és a vétószereplők adó- és szociálpolitikai távolságával arányos rész; a havi megállapodás esélye. Modellfeltevés; mérce: évente nagyjából 3–10 tagállam csúszik a határidővel (közismert nagyságrend, az adatcsomag nem tartalmazza). */
const LATE0 = 0.03, LATE1 = 1.1, LATE_END = 0.6;
/**
 * A kormányzói munka megítélése: semleges szint (a túllövés átlagos hatását ellensúlyozva), a tagállami növekedési és munkanélküliségi különbség, az országos gazdaság, a megszorítás, a csúszó költségvetés,
 * a közhangulaton túlmenő politika, a (kitalált) botrány és a kitalált kormányzó alkalmassága pontban; havi alkalmazkodás és zaj. Modellfeltevés; mért érték: átlag 50–53, szórás 9; mérce: a visszahívások dokumentált gyakoriságához
 * illesztett elect-state.ts 50 körüli átlagot és kb. 9 pontos szórást vár.
 */
const AP = { base: 52, g: 260, u: 160, ng: 150, nu: 110, cut: 70, late: 5, over: 75, sc: 18, q: 8, rate: 0.06, sd: 2.9, mel: 5 } as const;
/** Bírói székek: a megüresedés éves aránya a ciklus hosszához képest (a bírák zöme ismét hivatalba lép), határozatlan megbízatásnál az éves arány; a választott bíráknál a tagállam pártállásának hatása. Modellfeltevés, dokumentált mérce nincs. */
const CT_TURN = 0.55, CT_LIFE = 0.06, CT_LEAN = 5;
/** Annak esélye, hogy a kormányzó pártjához köthető bíró kerül a székbe: szabad kinevezés, jelölőbizottsági lista (modellfeltevés; mérce: a dokumentált 2026-os összetételek zöme a kormányzó tömbjét követi). */
const CT_GOV = 0.88, CT_LIST = 0.72;
/** A bíróság éves esélye a közhangulaton messze túlmenő tagállami politika részleges megsemmisítésére, ha az összetétele az ellenkező oldalhoz áll közel (modellfeltevés, dokumentált mérce nincs). */
const CT_STRIKE = 0.22, CT_BACK = 0.45;
/** A főváros törvényének kongresszusi felülbírálása: éves esély egységnyi távolságra, ha a két ház és az elnök ugyanahhoz a párthoz tartozik (modellfeltevés; mérce: a közismert esetek száma 1973 óta egy kézen megszámolható, az egységes kormányzás éveire jutó arány kb. 5%). */
const DC_K = 0.5, DC_FAR = 0.15, DC_BACK = 0.35;
/**
 * Népszavazások. `INIT_K`, `REF_K`, `VETO_REF`: a választói kezdeményezés, a törvényhozás által kiírt és a törvény elleni népszavazás esélye választási évente a politika és a közhangulat távolságának egységére;
 * `ASK`: a választói javaslat a politika és a választók álláspontja közti távolság ekkora részét hidalja át. Modellfeltevés; mérce: a 2026-os dokumentált szavazások (`ballotMeasures2026`: 164 kérdés, ebből 54 választói kezdeményezés; elfogadva 61%, a
 * kezdeményezések közül 52%) – a modell csak a jelentősebb, a 12 területet vagy követett szabályt érintő kérdéseket követi, egységenként legfeljebb hármat.
 */
const INIT_K = 14, REF0 = 0.35, REF_K = 5, VETO_REF = 0.6, ASK = 0.85;
/** A kezdeményezők előzetes felmérése: ennél kisebb becsült támogatottságnál nem indul el a politikai tárgyú, illetve az intézményi kérdés; a törvényhozás által kiírt kérdésnél a harmadik érték (modellfeltevés; mérce (adatcsomag, `ballotMeasures2026`): az elfogadási arányok ugyanott). */
const POLL = [0.525, 0.495, 0.465] as const;
/** A kérdésre nem szavazók aránya a választáson (azonos a voters.ts feltevésével): a „választáson szavazók többsége” küszöbhöz. */
const ROLL = 0.07;
/** Az alkotmányba foglalt szabály zárolása (csak újabb alkotmányos népszavazás módosíthatja), illetve a választók által elfogadott törvény védettsége napban (modellfeltevés: néhány tagállam 2–7 évig védi). */
const LOCK_CON = 36525, LOCK_STAT = 730;
/** Az elfogadott választási szabály a soron lévő választás után ennyi nappal lép hatályba (a második fordulók és az újraszámlálások lezárulta után; modellfeltevés). */
const EFF = 45;

// ================================================================ olvasás
/** A pártkód azonosítója; a nem párt jellegű jelekre üres szöveg. */
const idOf = (us: UsState, ch: string): PartyId => idAt(us, ch) ?? '';
/** Az állapot szabályolvasásra alkalmas burka (a rules.ts csak a `us` mezőt olvassa). */
const wrap = (us: UsState): World => ({ us }) as unknown as World;
/** A tagállam kormányzásának képe: a kormányzó pártja, a kamarák többsége, egységes-e, a vétó felülbírálható-e a jelenlegi összetétellel. */
export interface StateGov { gov: string; u: string[]; l: string[]; tri: string; override: boolean; np: boolean }
export function stateGov(us: UsState, st: number): StateGov {
  const s = us.st[st], gov = govOf(us, st), U = s.leg.find((c) => c.k === 'U'), L = s.leg.find((c) => c.k === 'L');
  return { gov, u: U ? [...U.ctl] : [], l: L ? [...L.ctl] : [], tri: s.tri, override: overrides(us, st, gov), np: s.leg.some((c) => c.ctl[0] === NONPART) };
}
const govOf = (us: UsState, st: number): string => { const g = us.st[st].off.G; return g?.h && g.p !== UNKNOWN ? g.p : ''; };
/** Felülbírálható-e a `gov` pártú kormányzó vétója (`StateGov.override`). */
function overrides(us: UsState, st: number, gov: string): boolean {
  const s = us.st[st]; let override = false; if (!s.leg.length) return false; for (const c of s.leg) if (c.ctl[0] === NONPART || !(c.ctl.length > 0) || c.ctl.includes(gov)) return false;
  {
    // a felülbírálást a kormányzóval szemben álló, mindkét kamarában közös pártok helyei viszik keresztül
    const q = D.ruleFraction(String(stRule(wrap(us), st, 'veto.override'))), need = q > 0 ? q : 2 / 3, com = s.leg[0].ctl.filter((p) => s.leg.every((c) => c.ctl.includes(p)));
    override = com.length > 0 && s.leg.every((c) => { let n = 0; for (const ch in c.m) if (com.includes(idOf(us, ch))) n += c.m[ch]; return need > 0.5 ? n >= need * c.n - 1e-9 : 2 * n > c.n; });
  }
  return override;
}
/** Egy négytengelyes irány vetülete egy területre (0…1). */
const proj = (p: readonly number[], d: number, o = 0): number => { const a = 4 * d; return AXES[a] * p[o] + AXES[a + 1] * p[o + 1] + AXES[a + 2] * p[o + 2] + AXES[a + 3] * p[o + 3]; };
/** A `DOMAIN_AXES` súlyai egymás után (területenként négy). */
const AXES = Float64Array.from(DOMAIN_AXES.flat());
/** Az egység választóinak becsült álláspontja egy területen 0…1 (a választói modell eszménypontjából, évente frissítve; modellbecslés). */
export function publicPos(us: UsState, st: number, dom: number): number { return clamp01(proj(ext(us).h, dom, 4 * st)); }
/** A tagállam mozgástere egy területen (0…1): a federalism.ts alapképlete a megbízások és viták nélkül. */
const roomOf = (us: UsState, st: number, d: number): number => clamp01(1 - ROOM_PW * us.fed.pw[d]) * statusRoom(us, st);
const statusRoom = (us: UsState, st: number): number => { const k = us.st[st].k; return k === 'state' ? 1 : k === 'dc' ? ROOM_DC : ROOM_TERR; };
/** Az új állás a mozgástér szerint megengedett sávba szorítva (a már kívül álló politika nem ugrik vissza: a mostani állásnál távolabb nem kerülhet). */
function within(us: UsState, st: number, d: number, to: number): number {
  const f = us.fed.pol[d], b = Math.max(BAND0 + BAND1 * roomOf(us, st, d), Math.abs(us.st[st].pol[d] - f)); return clamp(clamp01(to), Math.max(0, f - b), Math.min(1, f + b));
}

/** Egy vétószereplő célja a 12 területen. */
type Actor = Float64Array;
/** `a`: a vétószereplők; `pos`: a kormányzó pártjának iránya a tagállamban (`statePos`; saját tömb, a következő hívás után is érvényes). */
interface Actors { a: Actor[]; leg: Actor[]; gov: Actor; pos: number[] | undefined }
/** Az `actors` munkatömbjei: a tömbök és a pártonként egyszer számolt célok a következő `actors` hívásig érvényesek (egyszerre egy tagállam vétószereplői élnek; a hívók ezt így használják). */
const POOL: Float64Array[] = [], IDS: PartyId[] = [], IDEAL: Float64Array[] = [], POS: number[][] = []; let used = 0;
const buffer = (): Float64Array => { const i = used++; return i < POOL.length ? POOL[i] : (POOL[i] = new Float64Array(ND)); };
/** Az átlagos tagállam választóinak álláspontja a 12 területen: csak az eszménypontok tömbjétől (`StatesExt.h`, évente új tömb) függ, az azonossága szerint megőrizve. */
const MEANS = new WeakMap<readonly number[], Float64Array>();
function meanPublic(us: UsState): Float64Array {
  const h = ext(us).h; let o = MEANS.get(h); if (o) return o; o = new Float64Array(ND);
  for (let d = 0; d < ND; d++) { for (let st = 0; st < TERR0; st++) o[d] += proj(h, d, 4 * st); o[d] /= TERR0; } MEANS.set(h, o); return o;
}
/** Egy párt célja a tagállamban (az `actors` egy hívásán belül megjegyezve): a párt helyi programja és a közhangulat keveréke. */
function idealOf(us: UsState, st: number, id: PartyId): Float64Array {
  for (let i = 0; i < IDS.length; i++) if (IDS[i] === id) return IDEAL[i];
  const p = statePos(us, st, id), M = us.st[st].mood, h = ext(us).h, N = meanPublic(us), o = buffer(); for (let d = 0; d < ND; d++) o[d] = (1 - W_MOOD) * clamp01(proj(p, d) + LOCAL * (proj(h, d, 4 * st) - N[d])) + W_MOOD * M[d]; IDS.push(id); IDEAL.push(o); POS.push(p); return o;
}
/** A kamara célja: az irányító pártok átlaga; irányító párt nélkül a helyekkel súlyozott átlag; pártonkívüli vagy nem dokumentált kamaránál a közhangulat. */
function chamberIdeal(us: UsState, st: number, i: number): Float64Array {
  const c = us.st[st].leg[i], M = us.st[st].mood, ideal = (id: PartyId): Float64Array => idealOf(us, st, id); if (c.ctl.length === 1 && c.ctl[0] !== NONPART) return ideal(c.ctl[0]); // egyetlen irányító párt: az átlag maga a párt célja
  const o = buffer().fill(0); let W = 0; const add = (x: ArrayLike<number>, w: number): void => { W += w; for (let d = 0; d < ND; d++) o[d] += w * x[d]; };
  if (c.ctl.length && c.ctl[0] !== NONPART) for (const p of c.ctl) add(ideal(p), 1);
  else for (const ch of keys(c.m)) { if (ch === '-') continue; const id = ch === IND || ch === NONPART || ch === NODATA ? '' : idOf(us, ch); add(us.par.some((p) => p.id === id) ? ideal(id) : M, c.m[ch]); }
  if (!(W > 0)) add(M, 1); for (let d = 0; d < ND; d++) o[d] /= W; return o;
}
/** A vétószereplők egy tagállamban: a kamarák, és a kormányzó, ha a vétója nem bírálható felül (`a`). A célok tömbjei a következő hívásig érvényesek (`POOL`). */
function actors(us: UsState, st: number, g: Pick<StateGov, 'gov' | 'override'>): Actors {
  used = 0; IDS.length = 0; IDEAL.length = 0; POS.length = 0; const s = us.st[st]; let gov: Actor | null = null, pos: number[] | undefined, a: Actor[];
  for (const p of us.par) if (p.id === g.gov) { if (g.gov) { gov = idealOf(us, st, g.gov); pos = POS[0]; } break; }
  if (!gov) { gov = buffer(); for (let d = 0; d < ND; d++) gov[d] = s.mood[d]; }
  const leg: Actor[] = []; for (let i = 0; i < s.leg.length; i++) leg.push(chamberIdeal(us, st, i)); if (g.override) a = leg; else { a = leg.slice(); a.push(gov); }
  return { a, leg, gov, pos };
}
/** Meddig mozdulhat a politika: a szereplők céljainak közös oldalán a legközelebbi cél, különben a jelenlegi állás. */
function reach(a: readonly Actor[], d: number, p: number): number { let lo = 2, hi = -1; for (let i = 0; i < a.length; i++) { const v = a[i][d]; if (v < lo) lo = v; if (v > hi) hi = v; } return p < lo ? lo : p > hi ? hi : p; }
const divided = (g: StateGov): boolean => { const all = [g.gov, ...g.u, ...g.l].filter((p) => p !== NONPART); return !g.np && all.some((p) => p !== all[0]); };
const govText = (us: UsState, g: StateGov): string => g.np ? 'pártonkívüli törvényhozás mellett' : divided(g) || !(g.u.length || g.l.length) ? `megosztott kormányzás (kormányzó: ${pn(us, g.gov)}${g.override ? ', a vétója felülbírálható' : ''})` : `egységes kormányzás (${pn(us, g.gov)})`;

/** A tagállamok szórása egy szakpolitikai területen, és két tagállam szakpolitikai távolsága (mérésekhez és a felülethez). */
export function spread(us: UsState, dom: number): number { let s = 0, q = 0, n = 0; for (const u of us.st) if (u.k === 'state') { s += u.pol[dom]; q += u.pol[dom] * u.pol[dom]; n++; } return n ? Math.sqrt(Math.max(0, q / n - (s / n) ** 2)) : 0; }
export function policyDist(us: UsState, a: number, b: number): number { let s = 0; for (let d = 0; d < ND; d++) s += (us.st[a].pol[d] - us.st[b].pol[d]) ** 2; return Math.sqrt(s / ND); }
/**
 * A tagállami legfelsőbb bíróság döntése egy tagállami ügyben (testületi szintű modellfeltevés az összetételből): helyt ad-e. `dir`: merre döntene a kérelem a terület skáláján (−1 … +1; 0: nincs politikai iránya).
 * Nem ír az állapotba; ugyanarra a kulcsra ugyanazon a napon ugyanazt adja.
 */
export function stateCourt(w: World, st: number, dir: number, key: string): boolean {
  const us = usOf(w); return rngFor(us, 'stcourt', `${st}:${key}`, w.day).f() < expit(-0.4 + 1.7 * clamp(dir, -1, 1) * -courtSide(us, st));
}
/** A bíróság hajlása: −1 a jobb oldali, +1 a bal oldali tömb teljes többsége (a `top[0]` a tengelyen elfoglalt helye szerint kap előjelet). */
function courtSide(us: UsState, st: number): number { const [a, b] = majors(us), left = proj(a.pos, 11) + proj(a.pos, 0) <= proj(b.pos, 11) + proj(b.pos, 0) ? 1 : -1; return left * (2 * us.st[st].ct - 1); }

// ================================================================ szakpolitika
/** A `pol` elmozdítása; az adó- és kiadási következmények a következő költségvetésben jelennek meg (`fiscal`). */
function move(us: UsState, st: number, d: number, to: number): number { const p = us.st[st].pol, from = p[d]; p[d] = r4(clamp01(to)); return p[d] - from; }
/** A szakpolitika elmozdulásának költségvetési hatása az előző költségvetés óta: az adóterhek, a kiadás és a megoszlása. */
function fiscal(us: UsState, st: number): void {
  const u = us.st[st], P = ext(us).b, b = u.bud; let k = clamp(1 - TAX_POL * (u.pol[0] - P[4 * st]), 0.5, 1.6); b.tax = b.tax.map((t) => t * k); const sh = b.sh.slice();
  for (let d = 1; d <= 3; d++) { const dx = u.pol[d] - P[4 * st + d], i = d === 3 ? 0 : 1; k = clamp(1 - EXP_POL * dx, 0.6, 1.5); b.exp *= k; sh[i] = clamp(sh[i] * (1 - 2 * EXP_POL * dx), 0.05, 0.8); }
  const s = sh[0] + sh[1] + sh[2]; if (s > 0) b.sh = r4s(sh.map((v) => v / s));
}
const LOGK = { law: 'st.law', ballot: 'st.ballot', court: 'st.court', fed: 'fedst' } as const;
const BY_HU = { law: 'törvény', ballot: 'népszavazással elfogadott törvény', court: 'bírósági döntés', fed: 'szövetségi döntés' } as const;
/** A tagállami szakpolitika elmozdítása egy területen (törvény, népszavazás, bírósági döntés, szövetségi előírás nyomán); naplóz. A `st[].pol` egyetlen írója. */
export function applyPolicy(w: World, st: number, dom: number, to: number, by: 'law' | 'ballot' | 'court' | 'fed', why: string[]): void {
  const us = usOf(w), u = us.st[st]; if (!u || !Number.isInteger(dom) || dom < 0 || dom >= ND || !Number.isFinite(to)) throw new Error(`hibás tagállami szakpolitikai lépés: ${st}, ${dom}, ${to}`);
  const from = u.pol[dom], dx = move(us, st, dom, by === 'law' || by === 'ballot' ? within(us, st, dom, to) : to); if (Math.abs(dx) < 5e-4) return;
  count(w, 'st.pol.' + by); if (by === 'law' && Math.abs(dx) < LAW_LOG) return;
  const M = u.mood[dom], away = Math.abs(u.pol[dom] - M) > Math.abs(from - M);
  usLog(w, { k: LOGK[by], lv: 'S', u: u.id, t: `${name(st)} – ${BY_HU[by]}, ${DOMAIN_HU[dom].hu}: ${toward(dom, dx)}`, why, wt: clamp(0.18 + 2.2 * Math.abs(dx) + (by === 'law' ? 0 : 0.12), 0.18, 0.6),
    fx: [`a tagállam állása a 0–1 skálán ${num(from, 2)} → ${num(u.pol[dom], 2)}`, `a közhangulattól ${away ? 'távolodik' : 'nem távolodik'} (a célértéke ${num(M, 2)})`] });
}

// ---------------------------------------------------------------- a választási és egészségügyi szabályok mint a szakpolitika lépcsői
/**
 * Egy szabály fokozatai a baloldali/nyitott pólustól a jobboldali/szigorú felé, és a fokozat hatása a terület állására. A köztes, csak dokumentált kódok a legközelebbi fokozathoz tartoznak.
 * `w`: a lépés gyakorisága nyitott, illetve szigorú irányban (0…1). Modellfeltevés; mérce (közismert, nincs az adatcsomagban): az elmúlt negyedszázadban évente nagyjából 3–6 tagállam módosította e szabályok valamelyikét, a bevett lehetőségek (előzetes
 * szavazás, kibővített alapellátás) visszavonása ritka (közismert nagyságrend; az adatcsomag csak a mai állást dokumentálja).
 */
interface Ladder { key: StKey; dom: number; v: readonly (string | number)[]; near?: Readonly<Record<string, number>>; hu: string; w: readonly [number, number] }
const LADDERS: readonly Ladder[] = [
  { key: 'sdr', dom: VOTE, v: [1, 0], hu: 'az aznapi regisztráció', w: [0.7, 0.3] },
  { key: 'avr', dom: VOTE, v: [1, 0], hu: 'az automatikus választói regisztráció', w: [0.9, 0.3] },
  { key: 'mail', dom: VOTE, v: ['a', 'n'], near: { g: 0 }, hu: 'a mindenkinek kiküldött levélszavazat', w: [0.4, 0.3] },
  { key: 'early', dom: VOTE, v: ['y', 'n'], near: { x: 1 }, hu: 'az előzetes személyes szavazás', w: [0.9, 0.04] },
  { key: 'vid', dom: VOTE, v: ['0', 'n', 'p', 'sp'], near: { sn: 2, pr: 3 }, hu: 'a szavazáskor kért személyazonosítás', w: [0.4, 0.9] },
  { key: 'medicaid', dom: HEALTH, v: [1, 0], hu: 'a kibővített egészségügyi alapellátás (Medicaid)', w: [2, 0.1] },
];
/** A gyakoriságok összegének viszonyítási értéke: ennél kisebb összegű lehetőségeknél a lépés egy része elmarad. */
const LADDER_T = 5;
const rung = (w: World, st: number, L: Ladder): number => { const v = stRule(w, st, L.key), i = L.v.findIndex((x) => String(x) === String(v)); return i >= 0 ? i : L.near?.[String(v)] ?? L.v.length - 1; };
const lockedTo = (us: UsState, st: number, key: string, day: number): boolean => (us.st[st].lock?.[key] ?? 0) > day;
const waiting = (us: UsState, st: number, key: string): boolean => ext(us).pr.some((p) => p.st === st && p.k === key) || us.st[st].bm.some((b) => b.rule?.[0] === key);
/** Egy lépés a területhez tartozó szabályok valamelyikén a megadott irányban (`null`: nincs hová, zárolt, vagy a `u01` sorsolt szám szerint most egyik szabály sem kerül napirendre). */
function ladderStep(w: World, st: number, dom: number, dir: number, u01: number): { L: Ladder; v: string | number } | null {
  const us = usOf(w); let t = u01 * LADDER_T;
  for (const L of LADDERS) { if (L.dom !== dom || lockedTo(us, st, L.key, w.day) || waiting(us, st, L.key)) continue; const i = rung(w, st, L) + (dir > 0 ? 1 : -1); if (i >= 0 && i < L.v.length && ruleOk(st, L.key, L.v[i]) && (t -= L.w[dir > 0 ? 1 : 0]) < 0) return { L, v: L.v[i] }; }
  return null;
}
/** Az együtt mozgó kulcsok (a tagállam ugyanazzal a döntéssel módosítja őket). */
const TWINS: Readonly<Record<string, readonly StKey[]>> = { 'prim.type': ['prim.type.sen', 'prim.type.house'], 'leg.limit.l': ['leg.limit.u'], 'red.leg': ['red.cong'] };
/** A soron lévő választást befolyásoló kulcsok: a hatályuk a választás utánra kerül. */
const DEFER = /^(prim\.|gen\.|rcv$|early$|mail$|vid$|avr$|sdr$|fusion$|access$|leg\.sys$|ec\.|red\.|leg\.limit|gov\.limit|init\.|ref\.|recall$)/;
/** Cikluskorlátnál a korlát hossza években: az elfogadás előtt megkezdett szolgálat így nem számít bele, a korlát először az első teljes idő letelte utáni választáson köt. */
const limitYears = (key: string, v: number | string, term: number): number => { if (!/limit/.test(key) || String(v) === '0') return 0; const n = parseInt(String(v).replace(/^[a-z]/, ''), 10); return /^y/.test(String(v)) ? n : n * term; };
/** A változás első napja, és az év, amelynek a választására először vonatkozik. */
function effective(w: World, st: number, key: string, v: number | string): { d: number; y: number } {
  const y = yearOf(w.day), ed = electionDay(y); if (!DEFER.test(key)) return { d: w.day, y };
  const term = key === 'gov.limit' ? stNum(w, st, 'gov.term') : /limit/.test(key) ? stNum(w, st, 'leg.l.term') : 1, n = limitYears(key, v, term);
  if (n) return { d: electionDay(y + n) + EFF, y: y + n + 1 };
  // a novemberi választást megelőzően elfogadott szabály az idei választást már nem érinti
  if (w.day <= ed + EFF) return { d: ed + EFF, y: y + 1 };
  const late = midRace(usOf(w), st, w.day); return { d: late ? late + 1 : w.day, y: y + 1 };
}
/**
 * A tagállam folyamatban lévő versenyeinek utolsó napja: olyan versenyé, amelyben az előválasztást (vagy az első fordulót) már megtartották, de még nem dőlt el (jellemzően időközi választás vagy második forduló). Ha nincs ilyen, 0.
 * Az előválasztás nélküli, még szavazás előtt álló verseny nem számít: abban a régi szabály szerint még semmi sem dőlt el.
 * A választást befolyásoló szabály (`DEFER`) változása az ilyen versenyt már nem érinti: a hatály a verseny utáni napra tolódik (különben például a közös előválasztásról továbbjutott két azonos párti jelölt
 * a pártonkénti jelölés szabályai alatt kerülne az általános választásra).
 */
function midRace(us: UsState, st: number, day: number): number { let d = 0; for (const r of us.el.races) if (r.st === st && r.stg !== 'field' && r.stg !== 'done' && (r.stg === 'prun' || r.stg === 'run' || r.c.some((c) => c.pr !== undefined))) { const e = Math.max(r.day, r.rd ?? 0, r.prd ?? 0); if (e >= day && e > d) d = e; } return d; }
/** Elfogadott szabályváltozás sorba állítása, illetve azonnali hatályba léptetése. A naplóhoz a hatály szövegét adja vissza. */
function adopt(w: World, st: number, key: StKey, v: number | string, why: string[], con: boolean, popular: boolean): string {
  const us = usOf(w), x = ext(us), e = effective(w, st, key, v), p: Pending = { d: e.d, st, k: key, v, why }; if (con) p.lock = LOCK_CON; else if (popular) p.lock = LOCK_STAT;
  x.pr = x.pr.filter((q) => !(q.st === st && q.k === key)); if (e.d <= w.day) enact(w, p); else x.pr.push(p);
  return e.d <= w.day ? 'azonnal hatályba lép' : `a szabály a ${e.y}. évtől tartott választásokra vonatkozik először`;
}
function enact(w: World, p: Pending): void {
  const us = usOf(w), set = (k: StKey, quiet?: 1): void => {
    if (k === 'red.cong' && String(stRule(w, p.st, k)) === '1') return; // egyetlen körzet: nincs mit rajzolni
    if (!ruleOk(p.st, k, p.v)) return; if (String(stRule(w, p.st, k)) !== String(p.v) && !quiet) count(w, 'st.rule.' + k);
    setRule(w, p.st, k, p.v, p.why, { ...(p.lock ? { lock: w.day + p.lock } : {}), ...(quiet ? { quiet } : {}) });
  };
  if (p.lock !== LOCK_CON && lockedTo(us, p.st, p.k, w.day)) return; // közben alkotmányba foglalt szabály törvénnyel nem írható felül
  set(p.k as StKey); for (const k of TWINS[p.k] ?? []) set(k, 1);
}
function enactDue(w: World): void {
  const us = usOf(w), x = ext(us); if (!x.pr.some((p) => p.d <= w.day)) return; const due = x.pr.filter((p) => p.d <= w.day); x.pr = x.pr.filter((p) => p.d > w.day);
  for (const p of due) { const late = DEFER.test(p.k) ? midRace(us, p.st, w.day) : 0; if (late) { p.d = late + 1; x.pr.push(p); } else enact(w, p); }
}

// ---------------------------------------------------------------- ülésszak és törvények
/** Ülésezik-e a törvényhozás a hónapban: januártól a rendes ülésszak korlátjáig, korlát nélkül szeptember végéig (modellfeltevés: az ülésnapok heti négy napja; a kezdet minden tagállamban január). */
export function inSession(w: World, st: number, day: number): boolean {
  const { y, m } = ymd(day), odd = y % 2 === 1; if (stRule(w, st, 'leg.session') === 'o' && !odd) return false;
  const a = stNum(w, st, 'leg.sess.days'), b = stNum(w, st, 'leg.sess.days2'), n = !odd && b > 0 ? b : a; if (!(n > 0)) return m <= 9;
  return m <= Math.max(2, Math.ceil(n / (stRule(w, st, 'leg.sess.unit') === 'l' ? 17 : 30)));
}
/** A bejegyzés közös okai: a kormányzás szerkezete, a távolság a céltól, a közhangulat. */
const lawWhy = (us: UsState, st: number, g: StateGov, d: number, goal: number): string[] => [govText(us, g), `a döntéshozók közös célja ${num(goal, 2)}, a korábbi állás ${num(us.st[st].pol[d], 2)} volt`, `a közhangulat célértéke ${num(us.st[st].mood[d], 2)}, az ország szövetségi állása ${num(us.fed.pol[d], 2)}`];

/** A szakpolitika és a megítélés lépése tagállamonként kéthavonta esedékes (a tagállamok fele az egyik, fele a másik hónapban), kétszeres ütemmel: a költség így fele, a pálya jellege változatlan. */
const EVERY = 2;
/** A szakpolitika lépése egy tagállamban: folyamatos elmozdulás, és az ülésszakban legfeljebb egy jelentősebb törvény vagy vétó. A kormányzó pártjának tagállami irányát adja vissza (`approvalStep`), ha van. */
function policy(w: World, us: UsState, st: number, r: ReturnType<typeof usRng>): number[] | undefined {
  const u = us.st[st], h = ext(us).h, gid = govOf(us, st), over = overrides(us, st, gid), A = actors(us, st, { gov: gid, override: over }), pos = A.pos, a = A.a, goal = GOAL, P = u.pol, Q = u.mood, F = us.fed.pol, W = us.fed.pw, sr = statusRoom(us, st); let gap = 0;
  for (let d = 0; d < ND; d++) {
    // `within(us, st, d, reach(a, d, p))` kibontva (ugyanazok a műveletek ugyanabban a sorrendben)
    const p = P[d], M = Q[d], f = F[d], b = Math.max(BAND0 + BAND1 * (clamp01(1 - ROOM_PW * W[d]) * sr), Math.abs(p - f)), pub = clamp01(proj(h, d, 4 * st)), to = clamp(clamp01(reach(a, d, p)), Math.max(0, f - b), Math.min(1, f + b));
    goal[d] = to; gap += Math.abs(to - p); P[d] = r4(clamp01(p + EVERY * (PUSH * (to - p) + PULL * (M - p))));
    Q[d] = r4(clamp01(M + EVERY * MOOD_RATE * (pub + THERMO * (pub - p) - M)));
  }
  enactOne(w, us, st, r, A, gap, over); return pos;
}
/** A `policy` második fele: legfeljebb egy jelentősebb törvény vagy vétó; `gap`: a célok (`GOAL`) összes távolsága, `over`: a vétó felülbírálható. */
function enactOne(w: World, us: UsState, st: number, r: ReturnType<typeof usRng>, A: Actors, gap: number, over: boolean): void {
  const u = us.st[st], goal = GOAL;
  const x = r.f(), y = r.f(), z = r.f(); if (!inSession(w, st, w.day)) return;
  if (gap > 0.02 && x < 2 * expit(2 * EVERY * LAW_K * gap) - 1) {
    let t = y * gap, d = 0; for (; d < ND - 1; d++) { t -= Math.abs(goal[d] - u.pol[d]); if (t < 0) break; }
    const g = stateGov(us, st), from = u.pol[d], to = from + (LAW_MIN + LAW_VAR * z) * (goal[d] - from), why = lawWhy(us, st, g, d, goal[d]); count(w, 'st.law.n');
    if (d === VOTE || d === HEALTH) {
      // a választási (és az egészségügyi alapellátási) törvény a tagállam valamelyik szabályát lépteti egy fokozattal, ha a cél messze van
      const s = Math.abs(goal[d] - from) > (d === VOTE ? 0.035 : 0.12) ? ladderStep(w, st, d, goal[d] - from, z) : null;
      if (s) {
        const L = ruleLabelOf(st, s.L.key, s.v), eff = adopt(w, st, s.L.key, s.v, why, false, false); move(us, st, d, within(us, st, d, to)); count(w, 'st.reform.law');
        usLog(w, { k: 'st.law', lv: 'S', u: u.id, t: `${name(st)} – törvény módosítja: ${s.L.hu} (új szabály: ${L.v})`, why, fx: [eff], wt: 0.45 }); return;
      }
    }
    if (Math.abs(to - u.mood[d]) > Math.abs(from - u.mood[d]) + 0.01) ext(us).vl[u.id] = [d, from, w.day];
    applyPolicy(w, st, d, to, 'law', why); return;
  }
  // a két kamara közös célja felé tett, de a kormányzónál elakadó lépés
  if (over || !A.leg.length) return; let vg = 0, vd = 0, best = 0;
  for (let d = 0; d < ND; d++) { const q = Math.abs(within(us, st, d, reach(A.leg, d, u.pol[d])) - goal[d]); vg += q; if (q > best) { best = q; vd = d; } }
  if (vg > 0.05 && y < EVERY * VETO_K * vg && best > 0) {
    count(w, 'st.veto'); if (best < VETO_LOG) return; const dx = reach(A.leg, vd, u.pol[vd]) - u.pol[vd];
    usLog(w, { k: 'st.veto', lv: 'S', u: u.id, o: [OF.st('G', st)], t: `{o0}: a hivatal vétója megállította a törvényhozás javaslatát (${DOMAIN_HU[vd].hu}: ${toward(vd, dx)}).`, wt: 0.22, why: [govText(us, stateGov(us, st)), `a kamarák közös céljától a kormányzó programja ${num(Math.abs(A.gov[vd] - (u.pol[vd] + dx)), 2)} távolságra áll`, `a felülbíráláshoz szükséges többség (${ruleLabelOf(st, 'veto.override', stRule(w, st, 'veto.override')).v}) nincs meg`] });
  }
}
/** A `policy` munkatömbje: a célok a 12 területen (egy hívásán belül érvényes). */
const GOAL = new Float64Array(ND);

// ================================================================ gazdaság és költségvetés
const NAT0 = { growth: 0.02, unemp: 0.042, nairu: 0.042 };
/** Az országos gazdaság a motor állapotából (mérőkörnyezet országsora nélkül semleges érték). */
const nation = (w: World): { growth: number; unemp: number; nairu: number } => w.countries.USA?.eco ?? NAT0;
/** A kezdőnapi alapadatok egységenként az adatcsomagból (a kezdőnap és a szabályok függvénye; gyorsítótár). */
interface Base { mig: number[]; /** a belföldi vándorlási többlet szórása a tagállamok között a kezdőnapon */ sd: number; inc: number[]; u: number[]; share: Float64Array; off: number[]; bud: { rev: number; exp: number; tax: number[]; sh: number[]; doc: boolean }[] }
const BASES = new Map<number, Base>();
const TERR0 = 51;
function base(us: UsState): Base {
  const hit = BASES.get(us.d0); if (hit) return hit;
  const Y = yearOf(us.d0) - 1, ys = D.seriesYears(), y1 = clamp(Y, ys.y0, ys.y0 + ys.n - 1), at = (k: D.SeriesKey, st: number, y: number): number => { const v = D.stSeriesAt(k, st, clamp(y, ys.y0, ys.y0 + ys.n - 1)); return v > 0 ? v : NaN; };
  const ok = (x: number, d: number): number => (Number.isFinite(x) ? x : d), nat = (k: D.SeriesKey, y: number): number => D.usSeries(k)[clamp(y, ys.y0, ys.y0 + ys.n - 1) - ys.y0], pci = nat('pci', y1);
  const cy = D.stateComponentYears().filter((y) => y <= Y && y >= Y - 3), mig: number[] = [], inc: number[] = [], un: number[] = [], une = D.stNow('une'), natU = (() => { let s = 0, n = 0; for (let i = 0; i < TERR0; i++) { const p = at('pop', i, y1); if (une[i] > 0) { s += une[i] * p; n += p; } } return n ? s / n : 0; })();
  for (let st = 0; st < NST; st++) {
    let m = 0, n = 0; for (const y of cy) { const v = D.stateComponent('dom', y)[st] / at('pop', st, y); if (Number.isFinite(v)) { m += 1000 * v; n++; } }
    // összetevők nélküli korábbi kezdőnapon a népesség növekedési többlete a becslés alapja
    if (!n) { const y0 = Math.max(ys.y0, y1 - 4), g = at('pop', st, y1) / at('pop', st, y0), G = nat('pop', y1) / nat('pop', y0); m = y1 > y0 ? ok((600 * (g - G)) / (y1 - y0), 0) : 0; n = 1; }
    mig.push(clamp(m / n, -14, 18)); inc.push(ok(at('pci', st, y1) / pci, 0.6)); un.push(us.d0 >= D.AS_OF_DAY - 400 && une[st] > 0 && st < TERR0 ? clamp((une[st] - natU) / 1000, -0.03, 0.04) : 0);
  }
  // ágazati szerkezet a kezdőnap előtti utolsó évből, az országoshoz képest
  const sy = D.sectorYears('g'), gy = clamp(Y, sy.y0, sy.y0 + sy.n - 1), share = new Float64Array(NST * 9);
  for (let st = 0; st < TERR0; st++) for (let k = 0; k < 9; k++) { const a = D.gdpShare(st, k, gy), b = D.usShare('g', k, gy); share[9 * st + k] = a >= 0 && b >= 0 ? (a - b) / 1000 : 0; }
  // közpénzügyek: a dokumentált táblák 2024-re szólnak; korábbi kezdőnapon csak az adóbevételi sor dokumentált, a többi arány az országos középértékekből becsült
  const FY = D.finYear(), doc = us.d0 >= dayOf(FY + 1, 12, 31), ty = D.taxYears().filter((y) => y <= Math.max(yearOf(us.d0) - 1, D.taxYears()[0])).pop()!, bud: Base['bud'] = [], fs = D.stFinState, fl = D.stFinLocal;
  const med = (f: (st: number) => number): number => { const a: number[] = []; for (let i = 0; i < TERR0; i++) if (i !== DC) { const v = f(i); if (Number.isFinite(v)) a.push(v); } a.sort((x, y) => x - y); return a[a.length >> 1]; };
  const rr = med((i) => fs('rev')[i] / fs('tax')[i]), er = med((i) => fs('exp')[i] / fs('rev')[i]), sE = (i: number): number => (fs('edu')[i] + 0.6 * fs('igx')[i]) / fs('exp')[i], sH = (i: number): number => (fs('wel')[i] + fs('hos')[i] + fs('hea')[i]) / fs('exp')[i], mE = med(sE), mH = med(sH);
  const taxOf = (st: number, gdp: number): number[] => { const t = (i: number): number => Math.max(0, D.stTax(st, i, ty)), T = [t(6), t(1), t(7), t(0) + t(2) + t(3) + t(4) + t(5) + t(8) + t(9)], s = T[0] + T[1] + T[2] + T[3]; return s > 0 && gdp > 0 ? T.map((v) => v / gdp) : []; };
  const medT = [0, 1, 2, 3].map((k) => med((i) => taxOf(i, at('gdp', i, ty))[k]));
  for (let st = 0; st < NST; st++) {
    let tax = taxOf(st, at('gdp', st, ty)); const known = tax.length > 0; if (!known) tax = medT.slice(); const T = tax[0] + tax[1] + tax[2] + tax[3], gf = at('gdp', st, FY), isDc = st === DC;
    const okS = doc && !isDc && fs('rev')[st] > 0 && gf > 0, okD = doc && isDc && fl('rev')[st] > 0 && gf > 0;
    if (okS) { const e = clamp(sE(st), 0.1, 0.7), h = clamp(sH(st), 0.1, 0.7); bud.push({ rev: fs('rev')[st] / gf, exp: fs('exp')[st] / gf, tax, sh: [e, h, Math.max(0.05, 1 - e - h)], doc: known }); }
    else if (okD) { const x = fl('dgx')[st]; bud.push({ rev: fl('rev')[st] / gf, exp: x / gf, tax, sh: [fl('edu')[st] / x, (fl('wel')[st] + fl('hos')[st] + fl('hea')[st]) / x, 0].map((v, i, a) => (i === 2 ? 1 - a[0] - a[1] : v)), doc: true }); }
    else { const rev = clamp(T * rr, 0.05, 0.35); bud.push({ rev, exp: rev * er, tax, sh: [mE, mH, 1 - mE - mH], doc: false }); }
  }
  const M = mig.slice(0, TERR0), mm = M.reduce((a, b) => a + b, 0) / TERR0, sd = Math.sqrt(M.reduce((a, b) => a + (b - mm) ** 2, 0) / TERR0);
  const o: Base = { mig, sd, inc, u: un, share, off: bud.map((b) => b.rev - b.exp), bud }; BASES.set(us.d0, o); return o;
}

/** A tagállami gazdaság havi lépése: ágazati lökések a szerkezet szerint, saját ingadozás, vándorlás, jövedelem, munkanélküliség. */
function economy(w: World, us: UsState, r: ReturnType<typeof usRng>): void {
  const x = ext(us), B = base(us), yrs = (w.day - us.d0) / 365.25, fade = dexp((-0.6931471805599453 * yrs) / MIG_HALF), kV = dexp(-0.6931471805599453 / (12 * MIG_HALF)), sV = B.sd * Math.sqrt(1 - kV * kV), A = x.va;
  for (let k = 0; k < 9; k++) x.f[k] = r4(SEC_RHO * x.f[k] + r.n(0, SEC_SD[k] * 0.34)); // 0,34 ≈ √(1−ρ²): a felsorolt szórás a tartós szórás
  for (let st = 0; st < NST; st++) {
    const e = us.st[st].eco, u = us.st[st]; x.e[st] = r4(ECO_RHO * x.e[st] + r.n(0, ECO_SD)); let g = x.e[st] + (MIG_G * e.mig) / 1000; for (let k = 0; k < 9; k++) g += B.share[9 * st + k] * x.f[k];
    e.g = r4(clamp(g, -0.12, 0.12));
    A[st] = st < TERR0 ? r4(clamp(A[st] * kV + r.n(0, sV), -VA_MAX, VA_MAX)) : 0; const aim = B.mig[st] * fade + A[st] + MIG_ECO * (e.g - (MIG_G * e.mig) / 1000) + MIG_TAX * (u.pol[0] - 0.5) + MIG_INC * (1 - e.inc);
    e.mig = r4(clamp(e.mig + MIG_RATE * (aim - e.mig), -25, 25));
    e.inc = r4(clamp(e.inc * (1 + (e.g - (MIG_G * e.mig) / 1000) / 12) - INC_REV * (e.inc - 1), 0.3, 2.2));
    e.u = r4(clamp(U_KEEP * e.u - U_ECO * (e.g - (MIG_G * e.mig) / 1000), -0.03, 0.05));
  }
}
/** A párthelyek aránya a kamarákban (a legkisebb) az egyetértő szereplők mögött: minősített többségi szabályokhoz. */
function backing(us: UsState, st: number, ps: readonly PartyId[]): number { let m = 1; for (const c of us.st[st].leg) { let n = 0; for (const ch of keys(c.m)) if (ch === NONPART ? ps.length > 0 : ps.includes(idOf(us, ch))) n += ch === NONPART ? c.m[ch] / 2 : c.m[ch]; m = Math.min(m, n / Math.max(1, c.n)); } return us.st[st].leg.length ? m : 0; }

/** A pénzügyi év indulása: a bevétel és a kiadási igény a gazdaság állapotából, a hiány és a többlet kezelése a tagállam szabályai és a kormányzó erők programja szerint. */
function budget(w: World, us: UsState, st: number, r: ReturnType<typeof usRng>): void {
  const u = us.st[st], b = u.bud, B = base(us), N = nation(w), y = yearOf(w.day), g = stateGov(us, st), A = actors(us, st, g), grow = N.growth + u.eco.g, c = clamp(1.6 * (grow - 0.022) - 0.8 * (N.unemp - N.nairu + u.eco.u), -0.12, 0.08);
  b.fy = ymd(w.day).m === 1 ? y : y + 1; delete b.late; delete b.cut; fiscal(us, st);
  const T = b.tax.reduce((s, v) => s + v, 0), col = b.tax.reduce((s, v, i) => s + v * (1 + ELAST[i] * c), 0), other = clamp(B.bud[st].rev - B.bud[st].tax.reduce((s, v) => s + v, 0), 0.005, 0.3), rev = other + col, need = b.exp * (1 + NEED_K * clamp(0.021 - grow, -0.04, 0.06));
  const bal = rev - B.off[st] - need, must = stNum(w, st, 'budget.bal') === 1, x = A.a.reduce((s, a) => s + a[0], 0) / A.a.length, left = clamp01(0.5 + 1.7 * (0.5 - x));
  let exp = need, tax = b.tax.slice(), res = b.res * b.exp, wTax = left; const sup = D.ruleFraction(String(stRule(w, st, 'leg.tax.super')));
  const scale = (k: number): void => { tax = tax.map((v) => v * k); }, why = (): string[] => [`a gazdaság növekedése ${pct(grow)}, a munkanélküliség eltérése az országostól ${num(100 * u.eco.u)} százalékpont`, `a bevétel és a kiadási igény különbsége a kiadások ${pct(bal / need)}-a`, `${must ? 'a szabályok kiegyensúlyozott költségvetést írnak elő' : 'a szabályok megengedik a hiányt'}; tartalék: a kiadások ${pct(b.res)}-a`, govText(us, g)];
  if (bal < 0) {
    const draw = Math.min(-bal, RES_USE * Math.max(0, res)); let rem = -bal - draw; res -= draw; const w0 = why();
    if (!must) { const keep = 0.5 * rem; rem -= keep; res = Math.max(-0.1 * exp, res - keep); }
    if (sup > 0 && backing(us, st, [...new Set([...g.u, ...g.l])]) < sup) wTax *= 0.25; // az adóemeléshez hiányzik a minősített többség
    const up = Math.min(rem * wTax, 0.12 * T), cut = rem - up; if (T > 0) scale(1 + up / T); exp -= cut; const q = cut / need;
    if (q > 0.002) { b.cut = r4(q); for (const d of [1, 2, 3]) move(us, st, d, u.pol[d] + 0.25 * q); }
    if (up / Math.max(T, 0.01) > 0.002) move(us, st, 0, u.pol[0] - (0.4 * up) / T);
    if (q > CUT_LOG || up / T > 0.03) { count(w, 'st.bud.' + (q * need > up ? 'cut' : 'tax')); usLog(w, { k: 'st.budget', lv: 'S', u: u.id, t: `${name(st)} – a ${b.fy}. pénzügyi év költségvetése ${q * need > up ? 'kiadáscsökkentéssel' : 'adóemeléssel'} zárta a hiányt`, why: w0, fx: [`kiadáscsökkentés ${pct(q)}, adóemelés ${pct(T > 0 ? up / T : 0)}`, `a tartalékból felhasznált rész a kiadások ${pct(draw / need)}-a`], wt: clamp(0.2 + 3 * q, 0.2, 0.5) }); }
  } else {
    const save = Math.min(RES_SAVE * bal, Math.max(0, RES_AIM * exp - res)); res += save; const rem = Math.min(bal - save, 0.04 * exp), cutT = Math.min(rem * (1 - left), 0.06 * T);
    if (T > 0) scale(1 - cutT / T); exp += rem - cutT; if (cutT / Math.max(T, 0.01) > 0.002) move(us, st, 0, u.pol[0] + (0.4 * cutT) / T);
    res += Math.min(bal - save - rem, Math.max(0, 0.3 * exp - res)); // a be nem osztott többlet a tartalékba kerül, legfeljebb a kiadások 30%-áig
  }
  b.exp = r4(clamp(exp, 0.03, 0.45)); b.tax = r4s(tax); b.rev = r4(clamp(other + tax.reduce((s, v, i) => s + v * (1 + ELAST[i] * c), 0), 0.03, 0.45)); b.res = r4(clamp(res / b.exp, -0.12, 0.45));
  for (let d = 0; d < 4; d++) ext(us).b[4 * st + d] = u.pol[d];
  // a határidő elmulasztása: a szereplők céljainak távolságából; kétéves költségvetésnél csak a páratlan években
  const f = r.f(); if (!inState(us, st) || (stRule(w, st, 'budget.cycle') === 'b' && y % 2 === 0)) return; let far = 0; for (const p of A.a) for (const q of A.a) far = Math.max(far, 0.5 * (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])));
  const pl = clamp01((LATE0 + LATE1 * far) * (1 + 4 * Math.max(0, -bal / need)));
  if (f < pl) { b.late = 1; count(w, 'st.late'); usLog(w, { k: 'st.budget', lv: 'S', u: u.id, t: `${name(st)} – a ${b.fy}. pénzügyi év költségvetése nem készült el határidőre`, wt: 0.34, why: [govText(us, g), `a döntéshozók adó- és szociálpolitikai céljainak távolsága ${num(far, 2)}`, `a csúszás esélye ebből ${pct(pl)} volt`] }); }
}
/** Az elhúzódó költségvetés havonta lezárulhat. */
function settleLate(us: UsState, st: number, r: ReturnType<typeof usRng>): void { const b = us.st[st].bud; if (b.late && r.f() < LATE_END) delete b.late; }

/** A politika túllövése a kormányzó pártjának irányában: az egyes területeken a közvéleményen túlmenő rész átlaga. */
export function overshoot(us: UsState, st: number): number { const g = us.st[st].off.G; return !g?.h || !us.par.some((p) => p.id === g.p) ? 0 : overshootOf(us, st, statePos(us, st, g.p)); }
function overshootOf(us: UsState, st: number, p: readonly number[]): number {
  const u = us.st[st], h = ext(us).h; let s = 0;
  for (let d = 0; d < ND; d++) { const pub = clamp01(proj(h, d, 4 * st)), k = proj(p, d) < pub ? -1 : 1; s += Math.max(0, k * (u.pol[d] - pub) - 0.02); } return s / ND;
}
/** A kormányzói hivatal megítélésének havi lépése. Valós személynél csak az állapot intézményi tényezői számítanak. `pos`: a kormányzó pártjának tagállami iránya (`policy`), ha a párt létezik. */
function approvalStep(w: World, us: UsState, st: number, r: ReturnType<typeof usRng>, pos: readonly number[] | undefined): void {
  const u = us.st[st], N = nation(w), g = u.off.G, z = r.n(0, AP.sd * 1.414), rate = EVERY * AP.rate; if (!g?.h) { u.ap = r4(u.ap + rate * (50 - u.ap)); return; }
  const p = isFict(g.h) ? person(us, g.h) : undefined, e = u.eco;
  const aim = AP.base + clamp(AP.g * (e.g - (MIG_G * e.mig) / 1000), -7, 7) - clamp(AP.u * e.u, -4, 6) + clamp(AP.ng * (N.growth - 0.02) - AP.nu * (N.unemp - N.nairu), -9, 6) - AP.cut * (u.bud.cut ?? 0) - (u.bud.late ? AP.late : 0) - AP.over * (pos ? overshootOf(us, st, pos) : 0) + (p ? AP.q * p.q - AP.sc * (p.sc ?? 0) : 0);
  u.ap = r4(clamp(u.ap + rate * (aim - u.ap) + z, 5, 95));
}

// ================================================================ bíróságok, a főváros
/** A legfelsőbb bíróság éves megújulása a kiválasztás szabálya szerint. */
function courtYear(w: World, us: UsState, st: number, r: ReturnType<typeof usRng>): void {
  const u = us.st[st], n = Math.max(1, stNum(w, st, 'court.seats')), T = stNum(w, st, 'court.term'), t = T > 0 && stRule(w, st, 'court.tenure') === 't' ? CT_TURN / T : CT_LIFE, sel = String(stRule(w, st, 'court.sel')), x = u.ct, top = us.env.top[0], a = r.f(), b = r.f();
  const g = u.off.G?.p ?? '', side = (p: string): number => (p === top ? 1 : p === us.env.top[1] ? 0 : 0.5), pub = sel === 'np' || sel === 'pe' || sel === 'la' || sel.startsWith('gn') ? expit(CT_LEAN * lean(w, 'st:' + st)) : NaN; let q: number; // a szabad kinevezés nem használja
  if (sel === 'np' || sel === 'pe') q = pub; else if (sel === 'la') { const c = u.leg[0]?.ctl ?? []; q = c.length ? CT_GOV * (c.reduce((s, p) => s + side(p), 0) / c.length) + (1 - CT_GOV) * pub : pub; }
  else { const k = sel.startsWith('gn') ? CT_LIST : CT_GOV; q = k * side(g) + (1 - k) * (sel.startsWith('gn') ? pub : 1 - side(g)); }
  const k = Math.floor(n * t + a), old = Math.round(x * n); let to = x * n; for (let i = 0; i < k; i++) { const goes = rngFor(us, 'stseat', `${st}:${i}`, w.day); to += (goes.f() < q ? 1 : 0) - (goes.f() < x ? 1 : 0); }
  u.ct = r4(clamp01(to / n)); const now = Math.round(u.ct * n);
  if (2 * old > n !== 2 * now > n && inState(us, st)) { count(w, 'st.court.flip'); const id = us.env.top[2 * now > n ? 0 : 1]; usLog(w, { k: 'st.court', lv: 'S', u: u.id, p: [id], t: `${name(st)} – a legfelsőbb bíróság többsége a másik nagy párt tömbjéhez kerül (${pn(us, id)}; testületi szintű modellbecslés)`, wt: 0.42, why: [`az idén megújult bírói helyek száma ${k}, a testület létszáma ${n} (${ruleLabelOf(st, 'court.sel', sel).v})`, `az új bíró ${pct(q, 0)} eséllyel a ${pn(us, top)} tömbjéhez köthető`] }); }
  // a közhangulaton messze túlmenő politika megtámadása: csak az ellenkező oldalhoz álló testületnél van esélye
  let d = -1, far = 0.1; const cs = courtSide(us, st); for (let i = 5; i < ND; i++) { const o = u.pol[i] - publicPos(us, st, i); if (Math.abs(o) > far && o * cs > 0) { far = Math.abs(o); d = i; } }
  if (d >= 0 && inState(us, st) && b < CT_STRIKE * Math.abs(cs) * Math.min(1, far / 0.25)) { const pu = publicPos(us, st, d); applyPolicy(w, st, d, u.pol[d] + CT_BACK * (pu - u.pol[d]), 'court', [`a tagállam állása ${num(far, 2)} egységgel tér el a választók becsült álláspontjától`, `a bírák ${pct(Math.max(u.ct, 1 - u.ct), 0)}-a az ellenkező tömbhöz köthető (testületi szintű modellbecslés)`]); }
}
/** A Kongresszus felülbírálhatja a főváros törvényeit: csak egységes szövetségi többség és nagy távolság mellett. */
function dcReview(w: World, us: UsState): void {
  if (us.on !== 1 || !(DC >= 0) || us.st[DC].k !== 'dc') return; const c = federalControl(us), p = c.pres; if (!p || c.divided || !c.h.includes(p) || !c.s.includes(p) || !us.par.some((x) => x.id === p)) return;
  const pos = us.par.find((x) => x.id === p)!.pos; let d = -1, far = DC_FAR; for (let i = 0; i < ND; i++) { const f = Math.abs(us.st[DC].pol[i] - proj(pos, i)); if (f > far) { far = f; d = i; } }
  if (d < 0 || rngFor(us, 'dcreview', 'DC', w.day).f() >= DC_K * (far - DC_FAR)) return; const x = us.st[DC].pol[d];
  applyPolicy(w, DC, d, x + DC_BACK * (proj(pos, d) - x), 'fed', [`a főváros törvényeit a Kongresszus felülbírálhatja; mindkét ház és az elnöki hivatal azonos párté (${pn(us, p)})`, `a főváros állása ${num(far, 2)} távolságra van a szövetségi többség programjától`]);
}

// ================================================================ népszavazások
/** A kérdés elfogadásához szükséges arány: törvénynél egyszerű többség, alkotmánymódosításnál a tagállam szabálya (a „választáson szavazók többsége” a kérdésre nem szavazókkal átszámítva). */
export function needOf(w: World, st: number, con: boolean, k: UsBallot['k'] = 'ref'): number {
  const c = String(stRule(w, st, k === 'conv' ? 'conv.pop' : 'amend.ratify')); if (!con && k !== 'conv') return 0.5;
  const all = 0.5 / (1 - ROLL); return c === 'e' || c === 'eg' ? r4(all) : c === 'p55' ? 0.55 : c === 'p60' ? 0.6 : c === 'p67' ? 0.6667 : c === 'me60' ? r4(Math.min(0.6, all)) : 0.5;
}
const passes = (yes: number, need: number): boolean => (need > 0.5 ? yes >= need : yes > need);
const DIRECT = 'dib';
/** Engedik-e a tagállam szabályai a szavazás e fajtáját. */
function allowed(w: World, b: Pick<UsBallot, 'st' | 'k' | 'con' | 'of' | 'rule' | 'dom' | 'to'>): boolean {
  const us = usOf(w), st = b.st, con = b.con === 1; if (!us.st[st]) return false; if (b.rule && !ruleOk(st, b.rule[0], b.rule[1])) return false;
  if (b.k !== 'recall' && b.k !== 'conv' && !b.rule && !(b.dom !== undefined && b.dom >= 0 && b.dom < ND && b.to !== undefined && b.to >= 0 && b.to <= 1)) return false;
  if (con && b.k !== 'conv' && stRule(w, st, 'amend.ratify') === 'n') return false; // népszavazás nélkül módosított alkotmány
  switch (b.k) {
    case 'ref': return stNum(w, st, con ? 'ref.con' : 'ref.leg') === 1;
    case 'init': return DIRECT.includes(String(stRule(w, st, con ? 'init.con' : 'init.stat')));
    case 'veto': return !con && stNum(w, st, 'ref.veto') === 1;
    case 'conv': return stNum(w, st, 'conv') === 1 || stNum(w, st, 'conv.period') > 0;
    // visszahívás csak kitalált tisztségviselő ellen; a kormányzóé az elect-state.ts külön eljárása
    case 'recall': return !!b.of && stNum(w, st, 'recall') === 1 && ['LG', 'AG', 'SS'].includes(kindOf(b.of)) && parseOffice(b.of).st === st && exists(us, b.of) && isFict(holder(us, b.of)?.h);
  }
}
/** Az intézményi kérdések támogatói iránya a választókhoz képest és országos alaptámogatottsága kulcsonként (a `REFORMS` táblából). */
/** A más modulok által kiírt kérdések profilja (az országos népszavazati megállapodást az evolution.ts kezeli). Modellfeltevés, dokumentált mérce nincs az adatcsomagban. */
const PROFILES: Readonly<Record<string, { base: number; pos: readonly number[] }>> = { npv: { base: 0.55, pos: [-0.03, -0.04, -0.02, -0.03] } };
const profileOf = (b: Pick<UsBallot, 'rule'>): { base: number; pos: readonly number[] } | undefined => (b.rule ? PROFILES[b.rule[0]] ?? REFORMS.find((r) => r.key === b.rule![0] && (r.v === undefined || String(r.v) === String(b.rule![1]))) ?? REFORMS.find((r) => r.key === b.rule![0]) : undefined);
/** A támogatottság a választói modellből. `ph`: a becslés és a szavazás külön sorsolás (a kampány alatt a támogatottság változhat). */
function support(w: World, b: Omit<UsBallot, 'id' | 'sup'>, id: string, ph: 'est' | 'vote'): number {
  const us = usOf(w), key = `${ph}:${b.st}:${id}`, day = ph === 'vote' ? b.day : w.day, u = 'st:' + b.st;
  if (b.k === 'recall') { const h = holder(us, b.of!), p = h && person(us, h.h); return questionYes(w, u, { base: clamp(0.4 + 0.006 * (50 - (p?.ap ?? 50)) + 0.12 * (p?.sc ?? 0), 0.1, 0.9), pos: natPos(us), key, day }); }
  if (b.k === 'conv') return questionYes(w, u, { base: CONV_BASE + 0.003 * (50 - us.st[b.st].ap), pos: natPos(us), key, day });
  if (b.rule) {
    const L = LADDERS.find((x) => x.key === b.rule![0]); if (L) { const c = usOf(w).st[b.st].pol[L.dom], to = clamp01(b.to ?? c + 0.15 * (L.v.findIndex((v) => String(v) === String(b.rule![1])) < rung(w, b.st, L) ? -1 : 1)); return questionYes(w, u, { dom: L.dom, from: c, to, base: L.dom === HEALTH ? (to < c ? 0.55 : 0.36) : 0.53, key, day }); }
    const f = profileOf(b), n = natPos(us); return questionYes(w, u, { base: f?.base ?? 0.47, pos: n.map((v, i) => clamp01(v + (f?.pos[i] ?? 0))), key, day });
  }
  // a törvényhozás ajánlásával kiírt kérdés és a törvény elleni népszavazás (ahol az igen visszatérés a korábbi álláshoz) egyetlen, rendszerint kisebb lépésről szól: a támogatottság attól függ,
  // mennyivel kerül közelebb a szabályozás a választókhoz
  if (b.k === 'ref' || b.k === 'veto') { const p = publicPos(us, b.st, b.dom!), D1 = Math.abs(us.st[b.st].pol[b.dom!] - p) - Math.abs(b.to! - p); return questionYes(w, u, { base: clamp((b.k === 'ref' ? REF_BASE : VETO_BASE) + STEP_Y * D1, 0.15, 0.85), key, day }); }
  return questionYes(w, u, { dom: b.dom, from: us.st[b.st].pol[b.dom!], to: b.to, key, day });
}
/** Kisebb lépésről szóló kérdések alaptámogatottsága (a törvényhozás által kiírt, illetve a törvény elleni) és a választókhoz közeledés hatása. Modellfeltevés; mérce: a 2026-os dokumentált kérdések közül a törvényhozás által kiírtak 62%-át fogadták el. */
const REF_BASE = 0.48, VETO_BASE = 0.46, STEP_Y = 1.6;
/** Az országos választói átlag a négy tengelyen (a tagállamok népességével súlyozva). */
function natPos(us: UsState): number[] { const h = ext(us).h, o = [0, 0, 0, 0]; let W = 0; for (let s = 0; s < TERR0; s++) { const p = us.st[s].pop || 1; W += p; for (let a = 0; a < 4; a++) o[a] += p * h[4 * s + a]; } return o.map((v) => v / W); }
/** Az alkotmányozó gyűlés összehívásának országos alaptámogatottsága. Modellfeltevés; mérce: a 2026-os dokumentált szavazáson 26,3%, az időszakos kérdéseket a választók évtizedek óta rendre elutasítják. */
const CONV_BASE = 0.31;

/** Népszavazás kiírása (törvényhozás, választói kezdeményezés, törvény elleni népszavazás, visszahívás – ez utóbbi csak kitalált tisztségviselő ellen). `null`: a szabályok nem engedik, vagy megtelt a keret (CAPS.bm). */
export function ballot(w: World, b: Omit<UsBallot, 'id' | 'sup'>): UsBallot | null {
  const us = usOf(w), u = us.st[b.st], x = ext(us); if (!u || u.bm.length >= CAPS.bm || b.day <= w.day || !allowed(w, b)) return null;
  // azonos tárgyú kérdés egyszerre csak egyszer szerepelhet; a változatlan szabályról nincs mit dönteni; az alkotmányba foglalt szabályt törvényi szavazás nem módosíthatja
  if (u.bm.some((q) => (b.rule ? q.rule?.[0] === b.rule[0] : b.of ? q.of === b.of : b.k === 'conv' ? q.k === 'conv' : q.dom === b.dom && !q.rule))) return null;
  if (b.rule) { const k = b.rule[0] as StKey; if (String(stRule(w, b.st, k)) === String(b.rule[1]) || x.pr.some((p) => p.st === b.st && p.k === k) || (!b.con && lockedTo(us, b.st, k, b.day))) return null; }
  const id = `${yearOf(b.day)}-${++x.n}`, o: UsBallot = { id, st: b.st, k: b.k, t: b.t, day: b.day, need: needOf(w, b.st, b.con === 1, b.k), sup: 0, why: b.why.slice(0, CAPS.why) };
  if (b.con) o.con = 1; if (b.dom !== undefined) o.dom = b.dom; if (b.to !== undefined) o.to = r4(b.to); if (b.rule) o.rule = [b.rule[0], b.rule[1]]; if (b.of) o.of = b.of; if (b.by) o.by = b.by;
  o.sup = r4(support(w, o, id, 'est')); u.bm.push(o); schedule(w, o.day, 'ballot', `${u.id}:${id}`); count(w, 'st.bm.' + b.k); return o;
}
/** Ennél kisebb várható előny (log-esély) mellett a kezdeményezők felmérést sem készíttetnek: a felmérés küszöbe a fennálló helyzet előnyével, két szórásnyi hibával csökkentve. */
const HOPE = 0.04;
/** Kiírás csak akkor, ha az előzetes felmérés szerint van esélye. */
function propose(w: World, b: Omit<UsBallot, 'id' | 'sup'>): UsBallot | null {
  if (usOf(w).st[b.st].bm.length >= CAPS.bm || !allowed(w, b)) return null; const need = needOf(w, b.st, b.con === 1, b.k), s = support(w, b, `poll:${b.rule ? b.rule.join('=') : b.dom}`, 'est');
  return s < POLL[b.by === 'leg' ? 2 : b.rule ? 1 : 0] + (need - 0.5) ? null : ballot(w, b);
}
const K_HU: Record<UsBallot['k'], string> = { ref: 'a törvényhozás által kiírt népszavazás', init: 'választói kezdeményezés', veto: 'törvény elleni népszavazás', recall: 'visszahívási szavazás', conv: 'szavazás alkotmányozó gyűlésről' };
function tell(w: World, b: UsBallot, yes: number, ok: boolean, why: string[], fx: string[], wt: number): void {
  const e: LogIn = { k: b.k === 'recall' ? 'st.recall' : b.con ? 'st.amend' : 'st.ballot', lv: 'S', u: USPS[b.st], t: `${name(b.st)} – ${K_HU[b.k]} (${b.t}): ${ok ? 'elfogadva' : 'elutasítva'}, igen ${pct(yes)}`, why, fx, wt }; if (b.of) e.o = [b.of]; usLog(w, e);
}
on('due:ballot', 'states', (w, key) => {
  if (!/^[A-Z]{2}:/.test(key)) return; const us = usOf(w), st = stOf(key.slice(0, 2)), u = us.st[st], i = u ? u.bm.findIndex((x) => x.id === key.slice(3)) : -1; if (i < 0) return;
  const b = u.bm[i]; u.bm.splice(i, 1); if (!allowed(w, b)) { count(w, 'st.bm.void'); return; } // közben a szabály megszűnt, vagy a tisztséget már más tölti be
  const yes = support(w, b, b.id, 'vote'), ok = passes(yes, b.need), why = [`az igen szavazatok aránya ${pct(yes)}, a szükséges arány ${pct(b.need)}`, ...b.why].slice(0, CAPS.why), fx: string[] = [];
  count(w, `st.bm.${b.k}.${ok ? 'ok' : 'no'}`);
  if (ok) {
    if (b.con) u.am++;
    if (b.k === 'recall') { fx.push('a tisztség megüresedik'); vacate(w, b.of!, 'recalled', { why: [why[0]] }); }
    else if (b.k === 'conv') { fx.push('az alkotmányozó gyűlés javaslatáról a következő általános választáson döntenek'); convened(w, st); }
    else {
      if (b.rule) { fx.push(adopt(w, st, b.rule[0] as StKey, b.rule[1], why, b.con === 1, true)); count(w, 'st.reform.ballot'); }
      if (b.dom !== undefined && b.to !== undefined) { const f = u.pol[b.dom], dx = move(us, st, b.dom, within(us, st, b.dom, b.to)); if (dx) { count(w, 'st.pol.ballot'); fx.push(`${DOMAIN_HU[b.dom].hu}: ${num(f, 2)} → ${num(u.pol[b.dom], 2)} (${toward(b.dom, dx)})`); } }
    }
  }
  const B = us.el.bh; if (B.length >= CAPS.bh) B.splice(0, B.length - CAPS.bh + 21); B.push({ d: w.day, st, k: b.k, t: b.t, yes, ok: ok ? 1 : 0, why });
  if (ok || b.rule || Math.abs(yes - b.need) < 0.03) tell(w, b, yes, ok, why, fx, b.k === 'conv' || b.k === 'recall' ? 0.6 : (b.rule ? 0.42 : 0.24) + (ok ? 0.1 : 0));
});

// ---------------------------------------------------------------- intézményi reformok
/**
 * Az intézményi reformok táblája. `v`: az új érték (`undefined`: a `to` számolja), `from`: a kiinduló értékek, `base`: az országos alaptámogatottság, `pos`: a támogatók irányának eltérése a választói átlagtól
 * [gazdaság, társadalom, rend, nemzet], `init`: a kezdeményezés útján is felvethető, `law`: törvénnyel is (a két út: népszavazás vagy a törvényhozás), `con`: alkotmányos kérdés, `q`: az `evo.q` nyomás tárgya,
 * `p`: a tagállam saját nyomása 0…1 az állapotból. Az alaptámogatottság modellfeltevés; mérce: a 2026-os dokumentált intézményi szavazások (`ruleMeasures2026`) témánkénti eredménye és a közismert korábbi arányok
 * (rangsoros szavazás és közös előválasztás többnyire elbukik, cikluskorlát és független körzetrajzolás többnyire elfogadott).
 */
export interface Reform { key: StKey; hu: string; v?: number | string; to?: (cur: number) => number; from: (v: string) => boolean; base: number; pos: readonly number[]; init: boolean; law: number; con?: boolean; q?: string; p: (w: World, us: UsState, st: number, g: StateGov) => number }
const N4 = [0, 0, 0, 0];
/** Egyoldalúság: az uralkodó párt helyaránya mennyivel haladja meg a két nagy párt közti választói megoszlást (a körzetrajzolás és a verseny hiányának jele). */
function tilt(w: World, us: UsState, st: number): number {
  const c = us.st[st].leg, o = c[c.length - 1]; if (!o || o.ctl.length !== 1 || o.ctl[0] === NONPART) return 0; const t = us.env.top.indexOf(o.ctl[0]); if (t < 0) return 0; const l = lean(w, 'st:' + st), v = 0.5 + 0.5 * (t === 0 ? l : -l);
  let n = 0; for (const ch of keys(o.m)) if (idOf(us, ch) === o.ctl[0]) n += o.m[ch]; return clamp01(4 * (n / Math.max(1, o.n) - v - 0.08));
}
const third = (us: UsState): number => clamp01(0.5 + 0.4 * demand(us)), polar = (us: UsState): number => clamp01(1.8 * (polarisation(us) - 0.6)), sour = (us: UsState, st: number): number => clamp01((54 - us.st[st].ap) / 20);
const cityFight = (us: UsState, st: number): number => { let s = 0, n = 0; const c = D.placeCol('st'); for (let i = 0; i < us.loc.city.length; i++) if (c[i] === st) { s += cityFin(us.loc.city[i]).cf; n++; } return n ? clamp01(s / n) : 0; };
export const REFORMS: readonly Reform[] = [
  { key: 'rcv', hu: 'rangsoros szavazás bevezetése', v: 's', from: (v) => v === '0' || v === 'x', base: 0.45, pos: [-0.02, -0.09, -0.04, -0.04], init: true, law: 0.15, q: 'vote', p: (_w, us) => 0.5 * polar(us) + 0.5 * third(us) },
  { key: 'rcv', hu: 'a rangsoros szavazás eltörlése', v: '0', from: (v) => v === 's', base: 0.49, pos: [0.02, 0.06, 0.03, 0.03], init: true, law: 0.4, p: (_w, us, st) => 0.3 + 0.5 * sour(us, st) },
  { key: 'rcv', hu: 'a rangsoros szavazás tilalma', v: 'b', from: (v) => v === '0', base: 0.53, pos: [0.03, 0.09, 0.05, 0.05], init: false, law: 0.6, p: (_w, us, st, g) => (g.tri ? clamp01(3 * (us.st[st].pol[VOTE] - 0.42)) * (1 - third(us)) : 0) },
  { key: 'prim.type', hu: 'közös előválasztás, az első két jelölttel', v: 't2', from: (v) => 'cmso'.includes(v), base: 0.45, pos: [0, -0.04, 0, 0], init: true, law: 0.05, q: 'vote', p: (w, us, st) => 0.6 * polar(us) + 0.4 * tilt(w, us, st) },
  { key: 'prim.type', hu: 'az előválasztás megnyitása minden választó előtt', v: 'o', from: (v) => v === 'c' || v === 'm' || v === 's' || v === 't2', base: 0.53, pos: N4, init: true, law: 0.25, p: (_w, us) => 0.5 * polar(us) + 0.3 * third(us) },
  { key: 'prim.type', hu: 'az előválasztás lezárása a párt regisztrált választóira', v: 'c', from: (v) => v === 'o' || v === 's' || v === 'm', base: 0.42, pos: [0.02, 0.05, 0.04, 0.03], init: false, law: 0.12, p: (_w, us, _st, g) => (g.tri ? 0.6 * polar(us) : 0) },
  { key: 'red.leg', hu: 'független bizottság rajzolja a választókörzeteket', v: 'c', from: (v) => v === 'l', base: 0.55, pos: [-0.02, -0.05, -0.02, -0.02], init: true, law: 0.06, con: true, q: 'maps', p: (w, us, st) => tilt(w, us, st) },
  { key: 'red.leg', hu: 'a törvényhozás rajzolja a választókörzeteket', v: 'l', from: (v) => v === 'c', base: 0.44, pos: [0.01, 0.03, 0.02, 0.02], init: false, law: 0.2, con: true, p: (w, us, st, g) => (g.tri ? 0.5 * polar(us) + 0.3 * tilt(w, us, st) : 0) },
  { key: 'leg.limit.l', hu: 'a törvényhozási szolgálat korlátozása tizenkét évre', v: 'y12', from: (v) => v === '0', base: 0.6, pos: [0.05, 0.03, 0.02, 0.03], init: true, law: 0.03, con: true, q: 'term', p: (w, us, st) => 0.5 * tilt(w, us, st) + 0.4 * sour(us, st) },
  { key: 'leg.limit.l', hu: 'a törvényhozási cikluskorlát eltörlése', v: '0', from: (v) => v !== '0', base: 0.38, pos: [-0.03, -0.02, 0, -0.02], init: false, law: 0.12, con: true, p: () => 0.4 },
  { key: 'gov.limit', hu: 'a kormányzó megbízatásának korlátozása két ciklusra', v: '2c', from: (v) => v === '0', base: 0.61, pos: [0.03, 0.02, 0.01, 0.02], init: true, law: 0.08, con: true, q: 'term', p: (_w, us, st) => 0.7 * sour(us, st) },
  { key: 'init.stat', hu: 'a törvényalkotó választói kezdeményezés bevezetése', v: 'd', from: (v) => v === '0', base: 0.55, pos: N4, init: false, law: 0.05, con: true, p: (_w, us, st) => 0.5 * sour(us, st) + 0.2 * third(us) },
  { key: 'recall', hu: 'a tagállami tisztségviselők visszahívhatósága', v: 1, from: (v) => v === '0', base: 0.55, pos: [0.02, 0, 0, 0.02], init: true, law: 0.04, con: true, p: (_w, us, st) => 0.6 * sour(us, st) },
  { key: 'access', hu: 'könnyebb szavazólapra kerülés az új pártoknak', to: (v) => Math.max(0, v - 0.2), from: (v) => Number(v) > 0.15, base: 0.5, pos: N4, init: true, law: 0.08, p: (_w, us) => 0.7 * third(us) * polar(us) },
  { key: 'access', hu: 'nehezebb szavazólapra kerülés az új pártoknak', to: (v) => Math.min(1, v + 0.15), from: (v) => Number(v) < 0.95, base: 0.4, pos: [0.01, 0.02, 0.02, 0.02], init: false, law: 0.35, p: (_w, us, _st, g) => (g.tri && us.env.top.includes(g.tri) ? clamp01(12 * (live(us).reduce((s, p) => s + (us.env.top.includes(p.id) ? 0 : p.v), 0) - 0.04)) : 0) },
  { key: 'fusion', hu: 'több párt közös jelöltjének külön pártsorai', v: 1, from: (v) => v === '0', base: 0.46, pos: [-0.03, -0.04, -0.02, -0.02], init: true, law: 0.03, p: (_w, us) => 0.4 * third(us) },
  { key: 'gen.runoff', hu: 'második forduló, ha senki sem kap abszolút többséget', v: 50, from: (v) => v === '0', base: 0.52, pos: [0.01, 0.02, 0.02, 0.01], init: true, law: 0.1, p: (_w, us) => clamp01(6 * live(us).reduce((s, p) => s + (us.env.top.includes(p.id) ? 0 : p.v), 0)) * 0.5 },
  { key: 'leg.sys', hu: 'arányos törvényhozási választás többmandátumos körzetekben', v: 'pr', from: (v) => v === 'smd', base: 0.38, pos: [-0.06, -0.08, -0.03, -0.04], init: true, law: 0.02, con: true, p: (w, us, st) => 0.5 * third(us) * tilt(w, us, st) },
  { key: 'leg.tax.super', hu: 'minősített többség az adóemeléshez', v: '2/3', from: (v) => v === '0', base: 0.51, pos: [0.1, 0.03, 0.01, 0.03], init: true, law: 0.2, con: true, p: (_w, us, st) => clamp01(3 * (us.st[st].mood[0] - us.st[st].pol[0]) + 1.5 * (us.st[st].pol[0] - 0.5)) },
  { key: 'leg.tax.super', hu: 'az adóemeléshez előírt minősített többség eltörlése', v: '0', from: (v) => v !== '0', base: 0.4, pos: [-0.1, -0.04, -0.01, -0.03], init: true, law: 0.1, con: true, p: (_w, us, st) => clamp01(5 * (us.st[st].pol[0] - us.st[st].mood[0]) + 4 * (us.st[st].bud.cut ?? 0)) },
  { key: 'ec.alloc', hu: 'az elektorok elosztása kongresszusi körzetenként', v: 'd', from: (v) => v === 'w', base: 0.44, pos: N4, init: false, law: 0.12, q: 'ec', p: (w, _us, st, g) => presGain(w, st, g, -1) },
  { key: 'ec.alloc', hu: 'a tagállami győztes kapja az összes elektort', v: 'w', from: (v) => v === 'd' || v === 'p', base: 0.5, pos: N4, init: false, law: 0.25, p: (w, _us, st, g) => presGain(w, st, g, 1) },
  { key: 'home.rule', hu: 'az önkormányzatok önállóságának szűkítése', to: (v) => Math.max(0, v - 0.15), from: (v) => Number(v) > 0.1, base: 0.42, pos: N4, init: false, law: 0.5, p: (_w, us, st, g) => (g.tri ? cityFight(us, st) : 0) },
  { key: 'home.rule', hu: 'az önkormányzatok önállóságának bővítése', to: (v) => Math.min(1, v + 0.15), from: (v) => Number(v) < 0.85, base: 0.54, pos: N4, init: true, law: 0.2, p: (w, us, st) => 0.5 * clamp01(1 - 2 * stNum(w, st, 'home.rule')) + 0.1 * cityFight(us, st) },
];
/** Az elektorok megosztása a tagállamot irányító párt országos érdekéből: `dir` −1: a párt rendszerint elveszíti a tagállamot (a megosztás nyereség), 1: rendszerint megnyeri. */
function presGain(w: World, st: number, g: StateGov, dir: 1 | -1): number { const us = usOf(w), t = us.env.top.indexOf(g.tri); if (!g.tri || t < 0 || us.st[st].hs < 2) return 0; const l = lean(w, 'st:' + st) * (t === 0 ? 1 : -1); return clamp01(8 * dir * l); }
/** A reformok éves alapkockázata teljes nyomás mellett: választói kezdeményezés (választási évente), a törvényhozás útja (évente, a `law` szorzóval). Modellfeltevés; mérce: a feladat célértéke (50 év alatt 50 tagállamból legalább 20 változtat választási szabályon, de egyetlen reform sem válik általánossá), és a 2026-os 53 dokumentált intézményi kérdés. */
const REF_INIT = 0.2, REF_LAW = 0.2;
/** A szabály mai értéke (egykamarás törvényhozásnál a cikluskorlát a felsőházi kulcson áll). */
const nowOf = (w: World, us: UsState, st: number, k: StKey): string | number => stRule(w, st, k === 'leg.limit.l' && !us.st[st].leg.some((c) => c.k === 'L') ? 'leg.limit.u' : k);
const newValue = (r: Reform, cur: string | number): string | number => (r.to ? r4(r.to(Number(cur))) : r.v!);
/** A reform nyomása a tagállamban: saját állapota, az országos nyomás és a reformmozgalmak (evolution.ts) együtt. */
function pressureOf(w: World, us: UsState, st: number, r: Reform, g: StateGov): number {
  let p = r.p(w, us, st, g); if (!(p > 0)) return 0; if (r.q) { p *= 1 + 0.8 * clamp01(us.evo.q[r.q] ?? 0); for (const m of us.evo.mv) if (m.k === r.q) p *= 1 + 0.8 * clamp01(m.s); } return clamp01(p);
}
const reformWhy = (w: World, us: UsState, st: number, r: Reform, p: number, g: StateGov): string[] => [`a reform nyomása a tagállamban ${num(p, 2)} (0–1 skála)`, `a kormányzói munka megítélése ${num(us.st[st].ap)}/100, a törvényhozási többség helyaránytöbblete a szavazatokhoz mérve ${num(tilt(w, us, st), 2)}`, govText(us, g)];
/** A törvényhozás útja: a kétkamarás többség dönt; alkotmányos kérdés a szükséges többséggel népszavazásra kerül (ahol a szabály népszavazást nem kér, azonnal elfogadott). */
function legislate(w: World, us: UsState, st: number, r: Reform, v: string | number, why: string[], g: StateGov, day: number): boolean {
  const u = us.st[st]; if (r.con) {
    if (backing(us, st, [...new Set([...g.u, ...g.l])]) < amendShare(w, st)) return false;
    if (stRule(w, st, 'amend.ratify') !== 'n') return !!propose(w, { st, k: 'ref', t: r.hu, con: 1, day, rule: [r.key, v], by: 'leg', need: 0, why });
    u.am++;
  } else if (lockedTo(us, st, r.key, w.day)) return false;
  const eff = adopt(w, st, r.key, v, why, r.con === true, false); count(w, 'st.reform.law');
  usLog(w, { k: r.con ? 'st.amend' : 'st.law', lv: 'S', u: u.id, t: `${name(st)} – a törvényhozás elfogadta: ${r.hu}`, why, fx: [eff], wt: 0.45 }); return true;
}
/** Az alkotmánymódosítás javaslásához szükséges helyarány a kamarákban. */
export function amendShare(w: World, st: number): number { const c = String(stRule(w, st, 'amend.vote')), f = D.ruleFraction(c); return c === 'x' ? 2 / 3 : f > 0 ? f : 2 / 3; }

/** Tavasszal, választási évben: a törvényhozás által kiírt népszavazások és (minden évben) az intézményi reformok törvényhozási útja. */
function spring(w: World, us: UsState, r: ReturnType<typeof usRng>): void {
  const y = yearOf(w.day), even = y % 2 === 0, day = electionDay(even ? y : y + 1);
  for (let st = 0; st < NST; st++) {
    const u = us.st[st]; if (u.k === 'terr' || !u.leg.length || !inSession(w, st, w.day)) continue; let g0: StateGov | null = null; const gov = (): StateGov => (g0 ??= stateGov(us, st)); // csak ahol szükség van rá
    for (const q of REFORMS) { const x = r.f(); if (!(x < REF_LAW * q.law)) continue; const cur = nowOf(w, us, st, q.key); if (!q.from(String(cur)) || waiting(us, st, q.key)) continue; const g = gov(), p = pressureOf(w, us, st, q, g); if (p > 0 && x < REF_LAW * q.law * p) { legislate(w, us, st, q, newValue(q, cur), reformWhy(w, us, st, q, p, g), g, day); break; } }
    const x = r.f(), z = r.f(); if (!even) continue;
    // a kormányzónál elakadó, de a közhangulattal egyező törvényhozási cél népszavazásra kerül; egységes kormányzásnál az alkotmányos rögzítés
    const g = gov(), con = stNum(w, st, 'ref.leg') !== 1, two = stRule(w, st, 'amend.sessions') === '1' ? 0.5 : 1; if (con && (backing(us, st, [...new Set([...g.u, ...g.l])]) < amendShare(w, st))) continue; const A = actors(us, st, g); let d = -1, best = 0.015, to = 0;
    for (let i = 0; i < ND; i++) { const P = u.pol[i], L = within(us, st, i, reach(A.leg, i, P)), m = u.mood[i], c = L > P ? Math.min(L, Math.max(P, m + 0.02)) : Math.max(L, Math.min(P, m - 0.02)), q = Math.abs(c - P); if (q > best) { best = q; d = i; to = P + (0.6 + 0.4 * z) * (c - P); } }
    if (d >= 0 && x < (REF0 + REF_K * best) * (con ? two : 1)) { const dx = to - u.pol[d]; propose(w, { st, k: 'ref', t: `${DOMAIN_HU[d].hu}: ${toward(d, dx)}`, day, dom: d, to, by: 'leg', need: 0, why: [`a törvényhozás és a közhangulat egyaránt ${num(best, 2)} egységnyi elmozdulást támogat`, govText(us, g)], ...(con ? { con: 1 as const } : {}) }); }
  }
}
/** Nyáron, választási évben: választói kezdeményezések, a törvények elleni népszavazások és az alkotmányozó gyűlésről szóló kötelező időszakos kérdés. */
function summer(w: World, us: UsState, r: ReturnType<typeof usRng>): void {
  const y = yearOf(w.day), day = electionDay(y), x = ext(us); if (y % 2) return;
  for (let st = 0; st < NST; st++) {
    const u = us.st[st], per = stNum(w, st, 'conv.period');
    if (per > 0) { const last = x.cq[u.id] ?? stNum(w, st, 'conv.q'); if (last > 0 && y >= last + per) { x.cq[u.id] = y; ballot(w, { st, k: 'conv', t: 'összehívandó-e alkotmányozó gyűlés', day, by: 'leg', need: 0, why: [`az alkotmány ${per} évente kötelezően felteszi a kérdést; a legutóbbi szavazás éve ${last}`] }); } }
    const vl = x.vl[u.id];
    if (vl) { delete x.vl[u.id]; const [d, old, on1] = vl, D1 = Math.abs(u.pol[d] - u.mood[d]) - Math.abs(old - u.mood[d]); if (w.day - on1 < 500 && D1 > 0.01 && stNum(w, st, 'ref.veto') === 1 && r.f() < VETO_REF * Math.min(1, D1 / 0.06)) propose(w, { st, k: 'veto', t: `a legutóbbi törvény hatályon kívül helyezése – ${DOMAIN_HU[d].hu}`, day, dom: d, to: old, by: 'választók', need: 0, why: [`a törvény ${num(D1, 2)} egységgel távolította a szabályozást a közhangulattól`] }); }
    const stat = DIRECT.includes(String(stRule(w, st, 'init.stat'))), con = DIRECT.includes(String(stRule(w, st, 'init.con'))); if ((!stat && !con) || u.k === 'terr') continue; let g0: StateGov | null = null, a0: Actor[] | null = null; const gov = (): StateGov => (g0 ??= stateGov(us, st)); // csak ahol szükség van rá
    const sc = stRule(w, st, 'amend.ratify'), useCon = con && (!stat || sc === 'm');
    for (let d = 0; d < ND; d++) {
      const z = r.f(), P = u.pol[d], m = u.mood[d], gap = m - P; if (Math.abs(gap) < 0.05 || z >= INIT_K * (Math.abs(gap) - 0.05)) continue; const goal = reach((a0 ??= actors(us, st, gov()).a), d, P); if ((goal - P) * gap > 0.25 * gap * gap) continue; // a törvényhozás maga is arra tart
      if (QK * (P - publicPos(us, st, d)) ** 2 < HOPE) continue; // a várható támogatottság a felmérés hibahatárával együtt sem éri el a küszöböt
      const to = P + ASK * (publicPos(us, st, d) - P), why = [`a közhangulat célértéke ${num(m, 2)}, a tagállam állása ${num(P, 2)}`, `a törvényhozás és a kormányzó nem mozdul ebbe az irányba (${govText(us, gov())})`], s = d === VOTE || (d === HEALTH && gap < -0.08) ? ladderStep(w, st, d, gap, r.f()) : null;
      propose(w, s ? { st, k: 'init', t: `${s.L.hu}: ${ruleLabelOf(st, s.L.key, s.v).v}`, day, dom: d, to, rule: [s.L.key, s.v], by: 'választók', need: 0, why, ...(useCon ? { con: 1 as const } : {}) } : { st, k: 'init', t: `${DOMAIN_HU[d].hu}: ${toward(d, gap)}`, day, dom: d, to, by: 'választók', need: 0, why, ...(useCon ? { con: 1 as const } : {}) });
    }
    for (const q of REFORMS) {
      const z = r.f(); if (z >= REF_INIT || !q.init || (q.con && !con)) continue; const cur = nowOf(w, us, st, q.key); if (!q.from(String(cur)) || waiting(us, st, q.key)) continue; const g = gov(), p = pressureOf(w, us, st, q, g);
      if (z < REF_INIT * p) propose(w, { st, k: 'init', t: q.hu, day, rule: [q.key, newValue(q, cur)], by: us.evo.mv.some((m) => m.k === q.q) ? 'mozgalom' : 'választók', need: 0, why: reformWhy(w, us, st, q, p, g), ...(q.con || useCon ? { con: 1 as const } : {}) });
    }
  }
}
/** Az összehívott alkotmányozó gyűlés javaslata: a legnagyobb nyomású, még nem elfogadott reform, amelyről a következő általános választáson döntenek. */
function convened(w: World, st: number): void {
  const us = usOf(w), g = stateGov(us, st); let best: Reform | null = null, bp = 0;
  for (const q of REFORMS) { const cur = nowOf(w, us, st, q.key); if (!q.from(String(cur)) || waiting(us, st, q.key) || q.law >= 0.3) continue; const p = pressureOf(w, us, st, q, g); if (p > bp) { bp = p; best = q; } }
  if (best) ballot(w, { st, k: 'ref', t: `az alkotmányozó gyűlés javaslata – ${best.hu}`, con: 1, day: electionDay(yearOf(w.day) + 2), rule: [best.key, newValue(best, nowOf(w, us, st, best.key))], by: 'gyűlés', need: 0, why: ['a választók összehívták az alkotmányozó gyűlést (1 javaslat)', ...reformWhy(w, us, st, best, bp, g).slice(0, 2)] });
}

// ================================================================ kezdőállapot
/**
 * A múltbeli irányítás aránya 0…1 a `top[0]` oldalán: a kormányzók dokumentált pártja (a kezdőnap előtti húsz év, tízéves felezéssel) és a törvényhozás dokumentált irányítása a korábbi mérési napokon és a kezdőnapon.
 * Csak a kezdőnapig dokumentált tényeket használ. Becslés a szakpolitika kezdőállásához.
 */
function history(us: UsState): number[] {
  const [A, B] = us.env.top, side = (c: string): number => { const p = partyByCode(us, c); return p === A ? 1 : p === B ? 0 : 0.5; }, S = new Float64Array(NST), W = new Float64Array(NST), P = D.stateParties(), from = us.d0 - 7305, half = 3652;
  const wt = (d: number): number => half / (half + (us.d0 - d)); // a régebbi évek súlya csökken (tíz év múlva a fele)
  D.governorTerms().forEach((t, i) => { const a = Math.max(from, t.start), b = Math.min(us.d0, t.end > 0 ? t.end : us.d0); for (let d = a; d < b; d += 365) { const k = wt(d); S[t.st] += k * side(P[D.governorPartyOn(i, d)] ?? '?'); W[t.st] += k; } });
  for (const h of D.histStarts()) if (h.day <= us.d0) for (const c of D.histLegComposition(h.day)) { const k = 4 * wt(h.day), v = c.control === 'D' || c.control === 'R' ? side(c.control) : 0.5; S[c.st] += k * v; W[c.st] += k; }
  us.st.forEach((u, st) => { for (const c of u.leg) { const k = 4, v = c.ctl.length === 1 ? (c.ctl[0] === A ? 1 : c.ctl[0] === B ? 0 : 0.5) : 0.5; S[st] += k * v; W[st] += k; } });
  return Array.from(S, (s, i) => (W[i] > 0 ? s / W[i] : 0.5));
}
/** Dokumentált mutatókból képzett, szórásegységben mért index területenként (pozitív: a 0 pólus felé: magasabb adó, bővebb ellátás, könnyebb szavazás); `NaN`, ahol a kezdőnapra nincs ilyen mutató. */
function indicators(w: World, us: UsState): Float64Array[] {
  const out = Array.from({ length: ND }, () => new Float64Array(NST).fill(NaN)), Z = (f: (st: number) => number): Float64Array => { const v = Float64Array.from({ length: NST }, (_, i) => (i < TERR0 ? f(i) : NaN)); let s = 0, q = 0, n = 0; for (const x of v) if (Number.isFinite(x)) { s += x; q += x * x; n++; } const m = s / n, sd = Math.sqrt(q / n - m * m) || 1; return v.map((x) => clamp((x - m) / sd, -2, 2)); };
  const mix = (d: number, ...p: [Float64Array, number][]): void => { for (let i = 0; i < TERR0; i++) { let s = 0, t = 0; for (const [z, k] of p) if (Number.isFinite(z[i])) { s += k * z[i]; t += k; } if (t > 0) out[d][i] = s / t; } }, B = base(us), fin = us.d0 >= dayOf(D.finYear() + 1, 12, 31), fs = D.stFinState, pov = D.stNow('spovn'), pop = D.stSeries('pop'), ys = D.seriesYears();
  const pop24 = (i: number): number => pop[i * ys.n + (D.finYear() - ys.y0)], T = (i: number): number => (B.bud[i].doc || !fin ? B.bud[i].tax.reduce((s, v) => s + v, 0) : NaN);
  mix(0, [Z(T), 0.5], [Z((i) => stNum(w, i, 'tax.inc.top')), 0.5]);
  if (fin) { mix(1, [Z((i) => (fs('wel')[i] > 0 ? fs('wel')[i] / pov[i] : NaN)), 1]); mix(3, [Z((i) => (D.stFinLocal('edu')[i] + Math.max(0, fs('edu')[i])) / pop24(i) / B.inc[i]), 1]); }
  mix(HEALTH, [Z((i) => stNum(w, i, 'medicaid')), 0.6], ...(us.d0 >= D.AS_OF_DAY - 400 ? [[Z((i) => -D.stNow('unins')[i]), 0.4] as [Float64Array, number]] : []));
  mix(VOTE, [Z((i) => { let s = 0; for (const L of LADDERS) if (L.dom === VOTE) s -= rung(w, i, L) / (L.v.length - 1); return s; }), 1]); return out;
}
/** A kezdőnapi szakpolitikai állás becslésének alapja: `ind` dokumentált tagállami mutatók, `hist` a pártok dokumentált múltbeli irányítása, `none` egyik sem (a választók becsült álláspontja). A 0–1 skálára vetítés mindig modellbecslés. */
export function polBasis(us: UsState, st: number, dom: number): 'ind' | 'hist' | 'none' { const k = IND_DOMS.indexOf(dom); return st >= TERR0 ? 'none' : k >= 0 && dec1(ext(us).ib[st] ?? 'A')[0] & (1 << k) ? 'ind' : 'hist'; }
/** Azok a területek, amelyekre az adatcsomagban lehet tagállami mutató (`indicators`): adó, jóléti ellátások, egészségügy, oktatás, választójog. */
const IND_DOMS: readonly number[] = [0, 1, 2, 3, VOTE];
const indMask = (I: readonly Float64Array[]): string => enc1(Array.from({ length: NST }, (_, st) => IND_DOMS.reduce((m, d, k) => m | (Number.isFinite(I[d][st]) ? 1 << k : 0), 0)));
/** A tagállami legfelsőbb bíróság összetételének (`ct`) eredete: a kezdőnapon dokumentált, ahol az adatcsomag közli a bírák megoszlását, másutt a pártok múltbeli irányításából becsült; az első évi lépés után szimulált. */
export function courtBasis(us: UsState, st: number): Basis { return us.at.y > us.d0 ? 'sim' : us.d0 >= D.AS_OF_DAY && D.stateCourts().some((c) => c.st === st && c.balance && c.balance.d + c.balance.r + c.balance.ind > 0) ? 'doc' : 'est'; }
/** A tagállami költségvetés mezőinek eredete: a kezdőnapon a bevétel, a kiadás és a megoszlásuk a dokumentált táblából származik, ahol az egység szerepel benne (másutt becslés); a tartalékra nincs adat (egységes modellfeltevés). A saját pénzügyi év első szimulált költségvetése után minden mező szimulált. */
export function budBasis(us: UsState, st: number, f: 'rev' | 'exp' | 'tax' | 'sh' | 'res'): Basis { const y = ymd(us.d0), fm = stNum(wrap(us), st, 'fy.start'), fy = fm > 1 && y.m >= fm ? y.y + 1 : y.y; return us.st[st].bud.fy > fy ? 'sim' : f === 'res' ? 'asm' : base(us).bud[st].doc ? 'doc' : 'est'; }

/** A népszavazási kérdés érzékenysége a választói modellben (voters.ts: Q_K), a várható támogatottság gyors becsléséhez. */
const QK = 10;
/** A választók eszménypontja a megadott egységekben (a többi a `old` értéke), a választói modellből (voters.ts: stateIdeal). */
function ideals(w: World, old?: readonly number[], only = -1): number[] {
  const us = usOf(w), out: number[] = old ? [...old] : [];
  for (let st = 0; st < NST; st++) { if (old && st % 2 !== only) continue; const h = stateIdeal(us, st); for (let a = 0; a < 4; a++) out[4 * st + a] = r4(clamp01(h[a])); }
  return out;
}

on('init', 'states', (w) => {
  const us = usOf(w), B = base(us), h = ideals(w); (us.x ??= {}).states = { h, f: new Array<number>(9).fill(0), e: new Array<number>(NST).fill(0), b: us.st.flatMap((u) => u.pol.slice(0, 4)), pr: [], vl: {}, cq: {}, n: 0, tp: us.env.top[0], va: new Array<number>(NST).fill(0), ib: '' };
  const H = history(us), I = indicators(w, us), [a, b] = us.env.top, y = ymd(us.d0), courts = us.d0 >= D.AS_OF_DAY ? D.stateCourts() : [];
  us.st.forEach((u, st) => {
    const pa = statePos(us, st, a), pb = statePos(us, st, b);
    u.pol = r4s(DOMAIN_AXES.map((_, d) => {
      const x = proj(pa, d), z = proj(pb, d), pub = publicPos(us, st, d); if (st >= TERR0) return pub; const est = 0.65 * (H[st] * x + (1 - H[st]) * z) + 0.35 * pub, v = I[d][st];
      return clamp01(Number.isFinite(v) ? 0.45 * est + 0.55 * ((x + z) / 2 + (0.75 * v * (x - z)) / 2) : est);
    }));
    u.mood = r4s(DOMAIN_AXES.map((_, d) => { const pub = publicPos(us, st, d); return clamp01(pub + THERMO * (pub - u.pol[d])); }));
    const q = B.bud[st], fm = stNum(w, st, 'fy.start'); u.bud = { fy: fm > 1 && y.m >= fm ? y.y + 1 : y.y, rev: r4(q.rev), exp: r4(q.exp), res: RES_AIM, tax: r4s(q.tax), sh: r4s(q.sh) };
    u.eco = { g: r4((MIG_G * B.mig[st]) / 1000), u: r4(B.u[st]), inc: r4(B.inc[st]), mig: r4(B.mig[st]) }; u.ap = 50; u.bm = []; u.am = 0;
    let d = 0, n = 0; for (const c of courts) if (c.st === st && c.balance) { d += c.balance.d + 0.5 * c.balance.ind; n += c.balance.d + c.balance.r + c.balance.ind; }
    u.ct = r4(n ? (partyByCode(us, 'D') === a ? d / n : 1 - d / n) : 0.15 + 0.7 * H[st]);
  });
  us.x.states!.ib = indMask(I); us.x.states!.b = us.st.flatMap((u) => u.pol.slice(0, 4)); us.el.bh = [];
});
on('load', 'states', (w) => { const us = usOf(w); if (!us.x?.states) (us.x ??= {}).states = { h: ideals(w), f: new Array<number>(9).fill(0), e: new Array<number>(NST).fill(0), b: us.st.flatMap((u) => u.pol.slice(0, 4)), pr: [], vl: {}, cq: {}, n: 0, tp: us.env.top[0], va: [], ib: '' }; const x = ext(us); if (!(x.va?.length === NST)) x.va = new Array<number>(NST).fill(0); if (!x.ib) x.ib = indMask(indicators(w, us)); });

// ================================================================ események
on('month', 'states', (w) => {
  const us = usOf(w), x = ext(us), r = usRng(w, 'us:states'), m = ymd(w.day).m; enactDue(w);
  if (x.tp !== us.env.top[0]) { if (x.tp === us.env.top[1]) for (const u of us.st) u.ct = r4(1 - u.ct); x.tp = us.env.top[0]; } // a két tömb cseréjekor a viszonyítási párt is cserélődik
  economy(w, us, r);
  for (let st = 0; st < NST; st++) { const due = (st + m) % EVERY === 0; const pos = due ? policy(w, us, st, r) : undefined; settleLate(us, st, r); if (stNum(w, st, 'fy.start') === m) budget(w, us, st, r); if (due) approvalStep(w, us, st, r, pos); }
  if (m === 3) spring(w, us, r); else if (m === 7) summer(w, us, r);
});
on('year', 'states', (w) => { const us = usOf(w), r = usRng(w, 'us:states'); ext(us).h = ideals(w, ext(us).h, yearOf(w.day) % 2); // évente az egységek fele frissül: az eszménypont lassan változik
  for (let st = 0; st < NST; st++) courtYear(w, us, st, r); dcReview(w, us); });
/** Új kormányzó: a hivatal megítélése a semleges szint közeléből indul (kezdeti bizalom; modellfeltevés). Az új törvényhozás összetételét a havi lépés közvetlenül olvassa. */
on('seated', 'states', (w, key) => {
  const us = usOf(w); if (key.startsWith('G:')) { const st = stOf(key.slice(2)), h = holder(us, key); if (us.x?.states && h?.h && h.since === w.day && w.day > us.d0) us.st[st].ap = r4(50 + AP.mel + 0.15 * (us.st[st].ap - 50)); return; }
  // megüresedett vagy új betöltőt kapott tisztség: az előző tisztségviselő elleni visszahívás tárgytalan
  const k = key.slice(0, 3); if (k !== 'LG:' && k !== 'AG:' && k !== 'SS:') return; const st = stOf(key.slice(3)), u = us.st[st]; if (!u?.bm.length) return;
  u.bm = u.bm.filter((b) => { if (b.of !== key) return true; unschedule(w, 'ballot', `${u.id}:${b.id}`); return false; });
});
/** Szövetségi törvény: a hatáskör súlyával közelíti a távol álló tagállamokat az előíráshoz. */
on('law', 'states', (w, id) => {
  const us = usOf(w), m = measure(us, id); if (!m || (m.k !== 'law' && m.k !== 'recon') || m.res !== 'law' || m.dom === undefined || m.to === undefined) return;
  const d = m.dom, k = FED_PULL * us.fed.pw[d] * clamp01(m.wt); let n = 0, s = 0; for (let st = 0; st < NST; st++) { const far = m.to - us.st[st].pol[d]; if (Math.abs(far) > FED_FAR) { s += Math.abs(move(us, st, d, us.st[st].pol[d] + k * (far - Math.sign(far) * FED_FAR))); n++; } }
  if (n && s / n > 5e-4) usLog(w, { k: 'fedst', lv: 'S', t: `Szövetségi törvény köti a tagállamokat (${DOMAIN_HU[d].hu}): ${n} egység szabályozása közeledik az előíráshoz`, wt: 0.35, why: [`a szövetségi hatáskör súlya a területen ${num(us.fed.pw[d], 2)}`, `a törvény jelentősége ${num(m.wt, 2)}, iránya ${num(m.to, 2)} a 0–1 skálán`], fx: [`az érintett egységek átlagos elmozdulása ${num(s / n, 3)}`] });
});
/** A Legfelsőbb Bíróság döntése egy tagállam politikájáról (a `fs:` kezdetű ügyeket a federalism.ts hajtja végre). */
on('ruling', 'states', (w, id) => {
  const R = rulingOf(usOf(w), id); if (!R || R.out !== 1 || R.dom === undefined || R.p1 === undefined || R.st < 0 || !R.c.ref?.startsWith('st:')) return;
  applyPolicy(w, R.st, R.dom, R.p1, 'court', [`a szövetségi Legfelsőbb Bíróság helyt adott a tagállam szabályozása elleni kérelemnek (a korábbi állás ${num(R.p0 ?? usOf(w).st[R.st].pol[R.dom], 2)})`, ...R.c.why.slice(0, 2)]);
});

// ================================================================ ellenőrzők
/** A kialakult vándorlási vonzerő ellenőrzési határa (ezrelék/év; a kezdőnapi többlet dokumentált szórásának többszöröse, a vándorlási ráta 25-ös technikai határával egyező). */
const VA_MAX = 25;
checker('states:range', (_w, us, bad) => {
  if (!us.x?.states) return; const va = us.x.states.va; if (va?.length !== NST || va.some((v) => !(Math.abs(v) <= VA_MAX))) bad('a tagállami vándorlási vonzerők oszlopa hibás'); if (us.x.states.ib?.length !== NST) bad('a kezdőállás alapját jelölő oszlop hibás hosszúságú');
  us.st.forEach((u) => {
    if (u.pol.length !== ND || u.mood.length !== ND || [...u.pol, ...u.mood].some((v) => !(v >= 0 && v <= 1))) bad(`${u.id}: a szakpolitika vagy a közhangulat a 0…1 tartományon kívül`);
    if (!(u.ap >= 0 && u.ap <= 100) || !(u.ct >= 0 && u.ct <= 1)) bad(`${u.id}: hibás megítélés vagy bírósági arány`);
    const b = u.bud; if (!(b.rev > 0) || !(b.exp > 0) || b.tax.length !== 4 || b.tax.some((t) => !(t >= 0)) || b.sh.length !== 3 || Math.abs(b.sh[0] + b.sh[1] + b.sh[2] - 1) > 0.002 || !(b.res >= -0.15 && b.res <= 0.5)) bad(`${u.id}: hibás költségvetés`);
    if (!(u.eco.inc > 0) || Math.abs(u.eco.g) > 0.15 || Math.abs(u.eco.mig) > 26) bad(`${u.id}: hibás gazdasági mutató`);
  });
});
checker('states:ballots', (w, us, bad) => {
  const x = us.x?.states; if (!x) return; const due = new Set(us.el.cal.filter((c) => c[1] === 'ballot' && /^[A-Z]{2}:/.test(c[2])).map((c) => c[0] + '|' + c[2])); let n = 0;
  us.st.forEach((u, st) => {
    if (u.bm.length > CAPS.bm) bad(`${u.id}: ${u.bm.length} kiírt népszavazás`);
    for (const b of u.bm) { n++; if (b.st !== st) bad(`${u.id}: másik tagállam népszavazása (${b.id})`); if (!due.has(`${b.day}|${u.id}:${b.id}`)) bad(`${u.id}: népszavazás naptári tétel nélkül (${b.id})`); if (!(b.need >= 0.5 && b.need < 1) || !(b.sup >= 0 && b.sup <= 1)) bad(`${u.id}: hibás arány (${b.id})`); if (b.k === 'recall' && !isFict(holder(us, b.of!)?.h)) bad(`${u.id}: visszahívás nem kitalált tisztségviselő ellen`); }
  });
  if (due.size !== n) bad('tagállami népszavazás naptári tétele kiírás nélkül');
  if (us.el.bh.length > CAPS.bh) bad(`${us.el.bh.length} lezárt népszavazás`);
  const seen = new Set<string>(); for (const p of x.pr) { const k = p.st + ':' + p.k; if (seen.has(k)) bad('kettős függő szabályváltozás: ' + k); seen.add(k); if (p.d < us.at.m) bad('elmulasztott szabályváltozás: ' + k); if (!ruleOk(p.st, p.k, p.v)) bad('érvénytelen függő szabályváltozás: ' + k); }
});
