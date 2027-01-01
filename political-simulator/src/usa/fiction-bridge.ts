/**
 * Híd a kitalált település lakói és a motor között: a motor személye (`UsPerson`) az első politikai lépéskor, pártválasztás, indulási döntés az iskolaszéktől az elnökségig, a települési szavazás a motor választói modelljével,
 * a választási időpontok és szabályok, valamint a motorbeli tisztségek visszavezetése a lakókra (terv: D 6.6, 8 „kifelé”, lead.md L7.1 és L8).
 *
 * Alapelvek:
 *  - A település tisztségeit a motor nem ismeri. Időpontjukat és szabályukat egy valós helyettes sor adja (`S.px`); ezt a sort a modul soha nem írja, és szövegben nem említi.
 *  - A településen túli tisztségért a lakó a motor saját versenyében indul (`open`, `mayRun`, `enter`, `enterNomination`): ugyanazok a szabályok, mint bárki másnál. A modul nem módosít országos hangulatot.
 *  - A motor személyét csak a people.ts függvényei írják. Hivatalba lépésre váró (`us.nx`) személyt ez a fájl nem vonultat vissza, és halálát sem írja be.
 *  - Valós személyről csak választási tény kerül szövegbe, a zárt mondatlistából (`REAL_LINES`). A döntés a hivatalban lévőnek csak a pártját és az újraindulását olvassa.
 *  - A játékos lakójáról a motor nem dönt: a személye a játékosé (`UsPerson.me`, `markMe`). A motor a játékos hivatalban lévő személyét magától is újraindítaná; mivel a településen a saját helyéért is csak a játékos indulhat,
 *    itt is a bejelentése kell hozzá (`S.re`), különben a jelentkezés zárása előtti napon visszalép (`ownSeat`). A párt még a kiválasztás előtti felkérésére is a játékos válaszol (`S.ask`, `askMe`): `fic-run` vállalja, `fic-quit`
 *    vagy a hallgatás a zárásig visszautasítja. A halandósága a motor halálozási táblájával itt sorsolódik (`mortal`), mert a motor a megjelölt személyt kihagyja.
 *  - A tartós állapot a lakó `pid`, `ek` és `run` mezője, és a játékos két nyilatkozata (`S.re`, `S.ask`); a számlálók az `S.c` `br.` kezdetű kulcsai.
 */
import type { PartyId, World } from '../world/types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp, dlog } from '../core/dmath.ts';
import { CAPS, UNKNOWN, type OfficeKey, type Pid, type UsPerson, type UsRace, type UsState } from './types.ts';
import { clamp, expit, keys, rngFor, softmax, usOf, yearOf } from './util.ts';
import { OF, RUNG, kindOf, levelOf, parseOffice, type OfficeKind } from './office.ts';
import { faceMap, planAt } from './plan.ts';
import { countyCols, faceCols, facesOf, legSeats, placeCol, stateChamberRow } from './data.ts';
import { electionDay, nextRegular, officeKind, raceRules, stNum, termStart } from './rules.ts';
import { bodySeats, exists, holder } from './seats.ts';
import { comeback, create, die, isReal, ownPos, person as personOf, retire, setHome, setMe, setParty, touch, yearRate } from './people.ts';
import { canFound, caucusWith, currents, dist, found, live, party, permAt, stateMix, statePos, viable, viableAt } from './parties.ts';
import { baseShare, baseline, demand, electorate, fitShift, question, resolve, secondRound, type VCand } from './voters.ts';
import { enter, incumbentRuns, joint, mayRun, open, primaryDates, raceOf, unitFor, valence, withdraw } from './race.ts';
import { stepNo } from './hooks.ts';
import { enterNomination, leaveNomination } from './primaries.ts';
import { T, ageOf, ficLog, getTie, idsOf, rawOf, resOf, runNo, wrote, inPublic, mayHold, num, numId, pct, posOf, signOf, station, styOf, trait, type Cand, type Ctx, type Env, type FicLogIn, type FicState, type Movement, type Res, type Rid, type SyncOut, type TownOffice } from './fiction-types.ts';
import { ELECTED, declare, realLine, townVotes, vacate, type TownLink, type TownRule } from './fiction-town.ts';

declare module './fiction-types.ts' {
  interface Res {
    /** a motor versenye (`P`: elnökjelölési küzdelem), amelyben a lakó a híd tudomása szerint indul; a verseny végén törlődik */
    run?: OfficeKey;
  }
  interface FicState {
    /** a verseny azonosítója (elnöknél `P@<év>`), amelyben a játékos lakója a saját motorbeli tisztségéért bejelentette az újraindulását */
    re?: string;
    /** a verseny azonosítója (elnöknél `P@<év>`), amelybe a pártja a játékos kiválasztása előtt jelöltnek vette fel a lakót, és a játékos még nem válaszolt */
    ask?: string;
  }
}

// ---------------------------------------------------------------- állandók (mind modellfeltevés; ahol nem áll más, nincs dokumentált mérce)
/** Ismertség a motorban a helyi ismertségből: alap és szorzó (terv D 6.6). */
const FAME0 = 0.02, FAME_KN = 0.18;
/**
 * Pártválasztás: az irányok távolságának súlya (D 6.6), a függetlenség hasznossága (egy 0,3 távolságra lévő, a szavazatok felét kapó párté), az áramlat választásának súlya. A párt helyi súlya (a megye várható szavazatarányának logaritmusa) a D 6.6 képletéhez az összekötéskor került: nélküle a két kis
 * országos párt ugyanakkora eséllyel vonzott tagot, mint a két nagy, és a közéletben tevékeny lakók közel fele az ő jelöltjük lett. A legkisebb arány az aránytalanul nagy büntetést zárja ki.
 */
const P_DIST = 6, P_IND = -2.5, CU_DIST = 6, P_LEAST = 0.002;
/** Pártváltás: távolság és lojalitás küszöbe (D 8), a szükséges előny az új párt javára, évi esély. */
const SH_DIST = 0.2, SH_LOY = 0.4, SH_GAIN = 0.05, SH_P = 0.25;
/**
 * Indulási döntés (D 6.6, a súlyok L7.1 szerint hangolva a teljes motorral, 8 × 25 és 4 × 25 éven; a terv értéke: WIN 0,8, küszöb 0,4 ± 0,3; az összekötéskor: WIN 0,4, küszöb 0,1): törekvés, a győzelmi esély logaritmusa, elégedetlenség a szolgáltatással vagy a politika irányával, a küszöb középértéke és szórása,
 * a friss vereség visszatartó ereje és időállandója (év), a legkisebb és legnagyobb életkor. Mérce: a polgármesteri versenyek 40–70%-ában, a többi helyi helynél 20–50%-ban több jelölt, legfeljebb 5%-ban sorsolt jelölt (feltevés, nem dokumentált adat).
 */
const AMB = 1.2, WIN = 0.33, CIV = 0.4, BAR = 0, BAR_SD = 0.3, LOSS = 0.4, LOSS_TAU = 2, AGE_LO = 21, AGE_HI = 72;
/**
 * A tisztségek vonzereje és az indulás saját költsége (a polgármesteri hely vonzereje 1); a kampány költségét a terület mérete adja hozzá (`C_SIZE`). Hangolva (L7.1, D 11.15): a tanács, az iskolaszék és a bíró vonzereje 0,1-del nőtt (előtte 0,5, 0,4 és 0,6).
 * A településen túli saját költség csak a tisztség szintjétől függ (`OWN0`, `OWN_R`), tisztségenkénti kivétel nélkül: a lakók túlsúlyát a magasabb helyeken a terület méretétől függő két tag (`C_SIZE`, `E_POOL`) fogja vissza, minden tisztségnél ugyanúgy. Modellfeltevés, dokumentált mérce nincs.
 */
const RANK: Readonly<Record<string, number>> = { FM: 1, FC: 0.6, FS: 0.5, FJ: 0.7, CB: 0.7, CE: 1.1, DA: 0.9, SL: 1.1, SU: 1.2, H: 1.6, D: 1.6, TR: 1.4, AU: 1.4, SP: 1.4, SS: 1.4, AG: 1.6, LG: 1.5, G: 2, S: 2, P: 2.4 };
const COST: Readonly<Record<string, number>> = { FM: 0.5, FC: 0.2, FS: 0.1, FJ: 0.3 };
/** A településen túl a saját költség egyetlen szabály szerint nő a tisztség szintjével (a motor lépcsőfoka, `RUNG`): alap és fokonkénti többlet. */
const OWN0 = 0.1, OWN_R = 0.38;
const ownCost = (g: string): number => COST[g] ?? OWN0 + OWN_R * (RUNG[g as OfficeKind] ?? 1);
/**
 * A kampány költsége a választókerület méretével nő: ennyi a választókorúak számának e-szeres növekedésére, a lakót ismerő kör (a település választói) méretétől számítva. Modellfeltevés: a nagyobb körzetben több, a lakót nem ismerő embert
 * kell elérni; dokumentált mérce az egyéni döntés súlyára nincs. Mérce a hatására: lakók a két tagállami kamara helyein legfeljebb a település népességarányának kétszereséig (feltevés).
 */
const C_SIZE = 0.28;
/**
 * A párt felkérése: ennyivel könnyebb a döntés, mint a saját kezdeményezésű indulás (a párt viseli a szervezés egy részét), és a hiányzó pályafok ilyenkor nem számít. A lakó ugyanazzal a mérlegeléssel dönt, mint az évi döntésben:
 * ha a felkéréssel sem éri el a küszöbét, visszalép. Modellfeltevés, dokumentált mérce nincs.
 */
const ASKED = 0.4;
/** A mostani tisztség kockáztatásának súlya, ha az idén nem jár le. */
const HOLD_SAFE = 0.5;
/**
 * A nagyobb területen több a vetélytárs, akiről a lakó még nem tud: a várható számuk a terület és a település méretarányának `E_POOL_X` hatványával nő, `E_POOL` szorzóval. A becsült esélyt osztja, a párton kívülinél is. Modellfeltevés, dokumentált mérce nincs.
 */
const E_POOL = 0.1, E_POOL_X = 0.5;
/** Becsült esély: a helyi hasznosság tagjai (a fiction-town.ts szavazási súlyaival azonos rend) és skálája; a hivatalban lévő többlete, a pártjelölés skálája, a hiányzó pályafokok ára (hangolva, előtte 0,9), a legkisebb esély; elnökjelöltségre csak az a fok felett gondol, amelytől a motor saját mezőnye is választ (primaries.ts: bench). */
const E_KN = 0.8, E_TR = 0.5, E_INC = 0.2, E_SC = 0.3, E_GEN = 0.22, E_Q = 1.2, E_PRIM = 0.55, E_NOM = 0.35, E_GAP = 1.6, E_MIN = 0.002, PRES_RUNG = 4;
/** Jelentkezési határidő a motor versenyeiben: ennyi nappal az előválasztás, illetve előválasztás nélkül a választás előtt; ennél korábban nem nyitható verseny (a motor 14 hónapos előretekintése). */
const LATE_PRIM = 14, LATE_GEN = 60, AHEAD = 425;
/** Tömegesen eldöntött megyei hely, amelyet névvel ismert valós személy tölt be: ide a modul nem nyit versenyt (p0-report.md 6. szakasz: ez az eset nincs kipróbálva). */
const COUNTY_KINDS = new Set<OfficeKind>(['CB', 'CE', 'DA', 'SH']);
/** A nyolc évnél régebbi vereség már nem számít (év). */
const LOSS_MAX = 8;

const HU: Partial<Record<OfficeKind, string>> = { CB: 'a megyei testület tagja', CE: 'megyei vezető', DA: 'megyei ügyész', SH: 'megyei seriff', SL: 'tagállami alsóházi képviselő', SU: 'tagállami felsőházi képviselő', H: 'szövetségi képviselő', D: 'szövetségi küldött', TR: 'tagállami pénzügyi vezető', AU: 'tagállami számvevő', SP: 'tagállami tanügyi vezető', SS: 'tagállami államtitkár', AG: 'tagállami főügyész', LG: 'kormányzóhelyettes', G: 'kormányzó', S: 'szövetségi szenátor', P: 'elnök', VP: 'alelnök', M: 'polgármester', CC: 'városi tanácstag', SB: 'iskolaszéki tag', C: 'a szövetségi kormány tagja', J: 'legfelső bírósági bíró' };
/** A motor tisztségének magyar megnevezése (hely nélkül). */
export const engineOfficeHu = (of: OfficeKey): string => HU[kindOf(of)] ?? 'közhivatal';

// ---------------------------------------------------------------- segédek
const bump = (S: FicState, k: string): void => { S.c[k] = (S.c[k] ?? 0) + 1; };
const log = (S: FicState, day: number, x: Omit<FicLogIn, 'd'>): boolean => ficLog(S, { d: day, ...x });
const hostSt = (S: FicState): number => countyCols().st[S.o.host];
/** A lakó tagállama és megyéje: helyben a befogadó megye, másutt a város (fő) megyéje. */
const homeOf = (S: FicState, r: Res): [number, number] => (r.loc < 0 ? [hostSt(S), S.o.host] : [placeCol('st')[r.loc], placeCol('cty')[r.loc]]);
const own = (us: UsState, r: Res): UsPerson | undefined => (r.pid === undefined ? undefined : personOf(us, r.pid));
/** A lakók személyazonosítói. */
const pidsOf = (S: FicState): Set<Pid> => { const o = new Set<Pid>(); for (const r of resOf(S)) if (r.pid !== undefined) o.add(r.pid); return o; };
/** Futó versenyben álló jelölt-e, és melyik versenyben (elnökjelölési küzdelem és elektori eljárás: `P`). Csak a `who` személyeire felel: a motor versenyeiben sok száz más jelölt áll. */
function standing(us: UsState, day: number, who: ReadonlySet<Pid>): Map<Pid, OfficeKey> {
  const o = new Map<Pid, OfficeKey>(), set = (p: Pid | undefined, of: OfficeKey): void => { if (p && who.has(p)) o.set(p, of); }; if (!who.size) return o;
  for (const n of us.el.nom) { if (n.stg !== 'done') for (const c of n.c) if (c.out === undefined) set(c.p, 'P'); if (n.stg !== 'done' || day <= electionDay(n.y)) { set(n.nom, 'P'); set(n.vp, 'P'); } }
  if (us.el.ec && us.el.ec.stg !== 'done') for (const t of us.el.ec.tk) { set(t.p, 'P'); set(t.vp, 'P'); }
  for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (who.has(c.p) && c.out === undefined && (r.stg === 'field' || r.stg === 'prim' || c.w === 1)) o.set(c.p, r.of); return o;
}
const awaiting = (us: UsState, pid: Pid): boolean => us.nx.some((e) => e.h === pid);
/** A hivatalba lépésre várók halmaza egy bejáráshoz (januárban több ezer sor). */
const waiters = (us: UsState): ReadonlySet<Pid> => { const o = new Set<Pid>(); for (const e of us.nx) if (e.h) o.add(e.h); return o; };
const seatsOf = (S: FicState, rid: Rid): TownOffice[] => idsOf(S.of).filter((o) => S.of[o].h === rid);
/** A lakó helyi jelöltségének törlése (magasabb tisztségért indul, vagy oda került). */
function dropTown(S: FicState, rid: Rid): void { for (const o of keys(S.cd)) if (S.cd[o].some((k) => k.r === rid)) { S.cd[o] = S.cd[o].filter((k) => k.r !== rid); if (!S.cd[o].length) delete S.cd[o]; } }

// ---------------------------------------------------------------- helyettes sorok: időpontok és szabályok
/**
 * A települési tisztség helyettes sora: polgármester és bíró a polgármesteré, tanácsi hely a tanácsé, iskolaszéki hely a megye iskolakörzetéé (ennek híján, vagy ha ott nem választják, a tanácsé).
 * A kinevezett tisztségeknek (rendőrfőnök, igazgató) nincs választásuk: hiba.
 */
export function proxyOf(S: FicState, us: UsState, of: TownOffice): OfficeKey {
  void us; const g = of.slice(0, 2), k = Number(of.slice(3)); if (g === 'FM' || g === 'FJ') return OF.mayor(S.px.pl);
  if (g === 'FC') return OF.council(S.px.pl, k); if (g === 'FS') return S.px.sd >= 0 ? OF.school(S.px.sd, k) : OF.council(S.px.pl, k); throw new Error('nem választott települési tisztség: ' + of);
}
const proxyAt = (w: World, S: FicState, of: TownOffice): OfficeKey => { const p = proxyOf(S, usOf(w), of); return of[1] === 'S' && S.px.sd >= 0 && officeKind(w, p) !== 'el' ? OF.council(S.px.pl, Number(of.slice(3))) : p; };
/** Az `after` utáni első rendes választás napja és a megbízás kezdete; 0, ha nincs ilyen. */
export function nextTown(w: World, S: FicState, of: TownOffice, after: number): { day: number; start: number } {
  if (!ELECTED.includes(of)) return { day: 0, start: 0 }; const p = proxyAt(w, S, of), day = nextRegular(w, p, after); return day > 0 ? { day, start: Math.max(termStart(w, p, day), day + 1) } : { day: 0, start: 0 };
}
/** A tisztség választási szabálya a helyettes sorból. Az iskolaszék helyettes körzet nélkül mindig pártonkívüli. */
export function townRule(w: World, S: FicState, of: TownOffice): TownRule {
  if (!ELECTED.includes(of)) return { part: false, prim: false }; const p = proxyAt(w, S, of), x = raceRules(w, p), part = x.partisan && !(of[1] === 'S' && kindOf(p) !== 'SB');
  return { part, prim: part && (x.prim === 'closed' || x.prim === 'semi' || x.prim === 'open'), recall: stNum(w, hostSt(S), 'recall') === 1 };
}

// ---------------------------------------------------------------- körzetek
interface Dist { cd: number; su: number; sl: number }
/** Egy térképlap körzetei a megadott napon érvényes beosztás szerint. `cd` 0: a beosztásnak nincsenek határai. */
function atFace(us: UsState, st: number, face: number, day: number): Dist {
  const F = faceCols(), i = facesOf('st', st).indexOf(face), m = faceMap(us, planAt(us, day), st), cd = i >= 0 ? m.d1[i] ?? 0 : 0; return { cd, su: F.su[face] ?? -1, sl: F.sl[face] ?? -1 };
}
/** A település kongresszusi és törvényhozási körzete ma (`px.face`); a kongresszusi körzet új beosztás után változhat, ezért nem tároljuk. */
export function districts(w: World, S: FicState): Dist { return atFace(usOf(w), hostSt(S), S.px.face, w.day); }
/** Egy megye legnépesebb lapja (a településen kívül élő lakók körzeteihez). */
function mainFace(cty: number): number { const F = faceCols(); let b = -1, v = -1; for (const f of facesOf('cty', cty)) if (F.pop20[f] > v) { v = F.pop20[f]; b = f; } return b; }

// ---------------------------------------------------------------- pártválasztás és a motor személye
/** A lakó átlagos kapcsolata a párt településbeli tagjaihoz (0, ha nincs ismert tag). */
function memberTie(us: UsState, S: FicState, rid: Rid, pa: PartyId): number { let s = 0, n = 0; const ids = idsOf(S.r), R = resOf(S); for (let k = 0; k < R.length; k++) if (R[k].pid !== undefined && ids[k] !== rid && own(us, R[k])?.p === pa) { s += getTie(S, rid, ids[k]); n++; } return n ? s / n : 0; }
/** A pártok helyi súlya: a megye várható szavazatarányainak logaritmusa. */
const weightOf = (w: World, cty: number, L: readonly PartyId[]): number[] => { const s = baseShare(w, 'cty:' + cty, L); return L.map((_, i) => dlog(Math.max(P_LEAST, s[i]))); };
/** A lakó pártja: helyi lista tagjáé a listáé; különben sorsolás az irányok távolsága, a tagokhoz fűződő kapcsolatok és a pártok helyi súlya szerint, vagy függetlenség. A sorsolás kulcsa a lakó, ezért az előtörténetben és később azonos. */
export function choosePart(w: World, S: FicState, rid: Rid): { p: PartyId | ''; d: number; tie: number } {
  const us = usOf(w), r = S.r[rid], st = homeOf(S, r)[0], pos = posOf(us, r), m = S.mv.find((x) => x.m.includes(rid)); if (m) return { p: m.pa ?? '', d: 0, tie: 0 };
  const L = viable(w, st), t = L.map((p) => memberTie(us, S, rid, p)), d = L.map((p) => dist(pos, statePos(us, st, p))), z = weightOf(w, homeOf(S, r)[1], L), q = softmax([...L.map((_, i) => t[i] - P_DIST * d[i] + z[i]), P_IND]); let u = rngFor(us, 'fic:party', rid).f(), i = 0; while (i < q.length - 1 && u >= q[i]) u -= q[i++];
  return i < L.length ? { p: L[i], d: d[i], tie: t[i] } : { p: '', d: 0, tie: 0 };
}
/** Az áramlat a tagállami szervezet összetétele és az irányok közelsége szerint; áramlat nélküli pártnál üres. */
function chooseCurrent(us: UsState, rid: Rid, st: number, pa: PartyId, pos: readonly number[]): string | undefined {
  const P = party(us, pa), mix = stateMix(us, st, pa), L = currents(P); if (!L.length) return undefined; const q = softmax(L.map((c) => dlog(Math.max(1e-4, mix[P.cur.indexOf(c)] ?? 0)) - CU_DIST * dist(pos, c.pos)));
  let u = rngFor(us, 'fic:current', rid).f(), i = 0; while (i < q.length - 1 && u >= q[i]) u -= q[i++]; return L[i].id;
}
/**
 * A lakó személye a motorban; az első politikai lépéskor készül el, a 14 vonásjel változatlan átadásával és a `fic` jelöléssel. Visszavonult személynél visszatérés a közéletbe.
 * `null`: a lakó nem vállalhat közéleti pályát (kiskorú, elhunyt), vagy a neve időközben egy valós személyé.
 */
export function person(w: World, S: FicState, rid: Rid): Pid | null {
  const us = usOf(w); if (mayHold(S, rid, 'pid', w.day) !== null) return null; const r = S.r[rid], had = own(us, r);
  if (had) { if (had.dead !== undefined) return null; if (had.out !== undefined) { comeback(w, had.id); delete r.pv; bump(S, 'br.back'); } if (rid === S.me && had.me !== 1) markMe(w, S); return had.id; }
  if (r.o.length !== 7) { const R = rngFor(us, 'fic:pos', rid); let s = ''; for (let i = 0; i < 7; i++) s += signOf(R.n(0.5, 0.12)); r.o = s; } // irány nélkül maradt lakó: a felnőttkori sorsolás képlete, semleges középpel
  const [st, home] = homeOf(S, r), c = choosePart(w, S, rid), pos = posOf(us, r), cu = c.p === '' ? undefined : chooseCurrent(us, rid, st, c.p, pos), cau = c.p === '' ? caucusWith(us, '', pos) : '';
  const p = create(w, { st, party: c.p, home, name: r.n, sx: r.sx, b: yearOf(r.b), g: r.g.slice(0, 7) + r.o, fame: FAME0 + FAME_KN * r.kn * r.kn, fic: 1, key: 'fic/' + rid, lk: '~c:fic/' + rid, ...(cu ? { cu } : {}), ...(cau ? { cau } : {}) });
  if (!p) { bump(S, 'br.name'); return null; } r.pid = p.id; wrote(); bump(S, 'br.person'); if (rid === S.me) markMe(w, S);
  if (w.day > S.d0 && c.d > 0) log(S, w.day, { k: 'party', t: '{r0} pártot választott.', why: [`iránya ${num(c.d, 2)} távolságra van a párt tagállami irányától`, `kapcsolata a párt helyi tagjaival átlagosan ${num(c.tie, 2)}`], r: [rid], wt: 0.1 + r.kn });
  return p.id;
}
/**
 * A játékos jelölése a motorban: a kiválasztott lakó élő személyéé; személy nélküli, elhunyt vagy hiányzó lakónál a modul korábbi jelölése megszűnik. Más, nem a modulhoz tartozó megjelölt személyt csak új jelölés vált fel.
 * Hívja: a saját lakó kiválasztása (fiction-cmd.ts), a személy létrehozása és a haláleset (`syncPeople`).
 */
export function markMe(w: World, S: FicState): void {
  const us = usOf(w), r = S.me === undefined || !Object.hasOwn(S.r, S.me) ? undefined : S.r[S.me], p = r && own(us, r); if (p && p.dead === undefined) { if (p.me !== 1) setMe(w, p.id); return; }
  for (const i in us.ppl.a) if (us.ppl.a[i].me === 1 && us.ppl.a[i].fic === 1) { setMe(w, null); return; }
}
/** A közéletben tevékeny lakók személyeinek létrehozása (a felépítés végén hívandó). */
export function enlist(w: World, S: FicState): Pid[] { const us = usOf(w), o: Pid[] = []; for (const i of [...idsOf(S.r)]) { const r = S.r[i]; if (r.pid !== undefined || r.st === 's' || !inPublic(us, S, i)) continue; const p = person(w, S, i); if (p) o.push(p); } return o; }
/** Távozás a közéletből. Hivatalba lépésre váró személynél nem lehetséges (L8.2): a hívó a beiktatás után ismételheti meg. Versenyéből visszalép. */
export function leavePublic(w: World, S: FicState, rid: Rid, why: string[]): string | null {
  const us = usOf(w), r = S.r[rid], p = r && own(us, r); if (!p || p.dead !== undefined) return 'A lakónak nincs közéleti pályája.'; if (awaiting(us, p.id)) return 'Megválasztott, hivatalba lépésre váró lakó nem vonulhat vissza.';
  const at = standing(us, w.day, new Set([p.id])).get(p.id); if (at === 'P') return 'Elnökjelölési küzdelemben álló lakó nem vonulhat vissza.'; const q = at && raceOf(us, at); if (q && q.stg !== 'field' && q.stg !== 'gen') return 'Eldöntés alatt álló versenyből nem lehet kilépni.';
  if (q) withdraw(w, q, p.id, why); retire(w, p.id, why); delete r.run; r.pv = w.day; dropTown(S, rid); bump(S, 'br.out'); return null;
}

// ---------------------------------------------------------------- a települési szavazás
/**
 * A települési szavazás a motor választói modelljével (`Env.vote`). A jelölt hasznossága: a modul tagjai (`TownVote.v`, fiction-town.ts: townVotes) és a motor szerinti többlet (`valence`: hivatalban lét, jelölti erő, pénz, kampány);
 * az irány illeszkedését és a megye pártállását a `resolve` számolja. A versenytárgy csak a számítás idejére létezik. Pártonkívüli tisztségnél – mint a motor ilyen versenyeiben – a jelölt saját kötődése a számítás bemenete,
 * ezért a település politikai eltérése is itt kerül hozzá. `…/p:<párt>` kulcsnál a párt zárt előválasztása.
 */
export function liveVote(w: World, S: FicState): Env['vote'] {
  return (of, c, key, day) => {
    const us = usOf(w), u = `cty:${S.o.host}` as const, at = key.indexOf('/p:'), pa = at > 0 ? key.slice(at + 3) : '', rr = raceRules(w, proxyAt(w, S, of)), free = !pa && !townRule(w, S, of).part, T1 = us.env.top;
    const P = c.map((x) => { const r = S.r[x.id]; return r && own(us, r); }), side = c.map((x, i): PartyId | '' => (x.pa === '' && free ? P[i]?.p ?? '' : x.pa));
    const race: UsRace = { id: key, of: OF.mayor(S.px.pl), lv: 'L', st: hostSt(S), u, day, stg: pa ? 'prim' : 'gen', c: c.map((x, i) => ({ p: P[i]?.id ?? x.id, pa: side[i], q: P[i]?.q ?? 0, m: S.cd[of]?.find((k) => k.r === x.id)?.m ?? 0, w: 1 as const, ...(x.inc ? { inc: 1 as const } : {}) })) };
    const V = c.map((x, i): VCand => { const dl = x.pa === '' && free ? (side[i] === T1[0] ? 0.5 : side[i] === T1[1] ? -0.5 : 0) * S.z.dl : 0, o: VCand = { pa: side[i], v: x.v + dl + valence(w, race, race.c[i], pa ? 'prim' : 'gen').v }; if (x.pos) o.pos = x.pos; const cu = P[i]?.cu; if (cu && side[i] === P[i]!.p) o.cu = cu; return o; });
    if (pa) { const v = resolve(w, u, V, { kind: 'prim', sys: 'plur', day, party: pa, open: 0, key }); return { s: v.s, to: v.to }; }
    const v = resolve(w, u, V, { kind: 'local', sys: rr.gen === 'pr' ? 'plur' : rr.gen, day, key }), s = v.s; v.to = sameDay(w, u, day, v.to); if (V.length < 3 || !(rr.gen === 'runoff' || rr.gen === 'jungle' || rr.gen === 'top2')) return { s, to: v.to };
    // többségi rendszer: a második forduló ugyanaznap, azonnali fordulóként dől el (a motor egyszerűsítése rövid határidőnél); a kiesettek aránya 0
    const o = s.map((_, i) => i).sort((a, b) => s[b] - s[a] || a - b); if (rr.gen !== 'top2' && s[o[0]] >= rr.runoffThr / 100) return { s, to: v.to }; return { s: secondRound(s, V.map((x) => x.pos ?? null), o[0], o[1]), to: v.to };
  };
}
/** Országos választással egy napon tartott helyi választás részvétele: a helyi becslés a két választásfajta várható részvételének arányával szorozva (mint a race.ts elnökválasztási napja). Ma a három befogadó megye egyikében sincs ilyen nap; szabályváltozás hozhat. */
function sameDay(w: World, u: `cty:${number}`, day: number, to: number): number { const y = ymd(day).y; if (y % 2 !== 0 || day !== electionDay(y)) return to; const T = usOf(w).env.top, a = baseline(w, u, T, y % 4 === 0 ? 'pres' : 'mid').to, b = baseline(w, u, T, 'local').to; return b > 0 ? Math.min(0.98, (to * a) / b) : to; }
/** A települési szavazás jelöltlistából: a modul tagjaival együtt (build.md 3, P6). Az eredmény azonos azzal, amit a választási nap az `env.vote` útján kap. */
export function townVote(w: World, S: FicState, of: TownOffice, c: Cand[], key: string, day: number): { s: number[]; to: number } {
  const t = ymd(day), x = { us: usOf(w), S, day, y: t.y, m: t.m, pre: false, town: { rule: (o: TownOffice) => townRule(w, S, o) } } as unknown as Ctx; return liveVote(w, S)(of, townVotes(x, of, c, key), key, day);
}
/** Kapcsolódás a település közéletéhez (fiction-town.ts: `Ctx.town`); az új lakó függvényét az összekötő teszi hozzá. Az előtörténetben (`pre`) személy nem készül, a párt a későbbi
 * sorsolással azonos választás, a népszavazás pedig a modul saját, semleges módján dől el (a megye élő szavazói a kezdőnapéi, nem az akkoriak). Az előtörténet egyetlen kapcsolódást használ végig: személy és párttag még nincs, ezért a lakó választása nem változik, és megőrizhető. */
export function townLink(w: World, pre = false): TownLink {
  const us = usOf(w), memo = new Map<Rid, PartyId | ''>(), early = (S: FicState, rid: Rid): PartyId | '' => { const m = S.mv.find((x) => x.m.includes(rid)); if (m) return m.pa ?? ''; let p = memo.get(rid); if (p === undefined) memo.set(rid, (p = choosePart(w, S, rid).p)); return p; };
  return {
    enrol: (c, rid) => { if (c.pre) return null; const r = c.S.r[rid], p0 = r && own(us, r); if (p0 && (standing(us, w.day, new Set([p0.id])).has(p0.id) || awaiting(us, p0.id))) return 'A lakó már más versenyben indul, vagy hivatalba lépésre vár.'; return person(w, c.S, rid) === null ? 'A lakó nem vállalhat közéleti pályát.' : null; },
    partyOf: (c, rid) => { const r = c.S.r[rid]; return !r ? '' : r.pid !== undefined ? own(us, r)?.p ?? '' : c.pre && mayHold(c.S, rid, 'pid', c.day) === null ? early(c.S, rid) : ''; },
    rule: (of) => townRule(w, us.x!.fiction!, of),
    ...(pre ? {} : { ask: (c, q) => question(w, 'cty:' + c.S.o.host, q) }),
    parties: (c) => { const st = hostSt(c.S); return live(us).filter((p) => p.only === undefined || p.only === st).map((p) => ({ id: p.id, pos: statePos(us, st, p.id) })); },
    foundState: (c, m) => (c.pre ? '' : raiseParty(w, c.S, m)),
    reach: (c, m, spread) => listReach(w, c.S, m, spread),
  };
}
/** Egy új tagállami erő aránya ott, ahol a szervezete már teljesen kiépült, mielőtt a kereslet, a választási rend és az irány illeszkedése módosítaná; a helyi siker ekkora részben jelent szavazatot a saját településen (modellfeltevés, dokumentált mérce nincs). */
const LR_BASE = 0.08, LR_HOME = 0.5;
/**
 * Egy helyi lista várható támogatottsága a település két tagállami törvényhozási körzetében (a kedvezőbbikben), és a jelöltállításhoz szükséges szint. A településen kívüli rész a kiépült szervezettől (`spread`, 0…1), a harmadik erő iránti
 * országos kereslettől (`demand`), a tagállami választási rend megengedő voltától (`permAt`) és attól függ, mennyire áll közelebb a lista iránya a körzet választóihoz, mint a két nagy párté; a küszöb a tagállam jelöltállítási szabálya (`access`).
 */
export function listReach(w: World, S: FicState, m: Movement, spread: number): { has: number; need: number } {
  const us = usOf(w), st = hostSt(S), d = districts(w, S), T2 = us.env.top, n = ELECTED.filter((o) => m.m.includes(S.of[o]?.h)).length / ELECTED.length, home = electorate(w, 'cty:' + S.o.host) * S.z.sh, out = LR_BASE * dexp(demand(us)) * (1 + permAt(w, st)) * spread; let has = 0;
  for (const k of ['L', 'U'] as const) { const row = stateChamberRow(st, k), at = k === 'U' ? d.su : d.sl, i = row >= 0 && at >= 0 ? legSeats(row).findIndex((s) => s.district === at) : -1; if (i < 0) continue; const u = unitFor(OF.leg(st, k, i)), q = Math.min(1, home / Math.max(1, electorate(w, u))), b = baseShare(w, u, T2), fit = T2.reduce((s, p, j) => s + b[j] * dexp(fitShift(w, u, p, m.pos)), 0); has = Math.max(has, q * LR_HOME * n + (1 - q) * out * fit); }
  return { has, need: viableAt(stNum(w, st, 'access')) };
}
/** Helyi listából tagállami párt; a tagok a motor személyeiként lépnek át. '' ha a pártok száma elérte a korlátot. */
function raiseParty(w: World, S: FicState, m: Movement): PartyId | '' {
  const us = usOf(w); if (!canFound(us)) return ''; const ids = m.m.filter((i) => mayHold(S, i, 'pid', w.day) === null), sty = [0, 0, 0]; if (!ids.length) return ''; for (const i of ids) styOf(us, S.r[i]).forEach((v, k) => { sty[k] += v / ids.length; });
  const top = us.env.top.map((p) => party(us, p).sty[3]), p = found(w, { n: m.n, s: m.n.split(' ').map((x) => x[0]).join('').toUpperCase(), pos: m.pos.slice(0, 4), sty: [...sty, (top[0] + top[1]) / 2], only: hostSt(S), why: [`${ids.length} helyi tag és ${ELECTED.filter((o) => m.m.includes(S.of[o]?.h)).length} települési tisztség után`], fic: 1 });
  for (const e of us.log.e) if (e.d === w.day && e.p?.includes(p.id)) e.u = 'fic:' + S.id; // az alapítás bejegyzése a modulé (D 10.2)
  for (const i of ids) { const q = person(w, S, i); if (q) setParty(w, q, p.id, ['1 helyi listából alakult párt tagja'], undefined, 1); } return p.id;
}

// ---------------------------------------------------------------- indulás a motor versenyeiben
/** Felvehető-e még jelölt: jelöltállításkor; előválasztás nélküli tisztségnél (a motor ezt azonnal az általános szakaszba teszi) a választás előtti határidőig. */
const enterable = (w: World, r: UsRace): boolean => (r.stg === 'field' ? (r.pd ?? r.day - LATE_GEN) > w.day : r.stg === 'gen' && raceRules(w, r.of).prim === 'none' && r.day - w.day >= LATE_GEN);
/** Megnyitható-e a tisztség következő rendes választása úgy, hogy a jelentkezésre van idő; a nap, vagy 0. */
function openDay(w: World, of: OfficeKey): number {
  const day = nextRegular(w, of, w.day), n = day - w.day; if (!(day > 0) || n < LATE_GEN || n > AHEAD) return 0; if (raceRules(w, of).prim === 'none') return day;
  const d = primaryDates(w, parseSt(of), yearOf(day)).d, pd = d > 0 && d <= day - 21 ? d : day - 42; return pd - w.day >= LATE_PRIM ? day : 0; // a motor ugyanígy rendeli a versenyhez az előválasztás napját
}
const parseSt = (of: OfficeKey): number => { const r = parseOffice(of); return r.st >= 0 ? r.st : r.k === 'M' || r.k === 'CC' ? placeCol('st')[r.i] : COUNTY_KINDS.has(r.k) ? countyCols().st[r.i] : -1; };
const realSeat = (us: UsState, of: OfficeKey): boolean => COUNTY_KINDS.has(kindOf(of)) && exists(us, of) && isReal(holder(us, of)?.h);
/** `mayRun` az állapot módosítása nélkül: személy nélküli lakónál ideiglenes személlyel; `skip`: a lakó saját helyéért futó versenye, amelyből az új indulásakor kilépne. */
function allowed(w: World, S: FicState, rid: Rid, of: OfficeKey, day: number, skip?: UsRace): boolean {
  const us = usOf(w), r = S.r[rid], p = own(us, r); if (p && p.out === undefined && !skip) return mayRun(w, p.id, of, day); const [st, home] = homeOf(S, r), id = p?.id ?? 'f-', q: UsPerson = { id, n: r.n, sx: r.sx, b: yearOf(r.b), g: '', st: p?.st ?? st, home: p?.home ?? home, p: '', car: [], fame: 0, q: 0 };
  return mayRun({ ...w, us: { ...us, ppl: { ...us.ppl, a: { [id]: q } }, el: { ...us.el, races: skip ? us.el.races.filter((x) => x !== skip) : us.el.races } } }, id, of, day);
}
/** Visszalépett-e már a személy ebből a versenyből. A motor ugyanabba a versenybe kétszer nem vesz fel senkit, ezért a visszalépés az adott választásra végleges. */
const left = (race: { c: { p: Pid; out?: number }[] }, pid: Pid): boolean => race.c.some((c) => c.p === pid && c.out !== undefined), LEFT = 'Ebből a versenyből a lakó már visszalépett; a következő választáson indulhat újra.';
/**
 * Indulás a motor versenyében (megyétől az elnökségig). `null` = sikerült, különben magyar szöveg és változatlan állapot: minden feltétel a verseny megnyitása és a személy létrehozása előtt dől el.
 * Kivétel nincs a határidő alól: a jelentkezés zárása után a következő választásig várni kell. Ha a követett versenyek tára megtelt (`open` → `null`), a lakó ezúttal nem indul, és ezt a krónika is rögzíti.
 */
export function enterRace(w: World, S: FicState, rid: Rid, of: OfficeKey): string | null {
  const us = usOf(w), no = mayHold(S, rid, 'cand', w.day); if (no) return no; const k = /^[A-Z]+(:|$)/.test(of) && of[0] !== 'F' ? kindOf(of) : undefined; if (!k || !(k in RUNG)) return 'Ismeretlen vagy települési tisztség: ' + of;
  const r = S.r[rid], p = own(us, r), at = p && standing(us, w.day, new Set([p.id])).get(p.id); if (p?.dead !== undefined) return 'A lakó nem indulhat.'; if (rid === S.me && r.ek === of && p?.me === 1) return stay(w, S, rid, r, p, of); if (at === of) return rid === S.me && p && S.ask === asked(w, p, of)?.id ? consent(w, S, rid, r, of) : 'A lakó már jelölt ebben a versenyben.';
  if (of === 'P') return enterPres(w, S, rid); if (k === 'VP' || officeKind(w, of) !== 'el') return 'Erre a tisztségre nem választással lehet kerülni.'; if (r.ek === of) return 'A lakó már ezt a tisztséget viseli; az újraindulásáról a megbízatása végén dönt.';
  if (us.on !== 1 && levelOf(of) === 'F') return 'A szövetségi választások szünetelnek.'; if (k === 'LG' && joint(w, parseSt(of))) return 'Ezért a tisztségért nem lehet önállóan indulni.'; if (realSeat(us, of)) return 'Erre a helyre ebben a ciklusban nem követhető verseny.';
  const had = raceOf(us, of), day = had ? had.day : openDay(w, of); if (!day || (had && !enterable(w, had))) return 'A jelentkezés erre a választásra lezárult; a következő választáson lehet indulni.'; if (had && p && left(had, p.id)) return LEFT;
  const mine = at !== undefined && at === r.ek && RUNG[kindOf(at)] < RUNG[k] ? raceOf(us, at) : undefined, skip = mine?.stg === 'field' ? mine : undefined; if (!allowed(w, S, rid, of, day, skip)) return 'A lakó nem felel meg az indulás feltételeinek (életkor, lakóhely, más jelöltség).';
  bump(S, 'br.try'); const race = had ?? open(w, of, day, { force: 1 });
  if (!race) { const full = us.el.races.length >= CAPS.races; bump(S, full ? 'br.full' : 'br.none'); if (full) log(S, w.day, { k: 'run', t: `{r0} ezúttal nem indulhat: ${engineOfficeHu(of)}.`, why: [`a szimuláció ${CAPS.races} versenyt követ egyszerre, és ez betelt`], r: [rid], wt: 0.12 }); return 'Ez a verseny most nem követhető.'; }
  const pid = person(w, S, rid); if (!pid) return 'A lakó nem vállalhat közéleti pályát.'; if (skip) withdraw(w, skip, pid, ['1 magasabb tisztségért indul']);
  // a megnyitáskor a motor a várományosok közül a lakót is kiválaszthatta: ilyenkor már a mezőnyben áll
  const rivals = race.c.filter((c) => c.out === undefined && c.p !== pid).length, c = race.c.find((x) => x.p === pid && x.out === undefined) ?? enter(w, race, pid, personOf(us, pid)!.p); if (raceRules(w, of).prim === 'none') c.w = 1; dropTown(S, rid); r.run = of; delete r.pv; bump(S, 'br.run.' + levelOf(of));
  log(S, w.day, { k: 'run', t: `{r0} jelöltként indul: ${engineOfficeHu(of)}.`, why: [`törekvése ${num(trait(us, r, T.amb), 2)}, helyi ismertsége ${pct(r.kn)}`, `${rivals} további jelölt a versenyben`], r: [rid], wt: 0.3 + 0.08 * RUNG[k] }); return null;
}
function enterPres(w: World, S: FicState, rid: Rid): string | null {
  const us = usOf(w), r = S.r[rid], p = own(us, r); if (!p || p.p === '' || p.out !== undefined) return 'Az elnökjelöltséghez párttagság és közéleti pálya kell.'; const n = us.el.nom.find((x) => x.pa === p.p && x.stg === 'inv');
  if (!n) return 'Most nincs nyitott elnökjelölési küzdelem.'; if (left(n, p.id)) return LEFT; if (!mayRun(w, p.id, 'P', dayOf(n.y, 11, 3))) return 'A lakó nem felel meg az indulás feltételeinek (életkor, más jelöltség).';
  if (!enterNomination(w, p.p, n.y, p.id)) return 'A lakó nem felel meg az elnökjelöltség feltételeinek.'; bump(S, 'br.try'); dropTown(S, rid); r.run = 'P'; delete r.pv; bump(S, 'br.run.F');
  log(S, w.day, { k: 'run', t: '{r0} elindult pártja elnökjelöltségéért.', why: [`törekvése ${num(trait(us, r, T.amb), 2)}`, `${n.c.filter((c) => c.out === undefined).length} fős mezőny`], r: [rid], wt: 0.9 }); return null;
}

// ---------------------------------------------------------------- a játékos lakója a motorban
/** Az utolsó nap, amikor a jelölt még visszaléphet: a jelentkezés zárása előtti nap. */
export const lastDay = (race: UsRace): number => (race.stg === 'field' && race.pd !== undefined ? race.pd : race.day - LATE_GEN) - 1;
/** A saját tisztség következő választása: a verseny azonosítója, áll-e benne a lakó, és az utolsó nap, amikor még visszaléphet vagy bejelentheti az újraindulását. `null`: nincs követett verseny. */
function reRace(us: UsState, p: UsPerson, of: OfficeKey): { id: string; in: boolean; end: number; race?: UsRace } | null {
  if (of === 'P') { const n = us.el.nom.find((x) => x.pa === p.p && x.stg === 'inv'); return n ? { id: 'P@' + n.y, in: n.c.some((c) => c.p === p.id && c.out === undefined), end: (n.cal[0]?.[0] ?? n.conv) - 1 } : null; }
  const race = raceOf(us, of); return race ? { id: race.id, in: race.c.some((c) => c.p === p.id && c.out === undefined), end: lastDay(race), race } : null;
}
/** A játékos bejelenti, hogy a saját motorbeli tisztségéért újra indul. `null` = kész, különben magyar szöveg és változatlan állapot. */
function stay(w: World, S: FicState, rid: Rid, r: Res, p: UsPerson, of: OfficeKey): string | null {
  const us = usOf(w); if (of !== 'P' && officeKind(w, of) !== 'el') return 'Erre a tisztségre nem választással lehet kerülni.'; if (us.on !== 1 && levelOf(of) === 'F') return 'A szövetségi választások szünetelnek.';
  let x = reRace(us, p, of); if (x && S.re === x.id) return 'Az újraindulást már bejelentetted.'; if (x ? !x.in || w.day > x.end : of === 'P' || !openDay(w, of)) return 'Most nem jelenthető be újraindulás: a jelentkezés lezárult vagy még nem nyílt meg, vagy a cikluskorlát kizárja.';
  if (!x) { const day = openDay(w, of); if (!incumbentRuns(w, of, day).runs) return 'A cikluskorlát miatt erre a tisztségre nem lehet újra indulni.'; if (us.el.races.length >= CAPS.races || !open(w, of, day, { force: 1 })) return 'Ez a verseny most nem követhető.'; x = reRace(us, p, of); if (!x || !x.in) return 'A lakó nem felel meg az indulás feltételeinek (életkor, lakóhely, más jelöltség).'; }
  S.re = x.id; r.run = of; log(S, w.day, { k: 'run', t: `{r0} újabb megbízatásért indul: ${engineOfficeHu(of)}.`, why: [`a bejelentés a zárás előtt ${Math.max(0, x.end - w.day)} nappal érkezett`], r: [rid], wt: 0.3 + 0.08 * RUNG[kindOf(of)] }); return null;
}
// ---- felkérés és visszalépés
/** A nyitott verseny, amelyben a lakó jelölt, azonosítóval és a visszalépés utolsó napjával; `null`, ha a jelentkezés már lezárult. */
function asked(w: World, p: UsPerson, of: OfficeKey): ReturnType<typeof reRace> { const x = reRace(usOf(w), p, of); return x && x.in && (!x.race || enterable(w, x.race)) ? x : null; }
/** A párt felkérése, ha a motor a kiválasztás előtt már jelöltnek állította a játékos lakóját, és a döntés még hátravan: a válasz a játékosé. Hívja: a saját lakó kiválasztása és a havi visszavezetés. */
export function askMe(w: World, S: FicState): boolean {
  const us = usOf(w), i = S.me, r = i === undefined ? undefined : S.r[i], p = r && own(us, r); if (i === undefined || !r || !p || p.dead !== undefined) return false; const of = standing(us, w.day, new Set([p.id])).get(p.id); if (of === undefined || of === r.ek || of === r.run) return false;
  const x = asked(w, p, of); if (!x || w.day > x.end) return false; if (S.ask === x.id) return true; S.ask = x.id;
  log(S, w.day, { k: 'run', t: `{r0} a pártja felkérését kapta: ${engineOfficeHu(of)}.`, why: [`a válasz a játékosé, ${x.end - w.day} napja van rá`, `jelölti ereje ${num(p.q, 2)}, ismertsége ${pct(p.fame)}`], r: [i], wt: 0.35 + 0.08 * (RUNG[kindOf(of)] ?? 0) }); return true;
}
/** A felkérés elfogadása: a lakó a már felvett jelöltségével indul. */
function consent(w: World, S: FicState, rid: Rid, r: Res, of: OfficeKey): null { delete S.ask; r.run = of; delete r.pv; dropTown(S, rid); log(S, w.day, { k: 'run', t: `{r0} elvállalta pártja felkérését: ${engineOfficeHu(of)}.`, why: [`helyi ismertsége ${pct(r.kn)}`], r: [rid], wt: 0.3 + 0.08 * (RUNG[kindOf(of)] ?? 0) }); return null; }
/** A megválaszolatlan felkérés határideje (naponta): a jelentkezés zárása előtti napon a lakó visszalép. Megszűnt verseny vagy jelöltség után a kérdés tárgytalan. */
function unasked(w: World, S: FicState, i: Rid, r: Res, p: UsPerson): void {
  const us = usOf(w), of = S.ask === undefined ? undefined : S.ask[0] === 'P' && S.ask[1] === '@' ? 'P' : us.el.races.find((q) => q.id === S.ask)?.of, x = of === undefined ? null : asked(w, p, of); if (!x || x.id !== S.ask) { delete S.ask; return; } if (w.day < x.end) return;
  refuse(w, S, i, r, p, of!, x, [`a felkérésre a zárás előtti napig 0 válasz érkezett`]);
}
/** Visszalépés a motor versenyéből vagy a felkérés visszautasítása. */
function refuse(w: World, S: FicState, i: Rid, r: Res, p: UsPerson, of: OfficeKey, x: NonNullable<ReturnType<typeof reRace>>, why: string[]): void {
  const no = S.ask === x.id; if (x.race) withdraw(w, x.race, p.id, why); else leaveNomination(w, p.p, Number(x.id.slice(2)), p.id); if (no) delete S.ask; if (S.re === x.id) delete S.re; if (r.run === of) delete r.run; bump(S, no ? 'br.refuse' : 'br.quit');
  log(S, w.day, { k: 'run', t: no ? `{r0} nem vállalta pártja felkérését: ${engineOfficeHu(of)}.` : `{r0} visszalépett a jelöltségtől: ${engineOfficeHu(of)}.`, why, r: [i], wt: 0.3 });
}
/** A játékos visszalépteti a lakóját (`fic-quit`). `null` = kész, különben magyar szöveg és változatlan állapot. A jelentkezés zárása után a névsor végleges. */
export function quitRace(w: World, S: FicState, rid: Rid): string | null {
  const us = usOf(w), r = S.r[rid], p = own(us, r), of = p && standing(us, w.day, new Set([p.id])).get(p.id); if (!p || of === undefined) return 'A lakó most nem jelölt.'; const x = asked(w, p, of); if (!x || w.day > x.end) return 'A jelentkezés már lezárult; visszalépni addig lehetett.';
  refuse(w, S, rid, r, p, of, x, [`a zárásig ${x.end + 1 - w.day} nap maradt`]); return null;
}
/**
 * A játékos lakójának motorbeli tisztsége (naponta). A hely következő választása követett versenyként nyílik meg (hónap elején), hogy a kimenetelről ne a tömeges döntés határozzon, amely a játékosét mindig újraindítja;
 * bejelentett újraindulás nélkül a lakó a jelentkezés zárása előtti napon visszalép, és a megbízatása végéig hivatalban marad.
 */
export function ownSeat(w: World, S: FicState): void {
  if (S.me === undefined) return; const us = usOf(w), r = S.r[S.me], p = r && own(us, r), of = p?.of; if (p && S.ask !== undefined) unasked(w, S, S.me, r, p); if (!p || p.me !== 1 || of === undefined || of === 'VP') return;
  const x = reRace(us, p, of); if (!x) { if (of === 'P' || ymd(w.day).d !== 1 || officeKind(w, of) !== 'el' || (us.on !== 1 && levelOf(of) === 'F') || (kindOf(of) === 'LG' && joint(w, parseSt(of)))) return; const day = openDay(w, of); if (day && us.el.races.length < CAPS.races) open(w, of, day, { force: 1 }); return; }
  if (!x.in || S.re === x.id || w.day < x.end) return; const why = [`a jelentkezés zárásáig ${Math.max(0, x.end + 1 - w.day)} nap maradt, újraindulást a játékos nem jelentett be`];
  if (x.race) withdraw(w, x.race, p.id, why); else leaveNomination(w, p.p, Number(x.id.slice(2)), p.id); if (r.run === of) delete r.run; bump(S, 'br.stay0');
  log(S, w.day, { k: 'run', t: `{r0} nem indul újabb megbízatásért: ${engineOfficeHu(of)}.`, why, r: [S.me], wt: 0.3 + 0.08 * RUNG[kindOf(of)] });
}
/** A játékos lakójának halandósága (havonta, a visszavezetés előtt): a motor halálozási táblája szerint, amely a megjelölt személyt nem sorsolja. Hivatalba lépésre váró személynél (mint a motorban) nincs sorsolás. */
export function mortal(w: World, c: Ctx): void {
  const S = c.S, us = c.us, i = S.me, r = i === undefined ? undefined : S.r[i], p = r && own(us, r); if (i === undefined || !r || !p || p.me !== 1 || p.dead !== undefined || awaiting(us, p.id)) return;
  if (rngFor(us, 'fic:mortal', i, c.day).f() < 1 - dexp(-yearRate(r.sx, ageOf(r, c.day), c.y) / 12)) die(w, p.id);
}

// ---------------------------------------------------------------- az évi indulási döntés
/** Egy nyitott motorbeli tisztség tényei a döntéshez: egység, a hivatalban lévő pártja és indulása, a mezőny, az elégedetlenség mércéje (0 bal … 1 jobb). */
export interface Offer { of: OfficeKey; k: OfficeKind; u: string; race?: UsRace; inc?: PartyId | ''; pol: number }
/** Az évben megnyitható tisztségek egy lakóhelyről, az iskolaszéken túli teljes lista: megyei testület, megyei vezető, ügyész, tagállami kamarák, egész tagállamra szóló tisztségek, Képviselőház, Szenátus. */
function offers(w: World, st: number, cty: number, face: number): Offer[] {
  const us = usOf(w), end = dayOf(yearOf(w.day) + 1, 1, 1), o: Offer[] = [], d = atFace(us, st, face, end - 1), U = us.st[st], code = U.id;
  const add = (of: OfficeKey): void => {
    if (officeKind(w, of) !== 'el' || realSeat(us, of)) return; const k = kindOf(of), race = raceOf(us, of), day = race ? (enterable(w, race) ? race.day : 0) : openDay(w, of); if (!(day > 0) || (!race && day >= end)) return;
    const x: Offer = { of, k, u: unitFor(of, race?.sp === 1), pol: levelOf(of) === 'F' ? us.fed.pol[0] : U.pol[0] }; if (race) x.race = race;
    const h = exists(us, of) ? holder(us, of) : null; if (h && h.h && h.h !== UNKNOWN && (race ? race.c.some((c) => c.inc && c.out === undefined) : incumbentRuns(w, of, day).runs)) x.inc = h.p; o.push(x);
  };
  if (U.k !== 'state' && U.k !== 'dc') return o; for (let i = 0, n = bodySeats('CB', cty).n; i < n; i++) add(OF.board(cty, i)); add(OF.cty('CE', cty)); add(OF.cty('DA', cty));
  for (const k of ['L', 'U'] as const) { const row = stateChamberRow(st, k), at = k === 'U' ? d.su : d.sl; if (row >= 0 && at >= 0) legSeats(row).forEach((s, i) => { if (s.district === at) add(OF.leg(st, k, i)); }); }
  for (const k of ['TR', 'AU', 'SP', 'SS', 'AG', 'LG', 'G'] as const) if (k !== 'LG' || !joint(w, st)) add(OF.st(k, st)); if (us.on === 1) { if (d.cd > 0) add(`H:${code}-${d.cd}`); for (const s of us.fed.sen) if (s.st === st) add(OF.sen(st, s.cl)); } return o;
}
/** A legmagasabb viselt fok a motor lépcsőin (−1: még nem viselt tisztséget): a települési testületek és a bíró a legalsó, a polgármester az első fok. */
function rungOf(r: Res): number { let m = -1; const see = (x: string): void => { m = Math.max(m, x[0] === 'F' ? (x === 'FM' ? 1 : x === 'FP' || x === 'FH' ? -1 : 0) : RUNG[kindOf(x)] ?? -1); }; for (const s of r.car) if ('KEA'.includes(s[1]) && s[2] && !/^b\d/.test(s[2])) see(s[2]); if (r.ek) see(r.ek); return m; }
/** Jelölti erő a motor képletével (people.ts: strength), az egyéni szórás nélkül. */
const strengthOf = (us: UsState, r: Res): number => { const p = own(us, r); return p ? p.q : clamp(((trait(us, r, T.cha) + trait(us, r, T.com) + trait(us, r, T.neg) + trait(us, r, T.lea)) / 4 - 0.53) * 2.2, -1, 1); };
/** A lakó becsült esélye egy motorbeli tisztségre: jelölés a pártján belül, majd az általános választás a terület pártállása szerint; hiányzó pályafokonként kisebb a szervezeti támogatás. `size`: mint az `appeal`-nél. */
export function chance(w: World, us: UsState, x: Offer, pa: PartyId | '', q: number, top: number, memo: Map<string, number>, size = 0): number {
  let nom = E_POOL * (dexp(E_POOL_X * size) - 1); const key = x.u + '|' + pa; let m = memo.get(key); if (m === undefined) memo.set(key, (m = edge(w, us, x.u, pa))); if (x.inc !== undefined && x.inc !== pa) m -= E_INC;
  if (pa !== '') { if (x.race) { for (const c of x.race.c) if (c.pa === pa && c.out === undefined) nom += dexp((E_Q * (c.q - q) + (c.inc ? E_PRIM : 0)) / E_NOM); } else nom += x.inc === pa ? dexp((E_PRIM - E_Q * q) / E_NOM) : x.inc === undefined ? dexp((-E_Q * q) / E_NOM) : 0; }
  return expit(m / E_GEN) / (1 + nom) * dexp(-E_GAP * Math.max(0, RUNG[x.k] - top - 1));
}
/** A párt várható előnye az egységben a legerősebb ellenféllel szemben, névtelen jelöltekkel (log-esély). */
function edge(w: World, us: UsState, u: string, pa: PartyId | ''): number {
  const ids = [...new Set<string>([...us.env.top, pa])], s = baseShare(w, u, ids), me = s[ids.indexOf(pa)]; let rest = 0; ids.forEach((id, i) => { if (id !== pa) rest = Math.max(rest, s[i]); }); return dlog(Math.max(1e-4, me) / Math.max(1e-4, rest));
}
/** A lakó becsült esélye egy települési tisztségre a már jelentkezettek ellen: ismertség, bizalom, hivatalban lét, a megye és a település pártállása; előválasztásnál előbb a párton belül. */
function townChance(c: Ctx, rule: TownRule, L: readonly Cand[], r: Res, pa: PartyId | '', pas: readonly (PartyId | '')[]): number {
  const S = c.S, T1 = c.env.top ?? S.z.top, lean = c.env.margin.v + S.z.dl, side = (p: PartyId | ''): number => (p === T1[0] ? lean / 2 : p === T1[1] ? -lean / 2 : 0), val = (x: Res, p: PartyId | '', inc: boolean): number => E_KN * x.kn + E_TR * x.tr + (inc ? E_INC : 0) + side(p), me = val(r, pa, false);
  let same = 0, best = -Infinity, all = 0; L.forEach((k, i) => { const v = val(S.r[k.r], pas[i], k.inc === 1), e = dexp((v - me) / E_SC); all += e; if (rule.prim && pa !== '' && pas[i] === pa) same += e; else best = Math.max(best, v); });
  return rule.prim ? 1 / (1 + same) * (best > -Infinity ? expit((me - best) / E_SC) : 1) : 1 / (1 + all);
}
/**
 * Egy indulás hasznossága a lakónak (a küszöbbel hasonlítja össze az évi döntés): a hely vonzereje a becsvágy szerint, a győzelem esélye, elégedetlenség a közösségi érzék szerint, az indulás költsége a vagyonhoz mérve, a mostani tisztség
 * kockáztatása és a friss vereség. `g`: a tisztség fajtája, `p`: a becsült esély, `poor`: elégedetlenség 0…1, `hold`: a mostani tisztség értéke, `back`: a friss vereség ereje 0…1,
 * `size`: a választókerület mérete a lakót ismerő körhöz képest (a választókorúak arányának logaritmusa).
 */
export function appeal(us: UsState, r: Res, g: string, p: number, poor: number, hold = 0, back = 0, size = 0): number {
  const t = (k: number): number => trait(us, r, k); return AMB * t(T.amb) * (RANK[g] ?? 1) + WIN * dlog(Math.max(E_MIN, p)) + CIV * t(T.civ) * poor - (ownCost(g) + C_SIZE * size) * (1 - dlog(1 + Math.max(0, r.w)) / 10) - hold * (1 - t(T.risk)) - LOSS * back;
}
/** A terület választókorúinak száma a település választóihoz képest, logaritmusban (legalább 0). A másutt élő lakó személyes ismeretségi köre ugyanekkora. */
export function spanOf(w: World, S: FicState, u: string, memo?: Map<string, number>): number {
  const k = 'n|' + u; let v = memo?.get(k); if (v === undefined) memo?.set(k, (v = Math.max(0, dlog(Math.max(1, electorate(w, u)) / Math.max(1, electorate(w, 'cty:' + S.o.host) * S.z.sh))))); return v ?? spanOf(w, S, u, new Map());
}
/** A lakó mostani tisztségének értéke a döntésben: motorbeli tisztségnél a vonzereje, településinél kevesebb, ha az év végéig (`y1`) nem jár le. */
export const heldBy = (S: FicState, r: Res, now: TownOffice | undefined, y1: number): number => { const last = now ? S.of[now].until : 0; return r.ek ? RANK[kindOf(r.ek)] ?? 1 : now ? (RANK[now.slice(0, 2)] ?? 0.4) * (last > 0 && last <= y1 ? 1 : HOLD_SAFE) : 0; };
/** Vállalja-e a lakó a párt felkérését egy motorbeli versenyre: az évi döntés hasznossága és küszöbe (ugyanaz az évre szóló sorsolás), a felkérés könnyítésével. */
function accepts(w: World, c: Ctx, i: Rid, r: Res, p: UsPerson, x: UsRace): boolean {
  const S = c.S, us = c.us, k = kindOf(x.of), u = unitFor(x.of, x.sp === 1), pol = levelOf(x.of) === 'F' ? us.fed.pol[0] : us.st[x.st]?.pol[0] ?? 0.5, inc = x.c.find((y) => y.inc && y.out === undefined), o: Offer = { of: x.of, k, u, pol, race: { ...x, c: x.c.filter((y) => y.p !== p.id) }, ...(inc ? { inc: inc.pa } : {}) };
  const v = appeal(us, r, k, chance(w, us, o, p.p, p.q, RUNG[k], new Map(), spanOf(w, S, u)), Math.min(1, 2 * Math.abs(posOf(us, r)[0] - pol)), heldBy(S, r, seatsOf(S, i)[0], dayOf(c.y + 1, 1, 1)), setback(c, i), spanOf(w, S, u)); return v + ASKED > rngFor(us, 'fic:seek', i, dayOf(c.y, 1, 1)).n(BAR, BAR_SD);
}
/** A legutóbbi vereség óta eltelt idő csökkenő visszatartó ereje (0…1): a motor állomásai és a helyi eredmények szerint. */
function setback(c: Ctx, rid: Rid): number {
  let d = -Infinity; const p = own(c.us, c.S.r[rid]); if (p) for (const s of p.car) if ((s[1] === 'D' || s[1] === 'P') && s[0] > d) d = s[0]; for (const e of c.S.el) if (e.d > d && e.s.length > 1 && e.s[0][0] !== rid && e.s.some((x) => x[0] === rid)) d = e.d;
  const y = (c.day - d) / 365.25; return y > LOSS_MAX ? 0 : dexp(-y / LOSS_TAU);
}
/**
 * Az évi indulási döntés (január, a motor éves megnyitása és a település `datesYear` lépése után; szabály- vagy körzetváltozáskor megismételhető: a küszöb sorsolása az évhez kötött, ezért ugyanarra a helyzetre ugyanaz a döntés).
 * Minden közéletben tevékeny felnőtt egyetlen listából választ az iskolaszéktől az elnökségig, és akkor indul, ha a legjobb hasznosság átlépi a saját küszöbét. Egymás után mindig az indul, akinek a hasznossága a legjobban
 * meghaladja a küszöbét, és a többiek esélye ehhez igazodik: a sorrend így nem függ az azonosítóktól. Kvóta és név szerinti kivétel nincs.
 * Az előtörténetben (`c.pre`) ugyanez a döntés csak a települési tisztségekre szól (D 7.6): az akkori más tisztségeket dokumentált személyek töltötték be.
 */
export function seekYear(w: World, c: Ctx): void {
  const S = c.S, us = c.us, at = c.pre ? new Map<Pid, OfficeKey>() : standing(us, w.day, pidsOf(S)), sites = new Map<number, Offer[]>(), memo = new Map<string, number>(), day = c.day, y1 = dayOf(c.y + 1, 1, 1), used = new Set<Rid>(), refused = new Set<string>(), none: Offer[] = [], wait = c.pre ? new Set<Pid>() : waiters(us); if (!c.pre) shift(w, c, at, wait);
  const deadline = (of: TownOffice): boolean => S.cal.some((x) => x[1] === 'gen' && x[2] === 'P|' + of && x[0] >= day), town = ELECTED.filter(deadline), rules = new Map(town.map((of) => [of, townRule(w, S, of)]));
  interface Act { i: Rid; r: Res; bar: number; pa: PartyId | ''; q: number; top: number; hold: number; now?: TownOffice; back: number; list: Offer[] }
  const A: Act[] = []; const poor = 1 - S.g.ql.reduce((a, v) => a + v, 0) / Math.max(1, S.g.ql.length);
  const ids = idsOf(S.r), Q = resOf(S); for (let n = 0; n < ids.length; n++) {
    const i = ids[n], r = Q[n], age = ageOf(r, day); if (i === S.me || r.st === 's' || r.st === 'u' || age < AGE_LO || age > AGE_HI || mayHold(S, i, 'cand', day) !== null || !inPublic(us, S, i)) continue; const p = own(us, r); if (p && (wait.has(p.id) || (at.has(p.id) && at.get(p.id) !== r.ek))) continue; if (keys(S.cd).some((o) => S.cd[o].some((k) => k.r === i && !k.inc))) continue;
    if (S.cal.some((x) => x[1] === 'seat' && x[2].split('|')[1] === i)) continue; // megválasztott, még be nem iktatott helyi tisztségviselő
    const [st, cty] = homeOf(S, r); let list = c.pre ? none : sites.get(cty); if (!list) sites.set(cty, (list = offers(w, st, cty, r.loc < 0 ? S.px.face : mainFace(cty)))); const now = seatsOf(S, i)[0];
    A.push({ i, r, bar: rngFor(us, 'fic:seek', i, dayOf(c.y, 1, 1)).n(BAR, BAR_SD), pa: p ? p.p : c.pre ? c.town?.partyOf?.(c, i) ?? '' : choosePart(w, S, i).p, q: strengthOf(us, r), top: rungOf(r), hold: heldBy(S, r, now, y1), back: setback(c, i), list, ...(now ? { now } : {}) });
  }
  const pas = (L: readonly Cand[]): (PartyId | '')[] => L.map((k) => (k.pa !== '' ? k.pa : own(us, S.r[k.r])?.p ?? '')), utility = (a: Act, g: string, p: number, poorAt: number, u?: string): number => appeal(us, a.r, g, p, poorAt, a.hold, a.back, u === undefined ? 0 : spanOf(w, S, u, memo));
  const best = (a: Act): { u: number; of: string } => {
    let u = -Infinity, of = ''; const see = (o: string, v: number): void => { if (v > u && !refused.has(a.i + '|' + o)) { u = v; of = o; } }, rank = a.r.ek ? RANK[kindOf(a.r.ek)] ?? 1 : a.now ? RANK[a.now.slice(0, 2)] ?? 0.4 : 0;
    if (!a.r.ek && a.r.loc < 0) for (const o of town) { const g = o.slice(0, 2); if (o === a.now || (RANK[g] ?? 0) <= rank || (o === 'FJ' && a.r.edu < 3)) continue; const L = S.cd[o] ?? []; see(o, utility(a, g, townChance(c, rules.get(o)!, L, a.r, a.pa, pas(L)), poor)); }
    const pos = posOf(us, a.r)[0]; for (const x of a.list) if ((RANK[x.k] ?? 0) > rank && x.of !== a.r.ek) see(x.of, utility(a, x.k, chance(w, us, x, a.pa, a.q, a.top, memo, spanOf(w, S, x.u, memo)), Math.min(1, 2 * Math.abs(pos - x.pol)), x.u));
    const n = a.r.pid !== undefined && a.pa !== '' && a.top >= PRES_RUNG ? us.el.nom.find((q) => q.pa === a.pa && q.stg === 'inv') : undefined; if (n) see('P', utility(a, 'P', 0.5 / (1 + n.c.length) * dexp(-E_GAP * Math.max(0, RUNG.P - a.top - 1)), Math.min(1, 2 * Math.abs(pos - us.fed.pol[0])), 'us')); return { u, of };
  };
  for (let n = 0; n < 200; n++) {
    let z = 0, who: Act | undefined, to = ''; for (const a of A) { if (used.has(a.i)) continue; const b = best(a); if (b.of && b.u - a.bar > z) { z = b.u - a.bar; who = a; to = b.of; } } if (!who) break;
    const no = to[0] === 'F' ? switchTo(c, who.i, to) : enterRace(w, S, who.i, to); if (no === null) { used.add(who.i); bump(S, to[0] === 'F' ? 'br.town' : 'br.above'); if (to[0] !== 'F') { const x = who.list.find((q) => q.of === to), r = raceOf(us, to); if (x && r) x.race = r; } } else refused.add(who.i + '|' + to);
  }
}
/** Jelentkezés települési tisztségre; aki eddig a saját helyéért indult, azt a jelöltségét feladja. */
function switchTo(c: Ctx, i: Rid, to: TownOffice): string | null {
  const S = c.S, was = keys(S.cd).find((o) => S.cd[o].some((k) => k.r === i)), L = was === undefined ? [] : S.cd[was]; dropTown(S, i); const no = declare(c, i, to); if (no !== null && was) S.cd[was] = L; else if (was && S.c['inc.run']) S.c['inc.run']--; return no;
}
/** Pártváltás: aki messze került a pártja tagállami irányától, és alacsony a lojalitása, évi eséllyel ahhoz a párthoz (vagy függetlenséghez) lép át, amelyet a pártválasztás súlyai a legelőnyösebbnek mutatnak. Futó versenyben és hivatalba lépés előtt nem. */
function shift(w: World, c: Ctx, at: ReadonlyMap<Pid, OfficeKey>, wait: ReadonlySet<Pid>): void {
  const S = c.S, us = c.us; for (const i of idsOf(S.r)) {
    const r = S.r[i], p = own(us, r); if (!p || p.dead !== undefined || p.out !== undefined || p.p === '' || at.has(p.id) || wait.has(p.id) || i === S.me || trait(us, r, T.loy) >= SH_LOY || S.mv.some((m) => m.m.includes(i))) continue; const pos = ownPos(p), d0 = dist(pos, statePos(us, p.st, p.p)); if (d0 <= SH_DIST || rngFor(us, 'fic:shift', i, dayOf(c.y, 1, 1)).f() >= SH_P) continue;
    const L = viable(w, p.st), z = weightOf(w, homeOf(S, r)[1], L), v = L.map((q, k) => z[k] - P_DIST * dist(pos, statePos(us, p.st, q))), own1 = v[L.indexOf(p.p)] ?? dlog(P_LEAST) - P_DIST * d0; let to: PartyId | '' = '', b = P_IND; L.forEach((q, k) => { if (v[k] > b) { b = v[k]; to = q; } }); if (to === p.p || b < own1 + P_DIST * SH_GAIN) continue;
    const why = [`iránya ${num(d0, 2)} távolságra került a pártjától`, `lojalitása ${num(trait(us, r, T.loy), 2)}`]; setParty(w, p.id, to, why, to === '' ? caucusWith(us, '', pos) || undefined : undefined, r.ek ? undefined : 1); bump(S, 'br.shift'); log(S, c.day, { k: 'party', t: to === '' ? '{r0} kilépett a pártjából, és függetlenként folytatja.' : '{r0} pártot váltott.', why, r: [i], wt: 0.25 + r.kn });
  }
}

// ---------------------------------------------------------------- visszavezetés: motorbeli tisztségek, jelöltségek, halál, lakóhely
/**
 * Az értesítések szűrője. A motor évente több ezer értesítést küld, a legtöbb egyetlen lakót sem érint.
 * `L`: a személlyel bíró lakók; érvényes, amíg a modul egyetlen kezelője, parancsa vagy személyt író függvénye sem futott le (`runNo`), mert személyt csak azok adnak vagy vesznek el.
 * `of`: e lakók tisztségei és versenyei; ugyanígy érvényes, de csak ugyanabban a motorlépésben (`stepNo`). Lépésen kívül és parancs közben minden kérdésnél mindkettő újra készül.
 */
const NOTED = new WeakMap<FicState, { step: number; run: number; L: Res[]; of: Set<OfficeKey> }>();
function noted(S: FicState): { L: readonly Res[]; of: ReadonlySet<OfficeKey> } {
  const step = stepNo(), run = runNo(), keep = step > 0 && run > 0; let h = keep ? NOTED.get(S) : undefined; if (h && h.run === run && h.step === step) return h;
  if (!h || h.run !== run) { h = { step, run, L: [], of: new Set() }; for (const r of resOf(S)) if (r.pid !== undefined) h.L.push(r); if (keep) NOTED.set(S, h); }
  h.step = step; h.of.clear(); for (const r of h.L) { if (r.ek !== undefined) h.of.add(r.ek); if (r.run !== undefined) h.of.add(r.run); } return h;
}
/** Érintheti-e az értesítés valamelyik lakót: a tisztség az övé volt, azért indult, vagy most ő (vagy más fiktív személy) tölti be; testület egészéről szóló értesítés mindig. */
export function touches(w: World, S: FicState, of: string): boolean {
  if (of.startsWith('B:') || noted(S).of.has(of)) return true; const us = usOf(w), h = exists(us, of) ? holder(us, of)?.h : undefined; return !!h && us.ppl.a[h]?.fic === 1;
}
/** Van-e teendője a `syncPeople` lépésnek egy `seated` vagy `elected` értesítés után: bármely lakó tisztsége, halála vagy lezárult versenye eltér a nyilvántartottól. */
export function stale(w: World, S: FicState): boolean {
  const us = usOf(w); for (const r of noted(S).L) { const p = own(us, r); if (!p) continue; if (p.of !== r.ek || p.dead !== undefined) return true; if (r.run !== undefined && r.run !== 'P' && !raceOf(us, r.run)) return true; } return false;
}
/**
 * A lakók motorbeli helyzetének átvétele (havonta, a hónap első lépéseként; `seated` és `elected` után, ha a `stale` jelez). Az értesítés kulcsát nem használja, mert a Kongresszus és a törvényhozások tagjairól egyetlen közös
 * értesítés megy. `ask`: a motor által felvett lakó megkérdezése (`now`, havonta), vagy a kérdés a következő havi lépésre marad (`later`, a motor lépése közben, amikor versenyből kilépni nem lehet); nélküle a felkérés elfogadottnak számít. `won`: új tisztség; `lost`: megszűnt tisztség; `dead`: a motorban elhunyt (a hagyatékról a hívó gondoskodik, a szerepek megszüntetése után); `drafted`: a motor vette fel jelöltnek, nem a saját döntése.
 */
export function syncPeople(w: World, c: Ctx, ask?: 'now' | 'later'): SyncOut {
  const S = c.S, us = usOf(w), out: SyncOut = { won: [], lost: [], dead: [], drafted: [] }, at = standing(us, w.day, pidsOf(S)), here: [number, number] = [hostSt(S), S.o.host];
  const all = idsOf(S.r), R = resOf(S), L: Rid[] = []; for (let k = 0; k < R.length; k++) if (R[k].pid !== undefined) L.push(all[k]); L.sort((a, b) => numId(a) - numId(b)); let runs = false; for (const _ in S.cd) { runs = true; break; } const busy = busyHere(S);
  for (const i of L) {
    const r = S.r[i], p = own(us, r); if (!p) { delete r.pid; wrote(); delete r.ek; delete r.run; bump(S, 'br.gone'); continue; } // a `referenced` védi; csak sérült állapotban fordulhat elő
    if (p.dead !== undefined) { if (p.me === 1) setMe(w, null); out.dead.push(i); continue; }
    if (p.of !== r.ek) office(c, i, r, p, out); race(w, c, i, r, p, at.get(p.id), out, ask);
    if (runs) { if (at.has(p.id)) dropTown(S, i); for (const o in S.cd) for (const k of S.cd[o]) if (k.r === i && k.mv === undefined && k.pa !== p.p) k.pa = p.p; } // a motor közben módosíthatta a pártot (megszűnés, beolvadás)
    if (p.out === undefined && p.of === undefined && (busy.has(i) || (runs && standsHere(S, i)))) touch(w, p.id);
    const [st, home] = r.loc < 0 ? here : homeOf(S, r); if ((p.st !== st || p.home !== home) && p.of === undefined && !at.has(p.id) && !awaiting(us, p.id) && !us.el.races.some((q) => q.stg !== 'done' && q.c.some((x) => x.p === p.id && x.out === undefined))) setHome(w, p.id, st, home);
  }
  return out;
}
/** Akik települési tisztséget viselnek, arra megválasztották őket, vagy listát vezetnek: a motor ne tekintse őket tétlennek. (A helyi jelölteket a hívó az élő névsorból nézi, mert a lépés közben törlődhetnek.) */
function busyHere(S: FicState): Set<Rid> { const o = new Set<Rid>(); for (const k of rawOf(S.of)) o.add(S.of[k].h); for (const m of S.mv) o.add(m.h); for (const x of S.cal) if (x[1] === 'seat') o.add(x[2].split('|')[1]); return o; }
const standsHere = (S: FicState, i: Rid): boolean => { for (const o in S.cd) for (const k of S.cd[o]) if (k.r === i) return true; return false; };
function office(c: Ctx, i: Rid, r: Res, p: UsPerson, out: SyncOut): void {
  const S = c.S, was = r.ek, now = p.of; if (now === undefined) { delete r.ek; r.pv = c.day; out.lost.push(i); station(r, c.day, 'X', was); bump(S, 'br.left'); log(S, c.day, { k: 'career', t: `{r0} tisztsége véget ért: ${engineOfficeHu(was!)}.`, why: [`a hivatal elhagyásakor ${ageOf(r, c.day)} éves`], r: [i], wt: 0.3 + 0.08 * (RUNG[kindOf(was!)] ?? 0) }); return; }
  r.ek = now; delete r.pv; const e = [...p.car].reverse().find((s) => s[2] === now && 'EAS'.includes(s[1])); if (was !== undefined && kindOf(was) === kindOf(now) && !e) return; // körzetrajzolás: ugyanaz a hely új sorszámmal
  out.won.push([i, now]); if (was) station(r, c.day, 'X', was); station(r, c.day, e?.[1] === 'A' ? 'A' : 'E', now); bump(S, 'br.won.' + levelOf(now)); delete r.run; const m = typeof e?.[3] === 'number' ? e[3] / 10 : undefined;
  log(S, c.day, { k: 'career', t: `{r0} hivatalba lépett: ${engineOfficeHu(now)}.`, why: [m !== undefined ? `a választást ${num(m)} százalékpont különbséggel nyerte` : `${ageOf(r, c.day)} éves korában`], r: [i], wt: 0.55 + 0.08 * (RUNG[kindOf(now)] ?? 0) }); dropTown(S, i);
  for (const o of seatsOf(S, i)) vacate(c, o, ['1 személy nem viselhet egyszerre települési és azon túli tisztséget']);
}
/** A lakó jelöltségének nyilvántartása: a motor által felvett jelölt rögzítése, és a lezárult vagy elvesztett verseny eredménye. */
function race(w: World, c: Ctx, i: Rid, r: Res, p: UsPerson, at: OfficeKey | undefined, out: SyncOut, ask?: 'now' | 'later'): void {
  const S = c.S, us = c.us; if (at !== undefined) { if (r.run === at) return; if (i === S.me && at !== r.ek && askMe(w, S)) return; // a felkérésre a játékos válaszol
    const x = ask && at !== r.ek && at !== 'P' ? raceOf(us, at) : undefined; if (x && enterable(w, x)) { if (ask === 'later') return; if (!accepts(w, c, i, r, p, x)) { const why = [`törekvése ${num(trait(us, r, T.amb), 2)}, helyi ismertsége ${pct(r.kn)}`]; withdraw(w, x, p.id, why); bump(S, 'br.refuse'); log(S, c.day, { k: 'run', t: `{r0} nem vállalta pártja felkérését: ${engineOfficeHu(at)}.`, why, r: [i], wt: 0.15 }); return; } }
    r.run = at; delete r.pv; if (at === r.ek) return; out.drafted.push(i); bump(S, 'br.draft'); log(S, c.day, { k: 'run', t: `{r0} pártja felkérésére indul: ${engineOfficeHu(at)}.`, why: [`jelölti ereje ${num(p.q, 2)}, ismertsége ${pct(p.fame)}`], r: [i], wt: 0.35 + 0.08 * (RUNG[kindOf(at)] ?? 0) }); return; }
  const of = r.run; if (of === undefined) return; delete r.run; if (awaiting(us, p.id) || p.of === of) return; const s = [...p.car].reverse().find((x) => x[2] === of && 'DP'.includes(x[1]) && c.day - x[0] < 400); if (!s) return; r.pv = c.day; bump(S, 'br.lost');
  const q = us.el.races.find((x) => x.of === of && x.c.some((y) => y.p === p.id)), me = q?.c.find((y) => y.p === p.id), W = q?.c.find((y) => y.w === 1 && y.p !== p.id), gap = me?.g !== undefined && W?.g !== undefined ? 100 * (W.g - me.g) : undefined, wt = 0.3 + 0.08 * (RUNG[kindOf(of)] ?? 0);
  if (s[1] === 'P') { log(S, c.day, { k: 'elect', t: `{r0} nem kapta meg a jelölést: ${engineOfficeHu(of)}.`, why: [me?.pr !== undefined ? `az előválasztáson ${pct(me.pr)} szavazott rá` : '1 másik jelölt kapta a jelölést'], r: [i], wt }); return; }
  const real = W && W.inc === 1 && isReal(W.p) && (kindOf(of) === 'H' || kindOf(of) === 'SL' || kindOf(of) === 'SU'); log(S, c.day, { k: 'elect', t: real && gap !== undefined ? realLine(2, gap) : `{r0} alulmaradt a választáson: ${engineOfficeHu(of)}.`, why: [me?.g !== undefined ? `a szavazatok ${pct(me.g)}-át kapta` : '1 másik jelölt győzött'], r: [i], wt });
}
