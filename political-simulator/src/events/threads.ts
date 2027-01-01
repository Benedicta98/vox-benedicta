/**
 * Eseménygenerátor. Nem kész események listája: a világ állapotából fakadó feszültségek „szálakat” indítanak,
 * amelyek saját lefolyással, szereplőkkel, előzménnyel és következménnyel élnek tovább, és új szálakat szülhetnek.
 *   hazard(w)  évi gyakoriság az aktuális állapotból (0, ha a kiváltó feltétel nem teljesül)
 *   step(w,t)  a szál következő állomása: hír, döntési helyzet, sokk, gyerekszál
 */
import { isResidual } from '../world/residual.ts';
import type { Actor, IssueId, NewsTopic, Option, Situation, Thread, World } from '../world/types.ts';
import { Rng } from '../core/rng.ts';
import { clamp, clamp01, dexp } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { SIM, because, actor, inGov, isPlayerPm, minister, namesReal, news, simmed, party, politicians, rngOf, seatsOf, uid } from '../game/context.ts';
import { backRef, decider, plainOption, region, say } from './text.ts';
import { decide } from '../actors/decide.ts';
import { apply } from './apply.ts';
import { KINDS } from './kinds.ts';
import { fixArt } from '../i18n/hungarian.ts';

export interface Ctx { w: World; t: Thread; r: Rng }
export interface Kind { topic: NewsTopic; issue: IssueId; hazard: (w: World) => number; cool: number; start: (c: Ctx) => boolean; step: (c: Ctx) => void }

export function startThread(w: World, kind: string, o: { data?: Record<string, number | string>; actors?: string[]; heat?: number; cause?: string; delay?: number; region?: string } = {}): Thread | null {
  const n = w.nation, k = KINDS[kind]; if (!k) return null;
  const t: Thread = { id: uid(n, 't'), kind, stage: 0, heat: o.heat ?? 0.5, day: w.day, next: w.day + Math.max(0, Math.round(o.delay ?? 0)), actors: o.actors ?? [], data: o.data ?? {}, over: false, cause: o.cause, region: o.region };
  n.threads.push(t); n.effect['last:' + kind] = w.day;
  return t;
}

/** Napi léptetés: új szálak sorsolása és az esedékes szálak továbbvitele. */
export function stepThreads(w: World): void {
  const n = w.nation, r = rngOf(w, 'events');
  if (w.day % 7 === 3) {
    const busy = n.threads.filter((t) => !t.over).length, room = clamp(1.3 - busy / 13, 0.12, 1);
    for (const [id, k] of Object.entries(KINDS)) {
      const since = w.day - (n.effect['last:' + id] ?? w.start - k.cool * 180);
      const novelty = 1 - dexp(-since / (k.cool * 200)); // friss ismétlődés ritkítása
      const h = k.hazard(w) * novelty * novelty * room * w.settings.events * 2.1;
      if (h > 0 && r.f() < 1 - dexp(-h * (7 / 365))) {
        const t = startThread(w, id, { heat: r.range(0.35, 0.95) }); if (!t) continue;
        if (!k.start({ w, t, r })) { n.threads.pop(); n.effect['last:' + id] = w.day - since; }
      }
    }
  }
  for (const t of [...n.threads]) {
    if (t.over || t.next > w.day) continue;
    if (n.situations.some((s) => s.thread === t.id)) { t.next = w.day + 1; continue; }
    const k = KINDS[t.kind];
    if (t.stage === 0 && !t.data.started) { t.data.started = 1; if ((t.cause || t.data.child) && !k.start({ w, t, r })) { t.over = true; continue; } }
    t.next = w.day + 7; k.step({ w, t, r }); t.stage++;
    if (t.stage > 40) t.over = true;
  }
  if (w.day % 30 === 0) n.threads = n.threads.filter((t) => !t.over || w.day - t.day < 60);
}

/** Hír a szálból, automatikus előzmény-hivatkozással. */
export function tell(c: Ctx, title: string[], body: string[][], weight: number, tone = 0, extra: Record<string, unknown> = {}, ref = false): string {
  const { w, t, r } = c, n = w.nation, k = KINDS[t.kind], issue = (t.data.issue as IssueId) ?? k.issue;
  const b = ref ? backRef(w, r, issue, k.topic) : { text: '' as string, id: undefined, sim: false };
  const raw = [...body.map((v) => say(n, r, v)), b.text].filter(Boolean).join(' '), text = b.sim || t.actors.some((id) => actor(n, id)?.q) ? simmed(raw) : raw; // valós szereplőjű szál híre név nélkül is jelölt
  const x = news(w, { topic: k.topic, title: say(n, r, title), body: text, w: weight, tone, actors: [...t.actors], region: t.region, country: t.country, cause: (t.data.last as string) ?? t.cause ?? b.id, thread: t.id, data: { issue, kind: t.kind, ...extra } });
  t.data.last = x.id;
  return x.id;
}

/** Döntési helyzet: a hatáskör szerinti szereplő dönt; ha az a játékos, ő kapja meg. */
export function ask(c: Ctx, office: string, title: string, body: string, options: Option[], days = 10, big = false): Situation {
  const { w, t } = c, n = w.nation, issue = (t.data.issue as IssueId) ?? KINDS[t.kind].issue;
  const isParty = office.startsWith('party:'), pid = isParty ? office.slice(6) : null;
  const holder = isParty ? actor(n, party(n, pid)?.leader) : office === 'pm' ? actor(n, n.government?.pm) : (minister(n, office) ?? actor(n, n.government?.pm));
  const pl = w.player, m = n.government?.ministers.find((x) => x.post === office);
  const mine = !!pl && (holder?.id === pl.actor || (isPlayerPm(w) && !isParty && (big || office === 'pm' || !m?.delegated)) || (isParty && pl.party === pid && holder?.id === pl.actor));
  // valós döntéshozónál a lehetőségek szövege intézményi (events/text.ts); a valós személyt érintő helyzet jelölést kap
  const opts = holder?.q ? options.map((o) => plainOption(t.kind, o)) : options, real = !!holder?.q || t.actors.some((id) => actor(n, id)?.q) || namesReal(n, [title, body, ...opts.map((o) => o.label + ' ' + o.detail)].join(' '));
  const s: Situation = { id: uid(n, 's'), thread: t.id, day: w.day, due: w.day + (mine ? days : 2), office, actor: holder?.id ?? null, title: fixArt(title), body: real ? simmed(fixArt(body)) : fixArt(body), options: opts, cause: t.data.last as string, mine, issue };
  delete t.data.choice;
  n.situations.push(s); t.next = s.due + 1;
  return s;
}

export function resolveSituation(w: World, id: string, opt: string, by: 'player' | 'ai'): boolean {
  const n = w.nation, i = n.situations.findIndex((s) => s.id === id); if (i < 0) return false;
  const s = n.situations[i], o = s.options.find((x) => x.id === opt); if (!o) return false;
  n.situations.splice(i, 1);
  apply(w, o.fx, s.cause);
  const t = n.threads.find((x) => x.id === s.thread);
  if (t) { t.data.choice = o.id; t.next = w.day + 5; if (by === 'player') because(w, 'choice:' + t.id, [`a játékos döntése: ${o.label.charAt(0).toLowerCase() + o.label.slice(1)}`], 40); }
  const a = actor(n, s.actor);
  if (a) { const key = 'opt:' + leanKey(o); n.schedule.push({ day: w.day + 56, what: 'learn', data: { actor: a.id, key, base: a.approval } }); }
  if (by === 'player' && w.player) w.player.log.push({ day: w.day, text: `${s.title} – ${o.label}` });
  n.effect['resolved'] = (n.effect['resolved'] ?? 0) + 1;
  if (s.mine || KINDS[t?.kind ?? '']?.topic !== undefined) {
    const lead = a ? `${decider(w, a, s.office)} döntése: ${o.label.charAt(0).toLowerCase() + o.label.slice(1)}` : o.label;
    const x = news(w, { topic: t ? KINDS[t.kind].topic : 'politics', title: `${lead} – ${s.title}`, body: a?.q || s.body.includes(SIM) ? simmed(o.detail) : o.detail, w: s.mine ? 0.5 : 0.34, actors: a ? [a.id] : [], cause: s.cause, thread: s.thread, data: { issue: s.issue, decision: o.id } });
    if (t) t.data.last = x.id;
  }
  return true;
}
export const leanKey = (o: Option): string => Object.entries(o.lean).sort((a, b) => Math.abs(b[1]!) - Math.abs(a[1]!)).slice(0, 1).map(([k, v]) => k + (v! > 0 ? '+' : '-')).join('') || 'neutral';

/** A lejárt vagy nem a játékosra tartozó helyzetekben a szereplő saját mérlegelése dönt. */
export function stepSituations(w: World): void {
  const n = w.nation;
  for (const s of [...n.situations]) if (s.due <= w.day) { const a = actor(n, s.actor); resolveSituation(w, s.id, decide(w, a, s).id, 'ai'); }
}

// ---------- közös segédek a szálfajtákhoz ----------
export const gov = (w: World) => w.nation.government;
export const mainParty = (w: World) => gov(w)?.parties[0] ?? '';
export const opposition = (w: World): string | undefined => w.nation.parties.filter((p) => p.active && !inGov(w.nation, p.id) && !isResidual(p)).sort((a, b) => seatsOf(w.nation, b.id) - seatsOf(w.nation, a.id) || (w.nation.support[b.id] ?? 0) - (w.nation.support[a.id] ?? 0))[0]?.id;
export const pickActor = (r: Rng, l: Actor[], f: (a: Actor) => number): Actor | undefined => r.weighted(l, f);
export const press = (w: World, r: Rng): Actor | undefined => pickActor(r, Object.values(w.nation.actors).filter((a) => a.active && a.kind === 'journalist'), (a) => 0.2 + a.fame + a.traits.integrity);
export const inst = (w: World, role: string): Actor | undefined => Object.values(w.nation.actors).find((a) => a.active && a.role === role);
export const pickRegion = (w: World, r: Rng, f: (x: World['nation']['regions'][0]) => number) => r.weighted(w.nation.regions, f) ?? region(w.nation, undefined);
export const season = (w: World): number => ymd(w.day).m;
export { clamp, clamp01, politicians, say, region };
