/**
 * Az élő politikai világ. A pártrendszer és a szereplők sorsa a szimuláció állapotából következik, nem kész eseménysablonokból:
 *   – a csúcsához képest visszaesett pártban romlik az összetartás, képviselők ülnek ki a frakcióból, az elégedetlen áramlat kiválik,
 *     a kiürült párt megszűnik vagy beolvad egy közeli pártba;
 *   – a kormányfő a gyenge tárcák élén cserél, a vele szembekerült miniszter lemond, a többségben lévő kormányfő kedvező helyzetben választást írhat ki;
 *   – a megüresedett egyéni mandátumról időközi választás dönt, a listás helyre a lista következő jelöltje lép;
 *   – minden szerkezeti változásról bejegyzés készül a politikai krónikába (n.chron): ebből dolgoznak az idővonalak, az életpályák és az évértékelők.
 * A valós személyekkel a kezdőnap után történtek szimulált események. Ez a modul senkiről nem állít visszaélést, betegséget vagy halálesetet.
 */
import { isResidual, isScattered, residualId } from '../world/residual.ts';
import type { Actor, Minister, Mp, Nation, Party, PartyId, Vacancy, Watch, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { SIM, actor, because, chron, forget, inGov, isPlayerParty, isPlayerPm, news, party, politicians, realMp, remember, rngOf, seatsOf, shiftSupport, unseatParty, whyOf } from '../game/context.ts';
import { electionWhyHome } from '../society/ledger.ts';
import { clamp, dexp } from '../core/dmath.ts';
import { dayOf, weekday, ymd } from '../core/calendar.ts';
import { compat, kindred, snapElection } from './formation.ts';
import { mergeInto } from '../events/kinds.ts';
import { startThread } from '../events/threads.ts';
import { activeParties, majoritarian, tally } from '../society/model.ts';
import { appointAll, makeParty } from '../world/nation.ts';
import { ISSUES, POSTS, type PostId } from '../gov/policies.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { ROW } from '../world/data.ts';
import { HOME } from '../world/known.ts';
import { relate } from '../actors/create.ts';
import { say } from '../events/text.ts';
import { countPlurality } from '../institutions/electoral.ts';
import { runoff } from './runoff.ts';
import { fmtDate } from '../core/calendar.ts';
import { num, pct } from '../i18n/hungarian.ts';

const NUM = ['', 'Egy', 'Két', 'Három', 'Négy', 'Öt', 'Hat', 'Hét', 'Nyolc', 'Kilenc', 'Tíz'];
const pool = (n: Nation): string => poolOf(n.id, ROW.get(n.id)?.sub);
const govSeats = (n: Nation): number => (n.government ? n.government.parties.reduce((a, p) => a + seatsOf(n, p), 0) : 0);
/** Van-e egyéni körzet, amelyben a megüresedett helyről időközi választás dönt. A vegyes arányos rendszerben (mmp) a hely a listáról töltődik be. */
const byKinds = new Set(['hu', 'fptp', 'tworound', 'irv', 'parallel']);

// ------------------------------------------------------------------ krónika: napi figyelő
const shot = (n: Nation): Watch => ({
  lead: Object.fromEntries(n.parties.filter((p) => p.active).map((p) => [p.id, p.leader])), gov: n.government?.no ?? 0, pm: n.government?.pm ?? '', gp: [...(n.government?.parties ?? [])],
  min: Object.fromEntries((n.government?.ministers ?? []).map((m) => [m.post, m.actor])), el: n.elections.length, head: n.president.actor,
});
const EL: Record<string, string> = { local: 'Önkormányzati választás', ep: 'Európai parlamenti választás', president: 'Államfőválasztás', referendum: 'Népszavazás' };
/** A nem parlamenti választás sorának okai: amit a választás helye feljegyzett (mi váltotta ki, mivel tér el a modell a parlamenti választástól), és az eredmény a jegyzőkönyvből. */
function otherElectionWhy(w: World, e: Nation['elections'][number]): string[] {
  const y = whyOf(w, 'election:' + e.kind), top = Object.entries(e.list).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, v]) => `${e.names[p]?.[0] ?? p} ${pct(v)}`).join(', ');
  if (!y.length) y.push(e.kind === 'referendum' ? 'kiírt népszavazás' : e.kind === 'president' ? 'az államfői megbízatás lejárta miatt esedékes választás' : 'a választási naptár szerint esedékes szavazás');
  if (e.kind === 'referendum' && y.length > 1) return y; // a népszavazás helye mindent feljegyzett
  if (top) y.push(`${e.kind === 'referendum' ? 'az eredmény' : e.kind === 'president' ? 'a jelöltek aránya az első fordulóban (jelölő párt szerint)' : 'a pártok országos aránya'}: ${top}`);
  if (e.kind !== 'president') y.push(`a részvétel ${pct(e.turnout)}`);
  if (e.note && e.kind !== 'referendum') y.push(e.note.replace(/\.$/, ''));
  return y;
}

/**
 * A nap végén összeveti az állapotot az előző napival, és krónikabejegyzést ír arról, ami megváltozott:
 * választás, kormány, kormányfő, koalíció, miniszterek, pártelnökök, új és megszűnt pártok, államfő.
 * Így minden változás bekerül, bármelyik folyamat vagy a játékos döntése okozta.
 */
export function watchPolitics(w: World): void {
  const n = w.nation, now = shot(n), old = n.watch; n.watch = now;
  // mióta vezeti megszakítás nélkül ugyanaz a párt a kormányt (a társadalmi modell ebből számolja a kormányzás kopását)
  if (n.government && (n.effect.leadSince === undefined || (old && old.gp[0] !== now.gp[0]))) {
    // a leváltott vezető kormánypárt: a társadalmi modell egy ideig még neki tulajdonítja az általa hátrahagyott állapotot (lásd society/model.ts: felelősség)
    if (old?.gp[0] && old.gp[0] !== now.gp[0]) n.effect['exlead:' + old.gp[0]] = w.day;
    n.effect.leadSince = old ? w.day : n.government.since; }
  if (!old) return;
  const nm = (id: string): string => actor(n, id)?.name ?? 'ismeretlen', sh = (id: string): string => party(n, id)?.short ?? id;
  for (const e of n.elections.slice(old.el)) {
    if (e.kind !== 'parliament') { chron(w, 'election', EL[e.kind] ?? 'Választás', { why: otherElectionWhy(w, e) }); continue; }
    const o = Object.entries(e.seats).sort((a, b) => b[1] - a[1]), top = o.find(([p]) => !residualId(n.parties, p)); if (!o.length) continue; // a gyűjtősor nem párt, ezért nem lehet győztes
    // a parlamenti választás okai: mi váltotta ki (rendes vagy előrehozott), és a választói modell okmérlege (src/society/ledger.ts)
    const y = whyOf(w, 'election:parliament'), led = electionWhyHome(w, e);
    chron(w, 'election', `${n.id === 'HUN' ? 'Országgyűlési' : 'Parlamenti'} választás: ${o.slice(0, 4).map(([p, s]) => `${e.names[p]?.[0] ?? p} ${s}`).join(', ')} mandátum`, { party: top?.[0], n: top?.[1] ?? 0, why: [...led.slice(0, 1), y.length ? y[0] : 'a ciklus lejárt: a naptár szerinti rendes választás', ...(led.length ? led.slice(1) : [`a pártok listás aránya: ${Object.entries(e.list).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p, v]) => `${e.names[p]?.[0] ?? p} ${pct(v)}`).join(', ')}`, e.note])] });
  }
  for (const p of n.parties) {
    const was = old.lead[p.id] !== undefined;
    if (p.active && !was) { if (!isResidual(p)) { const L = actor(n, p.leader), f = party(n, p.from), y = [...whyOf(w, 'founder:' + p.leader), ...whyOf(w, 'party:' + p.id)];
      if (!y.length) y.push(f ? `a ${f.short} egy csoportja önálló pártot alapított (a ${f.short} egysége ${num(f.cohesion, 2)})` : `új párt alakult, fő ügye: ${ISSUES[p.focusIssue]} (az ország elégedettsége ${Math.round(n.satisfaction)}/100)`);
      chron(w, f ? 'split' : 'founded', f ? `Kivált a ${f.short} soraiból, és megalakult: ${p.name}${L ? ` (elnök: ${L.name})` : ''}` : `Megalakult: ${p.name}${L ? ` (elnök: ${L.name})` : ''}`, { party: p.id, actors: [p.leader], n: seatsOf(n, p.id), why: y }); } continue; }
    if (!p.active && was) { p.ended ??= w.day; if (!isResidual(p)) { const t = party(n, p.into), y = whyOf(w, 'party:' + p.id), last = p.pollMemory.at(-1);
      if (!y.length) y.push(t ? `a párt a nála erősebb ${t.short} soraiban folytatja` : 'a párt kimondta a feloszlását', last !== undefined ? `utolsó havi mért támogatottsága ${pct(last)}` : '');
      chron(w, t ? 'merged' : 'dissolved', t ? `A ${p.short} beolvadt: ${t.name}` : `Megszűnt: ${p.name}`, { party: p.id, why: y }); } continue; }
    if (p.active && was && old.lead[p.id] !== p.leader && !isResidual(p)) {
      const a = actor(n, p.leader), b = actor(n, old.lead[p.id]), gen = !!a && !!b && a.born > 0 && b.born > 0 && !a.ageEst && !b.ageEst && a.born - b.born >= 14, y = whyOf(w, 'leader:' + p.id);
      if (!y.length) y.push(...(gone(w, b, 'elnök') ?? [b && b.party !== p.id ? 'az előző elnök már nem a párt tagja' : 'tisztújítás a pártban']), `a párt támogatottsága ${pct(n.support[p.id] ?? 0)}`);
      chron(w, 'leader', `${p.short}: ${a?.name ?? 'új elnök'} az új pártelnök${b ? `, elődje ${b.name}` : ''}${gen ? '; nemzedékváltás' : ''}`, { party: p.id, actors: [p.leader, old.lead[p.id]], why: y });
    }
  }
  const g = n.government;
  if (g && now.gov !== old.gov) {
    const y = whyOf(w, 'gov'), e = n.elections.filter((x) => x.kind === 'parliament').at(-1); forget(w, 'minister:'); forget(w, 'was:'); forget(w, 'cabinet'); // az új kormánnyal a korábbi tárcák megüresedésének okai tárgytalanok
    if (!y.length) y.push(e && w.day - e.day < 150 ? `a ${fmtDate(e.day).replace(/\.$/, '')}-i választás eredménye` : 'kormányváltás a ciklus közben', `a kormánypártoknak ${govSeats(n)} mandátuma van a ${n.mps.length}-ból`);
    chron(w, 'gov', `Megalakult ${nm(g.pm)} kormánya: ${g.parties.map(sh).join(' – ')}`, { party: g.parties[0], actors: [g.pm], n: g.no, why: y });
  }
  else if (g) {
    if (now.pm !== old.pm) { const y = whyOf(w, 'pm'); if (!y.length) y.push(...(gone(w, actor(n, old.pm), 'kormányfő') ?? [party(n, g.parties[0])?.leader === now.pm ? 'a kormányt vezető párt elnöke vette át a kormányfői tisztséget' : 'a kormányt vezető párt új kormányfőt jelölt']));
      chron(w, 'pm', `${nm(now.pm)} az új kormányfő${old.pm ? `, elődje ${nm(old.pm)}` : ''}`, { party: g.parties[0], actors: [now.pm, old.pm], why: y }); }
    for (const p of old.gp) if (!now.gp.includes(p) && party(n, p)?.active) { const y = whyOf(w, 'coalition:' + p); if (!y.length) y.push('a párt kilépett a koalícióból', `a kormány egysége ${num(g.coherence, 2)}`); chron(w, 'coalition', `A ${sh(p)} kilépett a kormányból`, { party: p, why: y }); }
    for (const p of now.gp) if (!old.gp.includes(p)) { const y = whyOf(w, 'coalition:' + p), pre = n.parties.find((q) => !q.active && q.into === p && old.gp.includes(q.id));
      if (!y.length) y.push(pre ? `a kormánypárt ${pre.short} beolvadt a pártba; a helyét a kormányban az utódpárt vette át` : 'a párt csatlakozott a kormánykoalícióhoz', `a kormányoldalnak így ${govSeats(n)} mandátuma van a ${n.mps.length}-ból`);
      chron(w, 'coalition', `A ${sh(p)} belépett a kormányba`, { party: p, why: y }); }
    // megüresedett tárca: a távozás okát a betöltés napjáig megőrizzük (a sor csak akkor készül, amikor a tárca élére új miniszter kerül)
    for (const k of Object.keys(old.min)) if (!(k in now.min)) { forget(w, 'was:' + k); because(w, 'was:' + k, [old.min[k]], 240); } // ki vezette a megüresedett tárcát (a betöltésig)
    for (const k of Object.keys(old.min)) if (!(k in now.min) && !n.because?.['minister:' + k]) { const b = actor(n, old.min[k]); because(w, 'minister:' + k, gone(w, b, 'miniszter') ?? [b?.party && !now.gp.includes(b.party) ? `az előző miniszter (${b.name}) pártja, a ${sh(b.party)} már nem kormánypárt` : `az előző miniszter${b ? ` (${b.name})` : ''} távozott a tárca éléről`], 240); }
    const ch = Object.keys(now.min).filter((k) => old.min[k] !== now.min[k]), post = (k: string): string => POSTS[k as PostId] ?? k, gen = ch.length ? whyOf(w, 'cabinet') : [];
    // a tárca élén történt csere oka: amit a döntés helye feljegyzett (akár hetekkel korábban, a megüresedéskor), ennek híján az előző miniszter sorsa az állapotból
    const again = 'a megüresedett tárca élére a kormányfő ugyanazt a politikust nevezte ki újra (a modellben a tárcáról távozó politikus is a jelöltek között marad)';
    const mw = (k: string): string[] => { const y = whyOf(w, 'minister:' + k), b = actor(n, old.min[k]), was = whyOf(w, 'was:' + k)[0]; if (!old.min[k] && was === now.min[k]) y.push(again); return y.length ? y : !old.min[k] ? ['a megüresedett tárca élére a kormányfő új minisztert nevezett ki'] : gone(w, b, 'miniszter') ?? [b?.party && !now.gp.includes(b.party) ? `az előző miniszter pártja (${sh(b.party)}) már nem kormánypárt` : 'a kormányfő új minisztert nevezett ki a tárca élére']; };
    if (ch.length >= 3) chron(w, 'reshuffle', `Kormányátalakítás: ${ch.length} tárca élén csere (${ch.map(post).join(', ')})`, { party: g.parties[0], actors: ch.map((k) => now.min[k]), n: ch.length, why: [...gen, ...ch.flatMap((k) => mw(k).slice(0, 2).map((x) => `${post(k)}: ${x}`))] });
    else for (const k of ch) chron(w, 'minister', old.min[k] ? `${post(k)}: ${nm(now.min[k])} váltja ${nm(old.min[k])} minisztert` : `${post(k)}: ${nm(now.min[k])} az új miniszter`, { party: g.parties[0], actors: [now.min[k], old.min[k]], why: [...mw(k), ...gen] });
  }
  if (now.head !== old.head && now.head) { const b = actor(n, old.head), y = [...(gone(w, b, 'államfő') ?? (b ? [`az előző államfő (${b.name}) megbízatása lejárt`] : [])), ...whyOf(w, 'head')]; if (!y.length) y.push('az államfői tisztség betöltése: új államfő lépett hivatalba'); chron(w, 'head', `${nm(now.head)} az új ${w.countries[n.id].inst.head.title}`, { actors: [now.head, old.head], why: y }); }
  forget(w, '', w.day); // a lejárt feljegyzések törlése
}
/**
 * A tisztség előző viselőjének távozása okként: amit a távozásáról a döntés helye feljegyzett (`out:<szereplő>`), ennek híján az állapotból
 * látható tény (államfő lett, már nem aktív). Valós személyről indok nélkül, semlegesen szól.
 */
function gone(w: World, b: Actor | undefined, title: string): string[] | null {
  if (!b) return null; const n = w.nation, y = whyOf(w, 'out:' + b.id, false), who = `az előző ${title} (${b.name})`; if (y.length) return [`${who} ${y[0]}`, ...y.slice(1)];
  if (n.president.actor === b.id && title !== 'államfő') return [`${who} államfő lett`];
  return b.active ? null : [b.q ? `${who} távozott a tisztségből` : `${who} távozott a közéletből (kitalált szereplő)`];
}

// ------------------------------------------------------------------ havi lépés
/** A párt válságmutatója 0–1,6 között: a két és fél éves csúcshoz mért visszaesés, a veszélybe került mandátumok és az elnök megítélése. */
/** A párt listás szavazataránya a legutóbbi országgyűlési választáson (0, ha nem indult). */
export function lastShare(n: Nation, id: PartyId): number {
  for (let i = n.elections.length - 1; i >= 0; i--) { const e = n.elections[i]; if (e.kind !== 'parliament') continue; let t = 0; for (const k in e.list) t += e.list[k]; return t > 0 ? (e.list[id] ?? 0) / t : 0; }
  return 0;
}
export function crisis(n: Nation, p: Party): { X: number; fall: number; fear: number } {
  const s = n.support[p.id] ?? 0, ss = seatsOf(n, p.id) / Math.max(1, n.mps.length), peak = Math.max(s, ...p.pollMemory), L = actor(n, p.leader);
  // A képviselők félelme a mandátumuk elvesztésétől: ahhoz a szavazatarányhoz mérve, amellyel a párt a helyeit szerezte (többségi elemű rendszerben a
  // veszteség felnagyítva jelenik meg a mandátumokban). A mandátumarány és a szavazatarány puszta különbsége nem válságjel: többségi rendszerben a győztes
  // mindig több helyet kap, mint amennyi a szavazataránya – e nélkül minden győztes párt a győzelme napjától „válságban” volna.
  // Ha a pártnak nincs saját választási eredménye (a ciklus közben, átülésekkel jutott helyekhez), a mandátumaránya a viszonyítási alap.
  const el = lastShare(n, p.id), ref = el > 0.01 ? el : ss / 1.1;
  const fall = peak > 0.04 ? clamp((peak - s) / peak, 0, 1) : 0, fear = ss > 0.02 && ref > 0 ? clamp(((ref - s) / ref) * (1 + majoritarian(n)), 0, 1) : 0;
  return { X: clamp(1.1 * fall + 0.5 * fear + 0.012 * Math.max(0, 40 - (L?.approval ?? 45)), 0, 1.6), fall, fear };
}

/** Havonta: pártválság, frakcióváltás, szakadás, megszűnés és beolvadás, kormányátalakítás, lemondás, kedvező pillanatban kiírt választás, fiatalítás, megüresedő mandátumok. */
export function stepLife(w: World): void {
  const n = w.nation, r = rngOf(w, 'life'), c = w.countries[n.id], t = ymd(w.day), ev = w.settings.events ?? 1, left = c.nextElection - w.day;
  const quiet = !!n.campaign || !!n.formation, th = n.electoral.threshold;
  // a közéletből távozott szereplő mandátuma megüresedik
  for (const m of [...n.mps]) if (m.actor && !m.vacant && n.actors[m.actor] && !n.actors[m.actor].active) vacate(w, m, 'távozott a közéletből');
  for (const p of n.parties.filter((x) => x.active && !isResidual(x))) {
    if (!p.active) continue; // egy korábbi lépés ebben a hónapban megszüntethette
    const s = n.support[p.id] ?? 0, seats = seatsOf(n, p.id), { X, fall, fear } = crisis(n, p), mine = isPlayerParty(w, p.id);
    n.effect['crisis:' + p.id] = Math.round(X * 100) / 100;
    // 1. válság: az összetartás és az áramlatok hűsége romlik, amíg a párt a csúcsa alatt jár
    if (X > 0.3) { p.cohesion = clamp(p.cohesion - 0.045 * (X - 0.3), 0.15, 0.95); for (const f of p.factions) f.loyalty = clamp(f.loyalty - 0.03 * (X - 0.3) - 0.03 * Math.max(0, 0.45 - p.cohesion), 0.05, 0.95); }
    // 2. frakcióváltás: a gyengén kötődő képviselők elhagyják a süllyedő pártot
    const press = clamp(1.5 * (0.5 - p.cohesion) + 0.7 * fear * (X > 0.3 ? 1 : 0.3), 0, 1.5);
    if (press > 0.2 && seats > 1 && !quiet && ev > 0) {
      const safe = new Set([p.leader, n.government?.pm, w.player?.actor, ...(n.government?.ministers.map((m) => m.actor) ?? [])]), cap = Math.max(1, Math.round(seats * 0.03)), out: [Mp, Party][] = [], was = govSeats(n);
      for (const m of n.mps) {
        if (m.party !== p.id || m.vacant) continue; m.loyalty = clamp(m.loyalty - 0.012 * press, 0.05, 1);
        if (out.length >= cap || (m.actor && (safe.has(m.actor) || (n.actors[m.actor]?.fame ?? 0) > 0.55)) || m.loyalty > 0.35 + 0.4 * press || r.f() >= 0.025 * ev * press * (1.1 - m.loyalty)) continue;
        const to = defect(w, m, p, r); if (to) out.push([m, to]);
      }
      if (out.length) tellDefect(w, p, out, was, fall, r, X, fear);
    }
    // 3. szakadás: a tartósan elégedetlen áramlat saját pártot alapít
    const f0 = p.factions.find((f) => f.loyalty < 0.25 && f.share >= 0.15);
    if (f0 && p.cohesion < 0.38 && (seats >= 4 || s >= 0.06) && !mine && !quiet && n.parties.filter((x) => x.active).length <= 10 && w.day - (n.effect['split:' + p.id] ?? -9999) > 1500 && w.day - (n.effect.splitAny ?? -9999) > 500
      && !n.threads.some((x) => !x.over && (x.kind === 'newparty' || (x.kind === 'leadership' && x.data.party === p.id))) && r.bool(clamp(0.5 * (0.5 - p.cohesion), 0.02, 0.2) * ev)) {
      const h = actor(n, f0.head), who = h && h.active && h.id !== p.leader && h.id !== n.government?.pm ? h : politicians(n, p.id).filter((a) => a.id !== p.leader && a.id !== n.government?.pm).sort((a, b) => b.traits.ambition + b.fame - a.traits.ambition - a.fame)[0];
      if (who) { because(w, 'founder:' + who.id, [`a ${p.short} egysége ${num(p.cohesion, 2)} (a szakadás mércéje 0,38)`, `a kiváló áramlat (${f0.name}) súlya a pártban ${num(Math.round(f0.share * 100))}%, hűsége ${num(f0.loyalty, 2)}`, `az áramlat ügye: ${ISSUES[f0.issue]}${f0.issue !== p.focusIssue ? `; a párt fő ügye: ${ISSUES[p.focusIssue]}` : ''}`, `a ${p.short} támogatottsága ${pct(s)}${fall > 0.05 ? `, az utóbbi két és fél évben mért csúcsához képest ${num(Math.round(fall * 100))}%-kal alacsonyabb` : ''}`], 240);
        n.effect['split:' + p.id] = w.day; n.effect.splitAny = w.day; f0.loyalty = 0.45; startThread(w, 'newparty', { actors: [who.id], data: { issue: f0.issue, split: p.id, share: Math.round(f0.share * 100) / 100, child: 1 } }); }
    }
    // 4. megszűnés: képviselő nélkül, másfél éve két százalék alatt
    if (!mine && !quiet && seats === 0 && p.pollMemory.length >= 12 && Math.max(...p.pollMemory.slice(-18)) < 0.02 && (p.funds < 60 || s < 0.008) && r.bool(0.08 * ev)) { dissolve(w, p, 'képviselője nincs, a támogatottsága másfél éve két százalék alatt maradt'); continue; }
    // a két egymást követő választáson is mandátum nélkül maradt, küszöb alatti párt feladja
    if (!mine && !quiet && seats === 0 && s < (p.threshold ?? th) && out2(n, p) && r.bool(0.03 * ev)) { dissolve(w, p, 'két választáson sem jutott mandátumhoz'); continue; }
    // 5. beolvadás: a küszöb alatt maradó párt a választás előtt egy közeli, nála jóval nagyobb pártba olvad
    if (!mine && !quiet && s < Math.max(0.03, 0.7 * (p.threshold ?? th)) && s > 0.004 && left > 150 && left < 700 && p.pollMemory.length >= 8 && !HOME[n.id]?.[p.short]) {
      const q = n.parties.filter((x) => x !== p && x.active && !isResidual(x) && !isPlayerParty(w, x.id) && (n.support[x.id] ?? 0) > 2 * s && inGov(n, x.id) === inGov(n, p.id) && kindred(n, p, x)).map((x) => ({ x, v: compat(n, p, x) })).sort((a, b) => b.v - a.v)[0];
      if (q && r.bool((0.03 + 0.07 * (actor(n, p.leader)?.traits.pragmatism ?? 0.5)) * ev)) absorb(w, q.x, p);
    }
  }
  // 6. ellenzéki tömörülés: ha a kormány fő pártja jóval erősebb a legnagyobb ellenzéki pártnál, a többségi elemű rendszerben a középpártok összefognak
  const mj = majoritarian(n), g0 = n.government;
  if (mj > 0 && g0 && !quiet && ev > 0 && left > 150 && left < 720 && w.day - (n.effect.bloc ?? -9999) > 400) {
    const sup = (p: Party): number => n.support[p.id] ?? 0, opp = n.parties.filter((p) => p.active && !isResidual(p) && !inGov(n, p.id)).sort((a, b) => sup(b) - sup(a)), lead = n.support[g0.parties[0]] ?? 0, top = opp[0] ? sup(opp[0]) : 0;
    const mid = opp.filter((p) => sup(p) > 0.025 && sup(p) < 0.17 && !isPlayerParty(w, p.id) && !HOME[n.id]?.[p.short]);
    // tartós fölény (a kormány fő pártja két ciklusnál régebben vezet): a legnagyobb ellenzéki párt is a tömörülés magja lehet, és a mérce enyhül
    const long = (w.day - (n.effect.leadSince ?? g0.since)) / 365 > 7, o0 = opp[0], core = long && o0 && !mid.includes(o0) && !isPlayerParty(w, o0.id) && !HOME[n.id]?.[o0.short] ? [o0, ...mid] : mid;
    if (opp.length >= 3 && core.length >= 2 && mid.length >= 1 && top > 0 && lead > 1.5 * top) {
      let best: { a: Party; b: Party; v: number } | null = null;
      for (let i = 0; i < core.length; i++) for (let j = i + 1; j < core.length; j++) {
        const a = core[i], b = core[j], rel = (a.relations[b.id] ?? 0) + (b.relations[a.id] ?? 0), c0 = compat(n, a, b);
        // dokumentált pártok csak akkor fognak össze, ha rokonok, vagy a táboruk közel áll egymáshoz és a viszonyuk nem ellenséges
        if (a.real && b.real && !kindred(n, a, b) && !(c0 > (long ? 0.2 : 0.3) && rel > -10)) continue;
        const v = c0 + (a.focusIssue === b.focusIssue ? 0.3 : 0) + 0.004 * rel; if (!best || v > best.v) best = { a, b, v };
      }
      if (best && best.v > -0.15 && r.bool(clamp(0.04 + 0.12 * mj * (lead / top - 1.5) + (long ? 0.05 : 0), 0.03, long ? 0.3 : 0.22) * ev)) { n.effect.bloc = w.day; const gone = sup(best.a) >= sup(best.b) ? best.b : best.a;
        because(w, 'party:' + gone.id, [`ellenzéki tömörülés a többségi elemű választási rendszerben: a kormány fő pártja (${pct(lead)}) több mint másfélszer olyan erős, mint a legnagyobb ellenzéki párt (${pct(top)})`, long && `a kormány fő pártja ${Math.floor((w.day - (n.effect.leadSince ?? g0.since)) / 365)} éve van hatalmon`]);
        absorb(w, gone === best.a ? best.b : best.a, gone, true); }
    }
  }
  cabinet(w, r, ev, left);
  if (t.m === 1 && ev > 0) renew(w, r);
  // egyéni képviselő lemondása a mandátumáról: ritka, a válságban lévő pártban gyakoribb (modellfeltevés)
  if (byKinds.has(n.electoral.kind) && c.inst.lower.elected && !quiet && ev > 0) for (const m of [...n.mps]) {
    if (!m.cid || m.actor || m.vacant || m.unknown) continue; const X = n.effect['crisis:' + m.party] ?? 0;
    if (r.f() < 0.00045 * ev * (1 + 2 * X)) vacate(w, m, 'lemondott a mandátumáról');
  }
}

/** A képviselő új frakciót keres: a legközelebbi, erősödő pártot, ennek híján függetlenként folytatja. */
function defect(w: World, m: Mp, P: Party, r: Rng): Party | null {
  const n = w.nation;
  const best = n.parties.filter((q) => q.active && q !== P && !isResidual(q) && seatsOf(n, q.id) > 0 && kindred(n, P, q)).map((q) => { const s = n.support[q.id] ?? 0; return { q, v: compat(n, P, q) + 3 * (s - (q.pollMemory.at(-7) ?? s)) + 0.5 * s + r.n(0, 0.12) }; }).sort((a, b) => b.v - a.v)[0];
  const to = best && best.v > 0 ? best.q : lumpOf(w, r);
  m.party = to.id; m.loyalty = clamp(r.n(0.6, 0.1), 0.3, 0.9); const cc = m.cid ? n.cons.find((x) => x.id === m.cid) : null; if (cc?.mp) cc.mp.party = to.id;
  const a = actor(n, m.actor); if (a) { a.party = isResidual(to) ? null : to.id; a.role = isResidual(to) ? 'független képviselő' : 'képviselő'; }
  P.cohesion = clamp(P.cohesion - 0.004, 0.15, 0.95);
  return to;
}
/** A függetlenek gyűjtősora; ha az országban nincs ilyen, létrejön. */
function lumpOf(w: World, r: Rng): Party {
  const n = w.nation; let p = n.parties.find((x) => x.active && x.id !== 'NEMZ' && isResidual(x)); if (p) return p;
  p = n.parties.find((x) => x.id === 'EGYEB'); if (p) { p.active = true; return p; }
  p = makeParty({ id: 'EGYEB', name: 'Egyéb', short: 'Egyéb', color: '#8a8f98', founded: ymd(w.day).y }, false, r); p.cohesion = 0.3; p.funds = 0; p.members = 100; n.parties.push(p);
  return p;
}
function tellDefect(w: World, P: Party, out: [Mp, Party][], was: number, fall: number, r: Rng, X: number, fear: number): void {
  const n = w.nation, S = n.mps.length, k = out.length, now = govSeats(n), where = (q: Party): string => (isResidual(q) ? 'függetlenként folytatja' : `a ${q.short} frakciójához csatlakozott`);
  const lost = was * 2 > S && now * 2 <= S, sup = was * 3 >= S * 2 && now * 3 < S * 2, real = out.some(([m]) => realMp(n, m));
  const why = fall > 0.15 ? `A ${P.short} támogatottsága az utóbbi két és fél évben mért csúcsához képest ${num(Math.round(fall * 100))} százalékkal alacsonyabb${P.cohesion < 0.4 ? ', a párton belüli egység megrendült' : ''}.` : `A ${P.short} frakciójában hónapok óta nő a feszültség.`;
  const body = `${out.map(([m, q]) => `${m.name} ${where(q)}`).join('; ')}. ${why}${lost ? ' A kormány mögött ezzel nincs többség a parlamentben.' : sup ? ' A kormányoldal ezzel elvesztette a kétharmados többségét.' : ''}${real ? ' (Szimulált esemény.)' : ''}`;
  news(w, { topic: 'parliament', w: lost ? 0.86 : sup ? 0.7 : 0.36 + 0.05 * Math.min(4, k), title: k === 1 ? say(n, r, [`Kilépett a ${P.short} frakciójából ${out[0][0].name}`, realMp(n, out[0][0]) ? `${out[0][0].name} a továbbiakban nem tagja a ${P.short} frakciójának` : `${out[0][0].name} otthagyta a ${P.short} frakcióját`]) : `${NUM[k] ?? k} képviselő hagyta ott a ${P.short} frakcióját`, body, actors: out.map(([m]) => m.actor ?? '').filter(Boolean), tone: -0.3, data: { issue: 'integrity', party: P.id } });
  const dest = [...new Set(out.map(([, q]) => (isResidual(q) ? 'függetlenként folytatják' : `a ${q.short} frakciójához csatlakoztak (rokon, a mérésekben erősödő párt)`)))].join('; ');
  chron(w, 'defect', k === 1 ? `${out[0][0].name} kilépett a ${P.short} frakciójából, és ${where(out[0][1])}` : `${k} képviselő kilépett a ${P.short} frakciójából${lost ? '; a kormány elvesztette a többségét' : ''}`, { party: P.id, actors: out.map(([m]) => m.actor), n: k,
    why: [`a ${P.short} egysége ${num(P.cohesion, 2)}${P.cohesion < 0.5 ? ' (0,50 alatt a frakció fegyelme gyengül)' : ''}`, fall > 0.02 && `a párt támogatottsága az utóbbi két és fél évben mért csúcsához képest ${num(Math.round(fall * 100))}%-kal alacsonyabb (válságmutató: ${num(X, 2)})`, fear > 0.05 && `a képviselők félelme a mandátumvesztéstől (a válságmutató tagja, 0–1): ${num(fear, 2)}`, `a kilépők ${dest}`, lost && `a kormányoldalnak ezzel ${now} mandátuma maradt a ${S}-ból`] });
  if (lost && n.government) n.government.political = clamp(n.government.political - 6, 0, 100);
}

/** A megszűnő vagy beolvadó párt folyamatban lévő ügyeinek lezárása. */
function cleanup(n: Nation, id: PartyId): void {
  const dead = new Set<string>();
  for (const x of n.threads) if (!x.over && ['a', 'b', 'p', 'party', 'split'].some((k) => x.data[k] === id) && ['alliance', 'coalition', 'coalitiontalk', 'leadership', 'newparty'].includes(x.kind)) { x.over = true; dead.add(x.id); }
  n.situations = n.situations.filter((x) => !dead.has(x.thread) && x.office !== 'party:' + id);
  n.schedule = n.schedule.filter((x) => !((x.what === 'stepdown' && x.data?.party === id) || (x.what === 'noconfidence' && x.data?.by === id)));
}
/** Igaz, ha a párt a két legutóbbi parlamenti választáson úgy indult, hogy egyiken sem szerzett mandátumot. */
function out2(n: Nation, p: Party): boolean { const l = n.elections.filter((e) => e.kind === 'parliament' && e.simulated).slice(-2); return l.length === 2 && l.every((e) => e.list[p.id] !== undefined && !(e.seats[p.id] > 0)); }
function dissolve(w: World, p: Party, why: string): void {
  const n = w.nation, years = Math.max(1, ymd(w.day).y - p.founded); cleanup(n, p.id);
  because(w, 'party:' + p.id, [why, `a megszűnéskor mért támogatottsága ${pct(n.support[p.id] ?? 0)}`]);
  for (const a of politicians(n, p.id)) {
    const q = a.fame > 0.45 && !a.q ? n.parties.filter((x) => x.active && x !== p && !isResidual(x) && kindred(n, p, x)).map((x) => ({ x, v: compat(n, p, x) })).sort((u, v) => v.v - u.v)[0] : undefined;
    if (q) { a.party = q.x.id; a.role = 'szakpolitikus'; } else { a.party = null; a.role = 'volt politikus'; a.active = false; }
  }
  unseatParty(n, p.id); p.active = false; p.ended = w.day; for (const g of n.groups) { delete g.aff[p.id]; if (g.home) delete g.home[p.id]; } delete n.support[p.id];
  news(w, { topic: 'party', w: 0.42, title: `Megszűnik a ${p.short}`, body: `A párt ${num(years)} év után kimondta a feloszlását: ${why}.`, tone: -0.2, data: { party: p.id } });
}
function absorb(w: World, keep: Party, gone: Party, bloc = false): void {
  const n = w.nation, s = n.support[gone.id] ?? 0, L = actor(n, gone.leader); cleanup(n, gone.id);
  because(w, 'party:' + gone.id, [!bloc && `a párt támogatottsága ${pct(s)}, a bejutási küszöb ${pct(gone.threshold ?? n.electoral.threshold, 0)}`, `a befogadó ${keep.short} támogatottsága ${pct(n.support[keep.id] ?? 0)}; a két párt illeszkedése ${num(compat(n, gone, keep), 2)}`, `a választásig ${w.countries[n.id].nextElection - w.day} nap volt hátra`]);
  mergeInto(w, keep.id, gone.id, false); if (L) L.role = 'alelnök'; gone.ended = w.day;
  news(w, { topic: 'party', w: bloc ? 0.6 : 0.5, title: bloc ? `Egyesül a ${keep.short} és a ${gone.short}` : `Beolvad a ${gone.short}: a ${keep.short} soraiban folytatja`, body: bloc ? `A két ellenzéki párt külön-külön messze elmaradt a kormány fő pártjától; a közös párt ${keep.name} néven indul a választáson. A ${gone.short} a legutóbbi méréseken ${pct(s)}-on állt. ${L ? (L.q ? `${L.name} távozott a tisztségből.` : `${L.name} alelnök lesz.`) : ''}` : `A ${gone.short} a legutóbbi méréseken ${pct(s)}-on állt, a bejutási küszöb alatt. ${L ? (L.q ? `${L.name} távozott a tisztségből.` : `${L.name} a ${keep.short} alelnöke lesz.`) : ''}`, actors: [keep.leader, gone.leader].filter(Boolean), tone: 0.1, data: { party: keep.id } });
}

/** A kabinet élete: lemondás, kormányátalakítás, a többségben lévő kormányfő által kiírt választás. A játékos kormányában ő dönt. */
function cabinet(w: World, r: Rng, ev: number, left: number): void {
  const n = w.nation, g = n.government, c = w.countries[n.id], pm = actor(n, g?.pm); if (!g || g.caretaker || !pm || isPlayerPm(w) || n.formation || ev <= 0) return;
  const lead = party(n, g.parties[0]), s = n.support[g.parties[0]] ?? 0, d6 = (lead?.pollMemory.at(-7) ?? s) - s, y = ymd(w.day).y;
  // lemondás: a kormányfővel szembekerült miniszter távozik
  for (const m of [...g.ministers]) {
    const a = actor(n, m.actor); if (!a || a.id === w.player?.actor || a.id === pm.id || w.day - m.since < 120) continue;
    const gr = a.mem.reduce((x, q) => x + (q.who === pm.id && q.v < 0 ? q.v * q.w : 0), 0);
    if ((relate(a, pm) < -28 || gr < -0.9) && a.traits.integrity + a.traits.temper > 0.95 && r.bool(0.10 * ev)) {
      g.ministers = g.ministers.filter((x) => x !== m); a.role = 'volt miniszter'; a.active = false; appointAll(n, r, pool(n), y, w.day, [{ post: m.post as PostId, party: m.party ?? g.parties[0] }]); a.active = true;
      because(w, 'minister:' + m.post, [a.q ? 'az előző miniszter távozott a tisztségből' : 'az előző miniszter lemondott: nézeteltérése támadt a kormányfővel (kitalált szereplő)', `${Math.round((w.day - m.since) / 30.4)} hónapig vezette a tárcát`, 'az utódot a kormányfő nevezte ki']);
      const b = actor(n, g.ministers.find((x) => x.post === m.post)?.actor), other = !!m.party && m.party !== g.parties[0];
      g.coherence = clamp(g.coherence - (other ? 0.06 : 0.03), 0.05, 0.98); pm.approval = clamp(pm.approval - 1.5, 5, 95);
      // valós személyről a hír csak a távozás tényét közli (nincs megnevezett indok, nincs „lemondott”); a hírcím sorsolása mindkét ágon egy húzás
      { const t = say(n, r, [`Lemondott ${a.name} miniszter`, `Távozik a kormányból ${a.name}`]), mo = Math.round((w.day - m.since) / 30.4);
        news(w, { topic: 'politics', w: 0.55, title: a.q ? `${a.name} távozott a tisztségből` : t, body: a.q ? `${POSTS[m.post as PostId]}: ${a.name} ${mo} hónap után távozott a tisztségből.${b ? ` Az utódja ${b.name}.` : ''} (Szimulált esemény.)` : `${POSTS[m.post as PostId]}: ${a.name} ${mo} hónap után távozik; a döntését a kormányfővel kialakult nézeteltéréssel indokolta.${b ? ` Az utódja ${b.name}.` : ''}`, actors: [a.id, b?.id ?? ''].filter(Boolean), tone: -0.3 }); }
      break;
    }
  }
  // kormányátalakítás: romló mérések és több gyenge tárca
  const weak = g.ministers.filter((m) => m.output < 0.5 && m.actor !== w.player?.actor && m.actor !== pm.id && w.day - m.since > 200).sort((a, b) => a.output - b.output);
  if (w.day - Math.max(g.since, n.effect.reshuffle ?? -9999) > 365 && weak.length >= 2 && (d6 > 0.02 || n.approval < 40) && left > 200 && r.bool(clamp(0.03 + 1.5 * Math.max(0, d6) + 0.006 * Math.max(0, 40 - n.approval), 0, 0.3) * (0.6 + 0.8 * pm.traits.pragmatism) * ev)) reshuffle(w, weak.slice(0, 4), d6, r);
  // kedvező pillanat: ahol a kormányfő maga kérheti a feloszlatást (egyszerű bizalmatlansági szabály), a nagy előny új felhatalmazásra csábít
  const last = n.elections.filter((e) => e.kind === 'parliament').at(-1)?.list[g.parties[0]] ?? s;
  if (c.inst.system === 'parliamentary' && c.inst.noConfidence === 'simple' && c.inst.lower.elected && !n.campaign && left > 420 && left < 1000 && govSeats(n) * 2 > n.mps.length && s >= last + 0.06 && s >= 0.36 && pm.traits.ambition > 0.55 && r.bool(0.03 * ev)) {
    because(w, 'snap', [`a kormányt vezető ${lead?.short ?? 'párt'} támogatottsága ${pct(s)}, a legutóbbi választáson ${pct(last)} volt`, `a kormányoldalnak többsége van: ${govSeats(n)} mandátum a ${n.mps.length}-ból`, 'a kormányfő maga kérheti a feloszlatást (egyszerű bizalmatlansági szabály)']);
    snapElection(w, 'A kormányfő a kedvező mérések után új felhatalmazást kér a választóktól.'); }
}
function reshuffle(w: World, out: Minister[], d6: number, r: Rng): void {
  const n = w.nation, g = n.government!, pm = actor(n, g.pm)!, lead = party(n, g.parties[0])!, gone: Actor[] = [];
  because(w, 'cabinet', ['a kormányfő átalakította a kormányt', d6 > 0.02 ? `a kormányt vezető ${lead.short} támogatottsága fél év alatt ${num(d6 * 100, 1)} ponttal csökkent` : `a kormány megítélése ${num(Math.round(n.approval))}% (a mérce 40%)`]);
  for (const m of out) because(w, 'minister:' + m.post, [`a tárca mért teljesítménye ${num(m.output, 2)} (a mérce 0,50)`]);
  for (const m of out) { const a = actor(n, m.actor); g.ministers = g.ministers.filter((x) => x !== m); if (a) { a.role = 'volt miniszter'; a.active = false; remember(n, a, { day: w.day, kind: 'menesztés', who: pm.id, v: -0.6 }); gone.push(a); } }
  appointAll(n, r, pool(n), ymd(w.day).y, w.day, out.map((m) => ({ post: m.post as PostId, party: m.party ?? g.parties[0] }))); for (const a of gone) a.active = true;
  const fresh = out.map((m) => { const b = actor(n, g.ministers.find((x) => x.post === m.post)?.actor); return b ? `${b.name} (${POSTS[m.post as PostId]})` : ''; }).filter(Boolean);
  n.effect.reshuffle = w.day; g.political = clamp(g.political + 3, 0, 100); if (out.some((m) => m.party && m.party !== g.parties[0])) g.coherence = clamp(g.coherence - 0.03, 0.05, 0.98);
  lead.cohesion = clamp(lead.cohesion - 0.008 * out.length, 0.15, 0.95); shiftSupport(n, lead.id, 0.012);
  // valós miniszter távozásánál a hír nem közöl indokot sugalló adatot (mérés, elégedettség)
  news(w, { topic: 'politics', w: 0.64, title: say(n, r, [`Kormányátalakítás: ${out.length} tárca élén csere`, pm.q ? 'A miniszterelnök átalakította a kormányt' : `${pm.name} átalakítja a kormányát`]), body: `${gone.some((a) => a.q) ? 'Távozott a tisztségből' : 'Távozik'}: ${gone.map((a) => a.name).join(', ')}. Az új miniszterek: ${fresh.join(', ')}. ${gone.some((a) => a.q) ? '' : d6 > 0.025 ? `A ${lead.short} támogatottsága fél év alatt ${num(d6 * 100, 1)} százalékponttal csökkent.` : `A kormány munkájával a megkérdezettek ${num(Math.round(n.approval))} százaléka elégedett.`}${pm.q || gone.some((a) => a.q) ? ` ${SIM}` : ''}`, actors: [pm.id, ...gone.map((a) => a.id)], tone: -0.1 });
}

/** Januárban: ahol a párt élvonala elöregedett, egy tehetséges fiatal kerül a vezetésbe. */
function renew(w: World, r: Rng): void {
  const n = w.nation, y = ymd(w.day).y;
  for (const p of n.parties) {
    if (!p.active || isResidual(p) || isPlayerParty(w, p.id)) continue; const l = politicians(n, p.id).filter((a) => a.born > 0 && !a.ageEst); if (l.length < 5) continue;
    const top = [...l].sort((a, b) => b.fame - a.fame).slice(0, 4), avg = top.reduce((s, a) => s + (y - a.born), 0) / top.length;
    const young = l.filter((a) => y - a.born < 42 && !top.includes(a) && a.id !== w.player?.actor).sort((a, b) => b.traits.charisma + b.skills.rhetoric - a.traits.charisma - a.skills.rhetoric)[0];
    if (avg < 57 || !young || w.day - (n.effect['renew:' + p.id] ?? -9999) < 1400 || !r.bool(0.5)) continue;
    n.effect['renew:' + p.id] = w.day; young.fame = clamp(young.fame + 0.2, 0, 0.8); young.role = 'alelnök';
    // valós személyek életkora nem szerepel a szövegben: sem az új alelnöké, sem a párt ismert politikusainak átlaga
    const ages = top.some((a) => a.q) ? 'A párt élvonalában nemzedékváltás zajlik.' : `A párt legismertebb politikusainak átlagéletkora ${num(Math.round(avg))} év.`;
    news(w, { topic: 'party', w: 0.38, title: young.q ? `Új alelnök a ${p.short} vezetésében: ${young.name}` : `Fiatalítás a ${p.short} vezetésében: ${young.name} alelnök lett`, body: young.q ? 'Az alelnök személyéről a párt elnöksége döntött.' : `${ages} ${young.name} ${num(y - young.born)} éves.`, actors: [young.id], tone: 0.2 });
    chron(w, 'generation', young.q ? `${p.short}: ${young.name} alelnök lett` : `${p.short}: ${young.name} (${y - young.born} éves) alelnök lett, a vezetés fiatalít`, { party: p.id, actors: [young.id], why: [`a párt négy legismertebb politikusának átlagéletkora ${num(Math.round(avg))} év (a fiatalítás mércéje 57 év)`, young.q ? 'az alelnököt a párt elnöksége választotta' : 'a párt a 42 évesnél fiatalabb politikusai közül választott alelnököt', 'a pártban legalább négy éve nem volt fiatalítás'] });
  }
}

// ------------------------------------------------------------------ megüresedő mandátum, időközi választás
/**
 * Mikor nem tartható időközi választás. Magyarországon az általános választást megelőző év április 1-jétől a választás napjáig
 * (a megüresedett egyéni mandátumot ilyenkor a jelölő szervezet az országos listájáról tölti be); a szabály 2023-ban született.
 * Korábbi időpontra és más országra modellfeltevés: a választás előtti 270 napban nincs időközi.
 */
export function blackout(w: World): boolean {
  const c = w.countries[w.focus], d = c.nextElection;
  if (w.focus === 'HUN' && ymd(w.day).y >= 2024) return w.day >= dayOf(ymd(d).y - 1, 4, 1) && w.day <= d;
  return d - w.day < 270 && d >= w.day;
}
/** A körzet neve mondat végére: a sorszámra végződő név (»Somogy 3.«) után kiírja a »körzet« szót. */
const seatName = (name: string): string => (/\d\.$/.test(name) ? name + ' körzet' : name);
/** Megüresedik egy mandátum. Listás helyre a lista következő jelöltje lép; egyéni helyről időközi választás dönt, ha tartható. */
export function vacate(w: World, m: Mp, why: string): void {
  const n = w.nation, i = n.mps.indexOf(m); if (i < 0 || m.vacant) return;
  const q = realMp(n, m); if (q) why = 'távozott a tisztségből'; // valós személyről csak a távozás ténye
  const c = w.countries[n.id], r = rngOf(w, 'life'), P = party(n, m.party), cc = m.cid ? n.cons.find((x) => x.id === m.cid) : undefined;
  const fill = (): string => { const nm = makeName(r, pool(n), r.bool(0.35) ? 1 : 0, new Set(n.mps.map((x) => x.name))); n.mps[i] = { name: nm, party: m.party, seat: m.seat, cid: m.cid, loyalty: clamp((P?.cohesion ?? 0.6) + r.n(0.12, 0.1), 0.2, 1) }; if (cc) cc.mp = { party: m.party, name: nm }; return nm; };
  const tag = P?.short ?? 'független', indep = !P && m.party === 'FUGG'; // a pártonkívüli képviselő (src/career/national.ts: IND) helyéről is a körzet dönt
  if (!cc || (!indep && (!P?.active || isScattered(P))) || !c.inst.lower.elected || !byKinds.has(n.electoral.kind)) { fill(); return; }
  if (blackout(w)) { const nm = fill(); news(w, { topic: 'parliament', w: 0.3, title: `Listáról töltik be a megüresedett mandátumot: ${seatName(cc.name)}`, body: `${m.name} (${tag}) ${why}. Az általános választás közelsége miatt időközi választás nem tartható; a helyet ${nm} veszi át.${q ? ` ${SIM}` : ''}`, tone: 0 }); return; }
  let due = w.day + 95; while (weekday(due)) due++;
  n.mps[i] = { name: 'betöltetlen hely', party: '', seat: m.seat, cid: m.cid, loyalty: 0, unknown: true, vacant: true }; cc.mp = null;
  (n.vacant ??= []).push({ cid: cc.id, party: m.party, name: m.name, day: w.day, due, why });
  news(w, { topic: 'parliament', w: 0.44, title: `Időközi választás lesz: ${seatName(cc.name)}`, body: `${m.name} (${tag}) ${why}. A megüresedett egyéni mandátumról ${fmtDate(due)} szavaznak a körzet választói.${q ? ` ${SIM}` : ''}`, tone: -0.1, region: cc.region });
}
/** Naponta: az esedékes időközi választások megtartása. Az általános választás a kitűzött időközit tárgytalanná teszi. */
export function stepVacancies(w: World): void {
  const n = w.nation; if (!n.vacant?.length) return;
  const last = n.elections.filter((e) => e.kind === 'parliament').at(-1)?.day ?? -1e9;
  for (const v of [...n.vacant]) { if (v.day < last) { n.vacant = n.vacant.filter((x) => x !== v); continue; } if (v.due <= w.day) { n.vacant = n.vacant.filter((x) => x !== v); byElection(w, v); } }
}
/**
 * Időközi választás egy körzetben. A pártok ereje a társadalmi modell körzeti állapotából jön; az időközin a részvétel alacsonyabb,
 * és a kormánnyal elégedetlenek aktívabbak (modellfeltevés). A győztes azonnal elfoglalja a helyét.
 */
export function byElection(w: World, v: Vacancy): void {
  const n = w.nation, r = rngOf(w, 'life'), ci = n.cons.findIndex((x) => x.id === v.cid), i = n.mps.findIndex((m) => m.vacant && m.cid === v.cid); if (ci < 0 || i < 0) return;
  const cc = n.cons[ci], ps = activeParties(n), gov = new Set(n.government?.parties ?? []), mood = clamp((50 - n.satisfaction) / 50, -0.6, 0.8), S = n.mps.length, was = govSeats(n) + (gov.has(v.party) ? 1 : 0);
  const boost = { [cc.region]: Object.fromEntries(ps.map((p) => [p, (gov.has(p) ? -0.22 * mood : 0.08 * mood) + r.n(0, 0.06)])) };
  const T = tally(n, ps, 'smc', boost), turnout = clamp(T.turnout[ci] * r.range(0.5, 0.72), 0.12, 0.8), valid = Math.round(turnout * cc.electors * 0.99), sv: Record<PartyId, number> = {};
  ps.forEach((p, k) => { const q = party(n, p); if (q && !isScattered(q)) sv[p] = Math.round(valid * T.cons[ci][k] * dexp(r.n(0, 0.06))); });
  const res = countPlurality(v.cid, cc.region, sv); let win = res.winner; if (!win) return;
  if (n.electoral.kind === 'tworound' || n.electoral.kind === 'irv') { const q = runoff(n, res.votes, res.valid, n.electoral.kind === 'irv' ? 0.97 : 0.72); win = q.b && q.margin + r.n(0, 0.008) < 0 ? q.b : q.a; }
  const W = party(n, win)!, nm = makeName(r, pool(n), r.bool(0.35) ? 1 : 0, new Set(n.mps.map((x) => x.name))), tot = Object.values(sv).reduce((a, b) => a + b, 0) || 1;
  const shares = Object.fromEntries(Object.entries(sv).filter((x) => x[1] / tot > 0.005).map(([p, x]) => [p, Math.round((x / tot) * 1e4) / 1e4])), top = Object.entries(shares).sort((a, b) => b[1] - a[1]).slice(0, 3);
  n.mps[i] = { name: nm, party: win, seat: n.mps[i].seat, cid: v.cid, loyalty: clamp(W.cohesion + r.n(0.12, 0.1), 0.2, 1) }; cc.mp = { party: win, name: nm };
  (n.byel ??= []).push({ day: w.day, cid: v.cid, prev: v.party, winner: win, name: nm, turnout: Math.round(turnout * 1e4) / 1e4, shares }); if (n.byel.length > 80) n.byel.shift();
  const flip = win !== v.party, now = govSeats(n), lost = was * 2 > S && now * 2 <= S, sup = was * 3 >= S * 2 && now * 3 < S * 2, P = party(n, v.party);
  if (flip) shiftSupport(n, win, 0.02); // országos lendületet az elhódított körzet ad; a megtartott körzet nem hír (különben a legtöbb körzetet birtokló párt a puszta méretéből erősödne)
  if (flip && gov.has(v.party) && n.government) { n.government.political = clamp(n.government.political - 4, 0, 100); if (P) P.cohesion = clamp(P.cohesion - 0.015, 0.15, 0.95); }
  news(w, { topic: 'election', w: lost ? 0.9 : sup ? 0.82 : flip ? 0.62 : 0.5, title: flip ? `Időközi választás: a ${W.short} elhódította a körzetet (${cc.name})` : `Időközi választás: a ${W.short} megtartotta a körzetet (${cc.name})`, body: `${top.map(([p, x]) => `${party(n, p)?.short ?? p} ${pct(x)}`).join(', ')}. A részvétel ${pct(turnout)} volt. Az új képviselő ${nm}.${lost ? ' A kormány mögött ezzel nincs többség a parlamentben.' : sup ? ' A kormányoldal ezzel elvesztette a kétharmados többségét.' : ''}`, tone: flip && gov.has(v.party) ? -0.3 : 0.1, region: cc.region, data: { cid: v.cid } });
  chron(w, 'byelection', `Időközi választás, ${cc.name}: ${W.short} ${flip ? `elhódította a körzetet (korábban: ${P?.short ?? (v.party === 'FUGG' ? 'független' : v.party)})` : 'megtartotta a körzetet'}${lost ? '; a kormány elvesztette a többségét' : sup ? '; a kormányoldal elvesztette a kétharmadát' : ''}`, { party: win, n: Math.round((shares[win] ?? 0) * 1000),
    why: [`a körzet egyéni mandátuma megüresedett (${fmtDate(v.day)}); a helyről a körzet választói döntöttek`, `az eredmény: ${top.map(([p, x]) => `${party(n, p)?.short ?? p} ${pct(x)}`).join(', ')}; a részvétel ${pct(turnout)}`, `az ország elégedettsége ${num(Math.round(n.satisfaction))}/100, ami az időközi választáson a kormánypártok jelöltjeinek esélyét ${mood > 0 ? 'rontotta' : mood < 0 ? 'javította' : 'nem módosította'}`, `a modellben az időközi választás részvétele az általános választásénak 50–72%-a, a jelöltek eredményében véletlen tag is van`] });
}
