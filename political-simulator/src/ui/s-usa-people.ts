/**
 * Az amerikai képernyő Politikusok füle: tisztségviselők böngészése és keresése, személykártya, pályaív, nemzedéki összesítés.
 * Valós személy kártyáján csak a dokumentált adatai, a kezdőnap előtt eldőlt változások vetítése és a választási eseményei állnak; szimulált tulajdonság, megítélés, áramlat soha.
 */
import type { App } from '../app/app.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, empty, field, kv, note, num, sec, select, stat } from './kit.ts';
import { bars, table } from './charts.ts';
import { ymd } from '../core/calendar.ts';
import * as US from '../usa/view.ts';
import { nameT } from '../usa/view.ts';
import { links } from '../usa/fiction-view.ts';
import { ridOf } from './s-usa-fic-logic.ts';
import type { CareerStep, OfficeRow, PersonCard } from '../usa/view.ts';
import { axisRow, AXIS_ENDS, badge, bar1, day, fig, goState, goUs, hbadge, n2, NODATA_HU, officeLi, p0, person, ptagOf, ptg, sbLink, subnav, titled, topOf, vkv } from './s-usa-kit.ts';

export function tabPeople(a: App): V {
  const id = a.v<string>('usa.person', ''), cur = a.v<string>('usa.pp', 'list') === 'gen' ? 'gen' : 'list';
  if (id) return h('div', { key: 'pc-' + id, ref: topOf('person|' + id) }, btn('Összes politikus', () => a.set('usa.person', ''), { small: true, kind: 'quiet', ico: 'left' }), card(a, id));
  return h('div', { key: 'pl', ref: topOf(`ppl|${cur}|${a.v('usa.p.from', 0)}`) }, subnav(a, 'usa.pp', [['list', 'Tisztségviselők'], ['gen', 'Nemzedékek']], cur, 'A politikusok részei'), h('div', { key: 'pp-' + cur }, cur === 'gen' ? gens(a) : browse(a)));
}

// ================================================================ böngészés
const KINDS: readonly OfficeRow['k'][] = ['P', 'VP', 'C', 'J', 'S', 'H', 'D', 'G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP', 'SU', 'SL', 'M', 'CC', 'CE', 'SH', 'DA', 'CB', 'SB'];
const PAGE = 60;
function browse(a: App): Child {
  const w = a.w!, q = a.v<string>('usa.p.q', ''), k = a.v<string>('usa.p.k', 'S'), st = a.v<string>('usa.p.st', ''), p = a.v<string>('usa.p.p', '*'), tag = a.v<string>('usa.p.t', '*'), from = a.v<number>('usa.p.from', 0), sel = (key: string) => (v: string): void => { a.ui['usa.p.from'] = 0; a.set(key, v); };
  const box = h('div', { class: 'fr ufr' }, field('Keresés név szerint', q, sel('usa.p.q'), { ph: 'legalább két betű', max: 40 }));
  if (q.trim().length >= 2) {
    const F = US.searchPeople(w, q, 40), more = st !== '' ? US.officials(w, { k: k as OfficeRow['k'], st: Number(st), q, n: 40 }) : null, seen = new Set(F.map((x) => x.h.id)), extra = more?.rows.filter((r) => r.h.id && !seen.has(r.h.id)) ?? [];
    return [box, F.length || extra.length ? h('div', { class: 'list' }, F.map((x) => h('div', { key: x.h.id, class: 'li uof' }, h('span', { class: 'm' }, h('small', null, x.title), h('b', null, person(a, x.h)), h('small', null, h('span', { class: 'pc' }, ptg(a, x.p)), x.of ? h('span', { class: 'pc' }, hbadge(US.officeBrief(w.us!, x.of)?.hb ?? 'none')) : null)))), extra.map((r) => officeLi(a, r))) : empty('Nincs ilyen nevű nyilvántartott személy.'),
      F.length >= 40 ? note('Csak az első 40 találat látszik; írj be több betűt.') : null, note('A keresés a név szerint nyilvántartott személyekre terjed ki. A tagállami törvényhozás és a helyi testületek többi kitalált tagja a tisztség és a tagállam kiválasztásával érhető el.')];
  }
  const R = US.officials(w, { k: k as OfficeRow['k'], ...(st !== '' ? { st: Number(st) } : {}), ...(p !== '*' ? { party: p } : {}), ...(tag !== '*' ? { tag: tag as 'valós' } : {}), from, n: PAGE });
  return [box, h('div', { class: 'fr ufr' }, select(k, KINDS.map((x): [string, string] => [x, US.OFFICE_KIND_HU[x]]), sel('usa.p.k'), 'Tisztség'), select(st, [['', 'Minden tagállam'], ...US.stateList(w).map((s): [string, string] => [String(s.st), s.hu]).sort((x, y) => x[1].localeCompare(y[1], 'hu'))], sel('usa.p.st'), 'Tagállam'), select(p, [['*', 'Minden párt'], ...US.parties(w).filter((x) => x.end === undefined).map((x): [string, string] => [x.p.id, nameT(x.p)]), ['', 'független'], ['~', 'pártonkívüli tisztség'], ['?', NODATA_HU]], sel('usa.p.p'), 'Párt'), select(tag, [['*', 'Valós és kitalált'], ['valós', 'csak valós személyek'], ['kitalált', 'csak kitalált személyek'], ['', 'betöltetlen vagy nem dokumentált']], sel('usa.p.t'), 'Személy')),
    R.need ? empty(R.need) : R.total ? [h('p', { class: 'note' }, `${num(R.total)} tisztség${R.total > PAGE ? `, ${num(from + 1)}–${num(Math.min(R.total, from + PAGE))}. sor` : ''}`), h('div', { class: 'list' }, R.rows.map((r) => officeLi(a, r, { end: r.since ? (r.yr ? `${ymd(r.since).y} óta` : `${day(r.since)} óta`) : r.vac !== undefined ? 'betöltetlen' : undefined }))),
      R.total > PAGE ? h('div', { class: 'acts' }, btn('Előző lap', () => a.set('usa.p.from', Math.max(0, from - PAGE)), { small: true, off: from === 0, ico: 'left' }), btn('Következő lap', () => a.set('usa.p.from', from + PAGE), { small: true, off: from + PAGE >= R.total })) : null] : empty('A szűrésnek egy tisztség sem felel meg.')];
}

// ================================================================ személykártya
const TRAIT_NOTE = 'A tulajdonságok 0–1 skálán a kitalált személy modellbeli jellemzői.';
function card(a: App, id: string): Child {
  const w = a.w!, c = US.personCard(w, id); if (!c) return empty('Ez a személy már nem szerepel a nyilvántartásban.'); const real = c.tag === 'valós', row = c.of ? US.officeRow(w, c.of) : null, path = US.careerPath(w, id);
  return [
    h('div', { class: 'uhead', style: 'margin-top:10px' }, h('div', null, h('h3', null, c.n), h('div', { class: 'pr' }, ptagOf(c), ptg(a, c.p)), h('small', null, c.label + '.'))),
    c.dead !== undefined ? kv('Elhunyt', day(c.dead), badge('sim')) : null,
    c.of ? sec('Jelenlegi tisztség', real || c.me ? null : sbLink(a, 'seat', { 'sb.s.of': c.of, 'sb.s.pid': '' }), kv(c.title, '', hbadge(c.hb)), kv('Megbízatás', c.until ? `${c.since ? day(c.since) + ' – ' : ''}${day(c.until)}` : c.since ? `${day(c.since)} óta` : NODATA_HU), row?.m ? vkv('A legutóbbi választás különbsége', row.m, (v) => `${num(Math.abs(v) * 100, 1)} pont`) : null, row?.nextEl ? kv('Következő választás', day(row.nextEl), badge(US.DATE_BASIS)) : null, c.next ? kv('Megválasztott utód', person(a, c.next.h), [day(c.next.d), ' ', hbadge(c.next.hb)]) : null, c.origin ? kv('Honnan érkezett', c.origin, badge('sim')) : null) : kv('Jelenlegi tisztség', 'nincs'),
    c.st >= 0 ? kv('Tagállam', h('button', { type: 'button', class: 'plk', onclick: () => goState(a, c.st) }, c.stHu)) : null,
    real ? null : [kv('Születési év', c.b ? String(c.b) : NODATA_HU, c.age !== undefined ? `${c.age} éves` : undefined), c.bg ? kv('A személy pártkötődése', ptg(a, c.bg), ['a tisztségétől független háttér ', badge('sim')]) : null, c.cu ? kv(c.bg ? 'Áramlata ebben a pártban' : 'Áramlat', c.cu, badge('sim')) : null, c.out !== undefined ? kv('Visszavonult', day(c.out), badge('sim')) : null],
    real && c.out !== undefined ? kv('Távozott hivatalából', day(c.out), badge('sim')) : null,
    c.fic ? ficBtn(a, id) : null,
    c.race ? h('div', { class: 'acts' }, btn('Folyamatban lévő versenye', () => goUs(a, 'elect', { 'usa.el': 'race', 'usa.race': c.race }), { small: true })) : null,
    sec('Pályaív', ladder(a, path, c, w.day), path.length ? h('div', { class: 'upath' }, path.map((s, i) => h('div', { key: i, class: s.b === 'doc' ? 'doc' : '' }, h('b', null, s.t), h('small', null, `${s.d === null ? 'kezdete nem dokumentált' : s.yr ? String(ymd(s.d).y) : day(s.d)}${s.to ? ` – ${day(s.to)}` : ''} · ${s.lvHu} szint `, hbadge(s.b))))) : empty(real ? NODATA_HU : 'Még nincs nyilvántartott állomása.'), c.lat ? note('Ennek a kitalált tisztségviselőnek a részletes pályáját a modell akkor rögzíti, amikor egy követett versenyben vagy tisztségben szerepel.') : null),
    real ? sec(titled('Dokumentált adatok', badge('doc')), h('div', { class: 'list' }, c.doc.map((d, i) => h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, d.t), d.src ? h('small', null, `forrás: ${d.src}${d.g ? ` (${US.GRADE_LABEL[d.g]})` : ''}`) : null))))) : profile(a, c),
    c.committees.length || c.committeeNote ? sec('Bizottságok', c.committees.length ? c.committees.map((x) => kv(x.hu, x.post ?? (x.side === 0 ? 'a többség tagja' : 'a kisebbség tagja'), x.byHu)) : note(c.committeeNote!.charAt(0).toUpperCase() + c.committeeNote!.slice(1) + '.')) : null,
    c.caucuses?.length ? sec(titled('Képviselőcsoport-tagság', badge('doc')), h('div', { class: 'list' }, c.caucuses.map((x) => h('div', { key: x.en, class: 'li' }, h('span', { class: 'm' }, h('b', null, x.hu), h('small', null, x.en), h('small', null, `${x.note}; forrás: ${x.src}`)))))) : null,
    c.voteview ? sec('Voteview-becslés', vkv('DW-NOMINATE, első dimenzió (−1 … +1)', c.voteview.x, (v) => num(v, 3)), note(c.voteview.label + '.'), c.voteview.series.length > 1 ? table({ head: ['Kongresszus', 'Érték'], rows: [...c.voteview.series].reverse().map((s) => [`${s.congress}.`, num(s.x, 3)]) }) : null, note(`Hivatkozás: ${c.voteview.cite}`)) : null,
  ];
}
/** A fiktív város lakójának saját lapjára vezető gomb. */
const ficBtn = (a: App, pid: string): Child => { const L = links(a.w!), i = ridOf(a.w!, pid); return L && i ? h('div', { class: 'acts' }, btn(`Lakói lapja: ${nameT({ n: L.n, fic: 1 })}`, () => goUs(a, 'fic', { 'fic.tab': 'res', 'fic.who': i }), { ico: 'town' })) : null; };
/** Kitalált személy modellbeli jellemzői. */
function profile(a: App, c: PersonCard): Child {
  const S = (v: number): US.Val => ({ v, b: 'sim' }); void a; return [
    c.fame !== undefined || c.ap !== undefined || c.q !== undefined ? sec(titled('A szimulációban', badge('sim')), h('div', { class: 'stats duo' }, c.fame !== undefined ? stat('Ismertség', p0(c.fame)) : null, c.ap !== undefined ? stat('Megítélés', `${num(c.ap, 0)} pont`) : null, c.q !== undefined ? stat('Jelölti erő', num(c.q, 2), '0: átlagos') : null, c.won !== undefined ? stat('Megnyert választás', num(c.won), `elvesztett: ${num(c.lost ?? 0)}`) : null), c.wc !== undefined ? kv('Kampánykassza (viszonyszám)', num(c.wc, 2)) : null, c.sc ? kv('Folyamatban lévő botrány súlya', num(c.sc, 2)) : null) : null,
    c.pos ? sec(titled('Saját irány', badge('sim')), c.pos.map((v, i) => axisRow(US.AXES_HU[i], AXIS_ENDS[i], S(v), undefined, '', false))) : null,
    c.sty ? sec(titled('Politikai stílus', badge('sim')), c.sty.map((v, i) => h('div', { key: i }, bar1(US.STYLES_HU[i], S(v), 1, n2, false)))) : null,
    c.traits?.length ? sec(titled('Tulajdonságok', badge('sim')), c.traits.map((v, i) => h('div', { key: i }, bar1(US.TRAITS_HU[i], S(v), 1, n2, false))), note(TRAIT_NOTE)) : null,
  ];
}
/** A pályalépcső fokai (office.ts: RUNG). */
const RUNGS: readonly string[] = ['helyi testület', 'helyi vezető', 'tagállami törvényhozó', 'tagállami tisztség', 'Képviselőház, kormány, bíróság', 'kormányzó, szenátor', 'elnök, alelnök'];
/** A hosszú lépcsőfoknév két sorba tördelve, hogy keskeny képernyőn se lógjon ki. */
const two = (s: string): string[] => { const i = s.indexOf(', '); return s.length > 22 && i > 0 ? [s.slice(0, i + 1), s.slice(i + 2)] : [s]; };
/** A pályaív rajza: vízszintesen az idő, függőlegesen a lépcsőfok; csak akkor, ha legalább két, ismert kezdetű hivatal van. A pontos adatok alatta, a listában állnak. */
function ladder(a: App, P: readonly CareerStep[], c: PersonCard, now: number): Child {
  const I = P.filter((s) => s.ev === 'in' && s.d !== null); if (I.length < 2) return null; void a;
  const used = [...new Set(I.map((s) => s.rung))].sort((x, y) => y - x), end = (s: CareerStep, i: number): number => s.to ?? P.find((q) => q.d !== null && q.d > s.d! && (q.ev === 'out' || q.ev === 'in'))?.d ?? (c.of && i === I.length - 1 ? now : s.d!), t0 = I[0].d!, t1 = Math.max(t0 + 366, ...I.map(end)), L = 172, W = 470, R = 32, X = (d: number): number => L + 6 + ((d - t0) / (t1 - t0)) * (W - L - 16), Y = (r: number): number => 18 + used.indexOf(r) * R, H = used.length * R + 20, y0 = ymd(t0).y, y1 = ymd(t1).y, k = Math.max(1, Math.ceil((y1 - y0) / 5)), ticks: number[] = []; for (let y = y0 + 1; y <= y1; y += k) ticks.push(y);
  return h('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ustep', role: 'img', 'aria-label': I.map((s) => `${ymd(s.d!).y}: ${s.t}`).join('; ') },
    used.map((r) => h('g', { key: 'r' + r }, h('line', { x1: L, x2: W, y1: Y(r), y2: Y(r), class: 'gr' }), two(RUNGS[r] ?? '').map((s, i, A) => h('text', { key: i, x: L - 8, y: Y(r) + (A.length > 1 ? (i ? 12 : -3) : 4), 'text-anchor': 'end', class: 'tk' }, s)))),
    ticks.map((y) => h('text', { key: 't' + y, x: Math.min(W - 18, X(Date.UTC(y, 0, 1) / 864e5)), y: H - 3, 'text-anchor': 'middle', class: 'tk' }, String(y))),
    I.map((s, i) => h('g', { key: i }, h('title', null, `${s.t}, ${day(s.d!)}`), end(s, i) > s.d! ? h('line', { x1: X(s.d!), x2: X(end(s, i)), y1: Y(s.rung), y2: Y(s.rung), stroke: 'var(--fill)', 'stroke-width': 4, 'stroke-linecap': 'round' }) : null, h('circle', { cx: X(s.d!), cy: Y(s.rung), r: 4.5, class: s.b === 'doc' ? 'd' : 's' }))));
}

// ================================================================ nemzedékek
function gens(a: App): Child {
  const G = US.generations(a.w!), mx = Math.max(1, ...G.decades.map((d) => d.n)), one = (id: string, t: Child, L: { hu: string; n: number }[]): Child => (L.length ? sec('', fig(a, id, t, { chart: h('div', { class: 'bars' }, bars(L.slice(0, 10).map((x) => ({ name: x.hu, color: 'var(--fill)', v: x.n, val: num(x.n) })), Math.max(1, ...L.map((x) => x.n)))), table: () => ({ head: ['Korábbi tisztség', 'Fő'], rows: L.map((x) => [x.hu, num(x.n)]) }) })) : null);
  return [
    note(G.note), kv('Valós betöltők a követett tisztségekben', num(G.realTotal), 'a szimuláció előrehaladtával fogy'),
    sec('Tisztségenként', h('div', { class: 'utight' }, table({ head: ['Tisztség', 'Hely', 'Valós', 'Üres', 'Születési év', 'Nincs adat'], rows: G.kinds.map((k) => [k.hu, num(k.n), num(k.real), num(k.vac), k.born.v === null ? '–' : `${Math.round(k.born.v)}${k.born.b === 'sim' ? ' (sz)' : ' (d)'}`, num(k.unknown)]) })), note('Születési év: az ismert adatok átlaga; (d) dokumentált adatokból, (sz) kitalált betöltők szimulált adataival együtt.')),
    G.decades.length ? sec('', fig(a, 'dec', h('span', null, 'Tisztségviselők születési évtized szerint ', badge(G.kinds.every((k) => k.born.b === 'doc' || k.born.b === 'none') ? 'doc' : 'sim')), { chart: h('div', { class: 'bars' }, bars(G.decades.map((d) => ({ name: `${d.dec}-es évek`, color: 'var(--fill)', v: d.n, val: num(d.n) })), mx)), table: () => ({ head: ['Évtized', 'Fő'], rows: G.decades.map((d) => [`${d.dec}-es évek`, num(d.n)]) }) })) : null,
    one('prior', h('span', null, 'A kitalált tisztségviselők legutóbbi korábbi tisztsége ', badge('sim')), G.prior), one('lorg', h('span', null, 'A szimulált tagállami törvényhozók eredete ', badge('sim')), G.legOrigin),
    G.prior.length ? null : note('A korábbi tisztségek összesítése az első szimulált választások után jelenik meg.'),
  ];
}

