/**
 * Egységes műsorkiadás az Unreal-stúdiónak: a Meridián bármely stúdióműsora a szimuláció állapotából.
 *
 *   node tools/unreal/show.ts <műfaj> [mag] [forgatókönyv] [napok] [kimenet.json] [fiktiv]
 *
 *   műfaj: news (híradó) | breaking (rendkívüli adás) | economy (Mérleg) | world (Világtükör) | analysis (Súlypont)
 *          | review (Évkönyv) | press (sajtótájékoztató) | interview (stúdióbeszélgetés) | debate (vita) | mind (az összes)
 *   napok: ennyi napot fut a szimuláció a kezdőnaptól (alapérték: 1500)
 *   fiktiv: a nyilvános videóhoz való változat, amelyben minden valós személy és párt neve kitalált
 *
 * A kimenet szerkezete: src/tv/studio.ts (format: gps-studio, version: 1, kind: program). A motort csak olvassa.
 */
import fs from 'node:fs';
import path from 'node:path';
import { newGame } from '../../src/game/newgame.ts';
import { tick } from '../../src/game/tick.ts';
import { GENRES } from '../../src/tv/programs.ts';
import { studioFileName, studioShow, type StudioShow } from '../../src/tv/studio.ts';
import type { ProgramKind } from '../../src/tv/rundown.ts';
import type { World } from '../../src/world/types.ts';

/** A megadott kezdőállapotból a kért számú napot futtatja. */
export function simulate(seed = 'musor', scenario = 'hu-2026-12', days = 1500): World {
  const w = newGame({ seed, mode: 'observer', scenario, country: 'HUN' }); for (let i = 0; i < days; i++) tick(w); return w;
}
export const write = (file: string, s: StudioShow): void => { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, JSON.stringify(s, null, 1) + '\n'); };

if (import.meta.url === `file://${process.argv[1]}`) {
  const [genre = 'news', seed = 'musor', scenario = 'hu-2026-12', days = '1500', out = '', mode = ''] = process.argv.slice(2), names = /^fikt/.test(mode) ? 'fictional' as const : 'real' as const;
  const kinds = genre === 'mind' ? GENRES.map((g) => g.kind) : [genre as ProgramKind];
  if (kinds.some((k) => !GENRES.some((g) => g.kind === k))) { console.error(`Ismeretlen műfaj: ${genre}. Választható: ${GENRES.map((g) => g.kind).join(', ')}, mind.`); process.exit(2); }
  const w = simulate(seed, scenario, +days);
  for (const k of kinds) {
    const s = studioShow(w, k, { names }); if (!s) { console.log(`${k}: most nincs miből műsort készíteni.`); continue; }
    const file = kinds.length > 1 ? path.join(out || '.', studioFileName(s)) : out || studioFileName(s); write(file, s);
    console.log(`${file}: ${s.title}, ${s.cues.length} megszólalás, ${s.duration} mp, ${s.source.names === 'fictional' ? 'fiktív szereplőkkel' : 'valós nevekkel (csak játékon belüli felhasználásra)'}`);
  }
}
