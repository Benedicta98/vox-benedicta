/** A választási éjszaka állandó felirata: bemutató, nem élő számlálás; a megnyitott egységek száma és a sorrend. */
import { L } from '../i18n/ui.ts';
import { REVEAL_LABEL } from '../tv/reveal-text.ts';
import { CHANNEL, type Desk } from '../tv/rundown.ts';
import { h, type V } from './vdom.ts';

export const nightBadge = (d: Desk): V[] => [h('div', { class: 'air rvb', key: 'air' }, h('span', { class: 'live rev' }, L('BEMUTATÓ', 'RESULTS')), h('small', null, `${CHANNEL} · ${REVEAL_LABEL()}`)),
  h('div', { class: 'clock rvb', key: 'clk' }, h('b', null, d.status()), d.order() ? h('small', null, `${L('sorrend', 'order')}: ${d.order()}`) : null)];
