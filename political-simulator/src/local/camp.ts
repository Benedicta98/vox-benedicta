/**
 * Helyi kampány az általános önkormányzati választás előtt: pénz, üzenet, személyes jelenlét, helyi média, vita.
 * A játékos és minden vetélytársa ugyanazzal a képlettel számít: a kampány erejéből szorzó lesz a jelölt szavazataira.
 * A kampány hossza, a költségek és a hatások a játék modelljének értékei, nem jogszabályi vagy mért adatok.
 */
import type { LocalCamp, LocalCareer, World } from '../world/types.ts';
import { clamp, clamp01 } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { actor, party, rngOf } from '../game/context.ts';
import { AREAS, NQ, govOf, type Outcome } from './gov.ts';
import { localElectionDay } from './rules.ts';

/** A kampány a szavazás előtti ennyi napban zajlik a játékban (modell). */
export const CAMP_DAYS = 56;
export const CAMP_COST = { media: 400, flyer: 150 };
export interface CampActionDef { id: string; name: string; hint: string; time: number; money: number }
export const CAMP_ACTIONS: CampActionDef[] = [
  { id: 'fund', name: 'Adománygyűjtés', hint: 'Pénzt hoz a kampánykasszába; a helyi szervezet és az ismertség segíti.', time: 1, money: 0 },
  { id: 'door', name: 'Kopogtatás', hint: 'Személyes jelenlét: időbe kerül, pénzbe alig. A hozadéka csökkenő.', time: 1, money: CAMP_COST.flyer },
  { id: 'media', name: 'Helyi média és plakát', hint: 'Hirdetés a helyi lapban, rádióban, közterületen. Pénzbe kerül.', time: 0, money: CAMP_COST.media },
  { id: 'debate', name: 'Jelölti vita', hint: 'Egyszer, a kampány utolsó három hetében. A szónoki képességen és a felkészülésen múlik; rosszul is elsülhet.', time: 2, money: 0 },
];
export const nextLocalDay = (day: number): number => { for (let y = ymd(day).y; ; y++) { const d = localElectionDay(y); if (d !== null && d >= day) return d; } };
/** Tart-e most a kampány, és hány nap van hátra a szavazásig. */
export const campLeft = (w: World): number => { const left = nextLocalDay(w.day) - w.day; return left <= CAMP_DAYS && left > 0 ? left : 0; };
const fresh = (year: number, fund: number): LocalCamp => ({ year, fund, msg: -1, door: 0, media: 0 });
/** A játékos idei kampánya (létrehozza, ha most kezdődik). */
export function campOf(w: World, lc: LocalCareer): LocalCamp { const y = ymd(nextLocalDay(w.day)).y; if (!lc.camp || lc.camp.year !== y) lc.camp = fresh(y, Math.round(300 + 900 * lc.chapter)); return lc.camp; }
/** Mennyire találó az üzenet: a település leggyengébb területe a legjobb téma (csak ott, ahol a település gazdálkodását a játék követi). */
export function msgFit(w: World, town: number, msg: number): number {
  if (msg < 0 || msg >= NQ) return 0; const g = govOf(w.local, town); if (!g) return 0.5; const o = g.q.map((v, k) => ({ v, k })).sort((a, b) => a.v - b.v).findIndex((x) => x.k === msg); return clamp01(1 - o / (NQ - 1));
}
/** A kampány ereje (0–1): személyes jelenlét, média, az üzenet találósága és a vita. Minden jelöltre ugyanez a képlet. */
export const campScore = (w: World, town: number, c: LocalCamp | undefined): number => (!c ? 0 : clamp01(0.42 * (1 - Math.exp(-c.door / 5)) + 0.33 * (1 - Math.exp(-c.media / 4)) + 0.15 * msgFit(w, town, c.msg) + 0.2 * (c.debate ?? 0)));
/** A kampány szorzója a jelölt szavazataira. */
export const campMult = (score: number): number => 0.94 + 0.3 * score;
/** A vetélytársak kampánya a játékos településén. Hetente egyszer lépnek: a pártszervezet erejéből telik pénzre és jelenlétre. */
export function stepRivals(w: World): void {
  const lc = w.player?.local, st = w.local; if (!lc || !st || !campLeft(w)) return; const y = ymd(nextLocalDay(w.day)).y, n = w.nation, r = rngOf(w, 'localcamp');
  if (!st.rivals || st.rivals.year !== y || st.rivals.town !== lc.town) { st.rivals = { town: lc.town, year: y, c: {} }; const body = new Set<string>([...(st.council[lc.town] ?? []).map((x) => x[0]), st.mayor[lc.town] ?? '', ...n.parties.filter((p) => p.active && (n.support[p.id] ?? 0) > 0.04).map((p) => p.id)]); body.delete(''); for (const b of body) st.rivals.c[b] = fresh(y, 0); }
  const g = govOf(st, lc.town), weak = g ? g.q.map((v, k) => ({ v, k })).sort((a, b) => a.v - b.v) : [];
  for (const [b, c] of Object.entries(st.rivals.c)) {
    const org = party(n, b)?.org ?? 0.35, inc = st.mayor[lc.town] === b; c.fund += Math.round(250 + 900 * org);
    if (c.msg < 0) c.msg = weak.length ? weak[inc ? weak.length - 1 - r.int(0, 1) : r.int(0, 1)].k : r.int(0, NQ - 1);
    if (r.bool(0.45 + 0.5 * org)) c.door++; if (c.fund >= CAMP_COST.media && r.bool(0.75)) { c.fund -= CAMP_COST.media; c.media++; }
    if (c.debate === undefined && campLeft(w) <= 14) c.debate = Math.round(clamp(r.n(0.1 * (org - 0.4), 0.45), -1, 1) * 100) / 100;
  }
}
/** Kampánylépés a játékostól. */
export function campAct(w: World, id: string, a: { area?: number } = {}): Outcome {
  const p = w.player, lc = p?.local, no = (text: string): Outcome => ({ ok: false, text }); if (!p || !lc) return no('Ehhez helyi pálya kell.'); const left = campLeft(w); if (!left) return no(`A kampány a szavazás előtti ${CAMP_DAYS} napban zajlik.`); if (!lc.run) return no('Előbb jelentkezz jelöltnek.');
  const c = campOf(w, lc), ok = (text: string): Outcome => { p.log.push({ day: w.day, text }); return { ok: true, text }; };
  if (id === 'msg') { const k = Math.round(a.area ?? -1); if (k < 0 || k >= NQ) return no('Válassz témát.'); c.msg = k; return ok(`A kampányod fő üzenete: ${AREAS[k].name.toLowerCase()}.`); }
  const d = CAMP_ACTIONS.find((x) => x.id === id); if (!d) return no('Nincs ilyen kampánylépés.'); if (p.actions < d.time) return no('Erre a hétre nem maradt időd.'); if (c.fund < d.money) return no(`Ehhez ${d.money} ezer Ft kell a kampánykasszában; most ${c.fund} ezer Ft van.`);
  const r = rngOf(w, 'player');
  if (id === 'debate') { if (lc.run === 'councillor') return no('Vitát a polgármesterjelöltek tartanak.'); if (left > 21) return no('A vitát a kampány utolsó három hetében rendezik.'); if (c.debate !== undefined) return no('A vita már lezajlott.'); }
  p.actions -= d.time; c.fund -= d.money;
  if (id === 'fund') { const got = Math.round((200 + 700 * lc.chapter + 500 * lc.known) * r.range(0.7, 1.3)); c.fund += got; return ok(`Adománygyűjtés: ${got} ezer Ft érkezett a kampánykasszába.`); }
  if (id === 'door') { c.door++; lc.known = clamp01(lc.known + 0.012 * (1 - lc.known)); return ok('Egy hetet kopogtatással töltöttél.'); }
  if (id === 'media') { c.media++; lc.known = clamp01(lc.known + 0.008 * (1 - lc.known)); return ok('Hirdetést vettél a helyi médiában.'); }
  const me = actor(w.nation, p.actor), sk = me?.skills.rhetoric ?? 0.4, x = clamp(r.n(0.9 * (sk - 0.45) + 0.25 * (1 - Math.exp(-c.door / 5)), 0.4), -1, 1); c.debate = Math.round(x * 100) / 100; lc.known = clamp01(lc.known + 0.03);
  return ok(x > 0.25 ? 'A jelölti vitán meggyőzően szerepeltél.' : x < -0.25 ? 'A jelölti vita rosszul sikerült: a vetélytársad szorult helyzetbe hozott.' : 'A jelölti vita kiegyenlített volt.');
}
/** A kampányok szorzói a választás napján: me a játékosé, of(b) egy tömb jelöltjéé. A kampányidőn kívül (időközi választás) semleges. */
export function campFactors(w: World): { me: number; of: (b: string) => number } {
  const lc = w.player?.local, st = w.local, y = ymd(w.day).y; if (!lc || !st) return { me: 1, of: () => 1 };
  const mine = lc.camp?.year === y ? lc.camp : undefined, riv = st.rivals?.year === y && st.rivals.town === lc.town ? st.rivals.c : {};
  return { me: campMult(campScore(w, lc.town, mine)), of: (b) => campMult(campScore(w, lc.town, riv[b])) };
}
