/**
 * A választási központ eredménytáblája: mandátumábra, körzetmozaik vagy térkép, és az eredmény megnyitásának vezérlése.
 * Minden állás a src/politics/reveal.ts egy lépése: a megnyitott egységek végleges eredménye. A lejátszás csak a bemutatás üteme,
 * a szimulációt nem érinti.
 */
import type { App } from '../app/app.ts';
import { isNarrow } from './layout.ts';
import { still } from '../app/motion.ts';
import { fmtDate } from '../core/calendar.ts';
import { num, theW } from '../i18n/hungarian.ts';
import { getLang, L } from '../i18n/ui.ts';
import { townReveal } from '../local/night.ts';
import { blocColor, blocName } from '../local/sim.ts';
import { buildReveal, clearTop, firstPreference, firstRound, regionTally, type Order, type Reveal, revealAt, type RevState, type RevUnit } from '../politics/reveal.ts';
import { electGeo, mosaic, ringPath } from '../tv/elect-geo.ts';
import { closedText, noUnitsText, orderName, orderText } from '../tv/reveal-text.ts';
import { usPlay } from '../usa/util.ts';
import { electionDay } from '../world/chronicle.ts';
import { basisOf } from '../world/election-src.ts';
import type { ElectionRecord, Nation, World } from '../world/types.ts';
import { esc, hideTip, seatPlan, showTip } from './charts.ts';
import { btn, dot, iconBtn, seg, select } from './kit.ts';
import { firstOf, refocus } from './refocus.ts';
import { type Child, h, type V } from './vdom.ts';

export const KINDS = (k: ElectionRecord['kind']): string => ({ parliament: L('Parlamenti választás', 'General election'), local: L('Önkormányzati választás', 'Local elections'), ep: L('EP-választás', 'European Parliament election'), president: L('Államfőválasztás', 'Presidential election'), referendum: L('Népszavazás', 'Referendum') })[k];
export const sortedOf = (o: Record<string, number>): [string, number][] => Object.entries(o).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
export const points = (x: number): string => num(x * 100, 1);
export const share = (x: number, d = 1): string => `${num(x * 100, d)}%`;
export const narrowNow = isNarrow;

/** Az adat eredete ugyanazzal a jelöléssel mindenütt: dokumentált = folytonos keret, szimulált = szaggatott keret és felirat. */
export const originWord = (e: ElectionRecord): string => ({ sim: L('szimuláció', 'simulation'), est: L('becslés', 'estimate'), doc: L('dokumentált', 'documented') })[basisOf(e)];
export const origin = (e: ElectionRecord): V => h('span', { class: `prv ${basisOf(e)}` }, originWord(e));
/** A választás napja; ahol a kezdőállapoté nincs betöltve, ez áll helyette. */
export const voteDay = (w: World, e: ElectionRecord, short = false): string => { const d = electionDay(w, e); return d === null ? L('a napja nincs betöltve', 'date not loaded') : fmtDate(d, getLang(), short); };

/** A megnyitott választás: a jegyzőkönyv, a bemutató és a megnevezések. */
export interface Ctx { e: ElectionRecord; R: Reveal; S: RevState; n: Nation; name(p: string): string; color(p: string): string; /** egy választás napja vagy a hiánya (voteDay) */ day(e: ElectionRecord, short?: boolean): string; /** egy egység neve; számnév után a magyarban ez áll */ unit: string; /** számnév után az angolban */ units: string; /** az egységek mondatban: „a települések”, illetve „az összes település” */ the: string; all: string; /** a térképük neve */ map: string; /** mit jelent az egységenkénti arány */ word: string; /** az egységek települések */ town: boolean; /** az arányok az első fordulóéi */ two: boolean }
/** Az egységek neve: egyes szám; angol egyes és többes szám; magyar többes szám névelővel; a térkép neve magyarul és angolul. */
const WORD = {
  town: ['település', 'town', 'towns', 'a települések', 'Települések', 'Towns'], region: ['térség', 'region', 'regions', 'a térségek', 'Térségek', 'Regions'], con: ['körzet', 'constituency', 'constituencies', 'a körzetek', 'Választókerületek', 'Constituencies'],
} as const;
let memo: { key: string; R: Reveal } | null = null;
export function electionOf(a: App): ElectionRecord | null { const id = a.v('elId', ''); return id && a.w ? a.w.nation.elections.find((x) => x.id === id) ?? null : null; }
export function ctxOf(a: App, e: ElectionRecord): Ctx {
  const w = a.w!, n = w.nation, order = a.v<Order>('el.order', 'margin'), key = `${w.id}|${e.id}|${e.day}|${order}|${n.elections.length}|${n.cons.length}|${!!e.shares}|${w.local?.day ?? 0}`;
  if (memo?.key !== key) memo = { key, R: (e.kind === 'local' ? townReveal(w, e, order) : null) ?? buildReveal(n, e, order) };
  const R = memo.R, S = revealAt(R, Math.min(a.v('el.step', R.steps), R.steps)), town = e.kind === 'local' && !!R.units[0]?.id.startsWith('t'), W = WORD[town ? 'town' : R.family === 'regional' || e.kind === 'local' ? 'region' : 'con'];
  return {
    town, two: !town && firstRound(n, e), e, R, S, n, name: (p) => e.names?.[p]?.[0] ?? blocName(n, p), color: (p) => e.names?.[p]?.[1] ?? blocColor(n, p), day: (x, short) => voteDay(w, x, short),
    unit: L(W[0], W[1]), units: L(W[0], W[2]), the: L(W[3], W[2]), all: L(`az összes ${W[0]}`, `all ${W[2]}`), map: L(W[4], W[5]),
    word: town ? L('végeredmény', 'final result') : firstRound(n, e) ? L('első forduló', 'first round') : firstPreference(n, e) ? L('első helyek', 'first preferences') : L('végeredmény', 'final result'),
  };
}
/** a pártok rögzített sorrendje az ülésrendben: nem az eredményből következik, ezért a megnyitás közben nem árul el semmit */
const seatOrder = (n: Nation, o: Record<string, number>): [string, number][] => { const at = new Map(n.parties.map((p, i) => [p.id, i])); return sortedOf(o).sort((x, y) => (at.get(x[0]) ?? 999) - (at.get(y[0]) ?? 999) || (x[0] < y[0] ? -1 : 1)); };

// ---------- lejátszás ----------
let timer = 0;
export function stopPlay(a: App): void { clearTimeout(timer); timer = 0; if (a.ui['el.play']) { a.ui['el.play'] = false; a.redraw(); } }
const beat = (a: App, e: ElectionRecord): void => {
  const C = a.w && electionOf(a) === e ? ctxOf(a, e) : null; if (!C || !a.ui['el.play'] || !boardOpen(a)) { stopPlay(a); return; }
  const { R, S } = C; if (S.done) { stopPlay(a); return; }
  const left = R.units.length - S.opened, speed = a.v('el.speed', 1), total = Math.max(12, Math.min(45, R.units.length * 0.35)); let k = 1, wait: number;
  if (!left) wait = 1700; else if (left <= 10) wait = 800; else { const rate = R.units.length / total; if (rate * speed <= 7) wait = 1000 / rate; else { wait = 125 * speed; k = Math.max(1, Math.min(left - 10 || 1, Math.round(rate * speed * 0.125))); } }
  a.set('el.step', S.step + k); timer = window.setTimeout(() => beat(a, e), wait / speed);
};
export function startPlay(a: App, e: ElectionRecord): void {
  const C = ctxOf(a, e); clearTimeout(timer); if (!C.R.steps) return;
  if (still()) { a.ui['el.play'] = false; a.set('el.step', C.R.steps); return; } // kikapcsolt mozgásnál ugrás a végére
  if (C.S.done) a.ui['el.step'] = 0; a.set('el.play', true); timer = window.setTimeout(() => beat(a, e), 500);
}
/* az utolsó lépésnél a „Végeredmény” és az „Egy lépés előre” gomb letiltódik: a fókusz ilyenkor a lejátszásgombra kerül */
const goStep = (a: App, s: number): void => { stopPlay(a); a.set('el.step', s); refocus(() => firstOf('.eltr .btn.pri')); };

// ---------- láthatóság ----------
/** egy kiválasztott választás van-e nyitva a Választások vagy az Archívum képernyőjén */
export const boardOpen = (a: App): boolean => !!a.w && !usPlay(a.w) && !!electionOf(a) && (a.screen === 'elections' ? a.v<string>('tab.elections', 'cal') === 'res' : a.screen === 'archive' && a.v<string>('tab.archive', 'el') === 'el');
/** a tábla a színpadot foglalja el (széles képernyőn); keskenyen a panelbe kerül */
export const electStageOn = (a: App): boolean => boardOpen(a) && !narrowNow() && !a.stage.tv && !a.v('el.globe', false);

// ---------- rajzok ----------
const legendRow = (C: Ctx, rows: [string, number][], unit: string): V => h('div', { class: 'elleg' }, rows.map(([p, k]) => h('span', { key: p }, dot(C.color(p)), h('em', null, C.name(p)), h('b', null, num(k)))), !rows.length ? h('small', null, closedText()) : null, rows.length ? h('small', { key: '_u' }, unit) : null);

/** az állás szövegben: a megnyitott helyek pártonként és összesen */
const talk = (C: Ctx): string => `${sortedOf(C.S.seats).map(([p, k]) => `${C.name(p)} ${num(k)}`).join(', ') || closedText()}; ${num(C.S.seatsOpen)} / ${num(C.R.total)} ${seatWord(C)}`;
export const seatWord = (C: Ctx): string => (C.e.kind === 'local' ? C.units : C.e.kind === 'president' ? L('elektor', 'electors') : L('mandátum', 'seats'));
function seatsView(C: Ctx): Child {
  const { R, S, n } = C, rows = seatOrder(n, S.seats), list = Object.values(R.rest).reduce((a, b) => a + b, 0), open = S.seatsOpen, town = C.e.kind === 'local', P = seatPlan(R.total), r = Math.min(0.052, 0.62 / Math.sqrt(R.total)), col: string[] = [], who: string[] = [];
  for (const [p, k] of rows) for (let i = 0; i < k; i++) { col.push(C.color(p)); who.push(p); }
  const pending = S.list ? 0 : list, maj = C.e.kind === 'ep' || town ? 0 : R.maj, top = rows.length ? sortedOf(S.seats)[0] : null;
  const tip = (e: PointerEvent): void => { const t = (e.target as Element).getAttribute('data-i'); if (t === null) return hideTip(); const p = who[+t]; showTip(e.clientX, e.clientY, p ? `<div><i class="dot" style="background:${C.color(p)}"></i>${esc(C.name(p))}<b>${num(S.seats[p])}</b></div>` : esc(+t >= R.total - pending ? L('listás hely, még nem nyitottuk meg', 'list seat, not opened yet') : closedText())); };
  return [
    h('svg', { viewBox: '-1.08 -1.07 2.16 1.13', class: 'elhemi', role: 'img', 'aria-label': talk(C), onpointermove: tip, onpointerleave: hideTip },
      P.map((p, i) => h('circle', { key: i, 'data-i': i, cx: p.x.toFixed(3), cy: (-p.y).toFixed(3), r: r.toFixed(4), class: i < open ? 'o' : i >= R.total - pending ? 'l' : 'c', style: i < open ? `fill:${col[i]}` : undefined, 'stroke-width': (r * 0.28).toFixed(4) })),
      h('text', { x: 0, y: -0.13, 'text-anchor': 'middle', class: 'hn' }, num(open)), h('text', { x: 0, y: -0.02, 'text-anchor': 'middle', class: 'hs' }, `/ ${num(R.total)} ${seatWord(C)}`)),
    h('div', { class: 'elmaj', role: 'img', 'aria-label': `${talk(C)}${maj ? `; ${L('többség', 'majority')}: ${num(maj)}` : ''}` }, sortedOf(S.seats).map(([p, k]) => h('i', { key: p, style: `width:${(k / R.total) * 100}%;background:${C.color(p)}` })), maj ? h('em', { style: `left:${(maj / R.total) * 100}%` }, h('span', null, `${L('többség', 'majority')}: ${num(maj)}`)) : null),
    maj && S.majority ? h('p', { class: 'elwin' }, h('b', null, L('Megvan a többség', 'Majority reached')), `${C.name(S.majority)}: ${num(S.seats[S.majority])}`) : maj && S.done && top ? h('p', { class: 'elwin no' }, h('b', null, L('Nincs önálló többség', 'No single-party majority')), `${C.name(top[0])}: ${num(top[1])}`) : null,
    legendRow(C, sortedOf(S.seats), town ? R.units[0]?.id.startsWith('t') ? L('a megnyitott települések polgármesterei a jelölő szerint', 'mayors of opened towns by nominating party') : L('térségek a vezető párt szerint', 'regions by leading party') : C.e.kind === 'president' ? L('elektori szavazatok', 'electoral votes') : open < R.total ? L('megnyitott mandátumok', 'seats opened') : L('végleges mandátumok', 'final seats')),
  ];
}
/** Kör nélküli adatoknál (népszavazás, elnökválasztás lista nélkül) a szavazatarány sávjai. */
function shareBars(C: Ctx): Child {
  if (!C.S.national) return h('p', { class: 'note' }, closedText()); const V = sortedOf(C.R.list).filter((x) => x[1] > 0.004), mx = V[0]?.[1] ?? 1;
  return h('div', { class: 'bars elbars' }, V.map(([p, v]) => h('div', { key: p, class: 'b' }, h('span', { class: 'n' }, C.name(p)), h('span', { class: 'tr' }, h('i', { style: `width:${(v / mx) * 100}%;background:${C.color(p)}` })), h('b', null, share(v)))));
}

/** Az egység legutóbbi győztese a saját nevén; ha az a párt azóta beolvadt, az is ott áll, hogy melyikbe. */
export const lastWinner = (C: Ctx, u: RevUnit): string => `${C.name(u.prev!)}${u.heir ? L(` (azóta ${theW(C.name(u.heir))} része)`, ` (since merged into ${C.name(u.heir)})`) : ''}`;
export const pickUnit = (a: App, id: string): void => { a.ui['el.tab'] = 'list'; a.set('el.unit', a.v('el.unit', '') === id ? '' : id); };
const unitTip = (C: Ctx, u: RevUnit, open: boolean): string => `<b>${esc(u.name)}</b>${esc(u.regionName)}${!open ? `<div>${closedText()}</div>` : `${(u.shares ?? []).slice(0, 4).map(([p, v]) => `<div><i class="dot" style="background:${C.color(p)}"></i>${esc(C.name(p))}<b>${share(v)}</b></div>`).join('')}${u.winner ? `<div>${L('győztes', 'winner')}<b>${esc(C.name(u.winner))}</b></div>` : ''}`}`;

/** A szűrők szerint kiemelt egységek: térség, párt, változás. */
export const matches = (a: App, u: RevUnit): boolean => { const r = a.v('el.reg', ''), p = a.v('el.party', ''); return (!r || u.region === r) && (!p || (u.winner ?? u.top) === p) && (!a.v('el.flip', false) || u.flip) && inBin(u, a.v('el.bin', -1)); };
export const BINS: [number, number][] = [[0, 0.02], [0.02, 0.05], [0.05, 0.1], [0.1, 0.2], [0.2, 2]];
export const inBin = (u: RevUnit, b: number): boolean => b < 0 || (u.margin !== null && u.margin >= BINS[b][0] && u.margin < BINS[b][1]);

function unitsView(a: App, C: Ctx, w: number, hh: number): Child {
  const { R, S, n } = C, geo = electGeo(n), at = new Map(R.units.map((u, i) => [u.id, i])), town = R.units[0]?.id.startsWith('t') ?? false, local = C.e.kind === 'local', canMap = geo.shapes.length > 0, direct = geo.exact && !local || R.family === 'regional', view = direct || local ? 'map' : a.v<string>('el.view', 'mosaic'), mode = a.v<string>('el.color', 'winner');
  const look = (u: RevUnit | undefined): { f: string; o: number; c: string } => {
    if (!u || at.get(u.id)! >= S.opened) return { f: '', o: 1, c: 'c' }; const p = u.winner ?? u.top; if (!p) return { f: '', o: 1, c: 'n' };
    const hit = matches(a, u), dim = hit ? 1 : 0.16; if (mode === 'flip' && !u.flip) return { f: '', o: dim, c: 'n' };
    return { f: C.color(p), o: dim * (mode === 'margin' && u.margin !== null ? 0.3 + 0.7 * Math.min(1, u.margin / 0.3) : 1), c: 'o' };
  };
  const sel = a.v('el.unit', ''), last = S.last?.id, on = (ev: Event): RevUnit | undefined => { const i = at.get((ev.target as Element).getAttribute('data-u') ?? ''); return i === undefined ? undefined : R.units[i]; };
  const handlers = { onpointermove: (ev: PointerEvent) => { const u = on(ev); if (u) showTip(ev.clientX, ev.clientY, unitTip(C, u, at.get(u.id)! < S.opened)); else if (!(ev.target as Element).getAttribute('data-r')) hideTip(); }, onpointerleave: hideTip, onclick: (ev: Event) => { const u = on(ev); if (u) pickUnit(a, u.id); } };
  const label = `${C.map}: ${num(S.opened)} / ${num(R.units.length)}`; let svg: V;
  if (view === 'map' && canMap) {
    const tally = regionTally(R, S.opened), cw = geo.w / 220, dots = town ? R.units.map((u) => ({ u, p: geo.at(...townAt(u)) })) : [];
    svg = h('svg', { key: 'map', class: 'elmapv', viewBox: `-6 -6 ${geo.w + 12} ${geo.h + 12}`, role: 'img', 'aria-label': label, style: `max-height:${hh}px`, ...handlers },
      geo.shapes.map((s) => {
        const u = direct && !local ? R.units[at.get(s.units.find((x) => at.has(x)) ?? '') ?? -1] : undefined; let q = look(u), tip: (() => string) | null = null;
        if (town) q = { f: '', o: 1, c: 'n' }; else if (!u) { const t = tally.get(s.region), p = t ? clearTop(t.seats) : null; q = t && t.open ? p ? { f: C.color(p), o: !a.v('el.reg', '') || a.v('el.reg', '') === s.region ? 1 : 0.2, c: 'o' } : { f: '', o: 1, c: 't' } : { f: '', o: 1, c: 'c' }; tip = () => `<b>${esc(R.units.find((x) => x.region === s.region)?.regionName ?? s.name)}</b>${t ? `${num(t.open)} / ${num(t.all)} ${C.units}` : ''}${sortedOf(t?.seats ?? {}).slice(0, 5).map(([p2, k]) => `<div><i class="dot" style="background:${C.color(p2)}"></i>${esc(C.name(p2))}<b>${num(k)}</b></div>`).join('')}`; }
        return h('path', { key: s.id, d: pathOf(n, s.id), 'data-u': u?.id, 'data-r': u ? undefined : s.region, class: `u ${q.c}${u && u.id === sel ? ' sel' : ''}${u && u.id === last && !S.done ? ' new' : ''}`, 'fill-rule': 'evenodd', style: q.f ? `fill:${q.f};fill-opacity:${q.o.toFixed(2)}` : `fill-opacity:${q.o.toFixed(2)}`, ...(tip ? { onpointermove: (ev: PointerEvent) => showTip(ev.clientX, ev.clientY, tip!()), onclick: () => a.set('el.reg', a.v('el.reg', '') === s.region ? '' : s.region) } : {}) });
      }),
      geo.insets.map((i) => h('rect', { key: 'i' + i.name, class: 'ins', x: i.x, y: i.y, width: i.s, height: i.s, rx: 6 })), geo.insets.map((i) => h('text', { key: 't' + i.name, class: 'inst', x: i.x + 4, y: i.y + i.s + 18, style: 'font-size:17px' }, i.name.length > 15 ? i.name.slice(0, 14) + '…' : i.name)),
      dots.map(({ u, p }) => { const q = look(u), R0 = (u.region === 'HU-BU' ? 1.5 : 2.4) * cw; return h('circle', { key: u.id, 'data-u': u.id, cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: R0.toFixed(1), class: `u tw ${q.c}${u.id === sel ? ' sel' : ''}`, style: q.f ? `fill:${q.f};fill-opacity:${q.o.toFixed(2)}` : undefined }); }));
  } else {
    const by = new Map<string, string[]>(); for (const c of n.cons) if (at.has(c.id)) (by.get(c.region) ?? by.set(c.region, []).get(c.region)!).push(c.id);
    const many = n.regions.length > 30, m = mosaic(n.regions.map((r) => ({ region: r.id, name: r.name, ids: by.get(r.id) ?? [] })), w, hh, many ? 11 : 15, many ? 5.2 : 6.2), g = m.size > 9 ? 2 : 1;
    svg = h('svg', { key: 'mos', class: 'elmos', viewBox: `0 0 ${w} ${Math.ceil(m.h) + 2}`, role: 'img', 'aria-label': label, ...handlers },
      !m.named ? null : m.blocks.map((b) => h('text', { key: b.region, x: b.x, y: b.y + (many ? 8 : 11), class: `tb${a.v('el.reg', '') === b.region ? ' on' : ''}`, style: many ? 'font-size:9px' : 'font-size:11px', onclick: () => a.set('el.reg', a.v('el.reg', '') === b.region ? '' : b.region), 'data-r': b.region }, b.name.length * (many ? 5.2 : 6.2) > b.w + 8 ? b.name.slice(0, Math.max(3, Math.floor(b.w / (many ? 5.4 : 6.4)))) + '…' : b.name, h('title', null, b.name))),
      m.tiles.map((t) => { const u = R.units[at.get(t.id)!], q = look(u); return h('rect', { key: t.id, 'data-u': t.id, x: t.x, y: t.y, width: m.size - g, height: m.size - g, rx: m.size > 12 ? 2 : 1, class: `u ${q.c}${t.id === sel ? ' sel' : ''}${t.id === last && !S.done ? ' new' : ''}`, style: q.f ? `fill:${q.f};fill-opacity:${q.o.toFixed(2)}` : `fill-opacity:${q.o.toFixed(2)}` }); }));
  }
  const note = town ? L('Egy pont egy tízezer lakos fölötti település vagy fővárosi kerület.', 'Each dot is a town above 10,000 people or a Budapest district.') : view === 'map' && direct ? R.family === 'regional' ? L('A térség színe: a legtöbb szavazatot kapott párt. A mandátumokat nem térségenként tároljuk.', 'Region colour: the party with most votes. Seats per region are not stored.') : '' : view === 'map' && local ? L('A térség színe: az ott első helyen végzett párt.', 'Region colour: the party that came first there.') : view === 'map' ? L('A térség színe: a legtöbb megnyitott körzetet nyerő párt; holtversenynél csíkozott.', 'Region colour: the party with most opened constituencies; ties are hatched.') : L('Egy négyzet egy körzet, térségenként csoportosítva; nem földrajzi elrendezés.', 'Each square is one constituency, grouped by region; not a geographic layout.');
  return [h('div', { class: 'eltb' }, !direct && !local && canMap ? seg([['mosaic', L('Körzetek', 'Constituencies')], ['map', L('Térségek', 'Regions')]], view, (v) => a.set('el.view', v), L('Nézet', 'View')) : null,
    R.hasShares || R.units.some((u) => u.prev) ? seg([['winner', L('Győztes', 'Winner')], ...(R.hasShares ? [['margin', L('Különbség', 'Margin')] as [string, string]] : []), ...(R.units.some((u) => u.prev) ? [['flip', L('Gazdát cserélt', 'Flipped')] as [string, string]] : [])], mode, (v) => a.set('el.color', v), L('Színezés', 'Colour')) : null),
    svg, h('p', { class: 'elnote' }, h('span', { class: 'lk' }, h('i', { class: 'k c' }), closedText()), mode === 'margin' ? L('Halványabb szín: kisebb különbség. ', 'Paler: smaller margin. ') : mode === 'flip' ? L('Színes: más párt nyert, mint legutóbb. ', 'Coloured: a different party won last time. ') : '', note)];
}
const paths = new Map<string, string>();
const pathOf = (n: Nation, id: string): string => { const k = `${n.id}|${n.cons.length}|${id}`; let d = paths.get(k); if (!d) { if (paths.size > 900) paths.clear(); for (const s of electGeo(n).shapes) paths.set(`${n.id}|${n.cons.length}|${s.id}`, ringPath(s.rings)); d = paths.get(k) ?? ''; } return d; };
let townAt: (u: RevUnit) => [number, number] = () => [0, 0];
/** a települések helyét a hívó adja meg (src/local/data.ts) */
export const setTownAt = (f: (u: RevUnit) => [number, number]): void => { townAt = f; };

/** A legutóbb megnyitott egység végleges eredménye. */
function spotlight(a: App, C: Ctx): Child {
  const { R, S } = C; if (!R.units.length) return h('div', { class: 'elspot', key: 'spot' }, h('p', { class: 'note' }, noUnitsText(R.reason)));
  const sel = R.units.find((u) => u.id === a.v('el.unit', '')), at = sel ? R.units.indexOf(sel) : -1, u = sel && at < S.opened ? sel : S.last;
  if (!u) return h('div', { class: 'elspot', key: 'spot' }, h('p', { class: 'note' }, L(`A megnyitás indításával ${C.the} egymás után, a végleges eredményükkel jelennek meg.`, `Start the reveal: ${C.the} appear one after another with their final result.`)));
  return h('div', { class: 'elspot', key: 'spot' }, h('div', { class: 'sh', key: u.id }, h('small', null, u === S.last && u !== sel ? L('legutóbb megnyitva', 'last opened') : L('kiválasztva', 'selected')), h('b', null, u.name), h('small', null, u.seat && !u.name.includes(u.seat) && u.seat !== u.regionName ? u.seat : u.regionName !== u.name ? u.regionName : '')),
    h('div', { class: 'sb' }, (u.shares ?? []).slice(0, 3).map(([p, v]) => h('span', { key: p }, dot(C.color(p)), h('em', null, C.name(p)), h('i', { class: 'tr' }, h('i', { style: `width:${v * 100}%;background:${C.color(p)}` })), h('b', null, share(v))))),
    h('div', { class: 'wi' }, h('small', null, C.town ? L('polgármester jelölője', 'mayor nominated by') : C.e.kind === 'local' ? L('az első helyen végzett párt', 'the party that came first') : u.winner ? L('a mandátum nyertese', 'seat won by') : R.family === 'regional' ? L('a legtöbb szavazat', 'most votes') : L('nem jár érte mandátum', 'no seat awarded')), h('b', null, C.name(u.winner ?? u.top ?? '')), u.flip ? h('span', { class: 'flip' }, `${L('legutóbb', 'last time')}: ${lastWinner(C, u)}`) : u.margin !== null ? h('small', null, `${L('különbség', 'margin')}: ${points(u.margin)} ${L('pont', 'pts')}`) : null));
}

/** A lejátszás vezérlői: újra, lejátszás vagy szünet, egy lépés, ugrás a végére, csúszka és tempó. */
export function transport(a: App, C: Ctx): V {
  const { e, R, S } = C, playing = a.v('el.play', false);
  return h('div', { class: 'eltr', key: 'tr', role: 'group', 'aria-label': L('Az eredmény megnyitása', 'Result reveal') },
    h('div', { class: 'bt' }, iconBtn('left', L('Egy lépés vissza', 'One step back'), () => goStep(a, Math.max(0, S.step - 1)), false, !S.step),
      btn(playing ? L('Szünet', 'Pause') : S.done ? L('Elölről', 'Replay') : S.step ? L('Folytatás', 'Resume') : L('Megnyitás indítása', 'Start reveal'), () => (playing ? stopPlay(a) : startPlay(a, e)), { kind: 'pri', small: true, ico: playing ? 'pause' : 'play' }),
      iconBtn('right', L('Egy lépés előre', 'One step forward'), () => goStep(a, Math.min(R.steps, S.step + 1)), false, S.done), btn(L('Végeredmény', 'Final result'), () => goStep(a, R.steps), { small: true, off: S.done, ico: 'next' })),
    h('input', { type: 'range', min: 0, max: R.steps, step: 1, value: S.step, 'aria-label': L('Megnyitott lépések', 'Opened steps'), style: `--p:${R.steps ? (S.step / R.steps) * 100 : 0}%`, oninput: (ev: Event) => goStep(a, +(ev.target as HTMLInputElement).value) }),
    h('div', { class: 'op' }, h('b', null, R.units.length ? `${L('megnyitva', 'opened')}: ${num(S.opened)} / ${num(R.units.length)} ${C.units}` : S.done ? L('országos eredmény', 'national result') : closedText()), h('small', null, [R.tail.includes('national') && S.opened === R.units.length ? `${L('országos arány', 'national share')}: ${S.national ? '✓' : '–'}` : '', R.tail.includes('list') && S.opened === R.units.length ? `${R.family === 'mixed' ? L('listás helyek', 'list seats') : L('mandátumok', 'seats')}: ${S.list ? '✓' : '–'}` : ''].filter(Boolean).join(' · '))),
    R.orders.length > 1 ? h('div', { class: 'or' }, select(R.order, R.orders.map((o) => [o, orderName(o)]), (o) => { stopPlay(a); a.set('el.order', o); }, L('Sorrend', 'Order')), seg([[1, '1×'], [2, '2×'], [4, '4×']], a.v('el.speed', 1), (v) => a.set('el.speed', v), L('Tempó', 'Speed'))) : null);
}
/**
 * A képernyőolvasónak szóló állás. Lejátszás közben csak negyedenként és a többség elérésekor változik, hogy ne torlódjon fel; kézi léptetésnél a most megnyitott egység eredménye, a végén a teljes állás.
 */
export function spoken(C: Ctx, playing: boolean): string {
  const { R, S } = C; if (!S.step || !R.units.length) return ''; const all = R.units.length, at = (k: number): string => `${L('megnyitva', 'opened')}: ${num(k)} / ${num(all)} ${C.units}`;
  if (S.done) return `${L('Minden megnyitva.', 'All opened.')} ${talk(C)}`; const u = S.last;
  if (!playing && u && S.opened === S.step) return `${at(S.opened)}. ${u.name}: ${u.winner ?? u.top ? C.name((u.winner ?? u.top)!) : L('nincs adat', 'no data')}`;
  const q = Math.floor((S.opened / all) * 4), maj = R.maj > 1 && C.e.kind === 'parliament' && S.majority ? ` ${L('Megvan a többség', 'Majority reached')}: ${C.name(S.majority)}.` : ''; return `${q ? `${at(Math.ceil((all * q) / 4))}.` : ''}${maj}`.trim();
}
export const permanentLabel = (C: Ctx): string => `${{ sim: L('SZIMULÁCIÓ', 'SIMULATION'), est: L('BECSLÉS', 'ESTIMATE'), doc: L('DOKUMENTÁLT EREDMÉNY', 'DOCUMENTED RESULT') }[basisOf(C.e)]} · ${L('a végeredmény bemutatása, nem szavazatszámlálás', 'presenting the final result, not a vote count')}${C.R.units.length ? ` · ${L('sorrend', 'order')}: ${orderText(C.R.order, C.R)}` : ''}`;

/** A teljes tábla; `inl`: a panelben, keskeny képernyőn. */
export function board(a: App, inl = false): V | null {
  const e = electionOf(a); if (!e) return null; const C = ctxOf(a, e), { R } = C, el = document.getElementById('stage'), W = inl ? Math.min((document.getElementById('panel')?.clientWidth || innerWidth) - 32, 620) : el?.clientWidth ?? 760, H = inl ? 0 : (el?.clientHeight ?? 760), two = !inl && W > 480 && R.units.length > 0, mw = Math.round(inl ? W : two ? (W - 62) * (W > 620 ? 0.58 : 0.64) : W - 40), mh = inl ? Math.round(W * (R.units.length > 400 ? 1.15 : 0.82)) : two ? Math.max(200, H - (W > 1000 ? 400 : 455)) : Math.max(230, H - 560);
  const visual = R.total ? seatsView(C) : shareBars(C);
  return h('div', { class: `els${inl ? ' inl' : ''}${two ? ' two' : ''}`, key: 'els', 'data-cover': inl ? null : '', role: 'region', 'aria-label': L('Választási központ', 'Election centre') },
    h('header', null, inl ? null : h('div', { class: 't' }, h('b', null, `${KINDS(e.kind)}, ${C.day(e)}`), origin(e), h('span', { class: 'sp' }), iconBtn('globe', L('Földgömb: a mostani térkép', 'Globe: the current map'), () => { stopPlay(a); a.ui['el.globe'] = true; a.ui.mapHome = true; a.ui.homeTheme = 'winner'; a.onScreen(); a.redraw(); refocus(() => firstOf('.elph .btn:last-child')); })), h('p', { class: `lab ${e.simulated ? 'sim' : 'doc'}` }, permanentLabel(C))),
    h('div', { class: 'elg' }, h('section', { class: 'se', key: 'se' }, visual), R.units.length ? h('section', { class: 'ma', key: 'ma' }, unitsView(a, C, mw, mh)) : null),
    spotlight(a, C), R.units.length ? transport(a, C) : null, h('p', { class: 'elsr', key: 'sr', 'aria-live': 'polite' }, spoken(C, !!a.v('el.play', false))));
}
export const electStage = (a: App): Child => board(a);
