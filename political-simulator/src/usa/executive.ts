/**
 * A szövetségi végrehajtó hatalom: az elnöki ciklus, a kabinet összeállítása és cseréi (a jelöltek mindig kitalált személyek; megerősítés a Szenátusban: congress.ts),
 * elnöki rendeletek, az alkotmányos utódlás (alelnök → házelnök → ideiglenes szenátusi elnök → kormánytagok a hivatali sorrendben; megüresedett alelnöki tisztség betöltése
 * kongresszusi megerősítéssel), a hivatal átmeneti átruházása.
 * A valós tisztségviselők megbízatása a kinevező elnök ciklusával ér véget; ciklus közben csak a kezdőnap előtt eldőlt dokumentált változás érinti őket.
 * Utódlás valós személyre is vonatkozhat (hivatali sorrend szerinti, semleges megfogalmazású bejegyzéssel), de az utódlást kiváltó ok (halál, betegség, elmozdítás) valós személynél soha nem következik be.
 *
 * Írt mezők: `fed.term`; saját kiegészítő állapot: `us.x.executive`.
 * Események: `init`, `due:inaug`, `seated` (P, VP, C kulcsok: utódlás és pótlás), `law` (megerősített vagy elutasított kinevezés), `month` (kabinetcserék, rendeletek), `week`, `rule`, `load`.
 *
 * Kapcsolat a sorban később álló modulokkal (innen nem hívhatók):
 *  - scotus.ts: a megtámadott rendeletek kész kérelmei a `contested` listában állnak; a döntést az `orderRuled` hívása közli, a rendelet visszavonása itt történik;
 *  - evolution.ts: `crisis` értesítés `succ:<év>` kulccsal, ha megválasztott elnök nélkül kezdődik a ciklus, vagy a megüresedett tisztségre a sorrendben senki sem alkalmas; `end:succ`, ha a helyzet rendeződött.
 */
import type { PartyId, World } from '../world/types.ts';
import { dexp } from '../core/dmath.ts';
import { CAPS, UNKNOWN, type OfficeKey, type Pid, type UsCabSeat, type UsCase, type UsMeasure, type UsPerson, type UsState } from './types.ts';
import { clamp, clamp01, keys, r4, rngFor, usOf, usRng, yearOf } from './util.ts';
import { OF, RUNG, kindOf } from './office.ts';
import { count, isReal, num, pct, usLog } from './log.ts';
import { note, on } from './hooks.ts';
import { nextDue, schedule, unschedule } from './calendar.ts';
import { checker } from './check.ts';
import { cabinetSeats, fedExecTerms, ruleFraction, successionOrder } from './data.ts';
import { fedRule, inaugurationDay, nextRegular, termStart } from './rules.ts';
import { holder, nextInLine, officeOf, realParty, seat, tallyFed, termEnd, vacate } from './seats.ts';
import { ageOf, create, isFict, ownPos, person, persons, realLeaves, touch } from './people.ts';
import { current, currents, drawCurrent, label, mainAxis } from './parties.ts';
import { DOMAIN_AXES, approval } from './voters.ts';
import { STALL_DAYS, applyPolicy, measure, pivot, propose } from './congress.ts';

// ================================================================ saját állapot
/**
 * Hatályban lévő elnöki rendelet: sorszám, nap, terület, a szövetségi állás előtte és utána, a kiadó hivatal pártja;
 * `c`: bíróság előtt megtámadott, még el nem döntött rendelet; `ok`: a bíróság fenntartotta.
 */
export interface ExecOrder { n: number; d: number; dom: number; from: number; to: number; p: PartyId | ''; c?: 1; ok?: 1 }
export interface ExecExt {
  /** a kiadott rendeletek számlálója és a hatályban lévők (legfeljebb `EO_CAP`) */
  n: number; eo: ExecOrder[];
  /** a hivatalban lévő kormányzat: az elnök, a pártja és a kezdőnap (az utódlás nem új kormányzat: a kabinet marad) */
  adm: { h: Pid; p: PartyId | ''; d: number };
  /** a Szenátus által el nem fogadott jelölések száma a folyó kormányzat alatt tisztségenként */
  rej: Record<OfficeKey, number>;
  /** a játékos elnök napirendi célja: terület, célállás, nap */
  ag?: { dom: number; to: number; d: number };
  /** a bíróság által megsemmisített saját rendeletek napja (a legutóbbi hat): a hivatal és a többi hatalmi ág vitáinak nyoma (congress.ts: `clash`) */
  ov?: number[];
  /** az elnöki tisztség betöltetlenségének kezdete, ha a sorrendben nincs alkalmas utód (egy megüresedésről egy bejegyzés készül) */
  vac?: number;
}
declare module './types.ts' { interface UsExt { executive?: ExecExt } }
const fresh = (): ExecExt => ({ n: 0, eo: [], adm: { h: '', p: '', d: 0 }, rej: {} });
/** Írásra: a hiányzó saját állapot pótlása (csak lépésben hívható). */
const ext = (us: UsState): ExecExt => ((us.x ??= {}).executive ??= fresh());

// ================================================================ állandók
// Modellfeltevések; a mérce az adatcsomag szenátusi kabinetjelölési táblája (1977–2026, 15 minisztérium: `fedCabinetHistory`), ahol van ilyen.
/**
 * Kabinetcserék évi esélye posztonként: az első évben, később, és a megújított ciklus első évében. Mérce (az adatcsomag kabinetjelölési táblája): ugyanabban a kormányzatban az első után megerősített miniszterek száma
 * 0,13 posztonként és évente (93 csere 1977–2026); az első évben szinte nincs, a legtöbb az ötödik évre esik. Az értékek a havi életpálya (people.ts: halál, visszavonulás, botrány) távozásain felül értendők.
 */
const LEAVE_NEW = 0.02, LEAVE = 0.1, LEAVE_TERM2 = 0.5;
/** A hivatal 45 pont alatti megítélése pontonként ennyivel növeli a csere évi esélyét; a miniszter botrányának súlya ennyiszer (modellfeltevés, adat nincs a csomagban). */
const LEAVE_AP = 0.004, LEAVE_SC = 0.4;
/** Azonos pártú új elnöknél a hivatalban lévő miniszter ennyi eséllyel marad (mérce, az adatcsomag kabinetjelölési táblájából: az 1977 óta egyetlen ilyen váltásnál, 1989-ben 14 miniszterből 3 maradt). */
const STAY = 0.2;
/** Egy kormányzat első jelöléseinél a legkorábbi szavazás: ennyi nap és posztonként ennyi további (mérce, az adatcsomag kabinetjelölési táblájából: a megerősítések napja a beiktatás után 2017-ben 24, 2021-ben 40, 2025-ben 15 nap volt középértékben). */
const DUE_FIRST = 0, DUE_STEP = 1.5;
/** Ciklus közbeni jelölésnél a kiválasztás és a meghallgatások ideje az első szavazásig (mérce, az adatcsomag kabinetjelölési táblájából: 2001 óta a jelöléstől a megerősítésig középértékben 55 nap telt el). */
const DUE_LATER = 40;
/** Alelnökjelölésnél (mérce: a két eddigi eset 1973-ban és 1974-ben a jelöléstől a megerősítésig 55, illetve 121 nap; általános történeti ismeret, nincs a csomagban). */
const DUE_VP = 45;
/** Egyszerre függő kabinetjelölések, és ennyi hely marad szabadon a Kongresszus napirendjén más ügyeknek (a `CAPS.msr` kerete; modellfeltevés). */
const NOM_MAX = 16, NOM_ROOM = 14;
/** A beiktatás előtt ennyi nappal a leköszönő hivatal már nem jelöl (modellfeltevés: az új Kongresszus megalakulása és a beiktatás közötti idő és a karácsonyi szünet). */
const LAME = 75;
/**
 * A jelöltek pályája: ülő képviselő, szenátor, kormányzó, korábbi szövetségi tisztségviselő vagy kormányzó, tagállami vagy városi vezető; a többi kívülről érkezik.
 * Mérce (az adatcsomag kabinetjelölési táblája): az 1993 óta megerősített 151 miniszterből 44 (29%) volt korábban képviselő, szenátor vagy kormányzó; a megoszlásuk és az alsóbb fok aránya modellfeltevés.
 */
const FROM_CAB: readonly (readonly [string, number])[] = [['H', 0.09], ['S', 0.03], ['G', 0.05], ['ex', 0.13], ['st', 0.12], ['-', 0.58]];
/** Alelnökjelöltnél a tapasztalt szövetségi és tagállami vezetők vannak túlsúlyban (modellfeltevés; a két történeti eset egy képviselő és egy korábbi kormányzó). */
const FROM_VP: readonly (readonly [string, number])[] = [['H', 0.25], ['S', 0.25], ['G', 0.2], ['ex', 0.2], ['st', 0.1]];
/** A kitalált elnök saját áramlatához tartozó jelölt esélye (modellfeltevés). */
const SAME_CU = 0.6;

/** Ennél kisebb programtávolságnál nem készül rendelet; a havi esély ennek többletével arányos (területenként). */
const EO_GAP = 0.05, EO_K = 0.03;
/**
 * A rendelet legnagyobb elmozdítása, a távolság hányada, és az egy területen hatályos rendeletek együttes kerete (0…1 skála): rendelet a törvény keretein belül mozog (modellfeltevés).
 * A gyakoriság mércéje: a jelentősnek számító rendeletek száma évi 2–5 (általános szakirodalmi nagyságrend, a csomagban nincs ilyen adat).
 */
const EO_STEP = 0.03, EO_FRAC = 0.35, EO_MAX = 0.06;
/** Új kormányzat első hónapjaiban a rendeletek esélye ennyivel nagyobb, féléves lecsengéssel (modellfeltevés: a kormányváltások utáni első félév a legsűrűbb). */
const EO_FRESH = 1.5;
/** Ellentétes programú előd rendeletének visszavonása: havi esély (modellfeltevés: a visszavonások túlnyomó része az első évre esik). */
const EO_UNDO = 0.22;
/** A rendelet bírósági megtámadásának esélye: alap, a lépés nagyságával és az ellenzéki kormányzójú tagállamok arányával nő (modellfeltevés; a csomagban nincs perstatisztika). */
const SUE0 = 0.1, SUE_STEP = 6, SUE_ST = 0.5;
/** Egy hatályos rendelet nyilvántartásának hossza: ennyi év után a szabályozás megszokott része, külön már nem vonható vissza (modellfeltevés). */
const EO_YEARS = 12;
/** A nyilvántartott rendeletek korlátja. */
const EO_CAP = 24;
const YEAR = 365.25;
/** Az elnöki tisztség alkotmányos alsó korhatára. */
const PRES_AGE = 35;
const DOM_HU = ['adózás', 'jóléti ellátások', 'egészségügy', 'oktatás', 'munkaügy', 'környezet és energia', 'fegyvertartás', 'reprodukciós jogok', 'bevándorlás', 'igazságszolgáltatás', 'választójog', 'polgári jogok'] as const;

// ================================================================ olvasás
const named = (h: Pid | undefined): h is Pid => !!h && h !== UNKNOWN;
/** A kormányposztok az adatcsomag sorrendjében; `free`: szenátusi megerősítés nélkül betölthető. */
interface Post { code: string; hu: string; rank: number; free: boolean }
let POSTS: Map<string, Post> | null = null;
const posts = (): Map<string, Post> => (POSTS ??= new Map(cabinetSeats().map((c) => [c.post.code, { code: c.post.code, hu: c.post.hu, rank: c.post.rank, free: c.basis === 2 }])));
const postHu = (of: OfficeKey): string => (of === 'VP' ? 'alelnök' : posts().get(of.slice(2))?.hu ?? 'kormánytag');

/** A sor egy tagja: a tisztség kulcsa ('' = a vezetőnek nincs azonosítható helye), a betöltő, és hogy a tisztség jogán utódolhat-e (megbízott kormánytag nem). */
interface Line { of: OfficeKey; h: Pid; ok: boolean }
function line(us: UsState): Line[] {
  const f = us.fed, order = successionOrder(), dept = [...posts().values()].filter((p) => p.rank > 0).sort((a, b) => a.rank - b.rank), out: Line[] = []; let k = 0;
  for (const c of order) {
    if (c === 'vp') out.push({ of: OF.VP, h: f.vp.h, ok: true });
    else if (c === 'spk' || c === 'ppt') { const h = f.lead[c] ?? ''; out.push({ of: named(h) ? officeOf(us, h) : '', h, ok: true }); }
    else { const p = dept[k++]; if (!p) continue; const m = f.cab.find((x) => x.k === p.code); out.push({ of: OF.cab(p.code), h: m?.h ?? '', ok: m?.stt === 'conf' }); }
  }
  return out;
}
/** Az utódlási sorrend tisztségkulcsai a hatályos rend szerint (az elnök után következők). A két kongresszusi vezető a saját képviselői, illetve szenátusi helyének kulcsával áll; ha nincs követett betöltőjük, kimaradnak. */
export function succession(us: UsState): OfficeKey[] { return line(us).map((x) => x.of).filter((of) => of !== ''); }
/** Az elnök pártja ('' = független vagy betöltetlen). */
export function presParty(us: UsState): PartyId | '' { const p = us.fed.pres; return p.h && p.p !== UNKNOWN ? p.p : ''; }
/** Az elnöki tisztség állapota: `full` elnök, `acting` ügyvezető elnök (az utódlási rend alapján, az elnöki hatáskörrel), `vacant` betöltetlen. */
export function presidency(us: UsState): 'full' | 'acting' | 'vacant' { const p = us.fed.pres; return !p.h ? 'vacant' : p.act ? 'acting' : 'full'; }
/** A kabinet létszáma betöltöttség szerint [megerősített, megbízott, betöltetlen]. */
export function cabinetState(us: UsState): [number, number, number] { const n: [number, number, number] = [0, 0, 0]; for (const c of us.fed.cab) n[c.stt === 'conf' ? 0 : c.stt === 'act' ? 1 : 2]++; return n; }
/** A hatályban lévő elnöki rendeletek (a legrégebbi elöl). */
export function orders(us: UsState): readonly ExecOrder[] { return us.x?.executive?.eo ?? []; }
/** Az elnök hivatalának programja a négy tengelyen: a párt iránya; kitalált elnöknél a párt és a saját áramlat átlaga; független elnöknél a saját iránya. Betöltetlen tisztségnél `null`. */
export function programme(us: UsState): number[] | null {
  const f = us.fed.pres; if (!f.h) return null; const p = us.par.find((x) => x.id === f.p), who = isFict(f.h) ? person(us, f.h) : undefined;
  if (!p) return who ? ownPos(who) : null;
  const c = who?.cu ? current(us, p.id, who.cu) : undefined; return c ? p.pos.map((x, i) => (x + c.pos[i]) / 2) : [...p.pos];
}
/** Az elnök hivatalának programja egy szakpolitikai területen (0…1). */
const aimOf = (pos: readonly number[], dom: number): number => { let s = 0; for (let a = 0; a < 4; a++) s += DOMAIN_AXES[dom][a] * pos[a]; return clamp01(s); };
const short = (us: UsState, p: PartyId | ''): string => label(us, p).s;

// ================================================================ az elnöki ciklus
/** A `day` utáni első elnöki beiktatás napja a hatályos szabályok szerint. */
function nextInaug(w: World, day: number): number { const e = nextRegular(w, 'P', day); return e > 0 ? termStart(w, 'P', e) : inaugurationDay(w, yearOf(day) + 4); }
function plan(w: World, day: number): void { unschedule(w, 'inaug'); schedule(w, day, 'inaug', String(yearOf(day))); }
on('init', 'executive', (w) => {
  const us = usOf(w), f = us.fed, T = fedExecTerms().filter((t) => t.office === 'P' && t.start <= w.day), el = T.filter((t) => t.how === 'el'), last = el[el.length - 1];
  const until = f.pres.until ?? nextInaug(w, w.day);
  f.term = { from: last ? last.start : f.pres.since, until, no: el.length };
  const x = ext(us); x.adm = { h: f.pres.h, p: f.pres.p, d: f.pres.since }; plan(w, until);
});
on('load', 'executive', (w) => {
  const us = usOf(w), had = us.x?.executive, x = ext(us); if (!had) x.adm = { h: us.fed.pres.h, p: us.fed.pres.p, d: us.fed.pres.h ? us.fed.pres.since : us.fed.term.from };
  if (us.fed.term.until > w.day && !nextDue(us, 'inaug')) plan(w, us.fed.term.until);
});
/** A ciklus hosszának vagy kezdőnapjának megváltozása: a futó ciklus vége a hatályos szabályból számolt következő beiktatás. */
on('rule', 'executive', (w, key) => {
  if (key !== '-1:pres.term' && key !== '-1:pres.start') return; const us = usOf(w), d = us.fed.pres.h ? termEnd(w, 'P') : nextInaug(w, w.day);
  if (d > w.day && d !== us.fed.term.until) { us.fed.term.until = d; plan(w, d); }
});

/** Van-e a ma kezdődő ciklusra megválasztott elnök: lezárult az elektori eljárás, vagy a betöltő ma, választás alapján lépett hivatalba. */
const chosen = (us: UsState, day: number): boolean => { const e = us.el.ec, p = us.fed.pres; return (!!e && e.y === yearOf(day) - 1 && e.stg === 'done') || (!!p.h && p.by === 'el' && p.since === day); };
/** Megválasztott elnök nélkül folyik-e a ciklus (a kongresszusi döntés a beiktatás napjáig nem született meg): ekkor az alelnök is csak ügyvezető elnök. */
const unchosen = (w: World, us: UsState): boolean => { const e = us.el.ec; return !!e && e.stg !== 'done' && w.day >= inaugurationDay(w, e.y + 1); };
/** A seats.ts ma felvett bejegyzésének okai a tisztség megüresedésére (halál, lemondás, elmozdítás); ezek hiányában számszerű ténymegállapítás. */
function causeOf(w: World, us: UsState): string[] {
  for (let i = us.log.e.length - 1; i >= 0 && us.log.e[i].d === w.day; i--) { const e = us.log.e[i]; if (e.o?.[0] === 'P' && e.a?.length && isFict(e.a[0]) && e.k !== 'succ' && e.k !== 'inaug') return e.why.slice(0, 2); }
  return [`az elnöki tisztség a ciklus vége előtt ${Math.max(0, us.fed.term.until - w.day)} nappal betöltetlen`];
}
/**
 * Az elnöki tisztség megüresedésének kezelése: a sorrendben első alkalmas tisztségviselő lép a helyére; az okok a naplóba kerülnek. Visszaadja, sikerült-e betölteni.
 * Az alelnök elnök lesz; ügyvezető elnök (`act`), ha a ciklus megválasztott elnök nélkül kezdődött. A sorrend többi tagja mindig ügyvezető elnökként szolgál a ciklus végéig, megválasztott elnök nélküli ciklusban
 * legfeljebb addig, amíg elnök vagy alelnök nem lép hivatalba (`lateVp`, `lateElected`).
 * Valós személy csak akkor következhet, ha a hivatali sorrendben ő az első (seats.ts: nextInLine).
 */
export function succeed(w: World, why: string[]): boolean {
  const us = usOf(w), f = us.fed, x = ext(us); if (f.pres.h) return true; if (us.on !== 1) return false;
  const L = line(us), first = x.vac === undefined;
  const i = L.findIndex((c) => {
    if (!c.ok || !c.of || !named(c.h)) return false;
    if (isReal(c.h)) return nextInLine(w, 'P') === c.h;
    const p = person(us, c.h); return !!p && p.dead === undefined && p.out === undefined && ageOf(us, c.h, w.day) >= PRES_AGE;
  });
  if (i < 0) {
    if (first) {
      x.vac = w.day; count(w, 'succ.none');
      usLog(w, { k: 'succ', lv: 'F', wt: 1, t: 'Az elnöki tisztség betöltetlen: az utódlási rendben jelenleg senki sem tudja átvenni.', why: [...why.slice(0, 2), `a sor ${L.length} tisztségéből betöltött és alkalmas: 0`] });
      note(w, 'crisis', 'succ:' + yearOf(w.day));
    }
    return false;
  }
  const c = L[i], act = c.of !== OF.VP || unchosen(w, us), hp = holder(us, c.of)!.p, party = isReal(c.h) && (hp === UNKNOWN || hp === '~') ? realParty(us, c.h) : hp;
  const spk = f.lead.spk === c.h, skip = L.slice(0, i).length;
  usLog(w, {
    k: 'succ', lv: 'F', o: [c.of], ...(party && party !== UNKNOWN ? { p: [party] } : {}),
    t: `Az elnöki tisztséget az utódlási rend alapján a sor ${i + 1}. tagja veszi át${act ? ', ügyvezető elnökként' : ''}: ${spk ? 'a Képviselőház elnöke' : f.lead.ppt === c.h ? 'a Szenátus ideiglenes elnöke' : '{o0}'}.`,
    why: [...why.slice(0, 2), skip ? `az előtte álló ${skip} tisztség betöltetlen vagy a betöltője nem léphet elő` : 'a sor 1. tagja alkalmas', `a ciklusból ${Math.max(0, f.term.until - w.day)} nap van hátra`],
  });
  const until = f.term.until > w.day ? f.term.until : nextInaug(w, w.day);
  seat(w, 'P', c.h, party, { by: 'succ', until, why: [`az utódlási rendben elfoglalt hely: ${i + 1}`], ...(act ? { act: 1 as const } : {}) }); count(w, 'succ.n');
  // az utódlás nem új kormányzat: a kabinet marad; csak más párti utódnál kezdődik új program
  x.adm = { h: c.h, p: party, d: party === x.adm.p ? x.adm.d : w.day };
  if (!first) { delete x.vac; note(w, 'crisis', 'end:succ'); }
  return true;
}
on('due:inaug', 'executive', (w, _key, day) => {
  const us = usOf(w), f = us.fed, x = ext(us), y = yearOf(day), was = x.adm, old = f.term;
  const until = nextInaug(w, day); f.term = { from: day, until, no: old.no + 1 }; plan(w, until);
  if (us.on !== 1) return;
  const ok = chosen(us, day), vpOk = ok || us.x?.['elect-federal']?.vp !== undefined; delete x.vac;
  if (!ok) {
    // nincs megválasztott elnök: a leköszönő pár megbízatása a törvényes időpontban lejár, a tisztséget a sorrend tölti be
    if (f.pres.h && f.pres.since < day) vacate(w, 'P', 'term');
    if (f.vp.h && f.vp.since < day && !vpOk) vacate(w, 'VP', 'term');
    const e = us.el.ec, why = e && e.y === y - 1 ? [`a ${e.y}. évi választásból a beiktatás napjáig nem lett megválasztott elnök`, ...e.why.slice(0, 1)] : [`a ${y}. évi beiktatásig nem volt megválasztott elnök`];
    succeed(w, why); if (x.vac === undefined) note(w, 'crisis', 'succ:' + y);
  } else if (!f.pres.h) succeed(w, causeOf(w, us));
  if (!f.pres.h) { endCabinet(w, false); return; }
  const same = f.pres.h === was.h && f.pres.since < day, e = us.el.ec; if (ok && us.evo.cr?.k === 'succ') note(w, 'crisis', 'end:succ');
  x.rej = {}; if (!same) { x.adm = { h: f.pres.h, p: f.pres.p, d: day }; delete x.ag; }
  usLog(w, {
    k: 'inaug', lv: 'F', ...(presParty(us) ? { p: [presParty(us)] } : {}),
    t: `Megkezdődött a(z) ${f.term.no}. elnöki ciklus${f.pres.act ? ' ügyvezető elnökkel' : same ? '; az elnök újabb ciklusa' : was.p === f.pres.p ? '; új elnök, azonos párt' : '; az elnöki tisztség másik párthoz került'} (${short(us, presParty(us))}).`,
    why: [ok && e?.y === y - 1 && e.win ? `elektori szavazatok: ${e.ev[e.win] ?? 0} (összesen ${keys(e.ev).reduce((s, k) => s + e.ev[k], 0)}); országos arány ${pct(e.pv[e.win] ?? 0)}` : `a tisztség betöltése az utódlási renden alapul (${y})`, `a ciklus ${Math.round((until - day) / YEAR)} évre szól`],
  });
  endCabinet(w, same); nominate(w);
});

// ================================================================ a kabinet
/** Az elnöki ciklus végén a kabinet megbízatása lejár. Az újraválasztott elnök kitalált miniszterei maradnak; azonos pártú új elnöknél kis részük; valós kormánytag megbízatása a kinevező elnök ciklusával mindig véget ér. */
function endCabinet(w: World, same: boolean): void {
  const us = usOf(w), f = us.fed, x = ext(us), pa = presParty(us), out: OfficeKey[] = [], keep: OfficeKey[] = []; let real = 0;
  for (const c of f.cab.slice()) {
    if (!c.h) continue; const of = OF.cab(c.k);
    if (isReal(c.h)) { if (!same || realLeaves(w, c.h, of, w.day)) { vacate(w, of, 'term'); real++; out.push(of); } continue; }
    const p = person(us, c.h);
    if (same || (c.stt === 'conf' && !!p && !!pa && p.p === pa && rngFor(us, 'cabstay', `${of}|${c.h}`, w.day).f() < STAY)) { if (c.stt === 'conf') keep.push(of); if (same) continue; if (keep.includes(of)) continue; }
    vacate(w, of, 'term', { quiet: 1 }); if (c.stt === 'conf') out.push(of);
  }
  if (out.length > real) usLog(w, { k: 'cab', lv: 'F', t: `Az elnökváltással ${out.length} kormánytag megbízatása lejárt.`, why: [`a kormánytagok megbízatása a kinevező elnök ciklusához kötött (${posts().size} poszt)`, x.adm.p === pa && keep.length ? `az azonos pártú elnök ${keep.length} kormánytagot megtart` : `hivatalban marad: ${keep.length}`] });
  for (const c of f.cab) if (!c.h) standIn(w, OF.cab(c.k));
}
/** Folyamatban lévő versenyek jelöltjei és a hivatalba lépésre várók: kabinetjelölésnél nem jöhetnek szóba. */
function busy(us: UsState): Set<Pid> { const s = running(us); for (const m of us.fed.msr) if (m.nom) s.add(m.nom.p); return s; }
function running(us: UsState): Set<Pid> {
  const s = new Set<Pid>(us.nx.map((e) => e.h));
  for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (c.out === undefined) s.add(c.p);
  for (const n of us.el.nom) if (n.stg !== 'done') { for (const c of n.c) if (c.out === undefined) s.add(c.p); if (n.nom) s.add(n.nom); if (n.vp) s.add(n.vp); }
  const e = us.el.ec; if (e && e.stg !== 'done') for (const t of e.tk) { s.add(t.p); s.add(t.vp); }
  return s;
}
const free = (p: UsPerson): boolean => p.dead === undefined && p.out === undefined && !p.me;
/** A megüresedett poszt ideiglenes ellátása: a hivatal állományából kijelölt, párthoz nem sorolt kitalált vezető (aki korábban már látott el ilyen megbízást, elsőbbséget kap). Megerősítés nélkül betölthető posztnál nincs rá szükség. */
function standIn(w: World, of: OfficeKey): void {
  const us = usOf(w); if (posts().get(of.slice(2))?.free && us.fed.pres.h) { appoint(w, of); return; }
  let pid: Pid = ''; for (const p of persons(us)) if (p.p === '' && p.of === undefined && free(p) && p.car.length > 0 && p.car.every((s) => s[2].startsWith('C:')) && ageOf(us, p.id, w.day) < 70) { pid = p.id; break; }
  if (!pid) { const st = homeState(us, rngFor(us, 'acthome', of, w.day).f()), p = create(w, { st, party: '', key: `${of}@${w.day}/act` }); if (!p) return; pid = p.id; }
  touch(w, pid); seat(w, of, pid, '', { by: 'app', act: 1, quiet: 1 });
}
/** Lakóhely szerinti tagállam sorsolása a tagállamok népessége szerint. */
function homeState(us: UsState, u: number): number { let t = 0; for (const s of us.st) if (s.k === 'state') t += Math.max(1, s.pop); let r = u * t; for (let i = 0; i < us.st.length; i++) if (us.st[i].k === 'state' && (r -= Math.max(1, us.st[i].pop)) < 0) return i; return 0; }

/** Szóba jöhető jelöltek pályafok szerint az elnök pártjából (egy jelölési körben egyszer épül fel). */
type Pool = Map<string, UsPerson[]>;
function poolFor(us: UsState, pa: PartyId | ''): Pool {
  const m: Pool = new Map(), no = busy(us), add = (k: string, p: UsPerson): void => { const l = m.get(k); if (l) l.push(p); else m.set(k, [p]); }; if (pa === '') return m;
  // ülő kongresszusi tag csak akkor hívható el, ha a párt többségét nem veszélyezteti (tartalék a Szenátusban egy, a Képviselőházban négy hely; modellfeltevés)
  const spare = (ch: 'H' | 'S'): boolean => { const t = tallyFed(us, ch), g = t.grp[pa] ?? 0, need = Math.floor(t.n / 2) + 1; return g < need || g - need >= (ch === 'S' ? 1 : 4); }, S = spare('S'), H = spare('H');
  for (const p of persons(us)) {
    if (p.p !== pa || !free(p) || no.has(p.id) || (p.sc ?? 0) > 0.2) continue; const k = p.of ? kindOf(p.of) : '';
    if (k === 'H') { if (H) add('H', p); } else if (k === 'S') { if (S) add('S', p); } else if (k === 'G') { if (p.of !== 'G:DC') add('G', p); }
    else if (k === 'LG' || k === 'AG' || k === 'SS' || k === 'M' || k === 'SU') add('st', p);
    else if (!k && p.car.some((s) => 'ERAS'.includes(s[1]) && RUNG[kindOf(s[2])] >= 4)) add('ex', p);
  }
  return m;
}
/** A jelölt kiválasztása: a pályafok sorsolása, azon belül a jelölti erő és az elnök áramlatával való egyezés szerint; ha a fokon nincs senki, kívülről érkező kitalált személy. Ha a Szenátusban nincs többsége az elnök pártjának, vagy a tisztségre már volt elutasított jelölt, a Szenátus középállásához közelebbi áramlat kap elsőbbséget. */
function pick(w: World, of: OfficeKey, pools: () => Pool, tried: number): Pid {
  const us = usOf(w), pa = presParty(us), r = rngFor(us, 'cabinet', `${of}|${tried}`, w.day), chief = isFict(us.fed.pres.h) ? person(us, us.fed.pres.h) : undefined;
  const mid = pa && (tried > 0 || !us.fed.ctl.s.includes(pa)) ? pivot(us, 'S', 0.5) : -1, nearOf = (cu: string | undefined): number => { const c = pa && cu ? current(us, pa, cu) : undefined; return mid >= 0 && c ? 1 / (0.05 + Math.abs(mainAxis(c.pos) - mid)) : chief?.cu && cu === chief.cu ? 2 : 1; };
  const seen = new Map<string | undefined, number>(), near = (cu: string | undefined): number => { let v = seen.get(cu); if (v === undefined) seen.set(cu, (v = nearOf(cu))); return v; }; // áramlatonként egyszer
  const src = of === 'VP' ? FROM_VP : FROM_CAB; let u = r.f() * src.reduce((s, x) => s + x[1], 0), k = src[src.length - 1][0]; for (const [q, x] of src) if ((u -= x) < 0) { k = q; break; }
  const tier = of === 'VP' ? [k, ...src.map((x) => x[0])] : [k], y = w.day;
  // a tár csak akkor kerül átnézésre, ha a sorsolt fok nem a külső jelölté
  if (k !== '-') for (const q of tier) {
    const P = pools(), l = (P.get(q) ?? []).filter((p) => { const a = ageOf(us, p.id, y); return a >= (of === 'VP' ? PRES_AGE : 30) && a <= 76; }); if (!l.length) continue;
    const W = l.map((p) => near(p.cu) * (1.2 + p.q)); let s = 0; for (const x of W) s += x; let v = r.f() * s, j = 0; while (j < W.length - 1 && (v -= W[j]) >= 0) j++;
    const p = l[j]; for (const a of P.values()) { const i = a.indexOf(p); if (i >= 0) a.splice(i, 1); } touch(w, p.id); return p.id;
  }
  const st = homeState(us, r.f()); let cu: string | undefined;
  if (pa) {
    if (mid >= 0) { const c = currents(us.par.find((p) => p.id === pa)!).sort((a, b) => near(b.id) - near(a.id) || (a.id < b.id ? -1 : 1))[0]; cu = c?.id; }
    else cu = chief?.cu && chief.p === pa && current(us, pa, chief.cu)?.end === undefined && r.f() < SAME_CU ? chief.cu : drawCurrent(us, st, pa, r.f()) || undefined;
  }
  const p = create(w, { st, party: pa, key: `${of}@${w.day}/${tried}`, ...(cu ? { cu } : {}) }); return p ? p.id : '';
}
/** Megerősítés nélkül betölthető poszt azonnali betöltése. */
function appoint(w: World, of: OfficeKey): void {
  const us = usOf(w), pa = presParty(us), pid = pick(w, of, () => new Map(), 0); if (!pid) return;
  seat(w, of, pid, pa, { by: 'app', why: ['a poszt szenátusi megerősítés nélkül betölthető', `az elnök pártja: ${short(us, pa)}`] });
}
/** A betöltetlen vagy megbízottal ellátott posztok jelölései a hivatali sorrendben, a Kongresszus napirendjének kereteihez igazodva. */
function nominate(w: World): void {
  const us = usOf(w), f = us.fed, x = ext(us); if (us.on !== 1 || !f.pres.h || f.term.until - w.day < LAME) return;
  let live = 0; const wait = new Set<OfficeKey>(); for (const m of f.msr) if (m.nom) { wait.add(m.nom.of); if (m.k === 'nom') live++; }
  const open: UsCabSeat[] = f.cab.filter((c) => c.stt !== 'conf' && !wait.has(OF.cab(c.k))); if (!open.length) return;
  const pa = presParty(us), start = w.day - x.adm.d < 30, sent: OfficeKey[] = [], who: Pid[] = []; let P: Pool | null = null, ex = 0;
  const order = open.map((c) => ({ c, r: posts().get(c.k)?.rank || 16 })).sort((a, b) => a.r - b.r);
  for (const { c, r } of order) {
    if (live >= NOM_MAX || f.msr.length >= CAPS.msr - NOM_ROOM) break; const of = OF.cab(c.k), tried = x.rej[of] ?? 0;
    if (posts().get(c.k)?.free) { if (c.h) vacate(w, of, 'term', { quiet: 1 }); appoint(w, of); continue; }
    const pid = pick(w, of, () => (P ??= poolFor(us, pa)), tried); if (!pid) continue; const p = person(us, pid)!, since = c.since;
    const why = [start ? `a(z) ${f.term.no}. elnöki ciklus kormánya; az elnök pártja: ${short(us, pa)}` : `a posztnak ${Math.max(0, w.day - since)} napja nincs megerősített betöltője`, `a jelölt ereje ${num(p.q, 2)}`, ...(tried ? [`korábbi elutasított jelölések: ${tried}`] : [])];
    const m = propose(w, { k: 'nom', ch: 'S', t: `kinevezés megerősítése: ${postHu(of)}`, by: pa, ...(p.cu ? { cu: p.cu } : {}), wt: r <= 4 ? 0.45 : r <= 15 ? 0.3 : 0.2, why, nom: { p: pid, of }, due: w.day + (start ? DUE_FIRST + Math.round(DUE_STEP * (r - 1)) : DUE_LATER) });
    if (!m) break; live++; sent.push(of); who.push(pid); count(w, 'cab.nom'); if (p.car.some((s) => 'ERAS'.includes(s[1]) && RUNG[kindOf(s[2])] >= 4)) ex++;
  }
  if (sent.length === 1) usLog(w, { k: 'cab', lv: 'F', wt: 0.3, a: who, o: sent, t: 'Az elnöki hivatal {p0} kinevezését kezdeményezte: {o0}.', why: [`megerősítetlen kormányposztok: ${open.length}`, `korábbi elutasított jelölések: ${x.rej[sent[0]] ?? 0}`] });
  else if (sent.length) usLog(w, { k: 'cab', lv: 'F', t: `Az elnöki hivatal ${sent.length} kormányposztra küldött jelölést a Szenátusnak.`, ...(pa ? { p: [pa] } : {}), why: [`megerősítetlen kormányposztok: ${open.length}`, `a jelöltek közül korábban szövetségi tisztséget vagy kormányzóságot viselt: ${ex}`] });
}
/** Megüresedett alelnöki tisztség: az elnök jelölése kongresszusi megerősítésre. Megválasztott elnök nélküli ciklusban nincs jelölés (az ügyvezető elnök az alelnöki megbízatás jogán szolgál). */
function nominateVp(w: World): void {
  const us = usOf(w), f = us.fed, x = ext(us); if (us.on !== 1 || !f.pres.h || f.vp.h || unchosen(w, us) || f.term.until - w.day < LAME || f.msr.some((m) => m.k === 'vp') || f.msr.length >= CAPS.msr) return;
  const pa = presParty(us), tried = x.rej.VP ?? 0; let P: Pool | null = null; const pid = pick(w, 'VP', () => (P ??= poolFor(us, pa)), tried); if (!pid) return; const p = person(us, pid)!;
  const m = propose(w, { k: 'vp', ch: 'H', t: 'az új alelnök megerősítése', by: pa, ...(p.cu ? { cu: p.cu } : {}), wt: 0.7, nom: { p: pid, of: 'VP' }, due: w.day + DUE_VP, why: [`az alelnöki tisztség ${Math.max(0, w.day - f.vp.since)} napja betöltetlen`, `a jelölt ereje ${num(p.q, 2)}; korábbi elutasítások: ${tried}`] });
  if (m) { count(w, 'vp.nom'); usLog(w, { k: 'succ', lv: 'F', wt: 0.7, a: [pid], o: ['VP'], ...(pa ? { p: [pa] } : {}), t: 'Az elnöki hivatal {p0} személyében jelölt új alelnököt; a döntés a Kongresszus két házáé ({o0}).', why: m.why.slice(0, 2) }); }
}
/** A szavazás összesített aránya az okokhoz (a csoportonkénti számokból). */
function votes(m: UsMeasure, stage: string): string { const v = m.v?.[stage]; if (!v) return ''; let a = 0, b = 0; for (const k of keys(v)) { a += v[k][0]; b += v[k][1]; } return `${a}–${b}`; }
on('law', 'executive', (w, id) => {
  const us = usOf(w), f = us.fed, x = ext(us), m = measure(us, id); if (!m) return;
  if (m.nom && (m.k === 'vp' || (m.k === 'nom' && m.nom.of.startsWith('C:')))) {
    const { p, of } = m.nom; if (us.on !== 1) return;
    if (m.res !== 'ok') { if (m.res === 'no' || m.res === 'failed' || m.res === 'blocked') { x.rej[of] = (x.rej[of] ?? 0) + 1; count(w, 'cab.rej'); } return; }
    const who = person(us, p), h = holder(us, of); if (!who || !free(who) || running(us).has(p) || !h || !f.pres.h || m.d0 < f.term.from || (h.h && !h.act)) return; // a jelölt időközben nem elérhető, vagy a jelölés a korábbi ciklusé: a következő heti körben új jelölés készül
    if (h.h) vacate(w, of, 'term', { quiet: 1 });
    const hv = votes(m, 'hf'), sv = votes(m, 'sf'), why = [sv ? `szenátusi szavazás: ${sv}` : `a Szenátus ${w.day - m.d0} nap után megerősítette`, ...(m.k === 'vp' && hv ? [`képviselőházi szavazás: ${hv}`] : []), `a jelöléstől eltelt napok: ${w.day - m.d0}`];
    seat(w, of, p, who.p, { by: 'app', why, ...(m.k === 'vp' ? { until: f.term.until } : { quiet: 1 as const }) }); // kormánytagnál a megerősítés bejegyzése (congress.ts) ugyanaznap ugyanezt közli
    delete x.rej[of]; count(w, m.k === 'vp' ? 'vp.conf' : 'cab.conf'); return;
  }
  // törvény rendezte a területet: a korábbi rendeletek a törvényi állás részévé váltak
  if (m.dom !== undefined && m.res === 'law' && (m.k === 'law' || m.k === 'recon')) { const n = x.eo.length; x.eo = x.eo.filter((e) => e.dom !== m.dom); if (n !== x.eo.length) count(w, 'eo.super', n - x.eo.length); }
});
/**
 * A ciklus közben (a beiktatás napja után, a Képviselőház döntésével) megválasztott elnök hivatalba lépése: az ügyvezető elnök megbízatása véget ér; ha a Szenátus által megválasztott alelnök látta el, visszatér az alelnöki
 * tisztségbe. Új kormányzat kezdődik: a kabinet megbízatása lejár, és új jelölések készülnek; a ciklus sorszáma és vége nem változik.
 */
function lateElected(w: World): void {
  const us = usOf(w), f = us.fed, x = ext(us), e = us.el.ec, y = yearOf(w.day), vp = us.x?.['elect-federal']?.vp, t = vp !== undefined ? e?.tk.find((z) => z.pa === vp) : undefined; delete x.vac;
  if (!f.vp.h && t) { const p = person(us, t.vp); if (p && free(p) && p.of === undefined) seat(w, 'VP', t.vp, p.p, { by: 'el', until: f.term.until, why: ['a Szenátus választotta alelnökké', `a Képviselőház a ciklus ${w.day - f.term.from}. napján elnököt választott, az ügyvezetői megbízatás véget ért`] }); }
  x.rej = {}; x.adm = { h: f.pres.h, p: f.pres.p, d: w.day }; delete x.ag; note(w, 'crisis', 'end:succ'); note(w, 'crisis', 'end:ec');
  usLog(w, { k: 'inaug', lv: 'F', ...(presParty(us) ? { p: [presParty(us)] } : {}), t: `A Képviselőház által megválasztott elnök hivatalba lépett (${short(us, presParty(us))}); az ügyvezető elnök megbízatása véget ért.`, why: [`a ciklus ${y}. évi kezdete óta ${w.day - f.term.from} nap telt el megválasztott elnök nélkül`, ...(e?.why.slice(0, 1) ?? [])] });
  endCabinet(w, false); nominate(w);
}
/**
 * A beiktatás napja után, még megválasztott elnök nélkül hivatalba lépő (a Szenátus által megválasztott) alelnök: a sorrendben hátrébb álló ügyvezető elnök megbízatása véget ér, és az alelnök lesz az ügyvezető elnök
 * (20. kiegészítés 3. pont; 3 U.S.C. §19(c)(1)). Az ügyvezető alelnök maga soha nem kerül ide: az ő alelnöki tisztsége a szolgálata alatt betöltetlen.
 */
function lateVp(w: World): void {
  const us = usOf(w), f = us.fed, why = [`megválasztott alelnök lépett hivatalba a ciklus ${w.day - f.term.from}. napján, és az utódlási rendben ő az 1.`];
  if (f.pres.h) vacate(w, 'P', 'term', { why }); succeed(w, why);
}
on('seated', 'executive', (w, of) => {
  const us = usOf(w); if (us.on !== 1) return;
  if (of === 'VP') { if (us.fed.vp.h && unchosen(w, us) && (!us.fed.pres.h || us.fed.pres.act)) lateVp(w); return; }
  if (of === 'P') { const p = us.fed.pres; if (!p.h) succeed(w, causeOf(w, us)); else if (p.by === 'el' && !p.act && p.since === w.day && w.day > us.fed.term.from && w.day < us.fed.term.until) lateElected(w); } // a beiktatás napján (term.until) a rendes ciklusváltás dolgozik: due:inaug
  else if (of.startsWith('C:') && us.fed.pres.h) { const c = us.fed.cab.find((q) => q.k === of.slice(2)); if (c && !c.h) standIn(w, of); }
});
on('week', 'executive', (w) => {
  const us = usOf(w), f = us.fed; if (us.on !== 1) return;
  if (!f.pres.h && !succeed(w, causeOf(w, us))) return;
  if (!f.vp.h) nominateVp(w);
  for (const c of f.cab) if (c.stt !== 'conf') { nominate(w); break; }
});

/** Kabinetcserék: kitalált kormánytag távozása a hivatali idő, a ciklus, az elnöki hivatal megítélése és a botrány súlya szerint. Valós kormánytag ciklus közben nem távozik. */
function turnover(w: World, us: UsState): void {
  const f = us.fed, x = ext(us); if (!f.pres.h || f.term.until - w.day < LAME) return; const ap = approval(us), second = f.term.from - x.adm.d > YEAR && w.day - f.term.from < YEAR; let r: ReturnType<typeof usRng> | null = null;
  for (const c of f.cab.slice()) {
    if (c.stt !== 'conf' || !isFict(c.h)) continue; const p = person(us, c.h)!, ten = (w.day - c.since) / YEAR, sc = p.sc ?? 0;
    const h = (ten < 1 ? LEAVE_NEW : second ? LEAVE_TERM2 : LEAVE) + (ten < 1 ? 0 : LEAVE_AP * Math.max(0, 45 - ap)) + LEAVE_SC * sc; r ??= usRng(w, 'us:executive');
    if (p.me || r.f() >= h / 12) continue;
    const of = OF.cab(c.k), why = [`${num(ten)} éve töltötte be a posztot; a távozás évi esélye ${pct(h, 0)} volt`, second ? 'az elnök újabb ciklusának első éve (1. év)' : `az elnöki hivatal megítélése ${num(ap, 0)} pont`]; if (sc > 0.05) why.push(`botrányának súlya ${num(sc, 2)}`);
    vacate(w, of, 'resign', { why }); count(w, 'cab.out');
  }
}

// ================================================================ elnöki rendeletek
/** Az akadályozottság 0…1: mennyire zárja el a Kongresszus az elnök törvényhozási útját. Megosztott kormányzásnál 1; egységesnél a vitalezáráshoz hiányzó szenátusi helyek és az elakadt saját ügyek szerint. */
export function blockage(w: World, dom?: number): number {
  const us = usOf(w), f = us.fed, pa = presParty(us); if (!pa) return 1;
  if (!f.ctl.h.includes(pa) || !f.ctl.s.includes(pa)) return 1;
  const t = tallyFed(us, 'S'), q = ruleFraction(String(fedRule(w, 'cloture.leg'))), have = (t.grp[pa] ?? 0) / Math.max(1, t.n); const b = Number.isFinite(q) && have < q ? 0.45 : 0.2;
  return dom === undefined ? b : blockedIn(w, pa, b, dom);
}
/** Az akadályozottság egy területen: az általános érték (`b`, 1 alatt) az elakadt saját ügyekkel növelve. */
function blockedIn(w: World, pa: PartyId, b: number, dom: number): number { let n = 0; for (const m of usOf(w).fed.done) if (m.dom === dom && m.by === pa && (m.d1 ?? 0) > w.day - STALL_DAYS && (m.res === 'blocked' || m.res === 'failed')) n++; return Math.min(1, b + 0.15 * Math.min(3, n)); }
/** Egy területen a hatályos rendeletek együttes elmozdítása. */
const shifted = (x: ExecExt, dom: number): number => { let s = 0; for (const e of x.eo) if (e.dom === dom) s += e.to - e.from; return s; };
/** Rendelet kiadása egy területen a megadott célállás felé; a lépés a törvényi keretek között korlátozott. Visszaadja, született-e rendelet. */
function issue(w: World, dom: number, aim: number, why: string[]): boolean {
  const us = usOf(w), x = ext(us), cur = us.fed.pol[dom], gap = aim - cur, dir = gap > 0 ? 1 : -1, room = EO_MAX - dir * shifted(x, dom), step = r4(Math.min(EO_STEP, EO_FRAC * Math.abs(gap), room)); if (!(step >= 0.004)) return false;
  const to = r4(clamp01(cur + dir * step)), pa = presParty(us), n = ++x.n, e: ExecOrder = { n, d: w.day, dom, from: cur, to, p: pa };
  const op = us.st.filter((u) => u.k === 'state' && u.off.G?.h && u.off.G.p !== UNKNOWN && u.off.G.p !== '' && u.off.G.p !== pa).length / Math.max(1, us.st.filter((u) => u.k === 'state').length);
  if (rngFor(us, 'eosue', String(n), w.day).f() < clamp(SUE0 + SUE_STEP * step + SUE_ST * (op - 0.5), 0.02, 0.9)) { e.c = 1; count(w, 'eo.sued'); }
  x.eo.push(e); if (x.eo.length > EO_CAP) x.eo.splice(0, x.eo.length - EO_CAP); count(w, 'eo.n');
  applyPolicy(w, dom, to, 'eo', why); e.to = us.fed.pol[dom]; return true;
}
/** Havi rendeletalkotás: területenként a program és a hatályos állás távolsága, az akadályozottság és a kormányzat frissessége szerint; havonta legfeljebb egy új rendelet és egy visszavonás. */
function decrees(w: World, us: UsState): void {
  const f = us.fed, x = ext(us), pos = programme(us), pa = presParty(us); if (!pos) return;
  x.eo = x.eo.filter((e) => w.day - e.d < EO_YEARS * YEAR);
  const me = isFict(f.pres.h) && person(us, f.pres.h)?.me === 1, r = usRng(w, 'us:executive');
  if (me) { // a játékos elnök hivatala csak a kitűzött napirendi célért ad ki rendeletet
    const g = x.ag; if (g && Math.abs(g.to - f.pol[g.dom]) > 0.01 && r.f() < EO_K * blockage(w, g.dom)) issue(w, g.dom, g.to, [`a kitűzött napirendi cél távolsága ${num(Math.abs(g.to - f.pol[g.dom]) * 100)} pont a 100-as skálán`]); return;
  }
  // 1. ellentétes programú előd rendeleteinek visszavonása: csak ha a visszalépés a mostani programhoz közelít
  for (const e of x.eo) {
    if (e.p === pa || e.d >= x.adm.d) continue; const cur = f.pol[e.dom], aim = aimOf(pos, e.dom), back = e.from - e.to; if (back * (aim - cur) <= 0 || r.f() >= EO_UNDO) continue;
    const to = r4(clamp01(cur + (back > 0 ? 1 : -1) * Math.min(Math.abs(back), Math.abs(aim - cur)))); x.eo = x.eo.filter((q) => q !== e); count(w, 'eo.undo');
    applyPolicy(w, e.dom, to, 'eo', [`a(z) ${yearOf(e.d)}. évi, más párti elnöki hivatal által kiadott rendelet visszavonása`, `a program távolsága a hatályos állástól ${num(Math.abs(aim - cur) * 100)} pont a 100-as skálán`]); break;
  }
  // 2. új rendelet
  const boost = 1 + EO_FRESH * dexp(-(w.day - x.adm.d) / 260), base = blockage(w), H: number[] = [], G: number[] = []; let s = 0;
  for (let d = 0; d < DOM_HU.length; d++) { const gap = aimOf(pos, d) - f.pol[d], room = EO_MAX - (gap > 0 ? 1 : -1) * shifted(x, d), h = Math.abs(gap) > EO_GAP && room > 0.004 ? EO_K * (Math.abs(gap) - EO_GAP) * 10 * (base >= 1 ? 1 : blockedIn(w, pa, base, d)) * boost : 0; H.push(h); G.push(gap); s += h; }
  if (!(s > 0) || r.f() >= 1 - dexp(-s)) return;
  let u = r.f() * s, d = 0; while (d < H.length - 1 && (u -= H[d]) >= 0) d++; if (!(H[d] > 0)) return;
  const divided = !pa || !f.ctl.h.includes(pa) || !f.ctl.s.includes(pa);
  issue(w, d, f.pol[d] + G[d], [`az elnök pártjának programja ${num(Math.abs(G[d]) * 100)} pontra áll a hatályos szabályozástól (100-as skála)`, `a törvényhozási út akadályozottsága ${pct(base >= 1 ? 1 : blockage(w, d), 0)}${divided ? ' (megosztott kormányzás)' : ''}`]);
}
on('month', 'executive', (w) => { const us = usOf(w); if (us.on !== 1 || !us.fed.pres.h) return; turnover(w, us); decrees(w, us); });

/** A bíróság elé vihető, megtámadott rendeletek kész kérelmei (scotus.ts nyújtja be; `ref`: `eo:<sorszám>`). A lista a döntésig változatlan; megjelenítő kód is hívhatja. */
export function contested(us: UsState): Omit<UsCase, 'id' | 'd0' | 'due'>[] {
  return orders(us).filter((e) => e.c === 1).map((e) => ({ k: 'exec' as const, t: `elnöki rendelet: ${DOM_HU[e.dom]}`, dom: e.dom, dir: e.from > e.to ? 1 : -1, ref: 'eo:' + e.n, why: [`a rendelet a szabályozást ${num(Math.abs(e.to - e.from) * 100)} ponttal mozdította el (100-as skála)`, `kiadása óta hatályban, ${yearOf(e.d)}`] }));
}
/** A bíróság döntése egy megtámadott rendeletről. `struck`: a kérelemnek helyt adott, a rendelet hatályát veszti (a szövetségi állás a rendelet lépésével visszatér); különben a rendelet marad. Ismeretlen vagy már eldöntött ügyre nincs hatása. */
export function orderRuled(w: World, ref: string, struck: boolean, why: string[]): boolean {
  const us = usOf(w), x = ext(us), e = x.eo.find((q) => 'eo:' + q.n === ref); if (!e || e.c !== 1) return false; delete e.c;
  if (!struck) { e.ok = 1; count(w, 'eo.upheld'); return true; }
  x.eo = x.eo.filter((q) => q !== e); count(w, 'eo.struck'); if (e.d >= x.adm.d && e.p === presParty(us)) x.ov = [...(x.ov ?? []), w.day].slice(-6);
  applyPolicy(w, e.dom, r4(clamp01(us.fed.pol[e.dom] - (e.to - e.from))), 'court', [...why, `a(z) ${yearOf(e.d)}. évi rendelet hatályát vesztette`].slice(0, CAPS.why)); return true;
}

/**
 * A játékos elnökként: napirendi cél kitűzése egy területen (rendelet vagy törvényjavaslat kezdeményezése). `true`, ha az ügy a Kongresszus elé került, vagy (elzárt törvényhozási útnál) rendelet született;
 * a cél a kormányzat végéig megmarad, a hivatal a havi lépésben tovább közelít hozzá. Csak akkor hat, ha az elnök a játékos (kitalált) szereplője.
 */
export function setAgenda(w: World, dom: number, to: number): boolean {
  const us = usOf(w), f = us.fed; if (us.on !== 1 || !DOM_HU[dom] || !(to >= 0 && to <= 1) || !isFict(f.pres.h) || person(us, f.pres.h)?.me !== 1) return false;
  const x = ext(us), cur = f.pol[dom], aim = r4(to), had = x.ag; x.ag = { dom, to: aim, d: w.day }; if (Math.abs(aim - cur) < 0.01) return false;
  const pa = presParty(us), dist = `a kitűzött cél távolsága ${num(Math.abs(aim - cur) * 100)} pont a 100-as skálán`, b = blockage(w, dom);
  const m = pa ? propose(w, { k: 'law', ch: 'H', t: `elnöki napirend: ${DOM_HU[dom]}`, by: pa, dom, to: r4(clamp(aim, cur - LAW_STEP, cur + LAW_STEP)), wt: 0.6, why: [dist, `a törvényhozási út akadályozottsága ${pct(b, 0)}`] }) : null;
  // egy területen a cél ismételt kitűzése nem ad ki 90 napon belül újabb rendeletet
  const again = had && had.dom === dom && w.day - had.d < 90, eo = b >= 1 && !again && issue(w, dom, aim, [dist, 'a Kongresszus legalább egyik házában nincs meg az elnök pártjának többsége (akadályozottság 100%)']);
  return !!m || eo;
}
/** Egy törvényjavaslat legnagyobb elmozdítása a játékos napirendjén (modellfeltevés: egyetlen törvény ritkán mozdít a skála hetedénél többet). */
const LAW_STEP = 0.15;

// ================================================================ ellenőrzés
checker('executive:term', (w, us, bad) => {
  const t = us.fed.term; if (!t.no) return; if (!(t.from <= w.day && w.day < t.until)) bad(`a futó elnöki ciklus nem fedi a mai napot (${t.from}–${t.until}, ma ${w.day})`);
  if (nextDue(us, 'inaug') !== t.until) bad('a következő beiktatás nincs a naptárban a ciklus végén');
});
checker('executive:succession', (w, us, bad) => {
  if (us.on !== 1 || !us.fed.term.no) return; const x = us.x?.executive; if (!x) { bad('hiányzik a modul saját állapota'); return; }
  if (!us.fed.pres.h && x.vac === undefined) bad('az elnöki tisztség betöltetlen, és az utódlás nem futott le');
  if (us.fed.pres.h && x.vac !== undefined) bad('betöltött elnöki tisztség mellett megüresedés van nyilvántartva');
  if (us.fed.pres.h && us.fed.pres.h === us.fed.vp.h) bad('ugyanaz a személy az elnök és az alelnök');
});
checker('executive:cabinet', (w, us, bad) => {
  const seen = new Set<string>(); for (const c of us.fed.cab) {
    if (seen.has(c.k)) bad('ismétlődő kormányposzt: ' + c.k); seen.add(c.k);
    if ((c.stt === 'vac') !== (c.h === '')) bad(`${c.k}: a betöltöttség jele és a betöltő eltér (${c.stt})`);
    if (isReal(c.h) && c.since > us.d0) bad(`${c.k}: valós személy a kezdőnap után került a posztra`);
    if (isReal(c.h) && us.x?.executive && c.since < us.fed.term.from && us.fed.term.from > us.d0) bad(`${c.k}: valós kormánytag a kinevező elnök ciklusa után is hivatalban van`);
  }
  for (const m of us.fed.msr) if (m.nom && isReal(m.nom.p)) bad('valós személy jelöltként: ' + m.id);
});
checker('executive:orders', (_w, us, bad) => {
  const L = orders(us); if (L.length > EO_CAP) bad(`${L.length} nyilvántartott rendelet`); let n = 0;
  for (const e of L) { if (e.n <= n) bad('a rendeletek sorszáma nem növekvő'); n = e.n; if (Math.abs(e.to - e.from) > EO_STEP + 1e-6) bad(`a(z) ${e.n}. rendelet lépése túl nagy`); if (!DOM_HU[e.dom]) bad('ismeretlen terület: ' + e.dom); }
});
