/** Műsor- és állapotfájlok kiírása az Unreal-projekt számára. Használat: node src/export.ts [--seed este-4] [--scenario hu-2026-12] [--out mappa] */
import { mkdirSync, writeFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
import { buildShow, buildState, condense, DEMO_SEED, simulate } from './show.ts'; import { testShow } from './testdata.ts'; import { seatMap } from './map.ts';

const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] ?? d : d; };
const out = resolve(arg('out', join(dirname(fileURLToPath(import.meta.url)), '../../unreal/Content/Data')));
const { w, e } = simulate({ seed: arg('seed', DEMO_SEED), scenario: arg('scenario', 'hu-2026-12') }), show = buildShow(w, e);
mkdirSync(out, { recursive: true });
const put = (f: string, x: unknown): void => { const t = JSON.stringify(x); writeFileSync(join(out, f), t); console.log(`${f}: ${(t.length / 1024).toFixed(0)} KB`); };
put('show_night.json', show); put('show_demo.json', condense(show)); put('show_test.json', testShow()); put('state.json', buildState(w)); put('map_hu.json', seatMap());
