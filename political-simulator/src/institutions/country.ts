/**
 * Országmodulok motorja a játszott országban: a modul szabályai szerint vezérli a választás napját, az államfőválasztást,
 * a beiktatási szavazás nélküli kinevezést, az előrehozott választást, a felsőház megújulását és a hírszövegek intézményneveit.
 * A napi léptetés két ponton hívja (dayStart, dayEnd); modul nélküli országban és Magyarországon semmit sem tesz.
 */
import { isResidual } from '../world/residual.ts';
import type { Actor, Country, CountryRules, ElectionRecord, Nation, PartyId, World } from '../world/types.ts';
import { actor, because, forget, isPlayerPm, news, party, politicians, rngOf, seatsOf, uid } from '../game/context.ts';
import { formGovernment, snapElection } from '../politics/formation.ts';
import { presidentVote } from '../politics/election.ts';
import { stepElections } from '../world/diplomacy.ts';
import { initUpper, record, renewUpper, upperBalance } from '../world/archive.ts';
import { fmtDate, iso, parseDay, ymd } from '../core/calendar.ts';
import { clamp, dexp } from '../core/dmath.ts';
import { cap, pct, rag, The, theW, TheW } from '../i18n/hungarian.ts';
import { MODULES, MODULE_IDS } from './modules/index.ts';
import { moduleSpec } from './derive.ts';
import { createActor } from '../actors/create.ts';
import { poolOf } from '../actors/names.ts';
import { ROW } from '../world/data.ts';
import { addMonths, blockedKinds, headTermAt, headTermEnd, headTermEnds, headVoteDay, localize, nextRegular, nextUpper, onOrBefore, snapDay } from './rules.ts';

const DONE = new Set(['law', 'rejected', 'withdrawn']);
const short = (n: Nation, id: string): string => party(n, id)?.short ?? id;
const rows = (n: Nation, o: Record<string, number>): [string, number][] => Object.entries(o).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).map(([p, k]) => [short(n, p), k]);
const names = (n: Nation, ids: string[]): ElectionRecord['names'] => Object.fromEntries(ids.map((id) => [id, [short(n, id), party(n, id)?.color ?? '#888'] as [string, string]]));
const govNames = (n: Nation): string => (n.government?.parties ?? []).map((p) => short(n, p)).join(' – ');
/** a játszott ország szabályai; régi mentésben a modulból pótolja */
function ctx(w: World): { n: Nation; c: Country; R: CountryRules } | null {
  const n = w.nation, c = w.countries[n.id]; if (!c || n.id === 'HUN') return null;
  if (!c.inst.rules && MODULES[n.id]) upgrade(w);
  return c.inst.rules ? { n, c, R: c.inst.rules } : null;
}
/** Régi mentés: a modullal rendelkező országok szabályainak pótlása az első napon, amikor az új motor fut (a folyamatban lévő előrehozott választás napja megmarad). */
function upgrade(w: World): void {
  for (const id of MODULE_IDS) {
    const c = w.countries[id]; if (!c || c.inst.rules) continue;
    c.inst = moduleSpec(c.inst, id); const R = c.inst.rules!, d = nextRegular(c, c.lastElection);
    if (c.nextElection > w.day + 7) c.nextElection = d > w.day + 7 && c.nextElection > d - 60 ? d : Math.max(w.day + 7, onOrBefore(c.nextElection, R.cal.weekday));
    if (id !== w.focus) { const h = headTermAt(id, c.inst, iso(w.day), w.day, parseDay); if (h) { c.headUntil = h.until; c.headTerms = h.terms; } }
    initUpper(c, w.day);
  }
}

/** A nap eleje: az országban értelmetlen eseményszálak tiltása, a választás napjának szabályhoz igazítása, kinevezés, államfőválasztás, előrehozott választás. */
export function dayStart(w: World): void {
  const x = ctx(w); if (!x) return; const { n, c, R } = x;
  for (const k of blockedKinds(c)) { n.effect['last:' + k] = w.day; for (const t of n.threads) if (t.kind === k && !t.over) t.over = true; }
  if (!n.effect.cmRoles) { n.effect.cmRoles = 1; for (const a of Object.values(n.actors)) if (/alkotmánybíróság/i.test(a.role)) a.role = localize(a.role, c); }
  fixElectionDay(w, n, c, R);
  appointing(w, n, c, R);
  if (R.head.by === 'direct' || R.head.by === 'assembly') headSteps(w, n, c, R);
  if (ymd(w.day).d === 1) earlyByGovernment(w, n, c, R);
  // a kormány felsőházi többsége mellett a javaslat nem akad meg a másik házban
  if (c.inst.upper?.elected && c.upper && n.government) { const [g, t] = upperBalance(c, n.government.parties); if (g * 2 > t) for (const b of n.bills) if (!DONE.has(b.stage) && !b.payload?.second) b.payload = { ...b.payload, second: 1 }; }
  if (c.upper?.next === w.day) ownUpperElection(w, n, c, R);
}

/** Játékosparancs előtt: amit az ország szabálya nem enged meg (feloszlatás a kormányfő döntéséből, bizalmi szavazás elnöki rendszerben), azt indoklással elutasítja. Üres szöveg: a parancs mehet. */
export function blockedCommand(w: World, k: string): string {
  const x = ctx(w); if (!x) return ''; const { c, R } = x, title = c.inst.head.title;
  if (k === 'snap') return R.cal.early === 'pm' ? '' : R.cal.early === 'none' ? 'Itt a választás napja rögzített: a törvényhozás nem oszlatható fel.' : R.cal.early === 'head' ? `A feloszlatásról ${theW(title)} dönt; a kormányfő nem írhat ki előrehozott választást.` : 'A törvényhozás csak kormányalakítási vagy bizalmi válság után oszlatható fel; a kormányfő egyedül nem írhat ki előrehozott választást.';
  if ((k === 'confidence' || k === 'noconf') && c.inst.noConfidence === 'none') return 'Elnöki rendszerben a kormány nem függ a törvényhozás bizalmától: nincs bizalmi szavazás és bizalmatlansági indítvány.';
  return '';
}
/** Játékosparancs után: a parancs keltette hírek intézménynevei és az esetleg kiírt előrehozott választás napja azonnal a szabályhoz igazodik. */
export function afterCommand(w: World): void {
  const x = ctx(w); if (!x) return; const { n, c, R } = x;
  fixElectionDay(w, n, c, R); tidyNews(w, n, c);
}
function tidyNews(w: World, n: Nation, c: Country): void {
  for (let i = n.news.length - 1; i >= 0 && n.news[i].day >= w.day - 1; i--) { const it = n.news[i]; if (it.country && it.country !== n.id) continue; it.title = cap(localize(it.title, c)); it.body = localize(it.body, c); }
}
/** A nap vége: a mai választások utókezelése (felsőház, archívum), társbérlet, a világ többi választása, a hírszövegek országhoz igazítása. */
export function dayEnd(w: World): void {
  upgrade(w); stepElections(w);
  const x = ctx(w); if (!x) return; const { n, c, R } = x;
  fixElectionDay(w, n, c, R);
  let e: ElectionRecord | undefined; for (let k = n.elections.length - 1; k >= 0 && n.elections[k].day === w.day; k--) if (n.elections[k].kind === 'parliament') e = n.elections[k]; // a mai alsóházi választás (elnökválasztási évben nem az utolsó sor)
  if (e && n.effect.cmLast !== w.day) { n.effect.cmLast = w.day; afterLower(w, n, c, R, e); }
  defeated(w, n, c, R);
  const g = n.government;
  if (g && (n.effect.cmGov ?? -1) !== g.no) {
    const first = n.effect.cmGov === undefined; n.effect.cmGov = g.no;
    if (!first) { const l = w.archive?.[c.id], last = l && [...l].reverse().find((r) => r.kind === 'lower'); if (last && last.gov === undefined) { last.gov = govNames(n); last.leader = actor(n, g.pm)?.name; } else if (last) last.note = `${last.note ? last.note + '; ' : ''}kormányváltás a ciklus közben: ${govNames(n)} (${actor(n, g.pm)?.name ?? ''})`.slice(0, 300);
      if (R.gov.cohab && c.headParty && !g.parties.includes(c.headParty) && party(n, c.headParty)?.active) news(w, { topic: 'politics', w: 0.55, title: 'Társbérlet: az államfő és a kormány más oldalon áll', body: `${TheW(c.inst.head.title)} ${theW(short(n, c.headParty))} jelöltjeként került hivatalba, a kormányt ${govNames(n)} adja. A törvényekhez és a kinevezésekhez egyeztetniük kell.`, actors: [n.president.actor, g.pm], tone: -0.1 }); }
  }
  tidyNews(w, n, c);
}

/** Az előrehozott választás napja a szabály szerinti ablakba és hétnapra kerül; ahol nincs feloszlatás (rögzített naptár), a kiírás érvénytelen. */
function fixElectionDay(w: World, n: Nation, c: Country, R: CountryRules): void {
  const sn = n.effect.snap ?? 0; if (sn === (n.effect.cmSnap ?? 0)) return; n.effect.cmSnap = sn;
  if (R.cal.early === 'none') { forget(w, 'election:parliament'); const row = [...(n.chron ?? [])].reverse().find((x) => x.day === w.day && x.kind === 'snap'); if (row) (row.why ??= []).push('az ország szabályai szerint a törvényhozás nem oszlatható fel (rögzített naptár): a kiírás érvénytelen, a választás a rendes időpontban lesz');
    c.nextElection = nextRegular(c, c.lastElection); if (n.government) n.government.caretaker = false; n.news = n.news.filter((x) => !(x.day === w.day && x.topic === 'election' && /lőrehozott választás/.test(x.title))); return; }
  const d = snapDay(R, w.day, c.nextElection - w.day); if (d === c.nextElection) return;
  c.nextElection = d; const weeks = Math.max(1, Math.round((d - w.day) / 7));
  for (const it of n.news) if (it.day === w.day && it.topic === 'election') it.body = it.body.replace(/A szavazás \d+ hét múlva lesz\./, `A szavazás ${weeks} hét múlva lesz.`);
}

/** Kinevezés beiktatási szavazás nélkül: ahol az államfő (vagy képviselője) nevezi ki a kormányfőt, a megállapodás után nincs parlamenti szavazás. */
function appointing(w: World, n: Nation, c: Country, R: CountryRules): void {
  const f = n.formation; if (!f) return;
  const alone = seatsOf(n, f.formateur) * 2 > n.mps.length;
  if (R.gov.minority && !f.done && !alone && w.day - f.day >= 3 && seatsOf(n, f.formateur) === Math.max(...n.parties.filter((p) => p.active && !isResidual(p)).map((p) => seatsOf(n, p.id)))) { forget(w, 'gov'); because(w, 'gov', [`egyik párt sem szerzett többséget: a legnagyobb párt, ${theW(short(n, f.formateur))} (${seatsOf(n, f.formateur)} mandátum a ${n.mps.length}-ból) az ország szokása szerint egyedül alakít kisebbségi kormányt, és törvényenként keres támogatást`], 200);
    f.done = true; f.partners = []; f.offers = {}; f.deadline = w.day + 2; news(w, { topic: 'politics', w: 0.6, title: `Kisebbségi kormányra készül ${theW(short(n, f.formateur))}`, body: 'Egyik párt sem szerzett többséget; a legnagyobb párt a szokás szerint egyedül alakít kormányt, és törvényenként keres támogatást.', actors: [party(n, f.formateur)?.leader ?? ''] }); }
  // egyedül többséget szerző párt vezetőjét tárgyalás nélkül, a választás után két nappal nevezik ki (a játékos maga dönt)
  if (c.inst.investiture === 'none' && alone && f.round === 0 && f.day === w.day - 1 && f.deadline > w.day + 1 && !(w.player?.party === f.formateur && party(n, f.formateur)?.leader === w.player.actor)) { f.done = true; f.partners = []; f.offers = {}; f.deadline = w.day + 1; }
  if (!f.done || w.day < f.deadline || c.inst.investiture !== 'none') return;
  const F = party(n, f.formateur), L = actor(n, F?.leader); n.formation = null; if (!F || !L) return;
  const by = R.head.rep ?? c.inst.head.title, ps = [f.formateur, ...f.partners];
  news(w, { topic: 'politics', w: 0.6, title: `Kinevezte ${theW(by)}: ${L.name} alakíthat kormányt`, body: `${The(by)} ${by} ${L.name} személyében nevezte ki ${theW(rag(c.inst.pmTitle, 't'))}. Beiktatási szavazás nincs: a kormány addig marad hivatalban, amíg ${theW(c.inst.lower.name)} többsége meg nem vonja tőle a bizalmat.`, actors: [L.id], tone: 0.1 });
  because(w, 'gov', [`beiktatási szavazás nincs: a kormányfőt ${theW(by)} nevezte ki; a kormány addig marad, amíg a többség meg nem vonja tőle a bizalmat`], 2);
  formGovernment(w, ps, L.id, Object.values(f.offers).filter((o) => o.accepted));
}

/** A megbukott kormány választása: ahol a kormányfő a lemondás helyett feloszlatást kérhet, kedvező esély mellett az urnákhoz fordul. */
function defeated(w: World, n: Nation, c: Country, R: CountryRules): void {
  const f = n.formation, g = n.government; if (R.gov.onDefeat !== 'dissolve_or_resign' || !f || !g || f.day !== w.day || f.round !== 0 || n.effect.cmDefeat === w.day) return;
  if (!n.bills.some((b) => b.special === 'noconfidence' && b.day === w.day)) return; n.effect.cmDefeat = w.day;
  const lead = g.parties[0], best = Math.max(0, ...n.parties.filter((p) => p.active && !isResidual(p) && !g.parties.includes(p.id)).map((p) => n.support[p.id] ?? 0));
  if (isPlayerPm(w) || (n.support[lead] ?? 0) < best * 0.9 || c.nextElection - w.day < 120 || !rngOf(w, 'country').bool(0.65)) return;
  because(w, 'snap', ['a kormány bizalmi szavazást vesztett; a kormányfő a lemondás helyett feloszlatást kért (az ország szabályai ezt megengedik)', `a kormányt vezető ${short(n, lead)} támogatottsága ${pct(n.support[lead] ?? 0)}, a legerősebb ellenzéki párté ${pct(best)}`]);
  n.formation = null; snapElection(w, `${R.gov.dissolveText ?? 'A kormányfő feloszlatást kért.'} A kormányfő a bizalmi vereség után nem mondott le, hanem a választókhoz fordult.`, R.cal.snap[0]);
  fixElectionDay(w, n, c, R);
}

/** Előrehozott választás a kormány döntéséből (ahol a kormányfő kérheti a feloszlatást): a ciklus második felében, javuló támogatottság mellett. */
function earlyByGovernment(w: World, n: Nation, c: Country, R: CountryRules): void {
  const g = n.government; if (R.cal.early !== 'pm' || !g || g.caretaker || n.formation || n.campaign || isPlayerPm(w)) return;
  const since = w.day - c.lastElection, term = c.inst.lower.termMonths * 30.44; if (since < 0.55 * term || c.nextElection - w.day < 150 || w.day - g.since < 365) return;
  const lead = g.parties[0], last = n.elections.filter((e) => e.kind === 'parliament').at(-1)?.list[lead] ?? c.parties.find((p) => p.id === lead)?.support, now = n.support[lead] ?? 0;
  if (last === undefined || now < last + 0.02 || !rngOf(w, 'country').bool(0.3)) return;
  because(w, 'snap', [`a kormányt vezető ${short(n, lead)} támogatottsága ${pct(now)}, a legutóbbi választáson ${pct(last)} volt (a feloszlatáshoz legalább 2 pontos javulás kell a modellben)`, `a ciklus ${Math.round((since / term) * 100)}%-a eltelt; az ország szabályai szerint a kormányfő kérheti a feloszlatást`]);
  snapElection(w, R.gov.dissolveText ?? 'A kormányfő a ciklus vége előtt kért új felhatalmazást.', R.cal.snap[0]);
  fixElectionDay(w, n, c, R);
}

/** Az alsóházi választás utókezelése: a vele együtt megújuló felsőház, a választási archívum sorai. */
function afterLower(w: World, n: Nation, c: Country, R: CountryRules, e: ElectionRecord): void {
  record(w, c.id, { day: w.day, kind: 'lower', sim: true, seats: rows(n, e.seats), shares: Object.entries(e.list).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p, s]) => [short(n, p), s]), gov: R.head.by === 'college' && !c.headElect ? govNames(n) : undefined, leader: R.head.by === 'college' && !c.headElect ? actor(n, n.government?.pm)?.name : undefined });
  const U = R.upper; if (!U || (U.mode !== 'with_lower' && U.mode !== 'staggered') || !renewUpper(c, Object.entries(e.list))) return;
  upperNews(w, n, c, U.mode === 'staggered');
}
/** Saját naptárú felsőházi választás (részleges megújulás) a pártok pillanatnyi támogatottságából. */
function ownUpperElection(w: World, n: Nation, c: Country, R: CountryRules): void {
  const r = rngOf(w, 'country'), sh = n.parties.filter((p) => p.active).map((p) => [p.id, (n.support[p.id] ?? 0.001) * dexp(r.n(0, 0.05))] as [string, number]);
  c.upper!.next = nextUpper(R, w.day) ?? undefined; if (renewUpper(c, sh)) upperNews(w, n, c, true);
}
function upperNews(w: World, n: Nation, c: Country, partial: boolean): void {
  const up = c.inst.upper!, [g, t] = upperBalance(c, n.government?.parties ?? []), l = rows(n, c.upper!.seats);
  record(w, c.id, { day: w.day, kind: 'upper', sim: true, seats: l, note: partial ? 'részleges megújulás' : undefined });
  news(w, { topic: 'election', w: 0.6, title: partial ? `${cap(up.name)}: megújult a helyek egy része` : `${cap(up.name)}: ${l[0]?.[0] ?? ''} a legerősebb`, body: `${TheW(up.name)} összetétele: ${l.slice(0, 5).map(([p, k]) => `${p} ${k}`).join(', ')}. A kormányoldalnak ${g} helye van a ${t} közül${g * 2 > t ? '.' : ', így a javaslatai itt elakadhatnak.'}`, tone: 0 });
}

// --- államfő ---
/** egy szereplő megkezdett államfői ciklusai; a kezdőnapi államfőé a dokumentált hivatali időből származik */
const termsOf = (n: Nation, id: string | undefined): number => (id ? n.effect['hterm:' + id] ?? (id === n.president.actor ? n.effect.presTerms ?? 1 : 0) : 0);
const eligible = (n: Nation, R: CountryRules, id: string | undefined = n.president.actor): boolean => R.head.maxTerms === 0 || termsOf(n, id) < R.head.maxTerms;
/** a győztes párt jelöltje: nem a kormányfő és nem a játékos; lehetőleg nem a pártelnök */
function candidate(w: World, n: Nation, p: PartyId): Actor | undefined {
  const l = politicians(n, p).filter((a) => a.id !== n.government?.pm && a.id !== w.player?.actor && ymd(w.day).y - a.born >= 40).sort((a, b) => b.fame - a.fame), P = party(n, p);
  return l.find((a) => a.id !== P?.leader && !n.government?.ministers.some((m) => m.actor === a.id)) ?? l[0] ?? actor(n, P?.leader);
}
/** Államfőválasztás a szabály szerinti napon: közvetlen választásnál első és második forduló, választógyűlésnél egyetlen ülés; a győztes a megbízatás lejártakor lép hivatalba. */
function headSteps(w: World, n: Nation, c: Country, R: CountryRules): void {
  const e = c.headElect, until = n.president.until, title = c.inst.head.title;
  if (e) { if (!e.told && w.day >= e.day2) { e.told = true; const a = actor(n, e.winner); headRecord(w, n, c, e, `második forduló: ${pct(e.final)}`); news(w, { topic: 'election', w: 0.9, title: `${a?.name ?? 'A győztes'} nyerte az elnökválasztás második fordulóját`, body: `A szavazatok ${pct(e.final)}-át kapta. ${ymd(until).y}. ${ymd(until).m}. ${ymd(until).d}-án lép hivatalba mint ${title}.`, actors: a ? [a.id] : [], tone: 0.1 }); } return; }
  if (w.day !== headVoteDay(R, until, w.day) || w.day >= until) return;
  const r = rngOf(w, 'election'), old = actor(n, n.president.actor), g = n.government;
  if (R.head.by === 'direct') {
    // a hivatalban lévő, újraválasztható államfő, akinek pártja nem ismert (a kezdőnapi államfő), függetlenként indul
    const solo = !c.headParty && old?.active && eligible(n, R) && r.bool(clamp(0.5 + (old.approval - 50) / 60, 0.2, 0.8)), res = presidentVote(w, r);
    const again = !solo && c.headParty === res.winner && old?.active && eligible(n, R), a = solo || again ? old! : candidate(w, n, res.winner); if (!a) return;
    const first = Object.entries(res.first).sort((p, q) => q[1] - p[1]).slice(0, 6), two = !solo && res.rounds > 1, final = solo ? clamp(0.5 + (old!.approval - 40) / 200, 0.505, 0.68) : res.final;
    c.headElect = { day1: w.day, day2: two ? Math.min(w.day + R.head.runoff, Math.max(w.day + 1, until - 1)) : w.day, winner: a.id, party: solo ? '' : res.winner, final, rounds: two ? 2 : 1, first, told: !two };
    if (two) { news(w, { topic: 'election', w: 0.85, title: `Elnökválasztás: második forduló jön, ${short(n, first[0][0])} és ${short(n, first[1][0])} jelöltje között`, body: `Az első fordulóban ${first.slice(0, 4).map(([p, s]) => `${short(n, p)} jelöltje ${pct(s)}`).join(', ')}. Abszolút többséget senki sem szerzett; a második forduló ${c.headElect.day2 - w.day} nap múlva lesz.`, actors: [a.id], tone: 0 }); return; }
    headRecord(w, n, c, c.headElect, 'az első fordulóban eldőlt');
    news(w, { topic: 'election', w: 0.9, title: solo || again ? `Újraválasztották: ${a.name} marad ${theW(title)}` : `Már az első fordulóban eldőlt: ${a.name} lesz ${theW(title)}`, body: `A szavazatok ${pct(final)}-át kapta${solo ? ', független jelöltként' : ''}. ${ymd(until).y}. ${ymd(until).m}. ${ymd(until).d}-án ${solo || again ? 'kezdi meg újabb megbízatását' : 'lép hivatalba'}.`, actors: [a.id], tone: 0.1 }); return;
  }
  // választógyűlés: a kormánytöbbség jelöltje vagy az újraválasztható hivatalban lévő államfő
  const size = R.head.size ?? 2 * n.mps.length, gs = g ? g.parties.reduce((s, p) => s + seatsOf(n, p), 0) / Math.max(1, n.mps.length) : 0.5;
  const re = old?.active && eligible(n, R) && r.bool(clamp(0.35 + 0.3 * (old.approval - 50) / 25, 0.05, 0.9));
  const pool = Object.values(n.actors).filter((a) => a.active && a.id !== old?.id && a.id !== g?.pm && a.kind !== 'journalist' && a.id !== w.player?.actor && ymd(w.day).y - a.born > 40).sort((a, b) => b.fame + b.traits.integrity - a.fame - a.traits.integrity).slice(0, 8);
  const a = re ? old! : r.weighted(pool, (q) => 0.1 + q.fame * (q.party && g?.parties.includes(q.party) ? 1.4 : q.party ? 0.15 : 1)); if (!a) return;
  const yes = Math.min(size, Math.round(size * (gs * r.range(0.95, 1) + (1 - gs) * clamp(a.traits.integrity - 0.45, 0, 0.5))));
  c.headElect = { day1: w.day, day2: w.day, winner: a.id, party: re ? c.headParty ?? '' : a.party ?? '', final: yes / size, rounds: 1, first: [], told: true, votes: [yes, size] };
  headRecord(w, n, c, c.headElect, `${R.head.body ?? 'a választógyűlés'}: ${yes} szavazat a ${size} tagból`);
  news(w, { topic: 'politics', w: 0.8, title: re ? `Újraválasztották: ${a.name} marad ${theW(title)}` : `Megválasztották: ${a.name} lesz ${theW(title)}`, body: `${cap(R.head.body ?? 'a választógyűlés')} ${yes} szavazattal választotta meg a ${size} tagból. A szabály szerint ${R.head.rule ?? 'a tagok többsége kell'}. A megbízatás ${ymd(until).y}. ${ymd(until).m}. ${ymd(until).d}-án kezdődik.`, actors: [a.id], tone: 0.1 });
}
function headRecord(w: World, n: Nation, c: Country, e: NonNullable<Country['headElect']>, note: string): void {
  const a = actor(n, e.winner), list = Object.fromEntries(e.first);
  if (e.first.length) { n.elections.push({ id: uid(n, 'e'), day: w.day, country: n.id, kind: 'president', simulated: true, turnout: n.turnout, list, seats: {}, names: names(n, Object.keys(list)), valid: 0, note });
    because(w, 'election:president', ['közvetlen választás az államfői tisztség betöltésére', e.party ? `a győztes ${theW(short(n, e.party))} jelöltje, a szavazatok ${pct(e.final)}-ával` : `a győztes független jelölt, a szavazatok ${pct(e.final)}-ával`, 'a jelöltek esélyét pártjuk támogatottsága és a jelöltek megítélése adja (véletlen taggal)']); }
  record(w, c.id, { day: w.day, kind: 'head', sim: true, shares: e.first.length ? e.first.slice(0, 5).map(([p, s]) => [short(n, p), s]) : undefined, leader: a?.name, note: `${note}${e.party ? `; ${short(n, e.party)} jelöltje` : ''}` });
}

/**
 * Elnöki rendszer elektori testülettel: az alsóházi választás napján, ha az elnök megbízatása a következő beiktatási napon lejár.
 * Államonként a legtöbb szavazatot kapó párt jelöltje viszi az elektorokat; a győztes a beiktatás napján veszi át a kormányt.
 * Igaz, ha elnökválasztás volt (félidős választáskor hamis).
 */
export function collegeElection(w: World, rec: ElectionRecord): boolean {
  const n = w.nation, c = w.countries[n.id], R = c.inst.rules; if (R?.head.by !== 'college' || !n.government || headTermEnds(w) - w.day >= 270) return false;
  const r = rngOf(w, 'election'), ids = n.parties.filter((p) => p.active && !isResidual(p)).map((p) => p.id);
  // a jelölt hatása a pártja képviselőházi szavazataira (modell): az elnöki arány legfeljebb néhány százalékponttal tér el a képviselőházitól
  const pull = Object.fromEntries(ids.map((p) => { const L = actor(n, party(n, p)!.leader); return [p, dexp(clamp(((L?.approval ?? 45) - 48) * 0.006 + 0.12 * ((L?.traits.charisma ?? 0.5) - 0.5) + r.n(0, 0.03), -0.1, 0.1))]; }));
  const ev: Record<string, number> = {}, pop: Record<string, number> = {}; let all = 0;
  for (const x of n.regions) {
    const cs = n.cons.filter((q) => q.region === x.id); if (!cs.length) continue; const v: Record<string, number> = {};
    for (const q of cs) for (const p of ids) { const k = (rec.shares?.[q.id]?.[p] ?? rec.list[p] ?? 0) * pull[p] * q.electors; v[p] = (v[p] ?? 0) + k; pop[p] = (pop[p] ?? 0) + k; }
    const top = Object.entries(v).sort((a, b) => b[1] - a[1])[0]?.[0]; if (!top) continue; ev[top] = (ev[top] ?? 0) + cs.length + 2; all += cs.length + 2;
  }
  const sum = Object.values(pop).reduce((a, b) => a + b, 0) || 1, first = Object.entries(pop).map(([p, k]) => [p, k / sum] as [string, number]).sort((a, b) => b[1] - a[1]), size = R.head.size ?? all;
  if (first[0] && size > all) { ev[first[0][0]] = (ev[first[0][0]] ?? 0) + size - all; } // a körzet nélküli szövetségi kerület elektorai
  const o = Object.entries(ev).sort((a, b) => b[1] - a[1]), W = o[0]?.[0]; if (!W) return false;
  const inc = actor(n, n.government.pm), again = inc?.party === W && inc.active && eligible(n, R, inc.id) && party(n, W)?.leader === inc.id, a = again ? inc : politicians(n, W).filter((q) => q.id !== inc?.id && eligible(n, R, q.id)).sort((p, q) => (party(n, W)?.leader === q.id ? 1 : 0) - (party(n, W)?.leader === p.id ? 1 : 0) || q.fame - p.fame)[0] ?? actor(n, party(n, W)?.leader); if (!a) return false;
  const u = headTermEnds(w), list = Object.fromEntries(first);
  c.headElect = { day1: w.day, day2: w.day, winner: a.id, party: W, final: o[0][1] / size, rounds: 1, first, told: true, votes: [o[0][1], size] };
  n.elections.push({ id: uid(n, 'e'), day: w.day, country: n.id, kind: 'president', simulated: true, turnout: rec.turnout, list, seats: ev, names: names(n, Object.keys(list)), valid: 0, note: `Elektori szavazatok: ${o.map(([p, k]) => `${short(n, p)} ${k}`).join(', ')} (összesen ${size}, a győzelemhez ${Math.floor(size / 2) + 1} kell).` });
  record(w, c.id, { day: w.day, kind: 'head', sim: true, seats: o.map(([p, k]) => [short(n, p), k]), shares: first.slice(0, 4).map(([p, s]) => [short(n, p), s]), leader: a.name, note: `elektori szavazatok; ${short(n, W)} jelöltje` });
  because(w, 'election:president', ['elektori elnökválasztás az alsóházi választással egy napon: az elnök megbízatása a következő beiktatási napon lejár', 'az elektorokat államonként a legtöbb szavazatot kapó párt jelöltje viszi; az elnöki szavazatarány a párt képviselőházi arányából és a jelölt megítéléséből adódik (véletlen taggal)']);
  news(w, { topic: 'election', w: 0.98, title: again ? `Újraválasztották: ${a.name} marad az elnök` : `${a.name} nyerte az elnökválasztást`, body: `${o.map(([p, k]) => `${short(n, p)} jelöltje ${k}`).join(', ')} elektori szavazatot szerzett az ${size}-ból; az országos szavazatarány ${first.slice(0, 2).map(([p, s]) => `${short(n, p)} ${pct(s)}`).join(', ')}. ${again ? 'Az újabb megbízatás' : 'A megválasztott elnök megbízatása'} ${ymd(u).y}. ${ymd(u).m}. ${ymd(u).d}-án kezdődik; addig a hivatalban lévő kormány marad.`, actors: [a.id], tone: 0.1, data: { election: rec.id } });
  return true;
}

/** Örökletes-e a játszott ország államfői tisztsége. Az ország intézményi adata dönti el, nem az, hogy van-e saját országmodulja. */
const inherits = (w: World): boolean => w.countries[w.nation.id]?.inst.head.by === 'hereditary';
/** Megüresedett-e az örökletes államfői tisztség: a viselője már nem tagja a közéletnek. Régi mentésben fordulhat elő: a korábbi motor országmodul nélkül nem ültetett utódot a trónra. */
export const throneVacant = (w: World): boolean => inherits(w) && !actor(w.nation, w.nation.president.actor)?.active;
/**
 * Trónöröklés: a megbízatásnak nincs vége, megüresedéskor pedig a (kitalált) utód azonnal trónra lép. Minden örökletes államfőjű országban ugyanez a szabály érvényes, országmodullal és
 * anélkül is. Az elődről itt nem áll semmi: a távozása okát a krónika az előd saját feljegyzéséből veszi (parties.ts: retire), valós személynél semlegesen.
 */
function succeed(w: World): void {
  const n = w.nation, title = w.countries[n.id].inst.head.title; n.president.until = w.day + 99999;
  if (!throneVacant(w)) return;
  // az országmodulok tisztségnevei (király, császár) férfi uralkodót írnak le, másutt a tisztségnév semleges: ugyanaz a szabály, mint a kezdőnapi uralkodónál (world/nation.ts)
  // az utód a következő nemzedék tagja: az elődjénél 22–38 évvel fiatalabb, de nagykorú (modellfeltevés; az utódlás rendjét és az uralkodóház tagjait a modell nem ismeri)
  const old = actor(n, n.president.actor), y = ymd(w.day).y, r = rngOf(w, 'country'), born = old && old.born > 0 ? { born: clamp(old.born + r.int(22, 38), y - 75, y - 18) } : {};
  const heir = createActor(n, r, poolOf(n.id, ROW.get(n.id)?.sub), 'institution', title, null, y, { fame: 0.7, ...(w.countries[n.id].inst.rules ? { sex: 0 as const } : {}), ...born });
  // ahol az államforma nem monarchia (vallási vezetés, vagy ahol az adat csak a tisztség betöltésének módját írja le), trónról nem beszélünk
  const crown = w.countries[n.id].pol?.form === 'monarchy' || !w.countries[n.id].pol, rule = crown ? 'a trónutódlás rendje szerint az utód lépett trónra' : 'a tisztség utódlási rendje szerint az utód lépett hivatalba';
  n.president = { actor: heir.id, since: w.day, until: w.day + 99999 }; because(w, 'head', [`${rule} (kitalált szereplő)`]);
  news(w, { topic: 'politics', w: 0.8, title: `${crown ? 'Trónra' : 'Hivatalba'} lépett az új ${title}: ${heir.name}`, body: `${cap(rule)}. (Kitalált szereplő.)`, actors: [heir.id], tone: 0 });
}
/**
 * Az államfő megbízatásának lejárta a modul szabálya szerint: öröklésnél nincs teendő, egyébként a megválasztott államfő hivatalba lép
 * (elnöki rendszerben kormányt is alakít). Igaz, ha a modul kezelte az esetet; hamis esetén az általános szabály fut.
 */
export function headTakesOffice(w: World): boolean {
  if (inherits(w)) { succeed(w); return true; }
  const x = ctx(w); if (!x) return false; const { n, c, R } = x;
  if (!c.headElect && R.head.by !== 'college') headSteps(w, n, c, R);
  const e = c.headElect;
  if (!e) {
    if (R.head.by !== 'college') { n.president.until = w.day + 30; return true; }
    // elnöki rendszer, megüresedés a ciklus közben: az elnök helyére lépő utód (modell: az alelnök) kitölti a megbízatást
    const end = n.effect.cmTermEnd, g = n.government; if (!end || end <= w.day || !g) return false;
    const a = actor(n, g.pm); if (!a) return false; n.president = { actor: a.id, since: w.day, until: end }; n.effect['hterm:' + a.id] = termsOf(n, a.id) + 1;
    because(w, 'head', [`az elnöki tisztség a ciklus közben megüresedett: az utód a megbízatás végéig, ${fmtDate(end).replace(/\.$/, '')}-ig tölti ki; rendkívüli elnökválasztás nincs`]);
    news(w, { topic: 'politics', w: 0.7, title: `${a.name} tölti ki az elnöki megbízatást`, body: `Az elnöki tisztség megüresedése után az utód a megbízatás végéig, ${ymd(end).y}. ${ymd(end).m}. ${ymd(end).d}-ig marad hivatalban; rendkívüli elnökválasztás nincs.`, actors: [a.id], tone: 0 }); return true;
  }
  // elnöki rendszer, megüresedés a választás és a beiktatás között: a megválasztott elnök nem lép hivatalba idő előtt, a hátralévő napokat az utód tölti ki
  if (R.head.by === 'college') { const end = n.effect.cmTermEnd, g = n.government, sub = g ? actor(n, g.pm) : undefined;
    if (end && end > w.day + 1 && sub && sub.active && sub.id !== n.president.actor) { n.president = { actor: sub.id, since: w.day, until: end }; n.effect['hterm:' + sub.id] = termsOf(n, sub.id) + 1;
      because(w, 'head', [`az elnöki tisztség a választás és a beiktatás között megüresedett: a hátralévő napokat ${fmtDate(end).replace(/\.$/, '')}-ig az utód tölti ki; a megválasztott elnököt azon a napon iktatják be`]);
      news(w, { topic: 'politics', w: 0.7, title: `${sub.name} tölti ki az elnöki megbízatást`, body: `Az elnöki tisztség megüresedése után az utód a megbízatás végéig, ${ymd(end).y}. ${ymd(end).m}. ${ymd(end).d}-ig marad hivatalban; a megválasztott elnököt ezen a napon iktatják be.`, actors: [sub.id], tone: 0 }); return true; } }
  if (!e.told) { e.told = true; headRecord(w, n, c, e, `második forduló: ${pct(e.final)}`); }
  let a = actor(n, e.winner); const old = actor(n, n.president.actor), title = c.inst.head.title; delete c.headElect;
  if (a && !a.active) a = e.party ? candidate(w, n, e.party) : undefined; // a megválasztott jelölt időközben kiesett: a pártja másik jelöltje lép a helyére
  if (!a) { n.president.until = w.day + 30; return true; }
  const how = e.votes ? `${R.head.by === 'college' ? 'elektori szavazás' : R.head.body ?? 'a választógyűlés'}: ${e.votes[0]} szavazat a ${e.votes[1]}-ból` : `közvetlen választás: ${e.rounds > 1 ? 'a második fordulóban' : 'az első fordulóban'} a szavazatok ${pct(e.final)}-a`;
  because(w, 'head', [`megválasztva ${fmtDate(e.day2)}: ${how}`, a.id !== e.winner ? 'a megválasztott jelölt időközben kiesett: a pártja másik jelöltje lépett a helyére' : '', e.party ? `${theW(short(n, e.party))} jelöltje` : 'pártonkívüli jelölt', e.first.length ? `a jelöltek aránya az első fordulóban (jelölő párt szerint): ${e.first.slice(0, 3).map(([p, s]) => `${short(n, p)} ${pct(s)}`).join(', ')}` : '']);
  const same = old?.id === a.id; if (old) n.effect['hterm:' + old.id] = termsOf(n, old.id); n.effect['hterm:' + a.id] = termsOf(n, a.id) + 1; n.effect.presTerms = n.effect['hterm:' + a.id]; c.headParty = e.party || undefined; if (!e.party) delete c.headParty;
  if (R.head.by === 'college') {
    n.president = { actor: a.id, since: w.day, until: headTermEnd(c.inst, w.day) }; n.effect.cmTermEnd = n.president.until;
    news(w, { topic: 'politics', w: 0.9, title: same ? `${a.name} megkezdte újabb elnöki megbízatását` : `Beiktatták: ${a.name} az új elnök`, body: `Az eskütétellel ${same ? 'újabb' : 'új'} négyéves megbízatás kezdődött; az elnök a miniszterek kinevezéséhez ${c.inst.upper ? `${theW(c.inst.upper.name)} hozzájárulását` : 'a törvényhozás hozzájárulását'} kéri.`, actors: [a.id], tone: 0.2 });
    because(w, 'gov', [`elnöki rendszer: a megválasztott elnök a beiktatás napján kormányt alakít (${how}; ${theW(short(n, e.party))} jelöltje)`], 2);
    n.government!.caretaker = false; formGovernment(w, [e.party], a.id); return true;
  }
  if (old && !same) old.role = 'volt államfő';
  if (!same) { a.role = title; if (R.head.neutral) { a.party = null; a.kind = 'institution'; } if (n.government) n.government.ministers = n.government.ministers.filter((m) => m.actor !== a.id); for (const p of n.parties) if (p.leader === a.id) { n.schedule.push({ day: w.day + 2, what: 'stepdown', data: { party: p.id } }); because(w, 'leader:' + p.id, ['a párt elnökét államfővé választották; az államfői tisztség pártelnökséggel nem fér össze'], 4); } }
  a.fame = Math.max(a.fame, 0.6); n.president = { actor: a.id, since: w.day, until: addMonths(w.day, c.inst.head.termMonths) };
  news(w, { topic: 'politics', w: 0.7, title: same ? `${a.name} megkezdte újabb megbízatását` : `Hivatalba lépett ${a.name}, az új ${title}`, body: `A megbízatás ${Math.round(c.inst.head.termMonths / 12)} évre szól.${e.party && !same ? ` ${TheW(short(n, e.party))} jelöltjeként választották meg.` : ''}`, actors: [a.id], tone: 0.1 });
  // az új államfő feloszlathatja az alsóházat, ha a kormány más oldalon áll, és az előző feloszlatás óta eltelt egy év
  const g = n.government;
  if (!same && R.head.dissolves && e.party && g && !g.parties.includes(e.party) && !n.formation && c.nextElection - w.day > 150 && w.day - (n.effect.cmDissolved ?? -9999) > 365 && rngOf(w, 'country').bool(0.8)) { n.effect.cmDissolved = w.day; because(w, 'snap', [`az új államfő (${theW(short(n, e.party))} jelöltje) feloszlatta az alsóházat: a kormány (${govNames(n)}) más oldalon áll`, 'az ország szabályai szerint az államfő feloszlathatja az alsóházat, ha az előző feloszlatás óta eltelt egy év']); snapElection(w, `${R.gov.dissolveText ?? 'Az államfő feloszlatta az alsóházat.'} Az új államfő saját többséget kér a választóktól.`, R.cal.snap[0] + 10); fixElectionDay(w, n, c, R); }
  return true;
}
