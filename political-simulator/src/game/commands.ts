/** Minden játékosi beavatkozás parancs: naplózzuk, így a játszma a maggal és a parancslistával pontosan visszajátszható. */
import { isResidual, residualId } from '../world/residual.ts';
import { euList, intlOf, isEU } from '../diplomacy/state.ts';
import { openDossier } from '../diplomacy/council.ts';
import { LVL, impose, lift } from '../diplomacy/sanctions.ts';
import type { Bill, CampaignPlan, Command, IssueId, World } from '../world/types.ts';
import { SIM, actor, because, inGov, isPlayerPm, memKind, news, party, politicians, rngOf, seatsOf, shiftSupport, relKey } from './context.ts';
import { resolveSituation, startThread } from '../events/threads.ts';
import { act, type Outcome } from './player.ts';
import { billTitle, createBill, partyLine, snap } from '../gov/parliament.ts';
import { POLICY, POSTS, type PostId, BUDGET_LINES } from '../gov/policies.ts';
import { norm } from '../gov/effects.ts';
import { draftBudget, plannedDeficit } from '../gov/agenda.ts';
import { afterCommand, blockedCommand } from '../institutions/country.ts';
import { answerOffer, compat, makeOffer, majority, snapElection } from '../politics/formation.ts';
import { mergeParties, type MergeSpec } from '../politics/merge.ts';
import { goNational, localAct, mayorBudget, mayorProject, resolveLocalEvent, setCandidacy } from '../local/career.ts';
import { answerPostOffer, askPost, ministerBill, mpAct, resign, seekSeat } from '../career/national.ts';
import { mayorSession, runInBy } from '../local/life.ts';
import { campAct } from '../local/camp.ts';
import { resignLocal } from '../local/career.ts';
import { clamp } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { createActor, relate, shiftRel } from '../actors/create.ts';
import { poolOf } from '../actors/names.ts';
import { applySandbox, type Sandbox } from './newgame.ts';
import { ROW } from '../world/data.ts';
import { inCountry, num, pct, theW, TheW, withCountry } from '../i18n/hungarian.ts';
import { relation } from '../world/diplomacy.ts';
import { POST_SKILL } from '../world/nation.ts';
import type { UsCommand } from '../usa/types.ts';
import { nameScope, usPlay, usPort } from '../usa/util.ts';

const no = (text: string): Outcome => ({ ok: false, text }), yes = (text: string): Outcome => ({ ok: true, text });
/**
 * Az amerikai mély modell parancsa: `{ k: 'us', c: UsCommand }` (src/usa/types.ts, src/usa/fiction-cmd.ts). A pályaparancs amerikai játszmát kíván, a homokozó-parancs (`sb-`) homokozó módot.
 * A végrehajtott parancs ugyanúgy a naplóba kerül, mint a többi, ezért a játszma visszajátszható; a parancs másolata fut, így a napló és az állapot nem osztozik adaton.
 */
function execUs(w: World, c: Command): Outcome {
  const u = c.c as UsCommand | undefined; if (!w.us) return no('Ebben a világban nincs részletes amerikai modell.'); if (!u || typeof u !== 'object' || typeof u.c !== 'string') return no('Hiányos amerikai parancs.');
  if (u.c.startsWith('sb-')) { if (w.mode !== 'sandbox') return no('Csak homokozó módban érhető el.'); }
  else if (w.mode === 'observer') return no('Megfigyelő módban nincs beavatkozás.'); else if (!usPlay(w)) return no('Amerikai pálya csak akkor indítható, ha a játszott ország az Egyesült Államok.');
  const k: Command = { k: 'us', c: JSON.parse(JSON.stringify(u)) as UsCommand }, bad = usPort().usExec(w, JSON.parse(JSON.stringify(u)) as UsCommand); if (bad !== null) return no(bad);
  w.commands.push({ day: w.day, c: k }); if (w.commands.length > 20000) w.commands.splice(0, 5000); return yes(u.c.startsWith('sb-') ? 'A világ módosítva.' : 'Rendben.');
}
export function exec(w: World, c: Command): Outcome {
  nameScope(w); if (c.k === 'us') return execUs(w, c);
  if (usPlay(w)) return no('Az amerikai játszmában a politikát a részletes amerikai modell viszi: ez a parancs itt nem érhető el.');
  { const stop = blockedCommand(w, c.k); if (stop) return no(stop); } // országmodul: amit az ország szabálya nem enged meg
  const out = run(w, c); if (out.ok) { w.commands.push({ day: w.day, c }); if (w.commands.length > 20000) w.commands.splice(0, 5000); }
  if (out.ok) afterCommand(w); // országmodul: a parancs híreinek intézménynevei, az előrehozott választás napja
  return out;
}
const pay = (w: World, k: number): boolean => { const g = w.nation.government; if (isPlayerPm(w) && g) { if (g.political < k) return false; g.political -= k; } else { if (!w.player || w.player.influence < k) return false; w.player.influence -= k; } return true; };

function run(w: World, c: Command): Outcome {
  const n = w.nation, p = w.player, me = actor(n, p?.actor), P = party(n, p?.party);
  if (c.k === 'sandbox') { if (w.mode !== 'sandbox') return no('Csak homokozó módban érhető el.'); applySandbox(w, c.s as Sandbox); return yes('A világ módosítva.'); }
  if (c.k === 'merge') { if (w.mode !== 'sandbox') return no('Csak homokozó módban érhető el.'); return mergeParties(w, c as unknown as MergeSpec); }
  if (c.k === 'event') { if (w.mode !== 'sandbox') return no('Csak homokozó módban érhető el.'); const t = startThread(w, String(c.kind), { data: { child: 1 } }); return t ? yes('Az esemény elindult.') : no('Ismeretlen eseményfajta.'); }
  if (!p || !me) return no('Megfigyelő módban nincs beavatkozás.');
  switch (c.k) {
    case 'decide': return resolveSituation(w, String(c.id), String(c.opt), 'player') ? yes('Döntés rögzítve.') : no('Ez a helyzet már lezárult.');
    case 'act': return act(w, String(c.id), c as never);
    // helyi pálya
    case 'lact': return localAct(w, String(c.id), { area: c.area as number | undefined });
    case 'lrun': return setCandidacy(w, String(c.office ?? ''), +(c.ward as number) || 0, !!c.county);
    case 'lbudget': return mayorBudget(w, { tax: c.tax as number | undefined, res: c.res as number | undefined, spend: c.spend as number[] | undefined });
    case 'lproj': return mayorProject(w, String(c.id), String(c.fin));
    case 'levent': return resolveLocalEvent(w, +(c.opt as number) || 0);
    case 'lnational': return goNational(w, String(c.how), (c.party ?? {}) as never);
    // országos pálya helyi indulásból
    case 'nrun': return seekSeat(w, String(c.how ?? ''));
    case 'nact': return mpAct(w, String(c.id));
    case 'nask': return askPost(w, String(c.kind), String(c.post ?? ''));
    case 'noffer': return answerPostOffer(w, !!c.ok);
    case 'nresign': return resign(w, String(c.what));
    case 'nbill': return ministerBill(w, (c.changes ?? []) as { policy: string; to: number }[]);
    case 'lby': return runInBy(w, String(c.kind ?? ''));
    case 'lsess': return mayorSession(w, { what: String(c.what ?? ''), bloc: c.bloc as string | undefined, push: !!c.push });
    case 'lcamp': return campAct(w, String(c.id ?? ''), { area: c.area as number | undefined });
    case 'lresign': return resignLocal(w);
    case 'delegate': p.delegate[String(c.key)] = !!c.v; return yes(c.v ? 'Átadva a munkatársaknak.' : 'Mostantól te döntesz.');
    case 'line': { const b = n.bills.find((x) => x.id === c.bill); if (!b || !P || ['law', 'rejected', 'withdrawn'].includes(b.stage)) return no('A javaslat már lezárult.'); b.lines[P.id] = clamp(+(c.v as number), -1, 1); return yes(`Frakcióálláspont: ${b.lines[P.id] > 0.14 ? 'igen' : b.lines[P.id] < -0.14 ? 'nem' : 'tartózkodás'}.`); }
    case 'deal': { // egyeztetés egy másik frakcióval a javaslat támogatásáról
      const b = n.bills.find((x) => x.id === c.bill), Q = party(n, String(c.party)); if (!b || !Q || !P) return no('Nincs miről egyeztetni.'); if (isResidual(Q)) return no('Az egyéb és független képviselőknek nincs közös frakcióvezetőjük, akivel egyeztetni lehetne.'); if (!pay(w, 7)) return no('Ehhez most kevés a politikai tőkéd (7 kell).');
      const L = actor(n, Q.leader)!, deals = ((b.payload ??= {}).deals ??= {}) as Record<string, number>, ch = clamp(0.35 + relate(L, me) / 130 + 0.35 * (L.traits.pragmatism - 0.5) + 0.35 * (me.skills.diplomacy - 0.4) + 0.4 * partyLine(w, b, Q.id), 0.04, 0.93), ok = rngOf(w, 'player').bool(ch);
      deals[Q.id] = (deals[Q.id] ?? 0) + (ok ? 1.15 : 0.1); shiftRel(L, me, ok ? 4 : -3); b.lines = Object.fromEntries(Object.entries(b.lines).filter(([k]) => k !== Q.id)); if (L.q) return yes(ok ? `${TheW(Q.short)} frakciója nem akadályozza a javaslatot.` : `${TheW(Q.short)} frakciója nem támogatja a javaslatot.`); return yes(ok ? `${L.name}: „Rendben, a frakciónk nem áll az útjába.”` : `${L.name}: „Ezt nem tudom elvinni a frakcióm elé.”`);
    }
    case 'bill': {
      const ch = (c.changes as { policy: string; to: number }[]).filter((x) => POLICY.has(x.policy)).map((x) => { const d = POLICY.get(x.policy)!; return { policy: d.id, from: n.policy[d.id], to: snap(d, x.to) }; }).filter((x) => x.to !== x.from).slice(0, 5); if (!ch.length || !P) return no('A javaslat nem tartalmaz változást.');
      if (n.bills.some((b) => !['law', 'rejected', 'withdrawn'].includes(b.stage) && b.changes.some((x) => ch.some((y) => y.policy === x.policy)))) return no('Erről már tárgyal a parlament.');
      const size = ch.reduce((s, x) => s + Math.abs(norm(x.policy, x.to) - norm(x.policy, x.from)), 0), k = Math.round(4 + 26 * size); if (!pay(w, k)) return no(`Ehhez ${k} politikai tőke kell.`);
      let sup = 0; for (const x of ch) { const d = POLICY.get(x.policy)!; for (const g of n.groups) sup += g.size * (d.groups[g.id] ?? 0) * (norm(d.id, x.to) - norm(d.id, x.from)) * 3; } const b = createBill(w, { by: P.id, actor: me.id, changes: ch, support: sup }); return yes(`Benyújtva: ${b.title}.`);
    }
    case 'withdraw': { const b = n.bills.find((x) => x.id === c.bill && x.by === p.party); if (!b || ['law', 'rejected', 'signature'].includes(b.stage)) return no('Már nem vonható vissza.'); b.stage = 'withdrawn'; return yes('A javaslatot visszavontad.'); }
    case 'reform': { // választási vagy alkotmányos reform
      if (!P || !pay(w, 25)) return no('Ehhez 25 politikai tőke kell.'); const e = c.electoral as object | undefined, s = c.inst as object | undefined; createBill(w, { by: P.id, actor: me.id, title: String(c.title ?? 'Intézményi reform'), special: e ? 'electoral' : 'constitution', payload: e ? { electoral: e } : { inst: s }, rule: 'twothirds_all' }); return yes('A reformjavaslat a parlament előtt van; kétharmad kell hozzá.');
    }
    case 'budget': { if (!isPlayerPm(w)) return no('A költségvetést a miniszterelnök terjesztheti be.'); n.nextBudget ??= draftBudget(w, new Date(w.day * 864e5).getUTCFullYear() + 1); if (n.nextBudget.adopted) return no('A jövő évi költségvetés már elfogadott.'); for (const [k, v] of Object.entries(c.spend as Record<string, number>)) if (k in BUDGET_LINES) n.nextBudget.spend[k] = clamp(v, 0.05, BUDGET_LINES[k].base * 2.6); n.nextBudget.deficitPlan = plannedDeficit(w, n.nextBudget); return yes('A tervezet módosítva.'); }
    case 'post': { // minisztercsere
      const g = n.government, a = actor(n, String(c.actor)), post = String(c.post); if (!isPlayerPm(w) || !g || !(post in POSTS) || !a?.active) return no('Ezt csak a miniszterelnök teheti meg.'); if (g.ministers.some((m) => m.actor === a.id)) return no('Már van tárcája.'); if (!pay(w, 6)) return no('Ehhez 6 politikai tőke kell.');
      because(w, 'minister:' + post, ['a játékos döntése: a kormányfő új minisztert nevezett ki a tárca élére'], 2); // a parancs a napi lépésen kívül fut: a krónika figyelője a következő nap végén veszi át
      const old = g.ministers.find((m) => m.post === post); if (old) { because(w, 'minister:' + post, [`az előző miniszter ${Math.round((w.day - old.since) / 30.4)} hónapja vezette a tárcát; a tárca mért teljesítménye ${num(old.output, 2)}`], 2); const o = actor(n, old.actor); if (o) { o.role = 'volt miniszter'; shiftRel(o, me, -28); o.mem.push({ day: w.day, kind: memKind(o, 'menesztés'), who: me.id, v: -0.8, w: 1 }); } if (old.party && old.party !== a.party && old.party !== P?.id) { g.coherence = clamp(g.coherence - 0.12, 0.05, 1); } g.ministers = g.ministers.filter((m) => m !== old); }
      a.role = 'miniszter'; a.since = w.day; shiftRel(a, me, 22); g.ministers.push({ post, actor: a.id, since: w.day, delegated: true, output: 0.5, party: a.party }); news(w, { topic: 'politics', w: 0.48, title: `Új miniszter: ${a.name}`, body: `${POSTS[post as PostId]} élén ${a.name} folytatja a munkát.`, actors: [a.id, me.id] }); if (a.q) return yes(`${a.name} kinevezve. ${SIM}`); return yes(`${a.name} kinevezve (szakértelem: ${Math.round(a.skills[POST_SKILL[post as PostId]] * 100)}).`);
    }
    case 'mdelegate': { const m = n.government?.ministers.find((x) => x.post === c.post); if (!m || !isPlayerPm(w)) return no('Nincs ilyen tárca.'); m.delegated = !!c.v; return yes(m.delegated ? 'A miniszter önállóan dönt.' : 'A tárca minden ügye hozzád kerül.'); }
    case 'pledge': { const d = POLICY.get(String(c.policy)); if (!P || !d) return no('Ismeretlen eszköz.'); P.pledges = P.pledges.filter((x) => !(x.policy === d.id && x.state === 'open')); const t = snap(d, +(c.target as number)); if (t !== n.policy[d.id]) { if (P.pledges.filter((x) => x.state === 'open').length >= 10) return no('Tíz nyitott vállalás a felső határ.'); P.pledges.push({ policy: d.id, target: t, from: n.policy[d.id], day: w.day, due: w.day + 1500, state: 'open' }); if (inGov(n, P.id)) P.credibility = clamp(P.credibility - 0.002, 0.1, 0.95); } return yes('A program frissült.'); }
    case 'focus': if (!P) return no(''); if (P.focusIssue !== c.issue) { P.focusIssue = c.issue as IssueId; P.credibility = clamp(P.credibility - 0.006, 0.1, 0.95); } return yes('Új fő téma.');
    case 'plan': { const C = n.campaign; if (!C || !P || !C.plans[P.id]) return no('Most nincs kampány.'); Object.assign(C.plans[P.id], c.plan as Partial<CampaignPlan>, { auto: false }); if (C.plans[P.id].message !== P.focusIssue) P.focusIssue = C.plans[P.id].message; return yes('Kampányterv mentve.'); }
    case 'offer': { const f = n.formation; if (!f || !P || f.formateur !== P.id || f.done) return no('Most nem te alakítasz kormányt.'); if (residualId(n.parties, String(c.party))) return no('Az egyéb és független képviselők nem alkotnak pártot: nem köthető velük koalíció.'); makeOffer(w, String(c.party), c.posts as string[], c.policies as { policy: string; target: number }[]); const ok = answerOffer(w, String(c.party)); if (ok) because(w, 'gov', ['a játékos döntése: a kormányalakító koalíciós ajánlatot tett, amelyet a partner elfogadott'], 200); if (majority(n)) { f.done = true; f.deadline = w.day + 4; } return { ok: true, text: f.offers[String(c.party)].reason ?? (ok ? 'Elfogadták.' : 'Elutasították.') }; }
    case 'minority': { const f = n.formation; if (!f || f.formateur !== P?.id) return no(''); because(w, 'gov', ['a játékos döntése: a kormányalakító kisebbségi kormányként kért bizalmat'], 200); f.done = true; f.deadline = w.day + 5; return yes('Kisebbségi kormányként kérsz bizalmat.'); }
    case 'confidence': { if (!isPlayerPm(w) || !P) return no(''); const g = n.government!; const s = g.parties.reduce((a, q) => a + seatsOf(n, q), 0) * 2 > n.mps.length; if (s) { g.political = clamp(g.political + 8, 0, 100); g.coherence = clamp(g.coherence + 0.06, 0, 1); n.effect.confAsk = w.day; news(w, { topic: 'parliament', w: 0.55, title: me.q ? 'A kormány megkapta a többséget a bizalmi szavazáson' : `Bizalmi szavazást kért és nyert ${me.name}`, body: 'A kormánytöbbség egységesen szavazott.', actors: [me.id] }); return yes('A többség kitartott melletted.'); } because(w, 'snap', ['a játékos döntése: a kormányfő bizalmi szavazást kért', `a kormánypártoknak nem volt többsége (${g.parties.reduce((a, q) => a + seatsOf(n, q), 0)} mandátum a ${n.mps.length}-ból), ezért a bizalmi szavazás elbukott`]); snapElection(w, me.q ? 'A kormány nem kapott többséget a bizalmi szavazáson.' : `${me.name} elveszítette a bizalmi szavazást.`); return yes('A bizalmi szavazás elbukott: új választás jön.'); }
    case 'snap': if (!isPlayerPm(w)) return no('Ezt csak a kormányfő kezdeményezheti.'); if (w.countries[w.focus].nextElection - w.day < 120) return no('A rendes választás már közel van.'); because(w, 'snap', ['a játékos döntése: a kormányfő kezdeményezte a parlament feloszlását', P ? `a kormányt vezető ${P.short} támogatottsága ekkor ${pct(n.support[P.id] ?? 0)}` : '']); snapElection(w, `${me.q ? 'A kormányfő' : me.name} kezdeményezte a parlament feloszlását.`); return yes('Kiírták az előrehozott választást.');
    case 'leave': { const g = n.government; if (!P || !g || !inGov(n, P.id) || g.parties[0] === P.id) return no('Nem vagy koalíciós partner.'); because(w, 'coalition:' + P.id, ['a játékos döntése: a párt kilépett a koalícióból', `a ${P.short} ${seatsOf(n, P.id)} mandátummal távozott; a kormány mögött ${g.parties.filter((x) => x !== P.id).reduce((a, q) => a + seatsOf(n, q), 0)} képviselő maradt a ${n.mps.length}-ból`], 2); for (const m of g.ministers) if (m.party === P.id) because(w, 'minister:' + m.post, [`a ${P.short} kilépett a kormányból (a játékos döntése), miniszterei távoztak`], 240);
      g.parties = g.parties.filter((x) => x !== P.id); g.ministers = g.ministers.filter((m) => m.party !== P.id); news(w, { topic: 'politics', w: 0.85, title: `Kilépett a kormányból a ${P.short}`, body: me.q ? `A párt ellenzékben folytatja. ${SIM}` : `${me.name}: „Más utat kell választanunk.”`, actors: [me.id], tone: -0.4 }); return yes('A párt ellenzékbe vonult.'); }
    case 'invite': { const g = n.government, Q = party(n, String(c.party)); if (!isPlayerPm(w) || !g || !Q || isResidual(Q) || inGov(n, Q.id)) return no(''); if (!pay(w, 15)) return no('Ehhez 15 politikai tőke kell.'); if (compat(n, P!, Q) + rngOf(w, 'player').n(0.1, 0.2) > 0.05) { g.parties.push(Q.id); because(w, 'coalition:' + Q.id, ['a játékos döntése: a kormányfő meghívta a pártot a koalícióba', `a ${Q.short} elfogadta a meghívást: illeszkedése a kormányt vezető párthoz ${num(compat(n, P!, Q), 2)} (a döntésben véletlen tag is volt)`, `a kormányoldalnak így ${g.parties.reduce((a, q) => a + seatsOf(n, q), 0)} mandátuma van a ${n.mps.length}-ból`], 2); g.coherence = clamp(g.coherence - 0.05, 0.1, 1); news(w, { topic: 'politics', w: 0.8, title: `Bővült a koalíció: belépett a ${Q.short}`, body: 'A két párt közös programpontokról állapodott meg.', actors: [me.id, Q.leader] }); return yes(`${TheW(Q.short)} belép a kormányba.`); } return yes(actor(n, Q.leader)?.q ? `${TheW(Q.short)} nem fogadta el a meghívást.` : `${actor(n, Q.leader)?.name}: „Most nem időszerű.”`); }
    case 'noconf': { if (!P || inGov(n, P.id) || !n.government || n.government.caretaker) return no('Ezt az ellenzék kezdeményezheti.'); if (seatsOf(n, P.id) * 5 < n.mps.length) return no('A képviselők egyötödének aláírása kell hozzá.'); if (!pay(w, 18)) return no('Ehhez 18 befolyás kell.'); because(w, 'confidence', ['a játékos döntése: a párt bizalmatlansági indítványt nyújtott be', `a ${P.short} ${seatsOf(n, P.id)} képviselője írta alá (a benyújtáshoz a képviselők egyötöde kell)`], 8); n.schedule.push({ day: w.day + 5, what: 'noconfidence', data: { by: P.id, candidate: me.id } }); news(w, { topic: 'parliament', w: 0.7, title: `Bizalmatlansági indítványt nyújtott be a ${P.short}`, body: `A szavazás öt nap múlva lesz.`, actors: [me.id], tone: -0.3 }); return yes('Az indítvány napirenden, öt nap múlva szavaznak.'); }
    case 'referendum': { const d = POLICY.get(String(c.policy)); if (!P || !d || !pay(w, 14)) return no('Ehhez 14 politikai tőke kell.'); if (n.schedule.some((x) => x.what === 'referendum')) return no('Már ki van írva népszavazás.'); const dir = (c.dir as number) > 0 ? 1 : -1; if (P.org * 260 + (n.support[P.id] ?? 0) * 700 + rngOf(w, 'player').n(0, 30) < 170) return yes('Nem gyűlt össze a szükséges kétszázezer aláírás.'); because(w, 'election:referendum', ['a játékos döntése: a párt népszavazást kezdeményezett, és összegyűlt a szükséges aláírás'], 80); n.schedule.push({ day: w.day + 75, what: 'referendum', data: { policy: d.id, dir, by: P.id, title: dir > 0 ? d.up : d.down } }); news(w, { topic: 'politics', w: 0.6, title: `Népszavazás lesz: ${dir > 0 ? d.up : d.down}`, body: `${theW(P.short)} kezdeményezéséhez elég aláírás gyűlt össze.`.replace(/^./, (x) => x.toUpperCase()), actors: [me.id], data: { issue: d.issue } }); return yes('A népszavazás 75 nap múlva lesz.'); }
    case 'foreign': return foreignAct(w, String(c.country), String(c.act));
    case 'purge': { const a = actor(n, String(c.actor)); if (!a || !P || a.party !== P.id || a.id === me.id) return no(''); a.party = null; a.role = 'független'; for (const m of n.mps) if (m.actor === a.id) m.party = P.id; P.cohesion = clamp(P.cohesion - 0.03 + 0.05 * Math.max(0, -relate(a, me) / 100), 0.1, 0.95); a.mem.push({ day: w.day, kind: memKind(a, 'kizárás'), who: me.id, v: -1, w: 1 }); shiftRel(a, me, -60); news(w, { topic: 'party', w: 0.5, title: a.q ? `${a.name} a továbbiakban nem tagja a pártnak (${P.short})` : `Kizárták a pártból: ${a.name}`, body: (a.q ? `${theW(P.short)} elnöksége döntött a tagságról.` : `${theW(P.short)} elnöksége egyhangúlag döntött.`).replace(/^./, (x) => x.toUpperCase()), actors: [a.id, me.id], tone: -0.3 }); return yes(`${a.name} már nem a párt tagja.${a.q ? ` ${SIM}` : ''}`); }
    case 'successor': {
      // A játékos valós személy szerepét nem veheti át: az utód kitalált párttárs. Ha a pártban nincs ilyen (a valós adatokból felépített pártokban a kezdőnapon nincs), a 'new' érték a párt új, kitalált politikusát hozza létre.
      if (!P) return no(''); const a = c.actor === 'new' ? createActor(n, rngOf(w, 'successor'), poolOf(n.id, ROW.get(n.id)?.sub), 'politician', 'alelnök', P.id, ymd(w.day).y, { since: w.day, fame: Math.max(0.3, 0.6 * me.fame) }) : actor(n, String(c.actor));
      if (!a || a.party !== P.id) return no(''); if (a.q) return no('Valós személy szerepét nem veheted át. Válassz kitalált párttársat, vagy kérj új, kitalált utódot.'); because(w, 'leader:' + P.id, ['a játékos döntése: a pártelnök átadta a vezetést az általa kijelölt utódnak'], 2); if (n.government?.pm === me.id) because(w, 'pm', ['a játékos döntése: a kormányfő a pártelnökséggel együtt a kormányfői tisztséget is átadta a kijelölt utódnak'], 2);
      P.leader = a.id; a.role = me.role; me.role = 'volt pártelnök'; if (n.government?.pm === me.id) n.government.pm = a.id; p.actor = a.id; p.log.push({ day: w.day, text: `${me.name} átadta a vezetést; ${a.name} történetével folytatod.${a.q ? ` ${SIM}` : ''}` }); news(w, { topic: 'politics', w: 0.8, title: me.q ? `${me.name} távozott a tisztségből` : `${me.name} átadja a vezetést`, body: `Utódja ${a.name}.`, actors: [me.id, a.id] }); return yes(`Mostantól ${a.name} szerepében játszol.${a.q ? ` ${SIM}` : ''}`); }
  }
  return no('Ismeretlen parancs.');
}
export const FOREIGN_ACTS: Record<string, { name: string; hint: string; cost: number }> = { visit: { name: 'Hivatalos látogatás', hint: 'Javítja a viszonyt.', cost: 6 }, trade: { name: 'Kereskedelmi egyezmény', hint: 'Jó viszony kell hozzá; lassan növeli a kereskedelmet.', cost: 12 }, protest: { name: 'Tiltakozó jegyzék', hint: 'Rontja a viszonyt, itthon népszerű lehet.', cost: 3 }, mediate: { name: 'Béketeremtő közvetítés', hint: 'Fegyveres konfliktusban lévő országnál.', cost: 15 }, aid: { name: 'Segélycsomag', hint: 'Költséges, de tartós rokonszenvet hoz.', cost: 5 }, sanction: { name: 'Szankció kezdeményezése', hint: 'Csak kiváltó okkal: fegyveres támadás vagy erőszakos hatalomváltás. Uniós tagállamként a javaslat a Tanács elé kerül, és egyhangúság kell hozzá.', cost: 8 }, unsanction: { name: 'A szankciók feloldása', hint: 'A saját nemzeti szankciós rendszer megszüntetése.', cost: 4 } };
/** Van-e kiváltó ok szankcióra a megadott ország ellen: fegyveres támadás (a megtámadott ország azonosítója), vagy egy éven belüli erőszakos hatalomváltás ('coup'). */
export function sanctionCause(w: World, id: string): string | null {
  const x = w.wars.find((q) => q.intensity > 0 && q.a === id); if (x) return x.b;
  const cp = w.countries[id]?.lever.coup; return cp !== undefined && w.day >= cp && w.day - cp < 365 ? 'coup' : null;
}
/** Van-e a játszott országnak saját (nemzeti) szankciós rendszere a megadott ország ellen. */
export const ownSanction = (w: World, id: string): boolean => !!w.intl?.sanctions.some((s) => !s.ended && s.by === w.focus && s.on === id);
function foreignAct(w: World, id: string, a: string): Outcome {
  const n = w.nation, C = w.countries[id], d = FOREIGN_ACTS[a]; if (!C || !d || id === w.focus) return no('Válassz országot.'); if (!isPlayerPm(w)) return no('A külpolitikát a kormányfő irányítja.'); if (!pay(w, d.cost)) return no(`Ehhez ${d.cost} politikai tőke kell.`);
  const k = relKey(w.focus, id), R = relation(w, w.focus, id), r = rngOf(w, 'player'), nm = ROW.get(id)!.hu, me = actor(n, w.player!.actor)!, up = (v: number) => { w.rel[k] = clamp((w.rel[k] ?? 0) + v, -100, 100); };
  const refund = (): void => { const g = n.government; if (g) g.political += d.cost; }; // a meg nem tett lépés politikai tőkéje visszajár
  const use = (n.effect['fx:' + a + id] ?? -999), fresh = clamp((w.day - use) / 240, 0.1, 1); n.effect['fx:' + a + id] = w.day;
  switch (a) {
    case 'visit': up((6 + 9 * me.skills.diplomacy) * fresh); news(w, { topic: 'diplomacy', w: 0.4, title: `Hivatalos látogatás: ${me.name} ${inCountry(nm)}`, body: `A két ország viszonya ${R > 25 ? 'kiegyensúlyozott' : R > -10 ? 'óvatos' : 'feszült'}; a felek a kapcsolatok bővítéséről tárgyaltak.`, actors: [me.id], country: id, tone: 0.3 }); return yes(`A látogatás javította a viszonyt (${nm}).`);
    case 'trade': { if (w.treaties.some((t) => t.kind === 'trade' && [t.a, t.b].includes(id) && [t.a, t.b].includes(w.focus))) return no('Már van élő egyezmény.'); if (R + r.n(0, 10) < 8) return yes(`${nm} kitért az ajánlat elől: a viszony még nem elég jó.`); w.treaties.push({ kind: 'trade', a: w.focus, b: id, day: w.day, v: 2 }); const sz = clamp(Math.sqrt(C.eco.gdp / 4000), 0.05, 1.6); w.countries[w.focus].shocks.push({ key: 'trade', v: 0.0022 * sz, hl: 40, from: w.day }, { key: 'tfp', v: 0.0006 * sz, hl: 80, from: w.day }); up(8); news(w, { topic: 'diplomacy', w: 0.55, title: `Kereskedelmi egyezmény ${withCountry(nm)}`, body: 'A megállapodás fokozatosan bontja le a piacra jutás akadályait.', actors: [me.id], country: id, tone: 0.5 }); return yes('Az egyezményt aláírták.'); }
    case 'sanction': {
      const cause = sanctionCause(w, id); if (!cause) { refund(); return no('Szankcióhoz kiváltó ok kell: fegyveres támadás vagy erőszakos hatalomváltás.'); }
      const I = intlOf(w), ref = cause === 'coup' ? undefined : cause;
      if (isEU(w.countries[w.focus]) && euList(w).length >= 6) {
        const cur = I.sanctions.find((s) => !s.ended && s.by === 'EU' && s.on === id), lvl = Math.min(3, (cur?.lvl ?? (ref ? 1 : 0)) + 1);
        if (cur && cur.lvl >= 3) { refund(); return no('Az Unió már átfogó szankciókat tart fenn.'); }
        if (I.eu.dossiers.some((q) => q.kind === 'sanction' && q.on === id)) { refund(); return no('Az ügy már a Tanács előtt van.'); }
        const q = openDossier(w, { kind: 'sanction', title: `${cur ? 'a szankciók szigorítása' : `${LVL[lvl]} szankciók`} ${nm} ellen`, on: id, ref, lvl, days: 21, you: 1 }); if (!q) { refund(); return no('A javaslatot most nem lehet napirendre venni.'); }
        news(w, { topic: 'diplomacy', w: 0.5, title: `${ROW.get(w.focus)!.hu} szankciót kezdeményez a Tanácsban: ${nm}`, body: 'A javaslatról a tagállamok három héten belül szavaznak; a döntéshez egyhangúság kell.', actors: [me.id], country: id, tone: -0.2 }); return yes('A javaslat a Tanács elé került; a döntéshez egyhangúság kell.');
      }
      const own = I.sanctions.find((s) => !s.ended && s.by === w.focus && s.on === id); if (own && own.lvl >= 3) { refund(); return no('Már átfogó szankciók vannak érvényben.'); }
      impose(w, { by: w.focus, on: id, lvl: (own?.lvl ?? 0) + 1, why: ref ? 'war' : 'coup', ref }); return yes(`A szankciók életbe léptek (${nm}); a kétoldalú kereskedelem fokozatosan visszaesik.`);
    }
    case 'unsanction': { const own = intlOf(w).sanctions.find((s) => !s.ended && s.by === w.focus && s.on === id); if (!own) { refund(); return no('Nincs érvényben saját szankció.'); } lift(w, own, `${ROW.get(w.focus)!.hu} feloldja a szankciókat: ${nm}`, 'A kormány felülvizsgálta a korábbi döntést.'); return yes(`A szankciók megszűntek (${nm}).`); }
    case 'protest': up(-14); shiftSupport(n, w.player!.party!, 0.008, ['rural', 'elderly']); return yes(`Tiltakozó jegyzék átadva (${nm}).`);
    case 'aid': up(14 * fresh); w.countries[w.focus].shocks.push({ key: 'deficit', v: 0.0004, hl: 7, from: w.day }); return yes(`Segélycsomag elküldve (${nm}).`);
    case 'mediate': { const x = w.wars.find((q) => q.a === id || q.b === id); if (!x) return no('Ez az ország most nem áll háborúban.'); const other = x.a === id ? x.b : x.a, ch = clamp(0.06 + 0.25 * me.skills.diplomacy + (relation(w, w.focus, id) + relation(w, w.focus, other)) / 500 + 0.04 * ((w.day - x.since) / 365), 0.03, 0.55); if (r.bool(ch)) { x.intensity = 0; me.fame = 1; me.approval = clamp(me.approval + 6, 0, 95); w.rel[relKey(x.a, x.b)] = -20; news(w, { topic: 'diplomacy', w: 0.95, title: `Tűzszünet ${me.name} közvetítésével`, body: `${ROW.get(x.a)!.hu} és ${ROW.get(x.b)!.hu} a ${w.nation.regions[0].name}i tárgyalások után tette le a fegyvert.`.replace('vármegyei', ''), actors: [me.id], country: id, tone: 0.8 }); return yes('Áttörés: a felek tűzszünetet kötöttek!'); } up(3); return yes('A felek meghallgattak, de még nem hajlandók leülni egymással.'); }
  }
  return no('');
}
/** Kinevezhető jelöltek egy tárcára, szakértelem szerint. */
export function candidates(w: World, post: PostId): { id: string; name: string; skill: number; party: string | null; rel: number }[] {
  const n = w.nation, g = n.government, me = actor(n, w.player?.actor); return Object.values(n.actors).filter((a) => a.active && ['politician', 'adviser', 'institution'].includes(a.kind) && a.id !== me?.id && a.id !== n.president.actor && !g?.ministers.some((m) => m.actor === a.id) && (!a.party || inGov(n, a.party)) && !n.parties.some((p) => p.leader === a.id && !inGov(n, p.id))).map((a) => ({ id: a.id, name: a.name, skill: a.skills[POST_SKILL[post]], party: a.party, rel: me ? relate(a, me) : 0 })).sort((a, b) => b.skill - a.skill).slice(0, 12);
}
export { billTitle, politicians };
export type { Bill };
