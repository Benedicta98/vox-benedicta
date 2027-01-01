/** Az amerikai képernyő Térkép füle: a térképen kijelölt (ennek hiányában a megnyitott) egység adatlapja minden szinten, és az éppen látható réteg táblázata. A térképet, a jelmagyarázatot és a vezérlőit az usmap-hud.ts rajzolja. */
import type { App } from '../app/app.ts';
import * as US from '../usa/view.ts';
import { note, num } from './kit.ts';
import { officeLi, seatBar, topOf, usec } from './s-usa-bits.ts';
import { badge } from './s-usa-kit.ts';
import { localBody, localKind } from './s-usa-local.ts';
import { nextSec, officesSec, plainUnit, politics, profile, resultsSec, unitHead } from './s-usa-unit.ts';
import { sealText } from './sealed.ts';
import { usMapKey, usMapShut, usMapTable, usMapValue } from './usmap-hud.ts';
import { type Child, h, type V } from './vdom.ts';

/** A tagállam rövid lapja a térkép mellett: a teljes adatlap a Tagállamok fülön nyílik. */
function stateBrief(a: App, st: number, s: US.UnitSheet): Child {
  const w = a.w!, L = US.stateList(w)[st], C = (['U', 'L'] as const).map((k) => US.stateChamber(w, st, k)).filter((c): c is US.StateChamberView => !!c);
  return [politics(a, s), usec('gov', 'Kormányzás', null, h('p', { class: 'uza' }, `${L.triHu}${L.tri ? `: ${L.tri.n}` : ''}.`), h('div', { class: 'list' }, s.offices.filter((o) => o.k === 'G' || o.k === 'S' || o.k === 'D').map((o) => officeLi(a, o)))),
    C.length ? usec('leg', 'Törvényhozás', null, C.map((c) => h('div', { key: c.k, class: 'uzq' }, h('h4', { class: 'uzt' }, `${c.hu[0].toUpperCase()}${c.hu.slice(1)}, ${num(c.n)} hely `, badge(c.b)), c.unknown === c.n ? note('A pártösszetételről nincs dokumentált adat.') : seatBar(a, c.by, c.vac)))) : null, nextSec(s), resultsSec(a, s.results), profile(a, s)];
}
export function tabMap(a: App): V {
  const w = a.w!, key = usMapKey(a), s = US.unitSheet(w, key) ?? US.unitSheet(w, 'us')!, u = s.u, now = usMapValue(a, u.key), local = u.lv === 'cty' || u.lv === 'pl' || u.lv === 'sd';
  return h('div', { key: 'm' + u.key, ref: topOf(u.key) }, u.lv === 'us' ? h('p', { class: 'uza' }, 'Jelölj ki egy egységet a térképen: itt nyílik meg az adatlapja.') : null, unitHead(a, s, 'map', local ? localKind(a, u.key) : s.lvHu), now && usMapShut(a, u.lv) ? h('p', { class: 'uza', key: 'now' }, `A térkép mai rétegén: ${sealText().replace(/^A/, 'a')}.`) : now ? h('p', { class: 'uza', key: 'now' }, 'A térkép mai rétegén: ', h('b', null, now.value), ` (${now.status})`) : null,
    h('div', { key: 'tbl', class: 'uztb' }, usMapTable(a)), local ? localBody(a, u.key) : u.lv === 'st' ? stateBrief(a, u.i, s) : u.lv === 'us' ? [politics(a, s), officesSec(a, s.offices), nextSec(s)] : plainUnit(a, s));
}
