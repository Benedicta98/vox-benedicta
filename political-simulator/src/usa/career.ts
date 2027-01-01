/**
 * Karriermód az amerikai modellben: a játékos mindig kitalált személy, aki helyi, tagállami vagy szövetségi tisztségből, illetve jelöltként indul, és soha nem szorít ki valós
 * személyt a hivatalából a rendes választási úton kívül. Heti munkamegosztás (adománygyűjtés, terepmunka, média, pártmunka), indulás tisztségekért, szavazás, javaslatok,
 * végrehajtó tisztségben napirend, aláírás és vétó, kinevezések, áramlat választása, pártváltás, pártalapítás, visszavonulás és visszatérés.
 * A megfigyelő módban nincs játékos-személy: ekkor minden kezelő az első sorában visszatér, és a világ pályája változatlan. A homokozó parancsai a sandbox.ts-ben vannak.
 *
 * Írt mezők: `w.player.us` (minden mező). Minden más a tulajdonos modul nyilvános függvényén keresztül változik. A személy játékosjelölését (`UsPerson.me`) a people.ts írja (`setMe`): legfeljebb egy megjelölt személy van.
 * Események: `load` (hiányos állapot pótlása), `day` (tisztség- és versenyváltozás észlelése, döntésre váró ügyek felvétele és lejárata), `week` (a munkamegosztás hatása), `month` (halálozás, botrány, testületi ügyek), `year` (a saját hely újraválasztása),
 * `law` (a játékos elnök bírójelöltjének megerősítése).
 *
 * Mit jelent a kampánymunka: a pénz, az ismertség és a jelölti erő a személyhez tartozik; a változásuk a már futó versenyben is hat (race.ts: campaignWork), ahogy a hivatalban lévők megítélése, a párt szervezettsége és az elnökjelölési
 * küzdelemben az ismertség a kampány közben is hat. A játékos vonásait és kezdő jelölti erejét ugyanaz a sorsolás adja, mint bármely más kitalált jelöltét. Egyetlen többlete van: a munkaidejét átcsoportosíthatja (`WORK`), ami a többi szereplőnél
 * nem változik; az egyenletes megosztás semmit nem ad, az eltérés korlátozott, és az elhanyagolt területen veszteséggel jár. Ezt a feltevések jegyzéke (view.ts: ASSUMPTIONS) a játékosnak is kiírja.
 */
import type { PartyId, Player, World } from '../world/types.ts';
import { CAPS, DOMAINS, VACANT, type OfficeKey, type Pid, type UsCareer, type UsChoice, type UsCommand, type UsMeasure, type UsPerson, type UsRace, type UsState } from './types.ts';
import { weekday, ymd } from '../core/calendar.ts';
import { dexp } from '../core/dmath.ts';
import { ONE_ME, clamp, clamp01, expit, keys, r4, rngFor, usOf, yearOf } from './util.ts';
import { EMPTY, IND, NODATA, NONPART, chOf, cityFin, getQ, partyAt } from './cols.ts';
import { DC, OF, USPS, kindOf, levelOf, parseOffice } from './office.ts';
import { on, resetQueue } from './hooks.ts';
import { checker, validate } from './check.ts';
import { isReal, num, pct, usLog } from './log.ts';
import { isKeyedName, isRealName, realNameIn } from './realkeys.ts';
import { nameKey } from './namekey.ts';
import { planAt, faceMap } from './plan.ts';
import { countyCols, countyPop2025, faceCols, facesOf, legSeats, partyCodes, placeCol, placeNames, placeOwnPop, schoolCol, schoolCount, schoolNames, stInfo, stateChamberRow } from './data.ts';
import { electionDay, fedNum, nextRegular, officeKind, raceRules, stNum, stRule, termLimit } from './rules.ts';
import { bodySeats, chamber, electChamber, electOf, exists, holder, officesOf, packedCh, putCol, putSeat, schoolOffset, seat, station, termsServed } from './seats.ts';
import { SC_BASE, SC_INTEG, ageOf, bump, comeback, create, die, isFict, nameOf, ownPos, person, persons, retire, scandal, setCurrent, setMe, setParty, stOfOffice, traits, yearRate } from './people.ts';
import { canFound, caucusWith, currentNow, currents, dist, found, label, live, organise, statePos } from './parties.ts';
import { DOMAIN_AXES, lean } from './voters.ts';
import { campaignWork, enter, joint, mayRun, nominationDay, open, raceById, raceOf, withdraw } from './race.ts';
import { enterNomination, leaveNomination, nomination } from './primaries.ts';
import { NAME_DAYS } from './elect-state.ts';
import { localElectionDay, partisan } from './elect-local.ts';
import { castPlayer, decidePres, measure, propose } from './congress.ts';
import { setAgenda } from './executive.ts';
import { vacancies } from './scotus.ts';
import { DOMAIN_HU, applyPolicy, inSession, stateGov } from './states.ts';
import { CITY_DIMS_HU, ordinanceAt, ordinanceGoal, ordinanceVote, referendum, steer } from './local.ts';

// ================================================================ állandók (modellfeltevések)
/** Életkor a pálya kezdetén: a legkisebb a tisztségek általános korhatára, a legnagyobb megegyezik azzal, amellyel új jelölt még megjelenik (race.ts: MAX_AGE; modellfeltevés, dokumentált mérce nincs). */
const AGE_LO = 21, AGE_HI = 74;
/** A jelöltállítás kezdete a választás előtt napokban: ugyanaz a 14 hónap, amellyel a versenyek maguktól nyílnak (race.ts: AHEAD; modellfeltevés). */
const AHEAD = 425;
/** Előválasztás nélküli tisztségnél a nevezés utolsó napja ennyi nappal a szavazás előtt (modellfeltevés; mérce, közismert, nincs az adatcsomagban: a helyi választások nevezési határideje jellemzően 6–12 hét). */
const FILE_DAYS = 45;
/** Időközi választásnál, ahol nincs előválasztás, a nevezés rövidebb határideje (modellfeltevés; mérce, közismert, nincs az adatcsomagban: a kiírástól a szavazásig jellemzően 2–4 hónap telik el, a nevezés ennek az első felében zárul). */
const FILE_SP = 30;
/**
 * A heti munkamegosztás hatása. A mérce az egyenletes megosztás (négyszer 25%): ennyi kampánymunkát a modell minden kitalált szereplőről feltételez (a kezdő jelölti erejükben és a nevezéskori kasszájukban), ezért az egyenletesen dolgozó játékos
 * semmiben sem különbözik tőlük. Minden tétel az egyenletestől való ELTÉRÉS arányában hat: a hangsúlyos terület javul, az elhanyagolt romlik. Modellfeltevés, dokumentált mérce nincs; a nagyságrend belső mércéi:
 * `q`, `qMedia`, `qFund`: a terep- és a médiamunka, illetve az elhanyagolt adománygyűjtés heti hatása a jelölti erőre, `qBack`: a kezdőérték felé való visszahúzás hetente. Az egyensúly legfeljebb ≈ +0,11 és −0,08, azaz a jelölti erő
 * szórásának (≈ 0,25) kevesebb mint a fele (a teljes munkaidő terepen; tartósan, ≈ 2 év alatt);
 * `wc`, `wcBack`: a kampánykassza gyarapodása és elapadása; az egyensúly teljes munkaidőben 0,5, a kitalált kongresszusi bizottsági elnökök szintje (congress.ts: CHAIR.wc);
 * `fame`: az ismertség heti változása (a people.ts havi lépése visszahúzza a tisztség szokásos értéke felé); `ap`: a megítélés havi változása pontban; `org`: a tagállami pártszervezet erejének heti változása.
 */
const WORK = { even: 0.25, q: 0.002, qMedia: 0.001, qFund: 0.0004, qBack: 0.01, wc: 0.0067, wcBack: 0.01, fame: 0.0025, ap: 0.6, org: 0.0006 } as const;
/** A tisztségek rangja a hivatali kitettséghez és a jelöltek sorrendjéhez. */
const RUNGS: Record<string, number> = { SB: 0, CC: 0, CB: 0, CE: 1, SH: 1, DA: 1, M: 1, SL: 2, SU: 2, TR: 3, AU: 3, SP: 3, SS: 3, AG: 3, LG: 3, H: 4, D: 4, C: 4, J: 4, G: 5, S: 5, VP: 6, P: 6 };
/** Szövetségi ügy, amelyben a tag külön dönt: legalább ekkora jelentőségnél, legfeljebb ennyi nappal a szavazás előtt (a felület terhelésének korlátja, nem a modellé: a többi szavazást a frakciófegyelem szabálya adja). */
const ASK_WT = 0.35, ASK_DAYS = 6;
/** Egyszerre ennyi további ügy várakozhat a függő mögött, és ennyi feltett kérdés azonosítója marad meg. */
const MORE = 4, ASKED = 24;
/**
 * Tagállami törvényjavaslat a játékos elé: a kamarák közös céljától legalább ekkora távolságnál, a távolság ekkora hányadával, két javaslat között legalább ennyi nappal, egy területen legfeljebb ennyi naponként. Modellfeltevés; mérce: a states.ts
 * saját törvényei (a cél felé tett lépések 0,04 fölött kerülnek a naplóba), évente legfeljebb néhány ilyen javaslat jut egy tagállamra.
 */
const BILL = { gap: 0.05, step: 0.4, every: 56, topic: 540, days: 14, own: 0.06, wait: 90 } as const;
/** Egy tagállami vagy helyi testület pártjainak szavazata: a javaslat és a mostani állás távolságkülönbségének súlya (log-esély; modellfeltevés, mérce: a tagállami törvényhozások erős pártfegyelme – 0,1 különbségnél kb. 95%). */
const VOTE_K = 30, LOCAL_K = 5;
/** Helyi pénzügyi kérdés: évente legfeljebb egyszer, a szavazás napja legalább ennyi nappal a kiírás után (mint a local.ts saját kérdéseinél; modellfeltevés). */
const ASK_LOCAL = 330, LEAD = 75;
/** Kabinet- és bírójelölt életkora, és hány lehetőség közül választhat a játékos (modellfeltevés, mint az executive.ts jelöléseinél). */
const NOM_AGE: readonly [number, number] = [30, 76], NOM_N = 3;
/** Kijelölések, amelyekről a hivatal a heti körben maga dönt; ciklusvégen ennyi nappal már nincs jelölés (executive.ts: LAME; modellfeltevés). */
const LAME = 60;
const YEAR = 365.25;

// ================================================================ megnevezések
const PLAIN = ['P', 'VP', 'C', 'J'];
const plain = (of: OfficeKey): string => (of === 'P' ? 'elnök' : of === 'VP' ? 'alelnök' : of.startsWith('J:') ? 'legfelsőbb bírósági bíró' : 'kormánytag');
/** A tisztség magyar megnevezése a pálya naplójához és a lehetőségek feliratához (személynév nélkül). */
export function officeHu(of: OfficeKey): string {
  const r = parseOffice(of), s = r.st >= 0 ? stInfo(r.st).hu : ''; if (PLAIN.includes(r.k)) return plain(of);
  switch (r.k) {
    case 'H': return `szövetségi képviselő (${s}, ${r.i}. körzet)`; case 'D': return `küldött a Képviselőházban (${s})`; case 'S': return `szövetségi szenátor (${s}, ${r.i}. osztály)`;
    case 'G': return r.st === DC ? 'a főváros polgármestere' : `kormányzó (${s})`; case 'LG': return `kormányzóhelyettes (${s})`; case 'AG': return `tagállami főügyész (${s})`; case 'SS': return `tagállami államtitkár (${s})`;
    case 'TR': return `tagállami kincstárnok (${s})`; case 'AU': return `tagállami számvevő (${s})`; case 'SP': return `tagállami oktatási vezető (${s})`;
    case 'SU': return `tagállami szenátor (${s}, ${r.i + 1}. hely)`; case 'SL': return `tagállami képviselő (${s}, ${r.i + 1}. hely)`;
    case 'M': return `polgármester (${placeNames()[r.i]})`; case 'CC': return `városi tanácstag (${placeNames()[r.i]}, ${(r.seat ?? 0) + 1}. hely)`; case 'SB': return `iskolaszéki tag (${schoolNames()[r.i]}, ${(r.seat ?? 0) + 1}. hely)`;
    case 'CE': return `megyei vezető (${countyCols().name[r.i]})`; case 'SH': return `seriff (${countyCols().name[r.i]})`; case 'DA': return `megyei ügyész (${countyCols().name[r.i]})`; default: return `megyei testületi tag (${countyCols().name[r.i]}, ${(r.seat ?? 0) + 1}. hely)`;
  }
}
/** Dátum magyarul. */
const MON = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
const huDay = (d: number): string => { const t = ymd(d); return `${t.y}. ${MON[t.m - 1]} ${t.d}.`; };
const partyHu = (us: UsState, id: PartyId | ''): string => (id ? label(us, id).n : 'független');

// ================================================================ a játékos állapota
const career = (w: World): UsCareer | undefined => w.player?.us;
/** A futó pálya és a játékos személye; `null`, ha nincs, vagy lezárult. */
function mine(w: World): { c: UsCareer; us: UsState; p: UsPerson } | null { const c = w.player?.us, us = w.us; if (!c || !us || c.end) return null; const p = person(us, c.p); return p && p.dead === undefined ? { c, us, p } : null; }
/** Ennyi hellyel vág a napló a korlátja alá, hogy ne minden bejegyzésnél ritkuljon. */
const SLACK = 10;
/** A pálya eseménye; `m`: mérföldkő. A korlát elérésekor előbb a legrégebbi napi ügyek (szavazások, javaslatok) hullanak ki; ha már csak mérföldkő van, a pálya kezdetét követő legrégebbiek. */
function log(w: World, c: UsCareer, t: string, m = false): void {
  c.log.push(m ? { d: w.day, t, m: 1 } : { d: w.day, t }); let n = c.log.length > CAPS.careerLog ? c.log.length - CAPS.careerLog + SLACK : 0; if (!n) return;
  c.log = c.log.filter((x) => x.m === 1 || n-- <= 0); if (n > 0) c.log.splice(1, n);
}
const sum4 = (e: readonly number[]): number[] => { let t = 0; for (const x of e) t += x; const o = e.map((x) => r4(x / t)); o[3] = r4(1 - o[0] - o[1] - o[2]); return o; };
/** A személy játékosjelölése a people.ts függvényével: a korábbi jelölés (meglévő személy átvételekor, új pálya kezdetén a korábbi játékosé) ugyanazzal a hívással törlődik. */
function mark(w: World, p: UsPerson): void { if (!isFict(p.id)) throw new Error('csak kitalált személy lehet a játékos: ' + p.id); setMe(w, p.id); }
/** Még versenyben van-e a jelölt: a mezőny összeállításáig bárki, utána csak a továbbjutó (az előválasztás kiesettje a verseny lezárásáig a mezőny listáján marad). */
const stands = (r: UsRace, pid: Pid): boolean => r.c.some((c) => c.p === pid && c.out === undefined && (r.stg === 'field' || r.stg === 'prim' || c.w === 1));
/** A játékos egy le nem zárt verseny listáján (a race.ts a kiesettet is a verseny lezárásáig foglaltnak tekinti). */
const running = (us: UsState, pid: Pid): UsRace | undefined => us.el.races.find((r) => r.stg !== 'done' && r.c.some((c) => c.p === pid && c.out === undefined));
/** Elnökjelölési küzdelem vagy elnökválasztás, amelyben a játékos érintett (a jelölt éve), különben 0. */
function presRun(us: UsState, pid: Pid): number {
  for (const n of us.el.nom) if (n.stg !== 'done' ? n.c.some((c) => c.p === pid && c.out === undefined) : (n.nom === pid || n.vp === pid) && !(us.el.ec?.y === n.y && us.el.ec.stg === 'done') && !(us.fed.term.from > 0 && yearOf(us.fed.term.from) > n.y)) return n.y;
  return 0;
}
const waits = (us: UsState, pid: Pid): OfficeKey | undefined => us.nx.find((e) => e.h === pid)?.of;
/** Futó jelöltség bármely fajtája, illetve hivatalba lépésre várakozás. */
const engaged = (us: UsState, pid: Pid): boolean => !!running(us, pid) || presRun(us, pid) > 0 || waits(us, pid) !== undefined;

/**
 * A világ amerikai részének külön másolata (a többi rész közös, mert ezek a parancsok nem írják): a több lépésből álló parancsok előbb itt futnak le, így hiba esetén a valódi állapot érintetlen marad.
 * A másolaton futó sorsolások ugyanazok, mint a valódi végrehajtáskor.
 */
function copyOf(w: World): World {
  const c = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T, v: World = { ...w, us: c(w.us), rng: c(w.rng), countries: { ...w.countries }, player: w.player ? c(w.player) : null };
  if (w.countries.USA) v.countries.USA = c(w.countries.USA); return v;
}
/** Az első olyan hiba, amelynek a szabálya a parancs előtti állapotban még teljesült: a korábbról örökölt eltérés nem a parancsé. */
function fresh(w: World, bad: readonly string[]): string | undefined { if (!bad.length) return undefined; const rule = (x: string): string => x.slice(0, x.indexOf(': ')), had = new Set(validate(w).map(rule)); return bad.find((x) => !had.has(rule(x))); }
/** Próba egy másolaton: a hiba szövege (a parancs elutasítása, kivétel vagy sérült állapot), vagy `null`. */
export function trial(w: World, run: (v: World) => string | null): string | null {
  const v = copyOf(w); let e: string | null;
  try { e = run(v); if (e === null) { const bad = fresh(w, validate(v)); if (bad) e = `A parancs hibás állapothoz vezetne: ${bad}`; } } catch (x) { e = `A parancs nem hajtható végre: ${(x as Error).message}`; }
  resetQueue(); return e;
}

// ================================================================ lakóhely
/** A tisztség területének legnépesebb megyéje (helyi tisztségnél a megye maga); −1: nincs adat. A képviselőházi körzetnél a szavazás napjára érvényes beosztás szerint. */
function homeFor(us: UsState, of: OfficeKey, day: number): number {
  const r = parseOffice(of), F = faceCols(), by = new Map<number, number>();
  switch (r.k) {
    case 'M': case 'CC': return placeCol('cty')[r.i]; case 'SB': return schoolCol('cty')[r.i]; case 'CE': case 'SH': case 'DA': case 'CB': return r.i;
    case 'SU': case 'SL': { const row = stateChamberRow(r.st, r.k === 'SU' ? 'U' : 'L'), d = row < 0 ? -1 : legSeats(row)[r.i]?.district ?? -1; if (d >= 0) for (const f of facesOf(r.k === 'SU' ? 'su' : 'sl', d)) by.set(F.cty[f], (by.get(F.cty[f]) ?? 0) + F.pop20[f]); break; }
    case 'H': { const M = faceMap(us, planAt(us, day), r.st), fs = facesOf('st', r.st); if (M.d1.length) for (let i = 0; i < fs.length; i++) { const q = M.d1[i] === r.i ? 1 - M.f2[i] : M.d2[i] === r.i ? M.f2[i] : 0; if (q > 0) by.set(F.cty[fs[i]], (by.get(F.cty[fs[i]]) ?? 0) + q * F.pop20[fs[i]]); } break; }
  }
  if (!by.size) { const st = r.st >= 0 ? r.st : -1; return mainCounty(st); }
  let best = -1, v = -1; for (const [c, x] of [...by].sort((a, b) => a[0] - b[0])) if (x > v) { v = x; best = c; } return best;
}
function mainCounty(st: number): number { const S = countyCols().st, P = countyPop2025(); let best = -1, v = -1; for (let c = 0; c < S.length; c++) if (S[c] === st && (P[c] || 0) > v) { v = P[c] || 0; best = c; } return best; }

// ================================================================ indulás
/** Egy indulás feltételeinek eredménye: a választás napja, a már megnyílt verseny, illetve a saját hely versenye, amelyből ki kell szállni. */
interface Way { ok: boolean; why: string; day: number; r?: UsRace; leave?: UsRace; y?: number }
const nope = (why: string, day = 0): Way => ({ ok: false, why, day });
/** A személy eddigi ciklusai a tisztségben a pályaállomásai szerint. */
function terms(p: UsPerson, of: OfficeKey): number { let n = 0; for (const s of p.car) if (s[2] === of) n += s[1] === 'E' || s[1] === 'S' ? 1 : s[1] === 'R' ? Number(s[3] ?? 1) : 0; return n; }
/** A cikluskorlát kizárja-e az indulást: a betöltött tisztségben a letöltött ciklusok, korábbi szolgálat után az egy életre (vagy tartós időszakra) szóló korlátok szerint. A `2in12` és `2in16` szabálynál a modell az összes korábbi ciklust számítja (egyszerűsítés). */
function limited(w: World, of: OfficeKey, p: UsPerson): boolean {
  const lim = termLimit(w, of); if (!(lim > 0)) return false; const r = parseOffice(of); if (p.of === of) return termsServed(w, of) >= lim; const n = terms(p, of); if (n < lim) return false;
  if (r.k === 'G') { const g = String(stRule(w, r.st, 'gov.limit')); if (!g.endsWith('c')) return true; }
  else if (r.k === 'SU' || r.k === 'SL') { if (stNum(w, r.st, 'leg.limit.ret') !== 1) return true; } else return true;
  // egymást követő ciklusokra szóló korlát: egy teljes ciklus kihagyása után újra indulhat
  let last = 0; for (const s of p.car) if (s[2] === of && 'ERTDP'.includes(s[1])) last = Math.max(last, s[0]); return w.day - last < 4 * YEAR - 90;
}
const primOf = (w: World, of: OfficeKey): boolean => raceRules(w, of).prim === 'none';
/** A nevezés utolsó napja: nem függ attól, hogy a motor a versenyt már követi-e. Előválasztásnál annak (a verseny saját, illetve a tagállam szabálya szerinti) napja előtti nap. */
function lastFiling(w: World, of: OfficeKey, day: number, r?: UsRace): number { return primOf(w, of) ? day - (r?.sp ? FILE_SP : FILE_DAYS) : (r?.pd ?? nominationDay(w, stOfOffice(of), day)) - 1; }
/** Nyitva áll-e a nevezés (az elnöki tisztség kivételével): `null`, ha igen, különben az ok. */
function closed(w: World, of: OfficeKey, day: number, r?: UsRace): string | null {
  const us = usOf(w); if (!r && day - w.day > AHEAD) return `A jelöltállítás legfeljebb 14 hónappal a választás előtt nyílik; a következő választás napja ${huDay(day)}`;
  if (!r && kindOf(of) === 'H' && planAt(us, w.day) !== planAt(us, day)) return 'A jelöltállítás az új körzetekben a választás évének elején nyílik.';
  const last = lastFiling(w, of, day, r); if (w.day > last) return `A nevezési határidő lejárt (${huDay(last)})`;
  return r && r.stg !== 'field' && !(r.stg === 'gen' && primOf(w, of)) ? 'A nevezési időszak lezárult.' : null;
}
/**
 * Indulhat-e a személy most a tisztségért, és hogyan. Nem ír az állapotba. A törvényes feltételeket (korhatár, lakóhely, párhuzamos jelöltség) a race.ts `mayRun` dönti el, itt a párt, a cikluskorlát, a nevezési időszak és a versenytár férőhelye adódik hozzá.
 */
function way(w: World, of: OfficeKey, p: UsPerson): Way {
  const us = usOf(w); let t: ReturnType<typeof parseOffice>; try { t = parseOffice(of); } catch { return nope('Ismeretlen tisztség.'); }
  if (t.k === 'VP') return nope('Alelnöknek önállóan nem lehet indulni: az alelnökjelöltet a párt elnökjelöltje választja.');
  if (t.k === 'C' || t.k === 'J') return nope('Ez a tisztség kinevezéssel tölthető be.'); if (t.k !== 'P' && !(stOfOffice(of) >= 0)) return nope('Ismeretlen tisztség.');
  if (p.dead !== undefined) return nope('A pálya lezárult.'); if (us.on !== 1 && levelOf(of) === 'F') return nope('A szövetségi alkotmányos rend szünetel, most nincs szövetségi választás.');
  if (t.k !== 'H' && !exists(us, of)) return nope('Ez a tisztség nem létezik.'); if (officeKind(w, of) !== 'el') return nope('Ez a tisztség nem választással tölthető be.'); if (t.k === 'LG' && joint(w, t.st)) return nope('Ebben a tagállamban a kormányzóhelyettest a kormányzóval közös listán választják, önállóan nem lehet indulni.');
  const r0 = t.k === 'P' ? undefined : raceOf(us, of), day = r0 ? r0.day : nextRegular(w, of, w.day); if (!(day > 0)) return nope('A tisztségre nincs kitűzött választás.');
  if (t.k === 'H' && !(t.i >= 1 && t.i <= (planAt(us, day).n[t.st] ?? 0))) return nope('Ez a körzet a következő választáson nem létezik.', day);
  const w0 = waits(us, p.id); if (w0 !== undefined) return nope(`Már megválasztották egy másik tisztségre, és hivatalba lépésre vár: ${officeHu(w0)}.`, day);
  if (r0?.c.some((c) => c.p === p.id)) return nope(r0.c.some((c) => c.p === p.id && c.out === undefined) ? 'Már jelölt ebben a versenyben.' : 'Ebből a versenyből már kiszállt.', day);
  const y0 = presRun(us, p.id), cur = running(us, p.id); if (y0 && t.k !== 'P') return nope(`Az elnökválasztási küzdelem résztvevője (${y0}); előbb ki kell szállni belőle.`, day);
  const leave = cur && cur.of === p.of && (cur.stg === 'field' || (cur.stg === 'gen' && primOf(w, cur.of))) && cur.c.some((c) => c.p === p.id && c.inc === 1) ? cur : undefined; if (cur && !leave) return nope(stands(cur, p.id) ? `Már indul egy másik tisztségért: ${officeHu(cur.of)}.` : `Az elveszített jelölés versenye még nem zárult le (${officeHu(cur.of)}); a ${huDay(cur.day)} napi választás után indulhat újra.`, day);
  if (limited(w, of, p)) return nope(`A cikluskorlát (${termLimit(w, of)} ciklus) miatt nem indulhat.`, day);
  // a törvényes feltételek a visszavonulás és a saját helyért futó verseny nélkül nézve: ezeket az indulás maga rendezi
  let v = w; if (leave || p.out !== undefined) { const q = { ...p }; delete q.out; v = { ...w, us: { ...us, el: { ...us.el, races: us.el.races.filter((r) => r !== leave) }, ppl: { ...us.ppl, a: { ...us.ppl.a, [p.id]: q } } } }; }
  if (!mayRun(v, p.id, of, day)) return nope(t.k !== 'P' && p.st !== stOfOffice(of) ? `Lakóhelye másik tagállamban van (${stInfo(p.st).hu}).` : age(day, p) < 35 && t.k === 'P' ? `Az elnöki tisztség korhatára 35 év, a választás évében a ${age(day, p)}. évét tölti be.` : `A törvényes feltételek (korhatár, lakóhely) nem teljesülnek; a választás évében a ${age(day, p)}. évét tölti be.`, day);
  if (t.k === 'P') {
    const y = yearOf(day); if (!p.p) return nope('Elnökjelölt csak egy párt jelölési folyamatában indulhat.', day); const n = nomination(us, p.p, y);
    if (!n) return nope(`A párt ${y}. évi elnökjelölési folyamata még nem kezdődött el (a választás előtti év elején indul), vagy a párt nem állít országos jelöltet.`, day);
    if (n.c.some((c) => c.p === p.id)) return nope('Ebben a jelölési küzdelemben már szerepelt.', day); if (n.stg !== 'inv') return nope('Az elnökjelölési előválasztások már elkezdődtek.', day); return { ok: true, why: `a jelölési küzdelem ${y}. évi választásra szól`, day, y };
  }
  const shut = closed(w, of, day, r0); if (shut !== null) return nope(shut, day); if (r0) return { ok: true, why: `a választás napja ${huDay(day)}`, day, r: r0, ...(leave ? { leave } : {}) };
  if (us.el.races.length >= CAPS.races && !us.el.races.some((r) => r.stg === 'done')) return nope(`Az egyszerre követett versenyek száma elérte a korlátot (${CAPS.races}); később újra meg lehet próbálni.`, day);
  return { ok: true, why: `a választás napja ${huDay(day)}`, day, ...(leave ? { leave } : {}) };
}
const age = (day: number, p: UsPerson): number => yearOf(day) - p.b;
/** A játékos számára most elérhető lépések (a felület gombjaihoz): indulhat-e egy tisztségért, és ha nem, miért nem. */
export function canRun(w: World, of: OfficeKey): { ok: boolean; why: string } { const m = mine(w); if (!m) return { ok: false, why: 'Nincs futó pálya.' }; const x = way(w, of, m.p); return { ok: x.ok, why: x.why }; }
function run(w: World, c: UsCareer, of: OfficeKey): string | null {
  const us = usOf(w), p = person(us, c.p)!, k = way(w, of, p); if (!k.ok) return k.why;
  if (kindOf(of) === 'P') {
    if (p.out !== undefined) comeback(w, p.id); if (!enterNomination(w, p.p, k.y!, p.id)) return 'A párt jelölési folyamatába nem lehet belépni (korhatár vagy cikluskorlát).';
    if (k.leave) withdraw(w, k.leave, p.id, ['1 magasabb tisztségért indul']); c.race = 'P@' + k.y; c.rs = 'inv'; log(w, c, `Indul az elnökjelöltségért (${partyHu(us, p.p)}, ${k.y}).`, true); return null;
  }
  const r = k.r ?? open(w, of, k.day, { force: 1 }); if (!r) return `Az egyszerre követett versenyek száma elérte a korlátot (${CAPS.races}); később újra meg lehet próbálni.`;
  if (p.out !== undefined) comeback(w, p.id); if (k.leave) withdraw(w, k.leave, p.id, ['1 másik tisztségért indul']);
  if (!r.c.some((x) => x.p === p.id)) { const x = enter(w, r, p.id, p.p); if (primOf(w, of)) x.w = 1; } // előválasztás nélküli tisztségnél a jelölt azonnal az általános választás résztvevője (a race.ts így kéri a hívótól)
  c.race = r.id; c.rs = r.stg; log(w, c, `Indul a választáson: ${officeHu(of)}; a szavazás napja ${huDay(r.day)}`, true);
  usLog(w, { k: 'career', lv: levelOf(of), ...unitOf(of), t: '{p0} indul a választáson: {o0}.', why: [`a játékos döntése; a választás napja ${huDay(r.day)}`, `a mezőny ${r.c.filter((x) => x.out === undefined).length} fős`], a: [p.id], o: [of], p: p.p ? [p.p] : [], src: 'user', wt: 0.4 }); return null;
}
const unitOf = (of: OfficeKey): { u?: string } => { const r = parseOffice(of); return r.st >= 0 ? { u: USPS[r.st] } : r.k === 'M' || r.k === 'CC' ? { u: 'pl:' + r.i } : r.k === 'SB' ? { u: 'sd:' + r.i } : r.i >= 0 && levelOf(of) === 'L' ? { u: 'cty:' + r.i } : {}; };
/** Visszalépés a futó versenyből vagy a jelölési küzdelemből. */
function leave(w: World, c: UsCareer): string | null {
  const us = usOf(w), r = running(us, c.p); if (r) {
    if (!stands(r, c.p)) return 'A jelölésért folyó versenyben már alulmaradt, nincs miből kiszállni.';
    if (r.stg !== 'field' && r.stg !== 'gen') return 'A szavazás már megkezdődött, a versenyből nem lehet kiszállni.'; withdraw(w, r, c.p, ['a játékos döntése, 1 jelölt kiszállt']); log(w, c, `Kiszállt a versenyből: ${officeHu(r.of)}.`, true); delete c.race; delete c.rs; return null;
  }
  const y = presRun(us, c.p), p = person(us, c.p)!; if (!y) return 'Nincs futó jelöltség.'; if (!leaveNomination(w, p.p, y, c.p)) return 'A párt hivatalos elnökjelöltje már nem léphet vissza.'; log(w, c, `Kiszállt az elnökjelölési küzdelemből (${y}).`, true); delete c.race; delete c.rs; return null;
}

// ================================================================ kezdés
/** A `day` napig (azt is beleértve) tartott utolsó rendes választás napja. */
function lastElection(w: World, of: OfficeKey): number { let e = 0; for (let d = nextRegular(w, of, w.day - 2557); d > 0 && d <= w.day; d = nextRegular(w, of, d)) e = d; return e; }
const SEATS = new Set(['CC', 'CB', 'SB', 'SU', 'SL']);
/** A párt tömbjének jele pártonkívüli testületben. */
const blocCh = (us: UsState, p: PartyId | ''): 'A' | 'B' => { const g = us.env.top.includes(p) ? p : caucusWith(us, p) || us.env.top[0]; return g === us.env.top[1] ? 'B' : 'A'; };
/** Megyei testület oszlopai: a kezdőnapon még nem léteznek (az első helyi választás hozza létre őket). */
const noBoard = (us: UsState, i: number): boolean => !us.cty.bs[i] && countyCols().gov[i] === 1 && bodySeats('CB', i).n > 0 && (countyPop2025()[i] || 0) >= 100_000;
/**
 * Betölthető-e a hely kezdő tisztségként: testületi hely, amelynek nincs névvel nyilvántartott (valós vagy kitalált) betöltője, és amelynek a pártja (ahol a hely párthoz kötött) megegyezik a játékoséval, így a testület összetétele nem változik.
 * `ch`: a hely pártjele, ahogyan a beülés után áll; `party` = null: csak a hely állapota számít.
 */
function seatFree(w: World, of: OfficeKey, party: PartyId | '' | null): { ok: boolean; why: string; ch: string; p: PartyId | '' | null } {
  const us = usOf(w), no = (why: string): { ok: boolean; why: string; ch: string; p: null } => ({ ok: false, why, ch: '', p: null }), r = parseOffice(of); if (!SEATS.has(r.k)) return no('Kezdő tisztség csak testületi hely lehet; más tisztségért jelöltként lehet indulni.');
  if (r.k === 'CB' && noBoard(us, r.i) ? !((r.seat ?? 0) < bodySeats('CB', r.i).n) : !exists(us, of)) return no('Ez a hely nem létezik.');
  const h = r.k === 'CB' && noBoard(us, r.i) ? null : holder(us, of); if (h && isReal(h.h)) return no('A helyet dokumentált valós személy tölti be; valós személyt a játék nem szorít ki a hivatalából.'); if (h && isFict(h.h)) return no('A helyet egy névvel nyilvántartott kitalált személy tölti be.');
  if (h && h.h === VACANT) return no('A hely betöltetlen, a betöltéséről választás vagy kinevezés dönt, a szabályoknak megfelelően.');
  const ch = h ? packedCh(us, of) ?? NODATA : NODATA, np = !partisan(w, of);
  if (r.k === 'SU' || r.k === 'SL') {
    const nx = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L')?.nx; if (nx && (nx.p[r.i] !== ch || nx.h[r.i] !== undefined || nx.r[r.i] === '1')) return no('A helyre már más képviselőt választottak, aki hamarosan hivatalba lép.');
    if (ch === NODATA) return no('A hely pártja nem dokumentált.'); const at = partyAt(us, ch), id = at.k === 'party' ? at.id : at.k === 'ind' ? '' : null; if (party !== null && id !== null && id !== party) return no(`A hely a következő párté: ${partyHu(us, id)}.`); return { ok: true, why: '', ch, p: id };
  }
  if (np) { if (party !== null && (ch === 'A' || ch === 'B') && ch !== blocCh(us, party)) return no('A pártonkívüli testület helye a másik politikai tömbhöz húz.'); return { ok: true, why: '', ch: ch === 'A' || ch === 'B' ? ch : party === null ? ch : blocCh(us, party), p: ch === 'A' ? us.env.top[0] : ch === 'B' ? us.env.top[1] : null }; }
  const at = partyAt(us, ch), id = at.k === 'party' ? at.id : at.k === 'ind' ? '' : null; if (party !== null && id !== null && id !== party) return no(`A hely a következő párté: ${partyHu(us, id)}.`);
  return { ok: true, why: '', ch: id !== null ? ch : party === null ? ch : party ? chOf(us, party) : IND, p: id };
}
/** A játékos beültetése a testületi helyre (a hely eddigi, név nélkül nyilvántartott betöltőjének helyére). */
function sit(w: World, of: OfficeKey, p: UsPerson, ch: string): void {
  const us = usOf(w), r = parseOffice(of), start = w.day === us.d0; if (r.k === 'CB' && noBoard(us, r.i)) { const n = bodySeats('CB', r.i).n; putCol(w, 'cty.bs', { p: NODATA.repeat(n), y: 'AA'.repeat(n), o: NODATA.repeat(n) }, r.i); }
  const h = holder(us, of)!, e = lastElection(w, of) || w.day, y = h.since > 0 ? yearOf(h.since) : yearOf(e); putSeat(w, of, ch, y, '-', { h: p.id, ...(p.cu ? { cu: p.cu } : {}) });
  if (start) station(w, p.id, 'E', of, undefined, Math.min(e, w.day)); // a kezdőnapon a beültetés nem ír állomást
  if (r.k !== 'SU' && r.k !== 'SL') return; const k = r.k === 'SU' ? 'U' : 'L', nx = chamber(us, r.st, k)?.nx; if (!nx || nx.h[r.i] === p.id) return;
  // a már megválasztott, de meg nem alakult összetételben is ő ül a helyen (azonos párt, név nélkül nyilvántartott hely)
  const c = chamber(us, r.st, k)!, cut = (s: string, t: string, n = 1): string => s.slice(0, r.i * n) + t + s.slice((r.i + 1) * n); electChamber(w, r.st, k, { ...nx, y: cut(nx.y, c.y.slice(2 * r.i, 2 * r.i + 2), 2), o: cut(nx.o, '-'), c: cut(nx.c, c.c[r.i]), r: cut(nx.r, '0'), h: { ...nx.h, [r.i]: p.id } });
}
export interface StartOption { k: 'seat' | 'run'; of: OfficeKey; t: string; day?: number; note?: string; /** a hely pártja; hiányzik, ha bármely párttal betölthető */ p?: PartyId | '' }
/** Ennyi nagyváros, megye és iskolakörzet testülete szerepel a kezdési lehetőségek között tagállamonként (a felület terhelésének korlátja). */
const LIST_N = 8;
/** A tagállam helyi testületei, népesség szerint csökkenő sorrendben: [tisztségfajta, sorszám]. */
function bodies(us: UsState, st: number): ['CC' | 'CB' | 'SB', number][] {
  const pst = placeCol('st'), pop = placeOwnPop(), C = countyCols(), P = countyPop2025(), sst = schoolCol('st'), city: number[] = [], cty: number[] = [], sd: number[] = [];
  for (let i = 0; i < us.loc.city.length; i++) if (pst[i] === st && bodySeats('CC', i).n > 0) city.push(i); for (let i = 0; i < C.st.length; i++) if (C.st[i] === st && (us.cty.bs[i] || noBoard(us, i))) cty.push(i); for (let i = 0; i < schoolCount() && sd.length < LIST_N; i++) if (sst[i] === st) sd.push(i);
  city.sort((a, b) => pop[b] - pop[a] || a - b); cty.sort((a, b) => (P[b] || 0) - (P[a] || 0) || a - b);
  return [...city.slice(0, LIST_N).map((i): ['CC', number] => ['CC', i]), ...cty.slice(0, LIST_N).map((i): ['CB', number] => ['CB', i]), ...sd.map((i): ['SB', number] => ['SB', i])];
}
const bodyKey = (k: 'CC' | 'CB' | 'SB', i: number, s: number): OfficeKey => (k === 'CC' ? OF.council(i, s) : k === 'CB' ? OF.board(i, s) : OF.school(i, s));
/** Testületenként és pártonként az első betölthető hely. */
function freeSeats(w: World, st: number, lv?: 'S' | 'L'): { of: OfficeKey; p: PartyId | '' | null }[] {
  const us = usOf(w), out: { of: OfficeKey; p: PartyId | '' | null }[] = [], from = (n: number, key: (i: number) => OfficeKey): void => { const seen = new Set<string>(); for (let i = 0; i < n; i++) { const of = key(i), f = seatFree(w, of, null), id = String(f.p); if (!f.ok || seen.has(id)) continue; seen.add(id); out.push({ of, p: f.p }); } };
  if (lv !== 'S') for (const [k, i] of bodies(us, st)) from(bodySeats(k, i).n, (s) => bodyKey(k, i, s));
  if (lv !== 'L') for (const c of us.st[st]?.leg ?? []) from(c.n, (i) => OF.leg(st, c.k, i)); return out;
}
/** A kezdési lehetőségek egy tagállamban: betölthető helyi és tagállami helyek (ahol nincs névvel dokumentált valós betöltő), és a következő választások, amelyeken jelöltként indulhat. Nem ír az állapotba. */
export function startOptions(w: World, st: number): StartOption[] {
  const us = w.us; if (!us?.st[st]) return []; const out: StartOption[] = [], u = us.st[st];
  for (const x of freeSeats(w, st)) out.push({ k: 'seat', of: x.of, t: officeHu(x.of), note: x.p === null ? 'bármely párttal betölthető hely' : `a hely pártállása: ${partyHu(us, x.p)}`, ...(x.p === null ? {} : { p: x.p }) });
  const add = (of: OfficeKey): void => {
    if (kindOf(of) !== 'P' && (kindOf(of) !== 'H' && !exists(us, of) || officeKind(w, of) !== 'el' || (kindOf(of) === 'LG' && joint(w, st)))) return; if (us.on !== 1 && levelOf(of) === 'F') return;
    const r = kindOf(of) === 'P' ? undefined : raceOf(us, of), day = r ? r.day : nextRegular(w, of, w.day); if (!(day > w.day)) return;
    const open = kindOf(of) === 'P' ? us.el.nom.some((n) => n.y === yearOf(day) && n.stg === 'inv') : closed(w, of, day, r) === null; out.push({ k: 'run', of, t: officeHu(of), day, note: open ? 'a nevezés nyitva áll' : 'a nevezés most nem lehetséges' });
  };
  add('P'); for (const s of us.fed.sen) if (s.st === st) add(OF.sen(st, s.cl)); const hd = nextRegular(w, `H:${USPS[st]}-1`, w.day), n = hd > 0 && u.k === 'state' ? planAt(us, hd).n[st] ?? 0 : 0; for (let d = 1; d <= n; d++) add(OF.house(st, d)); if (us.fed.del.some((d) => d.st === st)) add(OF.del(st));
  for (const k of ['G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP'] as const) add(OF.st(k, st)); for (const c of u.leg) { let best: OfficeKey | '' = '', b = Infinity; for (let i = 0; i < c.n && i < 4; i++) { const of = OF.leg(st, c.k, i), d = nextRegular(w, of, w.day); if (d > 0 && d < b) { b = d; best = of; } } if (best) add(best); }
  for (const [k, i] of bodies(us, st)) { if (k === 'CC') add(OF.mayor(i)); if (k === 'CB') { for (const q of ['CE', 'SH', 'DA'] as const) if (exists(us, OF.cty(q, i))) add(OF.cty(q, i)); } if (k !== 'CB' || us.cty.bs[i]) add(bodyKey(k, i, 0)); }
  return out;
}
type Start = Extract<UsCommand, { c: 'start' }>;
// ---------------------------------------------------------------- beírt nevek szűrése
/** Betűk, amelyeket az ékezetbontás nem választ szét. */
const PLAIN_CH: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ħ: 'h', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th' };
/** Névhez tapadó magyar és angol cím, utótag, amely önmagában nem név. */
const TITLES = new Set(['ifj', 'ifjabb', 'id', 'idosb', 'ozv', 'dr', 'prof', 'ur', 'uram', 'asszony', 'elnok', 'alelnok', 'szenator', 'kepviselo', 'kormanyzo', 'polgarmester', 'miniszter', 'biro', 'mr', 'mrs', 'ms', 'president', 'senator', 'governor', 'jr', 'sr']);
/** Névhez tapadó magyar végződések ékezet nélkül: személynévnél az asszonynév képzője („…né”), pártnévnél a ragozott és képzett alakok is („…ista”, „…ért”, „…féle”). */
const NAME_END = /^ne$/, PARTY_END = /^(i|e|k|ek|ok|ak|ne|ert|ist.*|izm.*|fele.*|part.*|nak|nek|val|vel)$/;
const wordsOf = (t: string): string[] => t.toLowerCase().replace(/[øłđðħıßæœþ]/g, (c) => PLAIN_CH[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z']+/).map((x) => x.replace(/'/g, '')).filter(Boolean);
/** Az összevetett szóalakok: a szó, a két szomszédos töredék egybeírva, és a szó a lehetséges végződései nélkül. */
function formsOf(L: readonly string[], end: RegExp): { i: number; j: number; t: string }[] { const o: { i: number; j: number; t: string }[] = []; const add = (i: number, j: number, t: string): void => { o.push({ i, j, t }); for (let n = end === NAME_END ? 2 : 3; n < t.length; n++) if (end.test(t.slice(n))) o.push({ i, j, t: t.slice(0, n) }); }; L.forEach((x, i) => { add(i, i, x); if (i + 1 < L.length) add(i, i + 1, x + L[i + 1]); }); return o; }
/** Valós személy nevét adja-e a szöveg bármely két szava, tetszőleges sorrendben (a magyar névsorrend, a közbeékelt név, a cím és a végződés sem kibúvó). */
function hidesReal(t: string, end: RegExp): boolean { const L = wordsOf(t).filter((x) => !TITLES.has(x)).slice(0, 8), F = formsOf(L, end); for (const a of F) if (a.t.length > 1) for (const b of F) if (b.t.length > 1 && (a.j < b.i || b.j < a.i) && isKeyedName(a.t + ' ' + b.t)) return true; const R = t.split(/[\s,]+/).filter((x) => x).slice(0, 8); return R.some((a, i) => R.some((b, j) => i !== j && isKeyedName(a + ' ' + b))); } // a szóközzel tagolt alak a kötőjeles nevekhez
/** Használható-e a szöveg a játékos neveként; `null`, ha igen. */
export function badPlayerName(n: string): string | null {
  if (typeof n !== 'string') return 'Meg kell adni a szereplő nevét.'; const t = n.trim(); if (!t || t.length > 60 || /[^\p{Script=Latin}\p{M}\s.,'’-]/u.test(t)) return 'Ez a név nem használható: 1–60 latin betű, szóköz, pont, kötőjel és aposztróf állhat benne.';
  if (wordsOf(t).filter((x) => x.length > 1 && !TITLES.has(x)).length < 2) return 'Ez a név nem használható: teljes név kell, legalább két kiírt szó (kezdőbetű és cím nem számít annak).';
  return isRealName(t) || realNameIn(t) || hidesReal(t, NAME_END) ? 'Ez a név nem használható: valós közszereplő neve.' : null;
}
function start(w: World, q: Start): string | null {
  const us = usOf(w), old = career(w), op = old ? person(us, old.p) : undefined; if (old && !old.end && op && op.dead === undefined && op.out === undefined) return 'Már fut egy pálya; új kezdéshez előbb vissza kell vonulni.';
  /* Egyszerre egy személy lehet a játékosé (people.ts: setMe): élő saját lakó mellett az országos pálya elvenné tőle a jelölést. */
  const F = us.x?.fiction; if (F && F.me !== undefined && Object.hasOwn(F.r, F.me)) return ONE_ME + ' A fiktív városban saját lakód van, ezért országos pálya mellette nem indítható.';
  if (w.player && !old && w.focus !== 'USA') return 'A játékos egy másik ország szereplője.'; if (op && waits(us, op.id) !== undefined) return 'A korábbi játékos még hivatalba lépésre vár.';
  let of = q.of; if (of !== undefined) try { parseOffice(of); } catch { return 'Ismeretlen tisztség.'; }
  const as = q.as ?? (of === undefined || SEATS.has(kindOf(of)) ? 'seat' : 'run'); if (as === 'run' && of === undefined) return 'Jelöltként induláshoz meg kell adni a tisztséget.';
  let p: UsPerson | null = null;
  if (q.pid !== undefined) {
    if (isReal(q.pid)) return 'Valós személy nem vehető át.'; const x = isFict(q.pid) ? person(us, q.pid) : undefined; if (!x || x.dead !== undefined || x.out !== undefined) return 'Nincs ilyen élő, a közéletben lévő kitalált személy.';
    const a = yearOf(w.day) - x.b; if (a < AGE_LO) return `Az átvehető személy legalább a ${AGE_LO}. évét betöltötte.`; if (engaged(us, x.id)) return 'A személy éppen jelölt, vagy megválasztott tisztségre vár, ezért most nem vehető át.';
    if (of !== undefined && x.of !== undefined && (as === 'run' ? false : x.of !== of)) return `A személy már betölt egy tisztséget (${officeHu(x.of)}), ezért másik helyre nem ültethető.`; p = x;
  } else {
    if (!(q.st >= 0) || !us.st[q.st]) return 'Ismeretlen tagállam.'; if (q.sx !== 0 && q.sx !== 1) return 'Hibás adat a szereplő neménél.'; const a = yearOf(w.day) - q.b; if (!Number.isInteger(q.b) || a < AGE_LO || a > AGE_HI) return `A szereplő a kezdéskor ${AGE_LO} és ${AGE_HI} év közötti lehet.`;
    const bad = badPlayerName(q.name); if (bad) return bad;
    if (q.party !== '' && !live(us).some((x) => x.id === q.party && (x.only === undefined || x.only === q.st))) return 'Ez a párt a tagállamban nem működik.'; if (q.cu !== undefined && !(q.party && currents(us.par.find((x) => x.id === q.party)!).some((x) => x.id === q.cu))) return 'Nincs ilyen áramlat a pártban.';
  }
  const party = p ? p.p : q.party, st = p ? p.st : q.st, keep = p !== null && p.of !== undefined && as === 'seat' && (of === undefined || of === p.of);
  if (as === 'seat' && !keep) {
    if (of === undefined) { if (q.lv === 'F') return 'Szövetségi szinten jelöltként lehet kezdeni: meg kell adni a megpályázott tisztséget.'; of = freeSeats(w, st, q.lv).find((x) => seatFree(w, x.of, party).ok)?.of; if (of === undefined) return p ? enlist(w, p) : 'Ebben a tagállamban ezen a szinten most nincs ezzel a párttal betölthető hely.'; }
    if (stOfOffice(of) !== st) return 'A tisztség nem ebben a tagállamban van.'; const f = seatFree(w, of, party); if (!f.ok) return f.why;
  }
  if (as === 'run' && stOfOffice(of!) >= 0 && stOfOffice(of!) !== st) return 'A tisztség nem ebben a tagállamban van.';
  if (!p) {
    const day = nextRegular(w, of!, w.day), home = kindOf(of!) === 'P' ? mainCounty(st) : homeFor(us, of!, day > 0 ? day : w.day);
    p = create(w, { st, party, name: q.name, sx: q.sx, b: q.b, key: `${of!}@${w.day}/jatekos`, me: 1, ...(home >= 0 ? { home } : {}), ...(q.cu !== undefined ? { cu: q.cu } : {}) }); if (!p) return 'Ez a név nem használható: üres, túl hosszú, tiltott jelet tartalmaz, vagy valós közszereplő neve.';
    if (party && !p.cu) setCurrent(w, p.id, nearCu(us, party, ownPos(p))); if (!party) { const g = caucusWith(us, '', ownPos(p)); if (g) setParty(w, p.id, '', [], g, 1); }
  }
  return enlist(w, p, as === 'seat' && !keep ? of : undefined, as === 'run' ? of : undefined);
}
/** A személyhez legközelebb álló élő áramlat a pártban. */
function nearCu(us: UsState, party: PartyId, pos: readonly number[]): string | undefined { const L = currents(us.par.find((x) => x.id === party)!); let b: string | undefined, d = Infinity; for (const c of L) { const v = dist(c.pos, pos); if (v < d) { d = v; b = c.id; } } return b; }
/** A pálya felvétele: a személy megjelölése, a beültetés vagy a jelöltség. */
function enlist(w: World, p: UsPerson, sitAt?: OfficeKey, runFor?: OfficeKey): string | null {
  const us = usOf(w); mark(w, p);
  const c: UsCareer = { p: p.id, eff: [0.25, 0.25, 0.25, 0.25], log: [], q0: p.q, d0: w.day, at: {}, ask: [] };
  if (!w.player) w.player = { actor: '', party: null, capital: 0, influence: 0, actions: 0, delegate: {}, log: [], inbox: 0 } satisfies Player; w.player.us = c;
  if (sitAt !== undefined) { const f = seatFree(w, sitAt, p.p); if (!f.ok) return f.why; sit(w, sitAt, p, f.ch); }
  if (p.of !== undefined) c.of = p.of; log(w, c, p.of ? `A pálya kezdete: ${officeHu(p.of)}; párt: ${partyHu(us, p.p)}.` : `A pálya kezdete a közéletben, tisztség nélkül; párt: ${partyHu(us, p.p)}.`, true);
  usLog(w, { k: 'career', lv: p.of ? levelOf(p.of) : 'S', ...(p.of ? unitOf(p.of) : { u: USPS[p.st] }), t: p.of ? '{p0} személyében a játékos kezdte meg a pályáját: {o0}.' : '{p0} személyében a játékos kezdte meg a pályáját.', why: ['a játékos döntése, 1 új pálya kezdődött'], a: [p.id], ...(p.of ? { o: [p.of] } : {}), p: p.p ? [p.p] : [], src: 'user', wt: 0.4 });
  if (runFor !== undefined) { const e = run(w, c, runFor); if (e !== null) return e; } else own(w, c, p); return null;
}

// ================================================================ döntésre váró ügyek
/** A döntésre váró ügy (ha van). */
export function pending(us: UsState, w: World): UsChoice | undefined { return w.us === us && !w.player?.us?.end ? w.player?.us?.pend : undefined; }
const asked = (c: UsCareer, ref: string): boolean => c.ask.includes(ref);
/** Új ügy felvétele; egy kérdés egyszer tehető fel, betelt várólistánál elmarad (ekkor a testület a játékos nélkül, a hivatal a szokásos rend szerint dönt). */
function put(w: World, c: UsCareer, x: Omit<UsChoice, 'd'>): boolean {
  if (asked(c, x.ref) || full(c)) return false; const ch: UsChoice = { d: w.day, ...x, why: x.why.slice(0, CAPS.why) };
  /* Ami már a felvétel pillanatában okafogyott (például a tisztség utolsó napján feltett kérdés), nem kerül a listára: a játék ne álljon meg olyan kérdés miatt, amelyre nem lehet válaszolni. */
  if (moot(w, c, ch)) return false; c.ask.push(x.ref); if (c.ask.length > ASKED) c.ask.splice(0, c.ask.length - ASKED);
  if (!c.pend) c.pend = ch; else (c.more ??= []).push(ch); return true;
}
function take(c: UsCareer, x: UsChoice): void { if (c.pend === x) { const n = c.more?.shift(); if (n) c.pend = n; else delete c.pend; } else if (c.more) c.more = c.more.filter((q) => q !== x); if (c.more && !c.more.length) delete c.more; }
const all = (c: UsCareer): UsChoice[] => [...(c.pend ? [c.pend] : []), ...(c.more ?? [])];
/** Okafogyott-e az ügy: a javaslat már nincs a kamara vagy az elnök előtt, a tisztséget betöltötték, a verseny lezárult, vagy a játékos már nem tölti be a döntésre jogosító tisztséget. */
function moot(w: World, c: UsCareer, x: UsChoice): boolean {
  const us = usOf(w), p = person(us, c.p)!, i = x.ref.indexOf(':'), k = x.ref.slice(0, i), id = x.ref.slice(i + 1);
  if (k === 'm') { const m = us.fed.msr.find((q) => q.id === id); return !m || !chamberOf(p.of) || !votable(m, chamberOf(p.of)!); } if (k === 's') { const m = us.fed.msr.find((q) => q.id === id); return !m || m.st !== 'pres' || p.of !== 'P'; }
  if (k === 'n') { const of = id.slice(0, id.indexOf('@')); return !canName(w, p, of); } if (k === 'r') { const r = raceById(us, id); return !r || r.stg !== 'field' && !(r.stg === 'gen' && primOf(w, r.of)) || !r.c.some((q) => q.p === c.p && q.out === undefined); }
  return id.slice(0, id.indexOf('|')) !== p.of; // testületi és költségvetési ügy: a kulcs a tisztséggel kezdődik
}
/** Az okafogyott ügyek törlése a listáról: a sikeres parancsok végén, hogy egy kiszállás, pártváltás vagy döntés után ne maradjon már eldőlt kérdés a játékos előtt. */
function tidy(w: World, c: UsCareer): void { for (const x of all(c)) if (moot(w, c, x)) take(c, x); }
/** Lejárt és okafogyott ügyek rendezése: a lejárt ügyben a `def` lehetőség érvényesül. */
function settle(w: World, c: UsCareer): void { for (const x of all(c)) if (moot(w, c, x)) take(c, x); else if (w.day > x.due) { take(c, x); const e = act(w, c, x, x.def) ?? (x.ref.startsWith('s:') ? 'a javaslat az alkotmányos határidő leteltével aláírás nélkül hatályba lép' : null); log(w, c, `Határidő után, a játékos döntése nélkül zárult: ${x.t}${e ? ` (${e})` : ''}`); } }
function choose(w: World, c: UsCareer, opt: string, ref?: string): string | null {
  const x = ref === undefined ? c.pend : all(c).find((q) => q.ref === ref); if (!x) return 'Nincs ilyen döntésre váró ügy.'; if (moot(w, c, x)) return 'Az ügy időközben okafogyottá vált; a következő napi lépés leveszi a listáról.';
  const o = x.opts.find((q) => q[0] === opt); if (!o) return 'Ismeretlen lehetőség.'; const e = act(w, c, x, opt); if (e !== null) return e; take(c, x); log(w, c, `${x.t} – döntés: ${o[1]}.`); return null;
}
/** A választott lehetőség végrehajtása a tulajdonos modul függvényével. */
function act(w: World, c: UsCareer, x: UsChoice, opt: string): string | null {
  const us = usOf(w), i = x.ref.indexOf(':'), k = x.ref.slice(0, i), id = x.ref.slice(i + 1), p = person(us, c.p)!;
  switch (k) {
    case 'm': if (opt !== 'free') castPlayer(w, id, opt === 'yes'); return null;
    case 's': if (opt !== 'none') decidePres(w, id, opt === 'yes'); return null;
    case 'n': return opt === 'auto' ? null : name(w, p, id.slice(0, id.indexOf('@')), opt);
    case 'r': { if (opt === 'yes') return null; const r = raceById(us, id)!; withdraw(w, r, c.p, ['a játékos döntése, 1 hivatalban lévő nem indul újra']); log(w, c, `Nem indul újra: ${officeHu(r.of)}.`, true); if (c.race === r.id) { delete c.race; delete c.rs; } return null; }
    case 'b': return parseOffice(p.of!).k === 'G' ? signBill(w, c, p, x.dom!, x.to!, opt === 'yes') : voteBill(w, c, p, x.dom!, x.to!, opt === 'yes' ? 1 : opt === 'no' ? 0 : -1);
    case 'q': return question(w, c, p, opt); case 'g': return budget(w, c, p, opt); default: return 'Ismeretlen ügy.';
  }
}

// ---------------------------------------------------------------- szövetségi szavazás, aláírás
const chamberOf = (of: OfficeKey | undefined): 'H' | 'S' | null => (of?.startsWith('H:') ? 'H' : of?.startsWith('S:') ? 'S' : null);
const votable = (m: UsMeasure, ch: 'H' | 'S'): boolean => (ch === 'H' ? m.st === 'hf' : m.st === 'sf' || m.st === 'cl');
const KIND_HU: Partial<Record<UsMeasure['k'], string>> = { law: 'törvényjavaslat', approp: 'költségvetési törvény', cr: 'átmeneti finanszírozás', debt: 'adósságplafon', recon: 'költségvetési egyeztető csomag', nom: 'kinevezés megerősítése', amend: 'alkotmánymódosítás', admit: 'tagállam felvétele', rule: 'intézményi szabály', imp: 'felelősségre vonás', war: 'háborús felhatalmazás', vp: 'alelnök megerősítése' };
const measureWhy = (us: UsState, m: UsMeasure): string[] => [`a benyújtó: ${partyHu(us, m.by)}; az ügy jelentősége ${num(m.wt, 2)}`, ...(m.dom !== undefined && m.to !== undefined ? [`${DOMAIN_HU[m.dom].hu}: a szövetségi állás ${num(us.fed.pol[m.dom], 2)}, a javaslat ${num(m.to, 2)} (0–1)`] : []), ...m.why.slice(0, 2)];
function federal(w: World, c: UsCareer, p: UsPerson): void {
  const us = usOf(w); if (us.on !== 1) return; const ch = chamberOf(p.of);
  if (ch) for (const m of us.fed.msr) if (votable(m, ch) && m.due - w.day <= ASK_DAYS && m.due > w.day && (m.nom ? kindOf(m.nom.of) === 'J' : m.wt >= ASK_WT) && us.x?.congress?.me?.[m.id] === undefined)
    put(w, c, { k: 'vote', ref: 'm:' + m.id, t: `Szavazás ${ch === 'H' ? 'a Képviselőházban' : 'a Szenátusban'} – ${KIND_HU[m.k]}: ${m.t}`, opts: [['yes', 'igen'], ['no', 'nem'], ['free', 'a frakció szokásos magatartása']], due: m.due - 1, def: 'free', why: measureWhy(us, m) });
  if (p.of === 'P') {
    for (const m of us.fed.msr) if (m.st === 'pres') put(w, c, { k: 'sign', ref: 's:' + m.id, t: `Az elnök előtt – ${KIND_HU[m.k]}: ${m.t}`, opts: [['yes', 'aláírás'], ['no', 'vétó'], ['none', 'aláírás nélkül hagyás']], due: w.day + fedNum(w, 'veto.days'), def: 'none', why: measureWhy(us, m) });
  }
  names(w, c, p);
}

// ---------------------------------------------------------------- kinevezések (kizárólag kitalált személyek)
/** A kormányzói kinevezéssel betölthető, névvel követett tagállami tisztségek (elect-state.ts: a játékos kormányzóra váró helyek). */
const STATE_APP = new Set<string>(['LG', 'AG', 'SS']);
/** Kinevezheti-e a játékos a tisztség új betöltőjét: elnökként kormánytagot és bírót jelölhet (a Szenátus erősíti meg), kormányzóként a megüresedett szenátusi helyre és a kormányzói kinevezéssel betöltendő tagállami tisztségekre nevez ki; amíg a hivatal a szokásos rendben nem lépett. */
function canName(w: World, p: UsPerson, of: OfficeKey): boolean {
  const us = usOf(w), k = kindOf(of); if ((us.on !== 1 && !STATE_APP.has(k)) || !exists(us, of)) return false; if (STATE_APP.has(k)) return p.of === 'G:' + of.slice(3, 5) && holder(us, of)!.h === VACANT && us.x?.['elect-state']?.gv?.[of] !== undefined && !electOf(us, of); if (k === 'S') return p.of === 'G:' + of.slice(2, 4) && holder(us, of)!.h === VACANT && us.x?.['elect-federal']?.ap[of] !== undefined && !electOf(us, of);
  if (p.of !== 'P' || !p.p || us.fed.term.until - w.day < LAME || us.fed.msr.some((m) => m.nom?.of === of) || us.fed.msr.length >= CAPS.msr) return false;
  if (k === 'C') { const s = us.fed.cab.find((q) => 'C:' + q.k === of); return !!s && s.stt !== 'conf'; } return k === 'J' && !holder(us, of)!.h && !us.x?.scotus?.nm[of]?.m;
}
/** A párt, amelyhez a kinevezettnek tartoznia kell: szenátusi helyen ott, ahol a tagállam szabálya megköti, az előd pártja. */
function nameParty(w: World, p: UsPerson, of: OfficeKey): PartyId | '' { if (STATE_APP.has(kindOf(of))) return p.p || usOf(w).env.top[0]; if (kindOf(of) !== 'S') return p.p; const us = usOf(w), r = parseOffice(of), s = us.fed.sen.find((q) => q.st === r.st && q.cl === r.i)!; return String(stRule(w, r.st, 'sen.vac.party')) !== '0' && (s.p === '' || live(us).some((q) => q.id === s.p)) ? s.p : p.p || us.env.top[0]; }
/** Szóba jöhet-e a személy a tisztségre: kitalált, szabad, másutt nem induló, nem jelölt és nem várakozó tagja a pártnak, megfelelő korban; magasabb vagy azonos rangú tisztséget nem hagy el érte. */
function eligible(w: World, of: OfficeKey, pa: PartyId | ''): (p: UsPerson) => boolean {
  const us = usOf(w), k = kindOf(of), own = STATE_APP.has(k), st = k === 'S' || own ? parseOffice(of).st : -1, busy = new Set<Pid>(); for (const e of us.nx) busy.add(e.h); for (const r of us.el.races) if (r.stg !== 'done') for (const q of r.c) if (q.out === undefined) busy.add(q.p); for (const m of us.fed.msr) if (m.nom) busy.add(m.nom.p);
  for (const n of us.el.nom) if (n.stg !== 'done' || n.y >= yearOf(w.day)) { for (const q of n.c) if (q.out === undefined) busy.add(q.p); if (n.nom) busy.add(n.nom); if (n.vp) busy.add(n.vp); }
  return (p) => { if (p.p !== pa || p.dead !== undefined || p.out !== undefined || p.me || busy.has(p.id) || (p.sc ?? 0) > 0.2 || (st >= 0 && p.st !== st) || (p.of !== undefined && (own ? /^(P$|VP$|G:|S:|H:|C:|J:|LG:|AG:|SS:)/ : /^(P$|VP$|G:|S:|C:|J:)/).test(p.of))) return false; const a = ageOf(us, p.id, w.day); return a >= NOM_AGE[0] && a <= (k === 'J' ? 65 : NOM_AGE[1]); };
}
/** A legerősebb szóba jöhető jelöltek; akit egy másik függő kinevezésnél már felkínált a hivatal, az itt nem szerepel, így a döntések nem zárják ki egymást. */
function pool(w: World, c: UsCareer, of: OfficeKey, pa: PartyId | ''): UsPerson[] {
  const fit = eligible(w, of, pa), offered = new Set(all(c).filter((x) => x.k === 'nom').flatMap((x) => x.opts.map((o) => o[0]))), val = (p: UsPerson): number => 0.6 * p.q + 0.6 * p.fame + 0.15 * Math.max(-1, ...p.car.map((s) => ('ERAS'.includes(s[1]) ? RUNGS[kindOf(s[2])] ?? 0 : -1)));
  return persons(usOf(w)).filter((p) => !offered.has(p.id) && fit(p)).map((p) => ({ p, v: val(p) })).sort((a, b) => b.v - a.v || Number(a.p.id.slice(1)) - Number(b.p.id.slice(1))).slice(0, NOM_N).map((x) => x.p);
}
const full = (c: UsCareer): boolean => c.pend !== undefined && (c.more?.length ?? 0) >= MORE;
function names(w: World, c: UsCareer, p: UsPerson): void {
  if (full(c)) return; // a betelt várólistára új jelölés nem kerülhet: a jelöltek keresése naponta ismétlődő felesleges munka volna
  const us = usOf(w), offer = (of: OfficeKey, due: number, what: string, since: number): void => {
    if (full(c) || !canName(w, p, of) || due <= w.day || asked(c, `n:${of}@${since}`)) return; const L = pool(w, c, of, nameParty(w, p, of)), last = (q: UsPerson): string => (q.of ? officeHu(q.of) : q.car.length ? 'korábban: ' + officeHu(q.car[q.car.length - 1][2] || 'P') : 'tisztséget még nem viselt');
    put(w, c, { k: 'nom', ref: `n:${of}@${since}`, t: `${what}: ${officeHu(of)}${kindOf(of) === 'C' ? ` (${of.slice(2)})` : ''}`, opts: [...L.map((q): [string, string] => [q.id, `${last(q)}; kora ${ageOf(us, q.id, w.day)} év, jelölti ereje ${num(q.q, 2)}`]), ['new', 'a közéleten kívülről érkező új jelölt'], ['auto', 'a hivatal szokásos rendje dönt']], due, def: 'auto', why: [`a tisztség ${Math.max(0, w.day - since)} napja vár betöltésre`, `párt: ${partyHu(us, nameParty(w, p, of))}`] });
  };
  if (p.of === 'P') { const sun = w.day + ((7 - weekday(w.day)) % 7 || 7); for (const s of us.fed.cab) if (s.stt !== 'conf') offer('C:' + s.k, sun, 'Kormánytag jelölése', s.since); for (const v of vacancies(w)) if (v.of !== undefined && holder(us, v.of)) offer(v.of, w.day + 13, 'Legfelsőbb bírósági jelölés', w.day - v.days); }
  else if (p.of?.startsWith('G:')) { const ap = us.x?.['elect-federal']?.ap; if (ap) for (const of of keys(ap)) if (of.slice(2, 4) === p.of.slice(2)) offer(of, ap[of] - 1, 'Szenátori kinevezés', holder(us, of)?.vac ?? w.day); const gv = us.x?.['elect-state']?.gv; if (gv) for (const of of keys(gv)) if (of.slice(3, 5) === p.of.slice(2)) offer(of, gv[of] - 1, 'Tagállami kinevezés', gv[of] - NAME_DAYS); }
}
function name(w: World, p: UsPerson, of: OfficeKey, opt: string): string | null {
  const us = usOf(w), pa = nameParty(w, p, of), k = kindOf(of); let q = opt === 'new' ? null : person(us, opt);
  if (opt !== 'new' && (!q || !eligible(w, of, pa)(q))) return 'A jelölt időközben nem elérhető.'; q ??= create(w, { st: k === 'S' || STATE_APP.has(k) ? parseOffice(of).st : p.st, party: pa, key: `${of}@${w.day}/valasztott`, ...(pa ? { cu: p.p === pa && p.cu ? p.cu : nearCu(us, pa, ownPos(p)) } : {}) }); if (!q) return 'Nem sikerült jelöltet találni.';
  if (STATE_APP.has(k)) { seat(w, of, q.id, pa, { by: 'app', src: 'user', why: ['a kormányzói hivatal kinevezése, 1 megüresedett tisztség', `a jelölt ereje ${num(q.q, 2)}`] }); return null; }
  if (k === 'S') { const h = holder(us, of)!; seat(w, of, q.id, pa, { by: 'app', src: 'user', why: [`a kormányzói hivatal kinevezése ${Math.max(0, w.day - (h.vac ?? w.day))} nappal a megüresedés után`, 'a megbízatás a következő törvényes választásig tart, 1 helyre szól'] }); return null; }
  const m = propose(w, { k: 'nom', ch: 'S', t: k === 'J' ? 'legfelsőbb bírósági jelölés megerősítése' : 'kinevezés megerősítése: kormánytag', by: p.p, ...(q.cu ? { cu: q.cu } : {}), wt: k === 'J' ? 0.8 : 0.35, why: ['az elnöki hivatal jelölése', `a jelölt ereje ${num(q.q, 2)}`], nom: { p: q.id, of } }); return m ? null : 'A Kongresszus napirendje megtelt, a jelölés most nem terjeszthető be.';
}
/** A játékos elnök bírójelöltje a megerősítés napján hivatalba lép (a scotus.ts csak a saját maga által beterjesztett jelölést ülteti be; a kormánytagokat az executive.ts). */
on('law', 'career', (w, id) => {
  const c = career(w); if (!c) return; const us = usOf(w), m = measure(us, id); if (!m?.nom || m.k !== 'nom' || m.res !== 'ok' || kindOf(m.nom.of) !== 'J' || us.x?.scotus?.nm[m.nom.of]?.m === id) return;
  const { p, of } = m.nom, j = us.fed.sc.j[parseOffice(of).i], q = person(us, p); if (!j || j.h || !q || q.dead !== undefined || q.out !== undefined || us.fed.pres.p !== m.by || us.fed.sc.j.filter((x) => x.h).length >= fedNum(w, 'scotus.size')) return;
  const v = m.v?.sf; let yes = 0, no = 0; if (v) for (const g of keys(v)) { yes += v[g][0]; no += v[g][1]; } seat(w, of, p, m.by, { by: 'app', why: [yes + no > 0 ? `a Szenátus ${yes}–${no} arányban megerősítette` : 'a Szenátus megerősítette a jelölést, 1 hely', `a hely ${w.day - j.since} napig volt betöltetlen`] });
});

// ---------------------------------------------------------------- tagállami törvények és költségvetés
const proj = (pos: readonly number[], d: number): number => { const a = DOMAIN_AXES[d]; return clamp01(a[0] * pos[0] + a[1] * pos[1] + a[2] * pos[2] + a[3] * pos[3]); };
const ideal = (us: UsState, st: number, id: PartyId | '', d: number): number => (id && us.par.some((x) => x.id === id && x.end === undefined) ? proj(statePos(us, st, id), d) : us.st[st].mood[d]);
/** Egy kamara szavazása a pártok helyei szerint: pártonként egy sorsolás (normális közelítés); csak a kamara összesített számai jönnek létre. `me`: a játékos szavazata (1, 0), ha a kamara tagja; −1: távol van. */
function ballot(w: World, st: number, k: 'U' | 'L', d: number, to: number, me?: { ch: string; v: number }): { yes: number; no: number; ok: boolean } {
  const us = usOf(w), c = chamber(us, st, k)!, from = us.st[st].pol[d]; let yes = 0, n = 0;
  for (const ch of keys(c.m)) {
    if (ch === EMPTY) continue; const at = partyAt(us, ch), x = ideal(us, st, at.k === 'party' ? at.id : '', d), q = expit(VOTE_K * (Math.abs(x - from) - Math.abs(x - to))); let m = c.m[ch]; if (me && me.ch === ch) { m--; if (me.v >= 0) { n++; yes += me.v; } }
    n += m; yes += clamp(Math.round(m * q + rngFor(us, 'career.kamara', `${USPS[st]}/${k}/${d}/${ch}`, w.day).n(0, Math.sqrt(m * q * (1 - q)))), 0, m);
  }
  return { yes, no: n - yes, ok: 2 * yes > n };
}
const tallyHu = (k: 'U' | 'L', t: { yes: number; no: number }): string => `${k === 'U' ? 'felsőház' : 'alsóház'}: ${t.yes} igen, ${t.no} nem`;
/** A kamarák közös célja: az a terület és állás, amely felé minden kamara vezető pártja ugyanabba az irányba mozdulna; `null`, ha nincs elég messze egyik sem. */
function bill(w: World, c: UsCareer, st: number): { d: number; to: number } | null {
  const us = usOf(w), u = us.st[st]; if (!u.leg.length) return null; let best = -1, v: number = BILL.gap, dir = 0;
  for (let d = 0; d < DOMAINS.length; d++) {
    if (w.day - (c.at['d' + d] ?? -9999) < BILL.topic) continue; let lo = 2, hi = -1; for (const ch of u.leg) { const L = ch.ctl[0] === NONPART || !ch.ctl.length ? [''] : ch.ctl; let x = 0; for (const id of L) x += ideal(us, st, id, d) / L.length; lo = Math.min(lo, x); hi = Math.max(hi, x); }
    const g = lo > u.pol[d] ? lo - u.pol[d] : hi < u.pol[d] ? hi - u.pol[d] : 0; if (Math.abs(g) > v) { v = Math.abs(g); best = d; dir = g; }
  }
  return best < 0 ? null : { d: best, to: r4(clamp01(u.pol[best] + BILL.step * dir)) };
}
const billHu = (us: UsState, st: number, d: number, to: number): string => `${DOMAIN_HU[d].hu} (${to < us.st[st].pol[d] ? DOMAIN_HU[d].lo : DOMAIN_HU[d].hi})`;
const billWhy = (us: UsState, st: number, d: number, to: number): string[] => [`a tagállam mostani állása ${num(us.st[st].pol[d], 2)}, a javaslaté ${num(to, 2)} (0–1)`, `a közhangulat célértéke ${num(us.st[st].mood[d], 2)}`, `a szövetségi állás ${num(us.fed.pol[d], 2)}`];
/** A kormányzó döntése egy elfogadott törvényről (nem a játékos a kormányzó): aláírja, ha a javaslat a pártja céljához nem visz távolabb; a vétó felülbírálható, ha a szabály és az összetétel engedi. */
function governor(w: World, st: number, d: number, to: number): { ok: boolean; t: string } {
  const us = usOf(w), g = stateGov(us, st), x = ideal(us, st, g.gov, d), from = us.st[st].pol[d]; if (!us.st[st].off.G || Math.abs(x - to) <= Math.abs(x - from) + 0.01) return { ok: true, t: 'a kormányzó hivatala aláírta' };
  return g.override ? { ok: true, t: 'a kamarák felülbírálták a kormányzói vétót' } : { ok: false, t: 'a kormányzó hivatalának vétója megállította' };
}
/** A javaslat útja a kamarákon át a játékos szavazatával, majd a kormányzóig. */
function pass(w: World, c: UsCareer, p: UsPerson, d: number, to: number, v: number, label1: string): boolean {
  const us = usOf(w), r = parseOffice(p.of!), st = r.st, why: string[] = []; let ok = true; const what = billHu(us, st, d, to);
  for (const ch of us.st[st].leg) { const own = (r.k === 'SU' && ch.k === 'U') || (r.k === 'SL' && ch.k === 'L'), t = ballot(w, st, ch.k, d, to, own ? { ch: ch.p[r.i], v } : undefined); why.push(tallyHu(ch.k, t)); if (!t.ok) { ok = false; break; } }
  if (ok && r.k !== 'G') { const g = governor(w, st, d, to); ok = g.ok; why.push(g.t); }
  if (ok) applyPolicy(w, st, d, to, 'law', [...why, ...billWhy(us, st, d, to)].slice(0, CAPS.why)); log(w, c, `${label1}: ${what}. ${ok ? 'Elfogadva' : 'Elbukott'} (${why.join('; ')}).`); return ok;
}
function voteBill(w: World, c: UsCareer, p: UsPerson, d: number, to: number, v: number): string | null { pass(w, c, p, d, to, v, 'Tagállami törvényjavaslat'); return null; }
function signBill(w: World, c: UsCareer, p: UsPerson, d: number, to: number, sign: boolean): string | null {
  const us = usOf(w), st = parseOffice(p.of!).st, what = billHu(us, st, d, to), over = stateGov(us, st).override; if (sign || over) applyPolicy(w, st, d, to, 'law', [sign ? 'mindkét kamara elfogadta, a kormányzói hivatal nem emelt vétót' : 'a kamarák felülbírálták a kormányzói vétót', ...billWhy(us, st, d, to)].slice(0, CAPS.why));
  else usLog(w, { k: 'st.veto', lv: 'S', u: USPS[st], t: `{o0}: a hivatal vétója megállította a törvényhozás javaslatát – ${what}.`, why: ['a játékos kormányzó döntése', ...billWhy(us, st, d, to).slice(0, 2)], o: [p.of!], src: 'user', wt: 0.3 });
  if (!sign && over) log(w, c, `A kamarák felülbírálták a vétót: ${what}.`); return null;
}
/** A kormányzó költségvetési döntése tartós feszültségnél: adóemelés vagy kiadáscsökkentés javaslata a törvényhozásnak. A lépések nagysága modellfeltevés (a states.ts saját kiigazításainak nagyságrendje). */
function budget(w: World, c: UsCareer, p: UsPerson, opt: string): string | null {
  if (opt === 'none') return null; const us = usOf(w), st = parseOffice(p.of!).st, P = us.st[st].pol; if (opt === 'tax') pass(w, c, p, 0, r4(clamp01(P[0] - 0.05)), 0, 'Költségvetési javaslat'); else for (const d of [1, 3]) pass(w, c, p, d, r4(clamp01(P[d] + 0.03)), 0, 'Költségvetési javaslat'); return null;
}
function stateMonth(w: World, c: UsCareer, p: UsPerson): void {
  const us = usOf(w), r = parseOffice(p.of!), st = r.st, u = us.st[st], b = u.bud, y = yearOf(w.day);
  if (r.k === 'G' && u.leg.length && (b.res < 0.05 || b.late || b.cut) && !asked(c, `g:${p.of}|${b.fy}`)) put(w, c, { k: 'budget', ref: `g:${p.of}|${b.fy}`, t: `A tagállami költségvetés egyensúlya (${b.fy}. pénzügyi év)`, opts: [['tax', 'adóemelés javaslata'], ['cut', 'kiadáscsökkentés javaslata'], ['none', 'nincs külön javaslat']], due: w.day + 21, def: 'none', why: [`a tartalék a kiadások ${pct(b.res)}-a`, `a bevétel a tagállami GDP ${pct(b.rev)}-a, a kiadás ${pct(b.exp)}-a`, ...(b.late ? [`a ${b.fy}. évi költségvetés határidőre nem készült el`] : [])] });
  if (!inSession(w, st, w.day) || w.day - (c.at.bill ?? -9999) < BILL.every) return; const x = bill(w, c, st); if (!x) return; c.at.bill = w.day; c.at['d' + x.d] = w.day; const ref = `b:${p.of}|${y}/${x.d}`, t = `${stInfo(st).hu} – törvényjavaslat: ${billHu(us, st, x.d, x.to)}`, base = { dom: x.d, to: x.to, why: billWhy(us, st, x.d, x.to) };
  if (r.k !== 'G') { put(w, c, { k: 'vote', ref, t, opts: [['yes', 'igen'], ['no', 'nem'], ['abs', 'távolmaradás']], due: w.day + BILL.days, def: 'abs', ...base }); return; }
  const T = u.leg.map((ch) => ({ k: ch.k, t: ballot(w, st, ch.k, x.d, x.to) })); if (T.every((q) => q.t.ok)) put(w, c, { k: 'sign', ref, t, opts: [['yes', 'aláírás'], ['no', 'vétó']], due: w.day + Math.max(5, stNum(w, st, 'veto.days')), def: 'yes', dom: x.d, to: x.to, why: [...T.map((q) => tallyHu(q.k, q.t)), ...base.why] });
}

// ---------------------------------------------------------------- helyi testületek
/** A tisztség területi egysége a helyi népszavazásokhoz, a költségvetési helyzete (−1…1) és a testület pártjelei. */
function localOf(w: World, of: OfficeKey): { u: string; st: number; fis: number; col: string; kind: string } | null {
  const us = usOf(w), r = parseOffice(of), i = r.i; if (r.k === 'CC' || r.k === 'M') { const t = us.loc.city[i]; return t && !t.al ? { u: 'pl:' + i, st: placeCol('st')[i], fis: clamp(cityFin(t).bal / 0.15, -1, 1), col: t.cs.p, kind: 'városi' } : null; }
  if (r.k === 'CB' || r.k === 'CE') return { u: 'cty:' + i, st: countyCols().st[i], fis: getQ('cty.fis', us.cty.fis, i) || 0, col: us.cty.bs[i]?.p ?? '', kind: 'megyei' };
  if (r.k === 'SB') { const a = schoolOffset(i); return { u: 'sd:' + i, st: schoolCol('st')[i], fis: getQ('sb.fis', us.loc.sb.fis, i) || 0, col: us.loc.sb.p.slice(a, a + bodySeats('SB', i).n), kind: 'iskolai' }; } return null;
}
/** A következő helyi szavazási nap a kiírási idő után; ha egy éven belül nincs, a novemberi választási nap (mint a local.ts saját kérdéseinél). */
function voteDay(w: World, st: number): number { const y = yearOf(w.day), nov = electionDay(y) >= w.day + LEAD ? electionDay(y) : electionDay(y + 1); for (const q of [y, y + 1]) { const d = localElectionDay(w, st, q); if (d >= w.day + LEAD) return Math.min(d, nov); } return nov; }
/** A testület szavazása egy pénzügyi kérdés népszavazásra bocsátásáról: a tömbök adópolitikai iránya és a költségvetési helyzet szerint. `v`: a játékos szavazata (−1: nincs). */
function council(w: World, of: OfficeKey, L: NonNullable<ReturnType<typeof localOf>>, k: 'tax' | 'bond', v: number): { yes: number; no: number; ok: boolean } {
  const us = usOf(w), r = parseOffice(of), me = r.seat !== undefined && v >= 0 ? r.seat : -1; let yes = 0, n = 0;
  for (let i = 0; i < L.col.length; i++) { const ch = L.col[i]; if (ch === EMPTY) continue; n++; if (i === me) { yes += v; continue; } if (i === r.seat) { n--; continue; } const at = partyAt(us, ch), id = ch === 'A' ? us.env.top[0] : ch === 'B' ? us.env.top[1] : at.k === 'party' ? at.id : '', q = expit(LOCAL_K * (0.5 - ideal(us, L.st, id, 0)) + (k === 'tax' ? -1.5 * L.fis : 0.4)); if (rngFor(us, 'career.testulet', `${L.u}/${k}/${i}`, w.day).f() < q) yes++; }
  return { yes, no: n - yes, ok: n > 0 && 2 * yes > n };
}
const askHu = (L: { kind: string }, k: 'tax' | 'bond'): string => `${L.kind[0].toUpperCase()}${L.kind.slice(1)} ${k === 'tax' ? 'adó emelése' : 'kötvény kibocsátása'}`;
function putQuestion(w: World, c: UsCareer, of: OfficeKey, k: 'tax' | 'bond', v: number): string | null {
  const L = localOf(w, of); if (!L) return 'Ennek a tisztségnek nincs követett helyi költségvetése.'; const t = council(w, of, L, k, v); if (!t.ok) { log(w, c, `${askHu(L, k)}: a testület nem bocsátotta népszavazásra (${t.yes} igen, ${t.no} nem).`); return null; }
  const d = voteDay(w, L.st), ok = referendum(w, L.u, k, askHu(L, k), d, [`a testület ${t.yes}–${t.no} arányban népszavazásra bocsátotta`, `a költségvetési helyzet mutatója ${num(L.fis, 2)} (−1…1)`]); log(w, c, ok ? `${askHu(L, k)}: a testület népszavazásra bocsátotta (${t.yes} igen, ${t.no} nem); a szavazás napja ${huDay(d)}` : `${askHu(L, k)}: a kérdés most nem írható ki (hasonló kérdés van folyamatban, vagy a tagállam törvénye tiltja).`); return null;
}
function question(w: World, c: UsCareer, p: UsPerson, opt: string): string | null { const k = parseOffice(p.of!).k; if (k === 'M' || k === 'CE') return opt === 'none' ? null : putQuestion(w, c, p.of!, opt === 'tax' ? 'tax' : 'bond', -1); return putQuestion(w, c, p.of!, c.at.qk === 1 ? 'tax' : 'bond', opt === 'yes' ? 1 : opt === 'no' ? 0 : -1); }
function localMonth(w: World, c: UsCareer, p: UsPerson): void {
  if (w.day - (c.at.q ?? -9999) < ASK_LOCAL) return; const L = localOf(w, p.of!), r = parseOffice(p.of!); if (!L || L.st === DC || L.st > 50) return; const y = yearOf(w.day), why = [`a költségvetési helyzet mutatója ${num(L.fis, 2)} (−1…1)`, `a testület ${L.col.length} tagú`], tax = L.fis < 0; c.at.q = w.day; c.at.qk = tax ? 1 : 0;
  if (r.k === 'M' || r.k === 'CE') put(w, c, { k: 'budget', ref: `q:${p.of}|${y}`, t: `A ${L.kind} költségvetés forrásai`, opts: [['tax', 'adóemelés népszavazásra bocsátása'], ['bond', 'kötvény népszavazásra bocsátása'], ['none', 'nincs külön javaslat']], due: w.day + 21, def: 'none', why });
  else put(w, c, { k: 'vote', ref: `q:${p.of}|${y}`, t: `Testületi szavazás – ${askHu(L, tax ? 'tax' : 'bond')}: népszavazásra bocsátás`, opts: [['yes', 'igen'], ['no', 'nem'], ['abs', 'távolmaradás']], due: w.day + 14, def: 'abs', why });
}

// ================================================================ javaslatok, napirend, párt
/** Két saját kezdeményezés között legalább ennyi nap telik el (BILL.wait); `null`, ha már lehet. */
const wait = (w: World, c: UsCareer): string | null => { const d = BILL.wait - (w.day - (c.at.own ?? -9999)); return d > 0 ? `A következő saját kezdeményezés ${d} nap múlva nyújtható be.` : null; };
function sponsor(w: World, c: UsCareer, p: UsPerson, dom: number, dir: number): string | null {
  const us = usOf(w); if (!Number.isInteger(dom) || !DOMAIN_HU[dom] || (dir !== 1 && dir !== -1)) return 'Ismeretlen szakpolitikai terület vagy irány.'; if (!p.of) return 'Javaslatot csak tisztségviselő nyújthat be.'; const k = kindOf(p.of), e = wait(w, c); if (e) return e;
  if (k === 'H' || k === 'S' || k === 'D') {
    const by = p.p || p.cau || ''; if (!by) return 'Frakcióhoz nem tartozó tag javaslatát egyik tömb sem veszi napirendre.'; const from = us.fed.pol[dom], to = r4(clamp01(from + dir * 0.08)); if (Math.abs(to - from) < 0.01) return 'A szabályozás ebben az irányban már a skála szélén áll.';
    const m = propose(w, { k: 'law', ch: k === 'S' ? 'S' : 'H', t: `képviselői javaslat: ${DOMAIN_HU[dom].hu}`, by, ...(p.cu ? { cu: p.cu } : {}), dom, to, wt: 0.4, why: ['a játékos által benyújtott javaslat', `a szövetségi állás ${num(from, 2)} helyett ${num(to, 2)} lenne (0–1)`] }); if (!m) return 'A Kongresszus napirendje megtelt, vagy ezen a területen már folyamatban van egy javaslat.';
    c.at.own = w.day; log(w, c, `Törvényjavaslatot nyújtott be: ${DOMAIN_HU[dom].hu} (${dir < 0 ? DOMAIN_HU[dom].lo : DOMAIN_HU[dom].hi}).`); return null;
  }
  if (k === 'SU' || k === 'SL' || k === 'G') { const st = parseOffice(p.of).st; if (!us.st[st].leg.length) return 'Az egységnek nincs a modellben követett törvényhozása.'; if (!inSession(w, st, w.day)) return 'A törvényhozás most nem ülésezik.'; const from = us.st[st].pol[dom], to = r4(clamp01(from + dir * BILL.own)); if (Math.abs(to - from) < 0.01) return 'A szabályozás ebben az irányban már a skála szélén áll.'; c.at.own = w.day; pass(w, c, p, dom, to, 1, k === 'G' ? 'A kormányzói hivatal javaslata' : 'Saját törvényjavaslat'); return null; }
  if (dir !== -1 || (dom !== 0 && dom !== 3)) return 'Helyi testületben csak adó- (adózás) vagy kötvénykérdés (oktatás, közpénzek növelése) kezdeményezhető népszavazásra.'; if (!localOf(w, p.of)) return 'Ennek a tisztségnek nincs követett helyi költségvetése.'; c.at.own = w.day; return putQuestion(w, c, p.of, dom === 0 ? 'tax' : 'bond', 1);
}
/**
 * A polgármester rendeleti kezdeményezése (`dom`: a négy rendeleti terület sorszáma, local.ts: CITY_DIMS): a tanács szavaz róla (local.ts: ordinanceVote); elfogadás esetén a rendelet egy
 * lépéssel a cél felé mozdul.
 */
function ordinance(w: World, c: UsCareer, p: UsPerson, d: number, to: number): string | null {
  const us = usOf(w), i = parseOffice(p.of!).i, L = localOf(w, p.of!), e = wait(w, c); if (!CITY_DIMS_HU[d]) return `A városi rendeletek területei: ${CITY_DIMS_HU.join(', ')} (0–3).`; if (e) return e; if (!L) return 'Ennek a városnak nincs követett rendeleti politikája.';
  const from = ordinanceAt(us, i, d, ''), x = ordinanceGoal(w, i, d, to); if (Math.abs(x - from) < 0.01) return 'A rendelet ebben az irányban nem mozdítható érdemben: a cél közel van, vagy tagállami törvény korlátozza.';
  c.at.own = w.day; const v = ordinanceVote(w, i, d, to), t = `tanács: ${v.yes} igen, ${v.no} nem`; if (v.ok) steer(w, i, d, to, ['a polgármesteri hivatal kezdeményezése', t], 'user'); log(w, c, `Városi rendelet: ${CITY_DIMS_HU[d]}, cél ${num(to, 2)} (0–1). ${v.ok ? 'Elfogadva' : 'Elbukott'} (${t}).`); return null;
}
function stance(w: World, c: UsCareer, p: UsPerson, dom: number, to: number): string | null {
  const us = usOf(w); if (!Number.isInteger(dom) || !DOMAIN_HU[dom] || !(to >= 0 && to <= 1)) return 'Ismeretlen szakpolitikai terület vagy cél.'; if (p.of === 'P') { if (us.on !== 1) return 'A szövetségi alkotmányos rend szünetel.'; const ok = setAgenda(w, dom, r4(to)); log(w, c, `Napirendi cél: ${DOMAIN_HU[dom].hu}, ${num(to, 2)} (0–1); ${ok ? 'a hivatal javaslatot terjesztett elő vagy rendeletet adott ki' : 'most nem született új javaslat, a cél érvényben marad'}.`); return null; }
  if (p.of?.startsWith('M:')) return ordinance(w, c, p, dom, to); if (!p.of?.startsWith('G:')) return 'Napirendi célt az elnök, egy kormányzó vagy egy nagyváros polgármestere tűzhet ki.'; const st = parseOffice(p.of).st, from = us.st[st].pol[dom], e = wait(w, c); if (e) return e; if (!us.st[st].leg.length) return 'Az egységnek nincs a modellben követett törvényhozása.'; if (!inSession(w, st, w.day)) return 'A törvényhozás most nem ülésezik.';
  const x = r4(clamp(to, from - BILL.own, from + BILL.own)); if (Math.abs(x - from) < 0.01) return 'A cél megegyezik a mostani állással.'; c.at.own = w.day; pass(w, c, p, dom, x, 1, 'A kormányzói hivatal javaslata'); return null;
}
const busyWhy = (us: UsState, pid: Pid): string | null => (engaged(us, pid) ? 'Futó jelöltség vagy hivatalba lépésre várakozás közben ez nem lehetséges.' : null);
function changeParty(w: World, c: UsCareer, p: UsPerson, to: PartyId | ''): string | null {
  const us = usOf(w); if (to === p.p) return 'Már ennek a pártnak a tagja.'; if (to !== '' && !live(us).some((x) => x.id === to && (x.only === undefined || x.only === p.st))) return 'Ez a párt nem működik a tagállamban.'; const e = busyWhy(us, p.id); if (e) return e; const from = p.p, pos = ownPos(p), far = (id: PartyId | ''): string => (id ? num(dist(pos, us.par.find((x) => x.id === id)!.pos), 2) : 'nincs');
  setParty(w, p.id, to, [`a játékos döntése; saját irányának távolsága a korábbi pártjától ${far(from)}, az újtól ${far(to)}`], to === '' ? caucusWith(us, '', pos) || undefined : undefined); if (to) setCurrent(w, p.id, nearCu(us, to, pos)); log(w, c, `Pártváltás: ${partyHu(us, from)} → ${partyHu(us, to)}.`, true); return null;
}
/** A párt rövidítése a nevének kezdőbetűiből (legfeljebb négy). */
export const shortOf = (n: string): string => (n.split(/[\s-]+/).filter(Boolean).map((x) => x[0].toUpperCase()).join('') || 'P').slice(0, 4);
/** A pártnév megkülönböztető szavai (a „párt” szó és a zárójeles rövidítés nélkül). */
const coreOf = (n: string): string => [...wordsOf(n.replace(/\(.*?\)/g, ' ')).filter((x) => !/^part(ja|y)?$/.test(x)), ...(n.match(/\d+/g) ?? [])].join(' ');
/** A legismertebb hivatalok (elnök, alelnök, kongresszusi vezetők, kormányzók) mai valós betöltőinek vezetékneve, ékezet nélkül. */
function famous(us: UsState): Set<string> { const o = new Set<string>(), add = (h: Pid | undefined): void => { if (h && isReal(h)) { const k = nameKey(nameOf(us, h)); if (k) o.add(k.slice(k.lastIndexOf(' ') + 1)); } }; add(us.fed.pres.h); add(us.fed.vp.h); for (const k of keys(us.fed.lead)) add(us.fed.lead[k]); for (const of of officesOf(us, 'G')) add(holder(us, of)?.h); return o; }
/** Használható-e a szöveg új párt neveként; `null`, ha igen. Valós személy neve (bármely szórendben, végződéssel, vezető tisztségviselőnél a puszta vezetéknév is) és létező vagy dokumentált párt neve nem adható. */
export function badPartyName(us: UsState, n: string): string | null {
  if (typeof n !== 'string') return 'Meg kell adni a párt nevét.'; const t = n.trim(); if (t.length < 3 || t.length > 48 || /[{}<>()"„”]/.test(t) || /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(t)) return 'A párt neve 3–48 latin betűs karakter lehet, zárójel és idézőjel nélkül.';
  const real = 'A párt neve nem tartalmazhatja valós közszereplő nevét.'; if (realNameIn(t) || hidesReal(t, PARTY_END)) return real; const F = famous(us); if (formsOf(wordsOf(t), PARTY_END).some((x) => F.has(x.t))) return real;
  const c = coreOf(t), p = wordsOf(t).join(' '); if (!/[a-z]/.test(c)) return 'A párt nevének a „párt” szón kívül is kell megkülönböztető szót tartalmaznia.'; if (us.par.some((x) => coreOf(x.n) === c || wordsOf(x.s).join(' ') === p) || partyCodes().some((x) => coreOf(x.hu) === c || coreOf(x.en) === c)) return 'Ilyen nevű párt már létezik, vagy a neve egy dokumentált párté.'; return null;
}
function foundParty(w: World, c: UsCareer, p: UsPerson, n: string): string | null {
  const us = usOf(w), e = badPartyName(us, n) ?? busyWhy(us, p.id); if (e) return e; if (!canFound(us)) return `Az élő pártok száma elérte a korlátot (${CAPS.parties}).`; const pos = ownPos(p), near = p.p ? us.par.find((x) => x.id === p.p)!.sty : live(us)[0].sty;
  const x = found(w, { n: n.trim(), s: shortOf(n.trim()), pos, sty: near.slice(), why: ['a játékos pártalapítása', `az alapító iránya a négy tengelyen ${pos.map((v) => num(v, 2)).join('; ')}`], src: 'user' }); setParty(w, p.id, x.id, [`1 új párt alapítója: ${x.n}`], undefined, 1); setCurrent(w, p.id, currents(x)[0].id); log(w, c, `Pártot alapított: ${x.n}.`, true); return null;
}
function stop(w: World, c: UsCareer, p: UsPerson): string | null {
  const us = usOf(w); if (p.out !== undefined) return 'Már visszavonult.'; if (waits(us, p.id) !== undefined) return 'Megválasztott tisztségre várva nem lehet visszavonulni; a hivatalba lépés után igen.'; const r = running(us, p.id); if (r ? stands(r, p.id) : presRun(us, p.id)) { const e = leave(w, c); if (e) return e; }
  if (r && !stands(r, p.id)) withdraw(w, r, p.id, ['az előválasztás 1 kiesettje a verseny lezárása előtt a közélettől is megválik']); // a kiesett jelölt a verseny végéig a listán áll: visszavonultként nem maradhat ott
  retire(w, p.id, ['a játékos döntése', `kora ${ageOf(us, p.id, w.day)} év`]); delete c.pend; delete c.more; delete c.of; log(w, c, 'Visszavonult a közélettől.', true); return null;
}

// ================================================================ lépések
/** A verseny állásának észlelése: elnyert vagy elvesztett jelölés, a választás eredménye, elmaradt verseny. */
function track(w: World, c: UsCareer): void {
  if (c.race === undefined) return; const us = usOf(w), done = (t?: string): void => { delete c.race; delete c.rs; if (t) log(w, c, t, true); };
  if (c.race.startsWith('P@')) {
    const y = Number(c.race.slice(2)); const over = (t: string): void => { c.at.pres = y; done(t); }, n = us.el.nom.find((q) => q.y === y && q.c.some((x) => x.p === c.p)), x = n?.c.find((q) => q.p === c.p); if (!n || !x) return over('Az elnökjelölési küzdelem a párt megszűnése vagy a szabályok változása miatt elmaradt.');
    if (n.stg !== 'done') { if (x.out !== undefined) return over(`Kiesett az elnökjelölési küzdelemből (${y}).`); if (c.rs !== n.stg) { c.rs = n.stg; if (n.stg === 'prim') log(w, c, `Megkezdődtek az elnökjelölési előválasztások; állása ${pct(x.s ?? 0)}.`); } return; }
    if (n.nom !== c.p) return over(n.vp === c.p ? `A párt alelnökjelöltje lett (${y}).` : `Nem szerezte meg a párt elnökjelölését (${y}); küldötteinek száma ${x.del}.`); if (c.rs !== 'gen') { c.rs = 'gen'; log(w, c, `A párt elnökjelöltje lett (${y}); küldötteinek száma ${x.del}.`, true); }
    // győzelem csak az új ciklus megkezdésével: a hivatalban lévő elnök a választás előtt és alatt is elnök
    const ec = us.el.ec, open = ec !== undefined && ec.y === y && ec.stg !== 'done'; if (us.fed.pres.h === c.p && yearOf(us.fed.term.from) > y) return over(`Megnyerte az elnökválasztást (${y}).`); if (ec && ec.y === y && ec.stg === 'done' && ec.win && ec.win !== n.pa) return over(`Alulmaradt az elnökválasztáson (${y}); elektorainak száma ${ec.ev[n.pa] ?? 0}.`); if (!open && yearOf(w.day) > y && ymd(w.day).m > 1) return over(`Az elnökválasztás nem az ő győzelmével zárult (${y}).`); return;
  }
  const r = raceById(us, c.race), x = r?.c.find((q) => q.p === c.p); if (!r) return done('A verseny elmaradt.'); const what = officeHu(r.of); if (x && x.out !== undefined) return done(); if (r.stg === 'done') return done(x?.w === 1 ? `Megnyerte a választást: ${what}; a szavazatok ${pct(x.g ?? 1)}-ával.` : x?.g !== undefined ? `Alulmaradt a választáson: ${what}; a szavazatok ${pct(x.g)}-ával.` : `Nem jutott tovább a jelölésért folyó versenyben: ${what}.`);
  if (!x) return done(`Nem jutott tovább a jelölésért folyó versenyben: ${what}.`); if (c.rs === r.stg) return; if (r.stg !== 'field' && r.stg !== 'prim' && x.w !== 1) return done(r.stg === 'gen' || r.stg === 'prun' ? `Alulmaradt az előválasztáson: ${what}; a szavazatok ${pct(x.pr ?? 0)}-ával.` : `Nem jutott a második fordulóba: ${what}.`);
  const was = c.rs; c.rs = r.stg; if (r.stg === 'prun') log(w, c, `Bejutott az előválasztás második fordulójába: ${what}.`); else if (r.stg === 'gen' && was !== undefined && x.pr !== undefined) log(w, c, `Megszerezte a jelölést: ${what}.`, true); else if (r.stg === 'run') log(w, c, `Bejutott a második fordulóba: ${what}; a szavazatok ${pct(x.g ?? 0)}-ával.`); else if (r.stg === 'rec') log(w, c, `Újraszámlálás indult: ${what}.`);
}
/** A verseny kilátása egy mondatban: valós jelölt mellett csak az egység névtelen jelöltekkel várható különbsége (a mezőny állása valós személyről szóló becslés volna). */
function outlook(w: World, r: UsRace): string[] { const us = usOf(w), s = label(us, us.env.top[0]).s; if (r.exp === undefined) return []; return r.c.some((x) => isReal(x.p)) ? [`az egység várható különbsége névtelen jelöltekkel a(z) ${s} javára ${num(100 * lean(w, r.u))} százalékpont`] : [`a várható különbség a(z) ${s} javára ${num(100 * r.exp)} százalékpont`]; }
/** A saját hely közelgő választása: a hivatalban lévő magától jelölt (race.ts); a név nélkül, tömegesen eldöntött helyeknél a verseny megnyitása teszi a küzdelmet követhetővé. A játékos dönthet úgy, hogy nem indul. */
function own(w: World, c: UsCareer, p: UsPerson): void {
  const us = usOf(w), of = p.of; if (!of || p.out !== undefined || PLAIN.includes(kindOf(of)) || officeKind(w, of) !== 'el') return; const day = nextRegular(w, of, w.day); if (!(day > 0) || day - w.day > 366) return;
  if (limited(w, of, p)) { if (c.at.lim !== yearOf(day)) { c.at.lim = yearOf(day); log(w, c, `A cikluskorlát miatt nem indulhat újra: ${officeHu(of)}; a megbízatás a ${yearOf(day)}. évi választás után ér véget.`, true); } return; }
  if (engaged(us, p.id)) { const q = running(us, p.id); if (!q || q.of !== of) return; }
  let r = running(us, p.id); if (!r && !/^(H|D|S|G|LG|AG|SS):/.test(of) && !raceOf(us, of) && us.el.races.length < CAPS.races && w.day <= lastFiling(w, of, day)) { open(w, of, day, { force: 1 }); r = running(us, p.id); }
  if (!r) return; if (c.race === undefined) { c.race = r.id; c.rs = r.stg; } const due = Math.min(lastFiling(w, r.of, r.day, r), w.day + 60); if (r.stg !== 'field' && !(r.stg === 'gen' && primOf(w, r.of))) return;
  if (due > w.day) put(w, c, { k: 'run', ref: 'r:' + r.id, t: `Újraválasztás: ${officeHu(r.of)} (${huDay(r.day)})`, opts: [['yes', 'indul az újabb ciklusért'], ['no', 'nem indul újra']], due, def: 'yes', why: [`a mezőny ${r.c.filter((x) => x.out === undefined).length} fős`, ...outlook(w, r)] });
}
function daily(w: World): void {
  const c = career(w); if (!c || c.end) return; const us = usOf(w), p = person(us, c.p);
  if (!p || p.dead !== undefined) { c.end = { d: w.day, k: 'dead' }; delete c.pend; delete c.more; delete c.race; delete c.rs; delete c.of; log(w, c, 'A pálya lezárult: a szereplő elhunyt.', true); return; }
  if (p.out !== undefined) return;
  if (p.of !== c.of) { if (c.of !== undefined) log(w, c, `Véget ért a megbízatása: ${officeHu(c.of)}.`, true); if (p.of !== undefined) { c.of = p.of; log(w, c, `Hivatalba lépett: ${officeHu(p.of)}.`, true); } else delete c.of; }
  track(w, c); if (c.pend) settle(w, c); if (p.of !== undefined) federal(w, c, p);
}
on('load', 'career', (w) => { const c = career(w); if (!c) return; c.at ??= {}; c.ask ??= []; c.q0 ??= person(usOf(w), c.p)?.q ?? 0; c.d0 ??= w.day; if (!(c.eff?.length === 4)) c.eff = [0.25, 0.25, 0.25, 0.25]; });
on('day', 'career', daily);
on('week', 'career', (w) => {
  const m = mine(w); if (!m || m.p.out !== undefined) return; const { c, us, p } = m, [fund, field, media, work] = c.eff.map((x) => x - WORK.even), q0 = p.q, wc0 = p.wc ?? 0;
  bump(w, p.id, { wc: r4(WORK.wc * Math.max(0, fund) - WORK.wcBack * (p.wc ?? 0)), fame: WORK.fame * media * (media > 0 ? 1 - p.fame : p.fame), q: r4(WORK.q * field + WORK.qMedia * media + WORK.qFund * Math.min(0, fund) - WORK.qBack * (p.q - c.q0)) }); if (work !== 0 && p.p) organise(w, p.st, p.p, WORK.org * work);
  { const r = running(us, p.id); if (r && (p.q !== q0 || (p.wc ?? 0) !== wc0)) campaignWork(r, p.id, { q: p.q - q0, wc: [wc0, p.wc ?? 0] }); } // a futó versenyben is érvényesül, ugyanazzal a súllyal, mint a nevezéskor
  if (c.race === undefined) { const r = running(us, p.id); if (r) { if (stands(r, p.id)) { c.race = r.id; c.rs = r.stg; } } else { const y = presRun(us, p.id); if (y && y !== c.at.pres) { c.race = 'P@' + y; c.rs = us.el.nom.find((n) => n.y === y && n.c.some((x) => x.p === p.id))?.stg ?? 'inv'; } } }
});
on('month', 'career', (w) => {
  const m = mine(w); if (!m) return; const { c, us, p } = m, a = ageOf(us, p.id, w.day), free = waits(us, p.id) === undefined; // hivatalba lépésre várót a személyek havi lépése sem érint
  if (free && rngFor(us, 'career.halal', p.id, w.day).f() < 1 - dexp(-yearRate(p.sx, a, yearOf(w.day)) / 12)) { die(w, p.id); daily(w); return; } if (p.out !== undefined) return;
  if (c.eff[1] !== WORK.even) bump(w, p.id, { ap: WORK.ap * (c.eff[1] - WORK.even) });
  if (free && p.of !== undefined) {
    const t = traits(p)[4], ten = Math.min(20, Math.max(0, (w.day - (p.since ?? w.day)) / YEAR)), exp = (0.5 + 0.25 * (RUNGS[kindOf(p.of)] ?? 0)) * (1 + 0.03 * ten), h = SC_BASE * dexp(SC_INTEG * (0.5 - t)) * exp /* ugyanaz a képlet, mint a többi kitalált tisztségviselőnél (people.ts; ott a havi lépés a játékost kihagyja); a miatta való lemondásról a játékos dönt */, r = rngFor(us, 'career.botrany', p.id, w.day);
    if (r.f() < h / 12) { const f = r.f(); scandal(w, p.id, 0.15 + 0.85 * f * f, [`feddhetetlenségi vonása ${num(t, 2)}`, `hivatali kitettsége ${num(exp, 2)}`, `az évi esély ${pct(h, 2)} volt`]); log(w, c, `Kitalált botrány érte; súlya ${num(p.sc ?? 0, 2)} (0–1), a megítélése ${num(p.ap ?? 50)}/100.`, true); }
    const k = kindOf(p.of); if (k === 'G' || k === 'SU' || k === 'SL') stateMonth(w, c, p); else if (levelOf(p.of) === 'L') localMonth(w, c, p);
  }
  if (c.pend) tidy(w, c); // a hónap első napján a többi modul is dönthetett (pl. a hivatal betöltött egy kormánytagi helyet)
});
on('year', 'career', (w) => { const m = mine(w); if (m && m.p.out === undefined) own(w, m.c, m.p); });

// ================================================================ parancsok
/** A pályaparancsok végrehajtása. Visszatérés: `null` siker esetén, különben a hiba magyar szövege. Valós személyt célzó vagy kiszorító parancs mindig hiba. */
/**
 * A nap végi rendezés (index.ts: usDay, a naptári tételek után): ami a nap folyamán okafogyottá vált (a tisztséget betöltötték, a javaslat lekerült a napirendről, a megbízatás véget ért), lekerül a játékos listájáról.
 * Enélkül a játék megállhatna egy olyan kérdésnél, amelyre már nem lehet válaszolni (a `choose` az okafogyott ügyet elutasítja).
 */
export function careerTidy(w: World): void { const k = career(w); if (k && !k.end) tidy(w, k); }
export function careerExec(w: World, c: UsCommand): string | null { const e = command(w, c), k = career(w); if (e === null && k && !k.end) tidy(w, k); return e; }
function command(w: World, c: UsCommand): string | null {
  if (!w.us) return 'Ebben a világban nincs részletes amerikai modell.'; if (c.c === 'start') return trial(w, (v) => start(v, c)) ?? start(w, c);
  const m = mine(w); if (!m) return career(w) ? 'A pálya lezárult; új szereplővel lehet kezdeni.' : 'Nincs futó pálya.'; const { c: C, p } = m;
  if (p.out !== undefined && c.c !== 'run' && c.c !== 'effort') return 'A szereplő visszavonult; újabb indulással térhet vissza.';
  switch (c.c) {
    case 'effort': if (!Array.isArray(c.eff) || c.eff.length !== 4 || c.eff.some((x) => typeof x !== 'number' || !(x >= 0 && x <= 1000)) || !(c.eff.reduce((a, b) => a + b, 0) > 0)) return 'A munkamegosztás négy nem negatív szám, amelyek összege nem nulla.'; C.eff = sum4(c.eff); return null;
    case 'run': return run(w, C, c.of);
    case 'withdraw': return leave(w, C);
    case 'choose': return choose(w, C, c.opt, c.ref);
    case 'sponsor': return sponsor(w, C, p, c.dom, c.dir);
    case 'stance': return stance(w, C, p, c.dom, c.to);
    case 'current': { const us = usOf(w); if (!p.p || !currentNow(us, p.p, c.cu) || !currents(us.par.find((x) => x.id === p.p)!).some((x) => x.id === c.cu)) return 'Nincs ilyen áramlat a pártban.'; if (p.cu === c.cu) return 'Már ehhez az áramlathoz tartozik.'; const e = busyWhy(us, p.id); if (e) return e; setCurrent(w, p.id, c.cu); log(w, C, `Áramlatot választott: ${currentNow(us, p.p, c.cu)!.n}.`); return null; }
    case 'switch': return changeParty(w, C, p, c.party);
    case 'found': return foundParty(w, C, p, c.name);
    case 'retire': return stop(w, C, p);
    default: return 'Ismeretlen parancs.';
  }
}

// ================================================================ ellenőrzés
checker('career:state', (w, us, bad) => {
  const c = career(w); if (!c) return; const p = person(us, c.p); if (!isFict(c.p)) bad('a játékos nem kitalált személy: ' + c.p); if (!c.end && (!p || p.me !== 1)) bad('a játékos személye hiányzik vagy nincs megjelölve: ' + c.p);
  if (c.log.length > CAPS.careerLog) bad(`${c.log.length} bejegyzés a pálya naplójában`); if (c.eff.length !== 4 || Math.abs(c.eff.reduce((a, b) => a + b, 0) - 1) > 1e-3) bad('a heti munkamegosztás összege nem 1'); if ((c.more?.length ?? 0) > MORE || (c.more && !c.pend)) bad('hibás várólista a döntések között'); if (c.ask.length > ASKED) bad('túl sok megjegyzett kérdés');
  for (const x of all(c)) { if (!x.opts.some((o) => o[0] === x.def)) bad(`${x.ref}: a határidő utáni lehetőség nem választható`); for (const o of x.opts) if (isReal(o[0]) && o[0].length > 6) bad(`${x.ref}: valós személy a lehetőségek között`); }
  if (JSON.stringify(JSON.parse(JSON.stringify(c))) !== JSON.stringify(c)) bad('a pálya állapota nem menthető változatlanul');
});
