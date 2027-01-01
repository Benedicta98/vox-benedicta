/**
 * A kitalált település parancsai: saját lakó a településen (`fic-…`) és homokozó (`sb-fic-…`), továbbá a játékos választási ablaka (`myWindow`) és a heti idő hatása (`effortMonth`) (terv: D 9.2).
 *
 * Alapelvek:
 *  - Minden parancs előbb teljes egészében ellenőrzött: `null` = kész, különben magyar szöveg és változatlan állapot. A csak a települést érintő parancs előbb az állapot másolatán fut le, és csak akkor az igazin,
 *    ha hiba nélkül végigment, és nem sértett állapotszabályt (`townBad`). A motor versenyeibe lépés feltételeit a híd vizsgálja, a verseny megnyitása előtt.
 *  - Célpont csak élő lakó azonosítója (`n<k>`) lehet; a motor személyazonosítója soha. Az engedélyt mindenütt a `mayHold` adja; kiskorúval új kapcsolat nem írható.
 *  - Szabad szöveg (név) csak a valós nevek, a szereposztásból kizárt nevek és a tiltott szótövek próbája után kerül az állapotba.
 *  - A játékos dönt, de az esélyei a szimulációéi: a félévenkénti ablak lehetőségeit és hazárdjait az `optionsOf`, a szavazást a híd, a cégek, a tanulmányok és a hivatal sorsát a havi lépés adja, ugyanúgy, mint bárkinek.
 *    Ami csak a lakón múlik, az a választáskor biztosan megtörténik; ami máson vagy pénzen is múlik, a szimuláció előre kiírt esélyével (`OWN_ACT`, `chancesOf`).
 *  - A kiválasztott lakó a motorban is a játékosé (`markMe`): a motor nem dönt helyette.
 *  - A heti öt időegység egyenletes elosztása semleges: vele a havi lépés pontosan a szimulációé.
 * Állapot: `S.me`, `S.my`, `S.sb`, `us.sb`; minden más mező a modul függvényein át vagy azok szabályai szerint változik.
 */
import type { World } from '../world/types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp } from '../core/dmath.ts';
import { CAPS, type OfficeKey, type Pid, type UsState } from './types.ts';
import { ONE_ME, clamp, clamp01, get1, keys, r4, rngFor, usOf } from './util.ts';
import { placeCount, placeIsOverlay, placeNames, placeTierCount } from './data.ts';
import { bodySeats, exists } from './seats.ts';
import { parseOffice } from './office.ts';
import { raceOf } from './race.ts';
import { fitBase } from './voters.ts';
import { isRealName } from './realkeys.ts';
import {
  ADULT, FCAPS, FIC_BAD, T, TRAITS, adultDay, ageOf, ficLog, ficLogBad, getTie, hasRole, idsOf, mayHold, num, numId, pct, posOf, setTie, signOf, station, tieKey, tieKinds, tiesOf, trait, within as asHandler,
  type Ctx, type FicState, type Fid, type Hid, type Movement, type Res, type Rid, type Sector, type TownOffice,
} from './fiction-types.ts';
import { ENTRY_COST, castNames, castOf, typedName } from './fiction-data.ts';
import { homeOf, optionsOf, takeOption, type LifeIn, type Option } from './fiction-life.ts';
import { MONEY, addFirm, closeFirm, firmName, foundNew, gapsOf } from './fiction-eco.ts';
import { ELECTED, agenda, declare, officeHu, posDist, setSeat, vacate } from './fiction-town.ts';
import { lifeLive } from './fiction-env.ts';
import { askMe, enterRace, markMe, person, quitRace } from './fiction-bridge.ts';
import { ctxLive, townBad } from './fiction.ts';

/** A saját lakó állapota. `e`: heti időegységek (munka, tanulás, kapcsolatok, települési ügyek, kampány); `l`: a legutóbb felhasznált ablak [kezdőnapja, választás, sikerült-e, esélye]; `t`: a legutóbbi találkozás hónapjának első napja; `v`: előre leadott testületi szavazatok ügyenként. */
export interface Mine { e: number[]; l?: [number, string, 0 | 1, number]; t?: number; v?: Record<string, 0 | 1> }
declare module './fiction-types.ts' { interface FicState { my?: Mine } }

export type FicCommand =
  | { c: 'fic-me'; r: Rid } | { c: 'fic-new'; n: string; sx: 0 | 1; b: number }
  | { c: 'fic-effort'; work: number; study: number; ties: number; town: number; camp: number }
  | { c: 'fic-run'; of: TownOffice | OfficeKey } | { c: 'fic-quit' } | { c: 'fic-vote'; i: string; yes: 0 | 1 } | { c: 'fic-choose'; i: string }
  | { c: 'fic-found'; s: Sector; n: string; k: number } | { c: 'fic-sell'; b: Fid } | { c: 'fic-meet'; r: Rid } | { c: 'fic-study'; y: 2 | 4 } | { c: 'fic-move'; loc: number }
  | { c: 'fic-list'; n: string }
  | { c: 'sb-fic-seat'; of: TownOffice; r: Rid } | { c: 'sb-fic-tax'; v: number } | { c: 'sb-fic-share'; v: number[] } | { c: 'sb-fic-school'; v: number }
  | { c: 'sb-fic-firm'; b?: Fid; do: 'new' | 'close' | 'give' | 'cap'; s?: Sector; n?: string; r?: Rid; k?: number }
  | { c: 'sb-fic-wealth'; h: Hid; v: number } | { c: 'sb-fic-tie'; a: Rid; b: Rid; v: number } | { c: 'sb-fic-permit'; v: number };

// ---------------------------------------------------------------- állandók (mind modellfeltevés, nincs dokumentált mérce)
/** Heti időegységek száma, a csökkenő hozadék kitevője, és a semleges beosztás. */
export const UNITS = 5; const FALL = 0.5, EVEN: readonly number[] = [1, 1, 1, 1, 1];
/** Egy semlegesen felüli hatásegység havi eredménye: félretett kereset (ezer dollár), a szorgalom egyjelnyi növekedésének esélye, kapcsolatok erőssége, helyi ismertség, helyi kampánypénz. */
const GAIN = { work: 0.3, dil: 0.04, tie: 0.006, kn: 0.004, m: 0.02 };
/** A tanulással elérhető legnagyobb szorgalom (a vonások lassú mozgásának célértéke, fiction-life.ts: DRIFT_TO). */
const DIL_TO = 0.75;
/** Személyes találkozás, havonta egy: közeledés a célhoz, a cél középértéke és a vonások hasonlóságának súlya. */
const MEET = { rate: 0.15, mid: 0.6, like: 0.35 };
/** Új saját szereplő korhatárai; legkisebb saját tőke a belépési költség arányában (fiction-eco.ts: OWN_MIN). */
const NEW_AGE = [ADULT, 75], OWN_MIN = 0.5;
/** Helyi lista alapításához kellő egyetértő kapcsolatok ereje, száma, és az irányok legnagyobb távolsága; a taglétszám korlátja (azonos a fiction-town.ts ML_TIE, ML_TIES, ML_AGREE, ML_MAX értékével; a teszt a két forrást összeveti). */
const L_TIE = 0.35, L_TIES = 3, L_AGREE = 0.2, L_MAX = 12;
/** A homokozó határai: adókulcs, legkisebb kiadási arány, helyi iskolaadó szorzója, engedélyek szorzója, családi vagyon (ezer dollár), egy cég tőkéje a belépési költség arányában. */
const BOX = { tax: [0.001, 0.06], share: 0.02, school: [0.3, 3], permit: [0.6, 1.4], wealth: 1e6, cap: [0.1, 40] };

// ---------------------------------------------------------------- közös segédek
const live = (w: World): FicState | undefined => { const S = w.us?.x?.fiction; return S && S.base.length ? S : undefined; };
const within = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const whole = (x: unknown, lo: number, hi: number): x is number => within(x, lo, hi) && Number.isInteger(x);
const text = (x: unknown): string => (typeof x === 'string' ? x.trim().replace(/\s+/g, ' ') : '');
/** Parancs a település állapotán: előbb a másolaton. A szövegként visszaadott ok vagy az új szabálysértés elutasítás. */
function safely(c: Ctx, f: (c: Ctx) => string | null): string | null {
  const t: Ctx = { ...c, S: structuredClone(c.S) }, no = f(t); if (no !== null) return no; const was = new Set(townBad(c.S, c.day)), bad = townBad(t.S, c.day).find((m) => !was.has(m)); if (bad !== undefined) return 'A parancs sértené a település szabályait: ' + bad;
  const end = f(c); if (end !== null) throw new Error('a parancs a másolaton sikerült, az állapoton nem: ' + end); return null;
}
/** Kizárt név elutasításának szövege: nem mond okot, mert az a név szerepére utalna. */
const BARRED = 'Ez a név ebben a modulban nem adható; másik név kell.', PERSON = 'Ez a név nem adható: személy nevét tartalmazza.';
/** Az angol tiltott szótövek begépelt névben (a magyar: `FIC_BAD`): a modul helynevei és cégnevei angolok, ezért a begépelt név is lehet az. */
const TYPED_BAD = /(?<!\p{L})(?:murder|kill(?:er|ers|ings?|s)?(?!\p{L})|drugs?(?!\p{L})|gangs?(?!\p{L})|gangster|cults?(?!\p{L})|suicid|rap(?:e|ist)s?(?!\p{L})|prison|cocaine|heroin(?!e))/iu;
/** Mindenki, akinek a neve foglalt: a szereposztás, az élő és az archivált lakók. */
const taken = (S: FicState): string[] => [...castNames(S.id), ...idsOf(S.r).map((i) => S.r[i].n), ...S.a.map((o) => o.n)];
/** Cég vagy lista neve: 3–40 jel, betű, szám és néhány írásjel; nem lehet benne valós személy vagy lakó neve, a szereposztásból kizárt név, tiltott szótő. */
function nameBad(c: Ctx, n: string): string | null {
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .,'’&-]{2,39}$/u.test(n)) return 'A név 3–40 jel lehet: betű, szám, szóköz és . , \' & - jel.'; const who = typedName(c.S.id, n, taken(c.S)); if (who) return who === 'out' ? BARRED : PERSON; if (TYPED_BAD.test(n)) return 'Ez a név nem adható: tiltott szó van benne.';
  const bad = ficLogBad(c.S, { d: c.day, k: 'eco', t: n, why: ['1'], wt: 1 }); return bad === null ? null : /valós személy|lakó neve/.test(bad) ? PERSON : 'Ez a név nem adható: ' + bad + '.';
}
/** Új lakó neve: legalább két, nagybetűvel kezdődő szó; nem lehet valós személyé, a szereposztásé, élő vagy korábbi lakóé, és nem állhat a település más neveiben. */
function personBad(S: FicState, n: string): string | null {
  if (n.length < 5 || n.length > 40 || !/^\p{Lu}[\p{L}'’-]+( \p{Lu}[\p{L}'’.-]*)+$/u.test(n)) return 'A név legalább két, nagybetűvel kezdődő szó, legfeljebb 40 jel.';
  const who = isRealName(n) ? 'real' : typedName(S.id, n, taken(S)); if (who === 'real') return 'Ez a név egy valós személyé; másik név kell.'; if (who === 'out') return BARRED; if (FIC_BAD.test(n) || TYPED_BAD.test(n) || /\b(?:Street|Road|Lane|Avenue)\b/.test(n)) return 'Ez a név nem adható lakónak.';
  if (who === 'res') return 'Már van ilyen nevű lakó.';
  return [...keys(S.b).map((b) => S.b[b].n), ...castOf(S.id).firm.map((f) => f[1]), ...S.mv.map((m) => m.n)].some((x) => x.includes(n)) ? 'Ez a név egy cég vagy lista nevében szerepel.' : null;
}
/** Nagykorú, élő, névvel követett lakó kell; a szöveg a kérés szerinti. */
const grownBad = (S: FicState, r: unknown, day: number, t: string): string | null => (typeof r !== 'string' || !Object.hasOwn(S.r, r) ? 'Nincs ilyen élő, névvel követett lakó.' : ageOf(S.r[r], day) < ADULT ? t : null);
/** A saját lakó; szöveg, ha nincs vagy már nem él. */
function mine(S: FicState): { i: Rid; r: Res } | string { const i = S.me; if (i === undefined) return 'Nincs kiválasztott saját lakó.'; const r = Object.hasOwn(S.r, i) ? S.r[i] : undefined; return r ? { i, r } : 'A saját lakó már nem él; új lakót kell választani.'; }
/** Együtt költözők: a lakó, a vele élő pár és a náluk lakó kiskorúak. */
function household(S: FicState, i: Rid, day: number): Rid[] {
  const r = S.r[i], two = [i]; if (r.pr !== undefined && S.r[r.pr]?.loc === r.loc) two.push(r.pr); return [...two, ...idsOf(S.r).filter((k) => ageOf(S.r[k], day) < ADULT && two.includes(homeOf(S, k)))];
}
/** Az elköltözött lakó települési tisztségei megüresednek (mint a havi lépésben). */
function unseat(c: Ctx, who: readonly Rid[]): void { for (const i of who) for (const of of keys(c.S.of)) if (c.S.of[of].h === i && c.S.r[i]?.loc >= 0) vacate(c, of, ['a tisztséghez helyi lakóhely kell; elköltözött lakó 0 települési tisztséget viselhet']); }

// ---------------------------------------------------------------- a félévenkénti ablak
/**
 * Kinek a dolga a lépés: 1 = csak a lakón múlik, ezért a választás biztosan megtörténik; 0 = máson vagy pénzen is múlik, ezért a szimuláció esélye dönt. Egyetlen táblázat mindkét szereposztásnak.
 * (Az indulás, a listaalapítás és a tanulás megkezdése külön parancs, és azok is azonnal teljesülnek, ha a feltételeik állnak.)
 */
export const OWN_ACT: Readonly<Record<Option, 0 | 1>> = {
  public: 1, // belépés a közéletbe vagy visszatérés: jelentkezni bárki maga dönt, tisztséget nem ad
  move: 1, // elköltözés: a háztartás saját lépése (úti célként a szimuláció városa áll; más célhoz a fic-move parancs való)
  back: 1, // hazatérés a településre
  split: 1, // különválás: egyik fél döntése is elég hozzá
  more: 1, // munka melletti képzés megkezdése: beiratkozás; a fokozat esélyét a képzés végén a havi lépés dönti el
  retire: 1, // nyugdíjba vonulás: csak a kor feltétele van, és azt a lehetőség megjelenése már teljesíti
  found: 0, // cégalapítás: a hitelezőkön, a piacon és a tőkén is múlik (saját tőkéből, biztosan: fic-found parancs)
  pair: 0, // párkapcsolat: a másik félen is múlik
  marry: 0, // házasság: a másik félen is múlik
  child: 0, // gyermek: nem csak elhatározás kérdése, és két szülőé
  again: 0, // középiskola pótlása: a lépés maga a megszerzett végzettség, amelyről az iskola dönt
};
/** Egy választható lehetőség: évi hazárd; `sim`: az az esély, amellyel a szimuláció köre ezt a lehetőséget a félévben adná; `own`: csak a lakón múlik; `p`: az esély, amellyel a játékos választása teljesül (saját lépésnél 1, különben `sim`). */
export interface Choice { i: Option; h: number; p: number; sim: number; own: 0 | 1 }
/** A lakó köreinek hónapja a szimulációban félévente jön (fiction-life.ts: a sorszám hatos maradéka); az utolsó ilyen hónap első napja. */
export function slotDay(i: Rid, day: number): number { const t = ymd(day), n = (((t.m - numId(i)) % 6) + 6) % 6, m = t.m - n; return m > 0 ? dayOf(t.y, m, 1) : dayOf(t.y - 1, m + 12, 1); }
const lifeIn = (w: World, S: FicState): LifeIn => { const mid = fitBase(w, 'cty:' + S.o.host, usOf(w).env.top[0])?.H; return { ...lifeLive(w, S), gap: gapsOf(S), ...(mid ? { pos: mid } : {}) }; };
/** Egy lakó félévi esélyei: a szimuláció hazárdjaiból, a kör képletével. Állapotot nem módosít. */
export function chancesOf(w: World, S: FicState, i: Rid): Choice[] {
  const O = optionsOf(ctxLive(w, S, slotDay(i, w.day)), i, lifeIn(w, S)); let t = 0; for (const o of O) t += o[1]; return O.map(([k, h]) => { const sim = t > 0 ? ((1 - dexp(-t / 2)) * h) / t : 0; return { i: k, h, sim, own: OWN_ACT[k], p: OWN_ACT[k] ? 1 : sim }; });
}
/** A saját lakó ablaka: a félév kezdőnapja, választható-e még, és a lehetőségek. `null`: nincs saját lakó. */
export function myWindow(w: World): { from: number; open: boolean; list: Choice[] } | null {
  const S = live(w), m = S && mine(S); if (!S || !m || typeof m === 'string') return null; const from = slotDay(m.i, w.day); return { from, open: (S.my?.l?.[0] ?? -Infinity) < from, list: chancesOf(w, S, m.i) };
}
/** Egy lehetőség választása: a saját lépés biztosan, a többi a kiírt eséllyel teljesül; a végrehajtás a szimuláció saját kódja. Félévenként egy választás, sikertelenül is. */
function choose(w: World, S: FicState, opt: string): string | null {
  const m = mine(S); if (typeof m === 'string') return m; const W = myWindow(w)!, o = W.list.find((x) => x.i === opt); if (!W.open) return 'Ebben a félévben már volt választás.'; if (!o) return 'Ez a lehetőség most nem áll nyitva.';
  const hit = o.own === 1 || rngFor(usOf(w), 'fic:choose', m.i + '/' + o.i, W.from).f() < o.p, my = (S.my ??= { e: [...EVEN] }); my.l = [W.from, o.i, hit ? 1 : 0, r4(o.p)]; if (!hit) return null;
  const c = ctxLive(w, S), out = takeOption(c, m.i, o.i, lifeIn(w, S), W.from, o.own === 1); unseat(c, out.moved); for (const i of out.public) if (S.r[i]) person(w, S, i);
  for (const f of out.founders) foundNew(c, { s: f.s, k: Math.min(f.k, S.r[f.r].w), key: 'me' }, f.r); return null;
}

// ---------------------------------------------------------------- a heti idő
/** Egy terület hatása `u` időegységgel a semlegeshez (1 egység = 1) képest: 0 egység −1, a további egységek egyre kevesebbet adnak. */
export const effect = (u: number): number => (1 - dexp(-FALL * u)) / (1 - dexp(-FALL)) - 1;
/** Az időbeosztás havi hatása a saját lakóra; a modul havi lépése UTÁN hívandó (index.ts: usMonth). Semleges beosztásnál nem történik semmi. */
export function effortMonth(w: World): void {
  const S = live(w), e = S?.my?.e, m = S && mine(S); if (!S || !e || !m || typeof m === 'string' || e.every((x) => x === 1)) return; const { i, r } = m, [work, study, ties, town, camp] = e.map(effect), R = rngFor(usOf(w), 'fic:effort', i, w.day);
  if (r.st === 'a' && r.j !== undefined) r.w = r4(Math.max(Math.min(r.w, 0), r.w + GAIN.work * work * S.e.inc));
  if (R.f() < GAIN.dil * study && get1(r.g, T.dil) / 63 < DIL_TO) r.g = r.g.slice(0, T.dil) + signOf((get1(r.g, T.dil) + 1) / 63) + r.g.slice(T.dil + 1);
  if (ties !== 0) for (const [k, t] of tiesOf(S, i)) if (S.r[k] && ageOf(S.r[k], w.day) >= ADULT) t[1] = r4(t[1] < 0 ? Math.min(0, t[1] + GAIN.tie * Math.max(0, ties)) : clamp(t[1] + GAIN.tie * ties, 0, 1));
  if (r.loc < 0) r.kn = r4(clamp01(r.kn + GAIN.kn * town * (town > 0 ? 1 - r.kn : r.kn))); for (const o in S.cd) for (const k of S.cd[o]) if (k.r === i) k.m = r4(clamp01(k.m + GAIN.m * camp));
}

// ---------------------------------------------------------------- a saját lakó parancsai
function career(w: World, S: FicState, x: FicCommand): string | null {
  const c = ctxLive(w, S), us = c.us;
  if (x.c === 'fic-me' || x.c === 'fic-new') {
    if (typeof mine(S) !== 'string') return 'Már van saját lakó, és ő még él.';
    /* A motorban egyszerre egy személy lehet a játékosé (people.ts: setMe): futó országos pálya mellett a lakó választása elvenné a jelölést az országos szereplőtől. */
    const nat = w.player?.us, np = nat && !nat.end ? us.ppl.a[nat.p] : undefined; if (np && np.dead === undefined && np.out === undefined) return ONE_ME + ' Saját lakó akkor választható, ha az országos pálya véget ért.';
    if (x.c === 'fic-me') { const no = grownBad(S, x.r, w.day, 'Saját lakónak csak nagykorú lakó választható.'); if (no) return no; const p = S.r[x.r].pid; if (p !== undefined && us.ppl.a[p]?.dead !== undefined) return 'Nincs ilyen élő, névvel követett lakó.'; S.me = x.r; S.my = { e: [...EVEN], l: [slotDay(x.r, w.day), '', 0, 0] }; delete S.re; delete S.ask; markMe(w, S); askMe(w, S); return null; } // a félév körét a lakó már megkapta a szimulációtól
    const n = text(x.n); if (x.sx !== 0 && x.sx !== 1) return 'Hibás adat.'; if (!Number.isInteger(x.b) || x.b > w.day || !within(ageOf(x, w.day), NEW_AGE[0], NEW_AGE[1])) return `Új saját lakó ${NEW_AGE[0]} és ${NEW_AGE[1]} éves kor között lehet.`; const no = personBad(S, n); if (no) return no;
    const end = safely(c, (c) => { const i = c.town!.newResident!(c, 'me', { b: x.b, sx: x.sx, n, loc: -1, st: 'a' }); if (i === null) return 'A település névsora megtelt; meglévő lakót lehet választani.'; c.S.me = i; c.S.my = { e: [...EVEN] }; delete c.S.re; delete c.S.ask; return null; }); if (end === null) markMe(w, S); return end;
  }
  const m = mine(S); if (typeof m === 'string') return m; const { i, r } = m;
  switch (x.c) {
    case 'fic-effort': { const e = [x.work, x.study, x.ties, x.town, x.camp]; if (!e.every((v) => whole(v, 0, UNITS)) || e.reduce((a, b) => a + b, 0) > UNITS) return `Hetente összesen ${UNITS} egész időegység osztható be.`; (S.my ??= { e }).e = e.map((v) => v + 0); return null; } // a −0 is egész szám: az állapotban 0 áll
    case 'fic-run': return runFor(w, c, i, r, x.of);
    case 'fic-quit': return quit(w, c, i);
    case 'fic-vote': return vote(c, i, x.i, x.yes);
    case 'fic-choose': return choose(w, S, x.i);
    case 'fic-found': return safely(c, (c) => {
      const S = c.S, r = S.r[i], no = mayHold(S, i, 'firm', c.day); if (no) return no; if (!whole(x.s, 0, 5)) return 'Ismeretlen ágazat.'; if (r.loc >= 0 || r.st !== 'a') return 'Céget helyben élő, nem tanuló és nem nyugdíjas lakó alapíthat.'; if (keys(S.b).length >= FCAPS.firms) return 'A település cégjegyzéke megtelt.';
      const need = OWN_MIN * ENTRY_COST[x.s]; if (!within(x.k, need, 1e9)) return `Ebben az ágazatban legalább ${num(need, 0)} ezer dollár saját tőke kell.`; if (x.k > r.w) return 'Nincs ekkora vagyonod.'; const n = text(x.n) || firmName(c, x.s, 'me/' + S.nb, i), bad = firmBad(c, n); if (bad) return bad;
      const gap = gapsOf(S)[x.s], b = addFirm(c, { n, s: x.s, own: [[i, 1]], k: r4(x.k) }); if (b === null) return 'A cég nem alapítható meg.'; ficLog(S, { d: c.day, k: 'firm.new', t: `Új cég: ${n}; alapító: {r0}.`, why: [`saját tőke ${num(x.k, 0)} ezer dollár`, `névvel követett cég által ki nem szolgált kereslet ${pct(gap, 0)}`], r: [i], b: [b], wt: 0.42, src: 'user' }); return null;
    });
    case 'fic-sell': return safely(c, (c) => {
      // a megkínált rész a gazdátlan hányadok útján kel el (S.due): a vevőt, az árat és a havi esélyt a gazdasági lépés adja, a vételár a lakóé
      const S = c.S, r = S.r[i], f = Object.hasOwn(S.b, x.b) ? S.b[x.b] : undefined, q = f?.o.find((o) => o[0] === i)?.[1]; if (!f || q === undefined) return 'Ebben a cégben nincs tulajdonrészed.'; f.o = f.o.filter((o) => o[0] !== i); const out = f.o.find((o) => o[0] === 'x'); if (out) out[1] = r4(out[1] + q); else f.o.push(['x', q]);
      const D = (S.due ??= { s: [], o: [] }); D.s.push([x.b, q]); D.o.push([x.b, q, i]); if (r.j === x.b) delete r.j; station(r, c.day, 'Z', x.b); ficLog(S, { d: c.day, k: 'firm.sale', t: `Eladásra kínált tulajdonrész: ${f.n}; eladó: {r0}.`, why: [`a megkínált hányad ${pct(q, 0)}`], r: [i], b: [x.b], wt: 0.25, src: 'user' }); return null;
    });
    case 'fic-meet': return safely(c, (c) => {
      const S = c.S, my = (S.my ??= { e: [...EVEN] }), month = dayOf(c.y, c.m, 1), no = grownBad(S, x.r, c.day, 'Csak nagykorú lakóval lehet találkozni.'); if (no) return no; const a = S.r[i], b = S.r[x.r]; if (x.r === i) return 'Más lakót kell választani.'; if (a.loc !== b.loc) return 'Csak azonos helyen élő lakóval lehet találkozni.'; if (my.t === month) return 'Ebben a hónapban már volt ilyen találkozó.';
      let d = 0; for (let k = 0; k < TRAITS.length; k++) d += Math.abs(trait(c.us, a, k) - trait(c.us, b, k)) / TRAITS.length; const v = getTie(S, i, x.r); tie(S, i, x.r, v + MEET.rate * (MEET.mid + MEET.like * (1 - 2 * d) - v)); if (!S.t[tieKey(i, x.r)]) return `A kapcsolatok száma elérte a korlátot (${FCAPS.per} fejenként).`; my.t = month; return null;
    });
    case 'fic-study': return safely(c, (c) => {
      // kétéves képzés munka mellett, négyéves nappali: a diploma esélyét a havi lépés a szokásos képlettel dönti el
      const S = c.S, r = S.r[i]; if (x.y !== 2 && x.y !== 4) return 'A képzés két- vagy négyéves lehet.'; if (r.st !== 'a' || r.until !== undefined) return 'Most nem kezdhető képzés (iskolás, tanuló vagy nyugdíjas lakó).'; if (r.edu === 0) return 'Előbb a középiskolát kell befejezni.';
      if (r.edu > (x.y === 4 ? 2 : 3)) return 'Ennél a végzettségnél ez a képzés már nem ad új fokozatot.'; if (x.y === 4 && hasRole(S, i)) return 'Közéleti szerep mellett nappali képzés nem kezdhető.'; r.until = x.y === 4 ? dayOf(c.y + 4, 6, 30) : dayOf(c.y + 2, c.m, 1); if (x.y === 4) { r.st = 'u'; delete r.j; } return null;
    });
    case 'fic-move': return safely(c, (c) => {
      const S = c.S, r = S.r[i], to = x.loc; if (to !== -1 && (!whole(to, 0, Math.min(placeCount(), placeTierCount(1)) - 1) || placeIsOverlay(to))) return 'Az úti cél a település (−1) vagy egy nagyváros lehet.'; if (r.loc === to) return 'Már ott élsz.'; if (r.st === 'u') return 'A tanulmányok végéig nem lehet elköltözni.';
      const g = household(S, i, c.day); if (g.some((k) => hasRole(S, k) || S.r[k].run !== undefined)) return 'Tisztség, jelöltség vagy listatagság mellett a háztartás nem költözhet el.'; if (g.some((k) => S.r[k].pid !== undefined && inRace(c.us, S.r[k].pid!))) return 'A háztartás egyik tagjának versenye még nem zárult le, vagy hivatalba lépésre vár.'; const away = to >= 0;
      for (const k of g) { const p = S.r[k]; p.loc = to; if (away) { p.ls = c.day; delete p.own; } else delete p.ls; delete p.j; delete p.sc; if (ageOf(p, c.day) >= ADULT) station(p, c.day, away ? 'M' : 'H', away ? String(to) : undefined); }
      ficLog(S, { d: c.day, k: away ? 'move' : 'back', t: `{r0}${g.length > 1 ? ' és háztartása' : ''} ${away ? 'elköltözött a településről' : 'hazatért a településre'}.`, why: [`életkora ${ageOf(r, c.day)} év`, `helyi munkanélküliség ${pct(S.e.un)}`], r: [i], wt: 0.15 + r.kn, src: 'user' }); return null;
    });
    case 'fic-list': return safely(c, (c) => {
      const S = c.S, r = S.r[i], n = text(x.n), no = mayHold(S, i, 'list', c.day); if (no) return no; if (r.loc >= 0 || r.ek) return 'Listát helyben élő, településen túli tisztséget nem viselő lakó alapíthat.'; if (S.mv.length >= FCAPS.lists) return `A településen legfeljebb ${FCAPS.lists} helyi lista működhet.`; if (listed(S, i)) return 'Már tagja vagy egy helyi listának.'; if (!S.g.x) return 'A település közélete még nem indult el.';
      const bad = nameBad(c, n); if (bad) return bad; if (S.mv.some((m) => m.n === n) || c.us.par.some((p) => p.n === n || p.s === n)) return 'Ez a név már foglalt.'; const pos = posOf(c.us, r), free = (k: Rid): boolean => S.r[k].loc < 0 && !S.r[k].ek && !listed(S, k) && mayHold(S, k, 'list', c.day) === null;
      const M = tiesOf(S, i).filter(([k, t]) => t[1] >= L_TIE && S.r[k] && free(k) && posDist(pos, posOf(c.us, S.r[k])) <= L_AGREE).map((t) => t[0]).slice(0, L_MAX - 1); if (M.length < L_TIES) return `Listához legalább ${L_TIES} egyetértő, erős kapcsolat kell; most ${M.length} van.`;
      // a lista iránya a tagok átlaga, az alapító kétszeres súllyal (a negyedévi lépés ugyanígy frissíti)
      const all = [i, i, ...M], q = [0, 1, 2, 3].map((k) => r4(all.reduce((s, j) => s + posOf(c.us, S.r[j])[k], 0) / all.length)), mv: Movement = { i: S.g.x.nl++, n, h: i, pos: q, m: [i, ...M], since: c.day, w: 0 }; S.mv.push(mv); S.c['list.new'] = (S.c['list.new'] ?? 0) + 1;
      ficLog(S, { d: c.day, k: 'list', t: `{r0} helyi listát alapított: ${n}.`, why: [`${M.length} egyetértő kapcsolat, mindegyik legalább ${num(L_TIE, 2)} erősségű`], r: [i], wt: 0.55, src: 'user' }); return null;
    });
  }
  return 'Ismeretlen parancs.';
}
/** Szerepel-e a motor le nem zárt versenyében (az előválasztáson kiesett jelölt a verseny végéig számít), vagy hivatalba lépésre vár: a motor ilyenkor nem engedi a lakóhely változását. */
const inRace = (us: UsState, p: Pid): boolean => us.nx.some((e) => e.h === p) || us.el.races.some((q) => q.stg !== 'done' && q.c.some((x) => x.p === p && x.out === undefined)) || us.el.nom.some((n) => n.stg !== 'done' && n.c.some((x) => x.p === p && x.out === undefined));
const listed = (S: FicState, i: Rid): boolean => S.mv.some((m) => m.h === i || m.m.includes(i));
/** Kapcsolat írása; a nagykorúvá válás napja megmarad, új kapcsolatnál pótlódik. */
function tie(S: FicState, a: Rid, b: Rid, v: number): void { setTie(S, a, b, v, undefined, S.t[tieKey(a, b)]?.[2] ?? Math.max(adultDay(S.r[a]), adultDay(S.r[b]))); }
const firmBad = (c: Ctx, n: string): string | null => nameBad(c, n) ?? (keys(c.S.b).some((b) => c.S.b[b].n === n) || castOf(c.S.id).firm.some((f) => f[1] === n) ? 'Már van ilyen nevű cég.' : null);
/**
 * Indulás: települési tisztségre a település jelentkezési szabályai, azon túl a híd szerint; a saját, motorbeli tisztségre ugyanez a parancs jelenti be az újraindulást. A híd néhány elutasítása már az állapotba írna
 * (betelt versenytár, foglalt név), ezért ezeket itt előre kizárjuk.
 */
function runFor(w: World, c: Ctx, i: Rid, r: Res, of: string): string | null {
  const S = c.S, us = c.us; if (typeof of !== 'string') return 'Ismeretlen tisztség.'; if (r.st === 's' || r.st === 'u') return 'Tanulmányok mellett nem lehet indulni.'; if (r.pid === undefined && isRealName(r.n)) return 'A lakó nem vállalhat közéleti pályát.';
  // a megyei testület helyeinek nincs külön sora a motorban (csak a versenyüknek és a betöltőjüknek), ezért ezeket a testület mérete igazolja
  if (Object.hasOwn(S.of, of)) return declare(c, i, of); if (of !== 'P') { let ok = false; try { const o = parseOffice(of); ok = exists(us, of) || (o.k === 'CB' && (o.seat ?? -1) < bodySeats('CB', o.i).n); } catch { ok = false; } if (!ok) return 'Ismeretlen tisztség.'; if (!raceOf(us, of) && us.el.races.length >= CAPS.races) return 'Ez a verseny most nem követhető.'; }
  return enterRace(w, S, i, of);
}
/** Visszalépés: települési jelöltségtől a jelentkezés zárásáig, a motor versenyétől és a párt felkérésétől a híd szabályai szerint. */
function quit(w: World, c: Ctx, i: Rid): string | null {
  const S = c.S, of = keys(S.cd).find((o) => S.cd[o].some((k) => k.r === i)); if (of === undefined) return quitRace(w, S, i); if (!S.cal.some((x) => x[1] === 'gen' && x[2] === 'P|' + of && x[0] >= c.day)) return 'A jelentkezés már lezárult; visszalépni addig lehetett.';
  S.cd[of] = S.cd[of].filter((k) => k.r !== i); if (!S.cd[of].length) delete S.cd[of]; ficLog(S, { d: c.day, k: 'run', t: `{r0} visszalépett a jelöltségtől: ${officeHu(of)}.`, why: [`${S.cd[of]?.length ?? 0} jelölt maradt erre a tisztségre`], r: [i], wt: 0.25, src: 'user' }); return null;
}
/** Testületi szavazat előre: a tag (tanács, iskolaszék) vagy a polgármester döntése egy napirendi ügyről; a következő ilyen tárgyú szavazáson érvényes. */
function vote(c: Ctx, i: Rid, k: string, yes: unknown): string | null {
  const S = c.S, seat = keys(S.of).find((o) => S.of[o].h === i && ELECTED.includes(o) && o !== 'FJ'); if (!seat) return 'Szavazni csak a tanács, az iskolaszék tagja vagy a polgármester tud.'; if (yes !== 0 && yes !== 1) return 'A szavazat igen vagy nem lehet.'; const body = seat[1] === 'S' ? 'board' : 'council';
  if (!(k === 'budget' && body === 'council') && !agenda(c).some((x) => x.k === k && x.body === body)) return 'Ilyen ügy nincs a testületed előtt.'; const my = (S.my ??= { e: [...EVEN] }); (my.v ??= {})[k] = yes; return null;
}

// ---------------------------------------------------------------- homokozó
function sandbox(w: World, S: FicState, x: FicCommand): string | null {
  const no = safely(ctxLive(w, S), (c) => {
    const S = c.S, box = (t: string, why: string, r: Rid[] = [], b: Fid[] = []): null => { S.sb = 1; ficLog(S, { d: c.day, k: 'box', t: 'Homokozó: ' + t, why: [why], ...(r.length ? { r } : {}), ...(b.length ? { b } : {}), wt: 0.35, src: 'user' }); return null; };
    switch (x.c) {
      case 'sb-fic-seat': {
        if (typeof x.of !== 'string' || !Object.hasOwn(S.of, x.of)) return 'Ismeretlen települési tisztség.'; const bad = mayHold(S, x.r, 'office', c.day); if (bad) return bad; const r = S.r[x.r], s = S.of[x.of], fixed = ELECTED.includes(x.of); if (s.h === x.r) return 'Ezt a tisztséget már ő viseli.'; if (r.ek) return 'Településen túli tisztség mellett nem viselhet települési tisztséget.';
        if (r.st === 's' || r.st === 'u') return 'Tanuló nem ültethető tisztségbe.'; if (x.of === 'FJ' && r.edu < 3) return 'A bírói tisztséghez főiskolai vagy egyetemi végzettség kell.'; setSeat(c, x.of, x.r, 'user', fixed ? s.until : 0); return box(`{r0} új tisztsége: ${officeHu(x.of)}.`, `életkora ${ageOf(r, c.day)} év`, [x.r]);
      }
      case 'sb-fic-tax': { if (!within(x.v, BOX.tax[0], BOX.tax[1])) return `Az ingatlanadó kulcsa ${pct(BOX.tax[0], 1)} és ${pct(BOX.tax[1], 1)} között állítható.`; const old = S.g.tau; S.g.tau = Math.round(x.v * 1e5) / 1e5; return box('módosult az ingatlanadó kulcsa.', `${pct(old, 2)} helyett ${pct(S.g.tau, 2)}`); }
      case 'sb-fic-share': {
        const v = x.v; if (!Array.isArray(v) || v.length !== S.g.sp.length || !v.every((q) => within(q, BOX.share, 1)) || Math.abs(v.reduce((a, b) => a + b, 0) - 1) > 1e-3) return `${S.g.sp.length} arány kell, mindegyik legalább ${pct(BOX.share, 0)}, összegük 100%.`;
        S.g.sp = v.map(r4); let rest = 1; for (let k = 1; k < v.length; k++) rest -= S.g.sp[k]; S.g.sp[0] = r4(rest); return box('módosultak a működési kiadás arányai.', 'rendőrség, utak, közösségi terek, igazgatás: ' + S.g.sp.map((q) => pct(q, 0)).join(', '));
      }
      case 'sb-fic-school': { if (!within(x.v, BOX.school[0], BOX.school[1])) return `A helyi iskolaadó a nyitó szint ${pct(BOX.school[0], 0)}-a és ${pct(BOX.school[1], 0)}-a között állítható.`; const old = S.s[0]?.lv ?? 1; for (const s of S.s) s.lv = r4(x.v); return box('módosult az iskolák helyi pénze.', `a nyitó szint ${pct(old, 0)}-a helyett ${pct(x.v, 0)}-a`); }
      case 'sb-fic-firm': return boxFirm(c, x, box);
      case 'sb-fic-wealth': {
        const L = typeof x.h === 'string' ? idsOf(S.r).filter((i) => S.r[i].fam === x.h && ageOf(S.r[i], c.day) >= ADULT) : []; if (!L.length) return 'Ennek a családnak nincs élő, nagykorú tagja.'; if (!within(x.v, 0, BOX.wealth)) return `A családi vagyon 0 és ${num(BOX.wealth, 0)} ezer dollár közé eshet.`;
        const pos = (i: Rid): number => Math.max(0, S.r[i].w), old = L.reduce((s, i) => s + S.r[i].w, 0), sum = L.reduce((s, i) => s + pos(i), 0); let left = r4(x.v); L.forEach((i, k) => { const v = k === L.length - 1 ? left : r4(sum > 0 ? (x.v * pos(i)) / sum : x.v / L.length); S.r[i].w = Math.max(0, r4(v)); left = r4(left - v); });
        return box('{r0} családjának vagyona módosult.', `${num(old, 0)} helyett ${num(x.v, 0)} ezer dollár, ${L.length} nagykorú tagnál`, [L[0]]);
      }
      case 'sb-fic-tie': {
        const bad = mayHold(S, x.a, 'job', c.day) ?? mayHold(S, x.b, 'job', c.day); if (bad) return 'Kapcsolat csak két élő, nagykorú lakó között állítható. ' + bad; if (x.a === x.b) return 'Két különböző lakó kell.'; if (!within(x.v, -1, 1)) return 'A kapcsolat erőssége −1 és 1 között lehet.'; if (S.r[x.a].pr === x.b || tieKinds(S, x.a, x.b).includes('p')) return 'Párkapcsolat erőssége nem állítható.';
        const old = getTie(S, x.a, x.b), v = r4(x.v); tie(S, x.a, x.b, v); if (getTie(S, x.a, x.b) !== v) return `A kapcsolatok száma elérte a korlátot (${FCAPS.per} fejenként).`; return box('{r0} és {r1} kapcsolata módosult.', `erőssége ${num(old, 2)} helyett ${num(v, 2)}`, [x.a, x.b]);
      }
      case 'sb-fic-permit': { if (!within(x.v, BOX.permit[0], BOX.permit[1])) return `Az építési engedélyek szorzója ${num(BOX.permit[0])} és ${num(BOX.permit[1])} között állítható.`; const old = S.g.ord[0] ?? 1; S.g.ord[0] = r4(x.v); return box('módosult az építési engedélyek száma.', `a szokásos ${pct(old, 0)}-a helyett ${pct(x.v, 0)}-a`); }
    }
    return 'Ismeretlen parancs.';
  });
  if (no === null) usOf(w).sb = 1; return no;
}
function boxFirm(c: Ctx, x: Extract<FicCommand, { c: 'sb-fic-firm' }>, box: (t: string, why: string, r?: Rid[], b?: Fid[]) => null): string | null {
  const S = c.S;
  if (x.do === 'new') {
    if (!whole(x.s, 0, 5)) return 'Ismeretlen ágazat.'; const s = x.s as Sector, own: Rid | 'x' = x.r ?? 'x', ec = ENTRY_COST[s]; if (own !== 'x') { const bad = mayHold(S, own, 'firm', c.day); if (bad) return bad; } if (!within(x.k, OWN_MIN * ec, BOX.cap[1] * ec)) return `A saját tőke ${num(OWN_MIN * ec, 0)} és ${num(BOX.cap[1] * ec, 0)} ezer dollár közé eshet.`;
    if (keys(S.b).length >= FCAPS.firms) return 'A település cégjegyzéke megtelt.'; if (own !== 'x' && S.r[own].w < x.k) return 'A tulajdonosnak nincs ekkora vagyona.'; const n = text(x.n) || firmName(c, s, 'box/' + S.nb, own), bad = firmBad(c, n); if (bad) return bad;
    const b = addFirm(c, { n, s, own: [[own, 1]], k: r4(x.k) }); return b === null ? 'A cég nem alapítható meg.' : box(`új cég: ${n}.`, `saját tőke ${num(x.k, 0)} ezer dollár`, own === 'x' ? [] : [own], [b]);
  }
  const b = x.b, f = b !== undefined && Object.hasOwn(S.b, b) ? S.b[b] : undefined; if (!f || b === undefined) return 'Nincs ilyen cég.';
  if (x.do === 'close') { const n = f.n; closeFirm(c, b, ['1 homokozó-beavatkozás döntött a megszűnéséről']); return box(`megszűnt cég: ${n}.`, `létszáma ${num(f.e, 0)} fő volt`); }
  if (x.do === 'cap') { const ec = ENTRY_COST[f.s]; if (!within(x.k, BOX.cap[0] * ec, BOX.cap[1] * ec)) return `A cég tőkéje ${num(BOX.cap[0] * ec, 0)} és ${num(BOX.cap[1] * ec, 0)} ezer dollár közé eshet.`; const old = f.k; f.k = r4(x.k); S.c[MONEY.xin] = r4((S.c[MONEY.xin] ?? 0) + f.k - old); return box(`módosult egy cég tőkéje: ${f.n}.`, `${num(old, 0)} helyett ${num(f.k, 0)} ezer dollár`, [], [b]); }
  if (x.do !== 'give') return 'Ismeretlen művelet.'; const r = x.r ?? '', bad = mayHold(S, r, 'firm', c.day); if (bad) return bad; if (f.o.length === 1 && f.o[0][0] === r) return 'A cég már az övé.';
  for (const [i] of f.o) if (i !== 'x' && i !== r && S.r[i]) { if (S.r[i].j === b) delete S.r[i].j; station(S.r[i], c.day, 'Z', b); } if (!f.o.some((o) => o[0] === r)) station(S.r[r], c.day, 'B', b); f.o = [[r, 1]];
  // a cég folyamatban lévő eladása tárgytalan
  if (S.due) { S.due.s = S.due.s.filter((q) => q[0] !== b); S.due.o = S.due.o.filter((q) => q[0] !== b); } for (const k of keys(S.c)) if (k === 'es:' + b || k === 'eq:' + b || k.startsWith(`ow:${b}:`)) delete S.c[k];
  const p = S.r[r]; if (p.loc < 0 && p.st === 'a' && f.loc < 0 && !(p.j !== undefined && S.b[p.j])) p.j = b; return box(`új tulajdonos: ${f.n}; {r0}.`, 'a megkapott hányad 100%', [r], [b]);
}

// ---------------------------------------------------------------- belépési pont
/** A fiktív település egy parancsa. `null` = kész, különben magyar szöveg és változatlan állapot. */
export function fictionExec(w: World, c: FicCommand): string | null {
  const S = live(w); if (!S) return 'Ebben a világban nincs kitalált település.'; if (!c || typeof c.c !== 'string') return 'Ismeretlen parancs.'; return asHandler(() => (c.c.startsWith('sb-fic-') ? sandbox(w, S, c) : career(w, S, c)));
}
/** Egy úti cél neve a felülethez. */
export const placeHu = (loc: number): string => (loc < 0 ? 'a település' : placeNames()[loc]);
