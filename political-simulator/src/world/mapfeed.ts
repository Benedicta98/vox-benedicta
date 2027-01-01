/**
 * Térképre tehető események: a motor saját bejegyzéseiből válogat, semmit nem talál ki és semmit nem ír vissza a világba.
 * Minden esemény egy meglévő bejegyzés (hír, napló, krónika, válság, csúcstalálkozó, választási sor) hivatkozása a motor saját címével; `recordOf` az azonosítóból
 * visszakeresi a bejegyzést. A hely pontosan olyan részletes, mint a bejegyzésé: ország, a játszott ország régiója, magyar település vagy országok köre.
 * Ami a motor naplóiból már kiesett (a hírek és a naplók korlátosak), az itt sincs meg; amihez a motor nem ír helyet vagy címet, az kimarad.
 */
import type { Crisis, IntlLog, News, World } from './types.ts';
import { ROW } from './data.ts';
import { weightOf } from './diplomacy.ts';

export type MapCat = 'economy' | 'government' | 'movement' | 'reform' | 'disaster' | 'infrastructure' | 'cooperation' | 'conflict';
export const MAP_CATS: readonly MapCat[] = ['disaster', 'conflict', 'economy', 'government', 'reform', 'movement', 'infrastructure', 'cooperation'];
/** Hely, a bejegyzés részletességével. `pair`: két ország közti ügy; `group`: a bejegyzésben felsorolt országok; `state`, `county`: amerikai tagállam, illetve megye (modulok adják). */
export type Place = { k: 'country'; c: string } | { k: 'region'; c: string; r: string; geo: string[] } | { k: 'town'; key: string } | { k: 'state'; st: string } | { k: 'county'; i: number }
  | { k: 'pair'; a: string; b: string } | { k: 'group'; c: string[] };
/** `kind`: a motor eseményfajtája; `w`: súly 0…1; `news`: a hozzá tartozó hír azonosítója, ha van; `turn`: az ország kormánya vagy rendszertípusa megváltozott */
export interface MapEvent { id: string; day: number; cat: MapCat; kind: string; place: Place; w: number; title: string; news?: string; turn?: 1 }

/** a politikai rendszer naplójának (Polity.log) fajtái; a kimaradók (új pártok, bizalmi mutató, dokumentált bejegyzés) nem tartoznak egyik térképi csoportba sem */
const POL: Record<string, MapCat> = {
  recess: 'economy', stab: 'economy', stabok: 'economy', stabfail: 'economy',
  reshuffle: 'government', succ: 'government', throne: 'government', palace: 'government', coup: 'government', crisis: 'government', purge: 'government', thaw: 'government', plot: 'government',
  disputed: 'government', breakthrough: 'government', founding: 'government', chamber: 'government', annul: 'government', restore: 'government', defect: 'government',
  up: 'reform', down: 'reform', reform: 'reform', reformc: 'reform', conref: 'reform', conch: 'reform', confail: 'reform', 'drive-': 'reform', 'drive+': 'reform', consol: 'reform',
  opening: 'reform', pressed: 'reform', pact: 'reform', emergency: 'reform', concede: 'reform', reverse: 'reform', resume: 'reform', harden: 'reform', republic: 'reform', restoration: 'reform', theocracy: 'reform',
  protest: 'movement', revolt: 'movement', crack: 'movement',
};
const POL_TURN = new Set(['up', 'down', 'succ', 'palace', 'coup', 'throne', 'restore', 'revolt', 'republic', 'restoration', 'theocracy', 'conch']);
/** a belpolitikai eseményszálak (events/kinds.ts) fajtái */
const THREAD: Record<string, MapCat> = { disaster: 'disaster', protest: 'movement', strike: 'movement', newparty: 'movement', investment: 'infrastructure', layoffs: 'economy', bankstress: 'economy', energyshock: 'economy', referendum: 'reform', summit: 'cooperation', dispute: 'conflict', neighbour: 'conflict' };
const CHRON_TURN = new Set(['gov', 'govfall', 'pm', 'head']);
const CHRON = new Set([...CHRON_TURN, 'election', 'snap', 'coalition']);
const INTL: Partial<Record<IntlLog['k'], MapCat>> = { dispute: 'conflict', sanction: 'conflict', un: 'conflict', pact: 'cooperation', coop: 'cooperation', eu: 'cooperation', org: 'cooperation' };
/** a háborúk híreinek kezdete (world/diplomacy.ts: conflicts); a hírben csak az egyik fél áll külön mezőben, a másik a motor címében */
const WAR = /^(Fegyveres konfliktus|Harcok |Fegyverszünet|Elhallgattak a fegyverek)/;
const PROJECT = /^(Elindult|Elkészült): /;

const uniq = (l: (string | undefined)[], w: World): string[] => [...new Set(l)].filter((c): c is string => !!c && !!w.countries[c]);
/** helymegjelölés az érintett országok listájából; `arc`: két országnál a kettő közti ügy */
function among(w: World, l: (string | undefined)[], arc: boolean): Place | null {
  const c = uniq(l, w); return !c.length ? null : c.length === 1 ? { k: 'country', c: c[0] } : c.length === 2 && arc ? { k: 'pair', a: c[0], b: c[1] } : { k: 'group', c };
}
/** a hely kulcsa: az azonos helyű események egy jelbe kerülnek */
export const placeKey = (p: Place): string => (p.k === 'country' ? p.c : p.k === 'region' ? `${p.c}/${p.r}` : p.k === 'town' ? 't:' + p.key : p.k === 'state' ? 's:' + p.st : p.k === 'county' ? 'c:' + p.i : p.k === 'pair' ? [p.a, p.b].sort().join('|') : p.c.join('+'));
/** sorszám az azonos napú és fajtájú bejegyzések között (a naplóknak nincs saját azonosítójuk); időszakra szűrt listán is ugyanaz, mert a kulcsban benne van a nap */
function numbered<T>(l: readonly T[], key: (x: T) => string): [T, string][] { const n = new Map<string, number>(); return l.map((x) => { const k = key(x), i = n.get(k) ?? 0; n.set(k, i + 1); return [x, `${k}:${i}`]; }); }

const K = {
  pol: (e: { d: number; k: string }) => `${e.d}:${e.k}`, chron: (e: { day: number; kind: string }) => `${e.day}:${e.kind}`, intl: (e: IntlLog) => `${e.day}:${e.k}`, town: (e: { day: number }) => String(e.day), summit: (e: { day: number; f: string }) => `${e.day}:${e.f}`,
};

/** A [from, to] napok térképre tehető eseményei, a legfrissebb elöl. A kezdőnap előtti és kezdőnapi (dokumentált) tételek kimaradnak: itt minden esemény szimulált. */
export function mapEvents(w: World, from: number, to: number): MapEvent[] {
  const lo = Math.max(from, w.start + 1), n = w.nation, out: MapEvent[] = [], on = (d: number): boolean => d >= lo && d <= to;
  const byDay = new Map<string, News[]>(), at = (d: number, c: string): News[] => byDay.get(`${d}|${c}`) ?? [];
  for (const x of n.news) if (on(x.day)) { const k = `${x.day}|${x.country ?? w.focus}`, l = byDay.get(k); if (l) l.push(x); else byDay.set(k, [x]); }
  const titled = (d: number, c: string, t: string): News | undefined => at(d, c).find((x) => x.title === t), size = (c: string): number => (c === w.focus ? 0.6 : weightOf(w, c));
  const put = (e: Omit<MapEvent, 'news' | 'turn'>, news?: News, turn = false): void => { out.push({ ...e, w: Math.max(0.05, Math.min(1, e.w)), ...(news ? { news: news.id } : {}), ...(turn ? { turn: 1 as const } : {}) }); };

  // a játszott ország eseményszálai: szálanként a legsúlyosabb hír (azonos súlynál a legkorábbi)
  const main = new Map<string, News>();
  for (const x of n.news) if (on(x.day) && typeof x.data?.kind === 'string' && THREAD[x.data.kind]) { const k = x.thread ?? x.id, o = main.get(k); if (!o || x.w > o.w) main.set(k, x); }
  for (const x of main.values()) {
    const kind = x.data!.kind as string, R = x.region ? n.regions.find((r) => r.id === x.region) : undefined, two = kind === 'summit' || kind === 'dispute' || kind === 'neighbour', c = x.country && w.countries[x.country] ? x.country : w.focus;
    put({ id: 'news:' + x.id, day: x.day, cat: THREAD[kind], kind, place: R ? { k: 'region', c: w.focus, r: R.id, geo: R.geo } : two && c !== w.focus ? { k: 'pair', a: w.focus, b: c } : { k: 'country', c }, w: x.w, title: x.title }, x);
  }
  // háború kezdete és vége
  for (const x of n.news) if (on(x.day) && x.topic === 'world' && x.country && WAR.test(x.title)) {
    /* a motor a hír országát írja előre; az ő neve előbb kikerül, mert egy másik ország nevét is tartalmazhatja (Dél-Szudán, Egyenlítői-Guinea) */ const rest = x.title.replace(ROW.get(x.country)?.hu ?? '\0', ''), other = Object.keys(w.countries).filter((c) => c !== x.country && rest.includes(ROW.get(c)?.hu ?? '\0')).sort((a, b) => ROW.get(b)!.hu.length - ROW.get(a)!.hu.length)[0], p = among(w, [x.country, other], true);
    if (p) put({ id: 'news:' + x.id, day: x.day, cat: 'conflict', kind: 'war', place: p, w: x.w, title: x.title }, x);
  }
  // a játszott ország politikai krónikája
  for (const [e, k] of numbered((n.chron ?? []).filter((e) => on(e.day)), K.chron)) if (CHRON.has(e.kind)) put({ id: 'chron:' + k, day: e.day, cat: 'government', kind: e.kind, place: { k: 'country', c: w.focus }, w: CHRON_TURN.has(e.kind) || e.kind === 'election' ? 0.92 : 0.6, title: e.text }, undefined, CHRON_TURN.has(e.kind));
  // országok: politikai rendszer, kormányfők és államfők, választások
  for (const [id, c] of Object.entries(w.countries)) {
    const place: Place = { k: 'country', c: id }, own = new Set<string>();
    for (const [e, k] of numbered((c.pol?.log ?? []).filter((e) => on(e.d)), K.pol)) { own.add(e.t); const cat = POL[e.k]; if (!cat) continue; const x = titled(e.d, id, e.t); put({ id: `pol:${id}:${k}`, day: e.d, cat, kind: e.k, place, w: x?.w ?? size(id) * 0.7, title: e.t }, x, POL_TURN.has(e.k)); }
    for (const [e, k] of numbered((c.elite?.log ?? []).filter((e) => on(e.d)), K.pol)) { own.add(e.t); if (e.k !== 'hog' && e.k !== 'head') continue; const x = titled(e.d, id, e.t); put({ id: `elite:${id}:${k}`, day: e.d, cat: 'government', kind: e.k, place, w: x?.w ?? size(id) * 0.8, title: e.t }, x, true); }
    for (const r of w.archive?.[id] ?? []) {
      if (!r.sim || r.kind === 'upper' || !on(r.day)) continue; // a választási sornak nincs saját címe: a választásról írt hír címe áll mellette; hír nélkül nem kerül a térképre
      const x = at(r.day, id).find((q) => q.topic === 'world' && !q.data && !own.has(q.title) && !WAR.test(q.title)); if (x) put({ id: `archive:${id}:${r.day}:${r.kind}`, day: r.day, cat: 'government', kind: 'election', place, w: x.w, title: x.title }, x, c.govSince === r.day);
    }
  }
  // nemzetközi napló, válságok, csúcstalálkozók
  const I = w.intl; if (I) {
    const near = (x: Crisis, l: IntlLog): boolean => l.k === 'crisis' && l.day === x.day && !!l.c && (x.c === undefined || x.c === 'EU' ? !!x.b && l.c.includes(x.b) : l.c.includes(x.c));
    const news = (e: IntlLog, c?: string[]): News | undefined => { for (const q of [...(c ?? []), w.focus]) { const x = titled(e.day, q, e.text); if (x) return x; } return undefined; };
    for (const x of I.crises) { if (!on(x.day)) continue; const p = among(w, [x.c, x.b], true), l = I.log.find((q) => near(x, q)); if (p && l) put({ id: 'crisis:' + x.id, day: x.day, cat: 'economy', kind: x.kind, place: p, w: l.w, title: l.text }, news(l, l.c)); }
    for (const [e, k] of numbered(I.log.filter((e) => on(e.day)), K.intl)) {
      const cat = INTL[e.k]; if (!cat || !e.c) continue; const p = among(w, e.c, e.k !== 'eu'); if (!p) continue;
      put({ id: 'intl:' + k, day: e.day, cat: e.k === 'eu' && /szankció/i.test(e.text) ? 'conflict' : cat, kind: e.k, place: p, w: e.w, title: e.text }, news(e, e.c));
    }
    for (const [s, k] of numbered(I.summits.filter((s) => on(s.day)), K.summit)) { if (!s.host || !w.countries[s.host]) continue; const l = I.log.find((q) => q.k === 'summit' && q.day === s.day && q.text.endsWith(': ' + s.topic)); if (l) put({ id: 'summit:' + k, day: s.day, cat: 'cooperation', kind: 'summit', place: { k: 'country', c: s.host }, w: l.w, title: l.text }, news(l, [s.host])); }
  }
  // magyar települések beruházásai
  for (const [key, g] of Object.entries(w.local?.gov ?? {})) for (const [e, k] of numbered(g.log.filter((e) => on(e.day)), K.town)) if (PROJECT.test(e.text)) put({ id: `town:${key}:${k}`, day: e.day, cat: 'infrastructure', kind: 'project', place: { k: 'town', key }, w: key === 'bp' ? 0.5 : 0.24, title: e.text });
  return tidy(out);
}
/** Ugyanaz az ügy több naplóban is szerepelhet (hír, rendszernapló, személyi krónika): helyenként, csoportonként és naponként egy marad, a hírrel is rendelkező, súlyosabb. A legfrissebb elöl. */
export function tidy(l: MapEvent[]): MapEvent[] {
  const best = new Map<string, MapEvent>(), rank = (e: MapEvent): number => e.w + (e.news ? 1 : 0);
  for (const e of l) {
    const k = `${e.cat}|${placeKey(e.place)}|${e.day}${e.place.k === 'town' ? e.id : ''}`, o = best.get(k); if (!o) { best.set(k, e); continue; }
    const [a, b] = rank(e) > rank(o) ? [e, o] : [o, e]; best.set(k, b.turn && !a.turn ? { ...a, turn: 1 } : a);
  }
  return [...best.values()].sort((a, b) => b.day - a.day || b.w - a.w || (a.id < b.id ? -1 : 1));
}

/** Az esemény mögötti bejegyzés a világállapotban; null, ha a motor már nem őrzi. */
export function recordOf(w: World, id: string): unknown {
  const i = id.indexOf(':'), src = id.slice(0, i), rest = id.slice(i + 1), sub = (): [string, string] => { const j = rest.indexOf(':'); return [rest.slice(0, j), rest.slice(j + 1)]; };
  const find = <T>(l: readonly T[] | undefined, key: (x: T) => string, k: string): T | null => numbered(l ?? [], key).find((x) => x[1] === k)?.[0] ?? null;
  switch (src) {
    case 'news': return w.nation.news.find((x) => x.id === rest) ?? null;
    case 'chron': return find(w.nation.chron, K.chron, rest);
    case 'pol': { const [c, k] = sub(); return find(w.countries[c]?.pol?.log, K.pol, k); }
    case 'elite': { const [c, k] = sub(); return find(w.countries[c]?.elite?.log, K.pol, k); }
    case 'archive': { const [c, d, k] = rest.split(':'); return w.archive?.[c]?.find((r) => r.sim && r.day === +d && r.kind === k) ?? null; }
    case 'crisis': return w.intl?.crises.find((x) => x.id === rest) ?? null;
    case 'intl': return find(w.intl?.log, K.intl, rest);
    case 'summit': return find(w.intl?.summits, K.summit, rest);
    case 'town': { const [key, k] = sub(); return find(w.local?.gov?.[key]?.log, K.town, k); }
    default: return null;
  }
}
/** a hír szövege (az okokkal), ha az eseményhez hír is tartozik */
export const newsOf = (w: World, e: MapEvent): News | null => (e.news ? w.nation.news.find((x) => x.id === e.news) ?? null : null);
