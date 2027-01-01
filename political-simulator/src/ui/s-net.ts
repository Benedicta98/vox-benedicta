/**
 * Kapcsolati háló: a színpadon a gráf (az élek SVG-ben, a csomópontok gombként), a panelen a szűrők, a kijelölt csomópont kapcsolatai
 * és a teljes háló táblázatként. A folytonos vonal a kezdőnapon dokumentált tény, a szaggatott a szimulációban keletkezett kapcsolat;
 * a kék együttműködést, a piros (keresztvonással) szembenállást jelöl, a szürke szerkezeti kapcsolat.
 */
import type { App } from '../app/app.ts';
import type { World } from '../world/types.ts';
import type { Page } from './shell.ts';
import { type Child, h, type V } from './vdom.ts';
import { isNarrow, textScale } from './layout.ts';
import { btn, empty, iconBtn, note, sec, seg, select, stat, tabs, toggle } from './kit.ts';
import { esc, hideTip, showTip } from './charts.ts';
import { origin } from './s-intl.ts';
import { fmtDate } from '../core/calendar.ts';
import { usPlay } from '../usa/util.ts';
import { atlasStyle, portraitOf } from '../people/portraits.ts';
import { type EdgeKind, type Graph, graphOf, KINDS, labelsFor, layout, type Level, LEVEL_KINDS, type NEdge, type NNode, place, type Placed, type Pos, relWord, SCOPES, signOf, tiesOf } from '../net/graph.ts';

const LV: [Level, string][] = [['ppl', 'Politikusok'], ['party', 'Pártok'], ['world', 'Országok']];
const narrowNow = isNarrow;
/** Amerikai játszmában csak az országok hálója érhető el: a politikusok és a pártok hálója a motor nemzeti rétegéből (`w.nation`) készül, amely ott alszik. */
const levels = (a: App): [Level, string][] => (a.w && usPlay(a.w) ? LV.filter((x) => x[0] === 'world') : LV);
const level = (a: App): Level => { const L = levels(a), v = a.v<Level>('tab.net', L[0][0]); return L.some((x) => x[0] === v) ? v : L[0][0]; };
const scopesOf = (a: App, lv: Level): [string, string][] => SCOPES[lv].filter(([k]) => !(lv === 'ppl' && k === 'me' && !a.w?.player));
const scopeOf = (a: App, lv: Level): string => { const l = scopesOf(a, lv), v = a.v<string>(`net.sc.${lv}`, l[0][0]); return l.some((x) => x[0] === v) ? v : l[0][0]; };
const kindsOf = (a: App, lv: Level): EdgeKind[] => a.v<EdgeKind[]>(`net.k.${lv}`, LEVEL_KINDS[lv].filter((k) => KINDS[k].def));
const selOf = (a: App, lv: Level): string => a.v<string>(`net.sel.${lv}`, '');
interface Zoom { k: number; x: number; y: number }
const zoomOf = (a: App, lv: Level): Zoom => a.v<Zoom>(`net.z.${lv}`, { k: 1, x: 0, y: 0 });

/** Megnyitja a hálót a megadott politikusra, pártra vagy országra: azt a nézetet választja, amelyikben szerepel. */
export function openNet(a: App, lv: Level, ref: string): void {
  const w = a.w; if (!w) return; const id = lv === 'ppl' ? ref : lv === 'party' ? `p:${ref}` : `c:${ref}`, scs = scopesOf(a, lv).map((x) => x[0]).filter((x) => x !== 'me');
  const sc = scs.find((s) => graphOf(w, lv, { scope: s, kinds: kindsOf(a, lv) }).nodes.some((n) => n.id === id)) ?? scs.find((s) => graphOf(w, lv, { scope: s, kinds: kindsOf(a, lv), lone: true }).nodes.some((n) => n.id === id));
  if (sc) a.ui[`net.sc.${lv}`] = sc; a.ui[`net.sel.${lv}`] = id; a.ui['net.view'] = 'sum'; a.ui['net.hov'] = ''; a.ui['tab.net'] = lv; a.go('net');
}
export const netLink = (a: App, lv: Level, ref: string, text = 'Kapcsolatai a hálóban'): V => h('button', { type: 'button', class: 'lnk', onclick: () => openNet(a, lv, ref) }, text);

// ---------------------------------------------------------------- a háló és az elrendezés gyorsítótára
interface Memo { w: World; key: string; g: Graph; full: Graph; sig: string; pos: Pos; pk: string; P: Record<string, Placed> }
let memo: Memo | null = null, fresh = false; const lastPos = new Map<string, Pos>();
/** A háló az aktuális állapotból. Egy rajzoláson belül (panel és színpad) egyszer számol; az elrendezés csak akkor készül újra, ha a szerkezet változott. */
function current(a: App): Memo {
  const w = a.w!, lv = level(a), sc = scopeOf(a, lv), ks = kindsOf(a, lv), lone = a.v('net.lone', false), key = `${lv}|${sc}|${ks.join(',')}|${lone}`;
  if (memo && fresh && memo.w === w && memo.key === key) return memo;
  const full = graphOf(w, lv, { scope: sc, kinds: LEVEL_KINDS[lv], lone: true }), g = graphOf(w, lv, { scope: sc, kinds: ks, lone });
  const sig = `${lv}|${sc}|${g.nodes.map((n) => n.id).join(',')}|${g.edges.map((e) => `${e.a}>${e.b}:${e.kind}`).join(',')}`, same = !!memo && memo.w === w && memo.sig === sig;
  const pos = same ? memo!.pos : layout(g, lastPos.get(`${lv}|${sc}`)); lastPos.set(`${lv}|${sc}`, pos);
  memo = { w, key, g, full, sig, pos, pk: same ? memo!.pk : '', P: same ? memo!.P : {} };
  fresh = true; queueMicrotask(() => { fresh = false; }); return memo;
}
/** Belső margók: fent a címdoboz és a nagyítógombok, lent a jelmagyarázat és a hírcsík. */
const PAD_W: [number, number, number, number] = [56, 84, 64, 122], PAD_N: [number, number, number, number] = [26, 66, 26, 42];
function placed(m: Memo, W: number, H: number, k: number, narrow: boolean): Record<string, Placed> {
  const pk = `${W}|${H}|${k.toFixed(3)}|${narrow}`; if (m.pk !== pk) { m.P = place(m.g, m.pos, W, H, { k, narrow, pad: narrow ? PAD_N : PAD_W }); m.pk = pk; } return m.P;
}

// ---------------------------------------------------------------- az országok színe: viszony az országunkhoz (két szín, semleges szürke középpel)
const hex3 = (x: string): number[] => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
const DIV_D = ['#c8442f', '#e08a72', '#3d434d', '#6ea3dc', '#2f7fd6'].map(hex3), DIV_L = ['#b5301c', '#e3907c', '#eef0f3', '#86b3e8', '#1c5fb8'].map(hex3);
/** v: −100…100; a ±75 feletti viszony már a skála végén áll. */
export function relColor(v: number, light: boolean): string {
  const R = light ? DIV_L : DIV_D, x = (Math.max(-1, Math.min(1, v / 75)) + 1) * 2, i = Math.min(3, Math.floor(x)), t = x - i; return `rgb(${[0, 1, 2].map((c) => Math.round(R[i][c] + (R[i + 1][c] - R[i][c]) * t)).join(',')})`;
}

// ---------------------------------------------------------------- szövegek
const provText = (doc?: boolean): string => (doc ? 'dokumentált a kezdőnapon' : 'szimuláció');
function nodeOrigin(n: NNode): Child {
  if (n.kind === 'person') return n.you ? h('span', { class: 'orig fict', title: 'A saját karaktered.' }, 'a te karaktered') : n.real ? h('span', { class: 'orig real', title: 'Valós személy: a nevét, a születési adatát és a tisztségeit forrás igazolja.' }, 'valós személy') : h('span', { class: 'orig fict', title: 'A játék által létrehozott szereplő.' }, 'kitalált szereplő');
  if (n.kind === 'party') return n.real ? h('span', { class: 'orig real', title: 'A párt a kezdőnapon is ebben a formában létezett.' }, 'a kezdőnapon is létezett') : h('span', { class: 'orig fict', title: 'A párt a játék során alakult vagy alakult át (szakadás, egyesülés).' }, 'a játékban jött létre');
  return null;
}
const nodeLine = (n: NNode): string => (n.kind === 'country' ? (n.you ? 'a mi országunk' : `viszony az országunkhoz: ${relWord(n.rel ?? 0)} (${Math.round(n.rel ?? 0)})`) : n.sub);
function nodeTip(n: NNode, deg: number): string {
  const o = n.kind === 'person' ? (n.you ? 'a te karaktered' : n.real ? 'valós személy' : 'kitalált szereplő') : n.kind === 'party' ? (n.gone ? 'megszűnt párt' : n.real ? 'a kezdőnapon is létezett' : 'a játékban jött létre') : n.kind === 'org' ? 'nemzetközi szervezet' : '';
  return `<b>${esc(n.label)}</b><br>${esc(nodeLine(n))}${n.stat ? `<br>${esc(n.stat)}` : ''}<br><small>${o ? `${esc(o)} · ` : ''}${deg} kapcsolat a hálóban</small>`;
}
const arrow = (e: NEdge): string => (KINDS[e.kind].dir ? ' → ' : ' – ');
const edgeTip = (e: NEdge, A: NNode, B: NNode): string => `<b>${esc(A.label)}${arrow(e)}${esc(B.label)}</b><br>${esc(KINDS[e.kind].hu)}: ${esc(e.why)}<br><small>${provText(e.doc)}</small>`;
function openProfile(a: App, n: NNode): void {
  if (n.kind === 'person') a.go('people', { actor: n.ref, pq: '' }); else if (n.kind === 'party') a.go('party', { partySel: n.ref }); else if (n.kind === 'country') a.go('world', { sel: n.ref }); else a.go('dipl');
}
const profileWord = (n: NNode): string => (n.kind === 'person' ? 'Adatlap' : n.kind === 'party' ? 'A párt lapja' : n.kind === 'country' ? 'Országlap' : 'Diplomácia');

// ---------------------------------------------------------------- vonalminták (él, jelmagyarázat, szűrő)
const widthOf = (e: NEdge): number => { const k = KINDS[e.kind]; return k.fam === 'sign' ? 1.3 + 2.4 * Math.abs(e.v) : e.kind === 'lead' ? 2.6 : e.kind === 'coal' ? 3.2 : e.kind === 'gov' ? 1.7 : e.kind === 'trade' ? 1 + 2 * e.v : e.kind === 'line' ? 1.8 : 1.25; };
const tone = (s: number): string => (s > 0 ? 'pos' : s < 0 ? 'neg' : 'neu');
/** Kis vonalminta: szín (előjel), szaggatás (eredet), keresztvonás (szembenállás), nyíl (irány). */
function sample(s: number, sim: boolean, dir = false, w = 2): V {
  return h('svg', { class: 'ns', viewBox: '0 0 30 10', width: 30, height: 10, 'aria-hidden': 'true' }, h('path', { class: `e ${tone(s)}${sim ? ' sim' : ''}`, d: `M1 5H${dir ? 23 : 29}`, 'stroke-width': w }), s < 0 ? h('path', { class: 'tk neg', d: 'M15 1.500v7' }) : null, dir ? h('path', { class: `ah ${tone(s)}`, d: 'M29 5l-7-3.500v7z' }) : null);
}
function kindSample(k: EdgeKind): Child {
  const K = KINDS[k]; if (K.fam !== 'sign') return sample(0, k === 'line', !!K.dir, k === 'lead' || k === 'coal' ? 3 : 1.6);
  return K.sign ? sample(K.sign, false, !!K.dir) : [sample(1, true), sample(-1, true)];
}

// ---------------------------------------------------------------- a színpad
let drag: { id: number; x: number; y: number; zx: number; zy: number; moved: boolean } | null = null, pinch: { d: number; k: number } | null = null, swallow = false; const touches = new Map<number, [number, number]>();
function setZoom(a: App, lv: Level, k: number, cx: number, cy: number, W: number, H: number, narrow: boolean): void {
  const z = zoomOf(a, lv), pad = narrow ? PAD_N : PAD_W, c0 = (pad[0] + W - pad[2]) / 2, c1 = (pad[1] + H - pad[3]) / 2, nk = Math.max(1, Math.min(6, k));
  if (nk === 1) { a.set(`net.z.${lv}`, { k: 1, x: 0, y: 0 }); return; }
  const f = nk / z.k, x = cx - c0 - (cx - c0 - z.x) * f, y = cy - c1 - (cy - c1 - z.y) * f; a.set(`net.z.${lv}`, clampPan({ k: nk, x, y }, W, H));
}
const clampPan = (z: Zoom, W: number, H: number): Zoom => { const mx = ((z.k - 1) * W) / 2 + 30, my = ((z.k - 1) * H) / 2 + 30; return { k: z.k, x: Math.max(-mx, Math.min(mx, z.x)), y: Math.max(-my, Math.min(my, z.y)) }; };

// a színpad dobozai (címdoboz, nagyítógombok, jelmagyarázat) a tényleges méretükkel: a feliratok kikerülik őket
let avoid: [number, number, number, number][] = [], avoidKey = '';
function measureBoxes(a: App): void {
  requestAnimationFrame(() => {
    const el = document.querySelector('.net'); if (!el) return; const R = el.getBoundingClientRect();
    const b = [...el.querySelectorAll('.hl .box, .hr, .nlg')].map((x): [number, number, number, number] => { const r = x.getBoundingClientRect(); return [Math.round(r.left - R.left) - 3, Math.round(r.top - R.top) - 3, Math.round(r.right - R.left) + 3, Math.round(r.bottom - R.top) + 3]; });
    const k = b.join(';'); if (k !== avoidKey) { avoidKey = k; avoid = b; a.redraw(); }
  });
}
export function netHud(a: App): Child {
  const w = a.w; if (!w) return null; const st = document.getElementById('stage'), W = Math.max(200, st?.clientWidth ?? 800), H = Math.max(160, st?.clientHeight ?? 600), narrow = narrowNow(), light = a.theme === 'light';
  const lv = level(a), m = current(a), g = m.g, z = zoomOf(a, lv), P0 = placed(m, W, H, z.k, narrow), by = new Map(g.nodes.map((n) => [n.id, n]));
  const P: Record<string, Placed> = {}; for (const id in P0) P[id] = { x: P0[id].x + z.x, y: P0[id].y + z.y, r: P0[id].r };
  const selId = by.has(selOf(a, lv)) ? selOf(a, lv) : '', hov = a.v<string>('net.hov', ''), focus = by.has(hov) ? hov : selId;
  const near = new Set<string>(), deg = new Map<string, number>(); for (const e of g.edges) { deg.set(e.a, (deg.get(e.a) ?? 0) + 1); deg.set(e.b, (deg.get(e.b) ?? 0) + 1); if (focus && (e.a === focus || e.b === focus)) { near.add(e.a); near.add(e.b); } }
  if (focus) near.add(focus);
  // párhuzamos élek: ugyanazon két csomópont között ívben futnak egymás mellett
  const pair = new Map<string, number[]>(); g.edges.forEach((e, i) => { const k = e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`; (pair.get(k) ?? pair.set(k, []).get(k)!).push(i); });
  const edges = g.edges.map((e, i): V | null => {
    const A = P[e.a], B = P[e.b]; if (!A || !B) return null; const nA = by.get(e.a)!, nB = by.get(e.b)!;
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1; if (Math.max(A.x, B.x) < -60 || Math.min(A.x, B.x) > W + 60 || Math.max(A.y, B.y) < -60 || Math.min(A.y, B.y) > H + 60) return null;
    const grp = pair.get(e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`)!, flip = e.a < e.b ? 1 : -1, off = (grp.indexOf(i) - (grp.length - 1) / 2) * 15 * flip, nx = -dy / d, ny = dx / d;
    const cx = (A.x + B.x) / 2 + nx * off, cy = (A.y + B.y) / 2 + ny * off, s = signOf(e), K = KINDS[e.kind], wd = widthOf(e);
    // a végpontok a csomópont pereméig érnek
    const ua = Math.hypot(cx - A.x, cy - A.y) || 1, ub = Math.hypot(cx - B.x, cy - B.y) || 1, ga = A.r + 2.5, gb = B.r + (K.dir ? 8 : 2.5); if (d < ga + gb + 4) return null;
    const x0 = A.x + ((cx - A.x) / ua) * ga, y0 = A.y + ((cy - A.y) / ua) * ga, x1 = B.x + ((cx - B.x) / ub) * gb, y1 = B.y + ((cy - B.y) / ub) * gb;
    const path = off ? `M${x0.toFixed(1)} ${y0.toFixed(1)}Q${(cx + nx * off * 0.6).toFixed(1)} ${(cy + ny * off * 0.6).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}` : `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
    const mx = off ? (x0 + x1) / 4 + (cx + nx * off * 0.6) / 2 : (x0 + x1) / 2, my = off ? (y0 + y1) / 4 + (cy + ny * off * 0.6) / 2 : (y0 + y1) / 2, tx = (x1 - x0) / (Math.hypot(x1 - x0, y1 - y0) || 1), ty = (y1 - y0) / (Math.hypot(x1 - x0, y1 - y0) || 1);
    const ex = (B.x - (off ? cx + nx * off * 0.6 : A.x)), ey = (B.y - (off ? cy + ny * off * 0.6 : A.y)), el = Math.hypot(ex, ey) || 1, ax = ex / el, ay = ey / el, hx = x1 + ax * 6.5, hy = y1 + ay * 6.5;
    const dim = !!focus && e.a !== focus && e.b !== focus, cl = tone(s);
    return h('g', { key: `${e.a}>${e.b}:${e.kind}`, class: `eg${dim ? ' dim' : focus ? ' hi' : ''}` },
      h('path', { class: `e ${cl}${e.doc ? '' : ' sim'}`, d: path, 'stroke-width': wd.toFixed(1) }),
      s < 0 ? h('path', { class: 'tk neg', d: `M${(mx - ty * 5).toFixed(1)} ${(my + tx * 5).toFixed(1)}L${(mx + ty * 5).toFixed(1)} ${(my - tx * 5).toFixed(1)}` }) : null,
      K.dir ? h('path', { class: `ah ${cl}`, d: `M${hx.toFixed(1)} ${hy.toFixed(1)}L${(x1 - ay * 4).toFixed(1)} ${(y1 + ax * 4).toFixed(1)}L${(x1 + ay * 4).toFixed(1)} ${(y1 - ax * 4).toFixed(1)}Z` }) : null,
      h('path', { class: 'hit', d: path, onpointermove: (ev: PointerEvent) => showTip(ev.clientX, ev.clientY, edgeTip(e, nA, nB)), onpointerleave: hideTip, onclick: (ev: Event) => { ev.stopPropagation(); if (!swallow) a.set(`net.sel.${lv}`, selId === e.a ? e.b : e.a); } }));
  });
  const force = focus ? [focus, ...(near.size <= 16 ? [...near].filter((x) => x !== focus) : [])] : selId ? [selId] : [], labs = labelsFor(g, P, W, H, { force, maxW: (narrow ? 110 : 150) * textScale(), cw: (narrow ? 5.9 : 6.3) * textScale(), avoid }); measureBoxes(a);
  const nodes = g.nodes.map((n): V | null => {
    const p = P[n.id]; if (!p || p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) return null;
    const pic = n.kind === 'person' ? portraitOf(n.q) : undefined, col = n.kind === 'country' ? (n.you ? 'var(--ink)' : relColor(n.rel ?? 0, light)) : n.color ?? 'var(--neu)', dim = !!focus && !near.has(n.id);
    const inner = n.kind === 'person' ? (pic ? h('span', { class: 'pic', style: atlasStyle(pic) }) : p.r >= 10 ? n.label.replace(/(^|\s)(dr|ifj|id|özv|prof)\.?(?=\s)/gi, ' ').trim().split(/[\s-]+/).slice(0, 2).map((x) => x[0]).join('') : null) : null;
    return h('button', { key: n.id, type: 'button', class: `nn ${n.kind}${n.kind === 'person' ? (n.real ? ' real' : ' fict') : ''}${n.you ? ' you' : ''}${n.gone ? ' gone' : ''}${n.id === selId ? ' sel' : ''}${dim ? ' dim' : ''}`, style: `left:${(p.x - p.r).toFixed(1)}px;top:${(p.y - p.r).toFixed(1)}px;width:${2 * p.r}px;height:${2 * p.r}px;--c:${col}`,
      'aria-label': `${n.label}, ${nodeLine(n)}`, 'aria-pressed': n.id === selId ? 'true' : 'false',
      onclick: (ev: Event) => { ev.stopPropagation(); if (swallow) return; hideTip(); a.ui['net.view'] = 'sum'; a.set(`net.sel.${lv}`, n.id === selId ? '' : n.id); },
      onpointerenter: (ev: PointerEvent) => { if (ev.pointerType !== 'touch' && !drag && a.v('net.hov', '') !== n.id) a.set('net.hov', n.id); }, onpointermove: (ev: PointerEvent) => { if (ev.pointerType !== 'touch' && !drag) showTip(ev.clientX, ev.clientY, nodeTip(n, deg.get(n.id) ?? 0)); },
      onpointerleave: () => { hideTip(); if (a.v('net.hov', '') === n.id) a.set('net.hov', ''); }, onfocus: () => { if (a.v('net.hov', '') !== n.id) a.set('net.hov', n.id); }, onblur: () => { if (a.v('net.hov', '') === n.id) a.set('net.hov', ''); } }, inner);
  });
  const labels = labs.map((l) => { const n = by.get(l.id)!; return h('span', { key: `l:${l.id}`, class: `nl ${l.side}${l.over ? ' o' : ''}${n.kind === 'person' && n.size < 0.5 ? ' s' : ''}${focus && !near.has(l.id) ? ' dim' : ''}`, style: `left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px;width:${l.w}px` }, l.text); });
  // húzás, görgetés, csippentés
  const rect = (ev: Event): DOMRect => (ev.currentTarget as HTMLElement).getBoundingClientRect();
  const down = (ev: PointerEvent): void => {
    const r = rect(ev); touches.set(ev.pointerId, [ev.clientX - r.left, ev.clientY - r.top]); swallow = false;
    if (touches.size === 2) { const [p, q] = [...touches.values()]; pinch = { d: Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, k: zoomOf(a, lv).k }; drag = null; return; }
    const z0 = zoomOf(a, lv); drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, zx: z0.x, zy: z0.y, moved: false };
  };
  const move = (ev: PointerEvent): void => {
    const r = rect(ev); if (touches.has(ev.pointerId)) touches.set(ev.pointerId, [ev.clientX - r.left, ev.clientY - r.top]);
    if (pinch && touches.size === 2) { const [p, q] = [...touches.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; swallow = true; setZoom(a, lv, pinch.k * (d / pinch.d), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, W, H, narrow); pinch = { d, k: zoomOf(a, lv).k }; return; }
    if (!drag || drag.id !== ev.pointerId) return; const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 5) return; drag.moved = true; swallow = true; hideTip();
    const z0 = zoomOf(a, lv); if (z0.k > 1) a.set(`net.z.${lv}`, clampPan({ k: z0.k, x: drag.zx + dx, y: drag.zy + dy }, W, H));
  };
  const up = (ev: PointerEvent): void => { touches.delete(ev.pointerId); if (touches.size < 2) pinch = null; if (drag?.id === ev.pointerId) drag = null; setTimeout(() => { swallow = false; }, 0); };
  const zb = (f: number): void => setZoom(a, lv, zoomOf(a, lv).k * f, W / 2, H / 2, W, H, narrow);
  const open = a.v('net.leg', !narrow), nDoc = g.edges.filter((e) => e.doc).length, hasSign = g.edges.some((e) => signOf(e) !== 0), hasNeg = g.edges.some((e) => signOf(e) < 0), what = lv === 'ppl' ? 'szereplő és párt' : lv === 'party' ? 'párt' : 'ország és szervezet';
  const li = (mark: Child, text: string): V => h('span', { class: 'ni' }, mark, text);
  const legend = h('div', { class: 'box nlg', key: 'nlg', onpointerdown: (ev: Event) => ev.stopPropagation(), onclick: (ev: Event) => ev.stopPropagation() },
    li(sample(0, false), 'dokumentált a kezdőnapon'), li(sample(0, true), 'a szimulációban keletkezett'),
    hasSign ? li(sample(1, true), lv === 'world' ? 'együttműködés, jó viszony' : 'jó viszony, egyezés') : null, hasNeg ? li(sample(-1, true), 'szembenállás (keresztvonással)') : null,
    lv === 'ppl' ? [li(h('i', { class: 'nk real' }), 'valós személy'), li(h('i', { class: 'nk fict' }), 'kitalált szereplő'), li(h('i', { class: 'nk party' }), 'párt')] : null,
    lv === 'world' ? [li(h('i', { class: 'nk dv', style: `background:linear-gradient(90deg,${relColor(-75, light)},${relColor(0, light)},${relColor(75, light)})` }), 'az ország színe: viszony az országunkhoz (rossz – semleges – jó)'), li(h('i', { class: 'nk org' }), 'nemzetközi szervezet')] : null,
    lv === 'party' ? li(h('i', { class: 'nk party' }), 'a kör mérete: mandátumok száma') : null);
  return h('div', { class: `net${drag?.moved ? ' drag' : ''}${z.k > 1 ? ' zoomed' : ''}`, key: 'net', 'data-cover': '', onpointerdown: down, onpointermove: move, onpointerup: up, onpointercancel: up, onpointerleave: (ev: PointerEvent) => { if (ev.pointerType !== 'touch') up(ev); },
    onwheel: (ev: WheelEvent) => { ev.preventDefault(); const r = rect(ev); setZoom(a, lv, zoomOf(a, lv).k * Math.exp(-ev.deltaY * 0.0016), ev.clientX - r.left, ev.clientY - r.top, W, H, narrow); },
    onclick: () => { if (!swallow && selId) a.set(`net.sel.${lv}`, ''); } },
    h('svg', { class: 'ne', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Kapcsolati háló: ${g.nodes.length} csomópont, ${g.edges.length} kapcsolat. A teljes lista a panel táblázatában olvasható.` }, edges),
    nodes, labels,
    g.edges.length ? null : h('div', { class: 'nempty' }, h('b', null, 'Ezzel a szűréssel nincs megjeleníthető kapcsolat.'), h('small', null, 'Kapcsolj be több kapcsolatfajtát a panelen, vagy válassz másik nézetet.')),
    h('div', { class: 'hl', key: 'nhl', onpointerdown: (ev: Event) => ev.stopPropagation(), onclick: (ev: Event) => ev.stopPropagation() }, h('div', { class: 'box ntt' }, h('div', null, h('b', null, narrow ? LV.find((x) => x[0] === lv)![1] : `${LV.find((x) => x[0] === lv)![1]} hálója`, w.day > w.start ? h('span', { class: 'orig nsim', title: 'A háló a szimulált játszma mostani állapotát mutatja, nem a valóságot.' }, 'szimuláció') : h('span', { class: 'orig nsim', title: 'A játszma kezdőnapja: a dokumentált kiinduló helyzet.' }, 'kezdőnap')), h('small', null, narrow ? `${g.nodes.length} csomópont, ${g.edges.length} kapcsolat` : `${g.nodes.length} ${what}, ${g.edges.length} kapcsolat, ebből ${nDoc} dokumentált`)), narrow ? iconBtn(open ? 'down' : 'up', open ? 'Jelmagyarázat elrejtése' : 'Jelmagyarázat', () => a.set('net.leg', !open), open) : null)),
    open ? legend : null,
    h('div', { class: 'hr', key: 'nhr', onpointerdown: (ev: Event) => ev.stopPropagation(), onclick: (ev: Event) => ev.stopPropagation() }, iconBtn('plus', 'Nagyítás', () => zb(1.4), false, z.k >= 6), iconBtn('flat', 'Kicsinyítés', () => zb(1 / 1.4), false, z.k <= 1), iconBtn('expand', 'Teljes háló', () => a.set(`net.z.${lv}`, { k: 1, x: 0, y: 0 }), false, z.k === 1)),
    null);
}

// ---------------------------------------------------------------- a panel
const nodeMark = (a: App, n: NNode): V => h('i', { class: `nk ${n.kind}${n.kind === 'person' ? (n.real ? ' real' : ' fict') : ''}`, style: n.kind === 'country' ? `background:${n.you ? 'var(--ink)' : relColor(n.rel ?? 0, a.theme === 'light')}` : n.color ? `--c:${n.color}` : '' });
const edgeOrigin = (e: NEdge): V => origin(!!e.doc);
function tieRow(a: App, lv: Level, e: NEdge, other: NNode, me?: NNode): V {
  const s = signOf(e), K = KINDS[e.kind];
  return h('button', { key: `${e.a}>${e.b}:${e.kind}`, type: 'button', class: 'li', onclick: () => { a.ui['net.view'] = 'sum'; a.set(`net.sel.${lv}`, other.id); } }, sample(s, !e.doc, !!K.dir, e.kind === 'lead' || e.kind === 'coal' ? 3 : 2),
    h('span', { class: 'm' }, h('b', null, me ? `${me.label}${arrow(e)}${other.label}` : other.label, K.dir && !me ? (e.b === other.id ? ' (felé)' : ' (felől)') : ''), h('small', null, `${K.hu}: ${e.why}`)), h('span', { class: 'e' }, edgeOrigin(e)));
}
function detail(a: App, lv: Level, g: Graph, n: NNode): Child {
  const ties = tiesOf(g, n.id), hidden = tiesOf(current(a).full, n.id).length - ties.length;
  return [h('div', { class: 'nhead' }, nodeMark(a, n), h('div', null, h('b', null, n.label), h('small', null, nodeLine(n)), n.stat ? h('small', null, n.stat) : null), nodeOrigin(n)),
    h('div', { class: 'acts' }, btn(profileWord(n), () => openProfile(a, n), { kind: 'pri', small: true }), btn('Kijelölés törlése', () => a.set(`net.sel.${lv}`, ''), { small: true })),
    n.kind === 'person' && n.real ? note('Valós személy: a háló a pártját, a kormányzati szerepét és a forrásból ismert korábbi tisztségeit köti össze másokkal. Személyes viszonyt két valós személy között nem mutat.') : null,
    sec(`Kapcsolatok (${ties.length})`, ties.length ? h('div', { class: 'list' }, ties.map(({ e, other }) => tieRow(a, lv, e, other))) : empty('A bekapcsolt kapcsolatfajták között nincs kapcsolata.'), hidden > 0 ? note(`További ${hidden} kapcsolata a kikapcsolt kapcsolatfajták között van.`) : null)];
}
const fold = (x: string): string => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Névkereső: a háló csomópontjai között keres (ékezet nélkül is), a találat kattintásra kijelölődik. */
function finder(a: App, lv: Level, g: Graph): Child {
  const q = a.v<string>('net.q', ''), f = fold(q.trim()), hits = f.length >= 2 ? g.nodes.filter((n) => fold(n.label).includes(f) || fold(n.sub).includes(f)).sort((x, y) => (fold(y.label).startsWith(f) ? 1 : 0) - (fold(x.label).startsWith(f) ? 1 : 0) || y.size - x.size).slice(0, 8) : [];
  return [h('label', { class: 'field', style: 'margin:12px 0 0' }, h('input', { type: 'text', value: q, placeholder: lv === 'ppl' ? 'Keresés: név, tisztség vagy párt' : lv === 'party' ? 'Keresés: párt' : 'Keresés: ország vagy szervezet', 'aria-label': 'Keresés a háló csomópontjai között', oninput: (e: Event) => a.set('net.q', (e.target as HTMLInputElement).value) })),
    f.length >= 2 ? (hits.length ? h('div', { class: 'list' }, hits.map((n) => h('button', { key: n.id, type: 'button', class: 'li', onclick: () => { a.ui['net.q'] = ''; a.set(`net.sel.${lv}`, n.id); } }, nodeMark(a, n), h('span', { class: 'm' }, h('b', null, n.label), h('small', null, nodeLine(n)))))) : empty('Nincs ilyen csomópont a háló mostani nézetében.')) : null];
}
function overview(a: App, lv: Level, g: Graph): Child {
  const by = new Map(g.nodes.map((n) => [n.id, n])), deg = new Map<string, number>(); for (const e of g.edges) { deg.set(e.a, (deg.get(e.a) ?? 0) + 1); deg.set(e.b, (deg.get(e.b) ?? 0) + 1); }
  const top = [...g.nodes].filter((n) => (deg.get(n.id) ?? 0) > 0).sort((x, y) => (deg.get(y.id) ?? 0) - (deg.get(x.id) ?? 0) || y.size - x.size || (x.id < y.id ? -1 : 1)).slice(0, 6), nDoc = g.edges.filter((e) => e.doc).length;
  const signed = g.edges.filter((e) => signOf(e) !== 0).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)), pos = signed.filter((e) => signOf(e) > 0).slice(0, 4), neg = signed.filter((e) => signOf(e) < 0).slice(0, 4);
  const rowOf = (e: NEdge): V => tieRow(a, lv, e, by.get(e.b)!, by.get(e.a)!);
  return [finder(a, lv, g), h('div', { class: 'stats', style: 'margin-top:12px' }, stat('Csomópont', g.nodes.length), stat('Kapcsolat', g.edges.length), stat('Ebből dokumentált', nDoc, `${g.edges.length - nDoc} a szimulációban keletkezett`)),
    sec('A legtöbb kapcsolat', top.length ? h('div', { class: 'list' }, top.map((n) => h('button', { key: n.id, type: 'button', class: 'li', onclick: () => a.set(`net.sel.${lv}`, n.id) }, nodeMark(a, n), h('span', { class: 'm' }, h('b', null, n.label), h('small', null, nodeLine(n))), h('span', { class: 'e' }, h('b', null, deg.get(n.id) ?? 0), h('small', null, ' kapcsolat'))))) : empty('Nincs megjeleníthető kapcsolat.')),
    pos.length ? sec(lv === 'world' ? 'A legszorosabb együttműködések' : 'A legjobb viszonyok', h('div', { class: 'list' }, pos.map(rowOf))) : null,
    neg.length ? sec(lv === 'world' ? 'A legélesebb szembenállások' : 'A legrosszabb viszonyok', h('div', { class: 'list' }, neg.map(rowOf))) : null];
}
function tableView(a: App, lv: Level, g: Graph): Child {
  const by = new Map(g.nodes.map((n) => [n.id, n])), order = LEVEL_KINDS[lv], rows = [...g.edges].sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind) || Math.abs(y.v) - Math.abs(x.v));
  if (!rows.length) return empty('A bekapcsolt kapcsolatfajtákkal nincs sor.');
  return h('div', { class: 'tblw nettbl' }, h('table', null, h('thead', null, h('tr', null, ['Egyik fél', 'Másik fél', 'Kapcsolat', 'Részlet', 'Eredet'].map((x) => h('th', { key: x }, x)))),
    h('tbody', null, rows.map((e, i) => { const s = signOf(e); return h('tr', { key: i }, h('td', null, by.get(e.a)?.label ?? ''), h('td', null, `${KINDS[e.kind].dir ? '→ ' : ''}${by.get(e.b)?.label ?? ''}`), h('td', null, KINDS[e.kind].hu, s ? h('small', null, s > 0 ? ' (együttműködés)' : ' (szembenállás)') : null), h('td', null, e.why), h('td', null, edgeOrigin(e))); }))));
}

export function net(a: App): Page {
  const w = a.w!, lv = level(a), m = current(a), g = m.g, scs = scopesOf(a, lv), sc = scopeOf(a, lv), ks = kindsOf(a, lv), cnt: Partial<Record<EdgeKind, number>> = {}; for (const e of m.full.edges) cnt[e.kind] = (cnt[e.kind] ?? 0) + 1;
  const selId = selOf(a, lv), sel = g.nodes.find((n) => n.id === selId), view = a.v<string>('net.view', 'sum'), lone = a.v('net.lone', false), hiddenLone = m.full.nodes.length - g.nodes.length;
  const flip = (k: EdgeKind, on: boolean): void => a.set(`net.k.${lv}`, LEVEL_KINDS[lv].filter((x) => (x === k ? on : ks.includes(x))));
  const kinds = [h('div', { class: 'nkinds' }, LEVEL_KINDS[lv].map((k) => h('label', { key: k, class: `toggle${cnt[k] ? '' : ' none'}` }, h('input', { type: 'checkbox', checked: ks.includes(k), onchange: (e: Event) => flip(k, (e.target as HTMLInputElement).checked) }),
    h('span', null, h('span', { class: 'nkl' }, kindSample(k), h('b', null, KINDS[k].hu), h('em', null, cnt[k] ?? 0)), h('small', null, KINDS[k].about))))),
    toggle('Kapcsolat nélküli csomópontok', lone, (v) => a.set('net.lone', v), lone ? 'A hálóban azok is látszanak, akiket a bekapcsolt kapcsolatfajták senkihez sem kötnek.' : hiddenLone > 0 ? `A bekapcsolt kapcsolatfajtákkal ${hiddenLone} csomópontnak nincs kapcsolata; ezek most nem látszanak.` : 'Most minden csomópontnak van kapcsolata.'),
    note('A számok a teljes hálóra vonatkoznak. A kikapcsolt kapcsolatfajták az elrendezést is alakítják: a csomópontok a helyükön maradnak, amennyire lehet.')];
  const on = ks.filter((k) => LEVEL_KINDS[lv].includes(k)).length;
  const body: Child = [
    scs.length > 3 ? select(sc, scs, (v) => a.set(`net.sc.${lv}`, v), 'Nézet') : seg(scs, sc, (v) => a.set(`net.sc.${lv}`, v), 'Nézet'),
    h('div', { style: 'margin-top:10px' }, seg([['sum', sel ? 'Kijelölt' : 'Áttekintés'], ['flt', `Kapcsolatfajták (${on}/${LEVEL_KINDS[lv].length})`], ['tbl', `Táblázat (${g.edges.length})`]] as [string, string][], view, (v) => a.set('net.view', v), 'A panel tartalma')),
    view === 'tbl' ? tableView(a, lv, g) : view === 'flt' ? kinds : sel ? detail(a, lv, g, sel) : [selId ? [note(m.full.nodes.some((n) => n.id === selId) ? 'A kijelölt csomópontnak a bekapcsolt kapcsolatfajtákkal nincs kapcsolata, ezért most nem látszik.' : 'A kijelölt csomópont ebben a nézetben nincs a hálóban.'), h('div', { class: 'acts' }, m.full.nodes.some((n) => n.id === selId) && !lone ? btn('Mutasd a kapcsolat nélkülieket is', () => a.set('net.lone', true), { small: true }) : null, btn('Kijelölés törlése', () => a.set(`net.sel.${lv}`, ''), { small: true }))] : null, overview(a, lv, g)],
    note(lv === 'ppl' ? 'A párttagság, a kormánytagság és a dokumentált korábbi tisztségek szerkezeti kapcsolatok. A személyes viszony a játék eseményeiből számolt érték: csak akkor jelenik meg, ha legalább az egyik fél kitalált szereplő vagy a saját karaktered.'
      : lv === 'party' ? 'A pártközi viszony játékparaméter, amelyet a játszma eseményei alakítanak; a szavazási egyezés a játszma parlamenti szavazásaiból számolt adat. Egyik sem valós mérés.'
        : 'A szervezeti tagság, a hatályos megállapodások és az érvényben lévő szankciók közül a kezdőnapon is fennállók dokumentált tények; a viszonyszám és a játék során keletkezett kapcsolatok a szimuláció eredményei.'),
    note('A hálón görgővel vagy a gombokkal nagyíthatsz, nagyítva húzással mozgathatod. Kattintás egy csomópontra: a kapcsolatai; kattintás egy vonalra: a másik végpontja.'),
  ];
  return { title: 'Kapcsolati háló', sub: `Állapot: ${fmtDate(w.day).replace(/\.$/, '')}. A folytonos vonal a kezdőnapon dokumentált tény, a szaggatott a szimulációban keletkezett kapcsolat.`, tabs: tabs(levels(a), lv, (v) => a.set('tab.net', v)), body };
}
