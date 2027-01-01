/**
 * Az amerikai képernyő Szövetségi füle: áttekintés, elnöki hivatal és kormány, Kongresszus, ügyek, költségvetés, szakpolitika, Legfelsőbb Bíróság, a szövetség és a tagállamok viszonya.
 * Valós személyről csak a tisztsége és a dokumentált adatai állnak itt; a szavazatok a tárolt csoportcellák, belőlük pártállás vagy egyéni szavazat nem olvasható ki.
 */
import type { App } from '../app/app.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, empty, kv, note, num, sec, seg, select, stat } from './kit.ts';
import { bars, lineChart, seriesTable, table } from './charts.ts';
import * as US from '../usa/view.ts';
import { nameT } from '../usa/view.ts';
import type { ChamberBody, MeasureView, PartyTag } from '../usa/view.ts';
import { axisRow, AXIS_ENDS, badge, bar1, common, curFill, fillBg, minor, pbg, topOf, day, fig, fold, goState, goUs, hbadge, hemi, mix, n0, n2, NODATA_HU, officeLi, ordered, p0, p1, partyLegend, pcol, person, ptg, rankOf, sbLink, seatBar, type SeatMark, subnav, titled, vbadge, vkv, vt, whys, windowed, worst } from './s-usa-kit.ts';

type Sub = 'main' | 'pres' | 'cong' | 'msr' | 'bud' | 'pol' | 'court' | 'rel';
const SUBS: readonly [Sub, string][] = [['main', 'Áttekintés'], ['pres', 'Elnök'], ['cong', 'Kongresszus'], ['msr', 'Ügyek'], ['bud', 'Költségvetés'], ['pol', 'Szakpolitika'], ['court', 'Bíróság'], ['rel', 'Tagállami viszony']];

export function tabFed(a: App): V {
  const q = a.v<Sub>('usa.fed', 'main'), cur = SUBS.some(([k]) => k === q) ? q : 'main', F: Record<Sub, (a: App) => Child> = { main, pres, cong, msr, bud, pol, court, rel };
  return h('div', { ref: topOf('fed|' + cur) }, subnav(a, 'usa.fed', SUBS, cur, 'A szövetségi szint részei'), h('div', { key: 'fed-' + cur }, F[cur](a)));
}

// ================================================================ áttekintés
function main(a: App): Child {
  const w = a.w!, o = US.overview(w), all = [...o.house, ...o.senate, ...o.legSeats, ...o.mayors].map((x) => x.p), imp = US.impeachment(w);
  return [
    h('div', { class: 'stats duo' }, stat('Elnök pártja', ptg(a, o.control.pres), hbadge(o.pres.hb)), stat('Képviselőházi többség', o.control.h.length ? o.control.h.map((p) => ptg(a, p)) : 'nincs többség', badge(worst(o.house))), stat('Szenátusi többség', o.control.s.length ? o.control.s.map((p) => ptg(a, p)) : 'nincs többség', badge(worst(o.senate))), stat('Kormányzás', o.control.divided ? 'megosztott' : 'egységes', 'az elnök és a két kamara pártja szerint')),
    o.shutdown || o.crisis || imp ? h('div', { class: 'card', style: 'margin-top:14px' }, o.shutdown ? h('p', null, h('b', null, 'Leállás: '), 'nincs érvényes szövetségi finanszírozás. ', h('button', { type: 'button', class: 'lnk', onclick: () => a.set('usa.fed', 'bud') }, 'Részletek'), ' ', badge('sim')) : null, o.crisis ? h('p', null, h('b', null, 'Alkotmányos válság: '), o.crisis, ' ', badge('sim')) : null, imp ? h('p', null, h('b', null, 'Felelősségre vonás: '), `${imp.title}, ${imp.stg}. `, h('button', { type: 'button', class: 'lnk', onclick: () => a.set('usa.fed', 'rel') }, 'Részletek'), ' ', badge('sim')) : null) : null,
    sec('Ki mit irányít', partyLegend(a, all), seatBar(a, 'Képviselőház', o.house, { vac: o.vac.h, need: Math.floor(US.chamberBody(w, 'H').n / 2) + 1 }), seatBar(a, 'Szenátus', o.senate, { vac: o.vac.s, need: Math.floor(US.chamberBody(w, 'S').n / 2) + 1 }), seatBar(a, 'Legfelsőbb Bíróság, a kinevező elnök pártja szerint', o.court), seatBar(a, 'Kormányzók (50 tagállam)', o.gov), seatBar(a, 'Tagállami törvényhozási kamarák többsége', o.chambers), seatBar(a, 'Egységes tagállami kormányzás (a kormányzó és mindkét kamara)', o.tri), seatBar(a, 'Tagállami törvényhozási helyek', o.legSeats), seatBar(a, 'Nagyvárosi polgármesterek', o.mayors), note('A polgármesteri tisztség a városok többségében jogilag pártonkívüli; ilyenkor a sáv a betöltő nyilvántartott pártját mutatja, ha van.')),
    sec(titled('Pártok országos támogatottsága', badge(worst(o.support.map((x) => x.x)))), h('div', { class: 'bars' }, bars(o.support.slice(0, 6).map((x) => ({ name: ptg(a, x.p), color: pbg(a, x.p), v: x.x.v ?? 0, val: vt(x.x, p1) })), Math.max(0.5, ...o.support.map((x) => x.x.v ?? 0)))), note('A várható szavazatarány névtelen jelöltekkel, országos összesítésben; nem közvélemény-kutatás.')),
    sec(titled('Közelgő választások', badge(US.DATE_BASIS)), o.next.map((x) => kv(x.hu, day(x.d), x.n !== undefined ? `${num(x.n)} tisztség` : undefined)), h('div', { class: 'acts' }, btn('Választási naptár', () => goUs(a, 'elect', { 'usa.el': 'cal' }), { small: true }))),
    sec('Jelentős események', o.news.length ? h('div', { class: 'list' }, o.news.slice(0, 8).map((e, i) => h('div', { key: `${e.d}-${i}`, class: 'li' }, h('span', { class: 'm' }, h('b', null, e.t), h('small', null, `${day(e.d)} · ${e.kHu} · ${e.srcHu}`), whys(e.why))))) : empty('A kezdőnap óta még nem történt jelentős esemény.'), h('div', { class: 'acts' }, btn('Teljes napló', () => goUs(a, 'log'), { small: true }))),
  ];
}

// ================================================================ elnök és kormány
function pres(a: App): Child {
  const w = a.w!, P = US.presidency(w), H = P.history, t0 = H.length ? H[0].d : 0, S = [{ name: 'Az elnöki hivatal megítélése', color: 'var(--fill)', v: H.map((x) => x.ap) }];
  const off = (r: US.OfficeRow, label: string): Child => [officeLi(a, r, { title: label }), kv('Megbízatás', r.until ? `${r.since ? day(r.since) + ' – ' : ''}${day(r.until)}` : NODATA_HU, r.served ? `${r.served}. ciklus` : undefined), r.next ? kv('Megválasztott utód', person(a, r.next.h), [ptg(a, r.next.p), ` · ${day(r.next.d)} · `, hbadge(r.next.hb)]) : null];
  return [
    sec('Elnök', off(P.pres, P.pres.title), kv('A hivatal állapota', P.stateHu, hbadge(P.pres.hb)), P.adm ? kv('A kormányzat kezdete', day(P.adm.d), ptg(a, P.adm.p)) : null, vkv('Egy ciklus hossza', P.pres.term, (v) => `${n0(v)} év`), vkv('Cikluskorlát', P.pres.limit, (v) => (v ? `${n0(v)} ciklus` : 'nincs')), P.pres.nextEl ? kv('Következő elnökválasztás', day(P.pres.nextEl), badge(US.DATE_BASIS)) : null),
    sec('Alelnök', off(P.vp, P.vp.title)),
    sec('Az elnöki hivatal megítélése a szimulációban', h('div', { class: 'stats' }, stat('Megítélés', P.approval.v === null ? '–' : `${num(P.approval.v, 1)} pont`, vbadge(P.approval)), stat('A törvényhozási út akadályozottsága', vt(P.blockage, p0), vbadge(P.blockage))), note(P.approvalNote), sbLink(a, 'mood'),
      H.length > 2 ? fig(a, 'ap', titled('A megítélés havonta', badge('sim')), { chart: lineChart({ series: S, from: t0, unit: ' pont' }), table: seriesTable(S, t0, 1, ' pont') }) : note('A megítélés idősora az első szimulált hónapok után jelenik meg.'),
      h('h4', { class: 'uh4' }, 'Miből áll össze ', badge(worst(P.parts.map((x) => x.x)))), h('div', null, P.parts.map((r) => deltaRow(r.hu, r.x.v ?? 0, 20))), note('A tényezők hatása pontban; a sáv a nullától balra csökkenti, jobbra növeli a megítélést.')),
    P.programme ? sec(titled('Az elnöki hivatal programja', badge(worst(P.programme.map((x) => x.x)))), P.programme.map((x, i) => axisRow(x.axis, AXIS_ENDS[i], x.x, undefined, '', false)), note(`0–1 skála. ${P.programme[0]?.x.note ? P.programme[0].x.note.charAt(0).toUpperCase() + P.programme[0].x.note.slice(1) + '.' : ''}`)) : null,
    sec('Kormány', h('p', { class: 'note' }, `A posztok száma: ${P.cabinetHu}.`), h('div', { class: 'list' }, P.cabinet.map((c) => h('div', { key: c.k, class: 'li uof' }, h('span', { class: 'm' }, h('small', null, c.hu), h('b', null, person(a, c.h)), h('small', null, h('span', { class: 'pc' }, hbadge(c.hb)), c.doc ? h('span', { class: 'pc' }, c.doc) : null, c.rejected ? h('span', { class: 'pc' }, `elutasított jelöltek száma: ${c.rejected}`) : null)), h('span', { class: 'e' }, h('b', null, c.sttHu), c.since ? `${day(c.since)} óta` : ''))))),
    sec(titled('Az elnöki tisztség utódlási rendje', badge('doc')), h('ol', { class: 'ul' }, windowed(a, 'succ', P.succession, 6, (x) => h('li', { key: x.of }, `${x.title}: `, person(a, x.h), ' ', hbadge(x.hb), x.seat ? h('small', { class: 'dimt' }, ` ${x.seat}`) : null)))),
    sec('Elnöki rendeletek', P.orders.length ? h('div', { class: 'list' }, windowed(a, 'ord', P.orders, 8, (o) => h('div', { key: o.n, class: 'li' }, h('span', { class: 'm' }, h('b', null, `${o.n}. rendelet: ${o.domHu}`), h('small', null, `${day(o.d)} · a szövetségi szabályozás ${n2(o.from)} → ${n2(o.to)} · ${o.note}`), h('small', null, ptg(a, o.p), ' ', badge(o.b)))))) : empty('A szimulációban még nem született elnöki rendelet.')),
  ];
}
/** Előjeles tényező egy nullától induló, kétirányú sávon. */
function deltaRow(name: string, v: number, max: number): V { const k = Math.min(1, Math.abs(v) / max) * 50; return h('div', { class: 'mrow udl', key: name }, h('span', null, name), h('div', { class: 'udt', 'aria-hidden': 'true' }, h('i', { style: `${v < 0 ? 'right' : 'left'}:50%;width:${k}%` })), h('b', null, `${v > 0 ? '+' : ''}${num(v, 1)}`)); }

// ================================================================ Kongresszus
const MARKS = new WeakMap<ChamberBody, Map<string, SeatMark[]>>();
const curOrder = (a: App, id: string): { id: string; n: string }[] => [...(US.partySheet(a.w!, id)?.currents ?? [])].filter((c) => c.end === undefined).sort((x, y) => (x.main.v ?? 0.5) - (y.main.v ?? 0.5) || (x.id < y.id ? -1 : 1));
/** Az ülésrend jelei: a pártok a programjuk sorrendjében; az áramlatnézetben a kitalált tagok áramlatonként, a valós tagok gyűrűvel (nincs áramlathoz sorolva). */
function seatMarks(a: App, B: ChamberBody, mode: 'p' | 'c'): SeatMark[] {
  let m = MARKS.get(B); if (!m) MARKS.set(B, (m = new Map())); const k = mode + a.theme, hit = m.get(k); if (hit) return hit;
  const w = a.w!, us = w.us!, r = rankOf(w), tags = new Map<string, PartyTag>(), cur = new Map<string, { id: string; n: string }[]>(), tag = (p: string): PartyTag => { let t = tags.get(p); if (!t) tags.set(p, (t = US.partyTag(us, p))); return t; }, cs = (p: string): { id: string; n: string }[] => { let c = cur.get(p); if (!c) cur.set(p, (c = curOrder(a, p))); return c; };
  const paper = a.theme === 'dark' ? '#12161d' : '#ffffff', key = (s: US.HemiSeat): number => { const base = s.vac ? 0.5 : r(s.p); const j = s.cu ? cs(s.p).findIndex((c) => c.id === s.cu) : -1; return base * 1000 + (mode === 'c' ? (j < 0 ? 0.9 : j / 20) : 0); };
  const out = [...B.seats].sort((x, y) => key(x) - key(y) || (x.p < y.p ? -1 : x.p > y.p ? 1 : 0) || (x.of < y.of ? -1 : 1)).map((s): SeatMark => {
    const T = US.titleOf(us, s.of); if (s.vac) return { col: '#8a8f98', vac: 1, tip: `${T}: betöltetlen` }; const p = tag(s.p), h0 = US.personRef(us, s.h), who = `${T}: ${h0.n}${h0.tag ? ` (${h0.tag})` : ''}, ${p.n}`;
    const alt = minor(p) ? { alt: 1 as const } : {}; if (mode === 'p') return { col: pcol(a, p.col), ...alt, tip: who }; if (s.real) return { col: mix(pcol(a, p.col), paper, 0.6), ring: 1, tip: `${who}; valós tag, nincs áramlathoz sorolva` };
    const L = cs(s.p), j = s.cu ? L.findIndex((c) => c.id === s.cu) : -1; if (j < 0) return { col: pcol(a, p.col), ...alt, tip: `${who}; nincs nyilvántartott áramlata` }; const q = curFill(a, p, s.cu!); return { col: q.c, ...(q.pat === 'flat' ? {} : { alt: 1 as const }), tip: `${who}; ${L[j].n}` };
  }); m.set(k, out); return out;
}
function cong(a: App): Child {
  const w = a.w!, C = US.congress(w), ch = a.v<'H' | 'S'>('usa.ch', 'H'), B = ch === 'H' ? C.h : C.s, mode = a.v<'p' | 'c'>('usa.hm', 'p'), T = a.v('usa.t.hemi', false), order = ordered(w, B.by), curRows = order.flatMap((x) => { const L = curOrder(a, x.p.id); return B.cur.filter((c) => c.p.id === x.p.id).map((c) => ({ ...c, i: L.findIndex((q) => q.n === c.cu), id: L.find((q) => q.n === c.cu)?.id ?? '' })).sort((p, q) => p.i - q.i); });
  return [
    h('p', { class: 'note' }, `${C.no}. Kongresszus, ${day(C.from)} óta. ${C.unified ? 'Egységes kormányzás.' : 'Megosztott kormányzás.'} Következő rendes választás: ${day(C.next)}`),
    h('div', { class: 'fr ufr' }, seg([['H', `Képviselőház (${C.h.n})`], ['S', `Szenátus (${C.s.n})`]], ch, (x) => a.set('usa.ch', x), 'Kamara'), seg([['p', 'Pártok'], ['c', 'Áramlatok']], mode, (x) => a.set('usa.hm', x), 'Az ülésrend színezése')),
    h('figure', { class: 'fig', key: ch + mode }, h('figcaption', null, h('span', null, B.hu, ' ', hbadge(B.b)), h('button', { type: 'button', class: 'lnk', onclick: () => a.set('usa.t.hemi', !T) }, T ? 'Diagram' : 'Táblázat')),
      T ? table({ head: mode === 'p' ? ['Párt', 'Helyek', 'Eredet'] : ['Párt és áramlat', 'Kitalált tagok'], rows: mode === 'p' ? [...order.map((x) => [ptg(a, x.p), num(x.n), badge(x.b)]), ...(B.vac ? [['betöltetlen', num(B.vac), '–']] : [])] : [...curRows.map((c) => [h('span', null, ptg(a, c.p, true), `: ${c.cu}`), num(c.n)]), ['valós tagok (nincs áramlathoz sorolva)', num(B.real)]] })
        : hemi(seatMarks(a, B, mode), String(B.n), `többség: ${B.maj}`, `${B.hu}: ${order.map((x) => `${nameT(x.p)} ${x.n}`).join(', ')}${B.vac ? `, betöltetlen ${B.vac}` : ''}`),
      mode === 'p' ? h('div', { class: 'leg sq uleg' }, order.map((x) => h('span', { key: x.p.id }, h('i', { class: 'dot', style: `background:${pbg(a, x.p)}` }), `${nameT(x.p)}: ${x.n}`)), B.vac ? h('span', { key: 'v' }, h('i', { class: 'dot hol' }), `betöltetlen: ${B.vac}`) : null)
        : h('div', { class: 'leg sq uleg' }, curRows.map((c) => h('span', { key: c.p.id + c.cu }, h('i', { class: 'dot', style: `background:${fillBg(curFill(a, c.p, c.id))}` }), `${c.p.s}: ${c.cu}: ${c.n}`)), B.real ? h('span', { key: 'r' }, h('i', { class: 'dot rgd' }), `valós tag, nincs áramlathoz sorolva: ${B.real}`) : null),
      mode === 'c' ? note('Áramlata csak kitalált képviselőnek van (szimuláció). Az áramlatok neve általános modellnév. Valós tagnál a halvány kitöltés a pártja, a szürke gyűrű a besorolás hiányát jelzi.') : null),
    h('div', { class: 'acts' }, btn('A tagok névsora', () => goUs(a, 'ppl', { 'usa.person': '', 'usa.p.k': ch, 'usa.p.from': 0 }), { small: true })),
    sec('Többség', kv('Irányító párt vagy frakció', B.ctl.length ? B.ctl.map((p, i) => [i ? ' ' : '', ptg(a, p)]) : 'nincs többség'), kv('Frakciók a csatlakozott függetlenekkel', B.caucus.map((x) => `${x.p.s} ${x.n}`).join(' · '), badge(worst(B.caucus))), vkv('A középső tag számított állása (0 bal – 1 jobb)', B.median, n2), B.pivot ? vkv('A vita lezárásához szükséges tag számított állása', B.pivot, n2) : null, note('A számított állás modellérték: a valós tag a pártja mediánjával számít, nem a saját álláspontjával.')),
    sec('Vezetők', h('div', { class: 'list' }, B.leaders.map((l) => h('div', { key: l.k, class: 'li uof' }, h('span', { class: 'm' }, h('small', null, l.hu), h('b', null, person(a, l.h)), h('small', null, l.p.id === '?' ? null : h('span', { class: 'pc' }, ptg(a, l.p)), h('span', { class: 'pc' }, l.byHu))))))),
    sec('Bizottságok', US.committeeList(w).some((c) => c.ch === ch) ? windowed(a, 'com' + ch, US.committeeList(w).filter((c) => c.ch === ch), 8, (c) => fold(a, 'com' + c.k, [h('b', null, c.hu), h('small', null, `elnök: ${nameT(c.chair) || 'betöltetlen'} · a kisebbség rangidős tagja: ${nameT(c.rank) || 'betöltetlen'} `, rosterBadge(a, c.k))], () => committee(a, c.k), `${c.r[0]}:${c.r[1]}`)) : empty(NODATA_HU), note('A kiírt arány a többség és a kisebbség helyeinek száma.')),
    C.stats.length ? sec(titled('A Kongresszusok mérlege', badge('sim')), table({ head: ['Kongresszus', 'Kormányzás', 'Benyújtott', 'Törvény', 'Vétó', 'Felülbírált', 'Elakadt'], rows: [...C.stats].reverse().slice(0, 20).map((s) => [`${s.no}.`, s.unified ? 'egységes' : 'megosztott', num(s.filed), num(s.laws), num(s.vetoes), num(s.overridden), num(s.stalled)]) }), note(`Elakadtnak a ${C.stall} napja nem mozduló ügy számít. Csak a modellben követett ügyek.`)) : null,
    C.delegates.length && ch === 'H' ? sec('Szavazati jog nélküli küldöttek', h('div', { class: 'list' }, C.delegates.map((d) => officeLi(a, d)))) : null,
  ];
}
/** Egy bizottság névsorának eredete egyetlen jelben: dokumentált, vetítés a korábbi névsorból, vagy szimulált tagot is tartalmaz. */
function rosterBadge(a: App, k: string): V | null { const by = new Set(US.committeeSheet(a.w!, k)?.sides.flatMap((s) => s.m.map((m) => m.by)) ?? []); return !by.size ? null : by.has('sim') ? badge('sim') : by.has('pend') ? h('span', { class: 'ub' }, 'vetítés') : badge('doc'); }
function committee(a: App, k: string): Child {
  const c = US.committeeSheet(a.w!, k); if (!c) return empty(NODATA_HU);
  return [h('p', { class: 'note' }, c.en), c.sides.map((s, i) => { const by = [...new Set(s.m.map((m) => m.byHu))]; return h('div', { key: i }, h('h4', { class: 'uh4' }, `${s.hu.charAt(0).toUpperCase()}${s.hu.slice(1)} (${s.m.length + s.free} hely)`, s.p ? [' ', ptg(a, s.p)] : null), h('div', { class: 'ucm' }, s.m.map((m) => h('div', { key: m.h.id }, h('span', { class: 'rk' }, `${m.n}.`), h('span', null, person(a, m.h), h('small', null, [m.st >= 0 ? US.stateName(m.st) : '', m.p.s, m.post ?? '', m.cu ?? ''].filter((x) => x).join(' · '), by.length > 1 ? ` · ${m.by === 'doc' ? 'dokumentált' : m.by === 'pend' ? 'vetítés' : 'szimuláció'}` : ''))))), s.free ? h('p', { class: 'note' }, `${s.free} hely betöltője nem követett.`) : null, by.length ? h('p', { class: 'note' }, by.length === 1 ? `Eredet: ${by[0]}.` : `Eredet: ${by.join('; ')}.`) : null); })];
}

// ================================================================ ügyek
function msr(a: App): Child {
  const w = a.w!, done = a.v('usa.m.done', false), k = a.v<string>('usa.m.k', ''), d = a.v<string>('usa.m.d', ''), L = US.measures(w, { done, ...(k ? { k: k as MeasureView['k'] } : {}), ...(d ? { dom: Number(d) } : {}) }), dom = US.federalPolicy(w), any = done ? US.congress(w).closed : US.congress(w).live;
  return [
    h('div', { class: 'fr ufr' }, seg([['0', 'Folyamatban'], ['1', 'Lezárt']], done ? '1' : '0', (v) => a.set('usa.m.done', v === '1'), 'Állapot'), select(k, [['', 'Minden ügyfajta'], ...Object.entries(US.MEASURE_KIND_HU)], (v) => a.set('usa.m.k', v), 'Ügyfajta'), select(d, [['', 'Minden terület'], ...dom.map((x): [string, string] => [String(x.dom), x.hu])], (v) => a.set('usa.m.d', v), 'Szakpolitikai terület')),
    note('Kongresszusi ügyek a szimulációban ', badge('sim'), '. A dokumentált kezdőállapotban nincs követett ügy.'),
    L.length ? h('div', { class: 'list' }, windowed(a, 'msr', L, 30, (m) => fold(a, 'm' + m.id, [h('b', null, m.t), h('small', null, `${m.kHu}${m.domHu ? ` · ${m.domHu}` : ''}`), h('small', null, ptg(a, m.by), m.cu ? ` · ${m.cu}` : '')], () => measure(a, m), m.st === 'done' ? [h('b', null, m.resHu ?? 'lezárva'), m.d1 ? day(m.d1) : ''] : [h('b', null, m.stHu), `határidő: ${day(m.due)}`]))) : empty(any ? 'A szűrésnek egy ügy sem felel meg.' : done ? 'Még nincs lezárt ügy a szimulációban.' : 'Most nincs folyamatban lévő ügy.'),
    L.some((m) => m.votes.length) ? note(US.VOTE_NOTE) : null,
  ];
}
/** Az ügy útja: a hátralévő szakaszok csak a szokásos sorrendet mutatják. */
const WAY: readonly MeasureView['st'][] = ['com', 'hf', 'cl', 'sf', 'conf', 'pres'];
function measure(a: App, m: MeasureView): Child {
  const i = WAY.indexOf(m.st);
  return [
    m.st !== 'done' && m.k !== 'nom' && i >= 0 ? h('div', { class: 'stages', role: 'img', 'aria-label': `Szakasz: ${m.stHu}` }, WAY.map((s, j) => h('i', { key: s, class: j <= i ? 'on' : '', title: US.MEASURE_STAGE_HU[s] }))) : null,
    kv('Kezdete', day(m.d0), m.ch === 'H' ? 'Képviselőház' : 'Szenátus'), m.nom ? kv(m.nom.title, person(a, m.nom.h)) : null, m.rule ? kv(m.rule.hu, m.rule.v) : null, m.to !== undefined ? kv('A szabályozás állása (0 bal – 1 jobb)', m.from !== undefined ? `${n2(m.from)} → ${n2(m.to)}` : `javasolt: ${n2(m.to)}`) : null,
    m.votes.map((v) => h('div', { key: v.k, class: 'uvt' }, h('h4', { class: 'uh4' }, `${v.hu}: ${v.yes} igen, ${v.no} nem`), table({ head: ['Csoport', 'Igen', 'Nem'], rows: v.rows.map((r) => [ptg(a, r.g), num(r.yes), num(r.no)]) }))),
    whys(m.why), whys(m.fx, 'Következmény'),
  ];
}

// ================================================================ költségvetés
function bud(a: App): Child {
  const w = a.w!, B = US.budget(w), all = [...B.past, ...B.hist.filter((x) => x.b === 'sim')], mx = Math.max(10, ...all.map((x) => x.days)), T = a.v('usa.t.shut', false), cb = common(B.rows.map((r) => r.x));
  return [
    sec('A finanszírozás állapota', h('div', { class: 'stats' }, stat(`${B.fy}. pénzügyi év`, B.sttHu), stat('Érvényes eddig', vt(B.until, day), vbadge(B.until)), B.shut ? stat('Leállás', `${B.shut.days} nap`, `${B.shut.hu}, ${day(B.shut.from)} óta`) : null)),
    sec(titled('Szövetségi költségvetés a GDP arányában', cb ? badge(cb) : null), B.rows.map((r) => { const l = r.hu.charAt(0).toUpperCase() + r.hu.slice(1); return cb ? kv(l, vt(r.x, p1)) : vkv(l, r.x, p1); }), B.debtDay ? kv('A plafon elérése', day(B.debtDay), [B.debtHu, ' ', badge(US.DATE_BASIS)]) : kv('A plafon alkalmazása', 'felfüggesztve', badge('sim')), B.debtCrisis ? kv('Adósságplafon-válság', `${day(B.debtCrisis.from)} óta`, badge('sim')) : null),
    sec('Kormányzati leállások pénzügyi évenként', h('figure', { class: 'fig' }, h('figcaption', null, h('span', null, 'Leállási napok'), h('button', { type: 'button', class: 'lnk', onclick: () => a.set('usa.t.shut', !T) }, T ? 'Diagram' : 'Táblázat')),
      T ? table({ head: ['Pénzügyi év', 'Napok', 'Eredet'], rows: all.map((x) => [String(x.fy), num(x.days), badge(x.b)]) }) : (['doc', 'sim'] as const).map((b) => { const l = all.filter((x) => x.b === b); return h('div', { key: b }, h('h4', { class: 'uh4' }, b === 'doc' ? 'Dokumentált évek ' : 'Szimulált évek ', badge(b)), l.length ? l.map((x) => h('div', { class: 'mrow', key: x.fy }, h('span', null, String(x.fy)), h('div', { class: 'meter' }, h('i', { style: `width:${(100 * x.days) / mx}%` })), h('b', null, `${num(x.days)} nap`))) : h('p', { class: 'note' }, b === 'sim' ? 'A szimulációban még nem volt leállás.' : NODATA_HU)); })), note('Csak azok az évek szerepelnek, amelyekben volt leállás.')),
  ];
}

// ================================================================ szakpolitika
function pol(a: App): Child {
  const L = US.federalPolicy(a.w!), cf = common(L.map((x) => x.fed)), cp = common(L.map((x) => x.pub)), T = a.v('usa.t.pol', false);
  return [h('figure', { class: 'fig' }, h('figcaption', null, h('span', null, 'Szövetségi szabályozás és közvélemény'), h('button', { type: 'button', class: 'lnk', onclick: () => a.set('usa.t.pol', !T) }, T ? 'Diagram' : 'Táblázat')),
    h('div', { class: 'leg uleg' }, h('span', null, h('i', { class: 'pdot' }), 'a szövetségi szabályozás állása ', cf ? badge(cf) : null), h('span', null, h('i', { class: 'ptick' }), 'a közvélemény állása ', cp ? badge(cp) : null)),
    T ? table({ head: ['Terület', 'Szabályozás', 'Közvélemény', 'Szövetségi hatáskör', 'Tagállamok szórása'], rows: L.map((x) => [x.hu, h('span', null, vt(x.fed, n2), ' ', cf ? null : vbadge(x.fed)), vt(x.pub, n2), h('span', null, vt(x.power, p0), ' ', vbadge(x.power)), h('span', null, vt(x.spread, n2), ' ', vbadge(x.spread))]) }) : L.map((x) => axisRow(x.hu, [x.lo, x.hi], x.fed, x.pub, 'közvélemény', !cf))),
  note('0–1 skála: a bal oldali vég az egyik, a jobb oldali a másik irányt jelenti; a felirat mondja meg, melyiket. A dokumentált jogszabályokat a modell egyetlen számba sűríti.'), h('div', { class: 'acts' }, btn('Hatásköri mérleg', () => a.set('usa.fed', 'rel'), { small: true }))];
}

// ================================================================ Legfelsőbb Bíróság
function court(a: App): Child {
  const C = US.court(a.w!);
  return [
    C.note ? h('div', { class: 'card' }, h('p', null, C.note.charAt(0).toUpperCase() + C.note.slice(1) + '.')) : null,
    sec('Összetétel a kinevező elnök pártja szerint', partyLegend(a, C.by.map((x) => x.p)), seatBar(a, `${C.size} hely`, C.by, { total: C.size }), kv('Megbízatás', C.tenure ? `${C.tenure} év` : 'határozatlan idejű'), vkv('A bíróság közbizalma a modellben', C.trust, p0)),
    C.vacancies.length ? sec('Üres helyek', C.vacancies.map((v) => kv(v.title, `${num(v.days)} napja`, v.tries ? `sikertelen jelölések: ${v.tries}` : undefined))) : null,
    sec('Bírák', h('div', { class: 'list' }, C.justices.map((j) => h('div', { key: j.of, class: 'li uof' }, h('span', { class: 'm' }, h('small', null, j.title), h('b', null, person(a, j.h)), h('small', null, h('span', { class: 'pc' }, hbadge(j.hb)), j.doc ? h('span', { class: 'pc' }, j.doc) : null)), h('span', { class: 'e' }, h('span', { title: 'a kinevező elnök pártja' }, 'kinevező:\u00a0 ', ptg(a, j.by, true)), j.h.id ? h('small', { style: 'display:block' }, `${day(j.since)} óta`) : null))))),
    sec('Napirenden', C.docket.length ? h('div', { class: 'list' }, C.docket.map((c) => h('div', { key: c.id, class: 'li' }, h('span', { class: 'm' }, h('b', null, c.t), h('small', null, `${c.kHu}${c.domHu ? ` · ${c.domHu}` : ''}${c.from ? ` · ${c.from}` : ''} `, badge('sim')), whys(c.why)), h('span', { class: 'e' }, 'döntés várható', h('b', null, day(c.due)))))) : empty('Most nincs követett ügy a bíróság előtt.')),
    sec('Döntések', C.decisions.length ? windowed(a, 'dec', C.decisions, 12, (x) => fold(a, 'dec' + x.id, [h('b', null, x.t), h('small', null, `${x.kHu} · `, badge('sim'))], () => [x.v ? kv('Szavazatarány', `${x.v[0]}:${x.v[1]}`, badge('sim')) : null, whys(x.why), whys(x.fx, 'Következmény'), note(x.note.charAt(0).toUpperCase() + x.note.slice(1) + '.')], [h('b', null, x.outHu), day(x.d)])) : empty('A szimulációban még nem született követett döntés.')),
  ];
}

// ================================================================ szövetség és tagállamok
function rel(a: App): Child {
  const w = a.w!, F = US.fedState(w), imp = US.impeachment(w), st = (s: number, t: Child): V => h('button', { type: 'button', class: 'plk', onclick: () => goState(a, s) }, t), cb = common(F.conflicts.map((c) => c.x)), cp = common(F.power.map((p) => p.x));
  return [
    F.defiance ? h('div', { class: 'card hot' }, h('h4', null, 'Egy ítélet nyílt megtagadása ', badge('sim')), h('p', null, `${F.defiance.title}: `, person(a, F.defiance.h), `; ${F.defiance.domHu}, ${day(F.defiance.d0)} óta.`), whys(F.defiance.why)) : null,
    sec('Felelősségre vonás', imp ? [kv(imp.title, person(a, imp.h), badge('sim')), kv('Szakasz', imp.stg, `határidő: ${day(imp.due)}`), whys(imp.why)] : empty('Most nem folyik felelősségre vonási eljárás.')),
    sec(titled('A szövetségi hatáskör súlya területenként', cp ? badge(cp) : null), F.power.map((p) => h('div', { key: p.dom }, bar1(p.hu, p.x, 1, p0, !cp))), note('100%: a területet teljes egészében a szövetségi szint szabályozza; 0%: teljes egészében a tagállamok.')),
    sec(titled('A szövetségi kormánnyal leginkább ütköző tagállamok', cb ? badge(cb) : null), F.conflicts.length ? F.conflicts.map((c) => h('div', { key: c.st }, bar1(st(c.st, c.hu), c.x, 1, p0, !cb))) : empty('Még nincs mért ütközés.')),
    sec('Megtagadott közreműködés', F.disputes.length ? h('div', { class: 'list' }, windowed(a, 'dsp', F.disputes, 12, (d) => h('div', { key: `${d.st}-${d.domHu}`, class: 'li' }, h('span', { class: 'm' }, h('b', null, st(d.st, d.hu)), h('small', null, `${d.domHu} · `, badge('sim'), d.cond ? ` · ${day(d.cond)} óta a szövetségi támogatás feltételéhez kötve` : '')), h('span', { class: 'e' }, day(d.d0))))) : empty('Most egyetlen tagállam sem tagadja meg a közreműködést.')),
    sec('Perek', F.suits.length ? h('div', { class: 'list' }, F.suits.map((s, i) => h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, s.t), h('small', null, `${s.domHu}${s.n > 1 ? ` · ${s.n} tagállam részvételével` : ''} · `, badge('sim'), s.caseId ? ' · a Legfelsőbb Bíróság előtt' : '')), h('span', { class: 'e' }, 'döntés várható', h('b', null, day(s.due)))))) : empty('Most nincs folyamatban lévő per.')),
  ];
}
