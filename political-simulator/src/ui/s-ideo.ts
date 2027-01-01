/**
 * Ideológia és rendszer. Három nézet:
 *  – Pártok: a színpadon a választott ország pártjainak ideológiai térképe két szabadon választható dimenzióval (a kör területe
 *    a támogatottság, a vonal az út a kezdőnap óta); a panelen a kijelölt párt 11 dimenziós profilja az értékek eredetével,
 *    a párt áramlatai és a változások története az okokkal.
 *  – Intézmények: az ország tíz intézményi mutatója és a belőlük számolt rezsimbesorolás; a dokumentált múlt (folytonos vonal)
 *    és a szimulált szakasz (szaggatott vonal) külön jelölve; a fordulatok idővonala okokkal és következményekkel.
 *  – Világ: az országok megoszlása rezsimtípus szerint és a váltások világszintű idővonala; a földgömb a besorolást mutatja.
 * A pártok színe a párt saját színe; a rezsimtípusok kétpólusú skálát kapnak (kék: demokrácia, szürke: hibrid, meleg: autokrácia),
 * a név mindenhol ott áll a szín mellett, és minden diagramnak van táblázatos nézete.
 */
import type { App } from '../app/app.ts';
import type { Page } from './shell.ts';
import type { IdeoEvent, PolityEvent } from '../world/types.ts';
import { goForeign } from './s-person.ts';
import { type Child, h, type V } from './vdom.ts';
import { isNarrow, textScale } from './layout.ts';
import { btn, dot, empty, icon, iconBtn, kv, note, num, pct, row, sec, seg, select, stat, tabs, toggle } from './kit.ts';
import { CAT, esc, figure, hideTip, hover, lineChart, REG, type Ser, showTip, stack, table } from './charts.ts';
import { origin } from './s-intl.ts';
import { recKind, recText } from './s-world.ts';
import { archiveOf, govEstimated, recDay } from '../world/archive.ts';
import { govAnchored } from '../world/chronicle.ts';
import { L } from '../i18n/ui.ts';
import { isResidual, isRulingBloc } from '../world/residual.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { ROW, SOVEREIGN } from '../world/data.ts';
import { cap, sinceYear } from '../i18n/hungarian.ts';
import { actor } from '../game/context.ts';
import { AXES, D, DIM, type Dim, DIMS, fmtDelta, FORMS, I, IND, type Ind, INDS, label, REGIMES, ROW_NAMES, scores, SYSTEMS } from '../polity/dims.ts';
import { centreOf, govOf } from '../polity/regime.ts';
import { voterCentre } from '../polity/ideology.ts';
import { careerOf, type Change, changesOf, CON_KIND, constitutionOf, countryRows, courtView, crownOf, dimTrail, eliteLog, type EliteRow, elitesOf, factionHead, lightFactions, partiesOf, pendingOf, type PView, regimeYears, track, worldChanges, worldConstitution } from '../polity/view.ts';
import { partyStanceOfReal, type Stance, stanceOfReal } from '../polity/stances.ts';
import { NM } from '../diplomacy/state.ts';
import { isNation } from '../usa/util.ts';
import { usLink } from './s-usa-nav.ts';
import type { ConEvent } from '../world/types.ts';

type Tab = 'map' | 'sys' | 'world';
const TABS: [Tab, string][] = [['map', 'Pártok'], ['sys', 'Intézmények'], ['world', 'Világ']];
export const narrowNow = isNarrow;
export const ideoTab = (a: App): Tab => { const v = a.v<Tab>('tab.ideo', 'map'); return TABS.some((x) => x[0] === v) ? v : 'map'; };
/** a nézett ország (alapértelmezés: a játszott ország) */
export const ideoCountry = (a: App): string => { const w = a.w!, c = a.v<string>('ideo.c', w.focus); return w.countries[c]?.pol ? c : w.focus; };
const axisOf = (a: App, k: 'x' | 'y'): Dim => { const v = a.v<Dim>(`ideo.${k}`, k === 'x' ? 'econ' : 'soc'); return v in D ? v : k === 'x' ? 'econ' : 'soc'; };
const hu = (c: string): string => ROW.get(c)?.hu ?? c;
export const regColor = (a: App, r: number): string => (a.theme === 'light' ? REG.light : REG.dark)[r] ?? '#888888';
const regTag = (a: App, r: number): V => h('span', { class: 'ptag' }, dot(regColor(a, r)), REGIMES[r]?.short ?? '–');
const p100 = (v: number): string => num(v * 100, 0);
const delta = (d: number): string => (Math.abs(d) < 0.005 ? '' : ` (${fmtDelta(d)})`);

/** Megnyitja a képernyőt a megadott nézettel, országgal és (a térképen) kijelölt párttal. */
export function openIdeo(a: App, tab: Tab, c?: string, party?: string): void {
  a.ui['tab.ideo'] = tab; if (c) a.ui['ideo.c'] = c; a.ui['ideo.sel'] = party ?? ''; a.ui['ideo.view'] = 'sum'; a.ui['ideo.hov'] = ''; a.go('ideo');
}
export const ideoLink = (a: App, tab: Tab, text: string, c?: string, party?: string): V => h('button', { type: 'button', class: 'lnk', onclick: () => openIdeo(a, tab, c, party) }, text);

// ---------------------------------------------------------------- a színpad: ideológiai térkép
const posWord = (k: Dim, v: number): string => `${p100(v)}${DIM[k].axis ? ` (${v < 0.4 ? DIM[k].lo : v > 0.6 ? DIM[k].hi : 'közép'})` : ''}`;
interface Box { x0: number; y0: number; x1: number; y1: number }
const hits = (p: Box, q: Box): boolean => p.x0 < q.x1 && p.x1 > q.x0 && p.y0 < q.y1 && p.y1 > q.y0;
const ticksOf = (lo: number, hi: number): number[] => { const st = hi - lo > 0.6 ? 0.25 : hi - lo > 0.3 ? 0.1 : 0.05, o: number[] = []; for (let t = Math.ceil(lo / st - 1e-9) * st; t <= hi + 1e-9; t += st) o.push(Math.round(t * 100) / 100); return o; };

// a címdoboz (benne a jelmagyarázat) tényleges magassága: a diagram alatta kezdődik
let topH = 0;
function measureTop(a: App): void {
  requestAnimationFrame(() => { const b = document.querySelector('.imap .hl .box'); if (!b) return; const hgt = Math.round(b.getBoundingClientRect().height); if (Math.abs(hgt - topH) > 2) { topH = hgt; a.redraw(); } });
}
/** A térkép a színpadon (széles képernyő). Keskeny képernyőn a színpad kicsi: ott a térkép a panelbe kerül, a színpadon a földgömb marad. */
export function ideoHud(a: App): Child { return !a.w || ideoTab(a) !== 'map' || narrowNow() ? null : mapView(a, false); }
function mapView(a: App, inl: boolean): V {
  const w = a.w!; if (!inl) measureTop(a);
  const st = document.getElementById('stage'), iw = Math.max(260, Math.min(document.getElementById('panel')?.clientWidth || innerWidth, 760) - 32), W = inl ? iw : Math.max(240, st?.clientWidth ?? 800), H = inl ? Math.round(Math.min(400, iw * 1.02)) : Math.max(220, st?.clientHeight ?? 600), narrow = inl;
  const c = ideoCountry(a), ps = partiesOf(w, c), xk = axisOf(a, 'x'), yk = axisOf(a, 'y'), X = D[xk], Y = D[yk], trails = a.v('ideo.trail', true), fit = a.v('ideo.fit', false);
  const selId = a.v<string>('ideo.sel', ''), hov = a.v<string>('ideo.hov', ''), hot = ps.some((p) => p.id === hov) ? hov : '', focus = hot || (ps.some((p) => p.id === selId) ? selId : '');
  const pad = inl ? [46, 14, 14, 44] : [78, (topH || 84) + 38, 34, 84], pw = Math.max(60, W - pad[0] - pad[2]), ph = Math.max(60, H - pad[1] - pad[3]);
  const paths = ps.map((p) => { const tx = dimTrail(p.ideo, X, w.day), ty = dimTrail(p.ideo, Y, w.day); return tx.map((q, i): [number, number] => [q[1], ty[i]?.[1] ?? p.ideo.v[Y]]); });
  let x0 = 0, x1 = 1, y0 = 0, y1 = 1;
  if (fit && ps.length) {
    const span = (v: number[]): [number, number] => { let lo = Math.min(...v), hi = Math.max(...v); const m = Math.max(0.3, hi - lo + 0.14), mid = (lo + hi) / 2; lo = mid - m / 2; hi = mid + m / 2; if (lo < 0) { hi -= lo; lo = 0; } if (hi > 1) { lo -= hi - 1; hi = 1; } return [Math.max(0, lo), Math.min(1, hi)]; };
    [x0, x1] = span(paths.flatMap((q) => q.map((z) => z[0]))); [y0, y1] = span(paths.flatMap((q) => q.map((z) => z[1])));
  }
  const px = (v: number): number => pad[0] + ((v - x0) / (x1 - x0)) * pw, py = (v: number): number => pad[1] + (1 - (v - y0) / (y1 - y0)) * ph;
  const rmax = Math.max(15, Math.min(pw, ph) * (narrow ? 0.09 : 0.075)), rad = (p: PView): number => Math.max(5, rmax * Math.sqrt(Math.min(1, p.support / 0.5)));
  const at = ps.map((p) => ({ p, x: px(p.ideo.v[X]), y: py(p.ideo.v[Y]), r: rad(p) }));
  // feliratok: jobbra, balra, fölé, alá; ami sehová sem fér, csak rámutatáskor vagy kijelölve látszik
  const used: Box[] = at.map((q) => ({ x0: q.x - q.r - 2, y0: q.y - q.r - 2, x1: q.x + q.r + 2, y1: q.y + q.r + 2 })), lab = new Map<string, { x: number; y: number; w: number; cls: string }>();
  for (const q of at) {
    const tw = Math.min(170, q.p.short.length * 6.7 + 8) * textScale(), cand: [number, number, string][] = [[q.x + q.r + 5, q.y - 8, 'r'], [q.x - q.r - 5 - tw, q.y - 8, 'l'], [q.x - tw / 2, q.y - q.r - 19, ''], [q.x - tw / 2, q.y + q.r + 3, '']];
    const ok = cand.find(([lx, ly]) => { const b = { x0: lx, y0: ly, x1: lx + tw, y1: ly + 16 }; return lx >= 4 && lx + tw <= W - 4 && ly >= pad[1] - 16 && ly + 16 <= pad[1] + ph + 16 && !used.some((u) => hits(u, b)); });
    if (ok) { used.push({ x0: ok[0], y0: ok[1], x1: ok[0] + tw, y1: ok[1] + 16 }); lab.set(q.p.id, { x: ok[0], y: ok[1], w: tw, cls: ok[2] }); }
    else if (q.p.id === focus) lab.set(q.p.id, { x: Math.max(4, Math.min(W - tw - 4, q.x - tw / 2)), y: Math.max(pad[1] - 16, q.y - q.r - 19), w: tw, cls: 'o' });
  }
  const both = AXES.includes(xk) && AXES.includes(yk), cen = isNation(w, c) && both ? voterCentre(w.nation) : centreOf(ps.map((p) => ({ support: p.support, ideo: p.ideo }))), cenName = isNation(w, c) && both ? 'a választók súlypontja (modellbecslés)' : 'a pártok támogatottsággal súlyozott közepe';
  const cx = px(cen[X]), cy = py(cen[Y]), inside = ps.length > 0 && cen[X] >= x0 && cen[X] <= x1 && cen[Y] >= y0 && cen[Y] <= y1;
  const tipOf = (p: PView): string => `<b>${esc(p.name)}</b><div>${esc(DIM[xk].name)}<b>${esc(posWord(xk, p.ideo.v[X]))}</b></div><div>${esc(DIM[yk].name)}<b>${esc(posWord(yk, p.ideo.v[Y]))}</b></div><div>Támogatottság<b>${pct(p.support)}</b></div><div>Mandátum<b>${p.seats}</b></div><small>${esc(label(p.ideo.v))}${p.inGov ? ' · kormányon' : ''}${p.ideo.s.includes('d') ? '' : ' · becsült kiinduló profil'}</small>`;
  const fs = narrow ? 11 : 12, ay = pad[1] + ph + (narrow ? 30 : 36), ax = pad[0] - (narrow ? 30 : 52);
  const svg = h('svg', { key: 'g', width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' },
    h('rect', { x: pad[0], y: pad[1], width: pw, height: ph, class: 'fr' }),
    ticksOf(x0, x1).map((t) => h('g', { key: 'x' + t }, h('line', { x1: px(t), x2: px(t), y1: pad[1], y2: pad[1] + ph, class: t === 0.5 ? 'ax' : 'gr' }), h('text', { x: px(t), y: pad[1] + ph + 15, class: 'tk', 'text-anchor': 'middle' }, String(Math.round(t * 100))))),
    ticksOf(y0, y1).map((t) => h('g', { key: 'y' + t }, h('line', { x1: pad[0], x2: pad[0] + pw, y1: py(t), y2: py(t), class: t === 0.5 ? 'ax' : 'gr' }), h('text', { x: pad[0] - 7, y: py(t) + 4, class: 'tk', 'text-anchor': 'end' }, String(Math.round(t * 100))))),
    h('text', { x: pad[0], y: ay, class: 'al', 'font-size': fs }, `← ${DIM[xk].lo}`), h('text', { x: pad[0] + pw / 2, y: ay, class: 'an', 'text-anchor': 'middle', 'font-size': fs + 0.5 }, DIM[xk].name), h('text', { x: pad[0] + pw, y: ay, class: 'al', 'text-anchor': 'end', 'font-size': fs }, `${DIM[xk].hi} →`),
    h('g', { transform: `translate(${ax} ${pad[1] + ph}) rotate(-90)` }, h('text', { x: 0, y: 0, class: 'al', 'font-size': fs }, `← ${DIM[yk].lo}`), h('text', { x: ph / 2, y: 0, class: 'an', 'text-anchor': 'middle', 'font-size': fs + 0.5 }, DIM[yk].name), h('text', { x: ph, y: 0, class: 'al', 'text-anchor': 'end', 'font-size': fs }, `${DIM[yk].hi} →`)),
    trails ? at.map((q, i) => { const pt = paths[i].map(([u, v]): [number, number] => [px(u), py(v)]), far = pt.length > 1 && Math.hypot(pt[0][0] - q.x, pt[0][1] - q.y) > 3; return far ? h('g', { key: 't' + q.p.id, class: focus && focus !== q.p.id ? 'dim' : '' }, h('path', { class: 'tr', stroke: q.p.color, d: pt.map(([u, v], j) => `${j ? 'L' : 'M'}${u.toFixed(1)} ${v.toFixed(1)}`).join('') }), h('circle', { class: 't0', stroke: q.p.color, cx: pt[0][0].toFixed(1), cy: pt[0][1].toFixed(1), r: 3 })) : null; }) : null,
    inside ? h('path', { class: 'cm', d: `M${(cx - 7).toFixed(1)} ${cy.toFixed(1)}h14M${cx.toFixed(1)} ${(cy - 7).toFixed(1)}v14` }) : null);
  const pick = (id: string): void => { a.ui['ideo.view'] = 'sum'; a.set('ideo.sel', selId === id ? '' : id); };
  const bubbles = at.map((q) => { const s = Math.max(26, 2 * q.r); return h('button', { key: 'b' + q.p.id, type: 'button', class: `ib2${q.p.ideo.s.includes('d') ? '' : ' est'}${q.p.inGov ? ' gov' : ''}${q.p.id === selId ? ' sel' : ''}${hot && hot !== q.p.id ? ' dim' : ''}`, style: `left:${(q.x - s / 2).toFixed(1)}px;top:${(q.y - s / 2).toFixed(1)}px;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;--c:${q.p.color}`, 'aria-label': `${q.p.name}: ${DIM[xk].name} ${p100(q.p.ideo.v[X])}, ${DIM[yk].name} ${p100(q.p.ideo.v[Y])}, támogatottság ${pct(q.p.support)}`, 'aria-pressed': q.p.id === selId ? 'true' : 'false', onclick: () => pick(q.p.id), ...hover(() => tipOf(q.p)), onpointerenter: () => { if (a.v('ideo.hov', '') !== q.p.id) a.set('ideo.hov', q.p.id); }, onpointerleave: () => { hideTip(); if (a.v('ideo.hov', '')) a.set('ideo.hov', ''); } }, h('i', { style: `width:${(2 * q.r).toFixed(1)}px;height:${(2 * q.r).toFixed(1)}px` })); });
  const labels = at.map((q) => { const l = lab.get(q.p.id); return l ? h('div', { key: 'l' + q.p.id, class: `nl ${l.cls}${hot && hot !== q.p.id ? ' dim' : ''}`, style: `left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px;width:${l.w.toFixed(1)}px` }, q.p.short) : null; });
  const lg = (mark: V, text: string, key: string): V => h('span', { class: 'ni', key }, mark, text);
  const none = ps.length ? null : h('div', { class: 'nempty' }, h('b', null, 'Nincs megjeleníthető párt'), h('small', null, `${cap(hu(c))} politikájában a szimuláció nem követ önálló pártokat.`));
  const legend = h('div', { class: 'ilg' }, lg(h('i', { class: 'ik' }), 'a kör területe: támogatottság', 'a'), trails ? lg(h('svg', { class: 'ns', viewBox: '0 0 30 10', width: 30, height: 10, 'aria-hidden': 'true' }, h('path', { d: 'M4 5H29', class: 'e', 'stroke-width': 1.6 }), h('circle', { cx: 4, cy: 5, r: 3, class: 'k0' })), 'út a kezdőnap óta (karika: kiindulás)', 'b') : null,
    ps.some((p) => !p.ideo.s.includes('d')) ? lg(h('i', { class: 'ik est' }), 'szaggatott szegély: becsült kiinduló profil', 'c') : null, ps.some((p) => p.inGov) ? lg(h('i', { class: 'ik gov' }), 'külső gyűrű: kormánypárt', 'd') : null, inside ? lg(h('svg', { class: 'ns', viewBox: '0 0 14 14', width: 14, height: 14, 'aria-hidden': 'true' }, h('path', { d: 'M0 7h14M7 0v14', class: 'cm' })), cenName, 'e') : null);
  if (inl) return h('div', { class: 'imapw', key: 'imapw' }, h('div', { class: 'imap inl', key: 'imap', style: `height:${H}px`, role: 'group', 'aria-label': `Ideológiai térkép: ${hu(c)} (szimuláció)` }, svg, bubbles, labels, none), legend);
  return h('div', { class: 'imap', key: 'imap', 'data-cover': '' }, svg, bubbles, labels, none,
    h('div', { class: 'hr', key: 'hr' }, iconBtn('search', fit ? 'Teljes skála (0–100)' : 'Nagyítás a pártokra', () => a.set('ideo.fit', !fit), fit)),
    h('div', { class: 'hl', key: 'hl' }, h('div', { class: 'box' }, h('b', null, `Ideológiai térkép: ${hu(c)}`, h('span', { class: 'orig fict nsim' }, 'szimuláció')), h('small', null, `${fmtDate(w.day)} · ${ps.length} párt · a tengelyek 0–100 közötti modellskálák`), legend)));
}

// ---------------------------------------------------------------- közös elemek
function countryPick(a: App): V {
  const w = a.w!, c = ideoCountry(a), opts = SOVEREIGN.filter((r) => w.countries[r.id]?.pol).map((r): [string, string] => [r.id, r.hu]).sort((x, y) => x[1].localeCompare(y[1], 'hu'));
  return h('div', { class: 'fr' }, h('div', { class: 'fld' }, h('small', null, 'Ország'), select(c, opts, (v) => { a.ui['ideo.sel'] = ''; a.set('ideo.c', v); }, 'Ország')), c !== w.focus ? btn(`Vissza: ${hu(w.focus)}`, () => { a.ui['ideo.sel'] = ''; a.set('ideo.c', w.focus); }, { small: true }) : null);
}
const SRC: Record<string, [string, string]> = { d: ['felmérés', 'V-Party szakértői felmérés (dokumentált kiinduló érték)'], c: ['származtatott', 'a felmérés tételeiből számolt kiinduló érték'], e: ['becslés', 'modellbecslés, nem mért adat'] };
/** Egy dimenzió sora: a két pólus neve, a sávon a kiinduló érték (vonás) és a mostani érték (pont), mellette a szám és a változás. */
function dimRow(k: Dim, v: number, v0: number, src: string): V {
  const d = DIM[k], lo = Math.min(v, v0), hi = Math.max(v, v0), s = SRC[src] ?? SRC.e;
  return h('div', { class: 'dr', key: k, title: `${d.name}: ${d.note}. Kiinduló érték: ${p100(v0)} (${s[1]}).` }, h('div', { class: 'dn' }, h('b', null, d.name), h('small', null, s[0])),
    h('div', { class: 'dt', role: 'img', 'aria-label': `${d.name}: ${p100(v)} a 0 (${d.lo}) és 100 (${d.hi}) közötti skálán; a kezdőnapon ${p100(v0)}` }, h('div', { class: 'ends' }, h('span', null, d.lo), h('span', null, d.hi)), h('div', { class: 'trk' }, hi - lo > 0.004 ? h('i', { class: 'mv', style: `left:${lo * 100}%;width:${(hi - lo) * 100}%` }) : null, h('i', { class: 'm0', style: `left:${v0 * 100}%` }), h('i', { class: 'm1', style: `left:${v * 100}%` }))),
    h('div', { class: 'dv' }, h('b', null, p100(v)), h('small', null, Math.abs(v - v0) < 0.005 ? 'változatlan' : fmtDelta(v - v0))));
}
const KIND: Record<IdeoEvent['k'], string> = { leader: 'vezetőváltás', defeat: 'választási vereség', win: 'választási siker', drift: 'fokozatos elmozdulás', turn: 'irányváltás', faction: 'belső áramlat', split: 'szakadás', founded: 'alapítás', merge: 'egyesülés' };
const leanText = (l?: number[]): string => { const o = (l ?? []).map((d, j) => (Math.abs(d) >= 0.03 ? `${DIM[AXES[j]].name.toLowerCase()}: ${d > 0 ? DIM[AXES[j]].hi : DIM[AXES[j]].lo} irányban (${fmtDelta(d)})` : '')).filter(Boolean); return o.length ? o.join('; ') : 'a párt fő vonalán áll'; };
const GROUPS: [string, string, Dim[]][] = [['dir', 'Irány', ['econ', 'soc', 'auth', 'nat']], ['char', 'Jelleg', ['dem', 'law', 'rad', 'pop']], ['work', 'Működés', ['comp', 'prag', 'amb']]];

// ---------------------------------------------------------------- Pártok
function partyList(a: App, ps: PView[]): Child {
  if (!ps.length) return empty('Ebben az országban a szimuláció nem követ önálló pártokat.');
  return sec('Pártok', h('div', { class: 'list' }, ps.map((p) => h('button', { key: p.id, type: 'button', class: 'li', onclick: () => a.set('ideo.sel', p.id) }, dot(p.color), h('span', { class: 'm' }, h('b', null, p.name), h('small', null, `${label(p.ideo.v)}${p.inGov ? ' · kormányon' : ''}`)), h('span', { class: 'e' }, h('b', null, pct(p.support)), h('small', null, ` ${p.seats} mandátum`))))), note('A címke a profilból számolt, semleges modellcímke, nem a párt önmeghatározása. Kattints egy pártra a részletekért.'));
}
function partyTable(ps: PView[]): Child {
  if (!ps.length) return empty('Nincs megjeleníthető párt.');
  return [h('div', { class: 'tblw nettbl itbl' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Párt'), h('th', null, 'Támog.'), DIMS.map((k) => h('th', { key: k, title: `${DIM[k].name}: 0 = ${DIM[k].lo}, 100 = ${DIM[k].hi}` }, DIM[k].name)))),
    h('tbody', null, ps.map((p) => h('tr', { key: p.id }, h('td', null, dot(p.color), p.short), h('td', null, pct(p.support)), DIMS.map((k) => { const v = p.ideo.v[D[k]], v0 = p.ideo.v0[D[k]]; return h('td', { key: k }, p100(v), Math.abs(v - v0) >= 0.005 ? h('small', null, ` ${fmtDelta(v - v0)}`) : null); })))))),
    note('Minden érték 0–100 közötti modellskála; a kis szám a változás a kezdőnap óta. A fejlécre mutatva látszik, mit jelent a skála két vége.')];
}
function partyDetail(a: App, p: PView): Child {
  const w = a.w!, n = w.nation, x = p.ideo, P = p.full ? n.parties.find((q) => q.id === p.id) : undefined, grp = a.v<string>('ideo.grp', 'dir'), G = GROUPS.find((g) => g[0] === grp) ?? GROUPS[0];
  const step = x.hist.length > 1 ? (x.hist[x.hist.length - 1][0] - x.hist[0][0]) / (x.hist.length - 1) : 365.25, ser: Ser[] = G[2].map((k, i) => ({ name: DIM[k].name, color: CAT[i], v: x.hist.map((r) => r[D[k] + 1]) }));
  const tbl = (): { head: string[]; rows: (string | number)[][] } => ({ head: ['Év', ...G[2].map((k) => DIM[k].name)], rows: [...x.hist].reverse().map((r) => [ymd(r[0]).y, ...G[2].map((k) => r[D[k] + 1])]) });
  const log = [...x.log].reverse();
  return [h('div', { class: 'nhead' }, h('i', { class: 'nk party', style: `--c:${p.color}` }), h('div', null, h('b', null, p.name), h('small', { title: 'A profilból számolt, semleges modellcímke; nem a párt önmeghatározása.' }, `modellcímke: ${label(x.v)}`)), p.sim ? h('span', { class: 'orig fict', title: 'A párt a játék során alakult vagy alakult át.' }, 'a játékban jött létre') : h('span', { class: 'orig real', title: 'A párt a kezdőnapon is létezett.' }, 'a kezdőnapon is létezett')),
    h('div', { class: 'stats', style: 'margin-top:10px' }, stat('Támogatottság', pct(p.support)), stat('Mandátum', p.seats), stat('Szerep', p.inGov ? 'kormányon' : 'ellenzékben')),
    h('div', { class: 'acts' }, P ? btn('A párt lapja', () => a.go('party', { partySel: p.id }), { small: true }) : null, btn('Kijelölés törlése', () => a.set('ideo.sel', ''), { small: true })),
    sec('Politikai profil', DIMS.map((k) => dimRow(k, x.v[D[k]], x.v0[D[k]], x.s[D[k]] ?? 'e')), note('A pont a mostani érték (a szimuláció eredménye), a vonás a kezdőnapi érték. ', h('b', null, 'Forrás: '), x.ref ?? 'modellbecslés', '. A „felmérés” jelzésű kiinduló értékek a V-Party szakértői felméréséből származnak, a „származtatott” értékek annak tételeiből számoltak, a „becslés” modellbecslés.')),
    x.hist.length > 2 ? sec('Időbeli változás', seg(GROUPS.map((g): [string, string] => [g[0], g[1]]), G[0], (v) => a.set('ideo.grp', v), 'Dimenziócsoport'), h('div', { style: 'height:10px' }), figure(`${G[1]}: a profil alakulása`, { legend: ser.map((s) => [s.name, s.color]), chart: lineChart({ series: ser, from: x.hist[0][0], step, unit: '', dg: 0, h: 180 }), table: tbl, open: a.v('t.ideoh', false), toggle: () => a.set('t.ideoh', !a.v('t.ideoh', false)), note: 'Szimulált értékek, 0–100 közötti skálán.' })) : null,
    P ? sec('Áramlatok a párton belül', P.factions.length ? h('div', { class: 'list' }, P.factions.map((f, i) => { const hd = factionHead(n, P, f), by = actor(n, f.by); return h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, cap(f.name), by ? [' ', origin(false)] : null), h('small', null, `súlya ${pct(f.share, 0)} · lojalitása a vezetéshez ${p100(f.loyalty)}${hd ? ` · vezeti: ${hd.name}` : ''}`), h('small', null, cap(leanText(f.lean)) + (by && f.since ? `. ${by.name} körül szerveződött: ${fmtDate(f.since, 'hu', true).replace(/\.$/, '')}.` : '.'))), hd ? h('span', { class: 'e' }, h('button', { type: 'button', class: 'lnk', onclick: () => a.go('people', { actor: hd.id, pq: '' }) }, 'Adatlap')) : null); })) : empty('A pártban nincs elkülönülő áramlat.'), note('Az áramlatok a szimuláció modellje: súlyuk és lojalitásuk a játszma eseményeivel változik, alacsony pártegység mellett a párt irányvonalát a saját álláspontjuk felé húzzák. Áramlat élén a felület csak kitalált szereplőt nevez meg; valós személyhez a program nem rendel áramlatot.')) : ideoCountry(a) === 'USA' && w.us ? note('A párt tagállami szervezetei, áramlatai és politikusai a részletes modellben: ', usLink(a, 'Pártok', 'party'), '.') : note('A többi ország pártjait a szimuláció egyszerűsítve követi: profiljuk és a változások okai ugyanúgy látszanak, belső áramlataik nem.'),
    sec('Változások és okaik', log.length ? log.map((e, i) => h('div', { key: i, class: 'nw' }, h('b', null, e.t), h('small', null, `${fmtDate(e.d, 'hu', true)} · ${KIND[e.k] ?? e.k}`), e.why?.length ? h('p', null, `Okok: ${e.why.join('; ')}.`) : null, e.dv?.length && e.k !== 'drift' ? h('p', null, `Elmozdulás: ${e.dv.map(([k, d]) => `${DIM[DIMS[k]].name.toLowerCase()} ${fmtDelta(d)}`).join(', ')}.`) : null)) : empty('A kezdőnap óta nem történt naplózott változás: a párt a kiinduló irányvonalán áll.'), note('Szimulált események. A napló a legutóbbi 16 bejegyzést őrzi.'))];
}
function mapTab(a: App): Child {
  const w = a.w!, c = ideoCountry(a), ps = partiesOf(w, c), sel = ps.find((p) => p.id === a.v('ideo.sel', '')), view = a.v<string>('ideo.view', 'sum'), xk = axisOf(a, 'x'), yk = axisOf(a, 'y'), dims = DIMS.map((k): [string, string] => [k, DIM[k].name]), nar = narrowNow();
  return [countryPick(a),
    h('div', { class: 'fr', style: 'margin-top:10px' }, h('div', { class: 'fld' }, h('small', null, 'Vízszintes tengely'), select(xk, dims, (v) => a.set('ideo.x', v), 'Vízszintes tengely')), h('div', { class: 'fld' }, h('small', null, 'Függőleges tengely'), select(yk, dims, (v) => a.set('ideo.y', v), 'Függőleges tengely'))),
    nar ? mapView(a, true) : null,
    toggle('Út a kezdőnap óta', a.v('ideo.trail', true), (v) => a.set('ideo.trail', v), 'A vonal a párt évenkénti helyzetét köti össze a kezdőnaptól máig.'),
    nar ? toggle('Nagyítás a pártokra', a.v('ideo.fit', false), (v) => a.set('ideo.fit', v), 'Kikapcsolva a teljes 0–100 skála látszik.') : null,
    h('div', { style: 'margin-top:10px' }, seg([['sum', sel ? 'Kijelölt párt' : 'Pártok'], ['tbl', `Táblázat (${ps.length})`]] as [string, string][], view, (v) => a.set('ideo.view', v), 'A panel tartalma')),
    view === 'tbl' ? partyTable(ps) : sel ? partyDetail(a, sel) : partyList(a, ps),
    /* pártadat nélküli ország: a két helykitöltő sor egyike sem valós párt, és a gyűjtősor a pártok között nem látszik; ezt ki kell mondani */
    !isNation(w, c) && w.countries[c]?.parties.some(isRulingBloc) ? note(`Ehhez az országhoz nincs betöltött pártadat (a forrás nem közöl pártokat, vagy a törvényhozás nem pártelvű). A „Kormányzó erők” helykitöltő tömb: a kormányoldal képviselőit jelöli, nem valós párt. A ház többi tagja (${num(w.countries[c].parties.filter(isResidual).reduce((x, p) => x + p.seats, 0))} képviselő) gyűjtősorban szerepel, amely nem párt, ezért itt nem látszik. A szimulációban később megjelenő pártok kitaláltak.`) : null,
    !isNation(w, c) && w.countries[c] && govEstimated(w, w.countries[c]) ? note('A „kormányon” jelölés ebben az országban becslés: dokumentált kormányösszetétel nincs betöltve, a kormányoldal a legnagyobb pártokból levezetett többség. Az első szimulált választás vagy kormányváltás után a szimuláció eredménye áll itt.') : null,
    note('A profil 11 dimenziója 0 és 100 közötti modellskála. A dokumentált pártok kiinduló helyét, ahol van adat, a V-Party szakértői felmérése adja; minden későbbi elmozdulás a szimuláció eredménye: választási eredményekből, válságokból, vezetőváltásból, belső áramlatokból és a kormányzati vagy ellenzéki szerepből következik.')];
}

// ---------------------------------------------------------------- Intézmények
/** Idősor a dokumentált múlttal (folytonos) és a szimulált szakasszal (szaggatott); a függőleges jelek a rezsimváltások. */
function histChart(o: { doc: [number, number][]; sim: [number, number][]; name: string; marks: { y: number; label: string }[]; start: number }): V {
  const W = 460, H = 190, L = 34, R = 10, T = 12, B = 22, all = [...o.doc, ...o.sim], xs = all.map((p) => p[0]), vs = all.map((p) => p[1] * 100);
  const xa = Math.min(...xs), xb = Math.max(...xs, xa + 1); let lo = Math.min(...vs), hi = Math.max(...vs); const m = Math.max(24, hi - lo + 10), mid = (lo + hi) / 2; lo = Math.max(0, Math.min(100 - m, mid - m / 2)); hi = Math.min(100, lo + m); lo = Math.floor(lo / 5) * 5; hi = Math.ceil(hi / 5) * 5;
  const X = (y: number): number => L + ((y - xa) / (xb - xa)) * (W - L - R), Y = (v: number): number => T + (1 - (v - lo) / (hi - lo)) * (H - T - B), st = hi - lo > 60 ? 20 : hi - lo > 30 ? 10 : 5, ticks: number[] = []; for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) ticks.push(v);
  const yst = xb - xa > 60 ? 20 : xb - xa > 30 ? 10 : xb - xa > 12 ? 5 : xb - xa > 5 ? 2 : 1, yt: number[] = []; for (let y = Math.ceil(xa / yst) * yst; y <= xb; y += yst) yt.push(y);
  const path = (p: [number, number][]): string => p.map(([y, v], i) => `${i ? 'L' : 'M'}${X(y).toFixed(1)} ${Y(v * 100).toFixed(1)}`).join('');
  const join: [number, number][] = o.doc.length && o.sim.length ? [o.doc[o.doc.length - 1], o.sim[0]] : [];
  const move = (e: PointerEvent): void => { const s = e.currentTarget as SVGSVGElement, r = s.getBoundingClientRect(), y = xa + ((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * (xb - xa); let best = all[0], doc = o.doc.length > 0; for (const p of o.doc) if (Math.abs(p[0] - y) < Math.abs(best[0] - y)) { best = p; doc = true; } for (const p of o.sim) if (Math.abs(p[0] - y) <= Math.abs(best[0] - y)) { best = p; doc = false; } const c = s.querySelector('.cross') as SVGElement; c.setAttribute('transform', `translate(${X(best[0]).toFixed(1)} 0)`); c.style.opacity = '1'; const mk = o.marks.find((q) => Math.abs(q.y - best[0]) < 0.75); showTip(e.clientX, e.clientY, `<b>${Math.floor(best[0])}</b><div>${esc(o.name)}<b>${num(best[1] * 100, 0)}</b></div><small>${doc ? 'dokumentált (V-Dem)' : 'szimuláció'}${mk ? ` · ${esc(mk.label)}` : ''}</small>`); };
  return h('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `${o.name}: ${o.doc.length ? `dokumentált ${Math.floor(o.doc[0][0])}–${Math.floor(o.doc[o.doc.length - 1][0])}, ` : ''}szimulált ${sinceYear(Math.floor(o.start))}; most ${num((o.sim[o.sim.length - 1]?.[1] ?? 0) * 100, 0)}`, onpointermove: move, onpointerleave: (e: PointerEvent) => { hideTip(); ((e.currentTarget as Element).querySelector('.cross') as SVGElement).style.opacity = '0'; } },
    ticks.map((v) => h('g', { key: 't' + v }, h('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'gr' }), h('text', { x: L - 6, y: Y(v) + 3.5, class: 'tk', 'text-anchor': 'end' }, String(v)))),
    yt.map((y) => h('text', { key: 'x' + y, x: Math.min(W - 16, Math.max(L + 12, X(y))), y: H - 5, class: 'tk', 'text-anchor': 'middle' }, String(y))),
    o.doc.length ? h('g', { key: 's' }, h('line', { x1: X(o.start), x2: X(o.start), y1: T, y2: H - B, class: 'ax' }), h('text', { x: Math.min(W - R - 2, X(o.start) + 4), y: T + 9, class: 'tk', 'text-anchor': X(o.start) > W - 90 ? 'end' : 'start', dx: X(o.start) > W - 90 ? -8 : 0 }, 'kezdőnap')) : null,
    o.marks.map((q, i) => h('g', { key: 'm' + i }, h('line', { x1: X(q.y), x2: X(q.y), y1: T, y2: H - B, class: 'mk' }), h('title', null, q.label))),
    o.doc.length > 1 ? h('path', { d: path(o.doc), fill: 'none', stroke: CAT[0], 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }) : null,
    join.length ? h('path', { d: path(join), fill: 'none', stroke: CAT[0], 'stroke-width': 1.2, 'stroke-dasharray': '1 4', 'stroke-linecap': 'round' }) : null,
    o.sim.length > 1 ? h('path', { d: path(o.sim), fill: 'none', stroke: CAT[0], 'stroke-width': 2, 'stroke-dasharray': '5 4', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }) : h('circle', { cx: X(o.sim[0][0]), cy: Y(o.sim[0][1] * 100), r: 3.5, fill: CAT[0] }),
    h('g', { class: 'cross' }, h('line', { x1: 0, x2: 0, y1: T, y2: H - B })));
}
/** jelmagyarázat a kétféle vonalhoz: a szimulált szakasz mintája is szaggatott */
const histLegend = (marks: boolean): V => { const ln = (dash?: string): V => h('svg', { viewBox: '0 0 26 8', width: 26, height: 8, 'aria-hidden': 'true', style: 'margin-right:6px;flex:none' }, h('path', { d: 'M1 4H25', fill: 'none', stroke: CAT[0], 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-dasharray': dash })); return h('div', { class: 'leg' }, h('span', null, ln(), 'dokumentált (V-Dem)'), h('span', null, ln('5 4'), 'szimuláció'), marks ? h('span', null, h('svg', { viewBox: '0 0 8 12', width: 8, height: 12, 'aria-hidden': 'true', style: 'margin-right:6px;flex:none' }, h('line', { x1: 4, x2: 4, y1: 0, y2: 12, stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-dasharray': '1.5 2.5' })), 'besorolásváltás') : null); };
const EV: Record<string, string> = { stab: 'stabilizációs program', stabok: 'sikeres stabilizáció', stabfail: 'megbukott stabilizációs program', recess: 'gazdasági visszaesés', trustup: 'erősödő intézményi bizalom', trustdn: 'megrendülő intézményi bizalom', up: 'javuló besorolás', down: 'romló besorolás', coup: 'hatalomátvétel', restore: 'visszatérés az alkotmányos rendhez', opening: 'nyitás', pressed: 'választás nyomás alatt', resume: 'visszatérés a választott kormányhoz', revolt: 'népmozgalom', crack: 'megtorlás', thaw: 'enyhülés', purge: 'szigorítás', succ: 'utódlás', reform: 'alkotmányreform', disputed: 'vitatott választás', breakthrough: 'ellenzéki áttörés', founding: 'alapító választás', emergency: 'rendkívüli jogrend', annul: 'megsemmisített választás',
  newparty: 'új párt', inparl: 'új párt a törvényhozásban', 'drive-': 'átalakítás', consol: 'tartós hatalomkoncentráció', consend: 'lezárult hatalomkoncentráció', 'drive+': 'reform', stall: 'elakadt átalakítás', conref: 'alkotmányos eljárás indul', conch: 'alkotmányos változás', confail: 'elbukott alkotmányos változás', throne: 'trónváltás',
  protest: 'tiltakozási hullám', concede: 'engedmények', palace: 'hatalomváltás a hatalmi körben', plot: 'meghiúsult hatalomátvétel', cpurge: 'leváltás a hatalmi körben', personal: 'hatalomkoncentráció', reformc: 'felülről indított reform', reverse: 'visszafordított reform', harden: 'szigorodó irányvonal', crisis: 'utódlási válság', defect: 'átállás az ellenzékhez', reshuffle: 'kormányátalakítás', chamber: 'ellenzéki többség a parlamentben', entrench: 'berendezkedő ideiglenes vezetés', pact: 'megegyezéses átmenet' };
function eventRow(a: App, e: PolityEvent, key: number | string, where?: string): V {
  const ch = e.from !== undefined && e.to !== undefined && e.from !== e.to, up = ch && e.to! < e.from!;
  return h('div', { key, class: 'nw' }, h('b', null, where ? `${where}: ` : '', e.t), h('small', null, `${fmtDate(e.d, 'hu', true)} · ${EV[e.k] ?? 'fordulat'}`), ch ? h('p', { class: 'rch' }, h('span', { class: `trend ${up ? 'good' : 'bad'}` }, icon(up ? 'up' : 'down', 14)), regTag(a, e.from!), '→', regTag(a, e.to!)) : null, e.why.length ? h('p', null, h('b', null, 'Okok: '), e.why.join('; '), '.') : null, e.fx.length ? h('p', null, h('b', null, 'Következmények: '), e.fx.join('; '), '.') : null);
}
/** Egy ország választásai a kezdőnap óta, a legújabbal kezdve: az eredmény, a kormány és (szimulált választásnál) az okok bontása. */
function electLog(a: App, c: string): Child {
  const w = a.w!, C = w.countries[c], l = [...archiveOf(w, c)].reverse(), more = a.v('ideo.elmore', false), sim = l.filter((x) => x.sim).length;
  return sec(`Választások és okaik (${sim})`, l.slice(0, more ? 30 : 6).map((x) => h('div', { key: x.kind + x.day, class: 'nw' }, h('b', null, `${cap(recKind(C, x))}, ${recDay(x)}`), h('small', null, x.sim ? 'szimulált' : x.est ? 'nem korhű vagy becsült' : 'dokumentált'), h('p', null, recText(x)), x.why?.length ? h('p', null, h('b', null, 'Okok: '), x.why.join('; '), '.') : null)),
    l.length > 6 && !more ? h('div', { class: 'acts' }, btn(`Mind a ${l.length} mutatása`, () => a.set('ideo.elmore', true), { small: true })) : null,
    note('A szimulált választásoknál az okok azt bontják tényezőkre, mi mozgatta a vezető kormánypárt támogatottságát az előző választás óta: a kormány teljesítményének megítélése, a kormányzás kopása, a megítélés hullámzása, a pártok irányvonalának vonzereje, a törzsszavazók visszarendeződése és a modell véletlen tagja. A tagok összege a tényleges változás.'));
}
function sysTab(a: App): Child {
  const w = a.w!, c = ideoCountry(a), C = w.countries[c], P = C.pol!, s = scores(P.i), s0 = scores(P.i0), g = govOf(w, C), key = a.v<string>('ideo.ind', 'dem'), ind = key in I ? (key as Ind) : null, T = track(w, c, ind ? I[ind] : 'dem'), nm = ind ? IND[ind].name : 'Demokrácia-index', ch = changesOf(w, c), yr = (d: number): number => { const q = ymd(d); return q.y + (q.m - 1) / 12; };
  const tbl = (): { head: string[]; rows: (string | number)[][] } => ({ head: ['Év', nm, 'Eredet'], rows: [...T.sim.map((p): (string | number)[] => [Math.floor(p[0]), num(p[1] * 100, 0), 'szimuláció']).reverse(), ...T.doc.map((p): (string | number)[] => [p[0], num(p[1] * 100, 0), 'dokumentált (V-Dem)']).reverse()] });
  const log = [...P.log].reverse();
  return [countryPick(a),
    h('div', { class: 'rhead' }, h('i', { class: 'nk party', style: `--c:${regColor(a, P.regime)}` }), h('div', null, h('small', null, 'Rezsimtípus (modellbesorolás)'), h('b', null, cap(REGIMES[P.regime].name)), h('small', null, P.hist.length ? `${fmtDate(P.since, 'hu', true)} óta; a kezdőnapon: ${REGIMES[P.r0].name}` : 'a kezdőnap óta változatlan'))),
    h('div', { class: 'stats', style: 'margin-top:10px' }, stat('Demokrácia-index', p100(s.dem), Math.abs(s.dem - s0.dem) < 0.005 ? 'változatlan' : `${fmtDelta(s.dem - s0.dem)} a kezdőnap óta`), stat('Államforma', FORMS[P.form] ?? P.form, P.f0 && P.f0 !== P.form ? `a kezdőnapon: ${FORMS[P.f0] ?? P.f0}${P.fd ? `; váltás: ${fmtDate(P.fd, 'hu', true)}` : ''}` : 'a kezdőnap óta változatlan'), stat('Kormányforma', SYSTEMS[C.inst.system] ?? C.inst.system)),
    P.src === 'vdem' ? note(origin(true), ` A kiinduló értékek a V-Dem ${P.y}. évi adatai.${P.row !== undefined ? ` A V-Dem saját besorolása arra az évre: ${ROW_NAMES[P.row] ?? '–'}.` : ''} A rezsimtípus itt a tíz mutató együtteséből számolt modellbesorolás; az államforma és a kormányforma ettől független.`) : note(origin(true, true), ' Ehhez az országhoz nincs forrásadat: a kiinduló értékek a kormányforma alapján készült becslések. A rezsimtípus a tíz mutató együtteséből számolt modellbesorolás.'),
    sec('Intézményi mutatók', INDS.map((k) => { const v = P.i[I[k]], v0 = P.i0[I[k]]; return h('div', { key: k, title: `${IND[k].note}. Kiinduló érték: ${p100(v0)}.` }, row(IND[k].inv ? `${IND[k].name} (a magasabb rosszabb)` : IND[k].name, v, `${p100(v)}${delta(v - v0)}`, undefined, v0)); }), note('0–100 közötti skálák; a jel a kezdőnapi értéket mutatja, a zárójeles szám a változást. A mostani értékek a szimuláció eredményei.')),
    sec('Idősor', select(key, [['dem', 'Demokrácia-index (összesített)'], ...INDS.map((k): [string, string] => [k, IND[k].name])], (v) => a.set('ideo.ind', v), 'Mutató'), h('div', { style: 'height:10px' }),
      figure(nm, { chart: h('div', null, T.doc.length ? histLegend(ch.length > 0) : null, histChart({ doc: T.doc, sim: T.sim, name: nm, marks: ch.map((x) => ({ y: yr(x.d), label: `${REGIMES[x.from].short} → ${REGIMES[x.to].short}` })), start: yr(w.start) })), table: tbl, open: a.v('t.ideos', false), toggle: () => a.set('t.ideos', !a.v('t.ideos', false)), note: T.doc.length ? 'A folytonos vonal a V-Dem dokumentált idősora a kiinduló évig; a szaggatott vonal a szimuláció. A pontozott függőleges jelek a besorolás váltásai.' : 'Dokumentált idősor nincs; a vonal a szimuláció.' })),
    sec('Mi mozgatja?', g.party ? [kv('Kormányoldal', g.names || '–'), kv('Demokratikus elkötelezettsége', p100(g.dem)), kv('Jogállami elkötelezettsége', p100(g.law)), kv('Mandátumaránya', pct(g.share, 0), g.share >= 0.6 ? 'minősített többség közelében' : g.share < 0.5 ? 'kisebbségben kormányoz' : undefined), kv('Hivatalban', govAnchored(w, C.id) ? L('már a kezdőnapon is', 'already on the start day') : `${num(g.tenure, 1)} éve`)] : kv('Kormányzás', 'nem pártok versenyén alapul'), P.sus || P.junta ? kv(P.sus?.k === 'annul' ? 'Megsemmisített választás' : 'Felfüggesztett alkotmányos rend', `${P.sus?.y ?? ymd(P.sus?.d ?? P.junta!).y} óta`, P.sus?.k === 'annul' ? 'szimulált esemény; a következő megtartott választásig' : P.sus?.k === 'doc' ? `modellbesorolás: a választások tisztasága a V-Dem szerint ekkor esett nulla közelébe (utolsó adat: ${P.y ?? '–'})` : 'szimulált esemény') : null, P.tr?.k === 'opening' ? kv('Átmenet', P.tr.low ? 'korlátozott megnyitás' : 'megnyitás', 'többpárti választásig') : null, kv('Tiltakozó mozgósítás', p100(P.mob)), kv('Közelégedettség', num(C.satisfaction, 0)),
      note('Az intézmények akkor gyengülnek, ha a kormányoldal elkötelezettsége elmarad a fennálló szinttől, és ehhez megvan a többsége; akkor erősödnek, ha meghaladja. Az erős ellensúlyok, az uniós tagság és a mozgósítás lassítják a leépítést. A rombolás gyorsabb, mint a helyreállítás.')),
    sec('Fordulatok és okaik', log.length ? log.map((e, i) => eventRow(a, e, i)) : empty('A kezdőnap óta nem történt naplózott fordulat: a rendszer stabil.'), note('Szimulált események, a szimuláció állapotából következnek. A napló a legutóbbi 40 bejegyzést őrzi.')),
    !isNation(w, c) ? courtSec(a, c) : null, conSec(a, c), !isNation(w, c) ? electLog(a, c) : null, !isNation(w, c) ? eliteSec(a, c) : null];
}

// ---------------------------------------------------------------- Alkotmányos rend, szereplők és áramlatok (minden ország)
const CON_R: Record<string, string> = { start: 'eljárás indult', ok: 'megvalósult', fail: 'elbukott', drop: 'lekerült a napirendről', ext: 'más folyamat hajtotta végre', throne: 'trónváltás' };
const ROUTE: Record<string, string> = { referendum: 'népszavazás dönt', parliament: 'a törvényhozás dönt', decree: 'rendeleti úton' };
const conRow = (e: ConEvent, key: number | string, where?: string): V => h('div', { key, class: 'nw' }, h('b', null, where ? `${where}: ` : '', e.t), h('small', null, `${fmtDate(e.d, 'hu', true)} · ${CON_R[e.r] ?? 'alkotmányos esemény'}${e.yes !== undefined ? ` · igen: ${pct(e.yes, 0)}` : ''}`),
  e.f && e.f[0] !== e.f[1] ? h('p', null, h('b', null, 'Államforma: '), `${FORMS[e.f[0]] ?? e.f[0]} → ${FORMS[e.f[1]] ?? e.f[1]}`) : null, e.s && e.s[0] !== e.s[1] ? h('p', null, h('b', null, 'Kormányforma: '), `${SYSTEMS[e.s[0]] ?? e.s[0]} → ${SYSTEMS[e.s[1]] ?? e.s[1]}`) : null,
  e.why.length ? h('p', null, h('b', null, 'Okok: '), e.why.join('; '), '.') : null, e.fx.length ? h('p', null, h('b', null, 'Következmények: '), e.fx.join('; '), '.') : null);
/** Az államforma és a kormányforma története: a korona elfogadottsága (monarchiában), a folyamatban lévő eljárás, a változások és kísérletek okokkal. */
function conSec(a: App, c: string): Child {
  const w = a.w!, K = constitutionOf(w, c); if (!K) return null; const cr = crownOf(w, c), pr = pendingOf(w, c), ev = [...K.events].reverse(), more = a.v('ideo.conmore', false);
  if (!ev.length && !cr && !pr && !K.changed) return null;
  return sec('Alkotmányos rend és története', K.changed ? kv('A kezdőnapon', `${FORMS[K.form0] ?? K.form0}, ${SYSTEMS[K.system0] ?? K.system0}`, ` ma: ${FORMS[K.form] ?? K.form}, ${SYSTEMS[K.system] ?? K.system}`) : null,
    cr ? [kv('A korona elfogadottsága', p100(cr.v), ` modellbecslés; ${Math.abs(cr.v - cr.v0) < 0.005 ? 'a kezdőnap óta változatlan' : `${fmtDelta(cr.v - cr.v0)} a kezdőnap óta`}${cr.shared && cr.seat ? `; közös korona, a székhelye: ${NM(cr.seat)}` : ''}`),
      cr.drivers.length ? kv('Mi mozgatta?', cr.drivers.slice(0, 4).map((d) => `${d.name} ${fmtDelta(d.d)}`).join('; ')) : null] : null,
    pr ? kv('Folyamatban lévő eljárás', cap(pr.name), ` ${ROUTE[pr.route] ?? pr.route}; a döntés várható ideje: ${fmtDate(pr.due, 'hu', true)}${pr.why.length ? `; okok: ${pr.why.join('; ')}` : ''}`) : null,
    ev.slice(0, more ? 40 : 4).map((e, i) => conRow(e, i)), ev.length > 4 && !more ? h('div', { class: 'acts' }, btn(`Mind a ${ev.length} mutatása`, () => a.set('ideo.conmore', true), { small: true })) : null,
    note(`${cr ? 'A korona elfogadottsága a modell becslése az ország állapotából (stabilitás, elégedettség, korrupció, a kormányoldal irányultsága), nem közvélemény-kutatási adat. ' : ''}Az államforma és a kormányforma változásai, a kísérletek és a trónváltások szimulált események; a szimulációban trónra lépő uralkodók kitalált szereplők.`));
}
/** A hatalmi kör ott, ahol a végrehajtó hatalom nem szabad és tisztességes versenyben dől el: a vezetés szorítása, a tömbök és az esetleges utódlási válság. */
function courtSec(a: App, c: string): Child {
  const w = a.w!, V = courtView(w, c); if (!V || !V.active) return null; const dr = V.drivers.filter((d) => Math.abs(d.v) >= 0.02).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, 4);
  return sec('Hatalmi kör', kv(V.seat === 'H' ? 'A tényleges vezető (államfő)' : 'A tényleges vezető (kormányfő)', V.ruler.name || 'nincs megnevezve', ` ${V.ruler.note}${V.ruler.name ? `; ${V.ruler.real ? 'a dokumentált hivatalba lépésétől a szimuláció mai napjáig' : 'a szimulációban'} ${num(V.ruler.years, 1)} éve áll az ország élén` : ''}`), kv('A rendszer jellege', cap(V.kind)),
    row('A vezetés szorítása', V.grip, p100(V.grip)), dr.length ? kv('Mi alakítja a szorítást?', dr.map((d) => `${d.label} ${fmtDelta(d.v)}`).join('; ')) : null,
    row('A hatalom személyhez kötöttsége', V.personal, p100(V.personal)), kv('Irányvonal', cap(V.courseLabel)), row('Társadalmi változás (városiasodás, képzettség, nyitottság)', V.social, p100(V.social)),
    V.crisis ? kv('Utódlási válság', `${V.crisis.months} hónapja tart`, ` a tömbök esélyei: ${V.crisis.contenders.slice(0, 3).map((x) => `${x.name} ${pct(x.share, 0)}`).join(', ')}`) : null,
    V.reform ? kv('Felülről indított reformfolyamat', `${fmtDate(V.reform, 'hu', true)} óta`) : null, V.hardening ? kv('Szigorodó irányvonal', `${fmtDate(V.hardening, 'hu', true)} óta`) : null,
    h('div', { style: 'height:8px' }), table({ head: ['Tömb', 'Súly', 'Hűség', 'Irány'], rows: V.blocs.map((b) => [cap(b.name), pct(b.weight, 0), p100(b.loyalty), b.lean]) }),
    V.blocs.some((b) => b.head) ? kv('A tömbök vezetői (kitalált szereplők)', '', ` ${V.blocs.filter((b) => b.head).map((b) => `${b.name}: ${b.head}`).join('; ')}`) : null,
    note(`${V.note} A tényleges vezetőről a program nem feltételez jellemvonást vagy szándékot: valós személynél csak a hivatali idő számít. Az események a „Fordulatok és okaik” szakaszban olvashatók.`));
}
/** Egy ország szereplői, áramlatai és a szereplők krónikája. Valós személynél csak dokumentált adat áll: a forrás szerinti besorolás (ha van) és a szimulációban történt, semleges pályaállomások. */
function eliteSec(a: App, c: string): Child {
  const w = a.w!, rows = elitesOf(w, c); if (!rows.length) return null; const more = a.v('ideo.elitemore', false), act = rows.filter((x) => x.role !== 'X'), gone = rows.length - act.length, log = eliteLog(w, c), names = (q: Stance): string => q.src.map((e) => e.hu).join(', ');
  const one = (x: EliteRow): V => { const own = x.q ? stanceOfReal(x.q) : undefined, ctx = x.q ? partyStanceOfReal(x.q) : undefined, car = careerOf(w, c, x.id);
    return h('div', { key: x.id, class: 'nw' }, h('button', { type: 'button', class: 'plk', onclick: () => goForeign(a, c, x.id) }, h('b', null, x.name)), h('small', null, [x.roleName, x.partyShort, x.age !== null ? `${x.age} éves` : '', x.real ? (x.role === 'X' ? 'valós személy; a szimulációban távozott hivatalából' : 'valós személy; a kezdőnapon hivatalban (dokumentált)') : 'kitalált szereplő'].filter(Boolean).join(' · ')),
      x.real ? [own ? h('p', null, h('b', null, 'Dokumentált besorolása: '), cap(names(own)), ' (forrás: Wikidata)') : null, ctx ? h('p', null, h('b', null, ctx.party.former ? 'Legutóbbi pártjának besorolása: ' : 'Pártjának dokumentált besorolása: '), cap(names(ctx)), ` (${ctx.party.name}; forrás: Wikidata; a párt besorolása, nem a személy saját álláspontja)`) : null]
        : [x.pos ? h('p', null, h('b', null, 'Álláspontja: '), AXES.map((k, j) => `${DIM[k].name.toLowerCase()} ${p100(x.pos![j])}`).join(', ')) : null,
          x.traits.length ? h('p', null, h('b', null, 'Jellemzői: '), [...x.traits].sort((p, q) => q.v - p.v).slice(0, 3).map((t) => `${t.name.toLowerCase()} ${p100(t.v)}`).join(', ')) : null, x.faction ? h('p', null, h('b', null, 'Áramlata: '), x.faction) : null],
      car.length ? h('p', null, h('b', null, 'Pályája a szimulációban: '), car.map((q) => `${ymd(q.d).y}: ${q.text}${q.party ? ` (${q.party})` : ''}`).join('; ')) : null); };
  const facs = partiesOf(w, c).filter((p) => !p.full).map((p) => ({ p, f: lightFactions(w, c, p.id) })).filter((x) => x.f.length > 1).slice(0, 5);
  return [sec(`Szereplők (${act.length})`, act.slice(0, more ? 60 : 6).map(one), act.length > 6 && !more ? h('div', { class: 'acts' }, btn(`Mind a ${Math.min(60, act.length)} mutatása`, () => a.set('ideo.elitemore', true), { small: true })) : null,
      note(`Valós személyhez a program nem rendel jellemvonást, saját álláspontot és stílust: nála csak a forrásban dokumentált besorolás (ha van ilyen) és a szimulációban történt pályaállomások szerepelnek. A kitalált szereplők jellemzői és álláspontja 0–100 közötti modellértékek.${gone ? ` ${gone} szereplő már visszavonult.` : ''}`)),
    facs.length ? sec('Párton belüli áramlatok', facs.map((x) => kv(h('span', null, dot(x.p.color), x.p.short), x.f.map((f) => `${f.name} ${pct(f.share, 0)}${f.head ? ` (${f.head.name}, kitalált szereplő)` : ''}`).join(' · '))), note('Az áramlatok súlya a párton belül, a szimuláció állása szerint. Vezetőt csak ott nevezünk meg, ahol kitalált szereplő áll az áramlat élén.')) : null,
    log.length ? sec('A szereplők krónikája', log.slice(0, 8).map((e, i) => h('div', { key: i, class: 'nw' }, h('b', null, e.t), h('small', null, `${fmtDate(e.d, 'hu', true)} · szimulált esemény`), e.why.length ? h('p', null, h('b', null, 'Okok: '), e.why.join('; '), '.') : null))) : null];
}

// ---------------------------------------------------------------- Világ
function worldTab(a: App): Child {
  const w = a.w!, rows = countryRows(w), now = REGIMES.map((_, r) => rows.filter((x) => x.regime === r).length), was = REGIMES.map((_, r) => rows.filter((x) => x.r0 === r).length), RY = regimeYears(w), all = worldChanges(w), flt = a.v<string>('ideo.wf', 'all'), list = all.filter((x) => flt === 'all' || (flt === 'up' ? x.to < x.from : x.to > x.from)), more = a.v('ideo.more', false);
  const ser: Ser[] = REGIMES.map((r, i) => ({ name: cap(r.short), color: regColor(a, i), v: RY.n[i] })), mean = (k: 'dem' | 'dem0'): number => rows.reduce((s, x) => s + x[k], 0) / Math.max(1, rows.length);
  const tbl = (): { head: string[]; rows: (string | number)[][] } => ({ head: ['Év', ...REGIMES.map((r) => cap(r.short))], rows: [...RY.years.keys()].reverse().map((i) => [RY.years[i], ...RY.n.map((x) => x[i])]) });
  const line = (x: Change, i: number): V => h('button', { key: i, type: 'button', class: 'nw', onclick: () => openIdeo(a, 'sys', x.c) }, h('b', null, x.name), h('small', null, fmtDate(x.d, 'hu', true)), h('p', { class: 'rch' }, h('span', { class: `trend ${x.to < x.from ? 'good' : 'bad'}` }, icon(x.to < x.from ? 'up' : 'down', 14)), regTag(a, x.from), '→', regTag(a, x.to)), x.ev?.why.length ? h('p', null, `Okok: ${x.ev.why.join('; ')}.`) : null);
  return [h('div', { class: 'stats' }, stat('Demokráciák', now[0] + now[1], `${was[0] + was[1]} a kezdőnapon`), stat('Köztes rendszerek', now[2] + now[3], `${was[2] + was[3]} a kezdőnapon`), stat('Diktatúrák', now[4] + now[5], `${was[4] + was[5]} a kezdőnapon`), stat('Átlagos demokrácia-index', p100(mean('dem')), `${p100(mean('dem0'))} a kezdőnapon`)),
    sec('Megoszlás rezsimtípus szerint', stack(REGIMES.map((r, i): [string, string, number] => [cap(r.short), regColor(a, i), now[i]]), rows.length), h('div', { style: 'height:8px' }), table({ head: ['Rezsimtípus', 'Kezdőnap', 'Most', 'Változás'], rows: REGIMES.map((r, i) => [regTag(a, i), was[i], now[i], now[i] === was[i] ? '±0' : `${now[i] > was[i] ? '+' : '−'}${Math.abs(now[i] - was[i])}`]) }), note(`${rows.length} szuverén ország. A földgömb most ezt a besorolást mutatja; egy országra kattintva az intézményi mutatói nyílnak meg.`)),
    RY.years.length > 2 ? sec('Időbeli alakulás', figure('Országok száma rezsimtípusonként', { legend: ser.map((s) => [s.name, s.color]), chart: lineChart({ series: ser, from: w.start, step: 365.25, unit: '', dg: 0, h: 200, zero: true }), table: tbl, open: a.v('t.ideow', false), toggle: () => a.set('t.ideow', !a.v('t.ideow', false)), note: 'Szimulált értékek, évente.' })) : null,
    sec(`Rendszerváltások a világban (${all.length})`, seg([['all', `Mind (${all.length})`], ['up', `Javulás (${all.filter((x) => x.to < x.from).length})`], ['down', `Romlás (${all.filter((x) => x.to > x.from).length})`]] as [string, string][], flt, (v) => a.set('ideo.wf', v), 'Szűrő'), list.length ? [list.slice(0, more ? 200 : 20).map(line), list.length > 20 && !more ? h('div', { class: 'acts' }, btn(`Mind a ${Math.min(200, list.length)} mutatása`, () => a.set('ideo.more', true), { small: true })) : null] : empty(all.length ? 'Ebben a szűrésben nincs váltás.' : 'A kezdőnap óta egyetlen ország besorolása sem változott.'), note('Szimulált események. Egy sorra kattintva az ország intézményi mutatói és a fordulat részletei nyílnak meg.')),
    conWorld(a),
    sec('Országok', h('div', { class: 'tblw nettbl itbl' }, h('table', null, h('thead', null, h('tr', null, ['Ország', 'Rezsimtípus', 'Index', 'Változás'].map((x) => h('th', { key: x }, x)))), h('tbody', null, rows.map((x) => h('tr', { key: x.c }, h('td', null, h('button', { type: 'button', class: 'lnk', onclick: () => openIdeo(a, 'sys', x.c) }, x.name), x.est ? h('small', null, ' (becsült kiindulás)') : null), h('td', null, regTag(a, x.regime)), h('td', null, p100(x.dem)), h('td', null, Math.abs(x.dem - x.dem0) < 0.005 ? '±0' : fmtDelta(x.dem - x.dem0))))))), note('A demokrácia-index a tíz intézményi mutatóból számolt 0–100 közötti összesítés. A kiinduló értékek forrása a V-Dem; ahol nincs adat, becslés áll.'))];
}

/** Az állam- és kormányforma megvalósult változásai és elbukott kísérletei a világban, a legújabbal kezdve. */
function conWorld(a: App): Child {
  const w = a.w!, all = worldConstitution(w).filter((e) => e.r !== 'start' && e.r !== 'throne').reverse(), done = all.filter((e) => e.r === 'ok' || e.r === 'ext').length, more = a.v('ideo.cwmore', false);
  return sec(`Állam- és kormányforma-változások (${done})`, all.length ? [all.slice(0, more ? 60 : 6).map((e, i) => h('button', { key: i, type: 'button', class: 'nw', onclick: () => openIdeo(a, 'sys', e.c) }, h('b', null, e.t), h('small', null, `${fmtDate(e.d, 'hu', true)} · ${cap(CON_KIND[e.k] ?? 'alkotmányos esemény')} · ${CON_R[e.r] ?? ''}`), e.why.length ? h('p', null, `Okok: ${e.why.join('; ')}.`) : null)),
    all.length > 6 && !more ? h('div', { class: 'acts' }, btn(`Mind a ${Math.min(60, all.length)} mutatása`, () => a.set('ideo.cwmore', true), { small: true })) : null] : empty('A kezdőnap óta egyetlen országban sem változott az államforma vagy a kormányforma, és kísérlet sem volt rá.'),
    note('Szimulált események: köztársaság kikiáltása, monarchia visszaállítása, áttérés elnöki vagy parlamentáris rendszerre, valamint az elbukott kísérletek. Egy sorra kattintva az ország alkotmánytörténete nyílik meg.'));
}

export function ideo(a: App): Page {
  const tab = ideoTab(a);
  return { title: 'Ideológia és rendszer', sub: tab === 'map' ? 'A pártok helye két választható dimenzió mentén. A kiinduló értékek eredete jelölt; a mostani állapot a szimuláció eredménye.' : tab === 'sys' ? 'Tíz intézményi mutató és a belőlük számolt rezsimbesorolás. Az államforma, a kormányforma és a rezsimtípus külön változó.' : 'Az országok megoszlása rezsimtípus szerint és a váltások idővonala. Minden váltás a szimuláció eredménye.',
    tabs: tabs(TABS, tab, (v) => a.set('tab.ideo', v)), body: tab === 'map' ? mapTab(a) : tab === 'sys' ? sysTab(a) : worldTab(a) };
}
