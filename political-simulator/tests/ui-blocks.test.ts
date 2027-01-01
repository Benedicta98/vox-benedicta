/** A felület közös építőelemei: éves összevonás, tengelyfeliratok, sávok, eredetjelölés, fülsáv, betűméret, töréspontok, a színek kontrasztja, a kormányok eredete. */
import { registerHooks } from 'node:module';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { FENCE, yearly, yearTicks } = await import('../src/ui/series.ts');
const { compare, lanes, prov, spokenTip } = await import('../src/ui/blocks.ts');
const { scaleType } = await import('../src/ui/layout.ts');
const { tabs } = await import('../src/ui/kit.ts');
const { lineChart } = await import('../src/ui/charts.ts');
await import('../src/game/newgame.ts'); /* az adatcsomagok betöltési sorrendje miatt előbb */
const { docGov } = await import('../src/ui/gov-origin.ts');
const { dayOf } = await import('../src/core/calendar.ts');
type N = { t: string; p: Record<string, unknown>; c: unknown[] };
const all = (v: unknown, out: N[] = []): N[] => { if (Array.isArray(v)) v.forEach((x) => all(x, out)); else if (v && typeof v === 'object') { out.push(v as N); all((v as N).c, out); } return out; };
const text = (v: unknown): string => (Array.isArray(v) ? v.map(text).join('') : v && typeof v === 'object' ? text((v as N).c) : v === null || v === undefined || v === false ? '' : String(v));
const cls = (v: unknown, c: string): N[] => all(v).filter((n) => String(n.p.class ?? '').split(' ').includes(c));
const MON = 30.4375;

test('éves összevonás: átlag, szélsőértékek és darabszám naptári évenként; a hiányzó érték kimarad, üres évből nem lesz pont', () => {
  const from = dayOf(2030, 1, 1), v = Array.from({ length: 36 }, (_, i) => (i < 12 ? i : i < 24 ? Number.NaN : 5)), y = yearly(v, from, MON);
  assert.deepEqual(y.map((p) => p.y), [2030, 2032]); assert.equal(y[0].avg, 5.5); assert.deepEqual([y[0].lo, y[0].hi, y[0].n], [0, 11, 12]); assert.equal(y[0].at, 5.5);
  assert.deepEqual([y[1].avg, y[1].lo, y[1].hi], [5, 5, 5]); assert.deepEqual(yearly([], from, MON), []);
});
test('hosszú diagram: éves átlagot rajzol és ezt ki is írja; sok választás rövid jel, kevés végigfutó vonal; rövid sor változatlan', () => {
  const from = dayOf(2030, 1, 1), ser = (n: number) => [{ name: 'A', color: '#fff', v: Array.from({ length: n }, (_, i) => Math.sin(i)) }], marks = (n: number) => Array.from({ length: n }, (_, i) => ({ day: from + 400 * (i + 1), label: 'választás' }));
  const long = lineChart({ series: ser(1200), from, unit: '%', marks: marks(25) }); assert.match(text(long), /éves átlag/); assert.match(text(long), /választás \(25\)/); assert.equal(cls(long, 's').length, 25); assert.equal(cls(long, 'bd').length, 1);
  const line = all(long).find((n) => n.t === 'path' && n.p.fill === 'none')!; assert.equal(String(line.p.d).split(/[ML]/).length - 1, 100);
  const short = lineChart({ series: ser(120), from, unit: '%', marks: marks(3) }); assert.equal(short.t, 'svg'); assert.equal(cls(short, 's').length, 0); assert.equal(cls(short, 'mk').length, 3);
});
test('tengely: kerek évek, legfeljebb hat felirat, mind az időszakon belül', () => {
  for (const [a, b] of [[2027, 2030], [2027, 2047], [2027, 2127], [1990, 2031]]) { const t = yearTicks(dayOf(a, 3, 1), dayOf(b, 6, 1)); assert.ok(t.length >= 2 && t.length <= 7, `${a}–${b}: ${t}`); assert.ok(t.every((y) => y > a && y <= b)); }
  assert.deepEqual(yearTicks(dayOf(2027, 1, 1), dayOf(2127, 1, 1)), [2040, 2060, 2080, 2100, 2120]);
});
test('sávok: a szimulált sáv szaggatott osztályt kap, a megszűnés keresztvonalat; a kattintható sáv gomb', () => {
  const v = lanes([{ key: 'a', name: 'A', on: () => {}, tip: 'x<br>y', segs: [{ from: 0, to: 50, kind: 'doc' }, { from: 50, to: 100, kind: 'sim', end: true }] }, { key: 'b', name: 'B', segs: [] }], { from: 0, to: 100, label: 'próba', marks: Array.from({ length: FENCE + 1 }, (_, i) => ({ day: i, label: '' })) });
  const L = cls(v, 'lane'); assert.deepEqual(L.map((x) => x.t), ['button', 'div']); assert.equal(L[0].p['aria-label'], 'A: x; y'); assert.equal(L[0].p.role, undefined); assert.equal(L[1].p['aria-label'], undefined);
  const s = all(L[0]).filter((n) => n.t === 'i'); assert.deepEqual(s.map((n) => String(n.p.class).trim()), ['', 'sim end']); assert.match(String(s[1].p.style), /left:50\.00%;width:50\.00%/); assert.equal(cls(v, 's').length, FENCE + 1);
});
test('sávok: a nem kattintható, buborékos sor is megnevezett kép; a felolvasott szöveg nem kezdődik írásjellel', () => {
  const [r] = cls(lanes([{ key: 'a', name: 'miniszter', tip: '<b>Pénzügyminiszter</b>2027. 01. 01. – ma is · szimuláció<br><b>Külügyminiszter</b>2030 – 2031<br>Kiss &amp; Tsa &lt;x&gt;', segs: [] }], { from: 0, to: 100, label: 'próba' }), 'lane');
  assert.equal(r.t, 'div'); assert.equal(r.p.role, 'img'); assert.equal(r.p['aria-label'], 'miniszter: Pénzügyminiszter, 2027. 01. 01. – ma is · szimuláció; Külügyminiszter, 2030 – 2031; Kiss & Tsa <x>');
  assert.equal(spokenTip('<b>Tisza Párt</b><br>alapítva: 2020<br>támogatottság: 44%'), 'Tisza Párt; alapítva: 2020; támogatottság: 44%');
});
test('eredetjelölés és összehasonlítás: a szimuláció szava mindig kiírva, az eltérés szóval is jelölve', () => {
  assert.equal(text(prov('sim', 'más')), 'szimuláció'); assert.equal(text(prov('doc')), 'dokumentált'); assert.notEqual(prov('sim').p.class, prov('doc').p.class);
  const c = compare({ title: 'A', prov: 'doc' }, { title: 'B', prov: 'sim' }, [{ label: 'x', a: '1', b: '2', diff: true }, { label: 'y', a: '1', b: '1' }]); assert.equal(text(c).match(/eltér/g)?.length, 1); assert.equal(cls(c, 'df').length, 2);
});
test('fülsáv: egy megálló a Tab billentyűnek; a puszta darabszám nem piros, csak a teendő', () => {
  const v = tabs([['a', 'A', 3], ['b', 'B', 2, true], ['c', 'C', 0, true]], 'b', () => {}), b = all(v).filter((n) => n.t === 'button');
  assert.deepEqual(b.map((n) => n.p.tabindex), ['-1', '0', '-1']); assert.equal(cls(v, 'cn').length, 1); assert.equal(cls(v, 'n').length, 1); assert.equal(text(cls(v, 'n')), '2');
});
test('szövegméret: a képpontos betűméretek a szorzót kapják, a számítottak változatlanok', () => {
  assert.equal(scaleType('.a{font-size:12.5px;width:10px}'), '.a{font-size:calc(12.5px*var(--ts,1));width:10px}'); assert.equal(scaleType('.a{font:600 13px/1.4 Archivo}'), '.a{font:600 calc(13px*var(--ts,1))/1.4 Archivo}');
  for (const s of ['.a{font-size:clamp(11px,2vw,20px)}', '.a{font-size:calc(12px*var(--ts))}', '.a{font-stretch:88%;gap:3px}']) assert.equal(scaleType(s), s);
  const css = fs.readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8'); assert.deepEqual([...css.matchAll(/([^{}]*)\{[^{}]*font-size:\d[\d.]*px/g)].map((m) => m[1]).filter((s) => !/\.ute|\.hemi|\.st h1/.test(s)), []);
});
test('kontraszt: a szövegszínek minden felületen legalább 4,5:1, mindkét megjelenésben; a menü kijelölt sora elválik a háttértől', () => {
  const css = fs.readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8'), block = (re: RegExp): Record<string, string> => Object.fromEntries([...css.match(re)![1].matchAll(/--([\w-]+):(#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]]));
  const lum = (h: string): number => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }, ratio = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [name, t] of [['sötét', block(/:root\{([^}]*)\}/)], ['világos', block(/:root\[data-theme=light\]\{([^}]*)\}/)]] as const) {
    for (const ink of ['ink', 'dim', 'faint', 'good', 'bad', 'warn']) for (const bg of ['bg', 'p1', 'p2', 'p3', 'stage']) assert.ok(ratio(t[ink], t[bg]) >= 4.5, `${name}: --${ink} a --${bg} felületen ${ratio(t[ink], t[bg]).toFixed(2)}`);
    for (const [a, b] of [['air-ink', 'air'], ['on-ink', 'on'], ['ink', 'sel'], ['danger-ink', 'danger']]) assert.ok(ratio(t[a], t[b]) >= 4.5, `${name}: --${a} a --${b} felületen`);
    assert.ok(ratio(t.on, t.bg) >= 3, 'a kijelölt menüpont jelzőcsíkja');
  }
});
test('töréspontok: a keskeny elrendezés feltétele a stíluslapban mindenhol ugyanaz', () => {
  const dir = new URL('../src/ui/css/', import.meta.url), css = [new URL('../src/ui/style.css', import.meta.url), ...['chron', 'elect', 'usnight'].map((f) => new URL(f + '.css', dir))].map((f) => fs.readFileSync(f, 'utf8')).join('\n'), q = [...css.matchAll(/@media ([^{]+)\{/g)].map((m) => m[1]).filter((m) => m.startsWith('(max-width:760px),')); assert.ok(q.length > 10);
  assert.deepEqual([...new Set(q)].sort(), ['(max-width:760px),(max-aspect-ratio:9/10)', '(max-width:760px),(max-aspect-ratio:9/10),(max-height:560px)']);
  assert.ok(!css.includes('prefers-reduced-motion')); assert.ok(css.includes('html[data-motion=off]') && css.includes('html[data-motion=less]'));
});
test('a kormány eredete: csak a kezdőnapi első kabinet dokumentált, és csak ha a kormányfő szerepel az adatbázisban', async () => {
  const { HU } = await import('../src/people/db.ts'), pm = HU.people.find((p) => p.o.some((r) => r[0] === 'pm'))!.n, w = { focus: 'HUN', scenario: 'x', start: 1000 };
  assert.equal(docGov(w, 1, pm, 900), true); assert.equal(docGov(w, 1, pm, 1100), false); assert.equal(docGov(w, 2, pm, 900), false); assert.equal(docGov(w, 1, 'Nemlétező Elemér', 900), false); assert.equal(docGov({ ...w, focus: 'FRA' }, 1, pm, 900), false);
});
