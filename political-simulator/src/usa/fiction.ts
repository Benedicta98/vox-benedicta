/**
 * Fiktív világmodul (kitalált település a mély modellben): a bekötés helye. Felépítés (`buildFiction`): nyitó állapot, dokumentált környezetű előtörténet a kezdőnapig, a közéletben tevékeny lakók személyei; futás közben a napi, havi és
 * évi lépések és az értesítések kezelése; a havi és évi lépés közös sorrendje (`stepMonth`, `stepYear`), amelyet a motor nélküli futások is használnak; az állapot ellenőrzői (terv: D 4, 7, 8, 10.2, 12; lead.md L4, L7, L8).
 *
 * Alapelvek:
 *  - Kikapcsolva a modulnak nincs állapota, sorsolása és számlálója: minden kezelő az `us.x.fiction` meglétének vizsgálatával kezdődik.
 *  - A fiktív tartalom kizárólag a `fiction*` fájlokban él; a motor korábbi moduljai, az alapfájlok és az adatcsomag ezeket nem importálhatják (tests/usa-layers.test.ts).
 *  - A lépések közötti minden adat az állapotban van: betöltött világ ugyanúgy folytatódik. A hónap közben elhunytak gazdátlan cégrészei a következő havi lépésig az `S.due` mezőben várnak.
 *  - A motor felé csak a híd ír (fiction-bridge.ts). A motor naplójába a polgármester személyének változása és a településen túli tisztségbe lépés kerül, `fic:<modul>` egységgel (D 10.2); a tagállami párt alakulását a motor maga naplózza.
 *  - Az előtörténet a település tisztségeit érinti; dokumentált környezete az `envDoc`, bejegyzései `pre` jelölésűek.
 */
import type { PartyId, World } from '../world/types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp, dlog, sigmoid } from '../core/dmath.ts';
import { DOMAINS, type Pid, type UsState } from './types.ts';
import { getQ } from './cols.ts';
import { clamp01, keys, r4, rngFor, usOf } from './util.ts';
import { on } from './hooks.ts';
import { int, isReal, personEvent, usLog } from './log.ts';
import { bytes, checker } from './check.ts';
import { countyCols, ctyIdx, placeCol } from './data.ts';
import { fitBase } from './voters.ts';
import { party } from './parties.ts';
import {
  ADULT, CAR_MAX, FCAPS, LOG_TAU, PARTNER_AGE, ageOf, ficLog, ficText, idsOf, kin, within, rawOf, mayHold, num, pct, putResult, theHu,
  type Ctx, type Env, type FicOpts, type FicState, type NextTown, type Rid, type ShareOf, type SyncOut,
} from './fiction-types.ts';
import { castOf, ficOf } from './fiction-data.ts';
import { PAIR_RULE_HU, driftYear, foldPeople, homeOf, influenceYear, lifeMonth, newResident, onDeath, rolesOf, tiesMonth, type DeathOut, type LifeIn, type LifeOutX } from './fiction-life.ts';
import { ecoMonth, foundNew, gapsOf, popMonth, popOf, priceOf, shareTable } from './fiction-eco.ts';
import { ALONE, council, datesYear, fillStart, officeTable, opposed, permitsOf, pupilMoney, schoolQ, townDay, townMonth, vacate, yearIncome } from './fiction-town.ts';
import { CHANNELS, envBase, envDoc, envLive, lifeDoc, lifeLive } from './fiction-env.ts';
import { enlist, liveVote, mortal, nextTown, ownSeat, person, seekYear, stale, syncPeople, touches, townLink } from './fiction-bridge.ts';
import { anchorOf, arrive, hostAt, hostBad, opening } from './fiction-open.ts';

export type { FicOpts } from './fiction-types.ts';
declare module './fiction-types.ts' {
  interface FicState {
    /** a hónap közben elhunytak gazdátlan cégrészei és a kiskorú örökösöknek járó vételárak: a következő havi gazdasági lépés viszi tovább */
    due?: { s: [Fid, number][]; o: [Fid, number, Rid][] };
    /** a motor naplójában utoljára bejelentett polgármester; a politikai csatornák legutóbb bejelentett értéke; esedékes újraszámolás szabály- vagy körzetváltozás után */
    may?: Rid; ch?: number[]; redo?: 1;
    /** a legutóbbi szövetségi törvény napja szakpolitikai területenként (`l<terület>`), alkotmányos válság (`cr`) és bejelentett leállás (`sh`) kezdete: a változások okainak szövegéhez */
    nt?: Record<string, number>;
    /** a kezdőnap élő értékei a megjelenítőhöz: növekedés, munkanélküliség, reáljövedelem növekedése, a megye pártállása (a csatornáké az `S.base`) */
    e0?: number[];
  }
}

// ---------------------------------------------------------------- állandók (modellfeltevés)
/** A tanácsi ellentét súlya a kapcsolatokban: az `opposed` egyetlen szavazást lát (0 vagy 1), a kapcsolati lépés viszont az ellentétes szavazatok arányát várja (modellfeltevés). */
const VOTE_CLASH = 0.3;
/** A névtelen lakosságból jövő alapító kora, és a tőkéje a vagyona arányában (azonos a névvel követett alapítóéval, fiction-life.ts: CAP_W) (modellfeltevés). */
const FOUNDER_AGE = [26, 58], FOUNDER_CAP = 0.6;
/** Ismertség növekedése a győztes párt helyi tagjainál elnökválasztás után (D 8; modellfeltevés). */
const KN_WIN = 0.01;
/** Szakpolitikai változás, amelytől a krónika említi: a 0–1 skálán, illetve a tagállami társaságiadó-bevétel a GDP arányában; a törvény ennyi napig szerepel okként (modellfeltevés). */
const NEWS_POL = 0.05, NEWS_COR = 0.002, NEWS_DAYS = 200;
/** A legnagyobb eltolás években; méret, amely fölött a januári lépés ritkít, és a ritkítás után megmaradó legkevesebb krónika- és archív sor (modellfeltevés). */
const SHIFT_MAX = 60, SOFT = 51000, KEEP_LOG = 24, KEEP_OLD = 30;
/**
 * A havi ritkítás tartaléka a kemény korlát alatt: ennyi bájtot egy hónap eseményei (néhány krónikabejegyzés, archívumsor, új lakó) biztosan nem töltenek fel, így az állapot a hónap közben sem lépi át a korlátot.
 * Mért előzmény: egy 100 éves világmotoros futás 91. évében a januári ritkítás (51 000 bájtig) után a krónika újra megtelt, és az állapot három hónapig 54 014–54 174 bájt volt.
 */
const MONTH_ROOM = 1500;

// ---------------------------------------------------------------- a közös havi és évi lépés
/** Az évi sor oszlopai (terv 9.3): az `S.y` sorainak jelentése. */
export const ROW = ['y', 'pop', 'un', 'P', 'real', 'firms', 'closed', 'tau', 'school', 'safety', 'income', 'reserve', 'inf1', 'inf2'] as const;
/** Két lépés közötti állapot a méréshez és a próbákhoz: a lépés neve, a bemenet, és ahol van, a kimenete. */
export interface Stage { name: 'open' | 'day' | 'life' | 'death' | 'eco' | 'found' | 'pop' | 'town' | 'ties' | 'council' | 'year' | 'month'; c: Ctx; life?: LifeOutX; death?: DeathOut }
/** A lépések kiegészítő bemenete. `life`: az életpálya bemenetei; `next`: a választási időpontok; `seek`: az indulási döntés; `tell`: megfigyelő a lépések között. */
export interface StepIn { life?: Omit<LifeIn, 'gap'>; next?: NextTown; seek?: (c: Ctx) => void; tell?: (s: Stage) => void }

/** Az elhunyt közéleti szerepeinek megszüntetése a hagyaték előtt, a valódi okkal. */
export function leaveRoles(c: Ctx, i: Rid): void {
  const S = c.S, z = rolesOf(S, i); for (const of of z.seats) vacate(c, of, [`a tisztség betöltője ${ageOf(S.r[i], c.day)} éves korában elhunyt`]);
  for (const of of z.cand) { S.cd[of] = S.cd[of].filter((k) => k.r !== i); if (!S.cd[of].length) delete S.cd[of]; } for (const m of S.mv) m.m = m.m.filter((k) => k !== i);
}
/** Halálesetek: szerepek, hagyaték; a gazdátlan cégrészek a következő gazdasági lépésre várnak. */
function bury(c: Ctx, dead: readonly Rid[], tell?: StepIn['tell']): void {
  const S = c.S; for (const i of dead) { if (!S.r[i]) continue; leaveRoles(c, i); const d = onDeath(c, i); if (d.shares.length || d.owed.length) { const q = (S.due ??= { s: [], o: [] }); q.s.push(...d.shares); q.o.push(...d.owed); } tell?.({ name: 'death', c, death: d }); }
}
/**
 * A havi lépés (build.md 3. szakasz): életpálya, halálesetek, gazdaság, új alapítók, népesség, közélet, kapcsolatok, negyedévente testületi ülés. Világgal hívva a visszatérők és belépők a motorban is személyt kapnak.
 * A motorbeli helyzet átvétele (`syncPeople`) a hívó dolga, a lépés előtt. A nyitott állások száma az állapotban áll két hónap között: `S.c` `job.<ágazat>`.
 */
export function stepMonth(c: Ctx, w?: World, x: StepIn = {}): void {
  const S = c.S, tell = x.tell, posts: number[] = []; for (let s = 0; s < 6; s++) posts.push(S.c['job.' + s] ?? 0);
  const life = lifeMonth(c, posts, { ...x.life, gap: gapsOf(S) }); for (const i of life.moved) for (const of of rolesOf(S, i).seats) vacate(c, of, ['a tisztséghez helyi lakóhely kell; elköltözött lakó 0 települési tisztséget viselhet']);
  if (w && !c.pre) for (const i of life.public) if (S.r[i]) person(w, S, i); tell?.({ name: 'life', c, life });
  bury(c, life.dead, tell); const due = S.due; delete S.due;
  const eco = ecoMonth(c, { founders: life.founders, shares: due?.s ?? [], owed: due?.o ?? [], permits: permitsOf(S), tau: S.g.tau }); eco.posts.forEach((v, s) => { S.c['job.' + s] = v; }); tell?.({ name: 'eco', c });
  for (const f of eco.newFounder) { const R = rngFor(c.us, 'fic:founder', f.key, c.day), v = r4(f.k / FOUNDER_CAP), i = (c.town?.newResident ?? newResident)(c, 'firm/' + f.key, { b: c.day - Math.round(R.range(FOUNDER_AGE[0], FOUNDER_AGE[1]) * 365.25), w: v, loc: -1, st: 'a' }); if (i !== null) S.c.newW = r4((S.c.newW ?? 0) + v); foundNew(c, f, i); } tell?.({ name: 'found', c });
  popMonth(c); tell?.({ name: 'pop', c }); townMonth(c, { rev: eco.rev }); tell?.({ name: 'town', c }); tiesMonth(c, { clash: (a, b) => VOTE_CLASH * opposed(S, a, b) }); tell?.({ name: 'ties', c }); if (c.m % 3 === 0) { council(c); tell?.({ name: 'council', c }); }
}
/** Az évi lépés január 1-jén: befolyás, vonások, a névsor összevonása, évi sor; majd az év választási időpontjai és indulási döntései (ha a hívó megadja őket). */
export function stepYear(c: Ctx, x: StepIn = {}): void { influenceYear(c, { share: shareTable(c.S), office: officeTable(c.S, c.us) }); driftYear(c); foldPeople(c); rowOf(c); thin(c); if (x.next) datesYear(c, x.next); x.seek?.(c); x.tell?.({ name: 'year', c }); }
/** A nyitó befolyási rangsor (a felépítés és a motor nélküli futások hívják). */
export const rankOpen = (c: Ctx): void => influenceYear(c, { share: shareTable(c.S) as ShareOf, office: officeTable(c.S, c.us) });
/** Az esedékes saját naptári tételek sorban, mindegyik a saját napjának bemenetével. */
export function dueItems(S: FicState, day: number, make: (day: number) => Ctx, tell?: StepIn['tell']): void { for (let n = 0; S.cal.length && S.cal[0][0] <= day; n++) { if (n > 500) throw new Error('a település naptára nem fogy el: ' + JSON.stringify(S.cal[0])); const [d, k, key] = S.cal[0], c = make(d); townDay(c, k, key); tell?.({ name: 'day', c }); } }
function rowOf(c: Ctx): void {
  const S = c.S, top = keys(S.h).map((h) => S.h[h].inf).sort((a, b) => b - a), closed = S.c['eco.close'] ?? 0, local = keys(S.b).filter((b) => S.b[b].loc < 0).length;
  S.y.push([c.y, Math.round(popOf(S)), S.e.un, S.e.P, priceOf(S).real, local, r4(closed - (S.c['row.close'] ?? 0)), S.g.tau, r4(schoolQ(S)), S.q.q, r4(yearIncome(c)), S.g.res, top[0] ?? 0, top[1] ?? 0]); S.c['row.close'] = closed; if (S.y.length > FCAPS.rows) S.y.splice(0, S.y.length - FCAPS.rows);
}
/** Állapotméret bájtban (UTF-8). */
export const sizeOf = (S: FicState): number => bytes(JSON.stringify(S));
/**
 * Ritkítás a méretkorlát előtt: előbb a krónika legkisebb értékű, majd az archívum legrégebbi (lehetőleg élő leszármazott nélküli) sorai. Januárban a puha korlátig (`SOFT`) fut; a hónap első napján a kemény korlát
 * alatti tartalékig (`FCAPS.bytes − MONTH_ROOM`), mert a krónika év közben újra megtelhet. A krónika és az archívum csak megjelenítésre szolgál, a település pályáját a ritkítás nem változtatja meg.
 */
function thin(c: Ctx, SOFT_AT: number = SOFT): void {
  const SOFT = SOFT_AT, S = c.S, s = JSON.stringify(S); if (s.length < 0.85 * SOFT) return; let n = bytes(s); if (n <= SOFT) return; const kids = new Set<Rid>(); for (const i of rawOf(S.r)) for (const p of S.r[i].pa ?? []) kids.add(p);
  while (n > SOFT && S.L.length > KEEP_LOG) { let at = 0, lo = Infinity; S.L.forEach((l, i) => { const v = l.wt * dexp((l.d - c.day) / (365.25 * LOG_TAU)); if (v < lo) { lo = v; at = i; } }); n -= bytes(JSON.stringify(S.L[at])) + 1; S.L.splice(at, 1); S.c.thin = (S.c.thin ?? 0) + 1; }
  while (n > SOFT && S.a.length > KEEP_OLD) { const at = Math.max(0, S.a.findIndex((o) => !kids.has(o.i))); n -= bytes(JSON.stringify(S.a[at])) + 1; S.a.splice(at, 1); S.c.thin = (S.c.thin ?? 0) + 1; }
}

// ---------------------------------------------------------------- élő környezet
/** A megye választóinak iránya: a frissen nagykorúvá váló és az új lakók saját irányának középpontja (D 6.6). */
const middle = (w: World, S: FicState): readonly number[] | undefined => fitBase(w, 'cty:' + S.o.host, usOf(w).env.top[0])?.H;
/** Az élő lépések közös bemenete; lépésenként egyszer készül. */
export function ctxLive(w: World, S: FicState, day = w.day): Ctx {
  const t = ymd(day); return { us: usOf(w), S, day, y: t.y, m: t.m, pre: false, env: envLive(w, S, liveVote(w, S)), town: { ...townLink(w), newResident: (c, key, o) => newResident(c, key, o, undefined, middle(w, S)) } };
}
/** Az indulási döntés bemenete: a megye pártállása a lépés elején érvényes érték, mielőtt a döntések a motorba írnak. */
const ctxSeek = (w: World, S: FicState): Ctx => { const c = ctxLive(w, S); void c.env.margin; return c; };
const next = (w: World, S: FicState): NextTown => (of, after) => nextTown(w, S, of, after);
const unitOf = (S: FicState): string => 'fic:' + S.id;
/** A motorbeli helyzet átvétele és következményei: halálesetek, a tisztségbe lépések bejegyzése a motor naplójába. */
function meet(w: World, c: Ctx, ask: 'now' | 'later' = 'later'): SyncOut { const o = syncPeople(w, c, ask); bury(c, o.dead); for (const [i, of] of o.won) seatLog(w, c, i, of); return o; }
/** A lakó településen túli tisztségbe lépése a motor naplójában, ha a motor maga nem jegyezte be (a megyei tisztségeket csak pártváltáskor vagy a hivatalban lévő vereségekor naplózza: L8). */
function seatLog(w: World, c: Ctx, i: Rid, of: string): void {
  const us = c.us, p = c.S.r[i]?.pid; if (p === undefined) return; const E = us.log.e; for (let k = E.length - 1; k >= 0 && E[k].d > c.day - 100; k--) if (E[k].a?.includes(p) && E[k].o?.includes(of) && /megnyerte|hivatalba lépett/.test(E[k].t)) return;
  const e = [...us.ppl.a[p].car].reverse().find((s) => s[2] === of && 'EAS'.includes(s[1])), m = typeof e?.[3] === 'number' ? e[3] / 10 : undefined; personEvent(w, 'seat', p, of, { u: unitOf(c.S), why: [m !== undefined ? `a választáson ${num(m)} százalékpont volt a különbség` : `${ageOf(c.S.r[i], c.day)} éves korában lépett hivatalba`] }); c.S.c['log.seat'] = (c.S.c['log.seat'] ?? 0) + 1;
}
/** A polgármester személyének változása a motor naplójában (D 10.2); a polgármester személye ekkor a motorban is létrejön. */
function mayorLog(w: World, S: FicState): void {
  const h = S.of.FM.h; if (!h || h === S.may) return; S.may = h; const p = person(w, S, h), s = S.of.FM; if (p === null) return;
  usLog(w, { k: 'lo.mayor', lv: 'L', u: unitOf(S), a: [p], t: `${ficOf(S.id).hu}: {p0} lett a polgármester.`, why: [s.by === 'app' ? `a tanács töltötte be a megüresedett helyet, ${num(S.g.ap)} pontos megítélés mellett` : S.el.some((e) => e.of === 'FM' && e.d < s.since && e.d > s.since - 400 && e.s.length === 1 && e.s[0][0] === h) ? ALONE : s.m !== undefined ? `a választást ${num(100 * s.m)} százalékpont különbséggel nyerte` : 'a választáson 1. helyen végzett'], wt: 0.35 });
}

// ---------------------------------------------------------------- szakpolitikai hírek
const POL_HU: Readonly<Record<string, string>> = { taxF: 'a szövetségi adópolitika', taxS: 'a tagállami adópolitika', eduF: 'a szövetségi oktatáspolitika', eduS: 'a tagállami oktatáspolitika', labF: 'a szövetségi munkaügyi politika', welF: 'a szövetségi jóléti politika', jusS: 'a tagállami igazságügyi politika', cor: 'a tagállami társasági adó' };
/** A tagállami és szövetségi döntések hatása a településen: bejegyzés, ha egy csatorna az utolsó említés óta érdemben elmozdult, vagy szövetségi leállás kezdődött. A `law` és `crisis` értesítés napja okként szerepel. */
function policyNews(w: World, c: Ctx): void {
  const S = c.S, now = envBase(w, S), old = (S.ch ??= now.map(r4)), nt = (S.nt ??= {});
  for (let i = 0; i < 8; i++) {
    const k = CHANNELS[i], d = now[i] - old[i]; if (Math.abs(d) < (k === 'cor' ? NEWS_COR : NEWS_POL)) continue; const v = r4(now[i]), law = k.endsWith('F') ? nt['l' + LAW_DOM[k]] : undefined, crisis = nt.cr;
    const why = [k === 'cor' ? `a bevétel a tagállami GDP ${pct(old[i], 2)}-a helyett ${pct(v, 2)}-a` : `állása a 0–1 közötti skálán ${num(old[i], 2)} helyett ${num(v, 2)}`, k.startsWith('edu') ? `a tanulónkénti pénz a nyitó szint ${pct(pupilMoney(c))}-a` : k === 'taxS' ? `${new Set(keys(S.b).filter((b) => S.b[b].loc < 0).flatMap((b) => S.b[b].o.map((q) => q[0])).filter((i) => i !== 'x')).size} helyi cégtulajdonos közéleti kedvére hat` : k === 'jusS' ? `a települési bíróság terhe ${pct(S.q.load)}` : k === 'taxF' || k === 'cor' ? `a helyi cégek száma ${keys(S.b).filter((b) => S.b[b].loc < 0).length}` : `helyi munkanélküliség ${pct(S.e.un)}`];
    if (law !== undefined && c.day - law <= NEWS_DAYS) why.push(`a legutóbbi ilyen tárgyú szövetségi törvény óta ${c.day - law} nap telt el`); else if (crisis !== undefined && c.day - crisis <= NEWS_DAYS) why.push(`a legutóbbi alkotmányos válság óta ${c.day - crisis} nap telt el`);
    ficLog(S, { d: c.day, k: 'policy', t: `Módosult ${POL_HU[k]}.`, why, wt: 0.15 + Math.min(0.4, 2 * Math.abs(d) * (k === 'cor' ? 25 : 1)) }); old[i] = v;
  }
  const f = c.us.fed.bud.shut?.from; if (f !== undefined && nt.sh !== f) { nt.sh = f; ficLog(S, { d: c.day, k: 'policy', t: 'A szövetségi leállás miatt késik az iskolák szövetségi támogatása.', why: [`a leállás ${c.day - f} napja tart`, `a település tartaléka az évi bevétel ${pct(S.g.res / yearIncome(c))}-a`], wt: 0.35 }); }
}
/** A szövetségi csatornák szakpolitikai területe (types.ts: DOMAINS sorszáma). */
const LAW_DOM: Readonly<Record<string, number>> = { taxF: DOMAINS.indexOf('tax'), eduF: DOMAINS.indexOf('edu'), labF: DOMAINS.indexOf('labor'), welF: DOMAINS.indexOf('welfare') };

// ---------------------------------------------------------------- felépítés
/** A település leírása a modul ismertetőjéhez: jelzés, a párkapcsolatok szabálya (L7.4), az előtörténet és a hely feltevései. `S`: egy felépített település; enélkül az eltolás nélküli nyitó helyzetről szól. */
export function ficAbout(id: string, S?: FicState): string[] {
  const D = ficOf(id), C = D.get(), from = S?.an ?? anchorOf(C, 0); return [D.notice, PAIR_RULE_HU, S && S.an >= S.d0 ? 'A nyitó helyzet napja a kezdőnap: ehhez a kezdéshez nem tartozik előtörténet.' : `A kezdőnap előtti évek (${theHu(`${ymd(from).y}. évtől`)}) szimulált előtörténet (fikció): a gazdasági környezet dokumentált tagállami adatokból és jelölt modellbecslésekből áll, a települési események kitaláltak.`,
    'A település egy valós megyében kap helyet; a megye és a tagállam kiválasztása, a település népessége és belső adatai modellfeltevések.',
    'Az a nagykorú lakó, aki közéleti pályára lép, az országos szimulációban ugyanolyan kitalált politikus, mint a többi: a szimuláció általános botrányszabálya őt is elérheti. A botrányt lemondás, visszahívás vagy felelősségre vonási eljárás is követheti, mint bármely kitalált tisztségviselőnél. Konkrét vétséget ezek a bejegyzések sem neveznek meg, és a személyről szóló bejegyzés a modul jelölésével együtt jelenik meg; botrány a játékos saját lakóját nem érinti. 18 év alatti lakónak nincs politikai személye.'];
}
/** Valós állapotú világba nem illeszthető beállítás: magyar szöveg, vagy `null`. */
export function ficBad(w: World, o: FicOpts): string | null {
  const us = usOf(w), C = castOf(o.id), h = o.host ?? C.town.hosts[0], s = o.shift ?? 0; if (us.x?.fiction) return 'Ebben a világban már van kitalált település.'; if (!C.town.hosts.includes(h)) return 'Ez a megye nem választható befogadó megyének: ' + h;
  if (!Number.isInteger(s) || Math.abs(s) > SHIFT_MAX) return `Az eltolás egész szám −${SHIFT_MAX} és ${SHIFT_MAX} év között.`; return hostBad(hostAt(h).pop, C.town.pop);
}
/** Az előtörténet környezetének közös bemenete egy napra. `lift`: a becsült munkanélküliség eltolása, hogy a kezdőnapon az élő értékhez illeszkedjék. */
export interface Before { us: UsState; S: FicState; town: NonNullable<Ctx['town']>; lift: number; mid?: readonly number[] }
export function ctxPre(p: Before, day: number): Ctx { const t = ymd(day), e = envDoc(p.us, p.S, day), env: Env = p.lift ? { ...e, u: { v: Math.max(0.02, e.u.v + p.lift), k: 'est' } } : e; return { us: p.us, S: p.S, day, y: t.y, m: t.m, pre: true, env, town: p.town }; }
const lifePre = (p: Before, day: number): Omit<LifeIn, 'gap'> => { const u = lifeDoc(p.S, day).u; return { u: (l) => Math.max(0.02, u(l) + p.lift), ...(p.mid ? { pos: p.mid } : {}) }; };
/** Az előtörténet egy hónapja. `last`: a kezdőnapra eső lépés; ott az időpontok és az indulások már az élő lépéséi. */
export function preMonth(w: World, p: Before, day: number, last: boolean): void {
  const S = p.S, make = (d: number): Ctx => ctxPre(p, d); dueItems(S, day, make); const c = make(day), prev = ymd(day - 1); arrive(p.us, S, dayOf(prev.y, prev.m, 1), day); stepMonth(c, undefined, { life: lifePre(p, day) });
  if (c.m === 1) stepYear(c, last ? {} : { next: next(w, S), seek: (q) => seekYear(w, q) });
}
/** A nyitó nap: helyek betöltése, az első időpontok, nyitó befolyási rangsor. */
export function openPre(w: World, p: Before): void { const c = ctxPre(p, p.S.an), n = next(w, p.S); fillStart(c, (of) => n(of, p.S.an).start); datesYear(c, n); rankOpen(c); }
/** Az előtörténet bemenete egy már felépített nyitó állapothoz. */
export function before(w: World, S: FicState): Before {
  const us = usOf(w), mid = middle(w, S), lift = S.an < w.day ? r4(envLive(w, S, () => ({ s: [], to: 0 })).u.v - envDoc(us, S, w.day).u.v) : 0; return { us, S, lift, ...(mid ? { mid } : {}), town: { ...townLink(w, true), newResident: (c, key, o) => newResident(c, key, o, undefined, mid) } };
}
/** Az élő állapot első napja az előtörténet után: személyek a közéletben tevékeny lakóknak, az idei időpontok és indulások, végül a csatornák alapértékei. */
export function openLive(w: World, S: FicState): void {
  enlist(w, S); const c = ctxSeek(w, S); datesYear(c, next(w, S)); seekYear(w, c); S.may = S.of.FM.h; const m = S.r[S.of.FM.h]; if (m && m.pid === undefined) person(w, S, S.of.FM.h);
  S.base = envBase(w, S); S.ch = S.base.map(r4); S.nt = {}; const e = ctxLive(w, S).env; S.e0 = [e.g.v, e.u.v, e.rinc.v, e.margin.v].map(r4);
}
/** A nyitó állapot a világhoz illesztve (`us.x.fiction`); hibás beállításnál hibát dob, és az állapot nem változik. */
export function openTown(w: World, o: FicOpts): FicState {
  const no = ficBad(w, o); if (no) throw new Error(no); const us = usOf(w), C = castOf(o.id), at = hostAt(o.host ?? C.town.hosts[0], [us.env.top[0], us.env.top[1]]), mid = fitBase(w, 'cty:' + at.host, us.env.top[0])?.H; return opening(us, C, at, { shift: o.shift ?? 0, d0: w.day, ...(mid ? { mid } : {}) }).S;
}
/** A fiktív település felépítése a kész kezdőállapotra (az index.ts hívja az `init` lépés után): nyitó állapot, előtörténet, az élő állapot első napja. */
export function buildFiction(w: World, o: FicOpts): void { within(() => { const S = openTown(w, o), p = before(w, S); openPre(w, p); for (const d of monthsTo(S.an, w.day)) preMonth(w, p, d, d === w.day); dueItems(S, w.day, (d) => ctxPre(p, d)); openLive(w, S); }); }
/** A `from` utáni hónapok első napjai `to` napig (a nap maga is lehet hónap első napja). */
export function monthsTo(from: number, to: number): number[] { const t = ymd(from), o: number[] = []; for (let i = t.m; ; i++) { const d = dayOf(t.y + Math.floor(i / 12), (i % 12) + 1, 1); if (d > to) return o; o.push(d); } }

// ---------------------------------------------------------------- az élő lépések és az értesítések
const stateOf = (w: World): FicState | undefined => w.us?.x?.fiction;
/** A felépítés közbeni értesítések még nem a településéi: az alapértékek az utolsó lépésben kerülnek az állapotba. */
const ready = (w: World): FicState | undefined => { const S = stateOf(w); return S && S.base.length ? S : undefined; };
on('day', 'fiction', (w) => {
  const S = ready(w); if (!S || (!S.redo && !(S.cal.length && S.cal[0][0] <= w.day) && S.me === undefined)) return; within(() => { if (S.redo) { delete S.redo; const c = ctxSeek(w, S); datesYear(c, next(w, S)); seekYear(w, c); }
  if (S.cal.length && S.cal[0][0] <= w.day) { dueItems(S, w.day, (d) => ctxLive(w, S, d)); mayorLog(w, S); } ownSeat(w, S); });
});
on('month', 'fiction', (w) => within(() => {
  const S = ready(w); if (!S) return; const c = ctxLive(w, S); mortal(w, c); meet(w, c, 'now'); dueItems(S, w.day, (d) => ctxLive(w, S, d)); const prev = ymd(w.day - 1);
  if (S.an < anchorOf(castOf(S.id), S.o.shift)) arrive(c.us, S, dayOf(prev.y, prev.m, 1), w.day); stepMonth(c, w, { life: { ...lifeLive(w, S), posAt: () => middle(w, S) } }); policyNews(w, c); mayorLog(w, S); thin(c, FCAPS.bytes - MONTH_ROOM);
}));
on('year', 'fiction', (w) => { const S = ready(w); if (S) within(() => stepYear(ctxSeek(w, S), { next: next(w, S), seek: (c) => seekYear(w, c) })); });
const check = (w: World, key: string): void => { const S = ready(w); if (S && touches(w, S, key) && stale(w, S)) within(() => { meet(w, ctxLive(w, S)); }); };
on('seated', 'fiction', check); on('elected', 'fiction', check);
/** Szabályváltozás (szövetségi vagy a befogadó tagállamé) és új beosztás: az időpontok és az indulási döntések a következő napi lépésben egyszer újraszámolódnak; a körzeteket a híd mindig a hatályos beosztásból olvassa. */
on('rule', 'fiction', (w, key) => { const S = ready(w); if (!S) return; const st = Number(key.slice(0, key.indexOf(':'))); if (st === -1 || st === countyCols().st[S.o.host]) S.redo = 1; });
on('plan', 'fiction', (w, key) => { const S = ready(w); if (S && Number(key) === countyCols().st[S.o.host]) S.redo = 1; });
/** Megszűnt vagy beolvadt párt: a belőle lett helyi lista ismét pártonkívüli; a jelöltek pártja a motor személyéé. */
on('party', 'fiction', (w, key) => { const S = ready(w); if (!S || party(usOf(w), key).end === undefined) return; for (const m of S.mv) if (m.pa === key) { delete m.pa; delete m.og; } within(() => { meet(w, ctxLive(w, S)); }); });
/** Népszámlálás: a megyei arány a hatályos népességekből számolódik újra, és a krónika rögzíti. */
on('census', 'fiction', (w, key) => {
  const S = ready(w); if (!S) return; const us = usOf(w), n = popOf(S), cty = countyCols().pop25[S.o.host] * (us.cty.pg ? dexp(getQ('cty.pg', us.cty.pg, S.o.host)) : 1), was = S.z.sh; if (!(cty > 0)) return; S.z.sh = r4(n / cty); S.c['eco.pg'] = r4(cty); S.c['eco.cp'] = r4(cty); S.c.census = Number(key);
  ficLog(S, { d: w.day, k: 'region', t: `Népszámlálás: a település lakossága ${int(n)} fő.`, why: [`a megye lakosságának ${pct(S.z.sh, 2)}-a (előtte számolt arány ${pct(was, 2)})`], wt: 0.4 });
});
on('law', 'fiction', (w, id) => { const S = ready(w); if (!S) return; const L = usOf(w).fed.done; for (let i = L.length - 1; i >= 0; i--) if (L[i].id === id) { if (L[i].res === 'law' && L[i].dom !== undefined) (S.nt ??= {})['l' + L[i].dom] = w.day; return; } });
on('crisis', 'fiction', (w, key) => { const S = ready(w); if (S && !key.startsWith('end:')) (S.nt ??= {}).cr = w.day; });
/** Elnökválasztás: a helyi eredmény a megye két vezető párt közti különbségéből és a település eltéréséből (D 8). Kormányzóválasztásról a motor megyei különbséget nem tárol, ezért arról nincs helyi sor. */
on('cycle', 'fiction', (w) => {
  const S = ready(w), us = w.us; if (!S || !us) return; const e = us.el.ec; if (!e || e.d !== w.day || !us.el.cm) return; const top = us.env.top, q = Math.min(0.998, Math.max(-0.998, getQ('el.cm', us.el.cm, S.o.host))), dl = top[0] === S.z.top[0] ? S.z.dl : top[0] === S.z.top[1] ? -S.z.dl : 0;
  const cty = (1 + q) / 2, p = sigmoid(dlog(cty / (1 - cty)) + dl), won = p >= 0.5 ? 0 : 1, v = won ? 1 - p : p, all = e.ev, nat = keys(all).reduce((a: PartyId, b) => (a === '' || all[b] > all[a] ? b : a), ''), cyc = us.el.hist.find((x) => x.d === e.d);
  const rows: [string, number][] = [[top[0], r4(p)], [top[1], r4(1 - p)]]; if (won) rows.reverse(); const c4 = r4(won ? 1 - cty : cty); /* a krónika ugyanazt a kerekített megyei arányt írja ki, mint az eredménylap (különben a két szöveg egy tizeddel eltérhet) */ putResult(S, { d: w.day, of: 'P', s: rows, to: r4(cyc?.to ?? 0), m: r4(Math.abs(2 * p - 1)), c: c4 });
  let n = 0; for (const i of idsOf(S.r)) { const r = S.r[i], x = r.pid === undefined ? undefined : us.ppl.a[r.pid]; if (r.loc < 0 && x && x.p === nat && nat !== '') { r.kn = r4(clamp01(r.kn + KN_WIN)); n++; } }
  ficLog(S, { d: w.day, k: 'vote', t: `Elnökválasztás: a településen ${theHu(party(us, top[won]).n)} jelöltje végzett az élen.`, why: [`a két vezető párt szavazataiból ${pct(v)} jutott neki`, `a megyében ez az arány ${pct(c4)}`, `${n} helyi tagja van az országosan legtöbb elektort szerző pártnak`], wt: 0.5 });
});
/** Betöltés: ha egy újabb adatcsomagban a helyettes sorok már nem a befogadó megyéhez tartoznak, a jövőbeli időpontokhoz újra kikeressük őket. */
on('load', 'fiction', (w) => { const S = stateOf(w); if (!S) return; if (placeCol('cty')[S.px.pl] !== S.o.host) { const h = castOf(S.id).town.hosts.find((x) => ctyIdx(x) === S.o.host); if (h) S.px = { ...hostAt(h).px }; }; });

// ---------------------------------------------------------------- ellenőrzők
/** Az állapot szabályainak megsértései (a havi lépések után és bármely nap végén); üres lista = minden rendben. Nevet, kulcsot nem olvas. */
export function townBad(S: FicState, day: number): string[] {
  const o: string[] = [], bad = (m: string): void => { o.push(`${ymd(day).y}-${ymd(day).m}: ${m}`); }, ids = keys(S.r), has = (i: string): boolean => Object.hasOwn(S.r, i), age = new Map(ids.map((i) => [i, ageOf(S.r[i], day)]));
  const go = (v: unknown, p: string): void => { if (v === null || v === undefined || Object.is(v, -0) || (typeof v === 'number' && !Number.isFinite(v))) bad('nem egyszerű érték: ' + p); else if (typeof v === 'object') for (const k in v) go((v as Record<string, unknown>)[k], p + '.' + k); }; go(S, 'S');
  // korlátok
  const cap = (n: number, m: number, k: string): void => { if (n > m) bad(`${k}: ${n} > ${m}`); }; cap(ids.length, FCAPS.res, 'lakók'); cap(S.a.length, FCAPS.old, 'archívum'); cap(keys(S.t).length, FCAPS.ties, 'kapcsolatok'); cap(keys(S.b).length, FCAPS.firms, 'cégek'); cap(keys(S.h).length, FCAPS.houses, 'családok'); cap(S.mv.length, FCAPS.lists, 'listák'); cap(S.L.length, FCAPS.log, 'krónika'); cap(S.el.length, FCAPS.el, 'eredmények'); cap(S.y.length, FCAPS.rows, 'évi sorok'); cap(sizeOf(S), FCAPS.bytes, 'bájt');
  for (const e of S.L) for (const s of ficText(S, e)) if (/[{}]/.test(s)) bad('feloldhatatlan helyőrző: ' + s);
  if (S.c.logBad) bad(`${S.c.logBad} elutasított krónikabejegyzés`);
  // lakók: kiskorúak, pár, rokonság
  const minor = new Set(ids.filter((i) => age.get(i)! < ADULT));
  for (const i of ids) {
    const r = S.r[i]; cap(r.car.length, CAR_MAX, 'állomások'); if (minor.has(i)) { for (const k of ['pr', 'pk', 'j', 'pid', 'own', 'ek'] as const) if (r[k] !== undefined) bad(`kiskorú ${i}.${k}`); if (r.st !== 's' || r.car.length) bad('kiskorú állapota ' + i); const h = homeOf(S, i); if (h && r.loc !== S.r[h].loc) bad('a gyermek nem a háztartással él ' + i); }
    if (r.pr !== undefined) { if (S.r[r.pr]?.pr !== i || S.r[r.pr].pk !== r.pk) bad('a pár nem kölcsönös ' + i); else { if (age.get(i)! < PARTNER_AGE) bad('fiatal pár ' + i); if (kin(S, i, r.pr)) bad(`rokon pár ${i}–${r.pr}`); } }
    if (r.j?.[0] === 'b' && !S.b[r.j]) bad(`megszűnt munkahely ${i}: ${r.j}`); if (r.gd !== undefined && !has(r.gd)) bad('hiányzó gyám ' + i);
  }
  // cégek
  for (const b of keys(S.b)) { const f = S.b[b]; let s = 0; for (const [i, q] of f.o) { s += q; if (!(q > 0)) bad('üres hányad ' + b); if (i !== 'x' && (!has(i) || minor.has(i))) bad(`cégtulajdonos ${b}: ${i}`); } if (Math.abs(s - 1) > 1e-6) bad(`hányadok összege ${b}: ${s}`); }
  // tisztség, jelöltség, lista
  const held = new Set<Rid>(); for (const of of keys(S.of)) { const h = S.of[of].h; if (h === '') continue; if (mayHold(S, h, 'office', day) !== null) bad(`tisztség ${of}: ${h}`); if (held.has(h)) bad('két tisztség ' + h); held.add(h); }
  for (const of of keys(S.cd)) for (const k of S.cd[of]) if (mayHold(S, k.r, 'cand', day) !== null || S.r[k.r].loc >= 0) bad(`jelölt ${of}: ${k.r}`);
  for (const m of S.mv) for (const i of [m.h, ...m.m]) if (mayHold(S, i, 'list', day) !== null) bad('listatag ' + i);
  // máshol élő lakó lépésének napja, kikerülés a közéletből
  for (const i of keys(S.r)) { const r = S.r[i]; if (r.ls !== undefined && (r.loc < 0 || r.ls > day || day - r.ls > 400)) bad('évi lépés napja ' + i); if (r.pv !== undefined && (r.pv > day || minor.has(i))) bad('közéletből kikerülés napja ' + i); }
  // kapcsolatok
  const deg = new Map<Rid, number>(); for (const k of keys(S.t)) { const [a, b] = k.split('|'), v = S.t[k]; for (const i of [a, b]) { if (!has(i)) bad('gazdátlan kapcsolat ' + k); deg.set(i, (deg.get(i) ?? 0) + 1); } if (!(Math.abs(v[1]) <= 1)) bad('kapcsolat erőssége ' + k); if (minor.has(a) || minor.has(b)) { if (v[1] < 0) bad('kiskorú vetélkedése ' + k); if (!(minor.has(a) && minor.has(b)) && !v[0].includes('s') && !kin(S, a, b)) bad('kiskorú és nagykorú kapcsolata ' + k); } }
  for (const [i, n] of deg) if (n > FCAPS.per) bad(`${n} kapcsolat: ${i}`);
  // költségvetés, naptár
  if (Math.abs(S.g.sp.reduce((a, b) => a + b, 0) - 1) > 1e-3) bad('kiadási arányok'); for (let i = 1; i < S.cal.length; i++) if (S.cal[i][0] < S.cal[i - 1][0]) bad('rendezetlen naptár'); if (S.cal.length && S.cal[0][0] <= day) bad('elmaradt naptári tétel');
  return o;
}
checker('fiction:rules', (w, us, bad) => { const S = us.x?.fiction; if (S?.base.length) for (const m of townBad(S, w.day)) bad(m); });
checker('fiction:size', (_w, us, bad) => { const S = us.x?.fiction; if (!S) return; const n = sizeOf(S); if (n > FCAPS.bytes) bad(`a település állapota ${n} bájt (korlát: ${FCAPS.bytes})`); });
checker('fiction:people', (w, us, bad) => {
  const S = us.x?.fiction; if (!S) return; const seen = new Set<Pid>(), see = (p: Pid | undefined, at: string): void => { if (p === undefined) return; if (isReal(p)) bad(`${at}: valós személy azonosítója`); if (seen.has(p)) bad(`${at}: ismételt személyazonosító ${p}`); seen.add(p); };
  for (const i of rawOf(S.r)) { const r = S.r[i], p = r.pid === undefined ? undefined : us.ppl.a[r.pid]; see(r.pid, i); if (r.pid !== undefined && !p) bad(`${i}: a motorban nincs ilyen személy (${r.pid})`); if (p && p.fic !== 1) bad(`${i}: a motor személye nem jelölt (${r.pid})`); if (p && ageOf(r, w.day) < ADULT) bad(`${i}: kiskorú lakónak személye van a motorban (${r.pid})`); } for (const o of S.a) see(o.pid, o.i);
  // a játékos jelölése pontosan a kiválasztott lakó élő személyén áll
  const mine = S.me === undefined ? undefined : S.r[S.me]?.pid; for (const p in us.ppl.a) { const x = us.ppl.a[p]; if (x.fic === 1 && x.dead === undefined && (x.me === 1) !== (p === mine)) bad(`${p}: a játékos jelölése ${x.me === 1 ? 'nem a kiválasztott lakó személyén áll' : 'hiányzik a kiválasztott lakó személyéről'}`); }
});
