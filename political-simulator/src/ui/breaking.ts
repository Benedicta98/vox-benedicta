/**
 * Rendkívüli hírsáv: a súlyos friss hír magától megjelenik a színpad alján, a hírcsík helyén, így egyetlen vezérlőt sem takar.
 * Az időt nem állítja meg. Megnyitható teljes adásként, bezárható, és a Beállításokban kikapcsolható.
 */
import type { App } from '../app/app.ts';
import type { News, World } from '../world/types.ts';
import { getLang, L } from '../i18n/ui.ts';
import { fmtDate } from '../core/calendar.ts';
import { topicName, breakingProgram } from '../tv/rundown.ts';
import { usPlay } from '../usa/util.ts';
import { iconBtn } from './kit.ts';
import { isNarrow } from './layout.ts';
import { noAir } from '../app/on-air.ts';
import { firstOf, refocus } from './refocus.ts';
import { h, type V } from './vdom.ts';

/** ennél súlyosabb hír kerül a sávba (ugyanaz a küszöb, mint a tévéműsor rendkívüli adásánál) */
export const HEAVY = 0.6;
/** legalább ennyi ideig marad kint egy hír (a gyorsan futó időben sem villódzik), és legfeljebb eddig (ezredmásodperc) */
export const HOLD = 8000, MAX = 16000;
/** ennél régebbi hír (nap) már nem „rendkívüli”: új tételként nem kerül ki, és álló időnél a kint lévő is eltűnik */
export const FRESH = 10;
/** ennyi napig takarja el a sáv a választás utáni politikai híreket, ha a játékos még nem nyitotta meg az eredményt */
const SEAL = 30;
interface State { /** a megnyitott játszma; a hivatkozás dönt, mert egy korábbi mentés betöltésekor az azonosító ugyanaz marad */ w: World | null; /** a megnyitáskor már létező hírek nem kerülnek ki */ from: number; id: string; at: number; done: Set<string>; /** választások, amelyek eredményét a játékos már megnyitotta */ open: Set<string> }
export const fresh = (): State => ({ w: null, from: 0, id: '', at: 0, done: new Set(), open: new Set() });
let st: State = fresh();
/** betöltött vagy új játszmánál tiszta lappal indul */
const sync = (s: State, w: World): void => { if (s.w !== w) Object.assign(s, fresh(), { w, from: w.day }); };

/** A legutóbbi szimulált választás, amelynek eredményét bemutató nyitja meg: a parlamenti választás, a részletes amerikai modellben a szövetségi választási nap. */
function lastVote(w: World): { id: string; day: number; us: boolean } | null {
  if (w.us) { const c = w.us.el.hist.filter((q) => q.k === 'pres' || q.k === 'mid').at(-1); return c ? { id: 'us' + c.y, day: c.d, us: true } : null; }
  const e = w.nation.elections.filter((q) => q.kind === 'parliament').at(-1); return e?.simulated ? { id: e.id, day: e.day, us: false } : null;
}
/**
 * Elárulná-e a hír egy választás eredményét, mielőtt a játékos megnyitotta: maga az eredményhír, és a választás utáni politikai hírek
 * (koalíciós tárgyalás a mandátumszámokkal, lemondások, az elnökválasztás győztese), amíg a műsort vagy a választási központot meg nem nézte.
 */
export function spoiler(w: World, x: News, open: ReadonlySet<string>): boolean {
  if (x.data?.election) return true; if (!['politics', 'party', 'election'].includes(x.topic)) return false;
  const e = lastVote(w); return !!e && !open.has(e.id) && x.day >= e.day && x.day - e.day <= SEAL && (!e.us || /választ|elektor/i.test(x.title));
}
/** A sávba való hír: a megnyitás óta keletkezett, elég súlyos, legfeljebb tíznapos, még nem láttuk, és nem árulja el egy meg nem nyitott választás eredményét. */
export function candidate(w: World, from: number, done: ReadonlySet<string>, open: ReadonlySet<string> = new Set()): News | null {
  let b: News | null = null; const l = w.nation.news; for (let i = l.length - 1; i >= 0 && w.day - l[i].day <= FRESH; i--) { const x = l[i]; if (x.w > HEAVY && x.day > from && !done.has(x.id) && (!b || x.w > b.w) && !spoiler(w, x, open)) b = x; } return b;
}
/** Léptetés a valós idő szerint; a mutatandó hír azonosítója vagy üres szöveg. `running`: halad-e a szimulált idő. Tiszta függvény a saját állapotán. */
export function step(s: State, w: World, now: number, running = true): string {
  sync(s, w); const old = s.id && !running ? w.nation.news.find((q) => q.id === s.id) : undefined; if (old && w.day - old.day > FRESH) s.id = ''; /* futó időben a tartási idő alatt is elavulhat: ott marad a dátumával, megálláskor viszont nem állhat a mai esemény mellett */
  const age = now - s.at; if (s.id && age < HOLD) return s.id; const x = candidate(w, s.from, s.done, s.open);
  if (x) { s.id = x.id; s.at = now; s.done.add(x.id); for (const q of w.nation.news.slice(-60)) if (q.w > HEAVY && q.w <= x.w) s.done.add(q.id); /* a közben történt kisebb hírek nem sorakoznak fel utólag */ } else if (s.id && age > MAX) s.id = '';
  return s.id;
}
const item = (a: App): News | undefined => a.w?.nation.news.find((x) => x.id === st.id);
/** Megnyitotta-e a játékos egy választás eredményét: a választás éjszakája volt adásban, vagy a választási központban kinyitotta. */
function opened(a: App, id: string): boolean {
  if (!st.open.has(id) && (a.v('elId', '') === id || a.stage.tv?.prog.election === id || a.meta.shows.some((x) => x.id === 'el-' + id))) st.open.add(id); return st.open.has(id);
}
/** A legutóbbi szavazás eredményének megnyitását jegyzi fel; az amerikai modellben az eredmények lapja vagy a választási éjszaka számít megnyitásnak. */
function noteOpened(a: App, w: World): void {
  const e = lastVote(w); if (!e || st.open.has(e.id)) return;
  if (!e.us) opened(a, e.id); else if ('us' + a.v('usa.cy', 0) === e.id || !!document.getElementById('usnight')) st.open.add(e.id);
}
/** A játékos az eredményt a sávon és a műsoron kívül, a megállás dobozában olvasta el. */
export function markOpened(a: App, id: string): void { if (a.w) { sync(st, a.w); st.open.add(id); } }
/** Megnyitotta-e már a játékos ezt a választást; az amerikai szövetségi nap azonosítója `us` és az év (sealed.ts ezt kérdezi a térképhez). */
export function voteOpened(a: App, id: string): boolean { const w = a.w; if (!w) return false; sync(st, w); noteOpened(a, w); return opened(a, id); }
/**
 * Ugyanez a szabály a színpad rendes hírsorának (shell.ts), amely a sáv helyén áll: a hír egy még meg nem nyitott eredményt árulna el. A megnyitás után
 * itt az eredményhír is megjelenik; az a szavazás, amelynek nincs bemutatója (EP-választás, népszavazás, államfőválasztás), nem takar el semmit.
 */
export function spoils(a: App, x: News): boolean {
  const w = a.w; if (!w) return false; sync(st, w); noteOpened(a, w); const id = x.data?.election, e = id === undefined ? undefined : w.nation.elections.find((q) => q.id === id);
  return id === undefined ? spoiler(w, x, st.open) : !!e && (e.kind === 'parliament' || (e.kind === 'local' && !!e.local)) && !opened(a, e.id);
}
/** A világkrónika idővonala a színpad alját foglalja el: ott a sáv nem látszana, ezért nem is fogyaszt el hírt; az a következő képernyőn jelenik meg. */
export function stripOn(a: App): boolean {
  if (!a.w) return false; sync(st, a.w); noteOpened(a, a.w);
  if (!a.settings.strip || a.screen === 'chronicle' || a.stage.place === 'tv' || a.stage.loading || (a.paused && isNarrow())) return false; return !!step(st, a.w, performance.now(), a.speed > 0) && !!item(a);
}
export function strip(a: App): V | null {
  const w = a.w!, x = item(a); if (!x) return null; const close = (): void => { st.id = ''; a.redraw(); }, tv = !usPlay(w) && !noAir(a.stage);
  const open = (): void => { close(); if (tv) void a.air(breakingProgram(w, x)); else a.go(usPlay(w) ? 'world' : 'archive', usPlay(w) ? { 'tab.world': 'news' } : { 'tab.archive': 'ev' }); refocus(() => firstOf('#panel .pb')); };
  /* a sáv helyére a rendes hírcsík lép: bezárás után a fókusz oda kerül, hír híján a panel tartalmára */ const shut = (): void => { close(); refocus(() => firstOf('#hud .tick', '#panel .pb')); };
  return h('div', { class: 'brk', role: 'status', key: 'brk' + x.id }, h('b', null, L('RENDKÍVÜLI', 'BREAKING')), h('span', { class: 'tg' }, h('em', null, L('szimuláció', 'simulation')), h('time', null, fmtDate(x.day, getLang(), true))), h('button', { type: 'button', class: 'bt', onclick: open, title: tv ? L('Megnyitás teljes adásként', 'Open as a full broadcast') : L('Megnyitás', 'Open') }, h('small', null, topicName(x.topic)), h('span', null, x.title), h('i', null, tv ? L('Adás', 'Watch') : L('Megnyitás', 'Open'))), iconBtn('x', L('Hírsáv bezárása', 'Close the news strip'), shut));
}
