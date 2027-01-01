/**
 * Pártok összevonása a homokozóban: a kijelöltekből egyetlen párt lesz.
 * Minden körzetben pontosan összeadódik a tagpártok szavazótábora, a többi párt aránya nem változik.
 * A korábbi választások eredményei érintetlenek; az `allianceOf` alapján az összehasonlítások a tagpártok együttes számaihoz mérnek.
 */
import { isResidual } from '../world/residual.ts';
import type { Nation, Party, PartyId, World } from '../world/types.ts';
import { renameBloc } from '../local/sim.ts';
import { actor, because, inGov, isPlayerParty, news, party, seatsOf } from '../game/context.ts';
import { activeParties, calibrate, looseness, refreshSupport, tally } from '../society/model.ts';
import { clamp, dexp, dlog } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { pct, TheW, theW } from '../i18n/hungarian.ts';

export interface MergeSpec { ids: PartyId[]; /** ennek az elnöke vezeti az új pártot; a játékos pártja mindig elsőbbséget kap */ lead?: PartyId; name?: string; short?: string; color?: string }

/** Az összevonható pártok; a gyűjtősorok (egyéb, függetlenek, nemzetiségek) nem szervezetek. */
export const mergeable = (n: Nation): Party[] => n.parties.filter((p) => p.active && !isResidual(p));

export function mergeParties(w: World, s: MergeSpec): { ok: boolean; text: string } {
  const n = w.nation, free = mergeable(n), ps = free.filter((p) => (s.ids ?? []).includes(p.id)).sort((a, b) => (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0));
  if (ps.length < 2) return { ok: false, text: 'Legalább két pártot jelölj ki.' };
  if (ps.length === free.length) return { ok: false, text: 'Legalább egy pártnak kívül kell maradnia, különben nem lenne kivel versenyezni.' };
  const a = ps.find((p) => isPlayerParty(w, p.id)) ?? ps.find((p) => p.id === s.lead) ?? ps[0], K = a.id, gone = ps.filter((p) => p !== a), out = new Set(gone.map((p) => p.id)), all = new Set(ps.map((p) => p.id));
  const to = (x: PartyId): PartyId => (out.has(x) ? K : x), uniq = <T>(l: T[]): T[] => [...new Set(l)], shorts = ps.map((p) => p.short);
  /** a kijelölt pártok értékeit az új párt neve alatt adja össze */
  const gather = (o: Record<PartyId, number>): void => { let v = 0, has = false; for (const id of all) if (o[id] !== undefined) { v += o[id]; has = true; delete o[id]; } if (has) o[K] = v; };
  const swap = (o: Record<string, unknown> | undefined): void => { if (o) for (const k of Object.keys(o)) if (typeof o[k] === 'string' && out.has(o[k] as string)) o[k] = K; };

  // 1. a megőrzendő arányok körzetenként
  const live = activeParties(n), t0 = tally(n, live, 'list'), W = ps.reduce((q, p) => q + t0.national[p.id], 0), wt = new Map(ps.map((p) => [p.id, t0.national[p.id] / W])), mean = (f: (p: Party) => number): number => ps.reduce((q, p) => q + wt.get(p.id)! * f(p), 0);
  const goal: Record<string, Record<PartyId, number>> = {}; n.cons.forEach((c, ci) => { const g: Record<PartyId, number> = {}; live.forEach((p, i) => { g[to(p)] = (g[to(p)] ?? 0) + t0.cons[ci][i]; }); goal[c.id] = g; });

  // 2. az új párt szervezete
  const factions = ps.map((p) => ({ name: `a volt ${p.short}`, share: Math.round(wt.get(p.id)! * 1000) / 1000, issue: p.focusIssue, loyalty: p === a ? 0.8 : 0.6, head: p.leader }));
  a.org = mean((p) => p.org); a.credibility = mean((p) => p.credibility); a.cohesion = clamp(mean((p) => p.cohesion) - 0.04 * gone.length, 0.3, 0.9);
  a.members = ps.reduce((q, p) => q + p.members, 0); a.funds = ps.reduce((q, p) => q + p.funds, 0); a.factions = factions; a.founded = ymd(w.day).y; a.real = false; a.threshold = n.electoral.threshold;
  a.allianceOf = uniq([...(a.allianceOf ?? []), ...gone.flatMap((p) => [p.id, ...(p.allianceOf ?? [])])]);
  for (const x of gone.flatMap((p) => p.pledges)) if (x.state === 'open' && !a.pledges.some((y) => y.policy === x.policy && y.state === 'open') && a.pledges.filter((y) => y.state === 'open').length < 10) a.pledges.push({ ...x });
  a.pollMemory = Array.from({ length: Math.max(...ps.map((p) => p.pollMemory.length)) }, (_, i) => Math.round(ps.reduce((q, p) => q + (p.pollMemory.at(-1 - i) ?? 0), 0) * 1000) / 1000).reverse();
  for (const q of n.parties) if (q.active && !all.has(q.id)) { q.relations[K] = mean((p) => q.relations[p.id] ?? 0); a.relations[q.id] = mean((p) => p.relations[q.id] ?? 0); for (const id of out) delete q.relations[id]; } for (const id of out) delete a.relations[id];
  a.name = (s.name ?? '').trim().slice(0, 50) || shorts.join(' – ').slice(0, 80); a.short = (s.short ?? '').trim().slice(0, 16) || (shorts.join('–').length <= 16 ? shorts.join('–') : a.short); if (/^#[0-9a-f]{6}$/i.test(s.color ?? '')) a.color = s.color!;
  for (const p of gone) { p.active = false; p.into = K; because(w, 'party:' + p.id, ['a játékos döntése: pártok összevonása (homokozó mód)', `az összevont párt: ${a.name}; a tagpártok szavazótábora körzetenként összeadódik`], 2); }

  // 3. képviselők, politikusok, helyi vezetők
  for (const m of n.mps) m.party = to(m.party);
  for (const c of n.cons) { if (c.mp) c.mp.party = to(c.mp.party); c.base[K] = Math.max(...ps.map((p) => c.base[p.id] ?? -6)); for (const id of out) delete c.base[id]; }
  for (const x of Object.values(n.actors)) if (x.party && out.has(x.party)) { x.party = K; if (x.role === 'pártelnök') x.role = 'alelnök'; else if (x.role === 'frakcióvezető' || x.role === 'pártigazgató') x.role = 'szakpolitikus'; }
  for (const x of n.regions) if (x.head) x.head.party = to(x.head.party);
  for (const [k, v] of Object.entries(n.localControl)) n.localControl[k] = to(v); if (w.local) renameBloc(w.local, to);

  // 4. kormány, kormányalakítás, törvényhozás
  const g = n.government; if (g) { g.parties = uniq(g.parties.map(to)); for (const m of g.ministers) if (m.party) m.party = to(m.party); for (const x of g.agreement) x.party = to(x.party); }
  const f = n.formation; if (f) { const ok = ps.map((p) => f.offers[p.id]).filter((x) => x?.accepted); f.formateur = to(f.formateur); f.partners = uniq(f.partners.map(to)).filter((x) => x !== f.formateur); for (const id of all) delete f.offers[id]; if (ok.length && f.formateur !== K) f.offers[K] = { ...ok[0], party: K, posts: uniq(ok.flatMap((x) => x.posts)), policies: ok.flatMap((x) => x.policies) }; }
  for (const b of n.bills) if (!['law', 'rejected', 'withdrawn'].includes(b.stage)) { b.by = to(b.by); for (const id of all) if (id !== K || !isPlayerParty(w, K)) delete b.lines[id]; const d = b.payload?.deals as Record<PartyId, number> | undefined; if (d) gather(d);
    const v = b.votes?.byParty; if (v && [...all].some((id) => v[id])) { const s: [number, number, number] = [0, 0, 0]; for (const id of all) { const x = v[id]; if (x) { s[0] += x[0]; s[1] += x[1]; s[2] += x[2]; delete v[id]; } } v[K] = s; } }

  // 5. kampány, felmérések, idősorok
  const C = n.campaign; if (C) { const pl = ps.map((p) => C.plans[p.id]).find((x) => x); if (!C.plans[K] && pl) C.plans[K] = pl; for (const id of out) delete C.plans[id]; gather(C.spent); for (const b of Object.values(C.boost)) { const v = mean((p) => b[p.id] ?? 0); for (const id of out) delete b[id]; b[K] = v; } }
  for (const x of n.polls) gather(x.shares);
  const S = ps.map((p) => n.series.v['p:' + p.id] ?? []); n.series.v['p:' + K] = Array.from({ length: Math.max(...S.map((v) => v.length)) }, (_, i) => Math.round(S.reduce((q, v) => q + (v[i] ?? 0), 0) * 1e4) / 1e4);
  for (const pre of ['sup0:', 'sup:', 'postal:']) { const l = ps.map((p) => n.effect[pre + p.id]).filter((x) => x !== undefined); for (const id of out) delete n.effect[pre + id]; if (l.length) n.effect[pre + K] = l.reduce((x, y) => x + y, 0); }

  // 6. folyamatban lévő ügyek: ami a tagpártok egymás közti alkuja vagy megszűnt pártvezetése volt, tárgytalanná vált
  const dead = new Set<string>();
  for (const t of n.threads) if (!t.over) {
    const mine = ['a', 'b', 'p', 'party'].some((k) => all.has(String(t.data[k])));
    if ((mine && ['alliance', 'coalition', 'coalitiontalk'].includes(t.kind)) || (t.kind === 'leadership' && out.has(String(t.data.party)))) { t.over = true; dead.add(t.id); continue; }
    swap(t.data); if (t.data.rival === K) delete t.data.rival;
  }
  n.situations = n.situations.filter((x) => !dead.has(x.thread));
  for (const x of n.situations) { if (x.office.startsWith('party:')) x.office = 'party:' + to(x.office.slice(6)); for (const o of x.options) for (const e of o.fx) { swap(e); swap(e.data as Record<string, unknown> | undefined); } }
  n.schedule = n.schedule.filter((x) => !(x.what === 'stepdown' && out.has(String(x.data?.party)))); for (const x of n.schedule) swap(x.data);
  n.schedule = n.schedule.filter((x) => !(x.what === 'noconfidence' && inGov(n, String(x.data?.by))));

  // 7. a szavazótábor illesztése, hogy minden körzetben a tagpártok összege jöjjön ki
  for (const q of n.groups) { q.aff[K] = dlog(mean((p) => dexp(q.aff[p.id] ?? 0))); if (q.home) { q.home[K] = mean((p) => q.home![p.id] ?? 0); for (const id of out) delete q.home[id]; } for (const id of out) delete q.aff[id]; } // a közös párt társadalmi bázisa a tagpártoké együtt
  for (const id of out) delete n.support[id];
  // kevesebb és nagyobb tábor mellett a választók ritkábban váltanak pártot, ugyanazzal a szabállyal, mint a kétpárti országokban
  const after: Record<PartyId, number> = {}; for (const [id, v] of Object.entries(t0.national)) after[to(id)] = (after[to(id)] ?? 0) + v;
  n.effect.loose = Math.max(0.2, (n.effect.loose ?? 1) * looseness(Object.values(after)) / looseness(Object.values(t0.national)));
  calibrate(n, {}, goal); refreshSupport(w);

  const L = actor(n, a.leader);
  news(w, { topic: 'party', w: 0.9, title: `Egyesült ${shorts.length} párt: megalakult ${theW(a.short)}`, body: `Közös pártban folytatja: ${shorts.join(', ')}. ${L ? `Az elnök ${L.name}.` : ''}`, actors: L ? [L.id] : [], tone: 0.2 });
  if (isPlayerParty(w, K)) w.player!.log.push({ day: w.day, text: `Pártegyesülés: ${shorts.join(', ')} → ${a.short}.` });
  return { ok: true, text: `${TheW(a.short)} megalakult: ${pct(n.support[K])} támogatottság, ${seatsOf(n, K)} képviselő.` };
}

/** A párt és minden beleolvadt tagpárt azonosítója. */
export const kin = (n: Nation, id: PartyId): PartyId[] => [id, ...(party(n, id)?.allianceOf ?? [])];
/** A felsorolt pártok együttes értéke; ha egyikük sem szerepel, `undefined`. */
export const together = (o: Record<PartyId, number>, ids: PartyId[]): number | undefined => { const l = ids.filter((q) => o[q] !== undefined); return l.length ? l.reduce((s, q) => s + o[q], 0) : undefined; };
/** A párt és akik a megadott napig beleolvadtak, a beolvadtak korábbi beolvadtjaival együtt: a homokozó összevonásai (`allianceOf`) és a szimuláció saját egyesülései (`into`, events/kinds.ts: mergeInto). */
function joined(n: Nation, id: PartyId, day: number, o: Set<PartyId> = new Set([id])): Set<PartyId> {
  for (const q of [...(party(n, id)?.allianceOf ?? []), ...n.parties.flatMap((p) => (p.into === id && !p.active && p.ended !== undefined && p.ended <= day ? [p.id] : []))]) if (!o.has(q)) { o.add(q); joined(n, q, day, o); }
  return o;
}
/** Akik a `now` választásra már a párt részei voltak: aki ott még önállóan indult, az nem számít ide. */
export const members = (n: Nation, now: { day: number; list: Record<PartyId, number>; seats?: Record<PartyId, number> }, id: PartyId): PartyId[] => [...joined(n, id, now.day)].filter((q) => q === id || (now.list[q] === undefined && !now.seats?.[q] && (party(n, q)?.ended ?? now.day) <= now.day));
type Past = { list: Record<PartyId, number>; seats: Record<PartyId, number> };
/**
 * Mely pártok akkori eredménye adja együtt a párt korábbi értékét a `was` jegyzőkönyvben. Üres, ha nincs mihez mérni: a befogadó párt akkor még nem indult, ezért a beolvadt párt
 * (sokszor dokumentált) eredménye nem kerülhet az ő neve alá; az a saját nevén, külön sorban marad. A homokozó közös pártja kivétel: az maga a tagpártok uniója, akármelyikük azonosítóját viszi tovább.
 */
export function counted(n: Nation, now: Parameters<typeof members>[1], was: Past, id: PartyId): PartyId[] {
  const l = members(n, now, id).filter((q) => was.list[q] !== undefined || !!was.seats[q]);
  return l.includes(id) || (party(n, id)?.allianceOf ?? []).some((q) => l.includes(q)) ? l : [];
}
/** A `now` választásig beolvadt pártok, és hogy most melyik párt része mindegyik. Láncban a végső befogadó. */
export function heirs(n: Nation, now: Parameters<typeof members>[1]): Map<PartyId, PartyId> {
  const o = new Map<PartyId, PartyId>(), into = new Set(n.parties.flatMap((p) => p.into ?? []));
  for (const p of n.parties) if (p.allianceOf || into.has(p.id)) { const m = members(n, now, p.id); for (const q of m) if (q !== p.id && (!o.has(q) || m.includes(o.get(q)!))) o.set(q, p.id); }
  return o;
}
