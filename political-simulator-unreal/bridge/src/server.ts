/**
 * Helyi HTTP-híd: az Unreal (HttpBlueprint vagy Python) innen kérdezi le a szimuláció állását.
 * Csak a saját gépről érhető el, fájlt nem ír, a meglévő alkalmazás mentéseihez nem nyúl.
 * Használat: node src/server.ts [--port 8791] [--seed este-4] [--scenario hu-2026-12]
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'; import { pathToFileURL } from 'node:url';
import { tick } from '../../../political-simulator/src/game/tick.ts';
import { FORMAT, VERSION, type Cue, type Frame, type Show } from './contract.ts';
import { seatMap } from './map.ts'; import { buildShow, buildState, condense, DEMO_SEED, simulate } from './show.ts'; import { testShow } from './testdata.ts';

export const frameAt = (s: Show, t: number): Frame => { let a = 0, b = s.frames.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (s.frames[m].t <= t + 1e-6) a = m; else b = m - 1; } return s.frames[a]; };
export const cueAt = (s: Show, t: number): Cue | null => { let r: Cue | null = null; for (const c of s.cues) if (c.t <= t + 1e-6) r = c; else break; return r && t < r.t + r.dur ? r : null; };
class Bad extends Error {}

export function createBridge(o: { seed?: string; scenario?: string; now?: () => number } = {}): Server {
  const now = o.now ?? Date.now, { w, e } = simulate({ seed: o.seed ?? DEMO_SEED, scenario: o.scenario ?? 'hu-2026-12' }), night = buildShow(w, e);
  const shows: Record<string, Show> = { night, demo: condense(night), test: testShow() }, live = { show: 'demo', start: 0, on: false, speed: 1 };
  const at = (): number => (live.on ? Math.min(shows[live.show].duration, ((now() - live.start) / 1000) * live.speed) : 0);
  const showOf = (n: string | null): Show => { const s = Object.hasOwn(shows, n ?? '') ? shows[n!] : undefined; if (!s) throw new Bad('Ismeretlen műsor. Lehet: ' + Object.keys(shows).join(', ')); return s; };
  const num = (v: string | null, d: number, lo: number, hi: number): number => { if (v === null || v === '') return d; const x = Number(v); if (!Number.isFinite(x)) throw new Bad('Nem szám: ' + v.slice(0, 20)); return Math.min(hi, Math.max(lo, x)); };
  const moment = (s: Show, t: number): object => { const cue = cueAt(s, t); return { format: FORMAT, version: VERSION, kind: 'moment', source: s.source, t: Math.round(t * 100) / 100, duration: s.duration, frame: frameAt(s, t), cue, hasCue: !!cue, calls: s.calls.filter((c) => c.t <= t + 1e-6) }; };
  const route = (q: IncomingMessage, u: URL): object => {
    const p = u.pathname, g = u.searchParams, read = q.method === 'GET';
    if (read && p === '/v1') return { format: FORMAT, version: VERSION, kind: 'index', source: night.source, shows: Object.entries(shows).map(([id, s]) => ({ id, title: s.title, duration: s.duration, status: s.source.status })), live: { ...live, t: at() } };
    if (read && p === '/v1/show') return showOf(g.get('id') ?? 'demo');
    if (read && p === '/v1/moment') { const s = showOf(g.get('id') ?? 'demo'); return moment(s, num(g.get('t'), 0, 0, s.duration)); }
    if (read && p === '/v1/state') return buildState(w);
    if (read && p === '/v1/map') return seatMap();
    if (read && p === '/v1/live') return moment(shows[live.show], at());
    if (q.method === 'POST' && p === '/v1/live/start') { const id = g.get('id') ?? 'demo'; showOf(id); live.show = id; live.speed = num(g.get('speed'), 1, 0.1, 10); live.start = now(); live.on = true; return { ok: true, show: id }; }
    if (q.method === 'POST' && p === '/v1/live/stop') { live.on = false; return { ok: true }; }
    if (q.method === 'POST' && p === '/v1/advance') { const d = num(g.get('days'), 1, 1, 366); for (let i = 0; i < d; i++) tick(w); return buildState(w); }
    throw new Bad('Nincs ilyen végpont.');
  };
  return createServer((q: IncomingMessage, r: ServerResponse) => {
    const send = (c: number, x: object): void => { const b = Buffer.from(JSON.stringify(x)); r.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'content-length': b.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); r.end(b); };
    // idegen weboldal ne vezérelhesse a hidat a böngészőn át
    const host = (q.headers.host ?? '').replace(/:\d+$/, ''); if (!['127.0.0.1', 'localhost'].includes(host) || q.headers.origin) return send(403, { error: 'Csak helyi, nem böngészőből érkező kérés engedélyezett.' });
    try { send(200, route(q, new URL(q.url ?? '/', 'http://127.0.0.1'))); } catch (x) { if (x instanceof Bad) send(404, { error: x.message }); else { console.error(x); send(500, { error: 'Belső hiba a hídban.' }); } }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] ?? d : d; }, port = Number(arg('port', '8791'));
  createBridge({ seed: arg('seed', DEMO_SEED), scenario: arg('scenario', 'hu-2026-12') }).listen(port, '127.0.0.1', () => console.log(`A híd fut: http://127.0.0.1:${port}/v1`));
}
