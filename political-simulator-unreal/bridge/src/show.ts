/** A meglévő motor állapotából készít választási műsort. A motort csak olvassa, semmit sem ír vissza. */
import { iso } from '../../../political-simulator/src/core/calendar.ts';
import { newGame, type NewGame } from '../../../political-simulator/src/game/newgame.ts';
import { tick } from '../../../political-simulator/src/game/tick.ts';
import { nightState } from '../../../political-simulator/src/politics/election.ts';
import { CHANNEL, NightDesk, tickerOf, type Cast, type Gfx, type Line } from '../../../political-simulator/src/tv/rundown.ts';
import type { ElectionRecord, Nation, World } from '../../../political-simulator/src/world/types.ts';
import { FORMAT, VERSION, type Call, type Card, type Cue, type Frame, type PartyInfo, type Person, type Row, type Screen, type Show, type Source, type State } from './contract.ts';

const r4 = (x: number): number => Math.round(x * 1e4) / 1e4, r2 = (x: number): number => Math.round(x * 100) / 100;
const smooth = (x: number): number => x * x * (3 - 2 * x);
/** ennyi karakter hangzik el másodpercenként a magyar bemondói tempóban */
export const SPEECH = 14.5;

/**
 * A bemutató magja. Nem ízlés szerint választottuk: az este-1…este-48 magok közül ez adta a legszorosabb végeredményt
 * (96–96 mandátum, egyik pártnak sincs többsége), így a bemutató egyik valós pártot sem mutatja győztesnek.
 */
export const DEMO_SEED = 'este-4';
/** Alapesetben a 2026. decemberi kezdőállapotból indul, így a választás egy jövőbeli, kitalált este – nem keverhető össze egy megtörténttel. */
export function simulate(o: Partial<NewGame> = {}): { w: World; e: ElectionRecord } {
  const w = newGame({ seed: DEMO_SEED, mode: 'observer', scenario: 'hu-2026-12', country: 'HUN', ...o }), n = w.nation;
  const find = (): ElectionRecord | undefined => n.elections.find((e) => e.kind === 'parliament' && e.simulated);
  for (let i = 0; i < 2600 && !find(); i++) tick(w);
  const e = find(); if (!e) throw new Error('A szimuláció nem jutott el országgyűlési választásig.'); return { w, e };
}
export const sourceOf = (w: World, status: Source['status'] = 'simulated'): Source => ({
  engine: 'political-simulator', scenario: w.scenario, seed: w.seed, status,
  label: status === 'simulated' ? 'SZIMULÁCIÓ' : status === 'test' ? 'TESZTADAT' : 'HIVATALOS ADAT',
  note: status === 'simulated' ? 'Szimulált választás. Nem előrejelzés és nem valós eredmény.' : status === 'test' ? 'Kitalált tesztadat a képernyők ellenőrzéséhez.' : 'Dokumentált eredmény.',
});
const partiesOf = (n: Nation, es: (ElectionRecord | undefined)[]): PartyInfo[] => {
  const m = new Map<string, PartyInfo>(); for (const p of n.parties) m.set(p.id, { id: p.id, name: p.name, short: p.short, color: p.color });
  for (const e of es) for (const [id, [short, color]] of Object.entries(e?.names ?? {})) if (!m.has(id)) m.set(id, { id, name: short, short, color }); return [...m.values()];
};
const rowsOf = (list: Record<string, number>, seats: Record<string, number>, prev?: Record<string, number>): Row[] =>
  [...new Set([...Object.keys(list), ...Object.keys(seats)])].map((id) => ({ partyId: id, share: r4(list[id] ?? 0), seats: seats[id] ?? 0, delta: prev && prev[id] !== undefined ? r4((list[id] ?? 0) - prev[id]) : 0 })).sort((a, b) => b.seats - a.seats || b.share - a.share || (a.partyId < b.partyId ? -1 : 1));
const personOf = (n: Nation, c: Cast): Person => ({ name: c.name, role: c.role, sex: c.sex ? 'f' : 'm', age: c.age, host: !!c.host, partyId: (c.actor && n.actors[c.actor]?.party) || '' });

function screenOf(g: Gfx | undefined, last: Screen): { screen: Screen; title: string; sub: string; cards: Card[] } {
  if (!g) return { screen: last, title: '', sub: '', cards: [] };
  switch (g.k) {
    case 'title': case 'head': return { screen: 'title', title: g.title, sub: (g.k === 'title' ? g.sub : g.date) ?? '', cards: [] };
    case 'cards': return { screen: 'cards', title: g.title, sub: '', cards: g.rows.map(([label, value, note]) => ({ label, value, note })) };
    case 'quote': return { screen: 'quote', title: g.name, sub: g.role, cards: [{ label: g.name, value: g.text, note: g.role }] };
    // az előző választás vagy egy felmérés sorai: kártyaként is olvashatók, a jelen eredménnyel nem keverhetők
    case 'bars': return { screen: 'cards', title: g.title, sub: g.note ?? '', cards: g.rows.slice(0, 5).map(([a, , v]) => ({ label: a, value: g.unit === '%' ? `${(v * 100).toFixed(1).replace('.', ',')}%` : String(v), note: '' })) };
    case 'seats': return { screen: 'cards', title: g.title, sub: g.note ?? '', cards: g.rows.slice(0, 5).map(([a, , v]) => ({ label: a, value: String(v), note: 'mandátum' })) };
    case 'live': return { screen: g.mode, title: '', sub: '', cards: [] };
    case 'map': return { screen: 'map', title: g.title, sub: g.note ?? '', cards: [] };
    case 'line': return { screen: 'line', title: g.title, sub: g.note ?? '', cards: [] };
    default: return { screen: 'title', title: 'title' in g ? g.title : '', sub: '', cards: [] };
  }
}
/** kameraajánlás: nyitás nagytotálban, teljes képernyős grafika alatt a fal, egyébként a beszélő; két egyforma vágás nem követi egymást */
function cameraFor(l: Line, i: number, prev: string): string {
  if (l.set === 'hq') return 'CAM_HQ'; if (i === 0) return 'CAM_CRANE';
  const pool = l.full ? ['CAM_WALL', 'CAM_WIDE'] : l.to !== undefined ? ['CAM_TWO', 'CAM_ANALYST'] : l.who === 1 ? ['CAM_ANALYST', 'CAM_TWO'] : i % 4 === 3 ? ['CAM_JIB', 'CAM_ANCHOR'] : ['CAM_ANCHOR', 'CAM_CLOSE'];
  return pool.find((c) => c !== prev) ?? pool[0];
}

export interface ShowOptions { duration?: number; step?: number; status?: Source['status'] }
export function buildShow(w: World, e: ElectionRecord, o: ShowOptions = {}): Show {
  const n = w.nation, duration = o.duration ?? 180, step = o.step ?? 0.5, desk = new NightDesk(w, e), before = [...n.elections].filter((x) => x.kind === 'parliament' && x.day < e.day).pop();
  const total = Object.values(e.seats).reduce((a, b) => a + b, 0), maj = Math.floor(total / 2) + 1, count = duration * 0.86;
  /** a számlálás a műsoridő 86%-ánál ér véget, hogy a végeredményre és a búcsúra is maradjon idő */
  const prog = (t: number): number => Math.min(1, t / count);
  const top = Object.values(e.seats).sort((a, b) => b - a), tie = top[0] === top[1];
  const cues: Cue[] = []; let t = 3, last: Screen = 'title', cam = '';
  for (let i = 0; i < 400; i++) {
    const p = prog(t), l = desk.next(p); if (!l) break;
    // holtversenynél nincs győztes: a motor győztes- és vesztesmondatai ilyenkor nem igazak, ezért kimaradnak
    if (tie && (l.set === 'hq' || /gratulált a győztesnek|elismerte a vereséget|tanulnak az eredményből/.test(l.text) || l.text.startsWith('Figyelemre méltó, hogy a listán'))) continue;
    const g = screenOf(l.g, last), dur = r2(Math.max(2.4, l.text.length / SPEECH + 0.7)); last = g.screen; cam = cameraFor(l, i, cam);
    const who = l.set === 'hq' ? desk.winner() : desk.prog.cast[l.who];
    cues.push({ t: r2(t), dur, speaker: l.set === 'hq' ? 2 : l.who, text: l.text, lowerName: l.lower?.[0] ?? who?.name ?? '', lowerRole: l.lower?.[1] ?? who?.role ?? '', ...g, fullscreen: !!l.full, camera: cam, place: l.set === 'hq' ? 'hq' : 'studio' }); t += dur;
  }
  const end = Math.max(duration, Math.ceil(t + 2)), frames: Frame[] = [], calls: Call[] = [], seen = new Map<string, string>(); let majority = '';
  for (let x = 0; x <= end + 1e-6; x += step) {
    const s = nightState(n, e, prog(x)), rows = rowsOf(s.list, s.seats, before?.list), lead = [...rows].sort((a, b) => b.share - a.share)[0];
    for (const [id, p] of Object.entries(s.called)) if (seen.get(id) !== p) { const sh = Object.values(e.shares?.[id] ?? {}).sort((a, b) => b - a), was = before?.winners?.[id] ?? ''; seen.set(id, p); calls.push({ t: r2(x), seatId: id, partyId: p, margin: r4((sh[0] ?? 0) - (sh[1] ?? 0)), flip: !!was && was !== p }); }
    if (!majority) majority = rows.find((q) => q.seats >= maj)?.partyId ?? '';
    frames.push({ t: r2(x), counted: r4(s.counted), calledSeats: Object.keys(s.called).length, leader: s.counted > 0 ? lead?.partyId ?? '' : '', majority, rows });
  }
  const win = desk.winner(), cast = desk.prog.cast.map((c) => personOf(n, c)); if (win && !tie) cast.push(personOf(n, win));
  return {
    format: FORMAT, version: VERSION, kind: 'election-night', source: sourceOf(w, o.status), channel: CHANNEL, title: desk.prog.title, date: iso(e.day), duration: end,
    electorate: n.cons.reduce((a, c) => a + c.electors, 0), turnout: r4(e.turnout), threshold: n.electoral.threshold, seatsTotal: total, seatsMajority: maj, seatsTwoThirds: Math.ceil((total * 2) / 3),
    parties: partiesOf(n, [e, before]), constituencies: n.cons.map((c) => ({ id: c.id, name: c.name, region: n.regions.find((q) => q.id === c.region)?.name ?? '', town: c.seat, lon: r4(c.lon), lat: r4(c.lat), previous: before?.winners?.[c.id] ?? '' })),
    previous: { date: before ? iso(before.day) : '', status: before ? (before.simulated ? 'simulated' : 'documented') : 'test', turnout: r4(before?.turnout ?? 0), rows: before ? rowsOf(before.list, before.seats) : [] },
    cast, frames, calls, cues, ticker: tickerOf(w, 9, e.day), result: rowsOf(e.list, e.seats, before?.list),
  };
}
/** rövid bemutató: ugyanaz a szimulált este, 45 másodpercre sűrítve. A szövegeket a motor adja, csak a megszólalások száma kevesebb. */
export function condense(s: Show, target = 45): Show {
  const out: Cue[] = [], from = s.cues; let used = 0;
  const wanted: ((c: Cue) => boolean)[] = [(c) => c === from[0], (c) => c.screen === 'cards', (c) => c.screen === 'map' && c.text.startsWith('Már'), (c) => c.text.startsWith('Rendkívüli') || (c.screen === 'bars' && c.fullscreen && c.t > s.duration * 0.3), (c) => c.text.startsWith('Megvan a végeredmény'), (c) => c === from[from.length - 1]];
  for (const f of wanted) { const c = from.find((x) => f(x) && !out.includes(x)); if (c) { out.push(c); used += c.dur; } }
  out.sort((a, b) => a.t - b.t); const lead = 4, k = Math.max(0.55, Math.min(1.15, (target - lead - 1.5) / used)); let t = lead;
  const map: [number, number][] = [[0, 0]], cams = ['CAM_CRANE', 'CAM_ANCHOR', 'CAM_WALL', 'CAM_JIB', 'CAM_WIDE', 'CAM_TWO'];
  const cues = out.map((c, i) => { map.push([t, c.t]); const q = { ...c, t: r2(t), dur: r2(c.dur * k), camera: cams[i % cams.length] }; t += c.dur * k; return q; }); const end = Math.ceil(t + 1.5); map.push([end, s.duration]);
  /** új idő → az eredeti este ideje; két vágás között egyenletesen, a két végén lágyan */
  const at = (x: number): number => { let i = 1; while (i < map.length - 1 && x > map[i][0]) i++; const [a, A] = map[i - 1], [b, B] = map[i]; return A + (B - A) * smooth(Math.min(1, Math.max(0, (x - a) / (b - a || 1)))); };
  const frames: Frame[] = [], step = 0.25; for (let x = 0; x <= end + 1e-6; x += step) { const y = at(x); let f = s.frames[0]; for (const q of s.frames) if (q.t <= y + 1e-6) f = q; else break; frames.push({ ...f, t: r2(x) }); }
  const calls: Call[] = []; let j = 0; const src = [...s.calls].sort((a, b) => a.t - b.t); for (const f of frames) { const y = at(f.t); while (j < src.length && src[j].t <= y + 1e-6) calls.push({ ...src[j++], t: f.t }); }
  return { ...s, duration: end, frames, calls, cues };
}
export function buildState(w: World): State {
  const n = w.nation, c = w.countries[n.id].inst.lower, g = n.government, poll = n.polls[n.polls.length - 1], name = (id: string): string => n.actors[id]?.name ?? '';
  return {
    format: FORMAT, version: VERSION, kind: 'state', source: sourceOf(w), date: iso(w.day), parties: partiesOf(n, n.elections),
    chamber: { name: c.name, total: n.mps.length, members: n.mps.map((m, i) => ({ seat: i, name: m.name, partyId: m.party, constituency: m.cid ?? '' })) },
    government: g ? { pm: name(g.pm), partyIds: [...g.parties], ministers: g.ministers.map((m) => ({ post: m.post, name: name(m.actor), partyId: m.party ?? '' })) } : null,
    polls: poll ? rowsOf(poll.shares, {}) : [], news: n.news.slice(-12).reverse().map((x) => ({ date: iso(x.day), title: x.title, body: x.body, topic: x.topic, weight: r2(x.w) })), campaign: !!n.campaign, ticker: tickerOf(w),
  };
}
