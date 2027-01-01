/** Ékezet- és ragtűrő felismerés magyar szövegben: ügyek, pártok, eszközök, országok, térségek, dátumok. */
import { isResidual } from '../world/residual.ts';
import type { IssueId, Nation, Party } from '../world/types.ts';
import { POLICIES } from '../gov/policies.ts';
import { CITIES, SOVEREIGN } from '../world/data.ts';

export const fold = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[„”"'’!?;:()]|[.,](?!\d)|(?<!\d)[.,]/g, ' ').replace(/\s+/g, ' ').trim();
const ISS: [IssueId, RegExp][] = [['living', /megelhet|\barak\b|aremel|dragul|inflaci|rezsi|\bber(ek|ei)?\b|boltban/], ['jobs', /munkahely|munkanelk|foglalkozt|allaskeres|gyar/], ['health', /egeszseg|korhaz|orvos|varolist|haziorvos|apolo/], ['education', /oktatas|iskola|tanar|pedagog|egyetem|diak/], ['housing', /lakhat|lakas|alberlet|otthonter/], ['safety', /kozbizton|rendor|bunoz|tolvaj|hatar(or|ved)/], ['integrity', /korrupci|tisztasag|atlathato|elszamolt|ugyeszs|birosag|jogallam/], ['pensions', /nyugdij|idos/], ['energy', /energia|kornyezet|klima|zold|aramar|napelem|atom/], ['europe', /europa|unio|\beu\b|brusszel|kulpolit/], ['family', /csalad|gyerek|gyermek|bolcsod|ovoda/], ['rural', /videk|falu|gazda(k|knak)|mezogazd|agrar|telepules/], ['taxes', /\bado|\bafa\b|szja|jarulek/]];
export const findIssue = (f: string): IssueId | null => ISS.find(([, r]) => r.test(f))?.[0] ?? null;
const words = (f: string): string[] => f.split(/[\s–-]+/).filter(Boolean);
/** a szó töve egyezik-e: 'fidesznek' ~ 'fidesz' */
const stem = (w: string, k: string): boolean => (k.length <= 3 ? w === k || (w.startsWith(k) && /^(t|nak|nek|val|vel|rol|ban|ben|hoz|es|os|sel|sal|vel)$/.test(w.slice(k.length))) : w.startsWith(k.length > 6 ? k.slice(0, -1) : k) && w.length - k.length <= 6);
export function findParty(n: Nation, f: string): Party | undefined { const W = words(f); return n.parties.filter((p) => p.active && !isResidual(p)).find((p) => { const s = fold(p.short), k = words(s).filter((x) => x.length > 1 && !['part', 'kdnp', 'uj', 'a'].includes(x)); return k.length > 0 && (f.includes(s) || (k[0].length > 1 && W.some((x) => stem(x, k[0])) && (k.length < 2 || W.some((x) => stem(x, k[1])) || k[0].length > 4))); }); }
const POL: [string, RegExp][] = POLICIES.map((p) => [p.id, new RegExp(fold(p.name).split(' ').filter((x) => x.length > 3).slice(0, 2).map((x) => x.slice(0, Math.max(4, x.length - 2))).join('.*') || 'zzzz')]);
const EXTRA: [string, RegExp][] = [];
export function findPolicy(f: string): string | null { const hit = [...EXTRA, ...POL].filter(([, r]) => r.test(f)); return hit[0]?.[0] ?? null; }
export const addPolicyWords = (l: [string, RegExp][]): void => { const ids = new Set(POLICIES.map((p) => p.id)); EXTRA.push(...l.filter(([id]) => ids.has(id))); };
export function findCountry(f: string): string | null { const W = words(f); let best: [string, number] | null = null; for (const r of SOVEREIGN) for (const nm of [r.hu, r.en]) { const k = fold(nm), kw = words(k); if (k.length < 4) { if (W.includes(k)) best = [r.id, 9]; continue; } const base = k.replace(/orszag$/, 'orszag'), ok = kw.length > 1 ? kw.every((x) => W.some((y) => stem(y, x) || (x.length > 5 && y.startsWith(x.slice(0, -1))))) : W.some((y) => y.startsWith(base) || (base.endsWith('a') && y.startsWith(base.slice(0, -1) + 'a'))); if (ok && (!best || k.length > best[1])) best = [r.id, k.length]; } if (/amerika|\busa\b/.test(f) && !best) best = ['USA', 3]; return best?.[0] ?? null; }
export function findRegion(n: Nation, f: string): string | null {
  const W = words(f), hit = (name: string): boolean => { const k = words(fold(name).replace(/ varmegye| fovaros/g, '')); return !!k[0] && k[0].length > 2 && k.every((q) => W.some((x) => x.startsWith(q.length > 5 ? q.slice(0, -1) : q))); };
  const r = n.regions.find((x) => hit(x.name)); if (r) return r.id; const c = n.cons.find((x) => x.seat && hit(x.seat)); if (c) return c.region;
  const near = CITIES.find((x) => x[0] === n.id && hit(x[1])); return near ? [...n.regions].sort((a, b) => Math.hypot(a.lon - near[2], a.lat - near[3]) - Math.hypot(b.lon - near[2], b.lat - near[3]))[0]?.id ?? null : null;
}
const NUM: Record<string, number> = { egy: 1, ket: 2, ketto: 2, harom: 3, negy: 4, ot: 5, hat: 6, het: 7, nyolc: 8, kilenc: 9, tiz: 10, husz: 20, fel: 0.5 };
/** időtartam napokban: „három hónapot”, „2 évet”, „egy hetet” */
export function findSpan(f: string): number | null { const m = f.match(/(\d+|egy|ket|ketto|harom|negy|ot|hat|het|nyolc|kilenc|tiz|husz|fel)?\s*(nap|het|honap|ev(?:et|vel|ig|re|$|\s)|evtized)/); if (!m) return null; const k = m[1] ? (NUM[m[1]] ?? +m[1]) : 1, u = m[2]; return Math.round(k * (u === 'nap' ? 1 : u === 'het' ? 7 : u === 'honap' ? 30.44 : u.startsWith('evt') ? 3652.5 : 365.25)); }
