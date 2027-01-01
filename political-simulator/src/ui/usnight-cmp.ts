/**
 * A választási éjszaka összevetései: egy tagállam különbsége minden ismert elnökválasztáson, két választás közötti elmozdulás tagállamonként, és a testületek összetétele ciklusonként.
 * A dokumentált eredmény folytonos vonal és teli jel, a szimulált szaggatott vonal és üres jel a „szimuláció” szóval. A még nem nyitott tagállam idei eredménye nem látszik.
 */
import type { App } from '../app/app.ts';
import * as V from '../usa/view.ts';
import { compare, presYears, stateHistory, type PhaseId, type Unit } from '../usa/reveal.ts';
import { type Child, h, type V as Node } from './vdom.ts';
import { table } from './charts.ts';
import { note, num, select } from './kit.ts';
import { ptg } from './s-usa-kit.ts';
import { getLang, L } from '../i18n/ui.ts';
import { ofYear, theW } from '../i18n/hungarian.ts';

/** Szám a felület nyelvén. */
export const n1 = (v: number, d = 1): string => (getLang() === 'en' ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : num(v, d));
export const pts = (v: number, d = 1): string => `${n1(Math.abs(v) * 100, d)} ${L('pont', 'pts')}`;
export const nameOf = (u: { hu: string; en: string }): string => (getLang() === 'en' && u.en ? u.en : u.hu);
export const bword = (b: 'doc' | 'sim'): string => (b === 'doc' ? L('dokumentált', 'documented') : L('szimuláció', 'simulation'));
export const tagB = (b: 'doc' | 'sim' | 'est'): Node => h('span', { class: `un-b ${b}` }, b === 'est' ? L('modellbecslés', 'model estimate') : bword(b));
/** Előjeles különbség a vezető párt rövid nevével. */
export const lead = (a: App, v: number | null, d = 1): Child => { if (v === null) return L('nincs adat', 'no data'); const top = V.partySystem(a.w!).top; return [ptg(a, top[v >= 0 ? 0 : 1], true), ` +${pts(v, d)}`]; };

/** Egy tagállam különbsége az évek során. `hide`: ennek az évnek az eredménye még nem nyílt meg. */
function historyChart(a: App, st: number, hide: number, name: string): Node {
  const H = stateHistory(a.w!, st).filter((x) => x.y !== hide && x.m !== null) as { y: number; b: 'doc' | 'sim'; m: number }[], top = V.partySystem(a.w!).top, W = 360, T = 168, l = 34, r = 14, t = 8, b = 22;
  const y0 = H[0]?.y ?? 1976, y1 = Math.max(H.at(-1)?.y ?? 2024, y0 + 4), hi = Math.max(0.06, ...H.map((x) => x.m)) + 0.03, lo = Math.min(-0.06, ...H.map((x) => x.m)) - 0.03, X = (y: number): number => l + ((y - y0) / (y1 - y0)) * (W - l - r), Y = (m: number): number => t + ((hi - m) / (hi - lo)) * (T - t - b);
  const D = H.filter((x) => x.b === 'doc'), S = H.filter((x) => x.b === 'sim'), line = (P: typeof H): string => P.map((p, i) => `${i ? 'L' : 'M'}${X(p.y).toFixed(1)} ${Y(p.m).toFixed(1)}`).join(''), step = y1 - y0 > 60 ? 16 : 8, ys: number[] = []; for (let y = y0; y <= y1; y += step) ys.push(y);
  const join = S.length && D.length ? [D[D.length - 1], ...S] : S, g = hi - lo > 0.5 ? 0.2 : hi - lo > 0.24 ? 0.1 : 0.05, G: number[] = []; for (let v = Math.ceil(lo / g); v * g < hi; v++) G.push(v * g);
  return h('svg', { viewBox: `0 0 ${W} ${T}`, class: 'un-hist', role: 'img', 'aria-label': `${name}: ${H.map((x) => `${x.y} ${top[x.m >= 0 ? 0 : 1].s} +${pts(x.m)} (${bword(x.b)})`).join('; ')}` },
    G.map((v) => h('g', { key: 'g' + Math.round(v * 100) }, h('line', { x1: l, x2: W - r, y1: Y(v), y2: Y(v), class: v ? 'gr' : 'ze' }), h('text', { x: l - 5, y: Y(v) + 3.5, 'text-anchor': 'end' }, v ? `+${n1(Math.abs(v) * 100, 0)}` : '0'))),
    ys.map((y) => h('text', { key: 'y' + y, x: X(y), y: T - 6, 'text-anchor': y === y1 ? 'end' : 'middle' }, String(y))),
    h('path', { d: line(D), class: 'ln' }), join.length > 1 ? h('path', { d: line(join), class: 'ln sim' }) : null, S.length ? h('text', { x: Math.min(W - r, X(S[0].y)), y: Math.max(t + 8, Y(S[0].m) - 9), 'text-anchor': 'end', class: 'sw' }, L('szimuláció', 'simulation')) : null,
    H.map((p) => h('circle', { key: 'c' + p.y, cx: X(p.y), cy: Y(p.m), r: 3.4, class: p.b })));
}
export interface CmpUi { st: number; year: number; setSt: (s: number) => void; setYear: (y: number) => void }
/** Az elnökválasztás összevetése: csak a megnyitott tagállamok idei eredménye szerepel. */
export function presCompare(a: App, y: number, open: readonly Unit[], ui: CmpUi): Child {
  const w = a.w!, Y = presYears(w).filter((x) => x.y !== y).reverse(), on = new Set(open.map((u) => u.st)), R = compare(w, y, ui.year), names = [...R].sort((p, q) => nameOf(p).localeCompare(nameOf(q), getLang())), st = R.some((r) => r.st === ui.st) ? ui.st : names[0]?.st ?? 0, nm = R.find((r) => r.st === st), top = V.partySystem(w).top;
  const L1 = R.filter((r) => on.has(r.st) && r.swing !== null).sort((p, q) => Math.abs(q.swing!) - Math.abs(p.swing!)), by = Y.find((x) => x.y === ui.year)?.b ?? 'doc';
  return [
    h('h4', null, L('Egy tagállam az elnökválasztásokon', 'One state across presidential elections')), select(String(st), names.map((r): [string, string] => [String(r.st), nameOf(r)]), (v) => ui.setSt(Number(v)), L('Tagállam', 'State')),
    historyChart(a, st, on.has(st) ? 0 : y, nm ? nameOf(nm) : ''), h('p', { class: 'un-key' }, h('span', null, `↑ ${top[0].n}, ↓ ${top[1].n}`)), h('p', { class: 'un-key' }, h('i', { class: 'k doc' }), bword('doc'), h('i', { class: 'k sim' }), bword('sim'), on.has(st) ? null : h('span', null, L(` · ${y}: még nem nyitottuk meg`, ` · ${y}: not opened yet`))),
    note(L('A két nagy párt jelöltjének különbsége az együttes szavazatukhoz mérve.', 'Margin between the two major-party candidates as a share of their combined vote.')),
    h('h4', null, L('Elmozdulás két választás között', 'Swing between two elections')), select(String(ui.year), Y.map((x): [string, string] => [String(x.y), `${x.y} – ${bword(x.b)}`]), (v) => ui.setYear(Number(v)), L('Az összevetés éve', 'Year to compare')),
    L1.length ? table({ head: [L('Tagállam', 'State'), `${y}`, `${ui.year}`, L('Elmozdulás', 'Swing')], rows: L1.map((r) => [nameOf(r), h('span', null, lead(a, r.a)), h('span', null, lead(a, r.b)), h('span', null, '→ ', ptg(a, top[r.swing! >= 0 ? 0 : 1], true), ` ${pts(r.swing!)}`)]) }) : h('p', { class: 'note' }, L('Még egy tagállam sincs nyitva. Az elmozdulás a megnyitott tagállamoknál jelenik meg.', 'No state is open yet. Swing appears for opened states.')),
    L1.length ? h('p', { class: 'un-key' }, `${y}: `, tagB('sim'), ` · ${ui.year}: `, tagB(by)) : null,
  ];
}
const HU: Record<Exclude<PhaseId, 'P'>, [string, string]> = { S: ['A Szenátus összetétele a választások után', 'Senate after each election'], G: ['Kormányzók a választások után', 'Governors after each election'], H: ['A Képviselőház összetétele a választások után', 'House after each election'], L: ['Tagállami kamarák a választások után', 'State chambers after each election'] };
/** Egy testület összetétele a korábbi választások után; az éppen nyíló ciklus sora csak a szakasz végén jelenik meg. */
export function bodyCompare(a: App, id: Exclude<PhaseId, 'P'>, y: number, done: boolean): Child {
  const C = V.cycles(a.w!), k = { S: 's', G: 'gov', H: 'h', L: 'ch' }[id] as 's' | 'gov' | 'h' | 'ch', R = [...C.sim, ...C.doc].filter((c) => c[k]?.length && (c.y !== y || done));
  return [h('h4', null, L(...HU[id])), R.length ? table({ head: [L('Év', 'Year'), L('Összetétel', 'Composition'), L('Eredet', 'Basis')], rows: R.map((c) => [String(c.y), h('span', { class: 'un-seq' }, c[k]!.map((x) => h('span', { key: x.p.id }, ptg(a, x.p, true), ' ', h('b', null, String(x.n))))), tagB(c.b === 'sim' ? 'sim' : c.b === 'doc' ? 'doc' : 'est')]) }) : h('p', { class: 'note' }, L('nincs adat', 'no data')),
    docNote(id, C.doc.filter((c) => c[k]?.length).map((c) => c.y))];
}
/** Mely dokumentált választások összetétele van az adatcsomagban; a Képviselőházé 1976-tól évenként a táblázatban áll, ott nem kell megjegyzés. */
export function docNote(id: Exclude<PhaseId, 'P'>, years: readonly number[]): Child {
  if (id === 'H') return null; const l = [...years].sort((p, q) => p - q);
  return note(!l.length ? L('Az adatcsomagban egyetlen dokumentált választás utánról sincs adat erről a testületről; itt csak a szimulált választások összetétele látható.', 'The data pack has no documented composition of this body after any election; only simulated elections are shown here.')
    : L(`Erről a testületről az adatcsomagban csak ${theW(l.map(ofYear).join(', '))} választás utáni összetétel szerepel; a többi évről nincs dokumentált adat.`, `The data pack has the documented composition of this body only after the ${l.join(', ')} election; there is no documented data for other years.`));
}
