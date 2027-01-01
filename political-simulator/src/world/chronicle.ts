/**
 * A múlt olvasómodellje a világkrónikához: mely évekről mi van a világállapotban (historyOf), és mi volt egy adott évben (worldAt).
 * Tiszta függvények, DOM nélkül. Kizárólag azt adják vissza, amit az állapot vagy a dokumentált idősorok tárolnak: ahol nincs adat, ott `null`
 * áll; a modul nem becsül és nem interpolál. Minden értéknél ott a forrása: `doc` a kezdőnap előtti dokumentált adat, `sim` a szimuláció eredménye.
 *
 * Az évszám jelentése. Lezárt évnél az érték az év végi állapot (a következő január 1-jén rögzített évkönyvsor, illetve a decemberi havi adat);
 * a folyamatban lévő évnél a mai állapot. A besorolást az év összes váltása után kell érteni, ugyanúgy, mint a polity/view.ts: regimeYears számolja.
 */
import type { Chron, Country, ElectionRecord, ElectRec, Nation, Party, World } from './types.ts';
import { ROW } from './data.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { isResidual } from './residual.ts';
import { isNation } from '../usa/util.ts';
import { REGIMES, scores } from '../polity/dims.ts';
import { type Change, changesOf } from '../polity/view.ts';
import { vdemSeries } from '../polity/seed.ts';
import { leaderName, leadParty, rowOf, ybAt, ybYears, type Yearbook, type YbRow, CH, unpackRow } from './yearbook.ts';

export type Src = 'doc' | 'sim';
export interface Val<T> { v: T; src: Src }
/** az adatok fajtái: rezsimtípus, demokráciaindex, a világ évkönyvsorai, a játszott ország kormányai, választásai, havi idősorai, krónikája, pártprofiljai */
export type Kind = 'regime' | 'dem' | 'book' | 'gov' | 'elect' | 'series' | 'chron' | 'ideo';
export interface YearInfo { y: number; src: Src; has: Kind[] }
export interface History {
  /** az első és az utolsó év, amelyről bármilyen adat van */ first: number; last: number;
  /** a szimuláció első éve: ettől minden érték szimulált */ start: number;
  /** a kezdőnap */ startDay: number;
  /** a dokumentált demokráciaindex évei; null, ha a kezdőnap előtti adat nincs */ doc: [number, number] | null;
  /** a világévkönyv évei; null, ha a mentésben nincs (régi mentés, vagy még nem telt le az első év) */ book: [number, number] | null;
  years: YearInfo[];
}
const yr = (day: number): number => ymd(day).y;
/** egy pillanatkép napja január első napjaiban készült: az előző évet zárja */
const closes = (day: number): number => { const t = ymd(day); return t.m === 1 ? t.y - 1 : t.y; };
const docDem = new Map<string, Map<number, number>>();
/** a dokumentált (V-Dem) demokráciaindex évei egy országban; hiányos mutatójú év kimarad */
function docOf(id: string): Map<number, number> {
  let m = docDem.get(id); if (!m) { m = new Map(); for (const r of vdemSeries(id, 9999)) if (!r.v.some((x) => x == null)) m.set(r.y, scores(r.v as number[]).dem); docDem.set(id, m); } return m;
}

// ---------- a világ országai ----------
export type EcoKey = 'growth' | 'infl' | 'unemp' | 'debt' | 'gdppc' | 'sat' | 'stab' | 'pop';
export const ECO_KEYS: EcoKey[] = ['growth', 'infl', 'unemp', 'debt', 'gdppc', 'sat', 'stab', 'pop'];
export interface CountryYear {
  id: string; regime: Val<number> | null; /** az év rezsimváltásai */ changes: Change[]; dem: Val<number> | null;
  /** `real`: a kezdőnapon dokumentált, valós személy */ leader: (Val<string> & { real: boolean }) | null;
  /** a vezető kormánypárt; `none`: a forrás szerint nincs kormányzó párt */ party: Val<{ short: string; color: string } | 'none'> | null;
  eco: Record<EcoKey, Val<number> | null>;
  /** az ország választási archívumának az évre eső sorai; az archívum országonként 30 sort őriz, a régebbiek kieshettek */ elect: ElectRec[];
}
/** A demokráciaindex egy évben: a kezdőév előtt a dokumentált érték, utána a szimuláció évzáró értéke. */
export function demAt(w: World, id: string, y: number): Val<number> | null {
  const P = w.countries[id]?.pol; if (!P) return null; const y0 = yr(w.start);
  if (y < y0) { const v = P.src === 'vdem' && y <= (P.y ?? y0) ? docOf(id).get(y) : undefined; return v === undefined ? null : { v, src: 'doc' }; }
  if (y > yr(w.day)) return null; if (y === yr(w.day)) return { v: scores(P.i).dem, src: 'sim' };
  for (let i = P.ser.length - 1; i >= 0; i--) { const d = P.ser[i][0]; if (d <= w.start) break; const c = closes(d); if (c === y) return { v: scores(P.ser[i].slice(1).map((x) => x / 100)).dem, src: 'sim' }; if (c < y) break; }
  const r = bookRow(w, id, y); return r?.dem == null ? null : { v: r.dem, src: 'sim' }; // a mutatósor 90 évet őriz: a régebbi éveket az évkönyv adja
}
/** A rezsimtípus egy év végén, a kezdő besorolásból és a váltások naplójából; a kezdőnap előttre nincs (a hatfokú besorolás a modellé). */
export function regimeAt(w: World, id: string, y: number): Val<number> | null {
  const P = w.countries[id]?.pol; if (!P || y < yr(w.start) || y > yr(w.day)) return null;
  let r = P.r0; for (const [d, , to] of P.hist) { if (yr(d) > y) break; r = to; } return { v: r, src: 'sim' };
}
const ixOf = new WeakMap<Yearbook, Map<string, number>>();
function bookRow(w: World, id: string, y: number): YbRow | null {
  const B = w.yb, s = B?.r[y - B.y0]; if (!B || !s) return null; let m = ixOf.get(B); if (!m) { m = new Map(B.c.map((c, i) => [c, i])); ixOf.set(B, m); }
  const i = m.get(id); return i === undefined ? null : unpackRow(s, i * CH);
}
const noEco = (): CountryYear['eco'] => Object.fromEntries(ECO_KEYS.map((k) => [k, null])) as CountryYear['eco'];
const ecoOf = (r: YbRow | null): CountryYear['eco'] => { const o = noEco(); if (r) for (const k of ECO_KEYS) { const v = r[k]; if (v !== null) o[k] = { v, src: 'sim' }; } return o; };
/** Egy ország egy évben. */
export function countryAt(w: World, id: string, y: number): CountryYear | null {
  const c: Country | undefined = w.countries[id]; if (!c) return null; const now = yr(w.day), y0 = yr(w.start);
  const o: CountryYear = { id, regime: regimeAt(w, id, y), changes: [], dem: demAt(w, id, y), leader: null, party: null, eco: noEco(), elect: [] };
  if (c.pol?.hist.some((x) => yr(x[0]) === y)) o.changes = changesOf(w, id).filter((x) => yr(x.d) === y);
  o.elect = (w.archive?.[id] ?? []).filter((e) => !e.noday && yr(e.day) === y); if (y < y0 || y > now) return o;
  if (y === now) {
    const L = leaderName(w, c), p = leadParty(w, c); if (L) o.leader = { v: L.name, src: L.real && c.govSince <= w.start ? 'doc' : 'sim', real: L.real };
    o.party = { v: p ? { short: p.short, color: p.color } : 'none', src: 'sim' }; o.eco = ecoOf(rowOf(c)); return o;
  }
  const B = w.yb, at = B ? y - B.y0 : -1; if (!B || at < 0 || !B.r[at]) return o;
  const L = ybAt(B.l[id], at), g = ybAt(B.g[id], at); if (L?.[1]) o.leader = { v: L[1], src: 'sim', real: L[2] === 1 };
  if (g) o.party = { v: g[1] < 0 ? 'none' : { short: B.p[g[1]][0], color: B.p[g[1]][1] }, src: 'sim' }; o.eco = ecoOf(bookRow(w, id, y)); return o;
}
/** Egy ország vezetőinek időrendje az évkönyvből: az évek végén hivatalban lévők (az éven belüli rövid megbízatás nem látszik). Évkönyv nélkül üres. */
export function leadersOf(w: World, id: string): { from: number; name: string; real: boolean; party: { short: string; color: string } | null }[] {
  const B = w.yb, l = B?.l[id]; if (!B || !l) return []; return l.filter((x) => x[1]).map((x) => { const g = ybAt(B.g[id], x[0]); return { from: B.y0 + x[0], name: x[1], real: x[2] === 1, party: g && g[1] >= 0 ? { short: B.p[g[1]][0], color: B.p[g[1]][1] } : null }; });
}
/** Egy mutató évenkénti sora: a dokumentált és a szimulált rész külön, hiányzó évnél nincs pont. */
export function yearLine(w: World, id: string, key: EcoKey | 'dem'): { doc: [number, number][]; sim: [number, number][] } {
  const y0 = yr(w.start), y1 = yr(w.day), doc: [number, number][] = [], sim: [number, number][] = [];
  if (key === 'dem') { for (const y of docOf(id).keys()) if (y < y0) { const v = demAt(w, id, y); if (v) doc.push([y, v.v]); } for (let y = y0; y <= y1; y++) { const v = demAt(w, id, y); if (v) sim.push([y, v.v]); } return { doc, sim }; }
  const c = w.countries[id]; if (!c) return { doc, sim }; for (let y = y0; y < y1; y++) { const v = bookRow(w, id, y)?.[key]; if (v != null) sim.push([y, v]); } const v = rowOf(c)[key]; if (v !== null) sim.push([y1, v]); return { doc, sim };
}
/** Megszűnt külföldi pártok egy évben (az évkönyv névsoraiból); null, ha arra az évre nincs évkönyv. `born`: 0, ha a kezdőnapon már létezett. */
export function endedAbroad(w: World, y: number): { c: string; name: string; born: number }[] | null {
  const B = w.yb; if (!B || !B.r[y - B.y0] || !B.r[y - B.y0 - 1]) return null; return B.e.filter((e) => e[3] === y).map((e) => ({ c: B.c[e[0]], name: e[1], born: e[2] }));
}

// ---------- a játszott ország ----------
/** egy tisztség viselője egy időszakban; `real`: valós személy (undefined: a személy már nincs a nyilvántartásban); `until` null: hivatalban van */
export interface Holder { name: string; real?: boolean; since: number; until: number | null; src: Src }
export interface GovYear { no: number; /** a kormány utolsó miniszterelnöke */ pm: string; /** a kormány miniszterelnökei időrendben (a ciklus közbeni váltásokkal) */ pms: Holder[]; parties: { short: string; color: string }[]; since: number; /** null: hivatalban van */ until: number | null; /** a kormány a kezdőnap előtt alakult: dokumentált */ src: Src; kind?: string }
export interface PartyYear { id: string; name: string; short: string; color: string; src: Src; /** a játékban alakult: a megalakulás napja */ born: number | null; ended: number | null; from?: string; into?: string; support: Val<number> | null; /** profil az év végén (11 dimenzió, 0…1) és a változása az előző év végéhez képest */ ideo: number[] | null; move: number[] | null }
export interface HomeYear {
  govs: GovYear[]; /** a kormányfő és az államfő az év végén; null: nincs tárolt név */ pm: Holder | null; head: Holder | null; /** az év végén élő pártok, támogatottság szerint */ parties: PartyYear[]; /** az év során alakult, illetve megszűnt pártok */ rose: PartyYear[]; gone: PartyYear[];
  elections: ElectionRecord[]; chron: Chron[]; series: Record<string, Val<number>>;
}
const tint = (n: Nation, short: string): string => n.parties.find((p) => p.short === short)?.color ?? '#8a8f98';
/** a krónika saját mondatainak nevei (politics/life.ts): a régen kilépett szereplők törlődnek, a nevük csak a bejegyzés szövegében marad meg */
const GOV_TEXT = /^Megalakult (.+?) kormánya(?:: |$)/, PM_TEXT = /^(.+?) az új kormányfő(?:, elődje (.+))?$/, HEAD_TEXT = /^(.+?) az új (?!kormányfő)/;
const realOf = (n: Nation, id?: string): boolean | undefined => (id && n.actors[id] ? !!n.actors[id].q : undefined);
/** A kormányfők időrendje a krónikából. A lezárt kormányok sora (`nation.govs`) csak az utolsó kormányfőt őrzi, a ciklus közbeni váltást a krónika. */
export function pmList(w: World): Holder[] {
  if (!isNation(w, w.focus)) return []; const n = w.nation, o: Holder[] = [], g0 = n.govs?.[0] ?? (n.government ? { pm: n.actors[n.government.pm]?.name ?? '', actor: n.government.pm, since: n.government.since } : null);
  const put = (name: string, actor: string | undefined, d: number): void => { const l = o[o.length - 1]; if (l?.name === name) return; if (l) l.until = d; o.push({ name, real: realOf(n, actor), since: d, until: null, src: d < w.start ? 'doc' : 'sim' }); };
  const C = (n.chron ?? []).filter((c) => c.kind === 'gov' || c.kind === 'pm'), e0 = C.find((c) => c.kind === 'pm' || c.day !== g0?.since);
  if (g0) { const old = e0?.kind === 'pm' ? PM_TEXT.exec(e0.text)?.[2] : undefined; put(old ?? g0.pm, old ? e0!.actors?.[1] : g0.actor, g0.since); }
  for (const c of C) { const name = (c.kind === 'gov' ? GOV_TEXT : PM_TEXT).exec(c.text)?.[1]; if (name) put(name, c.actors?.[0], c.day); } return o;
}
/** Az államfők időrendje a krónikából; az első a kezdőnapon hivatalban lévő. */
export function headList(w: World): Holder[] {
  if (!isNation(w, w.focus)) return []; const n = w.nation, c0 = w.countries[w.focus], C = (n.chron ?? []).filter((c) => c.kind === 'head' && HEAD_TEXT.test(c.text)), o: Holder[] = [], first = C.length ? (C[0].actors?.[1] && n.actors[C[0].actors[1]]?.name) || (c0.headQ ? c0.head : undefined) : n.actors[n.president.actor]?.name;
  if (first) o.push({ name: first, real: C.length ? realOf(n, C[0].actors?.[1]) ?? !!c0.headQ : realOf(n, n.president.actor), since: C.length ? w.start : Math.min(n.president.since, w.day), until: null, src: 'doc' });
  for (const c of C) { const l = o[o.length - 1], name = HEAD_TEXT.exec(c.text)![1]; if (l?.name === name) continue; if (l) l.until = c.day; o.push({ name, real: realOf(n, c.actors?.[0]), since: c.day, until: null, src: 'sim' }); } return o;
}
/** ki töltötte be a tisztséget egy év végén (a folyó évben: ma) */
export const holderAt = (w: World, l: Holder[], y: number): Holder | null => { const d = Math.min(w.day, dayOf(y, 12, 31)); return l.find((x) => x.since <= d && (x.until === null || x.until > d)) ?? null; };
/** A játszott ország összes kormánya időrendben; az első a kezdőnapon hivatalban lévő, dokumentált kormány. Amerikai játszmában üres: ott a kormányzást a részletes modell viszi. */
export function govList(w: World): GovYear[] {
  if (!isNation(w, w.focus)) return []; const n = w.nation, g = n.government, src = (since: number): Src => (since < w.start ? 'doc' : 'sim'), L = pmList(w), pms = (a: number, b: number | null, name: string): Holder[] => { const l = L.filter((x) => (b === null || x.since < b) && (x.until === null || x.until > a)).map((x) => ({ ...x, since: Math.max(x.since, a), until: b === null ? x.until : Math.min(x.until ?? b, b) })); return l.length ? l : [{ name, since: a, until: b, src: src(a) }]; };
  const o: GovYear[] = (n.govs ?? []).map((x) => ({ no: x.no, pm: x.pm, pms: pms(x.since, x.until, x.pm), parties: x.parties.map((s) => ({ short: s, color: tint(n, s) })), since: x.since, until: x.until, src: src(x.since) }));
  if (g) o.push({ no: g.no, pm: n.actors[g.pm]?.name ?? '', pms: pms(g.since, null, n.actors[g.pm]?.name ?? ''), parties: g.parties.map((id) => n.parties.find((p) => p.id === id)).filter((p): p is Party => !!p).map((p) => ({ short: p.short, color: p.color })), since: g.since, until: null, src: src(g.since), ...(g.kind ? { kind: g.kind } : {}) });
  return o.sort((a, b) => a.since - b.since);
}
export interface PartySpan { p: Party; /** a játékban alakult párt napja; null: a kezdőnapon már működött */ born: number | null; ended: number | null }
/** A játszott ország pártjainak életútja; a gyűjtősorok kimaradnak. */
export function partySpans(w: World): PartySpan[] {
  if (!isNation(w, w.focus)) return []; const n = w.nation, born = new Map<string, number>(), y0 = yr(w.start);
  for (const c of n.chron ?? []) if ((c.kind === 'founded' || c.kind === 'split') && c.party && !born.has(c.party)) born.set(c.party, c.day);
  return n.parties.filter((p) => !isResidual(p) && (p.active || p.ended !== undefined)).map((p) => ({ p, born: born.get(p.id) ?? (p.ideo && p.ideo.hist.length && p.founded > y0 ? p.ideo.hist[0][0] : null), ended: p.active ? null : p.ended ?? null }));
}
/** a havi idősor sorszáma egy év utolsó tárolt hónapjához; −1, ha az évre nincs havi adat. A sorok végét a folyó hónap elseje rögzíti. */
export function monthIx(w: World, y: number): number {
  const len = w.nation.series.v.gdp?.length ?? 0; if (!len) return -1; const t = ymd(w.day), back = y === t.y ? 0 : (t.y - y) * 12 + (t.m - 12), i = len - 1 - back; if (back < 0 || i < 0) return -1;
  return i;
}
/** Egy havi sor évzáró értékei: [év, érték]. */
export function homeLine(w: World, key: string): [number, number][] { const o: [number, number][] = [], v = w.nation.series.v[key]; if (!v || !isNation(w, w.focus)) return o; for (let y = yr(w.start); y <= yr(w.day); y++) { const i = monthIx(w, y); if (i >= 0 && v[i] !== undefined) o.push([y, v[i]]); } return o; }
/** egy párt profilja az év végén: a januári pillanatképből, a folyó évben a mai állapotból; null, ha nincs megőrzött pillanatkép */
function ideoAt(w: World, p: Party, y: number): number[] | null {
  const X = p.ideo; if (!X) return null; if (y === yr(w.day) && p.active) return X.v.slice();
  let b: number[] | null = null; for (const r of X.hist) { const c = closes(r[0]); if (c === y) b = r; if (c > y) break; } return b ? b.slice(1).map((x) => x / 100) : null;
}
export function homeAt(w: World, y: number): HomeYear | null {
  if (!isNation(w, w.focus)) return null; const n = w.nation, y0 = yr(w.start), sim = y >= y0 && y <= yr(w.day), mi = sim ? monthIx(w, y) : -1;
  const row = (s: PartySpan): PartyYear => {
    const v = mi >= 0 ? n.series.v['p:' + s.p.id]?.[mi] : undefined, a = ideoAt(w, s.p, y), b = a ? ideoAt(w, s.p, y - 1) : null, up = s.born === null || yr(s.born) <= y, on = up && (s.ended === null || yr(s.ended) > y);
    return { id: s.p.id, name: s.p.name, short: s.p.short, color: s.p.color, src: s.born === null ? 'doc' : 'sim', born: s.born, ended: s.ended, ...(s.p.from ? { from: s.p.from } : {}), ...(s.p.into ? { into: s.p.into } : {}), support: on && v !== undefined ? { v, src: 'sim' } : null, ideo: a, move: a && b ? a.map((x, i) => x - b[i]) : null };
  };
  const S = sim ? partySpans(w) : [], series: HomeYear['series'] = {};
  if (mi >= 0) for (const k in n.series.v) if (!k.startsWith('p:') && n.series.v[k][mi] !== undefined) series[k] = { v: n.series.v[k][mi], src: 'sim' };
  return {
    govs: govList(w).filter((g) => yr(g.since) <= y && (g.until === null ? y <= yr(w.day) : yr(g.until) >= y)),
    pm: holderAt(w, pmList(w), y), head: holderAt(w, headList(w), y),
    parties: S.filter((s) => (s.born === null || yr(s.born) <= y) && (s.ended === null || yr(s.ended) > y)).map(row).sort((a, b) => (b.support?.v ?? 0) - (a.support?.v ?? 0)),
    rose: S.filter((s) => s.born !== null && yr(s.born) === y).map(row), gone: S.filter((s) => s.ended !== null && yr(s.ended) === y).map(row),
    elections: n.elections.filter((e) => yr(e.day) === y), chron: (n.chron ?? []).filter((c) => yr(c.day) === y), series,
  };
}

// ---------- egy év és a teljes múlt ----------
export interface WorldYear {
  y: number; src: Src; /** a folyamatban lévő év: a mai állapot, nem évzáró */ live: boolean;
  countries: Record<string, CountryYear>; /** szuverén országok száma rezsimtípusonként; null a kezdőév előtt */ counts: number[] | null; /** az év rezsimváltásai a világban */ changes: Change[];
  home: HomeYear | null;
}
const memo = new WeakMap<World, { key: string; m: Map<number, WorldYear> }>();
/** A világ egy évben; null, ha az évről semmilyen adat nincs. Az eredmény a világ változásáig gyorsítótárból jön: a hívó nem módosíthatja. */
export function worldAt(w: World, y: number): WorldYear | null {
  const H = historyOf(w); if (y < H.first || y > H.last) return null; const key = `${w.id}|${w.day}|${w.nation.seq}`; let c = memo.get(w); if (!c || c.key !== key) { c = { key, m: new Map() }; memo.set(w, c); }
  const hit = c.m.get(y); if (hit) return hit;
  const countries: Record<string, CountryYear> = {}, counts = REGIMES.map(() => 0), changes: Change[] = [];
  for (const id of Object.keys(w.countries)) { const q = countryAt(w, id, y)!; countries[id] = q; if (!ROW.get(id)?.sov) continue; if (q.regime) counts[q.regime.v]++; changes.push(...q.changes); }
  changes.sort((a, b) => a.d - b.d || (a.c < b.c ? -1 : 1));
  const o: WorldYear = { y, src: y < H.start ? 'doc' : 'sim', live: y === yr(w.day), countries, counts: y < H.start ? null : counts, changes, home: homeAt(w, y) }; if (c.m.size > 160) c.m.clear(); c.m.set(y, o); return o;
}
const hist = new WeakMap<World, { key: string; h: History }>();
/** Mely évek vannak meg, milyen fajta adatokkal és honnan. */
export function historyOf(w: World): History {
  const key = `${w.id}|${w.day}|${w.yb?.r.length ?? 0}|${w.nation.seq}`, c = hist.get(w); if (c?.key === key) return c.h;
  const start = yr(w.start), last = yr(w.day); let a = Infinity, b = -Infinity;
  for (const x of Object.values(w.countries)) if (x.pol?.src === 'vdem') for (const y of docOf(x.id).keys()) if (y < start && y <= (x.pol.y ?? start)) { if (y < a) a = y; if (y > b) b = y; }
  const doc: [number, number] | null = b >= a ? [a, b] : null, book = ybYears(w), N = isNation(w, w.focus), n = w.nation, G = govList(w), elect = new Set(N ? n.elections.map((e) => yr(e.day)) : []), ch = new Set(N ? (n.chron ?? []).map((e) => yr(e.day)) : []), ideo = new Set<number>();
  if (N) for (const p of n.parties) for (const r of p.ideo?.hist ?? []) ideo.add(closes(r[0])); if (N) ideo.add(last);
  const first = Math.min(doc?.[0] ?? start, start), years: YearInfo[] = [];
  for (let y = first; y <= last; y++) {
    const has: Kind[] = [], sim = y >= start; if (sim) has.push('regime'); if (sim ? y === last || demAny(w, y) : doc && y <= doc[1]) has.push('dem'); if (sim && (y === last || w.yb?.r[y - w.yb.y0])) has.push('book');
    if (G.some((g) => yr(g.since) <= y && (g.until === null || yr(g.until) >= y))) has.push('gov'); if (elect.has(y)) has.push('elect'); if (sim && N && monthIx(w, y) >= 0) has.push('series'); if (ch.has(y)) has.push('chron'); if (sim && ideo.has(y)) has.push('ideo'); years.push({ y, src: sim ? 'sim' : 'doc', has });
  }
  const h: History = { first, last, start, startDay: w.start, doc, book, years }; hist.set(w, { key, h }); return h;
}
const demAny = (w: World, y: number): boolean => !!w.yb?.r[y - w.yb.y0] || Object.values(w.countries).some((c) => c.pol?.ser.some((r) => r[0] > w.start && closes(r[0]) === y));

// ---------- jelölők az idősávhoz ----------
export type MarkKind = 'el' | 'gov' | 'reg' | 'party';
export interface Mark { k: MarkKind; d: number; y: number; t: string; color?: string; src: Src }
/** Az időrend kiemelt pontjai: a játszott ország parlamenti és államfőválasztásai, kormányváltásai, pártalakulásai és -megszűnései, valamint a saját rezsimváltásai. */
export function marksOf(w: World, hu = true): Mark[] {
  const o: Mark[] = [], src = (d: number): Src => (d < w.start ? 'doc' : 'sim'), add = (k: MarkKind, d: number, t: string, color?: string): void => { o.push({ k, d, y: yr(d), t, src: src(d), ...(color ? { color } : {}) }); };
  for (const x of changesOf(w, w.focus)) add('reg', x.d, `${REGIMES[x.from].short} → ${REGIMES[x.to].short}`);
  if (isNation(w, w.focus)) {
    const n = w.nation; for (const e of n.elections) if (e.kind === 'parliament' || e.kind === 'president') add('el', e.day, e.kind === 'parliament' ? (hu ? 'parlamenti választás' : 'parliamentary election') : hu ? 'államfőválasztás' : 'presidential election');
    for (const g of govList(w)) { add('gov', g.since, g.pms[0].name + (hu ? ' kormánya' : ' government') + (g.parties.length ? ': ' + g.parties.map((p) => p.short).join(', ') : ''), g.parties[0]?.color); }
    for (const s of partySpans(w)) { if (s.born !== null) add('party', s.born, (hu ? 'megalakult: ' : 'founded: ') + s.p.short, s.p.color); if (s.ended !== null) add('party', s.ended, (hu ? 'megszűnt: ' : 'ended: ') + s.p.short, s.p.color); }
  } else if (w.us) for (const h of w.us.el.hist) if (h.k === 'pres' || h.k === 'mid') add('el', h.d, h.k === 'pres' ? (hu ? 'elnökválasztás' : 'presidential election') : hu ? 'félidős választás' : 'midterm election');
  return o.sort((a, b) => a.d - b.d);
}
/** A világ rezsimváltásainak száma évente (szuverén országok). */
export function changesPerYear(w: World): Map<number, number> { const o = new Map<number, number>(); for (const c of Object.values(w.countries)) if (ROW.get(c.id)?.sov) for (const x of c.pol?.hist ?? []) { const y = yr(x[0]); o.set(y, (o.get(y) ?? 0) + 1); } return o; }
