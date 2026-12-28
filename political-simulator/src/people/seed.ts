/**
 * A magyar kezdőpontok feltöltése dokumentált személyekkel: pártelnökök, képviselők, kormánytagok, államfő, főbb közjogi tisztségviselők.
 * Ami itt történik, az a kezdőnap dokumentált állapota. Minden, ami a játék indulása után történik velük, szimuláció.
 */
import type { Actor, Mp, Nation, Party, PartyId, IssueId } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { clamp } from '../core/dmath.ts';
import { parseDay } from '../core/calendar.ts';
import { ISSUE_IDS } from '../society/model.ts';
import { GROUP_HU, HU, chairs, holders, meta, person, seatOf, type Person, type Rec } from './db.ts';
import { prominence, realActor, realize } from './model.ts';

/** a valós frakció vagy párt → a kezdőpont pártja */
export const GROUPS: Record<string, Record<string, PartyId>> = {
  'hu-2018-05': { FIDESZ: 'FIDESZ', KDNP: 'FIDESZ', JOBBIK: 'JOBBIK', MSZP: 'MSZP', PM: 'MSZP', LMP: 'LMP', DK: 'DK', MOM: 'MOM', MKKP: 'MKKP', FUGG: 'EGYEB' },
  'hu-2022-05': { FIDESZ: 'FIDESZ', KDNP: 'FIDESZ', DK: 'DK', JOBBIK: 'JOBBIK', MSZP: 'MSZP', MOM: 'MOM', LMP: 'LMP', PM: 'LMP', MH: 'MH', MKKP: 'MKKP', FUGG: 'EGYEB' },
  'hu-2026-01': { FIDESZ: 'FIDESZ', KDNP: 'FIDESZ', TISZA: 'TISZA', DK: 'DK', MSZP: 'DK', PM: 'DK', MH: 'MH', MOM: 'MOM', JOBBIK: 'JOBBIK', MKKP: 'MKKP', LMP: 'EGYEB', FUGG: 'EGYEB' },
  'hu-2026-12': { FIDESZ: 'FIDESZ', KDNP: 'FIDESZ', TISZA: 'TISZA', MH: 'MH', DK: 'DK', MKKP: 'MKKP' },
};
export const hasRealPeople = (scId: string): boolean => !!GROUPS[scId];
/** Történelmi kezdőpontok (a történelmi modul tölti fel): saját személylista; `old`: a 2018 előtti tárcanevek megfeleltetése is érvényes, és dokumentált elnök híján a párt élére nem kerül valós személy. */
export const HISTORIC: Record<string, { people: Person[]; old: boolean }> = {};
const histQ = new Map<string, Map<string, Person>>();
/** Személy a kezdőpont saját személylistájából (történelmi kezdőpontnál a korabeli tisztségeket tartalmazó bejegyzés), egyébként a közös adatbázisból. */
export function personIn(scId: string | undefined, q?: string | null): Person | undefined {
  const H = scId ? HISTORIC[scId] : undefined; if (!H || !q) return person(q);
  let m = histQ.get(scId!); if (!m) { m = new Map(H.people.map((p) => [p.q, p])); histQ.set(scId!, m); } return m.get(q) ?? person(q);
}
const listOf = (scId: string): Person[] => HISTORIC[scId]?.people ?? HU.people;
export interface Seated { p: Person; r: Rec; party: PartyId; district: string | null }

/** A kezdőnapon mandátummal rendelkező képviselők a kezdőpont pártjaihoz rendelve. */
export function membersAt(scId: string, d: string, ids: PartyId[]): Seated[] {
  const G = GROUPS[scId], l: Seated[] = []; let nemz = ids.includes('NEMZ');
  for (const p of listOf(scId)) {
    const r = seatOf(p, d); if (!r) continue; const g = String(r[4] ?? 'FUGG'), district = (r[5] as string | null) ?? null; let party: PartyId | undefined = G[g];
    if (g === 'FUGG' && !district && nemz) { party = 'NEMZ'; nemz = false; }
    if (party && ids.includes(party)) l.push({ p, r, party, district });
  }
  return l;
}
const ROLE_MP = 'országgyűlési képviselő';
const dayOf = (s: string, cap: number): number => Math.min(cap, parseDay(s));
const regionOf = (n: Nation, district: string | null): string => (district && n.cons.find((c) => c.id === district)?.region) || n.regions[0]?.id || '';

/** A párt szereplői: elnök(ök), a szövetséges pártok elnökei és a legnagyobb dokumentált pályájú képviselők. Hamis, ha nincs dokumentált személy. */
export function staffReal(n: Nation, P: Party, scId: string, r: Rng, d: string, startDay: number, size: number, keepLeader = false): boolean {
  const G = GROUPS[scId], codes = Object.keys(G).filter((g) => G[g] === P.id && g !== 'FUGG'), main = codes.includes(P.id) ? P.id : codes[0];
  const mem = membersAt(scId, d, n.parties.map((p) => p.id)).filter((m) => m.party === P.id), issue: IssueId = P.focusIssue;
  const add = (p: Person, role: string, since: string): Actor => { const m = mem.find((x) => x.p === p), a = realActor(n, p, d, 'politician', role, P.id, issue, regionOf(n, m?.district ?? null), dayOf(since, startDay)); if (a.role === ROLE_MP && role !== ROLE_MP) a.role = role; return a; };
  const made: Actor[] = [], L = listOf(scId);
  for (const g of [main, ...codes.filter((x) => x !== main)]) if (g) for (const c of chairs(g, d, L)) { const co = !!meta(c.r).co || chairs(g, d, L).length > 1, own = g === P.id; made.push(add(c.p, own ? (co ? 'társelnök' : 'pártelnök') : `${/^(MSZP|LMP|MKKP|Együtt)/.test(GROUP_HU[g] ?? g) ? 'az' : 'a'} ${GROUP_HU[g] ?? g} ${co ? 'társelnöke' : 'elnöke'}`, c.r[1])); }
  for (const x of holders('spk', d, L)) if (mem.some((m) => m.p === x.p)) made.push(add(x.p, 'az Országgyűlés elnöke', x.r[1]));
  for (const m of [...mem].sort((a, b) => prominence(b.p, d) - prominence(a.p, d) || a.p.n.localeCompare(b.p.n, 'hu'))) { if (made.length >= size) break; if (!made.some((a) => a.q === m.p.q)) made.push(add(m.p, ROLE_MP, m.r[1])); }
  if (!made.length) return false;
  if (keepLeader) return true; // történelmi kezdőpont dokumentált elnök nélkül: a párt élén a hívó által létrehozott kitalált szereplő marad
  P.leader = made[0].id;
  const iss = r.shuffle([...ISSUE_IDS]), k = size >= 8 ? 3 : 2, cut = k === 3 ? [r.range(0.42, 0.55), r.range(0.22, 0.3)] : [r.range(0.6, 0.72)], names = ['derékhad', 'megújulók', 'szakpolitikai kör'];
  P.factions = Array.from({ length: k }, (_, i) => ({ name: names[i], share: i < cut.length ? cut[i] : 1 - cut.reduce((a, b) => a + b, 0), issue: iss[i], loyalty: i === 0 ? 0.85 : r.range(0.45, 0.8), head: P.leader }));
  return true;
}

/**
 * A mandátumok kiosztása a dokumentált képviselőknek. A körzetek pártja a kezdőpont (hivatalos eredményen alapuló) kiosztását követi;
 * ahol a 2026-os körzetbeosztás eltér a korábbitól, a személy a pártja egy másik körzetébe kerül, és a besorolás közelítőként van jelölve.
 */
export function seatReal(n: Nation, scId: string, r: Rng, d: string, seats: Record<PartyId, number>, winners: Record<string, PartyId>): Mp[] {
  const ids = n.parties.map((p) => p.id), all = membersAt(scId, d, ids), out: Mp[] = [], actorOf = new Map(Object.values(n.actors).filter((a) => a.q).map((a) => [a.q!, a.id]));
  const loy = (party: PartyId): number => clamp((n.parties.find((x) => x.id === party)?.cohesion ?? 0.6) + r.n(0.12, 0.12), 0.2, 1);
  const mk = (party: PartyId, cid: string | null, s: Seated | null, approx = false): void => { out.push(s ? { name: s.p.n, party, seat: 0, cid, loyalty: loy(party), ...(actorOf.has(s.p.q) ? { actor: actorOf.get(s.p.q) } : {}), q: s.p.q, ...(approx ? { approx: true } : {}) } : { name: '(nincs adat)', party, seat: 0, cid, loyalty: loy(party), unknown: true }); };
  const late = (a: Seated, b: Seated): number => (a.r[1] < b.r[1] ? -1 : a.r[1] > b.r[1] ? 1 : a.p.n.localeCompare(b.p.n, 'hu'));
  const pool: Record<PartyId, Seated[]> = {}; for (const m of all) (pool[m.party] ??= []).push(m);
  // többlet: akinek a pártjában nincs elég hely, a független csoportba kerül, ha ott van szabad mandátum
  for (const p of ids) { const l = (pool[p] ??= []).sort(late), max = seats[p] ?? 0, dn = Object.values(winners).filter((x) => x === p).length; while (l.length > max) { const dist = l.filter((m) => m.district), x = dist.length > dn ? dist[dist.length - 1] : l[l.length - 1]; l.splice(l.indexOf(x), 1); if (p !== 'EGYEB' && ids.includes('EGYEB')) (pool.EGYEB ??= []).push({ ...x, party: 'EGYEB' }); } }
  if (pool.EGYEB && pool.EGYEB.length > (seats.EGYEB ?? 0)) pool.EGYEB.length = seats.EGYEB ?? 0;
  for (const p of ids) {
    const l = pool[p] ?? [], cons = n.cons.filter((c) => winners[c.id] === p), free = new Set(cons.map((c) => c.id)), put = new Map<string, [Seated, boolean]>(), rest: Seated[] = [];
    for (const m of l) if (m.district && free.has(m.district)) { put.set(m.district, [m, false]); free.delete(m.district); } else rest.push(m);
    // a régi beosztás szerinti körzeti képviselők a párt megmaradt körzeteibe, lehetőleg ugyanabban a vármegyében
    for (const m of rest.filter((x) => x.district)) { if (!free.size) break; const reg = m.district!.slice(0, 2), c = [...free].sort().find((id) => id.startsWith(reg)) ?? [...free].sort()[0]; put.set(c, [m, true]); free.delete(c); rest.splice(rest.indexOf(m), 1); }
    const listSeats = (seats[p] ?? 0) - cons.length;
    // ha több a listás személy, mint a listás hely, a többiek a párt megmaradt körzeteibe kerülnek
    while (rest.length > Math.max(0, listSeats) && free.size) { const c = [...free].sort()[0], m = rest.pop()!; put.set(c, [m, true]); free.delete(c); }
    for (const c of cons) { const x = put.get(c.id); mk(p, c.id, x?.[0] ?? null, x?.[1] ?? false); const m = out[out.length - 1]; c.mp = { party: p, name: m.name, q: m.q, actor: m.actor }; }
    for (let i = 0; i < listSeats; i++) mk(p, null, rest[i] ?? null);
  }
  for (const c of n.cons) if (!winners[c.id]) c.mp = null;
  return out;
}

type PostId = 'finance' | 'economy' | 'interior' | 'justice' | 'foreign' | 'defence' | 'health' | 'education' | 'social' | 'environment' | 'transport' | 'agriculture' | 'culture';
/** a dokumentált tárcanév → a játék tárcái */
const POSTMAP: [RegExp, PostId[]][] = [
  [/pénzügy/, ['finance']], [/nemzetgazdasági/, ['finance', 'economy']], [/gazdaságfejlesztési|gazdasági és energiaügyi/, ['economy']], [/innovációs és technológiai/, ['economy', 'transport']],
  [/belügy/, ['interior']], [/külügy/, ['foreign']], [/honvédelmi/, ['defence']], [/igazságügy/, ['justice']], [/emberierőforrás/, ['health', 'education', 'social', 'culture']],
  [/egészségügy/, ['health']], [/oktatási/, ['education']], [/szociális/, ['social']], [/közlekedési/, ['transport']], [/élő környezet/, ['environment']], [/^energiaügyi|technológiai és ipari/, ['environment']],
  [/agrár/, ['agriculture']], [/kulturális|kultúráért/, ['culture']],
];
/** ahol az adott időszakban nem volt önálló tárca, a területet felügyelő minisztérium vezetője viszi */
const FALLBACK: [PostId, RegExp][] = [['finance', /gazdaságfejlesztési|nemzetgazdasági/], ['health', /belügy/], ['education', /belügy/], ['social', /belügy/], ['environment', /agrár/], ['transport', /innovációs és technológiai|technológiai és ipari/], ['culture', /emberierőforrás/]];
/** A 2018 előtti kormányok tárcanevei (modell: a forrás megnevezése → a játék tárcái); csak a történelmi kezdőpontoknál érvényes. */
const POSTMAP_OLD: [RegExp, PostId[]][] = [[/^gazdasági|ipari és kereskedelmi/, ['economy']], [/művelődési/, ['culture']], [/népjóléti/, ['health', 'social']], [/környezetvédelmi/, ['environment']]];
const FALLBACK_OLD: [PostId, RegExp][] = [['social', /munkaügyi/], ['interior', /rendészeti/]];
export const POSTS_ALL: PostId[] = ['finance', 'economy', 'interior', 'justice', 'foreign', 'defence', 'health', 'education', 'social', 'environment', 'transport', 'agriculture', 'culture'];

/** A kezdőnapi kormány a dokumentált kormányfővel és miniszterekkel. Hamis, ha nincs adat a kormányfőről. */
export function govReal(n: Nation, scId: string, gov: PartyId[], d: string, since: number, startDay: number): boolean {
  const L = listOf(scId), pmH = holders('pm', d, L)[0]; if (!pmH) return false;
  const ids = n.parties.map((p) => p.id), mem = membersAt(scId, d, ids), main = n.parties.find((p) => p.id === gov[0])!;
  const partyOf = (p: Person): PartyId | null => { const m = mem.find((x) => x.p === p); return m && gov.includes(m.party) ? m.party : Object.values(n.actors).find((a) => a.q === p.q)?.party ?? null; };
  const get = (p: Person, role: string, from: string, party: PartyId | null): Actor => { const a = realActor(n, p, d, 'politician', role, party, main.focusIssue, regionOf(n, mem.find((x) => x.p === p)?.district ?? null), dayOf(from, startDay)); return a; };
  const pm = get(pmH.p, 'miniszterelnök', pmH.r[1], main.id); pm.role = 'miniszterelnök'; pm.since = dayOf(pmH.r[1], startDay);
  n.government = { no: 1, pm: pm.id, parties: [...gov], since, ministers: [], agreement: [], coherence: 0.75, caretaker: false, political: 60 };
  const mins = holders('min', d, L).sort((a, b) => (a.r[1] < b.r[1] ? -1 : a.r[1] > b.r[1] ? 1 : a.p.n.localeCompare(b.p.n, 'hu'))), taken = new Set<PostId>(), g = n.government;
  const give = (x: { p: Person; r: Rec }, post: PostId): void => { if (taken.has(post)) return; taken.add(post); const a = get(x.p, 'miniszter', x.r[1], partyOf(x.p)); if (a.id !== pm.id) a.role = 'miniszter'; g.ministers.push({ post, actor: a.id, since: dayOf(x.r[1], startDay), delegated: true, output: 0.5, party: a.party, title: String(x.r[3]) }); };
  const old = !!HISTORIC[scId]?.old;
  for (const [re, posts] of old ? [...POSTMAP, ...POSTMAP_OLD] : POSTMAP) for (const x of mins) if (re.test(String(x.r[3]))) for (const p of posts) give(x, p);
  for (const [post, re] of old ? FALLBACK_OLD : FALLBACK) if (!taken.has(post)) { const x = mins.find((m) => re.test(String(m.r[3]))); if (x) give(x, post); }
  // a többi kormánytag szereplőként, a dokumentált címével
  for (const x of [...mins, ...holders('dpm', d, L)]) { const a = get(x.p, String(x.r[3]), x.r[1], partyOf(x.p)); if (a.role === ROLE_MP) a.role = String(x.r[3]); }
  return true;
}
/** A köztársasági elnök és a főbb közjogi tisztségviselők. */
export function officialsReal(n: Nation, d: string, startDay: number, until: number, fallbackSince: number, list?: Person[]): void {
  const pr = holders('pres', d, list)[0];
  if (pr) { const a = realActor(n, pr.p, d, 'institution', 'köztársasági elnök', null, ISSUE_IDS[0], n.regions[0]?.id ?? '', dayOf(pr.r[1], startDay)); a.fame = Math.max(a.fame, 0.7); n.president = { actor: a.id, since: dayOf(pr.r[1], startDay), until }; }
  void fallbackSince;
  for (const [k, role] of [['cb', 'jegybankelnök'], ['pg', 'legfőbb ügyész'], ['cc', 'az alkotmánybíróság elnöke'], ['sao', 'számvevőszéki elnök']] as const) { const x = holders(k, d, list)[0], a = Object.values(n.actors).find((y) => y.active && y.role === role && !y.q); if (x && a && !Object.values(n.actors).some((y) => y.q === x.p.q)) realize(a, x.p, d, dayOf(x.r[1], startDay)); }
}
