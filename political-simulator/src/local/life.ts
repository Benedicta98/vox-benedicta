/**
 * Önkormányzati élet: időközi választások, képviselő-testületi szavazások, helyi koalíciók és az éves költségvetés elfogadása.
 * Az időközi választás szabályai közül a Nemzeti Választási Iroda tájékoztatójában olvashatók forrással szerepelnek (BY_RULES);
 * ami a törvény szövegének megnyitása nélkül nem volt ellenőrizhető (a kitűzés határideje, a költségvetés el nem fogadásának
 * jogkövetkezményei, a testületi többség szabályai), az a játék modellje, és a felület is annak jelöli.
 */
import type { CouncilVote, LocalBy, LocalByDone, LocalState, TownGov, TownLife, World } from '../world/types.ts';
import { clamp, clamp01 } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { actor, news, rngOf } from '../game/context.ts';
import { castVotes } from '../politics/election.ts';
import { ROWS, fullName, isMixed } from './data.ts';
import { AREAS, CAPITAL_KEY, NQ, defaultSpend, keyOf, townType, type Outcome } from './gov.ts';
import { byContest, byCouncil, capitalIsDocumented, mayorIsDocumented, type ByMe, type ByOut } from './sim.ts';
import { blocLabel, collects, ledKey, recommendations, syncRole, wardRecommendations } from './career.ts';
import { nextLocalDay } from './camp.ts';
import { isSmall, seedOf, smallView } from './small.ts';
import { incompatible, vacateParliamentSeat } from '../career/national.ts';

const NVI = { src: 'Nemzeti Választási Iroda: Időközi helyi önkormányzati választás', url: 'https://www.valasztas.hu/idokozi-helyi-onkormanyzati-valasztas2' };
/** Az időközi választás szabályai. A model: true jelű sor a játék feltevése, nem jogszabály. */
export const BY_RULES = {
  mayor: { text: 'Ha a polgármester megbízatása megszűnik, a helyi választási bizottság (a fővárosban a Fővárosi Választási Bizottság) időközi választást tűz ki.', ...NVI },
  ward: { text: 'A 10 000-nél több lakosú településen a megüresedett egyéni választókerületi mandátumra időközi választást tartanak; a jelöltséghez a kerület választópolgárai 1%-ának ajánlása kell.', ...NVI },
  list: { text: 'A kompenzációs listáról kieső képviselő helyére a listán soron következő jelölt lép, időközi választás nélkül.', ...NVI },
  council: { text: 'Ha a 10 000-nél több lakosú település képviselő-testülete feloszlik vagy feloszlatják, az időközi választáson új testületet és új polgármestert választanak.', ...NVI },
  reg: { v: 34, text: 'A jelöltet legkésőbb a szavazást megelőző 34. napon 16 óráig kell bejelenteni.', ...NVI },
  lag: { v: 100, model: true, text: 'A megüresedés és a szavazás közötti idő a játék modellje: a megüresedést követő 100. nap utáni első vasárnap. Ha addig általános önkormányzati választás lesz, időközi választást a játék nem tart. A kitűzés törvényi határidejét a fejlesztéskor nem tudtuk megnyitni.' },
};
/** A betöltetlen polgármesteri tisztség jelölése a név helyén (a tömb a megüresedés előtti marad az általános választásig vagy az időközi választásig). */
export const VACANT = 'betöltetlen';
const idx = (key: string): number => (key === CAPITAL_KEY ? -1 : +key);
const sunday = (d: number): number => d + ((7 - ((((d + 4) % 7) + 7) % 7)) % 7);
export const lifeOf = (g: TownGov): TownLife => (g.life ??= {});
/** Az üres testületi állapot nem kerül a mentésbe. */
const trim = (g: TownGov): void => { const L = g.life; if (!L) return; if (L.coal && !Object.keys(L.coal).length) delete L.coal; if (L.broke && !Object.keys(L.broke).length) delete L.broke; if (!Object.keys(L).length) delete g.life; };
export const bodyOf = (st: LocalState, i: number): [string, number][] => (i < 0 ? st.capital?.seats ?? [] : st.council[i] ?? []);
export const mayorOf = (st: LocalState, i: number): string => (i < 0 ? st.capital?.bloc ?? '' : st.mayor[i] ?? '');
const placeName = (key: string): string => (key === CAPITAL_KEY ? 'Budapest' : fullName(ROWS[+key]));
const mine = (w: World, key: string): boolean => !!w.player?.local && (keyOf(w.player.local.town) === key || ledKey(w) === key);
const note = (w: World, key: string, text: string): void => { const g = w.local?.gov?.[key]; if (g) { g.log.push({ day: w.day, text }); while (g.log.length > (g.you ? 14 : 11)) g.log.shift(); } };
/** Hír a nagyobb városokról és a játékos településéről. */
const tell = (w: World, key: string, title: string, body: string): void => { const T = isSmall(idx(key)) ? 3 : townType(key); if (T !== 0 && T !== 2 && !mine(w, key)) return; news(w, { topic: 'local', w: T === 0 ? 0.5 : mine(w, key) ? 0.42 : 0.3, title, body, tone: 0 }); };
/** A megüresedés oka: a mentésben rövid kód áll, a szöveg innen való. */
export const WHY_BY: Record<string, string> = { res: 'a polgármester lemondott', fin: 'a polgármester a település pénzügyi helyzete miatt lemondott', crisis: 'a polgármester a település válsága miatt lemondott', dead: 'a polgármester elhunyt', mp: 'a polgármestert országgyűlési képviselővé választották', cres: 'a képviselő lemondott', cmp: 'a képviselőt országgyűlési képviselővé választották', cmayor: 'a képviselőt polgármesterré választották', diss: 'a képviselő-testület a költségvetési holtpont miatt kimondta a feloszlását' };
export const whyText = (code: string): string => WHY_BY[code] ?? code;
export const KIND_BY: Record<LocalBy['kind'], string> = { mayor: 'polgármester-választás', ward: 'egyéni választókerületi választás', council: 'testület- és polgármester-választás' };

/**
 * Megüresedés: a tisztség betöltetlen lesz, és időközi választás következik (a napja a modell szerint).
 * null, ha időközi választás nem tartható (az általános választás előbb lesz, vagy a településen már folyamatban van egy teljes választás).
 */
export function callBy(w: World, key: string, kind: LocalBy['kind'], code: string, ward = -1): LocalBy | null {
  const st = w.local; if (!st) return null; const why = whyText(code), i = idx(key), list = (st.by ??= []), day = sunday(w.day + BY_RULES.lag.v), g = st.gov?.[key], prev = kind === 'ward' ? st.wards[i]?.[ward] ?? '' : mayorOf(st, i);
  if (kind === 'mayor') { if (i < 0) { if (st.capital) st.capital.name = VACANT; } else { st.names[i] = VACANT; if (st.real) delete st.real[i]; } if (g) { lifeOf(g).vacant = w.day; delete g.you; } }
  if (list.some((b) => b.key === key && (b.kind === 'council' || (b.kind === kind && b.ward === ward)))) return null;
  if (nextLocalDay(w.day) <= day) { if (mine(w, key)) note(w, key, `Megüresedés (${why}): az általános választásig időközi választás már nem tartható.`); return null; }
  if (kind === 'council') st.by = list.filter((b) => b.key !== key);
  const b: LocalBy = { key, kind, ward, day, called: w.day, why: code, prev }; st.by!.push(b);
  if (mine(w, key)) note(w, key, `Időközi választás lesz (${ymd(day).y}. ${ymd(day).m}. ${ymd(day).d}.): ${why}.`);
  tell(w, key, `${placeName(key)}: időközi választás lesz`, `${why.charAt(0).toUpperCase() + why.slice(1)}. Az időközi ${KIND_BY[kind]} napja ${ymd(day).y}. ${ymd(day).m}. ${ymd(day).d}. (Szimulált esemény.)`);
  return b;
}
/** A játékos településén kitűzött időközi választások. */
export const bysOf = (w: World, key: string): LocalBy[] => (w.local?.by ?? []).filter((b) => b.key === key);
/** Jelentkezés időközi választásra a saját településen (kind '' = visszalépés). Az ajánlásoknak a 34. napig kell összegyűlniük. */
export function runInBy(w: World, kind: string): Outcome {
  const p = w.player, lc = p?.local, no = (text: string): Outcome => ({ ok: false, text }); if (!p || !lc) return no('Ehhez helyi pálya kell.');
  if (!kind) { if (!lc.byRun) return no('Nem vagy jelölt időközi választáson.'); delete lc.byRun; p.log.push({ day: w.day, text: 'Visszaléptél az időközi választástól.' }); return { ok: true, text: 'Visszaléptél.' }; }
  const b = bysOf(w, keyOf(lc.town)).find((x) => (kind === 'ward' ? x.kind === 'ward' : x.kind !== 'ward')); if (!b) return no('A településeden nincs ilyen időközi választás kitűzve.');
  if (w.day > b.day - BY_RULES.reg.v) return no('A jelöltek bejelentésének határideje lejárt.'); if (lc.office === 'mayor' || lc.office === 'capital') return no(b.kind === 'council' ? 'Hivatalban lévő polgármesterként külön jelentkezés nélkül indulsz.' : 'Polgármesterként nem indulhatsz.');
  if (kind === 'ward' && lc.office === 'councillor') return no('Már képviselő vagy.'); if (kind === 'ward') lc.ward = b.ward;
  lc.byRun = { kind: kind === 'ward' ? 'ward' : 'mayor', day: b.day }; const text = `Jelentkeztél az időközi választásra: ${kind === 'ward' ? `képviselőjelölt a ${b.ward + 1}. választókerületben` : 'polgármesterjelölt'}.`; p.log.push({ day: w.day, text }); return { ok: true, text };
}
const needBy = (w: World, kind: 'mayor' | 'ward'): { got: number; need: number } => { const lc = w.player!.local!; return kind === 'ward' ? { got: collects(lc, lc.town, true), need: wardRecommendations(lc.town) } : { got: collects(lc, lc.town), need: recommendations(lc.town) }; };
export const byNeed = needBy;

/** Az időközi választás megtartása: az eredmény a helyi választási modellből következik. */
function holdBy(w: World, b: LocalBy, listCons: Record<string, number>[]): void {
  const st = w.local!, i = idx(b.key), r = rngOf(w, 'localby'), g = st.gov?.[b.key], p = w.player, lc = p?.local, here = !!lc && mine(w, b.key), year = ymd(w.day).y, pool = poolOf('HUN');
  const led = here && (lc!.office === 'mayor' || lc!.office === 'capital'), cand = here && lc!.byRun?.reg && lc!.byRun.day === b.day && (b.kind === 'ward') === (lc!.byRun.kind === 'ward');
  const me: ByMe | undefined = cand || (led && b.kind === 'council') ? { bloc: lc!.bloc, known: lc!.known, chapter: lc!.chapter, inc: led } : undefined, name = (): string => makeName(r, pool, r.bool(0.28) ? 1 : 0);
  let out: ByOut, who = '';
  if (b.kind === 'ward') { out = byContest(w, r, listCons, i, b.ward, b.prev, me); const ws = (st.wards[i] ??= []), old = ws[b.ward] ?? b.prev; ws[b.ward] = out.win; if (old !== out.win) { const m = new Map(st.council[i] ?? []); m.set(old, (m.get(old) ?? 1) - 1); m.set(out.win, (m.get(out.win) ?? 0) + 1); st.council[i] = [...m.entries()].filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)); } }
  else {
    if (b.kind === 'council' && i >= 0 && isMixed(ROWS[i])) { const c = byCouncil(w, r, listCons, i, me); st.wards[i] = c.wards; st.council[i] = c.council; out = c.mayor; if (g) { const L = lifeOf(g); delete L.coal; delete L.fy; delete L.forced; } } else out = byContest(w, r, listCons, i, -1, b.prev, me);
    who = out.me?.won ? actor(w.nation, p!.actor)?.name ?? '' : led && b.kind === 'council' ? name() : b.kind === 'council' && out.win === b.prev && i >= 0 && st.names[i] ? st.names[i] : name();
    if (i < 0) { if (st.capital) st.capital = { ...st.capital, bloc: out.win, name: who, share: out.share, since: year }; } else { st.mayor[i] = out.win; st.names[i] = who; st.since[i] = year; st.share[i] = out.share; if (st.real) delete st.real[i]; }
    if (g) { delete lifeOf(g).vacant; delete g.you; }
  }
  // a játékos eredménye
  if (here && lc && p && (me || cand)) {
    const res = out.me!, town = placeName(b.key); delete lc.byRun; let text = '';
    if (b.kind === 'ward') { if (res.won) { lc.office = 'councillor'; lc.via = 'ward'; lc.since = w.day; lc.terms++; text = `Megnyerted az időközi választást a ${b.ward + 1}. választókerületben (${Math.round(res.share / 10)}%): önkormányzati képviselő lettél.`; } else text = `Az időközi választáson a ${res.place}. helyen végeztél (${Math.round(res.share / 10)}%).`; }
    else if (res.won) { const was = lc.office; lc.office = i < 0 ? 'capital' : 'mayor'; if (!led) { lc.since = w.day; lc.terms++; } if (g) g.you = true; text = led ? `Az időközi választáson újraválasztottak ${town} polgármesterévé (${Math.round(res.share / 10)}%).` : `Megnyerted az időközi választást: ${town} polgármestere lettél (${Math.round(res.share / 10)}%).`; if (was === 'councillor' && lc.via === 'ward') callBy(w, b.key, 'ward', 'cmayor', lc.ward); }
    else { if (led) lc.office = ''; text = `Az időközi polgármester-választáson a ${res.place}. helyen végeztél (${Math.round(res.share / 10)}%).${led ? ' Elveszítetted a tisztségedet.' : ''}`; }
    if (lc.office && p.nat?.mp && incompatible(w.day)) { const k = w.nation.mps.findIndex((m) => m.actor === p.actor); if (k >= 0) { vacateParliamentSeat(w, k, 'helyi önkormányzati tisztsége miatt (összeférhetetlenség) megvált a mandátumától'); text += ' Az új helyi megbízatásod összeférhetetlen a képviselői mandátummal, ezért az megszűnt.'; } }
    p.log.push({ day: w.day, text }); p.inbox++; syncRole(w);
  }
  const done: LocalByDone = { ...b, win: out.win, name: who, race: out.race }; if (out.me && here) done.you = out.me; (st.byDone ??= []).push(done); while (st.byDone.length > 6 && !(st.byDone[0].you && st.byDone.length <= 12)) st.byDone.shift();
  const wl = blocLabel(w, out.win), txt = b.kind === 'ward' ? `A ${b.ward + 1}. választókerület új képviselője: ${wl} jelöltje (${Math.round(out.share / 10)}%).` : `Az új polgármester ${who} (${wl}), a szavazatok ${Math.round(out.share / 10)} százalékával.`;
  note(w, b.key, `Időközi választás: ${b.kind === 'ward' ? txt : `az új polgármester ${who} (${wl}, ${Math.round(out.share / 10)}%).`}`); tell(w, b.key, `${placeName(b.key)}: időközi választás`, `${txt} Az ok: ${whyText(b.why)}. (Szimulált választás.)`);
}

// --- Testület, koalíció, szavazás ---
/** Egy tömb viszonya a polgármesterhez koalíció nélkül (0–1): az országos szembenállás és a helyi csoportok függetlensége szerint. Modellfeltevés. */
function baseStance(w: World, key: string, b: string): number {
  const st = w.local!, n = w.nation, m = mayorOf(st, idx(key)), isP = (x: string): boolean => n.parties.some((p) => p.id === x && p.active), gov = new Set(n.government?.parties ?? []); if (b === m) return 1;
  const br = st.gov?.[key]?.life?.broke?.[b], pen = br !== undefined && w.day - br < 365 ? 0.2 : 0; return (!isP(m) ? (isP(b) ? 0.35 : 0.7) : !isP(b) ? 0.5 : gov.has(b) === gov.has(m) ? 0.55 : 0.1) - pen;
}
/** Mit kér egy tömb a koalícióért: a kiemelt területe nagyobb részt kap a kiadásokból. Az országos ellenfél nem köt megállapodást. */
export function partnerPrice(w: World, key: string, b: string): { ok: boolean; a: number; share: number; why: string } {
  const s = baseStance(w, key, b); let hsh = idx(key) + 7; for (const ch of b) hsh += ch.charCodeAt(0);
  return { ok: s > 0.2, a: hsh % NQ, share: Math.round(clamp(0.03 + 0.1 * (0.75 - s), 0.02, 0.09) * 100) / 100, why: s > 0.2 ? '' : 'az országos szembenállás miatt nem köt megállapodást' };
}
/**
 * A polgármester koalíciós partnerei és az áruk (a: terület, f: alsó határ a kiadásokban). A játékos vezette településen a megkötött
 * megállapodások; a hivatal vezette településen a hivatal a legközelebbi csoportokkal addig köt megállapodást, amíg többsége nem lesz
 * (ez az állapotból következik, a mentésbe nem kerül).
 */
export function coalOf(w: World, key: string): Record<string, { a: number; f: number }> {
  const st = w.local!, g = st.gov?.[key], i = idx(key), m = mayorOf(st, i); if (!g || g.life?.vacant !== undefined) return {}; // betöltetlen polgármesteri székhez nem tartozik megállapodás
  if (g.you && ledKey(w) === key) return g.life?.coal ?? {};
  const out: Record<string, { a: number; f: number }> = {}, body = bodyOf(st, i); let has = 1, tot = 1; for (const [b, k] of body) { tot += k; if (b === m) has += k; } if (!m || has * 2 > tot) return out;
  const def = defaultSpend(key), c = body.filter(([b]) => b !== m && baseStance(w, key, b) > 0.2).sort((x, y) => baseStance(w, key, y[0]) - baseStance(w, key, x[0]) || y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  for (const [b, k] of c) { if (has * 2 > tot) break; const pr = partnerPrice(w, key, b); out[b] = { a: pr.a, f: Math.round((def[pr.a] + pr.share) * 1000) / 1000 }; has += k; }
  return has * 2 > tot ? out : {};
}
/** Egy tömb viszonya a polgármesterhez (0–1): saját 1, koalíciós partner 0,95, a többi az alapviszony szerint. */
export const stance = (w: World, key: string, b: string): number => (b !== mayorOf(w.local!, idx(key)) && coalOf(w, key)[b] ? 0.95 : baseStance(w, key, b));
/** A polgármester többsége: a saját tömb, a partnerek és a polgármester szavazata az összes szavazathoz képest. */
export function majority(w: World, key: string): { own: number; partners: number; tot: number; has: boolean } {
  const st = w.local!, i = idx(key), m = mayorOf(st, i), C = coalOf(w, key); let own = 1, partners = 0, tot = 1; for (const [b, k] of bodyOf(st, i)) { tot += k; if (b === m) own += k; else if (C[b]) partners += k; }
  return { own, partners, tot, has: (own + partners) * 2 > tot };
}
/** Testületi szavazás. A tömbök egységesen vagy megosztva szavaznak a polgármesterhez fűződő viszonyuk és a javaslat (tilt) szerint; inv: a polgármester ellen irányuló indítvány. */
export function councilVote(w: World, key: string, what: string, title: string, tilt = 0, inv = false): CouncilVote {
  const st = w.local!, i = idx(key), r = rngOf(w, 'council'), m = mayorOf(st, i), C = coalOf(w, key), by: [string, number, number][] = []; let yes = inv ? 0 : 1, tot = 1;
  for (const [b, k] of bodyOf(st, i)) { const s0 = C[b] ? 0.95 : baseStance(w, key, b), x = b === m || s0 >= 0.95 ? 1 : s0 + tilt + r.n(0, 0.07), f = clamp01((x - 0.42) / 0.16), y = Math.round(k * (inv ? 1 - f : f)); by.push([b, y, k]); yes += y; tot += k; }
  const v: CouncilVote = { day: w.day, what, title, yes, no: tot - yes, ok: yes * 2 > tot, by }, g = st.gov?.[key]; if (g) { const L = lifeOf(g); (L.votes ??= []).push(v); while (L.votes.length > (g.you ? 8 : 1)) L.votes.shift(); }
  return v;
}
const renorm = (s: number[]): number[] => { const t = s.reduce((a, v) => a + v, 0) || 1; return s.map((v) => v / t); };
/** A kiadások megoszlása úgy, hogy minden megállapodott terület megkapja az alsó határát; a többi terület arányosan osztozik a maradékon. */
export function withFloors(spend: number[], fl: { a: number; f: number }[]): number[] {
  let s = spend.slice(); const need = new Map<number, number>(); for (const c of fl) need.set(c.a, Math.max(need.get(c.a) ?? 0, c.f));
  for (let it = 0; it < 3; it++) { const low = [...need].filter(([a, f]) => s[a] < f - 1e-9); if (!low.length) break; const pin = new Map<number, number>([...need].filter(([a, f]) => s[a] <= f + 1e-9)); let fixed = 0; for (const f of pin.values()) fixed += f; const rest = s.reduce((x, v, k) => x + (pin.has(k) ? 0 : v), 0) || 1, room = Math.max(0.05, 1 - fixed); s = renorm(s.map((v, k) => pin.get(k) ?? (v * room) / rest)); }
  return s;
}
/** Koalíciós megállapodás: a partner területe azonnal nagyobb részt kap, és ez alá a megállapodás alatt nem mehet. */
export function makeCoalition(w: World, key: string, b: string): Outcome {
  const g = w.local?.gov?.[key]; if (!g || !bodyOf(w.local!, idx(key)).some((x) => x[0] === b) || b === mayorOf(w.local!, idx(key))) return { ok: false, text: 'Ezzel a csoporttal nem köthető megállapodás.' }; const L = lifeOf(g); if (L.coal?.[b]) return { ok: false, text: 'Már a partnered.' };
  const pr = partnerPrice(w, key, b); if (!pr.ok) return { ok: false, text: `${blocLabel(w, b)}: ${pr.why}.` };
  const s = g.spend.slice(); s[pr.a] += pr.share; g.spend = renorm(s); (L.coal ??= {})[b] = { a: pr.a, f: Math.round((g.spend[pr.a] - 0.004) * 1000) / 1000 }; if (L.broke) delete L.broke[b];
  const text = `Koalíciós megállapodás: ${blocLabel(w, b)}. Az ára: ${AREAS[pr.a].name.toLowerCase()} a kiadások legalább ${Math.round(L.coal[b].f * 100)}%-át kapja.`; if (g.you) note(w, key, text); return { ok: true, text };
}
/** A megállapodás felmondása vagy megszegése: a volt partner egy évig bizalmatlan. */
export function endCoalition(w: World, key: string, b: string, why: string): void { const g = w.local?.gov?.[key], L = g?.life; if (!g || !L?.coal?.[b]) return; delete L.coal[b]; (L.broke ??= {})[b] = w.day; note(w, key, `Felbomlott a megállapodás (${blocLabel(w, b)}): ${why}.`); }
/** A költségvetési javaslat megítélése: a magas adó és adósság rontja, a település jó hangulata javítja az esélyt (modell). */
export const budgetTilt = (g: TownGov): number => -0.15 * Math.max(0, g.tax - 1.5) - 0.1 * Math.max(0, g.res - 0.6) - 0.3 * Math.max(0, g.debt - 0.3) + 0.1 * clamp((g.sat - 50) / 40, -1, 1);
/** Van-e a településnek elfogadott idei költségvetése (a szavazás előtt is igaz: az előző évi rend érvényes). */
export const budgetBlocked = (g: TownGov): boolean => !!g.life?.fy && !g.life.fy.ok && g.life.fy.tries > 0;
/** Az idei költségvetés szavazása. Három elutasítás után a testület a feloszlásáról szavaz; ha nem oszlik fel, kényszerű megegyezés születik. */
export function voteBudget(w: World, key: string, push = 0): CouncilVote | null {
  const st = w.local!, g = st.gov?.[key]; if (!g || !mayorOf(st, idx(key)) || g.life?.vacant !== undefined) return null; const y = ymd(w.day).y, L = lifeOf(g); if (!L.fy || L.fy.year !== y) L.fy = { year: y, ok: false, tries: 0, day: 0 }; const fy = L.fy; if (fy.ok) return null;
  if (push) fy.push = (fy.push ?? 0) + push; const v = councilVote(w, key, 'budget', `${y}. évi költségvetés`, budgetTilt(g) + 0.08 * fy.tries + (fy.push ?? 0) + (L.forced ? 0.4 : 0)); fy.tries++; fy.day = w.day;
  if (v.ok) { fy.ok = true; if (!g.you) { delete L.fy; delete L.votes; trim(g); } if (g.you) note(w, key, `A testület ${v.yes}:${v.no} arányban elfogadta a ${y}. évi költségvetést.`); return v; }
  g.sat = clamp(g.sat - 1, 5, 95); if (g.you) note(w, key, `A testület ${v.yes}:${v.no} arányban elutasította a ${y}. évi költségvetést.`); if (fy.tries === 1) tell(w, key, `${placeName(key)}: nincs költségvetés`, `A képviselő-testület ${v.yes}:${v.no} arányban elutasította a polgármester ${y}. évi költségvetési javaslatát. (Szimulált esemény.)`);
  if (fy.tries >= 3) {
    // holtpont: válságban lévő településen a testület a feloszlásáról szavaz; máskülönben a többség a saját módosításával fogadja el a költségvetést
    const i = idx(key), d = g.sat < 38 && i >= 0 && isMixed(ROWS[i]) ? councilVote(w, key, 'dissolve', 'A testület feloszlása', 0, true) : null;
    if (d?.ok && callBy(w, key, 'council', 'diss')) { if (g.you && w.player) { w.player.log.push({ day: w.day, text: 'A testület kimondta a feloszlását: időközi választáson új testületet és polgármestert választanak. Hivatalban lévő polgármesterként indulsz.' }); w.player.inbox++; } }
    else {
      const m = mayorOf(st, i), C = coalOf(w, key), top = bodyOf(st, i).filter(([b]) => b !== m && !C[b]).sort((x, y) => y[1] - x[1])[0]?.[0] ?? '', pr = partnerPrice(w, key, top); g.tax = Math.min(g.tax, 1.5); g.res = Math.min(g.res, 0.6);
      if (!L.forced) { const s = g.spend.slice(); s[pr.a] += 0.08; g.spend = renorm(s); L.forced = { a: pr.a, f: Math.round((g.spend[pr.a] - 0.004) * 1000) / 1000 }; }
      fy.ok = true; if (!g.you) delete L.fy; else note(w, key, `Kényszerű megegyezés: a testület többsége a saját módosításával fogadta el a költségvetést (${AREAS[L.forced.a].name.toLowerCase()}: a kiadások legalább ${Math.round(L.forced.f * 100)}%-a; az adók nem emelkedhetnek).`);
    }
  }
  return v;
}
/** Polgármesteri előterjesztés a játékostól: költségvetés (alkuval: push), koalíció kötése vagy felmondása. */
export function mayorSession(w: World, c: { what: string; bloc?: string; push?: boolean }): Outcome {
  const p = w.player, lc = p?.local, no = (text: string): Outcome => ({ ok: false, text }); if (!p || !lc || (lc.office !== 'mayor' && lc.office !== 'capital')) return no('Ezt a polgármester teheti meg.'); const key = lc.office === 'capital' ? CAPITAL_KEY : keyOf(lc.town), g = w.local?.gov?.[key]; if (!g) return no('A település gazdálkodása még nem indult el.');
  const log = (text: string, ok = true): Outcome => { p.log.push({ day: w.day, text }); return { ok, text }; };
  if (c.what === 'coal') { const b = String(c.bloc ?? ''); if (p.influence < 4) return no('A megállapodáshoz 4 befolyás kell.'); const o = makeCoalition(w, key, b); if (o.ok) { p.influence -= 4; p.log.push({ day: w.day, text: o.text }); } return o; }
  if (c.what === 'uncoal') { const b = String(c.bloc ?? ''); if (!g.life?.coal?.[b]) return no('Nincs ilyen megállapodás.'); endCoalition(w, key, b, 'a polgármester felmondta'); return log(`Felmondtad a megállapodást: ${blocLabel(w, b)}.`); }
  if (c.what === 'budget') { const fy = g.life?.fy, y = ymd(w.day).y; if (fy?.year === y && fy.ok) return no('Az idei költségvetést a testület már elfogadta.'); if (fy?.year === y && w.day - fy.day < 7) return no('A testület legkorábban egy hét múlva tárgyalja újra.'); if (c.push && p.influence < 8) return no('Az alkuhoz 8 befolyás kell.'); if (c.push) p.influence -= 8;
    const v = voteBudget(w, key, c.push ? 0.2 : 0); if (!v) return no('Most nem lehet szavazni.'); return log(v.ok ? `A testület ${v.yes}:${v.no} arányban elfogadta a költségvetést.` : `A testület ${v.yes}:${v.no} arányban elutasította a költségvetést.${budgetBlocked(g) ? ' Amíg nincs elfogadott költségvetés, új beruházás nem indítható.' : ''}`, true); }
  return no('Ismeretlen előterjesztés.');
}

/** Napi léptetés: jelöltbejelentési határidő, a kitűzött időközi választások megtartása; havonta a testületi élet; évente a kistelepülések. */
export function stepLocalLife(w: World): void {
  const st = w.local; if (!st || w.nation.id !== 'HUN') return; const t = ymd(w.day), p = w.player, lc = p?.local;
  if (lc?.byRun && !lc.byRun.reg) { const b = bysOf(w, keyOf(lc.town)).find((x) => x.day === lc.byRun!.day); if (!b) delete lc.byRun; else if (w.day >= b.day - BY_RULES.reg.v) { const q = needBy(w, lc.byRun.kind); if (q.got >= q.need) { lc.byRun.reg = true; p!.log.push({ day: w.day, text: `Összegyűlt a szükséges ${q.need} ajánlás: a választási bizottság nyilvántartásba vett az időközi választás jelöltjeként.` }); } else { delete lc.byRun; p!.log.push({ day: w.day, text: `Nem gyűlt össze a szükséges ${q.need} ajánlás (${q.got} lett), ezért nem lettél jelölt az időközi választáson.` }); p!.inbox++; } } }
  const due = (st.by ?? []).filter((b) => b.day <= w.day); if (due.length) { const ct = castVotes(w, rngOf(w, 'localby'), { shift: -0.22, swing: 0.06, smc: false }); st.by = st.by!.filter((b) => b.day > w.day); for (const b of due) holdBy(w, b, ct.listCons); }
  if (t.d !== 1 || !st.gov) return; // a hónap első napján, a gazdálkodás havi lépése után
  const r = rngOf(w, 'locallife');
  { const sd = seedOf(w); // kistelepülések: minden település évente egyszer kerül sorra (havonta a tizenketted részük); a kitalált polgármester megbízatása megszűnhet
    ROWS.forEach((_, i) => { if (i % 12 !== t.m - 1 || !isSmall(i) || !st.mayor[i] || st.names[i] === VACANT || mayorIsDocumented(st, i)) return; const u = r.f(); if (u >= 0.09) return; const sat = smallView(w, i, sd)?.sat ?? 50; if (u < 0.003) callBy(w, String(i), 'mayor', 'dead'); else if (u < 0.003 + (sat < 32 ? 0.08 : 0.004)) callBy(w, String(i), 'mayor', sat < 32 ? 'fin' : 'res'); }); }
  for (const key of Object.keys(st.gov)) {
    const g = st.gov[key], i = idx(key), m = mayorOf(st, i), you = !!g.you && ledKey(w) === key; if (g.life?.vacant !== undefined || !m) continue;
    // a megállapodás ára: a hivatal betartja, a játékos megszegheti; a testület módosítása mindenkit köt
    if (!you && g.life?.coal) delete g.life.coal;
    const C = coalOf(w, key), F = g.life?.forced;
    if (you) for (const [b, c] of Object.entries(C)) { if (!bodyOf(st, i).some((x) => x[0] === b)) delete g.life!.coal![b]; else if (g.spend[c.a] < c.f - 0.01) { endCoalition(w, key, b, 'a kiemelt terület a megállapodottnál kevesebbet kapott'); p!.log.push({ day: w.day, text: `Megszegted a megállapodást: ${blocLabel(w, b)} kilépett a koalícióból.` }); p!.inbox++; } }
    else g.spend = withFloors(g.spend, Object.values(C));
    if (F && g.spend[F.a] < F.f - 0.01) { g.spend = withFloors(g.spend, [F, ...(you ? Object.values(coalOf(w, key)) : Object.values(C))]); if (you) note(w, key, 'A testület módosítása érvényben van: a kiadások megoszlását a hivatal ahhoz igazította.'); }
    const fy = g.life?.fy, open = !!fy && fy.year === t.y && !fy.ok;
    // aki év közben lett polgármester, annak az elődje alatt elfogadott költségvetés van érvényben
    if (you && t.m > 3 && (!fy || fy.year !== t.y)) lifeOf(g).fy = { year: t.y, ok: true, tries: 0, day: w.day };
    else if (you ? t.m >= 2 && (!fy || fy.year !== t.y || (open && w.day - fy.day >= 25)) : t.m === 2 || open) { if (you && (!fy || fy.year !== t.y)) p!.log.push({ day: w.day, text: 'A hivatal a határidő miatt beterjesztette a költségvetést a testület elé.' }); const v = voteBudget(w, key); if (you && v && !v.ok) p!.inbox++; }
    if (budgetBlocked(g)) g.sat = clamp(g.sat - 0.5, 5, 95);
    // a kitalált polgármester megbízatása megszűnhet: lemondás a település válsága miatt, vagy haláleset
    const fict = i < 0 ? !capitalIsDocumented(st) : !mayorIsDocumented(st, i); if (fict && !g.you) { const u = r.f(), crisis = g.sat < 28 && (g.debt > 0.4 || budgetBlocked(g)); if (u < 0.0004) callBy(w, key, 'mayor', 'dead'); else if (u < 0.0004 + (crisis ? 0.05 : 0.0006)) callBy(w, key, 'mayor', crisis ? 'crisis' : 'res'); }
    trim(g);
  }
}
