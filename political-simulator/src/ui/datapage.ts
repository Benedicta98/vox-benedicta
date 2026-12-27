/** Adatforrások, dokumentált tények, frissítőcsomagok kezelése. */
import type { App } from '../app/app.ts';
import { h, type V } from './vdom.ts';
import { btn, empty, note, sec, toggle } from './kit.ts';
import { kv as storage } from '../save/store.ts';
import { table } from './charts.ts';
import { HU_FACTS, SOURCES } from '../institutions/modules/hungary.ts';
import { COUNTRY_META, GEO } from '../world/data.ts';
import { type DataPackage, diff, fetchWorldBank, validate, versionOf } from '../data/packages.ts';
import { copyText } from './saves.ts';
import { t } from '../i18n/ui.ts';
import { KNOWN } from '../world/known.ts';
import { ROW } from '../world/data.ts';
import { fmtDate, parseDay } from '../core/calendar.ts';
const link = (title: string, url: string): V => h('a', { href: url, target: '_blank', rel: 'noopener' }, title);
/** Heti automatikus ellenőrzés induláskor. Csak jelzi az új adatokat: telepíteni mindig a játékos telepít, a futó világ sosem változik. */
export async function autoCheck(a: App): Promise<void> {
  if (!a.settings.autoData || window.top !== window || Date.now() - +(storage.get('gps.dataCheck') ?? 0) < 7 * 864e5) return; storage.set('gps.dataCheck', String(Date.now()));
  try { const p = await fetchWorldBank(() => {}); if (a.packs.some((q) => q.pkg.id === p.id) || !diff(p).length) return; a.ui['dp.new'] = p; a.toast(`Új nyílt adatok érhetők el: ${p.title}. A Beállítás Adatok fülén előnézheted.`); a.redraw(); } catch { /* nincs kapcsolat: a következő héten újra próbálja */ }
}
export function dataPage(a: App): V[] {
  const src = new Map(SOURCES.map((s) => [s.id, s])), pend = a.v<DataPackage | null>('dp.new', null), d = pend ? diff(pend) : [], all = a.v('dp.all', false);
  return [
    sec('Adatverzió', h('p', null, h('b', null, versionOf(a.packs)), a.w ? h('small', { style: 'display:block' }, `Ez a játszma: ${a.w.dataVersion}. Az elindított világot frissítés nem írja át.`) : null)),
    sec('Frissítés', note('A friss értékek csak az ezután indított játszmák kiinduló állapotát módosítják. Minden csomag forráshoz kötött, előnézhető és visszavonható.'), toggle('Heti automatikus ellenőrzés', a.settings.autoData, (v) => { a.settings.autoData = v; a.saveSettings(); }, 'A Világbank nyílt adatait kérdezi le; telepíteni csak te tudod.'), h('div', { class: 'acts' }, btn(a.v('dp.busy', '') || 'Lekérés a Világbanktól', () => { a.set('dp.busy', 'Lekérés…'); void fetchWorldBank((i, n, w) => a.set('dp.busy', `${i}/${n} ${w}`)).then((p) => { a.ui['dp.busy'] = ''; a.set('dp.new', p); }).catch((e) => { a.ui['dp.busy'] = ''; a.toast(`A lekérés nem sikerült (${(e as Error).message}). Ezen az oldalon a külső kapcsolat tiltva lehet; saját gépről futtatva működik, vagy illessz be adatcsomagot.`, false); }); }, { small: true, kind: 'pri', off: !!a.v('dp.busy', '') })),
      h('textarea', { placeholder: 'Adatcsomag (JSON) beillesztése: mutatók, választási eredmények, kormányok, szabályok, tagságok', 'aria-label': 'Adatcsomag', style: 'margin-top:10px;min-height:64px', oninput: (e: Event) => { a.ui['dp.txt'] = (e.target as HTMLTextAreaElement).value; } }), h('div', { class: 'acts' }, btn('Csomag ellenőrzése', () => { try { const r = validate(JSON.parse(a.v('dp.txt', ''))); if (r.errors.length) a.toast(r.errors.slice(0, 3).join(' '), !!r.ok); if (r.ok) a.set('dp.new', r.ok); } catch { a.toast('Ez nem érvényes JSON.', false); } }, { small: true })),
      pend ? h('div', { class: 'card', style: 'margin-top:12px' }, h('h4', null, pend.title), h('p', null, h('small', null, 'Forrás: ', link(pend.source.title, pend.source.url), ` · ${d.length} eltérés`)), d.length ? table({ head: ['Adat', 'Most', 'Új'], rows: d.slice(0, all ? 600 : 12).map((x) => [x.label, x.from, x.to]) }) : empty('Nincs eltérés a jelenlegi adatokhoz képest.'), h('div', { class: 'acts' }, btn('Telepítés', () => { a.ui['dp.new'] = null; a.setPacks([...a.packs.filter((p) => p.pkg.id !== pend.id), { pkg: pend, active: true, at: Date.now() }]); a.toast('Telepítve. Az új játszmák ezekkel az adatokkal indulnak.'); }, { kind: 'pri', small: true, off: !d.length }), d.length > 12 ? btn(all ? 'Rövidebben' : 'Összes eltérés', () => a.set('dp.all', !all), { small: true }) : null, btn(t('Mégse'), () => a.set('dp.new', null), { small: true, kind: 'quiet' }))) : null,
      a.packs.length ? h('div', { class: 'list' }, a.packs.map((p) => h('div', { key: p.pkg.id, class: 'li' }, h('span', { class: 'm' }, h('b', null, p.pkg.title), h('small', null, `${p.pkg.patches.length + (p.pkg.facts?.length ?? 0)} adat · ${p.active ? 'érvényben' : 'visszavonva'}`)), btn(p.active ? 'Visszavonás' : 'Visszakapcsolás', () => a.setPacks(a.packs.map((q) => (q === p ? { ...q, active: !q.active } : q))), { small: true }), btn('Kód', () => { void copyText(JSON.stringify(p.pkg)).then((ok) => a.toast(ok ? 'A csomag a vágólapon van.' : 'A vágólap nem elérhető.', ok)); }, { small: true, kind: 'quiet' })))) : null),
    sec('Magyarország: dokumentált tények', h('div', { class: 'list' }, HU_FACTS.map((f, i) => { const s = src.get(f.src); return h('div', { key: i, class: 'nw' }, h('b', null, f.title), h('small', null, f.date, ' · ', s ? link(s.title, s.url) : f.src)); }))),
    sec('Források', h('div', { class: 'list' }, SOURCES.map((s) => h('div', { key: s.id, class: 'nw' }, link(s.title, s.url), h('small', null, `lekérdezve: ${s.date}`))), h('div', { class: 'nw' }, link(COUNTRY_META.source, COUNTRY_META.url), h('small', null, `országadatok, kiadás: ${COUNTRY_META.retrieved}`)), h('div', { class: 'nw' }, link('Natural Earth', 'https://www.naturalearthdata.com/'), h('small', null, GEO.source)), h('div', { class: 'nw' }, link('Domborzati kép: three-globe', 'https://www.npmjs.com/package/three-globe'), h('small', null, 'MIT licenc, kicsinyítve')))),
    sec('Más országok: friss választási eredmények', note('Ahol nincs friss sor, a World Factbook adata érvényes. A mandátumok dokumentáltak, a tartományi megoszlás becslés.'), h('div', { class: 'list' }, Object.entries(KNOWN).filter(([, k]) => k.date).sort((x, y) => (y[1].date! < x[1].date! ? -1 : 1)).map(([id, k]) => h('div', { key: id, class: 'nw' }, h('b', null, `${ROW.get(id)?.hu ?? id}: ${k.rows.slice(0, 3).map((r) => `${r[1]} ${r[2]}`).join(', ')}`), h('small', null, `${fmtDate(parseDay(k.date!))} · `, k.url ? link(k.src, k.url) : k.src))))),
    sec('Mi becslés', note('A választókerületi határok sematikus rajzok, a kerületi erőviszonyok az országos listás eredményből becsült területi mintázatok. Külföldön a körzetek, a pártok területi ereje és a kiemelten nem forrásolt kormányösszetételek levezetett értékek. A vármegyei gazdasági mutatók, a 2018-as és 2022-es makroadatok kerekítések. A szereplők, a hangjuk és az arcuk kitalált. Ami a kezdőnap után történik, szimuláció.')),
  ];
}
