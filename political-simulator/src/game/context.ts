/** Közös segédek: véletlenfolyamok, hírek, emlékek, sokkok, politikai tőke. */
import type { Actor, ActorId, Chron, ChronKind, Effect, Memory, Nation, News, NewsTopic, Party, PartyId, Shock, ShockKey, World } from '../world/types.ts';
import { Rng, hashString, seedState } from '../core/rng.ts';
import { clamp } from '../core/dmath.ts';
import { cap, fixArt } from '../i18n/hungarian.ts';
import { shiftRel } from '../actors/create.ts';

export function rngOf(w: World, stream: string): Rng { return new Rng((w.rng[stream] ??= seedState(w.seed + '/' + stream))); }
export const party = (n: Nation, id: PartyId | null | undefined): Party | undefined => n.parties.find((p) => p.id === id);
export const actor = (n: Nation, id: ActorId | null | undefined): Actor | undefined => (id ? n.actors[id] : undefined);
export const uid = (n: Nation, p: string): string => p + n.seq++;
export const seatsOf = (n: Nation, p: PartyId): number => { let s = 0; for (const m of n.mps) if (m.party === p) s++; return s; };
export const inGov = (n: Nation, p: PartyId | null | undefined): boolean => !!p && !!n.government?.parties.includes(p);
export const minister = (n: Nation, post: string): Actor | undefined => actor(n, n.government?.ministers.find((m) => m.post === post)?.actor);
export const politicians = (n: Nation, p?: PartyId): Actor[] => Object.values(n.actors).filter((a) => a.active && a.kind === 'politician' && (p === undefined || a.party === p));
export const isPlayerParty = (w: World, p: PartyId | null | undefined): boolean => !!w.player?.party && w.player.party === p;
export const isPlayerPm = (w: World): boolean => !!w.player && w.nation.government?.pm === w.player.actor && !w.nation.government.caretaker;
export const playerInGov = (w: World): boolean => !!w.player && inGov(w.nation, w.player.party);

export function news(w: World, x: { topic: NewsTopic; title: string; body: string; w: number; actors?: ActorId[]; country?: string; region?: string; cause?: string; thread?: string; tone?: number; data?: Record<string, unknown> }): News {
  const n = w.nation, item: News = { id: uid(n, 'n'), day: w.day, tone: 0, actors: [], ...x }; item.title = cap(fixArt(item.title)); item.body = fixArt(item.body).replace(/([.!?])\.(?!\.)/g, '$1');
  n.news.push(item);
  n.used.push(hashString(item.title.replace(/\d+/g, '#')) >>> 0); if (n.used.length > 900) n.used.splice(0, 200);
  return item;
}
/** Megszűnt vagy beolvadt párt kivezetése a kormányból és a folyamatban lévő kormányalakításból; beolvadáskor a helyére a befogadó párt lép. */
export function unseatParty(n: Nation, gone: PartyId, into?: PartyId): void {
  const sw = (l: PartyId[]): PartyId[] => [...new Set(l.map((p) => (p === gone ? into ?? '' : p)).filter(Boolean))];
  const g = n.government;
  if (g && g.parties.includes(gone) && (into || g.parties.length > 1)) { g.parties = sw(g.parties); for (const m of g.ministers) if (m.party === gone) m.party = into ?? g.parties[0]; for (const a of g.agreement) if (a.party === gone) a.party = into ?? g.parties[0]; }
  const f = n.formation;
  if (f) { f.partners = sw(f.partners); if (f.formateur === gone && into) f.formateur = into; if (f.offers[gone]) { if (into && !f.offers[into]) f.offers[into] = { ...f.offers[gone], party: into }; delete f.offers[gone]; } }
}
/** Bejegyzés a politikai krónikába: szerkezeti változás (kormány, pártvezetés, pártok születése és megszűnése, mandátumok). */
export function chron(w: World, kind: ChronKind, text: string, o: { party?: PartyId; actors?: (ActorId | null | undefined)[]; n?: number } = {}): void {
  const c: Chron = { day: w.day, kind, text: cap(fixArt(text)) }, a = (o.actors ?? []).filter(Boolean) as ActorId[];
  if (o.party) c.party = o.party; if (a.length) c.actors = a; if (o.n !== undefined) c.n = o.n;
  (w.nation.chron ??= []).push(c);
}
/** A régi, kis jelentőségű hírek kikerülnek az archívumból; a fontosak végig megmaradnak. */
export function trimNews(w: World): void {
  const n = w.nation, cut = w.day - 540;
  if (n.news.length > 900) n.news = n.news.filter((x) => x.w >= 0.62 || x.day > cut);
}
export function remember(n: Nation, a: Actor | undefined, m: Omit<Memory, 'w'> & { w?: number }): void {
  if (!a) return;
  a.mem.push({ w: 1, ...m });
  const o = n.actors[m.who as string]; if (o && o.id !== a.id) shiftRel(a, o, m.v * 14);
  if (a.mem.length > 36) { let k = 0; for (let i = 1; i < a.mem.length; i++) if (Math.abs(a.mem[i].v * a.mem[i].w) < Math.abs(a.mem[k].v * a.mem[k].w)) k = i; a.mem.splice(k, 1); }
}
export function addShock(w: World, key: ShockKey, v: number, hl: number, country = w.focus, src?: string): void {
  const c = w.countries[country]; if (!c) return;
  const s: Shock = { key, v, hl, from: w.day, src }; c.shocks.push(s);
}
export const mediaPush = (n: Nation, i: keyof Nation['media'], v: number): void => { n.media[i] = clamp(n.media[i] + v, 0.05, 1.4); };
export function shiftSupport(n: Nation, p: PartyId, v: number, groups?: string[]): void { for (const g of n.groups) if (!groups || groups.includes(g.id)) g.aff[p] = clamp((g.aff[p] ?? 0) + v, -4, 4); }
export const relKey = (a: string, b: string): string => (a < b ? a + '|' + b : b + '|' + a);
export type { Effect };
