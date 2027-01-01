/**
 * A fiktív város füle az amerikai képernyőn: csak akkor látszik, ha a világban fut a modul (választható, alapból kikapcsolt). Itt van az alfülek jegyzéke, az Áttekintés és a Krónika; a többi lap: s-usa-fic-people.ts, s-usa-fic-town.ts, s-usa-fic-me.ts.
 * Minden adat a modul megjelenítő rétegéből (src/usa/fiction-view.ts) jön, az eredetével. A modul tájékoztatója az első alfülön teljes szöveggel, a jelvénye minden alfülön ott áll.
 */
import type { App } from '../app/app.ts';
import type { World } from '../world/types.ts';
import { castOf, LIST_MARK } from '../usa/fiction-data.ts';
import * as F from '../usa/fiction-view.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { table } from './charts.ts';
import { btn, empty, note, num, select, stat } from './kit.ts';
import { pageOf, part, topOf, usec } from './s-usa-bits.ts';
import { chronLi, goFic, line, nearTable, one, party, quarterTable, rows, sb, strip, TAB, up, vb, who, yearFig } from './s-usa-fic-kit.ts';
import { ficBox, ficBusy, ficIn, ficPlay } from './s-usa-fic-logic.ts';
import { tabMe } from './s-usa-fic-me.ts';
import { tabFamilies, tabResidents } from './s-usa-fic-people.ts';
import { tabCity, tabEconomy, tabElections } from './s-usa-fic-town.ts';
import { goUs, registerUsTab, subnav } from './s-usa-kit.ts';
import { usMapShow } from './usmap-hud.ts';
import { type Child, h, type V } from './vdom.ts';

type Sub = 'over' | 'me' | 'res' | 'fam' | 'eco' | 'city' | 'elect' | 'chron';
const SUBS: readonly { id: Sub; hu: string; f: (a: App) => Child; on?: (w: World) => boolean }[] = [
  { id: 'over', hu: 'Áttekintés', f: overview }, { id: 'me', hu: 'Saját lakó', f: tabMe, on: ficPlay }, { id: 'res', hu: 'Lakók', f: tabResidents }, { id: 'fam', hu: 'Családok és kapcsolatok', f: tabFamilies },
  { id: 'eco', hu: 'Gazdaság', f: tabEconomy }, { id: 'city', hu: 'Város és iskola', f: tabCity }, { id: 'elect', hu: 'Választások', f: tabElections }, { id: 'chron', hu: 'Krónika', f: chronicle },
];
/** Az adott világban látható alfülek. */
export const ficSubs = (w: World): readonly (typeof SUBS)[number][] => SUBS.filter((s) => !s.on || s.on(w));
registerUsTab({ id: TAB, label: (w) => castOf(w.us!.x!.fiction!.id).town.n + LIST_MARK, render: tabFic, visible: ficIn, order: 45 });

function tabFic(a: App): V {
  const w = a.w!, L = ficSubs(w), cur = L.find((s) => s.id === a.v<string>('fic.tab', 'over')) ?? L[0], m = F.links(w)!.mod;
  return h('div', { key: 'fic', ref: topOf(`fic|${cur.id}|${a.v('fic.who', '')}|${a.v('fic.eco', '')}|${a.v('fic.city', '')}|${a.v('fic.el', '')}`) }, subnav(a, 'fic.tab', L.map((s): [Sub, string] => [s.id, s.hu]), cur.id, 'A település részei'), strip(m), h('div', { key: 'f-' + cur.id, class: 'fic' }, cur.f(a)));
}

// ================================================================ áttekintés
const LEVELS: readonly [F.EnvRow['level'], string][] = [['county', 'A megyétől'], ['state', 'A tagállamtól'], ['fed', 'A szövetségi szinttől'], ['nation', 'Az országos helyzetből']];
const envLi = (r: F.EnvRow): V => h('div', { class: 'li ficev', key: r.k }, h('div', { class: 'm' }, h('b', null, up(r.hu)), h('div', { class: 'ficvs' }, h('span', null, 'jelenleg ', h('b', null, r.now.t), ' ', vb(r.now)), r.start ? h('span', null, 'a kezdőnapon ', h('b', null, r.start.t), ' ', vb(r.start)) : h('span', null, 'kezdőnapi érték nincs rögzítve'), r.change ? h('span', null, 'változás ', h('b', null, r.change.t)) : null), h('small', null, `Hatása: ${r.fx}.`)));
/** Mi köti a települést a megyéhez, a tagállamhoz és az országhoz: a bejövő csatornák mai és kezdőnapi értékkel, és ami a településről kifelé hat. */
function channels(a: App): Child {
  const w = a.w!, E = F.environment(w)!, O = F.offices(w)!, C = F.candidates(w)!, R = F.results(w)!, P = F.parties(w)!, pres = R.rows.find((r) => r.pres), deal = F.budget(w)!.rules[2], up1 = P.lists.filter((l) => l.party);
  return [usec('env', `Amit a település kívülről kap (${E.rows.length} csatorna)`, null, note(`A település nem különálló játék: a lenti értékek a részletes amerikai modellből jönnek, és havonta hatnak rá. Összehasonlítás: ${E.since}`), LEVELS.map(([lv, hu]) => { const L = E.rows.filter((r) => r.level === lv); return L.length ? h('div', { key: lv }, h('h4', { class: 'uzt' }, `${hu} (${L.length})`), h('div', { class: 'list' }, L.map(envLi))) : null; }),
    E.policy.length ? part(a, 'fic.pol', `A külső döntések nyoma a krónikában (${E.policy.length})`, () => h('div', { class: 'list' }, pageOf(a, 'fic.pol', E.policy, 8, (r, i) => chronLi(a, r, i)))) : note('A krónikában még nincs külső döntés hatásáról szóló bejegyzés.')),
  usec('back', 'Amit a település visszaad', sb('simulated'), note('Kifelé a lakók hatnak: a megyei testülettől az elnökségig az országos modell saját versenyeiben indulhatnak, ugyanazokkal a szabályokkal, mint bárki más. Az országos gazdaságra és közhangulatra a település nem hat vissza.'),
    O.above.length ? h('div', { class: 'list' }, O.above.map((x) => h('div', { class: 'li', key: x.who.i }, h('div', { class: 'm' }, h('small', null, 'településen túli tisztségben'), h('b', null, who(a, x.who)), h('small', null, x.office.hu))))) : line('lakó településen túli tisztségben', 'most nincs'),
    C.above.length ? h('div', { class: 'list' }, C.above.map((x) => h('div', { class: 'li', key: x.who.i }, h('div', { class: 'm' }, h('small', null, `településen túli jelölt · ${x.stage}${x.day ? ` · ${x.day}` : ''}`), h('b', null, who(a, x.who)), h('small', null, x.office.hu))))) : line('lakó településen túli választáson', 'most nincs jelölt'),
    up1.length ? line('tagállami párttá nőtt helyi lista', up1.map((l) => h('span', { key: l.n }, party(a, l.party!)))) : null, line(deal.hu, deal.t),
    pres ? [h('h4', { class: 'uzt' }, `Elnökválasztás a településen és a megyében, ${pres.date}`), table({ head: ['Párt', 'Település', 'Megye'], rows: pres.rows.map((r) => [party(a, r.party!), r.v.t, r.county?.t ?? '–']) })] : null)];
}
function overview(a: App): Child {
  const w = a.w!, T = F.townSheet(w)!, Y = F.yearSeries(w)!.series, k = a.v<string>('fic.y', 'pop'), s = Y.find((x) => x.k === k) ?? Y[0], key = F.links(w)!.key;
  return [h('div', { class: 'ficnt', key: 'nt', role: 'note' }, h('p', null, T.mod.notice)), h('header', { class: 'uzh', key: 'head' }, h('h3', null, T.n.v, LIST_MARK), h('small', null, `${T.county.v}, ${T.state.v} `, sb('documented')), h('div', { class: 'acts' }, btn('A megye adatlapja', () => goUs(a, 'local', { 'usa.loc': key }), { ico: 'right' }), btn('A megye a térképen', () => usMapShow(a, key), { ico: 'globe', kind: 'ghost' }))),
    h('div', { class: 'stats', key: 'st' }, stat('Népesség', T.pop.t, vb(T.pop)), stat('A megye lakosságából', T.share.t, vb(T.share)), stat('Diplomások', T.grad.t, vb(T.grad))),
    line('polgármester', T.mayor ? who(a, T.mayor) : 'betöltetlen', null), rows(T.counts), line(T.anchor.hu, T.anchor.t, vb(T.anchor)),
    ficPlay(w) && !F.mine(w) ? h('div', { class: 'acts', key: 'go' }, btn('Saját lakó választása', () => goFic(a, 'me'), { kind: 'pri', off: ficBusy(w) })) : null, ficBox(w) ? note('Homokozó: a település az egyes alfülek „Homokozó” szakaszaiban írható át.') : null,
    h('section', { class: 'sec', key: 'ys' }, h('h3', null, 'Évről évre'), h('div', { class: 'fr ufr' }, select(s.k, Y.map((x): [string, string] => [x.k, x.hu]), (v) => a.set('fic.y', v), 'Mutató')), yearFig(a, 'over', s), part(a, 'fic.yall', 'Minden mutató legutóbbi értéke', () => rows(Y.map((x) => ({ hu: `${x.hu}${x.unit === '%' ? '' : ` (${x.unit})`}`, v: x.last, t: x.last || '–', s: x.s, p: x.p }))))),
    channels(a),
    part(a, 'fic.q', `Negyedek (${T.quarters.length})`, () => quarterTable(T.quarters)), part(a, 'fic.n', `Szomszédos kitalált települések (${T.near.length})`, () => nearTable(T.near)),
    part(a, 'fic.age', 'Korcsoportok', () => table({ head: ['Korcsoport', 'Fő'], rows: T.ages.map((x) => [x.hu, x.t.replace(/ fő$/, '')]) }), false, one(T.ages)), T.districts.length ? part(a, 'fic.d', 'Választókerületek', () => rows(T.districts)) : null,
    part(a, 'fic.ab', 'A modulról', () => [h('ul', { class: 'ul' }, T.about.filter((t) => t !== T.mod.notice).map((t, i) => h('li', { key: i }, t))), note(`A megjelenített nap: ${T.date}`)]),
    T.sources.length ? part(a, 'fic.src', `A nyitó helyzet forrásai (${T.sources.length})`, () => [note('Angol nyelvű Wikipédia-szócikkek megadott változatai: a nevek, a rokonság, a nyitó szerepek és az intézmények forrása. Az élő és a szimulált adatokat nem igazolják.'), h('div', { class: 'list uzsr' }, T.sources.map((x) => h('div', { class: 'li', key: x.rev }, h('div', { class: 'm' }, h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.title), h('small', null, `változat: ${x.rev}`)))))]) : null];
}

// ================================================================ krónika
function chronicle(a: App): Child {
  const w = a.w!, q = a.v<string>('fic.c.q', ''), k = a.v<string>('fic.c.k', ''), pre = a.v<string>('fic.c.pre', ''), fam = a.v<string>('fic.c.fam', ''), y = a.v<string>('fic.c.y', ''), all = F.chronicle(w)!, set = (key: string) => (v: string): void => { a.ui['usa.p.fic.chr'] = 0; a.set(key, v); };
  const ys = [...new Set(all.rows.map((r) => ymd(r.d).y))].sort((p, r) => r - p), fams = F.residents(w)!.groups, C = F.chronicle(w, { ...(k ? { kinds: [k] } : {}), ...(q.trim() ? { q } : {}), ...(pre === 'pre' ? { pre: true } : pre === 'sim' ? { pre: false } : pre === 'user' ? { user: true } : {}), ...(fam ? { fam } : {}), ...(y ? { from: dayOf(+y, 1, 1), to: dayOf(+y, 12, 31) } : {}) })!, any = !!(q || k || pre || fam || y);
  return [h('label', { class: 'field uzfs' }, h('span', null, 'Keresés a szövegben és a nevekben'), h('input', { type: 'search', value: q, autocomplete: 'off', oninput: (e: Event) => set('fic.c.q')((e.target as HTMLInputElement).value) })),
    h('div', { class: 'fr ufr' }, select(k, [['', 'Minden esemény'], ...C.kinds.map((x): [string, string] => [x.k, `${x.hu} (${num(x.n)})`])], set('fic.c.k'), 'Eseményfajta'), select(pre, [['', 'Előtörténet és játék'], ['sim', 'Csak a kezdőnap óta'], ['pre', 'Csak a szimulált előtörténet'], ['user', 'Csak a játékos beavatkozásai']], set('fic.c.pre'), 'Időszak'), select(fam, [['', 'Minden család'], ...fams.map((g): [string, string] => [g.h, g.n])], set('fic.c.fam'), 'Család'), select(y, [['', 'Minden év'], ...ys.map((v): [string, string] => [String(v), String(v)])], set('fic.c.y'), 'Év')),
    any ? h('div', { class: 'acts' }, btn('Minden szűrő törlése', () => { for (const x of ['q', 'k', 'pre', 'fam', 'y']) a.ui['fic.c.' + x] = ''; a.ui['usa.p.fic.chr'] = 0; a.redraw(); }, { kind: 'ghost' })) : null,
    usec('chr', `${num(C.rows.length)} bejegyzés`, sb('simulated'), C.rows.length ? h('div', { class: 'list' }, pageOf(a, 'fic.chr', C.rows, 20, (r, i) => chronLi(a, r, i))) : empty(any ? 'Nincs a szűrőnek megfelelő bejegyzés.' : 'A krónika még üres.')), note(`A krónika a település legfontosabb bejegyzéseit őrzi (most ${num(C.all)}); a kisebb súlyúak idővel kiesnek. Minden bejegyzés szimulált, kitalált esemény, az okaival.`)];
}
