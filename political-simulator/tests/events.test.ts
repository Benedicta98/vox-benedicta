import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { rag, the, translative, inCountry, fixArt, shortName } from '../src/i18n/hungarian.ts';

for (const seed of ['var', 'var2', 'var3']) test(`eseményváltozatosság (${seed}): 20 év alatt sokféle szál, kevés ismétlődő cím, ok-okozati láncok`, () => {
  const w = newGame({ seed, mode: 'observer', country: 'HUN' }), titles: string[] = [], kinds: Record<string, number> = {}; let last = 0, child = 0, tot = 0; const seen = new Set<string>();
  for (let d = 0; d < 365 * 20; d++) { tick(w); for (const x of w.nation.news) { const id = +x.id.slice(1); if (id > last) { last = id; titles.push(x.title); if (x.thread) { tot++; if (x.cause) child++; } } } for (const t of w.nation.threads) if (!seen.has(t.id)) { seen.add(t.id); kinds[t.kind] = (kinds[t.kind] ?? 0) + 1; } }
  const uniq = new Set(titles).size / titles.length, l = Object.values(kinds).sort((a, b) => b - a), sum = l.reduce((a, b) => a + b, 0);
  console.log(`   hírek ${titles.length}, egyedi címek ${(uniq * 100).toFixed(1)}%, szálfajták ${l.length}, leggyakoribb ${(l[0] / sum * 100).toFixed(0)}%, előzményes hírek ${(child / tot * 100).toFixed(0)}%`);
  console.log('   ', JSON.stringify(kinds)); assert.ok(uniq > 0.72, `egyedi ${uniq}`); assert.ok(l.length >= 18); assert.ok(l[0] / sum < 0.16); assert.ok(child / tot > 0.3);
  for (const t of titles) assert.ok(!/undefined|NaN|\[object/.test(t), t);
  // közvetlenül egymás utáni ismétlés tilos
  const near = titles.filter((t, i) => titles.slice(Math.max(0, i - 12), i).includes(t)).length / titles.length; assert.ok(near < 0.03, `közeli ismétlés ${near}`);
});
test('magyar toldalékok', () => {
  /* betűzve ejtett jelek és rövidítések névelője a betű neve szerint */ for (const [x, t] of [['R', 'az'], ['R jelölt', 'az'], ['S', 'az'], ['M1', 'az'], ['D', 'a'], ['MSZP', 'az'], ['NATO', 'a'], ['Fidesz', 'a'], ['Mi Hazánk', 'a'], ['Nemzeti Párt', 'a'], ['Republikánus Párt', 'a']] as const) assert.equal(the(x), t, x);
  /* új párt rövid neve nem végződhet kötőszóra */ for (const [x, t] of [['Bér és Nyugdíj Mozgalom', 'Bér és Nyugdíj'], ['Rend és Biztonság Pártja', 'Rend és Biztonság'], ['Új Lendület', 'Új Lendület'], ['Zöld Jövő Szövetség', 'Zöld Jövő'], ['Haladás', 'Haladás'], ['Munka és', 'Munka és']] as const) assert.equal(shortName(x), t, x);
  assert.equal(rag('Debrecen', 'ban'), 'Debrecenben'); assert.equal(rag('Franciaország', 'val'), 'Franciaországgal'); assert.equal(rag('Fidesz', 'val'), 'Fidesszel'); assert.equal(rag('Tisza', 't'), 'Tiszát'); assert.equal(translative('miniszterelnök'), 'miniszterelnökké'); assert.equal(translative('kancellár'), 'kancellárrá'); assert.equal(the('5'), 'az'); assert.equal(the('informatika'), 'az'); assert.equal(inCountry('Fülöp-szigetek'), 'a Fülöp-szigeteken'); assert.equal(inCountry('Egyesült Államok'), 'az Egyesült Államokban'); assert.equal(fixArt('Ez a informatikai munka'), 'Ez az informatikai munka');
});
