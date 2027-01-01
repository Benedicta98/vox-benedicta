/**
 * Az amerikai képernyő közös elemei: a füljegyzék, az eredetjelölések (dokumentált, modellbecslés, modellfeltevés, szimuláció), a párt-, személy- és tisztségjelölések, az ablakozott listák és az ülésrend.
 * A képernyők csak a megjelenítő réteg (src/usa/view.ts) eredményeit olvassák, az állapotba nem nyúlnak. A pártszín kizárólag adatjel, a párt neve mindig ott áll mellette.
 */
import type { App } from '../app/app.ts';
import type { World } from '../world/types.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, kv, num, pct } from './kit.ts';
import { figure, hideTip, seatPlan, showTip, esc } from './charts.ts';
import { fmtDate } from '../core/calendar.ts';
import { FIC_MARK } from '../usa/log.ts';
import { nameT } from '../usa/view.ts';
import { currentFill, SAFE, type Fill } from './usmap-core.ts';
import * as US from '../usa/view.ts';
import type * as VW from '../usa/view.ts';

// ---------------------------------------------------------------- füljegyzék
/** Egy fül: `render` tiszta függvény, `visible` dönti el, hogy a világban megjelenik-e; `order` a sorrend (a beépített fülek 10-esével követik egymást). */
export interface UsTab { id: string; label: string | ((w: World) => string); render: (a: App) => Child; visible: (w: World) => boolean; order: number; /** a fül felirata melletti szám (elintézetlen tételek); nulla vagy hiányzó: nincs */ count?: (w: World) => number }
const TABS: UsTab[] = [];
/** Fül bejegyzése (azonos azonosítónál a későbbi felülírja a korábbit); a fiktív világmodul és a játékmódok is ezzel vesznek fel füleket. */
export function registerUsTab(...l: UsTab[]): void { for (const t of l) { const i = TABS.findIndex((x) => x.id === t.id); if (i >= 0) TABS[i] = t; else TABS.push(t); } TABS.sort((x, y) => x.order - y.order); }
export const usTabs = (w: World): UsTab[] => TABS.filter((t) => t.visible(w));
/** A fül felirata a világban (a kitalált település füle a település nevét viseli). */
export const tabLabel = (t: UsTab, w: World): string => (typeof t.label === 'string' ? t.label : t.label(w));
/** Ugrás az amerikai képernyő egy fülére; `ui` további felületi állapot. */
export const goUs = (a: App, tab: string, ui: Record<string, unknown> = {}): void => a.go('usa', { 'tab.usa': tab, ...ui });
/** Egy személy kártyája a Politikusok fülön. */
export const goPerson = (a: App, pid: string): void => goUs(a, 'ppl', { 'usa.person': pid });
/** Egy tagállam adatlapja a Tagállamok fülön. */
export const goState = (a: App, st: number): void => goUs(a, 'states', { 'usa.st': st });

/** Ugrás a homokozó egy részére, a szerkesztendő tétellel előre kiválasztva; homokozó módon kívül nem jelenik meg. */
export const sbLink = (a: App, part: string, ui: Record<string, unknown> = {}): V | null => (a.w?.mode === 'sandbox' ? h('button', { type: 'button', class: 'lnk sblk', onclick: (e: Event) => { e.stopPropagation(); a.ui['usa.err'] = null; goUs(a, 'sbx', { 'sb.sec': part, ...ui }); } }, 'Szerkesztés a homokozóban') : null);

// ---------------------------------------------------------------- eredetjelölések
export const NODATA_HU = 'nincs dokumentált adat';
const BASIS: Readonly<Record<VW.VBasis, string>> = { doc: 'dokumentált', est: 'modellbecslés', asm: 'modellfeltevés', sim: 'szimuláció', none: NODATA_HU };
const GRADE: Readonly<Record<string, string>> = { o: 'hivatalos', c: 'gondozott gyűjtemény', x: 'külső becslés', t: 'harmadlagos forrás', u: 'nem igazolt', d: 'számított' };
const HOLD: Readonly<Record<VW.HolderBasis, string>> = { doc: 'dokumentált', pend: 'a kezdőnap előtt eldőlt', sim: 'szimuláció', none: NODATA_HU };
/** Eredetjelölés: a szó maga hordozza a jelentést, a keret csak kiemeli a dokumentáltat. */
export const badge = (b: VW.VBasis, extra = '', title?: string): V => h('span', { class: `ub ${b}`, title }, BASIS[b] + (extra ? ` · ${extra}` : ''));
/** Egy érték jelölése a forrás minőségével, az adat évével; a megjegyzés rámutatásra is látszik. */
export const vbadge = (x: VW.Val<number | string>, year = true): V => badge(x.b, [x.g && x.b !== 'none' ? GRADE[x.g] : '', year && x.y ? String(x.y) : ''].filter((s) => s).join(', '), x.note);
export const hbadge = (b: VW.HolderBasis): V => h('span', { class: `ub ${b}` }, HOLD[b]);
/** Az érték szövege; hiányzó adatnál a hiány felirata. */
export const vt = <T extends number | string>(x: VW.Val<T>, f: (v: T) => string): string => (x.v === null ? NODATA_HU : f(x.v));
/** Adatsor: felirat, érték, eredet. */
export const vkv = <T extends number | string>(label: Child, x: VW.Val<T>, f: (v: T) => string, extra?: Child): V => kv(label, x.v === null ? '–' : f(x.v), [vbadge(x), extra ? [' ', extra] : null]);
/** Az értékek közös eredete a szakasz fejlécéhez; vegyes eredetnél `null` (ekkor soronként kell jelölni). */
export const common = (l: readonly { b: VW.VBasis }[]): VW.VBasis | null => (l.length && l.every((x) => x.b === l[0].b) ? l[0].b : null);
/** Több érték összevont jelölése, ha egyetlen jel áll az egész csoporton: a legkevésbé dokumentált eredet. */
const WORST: readonly VW.VBasis[] = ['none', 'doc', 'est', 'asm', 'sim'];
export const worst = (l: readonly { b: VW.VBasis }[]): VW.VBasis => l.reduce<VW.VBasis>((b, x) => (WORST.indexOf(x.b) > WORST.indexOf(b) ? x.b : b), 'none');
/** Szakaszcím jelöléssel. */
export const titled = (s: Child, ...b: Child[]): Child => [s, h('span', { class: 'ubs' }, b)];

// ---------------------------------------------------------------- számok
export const p1 = (v: number): string => pct(v, 1);
export const p0 = (v: number): string => pct(v, 0);
export const n0 = (v: number): string => num(v, 0);
export const n2 = (v: number): string => num(v, 2);
/** Rövid dátum nem törhető szóközökkel, hogy keskeny képernyőn se szakadjon két sorba. */
export const day = (d: number): string => fmtDate(d, 'hu', true).replace(/ /g, '\u00a0');
/** Előjeles százalékpont egy 0…1 közötti arány különbségéből. */
export const points = (v: number, dg = 1): string => `${num(Math.abs(v) * 100, dg)} százalékpont`;

// ---------------------------------------------------------------- pártok, személyek
/** A pártszín a felülethez illesztve: a zöld kékeszöldre vált, mert vörös-zöld színtévesztéssel a nagy piros párttól nem válna el (ugyanez a csere a térképen: usmap-core.ts `SAFE`), a sárga a sötét felületen sötétebb lépcsőt kap; a semleges jelek a két felületen ugyanazok. */
const DARK: Readonly<Record<string, string>> = { '#d9a400': '#c49300' };
export const pcol = (a: App, col: string): string => ((c: string): string => (a.theme === 'dark' ? DARK[c] ?? c : c))(SAFE[col] ?? col);
/** Kisebb párt-e: a két nagy tömbön kívüli pártok színe közel eshet a nagyokéhoz, ezért a jelük a térképen, a sávokban, a jelmagyarázatban és az ülésrendben is csíkozott. */
export const minor = (p: VW.PartyTag): boolean => !p.big && p.id.length > 1;
/** Csíkozott kitöltés CSS-ben (a színe a párté, a köze ugyanannak a halvány árnyalata). */
export const stripes = (c: string): string => `repeating-linear-gradient(135deg,${c} 0 2.5px,${c}38 2.5px 5px)`;
/** A párt jelének háttere: a két nagy párt és a semleges jelek teli színe, a többi párt csíkozása. */
export const pbg = (a: App, p: VW.PartyTag): string => (minor(p) ? stripes(pcol(a, p.col)) : pcol(a, p.col));
/** Egy áramlat színe a pártján belül; ugyanaz a térképen és az ülésrendekben. */
export const curFill = (a: App, p: VW.PartyTag, cu: string): Fill => currentFill(p.col, a.theme, US.currentIndex(a.w!.us!, p.id, cu));
export const fillBg = (f: Fill): string => (f.pat === 'flat' ? f.c : stripes(f.c));
/** Hiányzó párt felirata pártalapon betöltött tisztségnél (bírónál a párt nem értelmezett, ott nem áll semmi). */
export const noParty = (b: VW.OfficeBrief): string => (b.p.id === '?' && b.k !== 'J' && b.h.id ? 'párt: nincs dokumentált adat' : '');
/** Az adatlap, az alfül vagy a lap váltásakor a panel az elejére görget (a fül tartalma ugyanabban a görgethető dobozban él). */
export const topOf = (k: string): ((e: HTMLElement) => void) => (e) => { if (e.dataset.k === k) return; e.dataset.k = k; requestAnimationFrame(() => { const p = e.closest('.pb'); if (p) p.scrollTop = 0; }); };
/** A görgethető széles táblázatok jobb széle elhalványul, amíg van még takart oszlop. */
const edge = (t: HTMLElement): void => { const on = t.scrollWidth - t.clientWidth - t.scrollLeft > 4 ? '1' : '0'; if (t.dataset.more !== on) t.dataset.more = on; };
export const wideTables = (e: HTMLElement): void => { if (!e.dataset.wt) { e.dataset.wt = '1'; e.addEventListener('scroll', (x) => { const t = x.target as HTMLElement; if (t.classList?.contains('tblw')) edge(t); }, true); } requestAnimationFrame(() => e.querySelectorAll<HTMLElement>('.tblw').forEach(edge)); };
/** Párt jelölése: színjel és név (rövid névvel is, ha `short`). */
export const ptg = (a: App, p: VW.PartyTag, short = false): V => h('span', { class: 'ptag', title: p.n }, h('i', { class: `dot${p.id === '?' ? ' neu' : ''}`, style: `background:${pbg(a, p)}` }), short ? p.s : p.n, p.fic ? h('span', { class: 'ub fic' }, 'fiktív') : null);
/** A személy jelölése: valós, kitalált, a fiktív világmodul szereplője, a játékos. */
export const ptagOf = (r: { tag: string; fic?: 1; me?: 1 }): Child => [r.tag ? h('span', { class: `ub ${r.tag === 'valós' ? 'real' : 'fict'}` }, r.tag) : null, r.fic ? h('span', { class: 'ub fic' }, 'fiktív') : null, r.me ? h('span', { class: 'ub me' }, 'te') : null];
/** Személynév hivatkozásként a kártyájára; betöltetlen és nem dokumentált helyen csak szöveg. */
export const person = (a: App, r: VW.PersonRef, badges = true): V => h('span', { class: 'pr' }, r.tag ? h('button', { type: 'button', class: 'plk', onclick: () => goPerson(a, r.id) }, r.n) : h('span', { class: 'dimt' }, r.n), badges ? ptagOf(r) : null);

// ---------------------------------------------------------------- listák
/** Ablakozott lista: az első `n` sor, majd „További sorok” gomb; a kinyitott sorok száma a felületi állapotban él. */
export function windowed<T>(a: App, key: string, l: readonly T[], n: number, row: (x: T, i: number) => Child): Child {
  const k = Math.min(a.v<number>('w.' + key, n), 400); return [l.slice(0, k).map(row), l.length > k ? h('div', { class: 'acts', key: 'more-' + key }, btn(k >= 400 ? `Szűkítsd a listát: ${num(l.length - k)} további sor` : `További ${num(Math.min(l.length - k, Math.max(n, 40)))} sor (${num(l.length)} összesen)`, () => a.set('w.' + key, k + Math.max(n, 40)), { small: true, kind: 'ghost', off: k >= 400 })) : null];
}
/** Diagram és táblázat váltója (`charts.ts: figure`), a felületi állapotban tárolt nyitottsággal. */
export const fig = (a: App, id: string, title: Child, o: { legend?: [string, string][]; chart: V; table: () => { head: string[]; rows: (string | number)[][] }; note?: Child }): V => { const k = 'usa.t.' + id; return figure(title, { ...o, open: a.v(k, false), toggle: () => a.set(k, !a.v(k, false)) }); };
/** Lenyíló sor: a fejléc gomb, a tartalom csak nyitva készül el. */
export function fold(a: App, key: string, head: Child, body: () => Child, end?: Child): V { const k = 'o.' + key, on = a.v(k, false); return h('div', { class: 'ufold', key }, h('button', { type: 'button', class: 'li', 'aria-expanded': on ? 'true' : 'false', onclick: () => a.set(k, !on) }, h('span', { class: 'm' }, head), end ? h('span', { class: 'e' }, end) : null), on ? h('div', { class: 'ufb' }, body()) : null); }
/** Okok felsorolása. */
export const whys = (l: readonly string[], label = 'Okok'): Child => (l.length ? h('small', { class: 'uwhy' }, `${label}: ${l.join('; ')}.`) : null);

// ---------------------------------------------------------------- ülésrend
/** Egy hely az ülésrendben: szín, felirat; `ring`: valós tag, áramlathoz nem sorolva (halvány kitöltés, szürke gyűrű), `vac`: betöltetlen (csak körvonal). */
export interface SeatMark { col: string; tip: string; ring?: 1; vac?: 1; /** csíkozott: kisebb párt vagy a párt ötödiknél későbbi áramlata */ alt?: 1 }
const SVGS = new WeakMap<readonly SeatMark[], string>();
/** Patkó alakú ülésrend jelenkénti felirattal. Az SVG szövege a jelek tömbjéhez kötve egyszer készül el, ezért az újrarajzolás nem kerül semmibe. */
export function hemi(seats: readonly SeatMark[], label: string, sub: string, aria: string): V {
  let s = SVGS.get(seats);
  if (s === undefined) {
    const P = seatPlan(seats.length), r = Math.min(0.052, 0.62 / Math.sqrt(seats.length));
    const alt = [...new Set(seats.filter((m) => m.alt).map((m) => m.col))], pid = (c: string): string => `usst-${c.slice(1)}`;
    s = alt.map((c) => `<pattern id="${pid(c)}" width=".03" height=".03" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width=".03" height=".03" fill="${c}" opacity=".3"/><rect width=".016" height=".03" fill="${c}"/></pattern>`).join('') + seats.map((m, i) => `<circle data-i="${i}" cx="${P[i].x.toFixed(3)}" cy="${(-P[i].y).toFixed(3)}" r="${(m.ring || m.vac ? r * 0.84 : r).toFixed(4)}" fill="${m.vac ? 'none' : m.alt ? `url(#${pid(m.col)})` : m.col}"${m.ring ? ' class="rg"' : m.vac ? ' class="vc"' : ''}/>`).join('');
    SVGS.set(seats, s);
  }
  const show = (e: PointerEvent): void => { const i = (e.target as Element).getAttribute('data-i'); if (i === null) hideTip(); else showTip(e.clientX, e.clientY, esc(seats[+i].tip)); };
  return h('div', { class: 'uhemi' }, h('svg', { viewBox: '-1.08 -1.07 2.16 1.1', class: 'hemi', role: 'img', 'aria-label': aria, onpointermove: show, onpointerdown: show, onpointerleave: hideTip }, h('g', { html: s })), h('div', { class: 'uhl', 'aria-hidden': 'true' }, h('b', null, label), h('small', null, sub)));
}
/** Színkeverés két hatjegyű színből. */
export function mix(a: string, b: string, t: number): string { const f = (s: string): number[] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), x = f(a), y = f(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }

// ---------------------------------------------------------------- pártsorrend és helyosztás
/** Állandó bal–jobb sorrend a pártok programja szerint (nem a mai méretük szerint), hogy a sávok és a patkók színei ne cseréljenek helyet; a nem párt jellegű jelek középen állnak. */
const ORD = new WeakMap<object, Map<string, number>>();
export function rankOf(w: World): (id: string) => number { const L = US.parties(w); let m = ORD.get(L); if (!m) ORD.set(L, (m = new Map(L.map((p) => [p.p.id, p.main.v ?? 0.5])))); return (id) => m.get(id) ?? 0.5; }
export const ordered = <T extends { p: VW.PartyTag }>(w: World, l: readonly T[]): T[] => { const r = rankOf(w); return [...l].sort((x, y) => r(x.p.id) - r(y.p.id) || (x.p.id < y.p.id ? -1 : 1)); };
/** Pártok jelmagyarázata teljes névvel. */
export function partyLegend(a: App, l: readonly VW.PartyTag[]): V { const s = new Map(l.map((p) => [p.id, p])); return h('div', { class: 'leg sq uleg' }, [...s.values()].map((p) => h('span', { key: p.id }, h('i', { class: `dot${p.id === '?' ? ' neu' : ''}`, style: `background:${pbg(a, p)}` }), p.n.includes(`(${p.s})`) ? p.n : `${p.n} (${p.s})`, p.fic ? h('span', { class: 'ub fic' }, 'fiktív') : null))); }
/** Egy testület helyei pártonként: vékony osztott sáv, alatta a számok a párt rövid nevével; a teljes nevek a szakasz jelmagyarázatában állnak. `need`: a többség jele. */
export function seatBar(a: App, label: Child, l: readonly VW.SeatCount[], o: { vac?: number; need?: number; total?: number; unit?: string } = {}): V {
  const L = ordered(a.w!, l), sum = L.reduce((s, x) => s + x.n, 0) + (o.vac ?? 0), T = Math.max(o.total ?? sum, 1);
  return h('div', { class: 'usr' }, h('div', { class: 'ush' }, h('span', null, label), l.length ? badge(worst(l)) : null),
    h('div', { class: 'stack uth', role: 'img', 'aria-label': L.map((x) => `${nameT(x.p)}: ${x.n}`).join(', ') }, L.map((x) => h('i', { key: x.p.id, style: `flex:${x.n};background:${pbg(a, x.p)}` })), T > sum - (o.vac ?? 0) ? h('i', { key: '_', class: 'rest', style: `flex:${T - sum + (o.vac ?? 0)}` }) : null, o.need ? h('em', { style: `left:${(o.need / T) * 100}%` }) : null),
    h('div', { class: 'usl' }, l.map((x) => h('span', { key: x.p.id, title: nameT(x.p) }, h('i', { class: 'dot', style: `background:${pbg(a, x.p)}` }), x.p.s, x.p.fic ? FIC_MARK : null, h('b', null, num(x.n)))), o.vac ? h('span', { key: 'v' }, 'betöltetlen', h('b', null, num(o.vac))) : null, o.need ? h('span', { key: 'n', class: 'nd' }, `${o.unit ?? 'többség'}: ${num(o.need)}`) : null));
}
/** Az iránytengelyek két vége (0: bal, 1: jobb oldal; types.ts). */
export const AXIS_ENDS: readonly [string, string][] = [['nagyobb állami szerep', 'szabadabb piac'], ['szabadelvűbb', 'hagyománykövetőbb'], ['enyhébb', 'szigorúbb'], ['nyitottabb', 'nemzeti elvűbb']];
/** Állás egy 0…1 tengelyen: pont a mért érték, vonás az összehasonlítás. A számok a sor végén állnak. */
export function axisRow(name: Child, ends: readonly [string, string], x: VW.Val, ref?: VW.Val, refName = '', mark = true): V {
  return h('div', { class: 'dr uax' }, h('div', { class: 'dn' }, h('b', null, name), mark ? vbadge(x) : null), h('div', { role: 'img', 'aria-label': `${vt(x, n2)} a 0–1 skálán${ref?.v != null ? `, ${refName}: ${n2(ref.v)}` : ''}` }, h('div', { class: 'ends' }, h('span', null, ends[0]), h('span', null, ends[1])), h('div', { class: 'trk' }, ref?.v != null ? h('i', { class: 'm0', style: `left:${ref.v * 100}%` }) : null, x.v !== null ? h('i', { class: 'm1', style: `left:${x.v * 100}%` }) : null)), h('div', { class: 'dv' }, h('b', null, x.v === null ? '–' : n2(x.v)), ref?.v != null ? h('small', null, `| ${n2(ref.v)}`) : null));
}
/** Mérőlista-sor: név, egyszínű sáv, érték, jelölés. */
export const bar1 = (name: Child, x: VW.Val, max: number, f: (v: number) => string, mark = true): V => h('div', { class: 'mrow ubr' }, h('span', null, name), h('div', { class: 'meter', role: 'img', 'aria-label': vt(x, f) }, h('i', { style: `width:${x.v === null ? 0 : Math.max(0, Math.min(1, x.v / max)) * 100}%` })), h('b', null, x.v === null ? '–' : f(x.v), mark ? vbadge(x) : null));
/** Alfülek egy fülön belül; keskeny képernyőn egyetlen görgethető sor, amelyben a nyitott alfül mindig látszik. */
export function subnav<T extends string>(a: App, key: string, l: readonly [T, string][], cur: T, label: string): V { const seen = (e: HTMLElement): void => { const b = e.querySelector<HTMLElement>('.on'); if (!b?.offsetParent || e.dataset.cur === cur) return; e.dataset.cur = cur; if (e.scrollWidth > e.clientWidth) e.scrollLeft = Math.max(0, b.offsetLeft - e.offsetLeft - 48); };
  return h('div', { class: 'usub', role: 'group', 'aria-label': label, ref: seen }, l.map(([id, t]) => h('button', { key: id, type: 'button', 'aria-pressed': id === cur ? 'true' : 'false', class: id === cur ? 'on' : '', onclick: () => a.set(key, id) }, t))); }
/** Tisztségsor: cím, betöltő, párt, a betöltés eredete. */
export function officeLi(a: App, b: VW.OfficeBrief, o: { title?: Child; sub?: Child; end?: Child } = {}): V {
  return h('div', { class: 'li uof', key: b.of }, h('span', { class: 'm' }, h('small', null, o.title ?? b.title), h('b', null, person(a, b.h), b.act ? h('span', { class: 'ub' }, 'ügyvezető') : null), h('small', null, [b.p.id === '?' ? noParty(b) : ptg(a, b.p), b.cu ? h('span', null, b.cu) : null, o.sub ?? null, hbadge(b.hb)].map((x, i) => (x ? h('span', { key: i, class: 'pc' }, x) : null)))), o.end ? h('span', { class: 'e' }, o.end) : null);
}
