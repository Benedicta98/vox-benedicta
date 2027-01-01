/**
 * Az Egyesült Államok részletes modelljének képernyője: fülsor a jegyzékből (s-usa-kit.ts), fejléc, a világ jelölései. Csak olyan világban érhető el, amelyben a részletes modell fut (`w.us`).
 * A beépített fülek sorrendje és azonosítója állandó; további füleket a `registerUsTab` vesz fel.
 */
import type { App } from '../app/app.ts';
import type { Page } from './shell.ts';
import type { World } from '../world/types.ts';
import { h, type V } from './vdom.ts';
import { btn, empty, note, tabs } from './kit.ts';
import { hasView, overview } from '../usa/view.ts';
import { day, goUs, registerUsTab, tabLabel, usTabs, wideTables, type UsTab } from './s-usa-kit.ts';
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
import { pauseSum, usPause } from './s-usa-pause.ts';
import { tabCareer } from './s-usa-career.ts';
import { nightBtn } from './s-usa-night.ts';
import { L } from '../i18n/ui.ts';
import { tabSandbox } from './s-usa-sandbox.ts';
import { playerView } from '../usa/view.ts';
import { usPlay } from '../usa/util.ts';

const always = (): boolean => true;
/** Saját pálya csak a játszott Egyesült Államokban lehet, megfigyelőként nem; a homokozó a háttérben futó modellt is szerkesztheti, ha a játszma homokozó módú. */
export const careerOn = (w: World): boolean => usPlay(w) && w.mode !== 'observer', sandboxOn = (w: World): boolean => w.mode === 'sandbox' && !!w.us;
registerUsTab(
  { id: 'me', label: 'Saját pálya', render: tabCareer, visible: careerOn, order: 4, count: (w) => playerView(w)?.pend.length ?? 0 },
  { id: 'sbx', label: 'Homokozó', render: tabSandbox, visible: sandboxOn, order: 6 },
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

/** A nyitott fül. Amíg a játékos nem választott: karriermódban a saját pálya, homokozóban (pálya nélkül) a homokozó, különben a térkép. */
export function usTab(a: App, w: World): UsTab { const L = usTabs(w), id = a.v<string>('tab.usa', careerOn(w) && (w.mode !== 'sandbox' || w.player?.us) ? 'me' : usPlay(w) && sandboxOn(w) ? 'sbx' : 'map'); return L.find((t) => t.id === id) ?? L.find((t) => t.id === 'map') ?? L[0]; }

/** Telefonon a teljes képernyőre nyitott panel eltakarja a megállás dobozát: ilyenkor a szövege a lap tetején olvasható (saját pályánál; a nyitott kérdések lapján a kérdés maga áll ott). */
function stopCard(a: App, w: World): V | null {
  if (a.panel !== 'full' || !a.paused || !careerOn(w) || (a.paused.why === 'decision' && usTab(a, w).id === 'me' && playerView(w)?.pend.length)) return null; const u = usPause(w, a.paused.why, a.paused.day), x = u.brief ?? u, me = u.me && usTab(a, w).id !== 'me', shut = (): void => { a.paused = null; }, nb = nightBtn(a, u.y, { kind: me ? 'ghost' : 'pri' });
  return h('div', { class: 'card hot ustop', key: 'stop', role: 'status' }, h('h4', null, `Az idő megállt: ${x.title}`), nb && x.tease ? [h('p', { key: 'tz' }, x.tease), h('details', { class: 'spoil', key: 'sp' }, h('summary', null, L('Az eredmény röviden', 'The result in brief')), h('p', null, pauseSum(x)))] : h('p', null, x.body), h('div', { class: 'acts usact' }, me ? btn('Saját pálya', () => { a.ui['me.jump'] = a.paused?.day ?? 0; shut(); a.set('tab.usa', 'me'); }, { kind: 'pri' }) : null, nb, u.y !== undefined ? btn('Eredmények', () => { shut(); goUs(a, 'elect', { 'usa.el': 'res', 'usa.cy': u.y }); }, { kind: 'ghost' }) : null, btn('Tovább', () => { shut(); a.setSpeed(a.lastSpeed); }, { kind: 'quiet' })));
}
export function usa(a: App): Page {
  const w = a.w!; if (!hasView(w)) return { title: 'Egyesült Államok', body: empty('Ebben a világban nem fut az Egyesült Államok részletes modellje.') };
  const o = overview(w), cur = usTab(a, w), d0 = w.us!.d0;
  return {
    title: 'Egyesült Államok',
    sub: [w.day > d0 ? `Dokumentált kezdőállapot: ${day(d0)}; minden későbbi esemény szimuláció` : `Dokumentált kezdőállapot: ${day(d0)}`, o.sandbox ? [' ', h('span', { class: 'ub me', key: 'sb' }, 'Homokozóban módosított világ')] : null],
    tabs: tabs(usTabs(w).map((t): [string, string, number | undefined, boolean] => [t.id, tabLabel(t, w), t.count?.(w) || undefined, true]), cur.id, (id) => a.set('tab.usa', id)),
    body: [stopCard(a, w), o.on ? null : note('A szövetségi rend most nem az alkotmányos rendben működik, ezért a részletes modell áll; az adatok az utolsó működő napjáról valók.'), h('div', { key: 't-' + cur.id, class: 'usa', ref: wideTables }, cur.render(a))],
  };
}
