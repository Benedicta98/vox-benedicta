/**
 * Játékmechanikai paraméterek valós személyekhez. Ezek NEM tényállítások a személyről:
 * a készségek és az ismertség kizárólag a dokumentált tisztségekből, átlátható szabályokkal készülnek,
 * a jellemvonások pedig mindenkinél semlegesek (0,5).
 */
import type { Actor, ActorKind, IssueId, Nation, PartyId, Skill, Trait } from '../world/types.ts';
import { clamp } from '../core/dmath.ts';
import { TRAITS, SKILLS } from '../actors/create.ts';
import type { Person, Rec } from './db.ts';

const years = (a: string, b: string): number => Math.max(0, (Date.parse(b) - Date.parse(a)) / 31557600000);
const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % 1e9 + 1; };

export function simParams(p: Person, d: string): { skills: Record<Skill, number>; fame: number } {
  const s = Object.fromEntries(SKILLS.map((k) => [k, 0.42])) as Record<Skill, number>, past = p.o.filter((r) => r[1] <= d), now = (r: Rec): boolean => !r[2] || r[2] > d;
  let fame = 0.08; const up = (k: Skill, v: number): void => { s[k] += v; }, f = (v: number): void => { fame = Math.max(fame, v); };
  const first = past.length ? past.reduce((a, r) => (r[1] < a ? r[1] : a), d) : d, exp = Math.min(30, years(first, d));
  up('organisation', Math.min(0.2, 0.01 * exp));
  let mpY = 0; const once = new Set<string>(), one = (k: string, g: () => void): void => { if (!once.has(k)) { once.add(k); g(); } };
  for (const r of past) {
    const t = String(r[3] ?? '');
    switch (r[0]) {
      case 'mp': mpY += years(r[1], r[2] && r[2] < d ? r[2] : d); break;
      case 'pm': one('pm', () => { up('organisation', 0.2); up('rhetoric', 0.15); up('media', 0.1); up('diplomacy', 0.1); }); f(now(r) ? 0.95 : 0.8); break;
      case 'pres': one('pres', () => { up('law', 0.1); up('diplomacy', 0.15); }); f(now(r) ? 0.85 : 0.6); break;
      case 'spk': one('spk', () => { up('law', 0.15); up('organisation', 0.1); }); f(now(r) ? 0.6 : 0.45); break;
      case 'lead': one('lead', () => { up('rhetoric', 0.15); up('organisation', 0.12); up('media', 0.1); }); f(now(r) ? 0.7 : 0.5); break;
      case 'dpm': one('dpm', () => up('organisation', 0.1)); f(now(r) ? 0.6 : 0.45); break;
      case 'lmayor': one('lm', () => up('organisation', 0.15)); f(now(r) ? 0.7 : 0.5); break;
      case 'cb': one('cb', () => up('economy', 0.3)); f(now(r) ? 0.55 : 0.4); break;
      case 'pg': case 'cc': case 'sc': one('law', () => up('law', 0.3)); f(now(r) ? 0.5 : 0.35); break;
      case 'min': one('min:' + t, () => { if (/pénzügy|gazdaság/.test(t)) up('economy', 0.3); else if (/igazságügy/.test(t)) up('law', 0.3); else if (/külügy|európai uniós/.test(t)) up('diplomacy', 0.3); else if (/belügy|honvédelmi|Miniszterelnökség|közlekedési/.test(t)) up('organisation', 0.2); else up('policy', 0.25); }); f(now(r) ? 0.55 : 0.4); break;
      default: if (/államtitkár/.test(t)) one('st', () => { up('policy', 0.1); up('organisation', 0.05); }); else if (/Európai Parlament/.test(t)) one('ep', () => up('diplomacy', 0.12)); else if (/polgármester/.test(t)) one('mayor', () => up('organisation', 0.12)); else if (/frakcióvezető/.test(t) && !/helyettes/.test(t)) { one('whip', () => { up('rhetoric', 0.1); up('organisation', 0.1); }); f(0.45); }
    }
  }
  up('policy', Math.min(0.15, 0.01 * mpY)); up('rhetoric', Math.min(0.12, 0.008 * mpY)); f(Math.min(0.3, 0.12 + 0.01 * mpY));
  for (const k of SKILLS) s[k] = clamp(Math.round(s[k] * 100) / 100, 0.2, 0.92);
  return { skills: s, fame: Math.round(fame * 100) / 100 };
}
/** A dokumentált pálya súlya: ezzel dől el, kik kerülnek a párt névsorából a szereplők közé. */
export const prominence = (p: Person, d: string): number => { const m = simParams(p, d); return m.fame + 0.02 * p.o.filter((r) => r[1] <= d).length; };

/** Valós személy felvétele szereplőként. A jellem semleges; a célok általánosak. */
export function realActor(n: Nation, p: Person, d: string, kind: ActorKind, role: string, party: PartyId | null, issue: IssueId, region: string, since: number): Actor {
  const old = Object.values(n.actors).find((a) => a.q === p.q); if (old) return old;
  const m = simParams(p, d), id = 'a' + n.seq++;
  const a: Actor = { id, name: p.n, sex: p.x ?? 0, born: p.b ? +p.b.slice(0, 4) : +d.slice(0, 4) - 50, ...(p.b ? {} : { ageEst: true }), kind, party, role, region, traits: Object.fromEntries(TRAITS.map((t) => [t, 0.5])) as Record<Trait, number>, skills: m.skills,
    goals: kind === 'politician' ? [{ kind: 'career', w: 0.6 }, { kind: 'policy', target: issue, w: 0.6 }] : [{ kind: 'legacy', w: 0.5 }], issue, mem: [], rel: {}, learn: {}, fame: m.fame, approval: 50, exposure: 0, since, active: true, look: hash(p.q), energy: 1, q: p.q };
  n.actors[id] = a; return a;
}
/** Meglévő (kitalált) intézményi szereplő felváltása a dokumentált tisztségviselővel. */
export function realize(a: Actor, p: Person, d: string, since: number): void {
  const m = simParams(p, d); Object.assign(a, { name: p.n, sex: p.x ?? 0, born: p.b ? +p.b.slice(0, 4) : +d.slice(0, 4) - 50, ...(p.b ? {} : { ageEst: true }), traits: Object.fromEntries(TRAITS.map((t) => [t, 0.5])), skills: m.skills, fame: Math.max(m.fame, 0.3), approval: 50, exposure: 0, since, look: hash(p.q), q: p.q, goals: [{ kind: 'legacy', w: 0.5 }] });
}
