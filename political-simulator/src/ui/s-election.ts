/**
 * Választási központ: minden megtartott választás interaktív eredménye. Összkép, körzetek listája és részletei, összehasonlítás
 * bármely korábbi választással, valamint a többségi kombinációk a végleges mandátumokból. Csak a tárolt jegyzőkönyvből dolgozik.
 */
import type { App } from '../app/app.ts';
import { still } from '../app/motion.ts';
import { fmtDate } from '../core/calendar.ts';
import { num, pct, theW } from '../i18n/hungarian.ts';
import { getLang, L } from '../i18n/ui.ts';
import { center, ROWS } from '../local/data.ts';
import { mayorIsConfirmed, mayorIsDocumented, mayorName } from '../local/sim.ts';
import { majorityOf, minimalWinning, sumOf } from '../politics/coalitions.ts';
import { compat } from '../politics/formation.ts';
import { counted, together } from '../politics/merge.ts';
import { majorityStep, previousOf, type RevUnit } from '../politics/reveal.ts';
import { closedText, noUnitsText } from '../tv/reveal-text.ts';
import type { ElectionRecord } from '../world/types.ts';
import { residualId } from '../world/residual.ts';
import { BINS, board, type Ctx, ctxOf, electionOf, estimated, inBin, KINDS, lastWinner, matches, narrowNow, origin, pickUnit, points, setTownAt, share, sortedOf, startPlay, stopPlay } from './elect-board.ts';
import { table } from './charts.ts';
import { btn, dot, empty, icon, note, sec, seg, select, stat, tabs, toggle } from './kit.ts';
import { firstOf, refocus } from './refocus.ts';
import { nightOf } from './s-media.ts';
import { type Child, h, type V } from './vdom.ts';

export { electStage, electStageOn } from './elect-board.ts';
setTownAt((u) => center(+u.id.slice(1)));
type Tab = 'sum' | 'list' | 'cmp' | 'coal';
/** az éppen nyitott lap füle: ide kerül a fókusz, ha a megnyomott vezérlő a lap átváltásával eltűnik */
const toTab = (): void => refocus(() => firstOf('.elp .tabs [aria-selected=true]'));
const day = (d: number, short = false): string => fmtDate(d, getLang(), short);

/**
 * Egy választás megnyitása a központban. `show`: a döntés utáni megállásból érkezve a bemutató az elejéről indul (kikapcsolt mozgásnál a végeredmény látszik).
 * A fókusz ilyenkor a lejátszás gombjára kerül, hogy a szóköz szüneteltesse, ne pedig becsukja a magától elindult bemutatót.
 * Telefonon ilyenkor a panel a teljes magasságot kapja; az `el.full` jegyzi meg, hogy ezt a központ állította be, így a becsukás és a képernyőváltás vissza tudja venni (App.shrink).
 */
export function openElection(a: App, e: ElectionRecord, show = false): void {
  stopPlay(a); for (const k of ['el.step', 'el.unit', 'el.reg', 'el.party', 'el.flip', 'el.bin', 'el.cmp', 'el.coal', 'el.more', 'el.globe', 'el.combos']) delete a.ui[k]; a.ui['el.tab'] = 'sum'; a.ui.elId = e.id;
  const here = a.screen === 'archive' && a.v('tab.archive', 'el') === 'el'; if (!here) a.go('elections', { 'tab.elections': 'res', elId: e.id }); if (narrowNow() && show && a.panel !== 'full') { a.panel = 'full'; a.ui['el.full'] = true; }
  if (show && !still() && ctxOf(a, e).R.units.length) { a.ui['el.step'] = 0; startPlay(a, e); } a.redraw(); refocus(() => (show ? firstOf('.eltr .btn.pri', '.elph .btn') : firstOf('.elph .btn')));
}
function close(a: App): void { const id = a.v('elId', ''); stopPlay(a); a.shrink(); a.ui['el.globe'] = false; a.set('elId', ''); refocus(() => firstOf(`.ellist [data-e="${CSS.escape(id)}"]`, '.ellist .li')); }

/** Az összes választás listája, a legutóbbi elöl. */
function history(a: App): Child {
  const n = a.w!.nation, l = [...n.elections].reverse(); if (!l.length) return empty(L('Még nem volt választás.', 'No election yet.'));
  return h('div', { class: 'list ellist' }, l.map((x) => { const ev = x.kind === 'president' && Object.keys(x.seats).length, top = sortedOf(ev ? x.seats : Object.keys(x.list).length ? x.list : x.seats)[0], seat = ev || !Object.keys(x.list).length; return h('button', { key: x.id, type: 'button', class: 'li', 'data-e': x.id, onclick: () => openElection(a, x) }, h('span', { class: 'm' }, h('b', null, `${KINDS(x.kind)}, ${day(x.day, true)}`), h('small', null, origin(x), ` ${turnoutKnown(x) ? `${L('részvétel', 'turnout')} ${pct(x.turnout, 0)}` : ''}`)), top ? h('span', { class: 'e' }, h('b', null, x.names?.[top[0]]?.[0] ?? top[0]), seat ? `${num(top[1])} ${ev ? L('elektor', 'electors') : L('hely', 'seats')}` : share(top[1])) : null); }));
}
/** a külföldi kezdőállapot jegyzőkönyvében a részvétel nem dokumentált adat (érvényes szavazatszám sincs mellette) */
const turnoutKnown = (e: ElectionRecord): boolean => e.turnout > 0 && (e.simulated || e.valid > 0);

// ---------- összkép ----------
function summary(a: App, C: Ctx): Child {
  const { e, R, S, n } = C, B = previousOf(n, e), V = sortedOf(R.list).filter((x) => x[1] > 0.004), lists = R.family === 'mixed' || R.family === 'regional' || e.kind === 'ep', thr = lists && e.kind === 'parliament' ? n.electoral.threshold : 0, sum = e.local;
  const head = h('div', { class: 'stats' }, stat(L('Részvétel', 'Turnout'), turnoutKnown(e) ? pct(e.turnout) : L('nincs adat', 'no data')), e.valid ? stat(L('Érvényes szavazat', 'Valid votes'), num(e.valid)) : null, R.maj > 1 && e.kind === 'parliament' ? stat(L('Többség', 'Majority'), num(R.maj), `${num(R.total)} ${L('hely', 'seats')}`) : null);
  return [head,
    R.units.length ? unitStats(a, C) : null,
    R.tail.includes('national') ? sec(lists ? L('Országos listás szavazatok', 'National list votes') : e.kind === 'referendum' ? L('A szavazatok megoszlása', 'Votes') : L('Országos szavazatarány', 'National vote share'), S.national ? shareTable(C, V, B, thr) : note(L(`Az országos eredmény ${C.all} megnyitása után látható.`, `The national result appears after ${C.all} are opened.`)), S.national && !lists && e.kind === 'parliament' ? note(L('Országos pártszavazatok. A körzeti arányok a jelöltekre adott szavazatokból származnak, ezért a kettő eltérhet.', 'National party vote. Constituency shares are candidate votes, so the two can differ.')) : null) : e.kind === 'parliament' ? note(L('Az országos szavazatarányról nincs adat.', 'No data on national vote shares.')) : null,
    S.done && R.total && e.kind !== 'referendum' && e.kind !== 'local' ? sec(seatTitle(C), table({ head: [L('Párt', 'Party'), ...(R.family === 'mixed' ? [L('Egyéni', 'Constituency'), L('Listás', 'List')] : []), L('Összes', 'Total'), L('Arány', 'Share')], rows: sortedOf(R.seats).map(([p, k]) => [h('span', { class: 'pt' }, dot(C.color(p)), C.name(p)), ...(R.family === 'mixed' ? [num(R.unitSeats[p] ?? 0), num(R.rest[p] ?? 0)] : []), num(k), pct(k / R.total)]) }), majorityNote(C), R.family === 'mixed' && e.fragments ? note(L('A listás ágon a kerületi vesztes szavazatok és a győztes fölös szavazatai is számítanak (töredékszavazatok).', 'List seats also use surplus and losing constituency votes.')) : null) : null,
    sum && S.done ? localSummary(a, C) : null,
    e.note ? note(e.note) : null, note(e.simulated ? L('Szimulált eredmény, nem előrejelzés.', 'Simulated result, not a forecast.') : `${estimated(e) ? L('Becsült kiinduló adat.', 'Estimated starting data.') : L('Dokumentált eredmény.', 'Documented result.')} ${L('Forrás', 'Source')}: ${e.source ?? L('lásd Adatok és források', 'see Data and sources')}`)];
}
const seatTitle = (C: Ctx): string => (C.e.kind === 'president' ? L('Elektori szavazatok', 'Electoral votes') : L('Végleges mandátumok', 'Final seats'));
function majorityNote(C: Ctx): Child { const k = C.R.units.length ? majorityStep(C.R) : -1; return k > 0 && k <= C.R.units.length && C.e.kind === 'parliament' ? note(L(`A választott sorrendben ${num(k)} körzet megnyitása után volt meg a többség.`, `In the chosen order the majority was reached after ${num(k)} constituencies.`)) : null; }
function shareTable(C: Ctx, V: [string, number][], B: ElectionRecord | null, thr: number): Child {
  const mx = Math.max(V[0]?.[1] ?? 0.1, 0.1), has = !!B && Object.keys(B.list).length > 0;
  return [h('div', { class: 'bars elbars' }, V.map(([p, v]) => { const was = has ? together(B!.list, counted(C.n, C.e, B!, p)) : undefined; return h('div', { key: p, class: 'b' }, h('span', { class: 'n' }, C.name(p)), h('span', { class: 'tr' }, h('i', { style: `width:${(v / mx) * 100}%;background:${C.color(p)}` }), thr > 0.001 && thr < mx ? h('em', { style: `left:${(thr / mx) * 100}%` }) : null), h('b', null, share(v, 2), was !== undefined ? delta(v - was) : null)); })),
    has ? note(L(`A változás a legutóbbi választáshoz (${day(B!.day, true)}, ${B!.simulated ? 'szimuláció' : 'dokumentált'}) képest, százalékpontban.`, `Change from the previous election (${day(B!.day, true)}, ${B!.simulated ? 'simulation' : 'documented'}), percentage points.`), thr > 0.001 ? ` ${L('A jel a bejutási küszöb.', 'The mark is the threshold.')}` : '') : null, has ? mergedNote(C, B!, [B!.list], V.map((x) => x[0])) : null];
}
/**
 * Az időközben egyesült pártok: a korábbi érték a tagpártok együttes eredménye. Ott áll, valahányszor egy felsorolt párt korábbi értéke nem egyszerűen a saját eredménye, és megnevezi, kiké.
 */
function mergedNote(C: Ctx, B: ElectionRecord, was: Record<string, number>[], ids: string[]): Child {
  const l = mergedOf(C.n, C.e, B, was, ids); return l.length ? note(L('Egyesült pártnál a korábbi érték a tagpártok együttes eredménye. ', 'For merged parties the earlier figure is the sum of their members. '), l.map(([p, m]) => `${C.name(p)}: ${m.map((q) => B.names?.[q]?.[0] ?? C.name(q)).join(' + ')}`).join('; '), '.') : null;
}
/** Akiknek a korábbi értéke nem (csak) a sajátjuk: a párt, és akiknek a `B` választáson elért eredménye a `was` táblákban az övéhez számít. */
export const mergedOf = (n: Ctx['n'], e: ElectionRecord, B: ElectionRecord, was: Record<string, number>[], ids: string[]): [string, string[]][] => ids.flatMap((p): [string, string[]][] => { const m = counted(n, e, B, p).filter((q) => was.some((o) => o[q] !== undefined)); return m.some((q) => q !== p) ? [[p, m]] : []; });
const delta = (d: number): V => h('small', { class: 'dl' }, `${d > 0.0005 ? '▲' : d < -0.0005 ? '▼' : '='} ${points(Math.abs(d))}`);

/** Számok a megnyitott egységekből: szoros körzetek, változások; a sávok szűrnek is. */
function unitStats(a: App, C: Ctx): Child {
  const open = C.R.units.slice(0, C.S.opened); if (!open.length) return note(`${C.map}: ${closedText()}`); const withM = open.filter((u) => u.margin !== null), flips = open.filter((u) => u.flip).length, prev = open.filter((u) => u.prev).length;
  const cnt = BINS.map((_, b) => withM.filter((u) => inBin(u, b)).length), mx = Math.max(1, ...cnt), cur = a.v('el.bin', -1);
  return sec(L('A megnyitott eredmények', 'Opened results'), h('div', { class: 'stats' }, stat(L('Megnyitva', 'Opened'), `${num(open.length)} / ${num(C.R.units.length)}`, C.units), prev ? stat(L('Gazdát cserélt', 'Flipped'), num(flips), `${num(prev)} ${L('összevethetőből', 'comparable')}`) : null, withM.length ? stat(L('5 pont alatt dőlt el', 'Within 5 points'), num(cnt[0] + cnt[1]), C.word) : null),
    withM.length ? h('div', { class: 'elbin', role: 'group', 'aria-label': L('Szűrés a különbség szerint', 'Filter by margin') }, h('small', null, L('Hány százalékpont döntött? Kattintásra a lista szűkül.', 'Winning margin in points. Click to filter.')), BINS.map(([x, y], b) => h('button', { key: b, type: 'button', class: cur === b ? 'on' : '', 'aria-pressed': cur === b ? 'true' : 'false', onclick: () => { a.ui['el.tab'] = cur === b ? 'sum' : 'list'; a.set('el.bin', cur === b ? -1 : b); toTab(); } }, h('span', null, y > 1 ? `20+` : `${num(x * 100)}–${num(y * 100)}`), h('i', null, h('i', { style: `width:${(cnt[b] / mx) * 100}%` })), h('b', null, num(cnt[b]))))) : null);
}
function localSummary(a: App, C: Ctx): Child {
  const s = C.e.local!, one = (t: string, o: Record<string, number>, sub: string): V => { const l = sortedOf(o).slice(0, 7), mx = l[0]?.[1] ?? 1, all = Object.values(o).reduce((x, y) => x + y, 0); return sec(t, h('div', { class: 'bars elbars' }, l.map(([p, k]) => h('div', { key: p, class: 'b' }, h('span', { class: 'n' }, C.name(p)), h('span', { class: 'tr' }, h('i', { style: `width:${(k / mx) * 100}%;background:${C.color(p)}` })), h('b', null, num(k))))), note(`${sub}: ${num(all)}`)); };
  return [one(L('Polgármesterek az országban', 'Mayors nationwide'), s.mayors, L('polgármester összesen', 'mayors in total')), one(L('Vármegyei közgyűlések', 'County assemblies'), s.county, L('hely összesen', 'seats in total')),
    h('div', { class: 'acts' }, btn(L('Települések és vármegyék', 'Towns and counties'), () => a.go('local', { 'tab.local': 'ov' }), { small: true, ico: 'town' }))];
}

// ---------- egységek ----------
const SORT: Record<string, (x: RevUnit, y: RevUnit) => number> = { open: () => 0, margin: (x, y) => (x.margin ?? 9) - (y.margin ?? 9), big: (x, y) => (y.margin ?? -1) - (x.margin ?? -1), name: (x, y) => x.name.localeCompare(y.name, 'hu', { numeric: true }), size: (x, y) => y.electors - x.electors };
function unitList(a: App, C: Ctx): Child {
  const { R, S } = C; if (!R.units.length) return empty(noUnitsText(R.reason));
  const open = R.units.slice(0, S.opened), regs = [...new Map(R.units.map((u) => [u.region, u.regionName]))].sort((x, y) => x[1].localeCompare(y[1], 'hu')), ps = [...new Set(open.map((u) => u.winner ?? u.top).filter(Boolean) as string[])], want = a.v('el.sort', 'margin'), sort = R.hasShares || !['margin', 'big'].includes(want) ? want : 'name' /* arányok nélkül nincs különbség, amely szerint rendezni lehetne */, cap = a.v('el.more', 40), sel = open.find((u) => u.id === a.v('el.unit', ''));
  const l = open.filter((u) => matches(a, u)).sort(SORT[sort] ?? SORT.margin), bin = a.v('el.bin', -1), any = a.v('el.reg', '') || a.v('el.party', '') || a.v('el.flip', false) || bin >= 0;
  return [sel ? unitCard(a, C, sel) : null,
    h('div', { class: 'elfl' }, select(a.v('el.reg', ''), [['', L('Minden térség', 'All regions')], ...regs], (v) => a.set('el.reg', v), L('Térség', 'Region')), select(a.v('el.party', ''), [['', R.family === 'regional' ? L('Minden vezető párt', 'Any leading party') : L('Minden győztes', 'Any winner')], ...ps.map((p): [string, string] => [p, C.name(p)])], (v) => a.set('el.party', v), L('Párt', 'Party')),
      select(sort, [...(R.hasShares ? [['margin', L('Legszorosabb elöl', 'Closest first')], ['big', L('Legnagyobb különbség elöl', 'Largest margin first')]] as [string, string][] : []), ['name', L('Név szerint', 'By name')], ['size', L('Választók száma szerint', 'By electorate')]], (v) => a.set('el.sort', v), L('Rendezés', 'Sort'))),
    R.units.some((u) => u.prev) ? toggle(L('Csak ahol más párt nyert, mint legutóbb', 'Only where a different party won last time'), a.v('el.flip', false), (v) => a.set('el.flip', v)) : null,
    h('p', { class: 'note' }, `${num(l.length)} ${l.length === 1 ? C.unit : C.units}`, bin >= 0 ? ` · ${L('különbség', 'margin')}: ${BINS[bin][1] > 1 ? '20+' : `${num(BINS[bin][0] * 100)}–${num(BINS[bin][1] * 100)}`} ${L('pont', 'pts')}` : '', S.opened < R.units.length ? ` · ${L(`${num(R.units.length - S.opened)} még nincs megnyitva`, `${num(R.units.length - S.opened)} not opened yet`)}` : '', any ? [' ', h('button', { type: 'button', class: 'lnk', onclick: () => { for (const k of ['el.reg', 'el.party', 'el.flip', 'el.bin']) delete a.ui[k]; a.redraw(); toTab(); } }, L('szűrők törlése', 'clear filters'))] : null),
    h('div', { class: 'list ellist' }, l.slice(0, cap).map((u) => h('button', { key: u.id, type: 'button', 'data-e': u.id, class: `li${sel === u ? ' on' : ''}`, 'aria-pressed': sel === u ? 'true' : 'false', onclick: () => pickUnit(a, u.id) }, dot(C.color(u.winner ?? u.top ?? '')), h('span', { class: 'm' }, h('b', null, u.name), h('small', null, `${u.winner ? C.name(u.winner) : u.top ? `${C.name(u.top)} (${R.family === 'regional' ? L('a legtöbb szavazat', 'most votes') : L('mandátum nélkül', 'no seat')})` : ''}${u.flip ? ` · ${L('legutóbb', 'last time')}: ${lastWinner(C, u)}` : ''}`)), u.margin !== null ? h('span', { class: 'e' }, h('b', null, `${points(u.margin)} ${L('pont', 'pts')}`), u.shares?.[0] ? share(u.shares[0][1]) : '') : null))),
    l.length > cap ? h('div', { class: 'acts' }, btn(L(`További ${num(Math.min(60, l.length - cap))}`, `${num(Math.min(60, l.length - cap))} more`), () => { a.set('el.more', cap + 60); const next = l[cap].id; refocus(() => unitRow(next)); }, { small: true })) : null,
    !R.hasShares ? note(C.e.kind === 'local' ? L('A térségenkénti szavazatarányokat a játék nem őrzi meg; itt az első helyen végzett pártok láthatók.', 'Regional vote shares are not kept; the parties that came first are shown here.') : L('A körzeti szavazatarányokat a játék csak a legutóbbi választásokhoz őrzi meg; itt a győztesek láthatók.', 'Constituency shares are kept only for recent elections; winners are shown here.')) : null];
}
/** egy egység sora a listában; ha a szűrés vagy a lista hossza miatt nem látszik, a lap füle */
const unitRow = (id: string): HTMLElement | null => firstOf(`.ellist [data-e="${CSS.escape(id)}"]`, '.elp .tabs [aria-selected=true]');
/** Egy egység részletei: végleges arányok, különbség, elmozdulás a legutóbbi választáshoz képest. */
function unitCard(a: App, C: Ctx, u: RevUnit): V {
  const { e, n } = C, town = u.id.startsWith('t'), B = e.kind === 'parliament' ? n.elections.filter((q) => q.kind === 'parliament' && q.day < e.day && q.winners?.[u.id] !== undefined || q.kind === 'parliament' && q.day < e.day && !!q.shares?.[u.id]).pop() : undefined, old = B?.shares?.[u.id];
  const rows = (u.shares ?? []).filter((x) => x[1] > 0.002), mx = rows[0]?.[1] ?? 1, i = town ? +u.id.slice(1) : -1;
  return h('div', { class: 'card elcard', key: 'c' + u.id }, h('h4', null, u.name), h('p', null, [u.seat && !u.name.includes(u.seat) && u.seat !== u.regionName ? `${L('székhely', 'seat')}: ${u.seat}` : '', u.regionName !== u.name ? u.regionName : '', `${num(u.electors)} ${e.kind === 'local' && !town ? L('lakos', 'people') : L('választó', 'electors')}`].filter(Boolean).join(' · ')),
    h('div', { class: 'elres' }, h('div', null, h('small', null, town ? L('A megválasztott polgármester jelölője', 'Mayor nominated by') : e.kind === 'local' ? L('Az első helyen végzett párt', 'The party that came first') : u.winner ? L('A mandátum nyertese', 'Seat won by') : C.R.family === 'regional' ? L('A legtöbb szavazatot kapta', 'Most votes') : L('A legtöbb szavazatot kapta; a listás arány miatt nem jár érte mandátum', 'Most votes; no seat because of the list share')), h('b', null, dot(C.color(u.winner ?? u.top ?? '')), C.name(u.winner ?? u.top ?? ''))), u.margin !== null ? h('div', null, h('small', null, `${L('Különbség', 'Margin')} (${C.word})`), h('b', null, `${points(u.margin)} ${L('pont', 'pts')}`)) : null, u.prev ? h('div', null, h('small', null, L('Legutóbbi győztes', 'Previous winner')), h('b', null, dot(C.color(u.prev)), C.name(u.prev)), u.heir ? h('small', null, L(`azóta ${theW(C.name(u.heir))} része`, `since merged into ${C.name(u.heir)}`)) : null) : null),
    rows.length ? h('div', { class: 'bars elbars' }, rows.map(([p, v]) => { const was = old ? together(old, counted(n, e, B!, p)) : undefined; return h('div', { key: p, class: 'b' }, h('span', { class: 'n' }, C.name(p)), h('span', { class: 'tr' }, h('i', { style: `width:${(v / mx) * 100}%;background:${C.color(p)}` }), was !== undefined ? h('em', { class: B!.simulated ? 'was sim' : 'was', style: `left:${Math.min(100, (was / mx) * 100)}%` }) : null), h('b', null, share(v), was !== undefined ? delta(v - was) : null)); })) : note(L('A szavazatarányok ehhez a választáshoz nincsenek megőrizve.', 'Vote shares are not kept for this election.')),
    rows.length && C.two ? note(L('A szavazatarányok az első fordulóé; a mandátum nyertese a végleges eredmény. A második forduló arányait a játék nem tárolja.', 'Shares are from the first round; the seat winner is the final result. Second-round shares are not stored.')) : null,
    old ? note(h('span', null, L(`A jel a legutóbbi (${day(B!.day, true)}) arány: `, `The mark is the previous share (${day(B!.day, true)}): `)), origin(B!)) : null, old ? mergedNote(C, B!, [old], rows.map((x) => x[0])) : null,
    town && a.w!.local && ROWS[i] ? note(`${L('Polgármester', 'Mayor')}: ${mayorIsDocumented(a.w!.local, i) && !mayorIsConfirmed(a.w!.local, i) ? L('a hivatalban lévő polgármester', 'the incumbent mayor') : mayorName(a.w!.local, i) || L('nincs adat', 'no data')}`) : null,
    h('div', { class: 'acts' }, btn(L('Bezárás', 'Close'), () => { a.set('el.unit', ''); refocus(() => unitRow(u.id)); }, { small: true })));
}

// ---------- összehasonlítás ----------
function compare(a: App, C: Ctx): Child {
  const { e, R, S, n } = C, past = n.elections.filter((q) => q.kind === e.kind && q.day < e.day).reverse(); if (!past.length) return empty(L('Nincs korábbi, azonos fajtájú választás ebben a játszmában.', 'No earlier election of this kind in this game.'));
  if (!S.done) return locked(a, C); const B = past.find((q) => q.id === a.v('el.cmp', '')) ?? past[0], seats = R.total > 0 && Object.keys(B.seats).length > 0, lists = Object.keys(e.list).length > 0 && Object.keys(B.list).length > 0, tb = a.v('el.cmpT', false), totB = Object.values(B.seats).reduce((x, y) => x + y, 0);
  const val = (o: Record<string, number>, p: string): number | undefined => together(o, counted(n, e, B, p)), gone = (o: Record<string, number>, have: Record<string, number>): [string, number][] => { const used = new Set([...Object.keys(have), ...Object.keys(e.list), ...Object.keys(e.seats)].flatMap((p) => [p, ...counted(n, e, B, p)])); return sortedOf(o).filter(([p]) => !used.has(p)); };
  const nameB = (p: string): string => B.names?.[p]?.[0] ?? C.name(p), colB = (p: string): string => B.names?.[p]?.[1] ?? C.color(p), cls = B.simulated ? 'sim' : 'doc';
  const pair = (title: string, now: Record<string, number>, was: Record<string, number>, f: (v: number) => string, d: (v: number) => Child, min: number, scaleB = 1): V => {
    const rows = [...sortedOf(now).filter((x) => x[1] > min || (val(was, x[0]) ?? 0) > min).map(([p, v]) => ({ k: p, name: C.name(p), c: C.color(p), v, w: val(was, p) })), ...gone(was, now).filter((x) => x[1] > min).map(([p, v]) => ({ k: 'x' + p, name: nameB(p), c: colB(p), v: undefined as number | undefined, w: v as number | undefined }))], mx = Math.max(...rows.map((r) => Math.max(r.v ?? 0, (r.w ?? 0) * scaleB)), 1e-6);
    if (tb) return sec(title, table({ head: [L('Párt', 'Party'), day(B.day, true), day(e.day, true), L('Változás', 'Change')], rows: rows.map((r) => [r.name, r.w === undefined ? '–' : f(r.w), r.v === undefined ? '–' : f(r.v), r.w === undefined || r.v === undefined ? '–' : h('span', null, d(r.v - r.w))]) }));
    return sec(title, h('div', { class: 'elcmp' }, rows.map((r) => h('div', { key: r.k, class: 'r' }, h('span', { class: 'pn' }, r.name), h('div', { class: 'p' }, h('i', { class: 'now' }, r.v === undefined ? null : h('i', { style: `width:${(r.v / mx) * 100}%;background:${r.c}` })), h('i', { class: 'old' }, r.w === undefined ? null : h('i', { class: cls, style: `width:${((r.w * scaleB) / mx) * 100}%;--c:${r.c}` }))), h('div', { class: 'q' }, h('b', null, r.v === undefined ? '–' : f(r.v)), h('small', null, r.w === undefined ? '–' : f(r.w))), h('span', { class: 'd' }, r.v === undefined ? L('nem indult', 'did not run') : r.w === undefined ? L('nincs korábbi adat', 'no earlier data') : d(r.v - r.w)))))); };
  return [h('div', { class: 'fr' }, h('div', { class: 'elsel' }, h('small', null, L('Összehasonlítás ezzel', 'Compare with')), select(B.id, past.map((q) => [q.id, `${day(q.day)} · ${q.simulated ? L('szimuláció', 'simulation') : L('dokumentált', 'documented')}`]), (v) => a.set('el.cmp', v), L('Korábbi választás', 'Earlier election'))), btn(tb ? L('Diagram', 'Chart') : L('Táblázat', 'Table'), () => a.set('el.cmpT', !tb), { small: true })),
    h('p', { class: 'elkey' }, h('span', null, h('i', { class: 'now' }), `${day(e.day, true)} `, origin(e)), h('span', null, h('i', { class: cls }), `${day(B.day, true)} `, origin(B))),
    B.note ? note(B.note) : null,
    lists ? pair(L('Országos szavazatarány', 'National vote share'), e.list, B.list, (v) => share(v), delta, 0.004) : note(L('Az országos szavazatarány az egyik választáshoz nem áll rendelkezésre.', 'National shares are missing for one of the elections.')),
    seats ? pair(C.e.kind === 'local' ? L('Térségek vezető pártja', 'Regions led') : L('Mandátumok', 'Seats'), e.seats, B.seats, (v) => num(v), (v) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${num(Math.abs(v))}`, 0) : null,
    seats && totB !== Object.values(e.seats).reduce((x, y) => x + y, 0) ? note(L(`A ház mérete változott: ${num(totB)} helyett ${num(Object.values(e.seats).reduce((x, y) => x + y, 0))} hely.`, `House size changed: ${num(totB)} to ${num(Object.values(e.seats).reduce((x, y) => x + y, 0))} seats.`)) : null,
    turnoutKnown(e) && turnoutKnown(B) ? sec(L('Részvétel', 'Turnout'), h('p', null, `${pct(B.turnout)} → ${pct(e.turnout)} `, delta(e.turnout - B.turnout))) : null,
    mergedNote(C, B, [B.list, B.seats], [...new Set([...sortedOf(e.list), ...sortedOf(e.seats)].map((x) => x[0]))])];
}
const locked = (a: App, C: Ctx): Child => [note(L('Ez a nézet a végleges eredményből készül. A bemutató még nem ért a végére.', 'This view uses the final result. The reveal has not finished yet.')), h('div', { class: 'acts', key: 'locked' }, btn(L('Végeredmény megnyitása', 'Open the final result'), () => { stopPlay(a); a.set('el.step', C.R.steps); toTab(); }, { kind: 'pri', small: true }))];

// ---------- többségi kombinációk ----------
function coalition(a: App, C: Ctx): Child {
  const { e, R, S, n } = C; if (e.kind !== 'parliament' || !R.total) return empty(L('Többségi kombináció csak parlamenti választásból számítható.', 'Majority combinations are available for general elections only.')); if (!S.done) return locked(a, C);
  const need = majorityOf(R.total), rest = (p: string): boolean => residualId(n.parties, p), M = minimalWinning(R.seats, need, { skip: rest }), pick = new Set(a.v<string[]>('el.coal', [])), sum = sumOf(R.seats, pick), P = sortedOf(R.seats), latest = n.elections.filter((q) => q.kind === 'parliament').at(-1) === e;
  const byId = new Map(n.parties.map((p) => [p.id, p])), fit = (ids: string[]): number | null => { let m: number | null = null; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const x = byId.get(ids[i]), y = byId.get(ids[j]); if (!x || !y) return null; const c = compat(n, x, y); m = m === null ? c : Math.min(m, c); } return m; };
  const multi = M.list.filter((c) => c.parties.length > 1), canFit = latest && multi.length > 0 && multi.length <= 400 && multi.every((c) => c.parties.every((p) => byId.get(p)?.active)), how = canFit ? a.v<string>('el.coalS', 'few') : a.v<string>('el.coalS', 'few') === 'fit' ? 'few' : a.v<string>('el.coalS', 'few'), fits = canFit ? new Map(M.list.map((c) => [c, fit(c.parties)])) : null;
  const l = [...M.list].sort((x, y) => (how === 'tight' ? x.spare - y.spare : how === 'fit' ? (fits!.get(y) ?? 2) - (fits!.get(x) ?? 2) : 0)), cap = a.v('el.combos', 12), set = (ids: string[]): void => a.set('el.coal', ids), same = (c: string[]): boolean => c.length === pick.size && c.every((p) => pick.has(p));
  return [note(L('Válaszd ki a pártokat: az összeg és a többség egyszerű összeadás a végleges mandátumokból. Arról, hogy egy kormány megalakul-e, a nézet nem állít semmit.', 'Pick parties: the sum is plain arithmetic on final seats. The view says nothing about whether a government will form.')),
    a.w!.countries[n.id].inst.system === 'presidential' ? note(L('Elnöki rendszerben a kormány nem a ház többségétől függ; a többség a törvényekhez kell.', 'In a presidential system the government does not depend on this majority; it matters for passing laws.')) : null,
    h('div', { class: 'elcoal' }, h('div', { class: 'sumv' }, h('b', { class: sum >= need ? 'ok' : '' }, num(sum)), h('span', null, `/ ${num(R.total)}`), h('em', null, !pick.size ? L('nincs kiválasztott párt', 'no party selected') : sum >= need ? `${L('megvan a többség', 'majority')}: +${num(sum - need)}` : `${L('a többséghez hiányzik', 'short of majority by')}: ${num(need - sum)}`)),
      h('div', { class: 'elmaj', role: 'img', 'aria-label': `${num(sum)} / ${num(R.total)}, ${L('többség', 'majority')}: ${num(need)}` }, P.filter(([p]) => pick.has(p)).map(([p, k]) => h('i', { key: p, style: `width:${(k / R.total) * 100}%;background:${C.color(p)}` })), h('em', { style: `left:${(need / R.total) * 100}%` }, h('span', null, `${L('többség', 'majority')}: ${num(need)}`))),
      h('div', { class: 'elpick', role: 'group', 'aria-label': L('Pártok', 'Parties') }, P.map(([p, k]) => h('button', { key: p, type: 'button', disabled: rest(p), 'aria-pressed': pick.has(p) ? 'true' : 'false', class: pick.has(p) ? 'on' : '', onclick: () => { const q = new Set(pick); if (q.has(p)) q.delete(p); else q.add(p); set([...q]); } }, pick.has(p) ? icon('check', 14) : dot(C.color(p)), h('span', null, C.name(p)), h('b', null, num(k))))), P.some(([p]) => rest(p)) ? note(L('A gyűjtősor (egyéb, független) nem szervezet, ezért nem választható.', 'The residual row (other, independent) is not an organisation and cannot be picked.')) : null),
    sec(`${L('Minimális többségi kombinációk', 'Minimal winning combinations')}: ${num(M.list.length)}${M.cut ? '+' : ''}`, note(L('Mindegyikben megvan a többség, de bármelyik tag nélkül elveszne.', 'Each has a majority that any single departure would end.')),
      M.list.length > 1 ? seg([['few', L('Kevés párt elöl', 'Fewest parties')], ['tight', L('Legszűkebb többség elöl', 'Narrowest majority')], ...(canFit ? [['fit', L('Összeillés szerint', 'By compatibility')] as [string, string]] : [])], how, (v) => a.set('el.coalS', v), L('Rendezés', 'Sort')) : null,
      how === 'fit' ? note(L('Rendezés a modell összeillési értéke szerint: a kombináció leggyengébb pártpárjának mostani értéke −1 és 1 között. Ez a játék belső mutatója, nem a megalakulás esélye.', 'Sorted by the model’s compatibility value: the weakest pair in the combination today, −1 to 1. An internal game indicator, not a likelihood of formation.')) : null,
      l.length ? h('div', { class: 'elcombos' }, l.slice(0, cap).map((c) => h('button', { key: c.parties.join('+'), type: 'button', class: same(c.parties) ? 'on' : '', 'aria-pressed': same(c.parties) ? 'true' : 'false', onclick: () => set(c.parties) }, h('span', { class: 'ps' }, c.parties.map((p) => h('span', { key: p }, dot(C.color(p)), C.name(p)))), h('span', { class: 'e' }, h('b', null, num(c.seats)), h('small', null, `+${num(c.spare)}`)), fits && fits.get(c) !== null && how === 'fit' ? h('small', { class: 'ft' }, `${L('a modell összeillési értéke', 'model compatibility value')}: ${num(fits.get(c)!, 2)}`) : null))) : empty(L('A pártok együtt sem érik el a többséget.', 'The parties together do not reach a majority.')),
      l.length > cap ? h('div', { class: 'acts' }, btn(L('Továbbiak', 'More'), () => { a.set('el.combos', cap + 24); refocus(() => document.querySelectorAll<HTMLElement>('.elcombos button')[cap] ?? null); }, { small: true })) : null)];
}

/** A központ panelje: a választások listája, vagy egy kiválasztott választás. */
export function electionCentre(a: App): Child {
  const e = electionOf(a); if (!e) { if (a.ui['el.play']) stopPlay(a); return history(a); }
  const C = ctxOf(a, e), nar = narrowNow(), tab = a.v<Tab>('el.tab', 'sum'), globe = a.v('el.globe', false) && !nar, night = !a.stage.failed && a.stage.quality !== 'off' && (e.kind === 'parliament' && e.shares && e.simulated || e.kind === 'local' && !!a.w!.local?.last && a.w!.local.day === e.day); /* a stúdió a 3D-nézetben van */
  const list: [Tab, string][] = [['sum', L('Összkép', 'Overview')], ...(C.R.units.length ? [['list', C.town ? L('Települések', 'Towns') : C.R.family === 'regional' || e.kind === 'local' ? L('Térségek', 'Regions') : L('Körzetek', 'Constituencies')] as [Tab, string]] : []), ['cmp', L('Összehasonlítás', 'Compare')], ...(e.kind === 'parliament' ? [['coal', L('Többségek', 'Majorities')] as [Tab, string]] : [])];
  return h('div', { class: 'elp', key: 'elp' }, h('div', { class: 'elph' }, btn(L('Összes választás', 'All elections'), () => close(a), { small: true, kind: 'quiet', ico: 'left' }), night ? btn(L('A tévéműsor', 'TV show'), () => { stopPlay(a); nightOf(a, e); }, { small: true, ico: 'tv' }) : null, globe ? btn(L('Eredménytábla', 'Result board'), () => { a.set('el.globe', false); refocus(() => firstOf('.els header .ib', '.elph .btn')); }, { small: true }) : null),
    h('h3', null, `${KINDS(e.kind)}, ${day(e.day)} `, origin(e)), C.R.reason && (e.kind === 'parliament') ? note(noUnitsText(C.R.reason)) : null,
    nar ? board(a, true) : null, tabs(list, tab, (x) => a.set('el.tab', x)), h('div', { class: 'elbody', key: tab }, tab === 'list' ? unitList(a, C) : tab === 'cmp' ? compare(a, C) : tab === 'coal' ? coalition(a, C) : summary(a, C)));
}
