/**
 * Az Európai Unió Tanácsa: ügyek, tagállami álláspontok, szavazás.
 *
 * Szavazási szabályok (EUSZ 16. cikk (4) bek., EUMSZ 238. cikk):
 *   minősített többség: a tagállamok legalább 55%-a, amelyek az uniós népesség legalább 65%-át képviselik;
 *                       a blokkoló kisebbséghez legalább négy tagállam kell, különben a többség megvan;
 *   egyhangúság:        egyetlen nem szavazat megakasztja a döntést, a tartózkodás nem (EUMSZ 238. cikk (4) bek.).
 * Egyszerűsítés: a modell minden kezdőnapon ezt a (2014. november 1. óta érvényes) szabályt alkalmazza, és a Tanácsot,
 * az Európai Tanácsot és az eurócsoportot egy testületként kezeli.
 *
 * A tagállamok álláspontja nem sorsolás: a céllal és az érintettel való viszonyból, a kereskedelmi és energiafüggésből,
 * a jövedelmi helyzetből, a kormány külpolitikai irányából és a szorosan együttműködő országcsoportok közös álláspontjából adódik.
 */
import type { Country, CountryId, Dossier, DossierKind, Intl, World } from '../world/types.ts';
import { relation } from '../world/diplomacy.ts';
import { clamp, dexp } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { isPlayerPm, minister, rngOf } from '../game/context.ts';
import { startThread } from '../events/threads.ts';
import { ROW } from '../world/data.ts';
import { causeAlive } from './sanctions.ts';
import { NM, atWar, dist, euList, fp, intlOf, isEU, names, pcOf, share, uidI } from './state.ts';
import { ENERGY, FORMATS, landNb, noRec } from './seed.ts';
import { applyOutcome } from './outcomes.ts';

export interface Tally { yes: number; no: number; abst: number; pop: number; ok: boolean; against: CountryId[]; deals: CountryId[]; votes: Record<CountryId, number>; /** a játszott ország kormányának saját döntése, ha volt */ you?: number }
/** Megvan-e a minősített többség: igen szavazatok száma, a szavazó tagállamok száma, az igenek és az összes tagállam népessége. */
export const qmv = (yes: number, n: number, popYes: number, popAll: number): boolean => (yes >= Math.ceil(0.55 * n - 1e-9) && popYes >= 0.65 * popAll - 1e-9) || n - yes < 4;

/** Szavazatösszesítés. vote: 1 igen, 0 tartózkodás, −1 nem. */
export function tally(M: Country[], vote: (c: Country) => number, rule: 'unan' | 'qmv'): Tally {
  const t: Tally = { yes: 0, no: 0, abst: 0, pop: 0, ok: false, against: [], deals: [], votes: {} }; let all = 0, py = 0;
  for (const c of M) { const v = vote(c); t.votes[c.id] = v; all += c.demo.pop; if (v > 0) { t.yes++; py += c.demo.pop; } else if (v < 0) { t.no++; t.against.push(c.id); } else t.abst++; }
  t.pop = all ? py / all : 0; t.ok = M.length > 0 && (rule === 'unan' ? t.no === 0 && t.yes > 0 : qmv(t.yes, M.length, py, all));
  return t;
}

/** A csatlakozásra való felkészültség (0–1): intézményi bizalom, stabilitás, béke. */
export function readiness(w: World, c: Country): number {
  return clamp(0.55 * clamp((c.eco.trust - 0.25) / 0.4, 0, 1) + 0.45 * clamp((c.stability - 0.3) / 0.45, 0, 1) - (atWar(w, c.id) ? 0.2 : 0), 0, 1);
}
const euAvgPc = (M: Country[]): number => { let s = 0, p = 0; for (const c of M) { s += c.eco.real; p += c.demo.pop; } return p ? s / p : 1; };
/** Egy tagállam egy főre jutó jövedelme az uniós átlaghoz mérve. */
export const richOf = (m: Country, M: Country[]): number => pcOf(m) / euAvgPc(M);
/** Mekkora közös költségvetést tartana jónak egy tagállam (a bruttó nemzeti jövedelem százalékában): a szegényebbek nagyobbat, a nettó befizetők kisebbet. */
export const idealBudget = (rich: number): number => clamp(1.1 - 0.25 * (rich - 1), 0.92, 1.35);

/** Egy tagállam álláspontja egy ügyben (−1…1; pozitív: támogatja). Zaj nélküli, a világ állapotából számolt érték. */
export function position(w: World, m: Country, d: Dossier, M: Country[] = euList(w)): number {
  const I = intlOf(w), F = fp(w, m.id), avg = euAvgPc(M), rich = pcOf(m) / avg, on = d.on ? w.countries[d.on] : undefined;
  switch (d.kind) {
    case 'sanction': case 'renew': {
      if (!on) return 0; const S = I.sanctions.find((s) => s.id === d.ref && !s.ended), yrs = S ? (w.day - S.since) / 365 : 0, victim = S?.ref ?? (d.kind === 'sanction' ? d.ref : undefined), lvl = d.lvl ?? S?.lvl ?? 2;
      const Rt = relation(w, m.id, on.id) / 100, Rv = victim && w.countries[victim] ? relation(w, m.id, victim) / 100 : 0, near = dist(m.id, on.id);
      const dep = 2.2 * share(w, m.id, on.id) * clamp(m.eco.expo, 0.1, 1.2) + (ENERGY.has(on.id) ? 0.5 * Math.max(0, m.eco.energy.importDep) * dexp(-near / 1800) * dexp(-yrs / 4) : 0);
      // a támadó szárazföldi szomszédai fenyegetve érzik magukat: ők a legkeményebbek
      const threat = victim && landNb(m.id, on.id) ? 0.3 : near < 1600 && Rt < 0 ? 0.12 : 0;
      let p = 0.34 + 0.5 * Rv - 0.7 * Rt - (1.2 + 0.6 * lvl) * dep + 0.3 * F + threat;
      if (d.kind === 'renew') { /* K16: a hatalomátvétel miatti rendszernél is számít, ha az ok megszűnt (visszatért a polgári kormányzás) */ const war = S?.why === 'coup' ? causeAlive(w, S) : S?.why !== 'war' || w.wars.some((x) => x.intensity > 0 && x.a === on.id && (!S?.ref || x.b === S.ref)); p += 0.12 - 0.02 * yrs - (war ? 0 : 0.45); }
      return clamp(p, -1, 1);
    }
    case 'enlarge': {
      if (!on) return 0; const step = d.lvl ?? 1, popEU = M.reduce((s, c) => s + c.demo.pop, 0);
      const cost = clamp((on.demo.pop / popEU) * 6 * clamp(1 - pcOf(on) / avg, 0, 1), 0, 0.5) * (rich > 1 ? 1 : 0.4);
      const quarrel = I.disputes.some((x) => !x.over && ((x.a === m.id && x.b === on.id) || (x.b === m.id && x.a === on.id)));
      return clamp(-0.02 + 0.5 * relation(w, m.id, on.id) / 100 + 0.8 * (readiness(w, on) - 0.45) - (step === 3 ? 1 : 0.4) * cost + 0.2 * F + (dist(m.id, on.id) < 900 ? 0.15 : 0) - (quarrel ? 0.9 : 0) - (step === 3 && atWar(w, on.id) ? 0.6 : 0) - (noRec(on.id, m.id) ? 1.5 : 0), -1, 1);
    }
    case 'trade': {
      const P = I.pacts.find((x) => x.id === d.ref); if (!P) return 0; const other = P.a === 'EU' ? P.b : P.a, part = P.multi?.filter((x) => !isEU(w.countries[x])) ?? [other];
      let x = 0; for (const b of part) x += share(w, m.id, b); const agri = (ROW.get(m.id)?.sectors?.[0] ?? 2) / 100;
      return clamp(0.1 + 5 * x * clamp(m.eco.expo, 0.1, 1.2) + 0.25 * F - 12 * Math.max(0, agri - 0.02) - 4 * Math.max(0, m.eco.unemp - m.eco.nairu) - 0.03 * d.tries, -1, 1);
    }
    case 'budget': { const P = (d.lvl ?? 110) / 100; return clamp(0.25 - 3.5 * Math.abs(idealBudget(rich) - P) + 0.07 * d.tries + 0.1 * F, -1, 1); }
    case 'migration': { let a = 0; for (const c of M) a += Math.max(0, I.migr[c.id] ?? 0) * c.demo.pop; a /= M.reduce((s, c) => s + c.demo.pop, 0) || 1; return clamp(0.12 + 60 * clamp(Math.max(0, I.migr[m.id] ?? 0) - a, -0.004, 0.012) + 0.45 * F - (m.eco.unemp > 0.09 ? 0.15 : 0), -1, 1); }
    case 'energy': return clamp(0.15 + 0.55 * Math.max(0, m.eco.energy.importDep) + 0.2 * F - (ENERGY.has(m.id) ? 0.6 : 0), -1, 1);
    case 'rescue': return on ? clamp(0.2 + 0.35 * F + 2 * share(w, m.id, on.id) - (rich > 1.2 && m.eco.debt < 0.7 ? 0.3 : 0) + (m.eco.debt > 0.9 ? 0.3 : 0), -1, 1) : 0;
    case 'aid': return on ? clamp(0.28 + 0.5 * relation(w, m.id, on.id) / 100 + 0.3 * F - (m.eco.deficit > 0.045 ? 0.2 : 0) + (dist(m.id, on.id) < 1500 ? 0.15 : 0), -1, 1) : 0;
  }
  return 0;
}

/** A szorosan együttműködő országcsoportok tagjai egymáshoz közelítik az álláspontjukat: minél működőképesebb a csoport, annál inkább. */
function blend(w: World, M: Country[], p: Record<CountryId, number>): void {
  const I = intlOf(w), add: Record<CountryId, number> = {};
  for (const f of FORMATS) { const g = I.groups[f.id]; if (!g?.on || !f.council) continue; const l = f.m.filter((x) => p[x] !== undefined); if (l.length < 2) continue; const mean = l.reduce((s, x) => s + p[x], 0) / l.length; for (const x of l) add[x] = (add[x] ?? 0) + 0.3 * g.act * (mean - p[x]); }
  for (const c of M) if (add[c.id]) p[c.id] = clamp(p[c.id] + add[c.id], -1, 1);
}
/** A tagállamok álláspontja egy ügyben, a csoportok hatásával; a játszott ország értéke is a képletből adódik (a kormány ettől eltérően dönthet). */
export function positions(w: World, d: Dossier, M: Country[] = euList(w)): Record<CountryId, number> {
  const p: Record<CountryId, number> = {}; for (const c of M) if (c.id !== d.on) p[c.id] = position(w, c, d, M);
  blend(w, M, p); return p;
}
const voteOf = (p: number): number => (p > 0.04 ? 1 : p > -0.08 ? 0 : -1);

/** Szavazás egy ügyről. Egyhangúságnál a nem túl erős ellenkezők engedmény (mentesség, átmeneti idő) fejében tartózkodnak; a játszott ország szavazata a kormány döntése, ha volt. */
export function voteOn(w: World, d: Dossier, r: Rng): Tally {
  const M = euList(w).filter((c) => c.id !== d.on), p = positions(w, d, M), deals: CountryId[] = [], you = playerVote(w, d);
  const t = tally(M, (c) => {
    if (c.id === w.focus && you !== undefined) return you;
    const x = p[c.id] + r.n(0, 0.04), v = voteOf(x);
    if (v < 0 && d.rule === 'unan' && x > -0.4 && deals.length < 4) { deals.push(c.id); return 0; }
    return v;
  }, d.rule);
  t.deals = deals; if (you !== undefined) t.you = you; return t;
}
/** A játszott ország szavazata, ha a kormány (a játékos vagy megbízottja) már döntött a döntési helyzetben. */
export function playerVote(w: World, d: Dossier): number | undefined {
  if (d.you !== undefined) return d.you;
  const t = w.nation.threads.find((x) => x.kind === 'council' && x.data.id === d.id), c = t?.data.choice;
  return c === 'yes' ? 1 : c === 'no' ? -1 : c === 'abst' ? 0 : undefined;
}

const ASK: DossierKind[] = ['sanction', 'enlarge', 'trade', 'budget', 'migration', 'rescue', 'aid'];
const RULE: Record<DossierKind, 'unan' | 'qmv'> = { sanction: 'unan', renew: 'unan', enlarge: 'unan', budget: 'unan', rescue: 'unan', aid: 'unan', trade: 'qmv', migration: 'qmv', energy: 'qmv' };

/** Új ügy a Tanács napirendjén. Ugyanarról a tárgyról egyszerre csak egy ügy fut. */
export function openDossier(w: World, x: { kind: DossierKind; title: string; on?: CountryId; ref?: string; lvl?: number; days?: number; tries?: number; summit?: boolean; you?: number }): Dossier | null {
  const I = intlOf(w), M = euList(w); if (M.length < 6) return null;
  if (I.eu.dossiers.some((d) => d.kind === x.kind && d.on === x.on && d.ref === x.ref)) return null;
  const d: Dossier = { id: uidI(I, 'eu'), kind: x.kind, rule: RULE[x.kind], title: x.title, day: w.day, due: w.day + (x.days ?? 28), tries: x.tries ?? 0 };
  if (x.on) d.on = x.on; if (x.ref) d.ref = x.ref; if (x.lvl !== undefined) d.lvl = x.lvl; if (x.summit) d.summit = true; if (x.you !== undefined) d.you = x.you;
  I.eu.dossiers.push(d);
  // a játszott tagállamban a kormány dönt: ha a játékos a kormányfő vagy a külügyminiszter, döntési helyzetet kap
  const me = w.countries[w.focus], pl = w.player;
  if (isEU(me) && d.on !== w.focus && d.you === undefined && pl && (isPlayerPm(w) || minister(w.nation, 'foreign')?.id === pl.actor) && (ASK.includes(d.kind) || (d.kind === 'renew' && Math.abs(position(w, me, d, M)) < 0.2)) && d.due - w.day >= 4) { d.asked = true; startThread(w, 'council', { data: { id: d.id } }); }
  return d;
}
export const dossierOf = (w: World, id: string): Dossier | undefined => w.intl?.eu.dossiers.find((d) => d.id === id);

const RULE_TXT = { unan: 'egyhangúság kellett', qmv: 'minősített többség kellett' };
/** A szavazás eredménye egy mondatban. */
export function tallyText(w: World, d: Dossier, t: Tally): string {
  const me = t.votes[w.focus];
  return `A döntéshez ${RULE_TXT[d.rule]}: ${t.yes} tagállam igennel, ${t.no} nemmel szavazott, ${t.abst} tartózkodott${d.rule === 'qmv' ? `; az igennel szavazók az uniós népesség ${Math.round(t.pop * 100)} százalékát képviselik` : ''}.${t.against.length ? ` Nemmel szavazott: ${names(t.against)}.` : ''}${t.deals.length ? ` Engedmény fejében tartózkodott: ${names(t.deals)}.` : ''}${me !== undefined ? ` ${NM(w.focus)} ${me > 0 ? 'igennel szavazott' : me < 0 ? 'nemmel szavazott' : 'tartózkodott'}.` : ''}`;
}

/** Napi lépés: az esedékes ügyekről szavaz a Tanács. A csúcsra váró ügyeket (summit) az Európai Tanács ülése dönti el. */
export function stepCouncil(w: World, onlySummit = false): void {
  const I = w.intl; if (!I || !I.eu.dossiers.length) return;
  const due = I.eu.dossiers.filter((d) => (onlySummit ? d.summit : !d.summit && d.due <= w.day)); if (!due.length) return;
  const r = rngOf(w, 'intl');
  for (const d of due) {
    I.eu.dossiers = I.eu.dossiers.filter((x) => x !== d);
    if (d.on && !w.countries[d.on]) continue;
    const t = voteOn(w, d, r), me = t.votes[w.focus];
    I.eu.votes.push({ day: w.day, kind: d.kind, title: d.title, rule: d.rule, yes: t.yes, no: t.no, abst: t.abst, pop: Math.round(t.pop * 1000) / 1000, ok: t.ok, against: t.against, ...(t.deals.length ? { deals: t.deals } : {}), ...(me !== undefined ? { you: me } : {}), ...(d.on ? { on: d.on } : {}) });
    if (I.eu.votes.length > 160) I.eu.votes.splice(0, I.eu.votes.length - 160);
    I.eu.last[d.kind] = w.day;
    // a játszott ország vétója vagy ellenszavazata viszonyt ront a tagállamokkal, és az uniós kapcsolatot is terheli
    if (me !== undefined && me < 0) { for (const c of euList(w)) if (c.id !== w.focus && (t.votes[c.id] ?? 0) > 0) { const k = c.id < w.focus ? c.id + '|' + w.focus : w.focus + '|' + c.id; w.rel[k] = clamp((w.rel[k] ?? 0) - (d.rule === 'unan' && !t.ok ? 4 : 1.5), -100, 100); } w.nation.effect.euRel = (w.nation.effect.euRel ?? 0) - (d.rule === 'unan' && !t.ok ? 6 : 2); }
    applyOutcome(w, d, t, r);
  }
}

const LV = ['', 'célzott', 'ágazati', 'átfogó'];
/** Miről szól az ügy: egy mondat a javaslat tartalmáról. */
export function about(w: World, d: Dossier): string {
  const on = d.on ? NM(d.on) : '', M = euList(w), me = w.countries[w.focus];
  switch (d.kind) {
    case 'sanction': return `A javaslat ${LV[d.lvl ?? 2]} szankciókat vezetne be (${on})${d.ref ? `; az ok a fegyveres támadás (${NM(d.ref)} ellen)` : '; az ok az erőszakos hatalomváltás'}. A korlátozások a küldő országok kivitelét is visszafogják.`;
    case 'renew': return `Az uniós szankciók (${on}) lejárnak; a javaslat meghosszabbítaná őket. Ha nincs egyhangúság, a szankciók megszűnnek.`;
    case 'enlarge': return [`A javaslat tagjelölti státuszt adna (${on}).`, `A javaslat megnyitná a csatlakozási tárgyalásokat (${on}).`, `A tárgyalások lezárultak; a javaslat a csatlakozási szerződés aláírása (${on}).`][(d.lvl ?? 1) - 1];
    case 'trade': return 'A Bizottság lezárta a tárgyalásokat; a javaslat a megállapodás megkötése. A kivitelre épülő tagállamoknak kedvez, a mezőgazdasági termelőket erősebb verseny éri.';
    case 'budget': return `A javaslat szerint a hétéves keret a bruttó nemzeti jövedelem ${((d.lvl ?? 110) / 100).toFixed(2).replace('.', ',')} százaléka lenne. ${isEU(me) ? (richOf(me, M) < 0.9 ? 'Az ország nettó kedvezményezett: a nagyobb keret több fejlesztési forrást jelent.' : richOf(me, M) > 1.1 ? 'Az ország nettó befizető: a nagyobb keret nagyobb befizetést jelent.' : 'Az ország befizetései és forrásai nagyjából egyensúlyban vannak.') : ''}`;
    case 'migration': return 'A javaslat két évre népességarányosan osztaná el a kívülről érkezők egy részét a tagállamok között.';
    case 'rescue': return `${on} átütemezte az adósságát; a javaslat hitelt nyújtana költségvetési kiigazítás fejében. A hozzájárulás minden tagállam költségvetését terheli.`;
    case 'aid': return `A javaslat pénzügyi támogatást nyújtana a megtámadott országnak (${on}).`;
    case 'energy': return 'A javaslat közös beszerzést és árplafont vezetne be az energiaárak letörésére.';
  }
  return '';
}
/** A döntési helyzet szövege a játékosnak: mi a tét, mit mutat az ország érdeke, mire készülnek a többiek. */
export function councilBrief(w: World, d: Dossier): { title: string; body: string } {
  const M = euList(w).filter((c) => c.id !== d.on), p = positions(w, d, M), mine = p[w.focus] ?? 0, no = M.filter((c) => c.id !== w.focus && voteOf(p[c.id]) < 0).map((c) => c.id), yes = M.filter((c) => c.id !== w.focus && voteOf(p[c.id]) > 0).length;
  const adv = mine > 0.15 ? 'A külügyminisztérium értékelése szerint a javaslat az ország érdekét szolgálja.' : mine < -0.08 ? 'A külügyminisztérium értékelése szerint a javaslat az országnak hátrányos.' : 'A külügyminisztérium értékelése szerint a javaslat előnyei és hátrányai nagyjából kiegyenlítik egymást.';
  return { title: `Tanácsi szavazás: ${d.title}`, body: `${about(w, d)} ${d.rule === 'unan' ? 'A döntéshez egyhangúság kell: egyetlen nem szavazat megakasztja, a tartózkodás nem.' : 'A döntéshez minősített többség kell: a tagállamok 55 százaléka, amelyek a népesség 65 százalékát képviselik; a tartózkodás itt a nemek oldalát erősíti.'} ${adv} A többi ${M.length - 1} tagállam közül várhatóan ${yes} támogatja${no.length ? `, ellenzi: ${names(no)}` : ', ellenzőről nem tudni'}.` };
}
export type { Intl };
