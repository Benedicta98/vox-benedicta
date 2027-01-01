/**
 * Alkotmányos réteg: az államforma (köztársaság, monarchia, teokratikus állam) és a kormányforma (parlamentáris, elnöki, félelnöki) változása
 * a szimuláció saját folyamataiból. Nincs forgatókönyv, naptári időzítés vagy célszám: minden lépés esélye és sebessége az állapot függvénye,
 * és minden esemény megnevezi az okait (számokkal) és a következményeit. Minden itt keletkező esemény szimuláció; az új tisztségviselők kitalált szereplők.
 *
 * Folyamatok:
 *  1. A korona elfogadottsága (0…1) minden monarchiában: a stabilitásból, a korrupcióból, a közhangulatból, a kormányoldal irányultságából, a trónváltásokból
 *     és a közvélemény lassú ingadozásából. Alkotmányos monarchiában a tartósan alacsony elfogadottság és a köztársaságpárti kormányoldal együtt népszavazáshoz
 *     (kétharmados köztársaságpárti parlamentben parlamenti döntéshez) vezet; a kimenetel nyitott.
 *  2. Monarchia visszaállítása ott, ahol a játszma során szűnt meg, és az utána jövő köztársaság kudarcot vallott; monarchia kikiáltása megszilárdult,
 *     személyhez kötött önkényuralomban (kiterjesztési pont az uralmi kör rétegének: lásd personalism()).
 *  3. Teokratikus fordulat népmozgalom vagy hatalomátvétel után, ha a legerősebb mozgósító erő erősen hagyományelvű vallási párt; a teokratikus rend
 *     megszüntetése belső reformmal.
 *  4. Áttérés elnöki rendszerre: nagy, tartós többségű, a korlátokat kevéssé elfogadó, népszerű kormányoldal kezdeményezi; elbukhat.
 *  5. Áttérés parlamentáris rendszerre az egy kézben összpontosuló hatalmi rendszer vége utáni években, illetve tartós társbérlet után (csak ahol az államfő pártja ismert).
 * Az eljárások megindulása: a feltételek fennállása nyomást gyűjt, a kérdés a szükséges mérték harmadánál érik meg, utána havonta a pillanatnyi nyomással arányos
 * eséllyel indul el (ripe()); a kiírás és a döntés között hónapok telnek el, közben az eljárás lekerülhet a napirendről (resolve()).
 * A játszott országban a réteg csak figyel (a korona elfogadottságát vezeti, a más úton történt változást rögzíti, a trónváltás hatását átvezeti): eljárást ott nem indít.
 * Az országmodulok szabályait (inst.rules) a váltás helyben igazítja: lásd headByParliament(), toPresidential(), toMonarchy().
 */
import { isResidual } from '../world/residual.ts';
import { isNation, usOn } from '../usa/util.ts';
import type { ConEvent, ConKind, ConProcess, Constitution, Country, LightParty, Pol, Polity, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { actor, rngOf, seatsOf } from '../game/context.ts';
import { clamp } from '../core/dmath.ts';
import { iso, parseDay, ymd } from '../core/calendar.ts';
import { ROW } from '../world/data.ts';
import { NM, atWar } from '../diplomacy/state.ts';
import { cap, inCountry, pct } from '../i18n/hungarian.ts';
import { WORLD } from '../people/db.ts';
import { addMonths, headTermAt, snapDay } from '../institutions/rules.ts';
import { listed } from '../institutions/derive.ts';
import { record } from '../world/archive.ts';
import { D, FORMS, I, SYSTEMS, scores } from './dims.ts';
import { streamOf } from './host.ts';
import { type Gov, addInd, crisisOf, cutInd, freshName, govOf, isElected, liftInd, logEv, noContest, tilt } from './regime.ts';
import { EXPIRED, LEFT, directHead, eligible, headOf, hogOf, renominate, tell, lifeExit, syncElite } from './elite.ts';

const yr = (days: number): number => days / 365.25, p100 = (x: number): string => `${Math.round(x * 100)}/100`, r2 = (x: number): number => Math.round(x * 100) / 100;
const pts = (d: number): string => `${d >= 0 ? '+' : '−'}${Math.abs(Math.round(d * 100))}`;
const when = (day: number): string => { const t = ymd(day); return `${t.y}. ${t.m}. hó`; };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
/** a korona elfogadottságának állandó része és a közös (más országban székelő) korona hátránya */
const BASE = 0.46, SHARED = 0.13;
/** Folyamatonként ennyi „nyomáshónap” a várható idő az eljárás megindulásáig, ha a feltételek tartósan és teljes erővel fennállnak (lásd ripe()). */
const NEED: Record<string, number> = { rep: 60, pres: 36, parl: 24, rest: 30, dyn: 60, sec: 48 };
/** A korona tartós eltolásainak neve (Constitution.co sorrendje) és az állapotból számolt rész összetevői (Constitution.b0 sorrendje). */
export const CROWN_CO = ['a kezdő becslés bizonytalansága', 'a kormányoldal irányultsága', 'a közvélemény lassú ingadozása', 'trónváltás', 'népszavazás megerősítő hatása', 'változás a közös korona székhelyén'];
export const CROWN_B = ['stabilitás a megszokotthoz képest', 'korrupció', 'közhangulat (elégedettség)', 'nemzetközi feszültség', 'a demokrácia megszilárdultsága', 'az uralkodás hossza (személyes kötődés)'];
export const CON_KIND: Record<string, string> = { republic: 'köztársaság kikiáltása', restoration: 'a monarchia visszaállítása', dynasty: 'monarchia kikiáltása', theocracy: 'teokratikus fordulat', secular: 'a teokratikus rend megszüntetése', presidential: 'áttérés elnöki rendszerre', parliamentary: 'áttérés parlamentáris rendszerre', throne: 'trónváltás', ext: 'más úton történt változás' };

/** szuverén ország-e, amelyre a réteg vonatkozik (a Vatikán államformája nem változik) */
const inScope = (c: Country): boolean => !!c.pol && !!ROW.get(c.id)?.sov && c.id !== 'VAT';
/** az uralkodó maga kormányoz (nem választott törvényhozás vagy abszolút uralkodói rendszer): ott a trónváltás a vezetőváltás */
const ruler = (c: Country): boolean => c.inst.system === 'absolute' || !isElected(c);
const isShut = (C: Constitution, k: string, day: number): boolean => (C.shut?.[k] ?? -1) > day;
const shut = (C: Constitution, k: string, day: number, years: number): void => { (C.shut ??= {})[k] = day + Math.round(365.25 * years); };
/** nyomás gyűjtése: a feltételek fennállásakor nő, különben apad; nulla alá nem megy, a felső korlát fölé sem */
function press(C: Constitution, k: string, d: number, max = NEED[k] ?? 1e9): number { const q = (C.q ??= {}), v = clamp((q[k] ?? 0) + d, 0, max); if (v > 0) q[k] = v; else delete q[k]; return v; }
/** Megindul-e az eljárás ebben a hónapban. A kérdés előbb megérik (az összegyűlt nyomás eléri a szükséges mérték harmadát: a napirendre kerüléshez tartós nyomás kell),
 *  utána havonta a nyomás pillanatnyi erejével (`p`) arányos eséllyel indul el: az elhatározás időpontja nem következik egyértelműen az állapotból.
 *  Tartós, teljes erejű nyomás (p = 1) mellett a várható idő NEED hónap; gyengébb nyomásnál arányosan hosszabb. */
function ripe(C: Constitution, k: string, p: number, r: Rng): boolean { const need = NEED[k]; return p > 0 && (C.q?.[k] ?? 0) >= need / 3 && r.f() < p / ((2 * need) / 3); }
/** Ugyanez a nagyon ritka, szélsőséges lépésekre: a teljes érés (NEED hónapnyi nyomás) után havonta `p · rate` eséllyel. */
function rare(C: Constitution, k: string, p: number, rate: number, r: Rng): boolean { return p > 0 && (C.q?.[k] ?? 0) >= NEED[k] && r.f() < p * rate; }
const newEv = (P: Polity, C: Constitution, k: string): boolean => (P.last?.[k] ?? -1e9) > C.at;
const supGov = (c: Country): number => c.parties.reduce((a, p) => a + (p.inGov ? p.support : 0), 0);
/** a kormányoldal támogatottsága az egyenlőtlen versenyfeltételekkel torzítva (a népszavazás is ilyen feltételek között zajlik) */
const tilted = (c: Country): number => { const s = clamp(supGov(c), 0.02, 0.98), t = tilt(c); return (s * t) / (s * t + 1 - s); };

/** Az ország alkotmányos állapota; hiányzó mező (régi mentés) esetén most jön létre. */
export function conOf(w: World, c: Country): Constitution {
  const P = c.pol!; if (P.con) return P.con;
  const C: Constitution = (P.con = { at: w.day, sf: [P.form, c.inst.system], s0: c.inst.system, h: [] });
  if (P.form === 'monarchy') seedCrown(w, c, C, rngOf(w, streamOf(c, 'constitution')));
  return C;
}

// ---- 1. a korona elfogadottsága ----
/** Közös korona: ugyanaz a dokumentált személy több monarchia államfője. A székhely a közülük legnépesebb ország (modellszabály); a forrás „Commonwealth realm” megjelölése tartalék jel. */
/** a dokumentált, a kezdőnapon hivatalban lévő államfő azonosítója (a játszott országban az uralkodó a játék saját, kitalált szereplője: ott ez mutatja meg, melyik koronáról van szó) */
const docQ = (w: World, x: Country): string | undefined => (isNation(w, x.id) ? (WORLD.offices[x.id] ?? []).find((o) => o[0] === 'hos' && o[3] == null)?.[1] ?? undefined : undefined);
function seatOf(w: World, c: Country): string | undefined {
  const mon = Object.values(w.countries).filter((x) => x.pol?.form === 'monarchy'), qs = (x: Country): (string | undefined)[] => [x.headQ, x.leaderQ, docQ(w, x)];
  for (const q of qs(c)) { if (!q) continue; const grp = mon.filter((x) => qs(x).includes(q)); if (grp.length > 1) return grp.sort((a, b) => b.demo.pop - a.demo.pop)[0].id; }
  if (c.id !== 'GBR' && /commonwealth realm/i.test(ROW.get(c.id)?.gov ?? '') && w.countries.GBR?.pol?.form === 'monarchy') return 'GBR';
  return undefined;
}
/** az állapot nyers értékei: [stabilitás, korrupció, elégedettség, feszültség, demokráciaindex (csak ahol a kormány a választott parlamentnek felel), az uralkodás hosszából eredő kötődés 0…1] */
function raw(w: World, c: Country, C: Constitution): number[] {
  const P = c.pol!, tens = clamp(w.global.tension - 0.3, 0, 0.5) + (atWar(w, c.id) ? 0.3 : 0);
  return [c.stability, P.i[I.corr], c.satisfaction, tens, isElected(c) && !P.unel ? scores(P.i).dem : 0.6, clamp(yr(w.day - (C.rs ?? w.day)) / 25, 0, 1)];
}
/** az összetevők súlya; a szint (C.lv) a kezdőnapi állapotból jön, utána a változás számít */
const WB = [0.3, -0.22, 0.002, 0.06, 0.08, 0.05];
/** Az állapotból számolt rész a viszonyítási alaphoz (C.b0) képest. A stabilitás alapja lassan (15 év alatt) követi a ténylegeset: a megszokottnál rosszabb helyzet árt a koronának, a tartós állapot megszokottá válik. */
function parts(w: World, c: Country, C: Constitution): number[] { const x = raw(w, c, C), b = C.b0!; return WB.map((k, j) => k * (x[j] - b[j])); }
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const crownNow = (w: World, c: Country, C: Constitution): number => clamp((C.lv ?? BASE) + sum(parts(w, c, C)) + sum(C.co!), 0.05, 0.95);
/** az uralkodás kezdete: a dokumentált hivatalba lépés, ha a kezdőnapi uralkodó van trónon; különben modellfeltevés */
function reignStart(w: World, c: Country, C: Constitution): number {
  const src = C.seat ? w.countries[C.seat] ?? c : c;
  for (const [x, q] of [[src, src.headQ], [src, src.leaderQ], [src, docQ(w, src)], [c, c.headQ], [c, c.leaderQ]] as [Country, string | undefined][]) { if (!q) continue;
    const row = (WORLD.offices[x.id] ?? []).filter((o) => o[0] === 'hos' && o[1] === q).sort((a, b) => (a[2] < b[2] ? 1 : -1))[0]; if (row) return Math.min(w.day, parseDay(row[2])); }
  return ruler(c) ? Math.min(w.day, c.govSince) : w.day - 3650;
}
/** A korona kezdő elfogadottsága: modellbecslés az ország állapotából (felmérési adat nincs a játék adatai között), a becslés bizonytalanságával. */
function seedCrown(w: World, c: Country, C: Constitution, r: Rng, bonus = 0): void {
  const seat = seatOf(w, c); if (seat) C.seat = seat; else delete C.seat;
  C.rs = reignStart(w, c, C); const x = (C.b0 = raw(w, c, C)); C.co0 = clamp(r.n(0, 0.05), -0.12, 0.12) + bonus; C.co = [C.co0, 0, 0, 0, 0, 0];
  // a szint: modellbecslés a kezdőnapi stabilitásból, korrupcióból, közhangulatból és a demokrácia megszilárdultságából; a más országban székelő korona hátránnyal indul
  C.lv = BASE - (seat && seat !== c.id ? SHARED : 0) + 0.32 * x[0] - 0.22 * x[1] + 0.002 * (x[2] - 47) + 0.08 * (x[4] - 0.6);
  C.cl = C.cl0 = crownNow(w, c, C);
}
function dropCrown(C: Constitution): void { delete C.cl; delete C.cl0; delete C.lv; delete C.b0; delete C.co; delete C.co0; delete C.seat; delete C.rs; delete C.g; }
/** Egy párt köztársasági irányultsága 0…1 a profiljából: a progresszív értékrend a köztársaság, a hagyományelvű a korona felé húz; a nemzeti szuverenitás hangsúlya
 *  a más országban székelő koronával szemben köztársaságpárti, a saját koronánál királypárti; a rendszerrel szemben álló, radikális párt inkább köztársaságpárti. */
export function repLean(v: number[], shared: boolean): number { return clamp(0.5 + 0.6 * (0.5 - v[D.soc]) + (shared ? 0.5 * (v[D.nat] - 0.4) : -0.4 * (v[D.nat] - 0.5) + 0.4 * (v[D.rad] - 0.35)), 0.02, 0.98); }
/** [a kormányoldal mandátumokkal súlyozott köztársasági irányultsága, a köztársaságpárti pártok mandátumaránya a parlamentben] */
function leanOf(w: World, c: Country, shared: boolean): [number, number] {
  const n = w.nation, ps = isNation(w, c.id) ? n.parties.filter((p) => p.active).map((p) => ({ s: seatsOf(n, p.id), g: !!n.government?.parties.includes(p.id), x: p.ideo })) : c.parties.map((p) => ({ s: p.seats, g: p.inGov, x: p.ideo }));
  let sg = 0, G = 0, tot = 0, will = 0;
  for (const p of ps) { tot += p.s; if (!p.x) continue; const L = repLean(p.x.v, shared); if (p.g) { const k = Math.max(1, p.s); sg += k; G += k * L; } if (L >= 0.5) will += p.s; }
  return [sg ? G / sg : 0.5, tot ? will / tot : 0];
}
/** A korona elfogadottságának havi lépése és a trónváltás. */
function crown(w: World, c: Country, C: Constitution, r: Rng, g: Gov): void {
  const P = c.pol!; if (C.cl === undefined || !C.co) seedCrown(w, c, C, r);
  const co = C.co!, L = leanOf(w, c, !!C.seat && C.seat !== c.id); C.g = [r2(L[0]), r2(L[1])];
  // a tartós eltolások: a kormányoldal a közbeszédet lassan a saját irányába viszi (korlátos hatás); a közvélemény lassú, saját ingadozása; a korábbi események hatása halványul
  co[1] = 0.998 * co[1] - (g.party ? 0.0004 * (L[0] - 0.5) : 0); co[2] = 0.997 * co[2] + r.n(0, 0.005); co[3] *= 0.997; co[4] *= 0.995; co[5] *= 0.998;
  C.b0![0] += (c.stability - C.b0![0]) / 180;
  if (ruler(c) && !isNation(w, c.id)) { if (newEv(P, C, 'succ')) { const e = [...P.log].reverse().find((x) => x.d === P.last!.succ && (x.k === 'succ' || x.k === 'thaw' || x.k === 'purge')); C.rs = w.day; co[3] += clamp(r.n(0, 0.03), -0.06, 0.06); push(C, { d: w.day, k: 'throne', r: 'throne', t: e?.t ?? `Trónváltás ${inCountry(NM(c.id))}`, why: e?.why ?? ['utódlás az uralkodói kormányzásban'], fx: e?.fx ?? ['új uralkodó'] }); } }
  // alkotmányos monarchiában a trónváltás esélye az uralkodó életkorából és az uralkodás hosszából jön (elite.ts: lifeExit; az okát a modell nem állítja); ismeretlen születési évnél csak az uralkodás hosszából.
  // Közös koronánál a székhelyen dől el, és minden érintett országra érvényes.
  else if (!isNation(w, c.id) && (!C.seat || C.seat === c.id)) { const T = yr(w.day - (C.rs ?? w.day)), a = headHolder(c), age = a?.born ? ymd(w.day).y - a.born : 0, h = age ? lifeExit(age, T) / 12 : 0.0008 + 0.0045 * clamp((T - 20) / 35, 0, 1); if (r.f() < h) throne(w, c, C, r, T, h, undefined, age > 0); }
  // (uralkodói kormányzásban is: a hatalmi kör modellje a játszott országban nem fut, ezért utódlást sem jegyez fel)
  // a játszott országban a trónöröklést a saját intézményi kódja végzi (kitalált örökös): a réteg észleli, és a hatását itt, valamint a közös korona többi országában is érvényesíti
  else if (isNation(w, c.id) && (!C.seat || C.seat === c.id) && w.nation.president && w.nation.president.since > C.at && w.nation.president.since > (C.rs ?? -1e9)) { const a = actor(w.nation, w.nation.president.actor); if (a) throne(w, c, C, r, yr(w.day - (C.rs ?? w.day)), 0, a.name); }
  C.cl = crownNow(w, c, C);
}
function throne(w: World, c: Country, C: Constitution, r: Rng, T: number, h: number, given?: string, aged = false): void {
  const oldQ = c.headQ ?? (c.head ? undefined : c.leaderQ), oldName = c.head ?? c.leader, name = given ?? freshName(r, c), d = clamp(r.n(0, 0.035), -0.08, 0.08), bond = 0.05 * clamp(T / 25, 0, 1);
  const realms = C.seat === c.id ? Object.values(w.countries).filter((x) => x.id !== c.id && x.pol?.form === 'monarchy' && x.pol.con?.seat === c.id) : [];
  // az utód egy nemzedékkel fiatalabb az elődjénél (22–38 évvel, de nagykorú: modellfeltevés, ugyanaz, mint a játszott országban); a játszott székhely uralkodójánál az ő születési éve
  const prev = isNation(w, c.id) ? undefined : headHolder(c), y = ymd(w.day).y, born = given ? (actor(w.nation, w.nation.president.actor)?.born ?? 0) : prev?.born ? clamp(prev.born + r.int(22, 38), y - 75, y - 18) : 0;
  for (const x of [c, ...realms]) { const X = x.pol!.con!, dd = d - (x === c ? 0 : 0.02); if (!X.co) continue; const was = X.cl ?? 0.5; X.co[3] += dd; X.rs = w.day; X.cl = crownNow(w, x, X);
    if (!isNation(w, x.id)) { // a játszott ország uralkodója saját (kitalált) szereplő: ott csak az elfogadottság változik
      if ((oldQ && x.leaderQ === oldQ) || (!oldQ && !x.leaderQ && !x.head && x.leader === oldName)) { x.leader = name; delete x.leaderQ; delete x.leaderActing; delete x.leaderDoubt; }
      else { x.head = name; delete x.headQ; delete x.headActing; delete x.headDoubt; }
      // a szereplők között azonnal az új uralkodó áll (a réteg havi egyeztetése egy hónapot késne); ugyanaz a személy a közös korona minden országában ugyanazzal a születési évvel
      syncElite(w, x); const a = headHolder(x); if (a && !a.q && a.name === name && born) a.born = born; }
    const ev: Omit<ConEvent, 'd'> = { k: 'throne', r: 'throne', t: `Trónváltás ${inCountry(NM(x.id))}: új uralkodó lépett trónra`,
      why: [oldQ && !given ? `az előző uralkodó ${LEFT}; utódlás a trónöröklés rendje szerint (szimulált esemény)` : given ? `${Math.round(T)} éve tartó uralkodás után utódlás a trónöröklés rendje szerint (az okát a modell nem állítja)` : `${Math.round(T)} éve tartó uralkodás után utódlás (a modell ${aged ? 'az uralkodó életkorából és az uralkodás hosszából' : 'az uralkodás hosszából'} számol esélyt, most havi ${pct(h, 2)}; az okát nem állítja)`, ...(x === c ? [] : [`a közös korona székhelyén (${NM(c.id)}) történt trónváltás itt is érvényes`])],
      fx: [`az új uralkodó (kitalált szereplő): ${name}`, `a korona elfogadottsága a modellben ${pts(X.cl - was)} ponttal változott, most ${p100(X.cl)} (ebből a hosszú uralkodással járó személyes kötődés elvesztése ${pts(-bond)} pont; ez az új uralkodó alatt újra felépülhet)`] };
    if (isNation(w, x.id)) push(X, { d: w.day, ...ev }); else note(w, x, X, ev, 'throne', x === c ? 0.6 : 0.3, 0); } // a játszott országban a hírt a saját intézményi kódja adja
}

// ---- közös segédek: napló, eljárás indítása, lezárása ----
function push(C: Constitution, e: ConEvent): void { C.h.push(e); if (C.h.length > 80) C.h.splice(0, C.h.length - 80); }
function note(w: World, c: Country, C: Constitution, e: Omit<ConEvent, 'd'>, k: string, weight: number, tone: number): void { logEv(w, c, { k, t: e.t, why: e.why, fx: e.fx }, weight, tone); push(C, { d: w.day, ...e }); }
function begin(w: World, c: Country, C: Constitution, r: Rng, g: Gov, k: ConKind, route: ConProcess['route'], months: [number, number], t: string, why: string[], fx: string[]): void {
  const due = w.day + Math.round(30.44 * r.int(months[0], months[1])); C.pr = { k, from: w.day, due, route, by: g.names, gn: c.govNo, why };
  note(w, c, C, { k, r: 'start', route, t, why, fx: [...fx, `a döntés várható ideje: ${when(due)}`] }, 'conref', 0.6, 0);
}
interface Res { ok: boolean; yes?: number; why: string[] }
/** az eljárás lekerül a napirendről (kormányváltás, hatalomátvétel): rövidebb időre zárja le a kérdést, mint a vereség */
function drop(w: World, c: Country, C: Constitution, pr: ConProcess, q: string, why: string): void {
  shut(C, q, w.day, 3); note(w, c, C, { k: pr.k, r: 'drop', route: pr.route, t: `Lekerült a napirendről: ${CON_KIND[pr.k]} (${NM(c.id)})`, why: [why, ...pr.why.slice(0, 1)], fx: ['az eljárás döntés nélkül lezárul', 'a kérdés legalább három évig nem kerül újra napirendre'] }, 'confail', 0.45, -0.1);
}

// ---- az államfő választása a rétegben létrejött tisztségnél ----
/** parlamentnek felelős kormány: a kormányfő címe, a beiktatás és a bizalmatlanság szabálya */
const govSpec = (c: Country): void => { c.inst.pmTitle = 'miniszterelnök'; c.inst.investiture = 'all'; c.inst.noConfidence = 'simple'; };
/** parlament által választott köztársasági elnök: a tisztség, és országmodulnál a helyben igazított szabály */
const headSpec = (c: Country): void => { c.inst.head = { title: 'köztársasági elnök', by: 'parliament', termMonths: 60, veto: 'suspensive', maxTerms: HEAD_MAX }; };
const headRules = (c: Country): void => { const R = c.inst.rules; if (R) c.inst.rules = { ...clone(R), head: { by: 'assembly', body: 'a parlament', lead: 30, runoff: 0, weekday: R.cal.weekday, maxTerms: 2, neutral: true }, gov: { ...clone(R.gov), appoint: 'a köztársasági elnök', cohab: false } }; };
/** Megváltozott-e az államfő választásának módja, illetve a kormány felelőssége a [államforma, kormányforma] előző állapotához képest (népmozgalom, illetve megnyitás után). */
const formShift = (c: Country, [f0, s0]: [string, string]): 'form' | 'gov' | null => (c.pol!.form !== 'republic' ? null : f0 !== 'republic' ? 'form' : c.inst.system === 'parliamentary' && s0 !== 'parliamentary' ? 'gov' : null);
/**
 * Az intézményi mezők igazítása, miután más folyamat (népmozgalom, megnyitás, alkotmányreform) megváltoztatta az államformát vagy a kormányformát: a játszott országban a lezárás hívja (`form` tett, politics/turning.ts).
 * Ugyanazok a sorok, amelyeket a többi országban az `observe` használ; a személyeket (ideiglenes államfő) ott a réteg, itt a teljes modell adja. A kormány felelősségének mezőit itt akkor is beállítja, ha az államformával együtt
 * változott, vagy alkotmányos monarchia jött létre: a többi országban ezeket a mezőket semmi nem olvassa, a teljes modell kormányalakítása igen. `was`: az előző [államforma, kormányforma].
 */
export function alignForm(c: Country, was: [string, string]): void {
  const k = formShift(c, was), s = c.inst.system; if (s !== was[1] && (s === 'parliamentary' || s === 'monarchy')) govSpec(c); if (k) { headSpec(c); headRules(c); }
}
/** Parlament által választott köztársasági elnök. Országmodulnál a szabály helyben igazodik (választógyűlés: a meglévő államfőválasztási kód viszi tovább);
 *  modul nélkül a réteg maga választat (headElection). `until`: ha meg van adva, a hivatalban lévő államfő (ha van) addig marad, csak a választás módja változik;
 *  különben a parlament azonnal új (kitalált) államfőt választ. */
function headByParliament(w: World, c: Country, C: Constitution, r: Rng, until?: number, how = 'az új alkotmány szerinti első államfő: a parlament választotta'): void {
  const top = [...c.parties].filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0]; headSpec(c);
  if (until !== undefined) { if (c.headUntil == null || c.headUntil < w.day) c.headUntil = until; }
  else { c.head = freshName(r, c); delete c.headQ; delete c.headActing; delete c.headDoubt; if (top) c.headParty = top.id; else delete c.headParty; c.headTerms = 1; c.headUntil = addMonths(w.day, 60);
    record(w, c.id, { day: w.day, kind: 'head', sim: true, leader: c.head, note: how }); }
  headRules(c);
}
/**
 * Az államfő egymást követő megbízatásainak megengedett száma (0: nincs korlát). Sorrend: az ország saját, a szimulációban megváltozott szabálya (`inst.head.maxTerms`); az országonkénti lista (institutions/derive.ts: listed –
 * másodlagos forrás, a szócikk változatával hivatkozva); ahol a lista nem közöl használható adatot, a játék általános szabálya: kettő (modellfeltevés, ugyanaz, mint a rétegben létrejött tisztségnél).
 */
const HEAD_MAX = 2;
export const headMax = (c: Country): number => c.inst.head.maxTerms ?? listed(c.id)?.max ?? HEAD_MAX;
/** kaphat-e újabb megbízatást az, aki `terms` megbízatást már megkezdett */
const mayStay = (c: Country, terms: number): boolean => { const m = headMax(c); return m === 0 || terms < m; };
/** az államfőt a parlament vagy a nép választja-e (örökletes, kinevezett tisztségnél és vallási vezetésű államban nincs államfőválasztás) */
const electsHead = (c: Country): boolean => !c.inst.rules && (c.inst.head.by === 'parliament' || c.inst.head.by === 'people') && c.pol?.form === 'republic';
/** az államfői tisztség betöltője: külön személy, vagy – ahol nincs külön államfő – a kormány élén álló */
const headHolder = (c: Country): Pol | undefined => { const E = c.elite, id = c.head && c.head !== c.leader ? E?.hos : E?.hog; return id ? E!.p[id] : undefined; };
/**
 * A hivatalban lévő államfők megkezdett megbízatása a modul nélküli országokban, egyszer: az új játék kezdőnapján, illetve régi mentés első lépésében. A dokumentált államfő megbízatása a hivatalba lépésének évfordulóin
 * újul meg (rules.ts: headTermAt, ugyanaz a számítás, mint az országmoduloknál): a vége és a megkezdett ciklusok száma a keltezett tisztségtáblából számított BECSLÉS (a valódi választási naptár ettől eltérhet, és a korlátot
 * újraindító alkotmánymódosításokat a számítás nem ismeri). Az ügyvezető államfő megbízatása a hivatalba lépésétől három hónapra szól; ha ez a kezdőnapig letelt (a forrás szerint mégis hivatalban van), a kezdőnaptól számított három hónapra. Versengő rendszerben nem újul meg (headElection). Régi mentésben a szimulációban hivatalba lépett (kitalált) államfő a hivatalba lépésétől számol; a kezdőnap óta eltelt, a korábbi motorban meg nem tartott választások ciklusként számítanak.
 */
export function seedHeadTerms(w: World): void {
  if (w.hdt) return; w.hdt = 1;
  for (const c of Object.values(w.countries)) {
    if (isNation(w, c.id) || c.headUntil != null || !electsHead(c)) continue;
    const a = headHolder(c), own = !!c.head && c.head !== c.leader, term = c.inst.head.termMonths || 60; if (!a) continue; let h: { until: number; terms: number } | null = null;
    if (a.q) { h = headTermAt(c.id, c.inst, iso(w.start), w.start, parseDay, a.q); if (!h) continue; // a kormány élén álló személy nem államfő, vagy nincs keltezett hivatalba lépés
      const row = (WORLD.offices[c.id] ?? []).find((o) => o[0] === 'hos' && o[1] === a.q && o[3] == null && o[2] <= iso(w.start) && o[4]?.act); if (row) { h = { until: addMonths(parseDay(row[2]), 3), terms: 1 }; if (h.until <= w.start) h.until = w.start + 90; } }
    else if (a.since > w.start && (own || c.inst.system === 'presidential')) h = { until: addMonths(a.since, term), terms: 1 };
    if (!h) continue; while (h.until <= w.day) { h.until = addMonths(h.until, term); h.terms++; }
    c.headUntil = h.until; c.headTerms = h.terms;
  }
}
/**
 * Modul nélküli országban: az államfői megbízatás végén a parlament, illetve (közvetlenül választott államfőnél) a nép új államfőt választ, vagy a megbízatások korlátján belül újabb megbízatást ad a hivatalban lévőnek.
 * Az új államfő mindig kitalált szereplő; a távozó valós személy megbízatása lejárt, más ok nem szerepel. A határidő (headUntil) a dokumentált kezdetből (seedHeadTerms) vagy a tisztség létrejöttéből ered.
 *  – Parlament: a kormányoldal vezető pártjának jelöltje. Félelnöki rendszerben közvetlen választás (elite.ts: directHead).
 *  – Elnöki rendszerben a végrehajtó hatalomról továbbra is az országos választás dönt (world/diplomacy.ts: elect): a megbízatás végén ugyanannak a kormányoldalnak az új jelöltje lép hivatalba; ha az elnök a kormányfő is, vele a kormányfő is változik.
 *  – Zárt rendszerben, ahol van választott ház, a szavazásnak nincs tétje: a megbízatás folytatódik, a megbízatások száma itt nem korlát, és a hivatalban lévő sorsáról a hatalmi kör modellje dönt (court.ts). A naptár tehát
 *    zárt rendszerben nem vált vezetőt: az a rendszer állapotából következik. Ahol nincs választott ház (vagy katonai vezetés kormányoz), a választás elmarad, a megbízatás meghosszabbodik.
 *  – A dokumentált ügyvezető államfő megbízatása versengő rendszerben nem újul meg: a végén a tisztséget rendesen betöltik. Zárt rendszerben róla is a hatalmi kör dönt.
 * A megbízatások megengedett száma: headMax (országonkénti lista, ennek híján a játék általános szabálya). A megkezdett megbízatások száma a keltezett tisztségtáblából számított becslés (rules.ts: headTermAt).
 */
export function headElection(w: World, c: Country): void {
  if (c.headUntil == null || w.day < c.headUntil || !electsHead(c)) return;
  const P = c.pol!, H = c.inst.head; if (P.junta || !isElected(c)) { c.headUntil = w.day + 365; return; }
  const r = rngOf(w, 'headterm'); // saját véletlenfolyam: az államfőválasztások nem tolják el az alkotmányos eljárások húzásait
  const own = !!c.head && c.head !== c.leader, people = H.by === 'people', closed = noContest(c), fixed = closed || c.inst.system === 'presidential', name = own ? c.head : c.leader, place = inCountry(NM(c.id));
  let top: LightParty | undefined = [...c.parties].filter((p) => p.inGov && eligible(p)).sort((x, y) => y.seats - x.seats || (x.id < y.id ? -1 : 1))[0], how = people ? 'közvetlen választás' : 'a parlament választotta', shares: [string, number][] | undefined;
  // elnöki rendszerben arról, hogy a kormányoldal marad-e, az országos választás már döntött: itt csak az a kérdés, hogy ugyanazt az elnököt jelöli-e újra (ugyanaz a szabály, mint az elektori rendszerben)
  const again = c.inst.system === 'presidential' && top ? renominate(c, top) : clamp(0.4 + (c.satisfaction - 50) / 70, 0.12, 0.75), can = mayStay(c, c.headTerms ?? 1), until = c.headUntil, real = !!(own ? c.headQ : c.leaderQ), acting = real && !!(own ? c.headActing : c.leaderActing); /* a dokumentált ügyvezető; a szimulációban hivatalba lépett ideiglenes vezető sorsa a hatalmi kör modelljéé */
  const stay = !!name && (closed || (!acting && can && r.bool(again)));
  if (stay) { c.headTerms = (c.headTerms ?? 1) + 1; how = closed ? 'a választásnak nem volt tétje (zárt rendszer): a megbízatás folytatódik' : people ? 'a választók újabb megbízatást adtak' : 'a parlament újraválasztotta'; }
  else {
    if (people && !fixed) { const v = directHead(c, r); top = v.win; shares = v.shares; how = `közvetlen választás: ${v.note}`; } else if (people) how = 'elnökválasztás: a kormányoldal új jelöltje lépett hivatalba';
    const why = [how, ...(real || !top ? [] : [`az új ${H.title} jelölő pártja: ${top.short}`])];
    if (own || !c.elite?.hog) { c.head = headOf(w, c, top?.id ?? '', !people, why, EXPIRED); delete c.headQ; delete c.headActing; delete c.headDoubt; }
    else { c.leader = hogOf(w, c, top?.id, why, true, EXPIRED); if (c.head) { c.head = c.leader; delete c.headQ; delete c.headActing; delete c.headDoubt; } }
    c.headTerms = 1; if (top) c.headParty = top.id; else delete c.headParty;
  }
  c.headUntil = addMonths(until, H.termMonths || 60); while (c.headUntil <= w.day) c.headUntil = addMonths(c.headUntil, H.termMonths || 60);
  // a valós személyt követő államfő jegyzőkönyvi sora pártsemleges
  record(w, c.id, { day: w.day, kind: 'head', sim: true, shares, leader: own ? c.head : c.leader, note: `${how}${!stay && !real && top ? `; ${top.short} jelöltje` : ''}` });
  tell(w, c, 0.36, stay ? (closed ? `Folytatódik az államfő megbízatása ${place}` : `Újabb megbízatást kapott az államfő ${place}`) : `Új államfő ${place}: ${own ? c.head : c.leader} (kitalált szereplő)`, stay ? [how] : [...(real ? [`az előző államfő ${EXPIRED}`] : ['az államfői megbízatás lejárt']), how]);
}

// ---- az átalakulások végrehajtása (a következmények egy helyen) ----
function toRepublic(w: World, c: Country, C: Constitution, r: Rng): string[] {
  const P = c.pol!, was = P.form, fx: string[] = [];
  P.f0 ??= was; P.fd = w.day; P.form = 'republic'; delete P.unel; delete P.rf;
  if (was === 'monarchy') { const sharedCrown = !!C.seat && C.seat !== c.id; C.old = { cl: r2(C.cl ?? 0.4), d: w.day, ...(C.seat ? { sh: 1 as const } : {}) };
    // a közös korona székhelyén megszűnő monarchia a többi országban is megrendíti a koronát; azok a saját útjukat járják tovább
    if (C.seat === c.id) { let n = 0; for (const x of Object.values(w.countries)) { const X = x.pol?.con; if (x.id !== c.id && X?.seat === c.id && X.co) { X.co[5] -= 0.12; delete X.seat; n++; } } if (n) fx.push(`a közös korona további ${n} országában megrendül a korona elfogadottsága`); }
    fx.push(sharedCrown ? 'az országban megszűnik a közös korona; az államfő ezentúl a parlament által választott köztársasági elnök' : 'az uralkodói tisztség megszűnik; az államfő ezentúl a parlament által választott köztársasági elnök'); dropCrown(C); }
  else fx.push('megszűnik a vallási vezetés főhatalma; az államfő ezentúl a parlament által választott köztársasági elnök');
  if (c.inst.system === 'monarchy' || c.inst.system === 'absolute' || c.inst.system === 'theocratic') c.inst.system = 'parliamentary';
  // ahol az adatok szerint az uralkodó szerepelt a kormány élén, ott a kormányfő ezentúl külön (kitalált) szereplő
  if (!c.head && c.leaderQ && (WORLD.offices[c.id] ?? []).some((o) => o[0] === 'hos' && o[1] === c.leaderQ)) { c.leader = freshName(r, c); delete c.leaderQ; delete c.leaderActing; delete c.leaderDoubt; }
  headByParliament(w, c, C, r); fx.push(`az első köztársasági elnök (kitalált szereplő): ${c.head}`, `a kormányforma: ${SYSTEMS[c.inst.system] ?? c.inst.system}`);
  return fx;
}
function toMonarchy(w: World, c: Country, C: Constitution, r: Rng, absolute: boolean, bonus: number): string[] {
  const P = c.pol!, R = c.inst.rules, fx: string[] = [];
  P.f0 ??= P.form; P.fd = w.day; P.form = 'monarchy'; c.inst.head = { title: 'uralkodó', by: 'hereditary', termMonths: 1200, veto: 'none' };
  delete c.headUntil; delete c.headParty; delete c.headTerms; delete c.headQ; delete c.headActing; delete c.headDoubt;
  if (absolute) { c.inst.system = 'absolute'; P.unel = 1; delete c.head; fx.push('az ország vezetője uralkodóként, örökletes jogcímen kormányoz', 'a végrehajtó hatalom ezentúl nem választáson dől el'); }
  else { c.inst.system = 'monarchy'; c.inst.pmTitle = 'miniszterelnök'; c.inst.investiture = 'all'; c.inst.noConfidence = 'simple'; c.head = freshName(r, c); fx.push(`az új uralkodó (kitalált szereplő): ${c.head}`, 'az uralkodó szerepe jelképes: a kormány a választott parlamentnek felel'); }
  if (R) c.inst.rules = { ...clone(R), head: { by: 'hereditary', lead: 0, runoff: 0, weekday: R.cal.weekday, maxTerms: 0, neutral: true }, gov: { ...clone(R.gov), appoint: 'az uralkodó', cohab: false } };
  delete C.old; seedCrown(w, c, C, r, bonus); C.rs = w.day; fx.push(`a korona elfogadottsága a modellben induláskor ${p100(C.cl!)}`);
  return fx;
}
function toPresidential(w: World, c: Country, C: Constitution, r: Rng): string[] {
  const P = c.pol!, R = c.inst.rules;
  c.inst.system = 'presidential'; c.inst.head = { title: 'elnök', by: 'people', termMonths: c.inst.lower.termMonths || 60, veto: 'strong', maxTerms: HEAD_MAX }; c.inst.pmTitle = 'elnök'; c.inst.investiture = 'none'; c.inst.noConfidence = 'none';
  delete c.head; delete c.headQ; delete c.headActing; delete c.headDoubt; delete c.headUntil; delete c.headParty; delete c.headTerms;
  // országmodul: nincs külön államfőválasztás és előrehozott választás; a végrehajtó hatalmat a választáson győztes párt jelöltje egyedül gyakorolja
  if (R) { const head = { ...clone(R.head), by: 'direct' as const, dissolves: false }; delete head.rep; c.inst.rules = { ...clone(R), cal: { ...clone(R.cal), early: 'none' }, head, gov: { ...clone(R.gov), appoint: 'a megválasztott elnök maga vezeti a kormányt', cohab: false, minority: true } }; }
  cutInd(P, 'presid', I.parl, 0.85); cutInd(P, 'presid', I.checks, 0.9);
  c.nextElection = c.inst.rules ? snapDay(c.inst.rules, w.day, 120) : Math.min(c.nextElection, w.day + r.int(100, 180));
  return ['az államfői és a kormányfői tisztség egyesül: a végrehajtó hatalmat közvetlenül választott elnök vezeti', 'a kormány nem függ a parlament bizalmától; koalíciós kormányzás és előrehozott választás nincs', 'gyengül a parlament ellenőrző szerepe és a fékek rendszere', `az első elnök- és parlamenti választás: ${when(c.nextElection)}`];
}
function toParliamentary(w: World, c: Country, C: Constitution, r: Rng): string[] {
  const P = c.pol!, keep = c.inst.system === 'semipresidential' && !!c.head; // félelnöki rendszerben a hivatalban lévő államfő kitöltheti a megbízatását
  c.inst.system = 'parliamentary'; c.inst.pmTitle = 'miniszterelnök'; c.inst.investiture = 'all'; c.inst.noConfidence = 'simple';
  headByParliament(w, c, C, r, keep ? addMonths(w.day, r.int(12, 48)) : undefined); addInd(P, 'parlt', I.parl, 0.05); addInd(P, 'parlt', I.checks, 0.03);
  return ['a kormány ezentúl a parlamentnek felel: bizalmatlansági indítvánnyal megbuktatható, többség híján koalíció alakul', keep ? 'az államfőt a megbízatása lejárta után a parlament választja; a szerepe jelképessé válik' : `a jelképes szerepű köztársasági elnököt a parlament választja; az első (kitalált szereplő): ${c.head}`, 'erősödik a parlament ellenőrző szerepe'];
}
function toTheocracy(w: World, c: Country, C: Constitution, r: Rng, lead: LightParty): string[] {
  const P = c.pol!, R = c.inst.rules;
  P.f0 ??= P.form; P.fd = w.day; if (P.form === 'monarchy') { C.old = { cl: r2(C.cl ?? 0.4), d: w.day, ...(C.seat ? { sh: 1 as const } : {}) }; dropCrown(C); }
  P.form = 'theocracy'; c.inst.system = 'theocratic'; P.unel = 1; delete P.tr; delete P.junta;
  c.inst.head = { title: 'legfőbb vallási vezető', by: 'appointed', termMonths: 1200, veto: 'strong' }; c.head = freshName(r, c); delete c.headQ; delete c.headActing; delete c.headDoubt; delete c.headUntil; delete c.headParty; delete c.headTerms;
  if (R) c.inst.rules = { ...clone(R), head: { by: 'hereditary', lead: 0, runoff: 0, weekday: R.cal.weekday, maxTerms: 0, neutral: false }, gov: { ...clone(R.gov), appoint: 'a vallási vezetés', cohab: false } };
  for (const p of c.parties) p.inGov = p === lead; c.leader = freshName(r, c); delete c.leaderQ; delete c.leaderActing; delete c.leaderDoubt; c.govNo++; c.govSince = w.day;
  for (const [k, f] of [[I.rights, 0.55], [I.press, 0.6], [I.opp, 0.5], [I.civil, 0.7], [I.elect, 0.5], [I.checks, 0.5], [I.courts, 0.6], [I.parl, 0.7]] as [number, number][]) cutInd(P, 'theocr', k, f);
  if (lead.ideo) lead.ideo.v[D.dem] = clamp(lead.ideo.v[D.dem] - 0.1, 0.02, 0.98);
  P.mob *= 0.5;
  return ['az államforma teokratikus állam: a főhatalom a vallási vezetésé, a végrehajtó hatalom nem választáson dől el', `a legfőbb vallási vezető és a kormányfő (kitalált szereplők): ${c.head}, ${c.leader}`, 'szűkülő szabadságjogok, sajtó és ellenzéki működés; a választásokon csak jóváhagyott jelöltek indulhatnak'];
}

// ---- 1/b. köztársasági népszavazás alkotmányos monarchiában ----
function republicQ(w: World, c: Country, C: Constitution, r: Rng, g: Gov): void {
  const P = c.pol!; if (P.form !== 'monarchy' || c.inst.system !== 'monarchy' || !isElected(c) || P.unel || P.junta || P.tr || P.regime > 1 || !g.party || C.cl === undefined || isShut(C, 'rep', w.day)) { press(C, 'rep', -0.5); return; }
  // a kérdés akkor kerül napirendre, ha a korona elfogadottsága tartósan a fele körül vagy alatta van, és a kormányoldal (parlamenti többséggel) köztársaságpárti.
  // A kormány a saját meggyőződéséből is kiírhatja a szavazást, amikor a közvélemény még megosztott: ezért a kimenetel nyitott, és a kudarc sem ritka.
  const L = C.g ?? [0.5, 0], cl = C.cl, p = clamp((0.56 - cl) / 0.12, 0, 1) * clamp((L[0] - 0.5) / 0.2, 0, 1) * (L[1] >= 0.5 ? 1 : 0.3) * (c.stability >= 0.45 ? 1 : 0.3), pp = p > 0 ? p : 0; press(C, 'rep', p > 0 ? p : -0.5);
  if (!ripe(C, 'rep', pp, r)) return;
  // az államforma megváltoztatásához a legtöbb alkotmány népszavazást kíván; parlamenti út csak széles pártközi egyetértés és egyértelmű közvélemény mellett járható (modellszabály)
  const route = L[1] >= 2 / 3 && cl < 0.42 ? 'parliament' : 'referendum', nm = NM(c.id), sh = !!C.seat && C.seat !== c.id; delete C.q!.rep;
  begin(w, c, C, r, g, 'republic', route, [6, 14], route === 'referendum' ? `Népszavazást írnak ki ${inCountry(nm)}: monarchia vagy köztársaság` : `Alkotmánymódosítás ${inCountry(nm)}: a parlament a köztársaság kikiáltásáról dönt`,
    [`a korona elfogadottsága a modellben ${p100(cl)} (kezdetben ${p100(C.cl0 ?? cl)}); a kérdés akkor kerül napirendre, ha tartósan 56 alatt van`, `a kormányoldal (${g.names}) köztársasági irányultsága ${p100(L[0])}, a köztársaságpárti pártok mandátumaránya ${pct(L[1], 0)}`, ...(sh ? [`az uralkodó más országban székel (közös korona: ${NM(C.seat!)})`] : [])],
    [route === 'referendum' ? 'a kimenetel a korona elfogadottságán, a kormány megítélésén és a kampányon múlik' : 'a köztársaságpárti pártoknak megvan a szükséges többségük; a kimenetel a többség egységén múlik']);
}
function resRepublic(w: World, c: Country, C: Constitution, r: Rng, g: Gov, pr: ConProcess): void {
  const nm = NM(c.id), cl = C.cl ?? 0.5, L = C.g ?? [0.5, 0], sat = Math.round(c.satisfaction);
  if (c.govNo !== pr.gn && L[0] < 0.45) return drop(w, c, C, pr, 'rep', `az eljárást indító kormány megbukott; az új kormányoldal (${g.names}) köztársasági irányultsága csak ${p100(L[0])}`);
  let ok: boolean, yes: number | undefined, why: string[];
  if (pr.route === 'parliament') { const p = clamp(0.9 - 2.5 * Math.max(0, cl - 0.45), 0.2, 0.9); ok = L[1] >= 2 / 3 && r.f() < p; why = [`a köztársaságpárti pártok mandátumaránya ${pct(L[1], 0)} (szükséges: kétharmad)`, `a korona elfogadottsága a modellben ${p100(cl)}: ${ok ? 'a többség egységes maradt' : 'a többség nem maradt egységes'}`]; }
  else { yes = clamp(0.5 + 0.85 * (0.5 - cl) + 0.0035 * (c.satisfaction - 47) + 0.02 * (c.lever.mood ?? 0) - 0.04 + r.n(0, 0.04), 0.05, 0.95); ok = yes > 0.5; why = [`a korona elfogadottsága a modellben ${p100(cl)}`, `a kormány megítélése (elégedettség ${sat}/100)`, 'a változtatással szembeni óvatosság és a kampány alakulása']; }
  if (ok) { const fx = toRepublic(w, c, C, r); c.lever.mood = (c.lever.mood ?? 0) + 0.6; c.stability = clamp(c.stability - 0.01, 0.03, 0.98);
    note(w, c, C, { k: 'republic', r: 'ok', route: pr.route, yes, f: ['monarchy', 'republic'], s: ['monarchy', c.inst.system], t: `${cap(nm)} köztársaság lesz: ${yes !== undefined ? `a népszavazáson ${pct(yes)} támogatta az államforma-váltást` : 'a parlament kétharmada megszavazta az államforma-váltást'}`, why, fx: [...fx, 'a kormány megítélése javul'] }, 'conch', 0.85, 0.2); }
  else { const n = r.int(8, 15); shut(C, 'rep', w.day, n); c.lever.mood = (c.lever.mood ?? 0) - 1; if (C.co) { C.co[4] += 0.05; C.cl = crownNow(w, c, C); }
    note(w, c, C, { k: 'republic', r: 'fail', route: pr.route, yes, t: `Marad a monarchia ${inCountry(nm)}: ${yes !== undefined ? `a népszavazáson csak ${pct(yes)} támogatta a köztársaságot` : 'a javaslat nem kapta meg a szükséges többséget'}`, why, fx: [`a kérdés ${n} évre lekerül a napirendről`, 'a kezdeményező kormány tekintélye csorbul: romlik a megítélése', `a döntés megerősíti a koronát (elfogadottsága most ${p100(C.cl ?? cl)})`] }, 'confail', 0.6, -0.2); }
}

// ---- 2. monarchia visszaállítása és kikiáltása ----
function restoreQ(w: World, c: Country, C: Constitution, r: Rng, g: Gov, K: number): void {
  const P = c.pol!, O = C.old; if (P.form !== 'republic' || P.f0 !== 'monarchy' || !O || O.sh || !isElected(c) || P.tr || isShut(C, 'rest', w.day)) { press(C, 'rest', -0.25); return; }
  // a monarchia emléke negyven év alatt elhalványul; visszaállítása akkor merül fel, ha az utána jövő köztársaság kudarcot vall: mély, tartós válság és megingott stabilitás
  const mem = clamp(1 - yr(w.day - O.d) / 40, 0, 1), fail = clamp((K - 0.3) / 0.4, 0, 1) * clamp((0.6 - c.stability) / 0.3, 0, 1), p = mem * fail * (0.5 + O.cl); press(C, 'rest', p > 0.05 ? p : -0.25);
  if (!ripe(C, 'rest', p > 0.05 ? p : 0, r)) return;
  const nm = NM(c.id), why = [`a köztársaság kudarca: válságmutató ${p100(K)}, stabilitás ${p100(c.stability)}, elégedettség ${Math.round(c.satisfaction)}/100`, `a monarchia ${Math.round(yr(w.day - O.d))} éve szűnt meg (az emléke negyven év alatt halványul el); a korona elfogadottsága akkor ${p100(O.cl)} volt`]; delete C.q!.rest;
  if (P.junta || P.regime >= 3) { // nem szabad versenyben a vezetés dönt (népszavazás nélkül)
    const ok = r.f() < clamp(0.25 + 0.5 * mem * O.cl + 0.3 * (c.stability - 0.4), 0.05, 0.7); settle(w, c, C, r, { k: 'restoration', from: w.day, due: w.day, route: 'decree', by: g.names, gn: c.govNo, why }, { ok, why: [...why, ok ? 'a vezetés a rend megszilárdítását a korona visszaállításától várja' : 'a vezetésen belül nem volt egység a korona visszaállításáról'] }); return; }
  begin(w, c, C, r, g, 'restoration', 'referendum', [5, 10], `Népszavazást írnak ki ${inCountry(nm)} a monarchia visszaállításáról`, why, ['a kimenetel a monarchia emlékén és a válság mélységén múlik']);
}
/** Mennyire személyhez kötött a hatalom (0…1): a hatalmi kör (pol.rc) értéke (`per`), ha van ilyen; enélkül a parlament súlytalansága a közelítés. */
function personalism(c: Country): number {
  const per = c.pol!.rc?.per; if (per !== undefined) return clamp(per, 0, 1);
  return c.inst.system === 'oneparty' ? 0 : clamp((0.3 - c.pol!.i[I.parl]) / 0.3, 0, 1);
}
function dynastyQ(w: World, c: Country, C: Constitution, r: Rng, g: Gov): void {
  const P = c.pol!; if (P.form !== 'republic' || P.regime < 4 || P.junta || P.tr || c.leaderQ || isShut(C, 'dyn', w.day)) { press(C, 'dyn', -1); return; }
  // csak kitalált vezető kiálthat ki monarchiát (valós személyről a szimuláció ilyet nem állít); a feltétel a hosszú, személyhez kötött, szilárd uralom
  const pers = personalism(c), p = pers * clamp((c.stability - 0.55) / 0.3, 0, 1) * clamp((g.tenure - 10) / 10, 0, 1); press(C, 'dyn', p > 0.05 ? p : -1);
  // nagyon ritka lépés: öt évnyi teljes erejű feltétel után is csak havi 0,15% eséllyel (a valóságban a sok személyhez kötött önkényuralom közül fél évszázad alatt egy kiáltott ki monarchiát)
  if (!rare(C, 'dyn', p > 0.05 ? p : 0, 0.0015, r)) return; delete C.q!.dyn;
  const ok = r.f() < clamp(0.2 + 0.6 * (c.stability - 0.5) - 0.5 * P.mob + 0.01 * (c.satisfaction - 45), 0.05, 0.7);
  settle(w, c, C, r, { k: 'dynasty', from: w.day, due: w.day, route: 'decree', by: g.names, gn: c.govNo, why: [`${Math.round(g.tenure)} éve megszakítás nélküli, személyhez kötött uralom (a modell mutatója ${p100(pers)})`, `szilárd helyzet: stabilitás ${p100(c.stability)}, tiltakozó mozgósítás ${p100(P.mob)}`] }, { ok, why: [ok ? 'a vezető köre és a fegyveres erők elfogadták az örökletes jogcímet' : 'a vezető körén belül ellenállásba ütközött az örökletes jogcím'] });
}

// ---- 3. teokratikus fordulat és megszüntetése ----
const RELIG = /islam|iszlám|muslim|muszlim|brotherhood|ennahda|jamaat|jamiat|hezbollah|hizb|sharia|justice and development|vallás/i;
/** erősen hagyományelvű vallási párt: a vallásosság nem külön dimenzió, a hagyományelvű értékrend, a gyenge demokratikus elkötelezettség és a pártcsalád (név, becslés forrása) adja */
export const religious = (p: LightParty): boolean => !!p.ideo && p.ideo.v[D.soc] >= 0.78 && p.ideo.v[D.dem] <= 0.55 && (RELIG.test(p.name) || /vallási/.test(p.ideo.ref ?? '') || p.ideo.v[D.soc] >= 0.88);
function theocracyQ(w: World, c: Country, C: Constitution, r: Rng, g: Gov): void {
  const P = c.pol!, rev = newEv(P, C, 'revolt'), coup = newEv(P, C, 'coup'); if (P.form === 'theocracy' || (!rev && !coup)) return;
  // a legerősebb mozgósító erő: a megdöntött hatalom pártján (a legtöbb mandátumú párton) kívüli legtámogatottabb párt
  const old = [...c.parties].filter((p) => !isResidual(p)).sort((a, b) => b.seats - a.seats)[0], cand = c.parties.filter((p) => p.ideo && !isResidual(p) && p !== old).sort((a, b) => b.support - a.support), lead = cand[0];
  if (!lead || !religious(lead)) return;
  const v = lead.ideo!.v, p = clamp((0.15 + 0.8 * (lead.support - 0.2) + (v[D.soc] - 0.8) + 0.3 * (0.5 - v[D.dem]) - 0.3 * P.i[I.civil]) * (rev ? 1 : 0.6), 0.03, 0.7); if (p < 0.1) return;
  const ok = r.f() < p;
  settle(w, c, C, r, { k: 'theocracy', from: w.day, due: w.day, route: 'decree', by: lead.short, gn: c.govNo, why: [rev ? 'a tömegtüntetések megdöntötték a régi rendet' : 'a hatalomátvétel utáni hatalmi űr', `a legerősebb mozgósító erő erősen hagyományelvű vallási párt (${lead.short}: támogatottsága ${pct(lead.support, 0)}, értékrendje ${p100(v[D.soc])}, demokratikus elkötelezettsége ${p100(v[D.dem])})`, `szervezett civil társadalom: ${p100(P.i[I.civil])}`] }, { ok, why: [ok ? 'a vallási mozgalom megszerezte az átmenet irányítását' : 'a többi politikai erő és a civil társadalom megakadályozta, hogy a vallási mozgalom egyedül vegye át a hatalmat'] }, lead);
}
function secularQ(w: World, c: Country, C: Constitution, r: Rng, g: Gov): void {
  const P = c.pol!; if (P.form !== 'theocracy' || !isElected(c) || P.junta || P.tr || !g.party || isShut(C, 'sec', w.day)) { press(C, 'sec', -0.5); return; }
  // belső reform: a nyomást a tiltakozás, a tartós elégedetlenség és az utódlás utáni enyhülés adja, de csak annyira hat, amennyire a választott kormányoldal reformpárti
  const thaw = w.day - (P.last?.thaw ?? -99999) < 1500, p = Math.min(1.5, 2.5 * Math.max(0, P.mob - 0.1) + Math.max(0, (40 - c.satisfaction) / 30) + (thaw ? 0.5 : 0)) * clamp((g.dem - 0.2) / 0.3, 0, 1); press(C, 'sec', p > 0 ? p : -0.5);
  if (!ripe(C, 'sec', p, r)) return; delete C.q!.sec;
  begin(w, c, C, r, g, 'secular', 'parliament', [4, 9], `Alkotmányozás ${inCountry(NM(c.id))}: a vallási vezetés főhatalmának megszüntetéséről döntenek`, [P.mob > 0.25 ? `tartós tiltakozás (mozgósítás ${p100(P.mob)})` : `tartós elégedetlenség (${Math.round(c.satisfaction)}/100)`, `a választott kormányoldal (${g.names}) demokratikus elkötelezettsége ${p100(g.dem)}`, ...(thaw ? ['az utódlás utáni enyhülés megnyitotta az utat'] : [])], ['a kimenetel a vallási vezetés ellenállásán és a tiltakozás erején múlik']);
}

// ---- 4. áttérés elnöki rendszerre ----
function presidentQ(w: World, c: Country, C: Constitution, r: Rng, g: Gov): void {
  const P = c.pol!, sys = c.inst.system;
  if (P.form !== 'republic' || (sys !== 'parliamentary' && sys !== 'semipresidential') || !isElected(c) || P.junta || P.tr || !g.party || P.regime < 1 || P.regime > 3 || isShut(C, 'pres', w.day)) { press(C, 'pres', -1); return; }
  // nagy és tartós többség egyetlen meghatározó párttal, a korlátokat kevéssé elfogadó, népre hivatkozó kormányoldal, népszerű vezetéssel: ilyenkor éri meg a hatalmat egy közvetlenül
  // választott tisztségbe sűríteni. A kezdeményezés a vezetés népszerű időszakaiban érik (a kormány megítélése: elégedettség és a vezetés saját megítélése), népszerűtlen időszakban elhal.
  const tot = c.parties.reduce((a, p) => a + p.seats, 0) || 1, dom = Math.max(0, ...c.parties.filter((p) => p.inGov).map((p) => p.seats)) / tot, pop = c.satisfaction + 6 * (c.lever.mood ?? 0), sup = supGov(c);
  const p = g.tenure >= 4 && dom >= 0.5 ? clamp((0.45 - g.law) / 0.3, 0, 1) * clamp((g.share - 0.5) / 0.15, 0, 1) * clamp((g.pop - 0.1) / 0.4, 0, 1) * clamp((pop - 40) / 10, 0, 1.2) : 0; press(C, 'pres', p > 0.02 ? p : -0.1);
  if (!ripe(C, 'pres', p > 0.02 ? p : 0, r)) return; delete C.q!.pres;
  const route = g.share >= 2 / 3 ? 'parliament' : 'referendum', nm = NM(c.id);
  begin(w, c, C, r, g, 'presidential', route, [4, 9], `Elnöki rendszerre térne át a kormányoldal ${inCountry(nm)}: ${route === 'referendum' ? 'népszavazás dönt' : 'a parlament dönt'}`,
    [`a kormányoldal (${g.names}) ${c.govNo === 1 ? 'legalább ' : ''}${Math.round(g.tenure)} éve kormányoz, mandátumaránya ${pct(g.share, 0)}`, `jogállami elkötelezettsége a modellben ${p100(g.law)}, népre hivatkozó stílusa ${p100(g.pop)}`, `a vezetés népszerű időszakában: a kormányoldal támogatottsága ${pct(sup, 0)}, a kormány megítélése a modellben ${Math.round(pop)}/100 (40 fölött érik a kezdeményezés)`],
    [route === 'referendum' ? 'a kimenetel a kormányoldal támogatottságán, a versenyfeltételeken és a tiltakozás erején múlik' : 'a kormányoldalnak megvan a kétharmada; a kimenetel a többség egységén és az alkotmánybíráskodáson múlik']);
}
function resPresident(w: World, c: Country, C: Constitution, r: Rng, g: Gov, pr: ConProcess): Res | null {
  const P = c.pol!, x = P.i;
  if (c.govNo !== pr.gn || !g.party) { drop(w, c, C, pr, 'pres', 'a javaslatot beterjesztő kormány megbukott'); return null; }
  if (pr.route === 'parliament') { const block = x[I.courts] > 0.5 && r.f() < clamp(1.5 * (x[I.courts] - 0.4), 0, 0.75), votes = g.share + 0.03 - Math.abs(r.n(0, 0.03));
    return { ok: !block && votes >= 2 / 3, yes: votes, why: block ? [`a bíróságok függetlenek (${p100(x[I.courts])}): az alkotmánybíráskodás megsemmisítette a módosítást`] : [`a kormányoldal mandátumaránya ${pct(g.share, 0)}; a szavazáson ${pct(votes, 0)} támogatta a módosítást (szükséges: kétharmad)`] }; }
  const s = supGov(c), sT = tilted(c), yes = clamp(0.5 + 0.8 * (sT - 0.5) + 0.003 * (c.satisfaction - 50) + 0.02 * (c.lever.mood ?? 0) - 0.05 * P.mob - 0.03 + r.n(0, 0.04), 0.05, 0.95);
  return { ok: yes > 0.5, yes, why: [`a kormányoldal támogatottsága ${pct(s, 0)}${sT - s > 0.02 ? `, az egyenlőtlen versenyfeltételekkel ${pct(sT, 0)}` : ''}`, `elégedettség ${Math.round(c.satisfaction)}/100, tiltakozó mozgósítás ${p100(P.mob)}`, 'a hatalomkoncentrációval szembeni óvatosság és a kampány alakulása'] };
}

// ---- 5. áttérés parlamentáris rendszerre ----
/** az egy kézben összpontosuló hatalmi rendszer vége óta eltelt napok: alapító választás, ellenzéki áttörés, vagy a rezsim javuló besorolása önkényuralmi szintről */
function fallAgo(w: World, P: Polity): number {
  let d = Math.min(w.day - (P.last?.founding ?? -99999), w.day - (P.last?.breakthrough ?? -99999));
  for (const h of P.hist) if (h[1] >= 3 && h[2] < h[1]) d = Math.min(d, w.day - h[0]);
  return d;
}
function parliamentQ(w: World, c: Country, C: Constitution, r: Rng, g: Gov): void {
  const P = c.pol!, sys = c.inst.system;
  if (P.form !== 'republic' || (sys !== 'presidential' && sys !== 'semipresidential') || !isElected(c) || P.junta || P.tr || !g.party || isShut(C, 'parl', w.day)) { press(C, 'parl', -0.5); press(C, 'coh', -0.25, 1e9); return; }
  // „új többség” csak az, amelyik a korábbi rendszer vége után alakított kormányt, és nem a korábbi hatalom pártja vezeti: ha az alapító választást a régi hatalom pártja nyeri,
  // vagy ugyanaz a kormány enyhített, nincs, aki a hatalom újbóli összpontosulásától tartana
  const ago = fallAgo(w, P), commit = (g.dem + g.law) / 2, lead = c.parties.filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0];
  const fresh = !!lead && !(P.og ?? []).includes(lead.id) && c.govSince >= w.day - ago - 400, win = ago < 2192 && fresh && commit >= 0.6 && g.share >= 0.5;
  // társbérlet: csak ott mérhető, ahol az államfő pártja ismert (félelnöki rendszerű országmodulok); a nagyon tartós társbérlet (nettó tizenkét év) a kétfejű végrehajtó hatalom ellen fordítja
  // a nagy parlamenti többséget. A küszöb szándékosan magas: a szimulációban a társbérlet gyakoribb, mint a valóságban, a valóságban pedig a társbérlet ritkán vezetett rendszerváltoztatáshoz.
  const coh = sys === 'semipresidential' && !!c.inst.rules?.gov.cohab && !!c.headParty && !c.parties.find((p) => p.id === c.headParty)?.inGov, qc = press(C, 'coh', coh ? 1 : -0.25, 1e9), tired = qc >= 144 && commit >= 0.6 && g.share >= 0.6;
  const p = win ? clamp((commit - 0.55) / 0.25, 0, 1) : 0; press(C, 'parl', p > 0 ? p : -0.5);
  // a társbérlet útján a kérdés a társbérlet hosszával érik meg; utána is ritka elhatározás (havi 0,3%): a tartós társbérlet a valóságban is csak kivételesen vezetett a kormányforma megváltoztatásához
  if (!(win ? ripe(C, 'parl', p, r) : tired && r.f() < 0.003)) return; delete C.q!.parl; delete C.q!.coh;
  const route = g.share >= 2 / 3 ? 'parliament' : 'referendum', nm = NM(c.id);
  begin(w, c, C, r, g, 'parliamentary', route, [4, 9], `Alkotmányreform ${inCountry(nm)}: a parlamentnek felelős kormányról ${route === 'referendum' ? 'népszavazás dönt' : 'a parlament dönt'}`,
    [win ? `a korábbi, egy kézben összpontosuló hatalmi rendszer vége óta ${Math.round(yr(ago))} év telt el: az új többség a hatalom újbóli összpontosulását akarja megelőzni` : `tartós társbérlet: az államfő és a kormánytöbbség összesen ${Math.round(qc)} hónapja áll szemben`, `a kormányoldal (${g.names}) demokratikus és jogállami elkötelezettsége ${p100(commit)}, mandátumaránya ${pct(g.share, 0)}`],
    [route === 'referendum' ? 'a kimenetel a kormányoldal támogatottságán és a korábbi rendszer emlékén múlik' : 'a kormányoldalnak megvan a kétharmada; a kimenetel a többség egységén múlik']);
}
function resParliament(w: World, c: Country, C: Constitution, r: Rng, g: Gov, pr: ConProcess): Res | null {
  const P = c.pol!, commit = (g.dem + g.law) / 2;
  if (!g.party || (c.govNo !== pr.gn && commit < 0.55)) { drop(w, c, C, pr, 'parl', `az eljárást indító kormány megbukott; az új kormányoldal elkötelezettsége ${p100(commit)}`); return null; }
  if (pr.route === 'parliament') { const votes = g.share + 0.04 - Math.abs(r.n(0, 0.03)); return { ok: votes >= 2 / 3, yes: votes, why: [`a kormányoldal mandátumaránya ${pct(g.share, 0)}; a szavazáson ${pct(votes, 0)} támogatta a módosítást (szükséges: kétharmad)`] }; }
  const coh = pr.why[0]?.startsWith('tartós társbérlet'), mem = coh ? 0.5 : clamp(1 - yr(fallAgo(w, P)) / 8, 0, 1), sT = tilted(c), yes = clamp(0.5 + 0.6 * (sT - 0.5) + 0.05 * mem + 0.003 * (c.satisfaction - 50) - 0.02 + r.n(0, 0.045), 0.05, 0.95);
  return { ok: yes > 0.5, yes, why: [`a kormányoldal támogatottsága ${pct(supGov(c), 0)}`, coh ? 'a társbérlet alatti viták emléke' : `a korábbi, egy kézben összpontosuló hatalom emléke ${mem > 0.5 ? 'még élénk' : 'már halványul'}`, `elégedettség ${Math.round(c.satisfaction)}/100`] };
}

// ---- döntés ----
const TITLE: Record<string, [(nm: string) => string, (nm: string) => string]> = {
  restoration: [(nm) => `Visszaállítják a monarchiát ${inCountry(nm)}`, (nm) => `Marad a köztársaság ${inCountry(nm)}: elbukott a monarchia visszaállítása`],
  dynasty: [(nm) => `Monarchiát kiáltanak ki ${inCountry(nm)}`, (nm) => `Meghiúsult a monarchia kikiáltása ${inCountry(nm)}`],
  theocracy: [(nm) => `Vallási vezetés veszi át a hatalmat ${inCountry(nm)}: teokratikus államrend jön létre`, (nm) => `Nem sikerült a vallási mozgalom hatalomátvétele ${inCountry(nm)}`],
  secular: [(nm) => `${cap(nm)} köztársasággá alakul: megszűnik a vallási vezetés főhatalma`, (nm) => `Elbukott az alkotmányreform ${inCountry(nm)}: a vallási vezetés megerősítette a hatalmát`],
  presidential: [(nm) => `${cap(nm)} elnöki rendszerre tér át`, (nm) => `Elbukott az elnöki rendszer bevezetése ${inCountry(nm)}`],
  parliamentary: [(nm) => `${cap(nm)} parlamentáris rendszerre tér át`, (nm) => `Elbukott a parlamentáris rendszer bevezetése ${inCountry(nm)}`],
};
/** A döntés végrehajtása (siker) vagy az ára (kudarc); a köztársasági népszavazást a resRepublic intézi. */
function settle(w: World, c: Country, C: Constitution, r: Rng, pr: ConProcess, res: Res, lead?: LightParty): void {
  const P = c.pol!, nm = NM(c.id), f0 = P.form, s0 = c.inst.system, why = [...res.why, ...pr.why].slice(0, 5), mood = (d: number): void => { c.lever.mood = (c.lever.mood ?? 0) + d; };
  const share = res.yes !== undefined ? (pr.route === 'referendum' ? ` (a népszavazáson ${pct(res.yes)} igen)` : '') : '';
  let fx: string[] = [], tone = 0;
  if (res.ok) switch (pr.k) {
    case 'restoration': fx = toMonarchy(w, c, C, r, false, 0.04); c.stability = clamp(c.stability + 0.03, 0.03, 0.98); tone = 0.1; break;
    case 'dynasty': fx = toMonarchy(w, c, C, r, true, 0); cutInd(P, 'crown', I.parl, 0.8); cutInd(P, 'crown', I.checks, 0.8); fx.push('tovább gyengül a parlament és a fékek rendszere'); tone = -0.3; break;
    case 'theocracy': fx = toTheocracy(w, c, C, r, lead!); tone = -0.5; break;
    case 'secular': fx = toRepublic(w, c, C, r); for (const [k, to] of [[I.elect, 0.5], [I.opp, 0.5], [I.press, 0.45], [I.rights, 0.5], [I.parl, 0.45], [I.checks, 0.35], [I.civil, 0.4]] as [number, number][]) liftInd(P, 'secular', k, to);
      P.tr = { k: 'opening', until: w.day + 1100 }; P.mob *= 0.4; c.nextElection = w.day + 300 + r.int(0, 120); c.satisfaction = clamp(c.satisfaction + 5, 5, 90); fx.push('szabadabb választási verseny, sajtó és ellenzéki működés', 'alapító választás egy éven belül'); tone = 0.4; break;
    case 'presidential': fx = toPresidential(w, c, C, r); mood(0.5); tone = -0.2; break;
    case 'parliamentary': fx = toParliamentary(w, c, C, r); mood(0.3); tone = 0.3; break;
  } else switch (pr.k) {
    case 'restoration': { const n = r.int(10, 20); shut(C, 'rest', w.day, n); fx = [`a kérdés ${n} évre lekerül a napirendről`, 'a köztársaság intézményei maradnak']; break; }
    case 'dynasty': shut(C, 'dyn', w.day, 15); c.stability = clamp(c.stability - 0.06, 0.03, 0.98); P.mob = clamp(P.mob + 0.2, 0, 1); c.satisfaction = clamp(c.satisfaction - 2, 5, 90); fx = ['megrendül a vezetés helyzete (romló stabilitás)', 'erősödő tiltakozás', 'a kérdés tizenöt évre lekerül a napirendről']; tone = -0.2; break;
    case 'theocracy': P.mob = clamp(P.mob + 0.15, 0, 1); if (lead?.ideo) lead.ideo.v[D.rad] = clamp(lead.ideo.v[D.rad] + 0.05, 0.02, 0.98); fx = ['mélyülő megosztottság a vallási mozgalom és a többi politikai erő között', 'az államforma nem változik']; tone = -0.1; break;
    case 'secular': { shut(C, 'sec', w.day, 10); for (const [k, d] of [[I.rights, -0.06], [I.civil, -0.08], [I.press, -0.05], [I.opp, -0.05]] as [number, number][]) addInd(P, 'crack', k, d); P.mob *= 0.4; c.satisfaction = clamp(c.satisfaction - 3, 5, 90);
      const rp = [...c.parties].filter((p) => p.inGov && p.ideo).sort((a, b) => b.seats - a.seats)[0]; if (rp?.ideo) rp.ideo.v[D.dem] = clamp(rp.ideo.v[D.dem] - 0.08, 0.02, 0.98);
      fx = ['a vallási vezetés visszaveszi az irányítást: szűkülő szabadságjogok, visszaszoruló civil szervezetek', 'a reformpárti kormányoldal meggyengül', 'a kérdés tíz évre lekerül a napirendről']; tone = -0.5; break; }
    case 'presidential': { const n = r.int(10, 15); shut(C, 'pres', w.day, n); mood(-1.2); P.mob = clamp(P.mob + 0.15 * (0.4 + P.i[I.civil]), 0, 1); fx = ['a kormány tekintélye csorbul: romlik a megítélése', 'megerősödik az ellenzéki mozgósítás', `a kérdés ${n} évre lekerül a napirendről`]; tone = -0.2; break; }
    case 'parliamentary': shut(C, 'parl', w.day, 8); mood(-0.6); fx = ['a kormányforma nem változik', 'a kezdeményező kormány megítélése romlik', 'a kérdés nyolc évre lekerül a napirendről']; tone = -0.1; break;
  }
  const T = TITLE[pr.k]; if (!T) return;
  note(w, c, C, { k: pr.k, r: res.ok ? 'ok' : 'fail', route: pr.route, yes: res.yes, ...(res.ok ? { f: [f0, P.form] as [string, string], s: [s0, c.inst.system] as [string, string] } : {}), t: (res.ok ? T[0] : T[1])(nm) + share, why, fx }, res.ok ? 'conch' : 'confail', res.ok ? 0.85 : 0.6, tone);
}
function resolve(w: World, c: Country, C: Constitution, r: Rng, g: Gov, K: number): void {
  const pr = C.pr!, P = c.pol!; delete C.pr;
  const qk = ({ republic: 'rep', restoration: 'rest', dynasty: 'dyn', secular: 'sec', presidential: 'pres', parliamentary: 'parl', theocracy: 'theo' } as Record<string, string>)[pr.k];
  if (P.junta || P.tr?.k === 'emergency') return drop(w, c, C, pr, qk, P.junta ? 'katonai hatalomátvétel történt' : 'rendkívüli jogrendet vezettek be');
  // a kérdés időközben más úton eldőlt (például népmozgalom döntötte meg a régi rendet): az eljárás tárgytalan
  const sys = c.inst.system, stale = pr.k === 'republic' ? P.form !== 'monarchy' : pr.k === 'presidential' ? P.form !== 'republic' || (sys !== 'parliamentary' && sys !== 'semipresidential') : pr.k === 'parliamentary' ? P.form !== 'republic' || (sys !== 'presidential' && sys !== 'semipresidential') : pr.k === 'restoration' ? P.form !== 'republic' || !C.old : pr.k === 'secular' ? P.form !== 'theocracy' : false;
  if (stale) return drop(w, c, C, pr, qk, 'a kérdés időközben más úton eldőlt: az államforma vagy a kormányforma megváltozott');
  if (pr.k === 'republic') return resRepublic(w, c, C, r, g, pr);
  let res: Res | null = null;
  if (pr.k === 'presidential') res = resPresident(w, c, C, r, g, pr);
  else if (pr.k === 'parliamentary') res = resParliament(w, c, C, r, g, pr);
  else if (pr.k === 'restoration') { const O = C.old!, mem = clamp(1 - yr(w.day - O.d) / 40, 0, 1), yes = clamp(0.42 + 0.5 * (O.cl - 0.5) * mem + 0.15 * (K - 0.3) + 0.003 * (45 - c.satisfaction) + r.n(0, 0.05), 0.05, 0.95);
    res = { ok: yes > 0.5, yes, why: [`a válság mélysége (válságmutató ${p100(K)}, elégedettség ${Math.round(c.satisfaction)}/100)`, `a monarchia emléke: a korona elfogadottsága a megszűnésekor ${p100(O.cl)} volt`] }; }
  else if (pr.k === 'secular') { const p = clamp(0.3 + 0.5 * P.mob + 0.5 * (g.dem - 0.3) + 0.25 * (0.55 - c.stability) + 0.004 * (40 - c.satisfaction), 0.08, 0.8), ok = r.f() < p;
    res = { ok, why: [`tiltakozó mozgósítás ${p100(P.mob)}, stabilitás ${p100(c.stability)}, elégedettség ${Math.round(c.satisfaction)}/100`, ok ? 'a vallási vezetés nem tudta megakadályozni a módosítást' : 'a vallási vezetés testületei megakadályozták a módosítást'] }; }
  if (res) settle(w, c, C, r, pr, res);
}

/** Más kód által végrehajtott államforma- vagy kormányformaváltás (népmozgalom, alkotmányreform) rögzítése; ahol a régi államfői tisztség megszűnt, a réteg pótolja az újat. */
function observe(w: World, c: Country, C: Constitution, r: Rng): void {
  const P = c.pol!, [f0, s0] = C.sf; if (f0 === P.form && s0 === c.inst.system) return;
  const ev = [...P.log].reverse().find((e) => e.d > C.at && ['revolt', 'reform', 'opening', 'pressed', 'restore'].includes(e.k)), fx = [...(ev?.fx ?? [])], shift = isNation(w, c.id) ? null : formShift(c, C.sf);
  if (shift === 'form') { // népmozgalom döntötte meg az uralkodói vagy vallási rendet: ideiglenes (kitalált) államfő, akit az alapító választás után a parlament választ újra vagy vált le
    if (f0 === 'monarchy') { C.old = { cl: r2(C.cl ?? 0.3), d: w.day, ...(C.seat ? { sh: 1 as const } : {}) }; dropCrown(C); }
    headByParliament(w, c, C, r, undefined, 'az átmenet ideiglenes államfője'); c.headUntil = Math.max(w.day + 200, c.nextElection + 60); fx.push(`az államfő ezentúl a parlament által választott köztársasági elnök; az átmenet ideiglenes államfője (kitalált szereplő): ${c.head}`); }
  else if (f0 === 'monarchy' && P.form !== 'monarchy') dropCrown(C);
  // a megnyitás parlamentáris kormányformát hozott létre ott, ahol addig nem választott vagy elnöki végrehajtó hatalom volt: az államfőt az első szabad választás után a parlament választja
  else if (shift === 'gov') { govSpec(c);
    headByParliament(w, c, C, r, Math.max(w.day + 200, c.nextElection + 60)); fx.push('a kormány a parlamentnek felel; az államfőt az első szabad választás után a parlament választja'); }
  push(C, { d: w.day, k: 'ext', r: 'ext', t: ev?.t ?? `Alkotmányos változás ${inCountry(NM(c.id))}`, why: ev?.why.length ? ev.why : ['a változást a politikai rendszer más folyamata hajtotta végre'], fx: fx.length ? fx : [`államforma: ${FORMS[P.form]}, kormányforma: ${SYSTEMS[c.inst.system] ?? c.inst.system}`], f: [f0, P.form], s: [s0, c.inst.system] });
}

/** Havi lépés egy országra (a stepCountry hívja a fordulópontok után). A játszott országban csak figyel. */
export function stepConstitution(w: World, c: Country): void {
  if (!inScope(c)) return;
  const P = c.pol!, C = conOf(w, c), r = rngOf(w, streamOf(c, 'constitution')), g = govOf(w, c), K = crisisOf(c), focus = isNation(w, c.id) || (c.id === 'USA' && usOn(w)); // mély modell: az alkotmányos változásokat a src/usa/evolution.ts viszi, itt csak a megfigyelés fut
  observe(w, c, C, r);
  if (P.form === 'monarchy') crown(w, c, C, r, g); else if (C.cl !== undefined) dropCrown(C);
  if (!focus) {
    theocracyQ(w, c, C, r, g);
    if (C.pr) { if (w.day >= C.pr.due) resolve(w, c, C, r, govOf(w, c), K); }
    else { republicQ(w, c, C, r, g); restoreQ(w, c, C, r, g, K); dynastyQ(w, c, C, r, g); secularQ(w, c, C, r, g); presidentQ(w, c, C, r, g); if (!C.pr) parliamentQ(w, c, C, r, g); }
    headElection(w, c); // rendes esetben a hónap elején már megtörtént (regime.ts: stepPolity); itt az a tisztség kerül sorra, amelynek a határidejét ez a lépés állította be
  }
  C.at = w.day; C.sf = [P.form, c.inst.system];
}
/** Teszteléshez és eszközökhöz: egy sikeres alkotmányos változás azonnali végrehajtása (ugyanaz a kód, mint a döntés utáni siker), megadott okokkal. */
export function enact(w: World, c: Country, k: ConKind, why: string[], route: ConProcess['route'] = 'parliament'): void {
  const C = conOf(w, c), r = rngOf(w, 'constitution'), g = govOf(w, c), pr: ConProcess = { k, from: w.day, due: w.day, route, by: g.names, gn: c.govNo, why };
  if (k === 'republic') { const fx = toRepublic(w, c, C, r); note(w, c, C, { k, r: 'ok', route, f: ['monarchy', 'republic'], s: ['monarchy', c.inst.system], t: `${cap(NM(c.id))} köztársaság lesz`, why, fx }, 'conch', 0.85, 0.2); }
  else settle(w, c, C, r, pr, { ok: true, why: [] }, k === 'theocracy' ? [...c.parties].filter((p) => p.ideo).sort((a, b) => b.ideo!.v[D.soc] - a.ideo!.v[D.soc])[0] : undefined);
  C.at = w.day; C.sf = [c.pol!.form, c.inst.system];
}

// ---- nézetek a felületnek és a teszteknek (nem módosítanak állapotot) ----
export interface CrownView { /** elfogadottság most és kezdetben */ v: number; v0: number; /** más országban székel-e az uralkodó; a székhely */ shared: boolean; seat?: string; /** az uralkodás hossza években */ reign: number; /** a kormányoldal köztársasági irányultsága */ lean: number; /** a változás okai a kezdet óta */ drivers: { name: string; d: number }[] }
/** A korona elfogadottsága és mozgatói; köztársaságban vagy még fel nem töltött (régi) mentésben null. */
export function crownOf(w: World, cid: string): CrownView | null {
  const c = w.countries[cid], C = c?.pol?.con; if (!c || !C || C.cl === undefined || !C.co || !C.b0) return null;
  const b = parts(w, c, C), drivers = [...b.map((x, k) => ({ name: CROWN_B[k], d: x })), ...C.co.map((x, k) => ({ name: CROWN_CO[k], d: x - (k === 0 ? C.co0 ?? 0 : 0) }))].filter((x) => Math.abs(x.d) >= 0.005).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  return { v: C.cl, v0: C.cl0 ?? C.cl, shared: !!C.seat && C.seat !== cid, ...(C.seat ? { seat: C.seat } : {}), reign: yr(w.day - (C.rs ?? w.day)), lean: C.g?.[0] ?? 0.5, drivers };
}
/** Egy ország alkotmánytörténete: az államforma és a kormányforma a kezdetkor és most, valamint minden változás, kísérlet és trónváltás okokkal és következményekkel. */
export function constitutionOf(w: World, cid: string): { form: string; form0: string; system: string; system0: string; changed: boolean; events: ConEvent[] } | null {
  const c = w.countries[cid], P = c?.pol; if (!c || !P) return null; const C = P.con;
  return { form: P.form, form0: P.f0 ?? P.form, system: c.inst.system, system0: C?.s0 ?? c.inst.system, changed: (P.f0 !== undefined && P.f0 !== P.form) || (!!C?.s0 && C.s0 !== c.inst.system), events: C?.h ?? [] };
}
/** A folyamatban lévő alkotmányos eljárás (ha van) megnevezéssel. */
export function pendingOf(w: World, cid: string): (ConProcess & { name: string }) | null { const pr = w.countries[cid]?.pol?.con?.pr; return pr ? { ...pr, name: CON_KIND[pr.k] } : null; }
/** A világ összes alkotmányos eseménye időrendben. */
export function worldConstitution(w: World): (ConEvent & { c: string; name: string })[] {
  const out: (ConEvent & { c: string; name: string })[] = [];
  for (const c of Object.values(w.countries)) for (const e of c.pol?.con?.h ?? []) out.push({ ...e, c: c.id, name: NM(c.id) });
  return out.sort((a, b) => a.d - b.d);
}
