/** Kormányalakítás: felkérés, ajánlatok, tárcák és programpontok alkuja, bizalmi szavazás, bukás. */
import { isResidual } from '../world/residual.ts';
import type { CoalitionOffer, Formation, Nation, Party, PartyId, World } from '../world/types.ts';
import { SIM, actor, addShock, because, chron, forget, inGov, isPlayerParty, news, party, politicians, rngOf, seatsOf, shiftSupport, whyOf } from '../game/context.ts';
import { clamp, dtanh } from '../core/dmath.ts';
import { relate } from '../actors/create.ts';
import { ideoClose, ideoCompat } from '../polity/ideology.ts';
import { ISSUE_POST, POLICY, POSTS, type PostId } from '../gov/policies.ts';
import { norm } from '../gov/effects.ts';
import { createBill, decideVote, electorate, house } from '../gov/parliament.ts';
import { appointAll } from '../world/nation.ts';
import { poolOf } from '../actors/names.ts';
import { ROW } from '../world/data.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { say } from '../events/text.ts';
import { num, TheW, theW, translative } from '../i18n/hungarian.ts';
import { startThread } from '../events/threads.ts';

export const ALL_POSTS: PostId[] = ['finance', 'economy', 'interior', 'justice', 'foreign', 'defence', 'health', 'education', 'social', 'environment', 'transport', 'agriculture', 'culture'];
/** Két párt illeszkedése −1…1: vezetői viszony, tábor-hasonlóság, egymásnak feszülő vállalások. */
export function compat(n: Nation, a: Party, b: Party): number {
  const A = actor(n, a.leader), B = actor(n, b.leader); let s = A && B ? (relate(A, B) + relate(B, A)) / 160 : 0;
  s += (a.relations[b.id] ?? 0) / 110;
  const ea = electorate(n, a.id), eb = electorate(n, b.id); let d = 0; ea.forEach((x, i) => { d += Math.abs(x - eb[i]); }); s += 0.35 - 1.1 * d;
  for (const x of a.pledges) for (const y of b.pledges) if (x.policy === y.policy && x.state === 'open' && y.state === 'open') s += Math.sign((x.target - n.policy[x.policy]) * (y.target - n.policy[y.policy])) * 0.16;
  s += ideoCompat(a, b); // ideológiai közelség, alkukészség, a rendszerellenes partner elutasítása
  return dtanh(s);
}
/**
 * Rokonság két párt között: szakadással elvált pártok, évek óta együtt kormányzó szövetségesek, vagy a játékban alakult, azonos ügyre épülő pártok.
 * Rokonnak számít az is, ha a két párt profilja (src/polity) nagyon közel áll egymáshoz, és a viszonyuk jó.
 */
export function kindred(n: Nation, a: Party, b: Party): boolean {
  if (a.from === b.id || b.from === a.id || (!!a.from && a.from === b.from)) return true;
  if (((a.relations[b.id] ?? 0) + (b.relations[a.id] ?? 0)) / 2 > 30) return true;
  return (!a.real && !b.real && a.focusIssue === b.focusIssue && compat(n, a, b) > 0.2) || (ideoClose(a, b) && compat(n, a, b) > 0.25);
}
/**
 * A kormányalakításra felkérhető pártok a mandátumok sorrendjében. A gyűjtősor nem párt, ezért nem kérhető fel. Ahol egyik pártnak sincs képviselője (a házban csak a gyűjtősor képviselői ülnek), a pártok
 * a támogatottságuk sorrendjében következnek: ugyanez a könnyű modell szabálya is (polity/regime.ts: lightCoalition).
 */
function formers(n: Nation): Party[] {
  const ps = n.parties.filter((p) => p.active && !isResidual(p)), l = ps.filter((p) => seatsOf(n, p.id)).sort((a, b) => seatsOf(n, b.id) - seatsOf(n, a.id));
  return l.length ? l : ps.sort((a, b) => (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0));
}
/** Régi mentés: a korábbi motorban gyűjtősor is kormányozhatott. Partnerként kimarad a koalícióból; ha ő vezette a kormányt, parlamentáris rendszerben új kormányalakítás, elnöki rendszerben új elnökválasztás következik. */
export function dropResidualGov(w: World): void {
  const n = w.nation, g = n.government; if (!g || !n.parties.some((p) => isResidual(p) && g.parties.includes(p.id))) return;
  const lead = g.parties[0], out = (id: PartyId): boolean => n.parties.some((p) => p.id === id && isResidual(p));
  if (!out(lead)) { g.parties = g.parties.filter((p) => !out(p)); g.ministers = g.ministers.filter((m) => !m.party || !out(m.party)); return; }
  if (w.countries[n.id].inst.system === 'presidential') n.president.until = Math.min(n.president.until, w.day + 45);
  else if (!n.formation && w.countries[n.id].nextElection - w.day > 120) startFormation(w);
}
export function startFormation(w: World, first?: PartyId): void {
  const n = w.nation, r = rngOf(w, 'formation'), S = n.mps.length;
  if (n.government) n.government.caretaker = true;
  if (w.countries[n.id].inst.system === 'presidential') return;
  const l = formers(n);
  const f = first ? party(n, first)! : l[0]; if (!f) return;
  n.formation = { day: w.day, round: 0, formateur: f.id, deadline: w.day + 34, offers: {}, partners: [], done: false, log: [] };
  const L = actor(n, f.leader);
  // a majdani kormány okai: ki és miért kapott felkérést (a kormány megalakulásáig érvényes feljegyzés)
  because(w, 'gov', [seatsOf(n, f.id) * 2 > S ? `a ${f.short} egyedül is többségben van: ${seatsOf(n, f.id)} mandátum a ${S}-ból` : `kormányalakításra ${first ? `a ${f.short}` : `a legtöbb mandátumot szerző ${f.short}`} kapott felkérést (${seatsOf(n, f.id)} mandátum a ${S}-ból; a többséghez ${Math.floor(S / 2) + 1} kell)`], 200);
  if (seatsOf(n, f.id) * 2 > S) { n.formation.done = true; n.formation.deadline = w.day + r.int(18, 32); news(w, { topic: 'politics', w: 0.6, title: say(n, r, [`Egyedül is kormányt alakíthat a ${f.short}`, `${L?.name} kapott kormányalakítási megbízást`]), body: `${TheW(f.short)} a ${S} mandátumból ${seatsOf(n, f.id)} hellyel többségben van. Az új kormány hetek múlva állhat fel.`, actors: L ? [L.id] : [] }); }
  else news(w, { topic: 'politics', w: 0.7, title: say(n, r, [`Nincs abszolút többség: koalíciós tárgyalások kezdődnek`, L?.q ? `Koalíciós partnert keres a ${f.short}` : `${L?.name} partnert keres a kormányzáshoz`]), body: `A legerősebb ${f.short} ${seatsOf(n, f.id)} mandátumot szerzett, a többséghez ${Math.floor(S / 2) + 1} kell. Az államfő ${L?.name} pártelnököt kérte fel.`, actors: L ? [L.id] : [] });
}
/** Mit kér a leendő partner: a méretarányos tárcák és a fő ügyei. */
export function demands(w: World, p: Party): CoalitionOffer['asks'] {
  const n = w.nation, f = n.formation!, tot = seatsOf(n, p.id) + seatsOf(n, f.formateur), k = Math.max(1, Math.round((13 * seatsOf(n, p.id)) / tot + 0.4));
  const pref = [ISSUE_POST[p.focusIssue], ...p.pledges.map((x) => POLICY.get(x.policy)!.post), 'economy', 'justice', 'agriculture', 'environment', 'culture', 'transport', 'social'] as PostId[];
  return { posts: [...new Set(pref.filter((x) => x !== 'pm'))].slice(0, k), policies: p.pledges.filter((x) => x.state === 'open').slice(0, 3).map((x) => ({ policy: x.policy, target: x.target })) };
}
/** Az ajánlat értéke a partnernek; 0 fölött elfogadja. */
export function offerValue(w: World, p: Party, o: CoalitionOffer): number {
  const n = w.nation, f = party(n, n.formation!.formateur)!, a = o.asks; const L = actor(n, p.leader)!;
  const got = a.posts.filter((x) => o.posts.includes(x)).length / Math.max(1, a.posts.length), share = o.posts.length / Math.max(1, a.posts.length);
  let pol = 0; for (const x of a.policies) { const y = o.policies.find((q) => q.policy === x.policy); if (y) pol += 1 - clamp(Math.abs(norm(x.policy, y.target) - norm(x.policy, x.target)) * 4, 0, 1); } pol = a.policies.length ? pol / a.policies.length : 0.5;
  const hate = compat(n, p, f), patience = (w.day - n.formation!.day) / 60;
  return 0.75 * got + 0.55 * Math.min(1.3, share) + 1.0 * pol + 1.25 * hate + 0.35 * (L.traits.pragmatism + L.traits.ambition - 1) + 0.25 * patience - 1.28;
}
export function makeOffer(w: World, p: PartyId, posts: string[], policies: { policy: string; target: number }[]): CoalitionOffer {
  const f = w.nation.formation!, asks = f.offers[p]?.asks ?? demands(w, party(w.nation, p)!);
  return (f.offers[p] = { party: p, posts, policies, accepted: null, asks });
}
export function answerOffer(w: World, p: PartyId): boolean {
  const n = w.nation, o = n.formation!.offers[p], P = party(n, p)!, v = offerValue(w, P, o) + rngOf(w, 'formation').n(0, 0.12), L = actor(n, P.leader); o.accepted = v > 0;
  const missing = o.asks.posts.filter((x) => !o.posts.includes(x)), mp = o.asks.policies.filter((x) => !o.policies.some((y) => y.policy === x.policy));
  // valós pártelnök nem szólal meg: a választ a párt adja, idézet nélkül
  o.reason = L?.q ? (o.accepted ? `${TheW(P.short)} elfogadta az ajánlatot.` : compat(n, P, party(n, n.formation!.formateur)!) < -0.45 ? `${TheW(P.short)} nem fogadta el az ajánlatot: a két párt túl távol áll egymástól.` : mp.length ? `${TheW(P.short)} további megállapodást kér: ${POLICY.get(mp[0].policy)!.name.toLowerCase()}.` : missing.length ? `${TheW(P.short)} további tárcát kér: ${POSTS[missing[0] as PostId]}.` : `${TheW(P.short)} nem fogadta el az ajánlatot.`)
    : o.accepted ? `${L?.name}: „Elfogadjuk. Számon fogjuk kérni a leírtakat.”` : compat(n, P, party(n, n.formation!.formateur)!) < -0.45 ? `${L?.name}: „A két párt között nincs meg a bizalom.”` : mp.length ? `${L?.name}: „${POLICY.get(mp[0].policy)!.name} ügyében is megállapodás kell.”` : missing.length ? `${L?.name}: „${POSTS[missing[0] as PostId]} nélkül nem megy.”` : `${L?.name}: „Még nem elég.”`;
  if (o.accepted && !n.formation!.partners.includes(p)) n.formation!.partners.push(p);
  if (o.accepted) because(w, 'gov', [`a ${P.short} (${seatsOf(n, p)} mandátum) elfogadta a koalíciós ajánlatot: ${o.posts.length} tárca${o.policies.length ? ` és ${o.policies.length} programpont` : ''}; illeszkedése a felkért párthoz ${num(compat(n, P, party(n, n.formation!.formateur)!), 2)}`], 200);
  n.formation!.log.push(o.reason); return o.accepted;
}
export function majority(n: Nation): boolean { const f = n.formation!; return ([f.formateur, ...f.partners].reduce((a, p) => a + seatsOf(n, p), 0)) * 2 > n.mps.length; }

export function stepFormation(w: World): void {
  const n = w.nation, f = n.formation; if (!f) return; const r = rngOf(w, 'formation');
  if (f.done) { if (w.day >= f.deadline) inaugurate(w); return; }
  const F = party(n, f.formateur); if (!F?.active) { next(w); return; }
  if (isPlayerParty(w, F.id) && actor(n, F.leader)?.id === w.player?.actor && !w.player?.delegate.formation) { if (majority(n)) { f.done = true; f.deadline = w.day + 4; } else if (w.day >= f.deadline) next(w); return; }
  if ((w.day - f.day) % 5 !== 4) return;
  f.round++;
  // az AI-formateur a legkönnyebben megszerezhető többséget keresi, és körönként enged
  const l = n.parties.filter((p) => p.active && p.id !== F.id && seatsOf(n, p.id) && !isResidual(p) && !f.partners.includes(p.id)).map((p) => ({ p, s: compat(n, F, p) + 0.35 * Math.min(1, seatsOf(n, p.id) / Math.max(1, n.mps.length / 2 - seatsOf(n, F.id))) - (f.offers[p.id]?.accepted === false ? 0.10 * f.round : 0) + r.n(0, 0.1) })).sort((a, b) => b.s - a.s);
  const T = l[0]?.p;
  if (T) {
    if (isPlayerParty(w, T.id) && actor(n, T.leader)?.id === w.player?.actor) { if (!n.threads.some((t) => t.kind === 'coalitiontalk' && !t.over) && f.offers[T.id]?.accepted == null) { offerFor(w, F, T, f, 0.55); startThread(w, 'coalitiontalk', { actors: [F.leader], data: { p: T.id, child: 1 } }); } }
    else { offerFor(w, F, T, f, clamp(0.45 + 0.13 * f.round, 0, 1.05)); const ok = answerOffer(w, T.id), L = actor(n, T.leader); if (ok) news(w, { topic: 'politics', w: 0.55, title: say(n, r, [`Koalíciós megállapodás: ${F.short} és ${T.short}`, `Kormányra léphet a ${T.short}`]), body: `${L?.name} pártja ${f.offers[T.id].posts.length} tárcát kap: ${f.offers[T.id].posts.map((x) => POSTS[x as PostId].toLowerCase()).join(', ')}.`, actors: [F.leader, T.leader], tone: 0.2 }); else if (f.round % 2 === 1) news(w, { topic: 'politics', w: 0.4, title: say(n, r, [`Megfeneklettek a tárgyalások a ${F.short} és a ${T.short} között`, `Nem fogadta el az ajánlatot a ${T.short}`]), body: `${f.offers[T.id].reason ?? ''}${L?.q ? ` ${SIM}` : ''}`, actors: [F.leader, T.leader], tone: -0.2 }); }
  }
  if (majority(n)) { f.done = true; f.deadline = w.day + r.int(6, 14); } else if (w.day >= f.deadline) next(w);
}
function offerFor(w: World, F: Party, T: Party, f: Formation, gen: number): void {
  const d = demands(w, T), k = Math.max(1, Math.round(d.posts.length * clamp(gen + 0.15, 0.3, 1))); void F;
  makeOffer(w, T.id, d.posts.slice(0, k), d.policies.slice(0, Math.round(d.policies.length * clamp(gen, 0, 1))).map((x) => ({ policy: x.policy, target: x.target }))); f.log.push(`Ajánlat: ${T.short}`);
}
function next(w: World): void {
  const n = w.nation, f = n.formation!, r = rngOf(w, 'formation'), tried = ((n.effect.formTry as number) ?? 0) + 1; n.effect.formTry = tried;
  const l = formers(n);
  if (tried < Math.min(3, l.length)) { const F = l[tried]; news(w, { topic: 'politics', w: 0.6, title: actor(n, F.leader)?.q ? `Új kormányalakítási megbízás: ${actor(n, F.leader)!.name}` : `Új felkérés: ${actor(n, F.leader)?.name} próbál kormányt alakítani`, body: `${TheW(party(n, f.formateur)?.short ?? '')} nem tudott többséget szerezni a megadott időben.`, actors: [F.leader], tone: -0.1 }); forget(w, 'gov'); because(w, 'gov', [`a korábban felkért ${party(n, f.formateur)?.short ?? 'párt'} a határidőig nem szerzett többséget`, `a felkérést a mandátumok sorrendjében következő ${F.short} kapta (${seatsOf(n, F.id)} mandátum a ${n.mps.length}-ból)`], 200);
    n.formation = { day: w.day, round: 0, formateur: F.id, deadline: w.day + 28, offers: {}, partners: [], done: false, log: [] }; return; }
  // kisebbségi kormány, ha a tűrés legalább eléri az ellenállást; különben új választás
  // a megismételt választás után a pártok nem kockáztatnak újabb eredménytelen szavazást: a legnagyobb párt kisebbségi kormányát már az első
  // megismételt választás után eltűrik (dl = egymást követő kudarcok száma), így választási hurok nem alakul ki
  const dl = n.effect.deadlock ?? 0, tol = -0.25 - 0.35 * dl;
  // (a gyűjtősor képviselői kormányra nem kérhetők fel, de a beiktatásról ők is szavaznak)
  const F = l[0], sup = n.parties.filter((p) => p.active && p.id !== F.id && seatsOf(n, p.id)).reduce((a, p) => a + seatsOf(n, p.id) * (dl >= 1 || compat(n, F, p) > tol ? 1 : 0), seatsOf(n, F.id)); n.effect.formTry = 0;
  if (sup * 2 > n.mps.length && (dl >= 1 || r.bool(0.75))) { forget(w, 'gov'); because(w, 'gov', [`${tried} felkért párt sem tudott többségi koalíciót alakítani`, `a legtöbb mandátumot szerző ${F.short} kisebbségi kormányát az ellenzék egy része eltűri: a pártnak és a beiktatást nem akadályozó pártoknak együtt ${sup} mandátuma van a ${n.mps.length}-ból`, dl >= 1 && 'a megismételt választás után a pártok nem kockáztattak újabb eredménytelen kormányalakítást'], 200);
    n.formation = { ...f, formateur: F.id, partners: [], done: true, deadline: w.day + 6, offers: {} }; news(w, { topic: 'politics', w: 0.62, title: `Kisebbségi kormányra készül a ${F.short}`, body: 'Több ellenzéki párt jelezte, hogy a beiktatást nem akadályozza meg, de törvényenként dönt.', actors: [F.leader] }); }
  else { n.formation = null; n.effect.deadlock = dl + 1; because(w, 'snap', [`${tried} felkért párt sem tudott többségi koalíciót alakítani`, `kisebbségi kormány sem állt fel: a legtöbb mandátumot szerző ${F.short} mögött a beiktatást nem akadályozó pártokkal együtt ${sup} mandátum állt a ${n.mps.length}-ból`]); snapElection(w, 'Nem sikerült kormányt alakítani.'); }
}
export function snapElection(w: World, why: string, days = 75): void {
  const n = w.nation, c = w.countries[n.id]; if (c.nextElection - w.day < days + 20 && c.nextElection > w.day) return;
  const left = c.nextElection - w.day; let d = w.day + days; while (((d + 4) % 7 + 7) % 7) d++; c.nextElection = d;
  if (n.government) n.government.caretaker = true;
  { const last = [...(w.archive?.[c.id] ?? [])].reverse().find((r) => r.kind === 'lower'); if (last?.sim && last.gov === undefined) last.note = `${last.note ? last.note + '; ' : ''}a választás után nem alakult kormány, előrehozott választás következett`; }
  n.campaign = null; n.effect.snap = (n.effect.snap ?? 0) + 1;
  // okok: amit a kiírásról döntő hely feljegyzett; ennek híján a kiírás közölt indoka. A félbemaradt kormányalakítás feljegyzései tárgytalanok.
  const y = whyOf(w, 'snap'), txt = why.trim().replace(/\.$/, ''); if (!y.length) y.push(txt.charAt(0).toLowerCase() + txt.slice(1));
  if (left > 0) y.push(`a rendes választásig még ${left} nap lett volna hátra`);
  forget(w, 'gov'); forget(w, 'election:parliament'); because(w, 'election:parliament', [`előrehozott választás (kiírva: ${fmtDate(w.day)}): ${y[0]}`], 240);
  chron(w, 'snap', `Előrehozott választást írtak ki. ${why}`, { why: y });
  news(w, { topic: 'election', w: 0.9, title: say(n, rngOf(w, 'formation'), ['Előrehozott választást írtak ki', 'Az urnák döntenek: előrehozott választás jön']), body: `${why} A szavazás ${Math.round((d - w.day) / 7)} hét múlva lesz.`, tone: -0.2 });
}
/** Beiktatás: a képviselők megválasztják a kormányfőt, feláll a kabinet. */
export function inaugurate(w: World): void {
  const n = w.nation, f = n.formation!, r = rngOf(w, 'formation'), F = party(n, f.formateur)!, parties = [f.formateur, ...f.partners], L = actor(n, F.leader); n.formation = null; if (!L) return;
  const spec = w.countries[n.id].inst, minority = parties.reduce((a, p) => a + seatsOf(n, p), 0) * 2 <= n.mps.length;
  const b = createBill(w, { by: F.id, actor: L.id, title: `${L.name} megválasztása ${translative(spec.pmTitle)}`, special: 'investiture', payload: { parties }, rule: spec.investiture === 'all' && !minority ? 'all' : 'present', urgent: true });
  const dl = n.effect.deadlock ?? 0;
  if (minority) { const deals: Record<string, number> = {}; for (const p of n.parties) if (!parties.includes(p.id)) deals[p.id] = dl >= 1 ? 1.6 : compat(n, F, p) > -0.25 ? 0.95 : 0; b.payload!.deals = deals; }
  const v = decideVote(w, b, r);
  if (!v) { news(w, { topic: 'parliament', w: 0.85, title: L.q ? `A beiktatási szavazás nem hozott többséget: ${L.name}` : `Elbukott a beiktatási szavazáson ${L.name}`, body: `${b.votes!.yes} igen, ${b.votes!.no} nem: a jelölt nem kapta meg a szükséges többséget.`, actors: [L.id], tone: -0.5 }); n.effect.deadlock = dl + 1;
    // Egyetlen eredménytelen szavazás még nem feloszlatás: a jelölt tíz nap múlva még egyszer a képviselők elé állhat (a legtöbb parlamentáris rendszerben több kísérletre van mód,
    // mielőtt új választást írnának ki). Enélkül egy-két távol maradó képviselő a többségi pártot is új választásra kényszerítette: 50 év alatt előfordult három választás egy éven belül.
    if (!f.again) { n.formation = { ...f, done: true, deadline: w.day + 10, again: true, log: [...f.log, `Az első beiktatási szavazás eredménytelen volt (${b.votes!.yes} igen, ${b.votes!.no} nem, ${b.votes!.abstain} tartózkodás): megismétlik.`] };
      news(w, { topic: 'parliament', w: 0.7, title: 'Megismétlik a beiktatási szavazást', body: `${F.short} jelöltje tíz nap múlva újra a képviselők elé áll. Ha a második szavazás is eredménytelen, előrehozott választás jön.`, actors: [L.id], tone: -0.2 }); return; }
    because(w, 'snap', [`a beiktatási szavazáson ${F.short} jelöltje ${b.votes!.yes} igen és ${b.votes!.no} nem szavazatot kapott (${b.votes!.abstain} tartózkodás): nem volt meg a szükséges többség`, voteWhy(n, b.votes!.byParty), 'ez már a megismételt szavazás volt: az első is eredménytelenül végződött']); snapElection(w, 'A megismételt beiktatási szavazás is eredménytelen volt.'); return; }
  because(w, 'gov', [`a beiktatási szavazás eredménye: ${b.votes!.yes} igen, ${b.votes!.no} nem${b.votes!.abstain ? `, ${b.votes!.abstain} tartózkodás` : ''} (${voteWhy(n, b.votes!.byParty)})`], 2);
  formGovernment(w, parties, L.id, Object.values(f.offers).filter((o) => o.accepted), [b.votes!.yes, b.votes!.no, b.votes!.abstain]);
}
export function formGovernment(w: World, parties: PartyId[], pmId: string, offers: CoalitionOffer[] = [], votes?: number[]): void {
  const n = w.nation, r = rngOf(w, 'formation'), old = n.government, pm = actor(n, pmId)!, c = w.countries[n.id], F = party(n, parties[0])!, spec = c.inst;
  const same = old && old.parties[0] === parties[0]; const oldPm = actor(n, old?.pm);
  if (oldPm && oldPm.id !== pmId) { oldPm.role = party(n, oldPm.party)?.leader === oldPm.id ? 'pártelnök' : 'volt kormányfő'; }
  for (const m of old?.ministers ?? []) { const a = actor(n, m.actor); if (a && a.id !== pmId && !(same && a.party === F.id)) a.role = 'volt miniszter'; }
  pm.role = spec.pmTitle; pm.since = w.day; pm.fame = Math.max(pm.fame, 0.85); pm.approval = clamp(pm.approval + 5, 40, 75);
  const coh = parties.length > 1 ? parties.slice(1).reduce((a, p) => a + compat(n, F, party(n, p)!), 0) / (parties.length - 1) : 0.4;
  if (old) (n.govs ??= []).push({ no: old.no, pm: oldPm?.name ?? '', actor: old.pm, parties: old.parties.map((p) => party(n, p)?.short ?? p), since: old.since, until: w.day });
  n.government = { no: (old?.no ?? 0) + 1, pm: pmId, parties, since: w.day, ministers: same ? old!.ministers.filter((m) => m.party === F.id && actor(n, m.actor)?.active && m.output > 0.45 && !offers.some((o) => o.posts.includes(m.post))) : [], agreement: offers.flatMap((o) => o.policies.map((x) => ({ ...x, party: o.party }))), coherence: clamp(0.62 + 0.28 * coh, 0.2, 0.92), caretaker: false, political: 70 };
  for (const m of n.government.ministers) m.delegated = true;
  appointAll(n, r, poolOf(n.id, ROW.get(n.id)?.sub), ymd(w.day).y, w.day, offers.flatMap((o) => o.posts.map((post) => ({ post: post as PostId, party: o.party }))));
  for (const p of n.parties) for (const x of p.pledges) if (x.state === 'open') x.due = inGov(n, p.id) ? Math.min(x.due, w.day + 1250) : x.due;
  c.govSince = w.day; c.govNo++; c.leader = pm.name; delete c.leaderQ; delete c.leaderActing; delete c.leaderDoubt; n.effect.deadlock = 0;
  { const gs = parties.reduce((a, p) => a + seatsOf(n, p), 0), S = n.mps.length; // a kormány megalakulásának tényezői; a kiváltó okot a hívó jegyezte fel (választás, felkérés, bizalmatlansági indítvány, államfői kinevezés)
    because(w, 'gov', [S > 0 && `a kormánypártoknak ${gs} mandátuma van a ${S}-ból${gs * 2 <= S ? ' (kisebbségi kormány)' : ''}`, parties.length > 1 && `a koalíciós partnerek illeszkedése a kormányt vezető párthoz átlagosan ${num(coh, 2)}`, !old || old.pm !== pmId ? `a kormányfő a kormányt vezető ${F.short} ${F.leader === pmId ? 'elnöke' : 'jelöltje'}` : 'a kormányfő személye nem változott'], 2); }
  const names = parties.map((p) => party(n, p)!.short).join(' – ');
  news(w, { topic: 'politics', w: 0.92, title: say(n, r, [`Megalakult ${pm.name} kormánya`, `${pm.name} az új ${spec.pmTitle}`, `Hivatalban az új kabinet: ${names}`]).replace(/^Hivatalban/, same ? 'Folytatja' : 'Hivatalban'), body: `${votes ? `${TheW(house(w))} ${votes[0]} igen és ${votes[1]} nem szavazattal döntött. ` : ''}Kormánypártok: ${names}. A pénzügyi tárcát ${actor(n, n.government.ministers.find((m) => m.post === 'finance')?.actor)?.name}, a külügyeket ${actor(n, n.government.ministers.find((m) => m.post === 'foreign')?.actor)?.name} vezeti.`, actors: [pmId], tone: 0.3, data: { gov: n.government.no, parties, votes } });
  for (const p of parties) { const P = party(n, p)!; P.cohesion = clamp(P.cohesion + 0.04, 0.2, 0.95); shiftSupport(n, p, 0.03); }
  addShock(w, 'confidence', 0.02, 5);
}
/** Bizalmatlansági indítvány szavazása. */
export function noConfidence(w: World, by: PartyId, cand: string): void {
  const n = w.nation, r = rngOf(w, 'formation'), spec = w.countries[n.id].inst, P = party(n, by), C = actor(n, cand); if (!P || !C || !n.government || n.government.caretaker || spec.noConfidence === 'none') return;
  const b = createBill(w, { by, actor: cand, title: spec.noConfidence === 'constructive' ? `Konstruktív bizalmatlansági indítvány – jelölt: ${C.name}` : 'Bizalmatlansági indítvány', special: 'noconfidence', payload: { by, candidate: cand }, rule: 'all', urgent: true });
  const ok = decideVote(w, b, r), v = b.votes!, pm = actor(n, n.government.pm)!;
  // okok: ki és miért nyújtotta be (a benyújtó hely feljegyzése), és hogyan szavaztak a pártok
  const y = [...whyOf(w, 'confidence'), `az indítványt a ${P.short} nyújtotta be${spec.noConfidence === 'constructive' ? ' (konstruktív: egyben új kormányfőt is megnevez)' : ''}`, `a szavazás: ${v.yes} igen, ${v.no} nem, ${v.abstain} tartózkodás; az elfogadáshoz az összes képviselő többsége, ${Math.floor(n.mps.length / 2) + 1} szavazat kell`, voteWhy(n, v.byParty)];
  if (!ok) { news(w, { topic: 'parliament', w: 0.7, title: say(n, r, [pm.q ? `Hivatalban marad ${pm.name} kormánya` : `Megállta a bizalmi próbát ${pm.name} kormánya`, 'Elbukott a bizalmatlansági indítvány']), body: `${v.yes} igen, ${v.no} nem, ${v.abstain} tartózkodás. A kormány hivatalban marad.`, actors: [pm.id, cand], data: { bill: b.id, votes: [v.yes, v.no, v.abstain] } }); n.government.political = clamp(n.government.political + 4, 0, 100); chron(w, 'confidence', `Elbukott a bizalmatlansági indítvány (${v.yes} igen, ${v.no} nem): ${pm.name} kormánya hivatalban marad`, { party: by, actors: [pm.id, cand], why: y }); return; }
  news(w, { topic: 'parliament', w: 0.97, title: say(n, r, [pm.q ? `Többséget kapott a bizalmatlansági indítvány ${pm.name} kormányával szemben` : `Megbukott ${pm.name} kormánya`, 'Bizalmatlanság: elbukott a kormány']), body: `${v.yes} képviselő támogatta az indítványt.${spec.noConfidence === 'constructive' ? ` Az új miniszterelnök ${C.name}.` : ' Új kormányalakítás kezdődik.'}`, actors: [pm.id, cand], tone: -0.5, data: { bill: b.id, votes: [v.yes, v.no, v.abstain] } });
  pm.approval = clamp(pm.approval - 6, 5, 95); chron(w, 'govfall', `Bizalmatlansági szavazáson megbukott ${pm.name} kormánya (${v.yes} igen, ${v.no} nem)`, { party: by, actors: [pm.id, cand], why: y });
  forget(w, 'gov'); because(w, 'gov', [spec.noConfidence === 'constructive' ? `a konstruktív bizalmatlansági indítvány sikere (${v.yes} igen, ${v.no} nem): az új kormányfő az indítványban megnevezett jelölt` : `az előző kormány bizalmatlansági szavazáson megbukott (${v.yes} igen, ${v.no} nem)`], 200);
  if (spec.noConfidence === 'constructive') { const sup = n.parties.filter((p) => p.id !== by && (b.lines[p.id] ?? 0) > 0.14 && seatsOf(n, p.id) > 0 && !isResidual(p)).map((p) => p.id); formGovernment(w, [by, ...sup], cand); } else startFormation(w);
}
/** Egy név szerinti szavazás pártonkénti bontása okszövegként. */
export function voteWhy(n: Nation, by: Record<PartyId, [number, number, number]>): string {
  const l = (i: number): string => Object.entries(by).filter(([, x]) => x[i] > 0).sort((a, b) => b[1][i] - a[1][i]).slice(0, 6).map(([p, x]) => `${party(n, p)?.short ?? (p === 'FUGG' ? 'független' : p)} ${x[i]}`).join(', ');
  const yes = l(0), no = l(1), ab = l(2);
  return `pártonként – igen: ${yes || 'senki'}; nem: ${no || 'senki'}${ab ? `; tartózkodott: ${ab}` : ''}`;
}
export { politicians, theW };
