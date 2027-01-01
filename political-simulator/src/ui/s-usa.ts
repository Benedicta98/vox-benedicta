/**
 * Az Egyesült Államok részletes modelljének képernyője: fülsor a jegyzékből (s-usa-kit.ts), fejléc, a világ jelölései. Csak olyan világban érhető el, amelyben a részletes modell fut (`w.us`).
 * A beépített fülek sorrendje és azonosítója állandó; további füleket a `registerUsTab` vesz fel.
 */
import type { App } from '../app/app.ts';
import type { Page } from './shell.ts';
import type { World } from '../world/types.ts';
import { h } from './vdom.ts';
import { empty, note, tabs } from './kit.ts';
import { hasView, overview } from '../usa/view.ts';
import { day, registerUsTab, tabLabel, usTabs, wideTables, type UsTab } from './s-usa-kit.ts';
import { tabMap } from './s-usa-map.ts';
import { tabFed } from './s-usa-fed.ts';
import { tabStates } from './s-usa-states.ts';
import { tabLocal } from './s-usa-local.ts';
import { tabElect } from './s-usa-elect.ts';
import { tabParties } from './s-usa-party.ts';
import { tabPeople } from './s-usa-people.ts';
import { tabInst } from './s-usa-inst.ts';
import { tabLog } from './s-usa-log.ts';
import { tabData } from './s-usa-data.ts';

const always = (): boolean => true;
registerUsTab(
  { id: 'map', label: 'Térkép', render: tabMap, visible: always, order: 10 },
  { id: 'fed', label: 'Szövetségi', render: tabFed, visible: always, order: 20 },
  { id: 'states', label: 'Tagállamok', render: tabStates, visible: always, order: 30 },
  { id: 'local', label: 'Helyi', render: tabLocal, visible: always, order: 40 },
  { id: 'elect', label: 'Választások', render: tabElect, visible: always, order: 50 },
  { id: 'party', label: 'Pártok', render: tabParties, visible: always, order: 60 },
  { id: 'ppl', label: 'Politikusok', render: tabPeople, visible: always, order: 70 },
  { id: 'inst', label: 'Intézmények', render: tabInst, visible: always, order: 80 },
  { id: 'log', label: 'Napló', render: tabLog, visible: always, order: 90 },
  { id: 'data', label: 'Adatok', render: tabData, visible: always, order: 100 },
);

/** A nyitott fül; ismeretlen vagy nem látható azonosítónál az első. */
export function usTab(a: App, w: World): UsTab { const L = usTabs(w), id = a.v<string>('tab.usa', L[0].id); return L.find((t) => t.id === id) ?? L[0]; }

export function usa(a: App): Page {
  const w = a.w!; if (!hasView(w)) return { title: 'Egyesült Államok', body: empty('Ebben a világban nem fut az Egyesült Államok részletes modellje.') };
  const o = overview(w), cur = usTab(a, w), d0 = w.us!.d0;
  return {
    title: 'Egyesült Államok',
    sub: w.day > d0 ? `Dokumentált kezdőállapot: ${day(d0)}; minden későbbi esemény szimuláció` : `Dokumentált kezdőállapot: ${day(d0)}`,
    tabs: tabs(usTabs(w).map((t): [string, string] => [t.id, tabLabel(t, w)]), cur.id, (id) => a.set('tab.usa', id)),
    body: [o.sandbox ? h('p', { class: 'usb', key: 'sb' }, h('span', { class: 'ub' }, 'Homokozóban módosított világ')) : null, o.on ? null : note('A szövetségi rend most nem az alkotmányos rendben működik, ezért a részletes modell áll; az adatok az utolsó működő napjáról valók.'), h('div', { key: 't-' + cur.id, class: 'usa', ref: wideTables }, cur.render(a))],
  };
}
