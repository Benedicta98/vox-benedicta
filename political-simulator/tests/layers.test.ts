/**
 * A motor és a megjelenítés határa: a motor fájljai sem kódot, sem típust nem importálhatnak a felületből, a színpadból, a 3D-rétegből, a tévéből és a hangból.
 * Ettől futnak a százéves szimulációk böngésző és rajzolás nélkül. A vizsgálat a forrásszöveget nézi, így a típusimportot is látja.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** a megjelenítő réteg mappái; minden más src/ alatti mappa a motorhoz tartozik, az újonnan felvett is */
const VISUAL = new Set(['ui', 'app', 'render', 'globe', 'scenes', 'characters', 'tv', 'audio', 'maplayers']);
/** böngészőfájlok a motor oldalán: a motor nem használja őket, csak a felület */
const BROWSER_FILES = new Set(['src/local/map.ts', 'src/save/store.ts']);
/** eszközök, amelyek szándékosan a tévé szöveges oldalából dolgoznak (Unreal-kivitel); rajzoló kód ezekbe sem kerülhet */
const TOOL_CROSSINGS: Record<string, RegExp> = { 'tools/unreal/show.ts': /^src\/(tv|audio)\//, 'tools/unreal/local-show.ts': /^src\/(tv|audio)\// };
const DRAWING = new Set(['ui', 'app', 'render', 'globe', 'scenes', 'characters', 'maplayers']);

const posix = (p: string): string => p.split(path.sep).join('/');
const walk = (d: string): string[] => readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const ts = (d: string): string[] => walk(d).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'));
/** a fájl relatív importjai (import, export … from, import(), import type) a tárolóhoz mért útvonallal; `code`: a teljes egészében típusimport sorok nélkül */
function imports(f: string, code = false): string[] {
  const s = readFileSync(path.join(ROOT, f), 'utf8'), out: string[] = [];
  for (const m of s.matchAll(/(?:^|[;\s])(import|export)(\s+type)?\s[^'"`;]*?from\s*['"](\.[^'"]+)['"]|(?:^|[^\w.])import\s*\(\s*['"](\.[^'"]+)['"]|(?:^|[;\s])import\s*['"](\.[^'"]+)['"]/g)) {
    if (code && m[2]) continue;
    out.push(posix(path.relative(ROOT, path.resolve(ROOT, path.dirname(f), m[3] ?? m[4] ?? m[5]))));
  }
  return out;
}
const dirOf = (f: string): string => (/^src\/([^/]+)\//.exec(f)?.[1] ?? '');
const ENGINE = ts('src').filter((f) => !VISUAL.has(dirOf(f)) && !BROWSER_FILES.has(f));

test('az importok olvasása a típusimportot, a dinamikus és a mellékhatásos importot is megtalálja', () => {
  assert.ok(imports('src/app/app.ts').includes('src/world/types.ts'), 'típusimport');
  assert.ok(!imports('src/app/app.ts', true).includes('src/world/types.ts'), 'a típusimport a kódnézetből kimarad');
  assert.ok(imports('src/app/main.ts').includes('src/app/usdev.ts'), 'dinamikus import');
  assert.ok(ENGINE.length > 100, `a motor fájljai: ${ENGINE.length}`);
});

test('a motor egyetlen fájlja sem importál a megjelenítő rétegből, típust sem', () => {
  const bad: string[] = [];
  for (const f of ENGINE) for (const i of imports(f)) if (VISUAL.has(dirOf(i))) bad.push(`${f} → ${i}`);
  assert.deepEqual(bad, []);
});

test('a motor nem használja a mellette álló böngészőfájlokat, és ezek léteznek', () => {
  const all = new Set(ts('src')); for (const f of BROWSER_FILES) assert.ok(all.has(f), `a kivétel már nem létezik: ${f}`);
  const bad: string[] = [];
  for (const f of ENGINE) for (const i of imports(f)) if (BROWSER_FILES.has(i) && !(dirOf(f) === dirOf(i) && !imports(f, true).includes(i))) bad.push(`${f} → ${i}`); // a szomszéd fájl a típusait átveheti (save/digest.ts)
  assert.deepEqual(bad, []);
});

test('a motor nem nyúl a böngésző felületéhez', () => {
  const bad: string[] = [];
  for (const f of ENGINE) {
    const s = readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    const m = /\b(document\.(?:createElement|getElementById|querySelector|body|documentElement)|window\.|localStorage|indexedDB|requestAnimationFrame|WebGL2RenderingContext|HTMLCanvasElement)/.exec(s);
    if (m) bad.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(bad, []);
});

test('az eszközök a rajzoló réteg nélkül futnak; a két Unreal-eszköz csak a tévé szöveges oldalát használja', () => {
  const bad: string[] = [], seen = new Map<string, string[]>();
  /** a fájlból kódimportokon át elérhető források */
  const reach = (f: string, got = new Set<string>()): Set<string> => { if (got.has(f)) return got; got.add(f); if (!seen.has(f)) seen.set(f, f.endsWith('.ts') ? imports(f, true) : []); for (const i of seen.get(f)!) if (i.startsWith('src/') || i.startsWith('tools/')) reach(i, got); return got; };
  for (const f of ts('tools')) for (const i of reach(f)) {
    if (VISUAL.has(dirOf(i)) && !TOOL_CROSSINGS[f]?.test(i)) bad.push(`${f} ⇒ ${i}`);
    if (DRAWING.has(dirOf(i)) && TOOL_CROSSINGS[f]) bad.push(`${f} ⇒ ${i} (rajzoló kód)`);
  }
  assert.deepEqual([...new Set(bad)], []);
});
