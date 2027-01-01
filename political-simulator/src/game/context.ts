/** Közös segédek: véletlenfolyamok, hírek, emlékek, sokkok, politikai tőke. */
import type { Actor, ActorId, Chron, ChronKind, Effect, Memory, Mp, Nation, News, NewsTopic, Party, PartyId, Shock, ShockKey, World } from '../world/types.ts';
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

/** A valós személyt érintő szimulált szövegek jelölése. */
export const SIM = '(Szimulált esemény.)';
/** A szöveg a végén, pontosan egyszer viseli a jelölést. */
export const simmed = (t: string): string => `${t.split(SIM).join('').replace(/ {2,}/g, ' ').trim()} ${SIM}`;
/** Valós személy-e a képviselő. Ha a helyen egy szereplő ül, ő dönt: a valós pártelnök helyére lépő játékos mandátumán rajta marad az előd azonosítója. */
export const realMp = (n: Nation, m: Mp): boolean => !!m.q && !(m.actor && n.actors[m.actor] && !n.actors[m.actor].q);
/** Megnevez-e a szöveg valós személyt (szereplőt vagy szereplőként nem szimulált képviselőt). */
export const namesReal = (n: Nation, t: string): boolean => Object.values(n.actors).some((a) => a.q && t.includes(a.name)) || n.mps.some((m) => t.includes(m.name) && realMp(n, m));
/**
 * Hír felvétele. Valós személy a hírekben sem szólal meg: róla a szöveg nem közöl idézetet, véleményt, szándékot, minősítést és életkort, a döntés a tisztségé, nem a névé
 * (a hívó a semleges változatot az `Actor.q` alapján választja, a véletlenhúzások száma ugyanaz). A jelölést a valós nevet tartalmazó hírre ez a függvény teszi rá.
 */
export function news(w: World, x: { topic: NewsTopic; title: string; body: string; w: number; actors?: ActorId[]; country?: string; region?: string; cause?: string; thread?: string; tone?: number; data?: Record<string, unknown> }): News {
  const n = w.nation, item: News = { id: uid(n, 'n'), day: w.day, tone: 0, actors: [], ...x }; item.title = cap(fixArt(item.title)); item.body = fixArt(item.body).replace(/([.!?])\.(?!\.)/g, '$1');
  if (namesReal(n, item.title + ' ' + item.body)) item.body = simmed(item.body);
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
export function chron(w: World, kind: ChronKind, text: string, o: { party?: PartyId; actors?: (ActorId | null | undefined)[]; n?: number; why?: Why } = {}): void {
  const c: Chron = { day: w.day, kind, text: cap(fixArt(text)) }, a = (o.actors ?? []).filter(Boolean) as ActorId[], y = tidyWhy(o.why ?? []);
  if (o.party) c.party = o.party; if (a.length) c.actors = a; if (o.n !== undefined) c.n = o.n;
  c.why = y.length ? y.slice(0, 20) : [NO_WHY]; // ok nélküli bejegyzés nem készülhet
  (w.nation.chron ??= []).push(c);
}
/** Okok listája; a hamis értékű elemek kimaradnak, így a feltételes okok egy sorban felsorolhatók. */
export type Why = (string | false | null | undefined | 0)[];
/** Ha egy változás okát sem a döntés helye, sem a figyelő nem tudta megnevezni, a bejegyzés ezt mondja ki (a tesztek szerint nem fordulhat elő). */
export const NO_WHY = 'a kiváltó tényezőt a modell nem jegyezte fel (a napi állapotváltozásból rögzített esemény)';
const tidyWhy = (l: Why): string[] => [...new Set(l.filter(Boolean).map((x) => fixArt(String(x)).trim()).filter(Boolean))];
/**
 * Okjegyzék: a változást előidéző kód a döntés pillanatában feljegyzi, mely állapotértékek vezettek oda; a krónika figyelője (watchPolitics) a bejegyzés
 * írásakor veszi át. Kulcsok: `leader:<párt>`, `gov`, `pm`, `coalition:<párt>`, `minister:<tárca>`, `cabinet`, `party:<párt>`, `founder:<szereplő>`, `head`,
 * `snap`, `confidence`, `election:<fajta>`, `out:<szereplő>` (miért távozott a tisztségeiből; állítmány, amelyet a figyelő „az előző <tisztség> (Név)” mögé illeszt),
 * `choice:<szál>` (a játékos döntése egy helyzetben), `was:<tárca>` (a megüresedett tárca előző vezetőjének azonosítója). `keep`: hány napig érvényes, ha a változás csak később válik láthatóvá (pl. a megüresedett tárca betöltése).
 * Csak könyvelés: a szimuláció kimenetelét nem befolyásolja, véletlent nem használ.
 */
export function because(w: World, key: string, why: Why, keep = 0): void {
  const l = tidyWhy(why); if (!l.length) return; const B = (w.nation.because ??= {}), c = B[key];
  if (c && c.u >= w.day) { for (const x of l) if (!c.w.includes(x) && c.w.length < 12) c.w.push(x); c.u = Math.max(c.u, w.day + keep); } else B[key] = { u: w.day + keep, w: l };
}
/** A kulcshoz feljegyzett, még érvényes okok; alapesetben a tétel törlődik (egy változáshoz egyszer használható fel). */
export function whyOf(w: World, key: string, take = true): string[] { const B = w.nation.because, c = B?.[key]; if (!c) return []; if (take) delete B![key]; return c.u >= w.day ? [...c.w] : []; }
/** Tárgytalanná vált feljegyzések törlése (kulcs vagy kulcselőtag szerint); `day` megadásakor csak a lejártaké. */
export function forget(w: World, key: string, day?: number): void { const B = w.nation.because; if (B) for (const k of Object.keys(B)) if ((k === key || (key.endsWith(':') && k.startsWith(key)) || key === '') && (day === undefined || B[k].u < day)) delete B[k]; }
/** A régi, kis jelentőségű hírek kikerülnek az archívumból; a fontosak végig megmaradnak. */
export function trimNews(w: World): void {
  const n = w.nation, cut = w.day - 540;
  if (n.news.length > 900) n.news = n.news.filter((x) => x.w >= 0.62 || x.day > cut);
}
/** Az emlék megnevezése valós személynél az eseményt írja le, nem az érzést vagy a minősítést. */
const PLAIN_MEM: Record<string, string> = { megaláztatás: 'változás a párt vezetésében', 'nem állt mellém': 'kormányülési döntés', támogatott: 'kormányülési döntés', felülbírált: 'kormányülési döntés', menesztés: 'távozás a tisztségből', kizárás: 'a párttagság megszűnése', 'nyilvános támadás': 'nyilvános bírálat' };
export const memKind = (a: Actor, kind: string): string => (a.q ? PLAIN_MEM[kind] ?? kind : kind);
export function remember(n: Nation, a: Actor | undefined, m: Omit<Memory, 'w'> & { w?: number }): void {
  if (!a) return;
  a.mem.push({ w: 1, ...m, kind: memKind(a, m.kind) });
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
