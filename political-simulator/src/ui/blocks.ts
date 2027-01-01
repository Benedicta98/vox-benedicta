/**
 * Közös építőelemek: eredetjelölés, párbeszédlap, összecsukható jelmagyarázat, sávos idővonal, kétoszlopos összehasonlítás.
 * Mindegyik tiszta nézet: adatot kap, és a virtuális DOM egy elemét adja vissza; állapotot csak a felületi kulcsok (App.ui) között tart.
 */
import type { App } from '../app/app.ts';
import { dayOf } from '../core/calendar.ts';
import { L } from '../i18n/ui.ts';
import { hover } from './charts.ts';
import { iconBtn, icon } from './kit.ts';
import { isNarrow } from './layout.ts';
import { FENCE, yearTicks } from './series.ts';
import { type Child, h, render, type V } from './vdom.ts';

// ---------- eredetjelölés ----------
/** doc: dokumentált tény; sim: a szimulációban keletkezett; none: nincs adat */
export type Prov = 'doc' | 'sim' | 'none';
export const provWord = (k: Prov): string => (k === 'doc' ? L('dokumentált', 'documented') : k === 'sim' ? L('szimuláció', 'simulation') : L('nincs adat', 'no data'));
/** Jelvény: telt = dokumentált, szaggatott körvonal = szimuláció. A `text` a dokumentált jelvény szavát pontosíthatja; a szimulációé állandó. */
export const prov = (k: Prov, text?: string): V => h('span', { class: `pv ${k}` }, k === 'sim' ? provWord(k) : text ?? provWord(k));
/** A hozzá tartozó bal oldali vonal osztálya egy blokkhoz: folytonos csak a dokumentált adaté, a szimulált szaggatott, a `none` (nincs adat, becslés) pontozott (css/person.css). */
export const provLine = (k: Prov): string => (k === 'doc' ? 'pvl' : `pvl ${k}`);

// ---------- párbeszédlap ----------
export interface Sheet { title: string; body: () => Child; foot?: () => Child; wide?: boolean }
let sheet: Sheet | null = null, back: HTMLElement | null = null, box: HTMLElement | null = null, fresh = false;
/** Megnyitja a párbeszédlapot; a háttér addig nem kattintható és nem fókuszálható. Egyszerre egy lap lehet nyitva. */
export function openSheet(a: App, s: Sheet): void { back = (document.activeElement as HTMLElement | null) ?? null; sheet = s; fresh = true; a.redraw(); }
export function closeSheet(a: App): void { if (!sheet) return; sheet = null; a.redraw(); }
export const sheetOpen = (): boolean => !!sheet;
/** A keret rajzolása hívja minden képfrissítéskor. */
export function drawSheet(a: App): void {
  if (!sheet && !box) return;
  const app = document.getElementById('app');
  if (!box) {
    box = document.createElement('div'); box.id = 'sheet'; document.body.append(box);
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeSheet(a); } });
  }
  const s = sheet; if (app) app.inert = !!s;
  render(box, s ? h('div', { class: 'shb', key: 's', onclick: (e: MouseEvent) => { if (e.target === e.currentTarget) closeSheet(a); } },
    h('div', { class: `sht${s.wide ? ' wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sht-t', tabindex: '-1' },
      h('header', null, h('h2', { id: 'sht-t' }, s.title), iconBtn('x', L('Bezárás', 'Close'), () => closeSheet(a))),
      h('div', { class: 'sb' }, s.body()), s.foot ? h('footer', null, s.foot()) : null)) : null);
  if (s && fresh) { fresh = false; box.querySelector<HTMLElement>('.sht')?.focus(); }
  if (!s && back) { if (back.isConnected) back.focus(); back = null; }
}

// ---------- összecsukható jelmagyarázat ----------
/** Jelmagyarázat egy gombnyi címmel; keskeny képernyőn alapból csukva. A játékos választása a `key` alatt megmarad. */
export function legendBox(a: App, key: string, title: string, body: Child): V {
  const k = 'lgd.' + key, open = a.v(k, !isNarrow());
  return h('div', { class: 'lgd' }, h('button', { type: 'button', 'aria-expanded': open ? 'true' : 'false', title: open ? L('Összecsukás', 'Collapse') : L('Kinyitás', 'Expand'), onclick: () => a.set(k, !open) }, h('span', null, title), icon(open ? 'shut' : 'open', 15)), open ? h('div', { class: 'lb' }, body) : null);
}

// ---------- sávos idővonal ----------
export interface LaneSeg { from: number; to: number; color?: string; /** sim: szaggatott, áttetsző sáv; doc vagy hiányzó: telt sáv */ kind?: Prov; /** lezárult: halványabb */ past?: boolean; /** keresztvonal a végén: megszűnés */ end?: boolean }
export interface LaneMark { at: number; kind?: Prov }
export interface Lane { key: string; name: string; segs: LaneSeg[]; marks?: LaneMark[]; /** buborék HTML-je: a hívó felel a nevek védett alakjáért (charts.ts: esc) */ tip?: string; on?: () => void; off?: boolean }
export interface LaneO { from: number; to: number; label: string; /** függőleges jelölések, például választások */ marks?: { day: number; label: string }[]; /** összekötés két sáv között */ links?: { at: number; a: number; b: number; color: string; dash?: boolean }[]; /** a lejátszófej napja */ cursor?: number; ticks?: number }
/** A buborék HTML-je felolvasható szövegként: a sortörésből pontosvessző, a kiemelés végéből vessző lesz, a szöveg elején és végén nem marad írásjel. */
export const spokenTip = (html: string): string => html.replace(/<br\s*\/?>/g, '; ').replace(/<\/b>(?=\s*[^\s;<])/g, ', ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+([,;])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,;]+|[\s,;]+$/g, '');
export function lanes(rows: Lane[], o: LaneO): V {
  const span = Math.max(1, o.to - o.from), X = (d: number): string => (Math.max(0, Math.min(1, (d - o.from) / span)) * 100).toFixed(2) + '%', fence = (o.marks?.length ?? 0) > FENCE;
  const mid = (i: number): string => `calc(var(--lh)*${i + 0.5})`;
  return h('div', { class: 'lanes', role: 'group', 'aria-label': o.label },
    h('div', { class: 'ax', 'aria-hidden': 'true' }, yearTicks(o.from, o.to, o.ticks).map((y) => h('span', { key: y, style: `left:${X(dayOf(y, 1, 1))}` }, String(y)))),
    h('div', { class: 'bg', 'aria-hidden': 'true' }, yearTicks(o.from, o.to, o.ticks).map((y) => h('i', { key: 'y' + y, style: `left:${X(dayOf(y, 1, 1))}` })),
      (o.marks ?? []).map((m, i) => h('u', { key: 'm' + i, class: fence ? 's' : '', style: `left:${X(m.day)}` })),
      (o.links ?? []).map((l, i) => h('b', { key: 'l' + i, class: l.dash ? 'dash' : '', style: `left:${X(l.at)};top:${mid(Math.min(l.a, l.b))};height:calc(var(--lh)*${Math.abs(l.a - l.b)});--c:${l.color}` })),
      o.cursor === undefined ? null : h('em', { style: `left:${X(o.cursor)}` })),
    rows.map((r) => h(r.on ? 'button' : 'div', { key: r.key, type: r.on ? 'button' : undefined, class: `lane${r.off ? ' off' : ''}`, onclick: r.on, role: r.tip && !r.on ? 'img' : undefined, 'aria-label': r.tip ? `${r.name}: ${spokenTip(r.tip)}` : undefined, ...(r.tip ? hover(() => r.tip!) : {}) },
      h('span', { class: 'nm' }, r.name),
      h('span', { class: 'tr' }, r.segs.map((s, i) => h('i', { key: i, class: `${s.kind === 'sim' ? 'sim ' : ''}${s.past ? 'past ' : ''}${s.end ? 'end' : ''}`, style: `left:${X(s.from)};width:${(Math.max(0, Math.min(s.to, o.to) - Math.max(s.from, o.from)) / span * 100).toFixed(2)}%;${s.color ? `--c:${s.color}` : ''}` })),
        (r.marks ?? []).map((m, i) => h('s', { key: 'k' + i, class: m.kind === 'sim' ? 'sim' : '', style: `left:${X(m.at)}` }))))));
}

// ---------- kétoszlopos összehasonlítás ----------
export interface CmpSide { title: Child; sub?: Child; prov?: Prov }
/** `diff`: a két oldal eltér; ezt vonal és az „eltér” szó jelzi, nem csak szín. */
export interface CmpRow { label: string; a: Child; b: Child; diff?: boolean }
export function compare(A: CmpSide, B: CmpSide, rows: CmpRow[]): V {
  const head = (s: CmpSide, k: string): V => h('div', { class: 'hd', key: k }, h('span', null, s.title), s.prov ? prov(s.prov) : null, s.sub ? h('small', null, s.sub) : null), c = (r: CmpRow): string => (r.diff ? 'df' : '');
  return h('div', { class: 'cmp' }, h('div', { class: 'lb', key: 'h' }), head(A, 'ha'), head(B, 'hb'),
    rows.map((r, i) => [h('div', { class: 'lb', key: 'l' + i }, r.label, r.diff ? h('small', null, L('eltér', 'differs')) : null), h('div', { class: c(r), key: 'a' + i }, r.a), h('div', { class: c(r), key: 'b' + i }, r.b)]));
}
