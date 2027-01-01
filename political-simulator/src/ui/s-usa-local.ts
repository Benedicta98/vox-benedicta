/**
 * Az amerikai képernyő Helyi füle: megyék (vezető, seriff, ügyész, testület), települések (polgármester, tanács, rendeletek, költségvetés), iskolakörzetek (iskolaszék, feszültség) és a helyi népszavazások.
 * Lista tagállam és szint szerint, keresés név szerint; a térkép kijelöléséből is ide vezet az út (`usa.loc`).
 */
import type { App } from '../app/app.ts';
import * as US from '../usa/view.ts';
import type { BodyView, LocalRefRow } from '../usa/view.ts';
import { btn, note, num, seg, select } from './kit.ts';
import { basisHu, dayL, dayS, markKey, officeLi, pageOf, part, party, row1, rowsV, scaleRows, seatBar, srcHint, stateOpts, topOf, txt, usec, why } from './s-usa-bits.ts';
import { badge, common, hbadge, person, titled, vbadge } from './s-usa-kit.ts';
import { nextSec, officesSec, politics, profile, resultsSec, unitHead } from './s-usa-unit.ts';
import { type Child, h, type V } from './vdom.ts';

type Lv = 'cty' | 'pl' | 'sd';
const LV: [Lv, string][] = [['cty', 'Megyék'], ['pl', 'Települések'], ['sd', 'Iskolakörzetek']];

// ---------------------------------------------------------------- testület, népszavazás
/** Egy helyi testület: létszám, összetétel (pártonkívüli testületnél csak becsült irány, összesítve), tagok. */
function body(a: App, w: NonNullable<App['w']>, id: string, title: string, b: BodyView): V {
  return usec('body', title, badge(b.b), h('p', { class: 'uza' }, `${num(b.n)} hely`, b.est ? [' ', badge('asm', 'létszám')] : null), b.by.length ? seatBar(a, b.by, b.n - b.by.reduce((s, x) => s + x.n, 0) > 0 && b.b !== 'none' ? b.n - b.by.reduce((s, x) => s + x.n, 0) : 0) : note('A testület tagjairól a kezdőnapon nincs dokumentált adat; az első szimulált választás után kitalált személyek töltik be a helyeket.'),
    b.np && b.by.length ? note(b.by.some((x) => x.p.id === 'A' || x.p.id === 'B') ? 'A testület pártonkívüli: tagjainak nincs pártja, az irány csak összesített becslés.' : 'A testület pártonkívüli: tagjainak nincs pártja.') : null, b.est ? note(`Megjegyzés: ${b.estHu}.`) : null,
    b.by.length ? part(a, 'mem', `Tagok (${num(b.n)})`, () => h('div', { class: 'list' }, pageOf(a, 'mem.' + id, US.offices(w, b.seats), 25, (o) => officeLi(a, o)))) : null);
}
/** Egy helyi népszavazás sora. */
const refLi = (r: LocalRefRow, name: boolean): V => h('div', { class: 'li', key: r.key + r.d + r.t }, h('div', { class: 'm' }, h('small', null, `${dayS(r.d)} · ${r.kHu}${name ? ` · ${r.n}${r.st >= 0 ? `, ${US.stateName(r.st)}` : ''}` : ''}`), h('b', null, r.t), why(r.why)), h('div', { class: 'e' }, r.yes ? [h('b', null, r.ok ? 'elfogadva' : 'elutasítva'), h('small', null, `igen: ${txt(r.yes, 'arány')}`), badge('sim')] : [h('b', null, 'kiírva'), badge('sim')]));
const refs = (a: App, id: string, R: { open: LocalRefRow[]; closed: LocalRefRow[] }, name = false): Child => usec('ref', 'Helyi népszavazások', badge('sim'), R.open.length || R.closed.length ? h('div', { class: 'list' }, R.open.slice(0, 30).map((r) => refLi(r, name)), pageOf(a, 'ref.' + id, R.closed, 20, (r) => refLi(r, name))) : note('Nincs kiírt vagy lezárt helyi népszavazás a szimulációban.'));

// ---------------------------------------------------------------- adatlapok
/** Megye. */
export function countyBody(a: App, i: number): Child {
  const w = a.w!, c = US.countySheet(w, i); if (!c) return note(US.BASIS_LABEL.none); const s = c.unit;
  return [c.gov === false ? note('Ennek az egységnek nincs önálló megyei önkormányzata; a tisztségek egy része a tagállamé vagy a városé.') : null,
    officesSec(a, c.officers, 'Megyei tisztségek', c.missing.length ? note(`Itt nem választott vagy nem létező tisztség: ${c.missing.join(', ')}.`) : null),
    c.board ? body(a, w, s.u.key, 'Megyei testület', c.board) : c.gov ? usec('body', 'Megyei testület', c.boardShare.v === null ? badge('none') : vbadge(c.boardShare), c.boardShare.v === null ? note('A testület összetételéről nincs dokumentált adat; a helyeit a modell csak a nagyobb megyékben vezeti egyenként.') : [row1(c.boardShare.note ?? 'a testület megoszlása', { ...c.boardShare, note: undefined } as US.Val, 'arány'), note('A modell ebben a megyében csak a testület egészének megoszlását követi, az egyes helyeket nem.')]) : null,
    politics(a, s), nextSec(s), refs(a, s.u.key, c.refs), resultsSec(a, s.results),
    c.places.length ? part(a, 'places', `Települések (${num(c.places.length)})`, () => h('div', { class: 'list' }, pageOf(a, 'cpl.' + i, c.places, 30, (p) => unitLi(a, p.key, p.n, txt(p.pop, 'fő') + ' fő', null))), false, groupB(c.places.map((p) => p.pop))) : null,
    c.schools.length ? part(a, 'schools', `Iskolakörzetek (${num(c.schools.length)})`, () => h('div', { class: 'list' }, pageOf(a, 'csd.' + i, c.schools, 30, (p) => unitLi(a, p.key, p.n, '', null)))) : null, profile(a, s)];
}
const groupB = (L: readonly US.Val[]): Child => { const b = common(L); return b ? badge(b) : null; };
/** Település. */
export function cityBody(a: App, i: number): Child {
  const w = a.w!, c = US.citySheet(w, i); if (!c) return note(US.BASIS_LABEL.none); const s = c.unit, m = c.mayor;
  return [usec('mayor', 'Városvezetés', null, m ? h('div', { class: 'list' }, officeLi(a, m)) : note('Nincs nyilvántartott polgármesteri tisztség.'), row1('a tisztség helyi megnevezése', c.mayorTitle), c.np === null ? row1('a választás pártjellege', { v: null, b: 'none' }) : null,
    c.nextMayor > 0 ? note(`A következő polgármester-választás a szabályokból számolva: ${dayL(c.nextMayor)}`) : null, c.divided ? note('A polgármester és a tanács többsége eltérő tömbhöz húz (szimuláció).') : null),
    c.council ? body(a, w, s.u.key, 'Városi tanács', c.council) : usec('body', 'Városi tanács', c.councilShare.v === null ? badge('none') : vbadge(c.councilShare), c.councilShare.v === null ? note('A tanács összetételéről nincs dokumentált adat.') : row1(`a tanácsban a ${s.top[0].n} oldalához köthető tagok aránya`, c.councilShare, 'arány'), note('A modell a tanács egyes helyeit csak a legalább százezer lakosú városokban vezeti.')),
    c.ordinances.length ? usec('ord', 'Rendeletek iránya', groupB(c.ordinances.map((o) => o.x)), markKey([['full', 'a város'], ['bar', 'a tagállam']]), scaleRows(c.ordinances.map((o) => ({ k: o.k, hu: o.hu, lo: 'nyitottabb, baloldali', hi: 'szigorúbb, jobboldali', m: [{ n: 'a város', x: o.x, kind: 'full' as const }, { n: 'a tagállam', x: o.state, kind: 'bar' as const }], sub: o.blocked ? 'A tagállam ezen a területen elvonta a város szabályozási jogát (szimuláció).' : null }))), groupB(c.ordinances.map((o) => o.x)) ? h('p', { class: 'uza' }, 'A tagállam állása: ', groupB(c.ordinances.map((o) => o.state))) : h('p', { class: 'uza' }, c.ordinances.map((o) => [`${o.hu}: `, vbadge(o.x), ' '])), row1('az önkormányzati önállóság mértéke', c.home, 'skála 0–1')) : null,
    c.rows.length ? usec('fin', 'Költségvetés és viszony a tagállammal', null, rowsV(c.rows), note(c.approvalNote)) : null,
    politics(a, s), nextSec(s), refs(a, s.u.key, c.refs), resultsSec(a, s.results), profile(a, s)];
}
/** Iskolakörzet. */
export function schoolBody(a: App, i: number): Child {
  const w = a.w!, c = US.schoolSheet(w, i); if (!c) return note(US.BASIS_LABEL.none); const s = c.unit;
  return [body(a, w, s.u.key, 'Iskolaszék', c.board), usec('srule', 'A tagállam szabályai', null, [c.selHu, c.partHu].map((r) => row1(r.hu, r.x))), usec('eco', 'Működés és költségvetés', null, rowsV(s.econ)), politics(a, s), nextSec(s), refs(a, s.u.key, c.refs), s.social.length ? part(a, 'soc', 'A megye társadalmi profilja', () => rowsV(s.social)) : null];
}
/** Egy helyi egység teljes lapja a kulcsa szerint. */
export function localBody(a: App, key: string): Child { const i = +key.slice(key.indexOf(':') + 1); return key.startsWith('cty:') ? countyBody(a, i) : key.startsWith('pl:') ? cityBody(a, i) : schoolBody(a, i); }
export function localKind(a: App, key: string): string { const i = +key.slice(key.indexOf(':') + 1), w = a.w!; return key.startsWith('cty:') ? US.countySheet(w, i)?.kindHu ?? '' : key.startsWith('pl:') ? US.citySheet(w, i)?.kindHu ?? '' : US.schoolSheet(w, i)?.typeHu ?? ''; }

// ---------------------------------------------------------------- lista és keresés
const open = (a: App, key: string): void => a.set('usa.loc', key);
const unitLi = (a: App, key: string, n: string, val: string, sub: Child): V => h('button', { type: 'button', class: 'li', key, onclick: () => open(a, key) }, h('span', { class: 'm' }, h('b', null, n), sub ? h('small', null, sub) : null), val ? h('span', { class: 'e' }, val) : null);
export function tabLocal(a: App): V {
  const w = a.w!, key = a.v<string>('usa.loc', '');
  if (key) { const s = US.unitSheet(w, key); if (s && /^(cty|pl|sd):/.test(key)) return h('div', { key: 'u' + key, ref: topOf(key) }, h('div', { class: 'uzbk' }, btn('Vissza a listához', () => a.set('usa.loc', ''), { ico: 'left', kind: 'ghost' })), unitHead(a, s, 'local', localKind(a, key)), localBody(a, key)); }
  const lv = a.v<Lv>('usa.loc.lv', 'pl'), st = a.v<string>('usa.loc.st', ''), q = a.v<string>('usa.loc.q', ''), S = st === '' ? undefined : +st, hits = q.trim().length > 1 ? US.searchUnits(q, 60, S).filter((x) => x.lv !== 'st') : null;
  const L = hits || (S === undefined && lv === 'cty') ? [] : US.localList(w, lv, S), popB = groupB(L.slice(0, 400).map((x) => x.pop)), reset = (k: string, v: string): void => { for (const x of Object.keys(a.ui)) if (x.startsWith('usa.p.loc')) delete a.ui[x]; a.set(k, v); };
  return h('div', { key: 'list', ref: topOf('list') }, h('label', { class: 'field uzfs' }, h('span', null, 'Keresés név szerint (megye, település, iskolakörzet)'), h('input', { type: 'search', value: q, placeholder: 'például: Springfield', autocomplete: 'off', oninput: (e: Event) => reset('usa.loc.q', (e.target as HTMLInputElement).value) })),
    h('div', { class: 'fr uzfr' }, select(st, stateOpts('Minden tagállam'), (v) => reset('usa.loc.st', v), 'Tagállam')),
    hits ? usec('hits', `Találatok: ${num(hits.length)}${hits.length >= 60 ? ' (az első hatvan)' : ''}`, null, hits.length ? h('div', { class: 'list' }, hits.map((x) => unitLi(a, x.key, x.n, '', `${x.lvHu}, ${x.stHu}`))) : note('Nincs ilyen nevű egység.')) : [
      h('div', { class: 'uzsg' }, seg(LV, lv, (v) => reset('usa.loc.lv', v), 'Szint')),
      S === undefined && lv === 'cty' ? note('A megyék listájához válassz tagállamot, vagy keress név szerint.') : usec('list', titled(lv === 'pl' && S === undefined ? 'Nagyvárosok (legalább százezer lakos)' : `${LV.find((x) => x[0] === lv)![1]}: ${num(L.length)}`), null,
        h('p', { class: 'uza' }, lv === 'sd' ? 'Tanulólétszám szerint. ' : 'Népesség szerint. ', lv === 'sd' ? 'Létszám: ' : 'Népesség: ', popB ?? 'soronként jelölve', '. ', lv === 'sd' ? null : lv === 'pl' ? 'A név alatt a polgármester. A párt a betöltő nyilvántartott vagy becsült pártja; a tisztség a városok többségében jogilag pártonkívüli.' : 'A név alatt a megyei vezető.'),
        h('div', { class: 'list' }, pageOf(a, `loc.${lv}.${st}`, L, 40, (x) => h('div', { class: 'li uzo', key: x.key, title: srcHint(x.pop) }, h('div', { class: 'm' }, h('button', { type: 'button', class: 'plk uzu', onclick: () => open(a, x.key) }, x.n), h('small', null, S === undefined ? US.stateName(x.st) + (x.head ? ' · ' : '') : '', x.head ? (x.head.h.tag ? [person(a, x.head.h), ' ', hbadge(x.head.hb)] : x.head.h.id ? 'vezetője: ' + basisHu('none') : 'betöltetlen') : null)), h('div', { class: 'e uze' }, h('b', null, x.pop.v === null ? '–' : num(x.pop.v)), popB ? null : vbadge(x.pop), x.head && x.head.p.id !== '?' && x.head.h.id ? h('small', null, party(a, x.head.p)) : null))))),
      refs(a, 'all' + st, US.localRefs(w, S === undefined ? undefined : 'st:' + S), true)]);
}
