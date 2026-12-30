import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts'; import { stateHash } from '../src/core/hash.ts'; import type { World } from '../src/world/types.ts';

// Aranyminták: a mély USA-modell NÉLKÜLI világok állapotlenyomatai a megadott napszámoknál.
// A lenyomatok a 0dcf19a állapotú (a mély modell előtti) motoron készültek, és a mély modell hozzáadása után is bitre egyezniük kell:
// aki `w.us` nélkül játszik (régi mentések, más országok, a régi általános USA), annak a szimulációja semmiben sem változhat.
// Ha egy szándékos motorváltozás miatt módosulnak, a változást indokolni kell, és a tárolt mintákat (Unreal-minták, mérések) is újra kell készíteni.
const GOLD: Record<string, string[]> = {
  'obs:HUN:arany-1': ['706e518699ae174c', '9c4c47152a262458', '97288ef0c926fa86'],
  'obs:HUN:arany-2': ['7e768281ea99d5a8', 'ceb19426836fb0f9'],
  'obs:USA:arany-1': ['bff83c99a73a50cf', 'e24827f064f2a2a0', '9d165a24350f9fc4'],
  'obs:USA:arany-2': ['9e5f7121810df48e', 'f7fa5ba42243c2d0'],
  'obs:DEU:arany-1': ['4f0257c899e4e1ec', 'd4f0e487fda4d5e1', '56671735fb8f359c'],
  'obs:DEU:arany-2': ['48de3c8bf01fe640', '435767cfebe7c98d'],
  'real:HUN:arany-3': ['37ebc5d9a6d63e2f', '7de0599212dcb17c'],
  'real:USA:arany-4': ['8fc51dace9be76c2', 'f0a574dfd97fbaeb'],
  'obs:HUN:hu-2018-05:arany-5': ['4a2bf74bec8c09d7', 'b50c72df73957cfc'],
};
type Play = (w: World, d: number) => void;
const run = (cfg: NewGame, marks: number[], play?: Play): string[] => { const w = newGame(cfg), h: string[] = []; let d = 0; for (const m of marks) { for (; d < m; d++) { tick(w); if (play) play(w, d); } h.push(stateHash(w)); } return h; };
const play: Play = (w, d) => { if (d % 9 === 0) exec(w, { k: 'act', id: 'speech', issue: 'health', region: 'HU-PE' }); if (d % 31 === 5) exec(w, { k: 'act', id: 'fundraise' }); const s = w.nation.situations.find((x) => x.mine); if (s) exec(w, { k: 'decide', id: s.id, opt: s.options[d % s.options.length].id }); };

for (const c of ['HUN', 'USA', 'DEU']) {
  test(`aranyminta: megfigyelő mód, ${c}, 1200 nap`, () => { assert.deepEqual(run({ seed: 'arany-1', mode: 'observer', country: c }, [0, 400, 1200]), GOLD[`obs:${c}:arany-1`]); });
  test(`aranyminta: megfigyelő mód, ${c}, második mag, 400 nap`, () => { assert.deepEqual(run({ seed: 'arany-2', mode: 'observer', country: c }, [0, 400]), GOLD[`obs:${c}:arany-2`]); });
}
test('aranyminta: karriermód játékosparancsokkal, HUN, 600 nap', () => { assert.deepEqual(run({ seed: 'arany-3', mode: 'real', country: 'HUN', character: { name: 'Teszt Elemér', sex: 0, age: 44, focus: 'orator', issue: 'health' }, party: { id: 'FIDESZ' } }, [0, 600], play), GOLD['real:HUN:arany-3']); });
test('aranyminta: karriermód a régi, általános USA-modellel, 400 nap', () => { assert.deepEqual(run({ seed: 'arany-4', mode: 'real', country: 'USA', character: { name: 'Test Person', sex: 1, age: 50, focus: 'expert', issue: 'health' } }, [0, 400]), GOLD['real:USA:arany-4']); });
test('aranyminta: történelmi kezdőpont (2018), 300 nap', () => { assert.deepEqual(run({ seed: 'arany-5', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }, [0, 300]), GOLD['obs:HUN:hu-2018-05:arany-5']); });
