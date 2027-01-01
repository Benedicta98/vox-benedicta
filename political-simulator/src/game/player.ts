/** A játékos pályája: saját szereplő, pártalapítás, heti cselekvések, ígéretek, tárgyalás. */
import { residualId } from '../world/residual.ts';
import type { Actor, IssueId, World } from '../world/types.ts';
import { SIM, actor, because, inGov, isPlayerPm, mediaPush, namesReal, news, party, politicians, remember, rngOf, seatsOf, shiftSupport, simmed } from './context.ts';
import { clamp, clamp01, dexp } from '../core/dmath.ts';
import { createActor, relate, shiftRel } from '../actors/create.ts';
import { makeParty, staffParty } from '../world/nation.ts';
import { poolOf } from '../actors/names.ts';
import { ROW } from '../world/data.ts';
import { ymd } from '../core/calendar.ts';
import { ISSUES, POLICY } from '../gov/policies.ts';
import { snap } from '../gov/parliament.ts';
import { stepSociety } from '../society/model.ts';
import { electorate } from '../gov/parliament.ts';
import { at, region, say } from '../events/text.ts';
import { cap, TheW, theW } from '../i18n/hungarian.ts';

export interface CharacterSpec { name: string; sex: 0 | 1; age: number; focus: 'orator' | 'organiser' | 'expert' | 'diplomat'; issue: IssueId; look?: number; traits?: Partial<Actor['traits']> }
export interface PartySpec { id?: string; name?: string; short?: string; color?: string; issue?: IssueId; pledges?: { policy: string; target: number }[]; urban?: number }

const FOCUS: Record<CharacterSpec['focus'], Partial<Actor['skills']>> = { orator: { rhetoric: 0.78, media: 0.7 }, organiser: { organisation: 0.8, policy: 0.55 }, expert: { economy: 0.72, policy: 0.75, law: 0.6 }, diplomat: { diplomacy: 0.8, rhetoric: 0.6 } };
/** Új párt alapítása a megadott szereplő vezetésével; a párt azonosítóját adja vissza. local: a kiinduló bázis helye (körzet sorszáma) és ereje, helyi pályáról érkező alapítónál. */
export function foundParty(w: World, a: Actor, ps: PartySpec, r = rngOf(w, 'player'), local?: { cons: number; boost: number }): string {
  const n = w.nation, y = ymd(w.day).y, pool = poolOf(n.id, ROW.get(n.id)?.sub), pid = 'P' + n.seq++;
  const nm = (ps.name ?? 'Új Párt').trim().slice(0, 50) || 'Új Párt', P = makeParty({ id: pid, name: nm, short: (ps.short || nm).slice(0, 16), color: ps.color ?? '#d8a13a', founded: y }, false, r); P.org = 0.2; P.funds = 260; P.members = 900; P.credibility = 0.55; P.focusIssue = ps.issue ?? a.issue; n.parties.push(P); a.party = pid; a.role = 'pártelnök'; staffParty(n, P, r, pool, y, 6); const d = actor(n, P.leader); if (d) d.role = 'alelnök'; P.leader = a.id; if (P.factions[0]) P.factions[0].head = a.id;
  const u = clamp(ps.urban ?? 0, -1, 1); for (const c of n.cons) c.base[pid] = Math.max(...n.parties.filter((p) => p.active && p.id !== pid).map((p) => c.base[p.id] ?? -9)) - 2.75 + 0.8 * u * (c.groups[3] - c.groups[4]) * 2 + r.n(0, 0.14); for (const g of n.groups) g.aff[pid] = (g.salience[P.focusIssue] - 0.08) * 3.2;
  if (local && n.cons[local.cons]) { const home = n.cons[local.cons]; for (const c of n.cons) c.base[pid] += c === home ? local.boost : c.region === home.region ? local.boost * 0.4 : 0; }
  because(w, 'party:' + pid, ['a játékos döntése: új pártot alapított', `a párt fő ügye: ${ISSUES[P.focusIssue]}`], 2);
  news(w, { topic: 'party', w: 0.62, title: `Új párt alakult: ${nm}`, body: `Az elnök ${a.name}, a fő téma: ${ISSUES[P.focusIssue]}.`, actors: [a.id], tone: 0.2 });
  return pid;
}
/** Szereplő létrehozása és elhelyezése meglévő vagy újonnan alapított pártban. */
export function createPlayer(w: World, ch: CharacterSpec, ps: PartySpec): void {
  const n = w.nation, r = rngOf(w, 'player'), y = ymd(w.day).y, pool = poolOf(n.id, ROW.get(n.id)?.sub);
  const a = createActor(n, r, pool, 'politician', 'pártelnök', null, y, { born: y - ch.age, fame: 0.4, approval: 50 }); a.name = ch.name.trim().slice(0, 40) || a.name; a.sex = ch.sex; a.issue = ch.issue; a.look = ch.look ?? a.look;
  Object.assign(a.skills, FOCUS[ch.focus]); a.traits.ambition = Math.max(0.6, a.traits.ambition); Object.assign(a.traits, ch.traits ?? {}); a.exposure = 0.15; a.goals = [{ kind: 'leadership', w: 1 }];
  let pid = ps.id;
  if (pid && party(n, pid) && !residualId(n.parties, pid)) { // meglévő párt élére lép: a korábbi kitalált elnök alelnök lesz; a valós elnök távozik a tisztségből (róla a program mást nem állít)
    const P = party(n, pid)!, old = actor(n, P.leader); if (old) { old.role = old.q ? 'volt pártelnök' : 'alelnök'; old.fame = clamp01(old.fame - 0.1); } a.party = pid; a.fame = Math.max(0.62, (old?.fame ?? 0.6)); P.leader = a.id; because(w, 'leader:' + pid, [old?.q ? 'a játékos döntése: a játékos szereplője lépett a párt élére; a korábbi elnök távozott a tisztségből' : 'a játékos döntése: a játékos szereplője lépett a párt élére; a korábbi (kitalált) elnök alelnök lett'], 2);
    if (n.government?.pm === old?.id && n.government) { n.government.pm = a.id; a.role = w.countries[n.id].inst.pmTitle; w.countries[n.id].leader = a.name; delete w.countries[n.id].leaderQ; delete w.countries[n.id].leaderActing; delete w.countries[n.id].leaderDoubt; }
    const m = n.mps.find((x) => x.actor === old?.id) ?? n.mps.find((x) => x.party === pid && !x.actor); if (m) { m.actor = a.id; m.name = a.name; delete m.q; delete m.approx; delete m.unknown; const cc = m.cid ? n.cons.find((x) => x.id === m.cid) : undefined; if (cc) cc.mp = { party: m.party, name: a.name, actor: a.id }; }
  } else { pid = foundParty(w, a, ps, r); w.player = null; }
  const P = party(n, pid)!; for (const x of ps.pledges ?? []) if (POLICY.has(x.policy)) P.pledges.push({ policy: x.policy, target: snap(POLICY.get(x.policy)!, x.target), from: n.policy[x.policy], day: w.day, due: w.day + 1500, state: 'open' });
  w.player = { actor: a.id, party: pid, capital: 40, influence: 20, actions: 5, delegate: { formation: false, programme: false, campaign: false, debate: false, lines: true }, log: [{ day: w.day, text: `${a.name} politikai pályája elkezdődik (${P.short}).` }], inbox: 0, founded: ps.id !== pid };
  if (!ps.id) stepSociety(w, rngOf(w, 'setup'), 0.001);
}

export function stepPlayer(w: World, wd: number): void {
  const p = w.player, n = w.nation; if (!p) return; const a = actor(n, p.actor)!;
  if (wd === 1) { p.actions = Math.min(9, p.actions + 5); p.influence = clamp(p.influence + 0.6 + 2.2 * a.fame + (isPlayerPm(w) ? 1.5 : inGov(n, p.party) ? 0.6 : 0), 0, 100); }
  p.capital = isPlayerPm(w) ? (n.government?.political ?? 0) : p.influence;
  if (p.log.length > 400) p.log.splice(0, 100);
}

export interface ActionDef { id: string; name: string; hint: string; cost: number; needs: ('issue' | 'region' | 'actor' | 'party' | 'policy')[] }
export const ACTIONS: ActionDef[] = [
  { id: 'speech', name: 'Nagygyűlés', hint: 'Egy téma felkarolása egy térségben. Ugyanaz a téma egyre kevesebbet ér.', cost: 2, needs: ['issue', 'region'] },
  { id: 'interview', name: 'Interjú', hint: 'Országos figyelem; a műsorvezetővel való viszony is számít.', cost: 1, needs: ['issue'] },
  { id: 'visit', name: 'Terepbejárás', hint: 'Lassabb, de tartósabb helyi kötődés.', cost: 1, needs: ['region'] },
  { id: 'meet', name: 'Négyszemközti találkozó', hint: 'Bizalom építése egy szereplővel.', cost: 1, needs: ['actor'] },
  { id: 'promise', name: 'Ígéret egy szereplőnek', hint: 'Nyilvántartott vállalás: betartása hűséget, megszegése tartós sérelmet hoz.', cost: 1, needs: ['actor', 'policy'] },
  { id: 'fundraise', name: 'Adománygyűjtés', hint: 'Pénz a pártnak; a nagy adományozók sebezhetőbbé tesznek.', cost: 2, needs: [] },
  { id: 'organise', name: 'Alapszervezetek építése', hint: 'Szervezettség és tagság a térségben.', cost: 2, needs: ['region'] },
  { id: 'unity', name: 'Frakciógyűlés', hint: 'Belső egység és áramlatok megnyugtatása.', cost: 1, needs: [] },
  { id: 'attack', name: 'Kemény bírálat', hint: 'Gyengíti a célpontot, de rontja a viszonyt és a saját hitelességet.', cost: 1, needs: ['party'] },
  { id: 'study', name: 'Felkészülés szakértőkkel', hint: 'Fejleszti a szakpolitikai és vitakészségeket.', cost: 1, needs: [] },
];
export interface Outcome { ok: boolean; text: string }
export function act(w: World, id: string, a: { issue?: IssueId; region?: string; actor?: string; party?: string; policy?: string; dir?: number }): Outcome {
  const p = w.player, n = w.nation, d = ACTIONS.find((x) => x.id === id); if (!p || !d) return { ok: false, text: 'Nincs ilyen cselekvés.' }; const me = actor(n, p.actor)!, P = party(n, p.party); if (!P) return { ok: false, text: 'Ehhez párt kell.' };
  if (p.actions < d.cost) return { ok: false, text: 'Ezen a héten már nincs rá időd. Hétfőn új hét kezdődik.' }; p.actions -= d.cost;
  const r = rngOf(w, 'player'), use = (k: string): number => { const kk = 'use:' + k, x = n.effect[kk] ?? 0, last = n.effect[kk + ':d'] ?? w.day; const v = x * dexp(-(w.day - last) / 60); n.effect[kk] = v + 1; n.effect[kk + ':d'] = w.day; return 1 / (1 + 0.45 * v); };
  const localPush = (rg: string, v: number) => { for (const c of n.cons) if (c.region === rg) c.base[P.id] = clamp((c.base[P.id] ?? -6) + v, -12, 6); if (n.campaign) n.campaign.boost[rg][P.id] = (n.campaign.boost[rg][P.id] ?? 0) + v * 0.6; };
  const log = (x: string) => { const t = namesReal(n, x) ? simmed(x) : x; p.log.push({ day: w.day, text: t }); return { ok: true, text: t }; };
  switch (id) {
    case 'speech': { const i = a.issue ?? P.focusIssue, R = region(n, a.region), k = use('sp' + i), el = electorate(n, P.id); let sal = 0; n.groups.forEach((g, j) => { sal += el[j] * g.salience[i]; }); const s = clamp((0.35 + 0.8 * me.skills.rhetoric + 0.3 * me.traits.charisma + r.n(0, 0.16)) * (0.55 + 4 * sal) * k, 0.05, 1.8); localPush(R.id, 0.038 * s); mediaPush(n, i, 0.07 * s); shiftSupport(n, P.id, 0.004 * s); me.fame = clamp01(me.fame + 0.012 * s); me.skills.rhetoric = clamp01(me.skills.rhetoric + 0.004); if (i !== P.focusIssue) P.credibility = clamp(P.credibility - 0.003, 0.1, 0.95); if (s > 0.8) news(w, { topic: 'party', w: 0.34, title: say(n, r, me.q ? [`Nagygyűlés ${at(R)}`, `Nagygyűlés ${at(R)}: ${ISSUES[i]} a középpontban`] : [`Megtelt a tér: ${me.name} ${at(R)} beszélt`, `${me.name} ${at(R)}: ${ISSUES[i]} a középpontban`]), body: say(n, r, [`A nagygyűlésen a ${ISSUES[i]} ügye volt a fő téma.`, 'A beszéd részletei órákon belül terjedtek a közösségi oldalakon.']), actors: [me.id], region: R.id, tone: 0.2, data: { issue: i } }); return log(s > 0.9 ? `Átütő nagygyűlés ${at(R)}: ${ISSUES[i]}.` : s > 0.45 ? `Rendben lezajlott nagygyűlés ${at(R)}: ${ISSUES[i]}.` : `Lanyha fogadtatás ${at(R)}; a téma (${ISSUES[i]}) elhasználódott vagy nem érdekli a hallgatóságot.`); }
    case 'interview': { const i = a.issue ?? P.focusIssue, j = r.pick(Object.values(n.actors).filter((x) => x.active && x.role === 'műsorvezető')) ?? me, k = use('iv' + i), s = 0.3 + 0.6 * me.skills.media + 0.25 * me.skills.rhetoric + relate(j, me) / 250 + 0.9 * (inGov(n, P.id) ? n.perf[i] - 0.5 : 0.5 - n.perf[i]) + r.n(0, 0.15); mediaPush(n, i, 0.08 * k); shiftSupport(n, P.id, 0.022 * (s - 0.38) * k); me.approval = clamp(me.approval + 3.4 * (s - 0.42), 5, 95); me.fame = clamp01(me.fame + 0.02); remember(n, j, { day: w.day, kind: 'interjú', who: me.id, v: clamp(s - 0.4, -0.5, 0.5) }); if (s < 0.3) news(w, { topic: 'politics', w: 0.36, title: me.q ? `Interjú a ${P.short} szóvivőjével` : `Kínos percek ${me.name} interjújában`, body: `${j.name} többször is visszakérdezett: hogyan áll valójában a ${ISSUES[i]} ügye?${me.q ? ` ${SIM}` : ''}`, actors: [me.id, j.id], tone: -0.3, data: { issue: i } }); return log(s > 0.62 ? `Erős interjú ${j.name} műsorában.` : s > 0.3 ? `Korrekt beszélgetés ${j.name} műsorában.` : `${j.name} sarokba szorított az interjúban.`); }
    case 'visit': { const R = region(n, a.region), k = use('vi' + R.id), s = (0.5 + 0.5 * me.traits.openness + r.n(0, 0.1)) * k; localPush(R.id, 0.024 * s); me.approval = clamp(me.approval + 0.4 * s, 5, 95); return log(`Terepbejárás ${at(R)}: ${k > 0.6 ? 'sok új kapcsolat' : 'a térségben már ismernek'}.`); }
    case 'meet': { const o = actor(n, a.actor); if (!o) return { ok: false, text: 'Nincs kivel találkozni.' }; const k = use('me' + o.id), g = clamp((8 + 10 * me.skills.diplomacy + 5 * o.traits.openness + r.n(0, 4)) * k * (o.party && o.party !== P.id ? 0.7 : 1), -3, 24); shiftRel(o, me, g); shiftRel(me, o, g * 0.6); remember(n, o, { day: w.day, kind: 'találkozó', who: me.id, v: 0.12 }); return log(`Találkozó: ${o.name}. ${o.q ? `A játékbeli viszony ${g > 13 ? 'jelentősen javult' : g > 5 ? 'javult' : 'alig változott'}.` : g > 13 ? 'Érezhetően közelebb kerültetek.' : g > 5 ? 'Tartalmas beszélgetés volt.' : 'Udvarias, de távolságtartó maradt.'}`); }
    case 'promise': { const o = actor(n, a.actor), q = POLICY.get(a.policy ?? ''); if (!o || !q) return { ok: false, text: 'Az ígérethez szereplő és téma kell.' }; const t = snap(q, n.policy[q.id] + (a.dir ?? 1) * 2 * q.step); P.pledges.push({ policy: q.id, target: t, from: n.policy[q.id], day: w.day, due: w.day + 1100, state: 'open', to: o.id }); shiftRel(o, me, 10 + 8 * (o.issue === q.issue ? 1 : 0)); remember(n, o, { day: w.day, kind: 'ígéret', who: me.id, v: 0.3 }); return log(`Ígéret ${o.name} felé: ${(a.dir ?? 1) > 0 ? q.up : q.down}. ${o.q ? 'A vállalás határideje három év; a program nyilvántartja a teljesülését.' : 'Ezt számon fogja kérni.'}`); }
    case 'fundraise': { const k = use('fund'), v = Math.round((55 + 330 * (n.support[P.id] ?? 0) + 60 * me.fame) * (0.7 + 0.6 * me.skills.diplomacy) * k); P.funds += v; me.exposure = clamp01(me.exposure + 0.02); return log(`Adománygyűjtés: ${v} millió ${n.currency === 'Ft' ? 'forint' : 'egység'} a párt számláján.`); }
    case 'organise': { const R = region(n, a.region), k = use('or' + R.id), s = (0.5 + me.skills.organisation) * k; P.org = clamp(P.org + 0.014 * s, 0.05, 0.97); P.members += Math.round(180 * s * (0.4 + (n.support[P.id] ?? 0) * 4)); localPush(R.id, 0.016 * s); P.funds = Math.max(0, P.funds - 12); return log(`Új alapszervezetek ${at(R)}. A párt szervezettsége ${Math.round(P.org * 100)}%.`); }
    case 'unity': { const k = use('unity'); P.cohesion = clamp(P.cohesion + 0.03 * k * (0.6 + me.traits.openness), 0.1, 0.96); for (const f of P.factions) f.loyalty = clamp(f.loyalty + 0.05 * k, 0.1, 0.97); for (const x of politicians(n, P.id)) shiftRel(x, me, 2 * k); return log(`Frakciógyűlés: a párt egysége ${Math.round(P.cohesion * 100)}%.`); }
    case 'attack': { const T = party(n, a.party), L = actor(n, T?.leader); if (!T || !L || T === P) return { ok: false, text: 'Válassz célpontot.' }; const k = use('at' + T.id), s = (0.4 + 0.7 * me.skills.rhetoric + r.n(0, 0.2)) * k; shiftSupport(n, T.id, -0.016 * s); P.credibility = clamp(P.credibility - 0.008, 0.1, 0.95); P.relations[T.id] = clamp((P.relations[T.id] ?? 0) - 7, -100, 100); T.relations[P.id] = clamp((T.relations[P.id] ?? 0) - 9, -100, 100); remember(n, L, { day: w.day, kind: 'nyilvános támadás', who: me.id, v: -0.5 }); if (s > 0.6) news(w, { topic: 'politics', w: 0.36, title: say(n, r, [me.q ? `Éles vita ${theW(P.short)} és ${theW(T.short)} között` : `${me.name} keményen bírálta ${theW(T.short)} politikáját`, me.q || L.q ? `Éles vita ${theW(P.short)} és ${theW(T.short)} között` : `Éles szóváltás: ${me.name} és ${L.name}`]), body: L.q ? `${TheW(T.short)} közleményben utasította vissza a bírálatot. ${SIM}` : `${L.name} szerint a kijelentés „üres hangulatkeltés”.`, actors: [me.id, L.id], tone: -0.2 }); return log(`${cap(T.short)} bírálata: ${s > 0.7 ? 'telitalálat' : s > 0.4 ? 'mérsékelt visszhang' : 'visszahullott rád'}.`); }
    case 'study': { for (const k of ['policy', 'economy', 'rhetoric', 'law'] as const) me.skills[k] = clamp01(me.skills[k] + 0.016 * (1 - me.skills[k])); P.credibility = clamp(P.credibility + 0.008, 0.1, 0.95); n.effect.prep = w.day; return log('Felkészülés: nőtt a szakpolitikai és vitakészséged.'); }
  }
  void seatsOf; return { ok: false, text: 'Ismeretlen cselekvés.' };
}
