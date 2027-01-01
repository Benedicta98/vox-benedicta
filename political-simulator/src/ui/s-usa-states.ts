/**
 * Az amerikai képernyő Tagállamok füle: rendezhető lista és tagállami adatlap (vezetők, törvényhozás, szabályok, közpolitika és költségvetés, pártszervezetek, társadalom).
 * A kamarák ülésrendje csak pártot mutat; a dokumentált összesítés és a helyenként becsült párt eltérését a lap kimondja. A megítélés a hivatalé, nem a betöltőjéé.
 */
import type { App } from '../app/app.ts';
import * as US from '../usa/view.ts';
import { nameT } from '../usa/view.ts';
import type { BallotRow, PartyTag, StateChamberView, StateRow, StateSheet, VBasis } from '../usa/view.ts';
import { btn, note, num } from './kit.ts';
import { B_ABBR, B_KEY, basisHu, dayL, dayS, groupBadge, leanText, leanVal, markKey, officeLi, pageOf, part, party, partyBg, partyCol, partyKey, row1, rowsV, rowT, scaleRows, seatBar, shares, topOf, txt, usec, why } from './s-usa-bits.ts';
import { badge, common, fig, goState, goUs, hbadge, hemi, minor, person, sbLink, subnav, vbadge, type SeatMark } from './s-usa-kit.ts';
import { changedRules, nextSec, politics, resultsSec } from './s-usa-unit.ts';
import { usMapShow } from './usmap-hud.ts';
import { type Child, h, type V } from './vdom.ts';

// ---------------------------------------------------------------- lista
type Key = 'hu' | 'gov' | 'u' | 'l' | 'tri' | 'lean' | 'pop' | 'ev';
const COLS: { k: Key; hu: string; hint: string }[] = [
  { k: 'hu', hu: 'Tagállam', hint: 'Név szerint' }, { k: 'pop', hu: 'Népesség', hint: 'Népesség' }, { k: 'gov', hu: 'Korm.', hint: 'A kormányzó pártja' }, { k: 'u', hu: 'Felső', hint: 'A felsőház többsége' }, { k: 'l', hu: 'Alsó', hint: 'Az alsóház többsége' },
  { k: 'tri', hu: 'Egységes', hint: 'Melyik párt adja egyszerre a kormányzót és mindkét kamara többségét' }, { k: 'lean', hu: 'Pártállás', hint: 'A két nagy párt várható különbsége, pont' }, { k: 'ev', hu: 'Elektor', hint: 'Elektorok száma' }];
const ctl = (c: PartyTag[] | null): string => (c ? c.map((p) => p.s).join('+') || '–' : '–');
const val = (r: StateRow, k: Key): number | string => { switch (k) { case 'hu': return r.hu; case 'gov': return r.gov?.p.s ?? 'zz'; case 'u': return r.u ? ctl(r.u) : 'zz'; case 'l': return r.l ? ctl(r.l) : 'zz'; case 'tri': return r.tri?.s ?? (r.k === 'state' ? 'y' : 'zz'); case 'lean': return r.lean.v ?? -9; case 'pop': return r.pop.v ?? -1; default: return r.ev; } };
/** Az oszlop eredete soronként; azonosnál a fejléc mondja ki, vegyesnél a cella kis jele. */
function bases(w: NonNullable<App['w']>, L: readonly StateRow[]): Record<Key, VBasis[]> {
  const lay = (m: string): VBasis[] => { const x = US.layer(w, 'st', m); return L.map((r) => { const i = x ? x.ix.indexOf(r.st) : -1; return i < 0 || x!.cats?.[x!.v[i]]?.k === '!' ? 'none' : US.LAYER_BASES[x!.bs[i]]; }); };
  return { hu: [], gov: L.map((r) => r.gov?.pb ?? 'none'), u: lay('upper'), l: lay('lower'), tri: lay('tri'), lean: L.map((r) => r.lean.b), pop: L.map((r) => r.pop.b), ev: L.map((r) => (r.ev || r.hs ? r.hsB : 'none')) };
}
function list(a: App): V {
  const w = a.w!, all = US.stateList(w), top = US.overview(w).top, k = a.v<Key>('usa.st.sort', 'pop'), dir = a.v('usa.st.dir', k === 'hu' ? 1 : -1), B = bases(w, all), ord = [...all].sort((x, y) => { const p = val(x, k), q = val(y, k); return (typeof p === 'number' && typeof q === 'number' ? p - q : String(p).localeCompare(String(q), 'hu')) * dir || (y.pop.v ?? 0) - (x.pop.v ?? 0); });
  const uni = (c: Key): VBasis | null => { const s = new Set(B[c].filter((b) => b !== 'none')); return s.size === 1 ? [...s][0] : null; }, U = Object.fromEntries(COLS.map((c) => [c.k, uni(c.k)])) as Record<Key, VBasis | null>;
  const mk = (c: Key, st: number): Child => (c === 'hu' || U[c] ? null : h('sup', null, B_ABBR[B[c][st]])), tags = (c: PartyTag[] | null, x: Key, st: number): Child => (!c || B[x][st] === 'none' ? h('span', { class: 'dimt', title: c ? US.BASIS_LABEL.none : 'nincs ilyen kamara' }, c ? '?' : '–') : c.length ? [c.map((p) => party(a, p, true)), mk(x, st)] : ['nincs', mk(x, st)]);
  const used = all.flatMap((r) => [...(r.gov && r.gov.p.id !== '?' ? [r.gov.p] : []), ...(r.u ?? []), ...(r.l ?? [])]).filter((p) => p.id !== '?'), n = (c: PartyTag | null): number => all.filter((r) => r.k === 'state' && (c ? r.tri?.id === c.id : !r.tri)).length;
  const head = (c: (typeof COLS)[number]): V => h('th', { key: c.k, title: c.hint, 'aria-sort': k === c.k ? (dir > 0 ? 'ascending' : 'descending') : 'none' }, h('button', { type: 'button', onclick: () => { a.ui['usa.st.dir'] = k === c.k ? -dir : c.k === 'hu' || c.k === 'gov' || c.k === 'u' || c.k === 'l' || c.k === 'tri' ? 1 : -1; a.set('usa.st.sort', c.k); } }, c.hu, k === c.k ? (dir > 0 ? ' ↑' : ' ↓') : ''));
  return h('div', { key: 'list', ref: topOf('list') },
    h('div', { class: 'stats' }, top.map((p) => h('div', { class: 'stat', key: p.id }, h('span', { class: 'l' }, 'Egységes:\u00a0 ', party(a, p, true)), h('span', { class: 'v' }, num(n(p))), h('span', { class: 's' }, 'tagállam'))), h('div', { class: 'stat', key: 'd' }, h('span', { class: 'l' }, 'Megosztott'), h('span', { class: 'v' }, num(n(null))), h('span', { class: 's' }, 'tagállam'))),
    h('p', { class: 'uza', style: 'margin-top:12px' }, 'Koppints egy tagállamra az adatlapjához, egy oszlopfejre a rendezéshez. ', `Rendezés most: ${COLS.find((c) => c.k === k)!.hint.toLowerCase()}, ${dir > 0 ? 'növekvő' : 'csökkenő'}.`), partyKey(a, used),
    h('div', { class: 'tblw uzt1' }, h('table', null, h('thead', null, h('tr', null, COLS.map(head))), h('tbody', null, ord.map((r) => h('tr', { key: r.id }, h('td', null, h('button', { type: 'button', class: 'plk uzu', onclick: () => goState(a, r.st) }, r.hu)), h('td', null, txt(r.pop, 'fő'), mk('pop', r.st)),
      h('td', null, r.gov ? (r.gov.p.id === '?' ? h('span', { class: 'dimt', title: US.BASIS_LABEL.none }, '?') : r.gov.h.id ? [party(a, r.gov.p, true), mk('gov', r.st)] : 'betöltetlen') : '–'), h('td', null, tags(r.u, 'u', r.st)), h('td', null, tags(r.l, 'l', r.st)),
      h('td', null, r.k !== 'state' ? h('span', { class: 'dimt' }, '–') : [r.tri ? party(a, r.tri, true) : h('span', { class: 'dimt' }, 'megosztott'), mk('tri', r.st)]), h('td', null, leanVal(r.lean, top), mk('lean', r.st)), h('td', null, r.ev ? num(r.ev) : '–', r.ev ? mk('ev', r.st) : null)))))),
    h('p', { class: 'note' }, 'Az oszlopok eredete: ', COLS.slice(1).map((c) => `${c.hint.toLowerCase()}: ${U[c.k] ? basisHu(U[c.k]!) : 'vegyes, a cella kis jele szerint'}`).join('; '), '.', Object.keys(U).some((c) => c !== 'hu' && !U[c as Key]) ? ` ${B_KEY}.` : '', ' A „?” jelentése: nincs dokumentált adat; „–”: nincs ilyen tisztség, illetve nem értelmezhető.'));
}

// ---------------------------------------------------------------- törvényhozás
/** A két nagy párt helye az ülésrendben: a Demokrata Párté balról, a Republikánus Párté jobbról, a többi párt és a függetlenek középen, a betöltetlen helyek a végén. */
const SIDE: Readonly<Record<string, number>> = { 'USA-0': 0, 'USA-1': 2, '-': 3, '?': 4 };
const MARKS = new WeakMap<StateChamberView, Partial<Record<'dark' | 'light', SeatMark[]>>>();
function marks(a: App, c: StateChamberView): SeatMark[] {
  let m = MARKS.get(c); if (!m) MARKS.set(c, (m = {})); const w = a.w!, tag = new Map(c.by.map((b) => [b.p.id, b.p]));
  return (m[a.theme] ??= [...c.seats].map((s) => ({ s, p: s.vac ? null : tag.get(s.p) ?? US.partyTag(w.us!, s.p) })).sort((x, y) => (SIDE[x.p?.id ?? '-'] ?? 1) - (SIDE[y.p?.id ?? '-'] ?? 1) || (x.p?.id ?? '').localeCompare(y.p?.id ?? '')).map(({ s, p }) => (p ? { col: partyCol(a, p), ...(minor(p) ? { alt: 1 as const } : {}), tip: `${s.d}: ${p.n} (${s.pb === 'none' ? US.BASIS_LABEL.none : basisHu(s.pb)})` } : { col: '#8a8f98', tip: `${s.d}: betöltetlen`, vac: 1 as const })));
}
function chamber(a: App, c: StateChamberView): V {
  const w = a.w!, maj = Math.floor(c.n / 2) + 1, title = US.LV_HU[c.k === 'U' ? 'su' : 'sl'], id = 'ch' + c.k, unk = c.unknown === c.n;
  return h('section', { class: 'sec', key: id }, unk ? [h('h3', null, c.hu, ' ', badge('none')), note(`${num(c.n)} hely; a pártösszetételről nincs dokumentált adat.`)] : fig(a, id + c.st, [`${c.hu[0].toUpperCase()}${c.hu.slice(1)}: ${num(c.n)} hely `, badge(c.b)], {
    chart: h('div', null, hemi(marks(a, c), num(c.n), c.np ? 'pártonkívüli kamara' : `többség: ${maj}`, `${c.hu}, ${title}: ${c.by.map((b) => `${nameT(b.p)} ${b.n}`).join(', ')}${c.vac ? `, betöltetlen ${c.vac}` : ''}`), h('div', { class: 'leg sq uzl' }, c.by.map((b) => h('span', { key: b.p.id }, h('i', { class: 'dot', style: `background:${partyBg(a, b.p)}` }), `${nameT(b.p)}: ${b.n}`)), c.vac ? h('span', { key: '-' }, h('i', { class: 'dot vac' }), `betöltetlen: ${c.vac}`) : null, c.unknown ? h('span', { key: '?' }, `nincs dokumentált adat: ${c.unknown}`) : null)),
    table: () => ({ head: ['Párt', 'Hely', 'Eredet'], rows: [...c.by.map((b) => [nameT(b.p), b.n, basisHu(b.b)]), ...(c.vac ? [['betöltetlen', c.vac, '']] : [])] }), note: c.est ? `${num(c.est)} hely pártja helyenként modellbecslés, az összesítéshez igazítva.` : undefined }),
    c.docTotals ? h('div', { class: 'card', key: 'dt' }, h('h4', null, 'A legutóbbi, legkésőbb 2026-ban tartott választás dokumentált összesítése ', badge('doc', c.docTotals.g === 't' ? 'harmadlagos forrás' : '')), h('p', null, c.docTotals.by.map((x) => `${x.hu}: ${x.n}`).join(' · '), c.docTotals.vacant ? ` · betöltetlen: ${c.docTotals.vacant}` : ''), note(c.docTotals.note)) : null,
    c.next ? h('div', { class: 'card', key: 'nx' }, h('h4', null, `A megválasztott új kamara, megalakul: ${dayL(c.next.d)}`, ' ', badge(common(c.next.by) ?? 'est')), seatBar(a, c.next.by)) : null,
    rowT('többség', c.ctlHu, badge(c.b)), c.leaders.length ? c.leaders.map((l) => h('div', { class: 'kv wrap uzk', key: l.k }, h('span', null, l.hu), h('b', null, person(a, l.h), h('small', null, hbadge(l.hb))))) : rowT('a kamara vezetői', null, badge('none')), row1('a megbízatás hossza', c.term, 'év'), row1('cikluskorlát', c.limit, '', c.limit.v ? `${c.limit.v} ciklus` : 'nincs'), c.up > 0 ? rowT('következő választás', dayL(c.up), [`${num(c.upN)} hely `, badge('est')]) : null,
    c.cur.length ? part(a, 'ccur' + c.k, 'Áramlatok a kitalált tagok között', () => [shares(c.cur.map((x) => ({ k: x.p.id + x.cu, n: [party(a, x.p, true), ' ', x.cu], v: x.n, val: num(x.n), col: partyBg(a, x.p) }))), c.real ? note(`${num(c.real)} valós tag nincs áramlathoz sorolva.`) : null], false, badge('sim')) : null,
    c.origins.length ? part(a, 'cori' + c.k, 'Honnan érkeztek a kitalált tagok', () => shares(c.origins.map((x) => ({ k: x.hu, n: x.hu, v: x.n, val: num(x.n) }))), false, badge('sim')) : null,
    part(a, 'cmem' + c.k, `Tagok (${num(c.n)})`, () => h('div', { class: 'list' }, pageOf(a, `cm.${c.st}.${c.k}`, c.seats, 25, (s) => US.offices(w, [s.of]).map((o) => officeLi(a, o))))));
}
/** A kongresszusi térkép állapota. */
function mapSec(s: StateSheet): Child {
  const m = s.map, t = s.unit.top; if (!m.n) return null;
  return usec('map', 'A kongresszusi körzetek térképe', badge(m.b), rowT('körzetek száma', num(m.n)), rowT('rajzolta', [m.byHu, m.p ? ` (${m.p.n})` : ''], m.y ? `${m.y}` : null), m.skew.v !== null ? row1('a térkép torzítása', m.skew, '', Math.abs(m.skew.v) < 0.005 ? 'nincs érdemi eltérés' : `${leanText(m.skew.v, t)} pont`) : null, m.expected.v !== null ? row1(`várható helyek: ${t[0].n}`, m.expected, '', `${num(m.expected.v, 1)} / ${num(m.n)}`) : null,
    m.skew.v !== null ? note('A torzítás a várható helyarány és a szavazataránnyal arányos megoszlás különbsége; a betű mutatja, melyik nagy pártnak kedvez.') : null, m.next ? note(`Elfogadott új beosztás (${m.next.y}): ${num(m.next.n)} körzet, rajzolta: ${m.next.byHu}${m.next.p ? ` (${m.next.p.n})` : ''}; a következő Kongresszustól hatályos.`) : null,
    m.drawing.map((d) => h('div', { class: 'li', key: d.kHu }, h('div', { class: 'm' }, h('b', null, `Folyamatban: ${d.kHu}`), h('small', null, `${d.byHu}${d.p ? ` (${d.p.n})` : ''} · kezdete: ${dayS(d.d0)} · határidő: ${dayS(d.due)}${d.suit ? ' · per folyik' : ''} `, badge('sim')), why(d.why)))));
}

// ---------------------------------------------------------------- szabályok, népszavazások
const ballotLi = (b: BallotRow): V => h('div', { class: 'li', key: b.t + b.day }, h('div', { class: 'm' }, h('small', null, `${dayS(b.day)} · ${b.kHu}${b.con ? ' · alkotmánymódosítás' : ''}`), h('b', null, b.t), b.of ? h('small', null, b.of) : null, why(b.why)), h('div', { class: 'e' }, b.yes ? [h('b', null, b.ok ? 'elfogadva' : 'elutasítva'), h('small', null, `igen: ${txt(b.yes, 'arány')}`), h('small', null, vbadge(b.yes))] : [h('b', null, 'kiírva'), b.sup ? h('small', null, `várható igen: ${txt(b.sup, 'arány')} `, vbadge(b.sup)) : null, b.need ? h('small', null, `szükséges: ${txt(b.need, 'arány')}`) : null]));
function rulesPage(a: App, s: StateSheet): Child {
  const w = a.w!, diff = US.ruleDiffs(w).filter((r) => r.st === s.st), locked = s.rules.filter((r) => r.lock !== undefined && !r.diff), grps = [...new Set(s.rules.map((r) => r.grp))], B = s.ballots;
  return [usec('rch', 'Változások a kezdőnap óta', badge('sim'), rowT('elfogadott tagállami alkotmánymódosítások a szimulációban', num(s.amendments)), diff.length || locked.length ? h('div', { class: 'list' }, changedRules([...diff, ...locked])) : note('A szimulációban ennek az egységnek a szabályai nem változtak.')),
    B.open.length || B.closed.length ? usec('bm', 'Népszavazások a szimulációban', badge('sim'), h('div', { class: 'list' }, B.open.map(ballotLi), pageOf(a, 'bm.' + s.st, B.closed, 15, ballotLi))) : null,
    B.doc2026.length ? part(a, 'bmd', `Dokumentált népszavazások, 2026 (${num(B.doc2026.length)})`, () => h('div', { class: 'list' }, B.doc2026.map(ballotLi)), false, badge('doc')) : null,
    h('h3', { class: 'uzg3', key: 'rh' }, 'Alkotmány és szabályok'), sbLink(a, 'rule', { 'sb.r.sc': s.st, 'sb.r.k': '' }), grps.map((g) => { const L = s.rules.filter((r) => r.grp === g), hu = US.RULE_GROUP_HU[g] ?? g; return part(a, 'rg.' + g, `${hu[0].toUpperCase()}${hu.slice(1)} (${num(L.length)})`, () => rowsV(L.map((r) => ({ k: r.k, hu: r.hu, unit: '', x: r.x }))), false, groupBadge(L.map((r) => r.x))); })];
}

// ---------------------------------------------------------------- közpolitika, pártok
function policyPage(a: App, s: StateSheet): Child {
  const P = s.policy, b = common(P.map((p) => p.x)), by = [...new Set(P.map((p) => p.basis))], C = s.court;
  return [s.k === 'state' || P.some((p) => p.x.v !== null) ? h('section', { class: 'sec', key: 's-pol' }, fig(a, 'pol', ['Szakpolitikai állások ', b ? badge(b) : null], { chart: h('div', null, markKey([['full', 'a tagállam'], ['ring', 'a választók'], ['bar', 'a szövetségi szint']]), scaleRows(P.map((p) => ({ k: String(p.dom), hu: p.hu, lo: p.lo, hi: p.hi, m: [{ n: 'a tagállam', x: p.x, kind: 'full' }, { n: 'a választók', x: p.pub, kind: 'ring' }, { n: 'a szövetségi szint', x: p.fed, kind: 'bar' }] })))),
      table: () => ({ head: ['Terület', 'Tagállam', 'Választók', 'Szövetségi', 'Közhangulat', 'Eredet (tagállam / választók / szövetségi)'], rows: P.map((p) => [p.hu, ...[p.x, p.pub, p.fed, p.mood].map((x) => (x.v === null ? '–' : num(x.v, 2))), [p.x, p.pub, p.fed].map((x) => basisHu(x.b)).join(' / ')]) }),
      note: [`0 és 1 közötti skála a két felirat között. A választók állása: ${basisHu(P[0].pub.b)}, a szövetségi szinté: ${basisHu(P[0].fed.b)}.`, stepped(P) ? '' : ` ${by.map((x) => x[0].toUpperCase() + x.slice(1)).join('. ')}.`] })) : null, s.overshoot.v !== null ? row1('a vezetés távolsága a választók állásától', s.overshoot, 'skála 0–1') : null,
    usec('bud', `Költségvetés, ${s.budget.fy}. pénzügyi év`, null, s.budget.late ? note('A költségvetést határidőre nem fogadták el (szimuláció).') : null, s.budget.cut ? row1('kiadáscsökkentés', s.budget.cut, 'arány') : null, rowsV(s.budget.rows)), part(a, 'fin', 'Dokumentált pénzügyi adatok', () => rowsV(s.budget.doc), false),
    usec('court', 'Tagállami bíróság', null, row1(C.lean.note ?? 'a bírák megoszlása', { ...C.lean, note: undefined }, 'arány'), C.courts.length ? C.courts.map((c) => h('div', { class: 'card', key: c.name }, h('h4', null, c.name), h('p', { class: 'uza' }, 'Összetétel a dokumentált állapotnapon: ', vbadge(c.seats)), rowT('bírák', c.seats.v === null ? US.BASIS_LABEL.none : num(c.seats.v)), rowT('kötődés szerint', [c.d, c.r, c.ind].every((x) => x.v === null) ? US.BASIS_LABEL.none : `${s.unit.top.find((t) => t.id === 'USA-0')?.s ?? 'D'}: ${c.d.v ?? '–'} · ${s.unit.top.find((t) => t.id === 'USA-1')?.s ?? 'R'}: ${c.r.v ?? '–'} · független vagy nem ismert: ${c.ind.v ?? '–'}`), rowT('kiválasztás', c.selHu), rowT('megbízatás', c.term.v ? `${num(c.term.v)} év` : c.term.v === 0 ? 'nincs meghatározott ciklus' : US.BASIS_LABEL.none), c.seats.note ? note(c.seats.note) : null)) : note('A bíróságok összetételéről nincs dokumentált adat.'))];
}
/** Van-e már szimulált állás (ekkor a kezdő becslés alapja nem írja le a mai értéket). */
const stepped = (P: StateSheet['policy']): boolean => P.some((p) => p.x.b === 'sim');
function partyPage(a: App, s: StateSheet): Child {
  if (!s.orgs.length) return usec('orgs', 'Pártszervezetek', badge('none'), note('Ehhez az egységhez a modell nem tart nyilván pártszervezetet.'));
  return [usec('orgs', 'A pártszervezetek ereje', groupBadge(s.orgs.map((o) => o.s)), shares(s.orgs.map((o) => ({ k: o.p.id, n: party(a, o.p), v: o.s.v ?? 0, val: num(o.s.v ?? 0, 2), col: partyBg(a, o.p) })), 1), note('0 és 1 közötti skála.')),
    s.orgs.filter((o) => (o.s.v ?? 0) >= 0.05 || o.cur.length > 1).map((o) => part(a, 'org.' + o.p.id, party(a, o.p), () => [row1('eltérés az országos programtól', o.div, 'skála 0–1'), o.cur.length ? h('h4', { class: 'uzt' }, 'Áramlatok: a tagállami szervezet és az országos párt ', badge(common(o.cur.map((c) => c.st)) ?? o.cur[0].st.b)) : null, o.cur.length ? markKey([['full', 'tagállami szervezet'], ['bar', 'országos párt']]) : null, o.cur.length ? scaleRows(o.cur.map((c) => ({ k: c.id, hu: c.n, lo: '0', hi: '1', m: [{ n: 'tagállami szervezet', x: c.st, kind: 'full' }, { n: 'országos párt', x: c.nat, kind: 'bar' }] }))) : null,
      h('h4', { class: 'uzt' }, 'Program négy tengelyen ', badge(common(o.pos.map((x) => x.st)) ?? 'asm')), markKey([['full', 'tagállami szervezet'], ['bar', 'országos párt']]), scaleRows(o.pos.map((x) => ({ k: x.axis, hu: x.axis, lo: '0', hi: '1', m: [{ n: 'tagállami szervezet', x: x.st, kind: 'full' }, { n: 'országos párt', x: x.nat, kind: 'bar' }] }))), note('A tengelyek 0 vége a baloldali, illetve nyitottabb, 1 vége a jobboldali, illetve zártabb álláspont.'), h('div', { class: 'acts' }, btn('A párt lapja', () => goUs(a, 'party', { 'usa.party': o.p.id }), { kind: 'ghost' }))])),
    note('Egy párt tagállami szervezete eltérhet az országos párttól: más az áramlatainak aránya és a programja.')];
}

// ---------------------------------------------------------------- adatlap
type Sec = 'over' | 'leg' | 'rule' | 'pol' | 'party' | 'soc';
const SECS: [Sec, string][] = [['over', 'Áttekintés'], ['leg', 'Törvényhozás'], ['rule', 'Szabályok'], ['pol', 'Közpolitika'], ['party', 'Pártok'], ['soc', 'Társadalom']];
function overviewPage(a: App, s: StateSheet): Child {
  const G = s.gov, st = s.k === 'state';
  return [h('div', { class: 'stats', key: 'st' }, h('div', { class: 'stat' }, h('span', { class: 'l' }, 'Elektor'), h('span', { class: 'v' }, s.ev ? num(s.ev) : '–'), h('span', { class: 's' }, s.ev ? badge(s.hsB) : 'nem választ elektort')), h('div', { class: 'stat' }, h('span', { class: 'l' }, 'Képviselőházi hely'), h('span', { class: 'v' }, s.hs ? num(s.hs) : '–'), h('span', { class: 's' }, s.hsN !== undefined && s.hsN !== s.hs ? `a következő Kongresszustól ${s.hsN}` : s.hs ? badge(s.hsB) : 'nincs szavazati jogú')), h('div', { class: 'stat' }, h('span', { class: 'l' }, 'A kormányzói hivatal megítélése'), h('span', { class: 'v' }, s.approval.v === null ? '–' : num(s.approval.v)), h('span', { class: 's' }, vbadge(s.approval)))),
    note(s.approvalNote), usec('gov', 'Kormányzás', null, rowT('irányítás', G.triHu + (G.tri ? `: ${G.tri.n}` : ''), badge(G.triB)), st ? note(`${G.overrideHu[0].toUpperCase()}${G.overrideHu.slice(1)}.`) : null, row1('főváros', s.cap), rowT('tagállam ettől a naptól', st ? dayL(s.adm) : 'nem tagállam', st ? badge('doc') : null), s.conflict.v !== null ? row1('ütközés a szövetségi kormánnyal', s.conflict, 'skála 0–1') : null, rowT('a törvényhozás', s.session ? 'ülésezik' : 'most nem ülésezik', badge('est'))),
    s.disputes.length ? usec('disp', 'Viták a szövetségi kormánnyal', badge('sim'), h('div', { class: 'list' }, s.disputes.map((d) => h('div', { class: 'li', key: d.domHu + d.d0 }, h('div', { class: 'm' }, h('b', null, d.domHu), h('small', null, `kezdete: ${dayS(d.d0)}${d.cond ? ' · a szövetségi támogatást feltételhez kötötték' : ''}`)))))) : null,
    usec('off', 'Tagállami vezetők', null, h('div', { class: 'list' }, s.officers.map((o) => officeLi(a, o)))),
    s.senate.length ? usec('sen', 'A Kongresszusban', null, h('div', { class: 'list' }, s.senate.map((o) => officeLi(a, o)))) : null, s.house.length ? part(a, 'house', `Képviselők (${num(s.house.length)})`, () => h('div', { class: 'list' }, pageOf(a, 'hd.' + s.st, s.house, 20, (o) => officeLi(a, o)))) : null,
    politics(a, s.unit), nextSec(s.unit), resultsSec(a, s.unit.results), s.county.n ? usec('cty', 'Megyék együtt', null, rowsV([{ k: 'fis', hu: 'a megyék átlagos költségvetési helyzete', unit: 'skála −1…+1', x: s.county.fis }, { k: 'pol', hu: 'a megyei rendeletek átlagos iránya (0: nyitottabb, 1: szigorúbb)', unit: 'skála 0–1', x: s.county.pol }]), h('div', { class: 'acts' }, btn(`Megyék (${num(s.county.n)})`, () => goUs(a, 'local', { 'usa.loc': '', 'usa.loc.st': String(s.st), 'usa.loc.lv': 'cty', 'usa.loc.q': '' }), { kind: 'ghost' }), btn('Települések', () => goUs(a, 'local', { 'usa.loc': '', 'usa.loc.st': String(s.st), 'usa.loc.lv': 'pl', 'usa.loc.q': '' }), { kind: 'ghost' }))) : null];
}
export function tabStates(a: App): V {
  const st = a.v<number>('usa.st', -1), s = st >= 0 ? US.stateSheet(a.w!, st) : null; if (!s) return list(a);
  const cur = a.v<Sec>('usa.st.sec', 'over'), k = `${st}|${cur}`;
  return h('div', { key: 'sheet', ref: topOf(k) }, h('div', { class: 'uzbk' }, btn('Minden tagállam', () => a.set('usa.st', -1), { ico: 'left', kind: 'ghost' })),
    h('header', { class: 'uzh' }, h('h3', null, s.hu), h('small', null, `${s.kHu}${s.en !== s.hu ? ` · ${s.en}` : ''}`), h('div', { class: 'acts' }, btn('Mutasd a térképen', () => usMapShow(a, 'st:' + st), { ico: 'globe' }), btn('Választásai', () => goUs(a, 'elect'), { kind: 'ghost' }), btn('Naplója', () => goUs(a, 'log', { 'usa.log': { st } }), { kind: 'ghost' }))),
    subnav(a, 'usa.st.sec', SECS, cur, 'Az adatlap részei'),
    h('div', { key: k }, cur === 'over' ? overviewPage(a, s) : cur === 'leg' ? (s.chambers.length ? [s.chambers.map((c) => chamber(a, c)), mapSec(s)] : [note('A törvényhozás összetételéről nincs dokumentált adat.'), mapSec(s)]) : cur === 'rule' ? rulesPage(a, s) : cur === 'pol' ? policyPage(a, s) : cur === 'party' ? partyPage(a, s) : [rowsHead('Társadalmi profil', s.unit.social), rowsHead('Gazdaság', s.unit.econ)]));
}
const rowsHead = (t: string, L: readonly US.Row[]): V => usec(t, t, null, L.length ? rowsV(L) : note(US.BASIS_LABEL.none));
