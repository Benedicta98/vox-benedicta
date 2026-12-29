import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts'; import { stateHash } from '../src/core/hash.ts'; import type { World } from '../src/world/types.ts';

const cfg: NewGame = { seed: 'replay', mode: 'real', country: 'HUN', character: { name: 'Teszt Elemér', sex: 0, age: 44, focus: 'orator', issue: 'health' }, party: { id: 'FIDESZ' } };
const play = (w: World, days: number) => { for (let d = 0; d < days; d++) { tick(w); if (d % 9 === 0) exec(w, { k: 'act', id: 'speech', issue: 'health', region: 'HU-PE' }); if (d % 31 === 5) exec(w, { k: 'act', id: 'fundraise' }); const s = w.nation.situations.find((x) => x.mine); if (s) exec(w, { k: 'decide', id: s.id, opt: s.options[d % s.options.length].id }); } };
test('azonos mag és azonos döntések → bitre azonos világ', () => { const a = newGame(cfg), b = newGame(cfg); play(a, 900); play(b, 900); assert.equal(stateHash(a), stateHash(b)); });
test('mentés közben megszakítva és JSON-ból folytatva ugyanoda jut', () => { const a = newGame(cfg); play(a, 450); const b = JSON.parse(JSON.stringify(a)) as World; for (let i = 0; i < 700; i++) { tick(a); tick(b); } assert.equal(stateHash(a), stateHash(b)); });
test('a parancsnaplóból visszajátszható a játszma', () => { const a = newGame(cfg); play(a, 600); const b = newGame(cfg), q = [...a.commands]; for (let d = 0; d < 600; d++) { tick(b); while (q.length && q[0].day === b.day) exec(b, q.shift()!.c); } assert.equal(stateHash(a), stateHash(b)); });
test('eltérő mag eltérő történetet ad', () => {
  // Négy mag, tizenkét összevetés. A naptár szerinti és az állapotból következő események (költségvetés, külföldi választások, uniós tárgyalások) címe közös,
  // ezért a közös címek aránya magpáronként 15–34% között szór: a mérce a medián, nem egyetlen pár.
  const W = ['replay', 'más', 'harmadik', 'negyedik'].map((seed) => { const w = newGame({ ...cfg, seed }); play(w, 400); return w; }); assert.equal(new Set(W.map(stateHash)).size, W.length);
  const T = W.map((w) => w.nation.news.map((x) => x.title)), share: number[] = [];
  for (let i = 0; i < T.length; i++) for (let j = 0; j < T.length; j++) if (i !== j) { const t = new Set(T[i]); share.push(T[j].filter((x) => t.has(x)).length / T[j].length); }
  share.sort((a, b) => a - b); assert.ok(share[share.length >> 1] < 0.25 && share[share.length - 1] < 0.4, `azonos címek aránya: ${share.map((x) => x.toFixed(2)).join(' ')}`);
});
test('két játszma nem osztozik módosítható adaton', () => {
  const walk = (x: unknown, p: string, f: (o: object, p: string) => void): void => { if (!x || typeof x !== 'object') return; f(x, p); for (const k of Object.keys(x)) walk((x as Record<string, unknown>)[k], p + '.' + k, f); };
  for (const o of [{ country: 'HUN', scenario: 'hu-2026-12' }, { country: 'HUN', scenario: 'hu-2018-05' }, { country: 'FRA' }, { country: 'CHN' }]) { const seen = new Set<object>(), bad: string[] = [], g = () => newGame({ ...cfg, party: undefined, ...o } as NewGame); walk(g(), '', (x) => seen.add(x)); walk(g(), '', (x, p) => { if (seen.has(x)) bad.push(p); }); assert.deepEqual(bad.slice(0, 5), [], o.country); }
});
