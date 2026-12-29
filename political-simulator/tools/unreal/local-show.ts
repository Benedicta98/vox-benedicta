/**
 * Az önkormányzati választás éjszakája az Unreal-stúdió számára.
 *
 * A kimenet a stúdióhíd szerződését követi (format: gps-studio, version: 1; a szerződés a claude/unreal-integracio ág
 * political-simulator-unreal/bridge/src/contract.ts fájlja). A mezők neve és egysége ugyanaz, mint az országgyűlési
 * választási műsorban, a jelentésük az önkormányzati választáshoz igazodik (lásd a LocalShow leírását); kind: 'local-election-night'.
 *
 * A mondatokat és a grafikák adatait ugyanaz a LocalDesk adja, amely a böngészős adást, a számokat ugyanaz a LocalNight:
 * minden megszólalás (cue) ahhoz a feldolgozottsághoz tartozik, amelyet az ugyanarra az időpontra eső képkocka (frame) mutat.
 * A motort csak olvassa. Politikus nem szólal meg; a hivatalban maradt valós személyt csak akkor nevezi meg, ha adat igazolja.
 *
 *   node tools/unreal/local-show.ts [mag] [forgatókönyv] [kimenet.json] [nevek-nelkul]
 *   (a negyedik paraméterrel a kiadásban egyetlen valós személy neve sem szerepel)
 */
import fs from 'node:fs';
import { iso, ymd } from '../../src/core/calendar.ts';
import { newGame, type NewGame } from '../../src/game/newgame.ts';
import { tick } from '../../src/game/tick.ts';
import { COUNTIES, COUNTY_OF, ROWS, center, fullName } from '../../src/local/data.ts';
import { baseDoc, blocColor, blocName, docTurnout } from '../../src/local/sim.ts';
import { LocalDesk } from '../../src/tv/local-desk.ts';
import { CHANNEL, type Cast, type Gfx, type Line } from '../../src/tv/rundown.ts';
import type { ElectionRecord, World } from '../../src/world/types.ts';

export const FORMAT = 'gps-studio', VERSION = 1;
export type DataStatus = 'simulated' | 'documented' | 'test';
export interface Source { engine: string; scenario: string; seed: string; status: DataStatus; label: string; note: string }
export interface PartyInfo { id: string; name: string; short: string; color: string }
export interface SeatInfo { id: string; name: string; region: string; town: string; lon: number; lat: number; previous: string }
export interface Person { name: string; role: string; sex: 'f' | 'm'; age: number; host: boolean; partyId: string }
export interface Row { partyId: string; share: number; seats: number; delta: number }
export type Screen = 'title' | 'cards' | 'bars' | 'seats' | 'map' | 'watch' | 'quote' | 'line';
export interface Card { label: string; value: string; note: string }
/** counted: a feldolgozottság a megszólalás pillanatában; a mondat és a hozzá tartozó grafika ebből az állásból készült */
export interface Cue { t: number; dur: number; speaker: number; text: string; lowerName: string; lowerRole: string; screen: Screen; title: string; sub: string; cards: Card[]; fullscreen: boolean; camera: string; place: 'studio' | 'hq'; counted: number }
/** egy nagyobb település eldőlt polgármester-választása; shown: a képernyőre írható név (a meg nem erősített valós név helyett körülírás) */
export interface LocalCall { t: number; seatId: string; partyId: string; margin: number; flip: boolean; kept: boolean; shown: string; share: number }
export interface CapitalFrame { counted: number; called: boolean; rows: { partyId: string; share: number }[]; seats: { partyId: string; seats: number }[] }
/** pillanatkép: rows = megválasztott polgármesterek jelölő szerint (seats = darab, share = az eldőlt székek aránya) */
export interface LocalFrame { t: number; counted: number; calledSeats: number; leader: string; majority: string; rows: Row[]; mayorsDone: number; townsDone: number; districtsDone: number; flips: number; countiesFinal: number; capital: CapitalFrame | null }
export interface CountyResult { id: string; name: string; size: number; seats: { partyId: string; seats: number }[]; /** az az időpont (mp), amelytől a közgyűlés összetétele végleges; a térkép ettől kezdve színezhető */ finalAt: number; /** az élen holtverseny van-e (az első két lista ugyanannyi helyet szerzett) */ tied: boolean }
/**
 * Önkormányzati választási műsor. Az országgyűlési műsor mezőinek itteni jelentése:
 *  - parties: jelölő szervezetek és tömbök (a független és a helyi szervezet is);
 *  - constituencies: a tízezer lakos fölötti települések és a fővárosi kerületek (ezek polgármester-választását mondja be a műsor);
 *  - seatsTotal: a megválasztandó polgármesterek száma; seatsMajority és seatsTwoThirds itt nem értelmezett (0);
 *  - frames[].rows és result: megválasztott polgármesterek jelölő szerint; calls: a nagyobb települések eldőlt választásai;
 *  - units: a grafikák feliratai, hogy a stúdió ne „mandátumot” írjon polgármesteri székre;
 *  - previous.rows csak akkor van, ha az előző önkormányzati választás is a játékban zajlott (a hivatalos előzményből a részvétel szerepel).
 */
export interface LocalShow {
  format: typeof FORMAT; version: number; kind: 'local-election-night'; source: Source;
  channel: string; title: string; date: string; duration: number; /** a számlálás hossza másodpercben: a feldolgozottság állása a t időpontban a t / count arányhoz tartozik */ count: number;
  electorate: number; turnout: number; threshold: number; seatsTotal: number; seatsMajority: number; seatsTwoThirds: number;
  units: { seats: string; rows: string; calls: string };
  parties: PartyInfo[]; constituencies: SeatInfo[]; previous: { date: string; status: DataStatus; turnout: number; rows: Row[] };
  cast: Person[]; frames: LocalFrame[]; calls: LocalCall[]; cues: Cue[]; ticker: string[]; result: Row[];
  capital: { name: string; named: boolean; partyId: string; share: number; rows: { partyId: string; share: number }[]; seats: { partyId: string; seats: number }[] } | null;
  counties: CountyResult[];
}

const r4 = (x: number): number => Math.round(x * 1e4) / 1e4, r2 = (x: number): number => Math.round(x * 100) / 100;
/** ennyi karakter hangzik el másodpercenként a magyar bemondói tempóban (a híd értéke) */
export const SPEECH = 14.5;
const seatId = (i: number): string => `${ROWS[i].m}-${ROWS[i].t}`;

/** A megadott kezdőállapotból addig futtatja a motort, amíg önkormányzati választást nem tart. */
export function simulateLocal(o: Partial<NewGame> = {}): { w: World; e: ElectionRecord } {
  const w = newGame({ seed: 'onk-este', mode: 'observer', scenario: 'hu-2026-12', country: 'HUN', ...o });
  const find = (): ElectionRecord | undefined => w.nation.elections.find((e) => e.kind === 'local' && e.simulated && w.local?.kind === 'sim' && w.local.day === e.day);
  for (let i = 0; i < 2600 && !find(); i++) tick(w);
  const e = find(); if (!e) throw new Error('A szimuláció nem jutott el önkormányzati választásig.'); return { w, e };
}
const sourceOf = (w: World): Source => ({ engine: 'political-simulator', scenario: w.scenario, seed: w.seed, status: 'simulated', label: 'SZIMULÁCIÓ', note: 'Szimulált önkormányzati választás. Nem előrejelzés és nem valós eredmény.' });
const personOf = (c: Cast): Person => ({ name: c.name, role: c.role, sex: c.sex ? 'f' : 'm', age: c.age, host: !!c.host, partyId: '' });
const pc = (v: number): string => `${(v * 100).toFixed(1).replace('.', ',')}%`;

function screenOf(g: Gfx | undefined, last: Screen): { screen: Screen; title: string; sub: string; cards: Card[] } {
  if (!g) return { screen: last, title: '', sub: '', cards: [] };
  switch (g.k) {
    case 'title': return { screen: 'title', title: g.title, sub: g.sub ?? '', cards: [] };
    case 'head': return { screen: 'title', title: g.title, sub: g.date, cards: [] };
    case 'cards': return { screen: 'cards', title: g.title, sub: '', cards: g.rows.map(([label, value, note]) => ({ label, value, note })) };
    case 'quote': return { screen: 'quote', title: g.name, sub: g.role, cards: [{ label: g.name, value: g.text, note: g.role }] };
    // a sávok és a helyek kész adatokkal érkeznek: a kártyák pontosan azt mutatják, amit a mondat állít;
    // az önkormányzati műsor darabszámos sávjai mindig polgármesteri székek (a testületi helyek a 'seats' grafikán érkeznek)
    case 'bars': return { screen: 'bars', title: g.title, sub: g.note ?? '', cards: g.rows.slice(0, 6).map(([a, , v]) => ({ label: a, value: g.unit === '%' ? pc(v) : String(v), note: g.unit === '%' ? '' : g.unit === 'mandátum' ? 'polgármester' : g.unit })) };
    case 'seats': return { screen: 'seats', title: g.title, sub: g.note ?? '', cards: g.rows.slice(0, 8).map(([a, , v]) => ({ label: a, value: String(v), note: 'mandátum' })) };
    case 'map': return { screen: 'map', title: g.title, sub: g.note ?? '', cards: g.legend.slice(0, 8).map(([label, , k]) => ({ label, value: String(k), note: 'vármegye' })) };
    case 'line': return { screen: 'line', title: g.title, sub: g.note ?? '', cards: [] };
    case 'live': return { screen: g.mode, title: '', sub: '', cards: [] };
    default: return { screen: 'title', title: g.title, sub: '', cards: [] };
  }
}
/** kameraajánlás, a híd szabályával: nyitás nagytotálban, teljes képernyős grafika alatt a fal, egyébként a beszélő */
function cameraFor(l: Line, i: number, prev: string): string {
  if (i === 0) return 'CAM_CRANE';
  const pool = l.full ? ['CAM_WALL', 'CAM_WIDE'] : l.to !== undefined ? ['CAM_TWO', 'CAM_ANALYST'] : l.who === 1 ? ['CAM_ANALYST', 'CAM_TWO'] : i % 4 === 3 ? ['CAM_JIB', 'CAM_ANCHOR'] : ['CAM_ANCHOR', 'CAM_CLOSE'];
  return pool.find((c) => c !== prev) ?? pool[0];
}

export interface LocalShowOptions { /** a számlálás hossza másodpercben; alapérték: a műsor saját hossza */ count?: number; step?: number; /** 'none': valós személy neve sehol nem szerepel (a hivatalban maradt polgármesterek helyett általános megfogalmazás); alapérték: az adattal igazolt, hivatalban maradt polgármester neve elhangzik */ names?: 'documented' | 'none' }
export function buildLocalShow(w: World, e: ElectionRecord, o: LocalShowOptions = {}): LocalShow {
  const n = w.nation, desk = new LocalDesk(w, e, { real: o.names !== 'none' }), N = desk.N; if (!N.ok || !w.local) throw new Error('Ehhez a választáshoz nincs részletes önkormányzati eredmény.');
  const st = w.local, count = o.count ?? desk.prog.dur ?? 330, step = o.step ?? 1, prog = (t: number): number => Math.min(1, Math.max(0, t / count));
  const ids = new Set<string>(), note = (b: string): void => { if (b) ids.add(b); };
  const rowsOf = (m: Record<string, number>, prev?: Record<string, number>, prevAll = 0): Row[] => { const all = Object.values(m).reduce((a, b) => a + b, 0) || 1; return Object.entries(m).map(([b, k]) => { note(b); return { partyId: b, share: r4(k / all), seats: k, delta: prev && prevAll ? r4(k / all - (prev[b] ?? 0) / prevAll) : 0 }; }).sort((a, b) => b.seats - a.seats || (a.partyId < b.partyId ? -1 : 1)); };
  const old = st.log.length > 1 ? st.log[st.log.length - 2] : null, B = baseDoc(w), oldAll = old ? Object.values(old.mayors).reduce((a, b) => a + b, 0) : 0;
  // megszólalások: a mondat pillanatában érvényes állásból
  const cues: Cue[] = []; let t = 3, last: Screen = 'title', cam = '';
  for (let i = 0; i < 600; i++) {
    const l = desk.next(prog(t)); if (!l) break;
    const g = screenOf(l.g, last), dur = r2(Math.max(2.4, l.text.length / SPEECH + 0.7)), who = desk.prog.cast[l.who]; last = g.screen; cam = cameraFor(l, i, cam);
    cues.push({ t: r2(t), dur, speaker: l.who, text: l.text, lowerName: l.lower?.[0] ?? who?.name ?? '', lowerRole: l.lower?.[1] ?? who?.role ?? '', ...g, fullscreen: !!l.full, camera: cam, place: 'studio', counted: r4(N.view(prog(t)).counted) }); t += dur;
  }
  const end = Math.max(Math.ceil(count), Math.ceil(t + 2)), frames: LocalFrame[] = [], calls: LocalCall[] = [], seen = new Set<number>();
  const finalAt: Record<string, number> = {};
  for (let x = 0; x <= end + 1e-6; x += step) {
    const p = prog(x), S = N.view(p), rows = rowsOf(S.mayors, old?.mayors, oldAll), C = S.capital; for (const c of S.counties) if (c.final && finalAt[c.m] === undefined) finalAt[c.m] = r2(x);
    for (const i of S.called) if (!seen.has(i)) { seen.add(i); const R = N.race(i, 1), b = st.mayor[i]; note(b); calls.push({ t: r2(x), seatId: seatId(i), partyId: b, margin: r4(((R.c[0]?.[1] ?? 0) - (R.c[1]?.[1] ?? 0)) / 1000), flip: N.isFlip(i), kept: N.kept(i), shown: N.named(i) ? N.name(i) : 'a hivatalban lévő polgármester', share: r4((R.c[0]?.[1] ?? 0) / 1000) }); }
    frames.push({ t: r2(x), counted: r4(S.counted), calledSeats: S.townsDone, leader: S.done ? rows[0]?.partyId ?? '' : '', majority: '', rows, mayorsDone: S.done, townsDone: S.townsDone, districtsDone: S.districtsDone, flips: S.flips.length, countiesFinal: S.counties.filter((c) => c.final).length,
      capital: C ? { counted: r4(C.p), called: C.called, rows: C.c.map(([b, v]) => { note(b); return { partyId: b, share: r4(v / 1000) }; }), seats: (C.seats ?? []).map(([b, k]) => { note(b); return { partyId: b, seats: k }; }) } : null });
  }
  const F = N.view(1), cap = st.capital, capRace = F.capital?.c ?? [];
  const counties: CountyResult[] = COUNTIES.filter((c) => c.m !== '01').map((c) => ({ id: c.m, name: c.n, size: (st.counties[c.m] ?? []).reduce((a, x) => a + x[1], 0), seats: (st.counties[c.m] ?? []).map(([b, k]) => { note(b); return { partyId: b, seats: k }; }), finalAt: finalAt[c.m] ?? r2(count), tied: (st.counties[c.m]?.[1]?.[1] ?? -1) === (st.counties[c.m]?.[0]?.[1] ?? 0) }));
  const towns: SeatInfo[] = N.mixed.map((i) => { const r = ROWS[i], [lon, lat] = center(i), pb = N.prev(i); note(pb); return { id: seatId(i), name: fullName(r), region: r.m === '01' ? 'Budapest' : COUNTY_OF.get(r.m)?.n ?? '', town: r.n, lon: r4(lon), lat: r4(lat), previous: pb }; });
  const result = rowsOf(F.mayors, old?.mayors, oldAll), prevRows = old ? rowsOf(old.mayors) : [];
  const parties: PartyInfo[] = [...ids].sort().map((b) => ({ id: b, name: blocName(n, b), short: blocName(n, b), color: blocColor(n, b) }));
  return {
    format: FORMAT, version: VERSION, kind: 'local-election-night', source: sourceOf(w), channel: CHANNEL, title: desk.prog.title, date: iso(e.day), duration: end, count,
    electorate: ROWS.reduce((a, r) => a + r.v, 0), turnout: r4(e.turnout), threshold: 0, seatsTotal: F.total, seatsMajority: 0, seatsTwoThirds: 0,
    units: { seats: 'polgármester', rows: 'jelölő szervezet', calls: 'település' },
    parties, constituencies: towns,
    previous: old ? { date: iso(old.day), status: 'simulated', turnout: r4(old.turnout), rows: prevRows } : { date: B ? `${B.year}` : '', status: B ? 'documented' : 'test', turnout: B ? r4(docTurnout(B.year)) : 0, rows: [] },
    cast: desk.prog.cast.map(personOf), frames, calls, cues, ticker: desk.prog.ticker, result,
    capital: cap ? { name: N.capNamed ? cap.name : 'a hivatalban lévő főpolgármester', named: N.capNamed, partyId: cap.bloc, share: r4(cap.share / 1000), rows: capRace.map(([b, v]) => ({ partyId: b, share: r4(v / 1000) })), seats: cap.seats.map(([b, k]) => ({ partyId: b, seats: k })) } : null,
    counties,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [seed, scenario, out, names] = process.argv.slice(2), { w, e } = simulateLocal({ ...(seed ? { seed } : {}), ...(scenario ? { scenario: scenario as NewGame['scenario'] } : {}) }), s = buildLocalShow(w, e, { names: names === 'nevek-nelkul' ? 'none' : 'documented' }), file = out ?? 'show_local_night.json';
  fs.writeFileSync(file, JSON.stringify(s));
  console.log(`${file}: ${s.title}, ${s.date} (${ymd(e.day).y}); ${s.cues.length} megszólalás, ${s.frames.length} képkocka, ${s.calls.length} eldőlt nagyobb település, ${s.duration} másodperc, ${(fs.statSync(file).size / 1024).toFixed(0)} kB.`);
}
