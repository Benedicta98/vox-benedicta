/** Az adás feliratai: felső sáv (állandó szimulációs jelzés, vezérlők), névtábla, felirat, hírcsík; a mozi nézet és a helyszínek jelzése. */
import type { App } from '../app/app.ts';
import { fmtDate } from '../core/calendar.ts';
import { getLang, L } from '../i18n/ui.ts';
import { CHANNEL } from '../tv/rundown.ts';
import { nightBadge } from './elect-hud.ts';
import { paintGlobe } from './globeview.ts';
import { iconBtn } from './kit.ts';
import { isNarrow, textScale } from './layout.ts';
import { firstOf, refocus } from './refocus.ts';
import { type Child, h } from './vdom.ts';

const stageBox = (): HTMLElement | null => document.getElementById('stage');
/** mozi nézet: az oldalpanel az adás idejére becsukódik */
export const inTheatre = (a: App): boolean => a.panel === 'closed';
let back: App['panel'] | null = null, seen: unknown = null;
/** A mozi nézet kapcsolója a képen, illetve keskeny képernyőn a panel fejlécében; a váltás mindkettőt újraépíti. */
const BACK = (): string => L('Panel vissza', 'Show the panel'), THEATRE = (): string => L('Mozi nézet: panel nélkül', 'Theatre view: no panel');
export function setTheatre(a: App, on: boolean): void {
  a.ui['tv.big'] = on; if (on && a.panel !== 'closed') { back = a.panel; a.panel = 'closed'; } else if (!on && a.panel === 'closed') { a.panel = back ?? 'open'; back = null; } a.redraw();
  const want = on ? BACK() : THEATRE(); refocus(() => firstOf(`.tvc [aria-label="${want}"]`, `.handle [aria-label="${want}"]`, '.tvc .ib', '#panel .pb'));
}
/**
 * Az adás bezárása a játékos kérésére. A megnyomott gomb az adással együtt eltűnik, ezért a fókusz a panel tartalmára kerül; a mozi nézetben becsukott panel ehhez azonnal visszajön, nem
 * csak a következő rajzolás után (tvSync). Ha a panelt a játékos maga csukta be, csukva marad, és a fókusz a megnyitógombra, annak híján a térkép első vezérlőjére kerül.
 */
export function closeAir(a: App): void {
  if (back && a.panel === 'closed') a.panel = back; back = null; a.endAir();
  refocus(() => (a.panel === 'closed' ? firstOf('#panel .handle .ib', '#hud .hl button') : firstOf('#panel .pb')), 600);
}
/** Rajzolás után: a feliratok mért helyét átadja a rendezőnek, az adás végén pedig visszaállítja a panelt és a térkép színezését. */
export function tvSync(a: App): void {
  const B = a.stage.tv?.ready ? a.stage.tv : null;
  if (B && seen !== B) { seen = B; if (a.v('tv.big', false) && a.panel !== 'closed') setTheatre(a, true); }
  if (!B) { if (seen && !a.stage.loading) { seen = null; if (back && a.panel === 'closed') { a.panel = back; a.redraw(); } back = null; if (a.w && a.stage.place === 'globe') paintGlobe(a, true); } return; }
  if (back && a.panel !== 'closed') { back = null; a.ui['tv.big'] = false; }
  const s = stageBox(), top = s?.querySelector('.tvt'), sub = s?.querySelector('.tvs') ?? s?.querySelector('.crawl'); if (!s || !top || !sub) return;
  const q = s.getBoundingClientRect(), t = Math.round(top.getBoundingClientRect().bottom - q.top), b = Math.round(q.bottom - sub.getBoundingClientRect().top), ts = textScale(), low = Math.round((isNarrow() ? 46 : 62) * ts);
  if (t !== B.hud.top || b !== B.hud.bottom || low !== B.hud.lower || ts !== B.hud.ts) { B.hud = { top: t, bottom: b, lower: low, ts }; a.stage.poke(); }
}
export function tvHud(a: App): Child {
  const B = a.stage.tv; if (!B?.ready) return null;
  const l = B.line, c = l && (l.set === 'hq' ? null : B.prog.cast[l.who]), said = new Set(B.log.slice(0, -1).map((x) => x.who)), nar = isNarrow(), big = inTheatre(a);
  const low = B.geo ? l?.lower ?? null : c ? (said.has(c.name) ? null : [c.name, c.role]) : l?.lower ?? null, show = low && !B.full && (B.geo || B.lineT < 7), w = stageBox()?.clientWidth ?? 720;
  const theatre = iconBtn(big ? 'right' : 'expand', big ? BACK() : THEATRE(), () => setTheatre(a, !big), big);
  const keys = nar && !big ? null /* keskeny képernyőn a panel fejlécében van a mozi nézet és a vezérlés */ : [iconBtn(B.paused ? 'play' : 'pause', B.paused ? L('Folytatás', 'Resume') : L('Szünet', 'Pause'), () => { B.setPaused(!B.paused); a.redraw(); }), iconBtn('next', L('Következő', 'Next'), () => { B.next(); a.redraw(); }), iconBtn(a.snd.mode === 'off' ? 'mute' : 'sound', L('Beszéd ki/be', 'Speech on/off'), () => { a.settings.voice = a.settings.voice === 'off' ? 'auto' : 'off'; a.saveSettings(); }), B.night ? iconBtn('up', L('Gyorsabb bemutatás', 'Faster'), () => { B.speed = B.speed > 2 ? 1 : B.speed * 2; }) : null, theatre, iconBtn('x', L('Adás bezárása', 'Close broadcast'), () => closeAir(a))];
  return [h('div', { class: `tvt${B.night ? ' nt' : ''}`, key: 'tvt' }, h('div', { class: 'tvl' }, B.night ? nightBadge(B.night) : h('div', { class: 'air', key: 'air' }, h('span', { class: 'live' }, L('SZIMULÁCIÓ', 'SIMULATION')), h('small', null, `${CHANNEL} · ${fmtDate(B.prog.day, getLang(), nar)}`))), keys && h('div', { class: `tvc${nar ? ' show' : ''}`, key: 'c' + (nar ? 1 : 0) + (big ? 'b' : '') }, keys)),
    h('div', { class: 'tvb', key: 'tvb' }, show ? h('div', { class: 'lower', key: 'lo' + low[0] }, h('b', null, low[0]), h('span', null, low[1])) : null,
      a.settings.subs ? h('div', { class: 'tvs', key: 'sub' }, l ? h('span', null, subPart(l.text, B.lineT, a.snd.mode === 'off' ? 16 : 14, subLimit(w, nar))) : null) : null,
      h('div', { class: 'crawl', key: 'cr' }, h('b', null, CHANNEL), h('div', { key: B.prog.id, style: `--d:${Math.max(30, B.prog.ticker.join('   ').length * 0.16)}s` }, B.prog.ticker.join('  \u25AA  '))))];
}
/** ennyi betű fér el két feliratsorban; a betűméret képlete a tv.css .tvs szabályával azonos */
export const subLimit = (w: number, nar: boolean): number => { const f = Math.min(18, Math.max(13, w * 0.022)) * textScale(); return Math.max(36, Math.floor(((w * (nar ? 0.94 : 0.84) - 20) / (f * 0.53)) * 2 * 0.9)); };
/** A hosszú mondatokat a felirat a beszéd ütemében, legfeljebb két soros részletekben mutatja. */
export function subPart(s: string, tm: number, cps: number, max: number): string {
  if (s.length <= max) return s; const out: string[] = []; let c = '';
  for (const x of s.split(' ')) { if (c && ((c + ' ' + x).length > max || (c.length > max * 0.6 && /[,.;:!?]$/.test(c)))) { out.push(c); c = x; } else c = c ? c + ' ' + x : x; } if (c) out.push(c);
  let q = tm * cps; for (const o of out) { if (q < o.length) return o; q -= o.length; } return out[out.length - 1];
}
/** A 3D-s helyszínek állandó jelzése: a terem stilizált, az állapot a szimulációé. */
export const roomTag = (walking: boolean): Child => h('div', { class: `rmt${walking ? ' w' : ''}`, key: 'rmt' }, h('b', null, L('SZIMULÁCIÓ', 'SIMULATION')), h('span', null, L('stilizált helyszín', 'stylised place')));
