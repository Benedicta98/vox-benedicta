/**
 * Pártok és belső áramlataik. A két nagy párt nem egységes: mindegyikben több áramlat verseng (saját iránnyal, vezető alakkal, területi súlyokkal); a párt programja az áramlatok
 * befolyással súlyozott átlaga. A tagállami pártszervezet áramlat-összetétele eltér az országostól, így a tagállami párt iránya is. Áramlat megerősödhet, elsorvadhat, kiválhat és
 * pártot alapíthat; új párt akkor marad meg, ha a választási szabályok mellett helyeket tud szerezni (a kétpártrendszer a szabályok következménye, nem beégetett adottság).
 *
 * Írt mezők: `us.par` (minden mező), `us.st[].org`; saját állapot: `us.x.parties`.
 * Események: `init` (a két dokumentált párt és a területi pártok az adatcsomagból; az áramlatok általános modellnevekkel, kezdősúlyuk összesített modellbecslés), `month`, `year`,
 * `elected`, `cycle` (lendület és hitel a választási eredményekből), `seated`.
 * Valós személy soha nem tagja áramlatnak, és nem lehet vezető alakja; a valós csoportosulások nevét a modell nem használja.
 *
 * A mechanizmusok (mind modellfeltevés, a számok a lenti `M` táblában):
 *  - az áramlat súlya az előválasztási szavazók között (`wb`) a saját választói fülkéjéhez igazodik (`feedMix`), ezért egy áramlat csak akkor sorvad el, ha a fülkéje tartósan kiürül;
 *  - a tisztségviselők közötti súly (`wo`) a kitalált tisztségviselők megszámlálása, a valós tagok helyén a rögzített kezdőbecsléssel (valós tag áramlata nem ismert és nem tárolt);
 *  - a siker és a kudarc csak a lecsengő lendületen (`mom`) és hitelvesztésen (`dis`) át hat;
 *  - a kiválás éves kockázata az előválasztói súly és a befolyás tartós eltéréséből, az elvesztett jelölési küzdelmekből, a programtávolságból és a választási szabályokból számol.
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, PCH, UNKNOWN, type OfficeKey, type Pid, type UsChamber, type UsCurrent, type UsParty, type UsPerson, type UsRace, type UsState } from './types.ts';
import type { Rng } from '../core/rng.ts';
import { dexp, dlog, dpow } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { clamp, clamp01, keys, r4, r4s, rngFor, usOf, usRng, yearAt, yearOf } from './util.ts';
import { countCh, decQ, freeCh } from './cols.ts';
import { note, on } from './hooks.ts';
import { checker } from './check.ts';
import { count, isReal, num, pct, usLog } from './log.ts';
import { OF, RUNG, kindOf } from './office.ts';
import * as D from './data.ts';
import { raceRules, stNum } from './rules.ts';
import * as SEATS from './seats.ts';
import { currentStamp, ownPos, person, persons, setCurrent, setParty, traits } from './people.ts';

/** A modul saját állapota. A belső kulcsok: párt azonosítója, azon belül az áramlat jele. */
interface PartyExt {
  /** az alapított pártok számlálója (`USA-u<n>`) */
  n: number;
  /** a tisztségviselők közötti súly rögzített kezdőbecslése (a valós tagok helyén ez számít) */
  w0: Record<PartyId, Record<string, number>>;
  /** hány hónapja áll az áramlat befolyása a küszöb alatt; hány éve haladja meg az előválasztói súlya a befolyását */
  lo: Record<string, number>; mm: Record<string, number>;
  /** a lefedetlen választók aránya és átlagos iránya [arány, négy tengely] (simítva) */
  fr: Record<PartyId, number[]>;
  /** 1: a párt már megkapta a választói modell kezdőnapi visszajelzését */
  fed: Record<PartyId, 1>;
  /** a két nagy párt szavazóinak átlagos iránya, az aktivisták többlete ehhez képest, és a másik nagy párttól való kezdőnapi (új nagy pártnál az első visszajelzéskori) távolság [4 + 4 + 1 szám] */
  vm?: Record<PartyId, number[]>;
  /** megszűnt áramlat utódja (`párt/áramlat` → áramlat) */
  mg: Record<string, string>;
}
declare module './types.ts' { interface UsExt { parties?: PartyExt } }

/** Hangolható állandók – mind modellfeltevés; a zárójelben az a mérce, amelyhez igazítva vannak. */
const M = {
  /** a programtávolság átváltása a képviselőházi pártmediánok DW-NOMINATE-távolságának skálájára (a kezdőnapi modellpárok 0,346-os távolsága ≙ a 119. Kongresszus dokumentált 0,925-je) */
  polK: 2.67,
  /** `wb` és a tagállami összetételek időállandója hónapban (≈ két elnökválasztási ciklus) */
  tauMix: 96,
  /** a befolyás összetevői: előválasztási szavazók, tisztségviselők, vezető tisztségek; a lendület hatása */
  wB: 0.5, wO: 0.35, wL: 0.15, wMom: 0.35,
  /** felezési idők hónapban: lendület (legfeljebb két képviselőházi ciklus), hitelvesztés, elvesztett jelölési küzdelmek */
  hMom: 36, hDis: 48, hLost: 96,
  /** a program havi közeledése az áramlatok súlyozott átlagához és a havi felső határ tengelyenként */
  plat: 0.1, platMax: 0.01,
  /** az áramlat iránya havonta ennyivel közelít a fülkéjéhez */
  toNiche: 0.01,
  /**
   * a fülkék nemzedéki elmozdulása: a párt közös és az áramlat saját elmozdulásának szórása 25 év alatt tengelyenként. A mozgásnak nincs kitüntetett (kezdőnapi) nyugalmi pontja: a pályát a választók, a másik
   * párt ellenhatása és a versengő áramlatok tartják keretben (mérce: a pártmediánok távolsága 1947 óta 0,50 és 0,93 között mozgott)
   */
  sdParty: 0.1, sdOwn: 0.06,
  /**
   * a két nagy párt egymástól való távolságára ható két állandó húzás havi mértéke. `base`: a távolság afelé tart, amennyire a két párt mai szavazóinak átlagos iránya (a választói modell visszajelzése) és az aktivisták többlete szétválasztja
   * őket; `mid`: a középen elvesző választók a távolság négyzetével húzzák össze a két programot, mert a programtól távolodó választó vesztesége a térbeli modellben a távolsággal nő. Az aktivisták többlete az a kezdőnapi érték, amely
   * mellett a két húzás kiegyenlíti egymást (új nagy pártnál az első visszajelzéskor); utána a szavazók átlaga a népességgel, a pártkötődéssel és a programok különbségével együtt mozog, így nincs rögzített célérték és nincs küszöb. A két
   * párt közös elmozdulására egyik sem hat: a közösen vallott irány szabadon vándorol. Modellfeltevés; mérce: a pártmediánok távolsága 1947 óta 0,50 és 0,93 között mozgott, évtizedes hullámokban. Mért érték (24 mag, 100-100 év, 2057 után): 0,48–1,08, az évek 92%-a a dokumentált sávban
   */
  base: 0.0015, mid: 0.0015,
  /** az azonos fülkében versengő áramlatok elkülönülése: távolság és havi lépés */
  crowd: 0.07, repel: 0.0006,
  /** a lefedetlen választók felé tolódás havi üteme */
  adapt: 0.012,
  /**
   * a tartós vereség tanulsága (`lesson`): az átlagos választó felé tett havi lépés a távolság arányában, egy cikluson át ellenzékben (`learn`, az idő négyzetével nő), a hatalomban eltöltött második ciklustól a távolodás (`spoil`) és a
   * legradikálisabb áramlat havi lendülete (`spoilMom`), valamint a figyelembe vett ciklusok felső határa. Mérce: 1856 és 2024 között az elnökválasztások 45%-án váltott pártot a tisztség, a leghosszabb sorozat hat győzelem (1860–1880);
   * közismert (nincs az adatcsomagban): a pártok három egymás utáni vereség után (1980–88, illetve 1932–48) közelítettek középre. Mért érték (24 mag, 100-100 év): 39% váltás, a futások leghosszabb sorozata 4–7 ciklus (a tanulás nélkül 14 futásból hétben legalább kilenc)
   */
  learn: 0.0002, spoil: 0.0004, spoilMom: 0.004, lessonMax: 5,
  /** áramlat megszűnése: befolyás és hónapok */
  dieW: 0.03, dieM: 72,
  /** új áramlat: a lefedetlen választók aránya (a kezdőnapi arányon felüli többlet; mérce: a kapcsolt százéves próbákban a többlet többnyire 10% alatt marad, csak ritka tetőpontjai haladják meg), a legkisebb távolság a meglévőktől, a havi kockázat */
  bornW: 0.12, bornD: 0.08, bornH: 0.02,
  /**
   * a túlsúlyos áramlat kettéválása: ekkora előválasztási súly fölött, `domW` és `domW + domK` között növekvő havi kockázattal, ha van az áramlat irányától legalább `bornD` távolságra álló, ismert és becsvágyó tagja; `domS` az új áramlat
   * induló része a túlsúlyos áramlatból. Modellfeltevés, dokumentált mérce nincs (tervezési sáv: 2–4 érdemi áramlat pártonként)
   */
  domW: 0.45, domK: 0.25, domH: 0.03, domS: 0.35,
  /**
   * kiválás: súlytöbblet, jelölési vereségek, programtávolság, saját súly, éves alapkockázat, a követő helyek aránya. Mérce: egyszerű többségi szabályok mellett a két nagy pártból 1860 és 2024 között
   * nagyjából hét országos elnökjelöltet állító kiválás történt (1860, 1872, 1896, 1912, 1924, 1948, 1968), azaz évi kb. 4% a két pártban együtt; a feltételek a nagyjából nyolc élő áramlat közül
   * évente átlagosan kevesebb mint egynél állnak fenn egyszerre (a halványuló vereségszám az áramlatok felénél marad 0,5 alatt), egy ilyen áramlat évi kockázata ezért 5–10%. Az intézményi
   * modulokkal együtt a feltételek gyakrabban teljesülnek (0,46-os alapkockázatnál 8 mag, 100-100 év: 7,9 kiválás száz évre), ezért az alapkockázat ennek arányában kisebb.
   */
  exGap: 0.02, exLost: 0.5, exDist: 0.06, exWb: 0.1, exH: 0.27, exPow: 0.7, follow: 0.55,
  /**
   * a kiválás kockázatának alakja: a küszöbön mért rész (`exBase`), az a súly- és távolságtöbblet, amellyel a tényező 1-gyel nő (`exGapW`, `exDistW`), a teljes hatáshoz tartozó vereségszám és az éves felső határ
   * (mérce: ugyanaz az évi kb. 4%-os történelmi kiválási arány)
   */
  exBase: 0.6, exGapW: 0.1, exDistW: 0.25, exLostN: 4, exMax: 0.4,
  /** az új párt induló szavazataránya a kiváló áramlat szavazatához képest (új párt a választóit csak részben viszi magával), és a régi párt hitelvesztése a kiváló rész arányában */
  newV: 0.3, splitDis: 0.1,
  /** a tagállami szervezet erejének éves közeledése a célértékhez: gyarapodás, sorvadás */
  orgUp: 0.25, orgDown: 0.08,
  /** megengedőbb választási rendben a kis pártok szervezete a szavazataikhoz képest is erősebb: a célérték többlete a rend egységnyi (beépült) változásánál */
  orgOpen: 0.08,
  /** az országos jelenlét küszöbe: ennyi szavazat, illetve bármely szövetségi hely esetén kerül a párt a motor pártjai közé */
  engV: 0.05,
} as const;
/** A négy iránytengely súlya a távolságokban: gazdaság, társadalom, rend, nemzet (modellfeltevés: az első kettő hordozza a kongresszusi szavazások fő választóvonalát). */
const AX = [1, 1, 0.6, 0.8] as const, AXS = 3.4;
const half = (months: number): number => dexp(-0.6931471805599453 / months);
const F_MOM = half(M.hMom), F_DIS = half(M.hDis), F_LOST = half(M.hLost), R_MIX = 1 - dexp(-1 / M.tauMix);
const SQ_NB = 1 / Math.sqrt(300);

/** A modul folyamatos sorsolásainak forrása. */
const stream = (w: World): Rng => usRng(w, 'us:parties');
const ext = (us: UsState): PartyExt => { const x = us.x?.parties; if (!x) throw new Error('a pártmodell állapota hiányzik (init vagy load nem futott)'); return x; };

// ---------------------------------------------------------------- olvasás

/** A párt (ismeretlen azonosítóra hibát dob); az élő pártok; a két országos tömb vezető pártja. */
export function party(us: UsState, id: PartyId): UsParty { for (const p of us.par) if (p.id === id) return p; throw new Error('ismeretlen párt: ' + id); }
export function live(us: UsState): UsParty[] { return us.par.filter((p) => p.end === undefined); }
/** Ha a tömb vezető pártja megszűnt, és a voters.ts még nem cserélte le, a legnagyobb szavazatarányú többi élő párt áll a helyén. */
export function majors(us: UsState): [UsParty, UsParty] {
  const a = party(us, us.env.top[0]), b = party(us, us.env.top[1]); if (a.end === undefined && b.end === undefined) return [a, b];
  const rest = live(us).filter((p) => p !== a && p !== b).sort((x, y) => y.v - x.v || y.org - x.org || (x.id < y.id ? -1 : 1)), sub = (p: UsParty): UsParty => (p.end === undefined ? p : rest.shift() ?? p);
  return [sub(a), sub(b)];
}
/** A párt neve, rövidítése, színe a megjelenítéshez (megszűnt pártra is). A '' azonosítóra: „független”; az UNKNOWN azonosítóra: „nincs dokumentált adat”. */
export function label(us: UsState, id: PartyId | ''): { n: string; s: string; col: string } {
  if (id === '') return { n: 'független', s: 'F', col: '#8a8f98' };
  if (id === '~') return { n: 'pártonkívüli tisztség', s: 'PK', col: '#a3a7ae' };
  const p = us.par.find((x) => x.id === id); if (p) return { n: p.n, s: p.s, col: p.col };
  return id === UNKNOWN ? { n: 'nincs dokumentált adat', s: '?', col: '#b9bcc2' } : { n: 'megszűnt párt', s: '–', col: '#b9bcc2' };
}
/** Az élő áramlatok; egy áramlat az `id`-je szerint. */
export function currents(p: UsParty): UsCurrent[] { return p.cur.filter((c) => c.end === undefined); }
export function current(us: UsState, id: PartyId, cu: string): UsCurrent | undefined { return us.par.find((p) => p.id === id)?.cur.find((c) => c.id === cu); }
/** Egy (esetleg megszűnt) áramlat élő utódja: a beolvadások láncán végighaladva; `undefined`, ha nincs ilyen. */
export function currentNow(us: UsState, id: PartyId, cu: string): UsCurrent | undefined {
  const mg = us.x?.parties?.mg; let k: string | undefined = cu;
  for (let i = 0; i < 20 && k !== undefined; i++) { const c = current(us, id, k); if (c && c.end === undefined) return c; k = mg?.[id + '/' + k]; }
  return undefined;
}

const norm = (a: readonly number[]): number[] => { const n = a.length, o: number[] = new Array(n); let s = 0; for (let i = 0; i < n; i++) s += a[i]; for (let i = 0; i < n; i++) o[i] = s > 0 ? a[i] / s : 0; return o; };
/** A tagállami pártszervezet áramlat-összetétele (a párt `cur` tömbjének sorrendjében, összege 1), iránya és stílusa (az áramlatok ezzel súlyozott átlaga), ereje 0…1. */
export function stateMix(us: UsState, st: number, id: PartyId): number[] {
  const p = party(us, id), c = us.st[st]?.org[id]?.c, L = p.cur, a: number[] = new Array(L.length); let some = false;
  for (let i = 0; i < L.length; i++) { const v = L[i].end === undefined ? Math.max(0, c?.[i] ?? 0) : 0; a[i] = v; if (v > 0) some = true; }
  if (!some) for (let i = 0; i < L.length; i++) a[i] = L[i].end === undefined ? L[i].wb : 0;
  return norm(a);
}
const avg = (p: UsParty, mix: readonly number[], f: 'pos' | 'sty'): number[] => { const o = [0, 0, 0, 0]; let s = 0; p.cur.forEach((c, i) => { const m = mix[i]; if (m > 0) { s += m; for (let a = 0; a < 4; a++) o[a] += m * c[f][a]; } }); return s > 0 ? o.map((x) => x / s) : [...p[f]]; };
export function statePos(us: UsState, st: number, id: PartyId): number[] { return stateAvg(party(us, id), us.st[st]?.org[id]?.c, 'pos'); }
export function stateSty(us: UsState, st: number, id: PartyId): number[] { return stateAvg(party(us, id), us.st[st]?.org[id]?.c, 'sty'); }
/** `avg(p, stateMix(…), f)` egy menetben, köztes tömbök nélkül (havonta több száz kérdés): ugyanazok a műveletek ugyanabban a sorrendben. `c`: az áramlatok aránya a tagállami szervezetben. */
function stateAvg(p: UsParty, c: readonly number[] | undefined, f: 'pos' | 'sty'): number[] {
  const L = p.cur, n = L.length; let some = false, t = 0; for (let i = 0; i < n; i++) { const v = L[i].end === undefined ? Math.max(0, c?.[i] ?? 0) : 0; if (v > 0) some = true; t += v; }
  if (!some) { t = 0; for (let i = 0; i < n; i++) t += L[i].end === undefined ? L[i].wb : 0; }
  let s = 0, o0 = 0, o1 = 0, o2 = 0, o3 = 0; for (let i = 0; i < n; i++) { const q = L[i], v = q.end !== undefined ? 0 : some ? Math.max(0, c?.[i] ?? 0) : q.wb, m = t > 0 ? v / t : 0; if (m > 0) { const x = q[f]; s += m; o0 += m * x[0]; o1 += m * x[1]; o2 += m * x[2]; o3 += m * x[3]; } }
  return s > 0 ? [o0 / s, o1 / s, o2 / s, o3 / s] : p[f].slice();
}
export function orgOf(us: UsState, st: number, id: PartyId): number { return us.st[st]?.org[id]?.s ?? 0; }
/** A jelöltállításhoz szükséges szervezettség a szavazólapra kerülés nehézsége (`access`, 0…1) szerint (modellfeltevés: a mai alapértéknél az országosan szervezett kis pártok épp elérik). */
export const viableAt = (access: number): number => 0.02 + 0.1 * clamp01(access);
/** A tagállamban jelöltet állítani képes pártok (szervezettség és a szavazólapra kerülés szabálya szerint), a legerősebbel kezdve. */
export function viable(w: World, st: number): PartyId[] {
  const us = usOf(w), thr = viableAt(stNum(w, st, 'access')), out: [PartyId, number, number][] = [];
  for (let i = 0; i < us.par.length; i++) { const p = us.par[i]; if (p.end === undefined && (p.only === undefined || p.only === st)) { const s = orgOf(us, st, p.id); if (s >= thr) out.push([p.id, s, i]); } }
  return out.sort((a, b) => b[1] - a[1] || a[2] - b[2]).map((x) => x[0]);
}
/** Két irányvektor távolsága (a négy tengely súlyozott euklideszi távolsága, 0…1; a tengelysúlyok: 1; 1; 0,6; 0,8). */
export function dist(a: readonly number[], b: readonly number[]): number { let s = 0; for (let i = 0; i < 4; i++) { const d = a[i] - b[i]; s += AX[i] * d * d; } return Math.sqrt(s / AXS); }
/** Az irány vetülete a fő bal–jobb tengelyre (a négy tengely ugyanezekkel súlyozott átlaga, 0…1). */
export const mainAxis = (a: readonly number[]): number => (AX[0] * a[0] + AX[1] * a[1] + AX[2] * a[2] + AX[3] * a[3]) / AXS;
/** A két nagy tömb programtávolsága a fő tengelyen, a képviselőházi pártmediánok DW-NOMINATE-távolságának skálájára átváltva (a kezdőnapon ≈ 0,925). */
export function polarisation(us: UsState): number { const [a, b] = majors(us); return M.polK * Math.abs(mainAxis(b.pos) - mainAxis(a.pos)); }

let CAUCUS: Map<string, string> | null = null;
/** A független és harmadik párti valós kongresszusi tagok dokumentált frakciója (pártkód) az adatcsomagból, személyazonosító szerint. */
function docCaucus(pid: Pid): string {
  if (!CAUCUS) { CAUCUS = new Map(); for (const c of [119, 120] as const) for (const s of [...D.fedHouse(c), ...D.fedSenate(c), ...D.fedDelegates(c)]) if (s.row >= 0 && s.caucus && s.caucus !== s.party) CAUCUS.set('r' + D.realKey(s.row), s.caucus); }
  return CAUCUS.get(pid) ?? '';
}
/** A szavazási csoport, amelyben a személy szavazatai összesítve megjelennek: a pártja, független tagnál a frakció, amelyhez csatlakozott, különben `oth`. */
export function groupOf(us: UsState, pid: Pid, party: PartyId | ''): string {
  const alive = (id: string | undefined): boolean => !!id && us.par.some((p) => p.id === id && p.end === undefined);
  if (alive(party)) return party;
  if (party !== '') return 'oth';
  const cau = isReal(pid) ? us.par.find((p) => p.code !== undefined && p.code === docCaucus(pid))?.id : person(us, pid)?.cau;
  return alive(cau) ? cau! : 'oth';
}
/** Ennél távolabbi frakcióhoz a tag nem csatlakozik (modellfeltevés: a két nagy párt kezdőnapi távolsága 0,35, a köztes irányok tehát csatlakoznak). */
const CAUCUS_MAX = 0.32;
/** A párt, amelynek frakciójához egy független vagy harmadik párti tag csatlakozik a megadott kamarában (a programtávolság alapján; '' = egyikhez sem). */
export function caucusWith(us: UsState, id: PartyId | '', pos?: readonly number[]): PartyId | '' {
  const [a, b] = majors(us); if (id === a.id || id === b.id) return id;
  const at = pos ?? us.par.find((p) => p.id === id && p.end === undefined)?.pos; if (!at) return '';
  const da = dist(at, a.pos), db = dist(at, b.pos); return Math.min(da, db) > CAUCUS_MAX ? '' : da <= db ? a.id : b.id;
}
/** Áramlat sorsolása egy új kitalált tisztségviselőnek vagy jelöltnek: a tagállami szervezet összetétele és (ha megadott) a körzet előválasztói szerint. Áramlat nélküli pártnál ''. */
export function drawCurrent(us: UsState, st: number, id: PartyId, u: number, mix?: readonly number[]): string {
  const p = party(us, id), s = stateMix(us, st, id), m = mix ? norm(p.cur.map((c, i) => (c.end === undefined ? Math.max(0, mix[i] ?? 0) : 0))) : s, own = m.some((x) => x > 0) ? m : s;
  let r = clamp(u, 0, 1), last = ''; for (let i = 0; i < p.cur.length; i++) { const x = 0.5 * s[i] + 0.5 * own[i]; if (x <= 0) continue; last = p.cur[i].id; if ((r -= x) < 0) return last; }
  return last;
}

// ---------------------------------------------------------------- kezdőállapot

/** A két nagy párt iránya és stílusa, ha a világ országsorában nincs politikai profil: a motor V-Party-alapú kezdőértékei (Demokrata, illetve Republikánus Párt, 2018. évi választás). */
const PROFILE: Record<string, [number[], number[]]> = { D: [[0.37, 0.27, 0.2835, 0.38], [0.82, 0.32, 0.3225, 0.72]], R: [[0.75, 0.6, 0.5958, 0.73], [0.73, 0.54, 0.555, 0.28]] };
/** A kisebb dokumentált pártok iránya és stílusa: a pártcsaládból vett modellfeltevés (dokumentált szakértői érték nincs az adatcsomagban); `v` a feltételezett országos arány a szervezet kezdőerejéhez. */
const MINOR: Record<string, { pos: number[]; sty: number[]; col: string; v: number }> = {
  L: { pos: [0.92, 0.28, 0.12, 0.35], sty: [0.85, 0.45, 0.5, 0.8], col: '#d9a400', v: 0.008 }, G: { pos: [0.15, 0.12, 0.2, 0.2], sty: [0.85, 0.45, 0.45, 0.8], col: '#3f9b4f', v: 0.005 },
  FWD: { pos: [0.52, 0.42, 0.42, 0.45], sty: [0.88, 0.3, 0.2, 0.8], col: '#7a5cc2', v: 0 }, DSA: { pos: [0.1, 0.15, 0.3, 0.25], sty: [0.8, 0.5, 0.55, 0.7], col: '#b5355a', v: 0 }, PRG: { pos: [0.2, 0.15, 0.25, 0.3], sty: [0.85, 0.4, 0.4, 0.8], col: '#c2611f', v: 0 },
  PNP: { pos: [0.6, 0.58, 0.55, 0.45], sty: [0.75, 0.35, 0.3, 0.65], col: '#2f5fb0', v: 0 }, PPD: { pos: [0.45, 0.45, 0.45, 0.52], sty: [0.8, 0.3, 0.25, 0.7], col: '#b5402f', v: 0 },
  PIP: { pos: [0.25, 0.35, 0.3, 0.7], sty: [0.8, 0.4, 0.4, 0.75], col: '#4d8f3a', v: 0 }, PD: { pos: [0.6, 0.85, 0.55, 0.55], sty: [0.7, 0.5, 0.45, 0.6], col: '#5a9fb8', v: 0 },
};
/**
 * A kezdő áramlatok. `n`: általános modellnév; `pos`, `sty`: eltérés a párt irányától és stílusától (modellfeltevés; a súlyozott átlagukat a program levonja, így az összegük pontosan a párt programja).
 * `band`: a hivatalban lévő kongresszusi tagok pályaértékének (Voteview, DW-NOMINATE [1., 2. dimenzió]; külső becslés) sávja, amelynek a pártbeli aránya a kezdősúly. A sáv csak összesített arányhoz
 * való: tagonkénti besorolás nem készül. Sávhatárok az 1. dimenzión: demokraták −0,45; −0,32; −0,23; republikánusok 0,40; 0,58; a libertárius sáv: 1. dimenzió ≥ 0,50 és 2. dimenzió ≤ −0,30.
 */
interface CurSpec { n: string; pos: number[]; sty: number[]; band: (a: number, b: number) => boolean }
const CUR0: Record<string, CurSpec[]> = {
  D: [
    { n: 'progresszív szárny', pos: [-0.16, -0.1, -0.06, -0.04], sty: [0, 0.1, 0.12, 0], band: (a) => a < -0.45 },
    { n: 'fősodorbeli liberális szárny', pos: [0, -0.02, 0, -0.01], sty: [0, 0, 0, 0], band: (a) => a < -0.32 },
    { n: 'mérsékelt szárny', pos: [0.1, 0.06, 0.05, 0.02], sty: [0.02, -0.08, -0.12, 0.03], band: (a) => a < -0.23 },
    { n: 'konzervatív demokrata szárny', pos: [0.16, 0.2, 0.14, 0.12], sty: [0, -0.04, -0.08, 0], band: () => true },
  ],
  R: [
    { n: 'libertárius szárny', pos: [0.13, -0.12, -0.2, -0.08], sty: [0.04, 0.04, 0.04, 0.1], band: (a, b) => a >= 0.5 && b <= -0.3 },
    { n: 'nemzeti-populista szárny', pos: [-0.06, 0.06, 0.1, 0.12], sty: [-0.07, 0.14, 0.12, -0.08], band: (a) => a >= 0.58 },
    { n: 'hagyományos konzervatív szárny', pos: [0.05, 0.03, 0, 0], sty: [0.03, -0.06, -0.03, 0.04], band: (a) => a >= 0.4 },
    { n: 'mérsékelt szárny', pos: [-0.08, -0.14, -0.09, -0.12], sty: [0.08, -0.15, -0.15, 0.14], band: () => true },
  ],
};
const DIVS = 9;
/** A sávok aránya a két kamara kezdőnapi tagjai között, országosan és népszámlálási körzetenként (tagszám; összesített modellbecslés). A független tag a dokumentált frakciójánál számít. */
function bands(code: 'D' | 'R'): { nat: number[]; div: number[][] } {
  const S = CUR0[code], nat = S.map(() => 0), div = Array.from({ length: DIVS }, () => S.map(() => 0));
  for (const s of [...D.fedHouse(119), ...D.fedSenate(119)]) {
    if (s.row < 0 || (s.party === 'I' ? s.caucus : s.party) !== code) continue;
    const x = D.fedNominate(s.row); if (!x) continue;
    const k = S.findIndex((c) => c.band(x[0], x[1])), d = D.stInfo(s.st).div; nat[k]++; if (d > 0) div[d - 1][k]++;
  }
  return { nat, div };
}
const blank = (id: string, n: string, pos: number[], sty: number[], wt: number, since: number): UsCurrent => ({ id, n, pos: r4s(pos), sty: r4s(sty), nb: r4s(pos), wb: r4(wt), wo: r4(wt), w: r4(wt), reg: new Array<number>(DIVS).fill(0), since, mom: 0 });
const unit4 = (a: number[]): number[] => a.map((x) => clamp(x, 0.02, 0.98));

function majorCurrents(code: 'D' | 'R', pos: number[], sty: number[], d0: number): UsCurrent[] {
  const S = CUR0[code], b = bands(code), W = norm(b.nat), off = (f: 'pos' | 'sty'): number[] => [0, 1, 2, 3].map((a) => S.reduce((s, c, i) => s + W[i] * c[f][a], 0)), op = off('pos'), os = off('sty');
  return S.map((c, i) => {
    const cu = blank('abcd'[i], c.n, unit4(pos.map((x, a) => x + c.pos[a] - op[a])), unit4(sty.map((x, a) => x + c.sty[a] - os[a])), W[i], d0);
    // területi eltolás: a sáv körzeti és országos arányának logaritmusa, kis létszámnál az országos arány felé zsugorítva (12 tagnyi súllyal)
    cu.reg = b.div.map((d) => { let n = 0; for (const x of d) n += x; return r4(clamp(dlog((d[i] + 12 * W[i]) / (n + 12) / Math.max(1e-6, W[i])), -0.8, 0.8)); });
    return cu;
  });
}

/** A nem országos pártkódok, amelyek a csomag bármely névsorában vagy 2027-es összetételében helyet töltenek be; a beültethető településvezetők számítanak. */
function seatedCodes(): Set<string> {
  const s = new Set<string>(); for (const m of D.mayorRows()) if (m.seatable) s.add(m.party); for (const g of D.governorRows()) { s.add(g.party); if (g.next) s.add(g.next.party); }
  for (const o of D.officerRows()) s.add(o.partyCode); for (const c of D.countyHeadRows()) s.add(c.partyCode); for (const c of [119, 120] as const) for (const x of [...D.fedHouse(c), ...D.fedSenate(c), ...D.fedDelegates(c)]) s.add(x.party);
  const P = D.stateParties(); for (const c of D.stateChambers()) { c.seated.forEach((n, i) => { if (n > 0) s.add(P[i]); }); for (const [i, n] of c.elected) if (n > 0) s.add(P[i]); }
  return s;
}

/** Egy tagállami szervezet erejének célértéke: a törvényhozási helyek, a kormányzói tisztség, a szavazatarány és bármely betöltött hely alapján (modellfeltevés, 0,02…0,95). */
const orgTarget = (seats: number, gov: number, votes: number): number => clamp(0.03 + 0.3 * seats + 0.06 * gov + 0.7 * Math.sqrt(Math.max(0, votes)) + (seats > 0 || gov > 0 ? 0.05 : 0), 0.02, 0.95);
/** A tagállami helyarányok pártkódonként a csomag 2027-es (vagy ennek hiányában a hivatalban lévő) összetételéből, a két kamara átlagában. */
function docSeatShares(): Record<string, number>[] {
  const out: Record<string, number>[] = Array.from({ length: D.NST }, () => ({})), n = new Array<number>(D.NST).fill(0), P = D.stateParties(), C = D.stateChambers(); for (const c of C) n[c.st]++;
  for (const c of C) { const src: [number, number][] = c.elected.length ? c.elected : c.seated.map((x, i): [number, number] => [i, x]); for (const [i, x] of src) if (x > 0) out[c.st][P[i]] = (out[c.st][P[i]] ?? 0) + x / c.seats / n[c.st]; }
  return out;
}
const isState = (st: number): boolean => st < 51;

function init(w: World): void {
  const us = usOf(w), d0 = us.d0, prof = w.countries.USA?.parties ?? [];
  us.x ??= {}; us.x.parties = { n: 0, w0: {}, lo: {}, mm: {}, fr: {}, fed: {}, mg: {} };
  const held = seatedCodes(), nat = D.leanHouse2026National(), par: UsParty[] = [];
  for (const c of D.partyCodes()) {
    if (c.kind !== 'party') continue; const big = c.code === 'D' || c.code === 'R';
    if (!big && c.code !== 'L' && c.code !== 'G' && !held.has(c.code)) continue;
    let pos: number[], sty: number[];
    if (big) { const v = prof.find((p) => p.id === (c.code === 'D' ? 'USA-0' : 'USA-1'))?.ideo?.v; [pos, sty] = v ? [v.slice(0, 4), [v[4], v[7], v[6], v[5]]] : PROFILE[c.code]; }
    else { const m = MINOR[c.code]; if (!m) continue; pos = m.pos; sty = m.sty; }
    const cur = big ? majorCurrents(c.code as 'D' | 'R', pos, sty, d0) : [blank('a', 'alapító szárny', pos, sty, 1, d0)];
    const p: UsParty = { id: big ? (c.code === 'D' ? 'USA-0' : 'USA-1') : 'USA-' + c.code, n: c.hu, s: c.short, col: c.color ?? MINOR[c.code].col, ch: PCH[par.length], eng: big ? 1 : 0, real: 1, code: c.code, since: 0, pos: [], sty: [], cur, org: 0, dis: 0, v: r4(c.code === 'D' ? nat.dShare : c.code === 'R' ? nat.rShare : MINOR[c.code].v) };
    // `since` = 0: a pártok alapítási napja nincs az adatcsomagban; a kezdőnapnál régebbi párt jele
    if (c.only !== undefined) p.only = c.only;
    par.push(p);
  }
  us.par = par;
  for (const p of par) { p.pos = plat(p, 'pos'); p.sty = plat(p, 'sty'); register(us, p); }
  // tagállami szervezetek
  const seats = docSeatShares(), gov = D.governorRows(), votes = D.leanShare('st', 2024);
  // az országos kis pártok tagállami aránya: az országos arányuk a két nagy párton kívüli 2024-es szavazatok dokumentált tagállami súlyával (becslés); így a szervezet indulóereje és célértéke ugyanabból az arányból következik
  const V24 = D.presOthers(2024);
  // (ahol a kis pártok aránya az országosnál kisebb, ott is marad az országos szintű szervezet: a szavazólapra a 2024-es választáson szinte minden tagállamban felkerültek)
  const rel = (st: number): number => V24.st[st] / V24.us;
  for (const p of par) for (let st = 0; st < D.NST; st++) {
    if (p.only !== undefined && p.only !== st) continue;
    const L = seats[st][p.code!] ?? 0, G = (gov[st].next?.party ?? gov[st].party) === p.code ? 1 : 0, V = !isState(st) ? 0 : p.id === 'USA-0' ? votes[st] : p.id === 'USA-1' ? 1 - votes[st] : p.only === undefined ? p.v * Math.max(1, rel(st)) : p.v;
    if (p.eng === 0 && L === 0 && G === 0 && V === 0) continue;
    // a saját kisebbségi pártoknál a törvényhozási arány egyben a szavazatarány becslése (Puerto Rico, Vermont)
    us.st[st].org[p.id] = { s: r4(orgTarget(L, G, p.only !== undefined || !isState(st) ? L : V)), c: mix0(p, st) };
  }
  for (const p of par) p.org = natOrg(us, p);
}
const mix0 = (p: UsParty, st: number): number[] => { const d = D.stInfo(st).div; return r4s(norm(p.cur.map((c) => (c.end === undefined ? c.wb * (d > 0 ? dexp(c.reg[d - 1]) : 1) : 0)))); };
/** A program: az élő áramlatok befolyással súlyozott átlaga. */
const plat = (p: UsParty, f: 'pos' | 'sty'): number[] => r4s(avg(p, p.cur.map((c) => (c.end === undefined ? c.w : 0)), f));
const register = (us: UsState, p: UsParty): void => { const x = ext(us); x.w0[p.id] = Object.fromEntries(p.cur.map((c) => [c.id, c.wo])); };
/** Az országos szervezettség: a tagállami szervezetek népességgel súlyozott ereje. */
function natOrg(us: UsState, p: UsParty): number { let s = 0, n = 0; us.st.forEach((u, st) => { const k = u.pop > 0 ? u.pop : D.stInfo(st).pop20; s += k * (u.org[p.id]?.s ?? 0); n += k; }); return r4(s / n); }

// ---------------------------------------------------------------- súlyok

/** Egy tisztség súlya a tisztségviselők közötti arányban a pályalépcső foka szerint (modellfeltevés: a tagállami és a szövetségi törvényhozók összsúlya közel azonos). */
const RW = [0.05, 0.1, 0.15, 1, 3, 5, 12] as const;
/** Befolyásos helyek áramlat szerint: `r` a kezdőbecsléssel számolt (valós vagy ismeretlen betöltőjű) helyek súlya, `f` a kitalált tisztségviselőké, `l` a vezető tisztségeké. */
interface Census { r: number; f: Record<string, number>; l: Record<string, number>; ln: number }
/** A helyek számlálójának munkatömbje (minden hívás nullázza). */
const TALLY = new Int32Array(1 << 14);
/** Egy kamara pártkód–áramlat jelpárjainak száma és az áramlatjel nélküli helyek; a két oszlop szövegéhez kötött, mert hónapról hónapra többnyire változatlan. */
/** `k`: a jelpárok és a számuk egymás után (az áramlatjel nélküli helyek `.` jellel szintén). */
interface Codes { p: string; c: string; n: number; k: number[] }
function codes(M: Memo, no: number, ch: UsChamber): number[] {
  const o = M.ch[no]; if (o && o.p === ch.p && o.c === ch.c && o.n === ch.n) return o.k;
  const m = new Map<number, number>(); for (let i = 0; i < ch.n; i++) { const k = (ch.p.charCodeAt(i) << 7) | ch.c.charCodeAt(i); m.set(k, (m.get(k) ?? 0) + 1); }
  const k: number[] = []; for (const [a, b] of m) k.push(a, b); M.ch[no] = { p: ch.p, c: ch.c, n: ch.n, k }; return k;
}
/**
 * A névvel követett helyek (képviselőház és szenátus; nagyvárosi polgármesterek; tagállami tisztségviselők) legutóbb kiolvasott sora részenként: a párt és az áramlat a bejárás sorrendjében
 * (`''`: áramlat nélküli kitalált betöltő, `REAL`: valós vagy nem dokumentált nevű betöltő). A helyek bélyege (seats.ts: heldStamps) és a személyek áramlatának számlálója (people.ts: currentStamp) érvényesíti.
 */
interface Held { s: number; cu: number; p: PartyId[]; c: string[] }
interface Memo { held: Held[]; ch: Codes[] }
const MEMO = new WeakMap<UsState, Memo>(), REAL = '*';
const OFFS = ['AG', 'G', 'LG', 'SS'] as const;
function census(us: UsState): Map<PartyId, Census> {
  const out = new Map<PartyId, Census>(), get = (id: PartyId): Census => { let c = out.get(id); if (!c) out.set(id, (c = { r: 0, f: {}, l: {}, ln: 0 })); return c; };
  const now = new Map<PartyId, (string | undefined)[]>(), succ = (id: PartyId, cu: string | undefined): string => { if (!cu) return ''; let a = now.get(id); if (!a) now.set(id, (a = [])); const k = cu.charCodeAt(0) & 127; let v = a[k]; if (v === undefined) a[k] = v = currentNow(us, id, cu)?.id ?? ''; return v; };
  const A = us.ppl.a, one = (h: Pid, p: PartyId, k: number): void => { if (!h || !p) return; const c = get(p); if (isReal(h) || h === UNKNOWN) { c.r += k; return; } const q = succ(p, A[h]?.cu); if (q) c.f[q] = (c.f[q] ?? 0) + k; };
  let M = MEMO.get(us); if (!M) MEMO.set(us, (M = { held: [], ch: [] })); const at = SEATS.heldStamps(us), cs = currentStamp(); let nc = 0;
  /** a rész sora: érvényes emlékből, különben a `read` újra kiolvassa */
  const held = (i: number, read: (put: (h: Pid, p: PartyId) => void) => void): Held => {
    const o = M.held[i]; if (o && o.s === at[i] && o.cu === cs) return o; const q: Held = { s: at[i], cu: cs, p: [], c: [] };
    read((h, p) => { if (!h || !p) { q.p.push(''); q.c.push(''); return; } q.p.push(p); q.c.push(isReal(h) || h === UNKNOWN ? REAL : A[h]?.cu ?? ''); }); return (M.held[i] = q);
  };
  /** egy sor elszámolása: ugyanaz, mint a `one` */
  const tick = (p: PartyId, cu: string, k: number): void => { if (!p) return; const c = get(p); if (cu === REAL) { c.r += k; return; } const q = succ(p, cu); if (q) c.f[q] = (c.f[q] ?? 0) + k; };
  one(us.fed.pres.h, us.fed.pres.p, RW[6]); one(us.fed.vp.h, us.fed.vp.p, RW[4]);
  const fed = held(0, (put) => { for (const s of us.fed.hou) put(s.h, s.p); for (const s of us.fed.sen) put(s.h, s.p); }), nh = us.fed.hou.length; for (let i = 0; i < fed.p.length; i++) tick(fed.p[i], fed.c[i], i < nh ? RW[4] : RW[5]);
  const cty = held(1, (put) => { for (const c of us.loc.city) put(c.m.h, c.m.p); }); for (let i = 0; i < cty.p.length; i++) tick(cty.p[i], cty.c[i], RW[1]);
  const off = held(2, (put) => { for (const u of us.st) for (const k of OFFS) { const o = u.off[k]; if (o) put(o.h, o.p); else put('', ''); } }); let no = 0;
  const byCh = new Map<string, PartyId>(); for (const p of us.par) if (p.end === undefined) byCh.set(p.ch, p.id);
  // a tömörített helyek számlálása pártkód és áramlatjel szerint; a névvel nyilvántartott, áramlatjel nélküli kitalált tagok a saját áramlatukkal számítanak
  const n = TALLY.fill(0);
  for (const u of us.st) {
    for (let k = 0; k < OFFS.length; k++, no++) tick(off.p[no], off.c[no], k === 1 ? RW[5] : RW[3]);
    for (const ch of u.leg) {
      const p = ch.p, H = ch.h, T = codes(M, nc++, ch); for (let j = 0; j < T.length; j += 2) n[T[j]] += T[j + 1];
      // a sorszám szerint növekvő kulcsok: ugyanaz a sorrend, mint a helyek bejárása
      for (const s in H) { const i = +s; if (!(i < ch.n) || ch.c.charCodeAt(i) !== 46) continue; const h = H[i]; if (h !== undefined && h.charCodeAt(0) !== 114 && A[h]) { one(h, byCh.get(p[i]) ?? '', RW[2]); n[(p.charCodeAt(i) << 7) | 46]--; } }
    }
  }
  const chs = [...byCh.keys()].map((x) => x.charCodeAt(0)).sort((x, y) => x - y); // csak élő párt jele számít, a jelpárok növekvő sorrendjében
  for (const pc of chs) for (let k = pc << 7, e = k + 128; k < e; k++) { if (!n[k]) continue; const id = byCh.get(String.fromCharCode(k >> 7)); if (!id) continue; const c = get(id), cu = String.fromCharCode(k & 127), q = cu === '.' ? '' : succ(id, cu); if (q) c.f[q] = (c.f[q] ?? 0) + n[k] * RW[2]; else c.r += n[k] * RW[2]; }
  const lead = [us.fed.pres.h, ...keys(us.fed.lead).map((k) => us.fed.lead[k])];
  for (const h of lead) { const a = h && !isReal(h) ? us.ppl.a[h] : undefined; if (!a || !a.p) continue; const q = succ(a.p, a.cu); if (q) { const c = get(a.p); c.l[q] = (c.l[q] ?? 0) + 1; c.ln++; } }
  return out;
}
/** A párt `wo` és `w` értékeinek újraszámolása. A vezető tisztségek súlya a kitalált vezetők számával nő (négy vezetőnél teljes), addig a másik két összetevő aránya marad. */
function weigh(us: UsState, p: UsParty, c: Census | undefined): void {
  const L = currents(p); if (!L.length) return; const w0 = ext(us).w0[p.id] ?? {};
  let F = 0, z = 0; for (const x of L) { F += c?.f[x.id] ?? 0; z += w0[x.id] ?? 0; }
  const R = c && c.r + F > 0 ? c.r : 1, T = R + F;
  const wo = norm(L.map((x) => (R * (z > 0 ? (w0[x.id] ?? 0) / z : x.wo) + (c?.f[x.id] ?? 0)) / T)), kl = M.wL * Math.min(1, (c?.ln ?? 0) / 4);
  const wt = norm(L.map((x, i) => (M.wB * x.wb + M.wO * wo[i] + (c && c.ln ? (kl * (c.l[x.id] ?? 0)) / c.ln : 0)) * (1 + M.wMom * x.mom)));
  L.forEach((x, i) => { x.wo = r4(wo[i]); x.w = r4(wt[i]); });
}
const fixWb = (p: UsParty): void => { const L = currents(p), a = norm(L.map((c) => c.wb)); L.forEach((c, i) => { c.wb = r4(a[i]); }); };

/**
 * A választói modell havi (és kezdőnapi) visszajelzése: az áramlatok súlyának célértéke a párt saját szavazói között – országosan (`nat`, a párt `cur` tömbjének sorrendjében, összege ≤ 1)
 * és tagállamonként (`st[tagállam]`, ugyanabban a sorrendben). A `wb` és a tagállami szervezetek összetétele ehhez igazodik lassan (kb. két választási ciklus időállandóval);
 * a kezdőnapon közvetlenül ezt veszi fel. `free`: a párt szavazóinak az a hányada, amelyhez egyik áramlat sincs közel, és e csoport átlagos iránya (új áramlat keletkezésének feltétele). `mean`: a párt összes szavazójának átlagos iránya (a két nagy program távolságának egyik meghatározója).
 */
export function feedMix(w: World, id: PartyId, nat: readonly number[], st: readonly (readonly number[])[], free?: { w: number; pos: readonly number[] }, mean?: readonly number[]): void {
  const us = usOf(w), p = party(us, id), x = ext(us); if (p.end !== undefined) return;
  if (mean && us.env.top.includes(id)) { const o = x.vm?.[id]; if (o) x.vm![id] = r4s([...mean, ...o.slice(4)]); else { const q = party(us, us.env.top[us.env.top[0] === id ? 1 : 0]).pos, k = M.mid / M.base / 2; (x.vm ??= {})[id] = r4s([...mean, ...p.pos.map((v, a) => v - mean[a] + k * (v - q[a])), Math.max(0.02, dist(p.pos, q))]); } } else if (mean && x.vm?.[id]) delete x.vm[id];
  const first = us.at.m === us.d0 && !x.fed[id], k = first ? 1 : R_MIX, L = p.cur, n = L.length, on: boolean[] = L.map((c) => c.end === undefined), b: number[] = new Array(n).fill(0);
  /** a célarányok a közös `b` munkatömbben (a következő hívásig érvényes) */
  const tgt = (a: readonly number[] | undefined): number[] | null => { if (!a) return null; let s = 0; for (let i = 0; i < n; i++) { const v = on[i] && a[i] > 0 ? a[i] : 0; b[i] = v; s += v; } if (!(s > 0)) return null; for (let i = 0; i < n; i++) b[i] /= s; return b; };
  const t = tgt(nat);
  if (t) { p.cur.forEach((c, i) => { if (c.end === undefined) c.wb += k * (t[i] - c.wb); }); fixWb(p); }
  for (let s = 0; s < us.st.length; s++) {
    const o = us.st[s].org[id], a = o && tgt(st[s]); if (!o || !a) continue;
    const c = o.c, q: number[] = new Array(n); for (let i = 0; i < n; i++) { const v = c[i] ?? 0; q[i] = on[i] ? r4(v + k * (a[i] - v)) : 0; } o.c = q;
  }
  if (free && free.w > 0) { const o = x.fr[id], e = o ? 0.1 : 1; x.fr[id] = r4s([free.w, ...free.pos].map((v, i) => (o ? o[i] + e * (v - o[i]) : v))); } else if (x.fr[id]) { x.fr[id][0] = r4(0.9 * x.fr[id][0]); if (x.fr[id][0] < 0.005) delete x.fr[id]; }
  if (first) {
    x.fed[id] = 1; const prev = p.pos, ps = p.sty; weigh(us, p, undefined);
    // a kezdő program nem változik: az áramlatok iránya igazodik a visszajelzett súlyokhoz, hogy a súlyozott átlag pontosan a párt programja maradjon
    const a = plat(p, 'pos'), b = plat(p, 'sty'); for (const c of currents(p)) { c.pos = r4s(unit4(c.pos.map((v, i) => v + prev[i] - a[i]))); c.sty = r4s(unit4(c.sty.map((v, i) => v + ps[i] - b[i]))); }
    p.pos = plat(p, 'pos'); p.sty = plat(p, 'sty');
  }
}

// ---------------------------------------------------------------- események hatása

/**
 * Egy párt programjának áthelyezése az összes élő áramlatával együtt, ugyanazzal az elmozdulással; `cu` megadásakor csak az az áramlat kerül az új irányba. A havi lépés innen folytatja, a választói modell a párt képét fokozatosan követi.
 * Gyorsítótár nem érvénytelenül el: az irányt minden olvasó az állapotból veszi.
 */
export function setPosition(w: World, id: PartyId, pos: readonly number[], cu?: string): void {
  const p = usOf(w).par.find((x) => x.id === id && x.end === undefined); if (!p) throw new Error('nem élő párt: ' + id); if (cu !== undefined) { const c = currents(p).find((x) => x.id === cu); if (!c) throw new Error('nem élő áramlat: ' + cu); c.pos = r4s(pos.map(clamp01)); return; }
  const d = pos.map((x, i) => x - p.pos[i]); for (const c of currents(p)) c.pos = r4s(c.pos.map((x, i) => clamp01(x + d[i]))); p.pos = r4s(pos.map(clamp01));
}
/** Egy áramlat lendületének és vereségszámlálójának módosítása (jelölési küzdelmek és választások nyomán). A lendület korlátos (−1…1) és lecseng; a megszűnt áramlat helyett az utódja változik. */
export function pushCurrent(w: World, id: PartyId, cu: string, d: { mom?: number; lost?: number }): void {
  const c = currentNow(usOf(w), id, cu); if (!c) return;
  if (d.mom) c.mom = r4(clamp(c.mom + d.mom, -1, 1));
  if (d.lost) { const v = r4(clamp((c.lost ?? 0) + d.lost, 0, 9)); if (v > 0) c.lost = v; else delete c.lost; }
}
/** A párt hitelvesztésének változása (kudarcok, megosztottság, kitalált szereplők botrányai; negatív érték: javulás). Naplóbejegyzés csak 0,05-nél nagyobb változásról készül. */
export function discredit(w: World, id: PartyId, x: number, why: string[]): void {
  const us = usOf(w), p = party(us, id); if (p.end !== undefined || !x) return;
  const o = p.dis; p.dis = r4(clamp01(o + x));
  if (Math.abs(p.dis - o) >= 0.05) usLog(w, { k: 'party', lv: 'F', t: x > 0 ? `Romlott a párt hitele: ${p.n}.` : `Javult a párt hitele: ${p.n}.`, why, fx: [`a hitelvesztés mutatója ${num(o, 2)} → ${num(p.dis, 2)}`], p: [id], wt: 0.35 });
}
/** A tagállami szervezet erejének változása. */
export function organise(w: World, st: number, id: PartyId, x: number): void {
  const us = usOf(w), p = party(us, id), u = us.st[st]; if (!u || p.end !== undefined || (p.only !== undefined && p.only !== st)) return;
  const o = (u.org[id] ??= { s: 0.02, c: mix0(p, st) }); o.s = r4(clamp(o.s + x, 0.02, 0.95));
}

// ---------------------------------------------------------------- áramlatok keletkezése és megszűnése

const nearest = (L: readonly UsCurrent[], pos: readonly number[]): UsCurrent | undefined => { let b: UsCurrent | undefined, bd = Infinity; for (const c of L) { const d = dist(c.pos, pos); if (d < bd) { bd = d; b = c; } } return b; };
/** A tárolt személyek a létrehozás rendjében (a tár kulcsainak sorrendje; a mentés megőrzi). */
const PEOPLE = (us: UsState): UsPerson[] => Object.values(us.ppl.a);
const active = (a: UsPerson): boolean => a.dead === undefined && a.out === undefined;
/** Áramlat lezárása: a súlyai a megadott (vagy a legközelebbi) élő áramlatra szállnak, a kitalált tagjai átkerülnek oda. */
function endCurrent(w: World, p: UsParty, c: UsCurrent, to?: UsCurrent): UsCurrent | undefined {
  const us = usOf(w), x = ext(us), k = p.id + '/' + c.id; c.end = w.day; delete c.head;
  const t = to ?? nearest(currents(p), c.pos), i = p.cur.indexOf(c), j = t ? p.cur.indexOf(t) : -1, w0 = x.w0[p.id]; delete x.lo[k]; delete x.mm[k];
  if (t) { t.wb += c.wb; t.wo = r4(t.wo + c.wo); t.w = r4(t.w + c.w); if (w0) w0[t.id] = r4((w0[t.id] ?? 0) + (w0[c.id] ?? 0)); x.mg[k] = t.id; }
  c.wb = c.wo = c.w = 0; c.mom = 0; delete c.lost; if (w0) delete w0[c.id]; fixWb(p);
  for (const u of us.st) { const o = u.org[p.id]; if (!o) continue; if (j >= 0) o.c[j] = r4((o.c[j] ?? 0) + (o.c[i] ?? 0)); o.c[i] = 0; }
  if (t) for (const a of PEOPLE(us)) if (a.p === p.id && a.cu === c.id) setCurrent(w, a.id, t.id);
  return t;
}
const SLOTS = 16;
/** Új áramlat felvétele `wt` kezdősúllyal (a többiek arányosan csökkennek). Ha a lista megtelt, egy már sehol nem hivatkozott megszűnt áramlat helyére kerül, hogy a lista ne nőjön. */
function addCurrent(us: UsState, p: UsParty, n: string, pos: number[], sty: number[], wt: number, day: number): UsCurrent | null {
  const x = ext(us), used = new Set(p.cur.map((c) => c.id)), chs = (ch: UsChamber, id: string): boolean => { for (let i = 0; i < ch.n; i++) if (ch.p[i] === p.ch && ch.c[i] === id) return true; return !!ch.nx && ch.nx.c.includes(id); };
  const refd = (id: string): boolean => Object.keys(us.ppl.a).some((k) => us.ppl.a[k].p === p.id && us.ppl.a[k].cu === id) || us.st.some((u) => u.leg.some((ch) => chs(ch, id)));
  let slot = p.cur.length;
  if (slot >= SLOTS) { slot = p.cur.findIndex((c) => c.end !== undefined && !refd(c.id)); if (slot < 0) return null; }
  const id = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].find((c) => !used.has(c)); if (!id) return null;
  if (slot < p.cur.length) { const k = p.id + '/' + p.cur[slot].id; delete x.mg[k]; for (const y of keys(x.mg)) if (y.startsWith(p.id + '/') && x.mg[y] === p.cur[slot].id) delete x.mg[y]; }
  for (const c of currents(p)) { c.wb *= 1 - wt; c.wo = r4(c.wo * (1 - wt)); c.w = r4(c.w * (1 - wt)); }
  for (const u of us.st) { const o = u.org[p.id]; if (o) { const a = p.cur.map((_c, i) => (i === slot ? 0 : (o.c[i] ?? 0) * (1 - wt))); a[slot] = wt; o.c = r4s(norm(a)); } }
  const c = blank(id, n, unit4(pos), unit4(sty), wt, day); p.cur[slot] = c; fixWb(p);
  (x.w0[p.id] ??= {})[id] = 0;
  return c;
}
/** Általános nevek az irány legnagyobb eltérése szerint: [áramlat, párt, rövidítés] tengelyenként a bal és a jobb pólusra, végül a középre. */
const NAMES: readonly [string, string, string][] = [
  ['jóléti szárny', 'Munka és Jólét Pártja', 'MJP'], ['piacpárti szárny', 'Szabad Vállalkozás Pártja', 'SZVP'], ['szabadelvű szárny', 'Egyenlő Esélyek Pártja', 'EEP'], ['hagyományőrző szárny', 'Hagyomány és Közösség Pártja', 'HKP'],
  ['szabadságjogi szárny', 'Polgári Szabadság Pártja', 'PSZP'], ['rendpárti szárny', 'Rend és Biztonság Pártja', 'RBP'], ['nemzetközi nyitottság szárnya', 'Nyitott Világ Pártja', 'NYVP'], ['szuverenista szárny', 'Nemzeti Önállóság Pártja', 'NÖP'], ['középutas szárny', 'Középutas Unió', 'KU'],
];
function nameFor(pos: readonly number[], ref: readonly number[]): readonly [string, string, string] {
  let b = -1, bd = 0.05; for (let a = 0; a < 4; a++) { const d = (pos[a] - ref[a]) * Math.sqrt(AX[a]); if (Math.abs(d) > bd) { bd = Math.abs(d); b = 2 * a + (d > 0 ? 1 : 0); } }
  return NAMES[b < 0 ? 8 : b];
}
const unique = (n: string, used: readonly string[], f: (i: number) => string): string => { let s = n; for (let i = 2; used.includes(s); i++) s = f(i); return s; };
const roman = (i: number): string => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][i] ?? String(i);

/** Az áramlat vezető alakja: a pályalépcsőn legmagasabb, azonos fokon a legismertebb kitalált tagja (tisztség nélkül csak ismert szereplő). */
function heads(us: UsState, half: boolean): void {
  // a vezető alak nélkül maradt áramlatok pártonként; a személytárat csak akkor kell bejárni, ha van ilyen
  let want: Map<PartyId, { c: UsCurrent; s: number; id: Pid }[]> | null = null;
  for (const p of us.par) for (const c of p.cur) {
    if (c.end !== undefined) continue; const h = c.head ? us.ppl.a[c.head] : undefined;
    // a hivatalban lévő vezető alak marad, amíg az áramlat aktív tagja; különben a legerősebb tag lép a helyére
    if (h && active(h) && h.p === p.id && h.cu === c.id) continue;
    if (!half && !c.head && p.cur.length < 2) continue; // az egyetlen áramlatú kis pártok vezető alakját félévente keresi
    want ??= new Map(); const L = want.get(p.id), e = { c, s: 0, id: '' }; if (L) L.push(e); else want.set(p.id, [e]);
  }
  if (!want) return;
  for (const a of persons(us)) {
    const L = a.p ? want.get(a.p) : undefined; if (!L) continue; const cu = a.cu; if (!cu) continue;
    for (const e of L) { if (e.c.id !== cu) continue; if (!active(a)) break; const s = (a.of ? RUNG[kindOf(a.of)] : 0) + 2 * a.fame; if (s >= 1 && s > e.s) { e.s = s; e.id = a.id; } }
  }
  for (const L of want.values()) for (const e of L) if (e.id) e.c.head = e.id; else delete e.c.head;
}

/** Új áramlat: ha a párt szavazóinak nagy része minden áramlattól távol van, és van kitalált szereplő, aki köré szerveződhet. */
function birth(w: World, us: UsState, p: UsParty, r: Rng): void {
  const x = ext(us), fr = x.fr[p.id], L = currents(p), roll = r.f(); if (!fr || fr[0] < M.bornW || L.length >= CAPS.currents) return;
  const at = fr.slice(1), near = nearest(L, at); if (!near || dist(near.pos, at) < M.bornD) return;
  if (roll >= M.bornH * clamp((fr[0] - M.bornW) / 0.1, 0.2, 2) * clamp01(1 - L.length / 7)) return;
  let who: UsPerson | undefined, bd = 0.25;
  for (const a of persons(us)) { if (a.p !== p.id || !active(a) || L.some((c) => c.head === a.id) || (a.of ? RUNG[kindOf(a.of)] : 0) + 3 * a.fame < 2 || traits(a)[0] < 0.5) continue; const d = dist(ownPos(a), at); if (d < bd) { bd = d; who = a; } }
  if (!who) return;
  const wt = clamp(0.4 * fr[0], 0.05, 0.15), nm = nameFor(at, p.pos)[0], n = unique(nm, L.map((c) => c.n), (i) => (i === 2 ? 'új ' + nm : `${i}. ${nm}`)), d = dist(near.pos, at), c = addCurrent(us, p, n, at, near.sty, wt, w.day); if (!c) return;
  count(w, 'par.curNew'); setCurrent(w, who.id, c.id); c.head = who.id; c.mom = 0.2;
  usLog(w, { k: 'party', lv: 'F', t: `Új áramlat szerveződött {p0} körül: ${n} (${p.n}).`, a: [who.id], p: [p.id], wt: 0.55,
    why: [`a párt szavazóinak ${pct(fr[0])}-a minden addigi áramlattól távol állt`, `a legközelebbi áramlat távolsága ${num(d, 2)} (küszöb: ${num(M.bornD, 2)})`], fx: [`kezdősúlya a párt előválasztási szavazói között ${pct(wt)}`] });
  delete x.fr[p.id];
}

/** A túlsúlyos áramlat kettéválása: a párton belüli verseny hiányában a saját ismert, eltérő irányú tagja köré új áramlat szerveződik. */
function divide(w: World, us: UsState, p: UsParty, r: Rng): void {
  const roll = r.f(), L = currents(p); if (!L.length || L.length >= CAPS.currents || p.only !== undefined) return; const top = L.reduce((a, b) => (b.wb > a.wb ? b : a)); if (top.wb <= M.domW || roll >= M.domH * clamp01((top.wb - M.domW) / M.domK)) return;
  let who: UsPerson | undefined, best = 0; for (const a of persons(us)) { if (a.p !== p.id || a.cu !== top.id || !active(a) || a.me || a.id === top.head || traits(a)[0] < 0.5) continue; const s = (a.of ? RUNG[kindOf(a.of)] : 0) + 3 * a.fame; if (s < 2 || s <= best || dist(ownPos(a), top.pos) < M.bornD) continue; best = s; who = a; }
  if (!who) return; const own = ownPos(who), at = unit4(top.nb.map((v, a) => v + own[a] - top.pos[a])), near = nearest(L, at)!; if (dist(near.pos, at) < M.bornD || dist(near.nb, at) < M.bornD) return;
  const was = top.wb, wt = M.domS * was, nm = nameFor(at, p.pos)[0], n = unique(nm, L.map((c) => c.n), (i) => (i === 2 ? 'új ' + nm : `${i}. ${nm}`)), d = dist(top.pos, at), c = addCurrent(us, p, n, at, top.sty, wt, w.day); if (!c) return;
  count(w, 'par.curSplit'); setCurrent(w, who.id, c.id); c.head = who.id;
  usLog(w, { k: 'party', lv: 'F', t: `Kettévált a párt legerősebb áramlata: {p0} körül új szárny szerveződött (${n}; ${p.n}).`, a: [who.id], p: [p.id], wt: 0.55,
    why: [`a(z) ${top.n} az előválasztási szavazók ${pct(was)}-át adta (küszöb: ${pct(M.domW, 0)})`, `az új szárny iránya ${num(d, 2)} távolságra van tőle (küszöb: ${num(M.bornD, 2)})`], fx: [`kezdősúlya a párt előválasztási szavazói között ${pct(wt)}`] });
}

// ---------------------------------------------------------------- havi lépés

/** Az átlagos választó iránya a négy tengelyen: a kilenc népszámlálási körzet eszménypontja (`env.V`) a tagállamok népességével súlyozva. */
export function publicIdeal(us: UsState): number[] {
  const V = us.env.V, dv = D.leanStateDivisions(); if (V.length < 68) return [0.5, 0.5, 0.5, 0.5]; let W = 0, a = 0, b = 0, c = 0, e = 0;
  for (let s = 0; s < 51; s++) { const p = us.st[s].pop || 1, d = dv[s]; if (!(d >= 1 && d <= 9)) continue; const i = 28 + 4 * d; W += p; a += p * V[i]; b += p * V[i + 1]; c += p * V[i + 2]; e += p * V[i + 3]; }
  return [a / W, b / W, c / W, e / W];
}
/**
 * A tartós vereség és a tartós siker tanulsága. A két nagy párt közül az, amelyik `t` elnöki cikluson át nem jut hatalomra, a programjával az átlagos választó felé mozdul (a jelölési küzdelmekben a megválaszthatóság súlya nő), a
 * hivatalt tartósan birtokló pártot viszont az aktivistái és a legradikálisabb áramlata húzza el tőle. A hatás a hatalmon kívül, illetve hatalmon töltött idő négyzetével nő, felülről korlátos, és az elnöki tisztség gazdacseréjekor magától
 * megszűnik: semmilyen váltást nem ír elő, csak a programok távolságát mozdítja. Az állapotból olvas (`x.voters.hold`: melyik párté a tisztség és mióta).
 */
function lesson(us: UsState, id: PartyId, day: number): number {
  const h = us.x?.voters?.hold; if (!h?.p || !us.env.top.includes(h.p)) return 0; const t = Math.min(M.lessonMax, Math.max(0, day - h.d) / 1461); return id === h.p ? -M.spoil * Math.max(0, t - 1) ** 2 : M.learn * t * t;
}

/** A fülkék és az áramlatok irányának lassú mozgása egy pártban; `opp`: a másik nagy párt (kis pártnál nincs). */
function drift(us: UsState, p: UsParty, opp: UsParty | undefined, r: Rng, day: number): void {
  const x = ext(us), L = currents(p), fr = x.fr[p.id];
  const com = [0, 1, 2, 3].map(() => M.sdParty * SQ_NB * r.n()), near = fr && fr[0] > 0.05 ? nearest(L, fr.slice(1)) : undefined;
  const les = opp ? lesson(us, p.id, day) : 0, mid = les ? publicIdeal(us) : p.pos, wild = les < 0 ? L.reduce((b, c) => (c.sty[2] > b.sty[2] ? c : b), L[0]) : undefined;
  // a saját szavazók és az aktivisták szétválasztó, illetve a középső választók összehúzó hatása a két program különbségére (a változás fele ezé a párté)
  const vm = opp ? x.vm?.[p.id] : undefined, vo = opp ? x.vm?.[opp.id] : undefined, far = vm ? (M.mid * dist(p.pos, opp!.pos)) / vm[8] : 0, pull = vm && vo ? [0, 1, 2, 3].map((a) => { const g = opp!.pos[a] - p.pos[a]; return (far * g - M.base * (vo[a] + vo[a + 4] - vm[a] - vm[a + 4] - g)) / 2; }) : undefined;
  if (wild) wild.mom = r4(clamp(wild.mom - M.spoilMom * (les / M.spoil), -1, 1));
  for (const c of L) {
    for (let a = 0; a < 4; a++) {
      const go = (les ? les * (mid[a] - p.pos[a]) : 0) + (pull ? pull[a] : 0); let d = go + com[a] + M.sdOwn * SQ_NB * r.n();
      if (c === near) d += M.adapt * fr[0] * (fr[a + 1] - c.nb[a]);
      for (const o of L) if (o !== c) { const q = dist(o.nb, c.nb); if (q > 1e-6 && q < M.crowd) d += (M.repel * (c.nb[a] - o.nb[a])) / q; }
      c.nb[a] = r4(clamp(c.nb[a] + d, 0.03, 0.97));
      const e = M.toNiche * (c.nb[a] - c.pos[a]) + go;
      c.pos[a] = r4(clamp(c.pos[a] + clamp(e, -0.004, 0.004), 0.02, 0.98));
    }
  }
}
function month(w: World): void {
  const us = usOf(w), x = ext(us), r = stream(w), top = majors(us), cen = census(us);
  heads(us, ymd(w.day).m % 6 === 1);
  for (const p of live(us)) {
    drift(us, p, p === top[0] ? top[1] : p === top[1] ? top[0] : undefined, r, w.day);
    p.dis = r4(p.dis * F_DIS);
    for (const c of currents(p)) { c.mom = r4(c.mom * F_MOM); if (c.lost !== undefined) { c.lost = r4(c.lost * F_LOST); if (c.lost < 0.05) delete c.lost; } }
    weigh(us, p, cen.get(p.id));
    for (const f of ['pos', 'sty'] as const) { const t = avg(p, p.cur.map((c) => (c.end === undefined ? c.w : 0)), f); p[f] = r4s(p[f].map((v, a) => v + clamp(M.plat * (t[a] - v), -M.platMax, M.platMax))); }
    // elsorvadás
    for (const c of currents(p)) {
      const k = p.id + '/' + c.id; if (c.w >= M.dieW) { if (x.lo[k]) { x.lo[k] -= 2; if (x.lo[k] <= 0) delete x.lo[k]; } continue; }
      x.lo[k] = (x.lo[k] ?? 0) + 1; if (x.lo[k] < M.dieM || currents(p).length < 2) continue;
      const wt = c.w, wb = c.wb, t = endCurrent(w, p, c); count(w, 'par.curEnd');
      usLog(w, { k: 'party', lv: 'F', t: `Megszűnt önálló áramlatként: ${c.n} (${p.n}).`, p: [p.id], wt: 0.5, why: [`befolyása ${M.dieM} hónapon át ${pct(M.dieW, 0)} alatt maradt (utoljára ${pct(wt)})`, `súlya a párt előválasztási szavazói között ${pct(wb)}`], fx: t ? [`támogatói ide kerültek: ${t.n}`] : [] });
    }
    birth(w, us, p, r); divide(w, us, p, r);
  }
}

// ---------------------------------------------------------------- éves lépés: szervezetek, kiválás, kis pártok sorsa

/** A tagállam választási rendjének megengedő volta új párt számára, 0…1 (modellfeltevés a dokumentált és a szimulált szabályokból). */
const SYS_PERM = { plur: 0.08, runoff: 0.3, jungle: 0.3, top2: 0.25, top4: 0.6, rcv: 0.7, pr: 1 } as const;
/** A tagállami törvényhozás rendjének súlya a képviselőházi mellett (modellfeltevés: a pártok szervezetét mindkét szint választásai tartják fenn, a szövetségi nagyobb súllyal). */
const PERM_LEG = 0.35;
export function permAt(w: World, st: number): number {
  const u = usOf(w).st[st], of = (key: OfficeKey): number => { const R = raceRules(w, key); return SYS_PERM[R.gen] + (R.fusion ? 0.12 : 0) + (R.sore ? 0 : 0.04); }, leg = of(OF.leg(st, u.leg.length > 1 ? 'L' : 'U', 0)), fed = u.k === 'state' && u.hs > 0 ? of(OF.house(st, 1)) : leg;
  return clamp01((1 - PERM_LEG) * fed + PERM_LEG * leg - 0.06 * (stNum(w, st, 'access') - 0.5));
}
/** A `permAt` országos átlaga a képviselőházi helyekkel súlyozva. */
export function permissive(w: World): number { const us = usOf(w); let s = 0, n = 0; us.st.forEach((u, st) => { if (u.hs > 0 && u.k === 'state') { s += u.hs * permAt(w, st); n += u.hs; } }); return n > 0 ? s / n : SYS_PERM.plur; }
/** Élő pártok száma szerint alapítható-e még párt (CAPS.parties). */
export const canFound = (us: UsState): boolean => live(us).length < CAPS.parties;

/** Egy áramlat kiválásának éves kockázata az állapotból; 0, ha bármelyik feltétel hiányzik. `perm`: a szabályok megengedő volta, `yrs`: hány éve tart a súlytöbblet. */
export function exitHazard(p: UsParty, c: UsCurrent, perm: number, yrs: number): number {
  const gap = c.wb - c.w, lost = c.lost ?? 0, d = dist(c.pos, p.pos);
  if (c.end !== undefined || !c.head || isReal(c.head) || currents(p).length < 2 || yrs < 2 || gap < M.exGap || lost < M.exLost || d < M.exDist || c.wb < M.exWb) return 0;
  // a megengedő voltnál lassabban nő (`exPow`): a többségi rend sem zárja ki a kiválást (a történeti hét eset ilyen szabályok mellett történt), csak a fennmaradását nehezíti
  return clamp(M.exH * dpow(perm, M.exPow) * clamp01(M.exBase + (gap - M.exGap) / M.exGapW) * clamp01(M.exBase + (lost - M.exLost) / M.exLostN) * clamp01(M.exBase + (d - M.exDist) / M.exDistW), 0, M.exMax);
}
function year(w: World): void {
  const us = usOf(w), x = ext(us), r = stream(w), top = us.env.top;
  // szervezetek a szimulált állapotból
  const last = [...us.el.hist].reverse().find((h) => h.stm !== undefined), stm = last ? decQ('cyc.stm', last.stm!) : undefined, v24 = D.leanShare('st', 2024);
  const vx = us.x?.voters, vs = vx?.sv, op = vx?.op; // a kis pártok tagállami szavazata és a választási rend beépült változása (voters.ts írja, az éves lépésben ez a modul előtt fut)
  const seats = us.st.map((u) => { const o: Record<string, number> = {}; for (const ch of u.leg) { const by = countCh(ch.p), q = 1 / ch.n / u.leg.length; for (let k = 0; k < 128; k++) if (by[k]) { const id = String.fromCharCode(k); let v = o[id] ?? 0; for (let i = by[k]; i > 0; i--) v += q; o[id] = v; } } return o; }); // helyenkénti összeadás: a kerekítés rendje kötött
  for (const p of live(us)) {
    us.st.forEach((u, st) => {
      if (p.only !== undefined && p.only !== st) return;
      const L = seats[st][p.ch] ?? 0, G = u.off.G?.p === p.id ? 1 : 0, own = p.only !== undefined || !isState(st), o = u.org[p.id], ti = top.indexOf(p.id);
      const s0 = stm && st < stm.length && Number.isFinite(stm[st]) ? (1 + stm[st]) / 2 : v24[st], V = own ? L : ti >= 0 ? (ti === 0 ? s0 : 1 - s0) : vs?.[p.id]?.[st] ?? p.v, more = ti >= 0 ? 0 : M.orgOpen * (op?.[st] ?? 0);
      if (!o) { if (L > 0 || G > 0) u.org[p.id] = { s: r4(0.3 * orgTarget(L, G, V)), c: mix0(p, st) }; return; }
      const d = Math.min(0.95, orgTarget(L, G, V) + more) - o.s; o.s = r4(clamp(o.s + d * (d > 0 ? M.orgUp : M.orgDown), 0.02, 0.95));
    });
    p.org = natOrg(us, p);
    if (p.eng === 0 && us.par.filter((q) => q.eng === 1 && q.end === undefined).length < CAPS.engParties && (p.v >= M.engV || SEATS.tallyFed(us, 'H').seats[p.id] > 0 || SEATS.tallyFed(us, 'S').seats[p.id] > 0)) p.eng = 1;
  }
  // kiválás: áramlatonként egy sorsolás, hogy a folyam ne függjön a feltételek teljesülésétől
  const perm = permissive(w);
  for (const p of live(us)) for (const c of currents(p)) {
    const k = p.id + '/' + c.id, u = r.f(); if (c.wb - c.w >= M.exGap) x.mm[k] = (x.mm[k] ?? 0) + 1; else delete x.mm[k];
    if (c.end !== undefined || p.end !== undefined || !canFound(us)) continue;
    const h = exitHazard(p, c, perm, x.mm[k] ?? 0); if (u >= h) continue;
    const nm = nameFor(c.pos, p.pos), d = dist(c.pos, p.pos);
    found(w, { n: nm[1], s: nm[2], pos: c.pos, sty: c.sty, from: p.id, cu: c.id, ...(p.only !== undefined ? { only: p.only } : {}), why: [`az áramlat az előválasztási szavazók ${pct(c.wb)}-át adta, befolyása ${pct(c.w)} volt (${x.mm[k]} éve tartó eltérés)`, `elvesztett jelölési küzdelmek halványuló száma: ${num(c.lost ?? 0)}`, `távolsága a párt programjától ${num(d, 2)}`, `a választási szabályok megengedő volta ${num(perm, 2)}, az éves kockázat ${pct(h)}`] });
  }
  // a szimulációban alakult kis pártok visszaolvadása vagy megszűnése; a dokumentált pártok csak akkor kerülnek ki a követett pártok közül, ha már településvezetőjük sincs, és minden szervezetük elsorvadt
  const muni = new Set(us.loc.t2.m); for (const c of us.loc.city) if (c.m.h) muni.add(us.par.find((q) => q.id === c.m.p)?.ch ?? '');
  for (const p of live(us)) {
    const u = r.f(); if (top.includes(p.id) || p.v >= 0.03 || w.day - p.since < 4 * 365) continue;
    let held = 0, max = 0; us.st.forEach((q, st) => { held += (seats[st][p.ch] ?? 0) + (q.off.G?.p === p.id ? 1 : 0); max = Math.max(max, q.org[p.id]?.s ?? 0); });
    held += SEATS.tallyFed(us, 'H').seats[p.id] ?? 0; held += SEATS.tallyFed(us, 'S').seats[p.id] ?? 0;
    const par = p.from ? us.par.find((q) => q.id === p.from && q.end === undefined) : undefined, d = par ? dist(par.pos, p.pos) : 1;
    if (par && held < 0.5 && u < 0.35 * (1 - perm) * clamp01(1.3 - d / 0.25)) dissolve(w, p.id, { into: par.id, why: [`országos szavazataránya ${pct(p.v)} volt`, `a két program távolsága ${num(d, 2)}, a választási szabályok megengedő volta ${num(perm, 2)}`] });
    else if (held === 0 && !muni.has(p.ch) && max < 0.05 && u < (p.real ? 0.1 : 0.3)) dissolve(w, p.id, { why: [`egyetlen törvényhozásban sem volt helye, országos szavazataránya ${pct(p.v)}`, `a legerősebb tagállami szervezete is csak ${num(max, 2)} erejű volt`] });
  }
  tidy(us, w.day);
}
/** A megszűnt, szimulált pártok közül a legrégebbiek törlése, ha 24-nél több van, és az állapot sehol nem hivatkozik rájuk. A megszűnt pártok áramlatlistája nyolc év után kiürül. */
function tidy(us: UsState, day: number): void {
  const x = ext(us), dead = us.par.filter((p) => p.end !== undefined);
  for (const p of dead) if (p.cur.length && day - p.end! > 8 * 366 && !Object.keys(us.ppl.a).some((k) => us.ppl.a[k].p === p.id)) p.cur = [];
  if (dead.length <= 24) return;
  const refs = JSON.stringify([us.env, us.ppl, us.fed, us.st, us.loc.city, us.el, us.geo, us.evo, us.log, us.nx, us.par.map((p) => [p.from ?? '', p.into ?? ''])]);
  const gone = new Set(dead.filter((p) => p.real === 0 && !refs.includes(`"${p.id}"`)).slice(0, dead.length - 24).map((p) => p.id)); if (!gone.size) return;
  us.par = us.par.filter((p) => !gone.has(p.id));
  for (const k of keys(x.mg)) if (gone.has(k.slice(0, k.lastIndexOf('/')))) delete x.mg[k];
}

// ---------------------------------------------------------------- pártalapítás és megszűnés

/** A pártkódokat tartalmazó összes oszlop (új párt kódja egyikben sem szerepelhet). */
function codeCols(us: UsState): string {
  const o = [us.cty.ex, us.cty.sh, us.cty.da, us.loc.t2.m, us.loc.sb.p]; for (const k of keys(us.cty.bs)) o.push(us.cty.bs[Number(k)].p); for (const c of us.loc.city) o.push(c.cs.p);
  for (const u of us.st) { o.push(u.so.p); for (const ch of u.leg) { o.push(ch.p); if (ch.nx) o.push(ch.nx.p); } }
  return o.join('');
}
/** Kitalált személy átléptetése egy másik pártba, a megadott áramlatba. */
function move(w: World, a: UsPerson, id: PartyId | '', cu: string | undefined, why: string[]): void {
  // tömeges átlépés: egyéni naplóbejegyzés nélkül (a párt szintjén egyetlen bejegyzés készül a létszámokkal)
  setParty(w, a.id, id, why, undefined, 1); setCurrent(w, a.id, cu);
  const us = usOf(w), of = SEATS.officeOf(us, a.id); if (of && kindOf(of) !== 'SU' && kindOf(of) !== 'SL' && SEATS.holder(us, of)?.p !== id) SEATS.setSeatParty(w, of, id); // a törvényhozó helyét és minden váró tételt a `setParty` és a `setCurrent` vezeti át
}
const PAL = ['#8b5fbf', '#2aa198', '#b58900', '#6c7a2e', '#a0522d', '#4b6f8f', '#c2549a', '#5f9e6e'] as const;

export interface NewParty { n: string; s: string; col?: string; pos: number[]; sty: number[]; from?: PartyId; cu?: string; only?: number; why: string[]; src?: 'sim' | 'user'; /** a fiktív világmodul pártja (types.ts: UsParty.fic) */ fic?: 1 }
/**
 * Új párt alapítása (kiválás esetén `from` és `cu`: a kiváló áramlat a régi pártban megszűnik, az újban alapító áramlat lesz; a kitalált tagjai átlépnek). Naplóz, `party` értesítést küld.
 * A kitalált tagok a lojalitásuk és a helyük biztonsága szerint követik az áramlatot; valós személy soha nem lép át. Ha az élő pártok száma elérte a korlátot (`canFound`), hibát dob.
 */
export function found(w: World, o: NewParty): UsParty {
  const us = usOf(w), x = ext(us); if (!canFound(us)) throw new Error('az élő pártok száma elérte a korlátot: ' + CAPS.parties);
  const old = o.from ? party(us, o.from) : undefined, c = old && o.cu ? old.cur.find((q) => q.id === o.cu && q.end === undefined) : undefined; if (o.cu && !c) throw new Error('a kiváló áramlat nem létezik: ' + o.cu);
  if (c && currents(old!).length < 2) throw new Error('a párt egyetlen áramlata nem válhat ki');
  const id = 'USA-u' + ++x.n, L = us.par, pos = unit4(o.pos), sty = unit4(o.sty);
  const cu = blank('a', 'alapító szárny', pos, sty, 1, w.day);
  const p: UsParty = { id, n: unique(o.n, L.map((q) => q.n), (i) => `${o.n} ${roman(i)}`), s: unique(o.s, L.map((q) => q.s), (i) => o.s + i), col: o.col ?? PAL[(x.n - 1) % PAL.length], ch: freeCh(us, codeCols(us)), eng: 0, real: 0, since: w.day, pos: r4s(pos), sty: r4s(sty), cur: [cu], org: 0, dis: 0, v: 0 };
  if (o.from) p.from = o.from; if (o.only !== undefined) p.only = o.only; if (o.fic) p.fic = 1;
  us.par.push(p); register(us, p); x.fed[id] = 1;
  const why = ['az áramlata önálló pártot alapított'], share = c ? c.wb : 0, idx = c ? old!.cur.indexOf(c) : -1; let nP = 0, nS = 0, head: Pid | undefined;
  us.st.forEach((u, st) => {
    if (o.only !== undefined && o.only !== st) return; const q = old && u.org[old.id];
    if (q && c) { const m = clamp01(q.c[idx] ?? 0), t = q.s * m * M.follow; u.org[id] = { s: r4(clamp(0.03 + t, 0.02, 0.95)), c: [1] }; q.s = r4(clamp(q.s - 0.6 * t, 0.02, 0.95)); }
    else if (isState(st) || o.only === st) u.org[id] = { s: 0.05, c: [1] };
  });
  if (c && old) {
    head = c.head; const rest = nearest(currents(old).filter((q) => q !== c), c.pos)!;
    // követett kitalált személyek: a vezető alak mindig, a többiek a lojalitás és a hely biztonsága szerint
    for (const a of PEOPLE(us)) {
      if (a.p !== old.id || !a.cu || currentNow(us, old.id, a.cu) !== c || (o.only !== undefined && a.st !== o.only)) continue;
      if (a.id !== head) { const m = a.of ? seatMargin(us, a.of) : 0, pr = clamp(0.95 - 0.6 * traits(a)[1] - 0.8 * m, 0.05, 0.9); if (!active(a) || rngFor(us, 'split', a.id, w.day).f() >= pr) continue; }
      move(w, a, id, 'a', why); nP++;
    }
    // tömörített tagállami helyek: a kiváló áramlat kitalált képviselőinek egy része, helyenként egyszeri sorsolással
    const named = new Set<string>(); for (const u of us.st) for (const ch of u.leg) for (const k of Object.keys(ch.h)) named.add(u.id + ch.k + k);
    us.st.forEach((u, st) => { for (const ch of [...u.leg]) for (let i = 0; i < ch.n; i++) {
      if (ch.p[i] !== old.ch || ch.c[i] === '.' || named.has(u.id + ch.k + i) || currentNow(us, old.id, ch.c[i]) !== c || (o.only !== undefined && o.only !== st)) continue;
      const of = OF.leg(st, ch.k, i); if (rngFor(us, 'split', of, w.day).f() >= M.follow) continue;
      SEATS.putSeat(w, of, p.ch, yearAt(ch.y, i), ch.o[i], { cu: 'a' }); nS++;
    } });
    endCurrent(w, old, c, rest);
    if (head) cu.head = head; p.v = r4(old.v * share * M.newV); old.v = r4(old.v - p.v);
    old.dis = r4(clamp01(old.dis + M.splitDis * share));
  }
  p.org = natOrg(us, p); if (old) old.org = natOrg(us, old);
  usLog(w, { k: 'party', lv: o.only !== undefined ? 'S' : 'F', t: old && c ? (head ? `Kiválás a pártból (${old.n}): {p0} vezetésével megalakult az új párt: ${p.n}.` : `Kiválás a pártból (${old.n}): megalakult az új párt: ${p.n}.`) : `Új párt alakult: ${p.n}.`, ...(head ? { a: [head] } : {}), ...(o.only !== undefined ? { u: us.st[o.only].id } : {}), p: [id, o.from], src: o.src ?? 'sim', wt: 0.85, why: o.why, fx: c ? [`${nP} nyilvántartott kitalált politikus és ${nS} tagállami képviselői hely került át`] : [] });
  count(w, c ? 'par.split' : 'par.new'); note(w, 'party', id);
  return p;
}
/** A hely biztonsága: a legutóbbi választási különbség (ha a hely tárolja), különben 0,1. */
function seatMargin(us: UsState, of: OfficeKey): number {
  const k = kindOf(of); if (k !== 'H' && k !== 'S') return 0.1;
  const s = k === 'H' ? us.fed.hou.find((q) => OF.house(q.st, q.d) === of) : us.fed.sen.find((q) => OF.sen(q.st, q.cl) === of); return clamp(Math.abs(s?.m ?? 0.1), 0, 0.6);
}

/**
 * Párt megszűnése vagy beolvadása. A valós tagok a dokumentált megjelölésükkel, frakción kívül ülnek tovább a megbízatásuk végéig.
 * A kitalált tagok a befogadó párt legközelebbi áramlatába kerülnek (befogadó nélkül függetlenek lesznek); a pártkód addig foglalt marad, amíg bármely oszlop tartalmazza.
 */
export function dissolve(w: World, id: PartyId, o: { into?: PartyId; why: string[] }): void {
  const us = usOf(w), x = ext(us), p = party(us, id); if (p.end !== undefined) return;
  const t = o.into ? party(us, o.into) : undefined; if (t && (t === p || t.end !== undefined)) throw new Error('a befogadó párt nem élő párt: ' + o.into);
  if (live(us).length < 3 && !t) throw new Error('az utolsó két párt egyike nem szűnhet meg befogadó nélkül');
  const map = new Map<string, string>(), L = currents(p);
  if (t) {
    const f = p.v + t.v > 0 ? clamp(p.v / (p.v + t.v), 0, 0.6) : 0.05, T = currents(t);
    for (const c of L) {
      const near = nearest(T, c.pos), wt = f * c.w; let q = near;
      // elég nagy és elég távoli belépő önálló áramlat marad az új pártjában, a többi a legközelebbi áramlatot erősíti
      if (!near || (wt >= 0.08 && dist(near.pos, c.pos) >= M.bornD && currents(t).length < CAPS.currents)) { const nm = nameFor(c.pos, t.pos)[0]; q = addCurrent(us, t, unique(nm, currents(t).map((y) => y.n), (i) => (i === 2 ? 'új ' + nm : `${i}. ${nm}`)), c.pos, c.sty, clamp(wt, 0.05, 0.6), w.day) ?? near; }
      else if (near) { near.wb += wt; near.w = r4(near.w + wt); near.nb = r4s(near.nb.map((v, a) => v + clamp01(wt / (near.w + 1e-6)) * 0.5 * (c.nb[a] - v))); fixWb(t); }
      if (q) map.set(c.id, q.id);
    }
    const S = currents(t), a = norm(S.map((c) => c.w)); S.forEach((c, i) => { c.w = r4(a[i]); });
  }
  // követett kitalált személyek (a visszavonultak is, hogy a párthivatkozásuk élő pártra mutasson)
  const why = [t ? 'a pártja beolvadt egy másik pártba' : 'a pártja megszűnt']; let nP = 0;
  for (const a of PEOPLE(us)) if (a.p === id) { const c = a.cu ? currentNow(us, id, a.cu)?.id : undefined; move(w, a, t ? t.id : '', t ? map.get(c ?? '') ?? drawCurrent(us, a.st, t.id, 0.5) : undefined, why); nP++; }
  // tömörített helyek: minden nem valós betöltő
  const to = t ? t.ch : '_', nS = recode(w, us, p.ch, to, (c) => (t ? map.get(currentNow(us, id, c)?.id ?? '') ?? '.' : '.'));
  p.end = w.day; if (t) p.into = t.id; for (const c of L) { c.end = w.day; delete c.head; }
  for (const u of us.st) { const q = u.org[id]; if (!q) continue; if (t && (t.only === undefined || t.only === us.st.indexOf(u))) { const z = u.org[t.id]; if (z) z.s = r4(clamp(z.s + 0.4 * q.s, 0.02, 0.95)); } delete u.org[id]; }
  if (t) { t.v = r4(t.v + p.v); t.org = natOrg(us, t); }
  delete x.w0[id]; delete x.fr[id]; delete x.fed[id]; if (x.vm) delete x.vm[id]; for (const m of [x.lo, x.mm]) for (const k of keys(m)) if (k.startsWith(id + '/')) delete m[k];
  usLog(w, { k: 'party', lv: p.only !== undefined ? 'S' : 'F', ...(p.only !== undefined ? { u: us.st[p.only].id } : {}), t: t ? `Beolvadás: ${p.n} → ${t.n}.` : p.real ? `Kikerült a követett pártok közül, mert a szimulációban már nincs tisztségviselője: ${p.n}.` : `Megszűnt a párt: ${p.n}.`, p: [id, t?.id], wt: 0.7, why: o.why, fx: [`${nP} nyilvántartott kitalált politikus és ${nS} tömörített hely került ${t ? 'a befogadó párthoz' : 'a függetlenekhez'}`] });
  count(w, t ? 'par.merge' : 'par.end'); note(w, 'party', id);
}
/**
 * A megszűnt párt kódjának cseréje a tömörített helyeken. Csak a szimulációban megválasztott (kitalált) betöltők helye változik: a kezdőnapi valós vagy nem dokumentált betöltőké
 * (a megválasztás éve 0 vagy a kezdőnap előtti; kamarában az `r` oszlop nem 0) a következő választásig megtartja a jelölését.
 */
function recode(w: World, us: UsState, from: string, to: string, cur: (c: string) => string): number {
  let n = 0; const y0 = yearOf(us.d0 - 1), sim = (y: string, i: number): boolean => yearAt(y, i) > y0;
  us.st.forEach((u, st) => {
    for (const ch of [...u.leg]) for (let i = 0; i < ch.n; i++) if (ch.p[i] === from && ch.r[i] === '0' && !isReal(ch.h[i])) { SEATS.putSeat(w, OF.leg(st, ch.k, i), to, yearAt(ch.y, i), ch.o[i], { cu: ch.c[i] === '.' ? '.' : cur(ch.c[i]), ...(ch.h[i] ? { h: ch.h[i] } : {}) }); n++; }
    // a megválasztott, de még nem hivatalban lévő kamara összetétele
    for (const ch of [...u.leg]) { const x = ch.nx; if (!x || !x.p.includes(from)) continue; let p = '', c = ''; for (let i = 0; i < x.p.length; i++) { const hit = x.p[i] === from && !isReal(x.h[i]); p += hit ? to : x.p[i]; c += hit && x.c[i] !== '.' ? cur(x.c[i]) : x.c[i]; } SEATS.electChamber(w, st, ch.k, { ...x, p, c }); }
  });
  // a többi oszlop egészben cserélhető; a névvel nyilvántartott kitalált tagok helye ekkorra már a saját pártjával egyezik, valós betöltő helye kimarad
  const swap = (x: { p: string; y: string }, of: (i: number) => OfficeKey): string => (x.p.includes(from) ? x.p.split('').map((c, i) => (c === from && sim(x.y, i) && !isReal(SEATS.holder(us, of(i))?.h ?? '') ? (n++, to) : c)).join('') : x.p);
  us.st.forEach((u, st) => { const p = swap(u.so, (i) => OF.st((['TR', 'AU', 'SP'] as const)[i], st)); if (p !== u.so.p) SEATS.putCol(w, 'so.p', { p, y: u.so.y, o: '' }, st); });
  for (const [f, k] of [['ex', 'CE'], ['sh', 'SH'], ['da', 'DA']] as const) { const x = { p: us.cty[f], y: us.cty.y[f], o: us.cty.o[f] }, p = swap(x, (i) => `${k}:${i}`); if (p !== x.p) SEATS.putCol(w, `cty.${f}`, { ...x, p }); }
  for (const k of keys(us.cty.bs)) { const x = us.cty.bs[Number(k)], p = swap(x, (i) => `CB:${k}-${i}`); if (p !== x.p) SEATS.putCol(w, 'cty.bs', { ...x, p }, Number(k)); }
  us.loc.city.forEach((c, k) => { const p = swap(c.cs, (i) => `CC:${k}-${i}`); if (p !== c.cs.p) SEATS.putCol(w, 'city.cs', { ...c.cs, p }, k); });
  // iskolaszékek: egyetlen összefűzött oszlop; a hely sorszámából az iskolakörzet a kezdőhelyek között felezéssel kereshető
  const boards = us.loc.sb; if (boards.p.includes(from)) {
    const m = D.schoolCount(), key = (i: number): OfficeKey => { let a = 0, b = m - 1; while (a < b) { const q = (a + b + 1) >> 1; if (SEATS.schoolOffset(q) <= i) a = q; else b = q - 1; } return `SB:${a}-${i - SEATS.schoolOffset(a)}`; };
    const p = swap(boards, key); if (p !== boards.p) SEATS.putCol(w, 'seat.p', { p, y: boards.y, o: boards.o });
  }
  const t = us.loc.t2, t2 = swap({ p: t.m, y: t.y }, (i) => `M:${us.loc.city.length + i}`); if (t2 !== t.m) SEATS.putCol(w, 't2.m', { p: t2, y: t.y, o: t.o });
  return n;
}

// ---------------------------------------------------------------- választások és hivatalba lépések

/** Lezárt verseny: a kitalált győztes és vesztes jelölt áramlatának lendülete a tisztség súlya szerint változik (helyi és törvényhozási helyeknél nem). */
function elected(w: World, key: string): void {
  const us = usOf(w), k = RUNG[kindOf(key)] ?? 0; if (k < 3) return;
  let race: UsRace | undefined; for (const q of us.el.races) if (q.of === key) { race = q; break; } if (!race) return;
  const s = [0, 0, 0, 0.01, 0.01, 0.03, 0.12][k];
  for (const c of race.c) { if (isReal(c.p) || !c.cu || !c.pa || c.g === undefined || !us.par.some((p) => p.id === c.pa)) continue; pushCurrent(w, c.pa, c.cu, { mom: c.w ? s : -0.5 * s }); }
}
/**
 * Lezárt választási nap: a pártok országos aránya, a vesztes nagy párt meghatározó áramlatának lendületvesztése és a másik párt felé tett (idővel visszarendeződő) programlépése,
 * mindkét nagy párt együttes visszaesésekor hitelvesztés. Az együtthatók modellfeltevések (mérce: a képviselőházi pártmediánok távolsága egy ciklus alatt jellemzően 0,03-nál kevesebbet mozdul).
 */
function cycle(w: World, key: string): void {
  const us = usOf(w), h = [...us.el.hist].reverse().find((q) => String(q.y) === key && !!(q.hv ?? q.pv)); if (!h || h.k === 'odd' || h.k === 'sp') return;
  const v = (h.hv ?? h.pv)!, top = majors(us), before = top.map((p) => p.v); for (const p of live(us)) p.v = r4(clamp01(v[p.id] ?? 0));
  const [a, b] = top, m = clamp(a.v - b.v, -0.3, 0.3), win = m >= 0 ? a : b, los = m >= 0 ? b : a, lead = (p: UsParty): UsCurrent | undefined => currents(p).sort((x, y) => y.w - x.w || (x.id < y.id ? -1 : 1))[0], cw = lead(win), cl = lead(los), g = Math.abs(m);
  if (cw) pushCurrent(w, win.id, cw.id, { mom: g }); if (cl) pushCurrent(w, los.id, cl.id, { mom: -1.5 * g });
  for (const c of currents(los)) c.pos = r4s(c.pos.map((x, i) => x + 0.3 * g * (win.pos[i] - los.pos[i])));
  top.forEach((p, i) => { const d = before[i] - p.v; if (d > 0.03 && before[0] + before[1] - a.v - b.v > 0.02) discredit(w, p.id, clamp(0.8 * d, 0, 0.1), [`országos szavazataránya egy ciklus alatt ${pct(before[i])}-ról ${pct(p.v)}-ra csökkent, miközben a két nagy párt együttes aránya is visszaesett`]); });
}
/** Új elnök: ha kitalált személy, az áramlata lendületet kap. */
function seated(w: World, key: string): void { if (key !== 'P') return; const us = usOf(w), a = us.ppl.a[us.fed.pres.h]; if (a && a.p && a.cu) pushCurrent(w, a.p, a.cu, { mom: 0.15 }); }

/** Régi vagy hiányos állapot pótlása. */
function load(w: World): void {
  const us = usOf(w); if (us.x?.parties || !us.par.length) return;
  us.x ??= {}; us.x.parties = { n: us.par.reduce((m, p) => Math.max(m, /^USA-u\d+$/.test(p.id) ? Number(p.id.slice(5)) : 0), 0), w0: {}, lo: {}, mm: {}, fr: {}, fed: {}, mg: {} };
  for (const p of live(us)) { register(us, p); us.x.parties.fed[p.id] = 1; }
}

on('init', 'parties', init); on('load', 'parties', load); on('month', 'parties', month); on('year', 'parties', year);
on('elected', 'parties', elected); on('cycle', 'parties', cycle); on('seated', 'parties', seated);

// ---------------------------------------------------------------- ellenőrzés
checker('parties:currents', (_w, us, bad) => {
  if (!us.par.length) return; if (!us.x?.parties) { bad('hiányzik a modul saját állapota'); return; }
  for (const p of us.par) {
    const L = currents(p); if (p.end === undefined && !L.length) bad(`${p.id}: nincs élő áramlat`);
    if (new Set(p.cur.map((c) => c.id)).size !== p.cur.length) bad(`${p.id}: ismétlődő áramlatjel`); if (p.cur.length > SLOTS) bad(`${p.id}: ${p.cur.length} tárolt áramlat`);
    if (L.length) for (const f of ['wb', 'wo', 'w'] as const) { let s = 0; for (const c of L) { s += c[f]; if (!(c[f] >= 0)) bad(`${p.id}/${c.id}: hibás súly (${f})`); } if (Math.abs(s - 1) > 0.005) bad(`${p.id}: a(z) ${f} súlyok összege ${s}`); }
    for (const c of p.cur) {
      if (c.pos.length !== 4 || c.sty.length !== 4 || c.nb.length !== 4 || c.reg.length !== DIVS) bad(`${p.id}/${c.id}: hibás vektorhossz`);
      if ([...c.pos, ...c.sty, ...c.nb].some((v) => !(v >= 0 && v <= 1)) || Math.abs(c.mom) > 1) bad(`${p.id}/${c.id}: tartományon kívüli érték`);
      if (c.head !== undefined && c.head.charCodeAt(0) !== 102) bad(`${p.id}/${c.id}: a vezető alak nem tárolt kitalált személy`);
    }
  }
});
checker('parties:org', (_w, us, bad) => {
  const by = new Map(us.par.map((p) => [p.id, p]));
  us.st.forEach((u, st) => { for (const id of Object.keys(u.org)) {
    const p = by.get(id), o = u.org[id]; if (!p || p.end !== undefined) { bad(`${u.id}: nem élő párt szervezete: ${id}`); continue; }
    if (p.only !== undefined && p.only !== st) bad(`${u.id}: területi párt a saját egységén kívül: ${id}`);
    if (!(o.s >= 0 && o.s <= 1)) bad(`${u.id}/${id}: hibás szervezettség`); if (o.c.length !== p.cur.length) bad(`${u.id}/${id}: az összetétel hossza ${o.c.length}, az áramlatoké ${p.cur.length}`);
    let s = 0; for (const c of o.c) s += c; if (Math.abs(s - 1) > 0.01) bad(`${u.id}/${id}: az összetétel összege ${s}`);
  } });
});
