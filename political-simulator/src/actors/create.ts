/** Kitalált szereplők létrehozása: személyiség, készségek, célok, kapcsolatok. */
import type { Actor, ActorKind, Goal, IssueId, Nation, PartyId, Skill, Trait } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { clamp } from '../core/dmath.ts';
import { makeName } from './names.ts';
import { ISSUE_IDS } from '../society/model.ts';

export const TRAITS: Trait[] = ['ambition', 'loyalty', 'integrity', 'pragmatism', 'charisma', 'temper', 'patience', 'openness'];
export const SKILLS: Skill[] = ['rhetoric', 'organisation', 'economy', 'law', 'media', 'diplomacy', 'policy'];
export const TRAIT_HU: Record<Trait, [string, string]> = { ambition: ['megfontolt', 'becsvágyó'], loyalty: ['öntörvényű', 'hűséges'], integrity: ['rugalmas erkölcsű', 'elvhű'], pragmatism: ['elvi alapú', 'gyakorlatias'], charisma: ['visszafogott', 'karizmatikus'], temper: ['higgadt', 'indulatos'], patience: ['türelmetlen', 'kitartó'], openness: ['zárkózott', 'nyitott'] };
export const SKILL_HU: Record<Skill, string> = { rhetoric: 'szónoklat', organisation: 'szervezés', economy: 'gazdaság', law: 'jog', media: 'média', diplomacy: 'diplomácia', policy: 'szakpolitika' };

export function describe(a: Actor): string {
  const t = [...TRAITS].sort((x, y) => Math.abs(a.traits[y] - 0.5) - Math.abs(a.traits[x] - 0.5)).slice(0, 3);
  return t.map((k) => TRAIT_HU[k][a.traits[k] > 0.5 ? 1 : 0]).join(', ');
}

export function createActor(n: Nation, r: Rng, pool: string, kind: ActorKind, role: string, party: PartyId | null, year: number, opt: Partial<Actor> = {}): Actor {
  const sex = (opt.sex ?? (r.bool(0.42) ? 1 : 0)) as 0 | 1, q = () => clamp(r.n(0.5, 0.2), 0.03, 0.97);
  const taken = new Set(Object.values(n.actors).map((a) => a.name));
  const traits = Object.fromEntries(TRAITS.map((t) => [t, q()])) as Record<Trait, number>, skills = Object.fromEntries(SKILLS.map((k) => [k, q()])) as Record<Skill, number>;
  const issue: IssueId = r.pick(ISSUE_IDS);
  const goals: Goal[] = [];
  if (kind === 'politician') {
    goals.push({ kind: 'career', w: 0.4 + 0.5 * traits.ambition }, { kind: 'policy', target: issue, w: 0.3 + 0.6 * traits.integrity });
    if (traits.ambition > 0.62) goals.push({ kind: 'leadership', w: traits.ambition }); else if (traits.ambition > 0.45) goals.push({ kind: 'ministry', w: 0.6 }); else goals.push({ kind: 'unity', w: 0.5 });
    if (traits.integrity < 0.32) goals.push({ kind: 'wealth', w: 0.8 - traits.integrity });
  } else if (kind === 'journalist') goals.push({ kind: 'truth', w: 0.4 + 0.6 * traits.integrity }, { kind: 'career', w: traits.ambition });
  else goals.push({ kind: 'legacy', w: 0.5 }, { kind: 'policy', target: issue, w: 0.5 });
  const id = 'a' + n.seq++;
  const a: Actor = { id, name: makeName(r, pool, sex, taken), sex, born: year - r.int(33, 64), kind, party, role, region: n.regions.length ? r.pick(n.regions).id : '', traits, skills, goals, issue, mem: [], rel: {}, learn: {}, fame: kind === 'politician' ? r.range(0.05, 0.35) : r.range(0.1, 0.4), approval: clamp(r.n(48, 7), 25, 70), exposure: clamp(0.5 - 0.5 * traits.integrity + r.n(0, 0.12), 0, 1), since: 0, active: true, look: r.int(1, 1e9), energy: 1, ...opt };
  n.actors[id] = a;
  return a;
}

/** Vonzódás/ellenszenv a személyiségek illeszkedéséből; később az emlékek alakítják. */
export function chemistry(a: Actor, b: Actor): number {
  let s = 0;
  s += 20 * (0.5 - Math.abs(a.traits.integrity - b.traits.integrity)) + 14 * (0.5 - Math.abs(a.traits.pragmatism - b.traits.pragmatism)) - 16 * a.traits.temper * b.traits.temper - 14 * Math.max(0, a.traits.ambition - 0.55) * Math.max(0, b.traits.ambition - 0.55) * 4;
  if (a.issue === b.issue) s += 8;
  if (a.party && a.party === b.party) s += 16; else if (a.party && b.party) s -= 10;
  return clamp(s, -60, 60);
}
export function relate(a: Actor, b: Actor): number { return a.rel[b.id] ?? chemistry(a, b); }
export function shiftRel(a: Actor, b: Actor, d: number): void { a.rel[b.id] = clamp(relate(a, b) + d, -100, 100); }
