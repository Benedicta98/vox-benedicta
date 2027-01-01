/** A havi idősorok naptára: melyik minta melyik nap adata, és a diagramok, táblázatok ugyanezt a napot mutatják-e. */
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test'; import assert from 'node:assert/strict';
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { newGame } = await import('../src/game/newgame.ts');
const { tick } = await import('../src/game/tick.ts');
const { dayOf, iso, ymd } = await import('../src/core/calendar.ts');
const { at, sampleDay, sampleIx, tail } = await import('../src/world/series.ts');
const { MON, pointDay, yearly } = await import('../src/ui/series.ts');
const { seriesTable } = await import('../src/ui/charts.ts');
const { pollChart, eco } = await import('../src/ui/s-world.ts');
const { party } = await import('../src/ui/s-party.ts');
const { society } = await import('../src/ui/s-elect.ts');
import type { App } from '../src/app/app.ts';

type N = { t: string; p: Record<string, unknown>; c: unknown[] };
const all = (v: unknown, out: N[] = []): N[] => { if (Array.isArray(v)) v.forEach((x) => all(x, out)); else if (v && typeof v === 'object' && 'c' in v) { out.push(v as N); all((v as N).c, out); } return out; };
const text = (v: unknown): string => (Array.isArray(v) ? v.map(text).join(' ') : v && typeof v === 'object' ? text((v as N).c) : v === null || v === undefined || v === false ? '' : String(v)).replace(/\s+/g, ' ').trim();
const fake = (from: number, v: Record<string, number[]> = {}): { series: { from: number; v: Record<string, number[]> } } => ({ series: { from, v } });

test('az első minta a kezdőnap utáni hónap elseje, hó közepi kezdésnél is', () => {
  for (const [d, first] of [[dayOf(2027, 1, 1), '2027-02-01'], [dayOf(2026, 4, 12), '2026-05-01'], [dayOf(2022, 12, 31), '2023-01-01']] as const) {
    const n = fake(d); assert.equal(iso(sampleDay(n, 0)), first); for (const i of [0, 1, 11, 12, 130]) { assert.equal(ymd(sampleDay(n, i)).d, 1); assert.equal(sampleIx(n, sampleDay(n, i)), i); assert.equal(sampleIx(n, sampleDay(n, i) - 1), i - 1); }
  }
});
test('a megszűnt párt sora a megszűnésekor ér véget: a görbéje a saját hónapjaiban áll, nem a mai naphoz tolva', () => {
  const n = fake(dayOf(2027, 1, 1), { gdp: Array.from({ length: 40 }, (_, i) => i), 'p:X': [0.1, 0.2, 0.3] }), X = tail(n, 'p:X'); assert.equal(iso(X.from), '2027-02-01'); assert.equal(X.v.length, 3);
  const g = tail(n, 'gdp', 13); assert.deepEqual([g.v.length, g.v[0], iso(g.from)], [13, 27, iso(sampleDay(n, 27))]); assert.deepEqual(tail(n, 'nincs'), { v: [], from: sampleDay(n, 0) }); assert.equal(at(n, 'p:X', dayOf(2027, 4, 20)), 0.3); assert.equal(at(n, 'p:X', dayOf(2027, 6, 1)), undefined);
});
test('a diagram pontjai naptári elsejék: nem csúsznak el, és a januári minta a saját évébe kerül', () => {
  const from = dayOf(2026, 5, 1); for (let i = 0; i < 400; i++) { const t = ymd(pointDay(from, i, MON)); assert.equal(t.d, 1); assert.equal(t.y * 12 + t.m - 1, 2026 * 12 + 4 + i); }
  assert.equal(pointDay(from, 3, 365.25), Math.round(from + 3 * 365.25), 'éves lépésnél nincs naptári igazítás'); assert.equal(pointDay(from + 3, 1, MON), Math.round(from + 3 + MON));
  const Y = yearly(Array.from({ length: 400 }, (_, i) => i), from, MON); assert.deepEqual(Y.map((y) => y.n).slice(0, 4), [8, 12, 12, 12]); assert.equal(Y[1].lo, 8, 'a 2027. januári minta 2027-é');
});

const w = newGame({ seed: 'sorok-1', mode: 'observer', country: 'HUN' }); while (w.day < dayOf(2027, 6, 10)) tick(w);
const app = (ui: Record<string, unknown>): App => ({ w, ui, theme: 'dark', settings: {}, stage: { quality: 'off' }, v: (k: string, d: unknown) => ui[k] ?? d, set: () => {}, redraw: () => {} }) as unknown as App;
test('a motor mintái valóban ezekre a napokra esnek, és minden felületi táblázat az utolsó minta napjával kezdődik', () => {
  const n = w.nation, len = n.series.v.gdp.length; assert.equal(len, 5); assert.equal(iso(sampleDay(n, len - 1)), '2027-06-01'); assert.equal(sampleIx(n, w.day), len - 1);
  const open = { 't.pp': true, 't.poll': true, 't.mood': true, 't.pop': true, 't.g': true, 't.u': true, 't.r': true }, rows = (v: unknown): string[] => all(v).filter((x) => x.t === 'tbody').map((b) => text((b.c as N[]).flat()[0] ? all(b.c).filter((x) => x.t === 'td')[0] : ''));
  const S: [string, unknown][] = [['pártok', pollChart(app({ ...open }))], ['gazdaság', eco(app({ ...open })).body], ['párt', party(app({ ...open, partySel: n.parties[0].id })).body], ['közérzet', society(app({ ...open, 'tab.society': 'mood' })).body], ['népesség', society(app({ ...open, 'tab.society': 'demo' })).body]];
  for (const [name, v] of S) { const r = rows(v).filter((x) => /^\d{4}\./.test(x)); assert.ok(r.length, `${name}: nincs táblázat`); for (const x of r) assert.match(x, /^2027\. 06\. 01\.$/, `${name}: ${x}`); }
  const T = seriesTable([{ name: 'x', color: '', v: [1, 2, 3, 4, 5] }], sampleDay(n, 0), 1, '')(); assert.deepEqual(T.rows.map((r) => r[0]), ['2027. 06. 01.', '2027. 05. 01.', '2027. 04. 01.', '2027. 03. 01.', '2027. 02. 01.']);
});
test('a felület és a tévé nem számol saját naptárat: a sor kezdőnapját csak a motor és a közös segéd olvassa', () => {
  const bad: string[] = []; for (const d of ['ui', 'tv', 'app', 'maplayers', 'net', 'people']) for (const f of readdirSync(new URL(`../src/${d}/`, import.meta.url))) if (f.endsWith('.ts') && /\bseries\.from\b|\bS\.from\b/.test(readFileSync(new URL(`../src/${d}/${f}`, import.meta.url), 'utf8'))) bad.push(`${d}/${f}`);
  assert.deepEqual(bad, []);
});
