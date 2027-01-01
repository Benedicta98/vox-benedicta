import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process'; import { availableParallelism } from 'node:os'; import { fileURLToPath } from 'node:url';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { SOVEREIGN } from '../src/world/data.ts';

// Minden ország végigjátszható: mind a 197 ország játszott országként, megfigyelő módban 200 napot fut. Nem lehet kivétel, és a világállapotban sehol sem lehet nem véges szám (NaN, végtelen).
// Az országok gyermekfolyamatok között oszlanak el (PLAYABLE_JOBS: hány folyamat; alapérték a magok száma, legfeljebb négy).
const DAYS = 200, MARKS = new Set([1, 31, 100, DAYS]), ENV = 'PLAYABLE_IDS';
/** az első nem véges szám útvonala a megadott értékben, vagy null */
export function firstBad(x: unknown, path: string): string | null {
  if (typeof x === 'number') return Number.isFinite(x) ? null : `${path} = ${x}`; if (!x || typeof x !== 'object') return null;
  for (const k of Object.keys(x)) { const v = (x as Record<string, unknown>)[k]; if (typeof v === 'string' || typeof v === 'boolean') continue; const b = firstBad(v, Array.isArray(x) ? `${path}[${k}]` : `${path}.${k}`); if (b) return b; }
  return null;
}
function play(id: string): string | null {
  let d = 0;
  try { const w = newGame({ seed: 'jatszhato', mode: 'observer', country: id }); let b = firstBad(w, 'w'); while (!b && d < DAYS) { tick(w); if (MARKS.has(++d)) b = firstBad(w, 'w'); } return b && `${id}, ${d}. nap: ${b}`; }
  catch (e) { return `${id}, ${d}. nap: kivétel – ${String((e as Error).stack).split('\n').slice(0, 3).join(' | ')}`; }
}

if (process.env[ENV]) { // gyermekfolyamat: a rá eső országok hibái egy JSON-sorban
  const ids = process.env[ENV]!.split(','); console.log('EREDMENY ' + JSON.stringify({ n: ids.length, bad: ids.map(play).filter(Boolean) }));
} else {
  test('a vizsgálat megtalálja az első nem véges számot, és megnevezi a helyét', () => {
    assert.equal(firstBad({ a: [1, { b: 2 }], c: null, d: 'NaN' }, 'w'), null); assert.equal(firstBad({ a: [1, { b: NaN }], c: Infinity }, 'w'), 'w.a[1].b = NaN'); assert.equal(firstBad({ c: -Infinity }, 'w'), 'w.c = -Infinity');
  });
  test('mind a 197 ország játszható: 200 nap megfigyelő módban kivétel és nem véges szám nélkül', async () => {
    const ids = SOVEREIGN.map((r) => r.id); assert.equal(ids.length, 197); assert.equal(new Set(ids).size, 197);
    const jobs = Math.max(1, +(process.env.PLAYABLE_JOBS ?? '') || Math.min(4, availableParallelism()));
    const part = (k: number): Promise<{ n: number; bad: string[] }> => new Promise((ok, no) => {
      // a tesztfuttató környezeti jelzése nélkül indul, hogy a gyermek kimenete sima szöveg legyen
      const env: NodeJS.ProcessEnv = { ...process.env, [ENV]: ids.filter((_, i) => i % jobs === k).join(',') }; delete env.NODE_TEST_CONTEXT;
      execFile(process.execPath, [fileURLToPath(import.meta.url)], { env, maxBuffer: 1 << 26 }, (err, out, errOut) => { const l = out.split('\n').find((x) => x.startsWith('EREDMENY ')); if (err || !l) no(new Error(`a gyermekfolyamat hibával állt le: ${err?.message ?? ''} ${errOut.slice(-2000)}`)); else ok(JSON.parse(l.slice(9)) as { n: number; bad: string[] }); });
    });
    const res = await Promise.all(Array.from({ length: jobs }, (_, k) => part(k))), bad = res.flatMap((x) => x.bad);
    assert.equal(res.reduce((a, x) => a + x.n, 0), 197, 'minden ország sorra került'); assert.deepEqual(bad, [], `${bad.length} ország nem játszható`);
  });
}
