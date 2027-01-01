/** Választások lebonyolítása: szavazatszámok, mandátumkiosztás a választási rendszer szerint, archív jegyzőkönyv. */
import { isResidual, isScattered, residualId } from '../world/residual.ts';
import { affinity, runoff } from './runoff.ts';
import { capitalIsDocumented, runLocal } from '../local/sim.ts';
import { BLOC_HU } from '../local/data.ts';
import type { ElectionRecord, Nation, PartyId, World } from '../world/types.ts';
import { SIM, actor, because, forget, isPlayerParty, news, party, politicians, rngOf, seatsOf, shiftSupport, uid, unseatParty } from '../game/context.ts';
import { tally, activeParties, partyPull, type Tally } from '../society/model.ts';
import { ledgerElection } from '../society/ledger.ts';
import { allocate, applyThreshold, countPlurality, hungarian, hungarian89, largestRemainder, mmp, type ConstituencyResult, type Formula } from '../institutions/electoral.ts';
import { HISTORIC_BEFORE, REFORM_FROM, REGIONAL_SEATS } from '../institutions/modules/hu-history.ts';
import { clamp, dexp } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { poolOf } from '../actors/names.ts';
import { ROW } from '../world/data.ts';
import { reformHungary2011, seatMps } from '../world/nation.ts';
import { closeCampaign } from './campaign.ts';
import { formGovernment, startFormation } from './formation.ts';
import { say } from '../events/text.ts';
import { num, pct, theW, translative } from '../i18n/hungarian.ts';
import { fmtDate, iso, parseDay, ymd } from '../core/calendar.ts';
import { POLICY } from '../gov/policies.ts';
import { norm } from '../gov/effects.ts';
import { afterParliamentElection, candidacyVotes } from '../career/national.ts';
import { headTermEnds, nextRegular } from '../institutions/rules.ts';
import { collegeElection, headTakesOffice } from '../institutions/country.ts';

/** az 1989. évi törvény szerint listás mandátumot nem kapó magyar gyűjtősorok */
const BARRED = ['EGYEB', 'NEMZ'];
export interface Count { cons: ConstituencyResult[]; list: Record<PartyId, number>; listCons: Record<PartyId, number>[]; turnout: number; valid: number; tally: Tally }

/** A szavazatok „leadása”: a modell arányaihoz körzeti és országos bizonytalanság társul. */
export function castVotes(w: World, r: Rng, o: { shift?: number; swing?: number; smc?: boolean; party?: Record<PartyId, number> } = {}): Count {
  const n = w.nation, ps = activeParties(n), extra = n.campaign?.boost, sw = o.swing ?? 0.035;
  const nat = Object.fromEntries(ps.map((p) => [p, r.n(0, sw)])); const boost: Record<string, Record<string, number>> = {};
  for (const x of n.regions) boost[x.id] = Object.fromEntries(ps.map((p) => [p, (extra?.[x.id]?.[p] ?? 0) + nat[p] + r.n(0, 0.03) + (o.party?.[p] ?? 0)]));
  const shift = (o.shift ?? 0) + r.n(0, 0.012), L = tally(n, ps, 'list', boost, shift), S = o.smc === false ? null : tally(n, ps, 'smc', boost, shift);
  const loose = new Set(n.parties.filter(isScattered).map((p) => p.id)), cons: ConstituencyResult[] = [], listCons: Record<PartyId, number>[] = [], list: Record<PartyId, number> = Object.fromEntries(ps.map((p) => [p, 0])); let valid = 0, el = 0;
  n.cons.forEach((c, ci) => {
    const v = Math.round(L.turnout[ci] * c.electors * 0.99), lv: Record<PartyId, number> = {}, sv: Record<PartyId, number> = {}; el += c.electors;
    ps.forEach((p, i) => { lv[p] = Math.round(v * L.cons[ci][i]); list[p] += lv[p]; valid += lv[p]; if (S && !loose.has(p)) sv[p] = Math.round(v * S.cons[ci][i] * dexp(r.n(0, 0.05))); });
    listCons.push(lv); if (S) cons.push(countPlurality(c.id, c.region, sv));
  });
  return { cons, list, listCons, turnout: valid / el / 0.99, valid, tally: L };
}

/** Mandátumok a rendszer típusa szerint; visszaadja az egyéni győzteseket és a jegyzőkönyvi részleteket. */
export function allocateSeats(w: World, c: Count, r: Rng): { seats: Record<PartyId, number>; winners: Record<string, PartyId>; smc?: Record<string, number>; listSeats?: Record<string, number>; fragments?: Record<string, number>; list: Record<PartyId, number>; note?: string } {
  const n = w.nation, e = n.electoral, total = w.countries[n.id].inst.lower.seats, win: Record<string, PartyId> = {}, f = e.formula as Formula;
  const list = { ...c.list }, votes = Object.entries(list).map(([id, v]) => ({ id, votes: v, threshold: party(n, id)?.threshold ?? e.threshold }));
  for (const x of c.cons) win[x.id] = x.winner;
  const count = (x: Record<string, PartyId>) => { const o: Record<string, number> = {}; for (const p of Object.values(x)) o[p] = (o[p] ?? 0) + 1; return o; };
  switch (e.kind) {
    case 'hu': {
      // levélszavazatok: a legutóbbi hivatalos megoszlás a pártok támogatottságával együtt mozog
      const postal = Object.entries(n.effect).filter(([k]) => k.startsWith('postal:')).map(([k, v]) => [k.slice(7), v] as const); for (const [p, v] of postal) if (list[p] !== undefined && party(n, p)?.active) { list[p] += Math.round(v * clamp((n.support[p] ?? 0.05) / Math.max(0.03, n.effect['sup0:' + p] ?? n.support[p] ?? 0.05), 0.3, 1.8)); }
      const h = hungarian({ lists: Object.entries(list).filter(([p]) => p !== 'EGYEB').map(([id, v]) => ({ id, votes: v, threshold: party(n, id)?.threshold ?? 0.05, minority: id === 'NEMZ' })), constituencies: c.cons, listSeats: e.listSeats });
      if (!e.winnerCompensation) { const g = hungarian({ lists: Object.entries(list).filter(([p]) => p !== 'EGYEB').map(([id, v]) => ({ id, votes: v, threshold: party(n, id)?.threshold ?? 0.05, minority: id === 'NEMZ' })), constituencies: c.cons, listSeats: e.listSeats, fragments: h.losing }); return { seats: g.total, winners: win, smc: g.smc, listSeats: g.list, fragments: g.fragments, list }; }
      return { seats: h.total, winners: win, smc: h.smc, listSeats: h.list, fragments: h.fragments, list };
    }
    case 'hu89': {
      // 1989. évi XXXIV. törvény: kétfordulós egyéni választás, húsz területi lista, országos kompenzációs lista a töredékszavazatokból
      const frag: Record<string, number> = {}; let second = 0;
      c.cons.forEach((x, i) => {
        const o = Object.entries(x.votes).sort((a, b) => b[1] - a[1]); if (!o.length) return; let wn = o[0][0];
        // az első forduló érvényes, ha a választók több mint fele szavazott, és eredményes, ha egy jelölt megszerzi az érvényes szavazatok több mint felét
        if (!(c.tally.turnout[i] > 0.5 && o[0][1] * 2 > x.valid)) { second++; wn = secondRound(n, x.votes, x.valid, r); }
        win[x.id] = wn; for (const [p, v] of o) if (p !== wn) frag[p] = (frag[p] ?? 0) + v;
      });
      const per: Record<string, Record<string, number>> = {}; n.cons.forEach((q, i) => { const o = (per[q.region] ??= {}); for (const [p, v] of Object.entries(c.listCons[i])) o[p] = (o[p] ?? 0) + v; });
      const thr = (p: string): number => party(n, p)?.threshold ?? e.threshold, reg = n.regions.map((x) => ({ id: x.id, seats: REGIONAL_SEATS[x.id] ?? 0, votes: per[x.id] ?? {} }));
      const h = hungarian89({ counties: reg, smcFragments: frag, threshold: e.threshold, joint2: 2 * e.threshold, joint3: 3 * e.threshold, members: Object.fromEntries(Object.keys(list).map((p) => [p, thr(p) >= 3 * e.threshold - 1e-9 ? 3 : thr(p) >= 2 * e.threshold - 1e-9 ? 2 : 1])), barred: BARRED, nationalSeats: Math.max(0, total - e.smcSeats - reg.reduce((a, x) => a + x.seats, 0)) });
      const smc = count(win), ls: Record<string, number> = {}, seats: Record<string, number> = { ...smc }; for (const o of [h.regional, h.national]) for (const [p, k] of Object.entries(o)) { ls[p] = (ls[p] ?? 0) + k; seats[p] = (seats[p] ?? 0) + k; }
      return { seats, winners: win, smc, listSeats: ls, fragments: h.fragments, list, note: `Az 1989. évi XXXIV. törvény szerint: kétfordulós egyéni választás (${second} körzetben volt második forduló), területi listák, országos kompenzációs lista. A második forduló átszavazásai a pártok közelségéből számított modellértékek.` };
    }
    case 'fptp': return { seats: count(win), winners: win, smc: count(win), list };
    case 'irv': case 'tworound': {
      const irv = e.kind === 'irv'; for (const x of c.cons) { const q = runoff(n, x.votes, x.valid, irv ? 0.97 : 0.72); win[x.id] = q.b && q.margin + r.n(0, 0.008) < 0 ? q.b : q.a; }
      return { seats: count(win), winners: win, smc: count(win), list, note: irv ? 'A kieső jelöltek szavazatait a további rangsor, itt a pártok közelsége alapján osztottuk át.' : 'A második forduló szavazatait a pártok közötti közelség alapján osztottuk át.' };
    }
    case 'pr': { const t = applyThreshold(votes), m = allocate(t.in.length ? t.in : votes, total, f); return { seats: Object.fromEntries(m), winners: {}, list }; }
    case 'pr_regional': {
      const t = applyThreshold(votes), ok = new Set((t.in.length ? t.in : votes).map((x) => x.id)), per = new Map<string, Record<string, number>>(); n.cons.forEach((q, i) => { const o = per.get(q.region) ?? {}; for (const [p, v] of Object.entries(c.listCons[i])) if (ok.has(p)) o[p] = (o[p] ?? 0) + v; per.set(q.region, o); });
      const rs = largestRemainder(n.regions.map((x) => ({ id: x.id, votes: x.pop })), total), seats: Record<string, number> = {}; for (const x of n.regions) { const k = rs.get(x.id) ?? 0; if (k) for (const [p, s] of allocate(Object.entries(per.get(x.id) ?? {}).map(([id, v]) => ({ id, votes: v })), k, f)) seats[p] = (seats[p] ?? 0) + s; }
      return { seats, winners: {}, list };
    }
    case 'mmp': { const smc = count(win), s = mmp(votes, smc, total, e.threshold, 'saintelague'); for (const x of [...c.cons].sort((a, b) => a.margin / a.valid - b.margin / b.valid)) if ((count(win)[x.winner] ?? 0) > (s[x.winner] ?? 0)) delete win[x.id]; return { seats: s, winners: win, smc, list, note: 'A listás aránynál több egyéni győzelem esetén a legszorosabb körzeti győztesek nem jutnak mandátumhoz.' }; }
    case 'parallel': { const smc = count(win), t = applyThreshold(votes), l = Object.fromEntries(allocate(t.in.length ? t.in : votes, e.listSeats, f)), seats = { ...smc }; for (const [p, s] of Object.entries(l)) seats[p] = (seats[p] ?? 0) + s; return { seats, winners: win, smc, listSeats: l, list }; }
    default: return { seats: Object.fromEntries(n.parties.filter((p) => seatsOf(n, p.id)).map((p) => [p.id, seatsOf(n, p.id)])), winners: {}, list };
  }
}
/**
 * Második forduló az 1989. évi XXXIV. törvény szerint: a legalább 15 százalékot elért, de legalább a három legtöbb szavazatot kapott jelölt indulhat, relatív többség dönt.
 * Modell: a kiesők szavazóinak 72 százaléka szavaz tovább a pártok közelsége szerint; a harmadik és további helyről indulók szavazóinak fele a két első jelölt egyikére szavaz át.
 * Visszalépés (modell): a harmadik vagy hátrébb álló jelölt visszalép, ha a pártja szoros viszonyban (legalább 25 pont) van a két első jelölt valamelyikének pártjával; szavazóinak 80 százaléka a szövetségesre szavaz.
 * Egyszerűsítés: közös jelöltek, a második forduló érvényességi küszöbe (25%) és érvénytelen első forduló utáni teljes újraindulás nincs külön modellezve.
 */
function secondRound(n: Nation, votes: Record<PartyId, number>, valid: number, r: Rng): PartyId {
  const s = Object.entries(votes).sort((a, b) => b[1] - a[1]); if (s.length < 2) return s[0][0];
  const k = Math.max(Math.min(3, s.length), s.filter((x) => x[1] >= 0.15 * valid).length), In = s.slice(0, k), v: Record<string, number> = Object.fromEntries(In);
  const give = (q: PartyId, x: number, to: [string, number][]): void => { const wt = to.map(([p]) => dexp(3 * affinity(n, q, p))), ws = wt.reduce((a, b) => a + b, 0) || 1; to.forEach(([p], i) => { v[p] += (x * wt[i]) / ws; }); };
  const allyOf = (q: PartyId): string | undefined => { const rel = party(n, q)?.relations ?? {}; return In.slice(0, 2).filter(([p]) => (rel[p] ?? 0) >= 25).sort((a, b) => (rel[b[0]] ?? 0) - (rel[a[0]] ?? 0))[0]?.[0]; };
  for (const [q, x] of s.slice(k)) give(q, x * 0.72, In);
  for (const [q, x] of In.slice(2)) { const al = allyOf(q); if (al) { v[q] = 0; v[al] += x * 0.8; } else { v[q] -= x * 0.5; give(q, x * 0.5, In.slice(0, 2)); } }
  const o = Object.entries(v).sort((a, b) => b[1] - a[1]); return (o[0][1] - o[1][1]) / valid + r.n(0, 0.008) < 0 ? o[1][0] : o[0][0];
}
/** Dokumentált jogszabályváltozás a 2011 előtti szabályokkal indult játékban: a 2011. évi CCIII. törvény az első, 2012 utáni általános választástól érvényes. */
function reform2011(w: World): void {
  const n = w.nation; if (n.id !== 'HUN' || n.electoral.kind !== 'hu89' || iso(w.day) < REFORM_FROM) return;
  reformHungary2011(n, w.countries[n.id]);
  news(w, { topic: 'politics', w: 0.7, title: 'Új választási szabályok: 199 képviselő, 106 egyéni választókerület', body: 'A 2011. évi CCIII. törvény szerint ez az első választás az új rendszerben: egy forduló, 106 egyéni választókerület és 93 országos listás mandátum a korábbi 386 helyett. A jogszabályváltozás dokumentált tény; a választókerületek a mai beosztás szerint szerepelnek.', actors: [], tone: 0 });
}
const names = (n: Nation, ids: string[]): ElectionRecord['names'] => Object.fromEntries(ids.map((id) => [id, [party(n, id)?.short ?? id, party(n, id)?.color ?? '#888'] as [string, string]]));
const share = (l: Record<string, number>): Record<string, number> => { const s = Object.values(l).reduce((a, b) => a + b, 0) || 1; return Object.fromEntries(Object.entries(l).map(([k, v]) => [k, Math.round((v / s) * 1e5) / 1e5])); };

/** Egypárti rendszer: a jelölteket az állampárt hagyja jóvá, az összetétel a korábbit követi. Hamis, ha a válság többpárti nyitást kényszerít ki. */
function controlled(w: World, a: ReturnType<typeof allocateSeats>): boolean {
  const n = w.nation, c = w.countries[n.id], P = n.government?.parties[0]; if (!P || (c.satisfaction < 24 && c.stability < 0.32)) return false; const tot = c.inst.lower.seats, now: Record<string, number> = {}; for (const m of n.mps) if (m.party) now[m.party] = (now[m.party] ?? 0) + 1;
  for (const p of Object.keys(a.seats)) a.seats[p] = p === P ? 0 : now[p] ?? 0; a.seats[P] = tot - Object.values(a.seats).reduce((x, y) => x + y, 0); for (const k in a.winners) a.winners[k] = P; a.note = 'Nem versengő választás: a jelölteket az állampárt hagyja jóvá.'; return true;
}
/**
 * Másodrendű választás: elnöki rendszerben az a törvényhozási választás, amely nem esik egybe az államfő megválasztásával, nem dönt a végrehajtó
 * hatalomról. Ilyenkor az államfő pártjára kiegyensúlyozó szavazás hat (a választók a törvényhozásban ellensúlyt adnak a hivatalban lévő elnöknek),
 * amelyet a kormány megítélése erősít vagy gyengít: népszerűtlen elnök pártja sokat veszít, népszerűé keveset vagy semmit. A szabály minden elnöki
 * rendszerre érvényes; null, ha a választás a végrehajtó hatalomról is dönt (parlamentáris rendszer, egy napon tartott elnökválasztás).
 * A `shift` a párt szavazói hasznosságának eltolása ezen az egy szavazáson; a támogatottságot magát nem változtatja meg.
 */
export function secondOrder(w: World): { party: PartyId; shift: number; why: string } | null {
  const n = w.nation, g = n.government; if (w.countries[n.id].inst.system !== 'presidential' || !g || headTermEnds(w) - w.day < 270) return null;
  // nagyságrend: 45%-os megítélésnél kb. három százalékpont az országos szavazatarányból (a félidős veszteség dokumentált átlaga), 35%-nál kb. öt és fél
  const shift = clamp(-0.07 - 0.010 * (50 - n.approval), -0.28, 0.05), a = Math.round(n.approval);
  return { party: g.parties[0], shift, why: shift < -0.005 ? `félidős szavazás az elnök pártja ellen: a törvényhozásban ellensúlyt kereső és a kormánnyal elégedetlen választók (a kormány megítélése ${a}%)` : `a kormány megítélése kedvező (${a}%), ezért az elnök pártját a félidőben nem sújtotta ellenszavazás` };
}
export function parliamentaryElection(w: World): ElectionRecord {
  const n = w.nation, r = rngOf(w, 'election'), c = w.countries[n.id], spec = c.inst, before = Object.fromEntries(n.parties.map((p) => [p.id, seatsOf(n, p.id)])), last = n.elections.filter((e) => e.kind === 'parliament').at(-1);
  reform2011(w);
  const so = secondOrder(w), ct = castVotes(w, r, so ? { party: { [so.party]: so.shift } } : {}), a = allocateSeats(w, ct, r); if (spec.system === 'oneparty' && !controlled(w, a)) spec.system = 'parliamentary'; const sh = share(a.list), ids = Object.keys(sh).filter((p) => sh[p] > 0.0005 || a.seats[p]);
  if (candidacyVotes(w, ct)) Object.assign(a, allocateSeats(w, ct, r)); // a játékos egyéni jelöltsége a saját körzetében
  const rec: ElectionRecord = { id: uid(n, 'e'), day: w.day, country: n.id, kind: 'parliament', simulated: true, turnout: ct.turnout, list: Object.fromEntries(ids.map((p) => [p, sh[p]])), seats: Object.fromEntries(Object.entries(a.seats).filter((x) => x[1])), smc: a.smc, listSeats: a.listSeats, fragments: a.fragments, winners: a.winners, shares: Object.fromEntries(n.cons.map((q, i) => [q.id, roundShares(ct.cons[i]?.votes ?? ct.listCons[i])])), names: names(n, ids), valid: Object.values(a.list).reduce((x, y) => x + y, 0), note: a.note };
  if (so) rec.second = { party: so.party, shift: Math.round(so.shift * 1e4) / 1e4, why: so.why }; // a félidős hatás visszakövethető: melyik pártra, mekkora és miért
  ledgerElection(w, rec, ct.tally.national, partyPull, so); // az okbontás a kampány lezárása előtt készül: mi mozgatta a pártok támogatottságát az előző választás óta (rec.causes)
  for (const e of n.elections.filter((x) => x.kind === 'parliament' && x.simulated).slice(0, -2)) delete e.shares; // a mentés méretének korlátozása
  n.elections.push(rec); closeCampaign(w);
  seatMps(n, r, poolOf(n.id, ROW.get(n.id)?.sub), a.seats, a.winners, ymd(w.day).y);
  c.lastElection = w.day; let nx = w.day + Math.round(spec.lower.termMonths * 30.4375); if (n.id === 'HUN') { const y = ymd(w.day).y + 4; nx = sundayIn(y, 4, 2); } else if (spec.rules) nx = nextRegular(c, w.day); /* országmodul: a naptárszabály szerinti nap */ c.nextElection = nx;
  const o = Object.entries(rec.seats).sort((x, y) => y[1] - x[1]), lead = (o.find(([p]) => !residualId(n.parties, p)) ?? o[0]), W = party(n, lead[0])!, none = isResidual(W) /* a gyűjtősor nem párt, ezért nem nyer választást: ez az eset az, amikor egyik párt sem jutott mandátumhoz */, L = actor(n, W.leader), prevTop = last ? Object.entries(last.seats).filter(([p]) => !residualId(n.parties, p)).sort((x, y) => y[1] - x[1])[0]?.[0] : '', ps = Object.entries(rec.list).sort((x, y) => y[1] - x[1]);
  const S = n.mps.length, maj = !none && lead[1] * 2 > S, sup = !none && lead[1] * 3 >= S * 2;
  news(w, { topic: 'election', w: 1, title: say(n, r, none ? ['Egyik párt sem jutott mandátumhoz: független és egyéb képviselők ülnek a házban'] : prevTop !== W.id ? [`Fordulat: ${W.short} nyerte a választást`, `Új győztes: ${W.short}`] : [`Ismét ${W.short} nyert`, `Megtartotta első helyét a ${W.short}`]), body: `${o.map(([p, s]) => `${party(n, p)?.short} ${s}`).join(', ')} mandátum. ${spec.rules && n.id !== 'HUN' && !n.electoral.listSeats ? 'Az országos szavazatarány' : 'A listás szavazatok'}: ${ps.slice(0, 5).map(([p, s]) => `${party(n, p)?.short} ${pct(s, 2)}`).join(', ')}. A részvétel ${pct(ct.turnout)}. ${spec.system === 'presidential' ? (maj ? 'A győztes pártnak többsége van a házban.' : 'Egyik pártnak sincs többsége a házban.') : sup && !(spec.rules && n.id !== 'HUN') ? 'A győztes kétharmados többséget szerzett.' : maj ? 'A győztes egyedül is kormányt alakíthat.' : 'Egyik párt sem szerzett abszolút többséget.'}`, actors: L ? [L.id] : [], tone: 0.1, data: { election: rec.id } });
  aftermath(w, before, rec, r);
  afterParliamentElection(w, rec); // a játékos mandátuma és az összeférhetetlenség
  // törvényjavaslatok a ciklussal megszűnnek
  for (const b of n.bills) if (!['law', 'rejected', 'withdrawn'].includes(b.stage)) { b.stage = 'withdrawn'; b.note = 'a ciklus vége'; }
  forget(w, 'gov'); because(w, 'gov', [`a ${fmtDate(w.day).replace(/\.$/, '')}-i választás eredménye: ${o.slice(0, 4).map(([p, s]) => `${party(n, p)?.short ?? p} ${s}`).join(', ')} mandátum a ${S}-ból`], 200); // a választás utáni kormány első oka maga az eredmény
  if (spec.system !== 'presidential') startFormation(w);
  else if (collegeElection(w, rec)) { /* országmodul: elektori elnökválasztás, a győztes a beiktatás napján lép hivatalba */ }
  else if (headTermEnds(w) - w.day < 270 || !n.government) presidentialGov(w, r, rec);
  else { // félidős választás: az elnök marad, a törvényhozási erőviszony változik
    forget(w, 'gov'); const g = n.government, s = rec.seats[g.parties[0]] ?? 0; g.caretaker = false; g.coherence = clamp(g.coherence + (s * 2 > n.mps.length ? 0.06 : -0.06), 0.1, 1);
    news(w, { topic: 'election', w: 0.86, title: s * 2 > n.mps.length ? 'Félidős választás: az elnök pártja többségben' : 'Félidős választás: ellenzéki többség az elnökkel szemben', body: `${actor(n, g.pm)?.name ?? 'Az elnök'} pártja ${s} helyet szerzett a ${n.mps.length} közül. ${s * 2 > n.mps.length ? 'A kormány a saját szavazataival is átviheti a javaslatait.' : 'A következő években minden törvényhez és a költségvetéshez is alku kell.'}${so ? ` Az eredmény egyik oka: ${so.why}.` : ''}`, actors: [g.pm], data: { election: rec.id } });
  }
  return rec;
}
const roundShares = (v: Record<string, number>): Record<string, number> => { const s = Object.values(v).reduce((a, b) => a + b, 0) || 1; return Object.fromEntries(Object.entries(v).filter((x) => x[1] / s > 0.002).map(([k, x]) => [k, Math.round((x / s) * 1e4) / 1e4])); };
export function sundayIn(y: number, m: number, nth: number): number { let d = Math.floor(Date.UTC(y, m - 1, 1) / 864e5); while ((((d + 4) % 7) + 7) % 7) d++; return d + (nth - 1) * 7; }

/** Következmények a pártokra: tekintély, pénz, vezetőváltás esélye, parlamenten kívülre kerülés. */
function aftermath(w: World, before: Record<string, number>, rec: ElectionRecord, r: Rng): void {
  const n = w.nation;
  for (const p of n.parties) {
    if (!p.active) continue; const s = rec.seats[p.id] ?? 0, d = s - (before[p.id] ?? 0), v = rec.list[p.id] ?? 0; n.effect['sup0:' + p.id] = Math.max(0.01, v);
    p.funds = Math.round(p.funds + 260 * v * 4 + s * 4); p.org = clamp(p.org + clamp(d / n.mps.length, -0.25, 0.25) * 0.7, 0.05, 0.97);
    p.cohesion = clamp(p.cohesion + (d > 0 ? 0.05 : -0.10 * clamp(-d / Math.max(8, before[p.id] ?? 8), 0, 1)), 0.2, 0.95);
    for (const x of p.pledges) if (x.state === 'open' && !n.government?.parties.includes(p.id)) x.day = w.day;
    if (n.government?.parties.includes(p.id)) { for (const x of p.pledges) if (x.state === 'open' && x.day < n.government.since + 60) { x.state = 'broken'; } }
    const L = actor(n, p.leader); if (L) { L.approval = clamp(L.approval + clamp((d / n.mps.length) * 60, -14, 12), 5, 90); if (d < -0.25 * (before[p.id] ?? 0) && (before[p.id] ?? 0) > 3 && !isPlayerParty(w, p.id) && r.bool(0.35 + 0.35 * L.traits.integrity)) { n.schedule.push({ day: w.day + r.int(1, 5), what: 'stepdown', data: { party: p.id } }); because(w, 'leader:' + p.id, [`a ${p.short} a ${fmtDate(w.day).replace(/\.$/, '')}-i választáson ${before[p.id]} helyett ${s} mandátumot szerzett (listás eredménye ${pct(v)})`, 'a pártelnök a választási eredmény után távozott a párt éléről'], 8); } }
    if (!s && v < 0.006 && r.bool(0.35) && !isPlayerParty(w, p.id) && p.id !== 'NEMZ') { unseatParty(n, p.id); p.active = false; if (isResidual(p)) continue; /* a gyűjtősor nem szervezet: a megszűnése nem hír */ because(w, 'party:' + p.id, [`a párt a ${fmtDate(w.day).replace(/\.$/, '')}-i választáson ${pct(v, 2)}-ot ért el, és nem szerzett mandátumot`, 'a párt a választás után kimondta a feloszlását']); news(w, { topic: 'party', w: 0.4, title: `Megszűnik a ${p.short}`, body: `A párt ${pct(v, 2)}-os eredménye után kimondta feloszlását.`, actors: [], tone: -0.2 }); }
  }
}
/** Elnöki rendszer: az elnök maga alakít kormányt. `rec`: az egyidejű parlamenti választás, ha van. */
function presidentialGov(w: World, r: Rng, rec: ElectionRecord | null): void {
  const n = w.nation, res = presidentVote(w, r); const P = res.winner, L = actor(n, party(n, P)!.leader)!; n.president = { actor: L.id, since: w.day, until: w.day + Math.round(w.countries[n.id].inst.head.termMonths * 30.44) + 75 }; // a beiktatás hetekkel a választás után van
  news(w, { topic: 'election', w: 0.98, title: `${L.name} az új elnök`, body: `${res.rounds > 1 ? 'A második fordulóban' : 'Már az első fordulóban'} a szavazatok ${pct(res.final)}-ával győzött. Pártjának ${rec ? rec.seats[P] ?? 0 : seatsOf(n, P)} képviselői helye van.`, actors: [L.id], data: rec ? { election: rec.id } : {} });
  const fr = Object.entries(res.first).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, v]) => `${party(n, p)?.short ?? p} ${pct(v)}`).join(', '), how = `${res.rounds > 1 ? 'a második fordulóban' : 'már az első fordulóban'} a szavazatok ${pct(res.final)}-ával győzött`;
  because(w, 'head', [`elnökválasztás: a ${party(n, P)!.short} jelöltje ${how}`, `a jelöltek aránya az első fordulóban (jelölő párt szerint): ${fr}`, 'az elnökjelöltek esélyét pártjuk támogatottsága és a jelöltek megítélése adja (véletlen taggal)']);
  forget(w, 'gov'); because(w, 'gov', [`elnöki rendszer: a kormányt a megválasztott elnök alakítja; a ${party(n, P)!.short} jelöltje ${how}`, `a jelöltek aránya az első fordulóban (jelölő párt szerint): ${fr}`, `az elnök pártjának ${rec ? rec.seats[P] ?? 0 : seatsOf(n, P)} helye van a törvényhozásban`], 2);
  n.government!.caretaker = false; formGovernment(w, [P], L.id);
}
/** Elnök-, illetve államfőválasztás. A gyűjtősorra („egyéb” jelöltekre) adott szavazat beleszámít az arányokba, de jelöltként nem nyerhet és a második fordulóba nem jut; a szavazói ott ugyanúgy átszavaznak, mint a kiesett pártoké. */
export function presidentVote(w: World, r: Rng): { winner: PartyId; final: number; rounds: number; first: Record<PartyId, number> } {
  const n = w.nation, l = n.parties.filter((p) => p.active).map((p) => { const L = actor(n, p.leader); return [p.id, (n.support[p.id] ?? 0.001) * dexp(((L?.approval ?? 45) - 48) * 0.02 + 0.5 * ((L?.traits.charisma ?? 0.5) - 0.5) + r.n(0, 0.08))] as [string, number]; }), s = l.reduce((a, x) => a + x[1], 0), first = Object.fromEntries(l.map(([p, v]) => [p, v / s])), all = Object.entries(first).sort((a, b) => b[1] - a[1]), o = all.filter(([p]) => !residualId(n.parties, p));
  if (!o.length) return { winner: n.government?.parties[0] ?? all[0][0], final: 0, rounds: 1, first }; // párt nélkül nincs jelölt: a hivatalban lévő marad
  if (o.length < 2 || o[0][1] > 0.5) return { winner: o[0][0], final: o[0][1], rounds: 1, first };
  let a = o[0][1], b = o[1][1]; for (const [q, v] of all) { if (q === o[0][0] || q === o[1][0]) continue; const k = 1 / (1 + dexp((affinity(n, q, o[1][0]) - affinity(n, q, o[0][0])) * 3)); a += v * 0.75 * k; b += v * 0.75 * (1 - k); }
  const t = a / (a + b) + r.n(0, 0.008); return { winner: t >= 0.5 ? o[0][0] : o[1][0], final: Math.max(t, 1 - t), rounds: 2, first };
}

/** Államfőválasztás: parlamenti (Magyarország: kétharmad, majd egyszerű többség) vagy közvetlen. */
export function headElection(w: World): void {
  if (headTakesOffice(w)) return; // országmodul: a szabály szerint megválasztott államfő hivatalba lépése
  const c0 = w.countries[w.nation.id]; if (c0.inst.system === 'presidential') { if (c0.nextElection - w.day < 200) w.nation.president.until = c0.nextElection + 45; else presidentialGov(w, rngOf(w, 'election'), null); return; }
  const n = w.nation, r = rngOf(w, 'election'), spec = w.countries[n.id].inst; if (spec.head.by === 'hereditary' || spec.head.by === 'appointed') { n.president.until = w.day + 99999; return; }
  const old = actor(n, n.president.actor), g = n.government; let who = '', body = '';
  const cand = Object.values(n.actors).filter((a) => a.active && a.id !== old?.id && a.id !== g?.pm && a.kind !== 'journalist' && a.id !== w.player?.actor && ymd(w.day).y - a.born > 40).sort((a, b) => b.fame + b.traits.integrity - a.fame - a.traits.integrity).slice(0, 8);
  if (spec.head.by === 'people') { const res = presidentVote(w, r); who = party(n, res.winner)!.leader; const second = politicians(n, res.winner).filter((a) => a.id !== who).sort((a, b) => b.fame - a.fame)[0]; if (g?.pm === who && second) who = second.id; body = `${res.rounds > 1 ? 'A második fordulóban' : 'Az első fordulóban'} ${pct(res.final)}-os eredménnyel győzött.`; n.elections.push({ id: uid(n, 'e'), day: w.day, country: n.id, kind: 'president', simulated: true, turnout: n.turnout, list: res.first, seats: {}, names: names(n, Object.keys(res.first)), valid: 0 });
    because(w, 'election:president', ['közvetlen választás az államfői tisztség betöltésére', `a győztes a ${party(n, res.winner)!.short} jelöltje: ${res.rounds > 1 ? 'a második fordulóban' : 'az első fordulóban'} ${pct(res.final)}`, 'a jelöltek esélyét pártjuk támogatottsága és a jelöltek megítélése adja (véletlen taggal)']);
    because(w, 'head', [`közvetlen államfőválasztás: a ${party(n, res.winner)!.short} jelöltje ${res.rounds > 1 ? 'a második fordulóban' : 'az első fordulóban'} ${pct(res.final)}-os eredménnyel győzött`, g?.pm === party(n, res.winner)!.leader && second ? 'a győztes párt elnöke kormányfő, ezért a tisztséget a párt másik politikusa tölti be' : '']); }
  else {
    const reelect = old && old.active && (n.effect.presTerms ?? 1) < 2 && r.bool(0.35 + 0.3 * (old.approval - 50) / 25); const c = reelect ? old : r.weighted(cand, (a) => 0.1 + a.fame * (a.party && g?.parties.includes(a.party) ? 1.4 : a.party ? 0.15 : 1)); if (!c) return; who = c.id; n.effect.presTerms = reelect ? 2 : 1;
    const gs = g ? g.parties.reduce((a, p) => a + seatsOf(n, p), 0) : 0, yes = Math.round(gs * r.range(0.95, 1)) + Math.round((n.mps.length - gs) * clamp(c.traits.integrity - 0.45, 0, 0.5)); body = yes * 3 >= n.mps.length * 2 ? `Már az első fordulóban megkapta a kétharmadot (${yes} szavazat).` : `A második fordulóban ${yes} szavazattal, egyszerű többséggel választották meg.`;
    because(w, 'head', ['az államfőt a parlament választja', `${yes} szavazatot kapott a ${n.mps.length}-ból: ${yes * 3 >= n.mps.length * 2 ? 'az első fordulóban megvolt a kétharmad' : 'a második fordulóban egyszerű többséggel választották meg'}`, `a kormánypártoknak ${gs} mandátuma van`, c.party && g?.parties.includes(c.party) ? 'a jelöltet a kormányoldal állította' : !c.party ? 'pártonkívüli jelölt' : '']);
  }
  const a = actor(n, who)!; if (old && old.id !== who) old.role = 'volt államfő'; if (spec.head.by === 'parliament') { a.role = spec.head.title; a.party = null; a.kind = 'institution'; if (g) g.ministers = g.ministers.filter((m) => m.actor !== who); for (const p of n.parties) if (p.leader === who) { n.schedule.push({ day: w.day + 2, what: 'stepdown', data: { party: p.id } }); because(w, 'leader:' + p.id, ['a párt elnökét államfővé választották; az államfői tisztség pártelnökséggel nem fér össze'], 4); } } else a.role = spec.head.title;
  a.fame = Math.max(a.fame, 0.6); n.president = { actor: who, since: w.day, until: w.day + Math.round(spec.head.termMonths * 30.4375) };
  news(w, { topic: 'politics', w: 0.8, title: old?.id === who ? `Újraválasztották: ${a.name} marad ${theW(spec.head.title)}` : `${a.name} lett ${theW(spec.head.title)}`, body, actors: [who], tone: 0.1 });
}

/** Önkormányzati választás: régiónkénti többség, a helyi beágyazottság erősebb, a részvétel alacsonyabb. */
export function localElection(w: World): void {
  if (w.nation.id !== 'HUN' && w.countries[w.nation.id].inst.rules) return; // országmodul: a területi választások nincsenek kidolgozva, kitalált naptár szerint nem tartunk választást
  reform2011(w);
  const n = w.nation, r = rngOf(w, 'election'), ct = castVotes(w, r, { shift: -0.16, swing: 0.06, smc: false }), won: Record<string, number> = {}, winners: Record<string, string> = {}, prev = { ...n.localControl };
  // Magyarországon a települési szintű választás dönt (src/local); a régió vezető pártja a vármegyei, illetve a fővárosi közgyűlés legnagyobb frakciója
  const det = runLocal(w, rngOf(w, 'local'), ct.listCons, ct.turnout);
  for (const x of n.regions) { const v: Record<string, number> = {}; n.cons.forEach((c, i) => { if (c.region === x.id) for (const [p, k] of Object.entries(ct.listCons[i])) if (!residualId(n.parties, p)) v[p] = (v[p] ?? 0) + k * (0.6 + 0.8 * (party(n, p)?.org ?? 0.3)) * (n.localControl[x.id] === p ? 1.18 : 1); }); const top = det?.lead[x.id] ?? Object.entries(v).sort((a, b) => b[1] - a[1])[0]?.[0]; if (!top) continue; winners[x.id] = top; won[top] = (won[top] ?? 0) + 1; n.localControl[x.id] = top; const a = det ? null : r.pick(politicians(n, top).filter((q) => !q.q)) ?? null; x.head = { party: top, name: a?.name ?? party(n, top)!.short }; }
  const sh = share(ct.list), ids = Object.keys(sh).filter((p) => sh[p] > 0.002), o = Object.entries(won).sort((a, b) => b[1] - a[1]), flips = Object.keys(winners).filter((k) => prev[k] && prev[k] !== winners[k]);
  n.elections.push({ id: uid(n, 'e'), day: w.day, country: n.id, kind: 'local', simulated: true, turnout: ct.turnout, list: Object.fromEntries(ids.map((p) => [p, sh[p]])), seats: won, winners, names: names(n, ids), valid: ct.valid }); closeCampaign(w);
  because(w, 'election:local', ['a választási naptár szerint esedékes önkormányzati választás', 'a modell a parlamenti választásnál alacsonyabb részvétellel számol, a helyi vezetésnél a pártok szervezettsége és a hivatalban lévő vezetés előnye is számít', `a régiók élén: ${o.slice(0, 4).map(([p, k]) => `${party(n, p)?.short ?? p} ${k}`).join(', ')}${flips.length ? `; ${flips.length} régió vezetése cserélt gazdát` : '; egyetlen régió vezetése sem cserélt gazdát'}`]);
  for (const [p, k] of o) { const P = party(n, p)!; P.org = clamp(P.org + 0.04 * (k / n.regions.length), 0.05, 0.97); shiftSupport(n, p, 0.015); }
  if (det) { const S = det.summary, nm = (b: string): string => party(n, b)?.short ?? BLOC_HU[b] ?? b, ls = (o: Record<string, number>, k = 3): string => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, k).map(([b, c]) => `${nm(b)} ${num(c)}`).join(', '); n.elections.at(-1)!.local = S; news(w, { topic: 'election', w: 0.86, title: say(n, r, [`Önkormányzati választás: a nagyobb városok élén ${ls(S.towns)}`, `Döntöttek a települések: ${num(S.flips)} polgármesteri szék cserélt gazdát`]), body: `Polgármesterek jelölő szervezet szerint: ${ls(S.mayors, 4)}. A főpolgármester ${S.capital.name} (${nm(S.capital.bloc)}). Vármegyei közgyűlési helyek: ${ls(S.county, 4)}. A részvétel ${pct(ct.turnout)}.${w.local && capitalIsDocumented(w.local) ? ` ${SIM}` : ''}`, data: { election: n.elections.at(-1)!.id } }); return; }
  news(w, { topic: 'election', w: 0.82, title: say(n, r, [`Önkormányzati választás: ${o.map(([p, k]) => `${party(n, p)?.short} ${k}`).slice(0, 3).join(', ')} régió`, `Döntöttek a helyi vezetőkről: ${party(n, o[0][0])?.short} az élen`]), body: `${flips.length ? `${flips.length} régió vezetése cserélt gazdát: ${flips.slice(0, 4).map((k) => n.regions.find((x) => x.id === k)?.name).join(', ')}.` : 'Egyetlen régió vezetése sem cserélt gazdát.'} A részvétel ${pct(ct.turnout)}.`, data: { election: n.elections.at(-1)!.id } });
}
/** Európai parlamenti választás: országos lista, d'Hondt, 5%. */
export function epElection(w: World): void {
  if (w.nation.id === 'HUN' && w.start < parseDay(HISTORIC_BEFORE) && !w.countries.HUN.orgs.includes('EU')) { closeCampaign(w); return; } // történelmi kezdőpont: a csatlakozás előtt nincs európai parlamenti választás
  const n = w.nation, r = rngOf(w, 'election'), seats = n.id === 'HUN' ? 21 : Math.max(6, Math.round(6 + Math.sqrt(w.countries[n.id].demo.pop) * 9)), ct = castVotes(w, r, { shift: -0.12, swing: 0.05, smc: false }), l = Object.entries(ct.list).map(([id, votes]) => ({ id, votes, threshold: 0.05 })), t = applyThreshold(l), m = Object.fromEntries(allocate(t.in.length ? t.in : l, Math.min(96, seats), 'dhondt')), sh = share(ct.list), ids = Object.keys(sh).filter((p) => sh[p] > 0.002), o = Object.entries(sh).sort((a, b) => b[1] - a[1]);
  n.elections.push({ id: uid(n, 'e'), day: w.day, country: n.id, kind: 'ep', simulated: true, turnout: ct.turnout, list: Object.fromEntries(ids.map((p) => [p, sh[p]])), seats: m, names: names(n, ids), valid: ct.valid }); closeCampaign(w); shiftSupport(n, o[0][0], 0.02);
  because(w, 'election:ep', ['a választási naptár szerint esedékes európai parlamenti választás', 'országos listás szavazás 5%-os küszöbbel; a modell a parlamenti választásnál alacsonyabb részvétellel számol', `a mandátumok: ${Object.entries(m).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p, k]) => `${party(n, p)?.short ?? p} ${k}`).join(', ')}`]);
  news(w, { topic: 'election', w: 0.8, title: say(n, r, [`EP-választás: ${party(n, o[0][0])?.short} az első helyen`, `Európai voksolás: így oszlik meg a ${Math.min(96, seats)} mandátum`]), body: `${Object.entries(m).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).map(([p, s]) => `${party(n, p)?.short} ${s}`).join(', ')} hely. A részvétel ${pct(ct.turnout)}.`, data: { election: n.elections.at(-1)!.id } });
}
/** Népszavazás: a kérdés tartalma, a kormány megítélése és a részvételi küszöb dönt. */
export function referendum(w: World, d: { policy: string; dir: number; by: string; title: string; cause?: string }): void {
  const n = w.nation, r = rngOf(w, 'election'), p = POLICY.get(d.policy)!, cur = n.policy[p.id], to = clamp(cur + d.dir * 2 * p.step, p.min, p.max), dn = norm(p.id, to) - norm(p.id, cur); let yes = 0, tot = 0, turn = 0, size = 0; const g = n.government?.parties[0] ?? '';
  for (const q of n.groups) { const y = 1 / (1 + dexp(-(3.2 * (p.groups[q.id] ?? 0) * Math.sign(dn) + 0.9 * (50 - q.sat) / 25 - 0.35 * (q.aff[g] ?? 0) + r.n(0, 0.25)))); const t = q.turnout * (0.46 + 0.5 * Math.min(1, Math.abs(p.groups[q.id] ?? 0)) + 0.1 * Math.abs(y - 0.5)); yes += q.size * t * y; tot += q.size * t; turn += q.size * t; size += q.size; }
  const T = clamp(turn / size, 0.1, 0.92), Y = yes / tot, spec = w.countries[n.id].inst, valid = T >= spec.referendumQuorum, ok = valid && Y > 0.5;
  n.elections.push({ id: uid(n, 'e'), day: w.day, country: n.id, kind: 'referendum', simulated: true, turnout: T, list: { igen: Y, nem: 1 - Y }, seats: {}, names: { igen: ['Igen', '#00a888'], nem: ['Nem', '#e76624'] }, valid: 0, note: d.title });
  if (ok) { n.policy[p.id] = to; n.effect['chg:' + p.id] = w.day; if (d.by) shiftSupport(n, d.by, 0.05); if (g) shiftSupport(n, g, -0.04); }
  because(w, 'election:referendum', [`a népszavazás kérdése: ${d.title}${party(n, d.by) ? `; kezdeményezte: ${party(n, d.by)!.short}` : ''}`, `az igenek aránya ${pct(Y)}, a részvétel ${pct(T)} (az érvényességhez ${pct(spec.referendumQuorum, 0)} kell)`, !valid ? 'érvénytelen: a részvétel nem érte el a küszöböt' : ok ? 'érvényes és eredményes: a döntés kötelező' : 'érvényes, de a nemek győztek: a szabályozás nem változik', 'a társadalmi csoportok szavazatát a kérdés rájuk gyakorolt hatása, az elégedettségük és a kormányt vezető párthoz való kötődésük adta (véletlen taggal)']);
  news(w, { topic: 'election', w: 0.88, title: say(n, r, !valid ? [`Érvénytelen a népszavazás: ${d.title}`, 'Kevesen mentek el: érvénytelen a népszavazás'] : ok ? [`Az igenek győztek: ${d.title}`, `Érvényes és eredményes népszavazás: ${d.title}`] : [`A nemek győztek: ${d.title}`]), body: `A részvétel ${pct(T)}, az igenek aránya ${pct(Y)}. ${ok ? `Az eredmény kötelező: ${theW(p.name.toLowerCase())} ${num(to, 1)} ${p.unit} lesz.` : valid ? 'A jelenlegi szabályozás marad.' : `Az érvényességhez ${pct(spec.referendumQuorum, 0)}-os részvétel kellett volna.`}`, cause: d.cause, data: { election: n.elections.at(-1)!.id, issue: p.issue } });
}

/**
 * Választási éjszaka: a végeredmény determinisztikus „feldolgozása”. A kisebb településű körzetek gyorsabban készülnek el,
 * ezért a részeredmény eleinte torz – ahogyan a valóságban is.
 */
export function nightState(n: Nation, e: ElectionRecord, t: number): { counted: number; list: Record<PartyId, number>; seats: Record<PartyId, number>; called: Record<string, PartyId>; progress: Record<string, number> } {
  const list: Record<string, number> = {}, called: Record<string, string> = {}, progress: Record<string, number> = {}; let done = 0, tot = 0;
  n.cons.forEach((c, i) => {
    const h = ((i * 2654435761) >>> 0) / 4294967296, start = 0.03 + 0.18 * c.groups[3] / 0.4 + 0.10 * h, len = 0.35 + 0.45 * h, x = clamp((t - start) / len, 0, 1), pr = x * x * (3 - 2 * x); progress[c.id] = pr; tot += c.electors; done += pr * c.electors;
    const sh = e.shares?.[c.id]; if (!sh) return; const o = Object.entries(sh).sort((a, b) => b[1] - a[1]); for (const [p, v] of o) list[p] = (list[p] ?? 0) + v * c.electors * pr;
    const margin = (o[0]?.[1] ?? 0) - (o[1]?.[1] ?? 0); if (o.length && pr > clamp(1.02 - margin * 4.2, 0.12, 0.985)) called[c.id] = e.winners?.[c.id] ?? o[0][0];
  });
  const s = Object.values(list).reduce((a, b) => a + b, 0), counted = done / tot, L = s ? Object.fromEntries(Object.entries(list).map(([k, v]) => [k, v / s])) : {}, mix = clamp((counted - 0.55) / 0.42, 0, 1);
  const out: Record<string, number> = {}; for (const k of new Set([...Object.keys(L), ...Object.keys(e.list)])) out[k] = (L[k] ?? 0) * (1 - mix) + (e.list[k] ?? 0) * mix;
  // becsült mandátum: eldőlt körzetek + a listás helyek arányos részének fokozatos beállása
  const seats: Record<string, number> = {}; for (const p of Object.values(called)) seats[p] = (seats[p] ?? 0) + 1; const total = Object.values(e.seats).reduce((a, b) => a + b, 0);
  const frac = Math.floor(total * clamp(counted * 1.02, 0, 1)); if (counted > 0.985) return { counted: Math.min(1, counted), list: { ...e.list }, seats: { ...e.seats }, called: Object.fromEntries(Object.entries(e.winners ?? called)), progress };
  const cur = Object.values(seats).reduce((a, b) => a + b, 0), rest = Math.max(0, frac - cur), w = Object.entries(e.seats).map(([p, v]) => [p, Math.max(0, v - (seats[p] ?? 0)) * (0.7 + 0.6 * (out[p] ?? 0))] as const), ws = w.reduce((a, x) => a + x[1], 0) || 1; for (const [p, v] of w) seats[p] = (seats[p] ?? 0) + Math.floor((rest * v) / ws);
  return { counted, list: out, seats, called, progress };
}
export { translative };
