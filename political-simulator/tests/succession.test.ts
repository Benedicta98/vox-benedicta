import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { retire } from '../src/politics/parties.ts'; import { watchPolitics } from '../src/politics/life.ts'; import { SOVEREIGN } from '../src/world/data.ts'; import { ymd } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';

// Trónöröklés a játszott országban: minden örökletes államfőjű országban ugyanaz a szabály, országmodullal és anélkül is.
/** az első nem véges szám helye az állapotban (üres, ha nincs ilyen) */
function bad(x: unknown, at = 'w', seen = new Set<object>()): string {
  if (typeof x === 'number') return Number.isFinite(x) ? '' : at; if (!x || typeof x !== 'object' || seen.has(x)) return ''; seen.add(x);
  for (const k in x) { const r = bad((x as Record<string, unknown>)[k], `${at}.${k}`, seen); if (r) return r; } return '';
}
const head = (w: World) => w.nation.actors[w.nation.president.actor];
const probe = newGame({ seed: 'utod-0', mode: 'observer', country: 'HUN' }), ids = SOVEREIGN.map((r) => r.id).filter((id) => probe.countries[id].inst.head.by === 'hereditary');

test('minden örökletes államfőjű országban új, kitalált uralkodó követi a távozót, és a krónika megnevezi az okot', () => {
  assert.ok(ids.length > 30, `${ids.length} ország`);
  for (const [i, id] of ids.entries()) {
    const w = newGame({ seed: 'utod-1', mode: 'observer', country: id }), n = w.nation; for (let d = 0; d < 3; d++) tick(w);
    const old = head(w), dead = i % 2 === 0; assert.ok(old?.active && !old.q, `${id}: a kezdő uralkodó kitalált szereplő`);
    retire(w, old, dead); watchPolitics(w); const heir = head(w); // öröklésnél a tisztség azonnal betöltődik; a krónika figyelője a napi lépés végén ugyanígy fut
    assert.notEqual(heir.id, old.id, `${id}: új személy`); assert.notEqual(heir.name, old.name, id); assert.ok(heir.active && !heir.q, `${id}: élő, kitalált szereplő`);
    assert.ok(heir.born > old.born && ymd(w.day).y - heir.born >= 18, `${id}: az utód a következő nemzedék nagykorú tagja (${old.born} → ${heir.born})`);
    assert.equal(heir.role, w.countries[id].inst.head.title, id); assert.equal(n.president.since, w.day, id); assert.ok(n.president.until > w.day + 30000, `${id}: a megbízatásnak nincs vége`);
    assert.ok(n.news.some((x) => x.day === w.day && x.actors?.includes(heir.id)), `${id}: hír`);
    for (let d = 0; d < 32; d++) tick(w);
    assert.equal(n.president.actor, heir.id, `${id}: egy megüresedés egy utódlás`);
    const c = n.chron!.filter((x) => x.kind === 'head'); assert.equal(c.length, 1, `${id}: egy krónikabejegyzés`); const why = (c[0].why ?? []).join('; ');
    assert.ok(why.includes(old.name) && why.includes(dead ? 'elhunyt (kitalált szereplő)' : 'visszavonult a közélettől'), `${id}: ${why}`); assert.match(why, /utódlási? rendje szerint/, id);
    assert.equal(bad(w), '', `${id}: nem szám`);
  }
});
test('régi mentés: a korábbi motorban betöltetlenül maradt trónra a következő napon utód lép', () => {
  // az állapot, amelyet a korábbi motor hagyott hátra: a tisztség még a távozott személyre mutat, és a megbízatásnak nincs vége
  for (const id of ['SWE', 'SAU']) { const w = newGame({ seed: 'utod-2', mode: 'observer', country: id }); tick(w); const old = head(w); old.active = false; old.role = 'volt uralkodó'; w.nation.president.until = w.day + 99999;
    tick(w); assert.notEqual(head(w).id, old.id, id); assert.ok(head(w).active && !head(w).q, id); assert.ok(w.nation.chron!.some((x) => x.kind === 'head' && (x.why ?? []).join().includes(old.name)), id); }
});
test('uralkodói kormányzásban is trónváltásként kerül az alkotmánytörténetbe', () => {
  const w = newGame({ seed: 'utod-3', mode: 'observer', country: 'SAU' }); for (let d = 0; d < 65; d++) tick(w);
  retire(w, head(w), true); for (let d = 0; d < 32; d++) tick(w);
  assert.equal(w.countries.SAU.pol!.con!.h.filter((e) => e.k === 'throne').length, 1);
});
