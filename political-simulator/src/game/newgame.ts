/** Új játék: világ felépítése forgatókönyvből vagy országválasztásból, játékossal vagy megfigyelőként. */
import { isResidual } from '../world/residual.ts';
import { applyMembership } from '../world/membership.ts';
import type { Mode, World } from '../world/types.ts';
import { initLocal } from '../local/sim.ts';
import { ensureGov } from '../local/gov.ts';
import { createLocalPlayer, type LocalSpec } from '../local/career.ts';
import { leadersAt } from '../people/db.ts';
import { Rng, seedState } from '../core/rng.ts';
import { SCENARIOS } from '../institutions/modules/hungary.ts';
import { applyHistoricRelations, applyHistoricWorld, datedChambers, withHistoric } from '../institutions/modules/hu-history.ts';
import { buildCountries } from '../world/build.ts';
import { buildGenericNation, buildHungary, initialPerf } from '../world/nation.ts';
import { iso, parseDay } from '../core/calendar.ts';
import { ROW } from '../world/data.ts';
import { LEAD_PARTY_SINCE } from '../world/known.ts';
import { createPlayer, type CharacterSpec, type PartySpec } from './player.ts';
import { rngOf } from './context.ts';
import { DATA_VERSION } from '../data/version.ts';
import { initIntl } from '../diplomacy/index.ts';
import { seedRivals } from '../diplomacy/seed.ts';
import { partyPull, stepSociety } from '../society/model.ts';
import { POLICY } from '../gov/policies.ts';
import { ensurePolity } from '../polity/seed.ts';
import { scores } from '../polity/dims.ts';
import { dlog } from '../core/dmath.ts';
import { bestIssue, pledgesFor } from '../politics/campaign.ts';
import { nameScope, usPort } from '../usa/util.ts';
import type { FicOpts } from '../usa/fiction-types.ts';

export interface Sandbox { startYear?: number; parties?: { id: string; support?: number; color?: string; name?: string; short?: string }[]; eco?: Partial<Record<'growth' | 'infl' | 'unemp' | 'debt' | 'deficit' | 'rate' | 'trust' | 'human' | 'health' | 'infra', number>>; policy?: Record<string, number>; electoral?: Partial<World['nation']['electoral']>; events?: number; drift?: number }
export interface NewGame { seed: string; mode: Mode; scenario?: string; country: string; startDay?: number; character?: CharacterSpec; party?: PartySpec; /** helyi pálya (Magyarország): a település sorszáma és a jelölő párt vagy 'FUGG' */ local?: LocalSpec; sandbox?: Sandbox; events?: number; /** az Egyesült Államok mély modellje (src/usa); csak támogatott kezdőnapon épül fel, máskor a beállításnak nincs hatása. Amerikai játszmában a `character` mező nem hat: a játékos a `us` parancs `start` műveletével lép be */ us?: boolean; /** választható kitalált település a mély modellben (bekapcsolja a mély modellt is) */ fic?: FicOpts }
export const FORMAT = 3;

/** A kormányt vezető párt megszakítás nélküli kormányzásának kezdete azokon a kezdőpontokon, ahol ez korábbi, mint a hivatalban lévő kabinet beiktatása:
 *  a Medgyessy-kormány 2002. május 27-én, a második Orbán-kormány 2010. május 29-én lépett hivatalba. */
const LEAD_SINCE: Record<string, [string, string]> = { 'hu-2006-06': ['MSZP', '2002-05-27'], 'hu-2014-06': ['FIDESZ', '2010-05-29'], 'hu-2018-05': ['FIDESZ', '2010-05-29'], 'hu-2022-05': ['FIDESZ', '2010-05-29'], 'hu-2026-01': ['FIDESZ', '2010-05-29'] };
export function newGame(o: NewGame): World {
  { const h = withHistoric(o.country === 'HUN' ? o.scenario : undefined, () => newGame(o)); if (h) return h; } // történelmi kezdőpont (1990–2014): ugyanez az út, a kezdőpont a hívás idejére kerül a listába
  const sc = o.country === 'HUN' ? SCENARIOS.find((s) => s.id === o.scenario) ?? SCENARIOS[0] : null, start = sc ? parseDay(sc.start) : o.startDay ?? parseDay('2027-01-01');
  // ha nem a magyar kezdőpont a játszott világ, Magyarország sora a kezdőnapra érvényes magyar kezdőpont választásából és kormányából épül (a játszott Magyarországot a buildHungary építi ugyanebből)
  const b = new Rng(seedState(o.seed + '/build')); const countries = buildCountries(b, start, sc ? {} : datedChambers(iso(start))), c = countries[o.country]; if (!c) throw new Error('Ismeretlen ország: ' + o.country);
  nameScope(null); const deep = !!(o.us || o.fic) && usPort().supported(start), row = deep && o.country === 'USA' ? structuredClone(c) : null; // mély modellel játszott USA: a `w.nation` alvó váz, a világ a sértetlen országsort látja
  const nation = sc ? buildHungary(c, sc, b, start) : buildGenericNation(c, b, start);
  // a világ dokumentált állam- és kormányfői a kezdőnapon (a saját ország általános modulja még kitalált szereplőkkel indul)
  const named = (x: World['countries'][string]): void => { const L = leadersAt(x.id, iso(start)), p = L.hog ?? L.hos; if (p && !(x.id === o.country && x.leader)) { x.leader = p.n; x.leaderQ = p.q; const act = L.hog ? L.hogActing : L.hosActing; if (act) x.leaderActing = act; if (L.hog ? L.hogDoubt : L.hosDoubt) x.leaderDoubt = true; } if (L.hos && L.hos !== p) { x.head = L.hos.n; x.headQ = L.hos.q; if (L.hosActing) x.headActing = L.hosActing; if (L.hosDoubt) x.headDoubt = true; } };
  for (const x of Object.values(countries)) if (x.id !== o.country || sc) named(x);
  applyMembership(countries, iso(start));
  applyHistoricWorld(countries, iso(start));
  const orgs: World['orgs'] = {}; for (const x of Object.values(countries)) for (const g of x.orgs) (orgs[g] ??= []).push(x.id);
  const w: World = { format: FORMAT, dataVersion: DATA_VERSION, seed: o.seed, mode: o.mode, scenario: sc?.id ?? 'world-2027', id: hash(o.seed + iso(start) + o.country), parent: null, day: start, start, rng: {}, focus: o.country, countries, nation, player: null, rel: {}, treaties: [], orgs, global: { energy: 0, cycle: 0, tech: 0.0005, temp: 0, trade: 1, tension: 0.35 }, wars: [], commands: [], settings: { drift: o.sandbox?.drift ?? 1, events: o.sandbox?.events ?? o.events ?? 1, difficulty: 1 } };
  const n = w.nation; for (const x of Object.values(countries)) for (const s of x.shocks) s.from = start;
  // dokumentált kiinduló tény: mióta vezeti megszakítás nélkül ugyanaz a párt a kormányt (a kormányzás kopása ebből számol, nem az éppen hivatalban lévő kabinet beiktatásától)
  { const since = sc && LEAD_SINCE[sc.id]; if (since && n.government?.parties[0] === since[0] && parseDay(since[1]) < start) n.effect.leadSince = parseDay(since[1]); }
  // ugyanez a többi országban: a dokumentált táblázat a párt rövid nevével azonosít, és csak a kabinet megalakulásánál korábbi dátum számít
  { const since = sc ? undefined : LEAD_PARTY_SINCE[o.country], g = n.government, lead = g && n.parties.find((p) => p.id === g.parties[0]); if (since && g && lead?.short === since[0] && parseDay(since[1]) < g.since) n.effect.leadSince = parseDay(since[1]); }
  // dokumentált kiinduló tény: a 2022. február 24-én kezdődött háború a kezdőnapok mindegyikén tartott (kivéve 2018)
  if (start >= parseDay('2022-02-24') && o.country !== 'UKR' && o.country !== 'RUS') { w.wars.push({ a: 'RUS', b: 'UKR', since: parseDay('2022-02-24'), intensity: 0.7 }); w.rel['RUS|UKR'] = -100; w.global.tension = 0.5; }
  w.trust0 = Object.fromEntries(Object.values(w.countries).map((c) => [c.id, Math.round(c.eco.trust * 1e4) / 1e4])); // a kétoldalú viszonyok kiindulópontja a kezdőnapi állapotból számol
  initIntl(w); // nemzetközi kapcsolatok: a kezdőnapon érvényes dokumentált szankciók, megállapodások, tagjelöltek
  initLocal(w);
  if (o.sandbox) applySandbox(w, o.sandbox);
  initialPerf(c, n); const r = rngOf(w, 'setup'), pull = new Map(n.parties.map((p) => [p.id, partyPull(n, p.id)]));
  for (const p of n.parties) { p.focusIssue = bestIssue(w, p, r); n.effect['sup0:' + p.id] = Math.max(0.01, n.support[p.id] ?? 0.01); for (const q of n.parties) if (q !== p) p.relations[q.id] = r.n(0, 10); const L = n.actors[p.leader]; if (L) L.approval = 34 + 34 * Math.min(1, (n.support[p.id] ?? 0) * 1.3) + r.n(0, 4); }
  applyHistoricRelations(n.parties, sc?.id);
  for (const p of n.parties) if (!isResidual(p)) pledgesFor(w, p, r, n.government?.parties.includes(p.id) ? 4 : 3);
  // a vezetők kezdő népszerűsége ne mozdítsa el a dokumentált kiinduló arányokat
  for (const p of n.parties) { const d = partyPull(n, p.id) - pull.get(p.id)!; for (const x of n.cons) if (x.base[p.id] !== undefined) x.base[p.id] -= d; }
  ensurePolity(w); n.democracy = scores(c.pol!.i).dem; // intézményi mutatók és pártprofilok a kezdőnapon (dokumentált adatból, ahol van)
  n.series.from = start; stepSociety(w, r, 0.001); ensureGov(w);
  if (row) { named(row); applyMembership({ USA: row }, iso(start)); applyHistoricWorld({ USA: row }, iso(start)); for (const s of row.shocks) s.from = start; for (const k of Object.keys(o.sandbox?.eco ?? {}) as (keyof NonNullable<Sandbox['eco']>)[]) row.eco[k] = c.eco[k]; if (o.sandbox?.eco) { row.eco.inflExp = c.eco.inflExp; row.eco.nairu = c.eco.nairu; } countries.USA = row; seedRivals(w, (a, b) => a === 'USA' || b === 'USA'); w.trust0.USA = Math.round(row.eco.trust * 1e4) / 1e4; }
  if (deep) usPort().initUs(w, o.fic ? { fic: o.fic } : undefined);
  if (o.character && o.mode !== 'observer' && !row) { if (o.local && o.country === 'HUN') createLocalPlayer(w, o.character, o.local); else createPlayer(w, o.character, o.party ?? {}); }
  return w;
}
export function applySandbox(w: World, s: Sandbox): void {
  const n = w.nation, e = w.countries[w.focus].eco;
  for (const [k, v] of Object.entries(s.eco ?? {})) if (Number.isFinite(v)) { (e as unknown as Record<string, number>)[k] = v as number; const b = k + '0'; if (b in n.effect) n.effect[b] = v as number; if (k === 'infl') e.inflExp = 0.6 * (v as number) + 0.4 * e.target; if (k === 'unemp') e.nairu = (v as number) * 0.98; }
  for (const [k, v] of Object.entries(s.policy ?? {})) { const p = POLICY.get(k); if (p) n.policy[k] = Math.min(p.max, Math.max(p.min, v)); }
  if (s.electoral) { Object.assign(n.electoral, s.electoral); w.countries[w.focus].inst.electoral = n.electoral; }
  for (const x of s.parties ?? []) { const p = n.parties.find((q) => q.id === x.id); if (!p) continue; if (x.color) p.color = x.color; if (x.name) p.name = x.name; if (x.short) p.short = x.short; if (x.support !== undefined) { const d = dlog(Math.max(0.002, x.support) / Math.max(0.002, n.support[p.id] ?? 0.002)); for (const c of n.cons) c.base[p.id] = Math.max(-12, Math.min(6, (c.base[p.id] ?? -6) + d)); } }
  stepSociety(w, rngOf(w, 'setup'), 0.001);
}
const hash = (s: string): string => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return 'v' + h.toString(36); };
export const countryName = (id: string): string => ROW.get(id)?.hu ?? id;
