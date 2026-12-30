/**
 * A felület közös elemei. A virtuális DOM, a gombok, fülek, mérők és a diagramok a Global Political Simulator 2.0 felületi készletéből
 * származnak, változtatás nélkül; ez a fájl a közös készlet homlokzata, és a Zeneakadémia Manager saját kiegészítéseit tartalmazza.
 */
import { h, type Child, type V } from '../../../political-simulator/src/ui/vdom.ts';
import { figure, lineChart, table, CAT } from '../../../political-simulator/src/ui/charts.ts';
import { dayOf, fmtDate, num, ymd } from '../engine/index.ts';
export { h, render, type Child, type V } from '../../../political-simulator/src/ui/vdom.ts';
export { btn, iconBtn, icon, tabs, seg, sec, kv, empty, dot, note, stat, meter, row, slider, select, field, toggle } from '../../../political-simulator/src/ui/kit.ts';
export { table, bars, stack, hemicycle, spark, CAT, hover, esc } from '../../../political-simulator/src/ui/charts.ts';

/** A Zeneakadémia Manager saját ikonjai (a közös készletben nincs megfelelőjük), a közös készlet rajzolási módjával. */
const ZI: Record<string, string> = { eye: 'M2.5 12s3.5-6.2 9.5-6.2 9.5 6.2 9.5 6.2-3.5 6.2-9.5 6.2S2.5 12 2.5 12zM12 9.1a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z' };
export const zicon = (n: string, size = 20): V => h('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'ico', 'aria-hidden': 'true' }, h('path', { d: ZI[n], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
/** Ikongomb saját ikonnal; a kinézete és a kapcsolóállapota a közös készlet ikongombjáé. */
export const zib = (ico: string, label: string, f: () => void, on = false): V => h('button', { type: 'button', class: `ib${on ? ' on' : ''}`, 'aria-label': label, title: label, onclick: f, 'aria-pressed': on ? 'true' : 'false' }, zicon(ico));
export const pc = (x: number, dg = 0): string => `${num(x * 100, dg)}%`;
/** 0…1 közötti modellérték 0–100-as pontszámként. */
export const pts = (x: number): string => String(Math.round(x * 100));
export const dt = (d: number): string => fmtDate(d, 'hu', true);
export const yr = (d: number): number => ymd(d).y;
export const tag = (text: string, kind: 'doc' | 'sim' | 'you' | '' = '', hint?: string): V => h('span', { class: `tg ${kind}`, title: hint }, text);
export const DOC = (): V => tag('dokumentált', 'doc', 'Nyilvános forrásból származó, dokumentált adat (hivatalos intézményi forrás, nyilvántartás, sajtó, lexikon vagy Wikidata); a forrás az adat mellett megnyitható.');
export const SIM = (): V => tag('szimulált', 'sim', 'A szimuláció eredménye: nem valós adat és nem előrejelzés.');
export const box = (kind: 'doc' | 'sim' | 'mod', title: string, ...c: Child[]): V => h('div', { class: `box ${kind}` }, h('h4', null, title), c);
export const head = (title: Child, sub?: Child, extra?: Child): V => h('div', { class: 'ph' }, h('h2', null, title), sub ? h('p', null, sub) : null, extra);
export const grid = (...c: Child[]): V => h('div', { class: 'zg' }, c);
export const ev = (day: number, text: Child, sub?: Child): V => h('div', { class: 'ev' }, h('time', null, dt(day)), h('p', null, text, sub ? h('small', null, sub) : null));
/** Egy pedagógiai dimenzió sávja: jelölő az értéknél, vékony vonal a viszonyítási értéknél, színes szakasz az elmozdulásnál. */
export function dimRow(name: string, lo: string, hi: string, v: number, o: { ref?: number; from?: number; val?: string; hint?: string } = {}): V {
  const x = (q: number): string => `${Math.max(0, Math.min(100, q * 100)).toFixed(1)}%`;
  return h('div', { class: 'dim', title: o.hint }, h('div', { class: 'hd' }, h('b', null, name), h('small', null, o.val ?? pts(v))),
    h('div', { class: 'tr' }, o.from !== undefined && Math.abs(o.from - v) > 0.004 ? h('s', { style: `left:${x(Math.min(o.from, v))};width:${x(Math.abs(o.from - v))}` }) : null, o.ref !== undefined ? h('u', { style: `left:${x(o.ref)}` }) : null, h('i', { style: `left:calc(${x(v)} - 1.5px)` })),
    h('div', { class: 'ends' }, h('span', null, lo), h('span', null, hi)));
}
export interface YSer { name: string; v: number[] }
/** Évenkénti idősor diagramja táblázatra váltható kerettel (a GPS diagramkészletével). */
export function yearFig(open: boolean, toggle: () => void, title: Child, years: number[], sers: YSer[], o: { unit?: string; scale?: number; dg?: number; zero?: boolean; note?: Child } = {}): V {
  const S = sers.map((s, k) => ({ name: s.name, color: CAT[k % CAT.length], v: s.v })), n = Math.max(0, ...S.map((s) => s.v.length)), unit = o.unit ?? '', scale = o.scale ?? 1, dg = o.dg ?? 0;
  if (n < 2) return h('figure', { class: 'fig' }, h('figcaption', null, h('span', null, title)), h('p', { class: 'empty' }, 'Az idősor az első lezárt év után jelenik meg.'));
  const y0 = years[years.length - n] ?? years[0] ?? 2000;
  return figure(title, { legend: S.map((s) => [s.name, s.color] as [string, string]), open, toggle, note: o.note,
    chart: lineChart({ series: S, from: dayOf(y0, 8, 31), step: 365.25, unit, scale, dg, zero: o.zero, h: 170 }),
    table: () => ({ head: ['Év', ...S.map((s) => s.name + (unit ? ` (${unit.trim()})` : ''))], rows: Array.from({ length: n }, (_, k) => n - 1 - k).slice(0, 60).map((k) => [String(y0 + k), ...S.map((s) => { const v = s.v[k - (n - s.v.length)]; return v === undefined ? '–' : num(v * scale, dg); })]) }) });
}
export const tbl = (head: string[], rows: (string | number | V)[][]): V => h('div', { class: 'zt' }, table({ head, rows }));
