/** Deklaratív hatások értelmezése. A döntések adatként tárolódnak, így mentés után is változatlanul lefutnak. */
import type { Effect, IssueId, ShockKey, World } from '../world/types.ts';
import { addShock, actor, because, mediaPush, party, relKey, remember, shiftSupport } from '../game/context.ts';
import { shiftRel } from '../actors/create.ts';
import { clamp } from '../core/dmath.ts';
import { POLICY } from '../gov/policies.ts';
import { startThread } from './threads.ts';

export const shock = (key: ShockKey, v: number, hl: number): Effect => ({ t: 'shock', key, v, hl });
export const cost = (pct: number): Effect => ({ t: 'cost', v: pct });
export const issue = (i: IssueId, v: number): Effect => ({ t: 'issue', i, v });
export const support = (p: string, v: number, groups?: string[]): Effect => ({ t: 'support', p, v, groups });
export const rel = (a: string, b: string, v: number): Effect => ({ t: 'rel', a, b, v });
export const mem = (a: string, who: string, kind: string, v: number): Effect => ({ t: 'mem', a, who, kind, v });
export const pty = (p: string, k: 'cohesion' | 'credibility' | 'org' | 'funds', v: number): Effect => ({ t: 'party', p, k, v });
export const appr = (a: string, v: number): Effect => ({ t: 'approval', a, v });
export const foreign = (c: string, v: number): Effect => ({ t: 'foreign', c, v });
export const capital = (v: number): Effect => ({ t: 'capital', v });
export const thread = (kind: string, delay: number, data: Record<string, number | string> = {}, actors: string[] = [], heat = 0.5): Effect => ({ t: 'thread', kind, delay, data, actors, heat });
export const resign = (a: string): Effect => ({ t: 'resign', a });

export function apply(w: World, fx: Effect[], cause?: string): void {
  const n = w.nation;
  for (const e of fx) switch (e.t) {
    case 'shock': addShock(w, e.key as ShockKey, e.v as number, e.hl as number, w.focus, cause); break;
    case 'cost': addShock(w, 'deficit', (e.v as number) / 100, 7, w.focus, cause); break; // egyszeri kiadás kb. egy év alatt fut le
    case 'issue': mediaPush(n, e.i as IssueId, e.v as number); break;
    case 'support': shiftSupport(n, e.p as string, e.v as number, e.groups as string[] | undefined); break;
    case 'rel': { const a = actor(n, e.a as string), b = actor(n, e.b as string); if (a && b) { shiftRel(a, b, e.v as number); shiftRel(b, a, (e.v as number) * 0.7); } break; }
    case 'mem': remember(n, actor(n, e.a as string), { day: w.day, kind: e.kind as string, who: e.who as string, v: e.v as number, ref: cause }); break;
    case 'party': { const p = party(n, e.p as string); if (p) { const k = e.k as 'cohesion'; p[k] = k === ('funds' as string) ? Math.max(0, p[k] + (e.v as number)) : clamp(p[k] + (e.v as number), 0.05, 0.98); } break; }
    case 'approval': { const a = actor(n, e.a as string); if (a) { a.approval = clamp(a.approval + (e.v as number), 5, 95); a.fame = clamp(a.fame + Math.abs(e.v as number) * 0.008, 0, 1); } break; }
    case 'thread': startThread(w, e.kind as string, { data: { ...(e.data as Record<string, number | string>) }, actors: e.actors as string[], heat: e.heat as number, cause, delay: e.delay as number }); break;
    case 'foreign': { const k = relKey(n.id, e.c as string); w.rel[k] = clamp((w.rel[k] ?? 0) + (e.v as number), -100, 100); break; }
    case 'policy': { const p = POLICY.get(e.id as string); if (p) n.policy[p.id] = clamp(n.policy[p.id] + (e.v as number) * p.step, p.min, p.max); break; }
    case 'capital': if (n.government) n.government.political = clamp(n.government.political + (e.v as number), 0, 100); break;
    case 'resign': { const a = actor(n, e.a as string);
      // ok a krónikához: a hatást a botrányszál „azonnali menesztés” döntése használja; a tárca megüresedésének okát a betöltésig őrizzük (valós személyről indok nélkül)
      { const m = n.government?.ministers.find((x) => x.actor === e.a); if (a && m) because(w, 'minister:' + m.post, [a.q ? 'az előző miniszter távozott a tisztségből' : `az előző miniszter (${a.name}) távozott a tárca éléről: a pártja megvált tőle, miután a sajtóban gyanú merült fel vele szemben (kitalált szereplő, kitalált ügy)`], 240); }
      if (a) a.role = a.role === 'miniszter' ? 'volt miniszter' : a.role; if (n.government) n.government.ministers = n.government.ministers.filter((m) => m.actor !== e.a); break; }
    case 'flag': n.effect[e.k as string] = (n.effect[e.k as string] ?? 0) + (e.v as number); break;
  }
}
