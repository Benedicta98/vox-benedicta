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
import * as D from '../usa/data.ts';
import type { World } from '../world/types.ts';
import type { Station } from '../people/life.ts';
import { careerView, decade, personHead, personTab, personTabs, photoCredit } from './s-person.ts';
import { openNet } from './s-net.ts';
import { pct } from '../i18n/hungarian.ts';
import type { CareerStep, OfficeRow, PersonCard } from '../usa/view.ts';
import { axisRow, AXIS_ENDS, badge, bar1, day, fig, goState, goUs, hbadge, n2, NODATA_HU, officeLi, p0, person, ptg, sbLink, subnav, titled, topOf, vkv } from './s-usa-kit.ts';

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
/** A kártya ugyanaz a lap, mint a többi politikusé (s-person.ts): fejléc, négy fül, az elsőn az áttekintés. */
function card(a: App, id: string): Child {
  const w = a.w!, c = US.personCard(w, id); if (!c) return empty('Ez a személy már nem szerepel a nyilvántartásban.'); const real = c.tag === 'valós', row = c.of ? US.officeRow(w, c.of) : null, path = US.careerPath(w, id), cur = personTab(a, 'u|' + c.id), q = real ? D.realAt(D.realByKey(c.id.slice(1)))?.wikidata : undefined;
  const head = personHead({ name: c.n, q, real, color: c.p.col, title: nameT(c) + (c.me ? ' (te)' : ''), role: c.of ? c.title : 'Jelenleg nem tölt be tisztséget', party: ptg(a, c.p), label: c.label + '.', born: c.b ? [`született: ${c.b}`, c.age !== undefined ? ` (${c.age} éves)` : ''] : 'születési év: nincs adat' });
  const res = US.results(w, { n: 9999 }).filter((r) => r.w.id === c.id), body = (): Child => cur === 'car' ? careerTab(a, c, path, real) : cur === 'pol' ? politTab(a, c, res, real) : cur === 'rel' ? tiesTab(a, c, real) : [
    c.dead !== undefined ? kv('Elhunyt', day(c.dead), badge('sim')) : null,
    c.of ? sec('Jelenlegi tisztség', real || c.me ? null : sbLink(a, 'seat', { 'sb.s.of': c.of, 'sb.s.pid': '' }), kv(c.title, '', hbadge(c.hb)), kv('Megbízatás', c.until ? `${c.since ? day(c.since) + ' – ' : ''}${day(c.until)}` : c.since ? `${day(c.since)} óta` : NODATA_HU), row?.m ? vkv('A legutóbbi választás különbsége', row.m, (v) => `${num(Math.abs(v) * 100, 1)} pont`) : null, row?.nextEl ? kv('Következő választás', day(row.nextEl), badge(US.DATE_BASIS)) : null, c.next ? kv('Megválasztott utód', person(a, c.next.h), [day(c.next.d), ' ', hbadge(c.next.hb)]) : null) : kv('Jelenlegi tisztség', 'nincs'),
    c.st >= 0 ? kv('Tagállam', h('button', { type: 'button', class: 'plk', onclick: () => goState(a, c.st) }, c.stHu)) : null,
    real ? null : [c.cu ? kv(c.bg ? 'Áramlata ebben a pártban' : 'Áramlat', c.cu, badge('sim')) : null, c.out !== undefined ? kv('Visszavonult', day(c.out), badge('sim')) : null],
    real && c.out !== undefined ? kv('Távozott hivatalából', day(c.out), badge('sim')) : null,
    c.fic ? ficBtn(a, id) : null,
    c.race ? h('div', { class: 'acts' }, btn('Folyamatban lévő versenye', () => goUs(a, 'elect', { 'usa.el': 'race', 'usa.race': c.race }), { small: true })) : null,
    real ? null : numbers(c), careerView(w, usStations(w, c, path), undefined, (_k, lane) => RUNGS[Number(lane)] ?? ''),
    c.voteview ? sec('Voteview-becslés', vkv('DW-NOMINATE, első dimenzió (−1 … +1)', c.voteview.x, (v) => num(v, 3)), note(`${c.voteview.label}. Hivatkozás: ${c.voteview.cite}`)) : null, photoCredit(q),
  ];
  return [head, h('div', { class: 'ptabs' }, personTabs(a, cur)), h('div', { key: cur }, body())];
}
/** A pálya állomásai a közös idővonalhoz: a dokumentált megbízatás a kezdőnapig tart, a folytatása és a szimulált állomás szimuláció. Sávonként a pályalépcső egy foka. */
function usStations(w: World, c: PersonCard, P: readonly CareerStep[]): Station[] {
  /* ugyanaz a hivatalba lépés kétszer is szerepelhet: dokumentált megbízatásként és megválasztásként */
  const I = P.filter((s) => s.ev === 'in' && s.d !== null).filter((s, i, A) => !A.slice(0, i).some((q) => q.rung === s.rung && Math.abs(q.d! - s.d!) < 30)), o: Station[] = [];
  I.forEach((s, i) => {
    const e = s.to ?? P.find((q) => q.d !== null && q.d > s.d! && (q.ev === 'out' || q.ev === 'in'))?.d ?? (c.of && i === I.length - 1 ? w.day : null), now = (e === null || e >= w.day) && !!c.of && i === I.length - 1, end = e === null ? null : Math.min(e, w.day), B = { k: 'oth' as const, lane: String(s.rung), t: s.t, ...(s.yr ? { y: true } : {}) };
    if (s.b !== 'sim' && s.d! < w.start) { const cut = end === null || end > w.start; o.push({ ...B, from: s.d, to: cut ? w.start : end, now: false, src: 'doc', ...(cut ? { open: true } : {}) }); if (cut && end !== null) o.push({ ...B, from: w.start, held: true, to: now ? null : end, now, src: 'sim' }); } else if (s.d! <= w.day) o.push({ ...B, from: s.d, to: now ? null : end, now, src: 'sim' });
  }); return o;
}
function careerTab(a: App, c: PersonCard, path: readonly CareerStep[], real: boolean): Child {
  return [sec('Tisztségek és pályaállomások', path.length ? h('div', { class: 'upath' }, [...path].reverse().map((s, i) => h('div', { key: i, class: s.b === 'doc' ? 'doc' : '' }, h('b', null, s.t), h('small', null, `${s.d === null ? 'kezdete nem dokumentált' : s.yr ? String(ymd(s.d).y) : day(s.d)}${s.to ? ` – ${day(s.to)}` : ''} · ${s.lvHu} szint `, hbadge(s.b))))) : empty(real ? NODATA_HU : 'Még nincs nyilvántartott állomása.'), c.lat ? note('Ennek a kitalált tisztségviselőnek a részletes pályáját a modell akkor rögzíti, amikor egy követett versenyben vagy tisztségben szerepel.') : null),
    c.origin ? kv('Honnan érkezett', c.origin, badge('sim')) : null, sec('Nemzedék', c.b ? kv('Születési évtizede', decade(Math.floor(c.b / 10) * 10)) : empty(NODATA_HU), h('div', { class: 'acts' }, btn('A tisztségviselők nemzedékei', () => goUs(a, 'ppl', { 'usa.person': '', 'usa.pp': 'gen' }), { small: true }))),
    real ? sec(titled('Dokumentált adatok', badge('doc')), h('div', { class: 'list' }, c.doc.map((d, i) => h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, d.t), d.src ? h('small', null, `forrás: ${d.src}${d.g ? ` (${US.GRADE_LABEL[d.g]})` : ''}`) : null))))) : null];
}
function politTab(a: App, c: PersonCard, res: US.ResultRow[], real: boolean): Child {
  return [sec(titled('Választási eredmények', res.length ? badge('sim') : null), res.length ? h('div', { class: 'pof' }, res.map((r, i) => h('div', { key: i, class: 'pvl sim' }, h('div', null, h('b', null, r.title), h('small', null, `${day(r.d)}${r.incHu ? ` · ${r.incHu}` : ''}${r.special ? ' · időközi' : ''}`), h('small', null, r.sh.slice(0, 2).map((x) => `${nameT(x.p)} ${x.x.v === null ? NODATA_HU : pct(x.x.v)}`).join(' · '))), h('span', { class: 'e' }, h('b', null, r.m.v === null ? NODATA_HU : `${num(Math.abs(r.m.v) * 100, 1)} pont`), h('small', null, 'különbség'))))) : empty('Nincs megőrzött, a szimulációban megnyert választása: nincs adat.'),
      c.won !== undefined ? kv('Megnyert és elvesztett választás', `${num(c.won)} / ${num(c.lost ?? 0)}`, badge('sim')) : null, note('A modell a fontosabb lezárt eredményeket őrzi, mindig a győztes nevével; a vesztes jelöltek nevét és a kezdőnap előtti eredményeket személyhez kötve nem tárolja.')),
    sec('Párt és irány', kv('Pártja', ptg(a, c.p)), !real && c.bg ? kv('A személy pártkötődése', ptg(a, c.bg), ['a tisztségétől független háttér ', badge('sim')]) : null, !real && c.cu ? kv('Pártjának áramlata, amelyhez tartozik', c.cu, badge('sim')) : null, note(real ? 'Valós személyhez a modell nem rendel áramlatot, álláspontot és jellemvonást.' : 'A személy saját iránya mai érték; a korábbi értékeket a modell nem őrzi: nincs adat.')),
    real ? null : profile(c),
    c.voteview ? sec('Voteview-becslés', vkv('DW-NOMINATE, első dimenzió (−1 … +1)', c.voteview.x, (v) => num(v, 3)), c.voteview.series.length > 1 ? table({ head: ['Kongresszus', 'Érték'], rows: [...c.voteview.series].reverse().map((s) => [`${s.congress}.`, num(s.x, 3)]) }) : null, note(`${c.voteview.label}. Hivatkozás: ${c.voteview.cite}`)) : null];
}
function tiesTab(a: App, c: PersonCard, real: boolean): Child {
  void real; return [c.committees.length || c.committeeNote ? sec('Bizottságok', c.committees.length ? c.committees.map((x) => kv(x.hu, x.post ?? (x.side === 0 ? 'a többség tagja' : 'a kisebbség tagja'), x.byHu)) : note(c.committeeNote!.charAt(0).toUpperCase() + c.committeeNote!.slice(1) + '.')) : null,
    c.caucuses?.length ? sec(titled('Képviselőcsoport-tagság', badge('doc')), h('div', { class: 'list' }, c.caucuses.map((x) => h('div', { key: x.en, class: 'li' }, h('span', { class: 'm' }, h('b', null, x.hu), h('small', null, x.en), h('small', null, `${x.note}; forrás: ${x.src}`)))))) : null,
    c.next ? sec('Utódlás', kv('Megválasztott utód', person(a, c.next.h), [day(c.next.d), ' ', hbadge(c.next.hb)])) : null,
    sec('Személyes viszonyok', empty('A részletes amerikai modell személyek közötti viszonyt nem tárol: nincs adat.'), h('div', { class: 'acts' }, btn('Az Egyesült Államok a kapcsolati hálóban', () => openNet(a, 'world', 'USA'), { small: true, ico: 'net' })))];
}
/** A fiktív város lakójának saját lapjára vezető gomb. */
const ficBtn = (a: App, pid: string): Child => { const L = links(a.w!), i = ridOf(a.w!, pid); return L && i ? h('div', { class: 'acts' }, btn(`Lakói lapja: ${nameT({ n: L.n, fic: 1 })}`, () => goUs(a, 'fic', { 'fic.tab': 'res', 'fic.who': i }), { ico: 'town' })) : null; };
/** A kitalált személy szimulált mutatói csempéken. */
const numbers = (c: PersonCard): Child => (c.fame !== undefined || c.ap !== undefined || c.q !== undefined ? sec(titled('A szimulációban', badge('sim')), h('div', { class: 'stats duo' }, c.fame !== undefined ? stat('Ismertség', p0(c.fame)) : null, c.ap !== undefined ? stat('Megítélés', `${num(c.ap, 0)} pont`) : null, c.q !== undefined ? stat('Jelölti erő', num(c.q, 2), '0: átlagos') : null, c.won !== undefined ? stat('Megnyert választás', num(c.won), `elvesztett: ${num(c.lost ?? 0)}`) : null), c.wc !== undefined ? kv('Kampánykassza (viszonyszám)', num(c.wc, 2)) : null, c.sc ? kv('Folyamatban lévő botrány súlya', num(c.sc, 2)) : null) : null);
/** Kitalált személy modellbeli jellemzői. */
function profile(c: PersonCard): Child {
  const S = (v: number): US.Val => ({ v, b: 'sim' }); return [
    c.pos ? sec(titled('Saját irány ma', badge('sim')), c.pos.map((v, i) => axisRow(US.AXES_HU[i], AXIS_ENDS[i], S(v), undefined, '', false))) : null,
    c.sty ? sec(titled('Politikai stílus', badge('sim')), c.sty.map((v, i) => h('div', { key: i }, bar1(US.STYLES_HU[i], S(v), 1, n2, false)))) : null,
    c.traits?.length ? sec(titled('Tulajdonságok', badge('sim')), c.traits.map((v, i) => h('div', { key: i }, bar1(US.TRAITS_HU[i], S(v), 1, n2, false))), note(TRAIT_NOTE)) : null,
  ];
}
/** A pályalépcső fokai (office.ts: RUNG), rövid sávnévként; a pontos tisztség a buborékban és a Pálya fül listájában áll. */
const RUNGS: readonly string[] = ['helyi testület', 'helyi vezető', 'tagállami ház', 'tagállami tisztség', 'szövetségi tisztség', 'kormányzó, szenátor', 'elnök, alelnök'];

// ================================================================ nemzedékek
function gens(a: App): Child {
  const G = US.generations(a.w!), mx = Math.max(1, ...G.decades.map((d) => d.n)), one = (id: string, t: Child, L: { hu: string; n: number }[]): Child => (L.length ? sec('', fig(a, id, t, { chart: h('div', { class: 'bars' }, bars(L.slice(0, 10).map((x) => ({ name: x.hu, color: 'var(--fill)', v: x.n, val: num(x.n) })), Math.max(1, ...L.map((x) => x.n)))), table: () => ({ head: ['Korábbi tisztség', 'Fő'], rows: L.map((x) => [x.hu, num(x.n)]) }) })) : null);
  return [
    note(G.note), kv('Valós betöltők a követett tisztségekben', num(G.realTotal), 'a szimuláció előrehaladtával fogy'),
    sec('Tisztségenként', h('div', { class: 'utight' }, table({ head: ['Tisztség', 'Hely', 'Valós', 'Üres', 'Születési év', 'Nincs adat'], rows: G.kinds.map((k) => [k.hu, num(k.n), num(k.real), num(k.vac), k.born.v === null ? '–' : `${Math.round(k.born.v)}${k.born.b === 'sim' ? ' (sz)' : ' (d)'}`, num(k.unknown)]) })), note('Születési év: az ismert adatok átlaga; (d) dokumentált adatokból, (sz) kitalált betöltők szimulált adataival együtt.')),
    G.decades.length ? sec('', fig(a, 'dec', h('span', null, 'Tisztségviselők születési évtized szerint ', badge(G.kinds.every((k) => k.born.b === 'doc' || k.born.b === 'none') ? 'doc' : 'sim')), { chart: h('div', { class: 'bars' }, bars(G.decades.map((d) => ({ name: decade(d.dec), color: 'var(--fill)', v: d.n, val: num(d.n) })), mx)), table: () => ({ head: ['Évtized', 'Fő'], rows: G.decades.map((d) => [decade(d.dec), num(d.n)]) }) })) : null,
    one('prior', h('span', null, 'A kitalált tisztségviselők legutóbbi korábbi tisztsége ', badge('sim')), G.prior), one('lorg', h('span', null, 'A szimulált tagállami törvényhozók eredete ', badge('sim')), G.legOrigin),
    G.prior.length ? null : note('A korábbi tisztségek összesítése az első szimulált választások után jelenik meg.'),
  ];
}

