/**
 * Területi egység adatlapja (ország, tagállam, megye, kongresszusi és törvényhozási körzet, település, iskolakörzet): politikai, társadalmi és gazdasági profil, tisztségek, eredmények, következő választások.
 * A Térkép fül a térképen kijelölt egységét, a Helyi fül a megnyitott helyi egységét mutatja vele. Minden adat a megjelenítő rétegből (src/usa/view.ts) jön, az eredetével.
 */
import type { App } from '../app/app.ts';
import * as US from '../usa/view.ts';
import { nameT } from '../usa/view.ts';
import type { ResultRow, UnitSheet } from '../usa/view.ts';
import { links } from '../usa/fiction-view.ts';
import { table } from './charts.ts';
import { btn, note, num, pct } from './kit.ts';
import { basisHu, divBars, dayL, dayS, fmt, groupBadge, leanText, leanVal, officeLi, pageOf, part, party, partyBg, row1, rowsV, shares, txt, usec, why } from './s-usa-bits.ts';
import { badge, common, fig, goState, goUs, person, ptg, sbLink, vbadge } from './s-usa-kit.ts';
import { usMapSelect, usMapShow } from './usmap-hud.ts';
import { type Child, h, type V } from './vdom.ts';

/** Egy egység megnyitása a neki megfelelő fülön: tagállam → Tagállamok, megye, település és iskolakörzet → Helyi, körzet és ország → Térkép. */
export function openUnit(a: App, key: string): void {
  if (key.startsWith('st:')) return goState(a, +key.slice(3)); if (/^(cty|pl|sd):/.test(key)) return goUs(a, 'local', { 'usa.loc': key }); usMapShow(a, key);
}
/** Fejléc: név, szint, útvonal, ugrások. `at`: melyik fülön áll az adatlap. */
export function unitHead(a: App, s: UnitSheet, at: 'map' | 'local', kind = s.lvHu): V {
  const u = s.u, go = (key: string): void => (at === 'map' ? usMapSelect(a, key) : openUnit(a, key));
  return h('header', { class: 'uzh', key: 'head' }, h('h3', null, u.n), h('small', null, u.lv === 'us' ? 'az egész ország' : kind),
    s.path.length > 1 ? h('nav', { class: 'uzn', 'aria-label': 'Az egység helye' }, s.path.slice(0, -1).map((p) => [h('button', { type: 'button', class: 'plk', key: p.key, onclick: () => go(p.key) }, p.n), h('i', { 'aria-hidden': 'true' }, ' › ')]), h('span', null, u.n)) : null,
    h('div', { class: 'acts' }, at === 'map' ? (u.lv === 'st' ? btn('Teljes tagállami adatlap', () => goState(a, u.i), { ico: 'right' }) : u.lv === 'cty' || u.lv === 'pl' || u.lv === 'sd' ? btn('Megnyitás a Helyi fülön', () => openUnit(a, u.key), { ico: 'right' }) : null) : btn('Mutasd a térképen', () => usMapShow(a, u.key), { ico: 'globe' }), u.lv === 'cty' ? ficLink(a, u.key) : null, u.lv !== 'us' ? btn('Naplója', () => goUs(a, 'log', { 'usa.log': logOf(s) }), { kind: 'ghost' }) : null));
}
/** A fiktív város befogadó megyéjének lapjáról a város fülére vezető gomb; más megyénél és a modul nélkül semmi. */
const ficLink = (a: App, key: string): Child => { const L = links(a.w!); return L && L.key === key ? btn(nameT({ n: L.n, fic: 1 }), () => goUs(a, 'fic', { 'fic.tab': 'over' }), { ico: 'town' }) : null; };
/** Az egység naplószűrője: helyi egységnél a kulcsa, tagállamnál és körzetnél a tagállam. */
const logOf = (s: UnitSheet): US.LogFilter => (/^(cty|pl|sd):/.test(s.u.key) ? { u: s.u.key } : { st: s.u.st });

/** Politikai profil: pártállás, részvétel, pártok támogatottsága, áramlatok, csoportok, elnökválasztási múlt. */
export function politics(a: App, s: UnitSheet): Child {
  const id = s.u.key, big = s.parties.filter((p) => (p.x.v ?? 0) >= 0.01), small = s.parties.filter((p) => p.x.v !== null && p.x.v < 0.01), has = s.lean.v !== null, d = s.drift.v ?? 0;
  const hist = (sim: boolean): US.UnitSheet['history'] => s.history.filter((r) => (r.x.b === 'sim') === sim && r.x.v !== null), H = hist(false).slice(-10), S = hist(true);
  return [usec('pol', 'Politikai kép', groupBadge([s.lean, s.turnout]),
    has ? [s.parties.length ? null : note(US.BASIS_LABEL.none), h('div', { class: 'stats' }, h('div', { class: 'stat' }, h('span', { class: 'l' }, 'Pártállás'), h('span', { class: 'v' }, leanVal(s.lean, s.top)), h('span', { class: 's' }, 'a két nagy párt várható különbsége, pont')), h('div', { class: 'stat' }, h('span', { class: 'l' }, 'Várható részvétel'), h('span', { class: 'v' }, s.turnout.v === null ? '–' : pct(s.turnout.v)), h('span', { class: 's' }, 'elnökválasztáson')), h('div', { class: 'stat' }, h('span', { class: 'l' }, 'Népesség'), h('span', { class: 'v' }, s.pop.v === null ? '–' : num(s.pop.v)), h('span', { class: 's' }, vbadge(s.pop)))),
      common([s.lean, s.turnout]) ? null : h('p', { class: 'uza' }, 'Pártállás: ', vbadge(s.lean), ' Részvétel: ', vbadge(s.turnout)),
      Math.abs(d) >= 0.005 ? row1(`elmozdulás a kezdőnap óta (${s.top[d > 0 ? 0 : 1].n} felé)`, s.drift, '', `${num(Math.abs(d), 2)} logit`) : null]
      : [row1('pártállás', s.lean), row1('népesség', s.pop, 'fő'), s.pop.note ? note(s.pop.note) : null], row1('szavazókorú állampolgárok', s.vap, 'fő'), s.vap.note ? note(s.vap.note) : null, s.note ? note(s.note) : null),
  s.u.lv === 'st' && s.u.st < 51 ? sbLink(a, 'mood', { 'sb.l.st': s.u.st }) : null, has && big.length ? h('section', { class: 'sec', key: 's-sup' }, fig(a, 'sup', ['Pártok várható aránya elnökválasztáson ', vbadge(big[0].x)], {
    chart: shares(big.map((p) => ({ k: p.p.id, n: ptg(a, p.p), v: p.x.v!, val: pct(p.x.v!), col: partyBg(a, p.p) }))),
    table: () => ({ head: ['Párt', 'Arány', 'Eredet'], rows: s.parties.map((p) => [nameT(p.p), p.x.v === null ? '–' : pct(p.x.v, 2), basisHu(p.x.b)]) }), note: [`Névtelen jelöltekkel számolva.`, small.length ? ` 1% alatt (a táblázatban): ${small.map((p) => p.p.s).join(', ')}.` : ''] })) : null,
  s.parties.some((p) => p.cur.length) ? part(a, 'cur', 'Áramlatok a pártok választói között', () => [s.parties.filter((p) => p.cur.length && (p.x.v ?? 0) >= 0.01).map((p) => h('div', { key: p.p.id, class: 'uzq' }, h('h4', null, ptg(a, p.p), ' ', vbadge(p.cur[0].x)), shares(p.cur.map((c) => ({ k: c.id, n: c.n, v: c.x.v ?? 0, val: pct(c.x.v ?? 0) })), 1))), note('Az áramlatok súlya a párt előválasztási szavazói között. Az áramlatok neve általános modellnév.')]) : null,
  s.groups.length ? part(a, 'grp', 'Népességi csoportok', () => [table({ head: ['Ha ez magasabb', ...s.groupParties.map((p) => p.s)], rows: s.groups.map((g) => [g.hu, ...g.x.map((x) => (x.v === null ? '–' : pct(x.v, 0)))]) }), note(`A két nagy párt (${s.groupParties.map((p) => `${p.s}: ${p.n}`).join(', ')}) várható aránya itt, ha a választóközönség egy szórással eltérne az adott irányban; az „átlagos választók” sorok az adott országrész választóinak viselkedését mutatják.`)], false, groupBadge(s.groups.flatMap((g) => g.x))) : null,
  H.length || S.length ? h('section', { class: 'sec', key: 's-hist' }, fig(a, 'hist', 'Elnökválasztási különbség', {
    chart: h('div', null, h('div', { class: 'leg sq uzl' }, s.top.map((p) => h('span', { key: p.id }, h('i', { class: 'dot', style: `background:${partyBg(a, p)}` }), p.n))), H.length ? [h('h4', { class: 'uzt' }, 'Dokumentált eredmények ', groupBadge(H.map((r) => ({ ...r.x, y: undefined }))) ?? (H.length === 1 ? badge(H[0].x.b) : null)), divBars(a, H.map((r) => ({ k: String(r.y), hu: String(r.y), x: r.x })), s.top, scale(H, S))] : null, S.length ? [h('h4', { class: 'uzt' }, 'Szimulált választások ', badge('sim')), divBars(a, S.map((r) => ({ k: String(r.y), hu: String(r.y), x: r.x })), s.top, scale(H, S))] : null),
    table: () => ({ head: ['Év', 'Különbség', 'Eredet'], rows: s.history.map((r) => [String(r.y), leanVal(r.x, s.top), basisHu(r.x.b)]) }), note: `A két nagy párt különbsége a kettejük szavazatainak arányában, százalékpontban${id.startsWith('cty') ? '; szimulált megyei eredmény csak a legutóbbi választásról marad meg' : ''}.` })) : null];
}
const scale = (...L: UnitSheet['history'][]): number => Math.max(0.1, ...L.flat().map((r) => Math.abs(r.x.v ?? 0)));

/** Egy lezárt szimulált eredmény sora. */
export function resultLi(a: App, r: ResultRow): V {
  return h('div', { class: 'li uzo', key: r.of + r.d }, h('div', { class: 'm' }, h('small', null, `${dayS(r.d)} · ${r.title}${r.special ? ' · időközi' : ''}${r.runoff ? ' · második fordulóban' : ''}${r.recount ? ' · újraszámlálással' : ''}`), h('b', null, person(a, r.w)),
    h('small', null, r.sh.map((x) => `${x.p.s} ${x.x.v === null ? '–' : pct(x.x.v)}`).join(' · '), r.m.v !== null ? ` · különbség: ${num(r.m.v * 100, 1)} pont` : '', r.to.v !== null ? ` · részvétel: ${pct(r.to.v)}` : ''), r.flip ? h('small', null, `Pártváltás: ${nameT(r.flip.from)} → ${nameT(r.flip.to)}`) : null, why(r.why)), h('div', { class: 'e uze' }, party(a, r.p), h('small', null, badge('sim'))));
}
/** Az egység tisztségei. */
export const officesSec = (a: App, L: readonly US.OfficeRow[], title = 'Tisztségek', extra?: Child): Child => (L.length || extra ? usec('off', title, null, h('div', { class: 'list' }, L.map((o) => officeLi(a, o))), extra) : null);
/** Következő választások: a hatályos szabályokból számolt napok. */
export const nextSec = (s: { next: readonly US.NextRow[] }): Child => usec('next', 'Következő választások', badge(US.DATE_BASIS), s.next.length ? s.next.slice(0, 14).map((n, i) => h('div', { class: 'kv wrap uzk', key: n.k + i }, h('span', null, n.hu), h('b', null, dayL(n.d), n.n !== undefined && n.n > 1 ? h('small', null, `${num(n.n)} hely`) : null))) : note('A modell naptárában nincs közelgő választás ehhez az egységhez.'), s.next.length ? note('A napok a hatályos választási szabályokból számolt időpontok.') : null);
/** Lezárt szimulált eredmények. */
export const resultsSec = (a: App, L: readonly ResultRow[]): Child => (L.length ? part(a, 'res', `Szimulált választási eredmények (${num(L.length)})`, () => h('div', { class: 'list' }, pageOf(a, 'res', L, 20, (r) => resultLi(a, r))), false, badge('sim')) : null);
/** Társadalmi és gazdasági profil. */
export const profile = (a: App, s: UnitSheet): Child => [s.social.length ? part(a, 'soc', 'Társadalmi profil', () => rowsV(s.social)) : null, s.econ.length ? part(a, 'eco', 'Gazdaság és költségvetés', () => rowsV(s.econ)) : null];
/** A kezdőnapi állapottól eltérő szabályok (tagállamnál). */
export const changedRules = (L: readonly US.RuleRow[]): Child => L.map((r) => h('div', { class: 'li', key: r.k }, h('div', { class: 'm' }, h('b', null, r.hu), h('small', null, `${txt(r.x)}${r.was ? ` (a kezdőnapon: ${r.was})` : ''}${r.day !== undefined ? ` · ${dayS(r.day)}` : ''}${r.lock !== undefined ? ` · ${r.lockHu}` : ''}`), why(r.why ?? [])), h('div', { class: 'e' }, vbadge(r.x))));

/** Kongresszusi vagy törvényhozási körzet, illetve az ország lapja a Térkép fülön. */
export const plainUnit = (a: App, s: UnitSheet): Child => [politics(a, s), officesSec(a, s.offices, s.u.lv === 'su' || s.u.lv === 'sl' ? 'A körzet törvényhozói' : 'Tisztségek'), nextSec(s), resultsSec(a, s.results), profile(a, s)];
export { fmt, leanText };
