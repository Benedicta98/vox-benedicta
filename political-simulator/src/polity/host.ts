/**
 * A játszott ország a közös rendszerváltó motorban: NÉZET a teljes modellről.
 *
 * A motor (regime.ts, contest.ts, court.ts) egyetlen szabálykészletet ismer, mind a 197 országra. A játszott ország politikája a `w.nation` teljes modelljében fut, ezért a motor ott egy ideiglenes,
 * ország alakú nézetet kap (`viewOf`): a `Country` mezői élő adatból. A nézet az `eco`, `demo`, `inst`, `lever`, `pol` tárgyait és a pártok profilját KÖZÖSEN használja az országsorral: azokba írni valódi írás.
 * A nézet saját mezőit (sima értékek, pártsorok, a hatalmi kör személyei) a motor írása után a lezárás viszi vissza (`settlePlain`); ami politikai tett (hatalomátvétel, megnyitás, új vezető), azt a végrehajtó
 * függvények TETTKÉNT jegyzik fel (`act`), és a `politics/turning.ts: settle` teszi valódi eseménnyé. A lezárás soha nem dönt, és nincs benne esély.
 *
 * A VARRAT: `hostOf(w)`. Amíg zárva van (most minden világban zárva van), a játszott ország a régi folyamatos képlettel megy (regime.ts: follow), és egyetlen új mező sem keletkezik. Teszt az `openSeam`-mel nyithatja ki.
 * A mély amerikai modell alatt a varrat mindig zárt.
 */
import type { ActorId, Country, Elite, LightParty, Pol, Power, World } from '../world/types.ts';
import { clamp, dlog } from '../core/dmath.ts';
import { actor, shiftSupport } from '../game/context.ts';
import { usPlay } from '../usa/util.ts';

// —— állandók ——
/** A két modell közös számai (egy helyen, mert a játszott országban és a többiben ugyanaz a szabály): a kormány megítélésének havi megmaradó része és hatása a kormánypártok támogatottságára (world/diplomacy.ts:
 *  foreignPolitics), és a kormányváltás utáni közhangulat-többlet (elect). */
export const MOOD = { keep: 0.965, pull: 0.012, relief: 7 };
/** A két mérce közti átváltás (s3-design.md 5.1 és 4.3): `half`: a hazai elégedettség 50-től mért eltérésének ekkora része számít a közhangulatban (próbafutásokhoz igazított érték, nincs rá dokumentált adat);
 *  `third`: a motor által okozott közhangulat-változás ekkora része kerül a választói csoportok elégedettségébe (számítás: a csoporté évi 0,28-ra, a közhangulat évi 0,84-re halványul, így az összegzett hatás egyenlő). */
export const SCALE = { half: 0.5, third: 1 / 3 };
// —— az állandók vége ——

export type OpenKind = 'opening' | 'restore' | 'revolt' | 'pact' | 'pressed';
/** A motor egy végrehajtott politikai tette a játszott országban. A `Pol` a motor kitalált szereplője (a `circle` tagja): a lezárás teremt belőle valódi szereplőt, és az `embody` köti össze a kettőt. */
export type Act =
  | /** katonai hatalomátvétel; ugyanerre a személyre `seat` is következik, és ha volt külön, választott államfő, `vacant` is */ { k: 'coup'; a: Pol }
  | /** megnyitás; `old`: a régi hatalom pártja, `low`: korlátozott verseny */ { k: 'open'; kind: OpenKind; low: boolean; old?: string }
  | /** új személy a kormány (G) vagy az állam (H) élén; `a.party`: ha van, a jelölő párt */ { k: 'seat'; a: Pol; seat: 'G' | 'H' }
  | /** az államfői tisztség megüresedett */ { k: 'vacant' }
  | /** törés: a dokumentált tisztségviselők távoznak; `seat`: a hatalom birtokosának tisztsége */ { k: 'aside'; seat: 'G' | 'H' }
  | /** a felfüggesztett rend tartósan berendezkedett */ { k: 'entrench' }
  | /** rendkívüli jogrend, ennyi nappal elhalasztott választás */ { k: 'emergency'; days: number }
  | /** megváltozott az államforma vagy a kormányforma; `was`: előtte (constitution.ts: alignForm) */ { k: 'form'; was: [string, string] }
  | /** egy hatalmi tömb vezetője az ellenzékhez állt: `d` támogatottság a `from` pártból a `to` párthoz (a sorokat a motor nem írja át) */ { k: 'defect'; a: Pol; to: string; from: string; d: number };

/** a nézet saját, el nem mentett adatai: a feljegyzett tettek és a kiinduló értékek, amelyekhez a lezárás mér */
interface Own { acts: Act[]; no: number; since: number; sat: number; next: number; sup: Map<string, number>; anti: number; real: () => boolean }
const VIEWS = new WeakMap<object, Own>();
/** a játszott ország nézete-e (közönséges országra, a játszott ország sorára is, hamis) */
export const isView = (c: object): boolean => VIEWS.has(c);
/** egy végrehajtott tett feljegyzése; közönséges országnál nincs hatása */
export function act(c: Country, x: Act): void { VIEWS.get(c)?.acts.push(x); }
/** a nézeten feljegyzett tettek, sorrendben */
export const actsOf = (v: Country): Act[] => VIEWS.get(v)?.acts ?? [];
/** A játszott ország saját véletlenfolyama: így a többi ország ugyanazokat a számokat húzza, akár fut a motor a játszott országban, akár nem. */
export const ownStream = (s: string): string => s + '/own';
export const streamOf = (c: Country, s: string): string => (isView(c) ? ownStream(s) : s);
/** a korrupcióellenes intézmények erejének változása a kezdőnap óta (`policy.anticorr`): a korrupció célértékét csökkenti; máshol nulla */
export const antiOf = (c: Country): number => VIEWS.get(c)?.anti ?? 0;
/** A kormányoldal megnevezése a törésekről szóló szövegekben: ahol dokumentált politikusok vannak (`actor.q`), párt neve nem szerepel (s3-lead.md, D6). */
export const govSide = (c: Country, names: string): string => (VIEWS.get(c)?.real() ? 'a kormányoldal' : `a kormányoldal (${names})`);
/** A motor szövegei a közhangulat értékét „elégedettség”-nek nevezik; a játszott országban az elégedettség a saját választói modellé, ezért a nézeten futó motor bejegyzéseiben az érték a saját nevén szerepel (s3-design.md 5.1). */
export const homeWords = (c: Country, l: string[]): string[] => (!isView(c) ? l : l.map((t) => t.replace(/elégedettség:? (\d+)\/100/g, 'közhangulat az országok közös mércéjén: $1/100').replace(/elégedetlenség \((\d+)\/100\)/g, 'elégedetlenség (közhangulat az országok közös mércéjén: $1/100)')));
/** A mezők, amelyeket a motor a nézeten közvetlenül írhat (zárt lista, tests/host.test.ts őrzi). `carried`: a settlePlain viszi vissza; `acted`: a tettekből következik (turning.ts). */
export const WRITES = {
  carried: ['stability', 'satisfaction', 'nextElection', 'govNo', 'govSince', 'leaderActing', 'headActing', 'parties', 'elite'],
  acted: ['leader', 'leaderQ', 'leaderDoubt', 'head', 'headQ', 'headDoubt'],
} as const;

// ---- a kötések: a kör többi modulja betöltéskor adja meg magát ----
interface Ports { settle?: (w: World, v: Country) => void; mirror?: (w: World, id: ActorId, role: 'G' | 'H', o: { since: number; first: boolean }) => Pol }
/* `var`, kezdőérték nélkül: a modulok körkörösen hivatkoznak egymásra, és a bekötés megelőzheti ennek a fájlnak a kiértékelését */
var PORT: Ports | undefined; // eslint-disable-line no-var
/** politics/turning.ts: a nézet lezárása */
export function bindSettle(f: NonNullable<Ports['settle']>): void { (PORT ??= {}).settle = f; }
/** polity/elite.ts: egy szereplő tükörképe */
export function bindMirror(f: NonNullable<Ports['mirror']>): void { (PORT ??= {}).mirror = f; }

// ---- a hatalom sorszáma ----
const leadNow = (w: World): string => w.nation.government?.parties[0] ?? '';
/** a kiinduló érték: 1, ha a vezető párt a kezdőnap óta kormányoz (ahogy a többi országban), különben 2 */
function firstPower(w: World): Power { const n = w.nation, since = Math.min(n.effect.leadSince ?? n.government?.since ?? w.day, w.day); return { no: since <= w.start ? 1 : 2, since, lead: leadNow(w) }; }
/** A hatalom új birtokosa: a sorszám nő, a megítélés nulláról indul. `relief`: kormányváltás utáni közhangulat-többlet (törésnél nincs: ott a tett hozza a sajátját). */
export function newPower(w: World, lead: string, since = w.day, relief = true): void {
  const p = (w.nation.power ??= firstPower(w)), c = w.countries[w.focus]; p.no++; p.since = since; p.lead = lead; c.lever.mood = 0;
  if (relief) c.mood = clamp((c.mood ?? c.satisfaction) + MOOD.relief, 5, 90);
}
/** A hiányzó mezők pótlása az első hónapban (új játék, régi mentés: visszafelé semmi nem számolódik újra), később a vezető párt váltásának észlelése (ha a kormányalakítás maga már jelezte, nincs teendő). */
export function ensureHost(w: World): void {
  const n = w.nation, c = w.countries[w.focus], P = c.pol;
  if (!n.power) { n.power = firstPower(w); c.mood ??= c.satisfaction;
    if (P) { delete P.gl; /* a régi, minden kormányalakításkor növő sorszámhoz tartozott */ if (c.lastContest === undefined && P.regime < 4 && !P.junta && !P.sus && !P.tr) c.lastContest = c.lastElection; } }
  const lead = leadNow(w); if (lead && n.power.lead !== lead) newPower(w, lead, n.government!.since);
}
/** A kormány megítélésének (elbukott hatalmi kísérlet: −0,6) havi lecsengése és hatása a kormánypártokra, a többi ország képletével; a havi véletlen rész hiányzik, mert a hazai választóknak saját van. */
export function driftMood(w: World): void {
  const c = w.countries[w.focus], n = w.nation; if (!c.lever.mood) return; const m = (c.lever.mood = MOOD.keep * c.lever.mood); for (const p of n.government?.parties ?? []) shiftSupport(n, p, MOOD.pull * m);
}

// ---- a nézet ----
/** A nézet előállítása. A világban semmit nem ír (a hiányzó mezőket az ensureHost pótolja), ezért a felület is bármikor kérheti. */
export function viewOf(w: World): Country {
  const c = w.countries[w.focus], n = w.nation, g = n.government, P = c.pol, pw = n.power ?? firstPower(w), seats: Record<string, number> = {};
  for (const m of n.mps) if (!m.vacant) seats[m.party] = (seats[m.party] ?? 0) + 1;
  const pm = actor(n, g?.pm), hs = actor(n, n.president?.actor), E0 = n.circle, E: Elite = { p: {}, n: E0?.n ?? 1, log: [...(E0?.log ?? [])], s: { ...E0?.s } };
  for (const [id, a] of Object.entries(E0?.p ?? {})) if (a.role === 'B' || a.role === 'X') E.p[id] = { ...a }; // a tömbök vezetői és a körből kikerültek; a tisztségek betöltői a teljes modellből jönnek
  const mirror = (id: ActorId, role: 'G' | 'H', since: number): string => { const q = 'a' + id, was = E0?.p[q]; E.p[q] = PORT!.mirror!(w, id, role, { since: was && was.role === role ? Math.min(was.since, w.day) : Math.min(since, w.day), first: !E0 }); return q; };
  if (pm) E.hog = mirror(pm.id, 'G', pm.since); if (hs) E.hos = hs === pm ? E.hog! : mirror(hs.id, 'H', n.president.since);
  const parties: LightParty[] = []; for (const p of n.parties) if (p.active) { const L = E.p['a' + p.leader];
    parties.push({ id: p.id, name: p.name, short: p.short, color: p.color, seats: seats[p.id] ?? 0, support: n.support[p.id] ?? 0, inGov: !P?.junta && !!g?.parties.includes(p.id), documented: p.real, ...(p.rest ? { rest: 1 as const } : {}), ...(p.ideo ? { ideo: p.ideo } : {}), ...(L ? { leader: L.id } : {}) }); }
  const v: Country = { ...c, parties, govNo: pw.no, govSince: pw.since, satisfaction: c.mood ?? c.satisfaction, elite: E, leader: pm?.name ?? '' };
  delete v.leaderQ; delete v.leaderDoubt; delete v.head; delete v.headQ; delete v.headDoubt; if (pm?.q) v.leaderQ = pm.q; if (hs && hs !== pm) { v.head = hs.name; if (hs.q) v.headQ = hs.q; }
  const an = n.policy.anticorr ?? 0; let real: boolean | undefined;
  VIEWS.set(v, { acts: [], no: v.govNo, since: v.govSince, sat: v.satisfaction, next: v.nextElection, sup: new Map(parties.map((p) => [p.id, p.support])), anti: an - (n.effect['pl0:anticorr'] ?? an), real: () => (real ??= Object.values(n.actors).some((a) => !!a.q)) });
  return v;
}
/** A nézet sima értékeinek visszaírása (zárt lista: WRITES.carried). Nem dönt, nincs benne esély; a tetteket a turning.ts: settle viszi végig. */
export function settlePlain(w: World, v: Country): void {
  const o = VIEWS.get(v)!, c = w.countries[w.focus], n = w.nation, pw = (n.power ??= firstPower(w)), E = v.elite!;
  c.stability = v.stability; if (v.nextElection !== o.next) c.nextElection = v.nextElection;
  for (const k of ['leaderActing', 'headActing'] as const) if (v[k] === undefined) delete c[k]; else c[k] = v[k];
  // a hatalom új birtokosa: a sorszám és a kezdet; ahol nem maradt kormánypárt, a vezető párt üres, így a következő pártkormány új hatalomnak számít
  if (v.govNo !== o.no) { let top: LightParty | undefined; for (const p of v.parties) if (p.inGov && (!top || p.seats > top.seats)) top = p; pw.no = v.govNo; if (!top) pw.lead = ''; }
  if (v.govSince !== o.since) pw.since = v.govSince;
  const d = v.satisfaction - o.sat; c.mood = v.satisfaction;
  if (d) { const q = SCALE.third * d; n.satisfaction = clamp(n.satisfaction + q, 2, 98); for (const g of n.groups) g.sat = clamp(g.sat + q, 2, 98); }
  // támogatottság: csak az arányok változása számít; új pártok felvételekor (megnyitás) a régi sorok közös kicsinyítése nem elmozdulás
  let a = 0, b = 0; const grown = v.parties.some((p) => !o.sup.has(p.id)); if (grown) for (const p of v.parties) { const s = o.sup.get(p.id); if (s !== undefined) { a += s; b += p.support; } }
  const k = grown && a > 0 && b > 0 ? a / b : 1;
  for (const p of v.parties) { const s = o.sup.get(p.id); if (s === undefined || !(s > 0) || !(p.support > 0)) continue; const x = dlog((k * p.support) / s); if (Math.abs(x) > 1e-9) shiftSupport(n, p.id, x); }
  for (const [id, x] of Object.entries(E.p)) if (x.cm && id[0] === 'a') { const A = n.actors[id.slice(1)]; if (A && !A.cm) A.cm = x.cm; } // a személyes elkötelezettség egyszer számolódik
  n.circle = E;
}
/** A motor kitalált szereplőjéből valódi szereplő lett (`id`): a kör ugyanazt a személyt tartja nyilván tovább, ezért a hatalmi kör modellje nem észlel újabb vezetőváltást. A lezárás hívja, a személy beiktatásakor. */
export function embody(w: World, v: Country, a: Pol, id: ActorId): void {
  const E = v.elite!, q = 'a' + id, was = a.id, A = w.nation.actors[id], rc = v.pol?.rc; delete E.p[was]; E.p[q] = { ...a, id: q };
  if (E.hog === was) E.hog = q; if (E.hos === was) E.hos = q; if (rc?.r === was) rc.r = q; if (A && a.cm && a.st && !A.cm) A.cm = [a.cm[0], a.cm[1], a.st[0], a.st[1]];
}
/** Nézet építése, a motor egy részének futtatása rajta, lezárás. Az egyetlen út, amelyen a motor a játszott országba ír. */
export function onView<T>(w: World, f: (v: Country) => T): T {
  ensureHost(w); let v = viewOf(w); const watch = OPEN.get(w)?.watch; if (watch) { const o = VIEWS.get(v)!; v = watch(v); VIEWS.set(v, o); }
  const out = f(v); PORT!.settle!(w, v); return out;
}

// ---- A VARRAT ----
/** CSAK TESZT: a kinyitott világok. A világ tárgyához tartozik, nem a mentéshez: visszatöltött világon újra ki kell nyitni. */
const OPEN = new WeakMap<World, { watch?: (v: Country) => Country }>();
/** CSAK TESZT ÉS MÉRÉS: a motor futtatása a játszott országban is, ebben az egy világban. `watch`: a nézet becsomagolása (például `Proxy`, amely az írásokat figyeli). */
export function openSeam(w: World, o: { watch?: (v: Country) => Country } = {}): void { OPEN.set(w, o); }
export function closeSeam(w: World): void { OPEN.delete(w); }
/** A bekapcsolás helye (s3-design.md 17., 3. szakasz): igazra állítva minden játszott országban a közös motor fut. */
const LIVE = false;
/** A varrat: a játszott országban futtatható-e a közös motor. Zárt varratnál `undefined`; ekkor a régi folyamatos képlet fut. A mély amerikai modell alatt mindig zárt. */
export const hostOf = (w: World): typeof onView | undefined => ((LIVE || OPEN.has(w)) && !usPlay(w) ? onView : undefined);
