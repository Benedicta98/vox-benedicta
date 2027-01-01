/** Pártok és szereplők havi élete: pénz, szervezet, témaválasztás, viszonyok, ambíciók, generációváltás. */
import { isResidual } from '../world/residual.ts';
import type { Actor, Party, World } from '../world/types.ts';
import { SIM, actor, because, inGov, isPlayerParty, news, party, politicians, remember, rngOf, seatsOf, shiftSupport } from '../game/context.ts';
import { clamp, clamp01, dexp } from '../core/dmath.ts';
import { bestIssue, pledgesFor } from './campaign.ts';
import { ISSUES, POLICY } from '../gov/policies.ts';
import { num, pct } from '../i18n/hungarian.ts';
import { createActor, relate, shiftRel } from '../actors/create.ts';
import { poolOf } from '../actors/names.ts';
import { ROW } from '../world/data.ts';
import { ymd } from '../core/calendar.ts';
import { say } from '../events/text.ts';
import { startThread } from '../events/threads.ts';
import { exitChance, officeExit } from '../polity/elite.ts';
import { headTakesOffice } from '../institutions/country.ts';

export function stepParties(w: World): void {
  const n = w.nation, r = rngOf(w, 'parties');
  for (const p of n.parties) {
    if (!p.active) continue; const s = n.support[p.id] ?? 0, seats = seatsOf(n, p.id), L = actor(n, p.leader), prev = p.pollMemory.at(-1) ?? s;
    p.pollMemory.push(Math.round(s * 1000) / 1000); if (p.pollMemory.length > 30) p.pollMemory.shift();
    // állami támogatás + tagdíj + adomány − működés
    p.funds = Math.max(0, Math.round(p.funds + 0.35 * seats + 26 * s + p.members * 0.0011 + 9 * s * (0.4 + (L?.fame ?? 0.3)) - 4 - 16 * p.org * (0.3 + s)));
    p.org = clamp(p.org + 0.02 * (clamp(0.16 + 1.15 * s + (p.funds > 150 ? 0.10 : -0.05), 0.08, 0.92) - p.org), 0.05, 0.97);
    p.members = Math.max(100, Math.round(p.members * (1 + 0.25 * (s - prev) + r.n(0, 0.004)))); p.stanceGov = inGov(n, p.id) ? 1 : -1;
    p.cohesion = clamp(p.cohesion + 0.05 * (0.63 + 0.12 * ((L?.approval ?? 45) - 45) / 20 + 0.9 * clamp(s - prev, -0.05, 0.05) - 0.10 * Math.max(0, seats / Math.max(1, n.mps.length) - 0.55) - p.cohesion) + r.n(0, 0.008), 0.15, 0.95);
    p.credibility = clamp(p.credibility + 0.018 * (0.5 - p.credibility), 0.08, 0.95);
    for (const q of n.parties) if (q !== p && q.active) p.relations[q.id] = clamp((p.relations[q.id] ?? 0) * 0.975 + (inGov(n, p.id) === inGov(n, q.id) ? (inGov(n, p.id) ? 1.2 : 0.35) : -0.7) + r.n(0, 0.9), -100, 100);
    // a gyűjtősor nem párt: nincs elnöke, áramlata, vállalása (régi mentésben ami volt, itt marad el), ezért témát és vezetőt sem választ
    if (isResidual(p)) { if (!isPlayerParty(w, p.id) && (p.leader || p.factions.length || p.pledges.length)) { p.leader = ''; p.factions = []; p.pledges = []; } continue; }
    // témaválasztás tanulással: ha a téma nem hoz szavazót, vált
    if (!isPlayerParty(w, p.id) && ymd(w.day).m % 3 === (p.id.charCodeAt(0) % 3)) {
      const back = p.pollMemory.at(-4) ?? s, l = (p.learn['issue:' + p.focusIssue] ??= { n: 0, v: 0 }); l.n = Math.min(20, l.n + 1); l.v += (clamp((s - back) * 25, -1, 1) - l.v) / Math.min(6, l.n + 1);
      const i = bestIssue(w, p, r); if (i !== p.focusIssue) p.focusIssue = i; if (r.bool(0.3)) pledgesFor(w, p, r, 3);
    }
    // más által már teljesített vállalás lezárul; a lejártakat számon kérik
    for (const x of p.pledges) if (x.state === 'open' && x.from !== undefined && (x.target - x.from) * (n.policy[x.policy] - x.target) >= 0) { x.state = 'kept'; if (inGov(n, p.id)) { p.credibility = clamp(p.credibility + 0.015, 0.1, 0.95); const t = actor(n, x.to); if (t) remember(n, t, { day: w.day, kind: 'betartott ígéret', who: p.leader, v: 0.9 }); } }
    for (const x of p.pledges) if (x.state === 'open' && x.due < w.day) { const d = POLICY.get(x.policy)!; if (inGov(n, p.id)) { x.state = 'broken'; p.credibility = clamp(p.credibility - 0.03, 0.08, 0.95); shiftSupport(n, p.id, -0.018); if (r.bool(0.6)) news(w, { topic: 'politics', w: 0.42, title: say(n, r, [`Elmaradt ígéret: ${d.name.toLowerCase()}`, `Nem teljesült a ${p.short} vállalása: ${d.name.toLowerCase()}`]), body: `${p.short} korábban vállalta: ${x.target > n.policy[x.policy] ? d.up : d.down}. A határidő eredmény nélkül telt el.`, actors: [p.leader], tone: -0.4, data: { issue: d.issue } }); const t = actor(n, x.to); if (t) remember(n, t, { day: w.day, kind: 'megszegett ígéret', who: p.leader, v: -0.95 }); } else x.due = w.day + 900; }
    // belső áramlatok: a mellőzött csoport feszültsége
    for (const f of p.factions) { f.loyalty = clamp(f.loyalty + (f.issue === p.focusIssue ? 0.015 : -0.006) + r.n(0, 0.012), 0.1, 0.95); if (!actor(n, f.head)?.active) { const c = politicians(n, p.id); if (c.length) f.head = r.pick(c).id; } }
    const f0 = p.factions.find((f) => f.loyalty < 0.22 && f.share > 0.12); if (f0 && !n.threads.some((t) => !t.over && t.kind === 'leadership') && w.day - (n.effect['lead:' + p.id] ?? -9999) > 1300 && w.day - (n.effect['last:leadership'] ?? -9999) > 200 && r.bool(0.08)) { const h = actor(n, f0.head); if (h && h.id !== p.leader) { because(w, 'leader:' + p.id, [`a párt egyik áramlata (${f0.name}) kihívót állított az elnökkel szemben: az áramlat súlya a pártban ${num(Math.round(f0.share * 100))}%, hűsége ${num(f0.loyalty, 2)} (a mérce 0,22)`, `az áramlat ügye (${ISSUES[f0.issue]}) nem a párt fő ügye (${ISSUES[p.focusIssue]})`, `a párt támogatottsága ${pct(s)}`], 45); startThread(w, 'leadership', { actors: [h.id, p.leader], data: { party: p.id, issue: f0.issue } }); f0.loyalty = 0.4; } }
    if (!L?.active || L.party !== p.id) { const c = politicians(n, p.id).sort((a, b) => b.fame - a.fame); if (c.length && !n.threads.some((t) => !t.over && t.kind === 'leadership' && t.data.party === p.id)) startThread(w, 'leadership', { actors: ['', p.leader], data: { party: p.id, child: 1, forced: 1 } }); else if (!c.length) { const a = createActor(n, r, poolOf(n.id, ROW.get(n.id)?.sub), 'politician', 'pártelnök', p.id, ymd(w.day).y, { fame: 0.35 }); p.leader = a.id; because(w, 'leader:' + p.id, ['a pártnak nem maradt aktív politikusa, aki az elnöki tisztséget betölthette volna', 'a párt kívülről kért fel új elnököt (kitalált szereplő)']); } }
  }
}

/** Szereplők havi lépése: ismertség és népszerűség, viszonyok elhalványulása, visszavonulás, új tehetségek. */
export function stepActors(w: World): void {
  const n = w.nation, r = rngOf(w, 'actors'), y = ymd(w.day).y;
  for (const a of Object.values(n.actors)) {
    if (!a.active) continue; const lead = n.parties.find((p) => p.active && p.leader === a.id);
    const base = lead ? 34 + 34 * clamp01((n.support[lead.id] ?? 0) * 1.3) + 14 * (a.traits.charisma - 0.5) + (inGov(n, lead.id) ? 0.22 * (n.satisfaction - 50) : 0) : 44 + 16 * (a.traits.charisma - 0.5);
    a.approval = clamp(a.approval + 0.10 * (base - a.approval) + r.n(0, 1.1), 5, 92);
    a.fame = clamp01(a.fame + (lead ? 0.02 * (0.85 - a.fame) : -0.004 * a.fame) + r.n(0, 0.004)); a.energy = clamp01(a.energy + 0.1);
    for (const m of a.mem) m.w *= 0.985; // az emlék halványul, de a súlyosak megmaradnak
    if (a.mem.length > 24) a.mem = a.mem.filter((m) => Math.abs(m.v * m.w) > 0.08);
    for (const k in a.rel) { const o = n.actors[k]; if (!o || !o.active) { delete a.rel[k]; continue; } a.rel[k] *= 0.992; }
    const age = y - a.born, me = w.player?.actor === a.id; const top = !!lead || n.government?.pm === a.id || n.president.actor === a.id, pm = !!a.q && n.government?.pm === a.id, quit = pm ? pmExit(w) : dexp((age - 80) * 0.22) * 0.05 * (top ? 0.5 : 1), dead = a.q ? 0 : dexp((age - 92) * 0.09) * 0.03;
    if (!me && r.f() < quit + dead) retire(w, a, r.f() < dead / (quit + dead));
    else if (!a.party && a.kind === 'politician' && a.role === 'volt miniszter' && r.bool(0.03)) a.active = false;
  }
  // utánpótlás
  for (const p of n.parties) if (p.active && !isResidual(p)) { const k = politicians(n, p.id).length, want = Math.round(4 + 12 * clamp01((n.support[p.id] ?? 0) * 2)); if (k < want && r.bool(0.5)) { const a = createActor(n, r, poolOf(n.id, ROW.get(n.id)?.sub), 'politician', 'szakpolitikus', p.id, y, { born: y - r.int(28, 48) }); if (r.bool(0.08)) { a.fame = 0.45; a.traits.charisma = Math.max(a.traits.charisma, 0.75); news(w, { topic: 'party', w: 0.36, title: say(n, r, [`Feltörekvő arc a ${p.short} soraiban: ${a.name}`, `${a.name}: egy új nemzedék hangja`]), body: `${y - a.born} éves, szakterülete ${a.issue === p.focusIssue ? 'a párt fő témája' : 'eltér a párt fő témájától'}.`, actors: [a.id], tone: 0.2 }); } } }
  for (const [role, kind] of ROLES) if (!Object.values(n.actors).some((a) => a.active && a.role === role)) createActor(n, r, poolOf(n.id, ROW.get(n.id)?.sub), kind, role, null, y);
  const l = Object.values(n.actors).filter((a) => a.active); for (let i = 0; i < 6; i++) { const a = r.pick(l), b = r.pick(l); if (a !== b) shiftRel(a, b, r.n(0, 5) + 0.03 * (relate(b, a) - relate(a, b))); }
  // régen kilépett szereplők törlése, ha senki sem hivatkozik rájuk
  const keep = new Set([n.president.actor, n.government?.pm, w.player?.actor, ...n.parties.map((p) => p.leader), ...(n.government?.ministers.map((m) => m.actor) ?? [])]);
  if (Object.keys(n.actors).length > 260) for (const a of Object.values(n.actors)) if (!a.active && a.fame < 0.5 && !keep.has(a.id)) delete n.actors[a.id];
}
/**
 * A dokumentált kormányfői tisztség havi kérdése a játszott országban: ugyanaz a tisztségi szabály, mint a többi országban (polity/elite.ts: officeExit), ugyanazzal az évi rátával. Ahol a kormányfő valós személy, ez a szabály
 * lép az életkorhoz kötött visszavonulás helyére: a távozás esélye a kormányformából következik, a személyről semmit nem mond. Ügyvezető kormánynál és kormányalakítás közben nincs kérdés: ott a tisztség sorsa már folyamatban van.
 */
function pmExit(w: World): number { const n = w.nation; return !n.government || n.government.caretaker || n.formation ? 0 : exitChance(officeExit(w.countries[n.id], { same: n.president.actor === n.government.pm }), 1); }
/**
 * A kormányfői tisztséget átvevő politikus: mindig kitalált szereplő – a kormányt vezető párt legismertebb aktív kitalált politikusa; ha a pártnak nincs ilyen (a mai Magyarországon kezdetben minden pártpolitikus valós személy), új szereplő.
 * A játékos karaktere csak akkor jön szóba, ha ő a párt elnöke: különben kérdés nélkül kerülne a kormány élére.
 */
function standIn(w: World, P: Party, gone: Actor): Actor {
  const n = w.nation, c = politicians(n, P.id).filter((x) => x.id !== gone.id && !x.q && (x.id !== w.player?.actor || P.leader === x.id)).sort((x, z) => z.fame - x.fame)[0]; if (c) return c;
  const r = rngOf(w, 'standin'), y = ymd(w.day).y; return createActor(n, r, poolOf(n.id, ROW.get(n.id)?.sub), 'politician', 'képviselő', P.id, y, { fame: 0.45, born: y - r.int(42, 60) });
}
const ROLES: [string, Actor['kind']][] = [['jegybankelnök', 'institution'], ['legfőbb ügyész', 'institution'], ['az alkotmánybíróság elnöke', 'institution'], ['számvevőszéki elnök', 'institution'], ['szakszervezeti vezető', 'institution'], ['egyetemi rektor', 'institution'], ['civil szervezet vezetője', 'institution'], ['EU-főtárgyaló', 'diplomat'], ['nagykövet', 'diplomat'], ['műsorvezető', 'journalist'], ['oknyomozó újságíró', 'journalist'], ['főszerkesztő', 'journalist'], ['politikai elemző', 'journalist'], ['kabinetfőnök', 'adviser'], ['kommunikációs tanácsadó', 'adviser'], ['gazdasági tanácsadó', 'adviser'], ['jogi tanácsadó', 'adviser'], ['kamarai elnök', 'institution']];
/**
 * A közéletből távozó szereplő tisztségeinek utódlása: miniszteri poszt, kormányfői tisztség (a kormányt vezető párt legismertebb aktív, kitalált politikusa veszi át: standIn; és ha a távozó
 * a párt elnöke is volt, a pártot is), államfői tisztség (öröklésnél azonnal, másutt a megüresedés szabálya szerint). `out` a távozás oka a krónikához.
 * A visszavonulás és a halál mellett a botrányszál lemondása is ezt használja: enélkül a botrányban lemondó kormányfő vagy elnök „volt politikusként” a tisztségében maradt.
 */
export function vacateOffices(w: World, a: Actor, out: string): void {
  const n = w.nation;
  const g = n.government; if (g) { g.ministers = g.ministers.filter((m) => m.actor !== a.id); if (g.pm === a.id) { const P = party(n, g.parties[0])!; { const c = standIn(w, P, a), y = [`az előző kormányfő ${out}`, a.q ? 'a kormányfői tisztséget a kormányoldal politikusa vette át (kitalált szereplő; a modell utódlási szabálya)' : `a kormányfői tisztséget a kormányt vezető ${P.short} legismertebb aktív politikusa vette át (a modell utódlási szabálya)`]; because(w, 'pm', y, 2); if (P.leader === a.id) because(w, 'leader:' + P.id, [`az előző elnök ${out}`, 'a párt élére az új kormányfő került'], 2);
      g.pm = c.id; c.role = w.countries[n.id].inst.pmTitle; c.since = w.day; { const C = w.countries[n.id]; C.leader = c.name; delete C.leaderQ; delete C.leaderActing; delete C.leaderDoubt; } if (P.leader === a.id) P.leader = c.id; news(w, { topic: 'politics', w: 0.85, title: `${c.name} veszi át a kormány vezetését`, body: a.q ? `${a.name} távozott a tisztségből. Az új kormányfő ${c.name} (kitalált szereplő), a kormányoldal politikusa. ${SIM}` : `${a.name} távozása után a ${P.short} ${c.name} mellett döntött.`, actors: [c.id] }); } } }
  // az államfő távozása: öröklésnél az utód azonnal trónra lép, másutt 45 napon belül új államfőt választanak
  if (n.president.actor === a.id) { if (w.countries[n.id].inst.head.by === 'hereditary') { n.president.until = w.day; headTakesOffice(w); } else n.president.until = Math.min(n.president.until, w.day + 45); }
}
/** A szereplő kilép a közéletből (visszavonulás vagy, csak kitalált szereplőnél, halál): hír, a távozás oka a krónikához, és a tisztségei utódlása. */
export function retire(w: World, a: Actor, dead: boolean): void {
  const n = w.nation, r = rngOf(w, 'actors'), age = ymd(w.day).y - a.born; a.active = false;
  // a távozás ténye okként a betöltött tisztségek utódlásához; valós személyről indok nélkül, semlegesen
  const out = a.q ? 'távozott a tisztségből' : dead ? 'elhunyt (kitalált szereplő)' : 'visszavonult a közélettől (kitalált szereplő; a modellben a visszavonulás esélye az életkorral nő)'; because(w, 'out:' + a.id, [out], 240);
  if (a.fame > 0.45) news(w, { topic: 'politics', w: 0.35 + 0.35 * a.fame, title: dead ? `Elhunyt ${a.name}` : a.q ? (say(n, r, ['', '']), `${a.name} távozott a tisztségből`) : say(n, r, [`Visszavonul ${a.name}`, `${a.name} lezárja közéleti pályáját`]), body: a.q ? `Utolsó tisztsége: ${a.role}. (Szimulált esemény.)` : `${a.ageEst ? 'Bejelentette a döntést.' : `${age} éves volt${dead ? '.' : ', amikor bejelentette a döntést.'}`} Utolsó tisztsége: ${a.role}.`, /* valós személyről csak a távozás ténye: életkor és bejelentés nélkül (a címsorsolás húzása megmarad) */ actors: [a.id], tone: dead ? -0.4 : 0 });
  a.role = 'volt ' + a.role.replace(/^volt /, ''); vacateOffices(w, a, out);
}
