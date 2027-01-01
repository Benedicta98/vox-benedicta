/**
 * Az amerikai képernyő Pártok füle: a pártok listája, egy párt lapja (program, belső áramlatok, tagállami szervezetek, választói csoportok, események) és a pártrendszer mutatói.
 * Az áramlatok általános modellnevek; vezető alakjuk mindig kitalált személy, valós személy nincs áramlathoz sorolva.
 */
import type { App } from '../app/app.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, empty, kv, note, num, sec, stat } from './kit.ts';
import { lineChart, table } from './charts.ts';
import * as US from '../usa/view.ts';
import type { CurrentView, LogRow, PartyRow, Val } from '../usa/view.ts';
import { axisRow, AXIS_ENDS, badge, bar1, common, day, fig, fold, goState, goUs, n2, NODATA_HU, p0, p1, pbg, person, ptg, subnav, titled, sbLink, topOf, vbadge, vkv, vt, whys, windowed } from './s-usa-kit.ts';

export function tabParties(a: App): V {
  const id = a.v<string>('usa.party', ''), cur = a.v<string>('usa.pt', 'list'); if (id) return h('div', { key: 'ps-' + id, ref: topOf('party|' + id) }, btn('Összes párt', () => a.set('usa.party', ''), { small: true, kind: 'quiet', ico: 'left' }), sheet(a, id));
  return h('div', { key: 'pl', ref: topOf('party||' + cur) }, subnav(a, 'usa.pt', [['list', 'Pártok'], ['sys', 'Pártrendszer']], cur === 'sys' ? 'sys' : 'list', 'A pártok részei'), h('div', { key: 'pt-' + cur }, cur === 'sys' ? system(a) : list(a)));
}
/** Közös jelölés a szakasz címében, vagy soronként, ha az értékek eredete eltér. */
const oneOf = (l: readonly Val[]): Child => { const b = common(l); return b ? badge(b) : null; };
const seats = (p: PartyRow): string => [p.seats.h ? `Ház ${p.seats.h}` : '', p.seats.s ? `Szenátus ${p.seats.s}` : '', p.seats.gov ? `${p.seats.gov} kormányzó` : '', p.seats.leg ? `${num(p.seats.leg)} törvényhozó` : ''].filter((x) => x).join(' · ') || 'nincs követett szövetségi vagy tagállami helye';

function list(a: App): Child {
  const L = US.parties(a.w!), live = L.filter((p) => p.end === undefined), end = L.filter((p) => p.end !== undefined), row = (p: PartyRow): V => h('button', { key: p.p.id, type: 'button', class: 'li', onclick: () => a.set('usa.party', p.p.id) }, h('span', { class: 'm' }, h('b', null, ptg(a, p.p)), h('small', null, seats(p), ' ', badge(p.seats.b)), h('small', null, p.only ? `csak itt: ${p.only}` : '', p.real ? '' : ` · a szimulációban alakult: ${day(p.since)}`, p.from ? ` · kivált: ${p.from.n}` : '', p.end !== undefined ? ` · megszűnt: ${day(p.end)}${p.into ? `, utóda: ${p.into.n}` : ''}` : '')), h('span', { class: 'e' }, h('b', null, vt(p.exp, p1) === NODATA_HU ? '–' : vt(p.exp, p1)), p.exp.v === null ? 'nincs országos becslés' : badge(p.exp.b)));
  return [note('A százalék a párt várható országos szavazataránya névtelen jelöltekkel.'), h('div', { class: 'list' }, live.map(row)), end.length ? sec('Megszűnt pártok', h('div', { class: 'list' }, end.map(row))) : null,
    sec('Függetlenek és pártonkívüliek', note('A függetlenek és a jogilag pártonkívüli tisztségek nem pártok: a térképen, az ülésrendben és a listákban semleges jelet kapnak. Ha egy független képviselő egy párt frakciójához csatlakozik, a frakciók számában ott szerepel.'))];
}

function sheet(a: App, id: string): Child {
  const S = US.partySheet(a.w!, id); if (!S) return empty('Ez a párt nem szerepel a világban.'); const r = S.row, live = S.currents.filter((c) => c.end === undefined), gone = S.currents.filter((c) => c.end !== undefined), T = a.v<string>('usa.cw', 'w'), wb = common(live.map((c) => c.w));
  return [
    h('div', { class: 'uhead', style: 'margin-top:10px' }, h('div', null, h('h3', null, h('i', { class: 'dot', style: `background:${pbg(a, r.p)}` }), r.p.n, r.p.fic ? h('span', { class: 'ub fic', style: 'margin-left:8px' }, 'fiktív') : null), h('small', null, r.real ? 'dokumentált párt; a mutatói modellértékek' : `a szimulációban alakult ${day(r.since)} napján`, r.from ? `, kivált ebből: ${r.from.n}` : '', r.end !== undefined ? `; megszűnt: ${day(r.end)}` : '', r.only ? `; csak itt működik: ${r.only}` : ''), r.end === undefined ? sbLink(a, 'party', { 'sb.p.id': id, 'sb.p.cu': '' }) : null)),
    h('div', { class: 'stats duo' }, stat('Várható arány', vt(r.exp, p1), vbadge(r.exp)), stat('Legutóbbi országos arány', vt(r.vote, p1), vbadge(r.vote)), stat('Szervezettség', vt(r.org, p0), vbadge(r.org)), stat('Belső feszültség', vt(r.dis, p0), vbadge(r.dis))),
    sec(titled('Betöltött helyek', badge(r.seats.b)), kv('Képviselőház', num(r.seats.h)), kv('Szenátus', num(r.seats.s)), kv('Kormányzó', num(r.seats.gov)), kv('Tagállami törvényhozási kamara többsége', num(r.seats.ch)), kv('Egységes tagállami kormányzás', num(r.seats.tri)), kv('Tagállami törvényhozási hely', num(r.seats.leg))),
    S.nominee ? sec(titled('Hivatalos elnökjelölt-páros', badge('sim')), kv('Elnökjelölt', person(a, S.nominee.p)), kv('Alelnökjelölt', person(a, S.nominee.vp))) : null,
    sec(titled('Program', oneOf(S.pos.map((x) => x.x))), S.pos.map((x, i) => axisRow(x.axis, AXIS_ENDS[i], x.x, undefined, '', false)), note('0–1 skála a négy iránytengelyen.')),
    sec(titled('Stílus', oneOf(S.sty.map((x) => x.x))), S.sty.map((x) => h('div', { key: x.axis }, bar1(x.axis, x.x, 1, n2, false)))),
    sec(titled('Belső áramlatok', wb ? badge(wb) : null), live.length > 1 ? [h('div', { class: 'seg', role: 'group', 'aria-label': 'A súly fajtája', style: 'margin-bottom:8px' }, ([['wb', 'Szavazók között'], ['wo', 'Tisztségviselők között'], ['w', 'Összesített befolyás']] as const).map(([k, t]) => h('button', { key: k, type: 'button', 'aria-pressed': T === k ? 'true' : 'false', class: T === k ? 'on' : '', onclick: () => a.set('usa.cw', k) }, t))),
      [...live].sort((x, y) => (y.w.v ?? 0) - (x.w.v ?? 0)).map((c) => h('div', { key: c.id }, bar1(c.n, c[T as 'w'] ?? c.w, 1, p0, false))), note('Az előválasztási szavazók és a kitalált tisztségviselők közötti súlyból adódik az összesített befolyás. A modell csak a mai súlyokat tárolja, idősoruk nincs; a változások okai a naplóban állnak.')] : null,
      h('div', { style: 'margin-top:10px' }, live.map((c) => current(a, c, id))), gone.length ? h('div', null, h('h4', { class: 'uh4' }, 'Megszűnt áramlatok'), gone.map((c) => kv(c.n, `${day(c.since)} – ${day(c.end!)}`))) : null),
    S.orgs.length ? sec(titled('Tagállami szervezetek', oneOf(S.orgs.map((o) => o.div))), fold(a, 'org' + id, [h('b', null, 'Eltérés az országos párttól'), h('small', null, `leginkább: ${S.orgs.slice(0, 3).map((o) => o.hu).join(', ')}`)], () => [table({ head: ['Tagállam', 'Szervezet ereje', 'Eltérés', 'Legerősebb áramlat'], rows: S.orgs.map((o) => [h('button', { type: 'button', class: 'plk', onclick: () => goState(a, o.st) }, o.hu), vt(o.s, p0), vt(o.div, n2), o.top]) }), note('Az eltérés a tagállami szervezet és az országos párt programja közötti távolság (0: azonos, 1: a lehető legnagyobb).')])) : null,
    S.groups.length ? sec(titled('Támogatottság választói jellemzők szerint', oneOf(S.groups.map((g) => g.x))), fold(a, 'grp' + id, h('b', null, 'Várható arány jellemzőnként'), () => [S.groups.map((g, i) => h('div', { key: i }, bar1(g.hu, g.x, 1, p1, false))), note('Mekkora arányt kapna a párt, ha a választóközönség az adott jellemzőben egy szórással az átlag fölött állna; a térségi sorok az ottani átlagos választókra vonatkoznak. Nem egyéni szavazói adat.')])) : null,
    sec('A párt eseményei', S.log.length ? events(a, S.log, 'plog' + id) : empty('A szimulációban még nincs a párthoz kötött naplóbejegyzés.')),
  ];
}
function current(a: App, c: CurrentView, party: string): V {
  return fold(a, 'cu' + c.id, [h('b', null, c.n), h('small', null, `számított állás a fő tengelyen: ${vt(c.main, n2)} · kitalált képviselők: ${c.members.h}, szenátorok: ${c.members.s}`)], () => [
    sbLink(a, 'party', { 'sb.p.id': party, 'sb.p.cu': c.id }), vkv('Súly a szavazók között', c.wb, p1), vkv('Súly a kitalált tisztségviselők között', c.wo, p1), vkv('Összesített befolyás', c.w, p1), vkv('Lendület', c.mom, (v) => `${v > 0 ? '+' : ''}${num(v, 2)}`), kv('Vezető alak', c.head ? person(a, c.head) : 'nincs', c.head ? 'kitalált személy, szimuláció' : undefined), c.lost ? kv('Elvesztett jelölési küzdelmek súlya', num(c.lost, 1), badge('sim')) : null,
    h('h4', { class: 'uh4' }, 'Irány ', oneOf(c.pos.map((x) => x.x))), c.pos.map((x, i) => axisRow(x.axis, AXIS_ENDS[i], x.x, undefined, '', false)), h('h4', { class: 'uh4' }, 'Stílus ', oneOf(c.sty.map((x) => x.x))), c.sty.map((x) => h('div', { key: x.axis }, bar1(x.axis, x.x, 1, n2, false)))], vt(c.w, p0));
}
/** Naplósorok az okaikkal. */
const events = (a: App, L: readonly LogRow[], key: string): Child => h('div', { class: 'list' }, windowed(a, key, L, 12, (e, i) => h('div', { key: `${e.d}-${i}`, class: 'li' }, h('span', { class: 'm' }, h('b', null, e.t), h('small', null, `${day(e.d)} · ${e.kHu} · ${e.srcHu}`), whys(e.why), whys(e.fx, 'Következmény')))));

function system(a: App): Child {
  const S = US.partySystem(a.w!), E = S.env, t0 = E.length ? E[0].d : 0, [A, B] = S.top;
  return [
    h('div', { class: 'stats' }, stat('Tényleges pártok (szavazatok)', vt(S.enpVotes, n2) === NODATA_HU ? '–' : vt(S.enpVotes, n2), S.enpVotes.v === null ? 'az első szimulált választás után' : vbadge(S.enpVotes)), stat('Tényleges pártok (helyek)', vt(S.enpSeats, n2), vbadge(S.enpSeats)), stat('Működő pártok', num(S.live), 'a modellben követettek')),
    h('div', { style: 'margin-top:12px' }, vkv('Pártok közötti polarizáció', S.polar, n2), vkv('Pártkötődés ereje', S.pid, p0), vkv('Kereslet új pártok iránt', S.demand, n2), vkv('A választási szabályok nyitottsága kis pártoknak', S.permissive, p0), note('A tényleges pártszám a pártok méretével súlyozott szám (Laakso–Taagepera). A polarizáció a két legnagyobb párt programjának távolsága, a képviselőházi pártmediánok távolságának skáláján.')),
    E.length > 2 ? sec('', fig(a, 'lead', h('span', null, 'A két legnagyobb párt országos különbsége ', badge('sim')), { chart: lineChart({ series: [{ name: `${A.n} előnye`, color: 'var(--fill)', v: E.map((x) => x.lead) }], from: t0, unit: ' pont', zero: true }), table: () => ({ head: ['Időpont', 'Különbség'], rows: [...E].reverse().slice(0, 60).map((x) => [day(x.d), `${x.lead >= 0 ? A.s : B.s} +${num(Math.abs(x.lead), 1)} pont`]) }), note: `A nulla fölött a ${A.n}, alatta a ${B.n} vezet. Várakozás névtelen jelöltekkel.` })) : null,
    S.history.length > 1 ? sec('', fig(a, 'enp', h('span', null, 'A tényleges pártszám a szavazatok szerint ', badge('sim')), { chart: lineChart({ series: [{ name: 'Tényleges pártszám', color: 'var(--fill)', v: S.history.map((x) => x.enp.v ?? NaN) }], from: Date.UTC(S.history[0].y, 10, 5) / 864e5, unit: '', step: (365.25 * (S.history[S.history.length - 1].y - S.history[0].y)) / (S.history.length - 1), dg: 2 }), table: () => ({ head: ['Választás', 'Tényleges pártszám'], rows: [...S.history].reverse().map((x) => [String(x.y), vt(x.enp, n2)]) }) })) : null,
    sec('Kiválások, egyesülések, új pártok', S.events.length ? events(a, S.events, 'sev') : empty('A szimulációban még nem változott a pártok köre.')), h('div', { class: 'acts' }, btn('Teljes napló', () => goUs(a, 'log', { 'usa.log': { k: 'party' } }), { small: true })),
  ];
}
