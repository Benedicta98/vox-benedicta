/**
 * Homokozó az amerikai modellben: szabályok átírása bármely szinten, kitalált személy ültetése egy helyre, pártok és áramlatok súlyának, irányának és szervezettségének állítása, az országos hangulat, a tagállami pártállás,
 * az elnöki megítélés és a gazdaság pillanatnyi állapotának eltolása, események kiváltása (pl. megüresedés, népszámlálás, alkotmányos válság), új párt, tagállam felvételének kezdeményezése. Minden beavatkozás `user` forrású
 * naplóbejegyzést kap, és a világot homokozóban módosítottnak jelöli (`us.sb`).
 * Tiltott (hibaüzenettel elutasítva): valós személy más tisztségbe ültetése, pártjának módosítása, bármely valós személyt célzó parancs; fiktív botrány vagy elmozdítás valós személy ellen. A név szerint nem dokumentált betöltő
 * (UNKNOWN) helye ugyanilyen védett: a program nem tudhatja, hogy ki ül ott.
 *
 * A beavatkozás a kiinduló állapotot változtatja meg, a következményét nem írja elő: a megüresedett helyet a szabályok szerinti utódlás, kinevezés vagy időközi választás tölti be, a tagállam felvétele a rendes eljáráson megy végig, a
 * megtolt hangulat, megítélés és gazdaság a modell saját ütemében lecseng.
 *
 * Végrehajtás: minden parancs először a világ másolatán fut le (career.ts: trial), és csak akkor a valódi állapoton, ha ott sem hibát, sem sérült állapotot (`validate`) nem hagyott.
 *
 * Írt mezők: `us.sb`; minden más a megfelelő modul függvényein keresztül. Két kivétel, amelyre ma nincs tulajdonosi függvény: egy párt, illetve áramlat irányának áthelyezése (`shiftPos`; kért függvény: parties.setPosition), és a gazdaság pillanatnyi
 * mutatói (`w.countries.USA.eco`: a motor, illetve a mérőkörnyezet állapota, nem a mély modellé).
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, UNKNOWN, VACANT, type OfficeKey, type Pid, type UsCommand, type UsLevel, type UsParty, type UsState } from './types.ts';
import { clamp, clamp01, r4, r4s, rngFor, usOf, yearOf } from './util.ts';
import { NONPART } from './cols.ts';
import { USPS, levelOf, parseOffice } from './office.ts';
import { nextDue, schedule } from './calendar.ts';
import { isReal, num, pct, usLog } from './log.ts';
import { stInfo } from './data.ts';
import { fedRule, raceRules, ruleLabelOf, ruleOk, setRule, stRule, type FedKey, type StKey } from './rules.ts';
import { elect, exists, holder, packedCh, putSeat, vacate } from './seats.ts';
import { create, isFict, ownPos, person, stOfOffice } from './people.ts';
import { canFound, caucusWith, currents, dist, feedMix, found, label, live, organise, pushCurrent } from './parties.ts';
import { nudge } from './voters.ts';
import { originSign } from './race.ts';
import { partisan } from './elect-local.ts';
import { referendum } from './local.ts';
import { redraw } from './census.ts';
import { AMENDMENTS, SUBJECTS, admit, crisis, press, startAmendment } from './evolution.ts';
import { badPartyName, officeHu, shortOf, trial } from './career.ts';

/** A kiváltható események jegyzéke a felülethez (kód és felirat). A `UsCommand` mezői: `of` a tisztség, `st` a tagállam, `party` a párt, `sub` az esemény tárgya. */
export const SB_EVENTS: Record<string, string> = {
  vacancy: 'megüresedés egy kitalált személy által betöltött tisztségben (a betöltése a szabályoknak megfelelően: utódlás, kinevezés vagy időközi választás)',
  recall: 'szavazás egy kitalált polgármester visszahívásáról',
  census: 'rendkívüli népszámlálás és újraosztás',
  redraw: 'körzetek újrarajzolása egy tagállamban',
  crisis: 'alkotmányos válság',
  movement: 'reformnyomás, amelyből reformmozgalom indulhat',
  amend: 'alkotmánymódosítási javaslat a Kongresszus előtt',
  split: 'pártszakadás (áramlat kiválása)',
};
/** A válságok fajtái, amelyek a homokozóból megnyithatók (a bírósági döntés megtagadása csak kitalált elnök mellett). */
export const SB_CRISES: Record<string, string> = { ec: 'eldöntetlen elnökválasztás', debt: 'az adósságplafon elérése', succ: 'az elnöki utódlás rendezetlensége', shut: 'elhúzódó kormányzati leállás', court: 'egy bírósági döntés végrehajtásának megtagadása' };

/** Szerkezeti szabályok, amelyek nem önmagukban, hanem egy eljárás részeként változnak (helyszámok, jogállás, a tagállamok száma): ezek átírása a testületek méretével ellentmondó állapotot adna. */
const FIXED = /^(leg\.(u|l)\.(seats|dist)|leg\.uni|leg\.np|status(\..*)?|states|ec\.dc)$/;
/** Egyszerre ennyivel tolható el a hangulat (log-esély), a tagállami pártállás, az elnöki megítélés (pont); a válság súlyossága, a reformnyomás. A homokozó beállításai, nem a modell becslései (dokumentált mérce nincs). */
const LIM = { env: 1, lean: 1.5, ap: 25, crisis: 0.5, press: 0.6 } as const;
/** A Képviselőház legnagyobb létszáma, amelyre a körzetrajzoló a megengedett népességi eltérésen belül marad (census.ts mért határa: egy térképi lap legfeljebb két körzethez tartozhat). */
const HOUSE_MAX = 600;
/** A gazdasági mutatók megengedett tartománya (a motor saját korlátai közelében). */
const ECO = { growth: [-0.12, 0.12], unemp: [0.02, 0.2], infl: [-0.03, 0.2] } as const;

const alive = (us: UsState, id: PartyId): UsParty | undefined => live(us).find((p) => p.id === id);
const isNum = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && x >= lo && x <= hi;
const isVec = (a: unknown): a is number[] => Array.isArray(a) && a.length === 4 && a.every((x) => isNum(x, 0, 1));
interface Note { t: string; why?: string[]; fx?: string[]; lv?: UsLevel; u?: string; o?: OfficeKey[]; a?: Pid[]; p?: PartyId[]; /** a tulajdonos modul már `user` forrású bejegyzést készített */ done?: 1 }
/** Egy parancs eredménye: a hiba szövege, vagy a napló bejegyzése. */
type Done = string | Note;

/** A tisztség betöltője a homokozóból elérhető-e: `null`, ha igen (kitalált, lappangó vagy üres). */
function shielded(w: World, of: OfficeKey): string | null {
  const us = usOf(w); let k: string; try { k = parseOffice(of).k; } catch { return 'Ismeretlen tisztség.'; } if (!exists(us, of)) return 'Ez a tisztség nem létezik.'; const h = holder(us, of)!.h;
  if (isReal(h)) return `A tisztséget valós személy tölti be; valós személyt a homokozó nem érinthet (${k === 'P' ? 'elnök' : officeHu(of)}).`; if (h === UNKNOWN) return 'A tisztség betöltőjét az adatcsomag nem nevezi meg, ezért ugyanúgy védett, mint a valós személyek; az első szimulált választás után módosítható.';
  if (person(us, h)?.me) return 'A tisztséget a játékos tölti be; a pályáját a karrierparancsok viszik.'; return null;
}

// ---------------------------------------------------------------- szabályok
function rule(w: World, scope: number, key: string, v: number | string): Done {
  const us = usOf(w); if (!Number.isInteger(scope) || scope < -1 || scope >= us.st.length) return 'Ismeretlen hatókör.'; let L: { hu: string; v?: string }; try { L = ruleLabelOf(scope, key as StKey); } catch { return 'Ismeretlen szabály ezen a szinten.'; }
  if (FIXED.test(key)) return `Ez a szabály önmagában nem írható át, mert a testületek méretét vagy az egység jogállását adja meg: ${L.hu}.`; if (scope < 0 && key === 'pres.start') return 'A beiktatás napja nem írható át: a futó megbízatások (köztük a valós kormánytagoké) ehhez a naphoz kötöttek.'; if (scope < 0 && (key === 'house.term' || key === 'senate.term') && !isNum(v, 2, 12)) return 'A kongresszusi megbízatás legalább két évre szól: rövidebb ciklusban két egymást követő választás állomásai összeérnének.'; if (key === 'sore' && v === 0) return 'Az előválasztás vesztesének független indulása egyelőre nem engedélyezhető: a versenyek modulja ilyenkor egy párt két jelöltjét tartaná a szavazólapon.'; if (scope < 0 && key === 'house.size' && !isNum(v, 50, HOUSE_MAX)) return `A Képviselőház létszáma a modellben legfeljebb ${HOUSE_MAX} lehet: efölött a legnépesebb térképi lapok már egy körzetnél többet tennének ki.`; if (!ruleOk(scope, key, v)) return `Érvénytelen érték ehhez a szabályhoz: ${L.hu}.`;
  const was = ruleNow(w, scope, key); if (String(was) === String(v)) return 'A szabály már most is ez.'; const a = ruleLabelOf(scope, key as StKey, was), b = ruleLabelOf(scope, key as StKey, v), name = scope < 0 ? 'Szövetségi szabály' : `Tagállami szabály (${stInfo(scope).hu})`;
  setRule(w, scope, key as StKey | FedKey, v, ['a homokozó beavatkozása, 1 szabály módosult'], { src: 'user', quiet: 1 }); return { t: `${name} – ${a.hu}: ${a.v} helyett ${b.v}.`, lv: scope < 0 ? 'F' : 'S', ...(scope < 0 ? {} : { u: USPS[scope] }) };
}
const ruleNow = (w: World, scope: number, key: string): number | string => (scope < 0 ? fedRule(w, key as FedKey) : stRule(w, scope, key as StKey));

// ---------------------------------------------------------------- tisztségek
/**
 * Kitalált személy ültetése egy helyre. A tömörített helyek (törvényhozás, megyei és városi testületek, kisebb tisztségek) betöltője azonnal, a névvel követett tisztségeké a következő napi lépésben, a hivatalba lépés rendes útján vált
 * (seats.ts: elect), így a hely nem üresedik meg közben, és az utódlási szabályok nem lépnek működésbe.
 */
function place(w: World, of: OfficeKey, party: PartyId | '', pid?: Pid): Done {
  const us = usOf(w), e = shielded(w, of); if (e) return e; const r = parseOffice(of); if (r.k === 'P' || r.k === 'VP') return 'Az elnöki és az alelnöki tisztséget választás, utódlás vagy kongresszusi megerősítés tölti be; megüresedés eseménnyel váltható ki.';
  if (party !== '' && !alive(us, party)) return 'Ismeretlen vagy megszűnt párt.'; const st = stOfOffice(of), P = party ? alive(us, party)! : undefined; if (P?.only !== undefined && P.only !== st) return 'Ez a párt ebben a tagállamban nem működik.'; if (us.on !== 1 && levelOf(of) === 'F') return 'A szövetségi alkotmányos rend szünetel, a szövetségi tisztségek üresek.';
  let p = pid === undefined ? null : isFict(pid) ? person(us, pid) ?? null : null; if (pid !== undefined) {
    if (isReal(pid)) return 'Valós személy nem ültethető tisztségbe.'; if (!p || p.dead !== undefined || p.out !== undefined) return 'Nincs ilyen élő, a közéletben lévő kitalált személy.'; if (p.me) return 'A játékos pályáját a karrierparancsok viszik.'; if (p.of === of) return 'Már ő tölti be ezt a tisztséget.';
    if (st >= 0 && p.st !== st) return 'A személy másik tagállamban él.'; if (p.p !== party) return `A személy pártja más: ${p.p ? label(us, p.p).n : 'független'}.`;
    if (us.nx.some((x) => x.h === pid) || us.el.races.some((q) => q.stg !== 'done' && q.c.some((c) => c.p === pid && c.out === undefined)) || us.el.nom.some((n) => n.y >= yearOf(w.day) && (n.nom === pid || n.vp === pid || n.c.some((c) => c.p === pid && c.out === undefined)))) return 'A személy éppen jelölt, vagy hivatalba lépésre vár.';
  } else {
    const S = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state'), home = st >= 0 ? st : S[Math.floor(rngFor(us, 'homokozo', of, w.day).f() * S.length)]; let cu: string | undefined; if (P) { const L = currents(P); cu = L.reduce((a, b) => (b.w > a.w ? b : a)).id; }
    p = create(w, { st: home, party, key: `${of}@${w.day}/homokozo`, ...(cu ? { cu } : {}) }); if (!p) return 'Nem sikerült új szereplőt létrehozni.';
  }
  const at: Note = { t: '{p0} (kitalált szereplő) a homokozóból került tisztségbe: {o0}.', why: [`párt: ${party ? label(us, party).n : 'független'}`, '1 tisztség betöltője módosult'], a: [p.id], o: [of], p: party ? [party] : [], lv: levelOf(of), ...(r.st >= 0 ? { u: USPS[r.st] } : {}) };
  const ch0 = packedCh(us, of); if (ch0 !== undefined) {
    const local = levelOf(of) === 'L', np = local ? !partisan(w, of) : !raceRules(w, of).partisan, g = us.env.top.includes(party) ? party : party ? caucusWith(us, party) : caucusWith(us, '', ownPos(p)), ch = np ? (local ? (g === us.env.top[1] ? 'B' : 'A') : NONPART) : P ? P.ch : '_';
    putSeat(w, of, ch, yearOf(w.day), originSign(us, p.id, of), { h: p.id, ...(p.cu ? { cu: p.cu } : {}) }); return at;
  }
  elect(w, { d: w.day + 1, of, h: p.id, p: r.k === 'M' && !raceRules(w, of).partisan ? NONPART : party, by: 'app', src: 'sim' }); return { ...at, fx: ['a hivatalba lépés napja a következő nap (1 nap)'] };
}

// ---------------------------------------------------------------- pártok
/**
 * Egy áramlat irányának áthelyezése, illetve a párt programjáé az összes élő áramlatával együtt. A mezők tulajdonosa a parties.ts, amelynek erre nincs függvénye; a havi lépés innen folytatja (az áramlatok lassú mozgása, a program igazodása),
 * és a választói modell a párt képét csak fokozatosan követi (voters.ts). Gyorsítótár nem érvénytelenül el: az irányt minden olvasó az állapotból veszi.
 */
function shiftPos(p: UsParty, d: readonly number[], only?: string): void { for (const c of currents(p)) if (only === undefined || c.id === only) c.pos = r4s(c.pos.map((x, i) => clamp01(x + d[i]))); if (only === undefined) p.pos = r4s(p.pos.map((x, i) => clamp01(x + d[i]))); }
function partySet(w: World, id: PartyId, pos?: number[], org?: number): Done {
  const us = usOf(w), p = alive(us, id); if (!p) return 'Ismeretlen vagy megszűnt párt.'; if (pos === undefined && org === undefined) return 'Meg kell adni az új irányt vagy a szervezettséget.'; if (pos !== undefined && !isVec(pos)) return 'Az irány négy szám 0 és 1 között.'; if (org !== undefined && !isNum(org, 0, 1)) return 'A szervezettség 0 és 1 közötti szám.';
  const fx: string[] = [], was = p.pos.slice(); if (pos) { shiftPos(p, pos.map((x, i) => x - was[i])); fx.push(`a program elmozdulása ${num(dist(was, p.pos), 2)} (0–1)`); }
  if (org !== undefined) { const d = org - p.org; us.st.forEach((u, st) => { if (u.org[id]) organise(w, st, id, d); }); fx.push(`a tagállami szervezetek ereje ${num(d, 2)} ponttal változott (0–1); az országos mutató az év elején követi`); }
  return { t: `A párt módosult a homokozóban: ${p.n}.`, fx, p: [id] };
}
function currentSet(w: World, q: Extract<UsCommand, { c: 'sb-current' }>): Done {
  const us = usOf(w), p = alive(us, q.party), c = p && currents(p).find((x) => x.id === q.cu); if (!p || !c) return 'Nincs ilyen élő áramlat.'; if (q.w === undefined && q.mom === undefined && q.pos === undefined) return 'Meg kell adni a súlyt, a lendületet vagy az irányt.';
  if (q.w !== undefined && !isNum(q.w, 0.02, 0.95)) return 'Az áramlat súlya 0,02 és 0,95 közötti szám.'; if (q.mom !== undefined && !isNum(q.mom, -1, 1)) return 'A lendület −1 és 1 közötti szám.'; if (q.pos !== undefined && !isVec(q.pos)) return 'Az irány négy szám 0 és 1 között.'; const fx: string[] = [];
  if (q.w !== undefined) {
    const L = currents(p); if (L.length < 2) return 'A párt egyetlen áramlatának súlya nem állítható.'; const was = c.wb, rest = 1 - was, up = q.w > was ? 1 : -1, t = clamp01(q.w + 0.1 * up), aim = p.cur.map((x) => (x.end !== undefined ? 0 : x === c ? t : rest > 0.001 ? (x.wb * (1 - t)) / rest : (1 - t) / (L.length - 1)));
    // a `feedMix` egy hívása csak egy havi lépésnyit közelít a célhoz: a kívánt értéken kissé túli cél felé annyiszor hívjuk, amíg a súly eléri (egy lépés 0,01-nál kisebb); az áramlat nélküli szavazók aránya (`fr`) és a tagállami összetétel közben változatlan
    const f = us.x?.parties?.fr[p.id], none = us.st.map((): number[] => []); for (let i = 0; i < 600 && (q.w - c.wb) * up > 0; i++) feedMix(w, p.id, aim, none, f ? { w: f[0], pos: f.slice(1) } : undefined); fx.push(`súlya a párt előválasztási szavazói között ${pct(was)} → ${pct(c.wb)}`);
  }
  if (q.mom !== undefined) { pushCurrent(w, p.id, c.id, { mom: q.mom - c.mom }); fx.push(`lendülete ${num(c.mom, 2)} (−1…1)`); } if (q.pos) { const was = c.pos.slice(); shiftPos(p, q.pos.map((x, i) => x - was[i]), c.id); fx.push(`irányának elmozdulása ${num(dist(was, c.pos), 2)} (0–1)`); }
  return { t: `Áramlat módosult a homokozóban: ${c.n} (${p.n}).`, fx, p: [p.id] };
}
function newParty(w: World, q: Extract<UsCommand, { c: 'sb-found' }>): Done {
  const us = usOf(w), e = badPartyName(us, q.name); if (e) return e; if (!isVec(q.pos) || (q.sty !== undefined && !isVec(q.sty))) return 'Az irány és a stílus négy-négy szám 0 és 1 között.'; if (q.only !== undefined && !us.st[q.only]) return 'Ismeretlen tagállam.'; if (!canFound(us)) return `Az élő pártok száma elérte a korlátot (${CAPS.parties}).`;
  const n = q.name.trim(), sty = q.sty ?? live(us)[0].sty; found(w, { n, s: shortOf(n), pos: q.pos, sty: sty.slice(), ...(q.only !== undefined ? { only: q.only } : {}), why: ['a homokozó beavatkozása, 1 új párt'], src: 'user' }); return { t: '', done: 1 };
}

// ---------------------------------------------------------------- események
function event(w: World, q: Extract<UsCommand, { c: 'sb-event' }>): Done {
  const us = usOf(w), why = ['a homokozó beavatkozása, 1 kiváltott esemény'], F = (): boolean => us.on === 1; if (!Object.hasOwn(SB_EVENTS, q.k)) return 'Ismeretlen esemény.';
  switch (q.k) {
    case 'vacancy': {
      if (q.of === undefined) return 'Meg kell adni a tisztséget.'; const e = shielded(w, q.of); if (e) return e; if (holder(us, q.of)!.h === VACANT) return 'A tisztség már betöltetlen.'; const u = parseOffice(q.of).st; vacate(w, q.of, 'resign', { why, quiet: 1 });
      return { t: 'A homokozóban megüresedett a tisztség: {o0}.', o: [q.of], lv: levelOf(q.of), ...(u >= 0 ? { u: USPS[u] } : {}), fx: [holder(us, q.of)!.h === VACANT ? 'a betöltéséről törvényes választás vagy kinevezés dönt (1 hely)' : 'a szabályokban kijelölt utód ma hivatalba lépett (1 hely)'] };
    }
    case 'recall': {
      if (q.of === undefined || !q.of.startsWith('M:')) return 'Meg kell adni egy polgármesteri tisztséget.'; const e = shielded(w, q.of); if (e) return e; const i = parseOffice(q.of).i; if (!us.loc.city[i] || !referendum(w, 'pl:' + i, 'recall', 'Szavazás a polgármester visszahívásáról', w.day + 90, why)) return 'A szavazás nem írható ki: a tagállam nem ismeri a visszahívást, vagy már van megválasztott utód, illetve folyamatban lévő szavazás.';
      return { t: 'Visszahívási szavazást írtak ki a homokozóból: {o0}.', o: [q.of], lv: 'L', u: 'pl:' + i, fx: ['a szavazás napja 90 nap múlva lesz'] };
    }
    case 'census': { const y = yearOf(w.day); if (!F()) return 'A szövetségi alkotmányos rend szünetel.'; if (us.geo.cen >= y || nextDue(us, 'census') || nextDue(us, 'apport')) return 'Népszámlálás vagy mandátumelosztás már folyamatban van, vagy az idén már volt.'; schedule(w, w.day + 1, 'census', String(y)); return { t: `Rendkívüli népszámlálást rendeltek el a homokozóból (${y}).`, fx: [`a következő rendes népszámlálás ${y + 10}-ben lesz`] }; }
    case 'redraw': { if (q.st === undefined || !us.st[q.st]) return 'Meg kell adni a tagállamot.'; const k = q.sub === undefined ? 'cd' : q.sub; if (k !== 'cd' && k !== 'su' && k !== 'sl') return 'Ismeretlen körzetfajta (cd, su, sl).'; if (!redraw(w, q.st, k, why)) return 'Az újrarajzolás nem lehetséges: a tagállam szabályai tiltják a népszámlálások között, bizottság rajzol, egyetlen körzet van, vagy már folyamatban van egy eljárás.'; return { t: `Körzethatárok újrarajzolása indult a homokozóból: ${stInfo(q.st).hu}.`, lv: 'S', u: USPS[q.st] }; }
    case 'crisis': { const k = (q.sub ?? 'ec') as 'ec'; if (!Object.hasOwn(SB_CRISES, k)) return 'Ismeretlen válságfajta.'; if (!F()) return 'A szövetségi alkotmányos rend szünetel.'; if (us.evo.cr) return 'Már folyamatban van egy alkotmányos válság.'; crisis(w, k, LIM.crisis, why); if (!us.evo.cr) return 'Ez a válság normaszegő lépést feltételezne egy valós személy által betöltött hivataltól, ezért nem váltható ki.'; return { t: `Alkotmányos válság a homokozóból: ${SB_CRISES[k]}.`, fx: ['a válság addig tart, amíg az oka fennáll; a normák mutatója csökkent (1 lépés)'] }; }
    case 'movement': { const k = q.sub ?? 'ec'; if (!Object.hasOwn(SUBJECTS, k)) return 'Ismeretlen reformtárgy.'; press(w, k, LIM.press, why[0]); return { t: `Reformnyomás a homokozóból: ${SUBJECTS[k]}.`, fx: [`a felgyűlt reformnyomás ${pct(us.evo.q[k], 0)}`] }; }
    case 'amend': { const k = q.sub ?? ''; if (!Object.hasOwn(AMENDMENTS, k)) return 'Ismeretlen alkotmánymódosítás.'; if (!F()) return 'A szövetségi alkotmányos rend szünetel.'; const by = us.fed.ctl.h[0] ?? us.env.top[0]; if (!startAmendment(w, k, 'congress', by, why)) return 'A javaslat most nem terjeszthető elő: hatályos vagy folyamatban lévő azonos tárgyú módosítás van, vagy a napirend megtelt.'; return { t: `Alkotmánymódosítási javaslat a homokozóból: ${AMENDMENTS[k].hu}.`, p: [by] }; }
    default: {
      const p = q.party === undefined ? undefined : alive(us, q.party); if (!p) return 'Meg kell adni egy élő pártot.'; const L = currents(p), c = q.sub === undefined ? L.reduce((a, b) => (dist(b.pos, p.pos) > dist(a.pos, p.pos) ? b : a)) : L.find((x) => x.id === q.sub); if (!c) return 'Nincs ilyen élő áramlat a pártban.'; if (L.length < 2) return 'A párt egyetlen áramlata nem válhat ki.'; if (!canFound(us)) return `Az élő pártok száma elérte a korlátot (${CAPS.parties}).`;
      const base = c.n.replace(/ szárny$/, ''), n = base[0].toUpperCase() + base.slice(1) + ' Párt'; found(w, { n, s: shortOf(n), pos: c.pos, sty: c.sty, from: p.id, cu: c.id, ...(p.only !== undefined ? { only: p.only } : {}), why: [...why, `az áramlat befolyása a pártban ${pct(c.w)}`], src: 'user' }); return { t: '', done: 1 };
    }
  }
}

// ---------------------------------------------------------------- hangulat, gazdaság, felvétel
function mood(w: World, id: PartyId, x: number, st?: number): Done {
  const us = usOf(w), p = alive(us, id), lim = st === undefined ? LIM.env : LIM.lean; if (!p) return 'Ismeretlen vagy megszűnt párt.'; if (!isNum(x, -lim, lim) || x === 0) return `Az eltolás −${num(lim)} és ${num(lim)} közötti, nullától különböző szám.`;
  if (st === undefined) { nudge(w, { p: { [id]: x } }); return { t: `Az országos hangulat eltolása a homokozóból: ${p.n}, ${num(x, 2)} (log-esély).`, fx: ['a hatás 180 napos felezési idővel lecseng'], p: [id] }; }
  if (!(Number.isInteger(st) && st >= 0 && st < 51)) return 'A pártállás csak tagállamban és a fővárosban tolható el.'; if (!us.env.top.includes(id)) return 'A tagállami pártállás a két országos tömb vezető pártja között értelmezett.'; nudge(w, { p: { [id]: x }, st }); return { t: `Tagállami pártállás eltolása a homokozóból: ${stInfo(st).hu}, ${p.n}, ${num(x, 2)} (log-esély).`, fx: ['a hatás a tagállam saját irányzatával együtt, lassan halványul'], lv: 'S', u: USPS[st], p: [id] };
}
function economy(w: World, q: Extract<UsCommand, { c: 'sb-eco' }>): Done {
  const e = w.countries.USA?.eco; if (!e) return 'Ebben a világban nincs amerikai gazdasági állapot.'; const fx: string[] = [], HU = { growth: 'növekedés', unemp: 'munkanélküliség', infl: 'infláció' } as const;
  for (const k of ['growth', 'unemp', 'infl'] as const) { const v = q[k]; if (v === undefined) continue; if (!isNum(v, ECO[k][0], ECO[k][1])) return `${HU[k]}: ${pct(ECO[k][0], 0)} és ${pct(ECO[k][1], 0)} közötti arány adható meg.`; fx.push(`${HU[k]}: ${pct(e[k])} → ${pct(v)}`); }
  if (!fx.length) return 'Meg kell adni legalább egy gazdasági mutatót.'; for (const k of ['growth', 'unemp', 'infl'] as const) if (q[k] !== undefined) e[k] = r4(clamp(q[k]!, ECO[k][0], ECO[k][1])); return { t: 'A gazdaság pillanatnyi állapota módosult a homokozóból.', fx };
}
function apply(w: World, c: UsCommand): Done {
  const us = usOf(w);
  switch (c.c) {
    case 'sb-rule': return rule(w, c.scope, c.key, c.v);
    case 'sb-seat': return place(w, c.of, c.party, c.pid);
    case 'sb-party': return partySet(w, c.party, c.pos, c.org);
    case 'sb-current': return currentSet(w, c);
    case 'sb-env': return mood(w, c.party, c.shift);
    case 'sb-lean': return mood(w, c.party, c.shift, c.st);
    case 'sb-ap': { if (!isNum(c.shift, -LIM.ap, LIM.ap) || c.shift === 0) return `Az eltolás −${LIM.ap} és ${LIM.ap} pont közötti, nullától különböző szám.`; const was = us.env.ap; nudge(w, { ap: c.shift }); return { t: 'Az elnöki hivatal megítélése eltolódott a homokozóból.', fx: [`a hivatal megítélése ${num(was)} → ${num(us.env.ap)} (0–100); a hatás lecseng`] }; }
    case 'sb-eco': return economy(w, c);
    case 'sb-event': return event(w, c);
    case 'sb-found': return newParty(w, c);
    case 'sb-admit': { if (!Number.isInteger(c.st) || !us.st[c.st]) return 'Ismeretlen egység.'; if (us.on !== 1) return 'A szövetségi alkotmányos rend szünetel.'; if (us.st[c.st].k === 'state') return 'Ez az egység már tagállam.'; return admit(w, c.st, ['a homokozó beavatkozása, 1 felvételi eljárás']) ? { t: `Tagállami felvételi eljárás indult a homokozóból: ${stInfo(c.st).hu}.`, u: USPS[c.st], fx: ['a helyi népszavazás után a Kongresszus dönt (2 lépés)'] } : 'A felvételi eljárás már folyamatban van, vagy hatályos alkotmánymódosítás rendezi a kérdést.'; }
    default: return 'Ismeretlen homokozóparancs.';
  }
}
/** Végrehajtás a megadott világon: a hiba szövege vagy `null`; siker esetén a világ megjelölése és a `user` forrású bejegyzés. */
function exec(w: World, c: UsCommand): string | null {
  const r = apply(w, c); if (typeof r === 'string') return r; const us = usOf(w); us.sb = 1;
  if (!r.done) usLog(w, { k: 'sandbox', lv: r.lv ?? 'F', ...(r.u ? { u: r.u } : {}), t: r.t, why: r.why ?? ['a homokozó beavatkozása, 1 parancs'], ...(r.fx ? { fx: r.fx } : {}), ...(r.o ? { o: r.o } : {}), ...(r.a ? { a: r.a } : {}), ...(r.p ? { p: r.p } : {}), src: 'user' }); return null;
}
/** A homokozóparancsok végrehajtása (`sb-` kezdetűek). Visszatérés: `null` siker esetén, különben a hiba magyar szövege. */
export function sandboxExec(w: World, c: UsCommand): string | null { if (!w.us) return 'Ebben a világban nincs részletes amerikai modell.'; return trial(w, (v) => exec(v, c)) ?? exec(w, c); }
