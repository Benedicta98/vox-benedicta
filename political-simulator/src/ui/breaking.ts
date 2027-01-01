/**
 * Rendkívüli hírsáv: a súlyos friss hír magától megjelenik a színpad alján, a hírcsík helyén, így egyetlen vezérlőt sem takar.
 * Az időt nem állítja meg. Megnyitható teljes adásként, bezárható, és a Beállításokban kikapcsolható.
 */
import type { App } from '../app/app.ts';
import type { News, World } from '../world/types.ts';
import { L } from '../i18n/ui.ts';
import { topicName, breakingProgram } from '../tv/rundown.ts';
import { usPlay } from '../usa/util.ts';
import { iconBtn } from './kit.ts';
import { isNarrow } from './layout.ts';
import { h, type V } from './vdom.ts';

/** ennél súlyosabb hír kerül a sávba (ugyanaz a küszöb, mint a tévéműsor rendkívüli adásánál) */
export const HEAVY = 0.6;
/** legalább ennyi ideig marad kint egy hír (a gyorsan futó időben sem villódzik), és legfeljebb eddig (ezredmásodperc) */
export const HOLD = 8000, MAX = 16000;
interface State { world: string; /** a megnyitáskor már létező hírek nem kerülnek ki */ from: number; id: string; at: number; done: Set<string> }
let st: State = { world: '', from: 0, id: '', at: 0, done: new Set() };

/** A sávba való hír: a megnyitás óta keletkezett, elég súlyos, legfeljebb tíznapos, még nem láttuk. Választási eredmény nem kerül ide: azt a bemutató nyitja meg. */
export function candidate(w: World, from: number, done: ReadonlySet<string>): News | null {
  let b: News | null = null; const l = w.nation.news; for (let i = l.length - 1; i >= 0 && w.day - l[i].day <= 10; i--) { const x = l[i]; if (x.w > HEAVY && x.day > from && !done.has(x.id) && !x.data?.election && (!b || x.w > b.w)) b = x; } return b;
}
/** Léptetés a valós idő szerint; a mutatandó hír azonosítója vagy üres szöveg. Tiszta függvény a saját állapotán. */
export function step(s: State, w: World, now: number): string {
  if (s.world !== w.id) Object.assign(s, { world: w.id, from: w.day, id: '', at: 0, done: new Set() });
  const age = now - s.at; if (s.id && age < HOLD) return s.id; const x = candidate(w, s.from, s.done);
  if (x) { s.id = x.id; s.at = now; s.done.add(x.id); for (const q of w.nation.news.slice(-60)) if (q.w > HEAVY && q.w <= x.w) s.done.add(q.id); /* a közben történt kisebb hírek nem sorakoznak fel utólag */ } else if (s.id && age > MAX) s.id = '';
  return s.id;
}
export const fresh = (): State => ({ world: '', from: 0, id: '', at: 0, done: new Set() });
const item = (a: App): News | undefined => a.w?.nation.news.find((x) => x.id === st.id);
export function stripOn(a: App): boolean {
  if (!a.w || !a.settings.strip || a.stage.place === 'tv' || a.stage.loading || (a.paused && isNarrow())) return false; return !!step(st, a.w, performance.now()) && !!item(a);
}
export function strip(a: App): V | null {
  const w = a.w!, x = item(a); if (!x) return null; const close = (): void => { st.id = ''; a.redraw(); }, tv = !usPlay(w) && !a.stage.failed && a.stage.quality !== 'off';
  const open = (): void => { close(); if (tv) void a.air(breakingProgram(w, x)); else a.go(usPlay(w) ? 'world' : 'archive', usPlay(w) ? { 'tab.world': 'news' } : { 'tab.archive': 'ev' }); };
  return h('div', { class: 'brk', role: 'status', key: 'brk' + x.id }, h('b', null, L('RENDKÍVÜLI', 'BREAKING')), h('em', null, L('szimuláció', 'simulation')), h('button', { type: 'button', class: 'bt', onclick: open, title: tv ? L('Megnyitás teljes adásként', 'Open as a full broadcast') : L('Megnyitás', 'Open') }, h('small', null, topicName(x.topic)), h('span', null, x.title), h('i', null, tv ? L('Adás', 'Watch') : L('Megnyitás', 'Open'))), iconBtn('x', L('Hírsáv bezárása', 'Close the news strip'), close));
}
