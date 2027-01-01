/** Naptárvezérelt világléptetés. Egy hívás = egy nap; ugyanabból az állapotból mindig ugyanaz következik. */
import type { World } from '../world/types.ts';
import { localElectionDay } from '../local/rules.ts';
import { ymd } from '../core/calendar.ts';
import { actor, because, isPlayerPm, news, party, rngOf, trimNews, whyOf } from './context.ts';
import { stepThreads, stepSituations, startThread } from '../events/threads.ts';
import { stepSociety, makePoll } from '../society/model.ts';
import { stepWorld } from '../world/diplomacy.ts';
import { stepBills } from '../gov/parliament.ts';
import { stepAgenda, stepBudget, stepCabinet } from '../gov/agenda.ts';
import { dropResidualGov, noConfidence, snapElection, startFormation, stepFormation } from '../politics/formation.ts';
import { maybeDebate, openCampaign, stepCampaign } from '../politics/campaign.ts';
import { epElection, headElection, localElection, parliamentaryElection, referendum, sundayIn } from '../politics/election.ts';
import { stepActors, stepParties } from '../politics/parties.ts';
import { learn } from '../actors/decide.ts';
import { stepPlayer } from './player.ts';
import { macroNews } from '../events/macro.ts';
import { stepLocalGov } from '../local/gov.ts';
import { stepLocalCareer } from '../local/career.ts';
import { stepLife, stepVacancies, watchPolitics } from '../politics/life.ts';
import { stepIdeology } from '../polity/ideology.ts';
import { stepPolity } from '../polity/regime.ts';
import { stepLocalLife } from '../local/life.ts';
import { dayEnd, dayStart, headTakesOffice, throneVacant } from '../institutions/country.ts';
import { dayIntl, stepIntl } from '../diplomacy/index.ts';
import { stepElections } from '../world/diplomacy.ts';
import { nameScope, usPlay, usPort } from '../usa/util.ts';
import { stepYearbook } from '../world/yearbook.ts';

export type Pause = 'election' | 'decision' | 'government' | 'debate' | null;
/**
 * Az Egyesült Államokkal játszott világ napja a mély modellel (src/usa): a `w.nation` alvó váz, a politikai léptetése kimarad. Csak a világszintű lépések futnak (nemzetközi nap és hónap, világgazdaság, a többi ország választásai,
 * a hírek ritkítása, intézményi lépés), majd a mély modell. A megállás oka a mély modellből következik: szövetségi választási nap, illetve a játékos új döntési helyzete vagy pályájának lezárulása.
 */
function tickUs(w: World): Pause {
  const U = usPort(); w.day++; const c0 = w.player?.us, ask = (): string => { const c = w.player?.us; return c ? [c.pend, ...(c.more ?? [])].map((p) => p?.k + ':' + p?.ref).join('|') : ''; }, known = new Set(ask().split('|')), end0 = !!c0?.end;
  dayIntl(w);
  if (ymd(w.day).d === 1) {
    stepYearbook(w); // világévkönyv: csak olvas
    stepWorld(w);
    stepIntl(w); trimNews(w); U.usMonth(w); stepPolity(w);
  }
  stepElections(w); const voted = w.us!.el.hist.at(-1)?.d; U.usDay(w);
  const h = w.us!.el.hist.at(-1); if (h && h.d === w.day && h.d !== voted && (h.k === 'pres' || h.k === 'mid')) return 'election';
  return (!!w.player?.us?.end && !end0) || ask().split('|').some((x) => x && x !== 'undefined:undefined' && !known.has(x)) ? 'decision' : null;
}
export function tick(w: World): Pause {
  nameScope(w); if (usPlay(w)) return tickUs(w);
  w.day++; const n = w.nation, c = w.countries[w.focus], t = ymd(w.day), r = rngOf(w, 'tick'); let pause: Pause = null; const before = n.situations.filter((s) => s.mine).length, gov0 = n.government?.no, el0 = n.elections.length;
  dayStart(w); // országmodul: a nap eleji szabályok (választás napja, kinevezés, államfőválasztás)
  // --- ütemezett ügyek ---
  if (n.schedule.length) { const due = n.schedule.filter((x) => x.day <= w.day); if (due.length) { n.schedule = n.schedule.filter((x) => x.day > w.day); for (const x of due) runScheduled(w, x.what, x.data ?? {}); } }
  dropResidualGov(w); // régi mentés: gyűjtősor nem kormányozhat
  // --- választási naptár ---
  if (throneVacant(w)) headTakesOffice(w); // örökletes államfői tisztség viselő nélkül: az utód trónra lép (a megüresedés napján ez a vacateOffices dolga; régi mentésben itt pótlódik)
  const elected = c.inst.lower.elected && n.electoral.kind !== 'none';
  if (elected) {
    const left = c.nextElection - w.day;
    if (left <= 56 && left > 3 && n.campaign?.kind !== 'parliament') openCampaign(w, 'parliament', c.nextElection);
    if (left <= 0) parliamentaryElection(w);
    else if (n.id === 'HUN' || c.orgs.includes('EU')) {
      const ep = sundayIn(t.y, 6, 2), epYear = c.orgs.includes('EU') && t.y % 5 === 4 && t.m >= 4; // EP-választás csak uniós tagországban (a csatlakozás előtti Magyarországon nincs)
      if (epYear) { if (w.day === ep - 42 && !n.campaign) openCampaign(w, 'ep', ep); if (w.day === ep) { epElection(w); if (n.id === 'HUN' && localElectionDay(t.y) === ep) localElection(w); } }
      if (n.id === 'HUN' && localElectionDay(t.y) === w.day && !(epYear && w.day === ep)) localElection(w);
    }
    if (n.id !== 'HUN' && t.m === 9 && t.d === 20 && (t.y + n.id.charCodeAt(0)) % 4 === 0) localElection(w);
    if (w.day >= n.president.until) headElection(w); else if (n.id === 'HUN' && w.day === n.president.until - 90) news(w, { topic: 'politics', w: 0.4, title: 'Államfőválasztás közeleg', body: 'A köztársasági elnök megbízatása három hónap múlva lejár. A jelöléshez a képviselők egyötödének támogatása kell.', tone: 0 });
  } else if (w.day >= n.president.until) n.president.until += 3650;
  // --- napi folyamatok ---
  stepFormation(w); stepBills(w); stepSituations(w); stepThreads(w); maybeDebate(w);
  dayIntl(w); // nemzetközi kapcsolatok: tanácsi szavazások, csúcstalálkozók
  const wd = (((w.day + 4) % 7) + 7) % 7;
  if (wd === 0) { if (n.campaign) stepCampaign(w); stepSociety(w, rngOf(w, 'society')); }
  if (wd === 4 && (n.campaign || t.d <= 7 || (t.d > 14 && t.d <= 21))) makePoll(w, rngOf(w, 'polls'), Math.floor(w.day / 7));
  if (w.day % 14 === 2) stepAgenda(w);
  stepBudget(w);
  if (t.d === 1) monthly(w);
  if (n.effect.goneAt === w.day) snapElection(w, 'A kormányfő az Országgyűlés feloszlását kezdeményezte.');
  stepPlayer(w, wd); if (w.player?.local) stepLocalCareer(w, wd);
  stepVacancies(w); stepLocalLife(w);
  dayEnd(w); // országmodul: a nap végi teendők és a világ többi választása
  if (w.us) usPort().usDay(w); // az Egyesült Államok mély modellje (háttérország)
  watchPolitics(w); // a krónika figyelője a nap minden változása után fut
  if (n.elections.length > el0) pause = 'election'; else if (gov0 !== n.government?.no) pause = 'government'; else if (n.situations.filter((s) => s.mine).length > before || w.player?.local?.pending?.day === w.day) pause = 'decision';
  void r; return pause;
}
function monthly(w: World): void {
  const n = w.nation, e0 = w.countries[w.focus].eco, k = 'wage12:', t = ymd(w.day); void k;
  stepYearbook(w); // világévkönyv: január 1-jén az előző év végi állapot rögzítése; csak olvas
  stepWorld(w); stepIntl(w); stepCabinet(w); stepParties(w); stepActors(w); stepLife(w); if (n.id === 'HUN') stepLocalGov(w, rngOf(w, 'localgov'));
  // 12 hónappal korábbi reálbér a megélhetési mutatóhoz
  const S = n.series; if (!S.from) S.from = w.day; const push = (key: string, v: number) => { (S.v[key] ??= []).push(Math.round(v * 1e5) / 1e5); };
  const c = w.countries[w.focus], e = c.eco; push('wage', e.wage); const l = S.v.wage; n.effect.wage12 = l[Math.max(0, l.length - 13)];
  push('gdp', e.gdp); push('real', e.real); push('growth', e.growth); push('infl', e.infl); push('unemp', e.unemp); push('debt', e.debt); push('deficit', e.deficit); push('rate', e.rate); push('sat', n.satisfaction); push('approval', n.approval); push('pop', c.demo.pop); push('living', e.living); push('trust', e.trust); push('health', e.health); push('human', e.human); push('housing', e.housing); push('energy', e.energy.cost); push('clean', e.energy.clean); push('fx', e.fx); push('conf', e.confidence);
  for (const p of n.parties) if (p.active) { const q = (S.v['p:' + p.id] ??= []); while (q.length < l.length - 1) q.push(0); q.push(Math.round((n.support[p.id] ?? 0) * 1e4) / 1e4); }
  macroNews(w); trimNews(w); void e0;
  if (t.m === 1) { // éves archívum más országokról
    const A = ((w.nation.effect.years ?? 0) as number) + 1; n.effect.years = A;
  }
  if (w.us) usPort().usMonth(w); // az Egyesült Államok mély modellje: az országsor még az intézményi lépés előtt frissül
  stepIdeology(w); stepPolity(w); // pártprofilok, intézményi mutatók, rezsimbesorolás; a demokráciaindexet is ez számolja
}
function runScheduled(w: World, what: string, d: Record<string, unknown>): void {
  const n = w.nation;
  switch (what) {
    case 'learn': learn(w, d as never); break;
    case 'referendum': referendum(w, d as never); break;
    case 'noconfidence': noConfidence(w, String(d.by), String(d.candidate)); break;
    case 'stepdown': { const p = party(n, String(d.party)); const L = actor(n, p?.leader); if (p?.active && L && L.id !== w.player?.actor && !(n.government?.pm === L.id && !n.government.caretaker)) { { const y = whyOf(w, 'leader:' + p.id); because(w, 'leader:' + p.id, y.length ? y : ['a pártelnök lemondott a párt éléről'], 240); } // az ok a tisztújításig érvényes
      news(w, { topic: 'party', w: 0.66, title: L.q ? `${L.name} távozott a ${p.short} éléről` : `Lemond a pártelnökségről ${L.name}`, body: L.q ? `${L.name} távozott a tisztségből. Az utódról a párt kongresszusa dönt. (Szimulált esemény.)` : `${L.name} vállalta a felelősséget a ${p.short} eredményéért. Az utódról a párt kongresszusa dönt.`, actors: [L.id], tone: -0.2 }); /* valós személynél nincs megnevezett indok */ startThread(w, 'leadership', { actors: ['', L.id], data: { party: p.id, child: 1, forced: 1 }, delay: 12 }); } break; }
    case 'formation': startFormation(w); break;
  }
}
export { isPlayerPm };
